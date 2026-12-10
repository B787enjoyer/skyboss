/* ===== Balans gry – wszystkie liczby do strojenia w jednym miejscu ===== */
const BAL = {
  START_CASH: 40e6,          // fundusze startowe
  ECON: 12,                  // mnożnik ekonomii lotów (przychody i koszty zmienne lotu)
  GAME_MIN_PER_SEC: 10,      // minut gry na sekundę przy prędkości 1x
  SPEEDS: [0, 1, 2],  // dostępne prędkości (0 = pauza)
  TURNAROUND_MIN: 40,        // czas obsługi na ziemi między lotami
  TAXI_MIN: 20,              // kołowanie, start i lądowanie doliczane do lotu
  FUEL_BASE: 0.85,           // $ za kg paliwa (bazowo)
  FARE_BASE: 40, FARE_PER_KM: 0.12, PREMIUM_FARE_MULT: 2.5,
  CARGO_BASE: 300, CARGO_PER_KM: 0.6, EXPRESS_MULT: 2.2,
  DEMAND_K: 18, DEMAND_EXP: 1.25, CARGO_DEMAND_FACTOR: 0.2,
  PILOT_HIRE: 50000, PILOT_SALARY: 2500,
  TRAIN_BASE: 60000, TRAIN_EXP: 1.6, TRAIN_HOURS_PER_LVL: 12, SKILL_MAX: 5,
  SKILL_EARN: 0.04, SKILL_SPEED: 0.03, SKILL_SERVICE: 3,
  HUB_COST_PER_SIZE: 1.5e6, ROUTE_OPEN_PER_SIZE: 100000,
  LEASE_DEPOSIT: 0.05, LEASE_DAILY: 1 / 500,
  SELL_RATIO: 0.7,
  LOAN_RATE_DAILY: 0.001,
  MAINT_COST: 0.00015, BREAKDOWN_BELOW: 30,
  AWAY_SERVICE_MULT: 1.8,     // serwis poza hubem droższy
  AWAY_TRAIN_MULT: 1.5,       // szkolenie poza hubem droższe
  AUTO_MAINT_AWAY_BELOW: 25,  // auto-serwis poza hubem tylko gdy stan krytyczny
  START_SATISFACTION: 60, START_REPUTATION: 40,
  DAYS_PER_MONTH: 5,          // miesiąc gry = 5 dni (rok = 60 dni)
  J_FARE: 2.6, F_FARE: 4.5,   // mnożnik ceny biletu biznes / first
  SPACE_J: 2, SPACE_F: 3,     // ile miejsc ekonomicznych zajmuje fotel biznes / first
  HUB_UPKEEP: 25000,    // dzienny koszt utrzymania każdego poziomu rozbudowy hubu
  EVENT_CHANCE: 0.32,   // szansa na losowe wydarzenie każdego dnia
  AI_GRACE_DAYS: 12, AI_ATTACK: 0.02,   // konkurencja: dni spokoju na start, szansa ataku dziennie
  REPAINT_COST: 180000,
  PALETTE_UNLOCK: 6000000,  // odblokowanie pełnej palety kolorów
  REBRAND_COST: 2500000,    // zmiana nazwy / koloru przewodniego linii
  MODE_SWITCH_COST: 15000000, // zmiana kategorii przewozu (pasażerskie <-> cargo)   // przemalowanie jednego samolotu
  CABIN_SEAT_COST: 8000, CABIN_REFIT_HOURS: 8,
  WIFI_INSTALL_BASE: 150000, WIFI_INSTALL_SEAT: 1000, WIFI_COST_HOUR: 40,
  CATERING_COST: [0, 3, 9],   // $ na pasażera (przed mnożnikiem ECON)
  COMP_DELAY_MIN: 180, COMP_RATIO: 0.6, // odszkodowania przy opóźnieniu > 3 h
  WX_CHANCE_PER_HOUR: 0.035,
  CABIN_HIRE: 15000, CABIN_SALARY: 900, CABIN_TRAIN: 6000, CABIN_SKILL_SAT: 2.5, CABIN_SALES: 0.015,
  MECH_HIRE: 30000, MECH_SALARY: 1500, MECH_TRAIN: 12000,
  RANKS: [ // godziny nalotu -> stopień
    { h: 0, name: 'Młodszy oficer', bonus: 0, sal: 1 },
    { h: 150, name: 'Pierwszy oficer', bonus: 0.01, sal: 1.15 },
    { h: 600, name: 'Kapitan', bonus: 0.025, sal: 1.35 },
    { h: 2000, name: 'Starszy kapitan', bonus: 0.04, sal: 1.6 }
  ]
};
/* prefiksy rejestracji samolotów */
const REG_PREFIX = { PL: 'SP-', DE: 'D-', GB: 'G-', FR: 'F-', ES: 'EC-', IT: 'I-', NL: 'PH-', BE: 'OO-', CH: 'HB-', AT: 'OE-', CZ: 'OK-', SK: 'OM-', HU: 'HA-', RO: 'YR-', BG: 'LZ-', GR: 'SX-', PT: 'CS-', IE: 'EI-', DK: 'OY-', SE: 'SE-', NO: 'LN-', FI: 'OH-', IS: 'TF-', LT: 'LY-', LV: 'YL-', EE: 'ES-', UA: 'UR-', HR: '9A-', RS: 'YU-', TR: 'TC-', US: 'N', CA: 'C-', MX: 'XA-', BR: 'PR-', AR: 'LV-', CL: 'CC-', AE: 'A6-', QA: 'A7-', SA: 'HZ-', IL: '4X-', EG: 'SU-', ZA: 'ZS-', CN: 'B-', JP: 'JA', KR: 'HL', IN: 'VT-', TH: 'HS-', SG: '9V-', MY: '9M-', ID: 'PK-', AU: 'VH-', NZ: 'ZK-', HK: 'B-H', TW: 'B-', LU: 'LX-', MT: '9H-', CY: '5B-' };
