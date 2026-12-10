/* ===== Tryb aplikacji (Android WebView) i obsługa telefonu =====
   W aplikacji Android dostępny jest most `window.SkyBossApp` (copy, saveFile, share, exit, toast).
   W przeglądarce wszystko działa bez niego.                                                      */
const App = {
  native: null,
  get isApp() { return !!this.native; },
  init() {
    this.native = window.SkyBossApp || null;
    document.documentElement.classList.toggle('app', this.isApp);
    this.restoreMirror();
    if (location.protocol === 'https:' && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
    if (matchMedia('(pointer: coarse)').matches) document.documentElement.classList.add('touch');
    // przeglądarka mobilna: wstrzymanie, gdy karta znika
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.onPause(); else this.onResume(); });
    // blokada przypadkowego zoomu przeglądarki (iOS ignoruje user-scalable=no)
    document.addEventListener('gesturestart', e => e.preventDefault());
    document.addEventListener('dblclick', e => { if (!e.target.closest('canvas')) e.preventDefault(); });
  },
  /* ---- kopia zapisów w pamięci aplikacji (Android) ----
     Po aktualizacji gra startuje z innego folderu; gdyby przeglądarka WebView nie widziała
     starych danych, odtwarzamy je z tej kopii. */
  MIRROR: ['as_save_auto', 'as_save_auto_meta', 'as_save_1', 'as_save_1_meta', 'as_save_2', 'as_save_2_meta', 'as_save_3', 'as_save_3_meta', 'skyboss_cloud', 'skyboss_cloud_sync'],
  mirror(key, value) { try { if (this.native && this.native.store) this.native.store(key, value == null ? '' : value); } catch (e) { } },
  restoreMirror() {
    if (!this.native || !this.native.load) return;
    let n = 0;
    for (const k of this.MIRROR) {
      try { if (localStorage.getItem(k) === null) { const v = this.native.load(k); if (v) { localStorage.setItem(k, v); n++; } } } catch (e) { }
    }
    if (n) console.log('SkyBoss: odtworzono zapisy z kopii aplikacji', n);
  },
  /* ---- schowek i pliki ---- */
  async copy(text) {
    if (this.native && this.native.copy) { this.native.copy(text); return true; }
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { }
    try { const t = el('textarea', { style: 'position:fixed;opacity:0' }); t.value = text; document.body.append(t); t.select(); const ok = document.execCommand('copy'); t.remove(); return ok; } catch (e) { return false; }
  },
  /* zwraca true, jeśli zapis obsłużyła aplikacja */
  saveFile(name, text) {
    if (!this.native || !this.native.saveFile) return false;
    const res = this.native.saveFile(name, text);
    if (res) UI.toast(`Zapisano plik: ${res}`, 'good'); else UI.toast('Nie udało się zapisać pliku', 'bad');
    return true;
  },
  share(text) { if (this.native && this.native.share) { this.native.share(text); return true; } if (navigator.share) { navigator.share({ title: 'SkyBoss – kod zapisu', text }).catch(() => { }); return true; } return false; },
  canShare() { return !!((this.native && this.native.share) || navigator.share); },
  /* ---- cykl życia aplikacji ---- */
  paused: false,
  onPause() {
    if (this.paused) return; this.paused = true;
    try { if (Game.s) { Save.autosave(); if ((typeof Cloud !== 'undefined')) Cloud.queue(true); } } catch (e) { }
    this.wasMusic = Sound.music && !Sound.music.paused;
    try { if (Sound.music) Sound.music.pause(); for (const k in Sound.loops) Sound.loops[k].pause(); } catch (e) { }
  },
  onResume() {
    if (!this.paused) return; this.paused = false;
    try { if (this.wasMusic) Sound.applyMusic(); if (View3D.active && View3D.active.opts.sound) Sound.loop(View3D.active.opts.sound, true, View3D.active.opts.soundVol || 0.5); } catch (e) { }
  },
  /* ---- przycisk Wstecz (Android). true = obsłużone przez grę ---- */
  back() {
    const vis = id => { const e = document.getElementById(id); return e && !e.classList.contains('hidden'); };
    if (vis('modal')) { UI.closeModal(); return true; }
    if (vis('paper')) { Paper.next(); return true; }
    if (View3D.active) { View3D.close(); return true; }
    if (vis('console')) { DevConsole.toggle(false); return true; }
    if (vis('admin')) { U.$('#admin').classList.add('hidden'); return true; }
    if (Game.s && U.$('#screen').children.length === 0) {
      if (vis('infobox')) { WorldMap.selected = null; U.$('#infobox').classList.add('hidden'); return true; }
      if (UI.tab !== 'map') { UI.open('map'); return true; }
      confirmBox('Zapisać i wyjść z gry?', () => { Save.autosave(); this.exit(); }, 'Wyjdź');
      return true;
    }
    if (U.$('.wizard')) { Main.menu(); return true; }
    return false;   // menu główne – aplikacja się zamknie
  },
  exit() { if (this.native && this.native.exit) this.native.exit(); },

  /* ---- aktualizacje przez internet ----
     Aplikacja Android sama pobiera nowe pliki gry z GitHub Pages (Updater.java) i woła updateReady().
     Przeglądarka: wersja online jest zawsze najnowsza; kopia z pliku pokazuje info o nowej wersji. */
  WEB: 'https://b787enjoyer.github.io/skyboss/',
  info() { try { return this.native && this.native.info ? JSON.parse(this.native.info()) : null; } catch (e) { return null; } },
  booted() { try { if (this.native && this.native.booted) this.native.booted(); } catch (e) { } this.checkWeb(); },
  banner(id, html, btn, onClick) {
    let b = document.getElementById(id);
    if (b) b.remove();
    b = el('div', { id, class: 'updbar' }, el('span', { class: 'grow' }, html), el('button', { class: 'primary small', onclick: onClick }, btn), el('button', { class: 'small ghost', title: 'Później', onclick: () => b.remove() }, '✕'));
    document.body.append(b);
  },
  updateReady(v) {
    this.banner('updbar', `⬇️ Pobrano aktualizację gry ${v}.`, 'Uruchom ponownie', () => {
      try { if (Game.s) Save.autosave(); if (typeof Cloud !== 'undefined') Cloud.flush(); } catch (e) { }
      setTimeout(() => this.native.reload(), 300);
    });
  },
  apkAvailable(v, url) {
    this.banner('apkbar', `📲 Jest nowa wersja aplikacji (${v}). Pobierz i zainstaluj ją na tę starą.`, 'Pobierz', () => { if (this.native && this.native.openUrl) this.native.openUrl(url); else window.open(url, '_blank'); });
  },
  async checkWeb(manual) {
    if (this.isApp) { if (manual && this.native.checkUpdates) { this.native.checkUpdates(); UI.toast('Sprawdzam aktualizacje…'); } return; }
    if (!/^(file:|https:)$/.test(location.protocol)) return;
    try {
      const r = await fetch(this.WEB + 'version.json?t=' + Date.now(), { cache: 'no-store' });
      const v = await r.json();
      if (v.build > Main.BUILD) {
        if (location.href.startsWith(this.WEB)) this.banner('updbar', `⬇️ Jest nowa wersja gry ${v.version}.`, 'Odśwież', () => { try { if (Game.s) Save.autosave(); } catch (e) { } location.reload(); });
        else this.banner('updbar', `⬇️ Jest nowa wersja gry ${v.version}. Wersja online zawsze jest najnowsza.`, 'Graj online', () => window.open(this.WEB, '_blank'));
      } else if (manual) UI.toast(`Masz najnowszą wersję (${Main.VERSION}).`, 'good');
    } catch (e) { if (manual) UI.toast('Brak połączenia – nie mogę sprawdzić aktualizacji.', 'bad'); }
  },
  versionText() {
    const i = this.info();
    let t = `SkyBoss ${Main.VERSION} (kompilacja ${Main.BUILD})`;
    if (i) t += ` · aplikacja ${i.apk}${i.downloaded ? ' · pobrana z internetu' : ' · wbudowana'}`;
    return t;
  }
};
