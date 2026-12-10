/* ===== Rozbudowa hubów: terminale, gate'y, saloniki, hangar MRO, cargo, skład paliwa ===== */
const HUB_UPG = {
  terminal: { name: 'Terminal pasażerski', icon: '🏢', max: 5, cost: [0, 0, 18e6, 45e6, 100e6, 200e6], days: [0, 0, 4, 6, 8, 10],
    desc: 'Większy, nowocześniejszy terminal przyciąga pasażerów i podnosi ich zadowolenie.',
    eff: l => `Popyt w hubie +${Math.round((l - 1) * 6)}%, zadowolenie +${((l - 1) * 1.2).toFixed(1)} pkt` },
  gates: { name: "Gate'y i rękawy", icon: '🛬', max: 6, cost: [0, 0, 4e6, 9e6, 18e6, 32e6, 55e6], days: [0, 0, 2, 3, 4, 5, 6], count: [0, 4, 8, 14, 22, 32, 44],
    desc: 'Więcej stanowisk = więcej samolotów obsłużonych bez czekania. Gdy flota przerośnie liczbę gate\'ów, w hubie robią się korki i opóźnienia.',
    eff: l => `${HUB_UPG.gates.count[l]} stanowisk, krótszy postój o ${Math.round((l - 1) * 4)}%`, need: l => ({ terminal: Math.max(1, l - 1) }) },
  lounge: { name: 'Salonik biznes', icon: '🥂', max: 3, cost: [0, 12e6, 30e6, 60e6], days: [0, 3, 4, 6], pax: true,
    desc: 'Ekskluzywny salonik dla klasy biznes i first. Bogaci klienci chętniej wybierają Twoją linię.',
    eff: l => `Popyt biznes/first w hubie +${l * 12}%, zadowolenie premium +${l * 2} pkt`, need: l => ({ terminal: l + 1 }) },
  mro: { name: 'Hangar obsługowy (MRO)', icon: '🛠️', max: 3, cost: [0, 15e6, 35e6, 70e6], days: [0, 4, 5, 7],
    desc: 'Własna baza techniczna: tańsze i szybsze serwisy samolotów w tym hubie.',
    eff: l => `Serwis w hubie −${l * 10}% kosztu i −${l * 15}% czasu` },
  cargo: { name: 'Terminal cargo', icon: '📦', max: 3, cost: [0, 10e6, 25e6, 55e6], days: [0, 3, 4, 6],
    desc: 'Magazyny i sortownie przesyłek. Przyciąga klientów cargo (w liniach pasażerskich – ładunek w lukach daje drobny zysk).',
    eff: l => Game.mode === 'cargo' ? `Popyt cargo w hubie +${l * 10}%` : `+${l * 2}% przychodu z lotów z hubu (bagaż i poczta)` },
  fuel: { name: 'Skład paliwa', icon: '⛽', max: 2, cost: [0, 8e6, 20e6], days: [0, 3, 4],
    desc: 'Własne zbiorniki i hurtowe zakupy paliwa – tańsze tankowanie przy odlotach z hubu.',
    eff: l => `Paliwo przy odlotach z hubu −${l * 3}%` }
};
const Hubs = {
  KEYS: ['terminal', 'gates', 'lounge', 'mro', 'cargo', 'fuel'],
  ensure(iata) {
    const s = Game.s; s.hubData = s.hubData || {};
    if (!s.hubData[iata]) s.hubData[iata] = { terminal: 1, gates: 1, lounge: 0, mro: 0, cargo: 0, fuel: 0, build: null };
    return s.hubData[iata];
  },
  get(iata) { return Game.s.hubData && Game.s.hubData[iata]; },
  lvl(iata, key) { const h = this.get(iata); return h ? h[key] || 0 : 0; },
  isHub(iata) { return Game.s.hubs.includes(iata); },
  /* koszt kolejnego poziomu – droższy na dużych lotniskach premium */
  cost(iata, key, lvl) { const a = AP[iata]; return HUB_UPG[key].cost[lvl] * (0.7 + a.size * 0.1) * (a.premium ? 1.3 : 1); },
  canBuild(iata, key) {
    const h = this.get(iata), u = HUB_UPG[key]; if (!h) return 'To nie jest Twoja baza';
    const next = h[key] + 1;
    if (u.pax && Game.mode === 'cargo') return 'Tylko dla linii pasażerskich';
    if (next > u.max) return 'Maksymalny poziom';
    if (h.build) return `Trwa budowa: ${HUB_UPG[h.build.key].name}`;
    const need = u.need ? u.need(next) : null;
    if (need) for (const k in need) if (h[k] < need[k]) return `Wymaga: ${HUB_UPG[k].name} poz. ${need[k]}`;
    return null;
  },
  startBuild(iata, key) {
    const why = this.canBuild(iata, key); if (why) { Game.toast(why, 'bad'); return false; }
    const h = this.get(iata), lvl = h[key] + 1, cost = this.cost(iata, key, lvl);
    if (!Game.spend('rozbudowa hubów', cost, HUB_UPG[key].name)) return false;
    h.build = { key, lvl, start: Game.s.t, until: Game.s.t + HUB_UPG[key].days[lvl] * 1440 };
    Game.news(`🏗️ ${AP[iata].city}: rusza budowa – ${HUB_UPG[key].name} poz. ${lvl} (${U.money(cost)}, ${HUB_UPG[key].days[lvl]} dni).`, 'info');
    Sound.play('purchase'); Game.emit('change');
    return true;
  },
  progress(iata) { const h = this.get(iata); if (!h || !h.build) return 0; return U.clamp((Game.s.t - h.build.start) / (h.build.until - h.build.start), 0, 1); },
  daily() {
    const s = Game.s; let upkeep = 0;
    for (const iata of s.hubs) {
      const h = this.ensure(iata);
      for (const k of this.KEYS) upkeep += Math.max(0, h[k] - (k === 'terminal' || k === 'gates' ? 1 : 0)) * BAL.HUB_UPKEEP;
    }
    if (upkeep) Game.book('rozbudowa hubów', -upkeep);
  },
  tick() {   // co godzinę – koniec budowy
    const s = Game.s;
    for (const iata of s.hubs) {
      const h = this.get(iata); if (!h || !h.build || s.t < h.build.until) continue;
      h[h.build.key] = h.build.lvl;
      Game.news(`🎉 ${AP[iata].city}: oddano do użytku – ${HUB_UPG[h.build.key].name} poz. ${h.build.lvl}!`, 'good');
      Game.toast(`${HUB_UPG[h.build.key].icon} ${HUB_UPG[h.build.key].name} poz. ${h.build.lvl} gotowy!`, 'good');
      h.build = null; Sound.play('levelup', 0.7); Game.emit('change');
    }
  },
  /* ---------- efekty w ekonomii ---------- */
  demandMult(iata) {
    const h = this.get(iata); if (!h) return 1;
    let m = 1 + (h.terminal - 1) * 0.06;
    if (Game.mode === 'cargo') m *= 1 + h.cargo * 0.1;
    return m;
  },
  premMult(iata) { const h = this.get(iata); return h ? 1 + h.lounge * 0.12 : 1; },
  satBonus(iata, premShare = 0) { const h = this.get(iata); if (!h) return 0; return (h.terminal - 1) * 1.2 + h.lounge * 2 * Math.min(1, premShare * 4) - this.congestion(iata) * 6; },
  revMult(iata) { const h = this.get(iata); return h && Game.mode !== 'cargo' ? 1 + h.cargo * 0.02 : 1; },
  fuelMult(iata) { const h = this.get(iata); return h ? 1 - h.fuel * 0.03 : 1; },
  turnMult(iata) { const h = this.get(iata); return h ? 1 - (h.gates - 1) * 0.04 : 1; },
  mro(iata) { const h = this.get(iata); const l = h ? h.mro : 0; return { cost: 1 - l * 0.1, time: 1 - l * 0.15 }; },
  gates(iata) { const h = this.get(iata); return h ? HUB_UPG.gates.count[h.gates] : 0; },
  based(iata) { const s = Game.s; return s.fleet.filter(a => { const r = Game.route(a.routeId); return r && (r.from === iata || r.to === iata); }).length; },
  /* 0..1 – jak bardzo zatłoczony jest hub (więcej samolotów niż stanowisk) */
  congestion(iata) { const g = this.gates(iata); if (!g) return 0; const b = this.based(iata); return b <= g ? 0 : Math.min(1, (b - g) / g); }
};
