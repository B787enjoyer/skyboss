/* ===== Samouczek krok po kroku ===== */
const Tutorial = {
  timer: null, box: null, hl: null,
  steps() {
    const s = Game.s, cargo = Game.mode === 'cargo', u = cargo ? 'ładunku' : 'pasażerów';
    const rec = this.recommend();
    return [
      { text: `👋 Witaj w <b>${U.escape(s.airline.name)}</b>! Jestem Twoim doradcą. Pokażę Ci krok po kroku, jak uruchomić pierwszy lot i zarabiać.` },
      { target: '#topbar', text: 'To górny pasek: <b>gotówka</b>, <b>zadowolenie klientów</b> (wpływa na sprzedaż biletów), <b>reputacja</b> i punktualność, <b>data</b> (miesiące zmieniają sezon) i <b>cena paliwa</b>.' },
      { text: `To mapa świata. Twoja baza to <b>kwadrat</b> w barwach linii. Lotniska ze <span class="gold">złotą obwódką</span> to <b>premium</b> – bogatsi klienci, ale wyższe opłaty. Przeciągaj mapę myszą, kółkiem przybliżaj.` },
      { target: '[data-tab=routes]', text: 'Zacznijmy od trasy. Kliknij zakładkę <b>Trasy</b>.', check: () => UI.tab === 'routes' },
      { target: '[data-tut=route-to]', text: `Wybierz lotnisko docelowe z listy (albo kliknij je na mapie).${rec ? ` Polecam <b>${rec.city} (${rec.iata})</b> – jest w zasięgu Twojego samolotu i ma dobry popyt.` : ''}`, check: () => !!UI.routeDraft.to },
      { target: '[data-tut=route-open]', text: `Zobacz szacowany <b>zysk na lot</b> i dystans. Jeśli pasuje – kliknij <b>Otwórz trasę</b>.`, check: () => s.routes.length > 0 },
      { target: '[data-tab=fleet]', text: 'Trasa otwarta! Teraz przejdź do zakładki <b>Flota</b>.', check: () => UI.tab === 'fleet' },
      { target: '[data-tut=ac-route]', text: 'Przypisz samolotowi nową trasę z listy. Od tej chwili będzie latał w tę i z powrotem sam.', check: () => s.fleet.some(a => a.routeId) },
      { target: '[data-tab=pilots]', text: `Samolot potrzebuje załogi! Otwórz <b>Załoga</b>, zatrudnij brakujących pilotów (i kliknij <b>Auto-przydział</b>)${cargo ? '' : ' oraz <b>załogę kabinową</b> (1 osoba na 50 miejsc)'}.`, skip: () => this.crewOK(), check: () => this.crewOK() },
      { target: '[data-tab=map]', text: 'Wróć na <b>Mapę</b> i patrz, jak Twój samolot startuje ✈️', check: () => UI.tab === 'map' && s.fleet.some(a => a.status === 'flying') },
      { target: '#speeds', text: 'Tu zmieniasz <b>prędkość czasu</b> (Spacja = pauza). Po każdym locie zobaczysz zysk nad lotniskiem.' },
      { target: '[data-tab=pilots]', text: `W zakładce <b>Załoga</b> wyślesz pilotów na <b>szkolenia</b>: więcej zarobku, szybsze loty i lepsza obsługa ${u}. W hubie szkolenie jest tańsze. Tam też zatrudnisz i przeszkolisz ${cargo ? '' : '<b>załogę kabinową</b> i '}<b>mechaników</b> (wolniejsze zużycie samolotów).` },
      { target: '[data-tab=fleet]', text: `We <b>Flocie</b> zlecisz też <b>serwis</b> (w hubie taniej), <b>uziemisz</b> samolot${cargo ? '' : ', ustawisz <b>klasy w kabinie</b> (biznes/first), catering i Wi‑Fi'} oraz zmienisz <b>malowanie</b> 🎨.` },
      { target: '[data-tab=ranking]', text: 'Nie jesteś sam: na rynku działają <b>linie AI</b>, które mogą wejść na Twoje trasy i walczyć cenami. W zakładce <b>Ranking</b> sprawdzisz swoją pozycję, osiągnięcia i <b>gale nagród</b> (co rok gry).' },
      { target: '[data-tab=market]', text: 'Gdy uzbierasz gotówkę, kupuj kolejne samoloty na <b>Rynku</b> (każdy ma opis i zalety). Możesz też wziąć <b>leasing</b> albo <b>kredyt</b> w Finansach.' },
      { target: '#tbBrand', text: 'Kliknij <b>logo lub nazwę linii</b>, żeby otworzyć <b>zapis gry</b>, <b>ustawienia</b>, <b>konto</b> i zakładkę <b>Moja linia</b> (nazwa, kolor, rodzaj przewozu).' },
      { text: '🎉 To wszystko! Rozwijaj siatkę połączeń, otwieraj nowe bazy i dbaj o zadowolenie klientów. Samouczek możesz powtórzyć w Menu. Powodzenia, kapitanie!' }
    ];
  },
  crewOK() { const s = Game.s; return s.fleet.every(a => a.pilots.length >= Game.model(a).crew) && s.staff.cabin.n >= Game.cabinRequired(); },
  recommend() {
    const s = Game.s, ac = s.fleet[0]; if (!ac) return null;
    const hub = s.hubs[0];
    let best = null;
    for (const a of AP_LIST) {
      if (a.iata === hub) continue;
      const e = Game.estimateLeg(ac.model, hub, a.iata);
      if (!e.inRange || e.d < 120) continue;
      const score = e.profit / (e.hours + BAL.TURNAROUND_MIN / 60);
      if (!best || score > best.score) best = { a, score };
    }
    return best && best.a;
  },
  ask() {
    UI.modal(el('div', {}, el('h3', {}, '🎓 Samouczek'), el('p', {}, 'Chcesz, żebym przeprowadził Cię krok po kroku przez pierwsze minuty gry?'),
      el('div', { class: 'row' }, el('button', { class: 'right', onclick: () => { UI.closeModal(); Game.s.tutorial = { done: true }; } }, 'Nie, dzięki'),
        el('button', { class: 'primary', onclick: () => { UI.closeModal(); this.start(); } }, 'Tak, pokaż!'))));
  },
  start() { Game.s.tutorial = { step: 0, done: false }; UI.open('map'); this.run(); },
  run() {
    this.stop(false);
    if (!Game.s || !Game.s.tutorial || Game.s.tutorial.done) return;
    this.box = el('div', { id: 'tutbox' }); document.body.append(this.box);
    this.timer = setInterval(() => this.tick(), 250);
    this.render();
  },
  stop(done = true) {
    clearInterval(this.timer); this.timer = null;
    if (this.box) this.box.remove(); this.box = null;
    U.$$('.tut-hl').forEach(e => e.classList.remove('tut-hl'));
    if (done && Game.s) Game.s.tutorial = { done: true };
  },
  cur() { const st = this.steps(); return st[Game.s.tutorial.step]; },
  next() {
    const st = this.steps(); let i = Game.s.tutorial.step + 1;
    while (i < st.length && st[i].skip && st[i].skip()) i++;
    if (i >= st.length) { this.stop(true); Sound.play('levelup', 0.6); return; }
    Game.s.tutorial.step = i; Sound.play('notify', 0.35); this.render();
  },
  render() {
    const st = this.steps(), i = Game.s.tutorial.step, c = st[i];
    this.box.innerHTML = '';
    this.box.append(el('div', { class: 'row small muted' }, `Samouczek · krok ${i + 1}/${st.length}`, el('a', { href: '#', class: 'right', style: 'color:#8fa6bd', onclick: e => { e.preventDefault(); this.stop(true); } }, 'Pomiń ✕')),
      el('div', { class: 'tuttext', html: c.text }),
      c.check ? el('div', { class: 'small gold' }, '👉 Wykonaj polecenie, a przejdę dalej') : el('div', { class: 'row' }, el('button', { class: 'primary right', onclick: () => this.next() }, i === st.length - 1 ? 'Zakończ' : 'Dalej →')));
    this.place();
  },
  tick() {
    if (!Game.s || Game.s.tutorial.done) { this.stop(false); return; }
    const c = this.cur(); if (!c) { this.stop(true); return; }
    if (c.check && c.check()) { this.next(); return; }
    this.place();
  },
  place() {
    const c = this.cur(); if (!c || !this.box) return;
    const t = c.target ? U.$(c.target) : null;
    U.$$('.tut-hl').forEach(e => { if (e !== t) e.classList.remove('tut-hl'); });
    const b = this.box, bw = b.offsetWidth, bh = b.offsetHeight, W = innerWidth, H = innerHeight;
    if (!t || !t.offsetParent) { b.style.left = (W - bw) / 2 + 'px'; b.style.top = (H - bh) / 2 + 'px'; b.dataset.arrow = ''; return; }
    t.classList.add('tut-hl');
    const r = t.getBoundingClientRect();
    let x, y, arrow;
    if (r.right + bw + 20 < W) { x = r.right + 16; y = r.top + r.height / 2 - bh / 2; arrow = 'left'; }
    else if (r.bottom + bh + 20 < H) { x = r.left + r.width / 2 - bw / 2; y = r.bottom + 14; arrow = 'up'; }
    else { x = r.left + r.width / 2 - bw / 2; y = r.top - bh - 14; arrow = 'down'; }
    b.style.left = U.clamp(x, 8, W - bw - 8) + 'px'; b.style.top = U.clamp(y, 64, H - bh - 8) + 'px'; b.dataset.arrow = arrow;
  }
};
