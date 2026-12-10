/* ===== Konsola deweloperska + panel admina ===== */
const DevConsole = {
  history: [], hi: 0,
  init() {
    const box = U.$('#console'), inp = U.$('#consoleInput');
    U.$('#consoleBtn').onclick = () => this.toggle();
    document.addEventListener('keydown', e => {
      if ((e.key === '`' || e.key === '~' || e.key === 'F2') && e.target !== inp) { e.preventDefault(); this.toggle(); }
    });
    inp.addEventListener('keydown', e => {
      if (e.key === 'Enter') { const v = inp.value.trim(); inp.value = ''; if (v) { this.history.push(v); this.hi = this.history.length; this.exec(v); } }
      if (e.key === 'ArrowUp') { this.hi = Math.max(0, this.hi - 1); inp.value = this.history[this.hi] || ''; }
      if (e.key === 'ArrowDown') { this.hi = Math.min(this.history.length, this.hi + 1); inp.value = this.history[this.hi] || ''; }
      if (e.key === 'Escape') this.toggle(false);
      e.stopPropagation();
    });
    this.log('Konsola SkyBoss. Wpisz /help');
  },
  toggle(on) {
    const box = U.$('#console'); const show = on ?? box.classList.contains('hidden');
    box.classList.toggle('hidden', !show); if (show) U.$('#consoleInput').focus();
  },
  log(t, cls) { const l = U.$('#consoleLog'); const d = el('div', { style: cls === 'err' ? 'color:#ff8a80' : cls === 'ok' ? 'color:#fff59d' : '' }, t); l.append(d); l.scrollTop = l.scrollHeight; },
  exec(cmd) {
    this.log('> ' + cmd);
    const [name, ...args] = cmd.split(/\s+/);
    const admin = Game.s && Game.s.adminUnlocked;
    const needGame = () => { if (!Game.s) { this.log('Najpierw rozpocznij grę.', 'err'); return false; } return true; };
    const needAdmin = () => { if (!needGame()) return false; if (!Game.s.adminUnlocked) { this.log('Brak uprawnień. Najpierw aktywuj panel admina.', 'err'); return false; } return true; };
    switch (name.toLowerCase()) {
      case '/help':
        this.log('/help – pomoc\n/clear – wyczyść konsolę\n/save – szybki zapis (slot auto)\n/admin123 – panel admina\nPo aktywacji admina: /money <kwota>, /sat <0-100>, /skip <dni>, /fuel <cena>, /event <id> (wydarzenie, bez id = lista), /admin (otwórz panel)');
        break;
      case '/clear': U.$('#consoleLog').innerHTML = ''; break;
      case '/save': if (needGame()) { Save.autosave(); this.log('Zapisano.', 'ok'); } break;
      case '/admin123':
        if (!needGame()) break;
        Game.s.adminUnlocked = true; this.log('✔ Panel admina aktywny.', 'ok'); Sound.play('levelup'); this.adminPanel(true); break;
      case '/admin': if (needAdmin()) this.adminPanel(true); break;
      case '/money': if (needAdmin()) { const v = parseFloat(args[0]); if (isNaN(v)) return this.log('Użycie: /money 1000000', 'err'); Game.book('admin', v); this.log(`Dodano ${U.money(v)}`, 'ok'); Game.emit('change'); } break;
      case '/sat': if (needAdmin()) { Game.s.satisfaction = U.clamp(parseFloat(args[0]) || 0, 0, 100); this.log('Zadowolenie = ' + Game.s.satisfaction, 'ok'); Game.emit('change'); } break;
      case '/skip': if (needAdmin()) { const d = U.clamp(parseInt(args[0]) || 1, 1, 30); Game.advance(d * 1440); this.log(`Przewinięto ${d} dni.`, 'ok'); Game.emit('change'); } break;
      case '/fuel': if (needAdmin()) { Game.s.fuelPrice = U.clamp(parseFloat(args[0]) || BAL.FUEL_BASE, 0.1, 5); this.log('Paliwo = $' + Game.s.fuelPrice, 'ok'); } break;
      case '/event': if (needAdmin()) { if (!args[0]) { this.log('Wydarzenia: ' + Events.LIST.map(e => e.id).join(', ')); break; } this.log(Events.force(args[0]) ? '✔ Wydarzenie uruchomione.' : 'Nie da się teraz uruchomić tego wydarzenia (np. zła pora roku).', Events.LIST.some(e => e.id === args[0]) ? 'ok' : 'err'); } break;
      default: this.log('Nieznana komenda. Wpisz /help', 'err');
    }
  },
  adminPanel(show) {
    const p = U.$('#admin');
    if (!show) { p.classList.add('hidden'); return; }
    p.classList.remove('hidden'); p.innerHTML = '';
    const add = v => { Game.book('admin', v); Game.emit('change'); Sound.play('cash'); };
    const amt = el('input', { type: 'number', placeholder: 'kwota $', style: 'width:100%' });
    const sel = el('select', { style: 'width:100%' }, window.AIRCRAFT.filter(m => m.type === Game.mode).map(m => el('option', { value: m.id }, m.name)));
    const B = (label, fn) => el('button', { class: 'small', onclick: fn }, label);
    const F = (title, content, open) => Widgets.fold(title, content, open);
    p.append(
      el('div', { class: 'row' }, el('h3', { style: 'margin:0' }, '🛠️ Panel admina'), el('button', { class: 'small right', onclick: () => this.adminPanel(false) }, '✕')),
      F('💰 Gotówka', [
        el('div', { class: 'grid' }, [1e6, 10e6, 100e6, 1e9].map(v => B('+' + U.money(v), () => add(v)))),
        el('div', { class: 'row' }, amt, B('Dodaj', () => { const v = parseFloat(amt.value); if (!isNaN(v)) add(v); }))], true),
      F('⏱️ Czas i świat', el('div', { class: 'grid' },
        B('⏭ +1 dzień', () => { Game.advance(1440); Game.emit('change'); }),
        B('📅 +1 miesiąc', () => { Game.advance(BAL.DAYS_PER_MONTH * 1440); Game.emit('change'); }),
        B('☀️ Usuń pogodę', () => { Game.s.weather = []; Game.emit('change'); }),
        B('⛽ Tanie paliwo', () => { Game.s.fuelPrice = 0.5; Game.emit('change'); }),
        B('📰 Losowe wydarzenie', () => { for (let i = 0; i < 20; i++) { const e = U.pick(Events.LIST.filter(x => x.paper)); if (Events.force(e.id)) break; } }),
        B('⚔️ Wyrzuć AI z moich tras', () => { const n = Game.s.aiRoutes.length; Game.s.aiRoutes = Game.s.aiRoutes.filter(r => !Game.s.routes.some(m => AI.key(m.from, m.to) === r.k)); Game.toast(`Usunięto ${n - Game.s.aiRoutes.length} tras konkurencji`, 'good'); Game.emit('change'); }))),
      F('😍 Linia i personel', el('div', { class: 'grid' },
        B('😍 Zadowolenie 100%', () => { Game.s.satisfaction = 100; Game.emit('change'); }),
        B('⭐ Reputacja 100', () => { Game.s.reputation = 100; Game.emit('change'); }),
        B('🔧 Napraw flotę', () => { for (const a of Game.s.fleet) { a.condition = 100; if (a.status === 'broken' || a.status === 'maint') { a.status = 'ground'; a.readyT = Game.s.t; } } Game.emit('change'); }),
        B('🎓 Max piloci', () => { for (const pl of Game.s.pilots) { pl.skills = { earn: 5, speed: 5, service: 5 }; pl.training = null; } Game.emit('change'); }),
        B('👨‍✈️ Darmowy pilot', () => { Game.hirePilot(true); Game.emit('change'); }),
        B('🧑‍🔧 Darmowy personel', () => { Game.hireStaff('cabin', Math.max(0, Game.cabinRequired() - Game.s.staff.cabin.n), true); Game.hireStaff('mech', Math.max(0, Game.mechRequired() - Game.s.staff.mech.n), true); }),
        B('🔓 Pełna paleta', () => { Game.s.unlocks.palette = true; Game.toast('Paleta odblokowana', 'good'); }))),
      F('✈️ Darmowy samolot', el('div', { class: 'row' }, sel, B('Dodaj', () => Game.buyAircraft(sel.value, false, true)))));
  }
};
