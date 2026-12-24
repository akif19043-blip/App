/* Fusion Squad — savaş kuralları. Ekranla işi yoktur: Node'da denenir, Roblox'ta sunucuda çalışacak kısım budur.
   Savas.kur(...) maçı kurar, Savas.adim(S, dt) ilerletir, Savas.guc(S, id) gücü sıraya koyar. Olanlar S.olay dizisine yazılır. */
const Savas = (() => {
  'use strict';
  const V = typeof VERI !== 'undefined' ? VERI : require('./veri.js'), { min, max, round, abs } = Math, A = V.AYAR;
  const VUR = { yakin: { isabet: .42, sure: .86 }, uzak: { isabet: .56, sure: .8 } }, BAG = 6, BAGM = 4, EK = { ara: .05, vur: .28, son: .5 }, TAM = { film: .95, bag: .5, pay: .21, kat: 1.5 }, OTO = { bekle: 1 }, KALK = 1.9, ENERJI = { vur: 21, yara: 6, basla: 45 };
  const rast = t => () => { t = t + 0x6D2B79F5 | 0; let r = Math.imul(t ^ t >>> 15, 1 | t); r = r + Math.imul(r ^ r >>> 7, 61 | r) ^ r; return ((r ^ r >>> 14) >>> 0) / 4294967296; };
  const gucu = (h, lv = 1, yil = 1) => { const k = (1 + A.lvKat * (lv - 1)) * (1 + A.yilKat * (yil - 1)); return { hp: round(h.hp * k), atk: h.atk * k, def: h.def }; };
  const ev = (S, tip, o) => S.olay.push({ tip, ...o });
  const canli = (S, taraf) => S.b.filter(u => u.taraf === taraf && u.hp > 0), bul = (S, id) => S.b.find(u => u.id === id);

  /* Bitmeyen modun dalgaları: her 5 dalga bir dünyadan, beşincisi boss. rekor: en iyi derecenin yarısına kadarki dalgalar atlanır, onların bonusları başta seçilir */
  function kule(tohum, rekor = 0) { const r = rast(tohum + 77), Q = A.kule, D = []; for (let n = 0; n < Q.dalga; n++) { const w = V.DUNYA[Math.floor(n / 5) % V.DUNYA.length], L = []; if (n % 5 === 4) L.push(w.boss); else for (let i = min(4, 2 + (n % 5 > 1 ? 1 : 0) + (n > 9 ? 1 : 0)); i > 0; i--) L.push(w.dus[Math.floor(r() * w.dus.length)]); D.push(L); } return { dalga: D, g: Q.g, art: Q.art, artV: Q.artV, iyi: Q.iyi, bonus: true, bas: Math.floor(rekor / 10) * 5 }; }
  /* g: düşmanın can ve vuruş çarpanı. art/artV: her dalgada can/vuruş kaç kat büyür */
  function kur({ takim, bolum, dalga, g, kural, art = 1, artV = art, iyi = .1, tohum = 1, oto = false, mega = false, bonus = false, bas = 0 }) {
    const B = bolum != null ? V.BOLUM[bolum] : { dalga, g, kural }, S = { t: 0, r: rast(tohum), b: [], olay: [], dalgalar: B.dalga, g: B.g * art ** max(0, bas - 1), gv: B.g * artV ** max(0, bas - 1), art, artV, iyi, dalga: bas - 1, bas, faz: 'gecis', ft: 1.1, sira: [], film: null, bag: null, tahrik: null, odak: null, oto, mega, mgd: 0, bn: {}, br: rast(tohum + 991), kural: B.kural || null, bonus, secN: bonus ? 1 + Math.floor(bas / 5) : 0, sec: null, sans: 0, dusen: 0, fuzyon: [], tam: null, tamS: 0, otoT: 0, no: 0 };
    takim.forEach((k, i) => { const h = V.bul(k.id), s = gucu(h, k.lv, k.yil); S.b.push({ id: k.id, taraf: 0, yer: i, h, ad: h.kisa, el: h.el, on: !!h.on, uzak: !!h.uzak, ...s, enk: s.hp, enk0: s.hp, en: ENERJI.basla, bek: 0, hiz: h.hiz, say: .4 + i * .3, hal: 'dur', ht: 0, don: 0, sers: 0, yan: null, kalkan: 0, hizT: 0, zayif: 0, kor: 0 }); });
    return S;
  }
  /* Kule bonusu: S.bn hangisinden kaç tane alındığını tutar, bn toplam değerini verir (kule dışında hep 0) */
  const bn = (S, k) => (S.bn[k] || 0) * V.BONUS[k].v;
  /* Üç ayrı seçenek. Düşen kahraman varsa biri hep onu geri getirir. */
  function secenek(S) { const D = S.b.filter(u => u.taraf === 0), dusen = D.some(u => u.hp <= 0), can = D.reduce((a, u) => a + u.hp, 0) / D.reduce((a, u) => a + u.enk, 0), P = Object.entries(V.BONUS).filter(([k, q]) => q.anlik ? k === 'sifa' && !dusen && can < .6 : (S.bn[k] || 0) < q.en && (!q.mega || S.mega) && (!q.elle || !S.oto)).map(([k]) => k), L = dusen ? ['diril'] : []; while (L.length < 3 && P.length) L.push(P.splice(Math.floor(S.br() * P.length), 1)[0]); return L; }
  /* Oyuncu i'inci bonusu seçer, savaş sürer */
  function sec(S, i) {
    const k = S.sec?.[i]; if (S.faz !== 'sec' || !k) return false; const q = V.BONUS[k], D = S.b.filter(u => u.taraf === 0); S.sec = null; S.faz = 'gecis'; if (!q.anlik) S.bn[k] = (S.bn[k] || 0) + 1; ev(S, 'bonus', { k });
    if (k === 'can') for (const u of D) { const y = round(u.enk0 * (1 + bn(S, 'can'))); if (u.hp > 0) u.hp += y - u.enk; u.enk = y; } if (k === 'sans') S.sans++; if (k === 'sifa') for (const u of canli(S, 0)) iyiles(S, u, 1); if (k === 'diril') for (const u of D) if (u.hp <= 0) kaldir(S, u, q.v); return true;
  }
  const kaldir = (S, x, oran) => { x.hp = round(x.enk * oran); x.hal = 'dur'; x.ht = 0; x.say = .8; x.en = ENERJI.basla; x.kalkan = 0; ev(S, 'diril', { kime: x.id, d: x.hp }); };
  /* Zor bölümün kuralı: bu kural geçerliyse değeri, değilse 0. Bossta yarısı. */
  const kr = (S, k, boss) => S.kural?.k === k ? S.kural.v * (boss ? .5 : 1) : 0;
  function dalgaKur(S) { S.dalga++; if (S.dalga > 0) { S.g *= S.art; S.gv *= S.artV; } S.b = S.b.filter(u => u.taraf === 0); S.dalgalar[S.dalga].forEach((tur, i) => { const d = V.DUSMAN[tur], hp = round(d.hp * S.g); S.b.push({ id: `d${S.no++}`, tur, taraf: 1, yer: i, h: d, ad: d.ad, on: !d.uzak, uzak: !!d.uzak, boss: !!d.boss, hp, enk: hp, atk: d.atk * S.gv, def: d.def, hiz: d.hiz / (1 + kr(S, 'hizli')), say: .9 + i * .35 + S.r() * .4, sarj: d.guc ? d.guc.bekle * .7 : 0, hal: 'dur', ht: 0, don: bn(S, 'buz') * (d.boss ? .5 : 1), sers: 0, yan: null, kalkan: round(hp * kr(S, 'kalkanli', d.boss)), hizT: 0, zayif: 0, kor: 0 }); }); if (S.bonus) for (const u of canli(S, 0)) { u.kalkan = max(u.kalkan, round(u.enk * bn(S, 'kalkan'))); u.en = min(100, u.en + 100 * bn(S, 'ilk')); } S.odak = null; ev(S, 'dalga', { n: S.dalga, son: S.dalga === S.dalgalar.length - 1 }); }

  function yarala(S, a, b, kat, { krit = null, guc = false, dot = false } = {}) {
    if (b.hp <= 0) return 0; if (!dot && !guc && a.kor > 0 && S.r() < .5) { ev(S, 'iska', { kime: b.id }); return 0; }
    const oyn = a.taraf === 0, k = !dot && (krit ?? S.r() < .12 + (oyn ? bn(S, 'krit') : 0)), zaaf = b.taraf === 1 && (a.el === b.h.zaaf || (Array.isArray(a.el) && a.el.includes(b.h.zaaf))); let d = a.atk * kat * 100 / (100 + b.def) * (dot ? 1 : .93 + S.r() * .14) * (k ? 1.6 : 1) * (b.zayif > 0 ? 1.3 : 1) * (zaaf ? A.zaaf * (1 + bn(S, 'zaaf')) : 1);
    if (oyn) d *= (S.yardim || 1) * (1 + bn(S, 'guc')); d = max(1, round(d)); let e = d; if (b.kalkan > 0) { const s = min(b.kalkan, e); b.kalkan -= s; e -= s; if (b.kalkan <= 0) ev(S, 'kalkanKir', { kim: b.id }); } b.hp = max(0, b.hp - e);
    if (b.taraf === 0 && !dot) b.en = min(100, b.en + ENERJI.yara * (1 + bn(S, 'enerji'))); ev(S, 'vurus', { kim: a.id, kime: b.id, d, krit: k, dot, guc, zaaf }); if (b.hp <= 0) { if (b.taraf === 0 && S.sans > 0) { S.sans--; b.yan = null; b.don = b.sers = 0; b.hp = round(b.enk * V.BONUS.sans.v); ev(S, 'diril', { kime: b.id, d: b.hp }); } else oldu(S, b); } return d;
  }
  function oldu(S, b) { b.hal = 'ol'; b.ht = 0; b.yan = null; b.don = b.sers = 0; if (b.taraf === 0) { S.dusen++; S.sira = S.sira.filter(i => i !== b.id); } if (S.odak === b.id) S.odak = null; if (S.tahrik?.id === b.id) S.tahrik = null; const kalkar = !!b.taraf && kr(S, 'dirilen') > 0 && !b.kalkti; if (kalkar) { b.kalkti = true; b.kalkT = KALK; } ev(S, 'ol', { kim: b.id, taraf: b.taraf, kalkar });
    if (b.taraf && kr(S, 'ofke')) { const L = canli(S, 1); for (const x of L) { x.atk *= 1 + S.kural.v; x.ofke = (x.ofke || 0) + 1; } if (L.length) ev(S, 'ofke', { kim: L.map(x => x.id) }); }
    if (b.taraf && S.bn.patla) { const d = b.enk * bn(S, 'patla'); ev(S, 'patla', { kim: b.id }); for (const x of canli(S, 1)) yarala(S, { id: b.id, taraf: 0, atk: d / (1 + bn(S, 'guc')), el: null }, x, 1, { krit: false, guc: true }); } }
  const iyiles = (S, b, oran) => { const d = round(min(b.enk - b.hp, b.enk * oran)); b.hp += d; if (d > 0) ev(S, 'iyi', { kime: b.id, d }); };

  function hedefSec(S, u) {
    const L = canli(S, 1 - u.taraf); if (!L.length) return null; if (u.taraf === 1 && S.tahrik) { const t = bul(S, S.tahrik.id); if (t && t.hp > 0) return t; }
    if (u.taraf === 0) { const o = S.odak && L.find(x => x.id === S.odak); if (o) return o; const on = L.filter(x => x.on); return (on.length ? on : L)[0]; }
    const on = L.filter(x => x.on), P = on.length && S.r() < (u.uzak ? .35 : .8) ? on : L; return P[S.r() * P.length | 0];
  }
  const secili = (S, u, h) => { const L = canli(S, 1 - u.taraf); if (h === 'hepsi') return L; if (h === 'zayif') return L.length ? [L.reduce((a, b) => b.hp < a.hp ? b : a)] : []; if (h === 'guclu') return L.length ? [L.reduce((a, b) => b.hp > a.hp ? b : a)] : []; const x = hedefSec(S, u); return x ? [x] : []; };

  /* Güç: enerji dolunca sıraya girer. Oyuncu iki karta arka arkaya basarsa ikincisi birleşime döner. */
  function guc(S, id) { const u = bul(S, id); if (!u || u.hp <= 0 || u.en < 100 || S.faz !== 'savas' || !canli(S, 1).length) return false; const tam = !S.oto && tamMi(S, u); if (tam) S.tam = id; u.en = 0; S.sira.push(id); ev(S, 'sira', { kim: id, tam }); return true; }
  const hazir = (S, u) => u.hp > 0 && u.en >= 100 && !S.sira.includes(u.id);
  /* Açık zincir: süren gösterinin ya da açık bağın elementleri ve kahramanları. Tek güçten sonra füzyon, Mega göstergesi (mgd) doluysa füzyondan sonra Mega gelebilir, Mega'dan sonra zincir biter. */
  const megaHazir = S => S.mega && S.mgd >= A.mega.dol;
  const zincir = S => { const F = S.film; return !F ? S.bag : !F.f ? { el: [F.u.el], kim: [F.u.id] } : megaHazir(S) && F.es.length === 1 ? { el: F.f.el, kim: [F.es[0].id, F.u.id] } : null; };
  /* Bu kahraman basarsa ne çıkar? (Arayüz bunu gösterir) */
  const aday = (S, u, e = zincir(S)) => e && !e.kim.includes(u.id) && !e.el.includes(u.el) ? V.birles(...e.el, u.el) : null;
  /* "Perfect" halkası: 0'dan büyür, 1 olunca tam karta değer. Gösteri sürerken ilk gücün vurduğu anda (Mega için füzyonun son vuruşunda), bağ açıkken TAM.bag saniye sonra. Değdiği anda basan birleşimi TAM.kat katı vurdurur. */
  const vurAn = F => F.f ? F.g.vt[F.g.vt.length - 1] : F.g.vt[0];
  const halka = (S, u) => !hazir(S, u) || S.sira.length || !aday(S, u) ? 0 : S.film ? max(0, 1 + (S.film.t - vurAn(S.film)) / TAM.film) : u.bek / TAM.bag;
  const tamMi = (S, u) => abs(halka(S, u) - 1) <= TAM.pay;
  function filmBasla(S, id) {
    const u = bul(S, id); if (!u || u.hp <= 0) return; /* es: birleşime katılan öteki kahramanlar (füzyonda bir, Mega'da iki) */ const b = S.bag, f = aday(S, u, b), g = f || u.h.guc, es = f ? b.kim.map(i => bul(S, i)) : []; u.don = u.sers = 0; u.hal = 'guc'; u.ht = 0; for (const o of es) if (o.hp > 0) { o.hal = 'guc'; o.ht = 0; }
    const tam = !!f && S.tam === id; S.tam = null; if (tam) S.tamS++; S.film = { u, f, g, es, tam, t: 0, i: 0, sure: g.sure, hedef: secili(S, u, g.hedef).map(x => x.id), ek: null }; S.bag = null; for (const x of S.b) x.bek = 0;
    if (f) { /* ek: birleşim vurduktan sonra ona son katılan kahraman kendi gücünü de yapar */ const k = V.ciftId(...b.el, u.el), q = u.h.guc, bas = g.vt[g.vt.length - 1] + EK.ara, vt = q.vt.map(t => bas + EK.vur + t - q.vt[0]); S.film.ek = { g: q, bas, vt, i: 0, hedef: null }; S.fuzyon.push(k); if (es.length > 1) S.mgd = 0; else if (S.mega && !megaHazir(S)) { S.mgd = min(A.mega.dol, S.mgd + (tam ? 2 : 1) + bn(S, 'mega')); if (megaHazir(S)) ev(S, 'megaDolu', {}); } ev(S, 'fuzyon', { kim: id, es: b.kim, k, f, tam, mega: es.length > 1, hedef: S.film.hedef }); } else ev(S, 'guc', { kim: id, g, hedef: S.film.hedef });
  }
  /* Yanma üst üste binmez, güçlü olan kalır */
  const yak = (b, u, atk, [kat, t], el) => { const d = atk * kat; if (!b.yan || d * t >= b.yan.d * b.yan.t) b.yan = { d, t, n: b.yan ? b.yan.n : 1, kim: { id: u.id, atk, taraf: u.taraf, el } }; };
  /* Bir gücün tek isabeti: hasar, düşmana etkiler, son vuruşta takıma etkiler. c: Perfect katı (takıma yarayan kısım için; hasarınki atk'ın içinde) */
  function isabet(S, u, g, atk, hedef, ilk, son, c) {
    if (g.kat) for (const id of hedef) {
      const b = bul(S, id); if (!b || b.hp <= 0) continue; yarala(S, atk, b, g.kat / g.vt.length, { krit: g.krit || null, guc: true }); if (b.hp <= 0) continue;
      if (son || ilk) { const bk = b.boss ? .5 : 1; if (g.don) b.don = max(b.don, g.don * bk); if (g.sers) b.sers = max(b.sers, g.sers * bk); if ((g.don || g.sers) && b.hal === 'sarj') { b.hal = 'dur'; b.sarj = b.h.guc.bekle; ev(S, 'kesildi', { kim: b.id }); } }
      if (son) { if (g.yan) yak(b, u, atk.atk, g.yan, atk.el); if (g.zayif) b.zayif = max(b.zayif, g.zayif); if (g.kor) b.kor = max(b.kor, g.kor); }
    }
    if (!son) return; const D = canli(S, 0); if (g.iyi) D.forEach(x => iyiles(S, x, g.iyi * c)); if (g.hizT) D.forEach(x => { x.hizT = g.hizT; }); if (g.enerji) D.forEach(x => { if (x === u) return; const e = x.en; x.en = min(100, e + g.enerji * c); if (e < 100 && x.en >= 100) ev(S, 'dolu', { kim: x.id }); }); if (g.kalkan) D.forEach(x => { x.kalkan = max(x.kalkan, round(u.enk * g.kalkan * c)); }); if (g.kendi && u.hp > 0) iyiles(S, u, g.kendi * c);
    if (g.dirilt) { const x = S.b.find(x => x.taraf === 0 && x.hp <= 0); if (x) kaldir(S, x, min(1, g.dirilt * c)); } if (g.tahrik) S.tahrik = { id: u.id, t: g.tahrik };
  }
  const destek = g => !!(g.iyi || g.hizT || g.enerji || g.kalkan || g.kendi || g.dirilt || g.tahrik);
  function filmAdim(S, dt) {
    const F = S.film, { u, g, f, es } = F; F.t += dt; for (const o of [u, ...es]) o.ht = F.t; const c = F.tam ? TAM.kat * (1 + bn(S, 'tam')) : 1, tek = { ...u, kor: 0, atk: u.atk * c }, atk = f ? { ...tek, el: f.el, atk: es.reduce((a, o) => a + o.atk, u.atk) / (es.length + 1) * 1.1 * c * (1 + bn(S, 'fuzyon')) } : tek;
    while (F.i < g.vt.length && F.t >= g.vt[F.i]) { const ilk = F.i === 0, son = F.i === g.vt.length - 1; F.i++; ev(S, 'isabet', { i: F.i - 1, son, f: !!f, kim: u.id, hedef: F.hedef }); isabet(S, u, g, atk, F.hedef, ilk, son, c); }
    const E = F.ek; if (E && F.t >= E.bas) {
      if (!E.hedef) { /* Hedefler birleşimden sağ kalanlardan seçilir; vuracak kimse kalmadıysa yalnız takıma yarayan güçler çalışır */ E.hedef = secili(S, u, E.g.hedef).map(x => x.id); if (!E.hedef.length && !destek(E.g)) { F.ek = null; } else { F.sure = max(F.sure, E.vt[E.vt.length - 1] + EK.son); ev(S, 'ek', { kim: u.id, g: E.g, hedef: E.hedef }); } }
      while (F.ek && E.i < E.vt.length && F.t >= E.vt[E.i]) { const ilk = E.i === 0, son = E.i === E.vt.length - 1; E.i++; ev(S, 'isabet', { i: E.i - 1, son, f: false, kim: u.id, hedef: E.hedef }); isabet(S, u, E.g, tek, E.hedef, ilk, son, c); }
    }
    /* Sırada birleşim varsa gösteri son vuruştan hemen sonra biter */
    const V_ = F.ek ? F.ek.vt : g.vt, acele = S.sira.length && F.t >= V_[V_.length - 1] + .2 && canli(S, 1).length && aday(S, bul(S, S.sira[0]));
    if (F.t >= F.sure || acele) {
      const z = zincir(S); u.hal = u.hp > 0 ? 'dur' : 'ol'; u.ht = 0; for (const o of es) if (o.hp > 0) { o.hal = 'dur'; o.ht = 0; } S.film = null;
      /* Mega bağı kısa sürer ve ancak onu tamamlayabilecek biri varsa açılır */
      if (z && canli(S, 1).length && (!f || canli(S, 0).some(x => aday(S, x, z)))) { S.bag = { ...z, t: f ? BAGM : BAG }; ev(S, 'bag', { kim: u.id, el: z.el }); }
    }
  }
  function birim(S, u, dt) {
    if (u.hp <= 0) { u.ht += dt; if (u.kalkT > 0 && (u.kalkT -= dt) <= 0) { u.hp = round(u.enk * kr(S, 'dirilen', u.boss)); Object.assign(u, { hal: 'dur', ht: 0, say: .8, don: 0, sers: 0, zayif: 0, kor: 0, yan: null, sarj: u.boss ? u.h.guc.bekle : 0 }); ev(S, 'kalk', { kim: u.id }); } return; } for (const k of ['hizT', 'zayif', 'kor']) if (u[k] > 0) u[k] = max(0, u[k] - dt);
    if (u.yan) { u.yan.t -= dt; u.yan.n -= dt; if (u.yan.n <= 0) { u.yan.n += 1; yarala(S, u.yan.kim, u, u.yan.d / u.yan.kim.atk, { dot: true }); if (u.hp <= 0) return; } /* yanarken düşüp ikinci şansla kalkan artık yanmaz */ if (u.yan?.t <= 0) u.yan = null; }
    if (u.don > 0 || u.sers > 0) { u.don = max(0, u.don - dt); u.sers = max(0, u.sers - dt); if (u.hal === 'vur') u.hal = 'dur'; return; }
    u.ht += dt; if (u.taraf && kr(S, 'iyilesen') && (u.iyT = (u.iyT ?? 1) - dt) <= 0) { u.iyT += 1; iyiles(S, u, kr(S, 'iyilesen', u.boss)); }
    if (u.hal === 'sarj') { if (u.ht >= u.h.guc.sarj) { u.hal = 'bguc'; u.ht = 0; u.vurdu = false; ev(S, 'bossGuc', { kim: u.id, g: u.h.guc }); } return; }
    if (u.hal === 'bguc') { if (!u.vurdu && u.ht >= .55) { u.vurdu = true; ev(S, 'bossVur', { kim: u.id }); for (const b of canli(S, 0)) { const g = u.h.guc; yarala(S, u, b, g.kat, { krit: false, guc: true }); if (b.hp > 0) { if (g.don) b.don = max(b.don, g.don); if (g.yan) yak(b, u, u.atk, g.yan); } } if (u.h.guc.em && u.hp > 0) iyiles(S, u, u.h.guc.em); } if (u.ht >= 1.1) { u.hal = 'dur'; u.sarj = u.h.guc.bekle; u.say = .8; } return; }
    if (u.hal === 'vur') { const z = u.uzak ? VUR.uzak : VUR.yakin, b = bul(S, u.hedef); if (!u.vurdu && u.ht >= z.isabet) { u.vurdu = true; if (b && b.hp > 0) { const d = yarala(S, u, b, 1); if (u.taraf === 0) { const o = u.en; u.hp += round(min(u.enk - u.hp, d * bn(S, 'emme'))); u.en = min(100, u.en + ENERJI.vur * (1 + bn(S, 'enerji'))); if (o < 100 && u.en >= 100) ev(S, 'dolu', { kim: u.id }); } else if (d && b.hp > 0 && kr(S, 'yakan')) yak(b, u, u.atk, [kr(S, 'yakan', u.boss), 3]); } } if (u.ht >= z.sure) { u.hal = 'dur'; u.ht = 0; u.say = max(.1, u.hiz / (u.taraf ? 1 : 1 + bn(S, 'hiz')) - z.sure) * (.92 + S.r() * .16); } return; }
    if (u.boss) { u.sarj -= dt; if (u.sarj <= 0) { u.hal = 'sarj'; u.ht = 0; ev(S, 'sarj', { kim: u.id, g: u.h.guc }); return; } }
    u.say -= dt * (u.hizT > 0 ? 1.45 : 1); if (u.say <= 0) { const b = hedefSec(S, u); if (!b) return; u.hal = 'vur'; u.ht = 0; u.vurdu = false; u.hedef = b.id; ev(S, 'vur', { kim: u.id, kime: b.id }); }
  }
  function adim(S, dt) {
    if (S.faz === 'bitti' || S.faz === 'sec') return; /* sec: oyuncu bonusunu seçene kadar her şey durur */ S.t += dt;
    if (S.faz === 'gecis') { S.ft -= dt; for (const u of S.b) if (u.hp <= 0) u.ht += dt; if (S.secN > 0 && S.ft <= 1.1) { S.secN--; S.sec = secenek(S); S.faz = 'sec'; ev(S, 'sec', { n: S.dalga + 1, kalan: S.secN }); return; } if (S.ft <= 0) { dalgaKur(S); S.faz = 'gir'; S.ft = .9; } return; }
    if (S.faz === 'gir') { S.ft -= dt; if (S.ft <= 0) S.faz = 'savas'; return; }
    if (S.film) { filmAdim(S, dt); for (const u of S.b) if (u.hp <= 0) u.ht += dt; }
    else { if (S.sira.length && canli(S, 1).length) { filmBasla(S, S.sira.shift()); return; } if (S.bag) { S.bag.t -= dt; if (S.bag.t <= 0) { S.bag = null; ev(S, 'bagBitti', {}); } } for (const u of S.b) if (u.taraf === 0) u.bek = S.bag && hazir(S, u) && aday(S, u) ? u.bek + dt : 0; if (S.tahrik) { S.tahrik.t -= dt; if (S.tahrik.t <= 0) S.tahrik = null; }
      /* Auto her güçten sonra biraz düşünür; elle oynayan ikinci karta gösteri sürerken basabildiği için hep daha hızlıdır */
      if (S.oto && (S.otoT -= dt) <= 0) for (const u of S.b) if (u.taraf === 0 && hazir(S, u) && !S.sira.length && !(u.h.guc.iyi && canli(S, 0).every(x => x.hp > x.enk * .8) && !S.bag)) { guc(S, u.id); S.otoT = OTO.bekle; }
      for (const u of S.b) birim(S, u, dt); }
    if (S.film) return; /* Yeniden kalkacak düşman varken dalga bitmez */ const D = canli(S, 0).length, R = S.b.some(u => u.taraf === 1 && (u.hp > 0 || u.kalkT > 0));
    if (!D) { S.faz = 'bitti'; S.kazandi = false; ev(S, 'bitti', { kazandi: false }); } else if (!R) { for (const id of S.sira) { const u = bul(S, id); if (u) u.en = 100; } S.sira = []; S.bag = S.tam = null; for (const u of S.b) if (u.taraf === 0 && u.hp > 0) { u.hal = 'dur'; u.don = u.sers = 0; u.yan = null; } if (S.dalga >= S.dalgalar.length - 1) { S.faz = 'bitti'; S.kazandi = true; S.yildiz = S.dusen === 0 ? 3 : S.dusen === 1 ? 2 : 1; ev(S, 'bitti', { kazandi: true, yildiz: S.yildiz }); } else { S.faz = 'gecis'; S.ft = 2; if (S.bonus && S.dalga % 5 === 4) S.secN = 1; for (const u of canli(S, 0)) iyiles(S, u, S.iyi + bn(S, 'iyi')); ev(S, 'gecis', {}); } }
  }
  return { kur, kule, adim, sec, guc, hazir, aday, gucu, canli, bul, halka, megaHazir, VUR, BAG, BAGM, EK, TAM, OTO };
})();
if (typeof module !== 'undefined') module.exports = Savas;
