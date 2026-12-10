/* ===== Narzędzia ogólne ===== */
const U = {
  $(sel, root = document) { return root.querySelector(sel); },
  $$(sel, root = document) { return [...root.querySelectorAll(sel)]; },
  el(tag, attrs = {}, ...children) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === 'class') e.className = v;
      else if (k === 'html') e.innerHTML = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) e.setAttribute(k, v);
    }
    for (const c of children.flat()) if (c != null) e.append(c.nodeType ? c : document.createTextNode(c));
    return e;
  },
  money(v, short = true) {
    const neg = v < 0; v = Math.abs(v);
    let s;
    if (short && v >= 1e9) s = (v / 1e9).toFixed(2) + ' mld';
    else if (short && v >= 1e6) s = (v / 1e6).toFixed(2) + ' mln';
    else if (short && v >= 1e4) s = (v / 1e3).toFixed(1) + ' tys.';
    else s = Math.round(v).toLocaleString('pl-PL');
    return (neg ? '-' : '') + '$' + s;
  },
  num(v, d = 0) { return Number(v).toLocaleString('pl-PL', { maximumFractionDigits: d, minimumFractionDigits: d }); },
  pct(v, d = 0) { return (v * 100).toFixed(d) + '%'; },
  clamp(v, a, b) { return Math.max(a, Math.min(b, v)); },
  lerp(a, b, t) { return a + (b - a) * t; },
  rand(a = 0, b = 1) { return a + Math.random() * (b - a); },
  randInt(a, b) { return Math.floor(U.rand(a, b + 1)); },
  pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; },
  uid(prefix = 'id') { return prefix + '_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3); },
  flag(cc) {
    if (!cc || cc.length !== 2) return '🏳️';
    return String.fromCodePoint(...[...cc.toUpperCase()].map(c => 0x1F1E6 + c.charCodeAt(0) - 65));
  },
  rad(d) { return d * Math.PI / 180; },
  deg(r) { return r * 180 / Math.PI; },
  /* odległość po wielkim kole (km) */
  dist(lat1, lon1, lat2, lon2) {
    const R = 6371, dLat = U.rad(lat2 - lat1), dLon = U.rad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(U.rad(lat1)) * Math.cos(U.rad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
  },
  /* punkt pośredni na wielkim kole, f = 0..1 -> [lat, lon] */
  gcPoint(lat1, lon1, lat2, lon2, f) {
    const p1 = U.rad(lat1), l1 = U.rad(lon1), p2 = U.rad(lat2), l2 = U.rad(lon2);
    const d = 2 * Math.asin(Math.sqrt(Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin((l2 - l1) / 2) ** 2));
    if (d < 1e-9) return [lat1, lon1];
    const A = Math.sin((1 - f) * d) / Math.sin(d), B = Math.sin(f * d) / Math.sin(d);
    const x = A * Math.cos(p1) * Math.cos(l1) + B * Math.cos(p2) * Math.cos(l2);
    const y = A * Math.cos(p1) * Math.sin(l1) + B * Math.cos(p2) * Math.sin(l2);
    const z = A * Math.sin(p1) + B * Math.sin(p2);
    return [U.deg(Math.atan2(z, Math.hypot(x, y))), U.deg(Math.atan2(y, x))];
  },
  /* czas gry (minuty) -> tekst */
  gameDate(t) {
    const day = Math.floor(t / 1440) + 1;
    const m = Math.floor(t % 1440);
    return { day, hh: String(Math.floor(m / 60)).padStart(2, '0'), mm: String(m % 60).padStart(2, '0') };
  },
  duration(min) {
    const h = Math.floor(min / 60), m = Math.round(min % 60);
    return h ? `${h} h ${m} min` : `${m} min`;
  },
  stars(n, max = 5) { return `<span class="gold">${'★'.repeat(n)}</span><span class="dimstar">${'★'.repeat(Math.max(0, max - n))}</span>`; },
  escape(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
};
