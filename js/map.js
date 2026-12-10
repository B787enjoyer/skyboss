/* ===== Mapa świata (canvas 2D, projekcja Millera) ===== */
const WorldMap = {
  cv: null, ctx: null, base: null, bctx: null, W: 0, H: 0, dpr: 1,
  cLon: 15, cY: 0, zoom: 1, dirty: true,
  hover: null, selected: null, floaters: [], onPick: null, routePreview: null,
  layers: { ai: true, aiPlanes: true, wx: true }, aiFlights: [],
  init(canvas) {
    this.cv = canvas; this.ctx = canvas.getContext('2d');
    this.base = document.createElement('canvas'); this.bctx = this.base.getContext('2d');
    this.resize(); window.addEventListener('resize', () => this.resize());
    this.cY = this.my(30);
    let drag = null, moved = false; const pts = new Map(); let pinch = null;
    const zoomAt = (mx, my, f) => {
      const [lon, y] = this.unproj(mx, my);
      this.zoom = U.clamp(this.zoom * f, 1, 14);
      const k = this.k();
      this.cLon = lon - (mx - this.W / 2) / k; this.cY = y + (my - this.H / 2) / k;
      this.clampView(); this.dirty = true;
    };
    const two = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
    canvas.addEventListener('pointerdown', e => {
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); canvas.setPointerCapture(e.pointerId);
      this.touch = e.pointerType === 'touch';
      if (pts.size === 2) { pinch = two(); moved = true; drag = null; }
      else if (pts.size === 1) { drag = { x: e.clientX, y: e.clientY, lon: this.cLon, cy: this.cY }; moved = false; }
    });
    canvas.addEventListener('pointermove', e => {
      const r = canvas.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
      if (pts.has(e.pointerId)) pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pts.size >= 2) {
        const n = two(), k = this.k();
        this.cLon -= (n.x - pinch.x) / k; this.cY -= (n.y - pinch.y) / k; this.clampView();
        if (pinch.d > 0) zoomAt(n.x - r.left, n.y - r.top, n.d / pinch.d);
        pinch = n; this.dirty = true; return;
      }
      if (drag) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (Math.abs(dx) + Math.abs(dy) > (this.touch ? 10 : 4)) moved = true;
        if (!moved) return;
        const k = this.k();
        this.cLon = drag.lon - dx / k; this.cY = drag.cy + dy / k; this.clampView(); this.dirty = true;
      } else if (e.pointerType !== 'touch') {
        this.hover = this.pick(mx, my);
        canvas.style.cursor = this.hover ? 'pointer' : 'grab';
        this.updateTip(e.clientX, e.clientY);
      }
    });
    const up = e => {
      const r = canvas.getBoundingClientRect();
      if (e.type === 'pointerup' && drag && !moved && pts.size === 1 && this.onPick) this.onPick(this.pick(e.clientX - r.left, e.clientY - r.top));
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      if (pts.size === 1) { const q = [...pts.values()][0]; drag = { x: q.x, y: q.y, lon: this.cLon, cy: this.cY }; } else if (!pts.size) drag = null;
    };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') { this.hover = null; this.updateTip(); } });
    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      const r = canvas.getBoundingClientRect();
      zoomAt(e.clientX - r.left, e.clientY - r.top, e.deltaY < 0 ? 1.15 : 1 / 1.15);
    }, { passive: false });
    canvas.addEventListener('dblclick', e => { const r = canvas.getBoundingClientRect(); zoomAt(e.clientX - r.left, e.clientY - r.top, 1.8); });
  },
  /* przyciski zoomu (dla telefonów) */
  zoomBy(f) { this.zoom = U.clamp(this.zoom * f, 1, 14); this.clampView(); this.dirty = true; },
  resize() {
    const r = this.cv.parentElement.getBoundingClientRect();
    this.dpr = window.devicePixelRatio || 1;
    this.W = r.width; this.H = r.height;
    for (const c of [this.cv, this.base]) { c.width = this.W * this.dpr; c.height = this.H * this.dpr; }
    this.cv.style.width = this.W + 'px'; this.cv.style.height = this.H + 'px';
    this.dirty = true;
  },
  k() { return Math.max(this.W / 360, this.H / 260) * this.zoom; },
  my(lat) { const p = U.rad(U.clamp(lat, -85, 85)); return U.deg(1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * p))); },
  proj(lat, lon) { const k = this.k(); return [(lon - this.cLon) * k + this.W / 2, (this.cY - this.my(lat)) * k + this.H / 2]; },
  unproj(x, y) { const k = this.k(); return [(x - this.W / 2) / k + this.cLon, this.cY - (y - this.H / 2) / k]; },
  /* mapa zapętla się w poziomie; w pionie można przesunąć każdy brzeg aż do środka ekranu */
  clampView() {
    this.cLon = ((this.cLon + 180) % 360 + 360) % 360 - 180;
    this.cY = U.clamp(this.cY, this.my(-70), this.my(82));
  },
  /* przesunięcia kopii świata (w stopniach) widoczne na ekranie */
  offsets() {
    const l = this.unproj(0, 0)[0], r = this.unproj(this.W, 0)[0], out = [];
    for (let i = Math.floor((l + 180) / 360); i <= Math.floor((r + 180) / 360); i++) out.push(i * 360);
    return out;
  },
  near(lon) { let d = lon - this.cLon; d = ((d + 180) % 360 + 360) % 360 - 180; return this.cLon + d; },
  panelInset() { if (UI.isPhone()) return 0; const p = document.getElementById('panel'); return p && !p.classList.contains('hidden') ? p.getBoundingClientRect().right : (document.getElementById('nav').getBoundingClientRect().right || 68); },
  focus(lat, lon, zoom) { if (UI.isPhone() && UI.tab !== 'map') UI.open('map'); if (zoom) this.zoom = zoom; const k = this.k(); this.cLon = lon - (this.panelInset() / 2) / k; this.cY = this.my(lat); this.clampView(); this.dirty = true; },

  /* ---------- warstwa bazowa (ląd, granice, lotniska) ---------- */
  drawBase() {
    const c = this.bctx, W = this.W, H = this.H;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0b2239'); g.addColorStop(1, '#0e2d4a');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    // siatka
    c.strokeStyle = 'rgba(120,170,220,.08)'; c.lineWidth = 1;
    const offs = this.offsets();
    for (const off of offs) for (let lon = -180; lon < 180; lon += 30) { const [x] = this.proj(0, lon + off); c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
    for (let lat = -60; lat <= 80; lat += 20) { const [, y] = this.proj(lat, 0); c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    const home = Game.s ? Game.s.airline.country : null;
    for (const off of offs) for (const cty of WORLD_MAP) {
      c.beginPath();
      for (const ring of cty.r) {
        for (let i = 0; i < ring.length; i += 2) {
          const [x, y] = this.proj(ring[i + 1], ring[i] + off);
          i ? c.lineTo(x, y) : c.moveTo(x, y);
        }
        c.closePath();
      }
      c.fillStyle = cty.iso === home ? '#3c5a44' : '#26384a';
      c.fill();
      c.strokeStyle = cty.iso === home ? '#6fa07a' : 'rgba(160,190,220,.22)'; c.lineWidth = cty.iso === home ? 1.2 : 0.6; c.stroke();
    }
    this.dirty = false;
  },

  /* ---------- klatka ---------- */
  draw() {
    if (!this.W) return;
    if (this.dirty) this.drawBase();
    const c = this.ctx, s = Game.s;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(this.base, 0, 0);
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (!s) return;
    const col = s.airline.color;
    const used = new Set();
    // trasy konkurencji (blade)
    if (this.layers.ai && s.aiRoutes) for (const r of s.aiRoutes) { const a = AI.ai(r.ai); if (a) this.arc(r.a, r.b, a.color, 1, 0.22, [2, 4]); }
    // trasy
    for (const r of s.routes) {
      used.add(r.from); used.add(r.to);
      const sel = this.selected && ((this.selected.type === 'route' && this.selected.id === r.id) || (this.selected.type === 'ac' && Game.aircraft(this.selected.id)?.routeId === r.id));
      const active = s.fleet.some(a => a.routeId === r.id);
      this.arc(r.from, r.to, sel ? '#ffffff' : col, sel ? 2.6 : 1.6, active ? (sel ? 1 : 0.75) : 0.3, active ? null : [5, 5]);
    }
    if (this.routePreview) this.arc(this.routePreview[0], this.routePreview[1], '#ffd54f', 2, 0.9, [6, 4]);
    // lotniska
    const showAll = this.zoom >= 2.2;
    const offs = this.offsets();
    for (const off of offs) for (const a of AP_LIST) {
      const [x, y] = this.proj(a.lat, a.lon + off);
      if (x < -20 || y < -20 || x > this.W + 20 || y > this.H + 20) continue;
      const hub = s.hubs.includes(a.iata), mine = used.has(a.iata);
      const r = 1.4 + a.size * 0.55 * Math.min(1.6, Math.sqrt(this.zoom));
      if (a.premium) { c.beginPath(); c.arc(x, y, r + 2.2, 0, 7); c.strokeStyle = '#ffc94d'; c.lineWidth = 1.3; c.stroke(); }
      c.beginPath();
      if (hub) { c.rect(x - r - 1.5, y - r - 1.5, (r + 1.5) * 2, (r + 1.5) * 2); c.fillStyle = col; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.stroke(); }
      else { c.arc(x, y, r, 0, 7); c.fillStyle = mine ? '#e3f2fd' : 'rgba(170,200,230,.75)'; c.fill(); }
      const hov = this.hover && this.hover.type === 'ap' && this.hover.id === a.iata;
      if (hov) { c.beginPath(); c.arc(x, y, r + 5, 0, 7); c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.stroke(); }
      if (showAll || hub || mine || hov || a.size >= 5) {
        c.font = `${hub ? 'bold ' : ''}${hub || hov ? 12 : 10}px system-ui,sans-serif`;
        c.fillStyle = hub ? '#fff' : a.premium ? '#ffe28a' : 'rgba(220,235,250,.8)';
        c.fillText(a.iata, x + r + 3, y - r - 1);
      }
    }
    // pogoda
    if (this.layers.wx && s.weather) {
      c.font = `${U.clamp(10 + this.zoom * 1.5, 12, 20)}px system-ui`; c.textAlign = 'center';
      for (const w of s.weather) {
        if (w.until <= s.t) continue;
        const a = AP[w.iata]; const [x, y] = this.proj(a.lat, this.near(a.lon));
        if (x < -20 || y < -20 || x > this.W + 20 || y > this.H + 20) continue;
        if (w.sev === 3) { c.beginPath(); c.arc(x, y, 11, 0, 7); c.fillStyle = 'rgba(255,82,82,.28)'; c.fill(); }
        c.globalAlpha = w.sev === 1 ? 0.6 : 1; c.fillText(World.WX[w.type].icon, x, y - 8); c.globalAlpha = 1;
      }
      c.textAlign = 'left';
    }
    // samoloty konkurencji
    this.aiFlights = this.layers.ai && this.layers.aiPlanes ? AI.flights() : [];
    const aps = U.clamp(5 + this.zoom * 1.2, 7, 15);
    for (const f of this.aiFlights) for (const off of offs) {
      const [x, y] = this.proj(f.lat, f.lon + off);
      if (x < -20 || x > this.W + 20 || y < -20 || y > this.H + 20) continue;
      const sel = this.selected && this.selected.type === 'aiac' && this.selected.id === f.id;
      c.save(); c.translate(x, y); c.rotate(f.rot); c.globalAlpha = sel ? 1 : 0.75;
      PlaneArt.top(c, f.model, sel ? aps * 1.4 : aps, f.ai.color);
      c.restore();
    }
    // samoloty
    const ps = U.clamp(7 + this.zoom * 1.5, 9, 20);
    for (const ac of s.fleet) {
      if (ac.status !== 'flying') continue;
      const p = Game.position(ac); if (!p) continue;
      for (const off of offs) {
      const [x, y] = this.proj(p[0], p[1] + off);
      if (x < -30 || x > this.W + 30) continue;
      const sel = this.selected && this.selected.type === 'ac' && this.selected.id === ac.id;
      c.save(); c.translate(x, y); c.rotate(p[2]);
      if (sel) { c.beginPath(); c.arc(0, 0, ps + 5, 0, 7); c.fillStyle = 'rgba(255,255,255,.18)'; c.fill(); }
      PlaneArt.top(c, Game.model(ac), ps, sel ? '#ffffff' : col);
      c.restore();
      if (sel || this.zoom > 3) { c.font = '10px system-ui'; c.fillStyle = '#fff'; c.fillText(ac.reg, x + ps, y + ps + 4); }
      }
    }
    // napisy +$ / -$
    const now = performance.now();
    this.floaters = this.floaters.filter(f => now - f.t0 < 1800);
    for (const f of this.floaters) {
      const a = (now - f.t0) / 1800;
      const [x, y] = this.proj(f.lat, this.near(f.lon));
      c.globalAlpha = 1 - a; c.font = 'bold 12px system-ui'; c.fillStyle = f.v >= 0 ? '#69f0ae' : '#ff8a80';
      c.fillText((f.v >= 0 ? '+' : '') + U.money(f.v), x + 6, y - 10 - a * 24);
      c.globalAlpha = 1;
    }
  },
  arc(from, to, color, width, alpha, dash) {
    const A = AP[from], B = AP[to], c = this.ctx;
    const n = Math.max(8, Math.ceil(Game.dist(from, to) / 150));
    const pts = []; let prev = null;
    for (let i = 0; i <= n; i++) {
      let [lat, lon] = U.gcPoint(A.lat, A.lon, B.lat, B.lon, i / n);
      if (prev !== null) { while (lon - prev > 180) lon -= 360; while (lon - prev < -180) lon += 360; }
      pts.push([lat, lon]); prev = lon;
    }
    c.save(); c.globalAlpha = alpha; c.strokeStyle = color; c.lineWidth = width; if (dash) c.setLineDash(dash);
    const base = this.near(pts[0][1]) - pts[0][1];
    for (const off of [-360, 0, 360]) {
      c.beginPath();
      pts.forEach(([lat, lon], i) => { const [x, y] = this.proj(lat, lon + base + off); i ? c.lineTo(x, y) : c.moveTo(x, y); });
      c.stroke();
    }
    c.restore();
  },
  floater(iata, v) { const a = AP[iata]; if (a && this.floaters.length < 8 && (!Game.s || Game.s.speed <= 8)) this.floaters.push({ lat: a.lat, lon: a.lon, v, t0: performance.now() }); },
  pick(mx, my) {
    const s = Game.s; if (!s) return null;
    const T = this.touch ? 2 : 1; let best = null, bd = 14 * T;
    for (const ac of s.fleet) {
      if (ac.status !== 'flying') continue;
      const p = Game.position(ac); const [x, y] = this.proj(p[0], this.near(p[1]));
      const d = Math.hypot(x - mx, y - my); if (d < bd) { bd = d; best = { type: 'ac', id: ac.id }; }
    }
    if (best) return best;
    bd = 10 * T;
    for (const f of this.aiFlights || []) {
      const [x, y] = this.proj(f.lat, this.near(f.lon));
      const d = Math.hypot(x - mx, y - my); if (d < bd) { bd = d; best = { type: 'aiac', id: f.id }; }
    }
    if (best) return best;
    for (const a of AP_LIST) {
      const [x, y] = this.proj(a.lat, this.near(a.lon));
      const d = Math.hypot(x - mx, y - my); if (d < bd) { bd = d; best = { type: 'ap', id: a.iata }; }
    }
    return best;
  },
  updateTip(cx, cy) {
    const tip = U.$('#maptip'); if (!tip) return;
    const h = this.hover;
    if (!h) { tip.style.display = 'none'; return; }
    let html = '';
    if (h.type === 'ap') {
      const a = AP[h.id];
      const w = World.weatherAt(a.iata), sm = World.seasonMult(a.iata);
      html = `<b>${U.flag(a.cc)} ${a.iata}</b> – ${U.escape(a.city)}<br><small>${U.escape(a.name)} · ${U.stars(a.size)}${a.premium ? ' · <span class="gold">PREMIUM</span>' : ''}</small>`
        + `<br><small>Sezon: ${sm >= 1 ? '<span class="good">' : '<span class="bad">'}${Math.round(sm * 100)}%</span>${w ? ` · ${World.WX[w.type].icon} ${World.WX[w.type].name}${w.sev === 3 ? ' – ZAMKNIĘTE' : ''}` : ''}</small>`;
    } else if (h.type === 'aiac') {
      const f = (this.aiFlights || []).find(x => x.id === h.id); if (!f) { tip.style.display = 'none'; return; }
      html = `<b style="color:${f.ai.color}">●</b> <b>${U.escape(f.ai.name)}</b> · ${f.reg}<br><small>${f.model.name} · ${f.from} → ${f.to} · ${Math.round(f.f * 100)}%</small><br><small class="muted">Konkurencja (linia AI)</small>`;
    } else {
      const ac = Game.aircraft(h.id); const m = Game.model(ac);
      html = `<b>${ac.reg}</b> · ${m.name}<br><small>${ac.from} → ${ac.to} · ${U.num(ac.leg.eco + ac.leg.prem, Game.mode === 'cargo' ? 1 : 0)} ${Game.unit()}${ac.leg.ferry ? ' (przelot techniczny)' : ''}${Game.mode === 'pax' && !ac.leg.ferry ? ` <span class="muted">(${ac.leg.f ? ac.leg.f + 'F ' : ''}${ac.leg.j || 0}J ${ac.leg.y ?? ac.leg.eco}Y)</span>` : ''}${ac.leg.delay > 15 ? ` · <span class="bad">⏳ +${Math.round(ac.leg.delay)} min</span>` : ''}</small>`;
    }
    tip.innerHTML = html; tip.style.display = 'block';
    tip.style.left = (cx + 14) + 'px'; tip.style.top = (cy + 14) + 'px';
  }
};
