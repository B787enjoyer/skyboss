/* ===== Konkurencja AI, reputacja, ranking, osiągnięcia i nagrody ===== */
const AI_NAMES = [
  ['Aurora Air', 'AU', '#00897b'], ['Meridian Airways', 'MR', '#8e24aa'], ['Skyline Express', 'SX', '#f4511e'],
  ['Polar Wings', 'PW', '#3949ab'], ['Sunbird Airlines', 'SB', '#fbc02d'], ['Atlas Global', 'AG', '#6d4c41'],
  ['Zephyr Jet', 'ZJ', '#43a047'], ['Orion Airlines', 'OR', '#d81b60'], ['Vistula Air', 'VA', '#039be5'], ['Pacifica', 'PC', '#00acc1']
];
const AI = {
  ai(id) { return Game.s.ai.find(a => a.id === id); },
  key(a, b) { return a < b ? a + '-' + b : b + '-' + a; },
  /* ---------- start świata konkurencji ---------- */
  init() {
    const s = Game.s, home = AP[s.airline.home];
    const bigs = AP_LIST.filter(a => a.size >= 4 && a.iata !== home.iata);
    // jedna linia blisko gracza, reszta po świecie w różnych regionach
    const near = bigs.filter(a => Game.dist(a.iata, home.iata) < 1500).sort((x, y) => y.size - x.size);
    const used = new Set();
    const hubs = [];
    if (near.length) hubs.push(near[0].iata);
    const regions = {};
    for (const a of bigs) { const r = COUNTRIES[a.cc]?.[1] || '?'; (regions[r] = regions[r] || []).push(a); }
    const rkeys = Object.keys(regions).sort(() => Math.random() - 0.5);
    for (const r of rkeys) { const c = regions[r].filter(a => !hubs.includes(a.iata) && a.size === 5); const pick = c.length ? U.pick(c) : U.pick(regions[r]); if (!hubs.includes(pick.iata)) hubs.push(pick.iata); if (hubs.length >= 7) break; }
    const names = [...AI_NAMES].sort(() => Math.random() - 0.5);
    s.ai = hubs.map((h, i) => ({ id: 'ai' + i, name: names[i][0], code: names[i][1], color: names[i][2], hub: h, rep: U.randInt(45, 72), sat: U.randInt(55, 78), otp: U.randInt(72, 90), fleet: U.randInt(8, 30), aggr: U.rand(0.3, 1), price: U.rand(0.88, 1.08) }));
    s.aiRoutes = [];
    for (const a of s.ai) for (let i = 0; i < U.randInt(6, 11); i++) this.addAiRoute(a, null, true);
  },
  addAiRoute(a, target, silent) {
    const s = Game.s;
    let other = target;
    if (!other) {
      const cands = AP_LIST.filter(x => x.iata !== a.hub && x.size >= 2 && Game.dist(a.hub, x.iata) < 9000 && Game.dist(a.hub, x.iata) > 250);
      if (!cands.length) return;
      cands.sort(() => Math.random() - 0.5); cands.sort((x, y) => y.size - x.size + U.rand(-1.5, 1.5));
      other = cands[0].iata;
    }
    const [x, y] = target ? target : [a.hub, other];
    const k = this.key(x, y);
    if (s.aiRoutes.some(r => r.ai === a.id && r.k === k)) return;
    const dem = Game.dailyDemand(x, y).total;
    const r = { ai: a.id, k, a: x, b: y, cap: Math.max(20, dem * U.rand(0.25, 0.6)), price: U.clamp(a.price * U.rand(0.92, 1.05), 0.7, 1.3), since: s.t, weak: 0 };
    s.aiRoutes.push(r);
    if (!silent) {
      const mine = s.routes.find(m => this.key(m.from, m.to) === k);
      Game.news(mine ? `⚔️ ${a.name} wchodzi na Twoją trasę ${x}–${y}! Spodziewaj się walki cenowej.` : `🛫 ${a.name} otwiera trasę ${x}–${y}.`, mine ? 'bad' : 'info');
    }
    return r;
  },
  /* ---------- samoloty AI na mapie (pozycje liczone z czasu – nic nie trafia do zapisu) ---------- */
  hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; },
  routeModel(r) {
    if (r.model && AC[r.model]) return AC[r.model];
    const d = Game.dist(r.a, r.b), cargo = Game.mode === 'cargo', h = this.hash(r.k + r.ai);
    const pool = cargo ? (d < 900 ? ['atr72f', 'c408'] : d < 4000 ? ['b738f', 'a321f'] : d < 9000 ? ['b763f', 'a332f', 'b77f'] : ['b77f', 'b748f', 'a35f'])
      : (d < 700 ? ['atr72', 'q400', 'e175'] : d < 2500 ? ['a20n', 'b38m', 'a223', 'e195e2'] : d < 5000 ? ['a21n', 'b38m', 'a21xlr'] : d < 9000 ? ['b788', 'b789', 'a359'] : ['b77w', 'a359', 'b78x', 'a388']);
    r.model = pool[Math.floor(h * pool.length)];
    return AC[r.model];
  },
  flights() {
    const s = Game.s, out = [];
    for (const r of s.aiRoutes) {
      const m = this.routeModel(r), a = this.ai(r.ai); if (!a) continue;
      const d = Game.dist(r.a, r.b), leg = d / m.speed * 60 + BAL.TAXI_MIN, cyc = 2 * (leg + BAL.TURNAROUND_MIN + 20);
      const n = U.clamp(Math.round(r.cap / (m.cap * (1440 / cyc))), 1, 3);
      for (let i = 0; i < n; i++) {
        const ph = ((s.t + (this.hash(r.k + r.ai + i) + i / n) * cyc) % cyc + cyc) % cyc;
        let from, to, f;
        if (ph < leg) { from = r.a; to = r.b; f = ph / leg; }
        else if (ph >= cyc / 2 && ph < cyc / 2 + leg) { from = r.b; to = r.a; f = (ph - cyc / 2) / leg; }
        else continue;
        const A = AP[from], B = AP[to];
        const p = U.gcPoint(A.lat, A.lon, B.lat, B.lon, f), q = U.gcPoint(A.lat, A.lon, B.lat, B.lon, Math.min(1, f + 0.01));
        let dl = q[1] - p[1]; if (dl > 180) dl -= 360; if (dl < -180) dl += 360;
        out.push({ ai: a, model: m, from, to, lat: p[0], lon: p[1], rot: Math.atan2(-(q[0] - p[0]), dl), f, id: r.k + r.ai + i, reg: a.code + '-' + Math.floor(this.hash(r.k + i) * 900 + 100) });
      }
    }
    return out;
  },
  competitors(from, to) { const k = this.key(from, to); return Game.s.aiRoutes.filter(r => r.k === k); },
  /* dzienna oferta miejsc gracza na trasie (w jedną stronę) */
  myCap(route) {
    let cap = 0;
    for (const ac of Game.s.fleet) if (ac.routeId === route.id) {
      const cycle = Game.flightMinutes(ac, route.dist) + BAL.TURNAROUND_MIN;
      cap += (1440 / cycle / 2) * Game.seatsTotal(ac);
    }
    return cap;
  },
  /* udział gracza w rynku trasy 0..1 */
  share(route, capOverride) {
    const comp = this.competitors(route.from, route.to);
    if (!comp.length) return 1;
    const q = r => Math.pow(r.price, -1.8) * Math.sqrt(Math.max(10, r.cap) / 100);
    const cap = capOverride ?? this.myCap(route);
    const mine = (0.4 + (0.5 * Game.s.reputation + 0.5 * route.sat) / 100) * Math.pow(route.price, -1.8) * Math.sqrt(Math.max(10, cap) / 100);
    let other = 0; for (const r of comp) other += (0.4 + this.ai(r.ai).rep / 100) * q(r);
    return mine / (mine + other);
  },
  /* ---------- dzienna tura AI ---------- */
  daily() {
    const s = Game.s;
    for (const a of s.ai) {
      a.rep = U.clamp(a.rep + U.rand(-1.2, 1.4), 30, 92);
      a.sat = U.clamp(a.sat + U.rand(-1.5, 1.5), 40, 95);
      a.otp = U.clamp(a.otp + U.rand(-1.5, 1.5), 60, 97);
      if (Math.random() < 0.05) a.fleet++;
      // ekspansja
      if (Math.random() < 0.12) this.addAiRoute(a);
      // atak na dochodową trasę gracza
      if (World.day() > BAL.AI_GRACE_DAYS && Math.random() < BAL.AI_ATTACK * a.aggr && s.routes.length) {
        const best = [...s.routes].filter(r => r.stats.legs > 5).sort((x, y) => y.stats.profit / (y.stats.legs || 1) - x.stats.profit / (x.stats.legs || 1))[0];
        if (best && !this.competitors(best.from, best.to).some(r => r.ai === a.id) && this.competitors(best.from, best.to).length < 2 && best.stats.profit / best.stats.legs > 20000) this.addAiRoute(a, [best.from, best.to]);
      }
    }
    // wojny cenowe i wycofania
    for (const r of [...s.aiRoutes]) {
      const mine = s.routes.find(m => this.key(m.from, m.to) === r.k);
      if (mine) {
        const sh = this.share(mine);
        if (mine.price < r.price - 0.02 || sh > 0.6) r.price = Math.max(0.7, r.price * 0.97);
        else if (sh < 0.3) r.price = Math.min(1.3, r.price * 1.015);
        r.weak = sh > 0.75 ? r.weak + 1 : 0;
        if (r.weak > 6 && Math.random() < 0.3) { s.aiRoutes = s.aiRoutes.filter(x => x !== r); Game.news(`🏳️ ${this.ai(r.ai).name} wycofuje się z trasy ${r.a}–${r.b}. Wygrałeś!`, 'good'); }
      } else if (Math.random() < 0.01) s.aiRoutes = s.aiRoutes.filter(x => x !== r);
    }
  },

  /* ---------- reputacja i ranking ---------- */
  otp() { const st = Game.s.stats; return st.timed ? st.onTime / st.timed * 100 : 90; },
  updateReputation() {
    const s = Game.s, net = new Set(); for (const r of s.routes) { net.add(r.from); net.add(r.to); }
    const target = 0.45 * s.satisfaction + 0.25 * this.otp() + 0.15 * Math.min(100, s.fleet.length * 5) + 0.15 * Math.min(100, net.size * 4);
    s.reputation = U.clamp(s.reputation + (target - s.reputation) * 0.06, 0, 100);
  },
  ranking() {
    const s = Game.s;
    const me = { me: true, name: s.airline.name, color: s.airline.livery.colors[0], rep: s.reputation, sat: s.satisfaction, otp: this.otp(), fleet: s.fleet.length, routes: s.routes.length };
    const list = [me, ...s.ai.map(a => ({ name: a.name, color: a.color, rep: a.rep, sat: a.sat, otp: a.otp, fleet: a.fleet, routes: s.aiRoutes.filter(r => r.ai === a.id).length }))];
    return list.sort((a, b) => b.rep - a.rep);
  },
  /* ---------- nagrody roczne ---------- */
  yearEnd(year) {
    const s = Game.s, list = this.ranking();
    const cats = [
      { id: 'roku', name: '🏆 Linia Roku', key: 'rep', prize: 5e6 },
      { id: 'obsluga', name: '😊 Najlepsza obsługa', key: 'sat', prize: 2e6 },
      { id: 'punktualnosc', name: '⏱️ Najpunktualniejsza linia', key: 'otp', prize: 2e6 }
    ];
    const res = [];
    for (const c of cats) {
      const w = [...list].sort((a, b) => b[c.key] - a[c.key])[0];
      res.push({ cat: c.name, winner: w.name, me: !!w.me });
      if (w.me) { Game.book('nagrody', c.prize); s.reputation = Math.min(100, s.reputation + 4); s.awards.push({ year, cat: c.name }); }
    }
    s.awardLog.push({ year, res });
    const won = res.filter(r => r.me).length;
    Game.news(won ? `🏆 Gala lotnictwa ${year}: zdobywasz ${won} nagrod${won === 1 ? 'ę' : 'y'}!` : `🏆 Gala lotnictwa ${year}: tym razem bez nagród. Linią Roku została ${res[0].winner}.`, won ? 'good' : 'info');
    Game.emit('awards', year, res);
    if (won) Sound.play('levelup');
  },

  /* ---------- osiągnięcia ---------- */
  ACH: [
    { id: 'first', name: 'Pierwszy lot', desc: 'Wykonaj pierwszy lot', prize: 2e5, ok: s => s.stats.flights >= 1 },
    { id: 'f100', name: 'Rozkład w ruchu', desc: '100 lotów', prize: 1e6, ok: s => s.stats.flights >= 100 },
    { id: 'f1000', name: 'Tysiąc startów', desc: '1000 lotów', prize: 5e6, ok: s => s.stats.flights >= 1000 },
    { id: 'pax10k', name: 'Popularna linia', desc: '10 000 pasażerów / 1 000 t', prize: 1e6, ok: s => s.stats.pax >= 1e4 || s.stats.cargo >= 1e3 },
    { id: 'pax1m', name: 'Milion na pokładzie', desc: '1 mln pasażerów / 100 000 t', prize: 2e7, ok: s => s.stats.pax >= 1e6 || s.stats.cargo >= 1e5 },
    { id: 'fleet5', name: 'Mała flota', desc: '5 samolotów', prize: 2e6, ok: s => s.fleet.length >= 5 },
    { id: 'fleet20', name: 'Poważny przewoźnik', desc: '20 samolotów', prize: 1e7, ok: s => s.fleet.length >= 20 },
    { id: 'wide', name: 'Szeroki kadłub', desc: 'Kup samolot szerokokadłubowy', prize: 5e6, ok: s => s.fleet.some(a => ['wide', 'jumbo'].includes(AC[a.model].shape)) },
    { id: 'queen', name: 'Królowa przestworzy', desc: 'Miej A380 albo 747-8F', prize: 1e7, ok: s => s.fleet.some(a => ['a388', 'b748f'].includes(a.model)) },
    { id: 'dream', name: 'Marzyciel', desc: 'Miej wszystkie trzy Dreamlinery', prize: 1.5e7, ok: s => ['b788', 'b789', 'b78x'].every(id => s.fleet.some(a => a.model === id)) },
    { id: 'hubs3', name: 'Sieć hubów', desc: '3 bazy', prize: 3e6, ok: s => s.hubs.length >= 3 },
    { id: 'routes10', name: 'Siatka połączeń', desc: '10 tras', prize: 3e6, ok: s => s.routes.length >= 10 },
    { id: 'cont4', name: 'Globalny gracz', desc: 'Lataj na 4 kontynenty', prize: 8e6, ok: s => { const r = new Set(); for (const x of s.routes) for (const i of [x.from, x.to]) r.add(COUNTRIES[AP[i].cc]?.[1]); return r.size >= 4; } },
    { id: 'sat85', name: 'Zachwyceni klienci', desc: 'Zadowolenie 85%+', prize: 3e6, ok: s => s.satisfaction >= 85 },
    { id: 'otp90', name: 'Jak w zegarku', desc: 'Punktualność 90%+ (min. 200 lotów)', prize: 3e6, ok: s => s.stats.timed >= 200 && s.stats.onTime / s.stats.timed >= 0.9 },
    { id: 'rep80', name: 'Marka premium', desc: 'Reputacja 80+', prize: 5e6, ok: s => s.reputation >= 80 },
    { id: 'top1', name: 'Numer jeden', desc: 'Pierwsze miejsce w rankingu', prize: 1e7, ok: s => AI.ranking()[0].me },
    { id: 'cash100m', name: 'Gruby portfel', desc: '100 mln $ gotówki', prize: 0, ok: s => s.cash >= 1e8 },
    { id: 'cash1b', name: 'Miliarder', desc: '1 mld $ gotówki', prize: 0, ok: s => s.cash >= 1e9 },
    { id: 'ace', name: 'As przestworzy', desc: 'Pilot z umiejętnością na poziomie 5', prize: 1e6, ok: s => s.pilots.some(p => Object.values(p.skills).some(v => v >= 5)) },
    { id: 'award', name: 'Zwycięzca gali', desc: 'Zdobądź nagrodę roczną', prize: 0, ok: s => s.awards.length > 0 }
  ],
  checkAchievements() {
    const s = Game.s;
    for (const a of this.ACH) {
      if (s.achievements[a.id]) continue;
      let ok = false; try { ok = a.ok(s); } catch (e) { }
      if (!ok) continue;
      s.achievements[a.id] = World.day();
      if (a.prize) Game.book('nagrody', a.prize);
      Game.news(`🏅 Osiągnięcie: ${a.name}!${a.prize ? ' Nagroda ' + U.money(a.prize) : ''}`, 'good');
      Game.toast(`🏅 ${a.name}`, 'good'); Sound.play('levelup', 0.6);
    }
  }
};
