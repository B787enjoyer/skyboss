/* ===== Własne kontrolki w stylu gry: listy rozwijane z wyszukiwarką =====
   Każdy <select> w grze jest automatycznie zamieniany na listę w stylu gry.
   Oryginalny <select> zostaje (ukryty), więc kod gry dalej czyta e.target.value.
   Wyszukiwanie: tekst opcji + atrybut data-search; dla lotnisk także nazwa, miasto, IATA i ICAO. */
const Widgets = {
  open: null,
  init() {
    const scan = root => { if (root.querySelectorAll) root.querySelectorAll('select:not([data-native]):not([data-enh])').forEach(s => this.enhance(s)); };
    scan(document.body);
    new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) { if (n.tagName === 'SELECT') { if (!n.dataset.native && !n.dataset.enh) this.enhance(n); } else scan(n); } })
      .observe(document.body, { childList: true, subtree: true });
    document.addEventListener('pointerdown', e => { if (this.open && !this.open.pop.contains(e.target) && !this.open.btn.contains(e.target)) this.close(); }, true);
    window.addEventListener('resize', () => this.close());
    document.addEventListener('scroll', e => { if (this.open && !this.open.pop.contains(e.target)) this.close(); }, true);
    document.addEventListener('keydown', e => { if (this.open && e.key === 'Escape') { e.stopPropagation(); this.close(); } }, true);
  },
  label(sel) { const o = sel.options[sel.selectedIndex]; return o ? o.textContent : '—'; },
  enhance(sel) {
    sel.dataset.enh = '1';
    const btn = el('button', { type: 'button', class: 'csel' + (sel.classList.contains('small') ? ' small' : '') + (sel.classList.contains('grow') ? ' grow' : '') + (sel.classList.contains('right') ? ' right' : '') },
      el('span', { class: 'csel-t' }, this.label(sel)), el('i', { class: 'csel-a' }, '▾'));
    if (sel.style.cssText) btn.style.cssText = sel.style.cssText;
    btn.disabled = sel.disabled;
    if (sel.title) btn.title = sel.title;
    btn.onclick = e => { e.preventDefault(); e.stopPropagation(); if (this.open && this.open.sel === sel) this.close(); else this.show(sel, btn); };
    sel.addEventListener('change', () => { U.$('.csel-t', btn).textContent = this.label(sel); });
    sel.classList.add('csel-native');
    sel.after(btn);
    sel._csel = btn;
  },
  searchText(o) {
    let t = o.textContent + ' ' + (o.dataset.search || '') + ' ' + o.value;
    const a = typeof AP !== 'undefined' && AP[o.value];
    if (a) t += ` ${a.iata} ${a.icao} ${a.name} ${a.city} ${(COUNTRIES[a.cc] || [])[0] || ''}`;
    return this.norm(t);
  },
  norm(s) { return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l'); },
  show(sel, btn) {
    this.close();
    const opts = [...sel.options];
    const searchable = opts.length > 8 || sel.dataset.search;
    const list = el('div', { class: 'csel-list' });
    const input = searchable ? el('input', { class: 'csel-q', placeholder: '🔎 Szukaj (nazwa, miasto, IATA, ICAO)…', autocomplete: 'off', spellcheck: 'false' }) : null;
    const index = opts.map(o => ({ o, t: this.searchText(o) }));
    let hi = -1, shown = [];
    const draw = () => {
      const q = input ? this.norm(input.value.trim()) : '';
      const words = q.split(/\s+/).filter(Boolean);
      list.innerHTML = '';
      shown = index.filter(x => !words.length || words.every(w => x.t.includes(w)));
      // dokładne trafienie kodu na górę
      if (q.length >= 3) shown.sort((a, b) => (b.o.value.toLowerCase() === q || (AP[b.o.value] && AP[b.o.value].icao.toLowerCase() === q)) - (a.o.value.toLowerCase() === q || (AP[a.o.value] && AP[a.o.value].icao.toLowerCase() === q)));
      shown.slice(0, 300).forEach((x, i) => {
        const o = x.o, a = typeof AP !== 'undefined' && AP[o.value];
        const row = el('div', { class: 'csel-o' + (o.selected ? ' on' : '') + (o.disabled ? ' off' : '') + (i === hi ? ' hi' : ''), onclick: () => { if (o.disabled) return; this.pick(sel, o.index); } },
          el('span', { class: 'grow' }, o.textContent),
          a && a.icao ? el('small', { class: 'muted' }, a.icao) : null);
        list.append(row);
      });
      if (!shown.length) list.append(el('div', { class: 'csel-empty muted small' }, 'Nic nie znaleziono'));
      if (shown.length > 300) list.append(el('div', { class: 'csel-empty muted small' }, `…i ${shown.length - 300} więcej – zawęź wyszukiwanie`));
    };
    const pop = el('div', { class: 'csel-pop' + (UI.isPhone() ? ' sheet' : '') }, input, list);
    document.body.append(pop);
    if (input) {
      input.oninput = () => { hi = 0; draw(); };
      input.onkeydown = e => {
        if (e.key === 'ArrowDown') { hi = Math.min(shown.length - 1, hi + 1); draw(); e.preventDefault(); }
        else if (e.key === 'ArrowUp') { hi = Math.max(0, hi - 1); draw(); e.preventDefault(); }
        else if (e.key === 'Enter') { const x = shown[Math.max(0, hi)]; if (x && !x.o.disabled) this.pick(sel, x.o.index); e.preventDefault(); }
      };
    }
    draw();
    this.open = { sel, btn, pop };
    btn.classList.add('open');
    this.place();
    const cur = U.$('.csel-o.on', list); if (cur) cur.scrollIntoView({ block: 'center' });
    if (input && !UI.isPhone()) input.focus();
  },
  place() {
    const { btn, pop } = this.open;
    if (pop.classList.contains('sheet')) return;
    const r = btn.getBoundingClientRect(), H = window.innerHeight, W = window.innerWidth;
    const w = Math.min(Math.max(r.width, 260), W - 16);
    pop.style.width = w + 'px';
    pop.style.left = Math.max(8, Math.min(r.left, W - w - 8)) + 'px';
    const below = H - r.bottom - 10, above = r.top - 10;
    if (below >= 220 || below >= above) { pop.style.top = (r.bottom + 4) + 'px'; pop.style.maxHeight = Math.max(160, below) + 'px'; pop.style.bottom = ''; }
    else { pop.style.bottom = (H - r.top + 4) + 'px'; pop.style.maxHeight = above + 'px'; pop.style.top = ''; }
  },
  pick(sel, idx) {
    this.close();
    if (sel.selectedIndex === idx) return;
    sel.selectedIndex = idx;
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  },
  close() {
    if (!this.open) return;
    this.open.pop.remove(); this.open.btn.classList.remove('open');
    this.open = null;
  },
  isOpen() { return !!this.open; },

  /* zwijana sekcja: tytuł + zawartość */
  fold(title, content, open = false, cls = '') {
    return el('details', { class: 'fold ' + cls, open: open || null }, el('summary', {}, title), el('div', { class: 'fold-b' }, content));
  }
};
