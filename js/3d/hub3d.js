/* ===== Hub 3D: lotnisko z prawdziwym układem pasów + rozbudowa terminali, gate'ów i zaplecza =====
   Pasy startowe pochodzą z bazy OurAirports (js/data/runways.js) i NIE są zmieniane.
   Terminal i reszta zabudowy stawiane są automatycznie w wolnym miejscu obok pasów.        */
const Hub3D = {
  iata: null, ctx: null, sel: null, preview: null, groups: {}, ghosts: [], cranes: [], site: null, mover: null,
  open(iata) {
    if (!Game.s.hubs.includes(iata)) return;
    Hubs.ensure(iata);
    if (!View3D.available()) { HubUI.modal(iata); return; }
    this.iata = iata; this.sel = 'terminal'; this.preview = null;
    this.ctx = View3D.open({ title: `🏗️ Hub ${iata} – ${AP[iata].city}`, sound: Hubs.get(iata).build ? 'construction' : null, soundVol: 0.45,
      build: ctx => this.build(ctx), frame: (dt, ctx) => this.frame(dt, ctx),
      close: () => { this.ctx = null; this.groups = {}; this.ghosts = []; this.cranes = []; this.mover = null; Game.off && Game.off('change', this._onChange); } });
    if (this.ctx) { this._onChange = () => this.refresh(); this.lastBuildState = JSON.stringify(Hubs.get(iata)); }
  },
  /* ---------- geometria lotniska ---------- */
  runways(iata) {
    const list = (typeof RUNWAYS !== 'undefined' && RUNWAYS[iata]) || [];
    if (list.length) return list.map(r => ({ x1: r[0], y1: r[1], x2: r[2], y2: r[3], w: Math.max(30, r[4]), name: r[5] }));
    return [{ x1: -1500, y1: 0, x2: 1500, y2: 0, w: 45, name: '09/27' }];
  },
  segDist(px, py, r) {
    const dx = r.x2 - r.x1, dy = r.y2 - r.y1, l2 = dx * dx + dy * dy;
    const t = U.clamp(((px - r.x1) * dx + (py - r.y1) * dy) / l2, 0, 1);
    return Math.hypot(px - (r.x1 + t * dx), py - (r.y1 + t * dy));
  },
  /* wybór miejsca na terminal: najbliżej punktu odniesienia, z dala od pasów, równolegle do najbliższego pasa */
  findSite(rws) {
    const tries = [{ u: 950, w0: -300, w1: 480, clear: 160 }, { u: 620, w0: -240, w1: 360, clear: 130 }, { u: 420, w0: -200, w1: 280, clear: 110 }];
    for (const T of tries) {
      let best = null;
      for (let gx = -4200; gx <= 4200; gx += 120) for (let gy = -4200; gy <= 4200; gy += 120) {
        // najbliższy pas wyznacza orientację
        let nr = null, nd = 1e9; for (const r of rws) { const d = this.segDist(gx, gy, r); if (d < nd) { nd = d; nr = r; } }
        if (nd < T.w1 + 150 || nd > 2600) continue;
        let ax = nr.x2 - nr.x1, ay = nr.y2 - nr.y1; const al = Math.hypot(ax, ay); ax /= al; ay /= al;
        // normalna w stronę pasa
        let nx = -ay, ny = ax;
        const t = ((nr.x1 - gx) * nx + (nr.y1 - gy) * ny); if (t < 0) { nx = -nx; ny = -ny; }
        let ok = true;
        for (const u of [-T.u, -T.u / 2, 0, T.u / 2, T.u]) { for (const w of [T.w0, 0, T.w1 / 2, T.w1]) {
          const px = gx + u * ax + w * nx, py = gy + u * ay + w * ny;
          for (const r of rws) if (this.segDist(px, py, r) < T.clear + r.w / 2) { ok = false; break; }
          if (!ok) break; } if (!ok) break; }
        if (!ok) continue;
        const score = Math.hypot(gx, gy) + nd * 0.6;
        if (!best || score < best.score) best = this.orient({ x: gx, y: gy, ax, ay, nx, ny, score, runway: nr, rdist: nd, T });
      }
      if (best) return best;
    }
    const r = rws[0]; let ax = r.x2 - r.x1, ay = r.y2 - r.y1; const al = Math.hypot(ax, ay); ax /= al; ay /= al;
    return this.orient({ x: (r.x1 + r.x2) / 2 - ay * 900, y: (r.y1 + r.y2) / 2 + ax * 900, ax, ay, nx: ay, ny: -ax, runway: r, rdist: 900, T: tries[2] });
  },
  /* układ prawoskrętny: oś u odwracamy tak, by u × góra = w (wtedy grupa to czysty obrót, bez lustra) */
  orient(S) { if (Math.abs(S.nx - S.ay) > 1e-6 || Math.abs(S.ny + S.ax) > 1e-6) { S.ax = -S.ax; S.ay = -S.ay; } return S; },
  /* lokalny układ terminala (u wzdłuż pasa, w w stronę pasa) -> świat three (x = wschód, z = −północ) */
  P(u, w, y = 0) { const S = this.site; return new THREE.Vector3(S.x + u * S.ax + w * S.nx, y, -(S.y + u * S.ay + w * S.ny)); },
  heading() { const S = this.site; return Math.atan2(S.ax, -S.ay); },   // obrót grupy tak, by lokalne +x = u, +z = w
  frameGroup() { const g = new THREE.Group(), S = this.site; g.position.set(S.x, 0, -S.y); const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(S.ax, 0, -S.ay), new THREE.Vector3(0, 1, 0), new THREE.Vector3(S.nx, 0, -S.ny)); g.quaternion.setFromRotationMatrix(m); return g; },
  /* ---------- tekstury i materiały ---------- */
  mats() {
    if (this._m) return this._m;
    const glass = View3D.canvasTex(256, 128, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#9fd3ff'); gr.addColorStop(1, '#2f6d9e'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(255,255,255,.35)'; for (let x = 0; x < w; x += 16) g.fillRect(x, 0, 2, h); for (let y = 0; y < h; y += 32) g.fillRect(0, y, w, 2);
      g.fillStyle = 'rgba(255,240,200,.25)'; for (let i = 0; i < 30; i++) g.fillRect(Math.random() * w, Math.random() * h, 14, 30);
    }, [1, 1]);
    const conc = View3D.canvasTex(512, 512, (g, w, h) => { View3D.noise(g, w, h, '#b9bdc1', 20, 9000); g.strokeStyle = 'rgba(0,0,0,.18)'; for (let i = 0; i <= w; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); } }, [1, 1]);
    const asph = View3D.canvasTex(256, 256, (g, w, h) => View3D.noise(g, w, h, '#3c4146', 22, 5000), [1, 1]);
    const grass = View3D.canvasTex(512, 512, (g, w, h) => { View3D.noise(g, w, h, '#5f7d45', 30, 26000); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '120,140,70' : '70,95,50'},.25)`; g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 30 + Math.random() * 80, 20 + Math.random() * 50, Math.random() * 3, 0, 7); g.fill(); } }, [60, 60]);
    const M = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.7 }, o || {}));
    this._m = { glass, conc, asph, grass, M,
      roof: M('#e7ebee', { roughness: 0.5, metalness: 0.3 }), white: M('#f2f4f6'), steel: M('#aeb8c1', { metalness: 0.6, roughness: 0.35 }),
      dark: M('#30363c'), yellow: M('#f2c200'), bridge: M('#d9dee3', { metalness: 0.4, roughness: 0.4 }), gold: M('#d4a72c', { metalness: 0.7, roughness: 0.3 }) };
    return this._m;
  },
  glassMat(len, h) { const t = this.mats().glass.clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(Math.max(1, len / 24), Math.max(1, h / 12)); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.15, metalness: 0.5, emissive: '#0d2236', emissiveIntensity: 0.4 }); },
  box(w, h, d, mat, x, y, z, parent, top) {
    const g = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(g, top ? [mat, mat, top, top, mat, mat] : mat);
    mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
  },
  runwayTex(r, len) {
    const ppm = Math.min(1.4, 4096 / len), W = Math.round(r.w * ppm * 1.6), H = Math.round(len * ppm);
    const [a, b] = r.name.split('/');
    return View3D.canvasTex(Math.max(32, W), Math.max(64, H), (g, w, h) => {
      View3D.noise(g, w, h, '#33383d', 26, Math.min(60000, w * h / 6));
      const m = v => v * ppm, cx = w / 2, rw = r.w * ppm, x0 = cx - rw / 2;
      g.fillStyle = 'rgba(245,245,245,.9)';
      g.fillRect(x0, 0, m(0.9), h); g.fillRect(x0 + rw - m(0.9), 0, m(0.9), h);      // krawędzie
      for (let y = m(400); y < h - m(400); y += m(50)) g.fillRect(cx - m(0.45), y, m(0.9), m(30)); // oś
      const keys = y0 => { const n = r.w >= 45 ? 16 : 12, sw = (rw - m(6)) / (n * 2); for (let i = 0; i < n; i++) g.fillRect(x0 + m(3) + i * sw * 2 + sw / 2, y0, sw, m(30)); };
      keys(m(6)); keys(h - m(36));
      for (const y0 of [m(400), h - m(445)]) { g.fillRect(cx - m(9), y0, m(6), m(45)); g.fillRect(cx + m(3), y0, m(6), m(45)); }
      for (const y0 of [m(150), m(300), h - m(180), h - m(330)]) { g.fillRect(cx - m(9), y0, m(3), m(22)); g.fillRect(cx + m(6), y0, m(3), m(22)); }
      g.font = `bold ${Math.max(10, m(18))}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      if (a) { g.save(); g.translate(cx, m(60)); g.rotate(Math.PI); g.fillText(a, 0, 0); g.restore(); }
      if (b) { g.fillText(b, cx, h - m(60)); }
    });
  },
  /* ---------- scena ---------- */
  build(ctx) {
    this.ctx = ctx; const { scene } = ctx, iata = this.iata, Mt = this.mats();
    ctx.camera.near = 4; ctx.camera.far = 30000; ctx.camera.updateProjectionMatrix();
    const rws = this.runways(iata);
    this.site = this.findSite(rws);
    const S = this.site;
    scene.background = new THREE.Color('#a9cdee'); scene.fog = new THREE.Fog('#a9cdee', 4000, 14000);
    scene.add(new THREE.HemisphereLight('#e7f0fa', '#4d5a3c', 0.55));
    const sun = new THREE.DirectionalLight('#fff3dd', 0.95); sun.position.set(S.x + 900, 1600, -S.y + 700); sun.target.position.set(S.x, 0, -S.y);
    sun.castShadow = true; { const sm = matchMedia('(pointer: coarse)').matches ? 2048 : 4096; sun.shadow.mapSize.set(sm, sm); } Object.assign(sun.shadow.camera, { left: -1300, right: 1300, top: 1300, bottom: -1300, near: 100, far: 4000 }); sun.shadow.bias = -0.0008;
    scene.add(sun, sun.target);
    // ziemia
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(18000, 18000), new THREE.MeshStandardMaterial({ map: Mt.grass, roughness: 1 }));
    grass.rotation.x = -Math.PI / 2; grass.receiveShadow = true; scene.add(grass);
    // pasy startowe (prawdziwy układ!)
    this.rws = [];
    for (const r of rws) {
      const dx = r.x2 - r.x1, dz = -(r.y2 - r.y1), len = Math.hypot(dx, dz);
      const grp = new THREE.Group(); grp.position.set((r.x1 + r.x2) / 2, 0, -(r.y1 + r.y2) / 2); grp.rotation.y = Math.atan2(dx, dz);
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(r.w * 3.2, len + 120), new THREE.MeshStandardMaterial({ color: '#6f8c53', roughness: 1 }));
      strip.rotation.x = -Math.PI / 2; strip.position.y = 0.3; strip.receiveShadow = true; grp.add(strip);
      const rw = new THREE.Mesh(new THREE.PlaneGeometry(r.w * 1.6, len), new THREE.MeshStandardMaterial({ map: this.runwayTex(r, len), roughness: 0.85 }));
      rw.rotation.x = -Math.PI / 2; rw.position.y = 0.7; rw.receiveShadow = true; grp.add(rw);
      // światła krawędziowe (co 60 m)
      const lm = new THREE.MeshBasicMaterial({ color: '#fff7d0' });
      const n = Math.floor(len / 60), geo = new THREE.SphereGeometry(0.9, 6, 4), inst = new THREE.InstancedMesh(geo, lm, (n + 1) * 2); let k = 0; const mtx = new THREE.Matrix4();
      for (let i = 0; i <= n; i++) for (const sx of [-1, 1]) { mtx.makeTranslation(sx * r.w * 0.82, 0.8, -len / 2 + i * len / n); inst.setMatrixAt(k++, mtx); }
      grp.add(inst);
      scene.add(grp);
      this.rws.push({ r, len, grp, dx, dz });
    }
    // drogi kołowania: równoległa do najbliższego pasa + łączniki
    const nr = S.runway, ndx = nr.x2 - nr.x1, ndy = nr.y2 - nr.y1, nlen = Math.hypot(ndx, ndy);
    const taxi = new THREE.MeshStandardMaterial({ map: Mt.asph, color: '#8d9399', roughness: 0.9 });
    const side = Math.sign((S.x - nr.x1) * (-ndy) + (S.y - nr.y1) * ndx) || 1;
    const off = Math.min(220, S.rdist * 0.45);
    const tx = (nr.x1 + nr.x2) / 2 + (-ndy / nlen) * off * side, ty = (nr.y1 + nr.y2) / 2 + (ndx / nlen) * off * side;
    const tg = new THREE.Group(); tg.position.set(tx, 0, -ty); tg.rotation.y = Math.atan2(ndx, -ndy);
    const tp = new THREE.Mesh(new THREE.PlaneGeometry(23, nlen * 0.92), taxi); tp.rotation.x = -Math.PI / 2; tp.position.y = 0.55; tp.receiveShadow = true; tg.add(tp);
    const tl = new THREE.Mesh(new THREE.PlaneGeometry(0.6, nlen * 0.92), Mt.yellow); tl.rotation.x = -Math.PI / 2; tl.position.y = 0.75; tg.add(tl);
    for (const f of [-0.45, 0, 0.45]) { const c = new THREE.Mesh(new THREE.PlaneGeometry(off + 10, 23), taxi); c.rotation.x = -Math.PI / 2; c.position.set(-side * (off / 2) * 1, 0.5, f * nlen); tg.add(c); }
    scene.add(tg);
    this.taxiLine = { tx, ty };
    // płyta postojowa + łącznik do drogi kołowania
    const ft = this.frameGroup(); scene.add(ft); this.ft = ft;
    this.apronDepth = S.T.w1 + 40; this.taxiMat = taxi; this.taxiOff = off;
    // strona miejska: droga, parking, samochody
    const road = new THREE.Mesh(new THREE.PlaneGeometry(1600, 26), new THREE.MeshStandardMaterial({ map: Mt.asph, roughness: 0.9 })); road.rotation.x = -Math.PI / 2; road.position.set(0, 0.4, -150); ft.add(road);
    const park = new THREE.Mesh(new THREE.PlaneGeometry(260, 80), new THREE.MeshStandardMaterial({ map: Mt.asph, color: '#9aa0a6', roughness: 0.9 })); park.rotation.x = -Math.PI / 2; park.position.set(-60, 0.42, -215); park.receiveShadow = true; ft.add(park);
    const cars = new THREE.InstancedMesh(new THREE.BoxGeometry(4.4, 1.5, 1.9), new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.4 }), 96); const mtx = new THREE.Matrix4(), col = new THREE.Color();
    for (let i = 0; i < 96; i++) { mtx.makeRotationY(Math.PI / 2); mtx.setPosition(-180 + (i % 24) * 10, 1.2, -245 + Math.floor(i / 24) * 18); cars.setMatrixAt(i, mtx); cars.setColorAt(i, col.set(U.pick(['#e0e0e0', '#212121', '#9e9e9e', '#1565c0', '#c62828', '#ffffff', '#455a64']))); }
    cars.castShadow = true; ft.add(cars);
    // wieża kontroli lotów
    this.tower(ft);
    // zabudowa wg poziomów
    this.rebuildAll();
    // samolot startujący z najdłuższego pasa
    this.setupMover(scene);
    // kamera
    const c = this.P(0, 120);
    ctx.orbit.target.copy(c); ctx.orbit.dist = 700; ctx.orbit.phi = 0.95; ctx.orbit.theta = this.heading() + 0.6;
    ctx.orbit.minDist = 60; ctx.orbit.maxDist = 9000; ctx.orbit.bounds = null; ctx.orbit.auto = 0.02; ctx.orbit.maxPhi = 1.45;
    ctx.orbit.onClick = ndc => this.pickAt(ndc);
    // UI
    ctx.tools.append(el('button', { class: 'small', onclick: () => this.focus('terminal') }, '🎯 Terminal'), el('button', { class: 'small', onclick: () => { ctx.orbit.target.copy(this.P(0, 0)); ctx.orbit.dist = 5200; ctx.orbit.phi = 0.5; } }, '🗺️ Całe lotnisko'));
    ctx.tools.append(el('span', { class: 'small muted', style: 'align-self:center' }, `Pasy: ${rws.map(r => r.name).join(', ')} (prawdziwy układ)`));
    this.renderUI();
  },
  tower(ft) {
    const Mt = this.mats(), g = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(4, 5.5, 62, 16), Mt.white); shaft.position.y = 31; g.add(shaft);
    const cab = new THREE.Mesh(new THREE.CylinderGeometry(10, 8, 9, 12), this.glassMat(60, 9)); cab.position.y = 67; g.add(cab);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 1.5, 12), Mt.roof); roof.position.y = 72.5; g.add(roof);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 12, 6), Mt.steel); ant.position.y = 79; g.add(ant);
    const radar = new THREE.Mesh(new THREE.BoxGeometry(10, 1.6, 1), Mt.steel); radar.position.y = 85; g.add(radar); this.radar = radar;
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    g.position.set(-260, 0, 330); ft.add(g);
  },
  /* ---------- obiekty wg poziomu ---------- */
  terminalDims(L) { return { len: 120 + 100 * L, dep: 55 + 10 * L, h: 15 + 3 * L, piers: Math.max(0, L - 2), pierLen: 150 + 45 * L }; },
  standSlots(T) {
    const d = this.terminalDims(T), slots = [];
    const pu = d.piers === 1 ? [0] : d.piers === 2 ? [-d.len * 0.28, d.len * 0.28] : d.piers === 3 ? [-d.len * 0.36, 0, d.len * 0.36] : [];
    for (let u = -d.len / 2 + 40; u <= d.len / 2 - 40; u += 72) if (pu.every(p => Math.abs(u - p) > 125)) slots.push({ u, w: 50, rot: 0, bridge: true, bu: u, bw: 0 });
    for (const p of pu) for (let w = 80; w <= d.pierLen - 10; w += 70) for (const sg of [-1, 1]) slots.push({ u: p + sg * 70, w, rot: sg * Math.PI / 2, bridge: true, bu: p + sg * 18, bw: w });
    // stanowiska zdalne (autobusy) na końcu płyty
    const far = Math.max(d.pierLen + 110, 170);
    for (let u = -420; u <= 420; u += 70) slots.push({ u, w: far, rot: 0, bridge: false });
    return { slots: slots.filter(s => !d.piers || s.bridge || true), pu, d };
  },
  buildTerminal(L, ghost) {
    const Mt = this.mats(), g = new THREE.Group(), d = this.terminalDims(L);
    this.box(d.len, d.h, d.dep, this.glassMat(d.len, d.h), 0, d.h / 2, -d.dep / 2, g, Mt.roof);
    // falisty dach
    const rg = new THREE.CylinderGeometry(d.dep * 0.9, d.dep * 0.9, d.len + 10, 32, 1, false, -0.6, 1.2); rg.rotateZ(Math.PI / 2);
    const roof = new THREE.Mesh(rg, Mt.roof); roof.scale.set(1, 0.25, 1); roof.position.set(0, d.h - 1, -d.dep / 2); roof.castShadow = true; g.add(roof);
    // podjazd od strony miasta
    this.box(d.len * 0.8, 1.2, 14, Mt.white, 0, 7, -d.dep - 7, g);
    for (let u = -d.len * 0.38; u <= d.len * 0.38; u += 30) this.box(1.2, 7, 1.2, Mt.steel, u, 3.5, -d.dep - 12, g);
    // pirsy
    const pu = d.piers === 1 ? [0] : d.piers === 2 ? [-d.len * 0.28, d.len * 0.28] : d.piers === 3 ? [-d.len * 0.36, 0, d.len * 0.36] : [];
    for (const p of pu) { this.box(36, 12, d.pierLen, this.glassMat(d.pierLen, 12), p, 6, d.pierLen / 2, g, Mt.roof); this.box(40, 1.2, d.pierLen + 4, Mt.roof, p, 12.6, d.pierLen / 2, g); }
    // napis z nazwą linii na dachu
    if (!ghost) {
      const s = Game.s, liv = s.airline.livery;
      const t = View3D.canvasTex(1024, 128, (c, w, h) => { c.fillStyle = liv.colors[0]; c.fillRect(0, 0, w, h); c.fillStyle = Plane3D.isDark(liv.colors[0]) ? '#fff' : '#111'; c.font = 'bold 84px "Segoe UI", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(`${s.airline.name.toUpperCase()} · ${this.iata}`, w / 2, h / 2 + 4); });
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(d.len * 0.6, 160), 20), new THREE.MeshStandardMaterial({ map: t, emissive: '#222', roughness: 0.6 }));
      sign.position.set(0, d.h + 6, 0.5); g.add(sign);
      const sign2 = sign.clone(); sign2.rotation.y = Math.PI; sign2.position.z = -d.dep - 0.5; g.add(sign2);
    }
    return g;
  },
  buildGates(G, T, ghostFrom = 0) {
    const Mt = this.mats(), g = new THREE.Group(), count = HUB_UPG.gates.count[G], { slots, d } = this.standSlots(T);
    const used = slots.slice(0, count);
    used.forEach((s, i) => {
      if (i < ghostFrom) return;
      const sg = new THREE.Group(); sg.position.set(s.u, 0, s.w); sg.rotation.y = s.rot; g.add(sg);
      // oznakowanie stanowiska
      const ln = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 60), Mt.yellow); ln.rotation.x = -Math.PI / 2; ln.position.set(0, 0.9, 22); sg.add(ln);
      const st = new THREE.Mesh(new THREE.PlaneGeometry(10, 0.8), Mt.yellow); st.rotation.x = -Math.PI / 2; st.position.set(0, 0.9, -6); sg.add(st);
      if (s.bridge) { // rękaw
        const tube = this.box(4.2, 4, 40, Mt.bridge, 0, 5.5, -26, sg); tube.rotation.y = 0.08;
        this.box(1, 5, 1, Mt.steel, 0.8, 2.5, -12, sg);
        const rot = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.5, 5, 12), Mt.bridge); rot.position.set(-3, 5.5, -45); sg.add(rot);
      } else { const bus = this.box(12, 3.2, 2.6, Mt.M('#1e88e5'), 14, 1.7, -4, sg); bus.rotation.y = 0.3; }
      sg.userData.stand = i;
    });
    g.userData.slots = used;
    return g;
  },
  buildLounge(l) {
    const Mt = this.mats(), g = new THREE.Group(); if (!l) return g;
    const d = this.terminalDims(Hubs.lvl(this.iata, 'terminal'));
    for (let i = 0; i < l; i++) {
      const x = -d.len * 0.3 + i * 48;
      this.box(40, 6, 24, this.glassMat(40, 6), x, d.h + 3, -d.dep * 0.5, g, Mt.gold);
      this.box(42, 0.8, 26, Mt.gold, x, d.h + 6.4, -d.dep * 0.5, g);
      for (let k = 0; k < 4; k++) { const tr = new THREE.Mesh(new THREE.SphereGeometry(2.2, 8, 6), Mt.M('#2e7d32')); tr.position.set(x - 14 + k * 9, d.h + 2, -d.dep * 0.5 + 15); g.add(tr); }
    }
    return g;
  },
  buildMRO(l) {
    const Mt = this.mats(), g = new THREE.Group(), d = this.terminalDims(Hubs.lvl(this.iata, 'terminal'));
    for (let i = 0; i < l; i++) {
      const x = d.len / 2 + 170 + i * 115;
      this.box(95, 22, 80, Mt.M('#cfd8dc', { metalness: 0.4, roughness: 0.5 }), x, 11, 60, g);
      const rg = new THREE.CylinderGeometry(47.5, 47.5, 80, 24, 1, false, -Math.PI / 2, Math.PI); rg.rotateX(Math.PI / 2);
      const roof = new THREE.Mesh(rg, Mt.M('#90a4ae', { metalness: 0.5, roughness: 0.4 })); roof.scale.y = 0.25; roof.position.set(x, 22, 60); roof.castShadow = true; g.add(roof);
      this.box(80, 18, 0.6, Mt.M('#607d8b', { metalness: 0.6 }), x, 9, 100.4, g);
      const t = View3D.canvasTex(512, 64, (c, w, h) => { c.fillStyle = '#263238'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = 'bold 40px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(`MRO ${Game.s.airline.code} ${i + 1}`, w / 2, h / 2); });
      const sgn = new THREE.Mesh(new THREE.PlaneGeometry(40, 5), new THREE.MeshStandardMaterial({ map: t })); sgn.position.set(x, 26, 100.8); g.add(sgn);
    }
    return g;
  },
  buildCargo(l) {
    const Mt = this.mats(), g = new THREE.Group(), d = this.terminalDims(Hubs.lvl(this.iata, 'terminal'));
    const cols = ['#c62828', '#1565c0', '#2e7d32', '#ef6c00', '#6a1b9a', '#455a64'];
    for (let i = 0; i < l; i++) {
      const x = -d.len / 2 - 190 - i * 140;
      this.box(120, 16, 64, Mt.M('#eceff1'), x, 8, 40, g, Mt.M('#78909c'));
      for (let k = 0; k < 18; k++) this.box(6, 2.6, 2.6, Mt.M(U.pick(cols), { metalness: 0.4 }), x - 50 + (k % 9) * 12, 1.3 + Math.floor(k / 9) * 2.7, 86, g);
    }
    return g;
  },
  buildFuel(l) {
    const Mt = this.mats(), g = new THREE.Group(), d = this.terminalDims(Hubs.lvl(this.iata, 'terminal'));
    for (let i = 0; i < l * 3; i++) {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(12, 12, 14, 24), Mt.M('#eceff1', { metalness: 0.4, roughness: 0.4 })); t.position.set(d.len / 2 + 120 + (i % 3) * 30, 7, -230 - Math.floor(i / 3) * 32); t.castShadow = true; g.add(t);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(12.2, 12.2, 0.6, 24), Mt.M('#c62828')); top.position.set(t.position.x, 14.2, t.position.z); g.add(top);
    }
    return g;
  },
  builder(key, lvl, opts = {}) {
    const T = Hubs.lvl(this.iata, 'terminal');
    if (key === 'terminal') return this.buildTerminal(lvl, opts.ghost);
    if (key === 'gates') return this.buildGates(lvl, Math.max(T, opts.T || T), opts.ghostFrom || 0);
    if (key === 'lounge') return this.buildLounge(lvl);
    if (key === 'mro') return this.buildMRO(lvl);
    if (key === 'cargo') return this.buildCargo(lvl);
    if (key === 'fuel') return this.buildFuel(lvl);
    return new THREE.Group();
  },
  tag(g, key) { g.traverse(o => { o.userData.key = key; }); g.userData.key = key; return g; },
  ghostify(g, color) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, depthWrite: false });
    const lm = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85 });
    const meshes = []; g.traverse(o => { if (o.isMesh) meshes.push(o); });
    for (const o of meshes) { o.material = mat; o.castShadow = false; o.receiveShadow = false; if (o.geometry && !o.isInstancedMesh) o.add(new THREE.LineSegments(new THREE.EdgesGeometry(o.geometry, 25), lm)); }
    return g;
  },
  rebuildAll() {
    const ft = this.ft, h = Hubs.get(this.iata);
    for (const k in this.groups) { ft.remove(this.groups[k]); }
    for (const gh of this.ghosts) ft.remove(gh); this.ghosts = []; this.cranes = [];
    this.groups = {};
    for (const key of Hubs.KEYS) { const g = this.tag(this.builder(key, h[key]), key); ft.add(g); this.groups[key] = g; }
    this.buildApron();
    this.parkPlanes();
    // budowa w toku
    if (h.build) {
      const opts = { ghost: true }; if (h.build.key === 'gates') opts.ghostFrom = HUB_UPG.gates.count[h[h.build.key]]; if (h.build.key === 'terminal') { /* nowy terminal */ }
      const gh = this.tag(this.ghostify(this.builder(h.build.key, h.build.lvl, opts), '#ffa726'), h.build.key); ft.add(gh); this.ghosts.push(gh);
      this.addCranes(h.build.key, h.build.lvl);
    }
    if (this.preview && (!h.build || h.build.key !== this.preview)) this.showPreview(this.preview, true);
  },
  /* płyta postojowa rośnie razem z terminalem i liczbą stanowisk */
  buildApron() {
    const ft = this.ft, S = this.site, Mt = this.mats(), h = Hubs.get(this.iata);
    if (this.apron) { ft.remove(this.apron); this.apron.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
    const T = Math.max(h.terminal, h.build && h.build.key === 'terminal' ? h.build.lvl : 0), d = this.terminalDims(T);
    const G = Math.max(h.gates, h.build && h.build.key === 'gates' ? h.build.lvl : 0);
    const slots = this.standSlots(T).slots.slice(0, HUB_UPG.gates.count[G]);
    let u0 = -d.len / 2 - 60, u1 = d.len / 2 + 60; for (const sl of slots) { u0 = Math.min(u0, sl.u - 60); u1 = Math.max(u1, sl.u + 60); }
    const len = u1 - u0 + 80, dep = this.apronDepth, g = new THREE.Group();
    const t = Mt.conc.clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(len / 60, dep / 60);
    const ap = new THREE.Mesh(new THREE.PlaneGeometry(len, dep), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, color: '#a7adb2' }));
    ap.rotation.x = -Math.PI / 2; ap.position.set((u0 + u1) / 2, 0.4, dep / 2); ap.receiveShadow = true; g.add(ap);
    const ll = Math.max(10, S.rdist - dep - this.taxiOff + 30);
    for (const u of [u0 + 40, u1 - 40]) { const link = new THREE.Mesh(new THREE.PlaneGeometry(26, ll), this.taxiMat); link.rotation.x = -Math.PI / 2; link.position.set(u, 0.45, dep + ll / 2 - 10); link.receiveShadow = true; g.add(link); }
    ft.add(g); this.apron = g;
  },
  addCranes(key, lvl) {
    const Mt = this.mats(), d = this.terminalDims(Hubs.lvl(this.iata, 'terminal'));
    const at = { terminal: [[-d.len * 0.3, -40], [d.len * 0.3, -60]], gates: [[0, 160]], lounge: [[-d.len * 0.3, -d.dep]], mro: [[d.len / 2 + 170 + (lvl - 1) * 115, 0]], cargo: [[-d.len / 2 - 190 - (lvl - 1) * 140, -10]], fuel: [[d.len / 2 + 150, -190]] }[key] || [[0, 0]];
    for (const [u, w] of at) {
      const c = new THREE.Group(); c.position.set(u, 0, w);
      const mast = new THREE.Mesh(new THREE.BoxGeometry(2.4, 70, 2.4), Mt.yellow); mast.position.y = 35; c.add(mast);
      const jib = new THREE.Group(); jib.position.y = 70; c.add(jib);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(60, 1.8, 1.8), Mt.yellow); arm.position.x = 20; jib.add(arm);
      const cw = new THREE.Mesh(new THREE.BoxGeometry(6, 3, 3), Mt.dark); cw.position.x = -12; jib.add(cw);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 3), Mt.white); cab.position.set(2, -2, 0); jib.add(cab);
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 30, 4), Mt.dark); cable.position.set(40, -15, 0); jib.add(cable);
      const load = new THREE.Mesh(new THREE.BoxGeometry(8, 2, 2), Mt.M('#8d6e63')); load.position.set(40, -31, 0); jib.add(load);
      c.traverse(o => { if (o.isMesh) o.castShadow = true; });
      c.userData.jib = jib; c.userData.sp = 0.1 + Math.random() * 0.12;
      this.ft.add(c); this.cranes.push(c); this.ghosts.push(c);
    }
  },
  showPreview(key, keep) {
    const ft = this.ft, h = Hubs.get(this.iata);
    if (this.previewObj) { ft.remove(this.previewObj); this.previewObj = null; }
    if (!key || h[key] >= HUB_UPG[key].max || (h.build && h.build.key === key)) { if (!keep) this.preview = null; return; }
    this.preview = key;
    const next = h[key] + 1, opts = { ghost: true };
    if (key === 'gates') opts.ghostFrom = HUB_UPG.gates.count[h.gates];
    let g;
    if (key === 'lounge' || key === 'mro' || key === 'cargo' || key === 'fuel') { g = this.builder(key, next); const all = []; g.children.forEach(c => all.push(c)); g = new THREE.Group(); const fresh = this.builder(key, next); const keepFrom = fresh.children.length - Math.max(1, fresh.children.length - this.builder(key, h[key]).children.length); fresh.children.slice(keepFrom).forEach(c => g.add(c)); }
    else g = this.builder(key, next, opts);
    this.previewObj = this.tag(this.ghostify(g, '#4fc3f7'), key);
    ft.add(this.previewObj);
  },
  /* samoloty na stanowiskach: Twoje maszyny stojące teraz w hubie + trochę ruchu innych linii */
  parkPlanes() {
    const s = Game.s, gates = this.groups.gates; if (!gates) return;
    if (this.parked) for (const p of this.parked) { this.ft.remove(p); Plane3D.dispose(p); }
    this.parked = [];
    const slots = gates.userData.slots || [], mine = s.fleet.filter(a => a.status !== 'flying' && a.at === this.iata);
    const list = mine.map(a => ({ m: Game.model(a), liv: s.airline.livery, logo: logoData(s.airline.logo), name: s.airline.name }));
    const ais = s.ai.filter(a => s.aiRoutes.some(r => r.ai === a.id && (r.a === this.iata || r.b === this.iata)));
    for (let i = 0; i < Math.min(4, Math.floor(slots.length * 0.35)) && ais.length; i++) { const a = ais[i % ais.length]; list.push({ m: AC[U.pick(['a20n', 'b38m', 'a21n', 'e195e2', 'b789'])], liv: { pattern: 'tail', colors: [a.color, '#ffffff', a.color] }, logo: null, name: a.name }); }
    list.slice(0, Math.min(10, slots.length)).forEach((p, i) => {
      const sl = slots[i], pl = Plane3D.build(p.m, p.liv, p.logo, p.name);
      // nos w stronę budynku
      pl.rotation.y = sl.rot + Math.PI / 2; pl.position.set(sl.u, 0, sl.w + (sl.rot ? 0 : pl.userData.L * 0.15));
      if (sl.rot) pl.position.x = sl.u + Math.sign(sl.rot) * pl.userData.L * 0.12;
      this.ft.add(pl); this.parked.push(pl);
    });
  },
  setupMover(scene) {
    const best = this.rws.slice().sort((a, b) => b.len - a.len)[0]; if (!best) return;
    const s = Game.s, m = s.fleet[0] ? Game.model(s.fleet[0]) : AC.a20n;
    const pl = Plane3D.build(m, s.airline.livery, logoData(s.airline.logo), s.airline.name);
    pl.userData.propSpeed = 40;
    scene.add(pl);
    this.mover = { pl, rw: best, t: -6 };
  },
  frame(dt, ctx) {
    for (const c of this.cranes) c.userData.jib.rotation.y += dt * c.userData.sp;
    if (this.radar) this.radar.rotation.y += dt * 2;
    for (const p of this.parked || []) p.userData.update(dt);
    const mv = this.mover;
    if (mv) {
      mv.t += dt; const T = 26; if (mv.t > T) mv.t = -8;
      const { r, len, grp } = mv.rw, pl = mv.pl;
      pl.visible = mv.t >= 0;
      if (mv.t >= 0) {
        const k = mv.t / T, roll = Math.min(1, k / 0.45), dist = (k < 0.45 ? roll * roll * 0.45 : 0.45 + (k - 0.45) * 1.6) * len;
        const lift = k < 0.45 ? 0 : Math.pow((k - 0.45) / 0.55, 1.6) * 420;
        const dir = new THREE.Vector3(Math.sin(grp.rotation.y), 0, Math.cos(grp.rotation.y));
        const start = grp.position.clone().addScaledVector(dir, -len / 2 + 120);
        pl.position.copy(start).addScaledVector(dir, dist); pl.position.y = lift;
        pl.rotation.set(0, grp.rotation.y - Math.PI / 2, 0); pl.rotateZ(k < 0.45 ? 0 : Math.min(0.2, (k - 0.45) * 1.2));
        pl.userData.update(dt);
      }
    }
    // odświeżenie po zmianie stanu (np. ukończenie budowy)
    const st = JSON.stringify(Hubs.get(this.iata));
    if (st !== this.lastBuildState) { this.lastBuildState = st; this.rebuildAll(); this.renderUI(); Sound.loop('construction', !!Hubs.get(this.iata).build, 0.45); }
    if (!this._uiT || performance.now() - this._uiT > 1000) { this._uiT = performance.now(); this.updateProgress(); }
  },
  pickAt(ndc) {
    const ctx = this.ctx; if (!ctx) return;
    const rc = new THREE.Raycaster(); rc.setFromCamera(ndc, ctx.camera);
    const hits = rc.intersectObjects(Object.values(this.groups), true);
    const h = hits.find(x => x.object.userData.key);
    if (h) { this.sel = h.object.userData.key; this.renderUI(); }
  },
  focus(key) {
    const ctx = this.ctx; if (!ctx) return;
    const d = this.terminalDims(Hubs.lvl(this.iata, 'terminal'));
    const at = { terminal: [0, 40, 520], gates: [0, 80, 420], lounge: [-d.len * 0.3, -40, 420], mro: [d.len / 2 + 250, 60, 700], cargo: [-d.len / 2 - 260, 40, 700], fuel: [d.len / 2 + 150, -250, 500] }[key] || [0, 0, 1000];
    ctx.orbit.target.copy(this.P(at[0], at[1])); ctx.orbit.dist = at[2]; ctx.orbit.phi = 0.9; ctx.orbit.idle = 0;
  },
  updateProgress() {
    const bar = this.ctx && U.$('.hubprog i', this.ctx.ui), h = Hubs.get(this.iata);
    if (bar && h.build) { bar.style.width = (Hubs.progress(this.iata) * 100).toFixed(1) + '%'; const lab = U.$('.hubprog span', this.ctx.ui); if (lab) lab.textContent = `${Math.round(Hubs.progress(this.iata) * 100)}% · zostało ${Math.max(0, (h.build.until - Game.s.t) / 1440).toFixed(1)} dnia`; }
  },
  renderUI() {
    const ctx = this.ctx; if (!ctx) return;
    ctx.ui.innerHTML = '';
    let side = U.$('.v3side', ctx.wrap); if (!side) { side = el('div', { class: 'v3side' }); U.$('.v3canvas', ctx.wrap).append(side); }
    side.innerHTML = '';
    side.append(el('button', { class: 'small v3min', onclick: () => { side.classList.toggle('min'); this.minPanel = side.classList.contains('min'); side.querySelector('.v3min').textContent = this.minPanel ? '▴ Pokaż panel rozbudowy' : '▾ Schowaj panel'; } }, this.minPanel ? '▴ Pokaż panel rozbudowy' : '▾ Schowaj panel'));
    side.classList.toggle('min', !!this.minPanel);
    side.append(HubUI.panel(this.iata, { sel: this.sel, preview: this.preview,
      onSelect: k => { this.sel = k; this.focus(k); this.showPreview(k); this.renderUI(); },
      onPreview: k => { this.sel = k; if (this.preview === k) { this.showPreview(null); } else { this.showPreview(k); this.focus(k); } this.renderUI(); },
      onBuild: k => { if (Hubs.startBuild(this.iata, k)) { this.preview = null; if (this.previewObj) { this.ft.remove(this.previewObj); this.previewObj = null; } } } }));
  },
  refresh() { if (this.ctx) this.renderUI(); }
};

/* ===== Panel rozbudowy (używany w 3D i jako zwykłe okno bez WebGL) ===== */
const HubUI = {
  panel(iata, o = {}) {
    const h = Hubs.ensure(iata), f = el('div', { class: 'hubpanel' });
    const based = Hubs.based(iata), gates = Hubs.gates(iata), cong = Hubs.congestion(iata);
    f.append(el('div', { class: 'small' }, `Samoloty latające z/do ${iata}: `, el('b', { class: cong > 0 ? 'bad' : 'good' }, `${based}`), ` / stanowiska: `, el('b', {}, gates),
      cong > 0 ? el('div', { class: 'bad small' }, `⚠️ Za mało gate'ów – korki i opóźnienia w hubie! Rozbuduj gate'y.`) : null));
    if (h.build) f.append(el('div', { class: 'card small', style: 'margin:8px 0' }, el('b', {}, `🏗️ Budowa: ${HUB_UPG[h.build.key].name} → poz. ${h.build.lvl}`),
      el('div', { class: 'hubprog' }, el('i', { style: `width:${(Hubs.progress(iata) * 100).toFixed(1)}%` }), el('span', {}, `${Math.round(Hubs.progress(iata) * 100)}%`))));
    for (const key of Hubs.KEYS) {
      const u = HUB_UPG[key]; if (u.pax && Game.mode === 'cargo') continue;
      const l = h[key], next = l + 1, why = Hubs.canBuild(iata, key), cost = next <= u.max ? Hubs.cost(iata, key, next) : 0;
      const on = o.sel === key;
      f.append(el('div', { class: 'hubitem' + (on ? ' on' : ''), onclick: () => o.onSelect && o.onSelect(key) },
        el('div', { class: 'row' }, el('span', { style: 'font-size:20px' }, u.icon), el('b', { class: 'grow' }, u.name),
          el('div', { class: 'pips' }, [...Array(u.max)].map((_, i) => el('i', { class: i < l ? 'on' : '' })))),
        on ? el('div', { class: 'small', style: 'margin-top:4px' },
          el('div', { class: 'muted' }, u.desc),
          el('div', { style: 'margin-top:4px' }, 'Teraz: ', el('b', {}, l ? u.eff(l) : 'brak')),
          next <= u.max ? el('div', {}, `Poziom ${next}: `, el('b', { class: 'good' }, u.eff(next))) : el('div', { class: 'gold' }, '★ Maksymalny poziom'),
          next <= u.max ? el('div', { class: 'row wrap', style: 'margin-top:6px' },
            o.onPreview ? el('button', { class: 'small' + (o.preview === key ? ' primary' : ''), onclick: e => { e.stopPropagation(); o.onPreview(key); } }, o.preview === key ? '👁 Ukryj podgląd' : '👁 Podgląd rozbudowy') : null,
            el('button', { class: 'small primary right', disabled: !!why || Game.s.cash < cost, title: why || '', onclick: e => { e.stopPropagation(); confirmBox(`Rozbudować: ${u.name} do poziomu ${next} za ${U.money(cost)}? Budowa potrwa ${u.days[next]} dni.`, () => o.onBuild ? o.onBuild(key) : Hubs.startBuild(iata, key), 'Buduj'); } }, `🏗️ Buduj ${U.money(cost)} · ${u.days[next]} dni`)) : null,
          why && next <= u.max ? el('div', { class: 'bad', style: 'margin-top:4px' }, why) : null) : null));
    }
    f.append(el('div', { class: 'small muted', style: 'margin-top:8px' }, `Utrzymanie rozbudowy: ${U.money(BAL.HUB_UPKEEP)} dziennie za każdy poziom ponad podstawowy.`));
    return f;
  },
  modal(iata) {
    const draw = () => UI.modal(el('div', {}, el('h3', {}, `🏗️ Rozbudowa hubu ${iata}`), this.panel(iata, { onSelect: k => { this.sel = k; draw(); }, sel: this.sel || 'terminal', onBuild: k => { Hubs.startBuild(iata, k); draw(); } }),
      el('div', { class: 'row', style: 'margin-top:8px' }, el('button', { class: 'right', onclick: () => UI.closeModal() }, 'Zamknij'))));
    draw();
  }
};
