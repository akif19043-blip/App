/* Anneanne Geliyor! — salonun bütün desenleri burada, tuval üzerine kodla çizilir. */
const Desen = (() => {
  'use strict';
  const TAU = Math.PI * 2;
  let tohum = 7;                                    // her açılışta aynı salon çıksın
  const R = (a = 1, b) => { tohum = (tohum * 16807) % 2147483647; const r = tohum / 2147483647; return b === undefined ? r * a : a + r * (b - a); };
  const sec = a => a[Math.floor(R() * a.length)];
  function tuval(w, h, ciz) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true }); ciz(x, w, h);
    return { c, w, h, data: x.getImageData(0, 0, w, h).data };
  }
  const daire = (x, a, b, r, f) => { x.fillStyle = f; x.beginPath(); x.arc(a, b, r, 0, TAU); x.fill(); };
  const oval = (x, a, b, rx, ry, d, f) => { x.fillStyle = f; x.beginPath(); x.ellipse(a, b, rx, ry, d, 0, TAU); x.fill(); };
  // Kilim basamaklı baklava
  function baklava(x, cx, cy, n, s, f) { x.fillStyle = f; for (let i = -n; i <= n; i++) { const w = (n - Math.abs(i)) * 2 + 1; x.fillRect(cx - w * s / 2, cy + i * s - s / 2, w * s, s + .6); } }
  function gul(x, a, b, r, c1, c2, c3) {
    for (let i = 0; i < 6; i++) { const t = i / 6 * TAU; daire(x, a + Math.cos(t) * r * .55, b + Math.sin(t) * r * .55, r * .5, i % 2 ? c1 : c2); }
    daire(x, a, b, r * .5, c1); daire(x, a + r * .05, b, r * .33, c2); daire(x, a, b, r * .17, c3);
  }
  const yaprak = (x, a, b, r, d, f) => { x.save(); x.translate(a, b); x.rotate(d); x.fillStyle = f; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(r * .5, -r * .45, r, 0); x.quadraticCurveTo(r * .5, r * .45, 0, 0); x.fill(); x.restore(); };

  const hali = () => tuval(1024, 704, (x, w, h) => {
    x.fillStyle = '#efe0bd'; x.fillRect(0, 0, w, h); x.fillStyle = '#c9b68c'; for (let i = 0; i < h; i += 9) { x.fillRect(0, i, 22, 3); x.fillRect(w - 22, i, 22, 3); }
    x.fillStyle = '#1d2b52'; x.fillRect(22, 0, w - 44, h);
    x.fillStyle = '#d99a2b'; x.fillRect(38, 14, w - 76, h - 28); x.fillStyle = '#1d2b52'; x.fillRect(46, 22, w - 92, h - 44);
    for (let i = 0; i < 15; i++) for (const y of [57, h - 57]) baklava(x, 92 + i * 60, y, 3, 7, i % 2 ? '#efe0bd' : '#c5322d');
    for (let i = 1; i < 9; i++) for (const a of [81, w - 81]) baklava(x, a, 57 + i * 65.5, 3, 7, i % 2 ? '#c5322d' : '#efe0bd');
    x.fillStyle = '#efe0bd'; x.fillRect(112, 88, w - 224, h - 176); x.fillStyle = '#a81e26'; x.fillRect(122, 98, w - 244, h - 196);
    for (const [a, b] of [[232, 200], [792, 200], [232, 504], [792, 504]]) { baklava(x, a, b, 6, 12, '#1d2b52'); baklava(x, a, b, 4, 12, '#d99a2b'); baklava(x, a, b, 2, 12, '#1f8a86'); }
    baklava(x, 512, 352, 13, 17, '#1d2b52'); baklava(x, 512, 352, 11, 17, '#efe0bd'); baklava(x, 512, 352, 9, 17, '#c5322d'); baklava(x, 512, 352, 6, 17, '#1f8a86'); baklava(x, 512, 352, 4, 17, '#d99a2b'); baklava(x, 512, 352, 2, 17, '#1d2b52');
    for (const [a, b] of [[380, 150], [644, 150], [380, 554], [644, 554], [180, 352], [844, 352], [512, 122], [512, 582]]) { baklava(x, a, b, 2, 9, '#efe0bd'); baklava(x, a, b, 1, 9, '#1d2b52'); }
    for (let i = 0; i < h; i += 4) { x.fillStyle = i % 8 ? 'rgba(0,0,0,.05)' : 'rgba(255,255,255,.04)'; x.fillRect(22, i, w - 44, 2); }
  });
  const duvar = () => tuval(384, 384, (x, w) => {
    x.fillStyle = '#e6ecd2'; x.fillRect(0, 0, w, w); x.fillStyle = '#c6d8b4'; for (let i = 0; i < 4; i++) x.fillRect(i * 96, 0, 48, w);
    x.fillStyle = '#9dbb8d'; for (let i = 0; i < 8; i++) x.fillRect(i * 48 - 1, 0, 3, w);
    for (const [a, b] of [[72, 90], [264, 90], [168, 282], [360, 282], [-24, 282]]) { for (const d of [.5, 2.5, 4.1, 5.4]) yaprak(x, a, b, 46, d, '#5f8f58'); gul(x, a, b, 28, '#e88a9c', '#d4647c', '#fbd3c4'); }
    for (const [a, b] of [[168, 60], [360, 60], [-24, 60], [72, 250], [264, 250]]) { yaprak(x, a, b, 20, 1, '#7fa873'); gul(x, a, b, 12, '#f1b4a4', '#e39a90', '#fff0dc'); }
  });
  const koltuk = () => tuval(1024, 512, (x, w, h) => {
    x.fillStyle = '#f0d9ae'; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(180,140,80,.14)'; for (let i = 0; i < w; i += 8) x.fillRect(i, 0, 3, h);
    const yer = [[110, 120], [330, 80], [560, 140], [790, 90], [960, 210], [70, 360], [260, 300], [470, 390], [690, 320], [880, 420], [200, 470], [600, 500], [1010, 20]];
    yer.forEach(([a, b], i) => { for (let k = 0; k < 5; k++) yaprak(x, a, b, R(90, 125), k * 1.26 + i, k % 2 ? '#3c7a4d' : '#6da058'); });
    yer.forEach(([a, b], i) => { const p = i % 3; gul(x, a, b, R(56, 74), ['#3d63b5', '#c93f5b', '#e08a2f'][p], ['#2a4691', '#a32746', '#c26d1c'][p], ['#a9c3f2', '#ffc0b8', '#ffe3a0'][p]); });
    for (let i = 0; i < 26; i++) { const a = R(w), b = R(h); daire(x, a, b, 9, sec(['#3d63b5', '#c93f5b', '#fff6df'])); daire(x, a, b, 4, '#e8b23a'); }
  });
  const battaniye = () => tuval(840, 720, (x, w, h) => {
    x.fillStyle = '#231c2b'; x.fillRect(0, 0, w, h); const P = ['#e4352b', '#f5a11d', '#ffd84a', '#38a169', '#2f7fd1', '#8b4fc4', '#ef6fa3', '#19b5b0', '#fff3dc'];
    for (let r = 0; r < 6; r++) for (let k = 0; k < 7; k++) {
      let on = ''; for (let i = 0; i < 4; i++) { let c; do c = sec(P); while (c === on); on = c; const s = 104 - i * 26; x.fillStyle = c; x.beginPath(); x.roundRect(k * 120 + 60 - s / 2, r * 120 + 60 - s / 2, s, s, 8); x.fill(); }
      x.fillStyle = 'rgba(0,0,0,.17)'; for (let i = 0; i < 4; i++) { const s = 104 - i * 26; for (let t = 0; t < s; t += 10) { x.fillRect(k * 120 + 60 - s / 2 + t, r * 120 + 60 - s / 2 + 8, 3, 5); x.fillRect(k * 120 + 60 - s / 2 + t, r * 120 + 60 + s / 2 - 13, 3, 5); } }
    }
  });
  const kitaplik = () => tuval(896, 1152, (x, w, h) => {
    x.fillStyle = '#6b3f22'; x.fillRect(0, 0, w, h); const P = ['#a8322d', '#1f4f7a', '#2e7050', '#d9a02e', '#5b2d5e', '#e7dcc0', '#c4622d', '#23323f', '#3f8f93', '#84322f'];
    for (let r = 0; r < 4; r++) {
      const y0 = 24 + r * 282, H = 254; x.fillStyle = '#2e1a10'; x.fillRect(24, y0, w - 48, H); let px = 28;
      while (px < w - 60) {
        const bw = R(34, 74), bh = R(188, 242), c = sec(P), y = y0 + H - bh; if (px + bw > w - 26) break;
        x.fillStyle = c; x.fillRect(px, y, bw - 2, bh); x.fillStyle = 'rgba(255,255,255,.16)'; x.fillRect(px + 3, y, 5, bh); x.fillStyle = 'rgba(0,0,0,.2)'; x.fillRect(px + bw - 9, y, 7, bh);
        x.fillStyle = c === '#e7dcc0' ? '#a8322d' : '#ecc968'; x.fillRect(px, y + 22, bw - 2, 7); x.fillRect(px, y + bh - 36, bw - 2, 7); if (bw > 48) x.fillRect(px + bw * .28, y + 60, bw * .42, 62);
        px += bw;
      }
      x.fillStyle = '#8a5530'; x.fillRect(0, y0 + H, w, 14); x.fillStyle = '#4c2b16'; x.fillRect(0, y0 + H + 14, w, 14);
    }
  });
  const perde = () => tuval(832, 1152, (x, w, h) => {
    x.fillStyle = '#7c1836'; x.fillRect(0, 0, w, h);
    for (let r = 0; r < 9; r++) for (let k = 0; k < 6; k++) { const a = k * 150 + (r % 2 ? 75 : 0) + 20, b = r * 130 + 70; for (let i = 0; i < 4; i++) yaprak(x, a, b, 44, i * TAU / 4 + TAU / 8, '#dca440'); daire(x, a, b, 13, '#f7dc98'); daire(x, a, b, 6, '#7c1836'); }
    const g = x.createLinearGradient(0, 0, w, 0); for (let i = 0; i <= 16; i++) g.addColorStop(i / 16, i % 2 ? 'rgba(20,0,12,.5)' : 'rgba(255,170,170,.2)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = '#dca440'; x.fillRect(0, h - 46, w, 14); for (let i = 0; i < w; i += 13) x.fillRect(i, h - 32, 7, 32);
  });
  const cini = () => tuval(960, 840, (x, w, h) => {
    const s = 120;
    for (let r = 0; r < 7; r++) for (let k = 0; k < 8; k++) {
      x.save(); x.translate(k * s + 60, r * s + 60); x.fillStyle = '#f7f5ea'; x.fillRect(-60, -60, s, s);
      if ((r + k) % 2) { for (let i = 0; i < 8; i++) { x.save(); x.rotate(i * TAU / 8); oval(x, 0, -30, 11, 23, 0, i % 2 ? '#1c4fa3' : '#1fa3a8'); x.restore(); } daire(x, 0, 0, 16, '#d63a2c'); daire(x, 0, 0, 7, '#f7f5ea'); }
      else { for (const m of [-1, 1]) { yaprak(x, 0, 48, 58, -TAU / 4 + m * .75, '#1fa3a8'); } x.fillStyle = '#1c4fa3'; x.fillRect(-3, -6, 6, 54); x.beginPath(); x.moveTo(0, 6); x.bezierCurveTo(-34, -4, -26, -36, -18, -48); x.lineTo(-7, -28); x.lineTo(0, -52); x.lineTo(7, -28); x.lineTo(18, -48); x.bezierCurveTo(26, -36, 34, -4, 0, 6); x.fillStyle = '#d63a2c'; x.fill(); }
      for (const [a, b] of [[-60, -60], [60, -60], [-60, 60], [60, 60]]) { x.fillStyle = '#1c4fa3'; x.beginPath(); x.moveTo(a, b); x.arc(a, b, 24, 0, TAU); x.fill(); daire(x, a, b, 11, '#1fa3a8'); }
      x.strokeStyle = '#c9cfc6'; x.lineWidth = 3; x.strokeRect(-60, -60, s, s); x.restore();
    }
  });
  // Anneannenin giysileri ve küçük süsler
  const basma = () => tuval(512, 256, (x, w, h) => { x.fillStyle = '#3a2a6b'; x.fillRect(0, 0, w, h); for (let i = 0; i < 70; i++) { const a = R(w), b = R(h); yaprak(x, a, b, 18, R(6), '#4fa574'); gul(x, a, b, R(8, 14), sec(['#ff8fae', '#ffd45e', '#fff1f1']), '#f0587f', '#ffe9a8'); } });
  const yazma = () => tuval(512, 256, (x, w, h) => { x.fillStyle = '#fff8ec'; x.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { const a = R(w), b = R(h); daire(x, a, b, 7, sec(['#e4465f', '#2f9e98', '#f0a62b'])); daire(x, a, b, 3, '#fff8ec'); } });
  const parke = () => tuval(1024, 512, (x, w, h) => { for (let r = 0; r < 8; r++) for (let k = -1; k < 5; k++) { x.fillStyle = `hsl(${27 + R(5)} 48% ${40 + R(9)}%)`; x.fillRect(k * 256 + (r % 2) * 128, r * 64, 254, 62); x.fillStyle = 'rgba(60,25,5,.12)'; for (let i = 0; i < 3; i++) x.fillRect(k * 256 + (r % 2) * 128 + R(120), r * 64 + R(60), R(60, 130), 2); } });
  return { hali, duvar, koltuk, battaniye, kitaplik, perde, cini, basma, yazma, parke };
})();
