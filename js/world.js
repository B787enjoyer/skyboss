/* ===== Świat: kalendarz, sezony, pogoda ===== */
const MONTHS = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];
const MONTH_ICON = ['❄️', '❄️', '🌱', '🌷', '🌸', '☀️', '🏖️', '🏖️', '🍂', '🍁', '🌧️', '🎄'];
/* typy lotnisk dla sezonowości */
const AP_TYPE = {};
for (const i of 'PMI AGP ALC IBZ TFS LPA FAO HER RHO JMK JTR AYT HRG SSH DJE CUN PUJ HKT DPS MLE MRU ZNZ SPU DBV MLA LCA CTA NAP VAR NAN CNS HNL MCO MIA NCE HAV RAK TUN SKG BRS'.split(' ')) AP_TYPE[i] = 'beach';
for (const i of 'SZG GVA ASE ZQN TOS RVN CTS YYC SLC DEN ALA TBS'.split(' ')) AP_TYPE[i] = 'ski';
const AP_TYPE_NAME = { beach: '🏖️ wakacyjne (szczyt latem)', ski: '⛷️ zimowe (szczyt zimą)', city: '🏙️ miejskie (szczyt w święta)' };

const World = {
  day(t = Game.s.t) { return Math.floor(t / 1440) + 1; },
  monthIdx(t = Game.s.t) { return Math.floor((this.day(t) - 1) / BAL.DAYS_PER_MONTH) % 12; },
  year(t = Game.s.t) { return Math.floor((this.day(t) - 1) / (BAL.DAYS_PER_MONTH * 12)) + 1; },
  dateLabel(t = Game.s.t) { const m = this.monthIdx(t); return `${MONTH_ICON[m]} ${MONTHS[m]}, rok ${this.year(t)}`; },
  apType(iata) { return AP_TYPE[iata] || 'city'; },
  /* mnożnik sezonowy popytu na lotnisku */
  seasonMult(iata, t = Game.s.t) {
    let m = this.monthIdx(t);
    const a = AP[iata];
    if (a.lat < 0) m = (m + 6) % 12;             // półkula południowa – pory roku odwrócone
    if (Game.mode === 'cargo') return [0.85, 0.9, 1, 1, 1, 1, 0.95, 0.95, 1.05, 1.1, 1.25, 1.3][this.monthIdx(t)];
    const type = this.apType(iata);
    if (type === 'beach') return [0.7, 0.7, 0.85, 1, 1.15, 1.4, 1.6, 1.6, 1.25, 0.95, 0.75, 0.85][m];
    if (type === 'ski') return [1.6, 1.6, 1.4, 1, 0.7, 0.6, 0.65, 0.65, 0.7, 0.8, 1.1, 1.5][m];
    return [0.9, 0.92, 1, 1.02, 1.03, 1.05, 1.08, 1.08, 1.05, 1, 0.98, 1.15][m];
  },
  routeSeason(a, b) { return (this.seasonMult(a) + this.seasonMult(b)) / 2; },

  /* ---------- pogoda ---------- */
  WX: { storm: { icon: '⛈️', name: 'Burza' }, fog: { icon: '🌫️', name: 'Mgła' }, snow: { icon: '❄️', name: 'Śnieżyca' }, wind: { icon: '💨', name: 'Silny wiatr' }, fire: { icon: '🔥', name: 'Pożary i dym' }, ash: { icon: '🌋', name: 'Pył wulkaniczny' }, hurricane: { icon: '🌀', name: 'Huragan' }, quake: { icon: '🏚️', name: 'Po trzęsieniu ziemi' }, flood: { icon: '🌊', name: 'Powódź' }, heat: { icon: '🥵', name: 'Upał' } },
  weatherAt(iata) { return Game.s.weather.find(w => w.iata === iata && w.until > Game.s.t); },
  tickWeather() {
    const s = Game.s;
    s.weather = s.weather.filter(w => w.until > s.t);
    // co godzinę gry kilka losowań – głównie na lotniskach z Twojej siatki
    const mine = new Set(s.hubs); for (const r of s.routes) { mine.add(r.from); mine.add(r.to); }
    const pool = [...mine];
    const tries = 1 + Math.floor(pool.length / 6);
    for (let i = 0; i < tries; i++) {
      if (Math.random() > BAL.WX_CHANCE_PER_HOUR) continue;
      const iata = Math.random() < 0.75 && pool.length ? U.pick(pool) : U.pick(AP_LIST).iata;
      if (this.weatherAt(iata)) continue;
      const a = AP[iata]; let m = this.monthIdx(); if (a.lat < 0) m = (m + 6) % 12;
      const winter = [11, 0, 1, 2].includes(m), summer = [5, 6, 7, 8].includes(m);
      const opts = ['wind', 'fog'];
      if (winter && Math.abs(a.lat) > 38) opts.push('snow', 'snow', 'fog');
      if (summer || Math.abs(a.lat) < 25) opts.push('storm', 'storm');
      if ([9, 10].includes(m)) opts.push('fog', 'storm');
      const type = U.pick(opts);
      const sev = Math.random() < 0.6 ? 1 : Math.random() < 0.75 ? 2 : 3;
      const w = { iata, type, sev, until: s.t + U.randInt(2, 6 + sev * 3) * 60 };
      s.weather.push(w);
      if (sev >= 2 && mine.has(iata)) Game.news(`${this.WX[type].icon} ${this.WX[type].name} w ${a.city} (${iata})${sev === 3 ? ' – lotnisko ZAMKNIĘTE' : ' – możliwe opóźnienia'}.`, sev === 3 ? 'bad' : 'info');
    }
  },
  /* opóźnienie (min) wynikające z pogody na lotnisku startu i celu; null = brak */
  weatherDelay(from, to) {
    let delay = 0;
    for (const iata of [from, to]) {
      const w = this.weatherAt(iata); if (!w) continue;
      if (w.sev === 3) delay = Math.max(delay, w.until - Game.s.t + U.randInt(10, 40));
      else if (w.sev === 2) delay = Math.max(delay, U.randInt(40, 150));
      else if (Math.random() < 0.5) delay = Math.max(delay, U.randInt(15, 60));
    }
    return delay;
  }
};
