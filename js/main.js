/* ===== Start gry i główna pętla ===== */
const Main = {
  VERSION: '0.6',
  BUILD: 60,      // zwiększaj przy każdej aktualizacji (version.json)
  last: 0, autosaveDay: -1,
  init() {
    App.init(); Widgets.init(); Cloud.init(); Sound.init(); Events.init();
    WorldMap.init(U.$('#map'));
    UI.init();
    DevConsole.init();
    Game.on('day', d => { Save.autosave(); });
    requestAnimationFrame(t => this.loop(t));
    this.menu();
    App.booted();
  },
  loop(now) {
    const dt = Math.min(0.25, (now - (this.last || now)) / 1000); this.last = now;
    if (Game.s && !U.$('#topbar').classList.contains('hidden') && Game.s.speed > 0) {
      Game.advance(dt * BAL.GAME_MIN_PER_SEC * Game.s.speed);
    } else if (!Game.s) {
      WorldMap.cLon += dt * 3; WorldMap.clampView(); WorldMap.dirty = true; // animacja w menu
    }
    WorldMap.draw();
    if (Game.s && now - UI.lastRender > 1000) { UI.lastRender = now; UI.render(false); }
    else if (Game.s && now - (this.lastTop || 0) > 200) { this.lastTop = now; UI.top(); }
    requestAnimationFrame(t => this.loop(t));
  },
  menu() {
    Tutorial.stop(false); Game.s = null; UI.showGame(false); U.$('#admin').classList.add('hidden');
    WorldMap.zoom = 1; WorldMap.clampView(); WorldMap.dirty = true; WorldMap.selected = null;
    const scr = U.$('#screen'); scr.innerHTML = '';
    const auto = Save.meta('auto');
    scr.append(el('div', { class: 'menu' },
      el('img', { src: 'assets/img/icon.svg', style: 'width:84px;height:84px;margin-bottom:6px' }),
      el('h1', {}, 'SkyBoss'),
      el('div', { class: 'sub' }, 'Symulator własnej linii lotniczej'),
      auto ? el('button', { class: 'primary', onclick: () => this.loadSlot('auto') }, `▶ Kontynuuj – ${auto.name} (dzień ${auto.day})`) : null,
      Cloud.menuRow(),
      el('button', { class: auto ? '' : 'primary', onclick: () => this.newGame() }, '✈️ Nowa gra'),
      el('button', { onclick: () => this.loadDialog() }, '📂 Wczytaj grę'),
      el('button', { onclick: () => UI.soundDialog() }, '🔊 Dźwięk'),
      App.isApp ? el('button', { onclick: () => App.exit() }, '🚪 Wyjdź') : null,
      el('div', { class: 'small muted', style: 'margin-top:18px' }, `Wersja ${this.VERSION}`)));
  },
  newGame() {
    if (Cloud.user && Cloud.remote && Cloud.remote.meta) confirmBox(`Masz grę w chmurze (${Cloud.remote.meta.name}, dzień ${Cloud.remote.meta.day}). Nowa gra zastąpi ją przy pierwszym zapisie. Kontynuować?`, () => Setup.start(), 'Nowa gra');
    else Setup.start();
  },
  loadDialog() {
    const paste = el('textarea', { class: 'code', rows: 4, placeholder: 'SKYBOSS2|…|END' });
    const slots = ['auto', 1, 2, 3].map(i => {
      const m = Save.meta(i);
      return el('div', { class: 'slot' }, el('div', { class: 'grow' }, el('b', {}, i === 'auto' ? 'Autozapis' : `Slot ${i}`), el('div', { class: 'small muted' }, m ? `${m.name} · dzień ${m.day} · ${U.money(m.cash)} · ${m.fleet} samol.` : 'pusty')),
        m ? el('button', { class: 'small danger', onclick: () => confirmBox('Usunąć ten zapis?', () => { Save.remove(i); this.loadDialog(); }) }, '🗑') : null,
        el('button', { class: 'primary', disabled: !m, onclick: () => { UI.closeModal(); this.loadSlot(i); } }, 'Wczytaj'));
    });
    UI.modal(el('div', {}, el('h3', {}, '📂 Wczytaj grę'), slots,
      el('h3', { style: 'margin-top:14px' }, '🔑 Wklej kod zapisu'),
      paste,
      el('div', { class: 'row wrap', style: 'margin-top:6px' },
        el('button', { class: 'primary', onclick: async () => { try { const s = await Save.decode(paste.value); UI.closeModal(); Game.load(s); this.startGame(); UI.toast('Wczytano grę z kodu!', 'good'); } catch (e) { UI.toast('Ten kod jest niepoprawny lub niepełny.', 'bad'); Sound.play('error'); } } }, 'Wczytaj z kodu'),
        el('button', { onclick: () => Save.importFile(s => { UI.closeModal(); Game.load(s); this.startGame(); }) }, '⬆ Wczytaj plik (.txt / .json)'),
        el('button', { class: 'right', onclick: () => UI.closeModal() }, 'Zamknij'))));
  },
  loadSlot(i) {
    const s = Save.read(i); if (!s) { alertBox('Nie znaleziono zapisu.'); return; }
    const go = () => { Game.load(s); this.startGame(); };
    // zalogowany, a w chmurze jest nowsza gra (np. z telefonu) – zapytaj, żeby jej nie nadpisać
    if (i === 'auto' && Cloud.user && Cloud.remoteNewer()) {
      const m = Cloud.remote.meta;
      UI.modal(el('div', {}, el('h3', {}, '☁️ W chmurze jest nowszy zapis'),
        el('p', {}, `Na koncie ${Cloud.user.name} jest nowsza gra: `, el('b', {}, m.name), ` (dzień ${m.day}). Gra z tego urządzenia nadpisze ją przy następnym zapisie.`),
        el('div', { class: 'row wrap' },
          el('button', { onclick: () => { UI.closeModal(); Cloud.knownRemote = Cloud.remote.when; Cloud.persistSync(); go(); } }, 'Graj z tego urządzenia'),
          el('button', { class: 'primary right', onclick: () => { UI.closeModal(); Cloud.loadRemote(); } }, '☁️ Wczytaj z chmury'))));
      return;
    }
    go();
  },
  startGame() {
    U.$('#screen').innerHTML = '';
    UI.showGame(true);
    const h = AP[Game.s.hubs[0]];
    WorldMap.focus(h.lat, h.lon, 3);
    U.$('#tickerText').textContent = Game.s.news[0]?.msg || '';
    UI.open('map'); UI.render(true);
    if (Game.s.adminUnlocked) DevConsole.adminPanel(false);
    Tutorial.stop(false);
    if (Game.s.tutorial && !Game.s.tutorial.done) setTimeout(() => Tutorial.run(), 300);
  }
};
window.addEventListener('load', () => Main.init());
window.addEventListener('beforeunload', () => Save.autosave());
