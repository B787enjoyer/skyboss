/* ===== Losowe wydarzenia świata + gazeta „Kurier Lotniczy” =====
   Każde wydarzenie: waga (szansa), warunek, oraz make(ctx) zwracające opis do gazety
   i funkcję apply() zmieniającą świat gry. Ważne wydarzenia pokazują spadającą gazetę
   (czas gry stoi, dopóki gracz czyta).                                                */
const EV_ZONES = {
  volcano: ['KEF', 'CTA', 'NAP', 'DPS', 'CGK', 'MEX', 'UIO', 'LIM', 'NRT', 'KOJ', 'ANC', 'SCL', 'AKL', 'MNL', 'GUA', 'SJO'],
  hurricane: ['MIA', 'MCO', 'CUN', 'HAV', 'PUJ', 'IAH', 'MSY', 'TPA', 'SJU', 'ATL', 'NAS', 'MBJ'],
  typhoon: ['HKG', 'MNL', 'TPE', 'OKA', 'CAN', 'SZX', 'SGN', 'HAN', 'NRT', 'HND', 'KIX', 'PVG', 'ICN', 'BOM', 'DAC', 'CEB'],
  quake: ['NRT', 'HND', 'KIX', 'IST', 'SAW', 'ATH', 'SCL', 'LIM', 'MEX', 'CGK', 'DPS', 'LAX', 'SFO', 'SEA', 'AKL', 'WLG', 'NAP', 'FCO', 'TPE', 'MNL', 'THR', 'IKA', 'KTM'],
  fire: ['LAX', 'SFO', 'SYD', 'MEL', 'BNE', 'PER', 'ATH', 'LCA', 'AYT', 'LIS', 'FAO', 'MAD', 'AGP', 'NCE', 'MRS', 'CTA', 'YVR', 'YYC', 'SCL', 'CPT', 'HNL', 'PHX', 'DEN', 'SKG', 'SPU', 'IZM', 'DLM', 'OLB', 'PMI']
};
const SPORT_CITIES = ['LHR', 'CDG', 'MAD', 'BCN', 'FCO', 'MXP', 'MUC', 'FRA', 'AMS', 'IST', 'LIS', 'WAW', 'JFK', 'LAX', 'MIA', 'ORD', 'GRU', 'EZE', 'DXB', 'DOH', 'NRT', 'SIN', 'SYD', 'MEL', 'MEX', 'JNB', 'PEK', 'ICN', 'BUD', 'VIE', 'MAN', 'ATL', 'YYZ', 'BOM', 'KUL', 'CAI'];
const Events = {
  papersOn: true,
  init() { try { const v = localStorage.getItem('skyboss_papers'); if (v !== null) this.papersOn = v === '1'; } catch (e) { } },
  setPapers(on) { this.papersOn = on; try { localStorage.setItem('skyboss_papers', on ? '1' : '0'); } catch (e) { } },
  mine() { const s = Game.s, set = new Set(s.hubs); for (const r of s.routes) { set.add(r.from); set.add(r.to); } return set; },
  /* lotnisko: częściej z Twojej siatki, czasem z listy */
  pickAp(list, preferMine = 0.65, minSize = 1) {
    const mine = [...this.mine()].filter(i => AP[i] && AP[i].size >= minSize && (!list || list.includes(i)));
    if (mine.length && Math.random() < preferMine) return AP[U.pick(mine)];
    const pool = (list ? list.filter(i => AP[i]) : AP_LIST.filter(a => a.size >= minSize).map(a => a.iata));
    if (!pool.length) return null;
    // w pierwszej kolejności lotniska blisko Twoich baz
    const near = pool.filter(i => Game.s.hubs.some(h => Game.dist(h, i) < 3500));
    return AP[U.pick(near.length && Math.random() < 0.6 ? near : pool)];
  },
  around(iata, km) { const a = AP[iata]; return AP_LIST.filter(x => U.dist(a.lat, a.lon, x.lat, x.lon) <= km).map(x => x.iata); },
  closeAirports(list, type, sev, hours) {
    const s = Game.s;
    for (const i of list) { s.weather = s.weather.filter(w => w.iata !== i); s.weather.push({ iata: i, type, sev, until: s.t + hours * 60, event: true }); }
  },
  demand(target, mult, days) { Game.s.effects.push(Object.assign({ kind: 'demand', mult, until: Game.s.t + days * 1440 }, target)); },
  month() { const m = World.monthIdx(); return m; },
  hemiMonth(a) { let m = this.month(); if (a.lat < 0) m = (m + 6) % 12; return m; },
  country(a) { return COUNTRIES[a.cc]?.[0] || a.cc; },
  inMine(list) { const m = this.mine(); return list.some(i => m.has(i)); },

  LIST: [
    /* ---------------- SPORT ---------------- */
    { id: 'olympics', w: 0.25, paper: true, cat: 'sport', make(E) {
      const a = E.pickAp(SPORT_CITIES.filter(i => AP[i] && AP[i].size >= 5), 0.5); if (!a) return null;
      return { a, icon: '🏅', headline: `IGRZYSKA OLIMPIJSKIE: ${a.city.toUpperCase()}!`, sub: 'Miasto szykuje się na przyjazd setek tysięcy kibiców z całego świata',
        body: `Ceremonia otwarcia już za kilka dni, a hotele w mieście ${a.city} są niemal pełne. Linie lotnicze dokładają rejsy, bo chętnych na bilety nie brakuje. „To będzie najlepsza olimpiada w historii” – zapewniają organizatorzy.`,
        effect: `Popyt na loty do/z ${a.iata} +120% przez 5 dni.`, apply: () => E.demand({ iata: a.iata }, 2.2, 5) };
    } },
    { id: 'final', w: 0.8, paper: true, cat: 'sport', make(E) {
      const a = E.pickAp(SPORT_CITIES, 0.6); if (!a) return null;
      const [what, icon] = U.pick([['Finał Ligi Mistrzów', '⚽'], ['Finał Mistrzostw Europy', '🏆'], ['Finał Pucharu Świata w rugby', '🏉'], ['Wielki finał ligi koszykówki', '🏀'], ['Turniej tenisowy Wielkiego Szlema', '🎾']]);
      return { a, icon, headline: `${what.toUpperCase()}: ${a.city.toUpperCase()}`, sub: 'Kibice ruszają w drogę – bilety lotnicze znikają w kilka godzin',
        body: `${what} odbędzie się w mieście ${a.city}. Stadion na ${U.randInt(55, 95)} tys. miejsc wyprzedał się w rekordowym tempie. Eksperci przewidują ogromny ruch na lotnisku ${a.name}.`,
        effect: `Popyt na loty do/z ${a.iata} +90% przez 3 dni.`, apply: () => E.demand({ iata: a.iata }, 1.9, 3) };
    } },
    { id: 'f1', w: 0.6, paper: true, cat: 'sport', make(E) {
      const a = E.pickAp(SPORT_CITIES, 0.6); if (!a) return null;
      return { a, icon: '🏎️', headline: `GRAND PRIX FORMUŁY 1: ${a.city.toUpperCase()}`, sub: 'Weekend wyścigowy przyciąga fanów motorsportu i bogatych gości',
        body: `Na ulicach miasta ${a.city} trwają ostatnie przygotowania do wyścigu. Zespoły już przyleciały, a za nimi ruszają tysiące kibiców – wielu z nich w klasie biznes.`,
        effect: `Popyt ${a.iata} +70% (biznes i first jeszcze więcej) przez 3 dni.`, apply: () => { E.demand({ iata: a.iata }, 1.7, 3); E.demand({ kind: 'prem', iata: a.iata }, 1.6, 3); } };
    } },
    { id: 'worldcup', w: 0.2, paper: true, cat: 'sport', make(E) {
      const a = E.pickAp(null, 0.7, 4); if (!a) return null;
      return { a, icon: '⚽', headline: `MUNDIAL W KRAJU: ${E.country(a).toUpperCase()}`, sub: 'Mistrzostwa świata ruszają – cały kraj żyje piłką',
        body: `Przez najbliższe dni ${E.country(a)} będzie gospodarzem mistrzostw świata. Kibice podróżują między miastami-gospodarzami, a lotniska notują rekordy.`,
        effect: `Popyt na wszystkie lotniska w kraju ${E.country(a)} +50% przez 5 dni.`, apply: () => E.demand({ cc: a.cc }, 1.5, 5) };
    } },
    { id: 'marathon', w: 0.7, paper: false, cat: 'sport', make(E) {
      const a = E.pickAp(null, 0.7, 3); if (!a) return null;
      return { a, msg: `🏃 Maraton w mieście ${a.city} przyciąga biegaczy z całego świata – popyt ${a.iata} +35% przez 2 dni.`, kind: 'good', apply: () => E.demand({ iata: a.iata }, 1.35, 2) };
    } },
    /* ---------------- KULTURA I BIZNES ---------------- */
    { id: 'concert', w: 0.9, paper: true, cat: 'culture', make(E) {
      const a = E.pickAp(null, 0.65, 3); if (!a) return null;
      return { a, icon: '🎤', headline: `GWIAZDA POPU ZAGRA: ${a.city.toUpperCase()}!`, sub: 'Jedyny koncert w tej części świata – fani szturmują kasy',
        body: `Światowa trasa koncertowa jednej z największych gwiazd muzyki zawita do miasta ${a.city}. Bilety rozeszły się w 9 minut, a wielu fanów przyleci z zagranicy.`,
        effect: `Popyt ${a.iata} +60% przez 2 dni.`, apply: () => E.demand({ iata: a.iata }, 1.6, 2) };
    } },
    { id: 'summit', w: 0.6, paper: true, cat: 'business', make(E) {
      const a = E.pickAp(null, 0.6, 4); if (!a) return null;
      const what = U.pick(['Szczyt G20', 'Światowe Forum Ekonomiczne', 'Targi EXPO', 'Międzynarodowe targi technologiczne', 'Szczyt klimatyczny ONZ']);
      return { a, icon: '💼', headline: `${what.toUpperCase()}: ${a.city.toUpperCase()}`, sub: 'Do miasta zjeżdżają prezesi, ministrowie i delegacje z całego świata',
        body: `${what} potrwa trzy dni. Hotele podniosły ceny, a przewoźnicy notują wyjątkowy popyt na miejsca w klasie biznes i first.`,
        effect: `${a.iata}: biznes i first +150%, ogólny popyt +30% przez 3 dni.`, apply: () => { E.demand({ iata: a.iata }, 1.3, 3); E.demand({ kind: 'prem', iata: a.iata }, 2.5, 3); } };
    } },
    { id: 'royal', w: 0.3, paper: true, cat: 'culture', make(E) {
      const a = E.pickAp(null, 0.6, 4); if (!a) return null;
      const [what, icon] = U.pick([['Królewski ślub', '👑'], ['Wizyta papieża', '⛪'], ['Wielki festiwal filmowy', '🎬'], ['Karnawał stulecia', '🎭'], ['Otwarcie nowego cudu architektury', '🏛️']]);
      return { a, icon, headline: `${what.toUpperCase()}: ${a.city.toUpperCase()}`, sub: 'Media z całego świata transmitują wydarzenie na żywo',
        body: `${what} w mieście ${a.city} to wydarzenie, które przyciągnie tłumy turystów i dziennikarzy. Miasto przygotowuje dodatkowe połączenia z lotniskiem.`,
        effect: `Popyt ${a.iata} +80% przez 2 dni.`, apply: () => E.demand({ iata: a.iata }, 1.8, 2) };
    } },
    { id: 'newyear', w: 1.2, paper: true, cat: 'culture', ok: () => World.monthIdx() === 11, make(E) {
      const a = E.pickAp(['NYC', 'JFK', 'LHR', 'CDG', 'SYD', 'DXB', 'BER', 'PRG', 'BUD', 'RIO', 'GIG', 'HKG', 'SIN', 'TYO', 'NRT', 'BCN', 'LIS', 'AMS', 'WAW', 'KRK', 'VIE', 'EDI', 'REK', 'KEF'].filter(i => AP[i]), 0.5); if (!a) return null;
      return { a, icon: '🎆', headline: `SYLWESTER: ${a.city.toUpperCase()} – BILETY ROZCHWYTANE`, sub: 'Największy pokaz fajerwerków w historii miasta',
        body: `Na sylwestra do miasta ${a.city} wybiera się rekordowa liczba turystów. Przewoźnicy dokładają samoloty, a ceny biletów idą w górę.`,
        effect: `Popyt ${a.iata} +70% przez 3 dni.`, apply: () => E.demand({ iata: a.iata }, 1.7, 3) };
    } },
    { id: 'boom', w: 1.0, paper: false, cat: 'economy', make(E) {
      const a = E.pickAp(null, 0.7); if (!a) return null;
      return { a, msg: `📈 Boom turystyczny: ${E.country(a)} – popyt +35% przez 3 dni!`, kind: 'good', apply: () => E.demand({ cc: a.cc }, 1.35, 3) };
    } },
    /* ---------------- KATASTROFY NATURALNE ---------------- */
    { id: 'wildfire', w: 0.8, paper: true, cat: 'disaster', ok: E => true, make(E) {
      const cands = EV_ZONES.fire.filter(i => AP[i] && [5, 6, 7, 8].includes(E.hemiMonth(AP[i])));
      if (!cands.length) return null;
      const a = E.pickAp(cands, 0.7); if (!a) return null;
      const aps = E.around(a.iata, 180);
      return { a, icon: '🔥', headline: `POŻARY LASÓW: OKOLICE MIASTA ${a.city.toUpperCase()}`, sub: 'Dym nad lotniskiem, strażacy walczą z żywiołem',
        body: `Gwałtowne pożary trawią lasy wokół miasta ${a.city}. Gęsty dym ogranicza widoczność, a kontrola ruchu lotniczego wprowadziła ograniczenia. Część turystów odwołuje przyjazdy.`,
        effect: `Opóźnienia na ${aps.join(', ')} przez ok. 2 dni, popyt −25% przez 4 dni.`,
        apply: () => { E.closeAirports(aps, 'fire', 2, U.randInt(36, 54)); for (const i of aps) E.demand({ iata: i }, 0.75, 4); } };
    } },
    { id: 'volcano', w: 0.35, paper: true, cat: 'disaster', make(E) {
      const a = E.pickAp(EV_ZONES.volcano, 0.3); if (!a) return null;
      const km = a.iata === 'KEF' ? 1700 : 500;
      const aps = E.around(a.iata, km);
      return { a, icon: '🌋', headline: `ERUPCJA WULKANU! CHMURA PYŁU NAD ${a.iata === 'KEF' ? 'EUROPĄ' : 'REGIONEM ' + a.iata}`, sub: 'Lotniska zamknięte – tysiące pasażerów utknęło w terminalach',
        body: `Wulkan w pobliżu miasta ${a.city} wyrzucił kolumnę popiołu na wysokość ${U.randInt(8, 14)} km. Pył wulkaniczny jest groźny dla silników odrzutowych, dlatego władze zamknęły przestrzeń powietrzną w promieniu ${km} km.`,
        effect: `${aps.length} lotnisk zamkniętych na 1–2 dni (${aps.slice(0, 8).join(', ')}${aps.length > 8 ? '…' : ''}).`,
        apply: () => { E.closeAirports(aps, 'ash', 3, U.randInt(20, 44)); for (const i of aps) E.demand({ iata: i }, 0.8, 3); } };
    } },
    { id: 'hurricane', w: 0.6, paper: true, cat: 'disaster', make(E) {
      const m = World.monthIdx();
      const list = [...(m >= 5 && m <= 10 ? EV_ZONES.hurricane : []), ...(m >= 6 && m <= 10 ? EV_ZONES.typhoon : [])].filter(i => AP[i]);
      if (!list.length) return null;
      const a = E.pickAp(list, 0.6); if (!a) return null;
      const typh = EV_ZONES.typhoon.includes(a.iata), name = U.pick(['Alicja', 'Bruno', 'Celina', 'Dorian', 'Emilia', 'Felix', 'Greta', 'Hugo', 'Irena', 'Jonasz', 'Kira', 'Leon']);
      const aps = E.around(a.iata, 350);
      return { a, icon: '🌀', headline: `${typh ? 'TAJFUN' : 'HURAGAN'} „${name.toUpperCase()}” UDERZA: ${a.city.toUpperCase()}`, sub: `Wiatr do ${U.randInt(180, 260)} km/h, lotniska wstrzymują ruch`,
        body: `${typh ? 'Tajfun' : 'Huragan'} ${name} kategorii ${U.randInt(3, 5)} dotarł do wybrzeża w rejonie miasta ${a.city}. Władze apelują o pozostanie w domach, a linie lotnicze odwołują rejsy.`,
        effect: `Lotniska ${aps.join(', ')} zamknięte ok. 1–2 dni, popyt −30% przez 5 dni.`,
        apply: () => { E.closeAirports(aps, 'hurricane', 3, U.randInt(24, 40)); for (const i of aps) E.demand({ iata: i }, 0.7, 5); } };
    } },
    { id: 'quake', w: 0.35, paper: true, cat: 'disaster', make(E) {
      const a = E.pickAp(EV_ZONES.quake, 0.4); if (!a) return null;
      const mag = (5.8 + Math.random() * 1.6).toFixed(1);
      return { a, icon: '🏚️', headline: `TRZĘSIENIE ZIEMI ${mag} – REJON: ${a.city.toUpperCase()}`, sub: 'Lotnisko sprawdza stan pasów i terminali',
        body: `Silny wstrząs o magnitudzie ${mag} odczuli mieszkańcy miasta ${a.city}. Lotnisko ${a.name} wstrzymało operacje do czasu inspekcji infrastruktury. Turyści przekładają przyjazdy.`,
        effect: `${a.iata} zamknięte na ok. 1 dzień, popyt −40% przez 5 dni.`, apply: () => { E.closeAirports([a.iata], 'quake', 3, U.randInt(14, 26)); E.demand({ iata: a.iata }, 0.6, 5); } };
    } },
    { id: 'flood', w: 0.5, paper: true, cat: 'disaster', make(E) {
      const a = E.pickAp(null, 0.6, 2); if (!a) return null;
      return { a, icon: '🌊', headline: `POWÓDŹ: ${a.city.toUpperCase()}`, sub: 'Ulewy paraliżują miasto – dojazd na lotnisko utrudniony',
        body: `Po kilku dniach intensywnych opadów rzeki wystąpiły z brzegów. Część dróg do lotniska jest nieprzejezdna, a obsługa naziemna pracuje w trudnych warunkach.`,
        effect: `Duże opóźnienia na ${a.iata} przez 2 dni, popyt −20% przez 3 dni.`, apply: () => { E.closeAirports([a.iata], 'flood', 2, 48); E.demand({ iata: a.iata }, 0.8, 3); } };
    } },
    { id: 'blizzard', w: 0.7, paper: true, cat: 'disaster', make(E) {
      const cands = [...E.mine()].filter(i => AP[i] && Math.abs(AP[i].lat) > 40 && [11, 0, 1, 2].includes(E.hemiMonth(AP[i])));
      if (!cands.length) return null;
      const a = AP[U.pick(cands)];
      const aps = AP_LIST.filter(x => x.cc === a.cc && U.dist(a.lat, a.lon, x.lat, x.lon) < 900).map(x => x.iata);
      return { a, icon: '🌨️', headline: `ATAK ZIMY! ŚNIEŻYCA SPARALIŻOWAŁA: ${E.country(a).toUpperCase()}`, sub: 'Odladzarki pracują bez przerwy, pasy zasypane',
        body: `Nawet ${U.randInt(30, 70)} cm śniegu w ciągu doby. Służby lotniskowe nie nadążają z odśnieżaniem, a samoloty czekają w kolejce do odladzania.`,
        effect: `Lotniska ${aps.join(', ')}: zamknięte lub mocno opóźnione przez ok. 1 dzień.`, apply: () => E.closeAirports(aps, 'snow', 3, U.randInt(12, 24)) };
    } },
    { id: 'heatwave', w: 0.5, paper: false, cat: 'disaster', make(E) {
      const a = E.pickAp(null, 0.7, 2); if (!a || ![5, 6, 7].includes(E.hemiMonth(a))) return null;
      return { a, msg: `🥵 Fala upałów w mieście ${a.city}: samoloty startują z mniejszą wydajnością – opóźnienia na ${a.iata}.`, kind: 'bad', apply: () => E.closeAirports([a.iata], 'heat', 1, 36) };
    } },
    /* ---------------- GOSPODARKA ---------------- */
    { id: 'fuel', w: 0.7, paper: true, cat: 'economy', make(E) {
      return { a: null, icon: '🛢️', headline: 'ROPA DROŻEJE! PALIWO LOTNICZE W GÓRĘ O 25%', sub: 'Kraje eksportujące ropę ograniczają wydobycie',
        body: 'Ceny ropy wystrzeliły po decyzji o cięciu wydobycia. Analitycy ostrzegają, że linie lotnicze mogą być zmuszone podnieść ceny biletów lub ograniczyć siatkę połączeń.',
        effect: 'Cena paliwa +25% (potem stopniowo wraca do normy).', global: true, apply: () => { Game.s.fuelPrice = Math.min(1.6, Game.s.fuelPrice * 1.25); } };
    } },
    { id: 'fuelDrop', w: 0.7, paper: false, cat: 'economy', make(E) {
      return { msg: '⛽ Ceny paliwa spadły o 18%.', kind: 'good', apply: () => { Game.s.fuelPrice = Math.max(0.5, Game.s.fuelPrice * 0.82); } };
    } },
    { id: 'strike', w: 0.8, paper: true, cat: 'economy', make(E) {
      const a = E.pickAp(null, 0.75); if (!a) return null;
      return { a, icon: '✊', headline: `STRAJK KONTROLERÓW: ${E.country(a).toUpperCase()} BEZ LOTÓW`, sub: 'Związkowcy żądają podwyżek, niebo nad krajem puste',
        body: `Kontrolerzy ruchu lotniczego w kraju ${E.country(a)} rozpoczęli 24-godzinny strajk. Odloty są wstrzymane, a pasażerowie koczują w terminalach.`,
        effect: `Brak odlotów z lotnisk w kraju ${E.country(a)} przez 1 dzień.`, apply: () => Game.s.effects.push({ kind: 'strike', cc: a.cc, until: Game.s.t + 1440 }) };
    } },
    { id: 'flu', w: 0.25, paper: true, cat: 'economy', make(E) {
      return { a: null, icon: '🤧', headline: 'FALA GRYPY: LUDZIE ODWOŁUJĄ PODRÓŻE', sub: 'Lekarze apelują o ostrożność w zatłoczonych miejscach',
        body: 'Sezon grypowy okazał się wyjątkowo ciężki. Biura podróży notują falę rezygnacji, a linie lotnicze – spadek sprzedaży biletów na całym świecie.',
        effect: 'Popyt na całym świecie −15% przez 4 dni.', global: true, apply: () => E.demand({}, 0.85, 4) };
    } },
    /* ---------------- WIZERUNEK ---------------- */
    { id: 'viral', w: 0.5, paper: true, cat: 'pr', ok: () => Game.s.routes.length > 0, make(E) {
      const s = Game.s, good = s.satisfaction > 60;
      return { a: null, icon: good ? '📱' : '😡', headline: good ? `FILM Z POKŁADU ${s.airline.name.toUpperCase()} HITEM INTERNETU` : `SKANDAL W ${s.airline.name.toUpperCase()}! NAGRANIE OBIEGA SIEĆ`,
        sub: good ? 'Miliony wyświetleń, internauci zachwyceni obsługą' : 'Pasażerowie skarżą się na obsługę – firma przeprasza',
        body: good ? `Nagranie, na którym załoga ${s.airline.name} świętuje z pasażerką jej setne urodziny, obejrzano już ${U.randInt(3, 12)} mln razy. „Tak powinno wyglądać latanie” – piszą internauci.`
          : `Film pokazujący chaos przy wejściu na pokład i niemiłą obsługę stał się viralem. Eksperci radzą liniom zainwestować w szkolenia załogi.`,
        effect: good ? 'Reputacja +4, zadowolenie +2.' : 'Reputacja −4.', mine: true, kind: good ? 'good' : 'bad',
        apply: () => { s.reputation = U.clamp(s.reputation + (good ? 4 : -4), 0, 100); if (good) s.satisfaction = Math.min(100, s.satisfaction + 2); } };
    } },
    { id: 'award', w: 0.4, paper: false, cat: 'pr', ok: () => Game.s.satisfaction > 70, make(E) {
      const s = Game.s;
      return { msg: `🏆 ${s.airline.name} nagrodzona przez magazyn podróżniczy za jakość obsługi! Zadowolenie +3.`, kind: 'good', apply: () => { s.satisfaction = Math.min(100, s.satisfaction + 3); s.reputation = Math.min(100, s.reputation + 2); } };
    } },
    { id: 'celebrity', w: 0.3, paper: true, cat: 'pr', ok: () => Game.s.routes.length > 0 && Game.s.reputation > 45, make(E) {
      const s = Game.s, r = U.pick(s.routes);
      return { a: AP[r.to], icon: '🌟', headline: `GWIAZDA HOLLYWOOD LECIAŁA ${s.airline.name.toUpperCase()}`, sub: `Zdjęcie z rejsu ${r.from}–${r.to} podbija media społecznościowe`,
        body: `Słynny aktor wybrał rejs ${s.airline.name} z ${AP[r.from].city} do ${AP[r.to].city} i nie szczędził pochwał. Fani już pytają o bilety na „ten sam lot co gwiazda”.`,
        effect: `Reputacja +3, popyt na trasie ${r.from}–${r.to} +40% przez 3 dni.`, mine: true, kind: 'good',
        apply: () => { s.reputation = Math.min(100, s.reputation + 3); E.demand({ iata: r.to }, 1.4, 3); } };
    } }
  ],

  /* codzienne losowanie */
  daily() {
    if (Math.random() > BAL.EVENT_CHANCE) return;
    const list = this.LIST.filter(e => !e.ok || e.ok(this));
    for (let tries = 0; tries < 6; tries++) {
      const total = list.reduce((a, e) => a + e.w, 0);
      let x = Math.random() * total, ev = list[0];
      for (const e of list) { x -= e.w; if (x <= 0) { ev = e; break; } }
      const r = ev.make(this);
      if (!r) continue;
      this.fire(ev, r);
      return;
    }
  },
  fire(ev, r, forced = false) {
    r.apply();
    const mineHit = r.mine || r.global || (r.a && (this.mine().has(r.a.iata) || Game.s.hubs.some(h => Game.dist(h, r.a.iata) < 1200)));
    if (ev.paper && r.headline) {
      const bad = ev.cat === 'disaster' || r.kind === 'bad' || ev.id === 'fuel' || ev.id === 'strike' || ev.id === 'flu';
      Game.news(`${r.icon} ${r.headline} – ${r.effect}`, bad ? 'bad' : 'good');
      if ((mineHit || forced) && this.papersOn) Game.emit('paper', { ...r, cat: ev.cat, id: ev.id, bad });
      else Sound.play('notify', 0.4);
    } else if (r.msg) { Game.news(r.msg, r.kind || 'info'); Sound.play('notify', 0.4); }
    Game.emit('change');
  },
  /* z konsoli/admina: wymuś wydarzenie */
  force(id) {
    const ev = this.LIST.find(e => e.id === id); if (!ev) return false;
    const r = ev.make(this); if (!r) return false;
    this.fire(ev, r, true); return true;
  }
};

/* ===== Gazeta ===== */
const Paper = {
  queue: [], open: false, prevSpeed: 1,
  show(p) {
    this.queue.push(p);
    if (!this.open) this.next();
  },
  next() {
    const p = this.queue.shift(); if (!p) { this.close(); return; }
    const s = Game.s;
    if (!this.open) { this.prevSpeed = s.speed; s.speed = 0; UI.top(); }
    this.open = true;
    const wrap = U.$('#paper'); wrap.innerHTML = ''; wrap.classList.remove('hidden');
    const d = U.gameDate(s.t);
    const others = s.news.filter(n => !n.msg.startsWith(p.icon)).slice(0, 3);
    const paper = el('div', { class: 'paper' + (p.bad ? ' bad' : '') },
      el('div', { class: 'masthead' }, el('span', { class: 'pm-side' }, 'Wydanie nadzwyczajne'), el('b', {}, 'KURIER LOTNICZY'), el('span', { class: 'pm-side' }, `Cena: ${U.money(2)}`)),
      el('div', { class: 'pmeta' }, `${World.dateLabel()} · Dzień ${d.day}, godz. ${d.hh}:${d.mm} · Nr ${1000 + d.day}`),
      el('h1', {}, p.headline),
      el('h2', {}, p.sub),
      UI.isPhone() ? el('div', { class: 'pmobile' },
        el('div', { class: 'impact' }, el('b', {}, `${p.icon} Co to oznacza dla Twojej linii?`), el('div', {}, p.effect)),
        el('details', { class: 'pfold' }, el('summary', {}, '📖 Czytaj cały artykuł'), el('p', { class: 'lead' }, p.body),
          others.length ? el('div', { class: 'pothers' }, el('b', {}, 'W skrócie: '), others.map(n => el('span', {}, n.msg.replace(/^[^\wĄ-Żą-ż]+/, '').slice(0, 90)))) : null))
      : el('div', { class: 'pcols' },
        el('div', { class: 'photo' }, el('span', {}, p.icon), el('small', {}, p.a ? `Fot. ${p.a.city} (${p.a.iata}) – archiwum redakcji` : 'Fot. archiwum redakcji')),
        el('div', { class: 'ptext' }, el('p', { class: 'lead' }, p.body),
          el('div', { class: 'impact' }, el('b', {}, '✈️ Co to oznacza dla Twojej linii?'), el('div', {}, p.effect)))),
      !UI.isPhone() && others.length ? el('div', { class: 'pothers' }, el('b', {}, 'W skrócie: '), others.map(n => el('span', {}, n.msg.replace(/^[^\wĄ-Żą-ż]+/, '').slice(0, 90)))) : null,
      el('div', { class: 'pfoot' },
        el('span', { class: 'small' }, '⏸ Czas gry zatrzymany na czas czytania'),
        el('button', { class: 'primary', onclick: () => { this.next(); } }, this.queue.length ? `Następna gazeta (${this.queue.length}) ▶` : 'Wracam do gry ▶')));
    wrap.append(paper);
    setTimeout(() => Sound.play('paper', 0.9, 0), 380);
  },
  close() {
    this.open = false;
    U.$('#paper').classList.add('hidden'); U.$('#paper').innerHTML = '';
    if (Game.s) { Game.s.speed = this.prevSpeed || 1; UI.top(); }
  }
};
