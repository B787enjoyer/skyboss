/* ===== Edytor malowania (livery) ===== */
/* Kolor przewodni linii: w edytorze dostępne są jego odcienie (od czarnego do białego).
   Pełną paletę i dowolne kolory odblokowuje się za gotówkę z gry (BAL.PALETTE_UNLOCK). */
const Colors = {
  HUES: ['#1565c0', '#0d47a1', '#00838f', '#2e7d32', '#7cb342', '#f9a825', '#ef6c00', '#c62828', '#ad1457', '#6a1b9a', '#4e342e', '#455a64'],
  NAMES: ['Niebieski', 'Granatowy', 'Morski', 'Zielony', 'Limonkowy', 'Złoty', 'Pomarańczowy', 'Czerwony', 'Malinowy', 'Fioletowy', 'Brązowy', 'Grafitowy'],
  toHsl(hex) {
    const n = parseInt(hex.slice(1), 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let h = 0, s = 0;
    if (mx !== mn) { const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; }
    return [h * 360, s * 100, l * 100];
  },
  toHex(h, s, l) {
    s /= 100; l /= 100; const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
    const f = n => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))));
    return '#' + [f(0), f(8), f(4)].map(v => v.toString(16).padStart(2, '0')).join('');
  },
  /* odcienie koloru od prawie czarnego do białego */
  shades(hex, n = 14) {
    const [h, s] = this.toHsl(hex);
    const out = [];
    for (let i = 0; i < n; i++) { const l = 4 + i * (96 / (n - 1)); out.push(this.toHex(h, Math.min(90, s) * (l > 90 ? 0.5 : 1), Math.min(100, l))); }
    out[0] = '#0b0d10'; out[n - 1] = '#ffffff';
    return out;
  },
  sets(hex) { const sh = this.shades(hex); return [[hex, sh[10], '#ffffff'], ['#ffffff', hex, sh[3]], [sh[3], hex, sh[11]], [hex, '#ffffff', sh[2]], [sh[2], sh[9], '#ffffff'], [sh[11], hex, sh[4]]]; },
  inShades(c, hex) { return this.shades(hex).includes(c.toLowerCase()) || c.toLowerCase() === hex.toLowerCase(); }
};
const LIVERY_PALETTE = ['#0d47a1', '#1565c0', '#4fc3f7', '#00838f', '#2e7d32', '#9ccc65', '#f9a825', '#ffd54f', '#ef6c00', '#c62828', '#ad1457', '#6a1b9a', '#3e2723', '#212121', '#78909c', '#ffffff'];
const LIVERY_SETS = [['#1565c0', '#90caf9', '#ffffff'], ['#c62828', '#ffd54f', '#1a237e'], ['#0b2545', '#8da9c4', '#ef6c00'], ['#2e7d32', '#ffd54f', '#ffffff'], ['#6a1b9a', '#ce93d8', '#ffd54f'], ['#212121', '#ffd54f', '#c62828'], ['#00838f', '#80deea', '#ef6c00'], ['#ad1457', '#f8bbd0', '#212121']];
const LiveryEditor = {
  open(livery, onSave, opts = {}) {
    const L = { pattern: livery.pattern || 'classic', colors: [...livery.colors] };
    const models = window.AIRCRAFT.filter(m => m.type === (opts.mode || 'pax'));
    let model = opts.model || models.find(m => m.id === 'a20n' || m.id === 'b738f') || models[0];
    let slot = 0;
    const logo = opts.logo || null;
    const primary = opts.primary || livery.colors[0];
    const unlocked = () => opts.unlocked === undefined || (typeof opts.unlocked === 'function' ? opts.unlocked() : opts.unlocked);
    const palette = () => unlocked() ? [...new Set([...Colors.shades(primary, 7), ...LIVERY_PALETTE])] : Colors.shades(primary);
    const sets = () => unlocked() ? LIVERY_SETS.concat(Colors.sets(primary).slice(0, 3)) : Colors.sets(primary);
    const wrap = el('div', { class: 'livery' });
    const render = () => {
      wrap.innerHTML = '';
      wrap.append(
        el('div', { class: 'row' }, el('h3', { style: 'margin:0' }, '🎨 Edytor malowania'),
          el('select', { class: 'right', onchange: e => { model = AC[e.target.value]; render(); } }, models.map(m => el('option', { value: m.id, selected: m === model }, m.name)))),
        el('div', { class: 'acimg', style: 'margin:8px 0', html: PlaneArt.side(model, L, 560, logo) }),
        el('div', { class: 'small muted' }, 'Wzór malowania'),
        el('div', { class: 'patterns' }, PlaneArt.PATTERNS.map(p => el('div', { class: 'opt' + (L.pattern === p.id ? ' on' : ''), onclick: () => { L.pattern = p.id; render(); } },
          el('div', { html: PlaneArt.side(model, { pattern: p.id, colors: L.colors }, 150) }), el('div', { class: 'small' }, p.name)))),
        el('div', { class: 'small muted', style: 'margin-top:10px' }, 'Kolory (kolejność ma znaczenie – kliknij slot, potem kolor z palety)'),
        el('div', { class: 'slots' }, L.colors.map((c, i) => el('div', { class: 'cslot' + (slot === i ? ' on' : ''), onclick: () => { slot = i; render(); } },
          el('span', { class: 'small' }, ['1. Główny', '2. Drugi', '3. Akcent'][i]),
          unlocked() ? el('input', { type: 'color', value: c, oninput: e => { L.colors[i] = e.target.value; slot = i; refreshPreview(); }, onchange: () => render() }) : el('i', { class: 'cdot', style: `background:${c}` }),
          el('button', { class: 'small', title: 'W górę', disabled: i === 0, onclick: e => { e.stopPropagation(); [L.colors[i - 1], L.colors[i]] = [L.colors[i], L.colors[i - 1]]; slot = i - 1; render(); } }, '▲'),
          el('button', { class: 'small', title: 'W dół', disabled: i === 2, onclick: e => { e.stopPropagation(); [L.colors[i + 1], L.colors[i]] = [L.colors[i], L.colors[i + 1]]; slot = i + 1; render(); } }, '▼')))),
        el('div', { class: 'small muted', style: 'margin-top:10px' }, unlocked() ? 'Paleta (pełna – odblokowana)' : 'Odcienie Twojego koloru przewodniego'),
        el('div', { class: 'shades', style: 'margin-top:4px' }, palette().map(c => el('i', { class: L.colors[slot] === c ? 'on' : '', style: `background:${c}`, title: c, onclick: () => { L.colors[slot] = c; render(); } }))),
        !unlocked() && opts.onUnlock ? el('div', { class: 'row wrap', style: 'margin-top:8px' }, el('span', { class: 'small muted grow' }, '🔒 Chcesz innych kolorów? Odblokuj pełną paletę i dowolny wybór koloru.'),
          el('button', { class: 'small primary', onclick: () => opts.onUnlock(() => render()) }, `🔓 Odblokuj za ${U.money(BAL.PALETTE_UNLOCK)}`)) : null,
        el('div', { class: 'row wrap', style: 'margin-top:8px' },
          el('span', { class: 'small muted' }, 'Gotowe zestawy:'),
          sets().map(set => el('i', { class: 'setsw', style: `background:linear-gradient(90deg,${set[0]} 0 40%,${set[1]} 40% 75%,${set[2]} 75%)`, onclick: () => { L.colors = [...set]; render(); } })),
          el('button', { class: 'small', onclick: () => { L.colors.push(L.colors.shift()); render(); } }, '🔀 Przesuń kolejność'),
          el('button', { class: 'small', onclick: () => { L.colors = L.colors.map(() => U.pick(palette())); L.pattern = U.pick(PlaneArt.PATTERNS).id; render(); } }, '🎲 Losuj')),
        el('div', { class: 'row', style: 'margin-top:14px' },
          opts.cost ? el('span', { class: 'small muted' }, `Przemalowanie floty: ${U.money(opts.cost)}`) : null,
          el('button', { class: 'right', onclick: () => UI.closeModal() }, 'Anuluj'),
          el('button', { class: 'primary', onclick: () => { UI.closeModal(); onSave({ pattern: L.pattern, colors: [...L.colors] }); } }, 'Zapisz malowanie')));
    };
    const refreshPreview = () => { const box = U.$('.livery .acimg'); if (box) box.innerHTML = PlaneArt.side(model, L, 560, logo); };
    render();
    UI.modal(wrap);
    U.$('.modalbox').classList.add('wide');
  }
};
