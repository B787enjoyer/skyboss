/* ===== Zapis i wczytywanie gry ===== */
const Save = {
  SLOTS: 3,
  key(slot) { return 'as_save_' + slot; },
  write(slot) {
    try {
      const data = JSON.stringify(Game.s);
      const meta = JSON.stringify({ name: Game.s.airline.name, day: U.gameDate(Game.s.t).day, cash: Game.s.cash, fleet: Game.s.fleet.length, when: Date.now() });
      localStorage.setItem(this.key(slot), data);
      localStorage.setItem(this.key(slot) + '_meta', meta);
      App.mirror(this.key(slot), data); App.mirror(this.key(slot) + '_meta', meta);
      return true;
    } catch (e) {
      Game.toast('Nie udało się zapisać (brak miejsca?) – użyj eksportu do pliku.', 'bad');
      return false;
    }
  },
  read(slot) { try { return JSON.parse(localStorage.getItem(this.key(slot))); } catch (e) { return null; } },
  meta(slot) { try { return JSON.parse(localStorage.getItem(this.key(slot) + '_meta')); } catch (e) { return null; } },
  remove(slot) { try { localStorage.removeItem(this.key(slot)); localStorage.removeItem(this.key(slot) + '_meta'); App.mirror(this.key(slot), ''); App.mirror(this.key(slot) + '_meta', ''); } catch (e) { } },
  autosave() { if (Game.s && this.write('auto') && (typeof Cloud !== 'undefined')) Cloud.queue(); },
  /* ---- kod zapisu (jak w Cookie Clickerze) ---- */
  async encode(state = Game.s) {
    const json = JSON.stringify(state);
    const bytes = new TextEncoder().encode(json);
    let out, tag = 'SKYBOSS1';
    if (window.CompressionStream) {
      try {
        const cs = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
        out = new Uint8Array(await new Response(cs).arrayBuffer()); tag = 'SKYBOSS2';
      } catch (e) { out = bytes; }
    } else out = bytes;
    let bin = ''; for (let i = 0; i < out.length; i += 0x8000) bin += String.fromCharCode.apply(null, out.subarray(i, i + 0x8000));
    return `${tag}|${btoa(bin)}|END`;
  },
  async decode(text) {
    text = String(text).trim();
    if (text.startsWith('{')) return JSON.parse(text);           // stary eksport JSON
    const m = text.replace(/\s+/g, '').match(/^(SKYBOSS[12])\|([A-Za-z0-9+/=]+)\|END$/);
    if (!m) throw new Error('Niepoprawny kod');
    const bin = atob(m[2]); const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    let raw = bytes;
    if (m[1] === 'SKYBOSS2') raw = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    const s = JSON.parse(new TextDecoder().decode(raw));
    if (!s.airline) throw new Error('Brak danych linii');
    return s;
  },
  async exportFile() {
    const code = await this.encode();
    const name = `SkyBoss_${Game.s.airline.name.replace(/[^\w\-]+/g, '_')}_dzien${U.gameDate(Game.s.t).day}.txt`;
    if (App.saveFile(name, code)) return;
    const blob = new Blob([code], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  },
  importFile(cb) {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.txt,.json,text/plain,application/json';
    inp.onchange = () => {
      const f = inp.files[0]; if (!f) return;
      const rd = new FileReader();
      rd.onload = async () => { try { cb(await this.decode(rd.result)); } catch (e) { alertBox('To nie jest poprawny plik zapisu SkyBoss.'); } };
      rd.readAsText(f);
    };
    inp.click();
  }
};
