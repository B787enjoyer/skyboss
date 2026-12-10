/* ===== Grafika samolotów v2 =====
   Profil boczny generowany z parametrów "look" każdego modelu (proporcje, nos, silniki,
   winglety, górny pokład, podwozie…), w barwach linii i z logo na usterzeniu.       */
const PlaneArt = {
  PATTERNS: [
    { id: 'classic', name: 'Klasyczny pas' }, { id: 'tail', name: 'Biały + ogon' }, { id: 'belly', name: 'Kolorowy brzuch' },
    { id: 'full', name: 'Pełny kolor' }, { id: 'swoosh', name: 'Fala' }, { id: 'stripes', name: 'Trzy pasy' },
    { id: 'nose', name: 'Nos i ogon' }, { id: 'retro', name: 'Retro' }
  ],
  /* liv = { pattern, colors: [kolor 1, kolor 2, kolor 3] } */
  side(m, liv, w = 220, logo = null) {
    if (typeof m === 'string') m = (window.AIRCRAFT || []).find(x => x.shape === m) || {};
    if (!liv || typeof liv === 'string') liv = { pattern: 'classic', colors: [liv || '#1565c0', '#90caf9', '#ffffff'] };
    const [c1, c2, c3] = liv.colors, pat = liv.pattern || 'classic';
    const color = c1, accent = c2;
    const k = Object.assign({ ratio: 10, nose: 'airbus', wing: 'low', eng: 'fan', engN: 1, engSize: 1, tail: 'conv', winglet: 'none', gear: 2, deck2: 0, rows: 1, cargo: m.type === 'cargo', fixed: false, strut: false, finH: 1.7, tailLen: 0.22 }, m.look || {});
    const uid = 'p' + Math.random().toString(36).slice(2, 8);
    const L = 196, D = L / k.ratio, x0 = 20, x1 = x0 + L, ground = 92;
    const gearH = D * (k.wing === 'high' ? (k.fixed ? 0.65 : 0.5) : k.eng === 'prop' ? 0.75 : m.shape === 'wide' || m.shape === 'jumbo' ? 0.72 : 0.85);
    const cy = ground - D / 2 - gearH, T = cy - D / 2, B = cy + D / 2;
    const n = k.nose === 'b787' || k.nose === 'a350' ? D * 1.9 : k.nose === 'prop' ? D * 1.1 : k.nose === 'single' ? D * 0.9 : k.nose === 'b737' ? D * 1.5 : D * 1.6;
    const tl = L * k.tailLen;
    const o = [];
    o.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 100" width="${w}" height="${w * 100 / 240}">`);
    o.push(`<defs><linearGradient id="${uid}f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#eef2f6"/><stop offset="1" stop-color="#c9d3dc"/></linearGradient>
      <linearGradient id="${uid}e" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e3e8ec"/><stop offset="1" stop-color="#9aa7b2"/></linearGradient>
      <clipPath id="${uid}c"><path id="${uid}fp" d="FUSE"/></clipPath></defs>`);
    o.push(`<ellipse cx="${(x0 + x1) / 2}" cy="${ground + 2}" rx="${L / 2.1}" ry="3" fill="rgba(0,0,0,.2)"/>`);
    // --- usterzenie pionowe
    const fh = D * k.finH, fb0 = x1 - tl * 1.05, fb1 = x1 - tl * 0.12;
    const finTopX0 = fb0 + tl * 0.62, finTopX1 = x1 + tl * 0.02;
    const fin = `M${fb0} ${T + 1} L${finTopX0} ${T - fh} L${finTopX1} ${T - fh} L${fb1} ${T + D * 0.25} Z`;
    const finFill = pat === 'full' ? c2 : c1;
    o.push(`<clipPath id="${uid}t"><path d="${fin}"/></clipPath><path d="${fin}" fill="${finFill}"/>`);
    const fdec = { tail: `<path d="M${fb0} ${T - fh * 0.15} L${x1 + 5} ${T - fh * 0.75} L${x1 + 5} ${T - fh * 0.6} L${fb0} ${T} Z" fill="${c2}"/>`,
      stripes: `<rect x="${fb0}" y="${T - fh * 0.3}" width="${tl * 1.3}" height="${fh * 0.08}" fill="${c2}"/><rect x="${fb0}" y="${T - fh * 0.18}" width="${tl * 1.3}" height="${fh * 0.08}" fill="${c3}"/>`,
      retro: `<rect x="${fb0}" y="${T - fh * 0.72}" width="${tl * 1.3}" height="${fh * 0.1}" fill="#ffffff"/>`,
      full: `<path d="M${fb0 + tl * 0.5} ${T + 2} L${x1 + 5} ${T - fh * 0.9} L${x1 + 5} ${T + 2} Z" fill="${c3}" opacity=".9"/>`,
      swoosh: `<path d="M${fb0} ${T} Q${fb0 + tl * 0.6} ${T - fh * 0.5} ${x1 + 5} ${T - fh * 1.05} L${x1 + 5} ${T - fh * 0.85} Q${fb0 + tl * 0.7} ${T - fh * 0.35} ${fb0 + tl * 0.3} ${T + 2} Z" fill="${c2}"/>`,
      belly: `<rect x="${fb0}" y="${T - fh * 0.12}" width="${tl * 1.3}" height="${fh * 0.12}" fill="${c2}"/>` }[pat];
    if (fdec) o.push(`<g clip-path="url(#${uid}t)">${fdec}</g>`);
    if (k.dorsal !== false) o.push(`<path d="M${fb0 - tl * 0.3} ${T + 0.5} Q${fb0} ${T - 0.5} ${fb0 + tl * 0.25} ${T - fh * 0.25} L${fb0 + tl * 0.2} ${T + 1} Z" fill="${finFill}"/>`);
    if (logo) { const lx = (finTopX0 + fb0 + finTopX1 + fb1) / 4 + 1, ly = T - fh * 0.45, r = Math.min(fh * 0.24, 9); o.push(`<image href="${logo}" x="${lx - r}" y="${ly - r}" width="${r * 2}" height="${r * 2}" clip-path="circle(50%)"/>`); }
    if (k.tail === 'T') o.push(`<path d="M${finTopX0 - tl * 0.25} ${T - fh + 1} L${finTopX1 + tl * 0.08} ${T - fh - 1} L${finTopX1 + tl * 0.1} ${T - fh + 2.5} L${finTopX0 - tl * 0.2} ${T - fh + 3} Z" fill="${finFill}" stroke="rgba(0,0,0,.25)" stroke-width=".5"/>`);
    else if (k.tail === 'cruciform') o.push(`<path d="M${fb0 + tl * 0.3} ${T - fh * 0.35} L${x1 + 2} ${T - fh * 0.42} L${x1 + 2} ${T - fh * 0.32} Z" fill="#9aa7b2"/>`);
    // --- kadłub
    let nosePath;
    const ny = cy + D * (k.nose === 'boeing' || k.nose === 'b737' ? 0.12 : k.nose === 'b787' ? 0.08 : 0.05);
    if (k.nose === 'airbus' || k.nose === 'a350') nosePath = `M${x0 + n} ${T} C${x0 + n * 0.35} ${T} ${x0} ${cy - D * 0.15} ${x0} ${ny} C${x0} ${B - D * 0.12} ${x0 + n * 0.3} ${B} ${x0 + n} ${B}`;
    else if (k.nose === 'b787') nosePath = `M${x0 + n} ${T} C${x0 + n * 0.45} ${T} ${x0 + n * 0.05} ${cy - D * 0.12} ${x0} ${ny} C${x0 + n * 0.05} ${B - D * 0.05} ${x0 + n * 0.4} ${B} ${x0 + n} ${B}`;
    else if (k.nose === 'boeing' || k.nose === 'b737') nosePath = `M${x0 + n} ${T} C${x0 + n * 0.4} ${T + D * 0.02} ${x0 + n * 0.08} ${cy - D * 0.05} ${x0} ${ny} C${x0 + n * 0.04} ${B - D * 0.08} ${x0 + n * 0.35} ${B} ${x0 + n} ${B}`;
    else if (k.nose === 'single') nosePath = `M${x0 + n} ${T} L${x0 + n * 0.5} ${T + D * 0.12} L${x0} ${cy - D * 0.2} L${x0} ${cy + D * 0.25} L${x0 + n * 0.5} ${B} L${x0 + n} ${B}`;
    else nosePath = `M${x0 + n} ${T} C${x0 + n * 0.3} ${T} ${x0} ${cy - D * 0.2} ${x0} ${cy + D * 0.05} C${x0} ${B - D * 0.15} ${x0 + n * 0.3} ${B} ${x0 + n} ${B}`;
    const tailTipY = T + D * (k.tail === 'T' ? 0.18 : 0.25);
    const fuse = `${nosePath} L${x1 - tl} ${B} Q${x1 - tl * 0.35} ${B - D * 0.15} ${x1} ${tailTipY + D * 0.12} L${x1 + 1.5} ${tailTipY} L${x1 - tl * 0.25} ${T} Z`;
    o[1] = o[1].replace('FUSE', fuse);
    o.push(`<path d="${fuse}" fill="url(#${uid}f)" stroke="#aab6c1" stroke-width=".7"/>`);
    // górny pokład (747) lub garb
    if (k.deck2 > 0 && k.deck2 < 1) {
      const hx = x0 + L * k.deck2, hh = D * 0.38;
      o.push(`<path d="M${x0 + n * 0.55} ${T + D * 0.05} C${x0 + n * 0.9} ${T - hh * 1.05} ${x0 + n * 1.6} ${T - hh} ${x0 + n * 2.1} ${T - hh} L${hx - D * 0.6} ${T - hh} C${hx - D * 0.1} ${T - hh} ${hx} ${T - hh * 0.3} ${hx + D * 0.8} ${T + 0.3} Z" fill="url(#${uid}f)" stroke="#aab6c1" stroke-width=".7"/>`);
    }
    // malowanie kadłuba (w obrysie kadłuba)
    const BX = `x="${x0 - 5}" width="${L + 10}"`;
    const body = {
      classic: `<rect ${BX} y="${cy + D * 0.18}" height="${D * 0.1}" fill="${c1}"/><rect ${BX} y="${cy + D * 0.3}" height="${D * 0.06}" fill="${c2}"/><path d="M${x1 - tl * 1.6} ${B + 2} L${x1 + 2} ${tailTipY - 2} L${x1 + 2} ${B + 2} Z" fill="${c1}" opacity=".9"/>`,
      tail: `<rect ${BX} y="${B - D * 0.08}" height="${D * 0.1}" fill="${c3}" opacity=".6"/>`,
      belly: `<rect ${BX} y="${cy + D * 0.12}" height="${D}" fill="${c1}"/><rect ${BX} y="${cy + D * 0.05}" height="${D * 0.07}" fill="${c2}"/>`,
      full: `<rect ${BX} y="${T - 30}" height="${D + 60}" fill="${c1}"/><rect ${BX} y="${B - D * 0.2}" height="${D}" fill="${c3}" opacity=".85"/>`,
      swoosh: `<path d="M${x0 + L * 0.25} ${B + 2} Q${x0 + L * 0.6} ${B - D * 0.2} ${x1 + 4} ${T - 2} L${x1 + 4} ${T + D * 0.35} Q${x0 + L * 0.65} ${B + D * 0.05} ${x0 + L * 0.45} ${B + 2} Z" fill="${c1}"/><path d="M${x0 + L * 0.35} ${B + 2} Q${x0 + L * 0.62} ${B - D * 0.05} ${x1 + 4} ${T + D * 0.45} L${x1 + 4} ${T + D * 0.6} Q${x0 + L * 0.66} ${B + D * 0.08} ${x0 + L * 0.5} ${B + 2} Z" fill="${c2}"/>`,
      stripes: `<rect ${BX} y="${cy + D * 0.1}" height="${D * 0.08}" fill="${c1}"/><rect ${BX} y="${cy + D * 0.2}" height="${D * 0.08}" fill="${c2}"/><rect ${BX} y="${cy + D * 0.3}" height="${D * 0.08}" fill="${c3}"/>`,
      nose: `<path d="M${x0 - 2} ${T - 20} L${x0 + L * 0.22} ${T - 20} L${x0 + L * 0.16} ${B + 4} L${x0 - 2} ${B + 4} Z" fill="${c1}"/><rect ${BX} y="${cy + D * 0.22}" height="${D * 0.06}" fill="${c2}"/><path d="M${x1 - tl * 1.4} ${B + 2} L${x1 - tl * 0.9} ${T - 2} L${x1 + 4} ${T - 2} L${x1 + 4} ${B + 2} Z" fill="${c1}"/>`,
      retro: `<rect ${BX} y="${cy - D * 0.24}" height="${D * 0.24}" fill="${c1}"/><rect ${BX} y="${cy + D * 0.02}" height="${D * 0.06}" fill="${c2}"/><rect ${BX} y="${cy + D * 0.22}" height="${D}" fill="#b8c2ca"/>`
    }[pat] || '';
    o.push(`<g clip-path="url(#${uid}c)">${body}</g>`);
    const engCol = { tail: c3, belly: c1, full: c3, swoosh: c1, nose: c2, stripes: c1, classic: k.engColor ? c1 : null, retro: null }[pat];
    k.engColor = engCol;
    const winC = pat === 'full' || pat === 'retro' ? '#d7e6f3' : '#243446';
    // okna
    const wy = cy - D * 0.13, ws = D * 0.16;
    const winStart = x0 + n * 1.05, winEnd = x1 - tl * 1.05;
    if (!k.cargo) {
      const rows = k.rows === 2 ? [cy - D * 0.27, cy + D * 0.02] : [wy];
      const pitch = Math.max(ws * 1.9, 3.2);
      for (const ry of rows) for (let x = winStart + pitch; x < winEnd; x += pitch) o.push(`<rect x="${x.toFixed(1)}" y="${ry.toFixed(1)}" width="${(ws * 0.85).toFixed(1)}" height="${(ws * 1.05).toFixed(1)}" rx="${ws * 0.4}" fill="${winC}"/>`);
      if (k.deck2 > 0 && k.deck2 < 1) for (let x = x0 + n * 1.4; x < x0 + L * k.deck2 - D * 0.5; x += pitch) o.push(`<rect x="${x}" y="${T - D * 0.27}" width="${ws * 0.85}" height="${ws}" rx="${ws * 0.4}" fill="${winC}"/>`);
      // drzwi
      for (const dx of [winStart - ws * 0.3, winEnd - ws * 2]) o.push(`<rect x="${dx}" y="${cy - D * 0.3}" width="${ws * 1.6}" height="${D * 0.55}" rx="1" fill="none" stroke="#9fb0bf" stroke-width=".6"/>`);
    } else {
      o.push(`<rect x="${winStart + D * 0.2}" y="${T + D * 0.15}" width="${D * 1.6}" height="${D * 0.6}" rx="1" fill="none" stroke="#9fb0bf" stroke-width=".8"/>`);
      o.push(`<rect x="${winStart - ws * 0.4}" y="${cy - D * 0.3}" width="${ws * 1.4}" height="${D * 0.5}" rx="1" fill="none" stroke="#9fb0bf" stroke-width=".6"/>`);
    }
    // kokpit
    const cx0 = x0 + n * 0.28, cyw = cy - D * 0.2;
    if (k.nose === 'a350') o.push(`<path d="M${x0 + n * 0.12} ${cy - D * 0.06} Q${x0 + n * 0.3} ${T + D * 0.08} ${x0 + n * 0.62} ${T + D * 0.12} L${x0 + n * 0.66} ${cy - D * 0.1} Q${x0 + n * 0.3} ${cy} ${x0 + n * 0.12} ${cy - D * 0.06} Z" fill="#11161c"/>`);
    else if (k.nose === 'single') o.push(`<path d="M${x0 + n * 0.75} ${T + D * 0.05} L${x0 + n * 1.25} ${T + D * 0.05} L${x0 + n * 1.25} ${cy - D * 0.05} L${x0 + n * 0.62} ${cy - D * 0.05} Z" fill="#203040"/>`);
    else o.push(`<path d="M${cx0} ${cyw + D * 0.12} L${cx0 + n * 0.18} ${T + D * 0.13} L${cx0 + n * 0.45} ${T + D * 0.1} L${cx0 + n * 0.42} ${cyw + D * 0.1} Z" fill="#1b2733"/>`);
    if (k.noseBulge) o.push(`<path d="M${x0 + n * 0.9} ${B - 0.5} Q${x0 + n * 1.6} ${B + D * 0.18} ${x0 + n * 2.6} ${B - 0.5} Z" fill="#dde3e8" stroke="#aab6c1" stroke-width=".5"/>`);
    if (k.pod) o.push(`<path d="M${x0 + n * 1.1} ${B} L${x0 + L * 0.62} ${B} Q${x0 + L * 0.66} ${B + D * 0.1} ${x0 + L * 0.6} ${B + D * 0.25} L${x0 + n * 1.3} ${B + D * 0.25} Z" fill="#d5dce2" stroke="#9aa7b2" stroke-width=".6"/>`);
    // skrzydło (widok z boku, z perspektywą)
    const wx = x0 + L * (k.wingPos || (k.wing === 'high' ? 0.4 : 0.38)), ch = L * (k.chord || 0.15);
    let wy0, wingTipX = wx + ch * 0.9, wingTipY;
    if (k.wing === 'high') {
      wy0 = T + D * 0.05; wingTipY = T - D * 0.05;
      o.push(`<path d="M${wx} ${wy0} L${wx + ch} ${wy0} L${wx + ch * 1.05} ${wy0 + D * 0.14} L${wx + ch * 0.05} ${wy0 + D * 0.16} Z" fill="#b6c2cc" stroke="#8a98a5" stroke-width=".5"/>`);
      if (k.strut) o.push(`<line x1="${wx + ch * 0.3}" y1="${B - D * 0.05}" x2="${wx + ch * 0.5}" y2="${wy0 + D * 0.12}" stroke="#7c8a96" stroke-width="1"/>`);
    } else {
      wy0 = B - D * 0.1; wingTipY = B - D * (0.32 + (k.dihedral || 0.3) * 0.25); wingTipX = wx + ch * 1.35;
      o.push(`<path d="M${wx} ${wy0} L${wingTipX} ${wingTipY} L${wingTipX + ch * 0.35} ${wingTipY + D * 0.03} L${wx + ch * 0.95} ${wy0 + D * 0.1} Z" fill="#b9c4ce" stroke="#8a98a5" stroke-width=".5"/>`);
      o.push(`<path d="M${wx - ch * 0.15} ${B - D * 0.22} Q${wx + ch * 0.5} ${B + D * 0.1} ${wx + ch * 1.15} ${B - D * 0.18} Z" fill="#dde3e8" stroke="#aab6c1" stroke-width=".5"/>`);
      // winglety
      const tx = wingTipX + ch * 0.2, ty = wingTipY;
      const wl = D * (k.wingletH || 0.45);
      if (k.winglet === 'sharklet') o.push(`<path d="M${tx - 2} ${ty} Q${tx + 1} ${ty - wl * 0.4} ${tx + 2.5} ${ty - wl} L${tx + 4} ${ty - wl} L${tx + 3} ${ty} Z" fill="${color}"/>`);
      if (k.winglet === 'blended') o.push(`<path d="M${tx - 3} ${ty} Q${tx} ${ty - wl * 0.2} ${tx + 1} ${ty - wl * 1.1} L${tx + 3} ${ty - wl * 1.1} L${tx + 2} ${ty} Z" fill="${color}"/>`);
      if (k.winglet === 'split') o.push(`<path d="M${tx - 2} ${ty} L${tx + 2.5} ${ty - wl} L${tx + 4.5} ${ty - wl} L${tx + 3} ${ty} L${tx + 3.5} ${ty + wl * 0.45} L${tx + 1.8} ${ty + wl * 0.45} Z" fill="${color}"/>`);
      if (k.winglet === 'a350') o.push(`<path d="M${tx - 4} ${ty} Q${tx + 1} ${ty - wl * 0.15} ${tx + 3} ${ty - wl * 0.9} L${tx + 4.5} ${ty - wl * 0.9} Q${tx + 3.5} ${ty - wl * 0.2} ${tx + 2} ${ty} Z" fill="${color}"/>`);
      if (k.winglet === 'fence') o.push(`<path d="M${tx} ${ty + wl * 0.35} L${tx + 2.5} ${ty - wl * 0.55} L${tx + 4} ${ty - wl * 0.55} L${tx + 3.5} ${ty + wl * 0.35} Z" fill="${color}"/>`);
      if (k.winglet === 'raked') o.push(`<path d="M${tx - 4} ${ty} L${tx + 6} ${ty - 1.5} L${tx + 1} ${ty + 1} Z" fill="#c2ccd5"/>`);
      if (k.winglet === 'fin') o.push(`<path d="M${tx - 1} ${ty} L${tx + 1.5} ${ty - wl * 0.8} L${tx + 3.5} ${ty - wl * 0.8} L${tx + 3} ${ty} Z" fill="${color}"/>`);
    }
    // silniki
    const nac = (x, y, len, h, chev) => {
      let s = `<rect x="${x}" y="${y}" width="${len}" height="${h}" rx="${h * 0.45}" fill="url(#${uid}e)" stroke="#7f8d99" stroke-width=".6"/>`;
      s += `<rect x="${x}" y="${y}" width="${len * 0.55}" height="${h}" rx="${h * 0.45}" fill="${k.engColor || 'rgba(255,255,255,0)'}" opacity=".9"/>`;
      s += `<ellipse cx="${x + 0.8}" cy="${y + h / 2}" rx="${Math.max(0.8, h * 0.12)}" ry="${h * 0.42}" fill="#3b4652"/>`;
      if (chev) for (let i = 0; i < 4; i++) s += `<path d="M${x + len - 0.5} ${y + h * (0.1 + i * 0.22)} l1.5 ${h * 0.11} l-1.5 ${h * 0.11}" fill="none" stroke="#7f8d99" stroke-width=".5"/>`;
      s += `<path d="M${x + len} ${y + h * 0.25} L${x + len + h * 0.45} ${y + h / 2} L${x + len} ${y + h * 0.75} Z" fill="#6b7782"/>`;
      return s;
    };
    const es = k.engSize;
    if (k.eng === 'fan') {
      const len = D * 1.35 * es, h = D * 0.62 * es;
      const ex = wx - len * 0.35, ey = B - h * 0.25;
      if (k.engN === 2) { o.push(nac(ex + ch * 0.8, ey - D * 0.22, len * 0.8, h * 0.8, k.chevron)); }
      o.push(`<path d="M${ex + len * 0.4} ${ey + 1} L${ex + len * 0.75} ${wy0 + 1} L${ex + len * 1.05} ${wy0 + 1} L${ex + len * 0.95} ${ey + 1} Z" fill="#9aa7b2"/>`);
      o.push(nac(ex, ey, len, h, k.chevron));
    } else if (k.eng === 'rear') {
      const len = D * 1.3 * es, h = D * 0.55 * es;
      o.push(`<rect x="${x1 - tl * 1.55}" y="${T + D * 0.1}" width="${len * 0.4}" height="${D * 0.2}" fill="#9aa7b2"/>`);
      o.push(nac(x1 - tl * 1.6 - len * 0.6, T - h * 0.15, len, h, false));
    } else if (k.eng === 'prop') {
      const len = D * (k.longNac ? 2.6 : 1.9) * es, h = D * 0.48 * es;
      const ex = wx - D * 0.3, ey = k.wing === 'high' ? T + D * 0.12 : B - h * 0.2;
      o.push(`<rect x="${ex}" y="${ey}" width="${len}" height="${h}" rx="${h * 0.45}" fill="url(#${uid}e)" stroke="#7f8d99" stroke-width=".6"/>`);
      o.push(`<path d="M${ex} ${ey + h * 0.2} Q${ex - D * 0.35} ${ey + h * 0.5} ${ex} ${ey + h * 0.8} Z" fill="#555"/>`);
      o.push(`<ellipse cx="${ex - D * 0.32}" cy="${ey + h / 2}" rx="${D * 0.16}" ry="${D * (k.propR || 0.85)}" fill="rgba(60,70,80,.22)" stroke="rgba(60,70,80,.35)" stroke-width=".5"/>`);
    } else if (k.eng === 'single') {
      o.push(`<ellipse cx="${x0 - 1.2}" cy="${cy}" rx="1.2" ry="${D * 0.85}" fill="rgba(40,48,56,.4)"/><path d="M${x0} ${cy - D * 0.15} L${x0 - 2.5} ${cy} L${x0} ${cy + D * 0.15} Z" fill="#555"/>`);
    }
    // podwozie
    const wheel = (x, r) => `<circle cx="${x}" cy="${ground - r}" r="${r}" fill="#1e2329"/><circle cx="${x}" cy="${ground - r}" r="${r * 0.4}" fill="#6b7782"/>`;
    const wr = U.clamp(D * 0.16, 2.2, 3.6);
    const nx = x0 + n * (k.fixed ? 0.5 : 0.75);
    o.push(`<line x1="${nx}" y1="${B - 1}" x2="${nx}" y2="${ground - wr}" stroke="#4a545e" stroke-width="1.3"/>`, wheel(nx, wr * 0.85));
    const mgx = k.wing === 'high' ? x0 + L * (k.mainGearPos || 0.48) : wx + ch * 0.55;
    const groups = k.bodyGear ? [mgx - wr * 3.2, mgx + wr * 3.2] : [mgx];
    for (const gx of groups) {
      const top = k.wing === 'high' && !k.fixed ? B - 1 : k.wing === 'high' ? B - D * 0.05 : B - 2;
      o.push(`<line x1="${gx}" y1="${top}" x2="${gx}" y2="${ground - wr}" stroke="#4a545e" stroke-width="1.8"/>`);
      const nW = k.gear >= 6 ? 3 : k.gear >= 4 ? 2 : 1;
      for (let i = 0; i < nW; i++) o.push(wheel(gx + (i - (nW - 1) / 2) * wr * 2.1, wr));
      if (k.fixed && k.pants) o.push(`<path d="M${gx - wr * 1.6} ${ground - wr} Q${gx} ${ground - wr * 2.6} ${gx + wr * 1.8} ${ground - wr * 0.9} L${gx + wr * 1.4} ${ground - wr * 0.6} Z" fill="${color}"/>`);
    }
    if (k.wing === 'high' && !k.fixed) o.push(`<path d="M${mgx - D * 0.5} ${B - D * 0.15} Q${mgx} ${B + D * 0.35} ${mgx + D * 0.7} ${B - D * 0.1} Z" fill="#dde3e8" stroke="#aab6c1" stroke-width=".5"/>`);
    o.push('</svg>');
    return o.join('');
  },

  /* Sylwetka z góry na mapie. Nos w kierunku +x */
  top(ctx, m, size, color) {
    const s = size, k = (m && m.look) || {};
    const shape = m.shape;
    ctx.fillStyle = color; ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 1;
    const wid = shape === 'jumbo' ? 0.2 : shape === 'wide' ? 0.17 : 0.14;
    const straight = k.wing === 'high' || shape === 'single' || shape === 'twinprop' || shape === 'turboprop';
    const sweep = straight ? 0.05 : shape === 'jumbo' || shape === 'wide' ? 0.42 : 0.33;
    const span = straight ? 1.05 : 0.95;
    ctx.beginPath(); ctx.ellipse(0, 0, s, s * wid, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(s * 0.28, -s * wid * 0.6); ctx.lineTo(-s * sweep, -s * span); ctx.lineTo(-s * (sweep + 0.18), -s * span);
    ctx.lineTo(-s * 0.22, -s * wid * 0.6); ctx.lineTo(-s * 0.22, s * wid * 0.6); ctx.lineTo(-s * (sweep + 0.18), s * span); ctx.lineTo(-s * sweep, s * span); ctx.lineTo(s * 0.28, s * wid * 0.6);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-s * 0.72, 0); ctx.lineTo(-s * 0.97, -s * 0.38); ctx.lineTo(-s * 1.04, -s * 0.38); ctx.lineTo(-s * 0.97, 0);
    ctx.lineTo(-s * 1.04, s * 0.38); ctx.lineTo(-s * 0.97, s * 0.38); ctx.closePath(); ctx.fill(); ctx.stroke();
    // silniki
    ctx.fillStyle = '#e8eef3';
    const engs = (k.eng === 'fan' ? (k.engN === 2 ? [0.3, 0.62] : [0.36]) : k.eng === 'prop' ? [0.3] : []);
    for (const e of engs) for (const sg of [-1, 1]) { const ex = s * 0.25 - e * s * sweep * 1.1; ctx.fillRect(ex - s * 0.1, sg * e * s * span - s * 0.04, s * 0.22, s * 0.08); }
    if (k.eng === 'rear') for (const sg of [-1, 1]) ctx.fillRect(-s * 0.68, sg * s * 0.17 - s * 0.04, s * 0.22, s * 0.08);
  }
};
