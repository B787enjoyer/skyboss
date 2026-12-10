/* ===== Interfejs gry ===== */
const { el } = U;
function logoSrc(logo) { return !logo ? 'assets/logos/logo1.svg' : logo.type === 'custom' ? logo.data : `assets/logos/${logo.id}.svg`; }
function alertBox(msg, title = 'Informacja') { UI.modal(el('div', {}, el('h3', {}, title), el('p', {}, msg), el('div', { class: 'row' }, el('button', { class: 'primary right', onclick: () => UI.closeModal() }, 'OK')))); }
function confirmBox(msg, onYes, yes = 'Tak') { UI.modal(el('div', {}, el('h3', {}, 'Potwierdź'), el('p', {}, msg), el('div', { class: 'row' }, el('button', { class: 'right', onclick: () => UI.closeModal() }, 'Anuluj'), el('button', { class: 'primary', onclick: () => { UI.closeModal(); onYes(); } }, yes)))); }

const TABS = [
  { id: 'map', icon: '🗺️', name: 'Mapa' },
  { id: 'fleet', icon: '✈️', name: 'Flota' },
  { id: 'routes', icon: '🛫', name: 'Trasy' },
  { id: 'pilots', icon: '👨‍✈️', name: 'Załoga' },
  { id: 'market', icon: '🛒', name: 'Rynek' },
  { id: 'airports', icon: '🏢', name: 'Lotniska' },
  { id: 'ranking', icon: '🏆', name: 'Ranking' },
  { id: 'finance', icon: '💰', name: 'Finanse' },
  { id: 'news', icon: '📰', name: 'Wiadom.' }
];

const UI = {
  isPhone() { return matchMedia('(max-width:760px)').matches; },
  tab: 'map', lastRender: 0, routeDraft: { from: null, to: null, model: null }, apFilter: { q: '', cc: '', prem: false },
  init() {
    const nav = U.$('#nav');
    for (const t of TABS) nav.append(el('button', { 'data-tab': t.id, onclick: () => this.open(t.id) }, t.icon, el('span', {}, t.name)));
    U.$('#panel').addEventListener('pointerdown', () => this.pointerDown = true);
    document.addEventListener('pointerup', () => setTimeout(() => this.pointerDown = false, 50));
    U.$('#panelClose').onclick = () => this.open('map');
    const sp = U.$('#speeds');
    BAL.SPEEDS.forEach((v, i) => sp.append(el('button', { 'data-speed': v, title: v ? `Prędkość ${v}x` : 'Pauza', onclick: () => { Game.s.speed = v; this.top(); } }, v === 0 ? '⏸' : ['', '▶', '▶▶', '▶▶▶', '⏩'][i])));
    U.$('#tbBrand').onclick = () => this.airlineWindow();
    U.$('#ticker').onclick = () => this.open('news');
    Game.on('toast', (m, k) => this.toast(m, k));
    Game.on('news', m => { U.$('#tickerText').textContent = m; if (this.tab === 'news') this.render(); });
    Game.on('change', () => this.render(true));
    Game.on('awards', (y, res) => this.awardsModal(y, res));
    Game.on('paper', p => Paper.show(p));
    const ml = el('div', { id: 'maplayers', class: 'hidden' },
      el('button', { class: 'on', title: 'Trasy konkurencji', onclick: e => { WorldMap.layers.ai = !WorldMap.layers.ai; e.currentTarget.classList.toggle('on', WorldMap.layers.ai); } }, '⚔️'),
      el('button', { class: 'on', title: 'Samoloty konkurencji', onclick: e => { WorldMap.layers.aiPlanes = !WorldMap.layers.aiPlanes; e.currentTarget.classList.toggle('on', WorldMap.layers.aiPlanes); } }, '🛩️'),
      el('button', { class: 'on', title: 'Pogoda', onclick: e => { WorldMap.layers.wx = !WorldMap.layers.wx; e.currentTarget.classList.toggle('on', WorldMap.layers.wx); } }, '⛅'),
      el('button', { class: 'on mobonly', title: 'Przybliż', onclick: () => WorldMap.zoomBy(1.5) }, '➕'),
      el('button', { class: 'on mobonly', title: 'Oddal', onclick: () => WorldMap.zoomBy(1 / 1.5) }, '➖'));
    document.body.append(ml);
    Game.on('arrive', (ac, profit) => { if (!ac.lastLeg.ferry) WorldMap.floater(ac.at, profit); });
    WorldMap.onPick = p => this.pick(p);
    document.addEventListener('keydown', e => {
      if (e.target.tagName === 'INPUT') return;
      if (e.code === 'Space' && Game.s) { e.preventDefault(); Game.s.speed = Game.s.speed ? 0 : 1; this.top(); }
    });
  },
  showGame(on) {
    for (const id of ['#topbar', '#nav', '#ticker', '#maplayers']) U.$(id).classList.toggle('hidden', !on);
    if (!on) { U.$('#panel').classList.add('hidden'); U.$('#infobox').classList.add('hidden'); }
  },
  toast(msg, kind = 'info') {
    const t = el('div', { class: 'toast ' + kind }, msg);
    U.$('#toasts').append(t); setTimeout(() => t.remove(), 3800);
  },
  modal(content) { const m = U.$('#modal'); const b = U.$('.modalbox', m); b.innerHTML = ''; b.classList.remove('wide'); b.append(content); m.classList.remove('hidden'); m.onclick = e => { if (e.target === m) this.closeModal(); }; },
  closeModal() { U.$('#modal').classList.add('hidden'); },

  /* ---------- górny pasek ---------- */
  top() {
    const s = Game.s; if (!s) return;
    U.$('#tbLogo').src = logoSrc(s.airline.logo);
    U.$('#tbName').textContent = s.airline.name;
    U.$('#tbMode').textContent = (s.airline.mode === 'cargo' ? '📦 Cargo' : '🧳 Pasażerskie') + ' · ' + s.airline.code;
    const c = U.$('#tbCash'); c.textContent = U.money(s.cash); c.style.color = s.cash < 0 ? 'var(--bad)' : '';
    const sat = s.satisfaction, face = sat > 80 ? '😍' : sat > 65 ? '😊' : sat > 50 ? '😐' : sat > 35 ? '😕' : '😠';
    const col = sat > 65 ? '#69f0ae' : sat > 45 ? '#ffd54f' : '#ff8a80';
    U.$('#tbSat').innerHTML = `<span class="satbar">${face} <span class="bar"><i style="width:${sat}%;background:${col}"></i></span> ${sat.toFixed(0)}%</span>`;
    const d = U.gameDate(s.t); U.$('#tbTime').textContent = `Dzień ${d.day}, ${d.hh}:${d.mm}`; U.$('#tbDate').textContent = World.dateLabel();
    const rep = s.reputation; U.$('#tbRep').innerHTML = `⭐ ${rep.toFixed(0)} <small class="muted">· ${AI.otp().toFixed(0)}% punkt.</small>`;
    const fp = s.fuelPrice / BAL.FUEL_BASE;
    U.$('#tbFuel').innerHTML = `$${s.fuelPrice.toFixed(2)}/kg <small class="${fp > 1.05 ? 'bad' : fp < 0.95 ? 'good' : 'muted'}">${fp > 1 ? '▲' : '▼'}${Math.abs((fp - 1) * 100).toFixed(0)}%</small>`;
    U.$$('#speeds button').forEach(b => b.classList.toggle('on', +b.dataset.speed === s.speed));
    // ostrzeżenia w nawigacji
    const grounded = s.fleet.some(a => a.status === 'ground' && Game.whyGrounded(a));
    U.$('[data-tab=fleet]').classList.toggle('warn', grounded);
    U.$('[data-tab=pilots]').classList.toggle('warn', s.fleet.some(a => a.pilots.length < Game.model(a).crew) || s.staff.cabin.n < Game.cabinRequired() || s.staff.mech.n < Game.mechRequired());
  },

  /* ---------- panele ---------- */
  open(tab) {
    this.tab = tab;
    U.$$('#nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
    const p = U.$('#panel');
    if (tab === 'map') { p.classList.add('hidden'); return; }
    p.classList.remove('hidden');
    U.$('#panelTitle').textContent = TABS.find(t => t.id === tab).icon + ' ' + TABS.find(t => t.id === tab).name.replace('Wiadom.', 'Wiadomości');
    U.$('#panelBody').scrollTop = 0;
    this.render(true);
  },
  busy() {
    if (window.Widgets && Widgets.isOpen()) return true;
    const a = document.activeElement;
    return a && U.$('#panel').contains(a) && (a.tagName === 'SELECT' || a.tagName === 'INPUT');
  },
  render(force = false) {
    this.top();
    if (this.tab === 'map' || !Game.s) { this.renderInfo(); return; }
    if (!force && (this.busy() || this.pointerDown || !['fleet', 'finance'].includes(this.tab))) { this.renderInfo(); return; }
    if (force && this.busy() && document.activeElement.tagName === 'INPUT' && document.activeElement.type !== 'range') return;
    const body = U.$('#panelBody'), scroll = body.scrollTop;
    body.innerHTML = '';
    body.append(this['tab_' + this.tab]());
    body.scrollTop = scroll;
    this.renderInfo();
  },

  /* ===== FLOTA ===== */
  tab_fleet() {
    const s = Game.s, f = el('div');
    f.append(el('div', { class: 'row', style: 'margin-bottom:10px' },
      el('div', {}, el('b', {}, `${s.fleet.length} samolot(ów)`), el('div', { class: 'small muted' }, `Wartość floty: ${U.money(Game.fleetValue())}`)),
      el('button', { class: 'right', onclick: () => Hangar.open() }, '🛠️ Hangar 3D'),
      el('button', { onclick: () => this.repaintDialog() }, '🎨 Malowanie'),
      el('button', { class: 'primary', onclick: () => this.open('market') }, '🛒 Kup samolot')));
    if (!s.fleet.length) f.append(el('p', { class: 'muted' }, 'Nie masz jeszcze samolotów. Odwiedź Rynek.'));
    for (const ac of s.fleet) f.append(this.aircraftCard(ac));
    return f;
  },
  aircraftCard(ac) {
    const s = Game.s, m = Game.model(ac);
    const why = Game.whyGrounded(ac);
    let st;
    if (ac.status === 'flying') { const p = Game.position(ac); st = el('span', { class: 'status fly' }, `W locie ${ac.from} → ${ac.to} · ${Math.round(p[3] * 100)}%`); }
    else if (ac.status === 'maint') st = el('span', { class: 'status warn' }, `🔧 Serwis do ${U.gameDate(ac.readyT).hh}:${U.gameDate(ac.readyT).mm}`);
    else if (ac.status === 'broken') st = el('span', { class: 'status warn' }, '💥 Awaria');
    else if (!why && ac.wxDelay > 0 && s.t < ac.readyT) st = el('span', { class: 'status warn' }, `⏳ Opóźniony w ${ac.at} (${ac.delayWhy || 'pogoda'}) – odlot ${U.gameDate(ac.readyT).hh}:${U.gameDate(ac.readyT).mm}`);
    else st = el('span', { class: 'status' + (why ? ' warn' : '') }, why ? `⚠️ ${why}` : `Na ziemi w ${ac.at}`);
    const seats = Game.cabinSeats(ac);
    const cabinRow = m.type === 'cargo' ? null : el('div', { class: 'row small wrap', style: 'margin-top:6px' },
      el('span', { class: 'muted' }, 'Kabina:'), el('b', {}, `${seats.f ? seats.f + 'F · ' : ''}${seats.j}J · ${seats.y}Y`), ac.wifi ? el('span', { class: 'badge' }, '📶 Wi‑Fi') : null,
      el('span', { class: 'muted' }, 'Catering:'), el('select', { class: 'small', onchange: e => { ac.catering = +e.target.value; Game.emit('change'); } }, CATERING.map((n, i) => el('option', { value: i, selected: (ac.catering ?? 1) === i }, `${n} (${U.money(BAL.CATERING_COST[i] * BAL.ECON)}/pax)`))),
      el('button', { class: 'small right', disabled: ac.status === 'maint' || ac.status === 'broken' || ac.pending.some(x => x.kind === 'cabin'), onclick: () => this.cabinDialog(ac) }, '💺 Kabina…'));
    const routeSel = el('select', { 'data-tut': 'ac-route', onchange: e => { const r = Game.route(e.target.value); Game.assignRoute(ac, r || null); } },
      el('option', { value: '' }, '— brak trasy —'),
      s.routes.map(r => el('option', { value: r.id, selected: ac.routeId === r.id, disabled: r.dist > m.range }, `${r.from} ⇄ ${r.to} (${U.num(r.dist)} km)${r.dist > m.range ? ' – poza zasięgiem' : ''}`)));
    const freePilots = s.pilots.filter(p => !p.aircraftId);
    const pilotsBox = el('div', { class: 'row wrap small' },
      el('span', { class: 'muted' }, `Piloci ${ac.pilots.length}/${m.crew}:`),
      ac.pilots.map(id => { const p = Game.pilot(id); return p ? el('span', { class: 'badge' + (p.training ? ' bad' : '') }, p.name + (p.training ? ' (szkolenie)' : ''), ' ', el('a', { href: '#', style: 'color:#ff8a80', onclick: e => { e.preventDefault(); Game.unassignPilot(p); } }, '✕')) : null; }),
      ac.pilots.length < m.crew + 1 && freePilots.length ? el('select', { onchange: e => { const p = Game.pilot(e.target.value); if (p) Game.assignPilot(p, ac); } },
        el('option', { value: '' }, '+ przydziel pilota'),
        freePilots.map(p => el('option', { value: p.id }, p.name))) : null,
      !freePilots.length && ac.pilots.length < m.crew ? el('button', { class: 'small', onclick: () => { const p = Game.hirePilot(); if (p) Game.assignPilot(p, ac); } }, `Zatrudnij i przydziel (${U.money(BAL.PILOT_HIRE)})`) : null);
    const condCol = ac.condition > 60 ? '#69f0ae' : ac.condition > 35 ? '#ffd54f' : '#ff8a80';
    const avgLoad = ac.stats.legs ? ac.stats.load / ac.stats.legs : 0;
    return el('div', { class: 'card' },
      el('div', { class: 'row' },
        el('div', { class: 'acimg', html: PlaneArt.side(m, s.airline.livery, 130, logoSrc(s.airline.logo)) }),
        el('div', { class: 'grow' },
          el('div', { class: 'row' }, el('b', {}, ac.reg), ac.leased ? el('span', { class: 'badge' }, 'LEASING') : null, el('button', { class: 'small right', title: 'Zobacz w hangarze 3D', onclick: () => Hangar.open(ac.id) }, '🛠️ 3D')),
          el('div', { class: 'small muted' }, m.name),
          el('div', { style: 'margin-top:4px' }, st))),
      el('div', { class: 'row', style: 'margin-top:8px' }, el('span', { class: 'small muted' }, 'Trasa:'), routeSel),
      el('div', { style: 'margin-top:6px' }, pilotsBox),
      cabinRow,
      el('div', { class: 'row', style: 'margin-top:8px' },
        el('span', { class: 'small muted' }, 'Stan techniczny'),
        el('div', { class: 'bar grow' }, el('i', { style: `width:${ac.condition}%;background:${condCol}` })),
        el('span', { class: 'small' }, ac.condition.toFixed(0) + '%'),
        el('button', { class: 'small', 'data-tut': 'service', disabled: ac.status === 'maint' || ac.status === 'broken' || ac.condition > 99, onclick: () => this.serviceDialog(ac) }, '🔧 Serwis…')),
      el('div', { class: 'row small wrap', style: 'margin-top:4px' },
        el('label', {}, el('input', { type: 'checkbox', checked: ac.autoMaint, onchange: e => { ac.autoMaint = e.target.checked; } }), ` Auto-serwis poniżej `,
          el('select', { class: 'small', onchange: e => { ac.maintAt = +e.target.value; } }, [20, 30, 40, 50, 60, 70].map(v => el('option', { value: v, selected: ac.maintAt === v }, v + '%')))),
        ac.hold ? el('button', { class: 'small primary right', onclick: () => { ac.hold = false; Game.emit('change'); } }, '▶ Wznów loty')
          : el('button', { class: 'small right', disabled: ac.pending.some(x => x.kind === 'hold'), onclick: () => this.holdDialog(ac) }, '⛔ Uziem…')),
      ac.pending.length ? el('div', { class: 'pending small' }, '🗓️ Zaplanowane: ', ac.pending.map(it => el('span', { class: 'badge' },
        { maint: '🔧 serwis', hold: '⛔ uziemienie', cabin: '💺 przebudowa kabiny', train: '🎓 szkolenie ' + (Game.pilot(it.pilotId)?.name.split(' ')[0] || '') }[it.kind] + (it.where === 'hub' ? ' w hubie' : ` w ${Game.nextPort(ac)}`), ' ',
        el('a', { href: '#', style: 'color:#ff8a80', title: 'Anuluj', onclick: e => { e.preventDefault(); Game.cancelOrder(ac, it); } }, '✕')))) : null,
      el('div', { class: 'row small muted', style: 'margin-top:6px' },
        `Lotów: ${ac.stats.legs} · śr. ${U.num(avgLoad, 1)}/${Game.seatsTotal(ac)} ${Game.unit()} · zysk łącznie: `, el('b', { class: ac.stats.profit >= 0 ? 'good' : 'bad' }, U.money(ac.stats.profit)),
        el('button', { class: 'small danger right', onclick: () => confirmBox(ac.leased ? `Zwrócić ${ac.reg} leasingodawcy? (kaucja przepada)` : `Sprzedać ${ac.reg} za ${U.money(Game.sellValue(ac))}?`, () => Game.sellAircraft(ac)) }, ac.leased ? 'Zwróć' : 'Sprzedaj')),
      ac.lastLeg ? el('div', { class: 'small muted' }, `Ostatni lot: ${ac.lastLeg.from}→${ac.lastLeg.to}, ${U.num(ac.lastLeg.load, 1)}/${ac.lastLeg.cap} ${Game.unit()}${ac.lastLeg.j != null && m.type !== 'cargo' && !ac.lastLeg.ferry ? ` (${ac.lastLeg.f ? ac.lastLeg.f + 'F ' : ''}${ac.lastLeg.j}J ${ac.lastLeg.y}Y)` : ''}${ac.lastLeg.delay > 15 ? `, opóźnienie ${Math.round(ac.lastLeg.delay)} min` : ''}, wynik `, el('span', { class: ac.lastLeg.profit >= 0 ? 'good' : 'bad' }, U.money(ac.lastLeg.profit))) : null
    );
  },

  /* ===== TRASY ===== */
  tab_routes() {
    const s = Game.s, f = el('div'), D = this.routeDraft;
    if (!D.from || !s.hubs.includes(D.from)) D.from = s.hubs[0];
    // kreator trasy
    const toOpts = AP_LIST.filter(a => a.iata !== D.from).map(a => ({ a, d: Game.dist(D.from, a.iata) })).sort((x, y) => x.a.city.localeCompare(y.a.city, 'pl'));
    const maxRange = Math.max(0, ...s.fleet.map(a => Game.model(a).range));
    const card = el('div', { class: 'card' }, el('h3', {}, '➕ Nowa trasa'),
      el('div', { class: 'row wrap' },
        el('select', { onchange: e => { D.from = e.target.value; this.render(true); } }, s.hubs.map(h => el('option', { value: h, selected: h === D.from }, `${U.flag(AP[h].cc)} ${h} – ${AP[h].city}`))),
        '⇄',
        el('select', { class: 'grow', 'data-tut': 'route-to', onchange: e => { D.to = e.target.value; WorldMap.routePreview = D.to ? [D.from, D.to] : null; this.render(true); } },
          el('option', { value: '' }, '— wybierz cel —'),
          toOpts.map(({ a, d }) => el('option', { value: a.iata, selected: D.to === a.iata }, `${U.flag(a.cc)} ${a.city} (${a.iata}) · ${U.num(d)} km${a.premium ? ' ★PREMIUM' : ''}${d > maxRange ? ' · poza zasięgiem floty' : ''}`)))),
      el('div', { class: 'small muted', style: 'margin-top:4px' }, 'Wskazówka: możesz też kliknąć lotnisko na mapie.'));
    if (D.to) {
      const a = AP[D.to], d = Game.dist(D.from, D.to), dem = Game.dailyDemand(D.from, D.to);
      const models = [...new Set(s.fleet.map(x => x.model))];
      if (!D.model || !AC[D.model] || AC[D.model].type !== Game.mode) D.model = models[0] || window.AIRCRAFT.find(m => m.type === Game.mode).id;
      const est = Game.estimateLeg(D.model, D.from, D.to);
      card.append(el('div', { class: 'kv', style: 'margin-top:10px' },
        el('span', {}, 'Cel'), el('span', {}, `${U.flag(a.cc)} ${a.name}, ${a.city} `, el('span', { html: U.stars(a.size) }), a.premium ? el('span', { class: 'badge gold' }, 'PREMIUM') : null),
        el('span', {}, 'Dystans'), el('span', {}, `${U.num(d)} km`),
        el('span', {}, 'Popyt dzienny'), el('span', {}, `${U.num(dem.total)} ${Game.unit()} w każdą stronę` + (Game.mode === 'cargo' ? (dem.prem > 0 ? ` (w tym ${U.num(dem.prem)} ekspres)` : '') : ` (${U.num(dem.bus)} biznes${dem.first >= 0.5 ? `, ${U.num(dem.first)} first` : ''})`)),
        el('span', {}, 'Sezon teraz'), el('span', {}, `${U.pct(World.routeSeason(D.from, D.to))} · ${AP_TYPE_NAME[World.apType(D.to)]}`),
        el('span', {}, 'Konkurencja'), this.compBox(D.from, D.to, null),
        el('span', {}, 'Opłaty lotniska'), el('span', { class: a.feeMult > 1.2 ? 'bad' : '' }, `x${a.feeMult.toFixed(2)}`),
        el('span', {}, 'Koszt otwarcia'), el('span', {}, U.money(Game.routeCost(D.to))),
        el('span', {}, 'Szacunek dla'), el('select', { onchange: e => { D.model = e.target.value; this.render(true); } }, window.AIRCRAFT.filter(m => m.type === Game.mode).map(m => el('option', { value: m.id, selected: m.id === D.model }, (models.includes(m.id) ? '✔ ' : '') + m.name))),
        el('span', {}, 'Zysk / lot'), el('span', {}, est.inRange ? el('b', { class: est.profit > 0 ? 'good' : 'bad' }, `${U.money(est.profit)} (obłożenie ~${U.pct(est.lf)}${est.share < 0.999 ? `, udział w rynku ~${U.pct(est.share)}` : ''})`) : el('b', { class: 'bad' }, `Poza zasięgiem (${U.num(AC[D.model].range)} km)`))),
        el('div', { class: 'row', style: 'margin-top:10px' }, el('button', { class: 'primary right', 'data-tut': 'route-open', onclick: () => { const r = Game.createRoute(D.from, D.to); if (r) { D.to = null; WorldMap.routePreview = null; } } }, `Otwórz trasę (${U.money(Game.routeCost(D.to))})`)));
    }
    f.append(card);
    f.append(el('h3', {}, `Twoje trasy (${s.routes.length})`));
    if (!s.routes.length) f.append(el('p', { class: 'muted' }, 'Brak tras. Otwórz pierwszą trasę, a potem przypisz do niej samolot we Flocie.'));
    for (const r of s.routes) {
      const acs = s.fleet.filter(a => a.routeId === r.id);
      const dem = Game.dailyDemand(r.from, r.to);
      const priceLbl = r.price < 0.85 ? 'tanio' : r.price > 1.2 ? 'drogo' : 'standard';
      f.append(el('div', { class: 'card' },
        el('div', { class: 'row' }, el('b', { style: 'font-size:15px' }, `${U.flag(AP[r.from].cc)} ${r.from} ⇄ ${U.flag(AP[r.to].cc)} ${r.to}`),
          AP[r.to].premium || AP[r.from].premium ? el('span', { class: 'badge gold' }, 'PREMIUM') : null,
          el('span', { class: 'small muted right' }, `${U.num(r.dist)} km`)),
        el('div', { class: 'small muted' }, `${AP[r.from].city} – ${AP[r.to].city} · popyt ${U.num(dem.total)} ${Game.unit()}/dzień · sezon ${U.pct(World.routeSeason(r.from, r.to))}`),
        this.compBox(r.from, r.to, r),
        el('div', { class: 'row small', style: 'margin-top:6px' }, 'Samoloty: ', acs.length ? acs.map(a => el('span', { class: 'badge' }, a.reg)) : el('span', { class: 'bad' }, 'brak – przypisz we Flocie')),
        el('div', { class: 'row small', style: 'margin-top:6px' }, `Poziom cen: ${U.pct(r.price)} (${priceLbl})`,
          el('input', { type: 'range', min: 50, max: 200, step: 5, value: Math.round(r.price * 100), class: 'grow', oninput: e => { r.price = e.target.value / 100; e.target.previousSibling.textContent = `Poziom cen: ${e.target.value}% `; }, onchange: () => this.render(true) })),
        el('div', { class: 'row small', style: 'margin-top:4px' }, 'Zadowolenie na trasie', el('div', { class: 'bar grow' }, el('i', { style: `width:${r.sat}%` })), r.sat.toFixed(0) + '%'),
        el('div', { class: 'row small muted', style: 'margin-top:4px' }, `Lotów: ${r.stats.legs} · przewieziono ${U.num(r.stats.load)} ${Game.unit()} · zysk `, el('b', { class: r.stats.profit >= 0 ? 'good' : 'bad' }, U.money(r.stats.profit)),
          el('button', { class: 'small right', onclick: () => { WorldMap.selected = { type: 'route', id: r.id }; const A = AP[r.from], B = AP[r.to]; WorldMap.focus((A.lat + B.lat) / 2, (A.lon + B.lon) / 2, 2.5); } }, '🗺️'),
          el('button', { class: 'small danger', onclick: () => confirmBox(`Zamknąć trasę ${r.from}–${r.to}?`, () => Game.deleteRoute(r)) }, 'Zamknij'))));
    }
    return f;
  },

  /* ===== PILOCI ===== */
  tab_pilots() {
    const s = Game.s, f = el('div');
    f.append(...[el('h3', { style: 'margin-top:0' }, '🧑‍✈️ Personel'), this.staffCard('cabin'), this.staffCard('mech'), el('h3', {}, '👨‍✈️ Piloci')].filter(Boolean));
    const need = s.fleet.reduce((a, ac) => a + Math.max(0, Game.model(ac).crew - ac.pilots.length), 0);
    f.append(el('div', { class: 'card' },
      el('div', { class: 'row' }, el('div', {}, el('b', {}, `${s.pilots.length} pilotów`), el('div', { class: 'small muted' }, `Pensje: ${U.money(s.pilots.reduce((a, p) => a + Game.pilotSalary(p), 0))}/dzień`)),
        el('button', { class: 'right', onclick: () => Game.autoAssign() }, 'Auto-przydział'),
        el('button', { class: 'primary', onclick: () => { const p = Game.hirePilot(); if (p) this.toast(`Zatrudniono: ${p.name}`, 'good'); } }, `Zatrudnij (${U.money(BAL.PILOT_HIRE)})`)),
      need ? el('div', { class: 'bad small', style: 'margin-top:6px' }, `⚠️ Brakuje ${need} pilotów, żeby cała flota mogła latać.`) : null,
      el('div', { class: 'small muted', style: 'margin-top:6px' }, 'Szkolenia podnoszą statystyki: Zarobki (+4% przychodu/poz.), Szybkość (+3% prędkości/poz.), Obsługa pasażera (+3 pkt zadowolenia/poz.). Pilot na szkoleniu nie lata. Nalot godzin daje awanse i małe premie.')));
    for (const p of s.pilots) {
      const ac = Game.aircraft(p.aircraftId), rk = Game.rank(p);
      const pend = !!(ac && ac.pending.some(x => x.kind === 'train' && x.pilotId === p.id));
      const skills = ['earn', 'speed', 'service'].map(k => el('div', { class: 'skill' },
        el('span', {}, SKILL_NAMES[k]),
        el('div', { class: 'pips' }, [...Array(BAL.SKILL_MAX)].map((_, i) => el('i', { class: i < p.skills[k] ? 'on' : '' }))),
        p.skills[k] >= BAL.SKILL_MAX ? el('span', { class: 'gold' }, 'MAX') :
          el('button', { class: 'small', disabled: !!p.training || pend, title: `Czas: ${(p.skills[k] + 1) * BAL.TRAIN_HOURS_PER_LVL} h gry`, onclick: () => this.trainDialog(p, k) }, `🎓 ${U.money(Game.trainCost(p, k))}`)));
      f.append(el('div', { class: 'card' },
        el('div', { class: 'row' }, el('span', { style: 'font-size:26px' }, ['👨‍✈️', '👩‍✈️', '🧑‍✈️'][p.avatar % 3]),
          el('div', { class: 'grow' }, el('b', {}, p.name), el('div', { class: 'small muted' }, `${rk.name} · ${U.num(p.hours, 0)} h nalotu · ${U.money(Game.pilotSalary(p))}/dzień`)),
          pend ? el('span', { class: 'status' }, '🗓️ szkolenie zaplanowane') : null,
          p.training ? el('span', { class: 'status warn' }, `🎓 ${SKILL_NAMES[p.training.skill]} do dnia ${U.gameDate(p.training.until).day} ${U.gameDate(p.training.until).hh}:${U.gameDate(p.training.until).mm}`) : null),
        skills,
        el('div', { class: 'row small', style: 'margin-top:6px' }, 'Samolot:',
          el('select', { onchange: e => { const a = Game.aircraft(e.target.value); if (a) Game.assignPilot(p, a); else Game.unassignPilot(p); } },
            el('option', { value: '' }, '— rezerwa —'),
            s.fleet.map(a => el('option', { value: a.id, selected: p.aircraftId === a.id }, `${a.reg} ${Game.model(a).name} (${a.pilots.length}/${Game.model(a).crew})`))),
          el('button', { class: 'small danger right', onclick: () => confirmBox(`Zwolnić ${p.name}?`, () => Game.firePilot(p), 'Zwolnij') }, 'Zwolnij'))));
    }
    return f;
  },

  /* ===== RYNEK ===== */
  tab_market() {
    const s = Game.s, f = el('div');
    f.append(el('p', { class: 'small muted' }, `Ceny orientacyjne (katalogowe/rynkowe). Leasing: kaucja ${U.pct(BAL.LEASE_DEPOSIT)} ceny + opłata dzienna. Gotówka: ${U.money(s.cash)}.`));
    for (const m of window.AIRCRAFT.filter(m => m.type === Game.mode)) {
      const owned = s.fleet.filter(a => a.model === m.id).length;
      f.append(el('div', { class: 'card' },
        el('div', { class: 'row' }, el('b', {}, m.name), owned ? el('span', { class: 'badge good' }, `posiadasz: ${owned}`) : null, el('span', { class: 'price right' }, U.money(m.price))),
        el('div', { class: 'acimg', style: 'margin:6px 0', html: PlaneArt.side(m, s.airline.livery, 260, logoSrc(s.airline.logo)) }),
        this.specs(m),
        this.aboutPlane(m),
        el('div', { class: 'row', style: 'margin-top:8px' },
          el('button', { class: 'right', disabled: s.cash < m.price * BAL.LEASE_DEPOSIT, onclick: () => Game.buyAircraft(m.id, true) }, `Leasing: ${U.money(m.price * BAL.LEASE_DEPOSIT)} + ${U.money(m.price * BAL.LEASE_DAILY)}/dzień`),
          el('button', { class: 'primary', disabled: s.cash < m.price, onclick: () => confirmBox(`Kupić ${m.name} za ${U.money(m.price)}?`, () => Game.buyAircraft(m.id), 'Kup') }, 'Kup'))));
    }
    return f;
  },
  aboutPlane(m, compact = false) {
    if (!m.desc) return null;
    return el('details', { class: 'about', onclick: e => e.stopPropagation() }, el('summary', {}, 'ℹ️ Opis, historia i zalety'),
      el('p', {}, m.desc), el('ul', {}, (m.pros || []).map(p => el('li', {}, '✔ ' + p))));
  },
  specs(m) {
    return el('div', { class: 'spec' },
      el('span', {}, (m.type === 'cargo' ? 'Ładowność: ' : 'Miejsca: '), el('b', {}, m.type === 'cargo' ? m.cap + ' t' : m.cap)),
      el('span', {}, 'Zasięg: ', el('b', {}, U.num(m.range) + ' km')),
      el('span', {}, 'Prędkość: ', el('b', {}, m.speed + ' km/h')),
      el('span', {}, 'Spalanie: ', el('b', {}, m.burn + ' kg/km')),
      el('span', {}, 'Załoga: ', el('b', {}, m.crew + ' pilot' + (m.crew > 1 ? 'ów' : ''))),
      el('span', {}, 'Komfort: ', el('b', { html: U.stars(m.comfort) })),
      el('span', {}, 'Serwis: ', el('b', {}, U.money(m.maint) + '/h')),
      el('span', {}, 'Producent: ', el('b', {}, m.maker)));
  },

  /* ===== LOTNISKA ===== */
  tab_airports() {
    const s = Game.s, f = el('div'), F = this.apFilter;
    f.append(el('div', { class: 'card' }, el('h3', {}, '🏢 Twoje bazy (huby)'),
      el('div', { class: 'small muted' }, 'Trasy możesz otwierać tylko z baz. Otwórz nowe bazy, by rozwinąć siatkę połączeń na innych kontynentach.'),
      s.hubs.map(h => this.hubRow(h))));
    const countries = [...new Set(AP_LIST.map(a => a.cc))].sort((a, b) => (COUNTRIES[a]?.[0] || a).localeCompare(COUNTRIES[b]?.[0] || b, 'pl'));
    f.append(el('div', { class: 'row wrap', style: 'margin-bottom:8px' },
      el('input', { placeholder: 'Szukaj (miasto, IATA)…', value: F.q, class: 'grow', oninput: e => { F.q = e.target.value; this.renderApList(); } }),
      el('select', { onchange: e => { F.cc = e.target.value; this.renderApList(); } }, el('option', { value: '' }, 'Wszystkie kraje'), countries.map(c => el('option', { value: c, selected: F.cc === c }, `${U.flag(c)} ${COUNTRIES[c]?.[0] || c}`))),
      el('label', { class: 'small' }, el('input', { type: 'checkbox', checked: F.prem, onchange: e => { F.prem = e.target.checked; this.renderApList(); } }), ' tylko premium')));
    f.append(el('div', { id: 'apList' }));
    setTimeout(() => this.renderApList(), 0);
    return f;
  },
  hubRow(h) {
    const s = Game.s, d = Hubs.ensure(h), cong = Hubs.congestion(h);
    const lv = Hubs.KEYS.filter(k => !(HUB_UPG[k].pax && Game.mode === 'cargo')).map(k => el('span', { class: 'badge', title: HUB_UPG[k].name }, `${HUB_UPG[k].icon} ${d[k]}`));
    return el('div', { class: 'hubrow' },
      el('div', { class: 'row wrap' }, el('b', {}, `${U.flag(AP[h].cc)} ${h}`), AP[h].city, h === s.airline.home ? el('span', { class: 'badge good' }, 'DOM') : null,
        el('span', { class: 'small ' + (cong > 0 ? 'bad' : 'muted') }, `✈ ${Hubs.based(h)} / 🚪 ${Hubs.gates(h)} stanowisk`),
        el('div', { class: 'row right' },
          el('button', { class: 'small primary', onclick: () => Hub3D.open(h) }, '🏗️ Rozbuduj (3D)'),
          el('button', { class: 'small', title: 'Lista bez grafiki 3D', onclick: () => HubUI.modal(h) }, '📋'))),
      el('div', { class: 'row wrap small', style: 'margin-top:4px;gap:4px' }, lv),
      d.build ? el('div', { class: 'small' }, `🏗️ ${HUB_UPG[d.build.key].name} → poz. ${d.build.lvl}`, el('div', { class: 'hubprog' }, el('i', { style: `width:${(Hubs.progress(h) * 100).toFixed(1)}%` }), el('span', {}, `${Math.round(Hubs.progress(h) * 100)}%`))) : null,
      cong > 0 ? el('div', { class: 'bad small' }, '⚠️ Za mało gate\'ów – opóźnienia w hubie!') : null);
  },
  renderApList() {
    const box = U.$('#apList'); if (!box) return;
    const F = this.apFilter, q = F.q.toLowerCase();
    const list = AP_LIST.filter(a => (!F.cc || a.cc === F.cc) && (!F.prem || a.premium) && (!q || (a.iata + a.city + a.name).toLowerCase().includes(q)))
      .sort((a, b) => b.size - a.size || a.city.localeCompare(b.city, 'pl'));
    box.innerHTML = '';
    box.append(el('table', {}, el('tr', {}, el('th', {}, 'Lotnisko'), el('th', {}, 'Wielk.'), el('th', {}, 'Opłaty'), el('th', {})),
      list.map(a => el('tr', {},
        el('td', {}, el('b', {}, `${U.flag(a.cc)} ${a.iata}`), ' ', a.city, a.premium ? el('span', { class: 'badge gold' }, 'PREMIUM') : null, el('div', { class: 'small muted' }, a.name)),
        el('td', { html: U.stars(a.size) }),
        el('td', {}, 'x' + a.feeMult.toFixed(2)),
        el('td', {}, el('button', { class: 'small', onclick: () => { WorldMap.focus(a.lat, a.lon, 4); this.pick({ type: 'ap', id: a.iata }); } }, '🗺️'))))));
  },

  /* ===== FINANSE ===== */
  tab_finance() {
    const s = Game.s, f = el('div');
    const L = s.ledger, inc = Object.entries(L).filter(([, v]) => v > 0), exp = Object.entries(L).filter(([, v]) => v < 0);
    const tot = Object.values(L).reduce((a, b) => a + b, 0);
    f.append(el('div', { class: 'card' }, el('div', { class: 'kv' },
      el('span', {}, 'Gotówka'), el('b', { class: 'good' }, U.money(s.cash, false)),
      el('span', {}, 'Wartość floty'), el('span', {}, U.money(Game.fleetValue())),
      el('span', {}, 'Kredyt'), el('span', { class: s.loan ? 'bad' : '' }, U.money(s.loan)),
      el('span', {}, 'Wartość firmy'), el('b', {}, U.money(Game.netWorth())),
      el('span', {}, 'Przewiezieni'), el('span', {}, Game.mode === 'cargo' ? `${U.num(s.stats.cargo, 1)} t` : `${U.num(s.stats.pax)} pasażerów`),
      el('span', {}, 'Wszystkie loty'), el('span', {}, U.num(s.stats.flights)),
      el('span', {}, 'Najlepszy dzień (operacyjnie)'), el('span', {}, U.money(s.stats.bestDay)),
      el('span', {}, 'Reputacja'), el('span', {}, `⭐ ${s.reputation.toFixed(0)}/100`),
      el('span', {}, 'Punktualność'), el('span', {}, `${AI.otp().toFixed(1)}% (${U.num(s.stats.onTime)}/${U.num(s.stats.timed)} lotów ≤15 min)`),
      el('span', {}, 'Personel'), el('span', {}, `${s.pilots.length} pilotów, ${s.staff.cabin.n} załogi kabinowej, ${s.staff.mech.n} mechaników`))));
    const cv = el('canvas', { class: 'chart' });
    f.append(el('h3', {}, 'Ostatnie dni'), cv, el('div', { class: 'small muted', style: 'margin:4px 0 12px' }, '▮ zysk operacyjny dzienny (bez zakupów i kredytów)   ― gotówka'));
    setTimeout(() => this.chart(cv), 0);
    f.append(el('div', { class: 'card' }, el('h3', {}, 'Dzisiaj'),
      el('table', {}, inc.concat(exp).map(([k, v]) => el('tr', {}, el('td', {}, k), el('td', { class: v >= 0 ? 'good' : 'bad', style: 'text-align:right' }, U.money(v, false)))),
        el('tr', {}, el('th', {}, 'Razem'), el('th', { class: tot >= 0 ? 'good' : 'bad', style: 'text-align:right' }, U.money(tot, false))))));
    const max = Game.maxLoan();
    f.append(el('div', { class: 'card' }, el('h3', {}, '🏦 Bank'),
      el('div', { class: 'small muted' }, `Limit kredytu: ${U.money(max)} · oprocentowanie ${U.pct(BAL.LOAN_RATE_DAILY, 1)} dziennie`),
      el('div', { class: 'row wrap', style: 'margin-top:8px' },
        [5e6, 20e6, 50e6].map(v => el('button', { disabled: s.loan + v > max, onclick: () => Game.takeLoan(v) }, `+ ${U.money(v)}`)),
        el('button', { class: 'right', disabled: !s.loan, onclick: () => Game.repayLoan(s.loan) }, 'Spłać całość'))));
    return f;
  },
  chart(cv) {
    const h = Game.s.history.slice(-30); const c = cv.getContext('2d');
    const W = cv.width = cv.clientWidth * 2, H = cv.height = cv.clientHeight * 2;
    c.scale(1, 1); c.font = '20px system-ui'; c.fillStyle = '#8fa6bd';
    if (h.length < 1) { c.fillText('Dane pojawią się po pierwszym dniu.', 20, H / 2); return; }
    const P = d => d.op ?? d.profit;
    const maxP = Math.max(1, ...h.map(d => Math.abs(P(d)))), maxC = Math.max(1, ...h.map(d => d.cash)), minC = Math.min(0, ...h.map(d => d.cash));
    const bw = W / h.length, mid = H / 2;
    c.strokeStyle = '#25476a'; c.beginPath(); c.moveTo(0, mid); c.lineTo(W, mid); c.stroke();
    h.forEach((d, i) => { const bh = P(d) / maxP * (H / 2 - 10); c.fillStyle = P(d) >= 0 ? '#2e7d5b' : '#8a3a3a'; c.fillRect(i * bw + 2, mid - Math.max(0, bh), bw - 4, Math.abs(bh)); });
    c.strokeStyle = '#4fc3f7'; c.lineWidth = 3; c.beginPath();
    h.forEach((d, i) => { const y = H - 10 - (d.cash - minC) / (maxC - minC || 1) * (H - 20); i ? c.lineTo(i * bw + bw / 2, y) : c.moveTo(bw / 2, y); }); c.stroke();
    c.fillStyle = '#e6eef7'; c.fillText(`Dzień ${h[0].day}–${h[h.length - 1].day}`, 10, 24);
  },

  /* ===== WIADOMOŚCI ===== */
  tab_news() {
    const f = el('div');
    for (const n of Game.s.news) { const d = U.gameDate(n.t); f.append(el('div', { class: 'card small' }, el('span', { class: 'muted' }, `Dzień ${d.day}, ${d.hh}:${d.mm} · `), el('span', { class: n.kind }, n.msg))); }
    return f;
  },

  /* ---------- okienko informacji (kliknięcie na mapie) ---------- */
  pick(p) {
    WorldMap.selected = p;
    if (p && p.type === 'ap' && this.tab === 'routes') {
      const s = Game.s;
      if (s.hubs.includes(p.id)) this.routeDraft.from = p.id; else { this.routeDraft.to = p.id; WorldMap.routePreview = [this.routeDraft.from || s.hubs[0], p.id]; }
      this.render(true);
    }
    this.renderInfo();
  },
  renderInfo() {
    const box = U.$('#infobox'), p = WorldMap.selected, s = Game.s;
    if (!p || !s || p.type === 'route') { box.classList.add('hidden'); return; }
    if (document.activeElement && box.contains(document.activeElement)) return;
    box.classList.remove('hidden'); box.innerHTML = '';
    const close = el('button', { class: 'small right', onclick: () => { WorldMap.selected = null; WorldMap.routePreview = null; this.renderInfo(); } }, '✕');
    if (p.type === 'ap') {
      const a = AP[p.id], isHub = s.hubs.includes(a.iata);
      const myRoutes = s.routes.filter(r => r.from === a.iata || r.to === a.iata);
      box.append(el('div', { class: 'row' }, el('h3', { style: 'margin:0' }, `${U.flag(a.cc)} ${a.iata} · ${a.city}`), close),
        el('div', { class: 'small muted' }, `${a.name} · ${COUNTRIES[a.cc]?.[0] || a.cc}`),
        el('div', { style: 'margin:6px 0' }, el('span', { html: U.stars(a.size) }), a.premium ? el('span', { class: 'badge gold' }, 'PREMIUM') : el('span', { class: 'badge' }, 'standard'), isHub ? el('span', { class: 'badge good' }, 'TWOJA BAZA') : null),
        el('div', { class: 'kv' },
          el('span', {}, 'Opłaty lotniskowe'), el('span', {}, 'x' + a.feeMult.toFixed(2)),
          el('span', {}, Game.mode === 'cargo' ? 'Udział ekspres' : 'Pasażerowie premium'), el('span', {}, U.pct(a.premShare)),
          el('span', {}, 'Twoje trasy'), el('span', {}, myRoutes.length ? myRoutes.map(r => r.from === a.iata ? r.to : r.from).join(', ') : '—'),
          el('span', {}, 'Sezon'), el('span', {}, `${U.pct(World.seasonMult(a.iata))} · ${AP_TYPE_NAME[World.apType(a.iata)]}`),
          el('span', {}, 'Pogoda'), el('span', {}, (w => w ? `${World.WX[w.type].icon} ${World.WX[w.type].name}${w.sev === 3 ? ' – ZAMKNIĘTE' : w.sev === 2 ? ' – opóźnienia' : ''} do ${U.gameDate(w.until).hh}:00` : '☀️ dobra')(World.weatherAt(a.iata))),
          el('span', {}, 'Konkurencja'), el('span', {}, (() => { const hubs = s.ai.filter(x => x.hub === a.iata).map(x => x.name + ' (hub)'); const n = new Set(s.aiRoutes.filter(r => r.a === a.iata || r.b === a.iata).map(r => r.ai)); return hubs.length || n.size ? [...hubs, `${n.size} linii lata tutaj`].join(', ') : 'brak'; })())));
      if (isHub) box.append(el('div', { class: 'row wrap', style: 'margin-top:8px' }, el('button', { class: 'primary', onclick: () => Hub3D.open(a.iata) }, '🏗️ Rozbuduj hub (3D)')));
      if (!isHub) {
        const hub = s.hubs.map(h => ({ h, d: Game.dist(h, a.iata) })).sort((x, y) => x.d - y.d)[0];
        const dem = Game.dailyDemand(hub.h, a.iata);
        box.append(el('div', { class: 'small', style: 'margin-top:6px' }, `Z ${hub.h}: ${U.num(hub.d)} km · popyt ${U.num(dem.total)} ${Game.unit()}/dzień`),
          el('div', { class: 'row wrap', style: 'margin-top:8px' },
            el('button', { class: 'primary', onclick: () => { this.routeDraft.from = hub.h; this.routeDraft.to = a.iata; WorldMap.routePreview = [hub.h, a.iata]; this.open('routes'); } }, `🛫 Trasa z ${hub.h}`),
            el('button', { onclick: () => confirmBox(`Otworzyć bazę w ${a.city} za ${U.money(Game.hubCost(a.iata))}?`, () => Game.openHub(a.iata)) }, `🏢 Baza ${U.money(Game.hubCost(a.iata))}`)));
      }
    } else if (p.type === 'aiac') {
      const f = (WorldMap.aiFlights || []).find(x => x.id === p.id) || AI.flights().find(x => x.id === p.id);
      if (!f) { WorldMap.selected = null; box.classList.add('hidden'); return; }
      const r = s.aiRoutes.find(x => x.ai === f.ai.id && x.k === AI.key(f.from, f.to));
      const mine = s.routes.find(x => AI.key(x.from, x.to) === AI.key(f.from, f.to));
      box.append(el('div', { class: 'row' }, el('h3', { style: 'margin:0' }, el('i', { class: 'dot', style: `background:${f.ai.color}` }), ` ${f.ai.name}`), close),
        el('div', { class: 'small muted' }, `${f.reg} · ${f.model.name} · linia konkurencyjna (AI)`),
        el('div', { class: 'acimg', style: 'margin:6px 0', html: PlaneArt.side(f.model, { pattern: 'tail', colors: [f.ai.color, '#ffffff', f.ai.color] }, 300) }),
        el('div', { class: 'kv' },
          el('span', {}, 'Lot'), el('span', {}, `${f.from} → ${f.to} · ${U.pct(f.f)}`),
          el('span', {}, 'Hub linii'), el('span', {}, `${f.ai.hub} – ${AP[f.ai.hub].city}`),
          el('span', {}, 'Ceny na trasie'), el('span', {}, r ? U.pct(r.price) : '—'),
          el('span', {}, 'Reputacja / punkt.'), el('span', {}, `${f.ai.rep.toFixed(0)} / ${f.ai.otp.toFixed(0)}%`),
          el('span', {}, 'Twoja trasa?'), el('span', { class: mine ? 'bad' : 'muted' }, mine ? `Tak – udział w rynku ${U.pct(AI.share(mine))}` : 'Nie')));
    } else if (p.type === 'ac') {
      const ac = Game.aircraft(p.id); if (!ac) { WorldMap.selected = null; box.classList.add('hidden'); return; }
      const m = Game.model(ac);
      box.append(el('div', { class: 'row' }, el('h3', { style: 'margin:0' }, `✈️ ${ac.reg}`), close),
        el('div', { class: 'small muted' }, m.name),
        el('div', { class: 'acimg', style: 'margin:6px 0', html: PlaneArt.side(m, s.airline.livery, 300, logoSrc(s.airline.logo)) }));
      if (ac.status === 'flying') {
        const pos = Game.position(ac), eta = U.gameDate(ac.arrT);
        box.append(el('div', { class: 'kv' },
          el('span', {}, 'Lot'), el('span', {}, `${ac.from} → ${ac.to}${ac.leg.ferry ? ' (techniczny)' : ''}`),
          el('span', {}, 'Postęp'), el('span', {}, U.pct(pos[3])),
          el('span', {}, 'Na pokładzie'), el('span', {}, `${U.num(ac.leg.eco + ac.leg.prem, Game.mode === 'cargo' ? 1 : 0)} / ${Game.seatsTotal(ac)} ${Game.unit()}` + (Game.mode === 'pax' ? ` (${ac.leg.f ? ac.leg.f + 'F, ' : ''}${ac.leg.j || 0}J, ${ac.leg.y ?? ac.leg.eco}Y)` : ac.leg.prem ? ` (${U.num(ac.leg.prem, 1)} ekspres)` : '')),
          ac.leg.delay > 15 ? el('span', {}, 'Opóźnienie') : null, ac.leg.delay > 15 ? el('span', { class: 'bad' }, `${Math.round(ac.leg.delay)} min (${ac.leg.delayWhy || 'pogoda'})`) : null,
          el('span', {}, 'Przylot'), el('span', {}, `${eta.hh}:${eta.mm}`)));
      } else box.append(el('div', {}, Game.whyGrounded(ac) || `Na ziemi w ${ac.at}`));
      box.append(el('div', { class: 'row', style: 'margin-top:8px' }, el('button', { class: 'right', onclick: () => this.open('fleet') }, 'Pokaż we flocie')));
    }
  },

  /* ---------- gdzie wykonać: serwis / uziemienie / szkolenie ---------- */
  whereDialog(title, intro, ac, cost, onPick) {
    const next = Game.nextPort(ac), nextHub = Game.isHub(next), flying = ac.status === 'flying';
    const opts = [];
    opts.push({ where: 'next', label: flying ? `✈️ Po lądowaniu w ${next}` : `⚡ Teraz w ${next}`, sub: nextHub ? 'Twój hub – normalna cena' : 'Poza hubem – drożej', c: cost ? cost(nextHub) : null });
    if (!nextHub) opts.push({ where: 'hub', label: '🏢 W hubie', sub: ac.routeId ? 'Gdy samolot doleci do bazy na swojej trasie' : 'Samolot przeleci do najbliższej bazy', c: cost ? cost(true) : null });
    this.modal(el('div', {}, el('h3', {}, title), el('p', { class: 'small muted' }, intro),
      opts.map(o => el('div', { class: 'slot' }, el('div', { class: 'grow' }, el('b', {}, o.label), el('div', { class: 'small muted' }, o.sub)),
        o.c != null ? el('b', { class: 'gold' }, U.money(o.c)) : null,
        el('button', { class: 'primary', onclick: () => { this.closeModal(); onPick(o.where); } }, 'Wybierz'))),
      el('div', { class: 'row' }, el('button', { class: 'right', onclick: () => this.closeModal() }, 'Anuluj'))));
  },
  serviceDialog(ac) {
    this.whereDialog(`🔧 Serwis ${ac.reg}`, `Stan techniczny: ${ac.condition.toFixed(0)}%. Serwis w hubie jest tańszy i szybszy; poza hubem płacisz ×${BAL.AWAY_SERVICE_MULT} i trwa to dłużej.`, ac,
      hub => Game.serviceCost(ac, hub), where => Game.order(ac, { kind: 'maint', where }));
  },
  holdDialog(ac) {
    this.whereDialog(`⛔ Uziemienie ${ac.reg}`, 'Samolot zostanie na ziemi, dopóki nie klikniesz „Wznów loty”. Piloci nadal dostają pensję.', ac, null, where => Game.order(ac, { kind: 'hold', where }));
  },
  trainDialog(p, skill) {
    const ac = Game.aircraft(p.aircraftId);
    const go = where => Game.train(p, skill, where);
    if (!ac || (ac.status !== 'flying' && Game.isHub(ac.at))) { go('next'); return; }
    this.whereDialog(`🎓 Szkolenie: ${p.name}`, `${SKILL_NAMES[skill]} → poziom ${p.skills[skill] + 1}. Pilot lata na ${ac.reg}, więc samolot postoi na ziemi w czasie szkolenia (chyba że ma pilota rezerwowego). Szkolenie poza hubem kosztuje ×${BAL.AWAY_TRAIN_MULT}.`, ac,
      hub => Game.trainCost(p, skill) * (hub ? 1 : BAL.AWAY_TRAIN_MULT), go);
  },

  /* ---------- kabina ---------- */
  cabinDialog(ac) {
    const m = Game.model(ac), cab = { j: ac.cabin.j, f: ac.cabin.f }; let wifi = ac.wifi;
    const box = el('div');
    const draw = () => {
      const maxF = m.shape === 'wide' || m.shape === 'jumbo' ? Math.floor(m.cap * 0.06) : 0;
      cab.f = Math.min(cab.f, maxF); cab.j = Math.min(cab.j, Game.maxJ(m, cab.f));
      const seats = Game.cabinSeats(ac, cab), changed = cab.j !== ac.cabin.j || cab.f !== ac.cabin.f || (wifi && !ac.wifi);
      const next = Game.nextPort(ac);
      box.innerHTML = '';
      box.append(...[el('h3', {}, `💺 Kabina ${ac.reg}`),
        el('p', { class: 'small muted' }, `Fotel biznes zajmuje ${BAL.SPACE_J} miejsca ekonomiczne, fotel first – ${BAL.SPACE_F}. Bilety: biznes ×${BAL.J_FARE}, first ×${BAL.F_FARE} ceny ekonomicznej. Gdy zabraknie miejsc w wyższej klasie, część pasażerów kupi niższą (downgrade – mniejsze zadowolenie).`),
        el('div', { class: 'seatmap' }, el('span', { class: 'sF', style: `flex:${seats.f * BAL.SPACE_F || 0.0001}` }, seats.f ? seats.f + 'F' : ''), el('span', { class: 'sJ', style: `flex:${seats.j * BAL.SPACE_J || 0.0001}` }, seats.j ? seats.j + 'J' : ''), el('span', { class: 'sY', style: `flex:${seats.y || 0.0001}` }, seats.y + 'Y')),
        el('div', { class: 'small', style: 'margin:4px 0 8px' }, `Razem ${seats.total} miejsc (maks. ${m.cap} w samej ekonomicznej)`),
        maxF ? el('div', { class: 'row small' }, el('span', { style: 'width:70px' }, 'First'), el('input', { type: 'range', class: 'grow', min: 0, max: maxF, value: cab.f, oninput: e => { cab.f = +e.target.value; draw(); } }), el('b', {}, cab.f)) : null,
        el('div', { class: 'row small' }, el('span', { style: 'width:70px' }, 'Biznes'), el('input', { type: 'range', class: 'grow', min: 0, max: Math.min(Game.maxJ(m, cab.f), Math.floor(m.cap * 0.35)), value: cab.j, oninput: e => { cab.j = +e.target.value; draw(); } }), el('b', {}, cab.j)),
        el('label', { class: 'row small', style: 'margin-top:8px' }, el('input', { type: 'checkbox', checked: wifi, disabled: ac.wifi, onchange: e => { wifi = e.target.checked; draw(); } }),
          ac.wifi ? ' Wi‑Fi zainstalowane' : ` Zainstaluj Wi‑Fi (${U.money(BAL.WIFI_INSTALL_BASE + seats.total * BAL.WIFI_INSTALL_SEAT)}, potem ${U.money(BAL.WIFI_COST_HOUR * BAL.ECON)}/h lotu) – lepsze oceny na długich trasach`),
        el('div', { class: 'small muted', style: 'margin-top:8px' }, `Przebudowa trwa ok. ${BAL.CABIN_REFIT_HOURS} h (samolot nie lata). ${Game.isHub(next) ? '' : `Poza hubem: ×${BAL.AWAY_SERVICE_MULT} ceny.`}`),
        el('div', { class: 'row wrap', style: 'margin-top:10px' },
          el('button', { class: 'right', onclick: () => this.closeModal() }, 'Anuluj'),
          el('button', { class: 'primary', disabled: !changed, onclick: () => {
            this.closeModal();
            this.whereDialog(`💺 Przebudowa kabiny ${ac.reg}`, `${cab.f ? cab.f + 'F / ' : ''}${cab.j}J / ${seats.y}Y${wifi ? ' + Wi‑Fi' : ''}`, ac, hub => Game.cabinChangeCost(ac, cab, wifi, hub),
              where => Game.order(ac, { kind: 'cabin', where, cabin: { ...cab }, wifi }));
          } }, changed ? `Dalej (${U.money(Game.cabinChangeCost(ac, cab, wifi, true))} w hubie)` : 'Bez zmian'))].filter(Boolean));
    };
    draw(); this.modal(box);
  },
  repaintDialog(after) {
    const s = Game.s, cost = s.fleet.length * BAL.REPAINT_COST;
    LiveryEditor.open(s.airline.livery, liv => {
      if (cost && !Game.spend('zakupy', cost, 'Przemalowanie floty')) return;
      s.airline.livery = liv; s.airline.accent = liv.colors[1];
      Game.news(`🎨 Nowe malowanie floty${cost ? ` (${U.money(cost)})` : ''}!`, 'good'); Sound.play('purchase', 0.6);
      WorldMap.dirty = true; Game.emit('change'); if (after) after();
    }, { mode: Game.mode, logo: logoSrc(s.airline.logo), cost, model: s.fleet[0] ? Game.model(s.fleet[0]) : null, primary: s.airline.color, unlocked: () => s.unlocks.palette,
      onUnlock: done => { if (s.cash < BAL.PALETTE_UNLOCK) { Game.toast(`Brak środków: ${U.money(BAL.PALETTE_UNLOCK)}`, 'bad'); return; } Game.book('zakupy', -BAL.PALETTE_UNLOCK); s.unlocks.palette = true; Game.toast('🔓 Odblokowano pełną paletę kolorów!', 'good'); Sound.play('levelup'); done(); } });
  },

  /* ===== ZAŁOGA: kabinowa i mechanicy ===== */
  staffCard(kind) {
    const s = Game.s, st = s.staff[kind], cab = kind === 'cabin';
    if (cab && Game.mode === 'cargo') return null;
    const req = cab ? Game.cabinRequired() : Game.mechRequired();
    const hire = cab ? BAL.CABIN_HIRE : BAL.MECH_HIRE, sal = cab ? BAL.CABIN_SALARY : BAL.MECH_SALARY;
    const missing = Math.max(0, req - st.n);
    const mf = Game.mechFactor();
    const eff = cab ? `Poziom ${st.lvl}: +${(st.lvl * BAL.CABIN_SKILL_SAT).toFixed(1)} pkt zadowolenia i +${U.pct(st.lvl * BAL.CABIN_SALES, 1)} sprzedaży pokładowej na każdym locie.`
      : `Pokrycie ${U.pct(Math.min(mf.cover, 9))}: zużycie samolotów ×${mf.wear.toFixed(2)}, czas serwisu ×${mf.time.toFixed(2)}, koszt serwisu ×${mf.cost.toFixed(2)}, ryzyko awarii ×${mf.breakdown.toFixed(2)}.`;
    return el('div', { class: 'card' },
      el('div', { class: 'row' }, el('span', { style: 'font-size:26px' }, cab ? '💁' : '🧑‍🔧'),
        el('div', { class: 'grow' }, el('b', {}, cab ? 'Załoga kabinowa' : 'Mechanicy'),
          el('div', { class: 'small muted' }, `${st.n} os. · potrzeba ${req} · pensje ${U.money(st.n * sal)}/dzień`)),
        st.training ? el('span', { class: 'status warn' }, `🎓 szkolenie do dnia ${U.gameDate(st.training.until).day}`) : null),
      el('div', { class: 'skill' }, el('span', {}, 'Poziom zespołu'),
        el('div', { class: 'pips' }, [...Array(BAL.SKILL_MAX)].map((_, i) => el('i', { class: i < st.lvl ? 'on' : '' }))),
        st.lvl >= BAL.SKILL_MAX ? el('span', { class: 'gold' }, 'MAX') : el('button', { class: 'small', disabled: !!st.training || !st.n, title: `Szkoli cały zespół (${st.lvl + 1} dni gry)`, onclick: () => Game.trainStaff(kind) }, `🎓 ${U.money(Game.staffTrainCost(kind))}`)),
      missing ? el('div', { class: 'bad small', style: 'margin-top:4px' }, cab ? `⚠️ Brakuje ${missing} os. – część samolotów nie może latać!` : `⚠️ Brakuje ${missing} mechaników – samoloty zużywają się szybciej.`) : null,
      el('div', { class: 'small muted', style: 'margin-top:4px' }, eff, cab ? ` Każdy samolot potrzebuje 1 osoby na 50 miejsc.` : ' Potrzeba 1 mechanika na samolot (2 na szerokokadłubowy).'),
      el('div', { class: 'row wrap', style: 'margin-top:8px' },
        el('button', { class: 'small', onclick: () => Game.hireStaff(kind, 1) }, `+1 (${U.money(hire)})`),
        el('button', { class: 'small', onclick: () => Game.hireStaff(kind, 5) }, `+5 (${U.money(hire * 5)})`),
        missing ? el('button', { class: 'small primary', onclick: () => Game.hireStaff(kind, missing) }, `Uzupełnij do ${req} (${U.money(hire * missing)})`) : null,
        el('button', { class: 'small danger right', disabled: !st.n, onclick: () => confirmBox(`Zwolnić 1 osobę (${cab ? 'załoga kabinowa' : 'mechanik'})?`, () => Game.fireStaff(kind, 1), 'Zwolnij') }, '−1')));
  },

  /* ===== RANKING ===== */
  tab_ranking() {
    const s = Game.s, f = el('div'), list = AI.ranking();
    const myPos = list.findIndex(x => x.me) + 1;
    const nextGala = BAL.DAYS_PER_MONTH * 12 - (World.day() - 1) % (BAL.DAYS_PER_MONTH * 12);
    f.append(el('div', { class: 'card' },
      el('div', { class: 'row' }, el('div', { class: 'grow' }, el('b', { style: 'font-size:16px' }, `Twoje miejsce: ${myPos}. z ${list.length}`),
        el('div', { class: 'small muted' }, `Reputacja ${s.reputation.toFixed(0)} · punktualność ${AI.otp().toFixed(0)}% · ${World.dateLabel()} · gala nagród za ${nextGala} dni`))),
      el('div', { class: 'small muted', style: 'margin-top:6px' }, 'Reputacja rośnie dzięki zadowoleniu klientów, punktualności, wielkości floty i siatki połączeń. Wyższa reputacja = więcej sprzedanych biletów i większy udział w rynku na trasach z konkurencją.')));
    f.append(el('table', { class: 'rank' }, el('tr', {}, el('th', {}, '#'), el('th', {}, 'Linia'), el('th', {}, 'Rep.'), el('th', {}, 'Zad.'), el('th', {}, 'Punkt.'), el('th', {}, 'Flota'), el('th', {}, 'Trasy')),
      list.map((x, i) => el('tr', { class: x.me ? 'me' : '' }, el('td', {}, i + 1), el('td', {}, el('i', { class: 'dot', style: `background:${x.color}` }), ' ', x.name),
        el('td', {}, x.rep.toFixed(0)), el('td', {}, x.sat.toFixed(0) + '%'), el('td', {}, x.otp.toFixed(0) + '%'), el('td', {}, x.fleet), el('td', {}, x.routes)))));
    const got = Object.keys(s.achievements).length;
    f.append(el('h3', {}, `🏅 Osiągnięcia (${got}/${AI.ACH.length})`),
      el('div', { class: 'achs' }, AI.ACH.map(a => el('div', { class: 'ach' + (s.achievements[a.id] ? ' on' : '') },
        el('b', {}, (s.achievements[a.id] ? '🏅 ' : '🔒 ') + a.name), el('div', { class: 'small muted' }, a.desc + (a.prize ? ` · ${U.money(a.prize)}` : ''))))));
    f.append(el('h3', {}, '🏆 Gale nagród'));
    if (!s.awardLog.length) f.append(el('p', { class: 'small muted' }, `Pierwsza gala odbędzie się na koniec roku 1 (za ${nextGala} dni). Kategorie: Linia Roku (reputacja, 5 mln $), Najlepsza obsługa (zadowolenie, 2 mln $), Najpunktualniejsza (2 mln $).`));
    for (const g of [...s.awardLog].reverse()) f.append(el('div', { class: 'card small' }, el('b', {}, `Rok ${g.year}`), g.res.map(r => el('div', { class: r.me ? 'good' : '' }, `${r.cat}: ${r.winner}${r.me ? ' 🎉' : ''}`))));
    return f;
  },
  awardsModal(year, res) {
    this.modal(el('div', { style: 'text-align:center' }, el('div', { style: 'font-size:46px' }, '🏆'), el('h3', {}, `Gala lotnictwa – rok ${year}`),
      res.map(r => el('div', { class: 'slot' }, el('div', { class: 'grow', style: 'text-align:left' }, el('b', {}, r.cat), el('div', { class: 'small muted' }, r.winner)), r.me ? el('span', { class: 'badge gold' }, 'WYGRANA!') : null)),
      el('div', { class: 'row', style: 'margin-top:10px' }, el('button', { class: 'primary right', onclick: () => this.closeModal() }, 'Super'))));
  },
  /* konkurencja na trasie */
  compBox(from, to, route) {
    const comp = AI.competitors(from, to);
    if (!comp.length) return el('div', { class: 'small good' }, '✔ Brak konkurencji na tej trasie');
    const share = route ? AI.share(route) : null;
    return el('div', { class: 'small' }, '⚔️ Konkurencja: ', comp.map(r => { const a = AI.ai(r.ai); return el('span', { class: 'badge', style: `border-color:${a.color}` }, el('i', { class: 'dot', style: `background:${a.color}` }), ` ${a.name} · ceny ${U.pct(r.price)}`); }),
      share != null ? el('span', {}, ` · Twój udział w rynku: `, el('b', { class: share > 0.5 ? 'good' : share < 0.25 ? 'bad' : '' }, U.pct(share))) : null);
  },

  /* ---------- menu, zapis, dźwięk ---------- */
  /* ===== Okno linii (klik w logo / nazwę): zapis, ustawienia, konto, wygląd linii ===== */
  awTab: 'save',
  airlineWindow(tab) {
    if (tab) this.awTab = tab;
    const TABS_AW = [['save', '💾 Zapis'], ['settings', '⚙️ Ustawienia'], ['account', '👤 Konto'], ['airline', '✈️ Moja linia']];
    const body = el('div', { class: 'awbody' });
    const draw = () => {
      body.innerHTML = '';
      const t = this.awTab;
      body.append(t === 'save' ? this.awSave() : t === 'settings' ? this.awSettings() : t === 'account' ? ((typeof Cloud !== 'undefined') ? Cloud.panel(() => draw()) : el('p', {}, 'Konta są niedostępne.')) : this.awAirline(() => draw()));
      U.$$('.tabs button', box).forEach(b => b.classList.toggle('on', b.dataset.t === t));
    };
    const s = Game.s;
    const box = el('div', { class: 'aw' },
      el('div', { class: 'row', style: 'margin-bottom:10px' }, el('img', { src: logoSrc(s.airline.logo), class: 'awlogo' }),
        el('div', { class: 'grow' }, el('h3', { style: 'margin:0' }, s.airline.name), el('div', { class: 'small muted' }, `${s.airline.code} · ${s.airline.mode === 'cargo' ? '📦 Cargo' : '🧳 Pasażerskie'} · baza ${s.airline.home}`)),
        el('button', { class: 'small', onclick: () => this.closeModal() }, '✕')),
      el('div', { class: 'tabs' }, TABS_AW.map(([id, n]) => el('button', { 'data-t': id, onclick: () => { this.awTab = id; draw(); } }, n))),
      body);
    this.modal(box); U.$('.modalbox').classList.add('wide');
    draw();
  },
  saveDialog() { this.airlineWindow('save'); },
  gameMenu() { this.airlineWindow('settings'); },
  awSave() {
    const codeBox = el('textarea', { class: 'code', readonly: true, rows: 3, placeholder: 'Generuję kod…', onclick: e => e.target.select() });
    const slots = [1, 2, 3].map(i => {
      const m = Save.meta(i);
      return el('div', { class: 'slot' }, el('div', { class: 'grow' }, el('b', {}, `Slot ${i}`), el('div', { class: 'small muted' }, m ? `${m.name} · dzień ${m.day} · ${U.money(m.cash)} · ${new Date(m.when).toLocaleString('pl-PL')}` : 'pusty')),
        el('button', { class: 'primary small', onclick: () => { if (Save.write(i)) { this.toast(`Zapisano w slocie ${i}`, 'good'); Sound.play('notify', 0.5); this.airlineWindow('save'); } } }, 'Zapisz'));
    });
    Save.encode().then(c => { codeBox.value = c; codeBox.placeholder = ''; });
    return el('div', {},
      (typeof Cloud !== 'undefined') && Cloud.user ? el('div', { class: 'card small' }, `☁️ Zalogowano jako `, el('b', {}, Cloud.user.name), ` – gra zapisuje się w chmurze automatycznie. `, el('span', { class: 'muted cloudstatus' }, Cloud.statusText())) : null,
      slots,
      el('p', { class: 'small muted' }, 'Gra zapisuje się też automatycznie co dzień gry (slot „auto”).'),
      el('div', { class: 'row wrap' }, el('button', { onclick: () => { this.closeModal(); Main.loadDialog(); } }, '📂 Wczytaj grę')),
      Widgets.fold('🔑 Kod zapisu (przenoszenie gry ręcznie)', [
        el('p', { class: 'small muted' }, 'Skopiuj kod i schowaj go gdzieś. Wklejając go w „Wczytaj → Wklej kod” odzyskasz grę na dowolnym urządzeniu.'),
        codeBox,
        el('div', { class: 'row wrap', style: 'margin-top:6px' },
          el('button', { class: 'primary small', onclick: async () => { if (await App.copy(codeBox.value)) this.toast('Kod skopiowany do schowka!', 'good'); else { codeBox.select(); this.toast('Zaznaczyłem kod – skopiuj go ręcznie', 'info'); } } }, '📋 Kopiuj kod'),
          App.canShare() ? el('button', { class: 'small', onclick: () => App.share(codeBox.value) }, '📤 Udostępnij') : null,
          el('button', { class: 'small', onclick: () => Save.exportFile() }, App.isApp ? '⬇ Zapisz plik .txt' : '⬇ Pobierz plik .txt'))]));
  },
  soundRows() {
    const sw = (checked, onchange, label, sub) => el('label', { class: 'setrow' }, el('div', { class: 'grow' }, label, sub ? el('div', { class: 'small muted' }, sub) : null), el('input', { type: 'checkbox', class: 'switch', checked, onchange }));
    return [
      sw(Sound.enabled, e => { Sound.enabled = e.target.checked; Sound.persist(); Sound.applyMusic(); }, '🔊 Efekty dźwiękowe'),
      sw(Sound.flightSounds, e => { Sound.flightSounds = e.target.checked; Sound.persist(); }, '🛫 Dźwięki startów i lądowań', 'Tylko przy prędkości ×1'),
      sw(Sound.musicOn, e => { Sound.musicOn = e.target.checked; Sound.persist(); Sound.applyMusic(); }, '🎵 Muzyka w tle'),
      el('div', { class: 'setrow' }, el('span', {}, '🔉 Głośność'), el('input', { type: 'range', min: 0, max: 100, value: Sound.volume * 100, class: 'grow', oninput: e => { Sound.volume = e.target.value / 100; Sound.persist(); Sound.applyMusic(); }, onchange: () => Sound.play('cash') }))];
  },
  awSettings() {
    const sw = (checked, onchange, label, sub) => el('label', { class: 'setrow' }, el('div', { class: 'grow' }, label, sub ? el('div', { class: 'small muted' }, sub) : null), el('input', { type: 'checkbox', class: 'switch', checked, onchange }));
    return el('div', {},
      Widgets.fold('🔊 Dźwięk', this.soundRows(), true),
      Widgets.fold('🎮 Rozgrywka', [
        sw(Events.papersOn, e => Events.setPapers(e.target.checked), '📰 Gazeta przy ważnych wydarzeniach', 'Czas stoi na czas czytania'),
        sw(!!WorldMap.layers.ai, e => { WorldMap.layers.ai = e.target.checked; }, '⚔️ Trasy konkurencji na mapie'),
        sw(!!WorldMap.layers.aiPlanes, e => { WorldMap.layers.aiPlanes = e.target.checked; }, '🛩️ Samoloty konkurencji na mapie'),
        sw(!!WorldMap.layers.wx, e => { WorldMap.layers.wx = e.target.checked; }, '⛅ Pogoda na mapie')], true),
      Widgets.fold('❓ Pomoc', el('div', { class: 'row wrap' },
        el('button', { onclick: () => { this.closeModal(); this.help(); } }, '❓ Jak grać'),
        el('button', { onclick: () => { this.closeModal(); Tutorial.start(); } }, '🎓 Samouczek od nowa'),
        el('button', { onclick: () => { this.closeModal(); DevConsole.toggle(true); } }, '>_ Konsola'))),
      el('div', { class: 'row', style: 'margin-top:12px' },
        el('span', { class: 'small muted grow' }, App.versionText()),
        el('button', { class: 'small', onclick: () => App.checkWeb(true) }, '🔄 Sprawdź aktualizacje'),
        el('button', { class: 'danger', onclick: () => confirmBox('Wyjść do menu głównego? Gra zostanie zapisana.', () => { Save.autosave(); Main.menu(); }) }, '🚪 Menu główne')));
  },
  awAirline(redraw) {
    const s = Game.s, A = s.airline;
    const name = el('input', { value: A.name, maxlength: 28, class: 'grow' }), code = el('input', { value: A.code, maxlength: 3, style: 'width:70px;text-transform:uppercase' });
    let hue = A.color;
    const modeCard = (m, icon, title, desc) => el('div', { class: 'opt' + (A.mode === m ? ' on' : ''), onclick: () => {
      if (A.mode === m) return;
      const wrong = s.fleet.filter(a => Game.model(a).type !== m);
      confirmBox(`Zmienić kategorię na ${title}? Koszt: ${U.money(BAL.MODE_SWITCH_COST)}.${wrong.length ? ` ${wrong.length} samolot(y) innego typu zostanie sprzedanych/zwróconych.` : ''} Trasy zostają.`, () => { if (Game.switchMode(m)) this.airlineWindow('airline'); }, 'Zmień');
    } }, el('b', {}, icon + ' ' + title), el('div', { class: 'small muted' }, desc));
    const shadesBox = el('div', { class: 'shades', style: 'margin-top:6px' });
    const drawShades = () => { shadesBox.innerHTML = ''; Colors.shades(hue).forEach(c => shadesBox.append(el('i', { style: `background:${c}`, title: c }))); };
    drawShades();
    const huesBox = el('div', { class: 'hues' }, Colors.HUES.map((h, i) => el('i', { class: h === hue ? 'on' : '', title: Colors.NAMES[i], style: `background:${h}`, onclick: e => { hue = h; U.$$('i', huesBox).forEach(x => x.classList.remove('on')); e.target.classList.add('on'); drawShades(); colorBtn.disabled = hue === A.color; } })));
    const colorCost = BAL.REBRAND_COST + s.fleet.length * BAL.REPAINT_COST;
    const colorBtn = el('button', { class: 'primary small', disabled: true, onclick: () => confirmBox(`Zmienić kolor przewodni i przemalować flotę (${s.fleet.length} samol.) za ${U.money(colorCost)}?`, () => { if (Game.setPrimary(hue)) this.airlineWindow('airline'); }, 'Zmień kolor') }, `🎨 Zmień kolor · ${U.money(colorCost)}`);
    return el('div', { class: 'awline' },
      Widgets.fold('🪧 Nazwa i kod linii', [
        el('div', { class: 'row wrap' }, name, code),
        el('div', { class: 'row', style: 'margin-top:8px' }, el('span', { class: 'small muted grow' }, `Zmiana nazwy kosztuje ${U.money(BAL.REBRAND_COST)} (nowe szyldy, reklama).`),
          el('button', { class: 'primary small', onclick: () => { if (Game.rename(name.value, code.value)) { this.top(); this.airlineWindow('airline'); } } }, 'Zapisz nazwę'))], true),
      Widgets.fold('🎨 Kolor przewodni i malowanie', [
        el('div', { class: 'small muted', style: 'margin-bottom:6px' }, 'Kolor przewodni wyznacza odcienie dostępne w edytorze malowania (od czarnego do białego).'),
        huesBox, shadesBox,
        el('div', { class: 'row wrap', style: 'margin-top:8px' }, colorBtn,
          el('button', { class: 'small', onclick: () => { this.closeModal(); this.repaintDialog(); } }, '✈️ Edytor malowania floty'),
          s.unlocks.palette ? el('span', { class: 'badge good' }, '🔓 Pełna paleta odblokowana') : el('button', { class: 'small', onclick: () => confirmBox(`Odblokować pełną paletę i dowolne kolory za ${U.money(BAL.PALETTE_UNLOCK)}?`, () => { if (Game.unlockPalette()) this.airlineWindow('airline'); }, 'Odblokuj') }, `🔓 Pełna paleta · ${U.money(BAL.PALETTE_UNLOCK)}`))], true),
      Widgets.fold('🧳 Kategoria przewozu', [
        el('div', { class: 'grid2' },
          modeCard('pax', '🧳', 'Pasażerskie', 'Ludzie, klasy w kabinie, catering, zadowolenie pasażerów.'),
          modeCard('cargo', '📦', 'Cargo', 'Towary w tonach, przesyłki ekspresowe na lotniskach premium.')),
        el('div', { class: 'small muted', style: 'margin-top:6px' }, `Zmiana kosztuje ${U.money(BAL.MODE_SWITCH_COST)}. Samoloty innego typu zostaną sprzedane.`)]));
  },
  soundDialog() {
    this.modal(el('div', {}, el('h3', {}, '🔊 Dźwięk'), this.soundRows(),
      el('div', { class: 'row', style: 'margin-top:12px' }, el('button', { class: 'right primary', onclick: () => this.closeModal() }, 'OK'))));
  },
  help() {
    this.modal(el('div', { html: `<h3>❓ Jak grać</h3>
      <ol class="small" style="padding-left:18px">
      <li><b>Kup samolot</b> (Rynek) i <b>zatrudnij pilotów</b> – każdy samolot potrzebuje załogi (1–2 pilotów).</li>
      <li><b>Otwórz trasę</b> z Twojej bazy (Trasy lub kliknij lotnisko na mapie).</li>
      <li><b>Przypisz samolot do trasy</b> we Flocie – zacznie latać sam w kółko.</li>
      <li>Lotniska <span class="gold">PREMIUM</span> (złota obwódka) mają pasażerów premium – płacą ~3× więcej, ale opłaty są wyższe i oczekują komfortu.</li>
      <li><b>Zadowolenie klientów</b> zależy od komfortu samolotu, szkoleń pilotów, stanu technicznego i cen. Wpływa na liczbę sprzedanych biletów.</li>
      <li>Wysyłaj pilotów na <b>szkolenia</b>, serwisuj samoloty, otwieraj nowe <b>bazy</b> na innych kontynentach.</li>
      <li><b>Klasy w kabinie</b>: biznes i first płacą dużo więcej – ustaw je w „💺 Kabina…” na karcie samolotu. Catering i Wi‑Fi podnoszą zadowolenie.</li>
      <li><b>Załoga kabinowa</b> (1 os. / 50 miejsc) jest wymagana do lotu, <b>mechanicy</b> spowalniają zużycie i przyspieszają serwis.</li>
      <li><b>Konkurencja AI</b> walczy o pasażerów na wspólnych trasach – liczy się cena, reputacja i liczba lotów.</li>
      <li><b>Pogoda</b> powoduje opóźnienia (powyżej 3 h płacisz odszkodowania), a <b>sezony</b> zmieniają popyt (plaże latem, narty zimą).</li>
      <li>Co roku (60 dni) odbywa się <b>gala nagród</b> – sprawdź zakładkę Ranking.</li>
      <li><b>Wydarzenia losowe</b> (zawody, koncerty, pożary, wulkany, strajki…) zmieniają popyt lub zamykają lotniska. Ważne wydarzenia pokazuje <b>gazeta</b> – czas stoi, dopóki jej nie zamkniesz.</li>
      <li><b>🛠️ Hangar 3D</b> (Flota) pokazuje Twoje samoloty z malowaniem na żywo. <b>🏗️ Rozbudowa hubów</b> (Lotniska) – terminale, gate'y, saloniki, hangary MRO, cargo i paliwo. Za mało gate'ów = korki i opóźnienia.</li>
      <li>Spacja = pauza. Kółko myszy = zoom mapy, przeciągnij = przesuń.</li>
      <li>Na telefonie: przesuwaj mapę palcem, przybliżaj dwoma palcami (albo ➕ ➖). W widokach 3D jeden palec obraca, dwa palce przybliżają i przesuwają. Przycisk Wstecz zamyka okna.</li></ol>`
    }, el('div', { class: 'row' }, el('button', { class: 'primary right', onclick: () => this.closeModal() }, 'Rozumiem'))));
  }
};
