// Skyline GT-R fizik modeli: iki akslı lastik modeli + sürtünme elipsi + yük transferi + ATTESA benzeri AWD
const G = 9.81, M = 1560, LF = 1.20, LR = 1.465, WB = LF + LR, IZ = 2750, CGH = .47, RW = .3265;
const GEAR = [-3.28, 0, 3.827, 2.360, 1.685, 1.312, 1.000, .793], FD = 3.545;
const TQ = [[0, 120], [1000, 190], [2000, 270], [3000, 395], [3600, 480], [4400, 520], [5500, 512], [6400, 480], [7200, 430], [8000, 350], [8400, 150]];
const torque = (r) => { for (let i = 1; i < TQ.length; i++) if (r < TQ[i][0]) { const a = TQ[i - 1], b = TQ[i]; return a[1] + (b[1] - a[1]) * (r - a[0]) / (b[0] - a[0]); } return 0; };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const REDLINE = 8000;
export class CarBody {
  constructor(city) { this.city = city; this.tune = { power: 1, grip: 1 }; this.asst = { tc: true, abs: true, stm: true, auto: true, steer: true }; this.reset(0, 0, 0); }
  reset(x, z, a) { Object.assign(this, { x, z, a, vx: 0, vz: 0, w: 0, steer: 0, gear: 2, rpm: 1000, boost: 0, shiftT: 0, ax: 0, ay: 0, y: 0, vy: 0, roll: 0, pitch: 0, slipF: 0, slipR: 0, spin: 0, spinR: 0, sp: 0, brake: 0, thr: 0, lastGear: 2, wheelspin: 0, hitK: 0, lat: 0, fwd: 0, surf: [0, 0], curb: 0 }); }
  save() { const o = {}; for (const k of ['x', 'z', 'a', 'vx', 'vz', 'w', 'steer', 'gear', 'rpm', 'boost', 'ax', 'ay', 'y', 'roll', 'pitch', 'spin', 'spinR', 'sp', 'fwd', 'lat']) o[k] = this[k]; return o; }
  load(o) { Object.assign(this, o); }
  update(dt, inp, wet) { const n = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / n; this.hitK *= Math.exp(-dt * 8); this.events = this.events || {}; for (let i = 0; i < n; i++) this.step(h, inp, wet); this.visual(dt); }
  step(dt, inp, wet) {
    const c = Math.cos(this.a), s = Math.sin(this.a); let f = this.vx * c + this.vz * s, l = -this.vx * s + this.vz * c; const v = Math.hypot(f, l), av = Math.abs(f);
    // --- yüzey
    const sf = this.city.surface(this.x + c * LF, this.z + s * LF), sr = this.city.surface(this.x - c * LR, this.z - s * LR); const gr = (q) => q === 0 ? 1 : q === 120 ? .56 : .90; const base = 1.34 * this.tune.grip * (1 - .27 * wet); const muF = base * gr(sf), muR = base * gr(sr) * 1.035; if ((sf !== 0) !== (this.surf[0] !== 0) && v > 4) { this.vy += .35 + v * .012; this.curb = 1; } this.surf = [sf, sr];
    // --- direksiyon: hıza göre kavrama sınırına ölçeklenir + kayarken karşı direksiyon desteği
    const mx = Math.min(.60, WB * base * G / Math.max(v * v, 1) * 1.08 + .085); let tgt = inp.steer * mx; if (this.asst.steer && f > 6) tgt += clamp(Math.atan2(l, f) * .72, -.45, .45); const rate = (Math.abs(tgt) < Math.abs(this.steer) ? 5.2 : 3.4) * dt; this.steer += clamp(tgt - this.steer, -rate, rate);
    // --- yükler
    const df = .62 * v * v; const FzF = clamp(M * G * LR / WB - M * this.ax * CGH / WB + df * .42, 1500, 14000), FzR = clamp(M * G * LF / WB + M * this.ax * CGH / WB + df * .58, 1500, 14000);
    // --- motor & vites
    let thr = inp.thr, brk = inp.brk; if (this.gear === 0) { thr = inp.brk; brk = f < -.5 ? inp.thr : 0; if (inp.thr > .1 && f > -1.2) this.gear = 2; } else if (f < 1.2 && inp.brk > .2 && inp.thr < .1) { this.gear = 0; }
    this.thr = thr; this.brake = brk; const ratio = GEAR[this.gear] * FD, wr = Math.abs(f) / RW * 60 / 6.2832 * (1 + this.wheelspin * .25); let rpm = Math.max(950, wr * Math.abs(ratio)); if (this.gear <= 2 && rpm < 3600 * thr) rpm = Math.max(rpm, 950 + 2900 * thr); if (this.shiftT > 0) { this.shiftT -= dt; rpm = this.rpm; thr *= .05; }
    this.rpm += (Math.min(rpm, 8300) - this.rpm) * Math.min(1, dt * 22); this.boost += ((thr > .3 && this.rpm > 2600 ? clamp((this.rpm - 2200) / 2200, 0, 1) * thr : 0) - this.boost) * dt * (thr > .3 ? 3.6 : 7);
    if (this.asst.auto && this.gear >= 2 && this.shiftT <= 0) { if (this.rpm > 7650 && this.gear < 7 && f > 4) this.shift(1); else if (this.gear > 2) { const lo = av / RW * 9.549 * GEAR[this.gear - 1] * FD; if (lo < (thr > .5 ? 6500 : 4300)) this.shift(-1); } }
    let drv = this.rpm >= 8250 ? 0 : torque(this.rpm) * (.52 + .48 * this.boost) * 1.30 * this.tune.power * ratio * .86 / RW * thr; if (this.gear === 0) drv = Math.max(drv, -5200); if (thr < .05 && this.gear > 0) drv -= Math.sign(f) * Math.min(av * 90, 520 + this.rpm * .05 * GEAR[this.gear]);
    // --- lastik kuvvetleri
    const aF = f > 0 || av > 2 ? Math.atan2(l + this.w * LF, Math.max(av, 1.2)) - this.steer * Math.sign(f || 1) : 0, aR = Math.atan2(l - this.w * LR, Math.max(av, 1.2)); const mf = muF * FzF, mr = muR * FzR * (inp.hb && f > 2 ? .46 : 1); const cur = (a, B) => Math.sin(1.42 * Math.atan(B * a - .25 * (B * a - Math.atan(B * a))));
    let fyF = -mf * cur(aF, 11.5), fyR = -mr * cur(aR, 12.5); const slip = clamp((Math.abs(aR) - .05) * 7, 0, 1), sF = .06 + .40 * slip; let fxF = drv * sF, fxR = drv * (1 - sF); const bk = brk * 1.28 * M * G * 1.05; const bs = f > .15 ? -1 : f < -.15 ? 1 : 0; fxF += bs * bk * .64; fxR += bs * bk * .36; if (inp.hb && f > 1) fxR -= mr * .55;
    const lim = (fx, m, a) => { const k = this.asst.abs || this.asst.tc ? .93 - .30 * Math.min(1, Math.abs(a) * 4.5) : 1; return clamp(fx, -m * k, m * k); }; this.wheelspin += ((Math.abs(fxR) > mr * .98 && thr > .4 ? 1 : 0) - this.wheelspin) * dt * 6; fxF = lim(fxF, mf, aF); fxR = lim(fxR, mr, this.asst.tc ? aR : 0); fyF *= Math.sqrt(Math.max(.08, 1 - (fxF / mf) ** 2 * .92)); fyR *= Math.sqrt(Math.max(.08, 1 - (fxR / mr) ** 2 * .92));
    // --- hareket denklemleri
    const cs = Math.cos(this.steer), sn = Math.sin(this.steer), drag = .46 * f * av + 14 * f + (sf === 120 ? f * 330 : sf !== 0 ? f * 26 : 0); let Fx = fxF * cs - fyF * sn + fxR - drag, Fy = fyF * cs + fxF * sn + fyR; let ax = Fx / M, ay = Fy / M; let tw = ((fyF * cs + fxF * sn) * LF - fyR * LR) / IZ; if (this.asst.stm) tw -= this.w * .55 + clamp(Math.abs(aR) - .20, 0, 1) * this.w * 4.5;
    if (v < 5) { const k = 1 - v / 5; tw = tw * (1 - k) + (f * Math.tan(this.steer) / WB - this.w) * 12 * k; ay = ay * (1 - k) + (-l * 9) * k; if (brk > .1 && av < .4 && this.gear !== 0) { this.vx *= .8; this.vz *= .8; ax = 0; } }
    this.w += tw * dt; this.a += this.w * dt; const nx = ax * c - ay * s, nz = ax * s + ay * c; this.vx += nx * dt; this.vz += nz * dt; this.x += this.vx * dt; this.z += this.vz * dt;
    this.ax += (ax - this.ax) * Math.min(1, dt * 14); this.ay += (ay - this.ay) * Math.min(1, dt * 14); this.slipF = Math.abs(aF) * Math.min(1, v / 6); this.slipR = Math.abs(aR) * Math.min(1, v / 6); this.fwd = f; this.lat = l; this.sp = v; this.spin += f / RW * dt; this.spinR += f / RW * dt * (1 + this.wheelspin * .3) * (inp.hb && f > 2 ? 0 : 1);
    // --- duvarlar
    for (const o of [1.45, 0, -1.45]) { const C = Math.cos(this.a), S = Math.sin(this.a), px = this.x + C * o, pz = this.z + S * o, h = this.city.hit(px, pz, .92); if (h) this.impulse(h.nx, h.nz, h.d, px - this.x - h.nx * .9, pz - this.z - h.nz * .9, .18, .22); }
  }
  /** n: dışarı normal, d: derinlik, r: temas kolu */
  impulse(nx, nz, d, rx, rz, e, mu, vox = 0, voz = 0, share = 1) {
    this.x += nx * d; this.z += nz * d; const vx = this.vx - this.w * rz - vox, vz = this.vz + this.w * rx - voz, vn = vx * nx + vz * nz; if (vn >= 0) return 0; const rn = rx * nz - rz * nx, j = -(1 + e) * vn / (1 / M + rn * rn / IZ) * share; const tx = -nz, tz = nx, vt = vx * tx + vz * tz, jt = clamp(-vt * M * .3, -mu * j, mu * j), ix = nx * j + tx * jt, iz = nz * j + tz * jt; this.vx += ix / M; this.vz += iz / M; this.w += (rx * iz - rz * ix) / IZ * .75; const k = -vn; if (k > 1.2) { this.hitK = Math.max(this.hitK, Math.min(1, k / 14)); this.events.hit = { k, x: this.x + rx, z: this.z + rz, vt, nx, nz }; } else this.events.scrape = { k: Math.abs(vt), x: this.x + rx, z: this.z + rz, nx, nz }; return k;
  }
  shift(d) { const g = this.gear + d; if (g < 2 || g > 7) return; this.gear = g; this.shiftT = d > 0 ? .13 : .09; this.events ||= {}; this.events.shift = d; if (d > 0) this.rpm *= GEAR[g] / GEAR[g - 1]; }
  visual(dt) { const gy = this.surf[0] === 0 && this.surf[1] === 0 ? 0 : .125; this.vy += ((gy - this.y) * 320 - this.vy * 22) * dt; this.y += this.vy * dt; if (Math.abs(this.y) > .5) { this.y = gy; this.vy = 0; } const k = Math.min(1, dt * 9); this.roll += (clamp(this.ay * .0052, -.06, .06) - this.roll) * k; this.pitch += (clamp(this.ax * .0038, -.045, .035) - this.pitch) * k; this.curb *= Math.exp(-dt * 7); }
  get kmh() { return this.sp * 3.6; }
}
