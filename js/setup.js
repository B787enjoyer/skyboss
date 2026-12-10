/* ===== Kreator nowej linii lotniczej ===== */
const Setup = {
  step: 0,
  cfg: null,
  start() {
    this.step = 0;
    this.cfg = { name: '', code: '', mode: 'pax', country: 'PL', home: 'WAW', logo: { type: 'preset', id: 'logo1' }, primary: '#1565c0', livery: { pattern: 'classic', colors: [...Colors.sets('#1565c0')[0]] }, plane: null, leased: false, hireCrew: true };
    this.render();
  },
  steps: ['Linia', 'Baza', 'Logo', 'Samolot'],
  render() {
    const scr = U.$('#screen'); scr.innerHTML = '';
    const body = el('div', { class: 'body' }, this['s' + this.step]());
    const valid = this.valid();
    scr.append(el('div', { class: 'wizard' },
      el('header', {}, el('h2', { style: 'margin:0' }, `Nowa linia · ${this.step + 1}. ${this.steps[this.step]}`), el('div', { class: 'steps' }, this.steps.map((_, i) => el('i', { class: i <= this.step ? 'on' : '' })))),
      body,
      el('footer', {},
        el('button', { onclick: () => this.step ? (this.step--, this.render()) : Main.menu() }, this.step ? '← Wstecz' : 'Anuluj'),
        el('span', { class: 'small muted', style: 'align-self:center' }, valid === true ? '' : valid),
        el('button', { class: 'primary right', disabled: valid !== true, onclick: () => this.step < 3 ? (this.step++, this.render()) : this.finish() }, this.step < 3 ? 'Dalej →' : '🛫 Rozpocznij grę'))));
  },
  valid() {
    const c = this.cfg;
    if (this.step === 0) { if (c.name.trim().length < 2) return 'Podaj nazwę linii'; if (!/^[A-Z0-9]{2,3}$/.test(c.code)) return 'Kod: 2–3 znaki (A–Z, 0–9)'; }
    if (this.step === 1 && !AP[c.home]) return 'Wybierz lotnisko domowe';
    if (this.step === 3) {
      if (!c.plane) return 'Wybierz pierwszy samolot';
      if (this.totalCost() > BAL.START_CASH) return 'Za mało funduszy';
    }
    return true;
  },
  totalCost() {
    const c = this.cfg, m = AC[c.plane]; if (!m) return 0;
    return (c.leased ? m.price * BAL.LEASE_DEPOSIT : m.price) + (c.hireCrew ? m.crew * BAL.PILOT_HIRE + this.cabinNeedM(m) * BAL.CABIN_HIRE + BAL.MECH_HIRE : 0);
  },
  cabinNeedM(m) { return m.type === 'cargo' ? 0 : Math.ceil(m.cap / 50);
  },
  /* --- krok 1: nazwa, typ, kolory --- */
  s0() {
    const c = this.cfg;
    const nameIn = el('input', { value: c.name, maxlength: 32, placeholder: 'np. Polish Wings', style: 'width:100%', oninput: e => {
      c.name = e.target.value;
      if (!c.codeTouched) { c.code = c.name.replace(/[^A-Za-z ]/g, '').split(/\s+/).filter(Boolean).map(w => w[0]).join('').toUpperCase().slice(0, 3); if (c.code.length < 2) c.code = c.name.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 2); U.$('#codeIn').value = c.code; }
      this.refreshFooter();
    } });
    setTimeout(() => nameIn.focus(), 0);
    return el('div', {},
      el('div', { class: 'row wrap', style: 'align-items:flex-start;gap:20px' },
        el('div', { class: 'grow' },
          el('div', { class: 'field' }, el('label', {}, 'Nazwa linii lotniczej'), nameIn),
          el('div', { class: 'field' }, el('label', {}, 'Kod linii (2–3 znaki)'), el('input', { id: 'codeIn', value: c.code, maxlength: 3, style: 'width:90px;text-transform:uppercase', oninput: e => { c.code = e.target.value.toUpperCase(); c.codeTouched = true; this.refreshFooter(); } })),
          el('div', { class: 'field' }, el('label', {}, 'Kolor przewodni linii'), el('div', { class: 'hues' }, Colors.HUES.map((h, i) => el('i', { class: c.primary === h ? 'on' : '', title: Colors.NAMES[i], style: `background:${h}`, onclick: () => { c.primary = h; c.livery = { pattern: c.livery.pattern, colors: [...Colors.sets(h)[0]] }; this.render(); } })))),
          el('div', { class: 'field' }, el('label', {}, 'Barwy (odcienie koloru przewodniego)'), el('div', { class: 'swatches' }, Colors.sets(c.primary).map(set => el('i', { class: c.livery.colors.join() === set.join() ? 'on' : '', style: `background:linear-gradient(135deg,${set[0]} 55%,${set[1]} 55% 80%,${set[2]} 80%)`, onclick: () => { c.livery.colors = [...set]; this.render(); } }))),
            el('button', { style: 'margin-top:8px', onclick: () => LiveryEditor.open(c.livery, l => { c.livery = l; this.render(); }, { mode: c.mode, logo: logoSrc(c.logo), primary: c.primary, unlocked: false }) }, '🎨 Edytor malowania (wzory i kolejność kolorów)'))),
        el('div', { class: 'acimg', html: PlaneArt.side(AC[c.mode === 'cargo' ? 'b738f' : 'atr72'], c.livery, 300, logoSrc(c.logo)) })),
      el('div', { class: 'field' }, el('label', {}, 'Rodzaj działalności'),
        el('div', { class: 'choice' },
          el('div', { class: 'opt' + (c.mode === 'pax' ? ' on' : ''), onclick: () => { c.mode = 'pax'; c.plane = null; this.render(); } }, el('h3', {}, '🧳 Pasażerskie'), el('div', { class: 'small muted' }, 'Przewozisz ludzi. Zadowolenie pasażerów, komfort i premium mają duże znaczenie.')),
          el('div', { class: 'opt' + (c.mode === 'cargo' ? ' on' : ''), onclick: () => { c.mode = 'cargo'; c.plane = null; this.render(); } }, el('h3', {}, '📦 Cargo'), el('div', { class: 'small muted' }, 'Przewozisz towary (tony). Przesyłki ekspresowe na lotniskach premium płacą więcej.')))));
  },
  refreshFooter() {
    const v = this.valid(); const f = U.$('.wizard footer');
    f.children[1].textContent = v === true ? '' : v; f.children[2].disabled = v !== true;
  },
  /* --- krok 2: kraj i lotnisko --- */
  s1() {
    const c = this.cfg;
    const ccs = [...new Set(AP_LIST.map(a => a.cc))].sort((a, b) => (COUNTRIES[a]?.[0] || a).localeCompare(COUNTRIES[b]?.[0] || b, 'pl'));
    const aps = AP_LIST.filter(a => a.cc === c.country).sort((a, b) => b.size - a.size);
    if (!aps.find(a => a.iata === c.home)) c.home = aps[0].iata;
    return el('div', {},
      el('div', { class: 'field' }, el('label', {}, 'Kraj bazowy'), el('select', { onchange: e => { c.country = e.target.value; this.render(); } }, ccs.map(cc => el('option', { value: cc, selected: cc === c.country }, `${U.flag(cc)} ${COUNTRIES[cc]?.[0] || cc}`)))),
      el('div', { class: 'field' }, el('label', {}, 'Lotnisko domowe (Twój pierwszy hub)'),
        el('div', { class: 'aplist' }, aps.map(a => el('div', { class: 'ap' + (a.iata === c.home ? ' on' : ''), onclick: () => { c.home = a.iata; this.render(); } },
          el('b', { style: 'width:44px' }, a.iata),
          el('div', { class: 'grow' }, el('div', {}, `${a.city} – ${a.name}`), el('div', { class: 'small muted' }, `Opłaty x${a.feeMult.toFixed(2)}` + (a.premium ? ` · ${U.pct(a.premShare)} pasażerów premium` : ''))),
          a.premium ? el('span', { class: 'badge gold' }, 'PREMIUM') : null,
          el('span', { html: U.stars(a.size) }))))),
      el('p', { class: 'small muted' }, 'Duże lotniska = większy popyt, ale wyższe opłaty. Lotniska premium mają bogatszych pasażerów, ale drożej się na nich ląduje. Bazę możesz później rozbudować o kolejne huby.'));
  },
  /* --- krok 3: logo --- */
  s2() {
    const c = this.cfg;
    const preview = el('img', { class: 'logoPreview', src: logoSrc(c.logo) });
    const file = el('input', { type: 'file', accept: 'image/png,image/jpeg', style: 'display:none', onchange: e => this.upload(e.target.files[0]) });
    return el('div', {},
      el('div', { class: 'row', style: 'gap:20px;align-items:flex-start' },
        el('div', { style: 'text-align:center' }, preview, el('div', { class: 'small muted' }, 'Podgląd')),
        el('div', { class: 'grow' },
          el('div', { class: 'field' }, el('label', {}, 'Gotowe logo'),
            el('div', { class: 'logos' }, [1, 2, 3, 4, 5, 6, 7, 8].map(i => el('div', { class: 'opt' + (c.logo.type === 'preset' && c.logo.id === 'logo' + i ? ' on' : ''), onclick: () => { c.logo = { type: 'preset', id: 'logo' + i }; this.render(); } }, el('img', { src: `assets/logos/logo${i}.svg` }))))),
          el('div', { class: 'field' }, el('label', {}, 'Własne logo (PNG lub JPG)'),
            el('button', { onclick: () => file.click() }, '📁 Wybierz plik…'), file,
            el('div', { class: 'small muted', style: 'margin-top:6px' }, 'Zalecane: kwadrat, minimum 256×256 px. Obraz zostanie automatycznie przycięty do kwadratu i przeskalowany do 256×256.'),
            el('div', { id: 'logoMsg', class: 'small' })))));
  },
  upload(f) {
    const msg = t => { const m = U.$('#logoMsg'); if (m) m.textContent = t; };
    if (!f) return;
    if (!/^image\/(png|jpeg)$/.test(f.type)) { msg('❌ Dozwolone tylko PNG i JPG.'); Sound.play('error'); return; }
    if (f.size > 8e6) { msg('❌ Plik jest za duży (maks. 8 MB).'); return; }
    const img = new Image();
    img.onload = () => {
      const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S;
      const ctx = cv.getContext('2d'), side = Math.min(img.width, img.height);
      ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, S, S);
      let data = cv.toDataURL('image/png');
      if (data.length > 200000) data = cv.toDataURL('image/jpeg', 0.88);
      this.cfg.logo = { type: 'custom', data };
      this.render();
      msg(img.width < 256 || img.height < 256 ? `⚠️ Obraz ma tylko ${img.width}×${img.height} px – może być rozmyty.` : `✅ Wczytano (${img.width}×${img.height} px → 256×256).`);
      URL.revokeObjectURL(img.src);
    };
    img.onerror = () => msg('❌ Nie udało się odczytać obrazu.');
    img.src = URL.createObjectURL(f);
  },
  /* --- krok 4: pierwszy samolot --- */
  s3() {
    const c = this.cfg;
    const list = window.AIRCRAFT.filter(m => m.type === c.mode && m.starter);
    const left = BAL.START_CASH - this.totalCost();
    return el('div', {},
      el('p', {}, 'Fundusze startowe: ', el('b', { class: 'good' }, U.money(BAL.START_CASH)), '. Wybierz pierwszy samolot – za resztę zatrudnisz pilotów i otworzysz trasy.'),
      el('div', { class: 'choice', style: 'grid-template-columns:repeat(auto-fill,minmax(260px,1fr))' }, list.map(m => {
        const cost = m.price;
        return el('div', { class: 'opt plane' + (c.plane === m.id ? ' on' : '') + (cost * BAL.LEASE_DEPOSIT > BAL.START_CASH ? ' disabled' : ''), onclick: () => { c.plane = m.id; if (m.price + m.crew * BAL.PILOT_HIRE > BAL.START_CASH) c.leased = true; this.render(); } },
          el('div', { html: PlaneArt.side(m, c.livery, 240, logoSrc(c.logo)) }),
          el('b', {}, m.name), el('div', { class: 'price' }, U.money(m.price)), UI.specs(m), UI.aboutPlane(m, true));
      })),
      c.plane ? el('div', { class: 'card', style: 'margin-top:12px' },
        el('div', { class: 'row wrap' },
          el('label', {}, el('input', { type: 'radio', name: 'own', checked: !c.leased, disabled: AC[c.plane].price > BAL.START_CASH, onchange: () => { c.leased = false; this.render(); } }), ` Kupno (${U.money(AC[c.plane].price)})`),
          el('label', {}, el('input', { type: 'radio', name: 'own', checked: c.leased, onchange: () => { c.leased = true; this.render(); } }), ` Leasing (kaucja ${U.money(AC[c.plane].price * BAL.LEASE_DEPOSIT)} + ${U.money(AC[c.plane].price * BAL.LEASE_DAILY)}/dzień)`)),
        el('label', { class: 'row', style: 'margin-top:8px' }, el('input', { type: 'checkbox', checked: c.hireCrew, onchange: e => { c.hireCrew = e.target.checked; this.render(); } }), ` Zatrudnij od razu załogę: ${AC[c.plane].crew} pilot(ów)${this.cabinNeedM(AC[c.plane]) ? `, ${this.cabinNeedM(AC[c.plane])} os. załogi kabinowej` : ''} i 1 mechanika`),
        el('div', { style: 'margin-top:8px' }, 'Zostanie Ci: ', el('b', { class: left >= 0 ? 'good' : 'bad' }, U.money(left)))) : null);
  },
  finish() {
    const c = this.cfg;
    Game.newGame(c);
    const ac = Game.buyAircraft(c.plane, c.leased);
    if (c.hireCrew && ac) { for (let i = 0; i < AC[c.plane].crew; i++) { const p = Game.hirePilot(); if (p) Game.assignPilot(p, ac); } Game.hireStaff('cabin', Game.cabinNeed(ac)); Game.hireStaff('mech', 1); }
    Game.s.news = Game.s.news.slice(-1);
    Main.startGame();
    setTimeout(() => Tutorial.ask(), 300);
  }
};
