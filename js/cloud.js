/* ===== Konta graczy i zapis w chmurze (Supabase) =====
   Logowanie: nazwa użytkownika + hasło (pod spodem e-mail nazwa@skyboss.game).
   Gra działa offline; zapis czeka w kolejce i wysyła się, gdy wróci internet. */
const Cloud = {
  URL: 'https://lajdtxasstvfsouxdcid.supabase.co',
  KEY: 'sb_publishable_LzkNHrI5gpN-8PGsNKcWqg_gWqrhBKz',
  DOMAIN: 'skyboss.game',
  LS: 'skyboss_cloud', LS_SYNC: 'skyboss_cloud_sync',
  session: null, user: null,
  state: 'idle',            // idle | sending | ok | offline | error
  lastSync: 0, pending: false, remote: null, remoteChecked: false,
  timer: null, sendAt: 0,

  init() {
    try { const s = JSON.parse(localStorage.getItem(this.LS) || 'null'); if (s && s.user) { this.session = s; this.user = s.user; } } catch (e) { }
    try { const y = JSON.parse(localStorage.getItem(this.LS_SYNC) || '{}'); this.pending = !!y.pending; this.lastSync = y.lastSync || 0; this.knownRemote = y.knownRemote || 0; } catch (e) { }
    window.addEventListener('online', () => this.flush());
    setInterval(() => { if (this.pending && navigator.onLine !== false) this.flush(); }, 30000);
    if (this.user) this.flush();
  },
  persistSync() { try { const v = JSON.stringify({ pending: this.pending, lastSync: this.lastSync, knownRemote: this.knownRemote || 0 }); localStorage.setItem(this.LS_SYNC, v); App.mirror(this.LS_SYNC, v); } catch (e) { } },
  persist() { try { const v = this.session ? JSON.stringify(this.session) : null; if (v) localStorage.setItem(this.LS, v); else localStorage.removeItem(this.LS); App.mirror(this.LS, v || ''); } catch (e) { } },

  /* ---------- HTTP ---------- */
  async req(path, opt = {}, auth = true) {
    const h = Object.assign({ apikey: this.KEY, 'Content-Type': 'application/json' }, opt.headers || {});
    if (auth) { await this.ensureToken(); if (this.session) h.Authorization = 'Bearer ' + this.session.access_token; }
    let r;
    try { r = await fetch(this.URL + path, Object.assign({}, opt, { headers: h })); }
    catch (e) { const err = new Error('offline'); err.offline = true; throw err; }
    let body = null; const txt = await r.text(); try { body = txt ? JSON.parse(txt) : null; } catch (e) { body = txt; }
    if (!r.ok) {
      if (r.status === 401 && auth && !opt._retried && this.session) {   // token wygasł – odśwież i spróbuj jeszcze raz
        this.session.expires_at = 0; return this.req(path, Object.assign({}, opt, { _retried: true }), auth);
      }
      const err = new Error((body && (body.msg || body.message || body.error_description || body.error)) || ('HTTP ' + r.status)); err.status = r.status; err.code = body && (body.error_code || body.code); throw err;
    }
    return body;
  },
  async ensureToken() {
    const s = this.session; if (!s) return;
    if (s.expires_at && Date.now() / 1000 < s.expires_at - 60) return;
    if (this._refreshing) return this._refreshing;
    this._refreshing = (async () => {
      try {
        const d = await this.req('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: s.refresh_token }) }, false);
        this.setSession(d, s.user.name);
      } catch (e) {
        if (!e.offline && e.status >= 400 && e.status < 500) { this.session = null; this.user = null; this.persist(); Game.toast && Game.toast('☁️ Sesja wygasła – zaloguj się ponownie.', 'bad'); }
      } finally { this._refreshing = null; }
    })();
    return this._refreshing;
  },
  setSession(d, name) {
    const u = d.user || {};
    name = (u.user_metadata && u.user_metadata.username) || name;
    this.session = { access_token: d.access_token, refresh_token: d.refresh_token, expires_at: d.expires_at || (Date.now() / 1000 + (d.expires_in || 3600)), user: { id: u.id || (this.user && this.user.id), name } };
    this.user = this.session.user; this.persist();
  },

  /* ---------- konto ---------- */
  cleanName(n) { return String(n || '').trim(); },
  validName(n) { return /^[A-Za-z0-9_.\-]{3,20}$/.test(n); },
  email(n) { return n.toLowerCase() + '@' + this.DOMAIN; },
  errPl(e) {
    if (e.offline) return 'Brak połączenia z internetem.';
    const m = (e.message || '').toLowerCase();
    if (m.includes('invalid login')) return 'Zła nazwa użytkownika lub hasło.';
    if (m.includes('already') || e.code === 'user_already_exists') return 'Ta nazwa jest już zajęta.';
    if (m.includes('password') && m.includes('6')) return 'Hasło musi mieć co najmniej 6 znaków.';
    if (m.includes('weak')) return 'Hasło jest za słabe.';
    if (m.includes('email not confirmed')) return 'Konto czeka na potwierdzenie (wyłącz „Confirm email” w Supabase).';
    if (m.includes('rate limit') || e.status === 429) return 'Za dużo prób – odczekaj chwilę.';
    if (m.includes('signups not allowed')) return 'Rejestracja jest wyłączona.';
    return 'Błąd: ' + e.message;
  },
  async register(name, pass) {
    name = this.cleanName(name);
    if (!this.validName(name)) throw new Error('Nazwa: 3–20 znaków (litery, cyfry, _ . -).');
    if (String(pass).length < 6) throw new Error('Hasło musi mieć co najmniej 6 znaków.');
    let d;
    try { d = await this.req('/auth/v1/signup', { method: 'POST', body: JSON.stringify({ email: this.email(name), password: pass, data: { username: name } }) }, false); }
    catch (e) { throw new Error(this.errPl(e)); }
    if (!d || !d.access_token) {
      // gdy włączone potwierdzanie e-maili, signup nie zwraca sesji – spróbuj się zalogować
      return this.login(name, pass);
    }
    this.setSession(d, name); this.afterLogin(true);
    return this.user;
  },
  async login(name, pass) {
    name = this.cleanName(name);
    if (!name || !pass) throw new Error('Wpisz nazwę i hasło.');
    let d;
    try { d = await this.req('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email: this.email(name), password: pass }) }, false); }
    catch (e) { throw new Error(this.errPl(e)); }
    this.setSession(d, name); this.afterLogin(false);
    return this.user;
  },
  logout() {
    const s = this.session;
    if (s) this.req('/auth/v1/logout', { method: 'POST' }).catch(() => { });
    this.session = null; this.user = null; this.remote = null; this.remoteChecked = false; this.pending = false; this.knownRemote = 0; this.persist(); this.persistSync();
  },
  async changePassword(pass) {
    if (String(pass).length < 6) throw new Error('Hasło musi mieć co najmniej 6 znaków.');
    try { await this.req('/auth/v1/user', { method: 'PUT', body: JSON.stringify({ password: pass }) }); }
    catch (e) { throw new Error(this.errPl(e)); }
  },
  afterLogin(isNew) {
    this.remote = null; this.remoteChecked = false; this.knownRemote = 0;
    this.fetchRemote().then(() => {
      if (Game.s) {
        // trwa gra: jeśli w chmurze nic nie ma – wyślij od razu; jeśli jest – zapytaj
        if (!this.remote) this.queue(true);
        else this.askConflict();
      }
      if (!Game.s && typeof Main !== 'undefined' && !U.$('#screen').querySelector('.wizard')) Main.menu();
    }).catch(() => { });
  },

  /* ---------- zapis w chmurze ---------- */
  async fetchRemote() {
    if (!this.user) return null;
    const rows = await this.req(`/rest/v1/saves?select=data,game_day,updated_at,username&user_id=eq.${this.user.id}`);
    const r = rows && rows[0];
    this.remoteChecked = true;
    if (!r) { this.remote = null; return null; }
    let meta = null;
    try { const s = await Save.decode(r.data); meta = { name: s.airline.name, day: U.gameDate(s.t).day, cash: s.cash, fleet: s.fleet.length, state: s }; } catch (e) { }
    this.remote = { when: Date.parse(r.updated_at), meta, data: r.data };
    return this.remote;
  },
  /* czy zapis w chmurze jest nowszy niż to, co mamy na tym urządzeniu */
  remoteNewer() {
    if (!this.remote || !this.remote.meta) return false;
    const local = Save.meta('auto');
    if (!local) return true;
    if (this.knownRemote && this.remote.when <= this.knownRemote) return false; // to my go wysłaliśmy
    return this.remote.when > (local.when || 0) + 5000;
  },
  askConflict() {
    if (!this.remote || !this.remote.meta) return;
    const m = this.remote.meta;
    UI.modal(el('div', {}, el('h3', {}, '☁️ Zapis w chmurze'),
      el('p', {}, 'Na Twoim koncie jest już zapis gry:'),
      el('div', { class: 'card small' }, el('b', {}, m.name), ` · dzień ${m.day} · ${U.money(m.cash)} · ${m.fleet} samol.`),
      el('p', { class: 'small muted' }, 'Możesz wczytać grę z chmury albo nadpisać ją obecną grą z tego urządzenia.'),
      el('div', { class: 'row wrap' },
        el('button', { onclick: () => { UI.closeModal(); this.queue(true); UI.toast('☁️ Obecna gra trafi do chmury.', 'good'); } }, '⬆ Zostaw tę grę'),
        el('button', { class: 'primary right', onclick: () => { UI.closeModal(); this.loadRemote(); } }, '⬇ Wczytaj z chmury'))));
  },
  loadRemote() {
    if (!this.remote || !this.remote.meta) { UI.toast('Brak zapisu w chmurze.', 'bad'); return; }
    this.knownRemote = this.remote.when; this.persistSync();
    Game.load(JSON.parse(JSON.stringify(this.remote.meta.state)));
    Main.startGame(); Save.autosave();
    UI.toast('☁️ Wczytano grę z chmury!', 'good');
  },
  /* wołane przy każdym autozapisie */
  queue(now) {
    if (!this.user || !Game.s) return;
    this.pending = true; this.persistSync();
    const delay = now ? 0 : 20000;   // nie częściej niż co ~20 s
    const at = Date.now() + delay;
    if (this.timer && this.sendAt <= at) return;
    clearTimeout(this.timer); this.sendAt = at;
    this.timer = setTimeout(() => { this.timer = null; this.flush(); }, delay);
  },
  async flush() {
    if (!this.user || this._sending) return;
    const st = Game.s || Save.read('auto');
    if (!this.pending || !st) return;
    this._sending = true; this.state = 'sending'; this.redrawStatus();
    try {
      const code = await Save.encode(st);
      const body = { user_id: this.user.id, username: this.user.name, data: code, game_day: U.gameDate(st.t).day, updated_at: new Date().toISOString() };
      await this.req('/rest/v1/saves?on_conflict=user_id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(body) });
      this.pending = false; this.lastSync = Date.now(); this.knownRemote = Date.parse(body.updated_at); this.state = 'ok';
      this.remote = null;   // przy następnym otwarciu menu pobierze świeże dane
    } catch (e) {
      this.state = e.offline ? 'offline' : 'error'; this.lastErr = e.message;
    } finally { this._sending = false; this.persistSync(); this.redrawStatus(); }
  },
  /* przy zamykaniu karty – szybka wysyłka bez czekania na odpowiedź */
  flushBeacon() {
    if (!this.user || !this.pending || !Game.s || !this.session) return;
    this.flush();
  },
  statusText() {
    if (!this.user) return '';
    const t = this.lastSync ? new Date(this.lastSync).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' }) : null;
    if (this.state === 'sending') return 'Wysyłanie…';
    if (this.state === 'offline' || (this.pending && navigator.onLine === false)) return 'Brak internetu – wyślę później.';
    if (this.state === 'error') return 'Nie udało się wysłać – spróbuję ponownie.';
    if (this.pending) return 'Czeka na wysłanie…';
    return t ? `Zsynchronizowano o ${t}.` : 'Gotowe.';
  },
  redrawStatus() { document.querySelectorAll('.cloudstatus').forEach(e => e.textContent = this.statusText()); },

  /* ---------- interfejs ---------- */
  panel(redraw) {
    const wrap = el('div', { class: 'cloudpanel' });
    if (this.user) {
      const pass = el('input', { type: 'password', placeholder: 'Nowe hasło (min. 6 znaków)', autocomplete: 'new-password' });
      const remoteBox = el('div', { class: 'small muted' }, 'Sprawdzam zapis w chmurze…');
      const showRemote = () => {
        remoteBox.innerHTML = '';
        if (!this.remote || !this.remote.meta) { remoteBox.append('W chmurze nie ma jeszcze zapisu.'); return; }
        const m = this.remote.meta;
        remoteBox.append(el('div', { class: 'slot' }, el('div', { class: 'grow' }, el('b', {}, '☁️ W chmurze'), el('div', { class: 'small muted' }, `${m.name} · dzień ${m.day} · ${U.money(m.cash)} · ${new Date(this.remote.when).toLocaleString('pl-PL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`)),
          el('button', { class: 'small', onclick: () => confirmBox('Wczytać grę z chmury? Obecna gra na tym urządzeniu zostanie zastąpiona.', () => this.loadRemote(), 'Wczytaj') }, '⬇ Wczytaj')));
      };
      this.fetchRemote().then(showRemote).catch(e => { remoteBox.textContent = e.offline ? 'Brak internetu – nie mogę sprawdzić chmury.' : 'Nie udało się pobrać zapisu z chmury.'; });
      wrap.append(
        el('div', { class: 'card' },
          el('div', { class: 'row' }, el('div', { class: 'avatar' }, this.user.name[0].toUpperCase()), el('div', { class: 'grow' }, el('b', {}, this.user.name), el('div', { class: 'small muted cloudstatus' }, this.statusText()))),
          el('p', { class: 'small muted' }, 'Gra zapisuje się w chmurze automatycznie. Zaloguj się tym samym kontem na komputerze i telefonie, a zapis będzie na obu. Bez internetu grasz normalnie – zapis wyśle się, gdy wróci połączenie.'),
          el('div', { class: 'row wrap' },
            Game.s ? el('button', { class: 'primary small', onclick: () => { this.queue(true); } }, '⬆ Wyślij teraz') : null,
            el('button', { class: 'small danger right', onclick: () => confirmBox('Wylogować? Gra na tym urządzeniu zostanie, ale przestanie się synchronizować.', () => { this.logout(); redraw && redraw(); }, 'Wyloguj') }, '🚪 Wyloguj'))),
        el('div', { class: 'card' }, remoteBox),
        Widgets.fold('🔒 Zmień hasło', el('div', {}, pass, el('div', { class: 'row', style: 'margin-top:6px' }, el('button', { class: 'small primary right', onclick: async () => { try { await this.changePassword(pass.value); pass.value = ''; UI.toast('Hasło zmienione.', 'good'); } catch (e) { UI.toast(e.message, 'bad'); } } }, 'Zmień hasło'))), false));
      return wrap;
    }
    let mode = 'login';
    const name = el('input', { type: 'text', placeholder: 'Nazwa użytkownika', autocomplete: 'username', autocapitalize: 'off', spellcheck: 'false', maxlength: 20 });
    const pass = el('input', { type: 'password', placeholder: 'Hasło', autocomplete: 'current-password' });
    const pass2 = el('input', { type: 'password', placeholder: 'Powtórz hasło', autocomplete: 'new-password' });
    const msg = el('div', { class: 'small cloudmsg' });
    const btn = el('button', { class: 'primary' });
    const tabs = el('div', { class: 'tabs' });
    const form = el('div', { class: 'cloudform' });
    const draw = () => {
      tabs.innerHTML = '';
      [['login', 'Zaloguj się'], ['register', 'Załóż konto']].forEach(([k, t]) => tabs.append(el('button', { class: mode === k ? 'on' : '', onclick: () => { mode = k; msg.textContent = ''; draw(); } }, t)));
      form.innerHTML = '';
      pass.autocomplete = mode === 'login' ? 'current-password' : 'new-password';
      btn.textContent = mode === 'login' ? 'Zaloguj się' : 'Załóż konto';
      form.append(el('label', {}, 'Nazwa użytkownika'), name, el('label', {}, 'Hasło'), pass, mode === 'register' ? el('label', {}, 'Powtórz hasło') : null, mode === 'register' ? pass2 : null,
        mode === 'register' ? el('p', { class: 'small muted' }, 'Nazwa: 3–20 znaków (litery, cyfry, _ . -). Hasło: min. 6 znaków. Nie podajemy e-maila – zapamiętaj hasło, bo nie da się go odzyskać.') : null,
        msg, el('div', { class: 'row' }, btn));
    };
    const go = async () => {
      msg.className = 'small cloudmsg'; msg.textContent = '';
      if (mode === 'register' && pass.value !== pass2.value) { msg.classList.add('bad'); msg.textContent = 'Hasła się różnią.'; return; }
      btn.disabled = true; btn.textContent = '⏳ Chwila…';
      try {
        if (mode === 'login') await this.login(name.value, pass.value); else await this.register(name.value, pass.value);
        UI.toast(`☁️ Witaj, ${this.user.name}!`, 'good'); Sound.play && Sound.play('notify', 0.5);
        redraw && redraw();
      } catch (e) { msg.classList.add('bad'); msg.textContent = e.message; btn.disabled = false; btn.textContent = mode === 'login' ? 'Zaloguj się' : 'Załóż konto'; }
    };
    btn.onclick = go;
    [name, pass, pass2].forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter') go(); }));
    draw();
    wrap.append(el('div', { class: 'card' }, el('p', { class: 'small muted' }, '☁️ Konto zapisuje Twoją grę w internecie. Zaloguj się na komputerze i na telefonie tym samym kontem – zawsze grasz dalej tam, gdzie skończyłeś.'), tabs, form));
    return wrap;
  },
  dialog() {
    const box = el('div', {});
    const draw = () => { box.innerHTML = ''; box.append(el('h3', {}, '👤 Konto'), this.panel(draw), el('div', { class: 'row' }, el('button', { class: 'right', onclick: () => { UI.closeModal(); if (!Game.s) Main.menu(); } }, 'Zamknij'))); };
    draw(); UI.modal(box);
  },
  /* przycisk/wiersz w menu głównym */
  menuRow() {
    const box = el('div', { class: 'cloudrow' });
    const draw = () => {
      box.innerHTML = '';
      if (!this.user) { box.append(el('button', { onclick: () => this.dialog() }, '👤 Zaloguj się (zapis w chmurze)')); return; }
      if (this.remote && this.remoteNewer()) {
        const m = this.remote.meta;
        const loc = box.parentNode && box.parentNode.querySelector(':scope > button.primary'); if (loc) loc.classList.remove('primary');
        box.append(el('button', { class: 'primary', onclick: () => this.loadRemote() }, `☁️ Kontynuuj z chmury – ${m.name} (dzień ${m.day})`));
      }
      box.append(el('button', { class: 'small ghost', onclick: () => this.dialog() }, `👤 ${this.user.name} · `, el('span', { class: 'cloudstatus' }, this.statusText())));
    };
    draw();
    if (this.user) this.fetchRemote().then(draw).catch(() => { });
    return box;
  }
};
