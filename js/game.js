/* ===== Silnik gry ===== */
const AP = {};          // IATA -> obiekt lotniska
const AP_LIST = [];
for (const r of window.AIRPORTS_RAW) {
  const a = { iata: r[0], name: r[1], city: r[2], cc: r[3], lat: r[4], lon: r[5], size: r[6], premium: !!r[7], icao: (typeof ICAO !== 'undefined' && ICAO[r[0]]) || '' };
  a.feeMult = (0.6 + 0.15 * a.size) * (a.premium ? 1.9 : 1);
  a.premShare = a.premium ? 0.12 + a.size * 0.02 : 0;
  a.jShare = a.premium ? 0.10 + a.size * 0.012 : a.size >= 4 ? 0.06 : 0.035;   // biznes
  a.fShare = a.premium ? 0.03 + a.size * 0.006 : 0;                            // first
  AP[a.iata] = a; AP_LIST.push(a);
}
const CLASS_NAMES = { y: 'Ekonomiczna', j: 'Biznes', f: 'First' };
const CATERING = ['Brak', 'Standard', 'Premium'];
const SKILL_NAMES = { earn: 'Zarobki', speed: 'Szybkość', service: 'Obsługa pasażera' };
const CAPITAL_CATS = ['zakupy', 'sprzedaż', 'kredyt', 'admin'];
const AC = {}; for (const m of window.AIRCRAFT) AC[m.id] = m;

const FIRST = ['Jan', 'Anna', 'Piotr', 'Katarzyna', 'Michał', 'Magdalena', 'Tomasz', 'Agnieszka', 'Paweł', 'Joanna', 'Krzysztof', 'Ewa', 'Marek', 'Zofia', 'Kacper', 'Julia', 'Jakub', 'Natalia', 'Adam', 'Oliwia', 'James', 'Emma', 'Lucas', 'Sofia', 'Hans', 'Lena', 'Marco', 'Giulia', 'Kenji', 'Yuki', 'Omar', 'Layla', 'Carlos', 'Elena'];
const LAST = ['Nowak', 'Kowalski', 'Wiśniewski', 'Wójcik', 'Kamiński', 'Lewandowski', 'Zieliński', 'Szymański', 'Woźniak', 'Dąbrowski', 'Mazur', 'Krawczyk', 'Smith', 'Müller', 'Rossi', 'García', 'Dubois', 'Tanaka', 'Novák', 'Johansson', 'Silva', 'O\'Brien', 'Kim', 'Haddad'];

const Game = {
  s: null, listeners: {},
  on(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); },
  emit(ev, ...a) { if (ev === 'change' && this.s && this.s.staff) this.updateCoverage(); (this.listeners[ev] || []).forEach(f => f(...a)); },

  /* ---------- nowa gra ---------- */
  newGame(cfg) {
    this.s = {
      version: 5, created: Date.now(), tutorial: { step: 0, done: true },
      airline: { name: cfg.name, code: cfg.code, country: cfg.country, home: cfg.home, logo: cfg.logo, color: cfg.primary || cfg.livery.colors[0], accent: cfg.livery.colors[1], livery: cfg.livery, mode: cfg.mode },
      unlocks: { palette: false },
      reputation: BAL.START_REPUTATION, weather: [], hubData: {}, ai: [], aiRoutes: [],
      staff: { cabin: { n: 0, lvl: 0, training: null }, mech: { n: 0, lvl: 0, training: null } },
      achievements: {}, awards: [], awardLog: [],
      cash: BAL.START_CASH, t: 6 * 60, speed: 1,
      satisfaction: BAL.START_SATISFACTION, fuelPrice: BAL.FUEL_BASE,
      hubs: [cfg.home], fleet: [], pilots: [], routes: [], pools: {},
      ledger: {}, history: [], news: [], effects: [],
      stats: { pax: 0, cargo: 0, flights: 0, revenue: 0, bestDay: 0, timed: 0, onTime: 0 },
      loan: 0, regCounter: 0, adminUnlocked: false
    };
    Hubs.ensure(cfg.home);
    AI.init();
    this.news(`Witamy w ${cfg.name}! Twoja baza: ${AP[cfg.home].city} (${cfg.home}). Na rynku działa już ${this.s.ai.length} konkurencyjnych linii.`, 'good');
    return this.s;
  },
  load(state) { this.s = Migrate.run(state); this.emit('change'); },

  /* ---------- pomocnicze ---------- */
  get mode() { return this.s.airline.mode; },
  unit() { return this.mode === 'cargo' ? 't' : 'pax'; },
  model(ac) { return AC[ac.model]; },
  route(id) { return this.s.routes.find(r => r.id === id); },
  aircraft(id) { return this.s.fleet.find(a => a.id === id); },
  pilot(id) { return this.s.pilots.find(p => p.id === id); },
  book(cat, amount) {
    this.s.cash += amount;
    const L = this.s.ledger; L[cat] = (L[cat] || 0) + amount;
  },
  spend(cat, amount, what) {
    if (this.s.cash < amount) { this.toast(`Brak środków: ${what || ''} kosztuje ${U.money(amount)}`, 'bad'); Sound.play('error'); return false; }
    this.book(cat, -amount); return true;
  },
  toast(msg, kind = 'info') { this.emit('toast', msg, kind); },
  news(msg, kind = 'info') {
    this.s.news.unshift({ t: this.s.t, msg, kind });
    if (this.s.news.length > 60) this.s.news.length = 60;
    this.emit('news', msg, kind);
  },
  dist(a, b) { return U.dist(AP[a].lat, AP[a].lon, AP[b].lat, AP[b].lon); },
  rank(p) { let r = BAL.RANKS[0]; for (const x of BAL.RANKS) if (p.hours >= x.h) r = x; return r; },
  pilotSalary(p) { return BAL.PILOT_SALARY * this.rank(p).sal; },
  regPrefix() { return REG_PREFIX[this.s.airline.country] || (this.s.airline.country + '-'); },
  nextReg() {
    const n = this.s.regCounter++;
    const L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const pre = this.regPrefix();
    if (pre === 'N') return 'N' + (100 + n) + this.s.airline.code.slice(0, 2).toUpperCase();
    return pre + L[Math.floor(n / 676) % 26] + L[Math.floor(n / 26) % 26] + L[n % 26];
  },
  effectMult(kind, ap) {
    let m = 1;
    for (const e of this.s.effects) {
      if (e.kind !== kind) continue;
      if (e.cc && AP[ap].cc !== e.cc) continue;
      if (e.iata && e.iata !== ap) continue;
      m *= e.mult;
    }
    return m;
  },
  strikeAt(ap) { return this.s.effects.some(e => e.kind === 'strike' && e.cc === AP[ap].cc); },

  /* ---------- ekonomia lotu ---------- */
  distFactor(d) {
    if (d < 100) return 0.5;
    if (d < 300) return 0.5 + 0.5 * (d - 100) / 200;
    if (d < 4000) return 1;
    return Math.max(0.6, 1 - (d - 4000) / 20000);
  },
  /* dzienny popyt w jedną stronę: {eco, prem} (pasażerowie lub tony) */
  dailyDemand(from, to) {
    const A = AP[from], B = AP[to], d = this.dist(from, to);
    let base = BAL.DEMAND_K * Math.pow(A.size * B.size, BAL.DEMAND_EXP) * this.distFactor(d);
    if (A.cc !== B.cc) base *= 1.1;
    if (this.mode === 'cargo') base *= BAL.CARGO_DEMAND_FACTOR;
    base *= this.effectMult('demand', from) * this.effectMult('demand', to);
    base *= World.routeSeason(from, to);
    base *= Hubs.demandMult(from) * Hubs.demandMult(to);
    if (this.mode === 'cargo') { const share = (A.premShare + B.premShare) / 2; return { eco: base * (1 - share), bus: base * share, first: 0, prem: base * share, total: base, share }; }
    const pm = this.effectMult('prem', from) * this.effectMult('prem', to) * Hubs.premMult(from) * Hubs.premMult(to);
    const j = Math.min(0.45, (A.jShare + B.jShare) / 2 * pm), f = Math.min(0.2, (A.fShare + B.fShare) / 2 * pm);
    return { eco: base * (1 - j - f), bus: base * j, first: base * f, prem: base * (j + f), total: base, share: j + f };
  },
  /* cls: 'y' | 'j' | 'f'  (cargo: 'y' = standard, 'j' = ekspres) */
  fare(d, cls = 'y') {
    if (cls === true) cls = 'j'; if (cls === false) cls = 'y';
    if (this.mode === 'cargo') return (BAL.CARGO_BASE + BAL.CARGO_PER_KM * d) * (cls !== 'y' ? BAL.EXPRESS_MULT : 1);
    return (BAL.FARE_BASE + BAL.FARE_PER_KM * d) * (cls === 'f' ? BAL.F_FARE : cls === 'j' ? BAL.J_FARE : 1);
  },
  /* ---------- kabina ---------- */
  defaultCabin(m) {
    if (m.type === 'cargo') return { j: 0, f: 0 };
    if (m.shape === 'wide' || m.shape === 'jumbo') return { j: Math.floor(m.cap * 0.1), f: m.cap >= 350 ? Math.floor(m.cap * 0.02) : 0 };
    if (m.cap >= 120) return { j: Math.floor(m.cap * 0.06), f: 0 };
    return { j: 0, f: 0 };
  },
  cabinSeats(ac, cab = ac.cabin) {
    const m = this.model(ac);
    if (m.type === 'cargo') return { y: m.cap, j: 0, f: 0, total: m.cap };
    const y = Math.max(0, Math.floor(m.cap - cab.j * BAL.SPACE_J - cab.f * BAL.SPACE_F));
    return { y, j: cab.j, f: cab.f, total: y + cab.j + cab.f };
  },
  seatsTotal(ac) { return this.cabinSeats(ac).total; },
  maxJ(m, f = 0) { return Math.floor((m.cap - f * BAL.SPACE_F) / BAL.SPACE_J); },
  demandMult(route) {
    const sat = 0.5 * this.s.satisfaction + 0.25 * (route ? route.sat : this.s.satisfaction) + 0.25 * this.s.reputation;
    const satMult = 0.35 + sat / 100 * 1.3;
    const priceMult = route ? Math.pow(route.price, -1.8) : 1;
    return satMult * priceMult;
  },
  crewBonus(ac) {
    const ps = ac.pilots.map(id => this.pilot(id)).filter(Boolean);
    if (!ps.length) return { earn: 0, speed: 0, service: 0 };
    const avg = k => ps.reduce((a, p) => a + p.skills[k], 0) / ps.length;
    const rankB = ps.reduce((a, p) => a + this.rank(p).bonus, 0) / ps.length;
    return { earn: avg('earn') * BAL.SKILL_EARN + rankB, speed: avg('speed') * BAL.SKILL_SPEED, service: avg('service') * BAL.SKILL_SERVICE };
  },
  flightMinutes(ac, d) {
    const m = this.model(ac), b = this.crewBonus(ac);
    return d / (m.speed * (1 + b.speed)) * 60 + BAL.TAXI_MIN;
  },
  /* szacunek jednego lotu (do podglądu w UI) */
  estimateLeg(modelId, from, to, priceMult = 1, crew = null) {
    const m = AC[modelId], d = this.dist(from, to);
    const dem = this.dailyDemand(from, to);
    const fakeRoute = { from, to, price: priceMult, sat: this.s.satisfaction, dist: d };
    const hours = (d / m.speed * 60 + BAL.TAXI_MIN) / 60;
    const legsPerDir = 1440 / (hours * 60 + BAL.TURNAROUND_MIN) / 2;
    const share = AI.share(fakeRoute, legsPerDir * m.cap);
    const avail = dem.total * share * this.demandMult(fakeRoute) / Math.max(1, legsPerDir);
    const load = Math.min(m.cap, avail);
    const sh = dem.share;
    const premFare = this.mode === 'cargo' ? this.fare(d, 'j') : (dem.bus * this.fare(d, 'j') + dem.first * this.fare(d, 'f')) / Math.max(1e-9, dem.prem);
    const rev = load * ((1 - sh) * this.fare(d, 'y') + sh * premFare) * priceMult;
    const cost = this.legCost(m, d, hours, load, AP[to]);
    return { d, hours, load, lf: load / m.cap, share, rev: rev * BAL.ECON, cost: cost.total * BAL.ECON, profit: (rev - cost.total) * BAL.ECON, inRange: d <= m.range };
  },
  legCost(m, d, hours, load, dest) {
    const fuel = (m.burn * d + m.burn * m.speed * BAL.TAXI_MIN / 60) * this.s.fuelPrice;
    const capEq = m.type === 'cargo' ? m.cap * 10 : m.cap;
    const landing = (50 + capEq * 2.5) * dest.feeMult;
    const handling = (m.type === 'cargo' ? 20 : 4) * load * dest.feeMult;
    const maint = m.maint * hours;
    return { fuel, landing, handling, maint, total: fuel + landing + handling + maint };
  },

  /* ---------- pętla symulacji ---------- */
  advance(minutes) {
    while (minutes > 0) {
      const step = Math.min(minutes, 5);
      const before = this.s.t;
      this.s.t += step; minutes -= step;
      if (Math.floor(before / 1440) !== Math.floor(this.s.t / 1440)) this.endOfDay(Math.floor(before / 1440));
      if (Math.floor(before / 60) !== Math.floor(this.s.t / 60)) { World.tickWeather(); Hubs.tick(); }
      this.updateCoverage();
      for (const ac of this.s.fleet) this.updateAircraft(ac);
      this.updatePilots();
      this.updateStaffTraining();
    }
  },
  updatePilots() {
    for (const p of this.s.pilots) {
      if (p.training && this.s.t >= p.training.until) {
        const k = p.training.skill;
        p.skills[k]++;
        p.training = null;
        this.news(`🎓 ${p.name} ukończył(a) szkolenie: ${SKILL_NAMES[k]} → poziom ${p.skills[k]}`, 'good');
        Sound.play('levelup', 0.7);
        this.emit('change');
      }
    }
  },
  crewReady(ac) {
    const m = this.model(ac);
    const ps = ac.pilots.map(id => this.pilot(id)).filter(p => p && !p.training);
    return ps.length >= m.crew;
  },
  whyGrounded(ac) {
    const m = this.model(ac);
    if (ac.status === 'maint') return 'W serwisie';
    if (ac.status === 'broken') return 'Awaria';
    if (ac.hold) return 'Uziemiony (decyzja zarządu)';
    if (!ac.routeId) return 'Brak trasy';
    if (ac.pilots.length < m.crew) return `Brak pilotów (${ac.pilots.length}/${m.crew})`;
    if (!this.crewReady(ac)) return 'Pilot na szkoleniu';
    if (!this._cabinOK.has(ac.id)) return `Brak załogi kabinowej (potrzeba ${this.cabinNeed(ac)})`;
    if (ac.at && this.strikeAt(ac.at)) return 'Strajk na lotnisku';
    return null;
  },
  updateAircraft(ac) {
    const t = this.s.t;
    if (ac.status === 'flying') {
      if (t >= ac.arrT) this.arrive(ac);
      return;
    }
    if (ac.status === 'maint' || ac.status === 'broken') {
      if (t >= ac.readyT) {
        ac.status = 'ground'; ac.readyT = t;
        if (ac.maintKind === 'cabin') this.news(`💺 ${ac.reg}: przebudowa kabiny zakończona.`, 'info');
        else { ac.condition = 100; this.news(`🔧 ${ac.reg} wrócił z serwisu (stan 100%).`, 'info'); }
        ac.maintKind = null;
        this.emit('change');
      }
      return;
    }
    // na ziemi
    if (t < ac.readyT) return;
    if (this.processPending(ac)) return;
    if (ac.autoMaint && ac.condition < ac.maintAt) {
      const atHub = this.isHub(ac.at);
      if (atHub || ac.condition < BAL.AUTO_MAINT_AWAY_BELOW) { this.service(ac, true); return; }
      if (!ac.pending.some(x => x.kind === 'maint')) { ac.pending.push({ kind: 'maint', where: 'hub', auto: true }); this.news(`🗓️ ${ac.reg}: serwis zaplanowany w najbliższym hubie (stan ${ac.condition.toFixed(0)}%).`, 'info'); }
    }
    if (ac.hold) return;
    if (!ac.routeId && ac.pending.some(x => x.where === 'hub') && !this.isHub(ac.at)) { this.ferryToHub(ac); return; }
    if (this.whyGrounded(ac)) return;
    const r = this.route(ac.routeId); if (!r) { ac.routeId = null; return; }
    let dest, ferry = false;
    if (ac.at === r.from) dest = r.to;
    else if (ac.at === r.to) dest = r.from;
    else { dest = r.from; ferry = true; }
    // pogoda i drobne usterki – opóźnienie odlotu (losowane raz na postój)
    if (ac.delayChecked !== ac.readyT) {
      let dl = World.weatherDelay(ac.at, dest), why = 'pogoda';
      if (!dl && ac.condition < 55 && Math.random() < (55 - ac.condition) / 200 * this.mechFactor().breakdown) { dl = U.randInt(20, 75); why = 'usterka techniczna'; }
      if (!dl && Hubs.congestion(ac.at) > 0 && Math.random() < 0.25 + Hubs.congestion(ac.at) * 0.6) { dl = U.randInt(15, 50); why = "brak wolnych gate'ów w hubie"; }
      if (dl > 0) { ac.wxDelay = (ac.wxDelay || 0) + dl; ac.delayWhy = why; ac.readyT = t + dl; ac.delayChecked = ac.readyT; return; }
      ac.delayChecked = ac.readyT;
    }
    this.depart(ac, r, dest, ferry);
  },
  depart(ac, r, dest, ferry) {
    const m = this.model(ac), t = this.s.t, from = ac.at;
    const d = this.dist(from, dest);
    if (d > m.range && !ferry) { // trasa poza zasięgiem – zdejmij
      ac.routeId = null; this.news(`⚠️ ${ac.reg}: trasa ${from}–${dest} poza zasięgiem samolotu.`, 'bad'); return;
    }
    // awaria przy starcie
    if (ac.condition < BAL.BREAKDOWN_BELOW && Math.random() < (BAL.BREAKDOWN_BELOW - ac.condition) / 150 * this.mechFactor().breakdown) {
      ac.status = 'broken'; ac.readyT = t + 24 * 60;
      const cost = m.price * BAL.MAINT_COST * (100 - ac.condition) * 2;
      this.book('serwis', -cost);
      this.s.satisfaction = U.clamp(this.s.satisfaction - 2, 0, 100);
      this.s.reputation = U.clamp(this.s.reputation - 1.5, 0, 100);
      this.news(`💥 Awaria ${ac.reg} w ${from}! Naprawa ${U.money(cost)}, samolot uziemiony na 24 h. Klienci niezadowoleni.`, 'bad');
      Sound.play('error'); this.emit('change'); return;
    }
    let Y = 0, J = 0, F = 0, down = 0;
    if (!ferry) {
      const key = from + '>' + dest;
      const dem = this.dailyDemand(from, dest);
      const share = AI.share(r);
      let pool = this.s.pools[key];
      if (!pool) pool = this.s.pools[key] = { eco: dem.eco * share * 0.25, bus: dem.bus * share * 0.25, first: dem.first * share * 0.25, t };
      const dtDays = (t - pool.t) / 1440; pool.t = t;
      for (const c of ['eco', 'bus', 'first']) pool[c] = Math.min(dem[c] * share * 1.5, (pool[c] || 0) + dem[c] * share * dtDays);
      const mult = this.demandMult(r);
      const wY = pool.eco * mult, wJ = pool.bus * mult, wF = pool.first * mult;
      if (this.mode === 'cargo') {
        J = Math.min(m.cap, wJ); Y = Math.min(m.cap - J, wY);
        J = Math.round(J * 10) / 10; Y = Math.round(Y * 10) / 10;
        pool.bus = Math.max(0, pool.bus - J / mult); pool.eco = Math.max(0, pool.eco - Y / mult);
      } else {
        const seats = this.cabinSeats(ac);
        F = Math.floor(Math.min(seats.f, wF)); const remF = wF - F;
        J = Math.floor(Math.min(seats.j, wJ)); const remJ = wJ - J;
        const dF = Math.floor(Math.min(remF * 0.5, seats.j - J)); J += dF;
        Y = Math.floor(Math.min(seats.y, wY));
        const dJ = Math.floor(Math.min(remJ * 0.4, seats.y - Y)); Y += dJ;
        down = dF + dJ;
        pool.first = Math.max(0, pool.first - (F + dF) / mult);
        pool.bus = Math.max(0, pool.bus - (J - dF + dJ) / mult);
        pool.eco = Math.max(0, pool.eco - (Y - dJ) / mult);
      }
    }
    const eco = Y, prem = J + F;
    const dur = this.flightMinutes(ac, d);
    ac.status = 'flying'; ac.from = from; ac.to = dest; ac.at = null;
    ac.depT = t; ac.arrT = t + dur;
    ac.leg = { eco, prem, y: Y, j: J, f: F, down, d, dur, ferry, routeId: r ? r.id : null, fuelPrice: this.s.fuelPrice * Hubs.fuelMult(from), delay: ac.wxDelay || 0, delayWhy: ac.delayWhy };
    ac.wxDelay = 0; ac.delayWhy = null;
    if (this.s.speed <= 1 && Sound.flightSounds) Sound.play('takeoff', 0.25, 1500);
    this.emit('depart', ac);
  },
  arrive(ac) {
    const m = this.model(ac), L = ac.leg, dest = AP[ac.to];
    const r = this.route(L.routeId);
    const hours = L.dur / 60;
    const load = L.eco + L.prem;
    const b = this.crewBonus(ac);
    const price = r ? r.price : 1;
    let rev = 0;
    const cab = this.s.staff.cabin;
    if (!L.ferry) {
      if (this.mode === 'cargo') rev = (L.eco * this.fare(L.d, 'y') + L.prem * this.fare(L.d, 'j')) * price * (1 + b.earn);
      else rev = ((L.y ?? L.eco) * this.fare(L.d, 'y') + (L.j ?? L.prem) * this.fare(L.d, 'j') + (L.f || 0) * this.fare(L.d, 'f')) * price * (1 + b.earn + cab.lvl * BAL.CABIN_SALES);
    }
    if (!L.ferry) rev *= Hubs.revMult(ac.from) * Hubs.revMult(ac.to);
    const fp = this.s.fuelPrice; this.s.fuelPrice = L.fuelPrice;
    const c = this.legCost(m, L.d, hours, load, dest);
    this.s.fuelPrice = fp;
    const E = BAL.ECON;
    this.book(this.mode === 'cargo' ? 'cargo' : 'bilety', rev * E);
    this.book('paliwo', -c.fuel * E);
    this.book('opłaty lotniskowe', -c.landing * E);
    this.book('obsługa naziemna', -c.handling * E);
    this.book('serwis', -c.maint * E * this.mechFactor().cost);
    let extra = 0;
    if (this.mode === 'pax' && !L.ferry) {
      const cat = (ac.catering ?? 1), catCost = load * BAL.CATERING_COST[cat];
      const wifiCost = ac.wifi ? BAL.WIFI_COST_HOUR * hours : 0;
      if (catCost) this.book('catering', -catCost * E);
      if (wifiCost) this.book('wi-fi', -wifiCost * E);
      extra += catCost + wifiCost;
    }
    if (L.delay > BAL.COMP_DELAY_MIN && !L.ferry && rev > 0) { const comp = load * this.fare(L.d, 'y') * BAL.COMP_RATIO; this.book('odszkodowania', -comp * E); extra += comp; }
    const profit = (rev - c.total - extra) * E;
    // punktualność
    if (!L.ferry) { this.s.stats.timed++; if ((L.delay || 0) <= 15) this.s.stats.onTime++; }
    // zadowolenie
    if (!L.ferry) {
      const lf = load / m.cap;
      const premShare = load ? L.prem / load : 0;
      let score = 52 + m.comfort * 5 + b.service + (ac.condition - 70) * 0.25 - (price - 1) * 60;
      score -= Math.min(25, (L.delay || 0) / 60 * 8);
      if (this.mode === 'pax') {
        score += cab.lvl * BAL.CABIN_SKILL_SAT;
        const cat = ac.catering ?? 1;
        score += cat === 0 ? (hours > 2 ? -5 : 0) : cat === 1 ? 2 : 5;
        score += ac.wifi ? (hours > 3 ? 5 : 2) : (hours > 4 ? -2 : 0);
        if (load) score -= (L.down || 0) / load * 25;
        if (lf > 0.97) score -= 3;
        if (premShare > 0.08 && (m.comfort < 3 || cat < 2)) score -= 12 * premShare; // premium oczekuje komfortu
      }
      if (hours > 6 && m.comfort < 4) score -= 5;
      score += Hubs.satBonus(L.from || ac.from, premShare) + Hubs.satBonus(ac.to, premShare);
      score = U.clamp(score + U.rand(-4, 4), 0, 100);
      this.s.satisfaction = U.clamp(this.s.satisfaction * 0.97 + score * 0.03, 0, 100);
      if (r) r.sat = U.clamp(r.sat * 0.85 + score * 0.15, 0, 100);
      ac.lastScore = score;
    }
    // statystyki
    ac.condition = Math.max(0, ac.condition - (0.35 + 0.25 * hours) * U.rand(0.8, 1.2) * this.mechFactor().wear);
    ac.hours += hours;
    ac.stats.legs++; ac.stats.load += load; ac.stats.rev += rev * E; ac.stats.profit += profit;
    ac.lastLeg = { from: ac.from, to: ac.to, load, cap: this.seatsTotal(ac), rev: rev * E, profit, ferry: L.ferry, delay: L.delay, y: L.y, j: L.j, f: L.f };
    if (r) { r.stats.legs++; r.stats.load += load; r.stats.rev += rev * E; r.stats.profit += profit; }
    for (const id of ac.pilots) { const p = this.pilot(id); if (p) { const rk = this.rank(p).name; p.hours += hours; if (this.rank(p).name !== rk) this.news(`⭐ ${p.name} awansował(a): ${this.rank(p).name}!`, 'good'); } }
    this.s.stats.flights++;
    if (this.mode === 'cargo') this.s.stats.cargo += load; else this.s.stats.pax += load;
    this.s.stats.revenue += rev * E;
    ac.status = 'ground'; ac.at = ac.to; ac.readyT = this.s.t + BAL.TURNAROUND_MIN * Hubs.turnMult(ac.to);
    ac.leg = null;
    if (this.s.speed <= 1 && Sound.flightSounds) {
      Sound.play('landing', 0.2, 1500);
      if (!L.ferry && rev > 0) Sound.play('cash', 0.25, 400);
    }
    this.emit('arrive', ac, profit);
  },

  /* ---------- koniec dnia ---------- */
  endOfDay(dayIdx) {
    const s = this.s;
    // pensje
    let sal = 0; for (const p of s.pilots) sal += this.pilotSalary(p);
    if (sal) this.book('pensje', -sal);
    const staffSal = s.staff.cabin.n * BAL.CABIN_SALARY + s.staff.mech.n * BAL.MECH_SALARY;
    if (staffSal) this.book('pensje', -staffSal);
    // leasing
    let lease = 0; for (const a of s.fleet) if (a.leased) lease += a.leaseDaily;
    if (lease) this.book('leasing', -lease);
    // odsetki
    if (s.loan > 0) this.book('odsetki', -s.loan * BAL.LOAN_RATE_DAILY);
    // historia
    const income = Object.values(s.ledger).filter(v => v > 0).reduce((a, b) => a + b, 0);
    const expense = Object.values(s.ledger).filter(v => v < 0).reduce((a, b) => a + b, 0);
    const op = Object.entries(s.ledger).filter(([k]) => !CAPITAL_CATS.includes(k)).reduce((a, [, v]) => a + v, 0);
    s.history.push({ day: dayIdx + 1, income, expense, profit: income + expense, op, cash: s.cash, sat: s.satisfaction, ledger: { ...s.ledger } });
    if (s.history.length > 120) s.history.shift();
    if (op > s.stats.bestDay) s.stats.bestDay = op;
    s.ledger = {};
    // cena paliwa
    s.fuelPrice = U.clamp(s.fuelPrice * (1 + U.rand(-0.04, 0.04)) + (BAL.FUEL_BASE - s.fuelPrice) * 0.05, 0.5, 1.6);
    // efekty czasowe
    s.effects = s.effects.filter(e => e.until > s.t);
    this.randomEvent();
    Hubs.daily(); AI.daily(); AI.updateReputation(); AI.checkAchievements();
    const day = dayIdx + 1;
    if (day % BAL.DAYS_PER_MONTH === 0) {
      const t2 = s.t + 1; const mi = World.monthIdx(t2);
      const tip = { 5: ' Zaczyna się sezon wakacyjny – lotniska plażowe pękają w szwach!', 11: ' Święta – więcej podróży do miast i w góry.', 0: ' Sezon narciarski w pełni.', 9: ' Po wakacjach ruch turystyczny słabnie.' }[mi] || '';
      this.news(`📅 Nowy miesiąc: ${MONTHS[mi]}.${this.mode === 'cargo' && mi >= 10 ? ' Szczyt przedświąteczny w cargo!' : tip}`, 'info');
    }
    if (day % (BAL.DAYS_PER_MONTH * 12) === 0) AI.yearEnd(World.year(s.t - 10));
    if (s.cash < 0) this.news(`⚠️ Ujemne saldo! Weź kredyt lub sprzedaj samolot.`, 'bad');
    this.emit('day', dayIdx + 1);
    this.emit('change');
  },
  randomEvent() {
    if (typeof Events !== 'undefined') { Events.daily(); return; }
    if (Math.random() > 0.18) return;
    const s = this.s;
    const myAps = new Set(); for (const r of s.routes) { myAps.add(r.from); myAps.add(r.to); }
    const aps = myAps.size ? [...myAps] : s.hubs;
    const ap = AP[U.pick(aps)];
    const ev = U.pick(['boom', 'strike', 'fuel', 'festival', 'fuelDrop', 'award']);
    if (ev === 'boom') { s.effects.push({ kind: 'demand', cc: ap.cc, mult: 1.35, until: s.t + 3 * 1440 }); this.news(`📈 Boom turystyczny: ${COUNTRIES[ap.cc]?.[0] || ap.cc} – popyt +35% przez 3 dni!`, 'good'); }
    if (ev === 'strike') { s.effects.push({ kind: 'strike', cc: ap.cc, until: s.t + 1440 }); this.news(`✊ Strajk kontrolerów lotów: ${COUNTRIES[ap.cc]?.[0] || ap.cc} – brak odlotów przez 1 dzień.`, 'bad'); }
    if (ev === 'fuel') { s.fuelPrice = Math.min(1.6, s.fuelPrice * 1.25); this.news(`⛽ Ceny paliwa skoczyły o 25%!`, 'bad'); }
    if (ev === 'fuelDrop') { s.fuelPrice = Math.max(0.5, s.fuelPrice * 0.82); this.news(`⛽ Ceny paliwa spadły o 18%.`, 'good'); }
    if (ev === 'festival') { s.effects.push({ kind: 'demand', iata: ap.iata, mult: 1.6, until: s.t + 2 * 1440 }); this.news(`🎉 Wielkie wydarzenie w ${ap.city}! Popyt na loty do/z ${ap.iata} +60% przez 2 dni.`, 'good'); }
    if (ev === 'award' && s.satisfaction > 70) { s.satisfaction = Math.min(100, s.satisfaction + 3); s.reputation = Math.min(100, s.reputation + 2); this.news(`🏆 ${s.airline.name} nagrodzona za jakość obsługi! Zadowolenie +3.`, 'good'); }
    Sound.play('notify', 0.4);
  },

  /* ---------- akcje gracza ---------- */
  buyAircraft(modelId, leased = false, free = false) {
    const m = AC[modelId];
    const cost = free ? 0 : leased ? m.price * BAL.LEASE_DEPOSIT : m.price;
    if (!this.spend(leased ? 'leasing' : 'zakupy', cost, m.name)) return null;
    const home = this.s.hubs[0];
    const ac = {
      id: U.uid('ac'), model: modelId, reg: this.nextReg(), leased, leaseDaily: leased ? m.price * BAL.LEASE_DAILY : 0,
      condition: 100, hours: 0, routeId: null, status: 'ground', at: home, readyT: this.s.t,
      pilots: [], autoMaint: true, maintAt: 40, hold: false, pending: [], cabin: this.defaultCabin(m), catering: m.type === 'cargo' ? 0 : 1, wifi: false, stats: { legs: 0, load: 0, rev: 0, profit: 0 }, bought: this.s.t, paid: cost
    };
    this.s.fleet.push(ac);
    this.news(`✈️ Nowy samolot: ${m.name} (${ac.reg})${leased ? ' – leasing' : ''}.`, 'good');
    Sound.play('purchase');
    this.emit('change');
    return ac;
  },
  sellValue(ac) { const m = this.model(ac); return ac.leased ? 0 : m.price * BAL.SELL_RATIO * (0.5 + ac.condition / 200); },
  /* ---- tożsamość linii (okno „Moja linia”) ---- */
  rename(name, code) {
    name = String(name || '').trim().slice(0, 28); code = String(code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3);
    if (name.length < 2 || code.length < 2) { this.toast('Podaj nazwę (min. 2 znaki) i kod (2–3 znaki).', 'bad'); return false; }
    if (name === this.s.airline.name && code === this.s.airline.code) return true;
    if (!this.spend('zakupy', BAL.REBRAND_COST, 'Zmiana nazwy')) return false;
    const old = this.s.airline.name; this.s.airline.name = name; this.s.airline.code = code;
    this.news(`🪧 ${old} zmienia nazwę na ${name} (${code}).`, 'good'); this.emit('change'); return true;
  },
  setPrimary(hex, livery) {
    const cost = BAL.REBRAND_COST + this.s.fleet.length * BAL.REPAINT_COST;
    if (!this.spend('zakupy', cost, 'Zmiana koloru linii')) return false;
    this.s.airline.color = hex; this.s.airline.livery = livery || { pattern: this.s.airline.livery.pattern, colors: [...Colors.sets(hex)[0]] };
    this.news('🎨 Nowy kolor przewodni linii i przemalowana flota.', 'good'); Sound.play('purchase'); this.emit('change'); return true;
  },
  unlockPalette() {
    if (this.s.unlocks.palette) return true;
    if (!this.spend('zakupy', BAL.PALETTE_UNLOCK, 'Pełna paleta kolorów')) return false;
    this.s.unlocks.palette = true; this.toast('🔓 Odblokowano pełną paletę kolorów!', 'good'); Sound.play('levelup'); this.emit('change'); return true;
  },
  /* zmiana kategorii przewozu: samoloty innego typu trzeba sprzedać */
  switchMode(mode) {
    const s = this.s; if (mode === s.airline.mode) return true;
    const wrong = s.fleet.filter(a => this.model(a).type !== mode);
    if (wrong.some(a => a.status === 'flying')) { this.toast('Poczekaj, aż samoloty do sprzedaży wylądują (albo je uziem).', 'bad'); return false; }
    const income = wrong.reduce((t, a) => t + this.sellValue(a), 0);
    if (s.cash + income < BAL.MODE_SWITCH_COST) { this.toast(`Brak środków: zmiana kategorii kosztuje ${U.money(BAL.MODE_SWITCH_COST)}`, 'bad'); return false; }
    for (const a of wrong) this.sellAircraft(a);
    if (!this.spend('zakupy', BAL.MODE_SWITCH_COST, 'Zmiana kategorii')) return false;
    s.airline.mode = mode; s.pools = {};
    for (const r of s.aiRoutes || []) delete r.model;
    this.news(mode === 'cargo' ? '📦 Linia przechodzi na przewozy cargo!' : '🧳 Linia przechodzi na przewozy pasażerskie!', 'good');
    this.emit('change'); return true;
  },
  sellAircraft(ac) {
    if (ac.status === 'flying') { this.toast('Samolot jest w powietrzu – poczekaj aż wyląduje.', 'bad'); return; }
    const v = this.sellValue(ac);
    if (v) this.book('sprzedaż', v);
    for (const id of ac.pilots) { const p = this.pilot(id); if (p) p.aircraftId = null; }
    this.s.fleet = this.s.fleet.filter(a => a !== ac);
    this.news(ac.leased ? `↩️ Zwrócono leasingowany ${ac.reg}.` : `💵 Sprzedano ${ac.reg} za ${U.money(v)}.`, 'info');
    Sound.play('cash'); this.emit('change');
  },
  isHub(iata) { return this.s.hubs.includes(iata); },
  nextPort(ac) { return ac.status === 'flying' ? ac.to : ac.at; },
  serviceCost(ac, atHub) { return this.model(ac).price * BAL.MAINT_COST * (100 - ac.condition) * (atHub ? this.mechFactor().cost * Hubs.mro(this.isHub(this.nextPort(ac)) ? this.nextPort(ac) : this.s.hubs[0]).cost : BAL.AWAY_SERVICE_MULT); },
  /* zlecenie: kind = maint | hold | train ; where = next | hub */
  order(ac, item) {
    ac.pending = ac.pending.filter(x => !(x.kind === item.kind && (item.kind !== 'train' || x.pilotId === item.pilotId)));
    ac.pending.push(item);
    if (ac.status === 'ground') this.processPending(ac);
    else this.toast(item.where === 'hub' ? `${ac.reg}: zaplanowano w hubie.` : `${ac.reg}: zaplanowano po lądowaniu w ${this.nextPort(ac)}.`, 'info');
    this.emit('change');
  },
  cancelOrder(ac, item) { ac.pending = ac.pending.filter(x => x !== item); this.emit('change'); },
  /* wykonuje zlecenia, które mogą być wykonane tutaj; zwraca true jeśli samolot ma zostać na ziemi */
  processPending(ac) {
    if (!ac.pending || !ac.pending.length || ac.status !== 'ground') return false;
    const atHub = this.isHub(ac.at);
    for (const it of [...ac.pending]) {
      if (it.where === 'hub' && !atHub) continue;
      ac.pending = ac.pending.filter(x => x !== it);
      if (it.kind === 'hold') { ac.hold = true; this.news(`⛔ ${ac.reg} uziemiony w ${ac.at}.`, 'info'); }
      if (it.kind === 'train') { const p = this.pilot(it.pilotId); if (p && p.aircraftId === ac.id) this.startTraining(p, it.skill, atHub); }
      if (it.kind === 'maint') { this.service(ac, !!it.auto); if (ac.status === 'maint') { this.emit('change'); return true; } }
      if (it.kind === 'cabin') { this.applyCabin(ac, it.cabin, it.wifi, atHub); if (ac.status === 'maint') { this.emit('change'); return true; } }
    }
    this.emit('change');
    return ac.hold || ac.status !== 'ground';
  },
  ferryToHub(ac) {
    const m = this.model(ac);
    const h = this.s.hubs.map(h => ({ h, d: this.dist(ac.at, h) })).filter(x => x.d <= m.range).sort((a, b) => a.d - b.d)[0];
    if (!h) { ac.pending = ac.pending.filter(x => x.where !== 'hub'); this.news(`⚠️ ${ac.reg}: żaden hub nie jest w zasięgu – zlecenie anulowane.`, 'bad'); return; }
    if (this.whyGrounded(ac) && !['Brak trasy'].includes(this.whyGrounded(ac))) return;
    this.depart(ac, null, h.h, true);
  },
  service(ac, auto = false) {
    if (ac.status === 'flying' || ac.status === 'maint' || ac.status === 'broken') return;
    const m = this.model(ac);
    const atHub = this.isHub(ac.at);
    const cost = this.serviceCost(ac, atHub);
    if (!this.spend('serwis', cost, 'Serwis')) return;
    ac.status = 'maint'; ac.maintKind = 'service'; ac.readyT = this.s.t + (6 * 60 + (100 - ac.condition) * 6) * this.mechFactor().time * (atHub ? Hubs.mro(ac.at).time : 1);
    if (!atHub) ac.readyT += 4 * 60;
    if (!auto) this.toast(`${ac.reg} w serwisie w ${ac.at} (${U.money(cost)}${atHub ? '' : ', poza hubem'})`, 'info');
    else this.news(`🔧 Automatyczny serwis ${ac.reg} w ${ac.at} (${U.money(cost)}).`, 'info');
    this.emit('change');
  },
  /* ---------- kabina: przebudowa ---------- */
  cabinChangeCost(ac, cab, wifi, atHub) {
    const changed = Math.abs(cab.j - ac.cabin.j) + Math.abs(cab.f - ac.cabin.f);
    let c = changed * BAL.CABIN_SEAT_COST;
    if (wifi && !ac.wifi) c += BAL.WIFI_INSTALL_BASE + this.seatsTotal(ac) * BAL.WIFI_INSTALL_SEAT;
    return c * (atHub ? 1 : BAL.AWAY_SERVICE_MULT);
  },
  applyCabin(ac, cab, wifi, atHub) {
    const cost = this.cabinChangeCost(ac, cab, wifi, atHub);
    if (!this.spend('zakupy', cost, 'Przebudowa kabiny')) return;
    const big = Math.abs(cab.j - ac.cabin.j) + Math.abs(cab.f - ac.cabin.f) > 0 || (wifi && !ac.wifi);
    ac.cabin = { j: cab.j, f: cab.f }; ac.wifi = wifi;
    if (big) { ac.status = 'maint'; ac.maintKind = 'cabin'; ac.readyT = this.s.t + BAL.CABIN_REFIT_HOURS * 60 * (atHub ? 1 : 1.5); }
    this.news(`💺 ${ac.reg}: nowa kabina ${ac.cabin.f ? ac.cabin.f + 'F / ' : ''}${ac.cabin.j}J / ${this.cabinSeats(ac).y}Y${ac.wifi ? ' + Wi‑Fi' : ''} (${U.money(cost)}).`, 'info');
    this.emit('change');
  },
  /* ---------- załoga kabinowa i mechanicy ---------- */
  cabinNeed(ac) { return this.model(ac).type === 'cargo' ? 0 : Math.ceil(this.seatsTotal(ac) / 50); },
  cabinRequired() { return this.s.fleet.reduce((a, ac) => a + this.cabinNeed(ac), 0); },
  mechRequired() { return this.s.fleet.reduce((a, ac) => a + (['wide', 'jumbo'].includes(this.model(ac).shape) ? 2 : 1), 0); },
  _cabinOK: new Set(),
  updateCoverage() {
    let left = this.s.staff.cabin.n; const ok = new Set();
    for (const ac of this.s.fleet) { const need = this.cabinNeed(ac); if (need <= left) { left -= need; ok.add(ac.id); } }
    this._cabinOK = ok;
  },
  mechFactor() {
    const st = this.s.staff.mech, req = Math.max(1, this.mechRequired());
    const c = Math.min(1.25, st.n / req), lvl = st.lvl;
    return { cover: st.n / req, wear: 1.35 - 0.35 * Math.min(c, 1) - 0.04 * lvl, time: (c >= 1 ? 1 : 1 + (1 - c) * 0.8) * (1 - 0.05 * lvl), cost: 1 - 0.04 * lvl, breakdown: (c < 0.5 ? 1.8 : 1) * (1 - 0.1 * lvl) };
  },
  hireStaff(kind, n, free = false) {
    if (n <= 0) return;
    const cost = n * (kind === 'cabin' ? BAL.CABIN_HIRE : BAL.MECH_HIRE);
    if (!free && !this.spend('pensje', cost, 'Zatrudnienie')) return;
    this.s.staff[kind].n += n;
    Sound.play('purchase', 0.5); this.emit('change');
  },
  fireStaff(kind, n) { const st = this.s.staff[kind]; st.n = Math.max(0, st.n - n); this.emit('change'); },
  staffTrainCost(kind) { const st = this.s.staff[kind]; return Math.max(1, st.n) * (kind === 'cabin' ? BAL.CABIN_TRAIN : BAL.MECH_TRAIN) * Math.pow(st.lvl + 1, 1.4); },
  trainStaff(kind) {
    const st = this.s.staff[kind];
    if (st.training || st.lvl >= BAL.SKILL_MAX || !st.n) return;
    if (!this.spend('szkolenia', this.staffTrainCost(kind), 'Szkolenie zespołu')) return;
    st.training = { until: this.s.t + (st.lvl + 1) * 24 * 60 };
    this.news(`🎓 ${kind === 'cabin' ? 'Załoga kabinowa' : 'Mechanicy'} rozpoczynają szkolenie na poziom ${st.lvl + 1}.`, 'info');
    this.emit('change');
  },
  updateStaffTraining() {
    for (const kind of ['cabin', 'mech']) {
      const st = this.s.staff[kind];
      if (st.training && this.s.t >= st.training.until) { st.lvl++; st.training = null; this.news(`🎓 ${kind === 'cabin' ? 'Załoga kabinowa' : 'Mechanicy'}: szkolenie ukończone – poziom ${st.lvl}!`, 'good'); Sound.play('levelup', 0.6); this.emit('change'); }
    }
  },
  hirePilot(free = false) {
    if (!free && !this.spend('pensje', BAL.PILOT_HIRE, 'Zatrudnienie pilota')) return null;
    const p = { id: U.uid('pl'), name: U.pick(FIRST) + ' ' + U.pick(LAST), skills: { earn: 0, speed: 0, service: 0 }, hours: 0, training: null, aircraftId: null, hired: this.s.t, avatar: U.randInt(0, 5) };
    this.s.pilots.push(p);
    Sound.play('purchase', 0.6);
    this.emit('change');
    return p;
  },
  firePilot(p) {
    if (p.aircraftId) this.unassignPilot(p);
    this.s.pilots = this.s.pilots.filter(x => x !== p);
    this.emit('change');
  },
  trainCost(p, skill) { return BAL.TRAIN_BASE * Math.pow(p.skills[skill] + 1, BAL.TRAIN_EXP); },
  /* gdzie jest pilot: lotnisko lub null (w powietrzu) */
  pilotPlace(p) {
    const ac = this.aircraft(p.aircraftId);
    if (!ac) return this.s.hubs[0];
    return ac.status === 'flying' ? null : ac.at;
  },
  train(p, skill, where = 'next') {
    if (p.training) return;
    if (p.skills[skill] >= BAL.SKILL_MAX) { this.toast('Maksymalny poziom!', 'bad'); return; }
    const ac = this.aircraft(p.aircraftId);
    if (!ac) { this.startTraining(p, skill, true); return; }
    this.order(ac, { kind: 'train', pilotId: p.id, skill, where });
  },
  startTraining(p, skill, atHub) {
    const c = this.trainCost(p, skill) * (atHub ? 1 : BAL.AWAY_TRAIN_MULT);
    if (!this.spend('szkolenia', c, 'Szkolenie')) return;
    p.training = { skill, until: this.s.t + (p.skills[skill] + 1) * BAL.TRAIN_HOURS_PER_LVL * 60 };
    this.news(`🎓 ${p.name} rozpoczyna szkolenie: ${SKILL_NAMES[skill]} (${U.money(c)}${atHub ? '' : ', poza hubem'}).`, 'info');
    this.emit('change');
  },
  assignPilot(p, ac) {
    if (p.aircraftId) this.unassignPilot(p);
    const m = this.model(ac);
    if (ac.pilots.length >= m.crew + 1) { this.toast(`${ac.reg} ma już pełną załogę (+1 rezerwowy).`, 'bad'); return; }
    ac.pilots.push(p.id); p.aircraftId = ac.id; this.emit('change');
  },
  unassignPilot(p) {
    const ac = this.aircraft(p.aircraftId);
    if (ac) ac.pilots = ac.pilots.filter(id => id !== p.id);
    p.aircraftId = null; this.emit('change');
  },
  autoAssign() {
    let n = 0;
    for (const ac of this.s.fleet) {
      const m = this.model(ac);
      while (ac.pilots.length < m.crew) {
        const free = this.s.pilots.find(p => !p.aircraftId);
        if (!free) break;
        ac.pilots.push(free.id); free.aircraftId = ac.id; n++;
      }
    }
    this.toast(n ? `Przydzielono ${n} pilotów.` : 'Brak wolnych pilotów do przydzielenia.', n ? 'good' : 'bad');
    this.emit('change');
  },
  hubCost(iata) { const a = AP[iata]; return BAL.HUB_COST_PER_SIZE * a.size * (a.premium ? 1.6 : 1); },
  openHub(iata) {
    if (this.s.hubs.includes(iata)) return;
    if (!this.spend('zakupy', this.hubCost(iata), 'Nowa baza')) return;
    this.s.hubs.push(iata); Hubs.ensure(iata);
    this.news(`🏢 Otwarto nową bazę: ${AP[iata].city} (${iata})!`, 'good');
    Sound.play('purchase'); this.emit('change');
  },
  routeCost(to) { return BAL.ROUTE_OPEN_PER_SIZE * AP[to].size * (AP[to].premium ? 1.5 : 1); },
  createRoute(from, to) {
    if (from === to) return null;
    if (!this.s.hubs.includes(from)) { this.toast('Trasa musi zaczynać się w Twojej bazie (hubie).', 'bad'); return null; }
    const ex = this.s.routes.find(r => (r.from === from && r.to === to) || (r.from === to && r.to === from));
    if (ex) { this.toast('Ta trasa już istnieje.', 'bad'); return ex; }
    if (!this.spend('opłaty lotniskowe', this.routeCost(to), 'Otwarcie trasy')) return null;
    const r = { id: U.uid('rt'), from, to, dist: this.dist(from, to), price: 1, sat: this.s.satisfaction, created: this.s.t, stats: { legs: 0, load: 0, rev: 0, profit: 0 } };
    this.s.routes.push(r);
    this.news(`🛫 Nowa trasa: ${from} ⇄ ${to} (${U.num(r.dist)} km).`, 'good');
    Sound.play('purchase', 0.7); this.emit('change');
    return r;
  },
  deleteRoute(r) {
    for (const ac of this.s.fleet) if (ac.routeId === r.id) ac.routeId = null;
    this.s.routes = this.s.routes.filter(x => x !== r);
    this.emit('change');
  },
  assignRoute(ac, r) {
    if (!r) { ac.routeId = null; this.emit('change'); return true; }
    const m = this.model(ac);
    if (r.dist > m.range) { this.toast(`Za daleko! ${m.name} ma zasięg ${U.num(m.range)} km.`, 'bad'); Sound.play('error'); return false; }
    ac.routeId = r.id; this.emit('change'); return true;
  },
  maxLoan() {
    const fleetVal = this.s.fleet.reduce((a, ac) => a + this.sellValue(ac), 0);
    return Math.round((10e6 + fleetVal * 0.5) / 1e6) * 1e6;
  },
  takeLoan(amount) {
    amount = Math.min(amount, this.maxLoan() - this.s.loan);
    if (amount <= 0) { this.toast('Bank odmówił – limit kredytu wykorzystany.', 'bad'); return; }
    this.s.loan += amount; this.book('kredyt', amount);
    this.toast(`Kredyt ${U.money(amount)} przyznany.`, 'good'); Sound.play('cash'); this.emit('change');
  },
  repayLoan(amount) {
    amount = Math.min(amount, this.s.loan, this.s.cash);
    if (amount <= 0) return;
    this.s.loan -= amount; this.book('kredyt', -amount); this.emit('change');
  },
  fleetValue() { return this.s.fleet.reduce((a, ac) => a + this.sellValue(ac), 0); },
  netWorth() { return this.s.cash + this.fleetValue() - this.s.loan; },
  /* pozycja samolotu na mapie: [lat, lon, heading] */
  position(ac) {
    if (ac.status !== 'flying') { const a = AP[ac.at]; return a ? [a.lat, a.lon, 0] : null; }
    const A = AP[ac.from], B = AP[ac.to];
    const f = U.clamp((this.s.t - ac.depT) / (ac.arrT - ac.depT), 0, 1);
    const p = U.gcPoint(A.lat, A.lon, B.lat, B.lon, f);
    const q = U.gcPoint(A.lat, A.lon, B.lat, B.lon, Math.min(1, f + 0.01));
    let dlon = q[1] - p[1]; if (dlon > 180) dlon -= 360; if (dlon < -180) dlon += 360;
    return [p[0], p[1], Math.atan2(-(q[0] - p[0]), dlon), f];
  }
};

/* ---------- migracje zapisów (na przyszłe aktualizacje) ---------- */
const Migrate = {
  CURRENT: 5,
  run(s) {
    if (!s.version) s.version = 1;
    if (s.version < 2) { for (const a of s.fleet) { a.hold = !!a.hold; a.pending = a.pending || []; } s.tutorial = s.tutorial || { done: true }; s.version = 2; }
    if (s.version < 3) {
      s.airline.livery = s.airline.livery || { pattern: 'classic', colors: [s.airline.color || '#1565c0', s.airline.accent || '#90caf9', '#ffffff'] };
      s.reputation = s.reputation ?? BAL.START_REPUTATION; s.weather = []; s.achievements = {}; s.awards = []; s.awardLog = [];
      s.stats.timed = s.stats.timed || 0; s.stats.onTime = s.stats.onTime || 0;
      for (const k in s.pools) { const p = s.pools[k]; if (p.prem !== undefined) { p.bus = p.prem; p.first = 0; delete p.prem; } }
      for (const a of s.fleet) { const m = AC[a.model]; a.cabin = a.cabin || (m.type === 'cargo' ? { j: 0, f: 0 } : Game.defaultCabin(m)); a.catering = a.catering ?? (m.type === 'cargo' ? 0 : 1); a.wifi = !!a.wifi; }
      Game.s = s;
      s.staff = s.staff || { cabin: { n: Game.cabinRequired(), lvl: 0, training: null }, mech: { n: Game.mechRequired(), lvl: 0, training: null } };
      if (!s.ai || !s.ai.length) AI.init();
      s.version = 3;
    }
    if (s.version < 4) { Game.s = s; s.hubData = s.hubData || {}; for (const h of s.hubs) Hubs.ensure(h); s.version = 4; }
    if (s.version < 5) { s.unlocks = s.unlocks || { palette: true }; s.airline.color = s.airline.color || s.airline.livery.colors[0]; s.version = 5; }   // starsze zapisy zachowują pełną paletę
    if (s.speed > BAL.SPEEDS[BAL.SPEEDS.length - 1]) s.speed = BAL.SPEEDS[BAL.SPEEDS.length - 1];
    s.effects = s.effects || []; s.news = s.news || []; s.history = s.history || [];
    return s;
  }
};
