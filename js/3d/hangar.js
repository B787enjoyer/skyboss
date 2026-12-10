/* ===== Hangar 3D: podgląd floty w malowaniu linii, z pracującymi mechanikami ===== */
const Hangar = {
  idx: 0, ctx: null, plane: null, workers: [],
  open(acId) {
    const s = Game.s; if (!s.fleet.length) { alertBox('Nie masz jeszcze samolotów – kup pierwszy na Rynku.', 'Hangar'); return; }
    const i = s.fleet.findIndex(a => a.id === acId); this.idx = i >= 0 ? i : U.clamp(this.idx, 0, s.fleet.length - 1);
    this.ctx = View3D.open({ title: `🛠️ Hangar – ${s.airline.name}`, sound: 'hangar', soundVol: 0.55,
      build: ctx => this.build(ctx), frame: (dt, ctx) => this.frame(dt, ctx), close: () => { this.ctx = null; this.plane = null; this.workers = []; } });
  },
  W: 130, Dp: 110, H: 36,
  build(ctx) {
    const s = Game.s, liv = s.airline.livery;
    // rozmiar hangaru dopasowany do największej maszyny we flocie
    const big = s.fleet.map(a => Plane3D.dims(Game.model(a))).reduce((m, d) => ({ L: Math.max(m.L, d.L), span: Math.max(m.span, d.span), D: Math.max(m.D, d.D) }), { L: 0, span: 0, D: 0 });
    this.W = Math.max(100, big.span * 1.45 + 20); this.Dp = Math.max(90, big.L * 1.45 + 16); this.H = Math.max(26, big.D * 3.4 + 6);
    const { scene } = ctx, W = this.W, Dp = this.Dp, H = this.H;
    scene.background = new THREE.Color('#9fc3e6');
    scene.fog = new THREE.Fog('#9fc3e6', 160, 420);
    // światło
    scene.add(new THREE.HemisphereLight('#dfe9f5', '#3a3f45', 0.32));
    const sun = new THREE.DirectionalLight('#fff4e0', 0.75); sun.position.set(40, 110, 120); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048); const sc = Math.max(W, Dp) / 2 + 10; Object.assign(sun.shadow.camera, { left: -sc, right: sc, top: sc, bottom: -sc, near: 10, far: 400 }); sun.shadow.bias = -0.0005;
    scene.add(sun);
    for (const [x, z] of [[-30, -25], [30, -25], [-30, 25], [30, 25]]) { const p = new THREE.PointLight('#fff3d6', 0.22, 90, 1.8); p.position.set(x, H - 4, z); scene.add(p); }
    // podłoga hangaru
    const floorTex = View3D.canvasTex(1024, 1024, (g, w, h) => {
      View3D.noise(g, w, h, '#8e949a', 26, 22000);
      g.strokeStyle = 'rgba(40,40,40,.35)'; g.lineWidth = 2; for (let i = 0; i <= w; i += 128) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); }
      for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(30,30,30,${Math.random() * 0.12})`; g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 10 + Math.random() * 60, 6 + Math.random() * 30, Math.random() * 3, 0, 7); g.fill(); }
    }, [W / 32, Dp / 32]);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, Dp), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.85 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
    // żółte linie bezpieczeństwa
    const lineMat = new THREE.MeshStandardMaterial({ color: '#f2c200', roughness: 0.6 });
    const strip = (x, z, w, d) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), lineMat); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.02, z); m.receiveShadow = true; scene.add(m); };
    strip(0, 0, 0.4, Dp * 0.9); strip(-W * 0.42, 0, 0.3, Dp * 0.85); strip(W * 0.42, 0, 0.3, Dp * 0.85); strip(0, -Dp * 0.42, W * 0.84, 0.3);
    // płyta przed hangarem i trawa
    const apronTex = View3D.canvasTex(512, 512, (g, w, h) => { View3D.noise(g, w, h, '#6f757b', 22, 9000); g.strokeStyle = 'rgba(0,0,0,.3)'; for (let i = 0; i <= w; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); } }, [30, 12]);
    const apron = new THREE.Mesh(new THREE.PlaneGeometry(600, 240), new THREE.MeshStandardMaterial({ map: apronTex, roughness: 0.9 }));
    apron.rotation.x = -Math.PI / 2; apron.position.set(0, -0.02, Dp / 2 + 120); apron.receiveShadow = true; scene.add(apron);
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000), new THREE.MeshStandardMaterial({ color: '#5d7f45', roughness: 1 }));
    grass.rotation.x = -Math.PI / 2; grass.position.y = -0.05; scene.add(grass);
    const tl = strip; // linia kołowania na zewnątrz
    { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 230), lineMat); m.rotation.x = -Math.PI / 2; m.position.set(0, 0.01, Dp / 2 + 115); scene.add(m); }
    // ściany (blacha falista)
    const wallTex = View3D.canvasTex(512, 256, (g, w, h) => { for (let x = 0; x < w; x += 16) { const gr = g.createLinearGradient(x, 0, x + 16, 0); gr.addColorStop(0, '#b9c0c7'); gr.addColorStop(0.5, '#dfe4e8'); gr.addColorStop(1, '#9ea6ae'); g.fillStyle = gr; g.fillRect(x, 0, 16, h); } }, [W / 8, 2]);
    const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.55, metalness: 0.35 }); // jednostronne: z zewnątrz ściany są przezroczyste (widok „domku dla lalek”)
    const wall = (w, h, x, y, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallMat); m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = true; scene.add(m); return m; };
    wall(W, H, 0, H / 2, -Dp / 2, 0); wall(Dp, H, -W / 2, H / 2, 0, Math.PI / 2); wall(Dp, H, W / 2, H / 2, 0, -Math.PI / 2);
    wall(W, 6, 0, H - 3, Dp / 2, Math.PI);  // nadproże bramy
    // otwarte wrota (zsunięte na boki)
    const doorMat = new THREE.MeshStandardMaterial({ color: '#7d8a96', roughness: 0.5, metalness: 0.5 });
    for (const sg of [-1, 1]) { const d = new THREE.Mesh(new THREE.BoxGeometry(14, H - 6, 0.6), doorMat); d.position.set(sg * (W / 2 - 7), (H - 6) / 2, Dp / 2 + 0.8); d.castShadow = true; scene.add(d); }
    // dach + kratownice + lampy
    const roof = new THREE.Mesh(new THREE.PlaneGeometry(W, Dp), new THREE.MeshStandardMaterial({ color: '#5b6670', roughness: 0.8 }));
    const roofGrp = new THREE.Group(); scene.add(roofGrp); this.roofGrp = roofGrp;
    roof.rotation.x = Math.PI / 2; roof.position.y = H; roofGrp.add(roof);
    const steel = new THREE.MeshStandardMaterial({ color: '#d0d6db', metalness: 0.6, roughness: 0.4 });
    const lampMat = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff6d8', emissiveIntensity: 1.4 });
    for (let z = -Dp / 2 + 8; z < Dp / 2; z += 14) {
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(W, 0.5, 0.5), steel); b1.position.set(0, H - 0.4, z); roofGrp.add(b1);
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(W, 0.4, 0.4), steel); b2.position.set(0, H - 3.4, z); roofGrp.add(b2);
      for (let x = -W / 2 + 6; x < W / 2; x += 8) { const d = new THREE.Mesh(new THREE.BoxGeometry(0.25, 4.2, 0.25), steel); d.position.set(x, H - 1.9, z); d.rotation.z = 0.75 * (Math.round(x / 8) % 2 ? 1 : -1); roofGrp.add(d); }
      for (let x = -W / 2 + 15; x < W / 2; x += 25) { const l = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 0.4, 16), lampMat); l.position.set(x, H - 4, z); roofGrp.add(l); }
    }
    // baner z logo linii na tylnej ścianie
    const bannerTex = View3D.canvasTex(1024, 256, (g, w, h) => {
      g.fillStyle = liv.colors[0]; g.fillRect(0, 0, w, h); g.fillStyle = liv.colors[1]; g.fillRect(0, h * 0.82, w, h * 0.1); g.fillStyle = liv.colors[2]; g.fillRect(0, h * 0.92, w, h * 0.08);
      g.fillStyle = View3D.textOn ? View3D.textOn(liv.colors[0]) : (Plane3D.isDark(liv.colors[0]) ? '#fff' : '#111');
      g.font = 'bold 110px "Segoe UI", system-ui, sans-serif'; g.textBaseline = 'middle'; g.fillText(s.airline.name.toUpperCase(), 250, h * 0.42);
    });
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(48, 12), new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.7 }));
    banner.position.set(0, H - 12, -Dp / 2 + 0.2); scene.add(banner);
    const logo = logoData(s.airline.logo);
    if (logo) { const img = new Image(); img.onload = () => { const g = bannerTex.image.getContext('2d'); g.save(); g.beginPath(); g.arc(128, 105, 85, 0, 7); g.clip(); g.drawImage(img, 43, 20, 170, 170); g.restore(); bannerTex.needsUpdate = true; }; img.src = logo; }
    // wyposażenie
    this.equipment(scene);
    // pracownicy
    this.workers = [];
    const vests = ['#ff9800', '#c6ff00', '#ff9800', '#ffeb3b', '#ff5722', '#c6ff00'];
    for (let i = 0; i < 6; i++) { const p = View3D.person(vests[i], i % 3 ? '#ffffff' : '#ffeb3b'); scene.add(p); this.workers.push(p); }
    // samolot
    this.showPlane(ctx);
    // UI
    this.renderUI(ctx);
    ctx.orbit.auto = 0.06;
  },
  equipment(scene) {
    const M = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.6 }, o || {}));
    const add = (geo, mat, x, y, z, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = true; m.receiveShadow = true; scene.add(m); return m; };
    const W = this.W, Dp = this.Dp;
    // szafki narzędziowe wzdłuż tylnej ściany
    for (let x = -W / 2 + 6; x < -10; x += 3.2) { add(new THREE.BoxGeometry(2.8, 2, 0.9), M(x % 2 ? '#c62828' : '#1565c0'), x, 1, -Dp / 2 + 0.8); }
    for (let x = 14; x < W / 2 - 4; x += 5) add(new THREE.BoxGeometry(4, 3.2, 1.6), M('#455a64'), x, 1.6, -Dp / 2 + 1.2);
    // beczki z olejem
    for (let i = 0; i < 6; i++) add(new THREE.CylinderGeometry(0.4, 0.4, 0.9, 14), M(i % 2 ? '#1565c0' : '#f9a825', { metalness: 0.4 }), -W / 2 + 3 + (i % 3) * 0.9, 0.45, Dp / 2 - 12 - Math.floor(i / 3) * 0.9);
    // stos opon
    for (let i = 0; i < 4; i++) add(new THREE.TorusGeometry(0.55, 0.22, 10, 18), M('#111'), W / 2 - 4, 0.22 + i * 0.44, -10).rotation.x = Math.PI / 2;
    // gaśnice
    for (const [x, z] of [[-W / 2 + 0.6, -20], [W / 2 - 0.6, 20], [-W / 2 + 0.6, 25]]) add(new THREE.CylinderGeometry(0.15, 0.15, 0.7, 10), M('#d50000'), x, 0.35, z);
    // wózki narzędziowe
    this.carts = [];
    for (const [x, z] of [[-18, 14], [16, -8]]) {
      const g = new THREE.Group(); g.position.set(x, 0, z);
      const b = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 0.7), M('#d32f2f', { metalness: 0.3 })); b.position.y = 0.65; g.add(b);
      for (const [wx, wz] of [[-0.55, -0.28], [0.55, -0.28], [-0.55, 0.28], [0.55, 0.28]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 10), M('#222')); w.rotation.x = Math.PI / 2; w.position.set(wx, 0.1, wz); g.add(w); }
      g.traverse(o => { if (o.isMesh) o.castShadow = true; }); scene.add(g); this.carts.push(g);
    }
    // ciągnik samolotowy
    const tug = new THREE.Group();
    const tb = new THREE.Mesh(new THREE.BoxGeometry(5, 1.3, 2.6), M('#fbc02d', { metalness: 0.2 })); tb.position.y = 1.1; tug.add(tb);
    const tc = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.2, 2.2), M('#263238', { roughness: 0.2, metalness: 0.4 })); tc.position.set(-1.4, 2.3, 0); tug.add(tc);
    for (const [wx, wz] of [[-1.7, -1.3], [1.7, -1.3], [-1.7, 1.3], [1.7, 1.3]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.5, 16), M('#111')); w.rotation.x = Math.PI / 2; w.position.set(wx, 0.55, wz); tug.add(w); }
    tug.traverse(o => { if (o.isMesh) o.castShadow = true; }); scene.add(tug); this.tug = tug;
    // podest roboczy (rusztowanie) – ustawiany przy silniku
    const plat = new THREE.Group(), pm = M('#f9a825', { metalness: 0.5 });
    for (const [x, z] of [[-1.2, -1], [1.2, -1], [-1.2, 1], [1.2, 1]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3, 0.12), pm); l.position.set(x, 1.5, z); plat.add(l); }
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 2.2), M('#607d8b', { metalness: 0.5 })); deck.position.y = 3; plat.add(deck);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.06, 0.06), pm); rail.position.set(0, 4, 1.1); plat.add(rail);
    const rail2 = rail.clone(); rail2.position.z = -1.1; plat.add(rail2);
    for (let i = 0; i < 6; i++) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.9), pm); st.position.set(1.6 + i * 0.25, 0.5 * i + 0.3, 0); plat.add(st); }
    plat.traverse(o => { if (o.isMesh) o.castShadow = true; }); scene.add(plat); this.platform = plat;
    // pachołki
    this.cones = [];
    for (let i = 0; i < 6; i++) { const c = add(new THREE.ConeGeometry(0.22, 0.7, 12), M('#ff6d00'), 0, 0.35, 0); this.cones.push(c); }
  },
  showPlane(ctx) {
    const s = Game.s, ac = s.fleet[this.idx]; if (!ac) return;
    if (this.plane) { ctx.scene.remove(this.plane); Plane3D.dispose(this.plane); }
    const m = Game.model(ac);
    const p = Plane3D.build(m, s.airline.livery, logoData(s.airline.logo), s.airline.name);
    p.rotation.y = -Math.PI / 2; // nos w stronę bramy
    ctx.scene.add(p); this.plane = p;
    const u = p.userData, L = u.L * p.scale.x, S = u.span * p.scale.x;
    ctx.orbit.target.set(0, u.H * p.scale.x * 0.32, 0);
    ctx.orbit.dist = Math.max(L, S) * 1.05 + 8; ctx.orbit.minDist = 4; ctx.orbit.maxDist = Math.max(this.W, this.Dp) * 1.6; ctx.orbit.bounds = this.W / 2;
    ctx.orbit.maxPhi = 1.5;
    // rozstaw wyposażenia względem samolotu
    this.tug.position.set(0, 0, L / 2 + 5); this.tug.rotation.y = Math.PI / 2;
    this.platform.position.set(-S * 0.17 - 3, 0, L * 0.08); this.platform.visible = u.D > 2.4;
    const conePos = [[S / 2 + 1, -L * 0.05], [-S / 2 - 1, -L * 0.05], [S * 0.25, L / 2 + 1], [-S * 0.25, L / 2 + 1], [0, -L / 2 - 2], [S * 0.15, -L / 2 - 1.5]];
    this.cones.forEach((c, i) => c.position.set(conePos[i][0], 0.35, conePos[i][1]));
    this.dims = { L, S, D: u.D * p.scale.x, H: u.H * p.scale.x };
  },
  frame(dt, ctx) {
    if (this.roofGrp) this.roofGrp.visible = ctx.camera.position.y < this.H - 2;
    if (this.plane) this.plane.userData.update(dt);
    const d = this.dims || { L: 30, S: 30, D: 3, H: 8 }, t = performance.now() / 1000;
    const w = this.workers; if (!w.length) return;
    // 0: obchód dookoła samolotu
    { const a = t * 0.12, rx = d.S / 2 + 4, rz = d.L / 2 + 5, p = w[0]; p.position.set(Math.cos(a) * rx, 0, Math.sin(a) * rz); p.rotation.y = -a; View3D.walk(p, dt, 1); }
    // 1: na podeście przy silniku – młotek
    { const p = w[1]; p.visible = this.platform.visible; p.position.set(this.platform.position.x, 3.06, this.platform.position.z); p.rotation.y = Math.PI / 2; View3D.hammer(p, dt); }
    // 2: chodzi wzdłuż szafek
    { const p = w[2], k = (Math.sin(t * 0.18) + 1) / 2, x = -this.W / 2 + 8 + k * 40; p.position.set(x, 0, -this.Dp / 2 + 3); p.rotation.y = Math.cos(t * 0.18) > 0 ? 0 : Math.PI; View3D.walk(p, dt, 1); }
    // 3: pod kadłubem – inspekcja
    { const p = w[3]; p.position.set(2, 0, -d.L * 0.1); p.rotation.y = 0.5; View3D.idle(p, dt); p.userData.armR.rotation.z = -2.2 + Math.sin(t * 2) * 0.1; }
    // 4: pcha wózek
    { const p = w[4], c = this.carts[0], a = t * 0.08, r = Math.max(14, d.S * 0.42); c.position.set(Math.cos(a + 3) * r, 0, Math.sin(a + 3) * (d.L * 0.45 + 6)); const n = Math.cos(a + 3 + 0.05) * r, m = Math.sin(a + 3 + 0.05) * (d.L * 0.45 + 6); c.lookAt(n, 0, m); c.rotateY(Math.PI / 2);
      p.position.copy(c.position); p.rotation.copy(c.rotation); p.translateX(-1.3); View3D.walk(p, dt, 0.8); p.userData.armL.rotation.z = p.userData.armR.rotation.z = -1.1; }
    // 5: przy ciągniku
    { const p = w[5]; p.position.set(this.tug.position.x + 2.2, 0, this.tug.position.z + 1); p.rotation.y = Math.PI; View3D.idle(p, dt); }
  },
  renderUI(ctx) {
    const s = Game.s, ac = s.fleet[this.idx], m = Game.model(ac), ui = ctx.ui;
    ui.innerHTML = '';
    let st = ac.status === 'flying' ? `✈️ teraz w locie ${ac.from} → ${ac.to} (podgląd)` : ac.status === 'maint' ? '🔧 w serwisie' : ac.status === 'broken' ? '💥 awaria' : `🅿️ na ziemi w ${ac.at}`;
    const r = Game.route(ac.routeId);
    ui.append(el('div', { class: 'v3card' },
      el('button', { class: 'v3nav', disabled: s.fleet.length < 2, onclick: () => this.step(-1) }, '◀'),
      el('div', { class: 'grow' },
        el('div', {}, el('b', { style: 'font-size:18px' }, ac.reg), ' ', el('span', { class: 'muted' }, `${m.name} · ${this.idx + 1}/${s.fleet.length}`)),
        el('div', { class: 'small' }, st, ' · ', r ? `trasa ${r.from} ⇄ ${r.to}` : 'bez trasy', ' · stan techniczny ', el('b', { class: ac.condition > 60 ? 'good' : ac.condition > 35 ? '' : 'bad' }, ac.condition.toFixed(0) + '%'),
          ` · ${U.num(ac.hours, 0)} h nalotu`),
        el('div', { class: 'row small', style: 'margin-top:6px' },
          el('button', { class: 'small', onclick: () => UI.repaintDialog(() => this.showPlane(ctx)) }, '🎨 Malowanie'),
          el('button', { class: 'small', disabled: ac.status === 'maint' || ac.status === 'broken' || ac.condition > 99, onclick: () => UI.serviceDialog(ac) }, '🔧 Serwis…'),
          m.type !== 'cargo' ? el('button', { class: 'small', onclick: () => UI.cabinDialog(ac) }, '💺 Kabina…') : null,
          el('label', { class: 'small' }, el('input', { type: 'checkbox', checked: (this.plane?.userData.propSpeed || 0) > 5, onchange: e => { if (this.plane) this.plane.userData.propSpeed = e.target.checked ? 40 : 0.6; } }), ' Silniki na próbie'))),
      el('button', { class: 'v3nav', disabled: s.fleet.length < 2, onclick: () => this.step(1) }, '▶')));
  },
  step(d) {
    const s = Game.s; this.idx = (this.idx + d + s.fleet.length) % s.fleet.length;
    if (this.ctx) { this.showPlane(this.ctx); this.renderUI(this.ctx); }
  }
};
