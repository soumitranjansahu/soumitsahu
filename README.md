# soumitsahu.com

Source of [soumitsahu.com](https://soumitsahu.com), the portfolio of Soumit Sahu, a mobile app builder from Bhubaneswar, India.

A single static page with a lot of motion, plus one small backend for the chat:

- **Scroll animation** with [GSAP](https://gsap.com) + ScrollTrigger and [Lenis](https://github.com/darkroomengineering/lenis) smooth scrolling: a giant-name hero, a pinned fly-through of real app screenshots, cards that deal out of a stack, stacking process cards.
- **Physics tech stack** with [Matter.js](https://brm.io/matter-js/): 29 tool pills you can grab, throw and filter by category.
- **AI chat assistant** answering visitors' questions with Claude, through a Firebase Cloud Function (`functions/`), with a guided fallback when offline and [Cal.com](https://cal.com) booking built in.
- Respects `prefers-reduced-motion` with a calm static layout.

## Run locally

```bash
npx serve .
```

The chat falls back to guided answers locally. To run the real one, deploy to Firebase with an `ANTHROPIC_API_KEY` secret:

```bash
firebase functions:secrets:set ANTHROPIC_API_KEY
firebase deploy
```
