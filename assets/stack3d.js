/* Tech stack as a 3D packing line: a crate rides a conveyor through six stations, the tools drop in as pills,
   a loading label fills up, and at the end the flaps close, tape goes on and "YOUR APP" is stamped on the box. */
import * as THREE from './vendor/three.module.min.js';

const COLORS = ['#FFC53D', '#7B61FF', '#12B886', '#FF4FA3', '#FF8A1F', '#2F9BFF'];
const NAMES = ['Design', 'Build', 'Backend', 'AI', 'Payments', 'Ship'];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, k) => a + (b - a) * k;
const easeIO = k => k * k * (3 - 2 * k);
const easeOut = k => 1 - Math.pow(1 - k, 3);
const backOut = k => 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2);

function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function canvasTex(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return { c, g: c.getContext('2d'), t };
}

export default function init(host) {
  const canvas = host.querySelector('canvas');
  const cards = [...document.querySelectorAll('.flow .fs')];
  const html = document.documentElement, still = html.classList.contains('still'), lite = html.classList.contains('lite');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' }); } catch (e) { return; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, lite ? 1 : 2));
  renderer.shadowMap.enabled = !lite; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xd8d6ff, 0x2a2060, 1.25));
  const sun = new THREE.DirectionalLight(0xffffff, 2.4);
  sun.position.set(-4, 9, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 1024); sun.shadow.radius = 5; sun.shadow.bias = -0.0004;
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 5, bottom: -5, near: 1, far: 30 });
  scene.add(sun);
  const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.05, ...o });
  const add = (parent, geo, m, x = 0, y = 0, z = 0, shadow = true) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.castShadow = shadow; me.receiveShadow = true; parent.add(me); return me; };

  /* ---------- schedule (seconds) ---------- */
  const DW = 1.9, TR = 0.9, ENTER = 1.1, PACK = 2.4, EXIT = 1.7, IDLE = 0.9;
  const X0 = -5.75, DX = 2.3, START_X = -7.3, END_X = 8.8, xs = [0, 1, 2, 3, 4, 5].map(i => X0 + i * DX);
  const arrive = [], leave = [];
  let tt = ENTER;
  for (let i = 0; i < 6; i++) { arrive[i] = tt; leave[i] = tt + DW + (i === 5 ? PACK : 0); tt = leave[i] + TR; }
  const packT = arrive[5] + DW, exitT = leave[5], T = exitT + EXIT + IDLE;

  /* ---------- belt ---------- */
  const BL = 15.4;
  const tread = canvasTex(128, 64); {
    const g = tread.g; g.fillStyle = '#2C2569'; g.fillRect(0, 0, 128, 64);
    g.fillStyle = '#4A3FA8'; g.fillRect(0, 0, 14, 64); g.fillStyle = '#1E1850'; g.fillRect(14, 0, 8, 64);
    tread.t.wrapS = THREE.RepeatWrapping; tread.t.repeat.set(BL / 0.5, 1);
  }
  const belt = new THREE.Group(); scene.add(belt);
  add(belt, new THREE.BoxGeometry(BL, 0.5, 2.3), mat('#2D2670'), 0, -0.26, 0);
  [-1, 1].forEach(s => add(belt, new THREE.BoxGeometry(BL + 0.2, 0.2, 0.14), mat('#4435B0', { roughness: 0.4, metalness: 0.3 }), 0, 0.09, s * 1.14));
  const top = new THREE.Mesh(new THREE.PlaneGeometry(BL, 2.14), new THREE.MeshStandardMaterial({ map: tread.t, roughness: 0.85 }));
  top.rotation.x = -Math.PI / 2; top.position.y = 0.003; top.receiveShadow = true; belt.add(top);
  const rollers = [-1, 1].map(s => { const r = add(belt, new THREE.CylinderGeometry(0.27, 0.27, 2.3, 24), mat('#6A5CE0', { roughness: 0.35, metalness: 0.4 }), s * BL / 2, -0.14, 0); r.rotation.x = Math.PI / 2; return r; });
  [-6.6, -3.3, 0, 3.3, 6.6].forEach(x => add(belt, new THREE.BoxGeometry(0.32, 1.0, 1.9), mat('#2A2266'), x, -1.0, 0));
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 14), new THREE.ShadowMaterial({ opacity: 0.22 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -1.5; ground.receiveShadow = true; scene.add(ground);

  /* ---------- gantries: frame + hopper + sign ---------- */
  const gantries = xs.map((x, i) => {
    const gp = new THREE.Group(); gp.position.x = x; scene.add(gp);
    const frame = mat('#4B3FB8', { roughness: 0.45, metalness: 0.35 });
    [-1, 1].forEach(s => add(gp, new THREE.BoxGeometry(0.2, 2.6, 0.2), frame, 0, 1.3, s * 1.35));
    add(gp, new THREE.BoxGeometry(0.34, 0.3, 2.9), frame, 0, 2.55, 0);
    const strip = add(gp, new THREE.BoxGeometry(0.36, 0.07, 2.4), new THREE.MeshStandardMaterial({ color: COLORS[i], emissive: COLORS[i], emissiveIntensity: 0.25, roughness: 0.4 }), 0, 2.35, 0, false);
    const hop = new THREE.Group(); hop.position.y = 3.05; gp.add(hop);
    add(hop, new THREE.CylinderGeometry(0.62, 0.2, 0.5, 28, 1, true), new THREE.MeshStandardMaterial({ color: '#5A4CD0', roughness: 0.4, metalness: 0.35, side: THREE.DoubleSide }), 0, 0, 0);
    add(hop, new THREE.TorusGeometry(0.62, 0.04, 8, 32), new THREE.MeshStandardMaterial({ color: COLORS[i], emissive: COLORS[i], emissiveIntensity: 0.4 }), 0, 0.25, 0, false).rotation.x = Math.PI / 2;
    const sg = canvasTex(512, 150); {
      const g = sg.g; g.fillStyle = '#16122E'; rr(g, 4, 4, 504, 142, 30); g.fill();
      g.lineWidth = 6; g.strokeStyle = COLORS[i]; g.stroke();
      g.fillStyle = COLORS[i]; rr(g, 18, 18, 112, 114, 22); g.fill();
      g.fillStyle = '#15141B'; g.font = '800 64px Outfit, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('0' + (i + 1), 74, 78);
      g.fillStyle = '#fff'; g.font = '800 50px Outfit, sans-serif'; g.textAlign = 'left'; g.fillText(NAMES[i].toUpperCase(), 150, 80);
    }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.557), new THREE.MeshBasicMaterial({ map: sg.t, transparent: true }));
    sign.position.set(0, 4.0, 0); gp.add(sign);
    return { gp, strip, hop, sign };
  });

  /* ---------- the crate ---------- */
  const Wb = 1.75, Hb = 1.3, Db = 1.6, TH = 0.06;
  const box = new THREE.Group(); scene.add(box);
  const card = mat('#C99358', { roughness: 0.85 }), cardIn = mat('#A9743B', { roughness: 0.9 });
  add(box, new THREE.BoxGeometry(Wb, 0.05, Db), cardIn, 0, 0.025, 0);
  add(box, new THREE.BoxGeometry(Wb, Hb, TH), card, 0, Hb / 2, Db / 2 - TH / 2);
  add(box, new THREE.BoxGeometry(Wb, Hb, TH), card, 0, Hb / 2, -Db / 2 + TH / 2);
  add(box, new THREE.BoxGeometry(TH, Hb, Db), card, -Wb / 2 + TH / 2, Hb / 2, 0);
  add(box, new THREE.BoxGeometry(TH, Hb, Db), card, Wb / 2 - TH / 2, Hb / 2, 0);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(Wb - 0.2, Db - 0.2), new THREE.MeshBasicMaterial({ color: COLORS[0], transparent: true, opacity: 0 })); // contents glow through the opening
  glow.rotation.x = -Math.PI / 2; glow.position.y = 0.2; box.add(glow);
  const flap = (px, pz, mx, mz, sx, sz, axis, sign, lift) => {
    const pv = new THREE.Group(); pv.position.set(px, Hb + 0.002, pz); box.add(pv);
    const m = add(pv, new THREE.BoxGeometry(sx, 0.04, sz), card, mx, lift, mz); m.castShadow = true;
    return { pv, axis, sign };
  };
  const flaps = [
    flap(0, Db / 2, 0, -Db / 4, Wb, Db / 2, 'x', 1, 0.045),
    flap(0, -Db / 2, 0, Db / 4, Wb, Db / 2, 'x', -1, 0.045),
    flap(-Wb / 2, 0, Wb / 4, 0, Wb / 2, Db, 'z', 1, 0),
    flap(Wb / 2, 0, -Wb / 4, 0, Wb / 2, Db, 'z', -1, 0)
  ];
  const tapeG = new THREE.Group(); tapeG.position.set(-Wb / 2 - 0.02, Hb + 0.1, 0); box.add(tapeG);
  add(tapeG, new THREE.BoxGeometry(Wb + 0.04, 0.012, 0.3), new THREE.MeshStandardMaterial({ color: '#F3E2B8', roughness: 0.35 }), (Wb + 0.04) / 2, 0, 0, false);
  const label = canvasTex(512, 384); let labelKey = '';
  const labelMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 1.0125), new THREE.MeshBasicMaterial({ map: label.t, transparent: true }));
  labelMesh.position.set(0, 0.66, Db / 2 + 0.004); box.add(labelMesh);
  function drawLabel(pct, stage, done) {
    const key = pct + '|' + stage + '|' + done; if (key === labelKey) return; labelKey = key;
    const g = label.g; g.clearRect(0, 0, 512, 384);
    g.fillStyle = '#fff'; rr(g, 6, 6, 500, 372, 34); g.fill();
    const grd = g.createLinearGradient(30, 30, 140, 140); grd.addColorStop(0, '#7B61FF'); grd.addColorStop(1, '#FF4FA3');
    g.fillStyle = grd; rr(g, 32, 32, 108, 108, 28); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 7; rr(g, 64, 52, 44, 68, 11); g.stroke(); g.fillStyle = '#fff'; rr(g, 78, 106, 16, 6, 3); g.fill();
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    g.fillStyle = '#15141B'; g.font = '800 70px Outfit, sans-serif'; g.fillText('YOUR APP', 160, 90);
    g.fillStyle = '#6B6A7A'; g.font = '600 30px "Instrument Sans", sans-serif'; g.fillText(done ? 'Packed and ready to ship' : 'Building: ' + stage, 160, 130);
    g.fillStyle = '#E8E7F1'; rr(g, 32, 176, 448, 38, 19); g.fill();
    g.fillStyle = done ? '#12B886' : '#5B3DF5'; rr(g, 32, 176, Math.max(38, 448 * pct), 38, 19); g.fill();
    g.fillStyle = '#15141B'; g.font = '800 58px Outfit, sans-serif'; g.fillText(Math.round(pct * 100) + '%', 32, 282);
    if (done) { g.fillStyle = '#12B886'; g.beginPath(); g.arc(436, 262, 34, 0, 6.2832); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 9; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(420, 262); g.lineTo(432, 275); g.lineTo(454, 248); g.stroke(); }
    else { g.fillStyle = '#15141B'; for (let b = 0, x = 280; x < 480; b++) { const w = 3 + (b * 7 % 5); g.fillRect(x, 238, w, 50); x += w + 4 + (b % 3); } }
    g.fillStyle = '#9A99AA'; g.font = '600 24px "Instrument Sans", sans-serif'; g.fillText('Design · Build · Backend · AI · Pay · Ship', 32, 340);
    label.t.needsUpdate = true;
  }

  /* ---------- tool pills (read from the cards so the list stays in one place) ---------- */
  const pills = cards.map((cardEl, i) => [...cardEl.querySelectorAll('ul li')].map((li, k) => {
    const name = [...li.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim();
    const img = li.querySelector('img'), letter = (li.querySelector('i') || {}).textContent || name[0];
    const pt = canvasTex(360, 120), g = pt.g;
    const draw = im => {
      g.clearRect(0, 0, 360, 120); g.fillStyle = '#fff'; rr(g, 5, 5, 350, 110, 55); g.fill(); g.lineWidth = 6; g.strokeStyle = COLORS[i]; g.stroke();
      g.fillStyle = '#F1F0F8'; g.beginPath(); g.arc(60, 60, 38, 0, 6.2832); g.fill();
      if (im) g.drawImage(im, 38, 38, 44, 44); else { g.fillStyle = COLORS[i]; g.font = '800 32px Outfit, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(letter, 60, 62); }
      let fs = 40; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = '#15141B';
      do { g.font = `700 ${fs}px Outfit, "Instrument Sans", sans-serif`; fs -= 2; } while (g.measureText(name).width > 232 && fs > 18);
      g.fillText(name, 112, 62); pt.t.needsUpdate = true;
    };
    draw(null);
    if (img) { const im = new Image(); im.onload = () => draw(im); im.src = img.src; }
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.467), new THREE.MeshBasicMaterial({ map: pt.t, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    mesh.visible = false; mesh.renderOrder = 5; scene.add(mesh);
    const r = (n) => Math.sin(i * 12.9 + k * 78.2 + n * 37.7) * 0.5 + 0.5;
    return { mesh, ts: arrive[i] + 0.3 + k * 0.17, ox: (r(1) - 0.5) * 0.6, oz: (r(2) - 0.5) * 0.5, spin: (r(3) - 0.5) * 1.6 };
  }));
  const POP = 0.22, FALL = 0.55, Y0 = 3.15, Y1 = 0.65;

  /* ---------- confetti when the box is sealed ---------- */
  const N = 44, cpos = new Float32Array(N * 3), ccol = new Float32Array(N * 3), cvel = [];
  for (let i = 0; i < N; i++) {
    const c = new THREE.Color(COLORS[i % 6]); ccol.set([c.r, c.g, c.b], i * 3);
    cvel.push([Math.sin(i * 5.1) * 2.4, 2.6 + (i * 37 % 10) * 0.2, Math.cos(i * 3.3) * 1.3 + 0.4]);
  }
  const cgeo = new THREE.BufferGeometry(); cgeo.setAttribute('position', new THREE.BufferAttribute(cpos, 3)); cgeo.setAttribute('color', new THREE.BufferAttribute(ccol, 3));
  const confetti = new THREE.Points(cgeo, new THREE.PointsMaterial({ size: 0.13, vertexColors: true, transparent: true, depthWrite: false })); confetti.frustumCulled = false; scene.add(confetti);

  /* ---------- camera ---------- */
  const cam = new THREE.PerspectiveCamera(32, 2.8, 0.1, 60);
  let narrow = false, dist = 10.5, camX = 0;
  function resize() {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
    narrow = cam.aspect < 1.9;
    const tan = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    dist = Math.max(10.5, (narrow ? 4.6 : 8.4) / (tan * cam.aspect));
  }
  new ResizeObserver(resize).observe(host); resize();

  /* ---------- one function turns time into the whole scene ---------- */
  let current = -1;
  function boxPos(t) {
    if (t < ENTER) return lerp(START_X, xs[0], easeIO(t / ENTER));
    for (let i = 0; i < 5; i++) if (t >= leave[i] && t < arrive[i + 1]) return lerp(xs[i], xs[i + 1], easeIO((t - leave[i]) / TR));
    if (t >= exitT) return lerp(xs[5], END_X, Math.pow(clamp((t - exitT) / EXIT), 1.6));
    for (let i = 5; i >= 0; i--) if (t >= arrive[i]) return xs[i];
    return START_X;
  }
  function update(t, dtCam) {
    const x = boxPos(t); let y = 0, tilt = 0, vis = true;
    if (t < 0.55) y = 2.4 * Math.pow(1 - t / 0.55, 2);
    if (x > BL / 2 - 0.1) { const o = x - (BL / 2 - 0.1); y = -o * o * 0.9; tilt = -o * 0.5; if (y < -3.2) vis = false; }
    // pills landing make the crate dip a touch
    let bump = 0;
    pills.forEach(list => list.forEach(p => { const u = t - (p.ts + POP + FALL); if (u > 0 && u < 0.18) bump = Math.max(bump, Math.sin(u / 0.18 * Math.PI)); }));
    box.position.set(x, y, 0); box.rotation.z = tilt; box.scale.set(1 + bump * 0.012, 1 - bump * 0.03, 1); box.visible = vis;
    top_offset(x);
    rollers.forEach(r => { r.rotation.y = -x / 0.27; });

    // station state
    let act = -1, last = -1;
    for (let i = 0; i < 6; i++) { if (t >= arrive[i] - 0.15 && t <= leave[i] + 0.1) act = i; if (t >= arrive[i]) last = i; }
    gantries.forEach((G, i) => {
      const on = i === act ? 1 : 0;
      G.strip.material.emissiveIntensity = lerp(G.strip.material.emissiveIntensity, 0.25 + 1.6 * on, 0.25);
      G.sign.material.color.setScalar(lerp(G.sign.material.color.r, 0.55 + 0.45 * on, 0.25));
      G.hop.rotation.z = on ? Math.sin(t * 38) * 0.035 : 0;
    });
    const cur = t >= exitT ? 5 : last;
    if (cur !== current) { current = cur; cards.forEach((c, k) => c.classList.toggle('on', k === cur)); }
    if (last >= 0) glow.material.color.set(COLORS[last]);
    glow.material.opacity = last < 0 ? 0 : Math.min(0.5, 0.12 + 0.07 * last) * (t >= packT + 0.5 ? 0 : 1);

    // loading label
    const q = t - packT;
    let pct = last < 0 ? 0 : (last + clamp((t - arrive[last] - 0.3) / 1.3)) / 6;
    const done = q > 1.4;
    drawLabel(done ? 1 : Math.floor(pct * 20) / 20, NAMES[Math.max(last, 0)], done);
    labelMesh.scale.setScalar(1 + 0.14 * Math.sin(clamp((q - 1.4) / 0.5) * Math.PI));

    // packing: sides fold, then front and back, then tape
    flaps.forEach((f, i) => {
      const k = i < 2 ? clamp((q - 0.4) / 0.5) : clamp(q / 0.45);
      f.pv.rotation[f.axis] = f.sign * 1.95 * (1 - easeIO(k));
    });
    tapeG.scale.x = Math.max(0.001, easeOut(clamp((q - 0.95) / 0.4)));

    // pills
    pills.forEach(list => list.forEach(p => {
      const u = t - p.ts, m = p.mesh;
      if (u < 0 || u > POP + FALL) { m.visible = false; return; }
      m.visible = true;
      const gx = xs[pills.indexOf(list)];
      if (u < POP) { const s = backOut(u / POP); m.scale.setScalar(Math.max(0.01, s)); m.position.set(gx, Y0 - 0.12 * (u / POP), 0.05); m.rotation.set(0, 0, 0); }
      else {
        const v = (u - POP) / FALL, e = v * v;
        m.position.set(gx + p.ox * e, Y0 - (Y0 - Y1) * e - 0.12, 0.05 + p.oz * e);
        m.rotation.z = p.spin * v; m.rotation.x = -0.35 * v;
        m.scale.setScalar(1 - 0.35 * smoothY(m.position.y));
      }
    }));

    // confetti
    const s = t - (packT + 1.4);
    if (s > 0 && s < 1.7) {
      confetti.visible = true; confetti.material.opacity = 1 - clamp((s - 1.1) / 0.6);
      for (let i = 0; i < N; i++) { const v = cvel[i]; cpos[i * 3] = x + v[0] * s * 0.7; cpos[i * 3 + 1] = 1.5 + v[1] * s - 4.2 * s * s; cpos[i * 3 + 2] = 0.3 + v[2] * s * 0.6; }
      cgeo.attributes.position.needsUpdate = true;
    } else confetti.visible = false;

    // camera: whole belt on wide screens, follows the crate on phones
    const half = dist * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * cam.aspect;
    const target = narrow ? clamp(x, -(BL / 2 - half), BL / 2 - half) : 0;
    camX = dtCam === 0 ? target : lerp(camX, target, 0.08);
    cam.position.set(camX, 4.7, dist); cam.lookAt(camX, 1.7, 0);
  }
  const smoothY = y => clamp((1.5 - y) / 1.0);
  function top_offset(x) { tread.t.offset.x = -x / 0.5; }

  /* ---------- run ---------- */
  const dbg = /[?&]t3=([0-9.]+)/.exec(location.search); // ?t3=seconds freezes the scene at that moment
  if (dbg) { const f = () => { update(+dbg[1], 0); renderer.render(scene, cam); }; f(); new ResizeObserver(f).observe(host); return; }
  if (still) { update(packT + 2.2, 0); renderer.render(scene, cam); new ResizeObserver(() => { update(packT + 2.2, 0); renderer.render(scene, cam); }).observe(host); return; }
  let raf = 0, clock = 0, last = 0;
  const frame = now => { raf = requestAnimationFrame(frame); const dt = last ? Math.min(0.05, (now - last) / 1000) : 0; last = now; clock = (clock + dt) % T; update(clock, 1); renderer.render(scene, cam); };
  new IntersectionObserver(([en]) => { cancelAnimationFrame(raf); raf = 0; last = 0; if (en.isIntersecting) raf = requestAnimationFrame(frame); }, { rootMargin: '120px' }).observe(host);
}
