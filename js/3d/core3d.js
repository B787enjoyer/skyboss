/* ===== Wspólny widok 3D: nakładka pełnoekranowa, renderer, kamera orbitalna ===== */
const View3D = {
  active: null,
  available() {
    try { const c = document.createElement('canvas'); return !!(window.THREE && window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); } catch (e) { return false; }
  },
  /* opts: { title, build(ctx), frame(dt, ctx), close(ctx), sound, soundVol } */
  open(opts) {
    if (!this.available()) { alertBox('Twoja przeglądarka nie obsługuje grafiki 3D (WebGL). Spróbuj w aktualnym Chrome, Edge lub Firefox.', 'Brak 3D'); return null; }
    if (this.active) this.close();
    const wrap = el('div', { id: 'view3d' },
      el('div', { class: 'v3head' }, el('h2', {}, opts.title || '3D'), el('div', { class: 'v3tools' }), el('button', { class: 'v3close', title: 'Zamknij (Esc)', onclick: () => this.close() }, '✕')),
      el('div', { class: 'v3canvas' }),
      el('div', { class: 'v3ui' }),
      el('div', { class: 'v3hint small' }, (matchMedia('(pointer: coarse)').matches ? '👆 Przeciągnij – obrót · dwa palce – zoom i przesuwanie' : '🖱️ Przeciągnij – obrót · kółko – zoom · prawy przycisk / Shift – przesuwanie')));
    document.body.append(wrap);
    const box = U.$('.v3canvas', wrap);
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(matchMedia('(pointer: coarse)').matches ? 1.5 : 2, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    if ('outputColorSpace' in renderer) renderer.outputColorSpace = THREE.SRGBColorSpace; else renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.85;
    box.append(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 1, 0.5, 20000);
    const ctx = { wrap, renderer, scene, camera, ui: U.$('.v3ui', wrap), tools: U.$('.v3tools', wrap), orbit: new Orbit3D(camera, renderer.domElement), opts, clock: new THREE.Clock(), alive: true };
    const resize = () => { const r = box.getBoundingClientRect(); renderer.setSize(r.width, r.height, false); camera.aspect = r.width / Math.max(1, r.height); camera.updateProjectionMatrix(); };
    ctx.resize = resize; window.addEventListener('resize', resize);
    ctx.onKey = e => { if (e.key === 'Escape' && U.$('#modal').classList.contains('hidden')) this.close(); };
    document.addEventListener('keydown', ctx.onKey);
    this.active = ctx;
    resize();
    try { opts.build(ctx); } catch (e) { console.error(e); this.close(); alertBox('Nie udało się zbudować sceny 3D: ' + e.message, 'Błąd 3D'); return null; }
    if (opts.sound) Sound.loop(opts.sound, true, opts.soundVol || 0.5);
    const loop = () => {
      if (!ctx.alive) return;
      const dt = Math.min(0.1, ctx.clock.getDelta());
      ctx.orbit.update(dt);
      if (opts.frame) opts.frame(dt, ctx);
      renderer.render(scene, camera);
      ctx.raf = requestAnimationFrame(loop);
    };
    loop();
    return ctx;
  },
  close() {
    const ctx = this.active; if (!ctx) return;
    ctx.alive = false; cancelAnimationFrame(ctx.raf);
    if (ctx.opts.sound) Sound.loop(ctx.opts.sound, false);
    if (ctx.opts.close) try { ctx.opts.close(ctx); } catch (e) { }
    window.removeEventListener('resize', ctx.resize); document.removeEventListener('keydown', ctx.onKey);
    ctx.orbit.dispose();
    ctx.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { for (const m of [].concat(o.material)) { if (m.map) m.map.dispose(); m.dispose(); } } });
    ctx.renderer.dispose(); ctx.renderer.forceContextLoss && ctx.renderer.forceContextLoss();
    ctx.wrap.remove();
    this.active = null;
  },
  /* tekstury z canvasa */
  canvasTex(w, h, draw, repeat) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(cv);
    if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace; else t.encoding = THREE.sRGBEncoding;
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
    t.anisotropy = 8;
    return t;
  },
  noise(g, w, h, base, amt = 18, n = 6000) {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) { const v = (Math.random() - 0.5) * amt; g.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${Math.abs(v) / 255})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2); }
  },
  /* prosta postać człowieka (mechanik / pracownik) */
  person(vest = '#ff9800', helmet = '#ffeb3b') {
    const M = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.8 }, o || {}));
    const g = new THREE.Group();
    const legGeo = new THREE.CylinderGeometry(0.09, 0.08, 0.85, 8); legGeo.translate(0, -0.42, 0);
    const legL = new THREE.Mesh(legGeo, M('#263238')), legR = legL.clone(); legL.position.set(0, 0.88, 0.11); legR.position.set(0, 0.88, -0.11);
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.62, 0.42), M(vest)); torso.position.y = 1.2;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.05, 0.43), M('#e0e0e0', { emissive: '#666' })); stripe.position.y = 1.12;
    const armGeo = new THREE.CylinderGeometry(0.065, 0.06, 0.62, 8); armGeo.translate(0, -0.31, 0);
    const armL = new THREE.Mesh(armGeo, M(vest)), armR = armL.clone(); armL.position.set(0, 1.48, 0.26); armR.position.set(0, 1.48, -0.26);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), M('#e0ac69')); head.position.y = 1.65;
    const hat = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), M(helmet, { roughness: 0.4 })); hat.position.y = 1.67;
    g.add(legL, legR, torso, stripe, armL, armR, head, hat);
    g.userData = { legL, legR, armL, armR, phase: Math.random() * 6 };
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  },
  walk(p, dt, speed) { const u = p.userData; u.phase += dt * speed * 4.2; const a = Math.sin(u.phase) * 0.5; u.legL.rotation.z = a; u.legR.rotation.z = -a; u.armL.rotation.z = -a * 0.8; u.armR.rotation.z = a * 0.8; },
  idle(p, dt) { const u = p.userData; u.phase += dt; u.legL.rotation.z = u.legR.rotation.z = 0; u.armL.rotation.z = Math.sin(u.phase) * 0.05; u.armR.rotation.z = -0.3 + Math.sin(u.phase * 1.3) * 0.05; },
  hammer(p, dt) { const u = p.userData; u.phase += dt * 7; u.legL.rotation.z = u.legR.rotation.z = 0; u.armR.rotation.z = -1.7 + Math.max(0, Math.sin(u.phase)) * 1.1; u.armL.rotation.z = -0.9; }
};

/* kamera orbitalna (bez zależności) */
class Orbit3D {
  constructor(cam, dom) {
    this.cam = cam; this.dom = dom; this.target = new THREE.Vector3(); this.theta = 0.8; this.phi = 1.1; this.dist = 50;
    this.minDist = 5; this.maxDist = 500; this.minPhi = 0.15; this.maxPhi = 1.52; this.auto = 0.08; this.idle = 0; this.bounds = null;
    this.onClick = null; this.onHover = null;
    let drag = null; const pts = new Map(); let pinch = null;
    const two = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
    const panBy = (dx, dy) => {
      const s = this.dist * 0.0016, fwd = new THREE.Vector3(Math.sin(this.theta), 0, Math.cos(this.theta)), right = new THREE.Vector3(fwd.z, 0, -fwd.x);
      this.target.addScaledVector(right, -dx * s).addScaledVector(fwd, -dy * s);
      if (this.bounds) { this.target.x = U.clamp(this.target.x, -this.bounds, this.bounds); this.target.z = U.clamp(this.target.z, -this.bounds, this.bounds); }
    };
    this.down = e => {
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); dom.setPointerCapture(e.pointerId); this.idle = 0;
      if (pts.size === 2) { pinch = two(); if (drag) drag.moved = true; }
      else if (pts.size === 1) drag = { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey, moved: false, touch: e.pointerType === 'touch' };
    };
    this.move = e => {
      if (pts.has(e.pointerId)) pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pts.size >= 2) {
        const n = two();
        if (pinch.d > 0 && n.d > 0) this.dist = U.clamp(this.dist * pinch.d / n.d, this.minDist, this.maxDist);
        panBy(n.x - pinch.x, n.y - pinch.y); pinch = n; this.idle = 0; return;
      }
      if (!drag) { if (this.onHover && e.pointerType !== 'touch') this.onHover(this.ndc(e)); return; }
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.abs(dx) + Math.abs(dy) < (drag.touch ? 8 : 2)) return;
      drag.x = e.clientX; drag.y = e.clientY; drag.moved = true;
      if (drag.pan) panBy(dx, dy);
      else { this.theta -= dx * 0.006; this.phi = U.clamp(this.phi - dy * 0.005, this.minPhi, this.maxPhi); }
      this.idle = 0;
    };
    this.up = e => {
      if (e.type === 'pointerup' && drag && !drag.moved && pts.size === 1 && this.onClick) this.onClick(this.ndc(e));
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      if (pts.size === 1) { const q = [...pts.values()][0]; drag = { x: q.x, y: q.y, pan: false, moved: true, touch: true }; } else if (!pts.size) drag = null;
    };
    this.wheel = e => { e.preventDefault(); this.dist = U.clamp(this.dist * (e.deltaY > 0 ? 1.12 : 1 / 1.12), this.minDist, this.maxDist); this.idle = 0; };
    this.ctx = e => e.preventDefault();
    dom.addEventListener('pointerdown', this.down); dom.addEventListener('pointermove', this.move); dom.addEventListener('pointerup', this.up); dom.addEventListener('pointercancel', this.up);
    dom.addEventListener('wheel', this.wheel, { passive: false }); dom.addEventListener('contextmenu', this.ctx);
  }
  ndc(e) { const r = this.dom.getBoundingClientRect(); return new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); }
  update(dt) {
    this.idle += dt;
    if (this.auto && this.idle > 4) this.theta += this.auto * dt;
    const c = this.cam, t = this.target;
    c.position.set(t.x + this.dist * Math.sin(this.phi) * Math.sin(this.theta), t.y + this.dist * Math.cos(this.phi), t.z + this.dist * Math.sin(this.phi) * Math.cos(this.theta));
    c.lookAt(t);
  }
  dispose() { const d = this.dom; d.removeEventListener('pointerdown', this.down); d.removeEventListener('pointermove', this.move); d.removeEventListener('pointerup', this.up); d.removeEventListener('pointercancel', this.up); d.removeEventListener('wheel', this.wheel); d.removeEventListener('contextmenu', this.ctx); }
}
