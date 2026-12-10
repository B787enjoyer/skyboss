/* ===== Samoloty 3D (Three.js) =====
   Model budowany proceduralnie z parametrów "look" (te same co rysunki 2D) i z prawdziwych
   wymiarów (długość, rozpiętość, średnica kadłuba). Malowanie = tekstura rysowana na canvasie
   według wzoru i kolejności kolorów z edytora malowania.                                  */
const DIM3D = { // [długość m, rozpiętość m, średnica kadłuba m]
  c208: [11.5, 15.9, 1.6], dhc6: [15.8, 19.8, 1.75], b1900: [17.6, 17.7, 1.75], atr42: [22.7, 24.6, 2.6], atr72: [27.2, 27.1, 2.6],
  q400: [32.8, 28.4, 2.7], e175: [31.7, 26, 3.0], crj9: [36.2, 24.9, 2.7], e195e2: [41.5, 35.1, 3.0], a223: [38.7, 35.1, 3.7],
  a20n: [37.6, 35.8, 3.95], b38m: [39.5, 35.9, 3.76], a21n: [44.5, 35.8, 3.95], a21xlr: [44.5, 35.8, 3.95], b788: [56.7, 60.1, 5.77],
  b789: [62.8, 60.1, 5.77], b78x: [68.3, 60.1, 5.77], a359: [66.8, 64.75, 5.96], b77w: [73.9, 64.8, 6.2], b779: [76.7, 71.8, 6.2],
  a388: [72.7, 79.8, 7.14], c208f: [12.7, 15.9, 1.6], c408: [16.7, 22, 2.0], atr72f: [27.2, 27.1, 2.6], b738f: [39.5, 35.8, 3.76],
  a321f: [44.5, 35.8, 3.95], b763f: [54.9, 47.6, 5.03], a332f: [58.8, 60.3, 5.64], b77f: [63.7, 64.8, 6.2], a35f: [70.8, 64.75, 5.96], b748f: [76.3, 68.4, 6.5]
};
const Plane3D = {
  dims(m) {
    const d = DIM3D[m.id];
    if (d) return { L: d[0], span: d[1], D: d[2] };
    const L = 10 + Math.sqrt(m.cap) * 3.2; return { L, span: L * 0.95, D: L / ((m.look && m.look.ratio) || 10) };
  },
  mirrorZ(g, sx = 1, sy = 1, sz = -1) {
    g.scale(sx, sy, sz);
    if (g.index) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; } }
    else for (const name of Object.keys(g.attributes)) { const at = g.attributes[name], n = at.itemSize, arr = at.array; for (let i = 0; i < at.count; i += 3) for (let c = 0; c < n; c++) { const t = arr[(i + 1) * n + c]; arr[(i + 1) * n + c] = arr[(i + 2) * n + c]; arr[(i + 2) * n + c] = t; } }
    g.computeVertexNormals();
    return g;
  },
  mat(color, o = {}) { return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.42, metalness: 0.18 }, o)); },
  isDark(hex) { const c = new THREE.Color(hex); return c.r * 0.3 + c.g * 0.59 + c.b * 0.11 < 0.45; },

  /* ---------- tekstura kadłuba ---------- */
  fuselageTexture(m, liv, k, geo, name) {
    const W = 2048, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    const [c1, c2, c3] = liv.colors, pat = liv.pattern || 'classic';
    const { L, D, nose, tail } = geo;
    const px = u => u * W;
    const vOf = h => Math.acos(U.clamp(h, -1, 1)) / (2 * Math.PI);
    // pas w zakresie wysokości h0..h1 (−1 dół, +1 góra) po obu stronach
    const band = (u0, u1, h0, h1, col) => {
      g.fillStyle = col;
      const va = vOf(h1), vb = vOf(h0);
      g.fillRect(px(u0), va * H, px(u1) - px(u0), (vb - va) * H + 1);
      g.fillRect(px(u0), (1 - vb) * H, px(u1) - px(u0), (vb - va) * H + 1);
    };
    const curve = (u0, u1, f0, f1, col) => { for (let x = Math.floor(px(u0)); x < px(u1); x += 2) { const u = x / W; band(u, u + 2 / W, f0(u), f1(u), col); } };
    const base = pat === 'full' ? c1 : '#f4f6f8';
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    if (pat !== 'full') band(0, 1, -1, -0.55, pat === 'retro' ? '#b9c2ca' : '#dde3e8');      // jasnoszary spód
    const tailU = 1 - tail / L, noseU = nose / L;
    if (pat === 'classic') { band(0.02, tailU + 0.05, -0.08, 0.1, c1); band(0.02, tailU + 0.05, -0.2, -0.12, c2); }
    if (pat === 'retro') { band(0.0, 1, -0.1, 0.32, c1); band(0.0, 1, -0.2, -0.13, c2); band(0, 1, 0.34, 0.38, c3); }
    if (pat === 'stripes') { band(0.04, 0.98, -0.02, 0.05, c1); band(0.04, 0.98, -0.1, -0.04, c2); band(0.04, 0.98, -0.18, -0.12, c3); }
    if (pat === 'belly') { band(0, 1, -1, -0.38, c1); band(0, 1, -0.38, -0.3, c2); }
    if (pat === 'full') { band(0, 1, -1, -0.6, c2); band(0, 1, -0.6, -0.52, c3); }
    if (pat === 'nose') { band(0, noseU * 1.25, -1, 1, c1); curve(noseU * 1.25, noseU * 1.25 + 0.05, () => -1, () => 1, c2); band(tailU, 1, -1, 1, c1); }
    if (pat === 'swoosh') {
      curve(0.18, 1, u => -1, u => -0.6 + Math.pow((u - 0.18) / 0.82, 1.6) * 1.7, c1);
      curve(0.18, 1, u => -0.6 + Math.pow((u - 0.18) / 0.82, 1.6) * 1.7, u => -0.5 + Math.pow((u - 0.18) / 0.82, 1.6) * 1.75, c2);
    }
    if (pat === 'tail') { band(tailU - 0.02, 1, 0.3, 1, c1); }
    // okna pasażerskie
    const r = D / 2, winC = pat === 'full' || pat === 'retro' || this.isDark(base) ? '#d9e8f5' : '#22303d';
    const cabin0 = noseU + 0.045, cabin1 = tailU - 0.03;
    const dv = h => 0.36 / r / (2 * Math.PI) * H;  // wysokość okna w px
    if (m.type !== 'cargo') {
      const pitch = (k.eng === 'prop' || k.nose === 'single' ? 0.7 : 0.53) / L * W, ww = 0.24 / L * W;
      const rows = k.rows === 2 ? [0.2, 0.72] : [0.2];
      for (const hr of rows) for (let x = px(cabin0); x < px(cabin1); x += pitch) {
        const v = vOf(hr) * H, hh = dv(hr);
        g.fillStyle = winC;
        for (const vy of [v, H - v]) { g.beginPath(); g.roundRect ? g.roundRect(x, vy - hh / 2, ww, hh, ww / 2) : g.rect(x, vy - hh / 2, ww, hh); g.fill(); }
      }
    }
    // drzwi
    g.strokeStyle = 'rgba(40,50,60,.55)'; g.lineWidth = 2;
    const doorH = Math.min(1.9, D * 0.62) / (2 * Math.PI * r) * H * 1.0, doorW = 0.9 / L * W;
    const doors = m.type === 'cargo' ? [noseU + 0.01, 0.2] : [noseU + 0.01, 0.42, tailU - 0.02];
    for (const du of doors) { const vc = vOf(0.02) * H; for (const vy of [vc, H - vc]) g.strokeRect(px(du), vy - doorH / 2, du === 0.2 && m.type === 'cargo' ? doorW * 3.5 : doorW, doorH); }
    // okna kokpitu
    g.fillStyle = '#121a22';
    const cu0 = noseU * 0.42, cu1 = noseU * 0.82;
    for (const side of [0, 1]) {
      const v0 = vOf(0.62) * H, v1 = vOf(0.3) * H;
      const y0 = side ? H - v1 : v0, y1 = side ? H - v0 : v1;
      g.beginPath(); g.moveTo(px(cu0), side ? y0 : y1); g.lineTo(px(cu0) + 6, side ? y1 : y0); g.lineTo(px(cu1), side ? y1 : y0); g.lineTo(px(cu1), side ? y0 : y1); g.closePath(); g.fill();
    }
    // nazwa linii (na górze, obie strony – druga strona w lustrze, żeby czytało się poprawnie)
    if (name) {
      const fs = Math.min(0.11 * H, (tailU - noseU) * W * 0.6 / Math.max(6, name.length) * 1.6);
      g.font = `bold ${fs}px "Segoe UI", system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = pat === 'full' ? c3 : c1;
      if (this.isDark(base) === this.isDark(g.fillStyle)) g.fillStyle = pat === 'full' ? '#ffffff' : '#1a2733';
      const cx = px(noseU + (tailU - noseU) * 0.42), hv = vOf(0.5) * H;
      g.save(); g.translate(cx, hv); g.scale(-1, 1); g.fillText(name, 0, 0); g.restore();          // prawa burta
      g.save(); g.translate(cx, H - hv); g.scale(1, -1); g.fillText(name, 0, 0); g.restore();      // lewa burta
    }
    // lekki brud przy spodzie / panelowanie
    g.globalAlpha = 0.05; g.fillStyle = '#000';
    for (let x = 0; x < W; x += W / 60) g.fillRect(x, 0, 1, H);
    g.globalAlpha = 1;
    const tex = new THREE.CanvasTexture(cv); tex.flipY = false; tex.anisotropy = 4;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace; else tex.encoding = THREE.sRGBEncoding;
    return tex;
  },
  finTexture(liv, logo, shapeW, shapeH) {
    const S = 512, cv = document.createElement('canvas'); cv.width = S; cv.height = S;
    const g = cv.getContext('2d'), [c1, c2, c3] = liv.colors, pat = liv.pattern || 'classic';
    // układ: x 0..S = od krawędzi natarcia (przód) do tyłu, y 0 = góra statecznika
    g.fillStyle = pat === 'full' ? c2 : c1; g.fillRect(0, 0, S, S);
    if (pat === 'tail') { g.fillStyle = c2; g.beginPath(); g.moveTo(0, S * 0.95); g.lineTo(S, S * 0.25); g.lineTo(S, S * 0.4); g.lineTo(0, S * 1.1); g.fill(); }
    if (pat === 'stripes') { g.fillStyle = c2; g.fillRect(0, S * 0.66, S, S * 0.07); g.fillStyle = c3; g.fillRect(0, S * 0.76, S, S * 0.07); }
    if (pat === 'retro') { g.fillStyle = '#ffffff'; g.fillRect(0, S * 0.22, S, S * 0.08); }
    if (pat === 'full') { g.fillStyle = c3; g.beginPath(); g.moveTo(S * 0.3, S); g.lineTo(S, S * 0.1); g.lineTo(S, S); g.fill(); }
    if (pat === 'swoosh') { g.fillStyle = c2; g.beginPath(); g.moveTo(0, S); g.quadraticCurveTo(S * 0.5, S * 0.55, S, 0); g.lineTo(S, S * 0.18); g.quadraticCurveTo(S * 0.6, S * 0.7, S * 0.25, S); g.fill(); }
    if (pat === 'belly') { g.fillStyle = c2; g.fillRect(0, S * 0.86, S, S * 0.14); }
    if (pat === 'nose' || pat === 'classic') { g.fillStyle = c2; g.fillRect(0, S * 0.9, S, S * 0.1); }
    const tex = new THREE.CanvasTexture(cv);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace; else tex.encoding = THREE.sRGBEncoding;
    if (logo) {
      const img = new Image();
      img.onload = () => {
        const r = S * 0.2, cx = S * 0.58, cy = S * 0.45;
        g.save(); g.beginPath(); g.arc(cx, cy, r, 0, 7); g.clip(); g.drawImage(img, cx - r, cy - r, r * 2, r * 2); g.restore();
        tex.needsUpdate = true;
      };
      img.src = logo;
    }
    return tex;
  },

  /* ---------- geometria ---------- */
  fuselageGeo(L, D, k, sy) {
    const N = 90, M = 40, nose = D * (k.nose === 'b787' || k.nose === 'a350' ? 1.9 : k.nose === 'prop' ? 1.2 : k.nose === 'single' ? 1.0 : k.nose === 'b737' ? 1.55 : 1.65);
    const tail = L * (k.tailLen || 0.22) * 1.25;
    const drop = k.nose === 'boeing' || k.nose === 'b737' ? 0.12 : k.nose === 'b787' ? 0.08 : 0.04;
    const pos = [], uv = [], idx = [];
    const prof = s => {
      const x = s * L; let r = D / 2, cy = 0;
      if (x < nose) { const t = x / nose; const e = k.nose === 'single' ? 0.35 : k.nose === 'boeing' || k.nose === 'b737' ? 0.45 : 0.5; r = D / 2 * Math.pow(1 - Math.pow(1 - t, 2), e); cy = -drop * D * Math.pow(1 - t, 1.5); if (k.nose === 'single') r = Math.max(r, D * 0.18); }
      else if (x > L - tail) { const t = (x - (L - tail)) / tail; r = D / 2 * (1 - 0.86 * Math.pow(t, 1.25)); cy = (D / 2 - r) * (k.tail === 'T' ? 0.8 : 0.9); }
      return [r, cy];
    };
    for (let i = 0; i <= N; i++) {
      const s = i / N, [r, cy] = prof(s);
      for (let j = 0; j <= M; j++) {
        const th = j / M * Math.PI * 2;
        pos.push(L / 2 - s * L, cy + r * sy * Math.cos(th), r * Math.sin(th));
        uv.push(s, j / M);
      }
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
      const a = i * (M + 1) + j, b = a + M + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    return { g, nose, tail, prof };
  },
  planform(rootC, tipC, semi, sweepDeg, thick) {
    const sw = Math.tan(sweepDeg * Math.PI / 180) * semi;
    const sh = new THREE.Shape();
    sh.moveTo(0, 0); sh.lineTo(sw, semi); sh.lineTo(sw + tipC, semi); sh.lineTo(rootC, 0); sh.lineTo(0, 0);
    const g = new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: true, bevelThickness: thick * 0.35, bevelSize: thick * 0.35, bevelSegments: 2, steps: 1 });
    g.translate(0, 0, -thick / 2);
    g.rotateX(Math.PI / 2);            // y (rozpiętość) -> z
    this.mirrorZ(g, -1, 1, 1);         // x (cięciwa) -> do tyłu (−X)
    return { g, sw };
  },
  nacelle(len, rad, col, fan = true) {
    const pts = [];
    const n = 14;
    for (let i = 0; i <= n; i++) { const t = i / n; const r = rad * (t < 0.12 ? 0.86 + t * 1.1 : t < 0.65 ? 1 : 1 - (t - 0.65) * 0.75); pts.push(new THREE.Vector2(r, t * len)); }
    pts.push(new THREE.Vector2(rad * 0.45, len * 1.02)); pts.push(new THREE.Vector2(0.01, len * 1.12));
    const geo = new THREE.LatheGeometry(pts, 28); geo.rotateZ(Math.PI / 2); // oś wzdłuż −X (przód w 0)
    const grp = new THREE.Group();
    const body = new THREE.Mesh(geo, this.mat(col, { roughness: 0.3, metalness: 0.3, side: THREE.DoubleSide })); grp.add(body);
    const intake = new THREE.Mesh(new THREE.CircleGeometry(rad * 0.85, 24), this.mat('#1a1f25', { roughness: 0.8 }));
    intake.rotation.y = Math.PI / 2; intake.position.x = -len * 0.04; grp.add(intake);
    if (fan) { const sp = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.25, rad * 0.5, 16), this.mat('#c9ced4', { metalness: 0.6 })); sp.rotation.z = -Math.PI / 2; sp.position.x = -len * 0.02; grp.add(sp); }
    return grp;
  },
  propeller(rad, blades, col = '#2a2f35') {
    const p = new THREE.Group();
    const hub = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.16, rad * 0.45, 16), this.mat('#e8ecef', { metalness: 0.4 })); hub.rotation.z = -Math.PI / 2; p.add(hub);
    for (let i = 0; i < blades; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(rad * 0.06, rad, rad * 0.14), this.mat(col, { roughness: 0.6 }));
      b.geometry.translate(0, rad / 2, 0); b.rotation.x = i / blades * Math.PI * 2; b.rotation.y = 0.25; p.add(b);
    }
    return p;
  },
  wheels(r, n, width) {
    const grp = new THREE.Group(), tire = this.mat('#15181b', { roughness: 0.9 }), rim = this.mat('#9aa3ab', { metalness: 0.6 });
    const rows = n <= 2 ? 1 : n / 2 / (n === 6 ? 1.5 : 1);
    const cols = 2, xs = n === 6 ? [-1, 0, 1] : n === 4 ? [-0.5, 0.5] : [0];
    for (const x of xs) for (const z of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(r, r, width, 18), tire); w.rotation.x = Math.PI / 2; w.position.set(x * r * 2.3, 0, z * width * 0.75); grp.add(w);
      const h = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.55, width * 1.02, 12), rim); h.rotation.x = Math.PI / 2; h.position.copy(w.position); grp.add(h);
    }
    if (xs.length > 1) { const bogie = new THREE.Mesh(new THREE.BoxGeometry(r * 2.3 * (xs.length - 1) + r, r * 0.25, width * 0.4), rim); grp.add(bogie); }
    return grp;
  },

  /* ---------- składanie samolotu ---------- */
  build(m, liv, logo, name) {
    if (!liv || typeof liv === 'string') liv = { pattern: 'classic', colors: [liv || '#1565c0', '#90caf9', '#ffffff'] };
    const k = Object.assign({ ratio: 10, nose: 'airbus', wing: 'low', eng: 'fan', engN: 1, engSize: 1, tail: 'conv', winglet: 'none', gear: 2, deck2: 0, rows: 1, fixed: false, strut: false, finH: 1.7, tailLen: 0.22 }, m.look || {});
    const { L, span, D } = this.dims(m);
    const pat = liv.pattern || 'classic', [c1, c2, c3] = liv.colors;
    const root = new THREE.Group(), plane = new THREE.Group(); root.add(plane);
    const props = [];
    const sy = k.rows === 2 ? 1.2 : 1.04;
    // kadłub
    const F = this.fuselageGeo(L, D, k, sy);
    const tex = this.fuselageTexture(m, liv, k, { L, D, nose: F.nose, tail: F.tail }, name);
    const fus = new THREE.Mesh(F.g, this.mat('#ffffff', { map: tex, roughness: 0.32, metalness: 0.12 }));
    plane.add(fus);
    const X = s => L / 2 - s * L;             // pozycja wzdłuż kadłuba
    const top = s => { const [r, cy] = F.prof(s); return cy + r * sy; }, bot = s => { const [r, cy] = F.prof(s); return cy - r * sy; };
    // garb 747
    if (k.deck2 > 0 && k.deck2 < 1) {
      const hl = L * (k.deck2 + 0.04), pts = [];
      for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push(new THREE.Vector2(D * 0.34 * Math.sqrt(Math.sin(Math.PI * Math.min(1, t * 1.6) / 2)) * (t > 0.75 ? 1 - (t - 0.75) * 2.6 : 1), t * hl)); }
      const hg = new THREE.LatheGeometry(pts, 24); hg.rotateZ(Math.PI / 2); hg.scale(1, 1.05, 1.15);
      const hump = new THREE.Mesh(hg, this.mat(pat === 'full' ? c1 : '#f4f6f8', { side: THREE.DoubleSide }));
      hump.position.set(X(0.035), D * 0.3, 0); plane.add(hump);
    }
    // skrzydła
    const jet = k.eng === 'fan' || k.eng === 'rear';
    const sweep = jet ? (m.shape === 'wide' || m.shape === 'jumbo' ? 32 : 26) : 3;
    const semi = span / 2 - D * 0.35;
    const rootC = jet ? L * (k.chord || 0.16) * (m.shape === 'jumbo' ? 0.95 : 1.05) : L * (k.chord || 0.12) * 1.05;
    const tipC = rootC * (jet ? 0.26 : 0.62), thick = rootC * (jet ? 0.09 : 0.1);
    const wingS = k.wingPos || (jet ? (k.eng === 'rear' ? 0.45 : 0.37) : 0.38);
    const wingY = k.wing === 'high' ? top(wingS) - thick * 0.5 : bot(wingS) + D * 0.2;
    const dih = (k.wing === 'high' ? 1.2 : 5.5 + (k.dihedral || 0) * 3) * Math.PI / 180;
    const wingMat = this.mat('#cfd6dd', { roughness: 0.48, metalness: 0.35 });
    const P = this.planform(rootC, tipC, semi, sweep, thick);
    const wingLEx = X(wingS);
    const wingTipY = z => wingY + Math.tan(dih) * z;
    const leX = z => wingLEx - P.sw * (z / semi);
    for (const sg of [1, -1]) {
      const w = new THREE.Mesh(P.g.clone(), wingMat);
      if (sg < 0) this.mirrorZ(w.geometry);
      w.position.set(wingLEx, wingY, sg * D * 0.35); w.rotation.x = -sg * dih;
      plane.add(w);
      // winglet
      if (jet && k.winglet !== 'none' && k.winglet !== 'raked' && k.winglet !== 'fin') {
        const wh = k.winglet === 'fence' ? tipC * 0.9 : k.winglet === 'a350' || k.winglet === 'blended' ? span * 0.045 : span * 0.055;
        const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(tipC * 0.45, wh); sh.lineTo(tipC * 0.75, wh); sh.lineTo(tipC, 0); sh.lineTo(0, 0);
        const wg = new THREE.ExtrudeGeometry(sh, { depth: thick * 0.3, bevelEnabled: false }); wg.rotateY(Math.PI);
        const wl = new THREE.Mesh(wg, this.mat(pat === 'full' || pat === 'tail' || pat === 'swoosh' ? c1 : c2, { side: THREE.DoubleSide }));
        const zt = sg * (D * 0.35 + semi);
        wl.position.set(leX(semi), wingTipY(semi), zt); wl.rotation.x = sg * 0.2;
        plane.add(wl);
        if (k.winglet === 'split' || k.winglet === 'fence') { const w2 = wl.clone(); w2.scale.y = k.winglet === 'split' ? -0.5 : -0.6; plane.add(w2); }
      }
      // zastrzał (Cessna, Twin Otter)
      if (k.strut) {
        const a = new THREE.Vector3(X(wingS + 0.04), bot(wingS) + 0.1, sg * D * 0.45), b = new THREE.Vector3(leX(semi * 0.55) - rootC * 0.3, wingY, sg * (D * 0.35 + semi * 0.55));
        const len = a.distanceTo(b), st = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, len, 8), wingMat);
        st.position.copy(a).lerp(b, 0.5); st.lookAt(b); st.rotateX(Math.PI / 2); plane.add(st);
      }
    }
    // owiewka skrzydło–kadłub
    if (k.wing !== 'high' && D > 2.5) {
      const fair = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), this.mat('#e3e8ec'));
      fair.scale.set(rootC * 0.75, D * 0.22, D * 0.5); fair.position.set(wingLEx - rootC * 0.45, bot(wingS) + D * 0.12, 0); plane.add(fair);
    }
    // usterzenie pionowe
    const fh = D * k.finH * 0.95, finRoot = F.tail * 0.95, finSweepTop = finRoot * 0.62, finTip = finRoot * 0.38;
    const fsh = new THREE.Shape(); fsh.moveTo(0, 0); fsh.lineTo(finSweepTop, fh); fsh.lineTo(finSweepTop + finTip, fh); fsh.lineTo(finRoot, 0); fsh.lineTo(0, 0);
    const finThick = Math.max(0.12, D * 0.06);
    const fg = new THREE.ExtrudeGeometry(fsh, { depth: finThick, bevelEnabled: true, bevelThickness: finThick * 0.3, bevelSize: finThick * 0.3, bevelSegments: 2 });
    fg.translate(0, 0, -finThick / 2);
    { // uv = pozycja w kształcie
      const p = fg.attributes.position, uvA = fg.attributes.uv, W = finSweepTop + finTip;
      for (let i = 0; i < p.count; i++) uvA.setXY(i, p.getX(i) / W, p.getY(i) / fh);
    }
    fg.rotateY(Math.PI);
    const finTex = this.finTexture(liv, logo, finSweepTop + finTip, fh);
    const fin = new THREE.Mesh(fg, this.mat('#ffffff', { map: finTex, side: THREE.DoubleSide }));
    const finS = 1 - F.tail / L * 1.0;
    fin.position.set(X(finS) + 0.1, top(finS + 0.03) - D * 0.06, 0); plane.add(fin);
    const finColor = pat === 'full' ? c2 : c1;
    // usterzenie poziome
    const hs = span * (k.tail === 'T' ? 0.28 : 0.34) / 2, hc = finRoot * (k.tail === 'T' ? 0.5 : 0.62);
    const HP = this.planform(hc, hc * 0.4, hs, jet ? 30 : 8, hc * 0.08);
    const hMat = this.mat(k.tail === 'T' ? finColor : '#cfd6dd', { roughness: 0.45, metalness: 0.3 });
    for (const sg of [1, -1]) {
      const h = new THREE.Mesh(HP.g.clone(), hMat); if (sg < 0) this.mirrorZ(h.geometry);
      if (k.tail === 'T') h.position.set(fin.position.x - finSweepTop * 0.9, fin.position.y + fh, 0);
      else h.position.set(X(1 - F.tail / L * 0.8), (top(0.93) + bot(0.93)) / 2 + D * 0.05, sg * D * 0.12);
      h.rotation.x = -sg * (k.tail === 'T' ? 0.02 : 0.08);
      plane.add(h);
    }
    // silniki
    const engCol = { tail: c3, belly: c1, full: c3, swoosh: c1, nose: c2, stripes: c1, classic: k.engColor ? c1 : null, retro: null }[pat] || '#eef1f4';
    if (k.eng === 'fan') {
      const le = D * k.engSize * (m.shape === 'jumbo' ? 0.78 : 1.12), re = D * k.engSize * (m.shape === 'jumbo' ? 0.2 : 0.27);
      const spots = k.engN === 2 ? [0.33, 0.64] : [0.35];
      for (const f of spots) for (const sg of [1, -1]) {
        const z = semi * f, n = this.nacelle(le, re, engCol);
        const wx = leX(z), wy = wingTipY(z);
        n.position.set(wx + le * 0.62, wy - re * 1.05 - thick * 0.2, sg * (D * 0.35 + z)); plane.add(n);
        const py = new THREE.Mesh(new THREE.BoxGeometry(le * 0.75, re * 0.7, re * 0.22), wingMat); py.position.set(wx + le * 0.05, wy - re * 0.45, sg * (D * 0.35 + z)); plane.add(py);
      }
    } else if (k.eng === 'rear') {
      const le = D * 1.15, re = D * 0.21;
      for (const sg of [1, -1]) {
        const n = this.nacelle(le, re, engCol); n.position.set(X(0.74), top(0.74) - D * 0.15, sg * (D / 2 + re * 1.25)); plane.add(n);
        const py = new THREE.Mesh(new THREE.BoxGeometry(le * 0.5, re * 0.35, re * 1.2), wingMat); py.position.set(X(0.74) - le * 0.5, top(0.74) - D * 0.18, sg * (D / 2 + re * 0.3)); plane.add(py);
      }
    } else if (k.eng === 'prop') {
      const pr = (k.propR || 0.85) * D * 0.78, le = rootC * (k.longNac ? 1.5 : 1.25), re = D * 0.17;
      for (const sg of [1, -1]) {
        const z = semi * (k.wing === 'high' ? 0.28 : 0.3), wx = leX(z);
        const ny = k.wing === 'high' ? wingTipY(z) - re * 0.6 : wingTipY(z) + re * 0.2;
        const n = this.nacelle(le, re, engCol === '#eef1f4' ? '#f2f4f6' : engCol, false); n.position.set(wx + le * 0.35, ny, sg * (D * 0.35 + z)); plane.add(n);
        const p = this.propeller(pr, m.id === 'atr72' || m.id === 'atr42' || m.id === 'atr72f' || m.id === 'q400' ? 6 : 4); p.position.set(wx + le * 0.38, ny, sg * (D * 0.35 + z)); plane.add(p); props.push(p);
      }
    } else if (k.eng === 'single') {
      const p = this.propeller(D * 0.65, 3); p.position.set(L / 2 + 0.15, 0, 0); plane.add(p); props.push(p);
    }
    // podwozie
    const gearH = D * (k.wing === 'high' ? (k.fixed ? 0.65 : 0.5) : k.eng === 'prop' ? 0.75 : m.shape === 'wide' || m.shape === 'jumbo' ? 0.72 : 0.85);
    const groundY = bot(0.45) - gearH;
    const wr = Math.max(0.28, D * 0.15), ww = wr * 0.7;
    const strutMat = this.mat('#b8c0c7', { metalness: 0.7, roughness: 0.3 });
    const leg = (x, z, n, topY) => {
      const h = topY - (groundY + wr);
      const s = new THREE.Mesh(new THREE.CylinderGeometry(wr * 0.18, wr * 0.18, h, 10), strutMat); s.position.set(x, groundY + wr + h / 2, z); plane.add(s);
      const wg = this.wheels(wr, n, ww); wg.position.set(x, groundY + wr, z); plane.add(wg);
    };
    leg(X(k.nose === 'single' ? 0.1 : 0.085), 0, 2, bot(0.085) + 0.05);
    const mgS = k.mainGearPos || (k.wing === 'high' ? 0.5 : wingS + rootC / L * 0.55);
    const mgZ = k.wing === 'high' ? D * 0.55 : D * 0.35 + semi * 0.1 + (m.shape === 'jumbo' ? semi * 0.05 : 0);
    for (const sg of [1, -1]) leg(X(mgS), sg * mgZ, k.gear || 2, k.wing === 'high' ? bot(mgS) + 0.2 : wingY);
    if (k.bodyGear) for (const sg of [1, -1]) leg(X(mgS + 0.04), sg * D * 0.22, 4, bot(mgS + 0.04) + 0.1);
    if (k.wing === 'high' && !k.fixed) for (const sg of [1, -1]) { const sp = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), this.mat('#e8ecef')); sp.scale.set(rootC * 0.6, D * 0.18, D * 0.16); sp.position.set(X(mgS), bot(mgS) + D * 0.05, sg * D * 0.46); plane.add(sp); }
    // światła pozycyjne
    const navL = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff2b2b' })); navL.position.set(leX(semi) - tipC * 0.3, wingTipY(semi), -(D * 0.35 + semi)); plane.add(navL);
    const navR = navL.clone(); navR.material = new THREE.MeshBasicMaterial({ color: '#2bff6a' }); navR.position.z *= -1; plane.add(navR);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff3b1f' })); beacon.position.set(X(0.4), top(0.4) + 0.05, 0); plane.add(beacon);
    // ustaw podłoże na y=0
    plane.position.y = -groundY;
    plane.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    const tailTop = fin.position.y + fh - groundY;
    root.userData = { L, span, D, H: tailTop, props, beacon, t: 0 };
    root.userData.update = dt => {
      root.userData.t += dt;
      for (const p of props) p.rotation.x += dt * (root.userData.propSpeed || 0.6);
      beacon.material.color.set(Math.sin(root.userData.t * 6) > 0.85 ? '#ff5a3a' : '#5a1208');
    };
    return root;
  },
  dispose(obj) {
    obj.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) { if (m.map) m.map.dispose(); m.dispose(); } }
    });
  }
};
