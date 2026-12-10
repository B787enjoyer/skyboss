/* ===== Dźwięki ===== */
const Sound = {
  files: ['click', 'tick', 'cash', 'purchase', 'error', 'notify', 'levelup', 'takeoff', 'landing', 'paper'],
  loops: {},
  pool: {}, enabled: true, flightSounds: true, volume: 0.6, musicOn: false, music: null, lastPlay: {},
  init() {
    for (const f of this.files) {
      const a = new Audio(`assets/sounds/${f}.wav`); a.preload = 'auto'; this.pool[f] = a;
    }
    this.music = new Audio('assets/sounds/ambient.wav'); this.music.loop = true; this.music.volume = 0.25;
    try {
      const s = JSON.parse(localStorage.getItem('as_sound') || '{}');
      if (s.enabled !== undefined) this.enabled = s.enabled;
      if (s.volume !== undefined) this.volume = s.volume;
      if (s.musicOn !== undefined) this.musicOn = s.musicOn;
      if (s.flightSounds !== undefined) this.flightSounds = s.flightSounds;
    } catch (e) { }
    // globalny dźwięk kliknięcia przycisków
    document.addEventListener('click', e => { if (e.target.closest('button')) this.play('click', 0.5); }, true);
    document.addEventListener('click', () => this.applyMusic(), { once: true });
  },
  persist() { try { localStorage.setItem('as_sound', JSON.stringify({ enabled: this.enabled, volume: this.volume, musicOn: this.musicOn, flightSounds: this.flightSounds })); } catch (e) { } },
  play(name, vol = 1, throttleMs = 60) {
    if (!this.enabled || !this.pool[name]) return;
    const now = performance.now();
    if (this.lastPlay[name] && now - this.lastPlay[name] < throttleMs) return;
    this.lastPlay[name] = now;
    const a = this.pool[name].cloneNode();
    a.volume = U.clamp(this.volume * vol, 0, 1);
    a.play().catch(() => { });
  },
  /* zapętlone tło (hangar, budowa) */
  loop(name, on, vol = 0.5) {
    let a = this.loops[name];
    if (on) {
      if (!a) { a = this.loops[name] = new Audio(`assets/sounds/${name}.wav`); a.loop = true; }
      a.volume = U.clamp(this.volume * vol, 0, 1);
      if (this.enabled) a.play().catch(() => { }); else a.pause();
    } else if (a) a.pause();
  },
  applyMusic() {
    if (!this.music) return;
    this.music.volume = 0.25 * this.volume;
    if (this.enabled && this.musicOn) this.music.play().catch(() => { }); else this.music.pause();
  }
};
