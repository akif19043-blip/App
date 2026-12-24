/** Telefonu direksiyon gibi çevirme. Yerçekimi yönünden dönme açısı bulunur: yatık da dik de tutulsa aynı çalışır, eksen kilidi olmaz. */
const D = Math.PI / 180, wait = (ms) => new Promise((r) => setTimeout(r, ms));
export class Gyro {
  constructor() {
    this.live = false; this.raw = 0; this.ang = 0; this.zero = 0; this.state = 'idle'; this.at = 0;
    addEventListener('deviceorientation', (e) => { if (e.beta == null || e.gamma == null) return; this.raw = Gyro.roll(e.beta, e.gamma, screen.orientation?.angle ?? window.orientation ?? 90); if (!this.live) { this.live = true; this.ang = this.raw; this.center(); } this.state = 'ok'; this.at = performance.now(); });
    this.cp = window.claude?.use ? Promise.resolve(window.claude.use('permissions')).catch(() => null) : Promise.resolve(null);
  }
  /** beta, gamma, ekran açısı (derece) -> direksiyon açısı (derece, sağ +) */
  static roll(b, g, o) { b *= D; g *= D; o *= D; const x = -Math.cos(b) * Math.sin(g), y = Math.sin(b), r = x * Math.cos(o) - y * Math.sin(o); const u = x * Math.sin(o) + y * Math.cos(o), q = Math.max(.75, Math.hypot(r, u)); /* yatık tutuşta zayıflayan sinyali telafi eder */ return Math.asin(Math.max(-1, Math.min(1, -r / q))) / D; }
  /** şu anki tutuşu düz kabul et; en çok 20 derece kaydırır ki eğik başlanırsa tek yana kilitlenmesin */
  center() { this.zero = Math.max(-20, Math.min(20, this.raw)); }
  tick(dt) { this.ang += (this.raw - this.ang) * (1 - Math.exp(-dt * 20)); return this.ang - this.zero; }
  /** dokunuş içinden çağrılır. iOS kendi izin penceresini, barındıran sayfa da kendi iznini sorabilir. Sonuç: 'ok' | 'none' | 'denied' */
  async start() {
    if (this.live) return this.state = 'ok'; if (this.busy) return this.busy; const ask = globalThis.DeviceOrientationEvent?.requestPermission; const ios = ask ? ask.call(DeviceOrientationEvent).catch(() => 'error') : null; this.state = 'ask';
    this.busy = (async () => {
      let res = await ios; if (res !== 'denied') await wait(res === 'error' ? 0 : 500);
      if (!this.live && res !== 'denied') { const p = await Promise.race([this.cp, wait(4000).then(() => null)]); if (p) try { let s = await p.state?.('motion'); if (s && typeof s === 'object') s = s.motion ?? s.state; if (s !== 'unavailable' && s !== 'denied') { await p.request(['motion']); await wait(900); } else if (s === 'denied') res = 'denied'; } catch { } }
      if (!this.live) await wait(500); this.busy = null; return this.state = this.live ? 'ok' : res === 'denied' ? 'denied' : 'none';
    })(); return this.busy;
  }
}
