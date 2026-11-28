import Anthropic from '@anthropic-ai/sdk';
import { onRequest } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { SYSTEM } from './prompt.js';

// Set once with: firebase functions:secrets:set ANTHROPIC_API_KEY
const ANTHROPIC_API_KEY = defineSecret('ANTHROPIC_API_KEY');

const HOURLY_LIMIT = 30;
// ponytail: per-instance, in-memory rate limit; use Firestore or App Check if the chat gets abused.
const hits = new Map();

// Website chat, served at /api/chat through the Hosting rewrite in firebase.json.
export const chat = onRequest(
  { secrets: [ANTHROPIC_API_KEY], region: 'asia-south1', maxInstances: 3, timeoutSeconds: 60 },
  async (req, res) => {
    if (req.method !== 'POST') return res.status(405).end();

    const ip = req.ip || 'unknown', now = Date.now();
    const recent = (hits.get(ip) || []).filter(t => now - t < 3_600_000);
    if (recent.length >= HOURLY_LIMIT) return res.status(429).json({ error: 'busy' });
    hits.set(ip, [...recent, now]);

    // Keep the last few text turns, merge same-role neighbours, and make sure it starts and ends with the visitor.
    const messages = [];
    for (const m of (Array.isArray(req.body?.messages) ? req.body.messages : []).slice(-14)) {
      if (!['user', 'assistant'].includes(m?.role) || typeof m.content !== 'string' || !m.content.trim()) continue;
      const content = m.content.trim().slice(0, 800);
      if (messages.at(-1)?.role === m.role) messages.at(-1).content += '\n' + content;
      else messages.push({ role: m.role, content });
    }
    while (messages[0] && messages[0].role !== 'user') messages.shift();
    if (messages.at(-1)?.role !== 'user') return res.status(400).json({ error: 'bad request' });

    const client = new Anthropic({ apiKey: ANTHROPIC_API_KEY.value() });
    try {
      const response = await client.beta.messages.create({
        model: 'claude-opus-5-5',
        max_tokens: 1024,
        output_config: { effort: 'low' },
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        system: SYSTEM,
        messages,
      });
      if (response.stop_reason === 'refusal') {
        return res.json({ reply: "I can't help with that one, but I'm happy to answer questions about Soumit's work or set up a call." });
      }
      const reply = response.content.filter(b => b.type === 'text').map(b => b.text).join('').trim();
      res.json({ reply });
    } catch (error) {
      if (error instanceof Anthropic.RateLimitError) return res.status(429).json({ error: 'busy' });
      console.error(error instanceof Anthropic.APIError ? `Claude API ${error.status}: ${error.message}` : error);
      res.status(502).json({ error: 'unavailable' });
    }
  },
);
