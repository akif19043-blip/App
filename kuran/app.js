// Kur'an-ı Kerim reader. Plain script, no build step, no dependencies.
// Views are chosen by the hash: #ana, #sure-2, #sure-2-255, #sayfa-42, #cevsen, #cevsen-34, #hatim, #namaz,
// #gunler, #gunler-kadir, #ezber, #ezber-112-1-4, #ara, #kayitlar, #hakkinda
{
const $ = (s, el = document) => el.querySelector(s);
const main = $('#main');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (n) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);

const MEALS = ['Diyanet Vakfı', 'Elmalılı Hamdi Yazır', 'Şaban Piriş'];
const RECITERS = {
  Alafasy_128kbps: 'Mişari Râşid el-Afâsî',
  Husary_128kbps: 'Mahmûd Halîl el-Husarî',
  Abdul_Basit_Murattal_192kbps: 'Abdülbâsıt Abdüssamed',
  Minshawy_Murattal_128kbps: 'Muhammed Sıddîk el-Minşâvî',
};
const BASMALA = { kolay: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ', medine: 'بِسۡمِ ٱللَّهِ ٱلرَّحۡمَـٰنِ ٱلرَّحِیمِ' };
// Shown one per day on the home page.
const DAILY = ['2:152', '2:153', '2:186', '2:201', '2:286', '3:8', '3:139', '3:159', '4:36', '7:199', '13:28', '14:7', '16:90',
  '17:24', '20:114', '21:107', '24:35', '25:63', '25:74', '29:69', '31:17', '39:53', '40:60', '41:34', '49:10', '49:13', '50:16',
  '55:60', '59:22', '94:6', '103:3'];
const ICON = {
  play: '<svg viewBox="0 0 24 24"><path d="M7 4v16l13-8z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>',
  mark: '<svg viewBox="0 0 24 24"><path d="M6 3h12v18l-6-4.5L6 21z"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M9.2 18.6 3 12.4l2-2 4.2 4.2L19 4.8l2 2z"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><path d="M8 3h12v14h-3v4H4V7h4zm2 2v10h8V5zM6 9v10h9v-2H8V9z"/></svg>',
};

/* ---------- saved state ---------- */

const read = (k, d) => { try { return JSON.parse(localStorage.getItem('kuran.' + k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem('kuran.' + k, JSON.stringify(v)); } catch { /* private mode */ } };
const set = Object.assign(
  { ar: true, ok: true, meals: [0], arsize: 34, trsize: 19, reciter: 'Alafasy_128kbps', theme: '', yazi: 'kolay' }, read('settings', {}));
if (!set.v) { set.ok = true; set.v = 1; }   // transliteration was off by default at first
if (!BASMALA[set.yazi]) set.yazi = 'kolay';
if (!RECITERS[set.reciter]) set.reciter = 'Alafasy_128kbps';
let marks = read('marks', []);      // ["2:255", ...] newest first
let last = read('last', null);      // {view: 'sure' | 'sayfa', s, a, p}

function applySettings() {
  const r = document.documentElement;
  r.style.setProperty('--ar', set.arsize + 'px');
  r.style.setProperty('--tr', set.trsize + 'px');
  $('.sample').textContent = BASMALA[set.yazi];
  if (set.theme) r.dataset.theme = set.theme;
  else if (applySettings.themed) delete r.dataset.theme;
  applySettings.themed = !!set.theme;
}

let toastTimer;
function toast(t, ms = 2600) {
  const el = $('#toast');
  el.textContent = t;
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), ms);
}

/* ---------- data ---------- */

let META;                           // surahs: [name, meaning, arabic, count, place]
const cache = new Map();
async function getJSON(path) {
  const r = await fetch(path);
  if (!r.ok) throw new Error(path + ' ' + r.status);
  return r.json();
}
function surah(n) {                 // rows: [arabic (Medina spelling), transliteration, ...3 meals, arabic (familiar spelling)]
  if (!cache.has(n)) cache.set(n, getJSON(`data/${n}.json`).catch((e) => { cache.delete(n); throw e; }));
  return cache.get(n);
}
let CEVSEN;                         // { refrain: [3 rows], babs: [100 babs and the closing prayer] }
const cevsen = async () => (CEVSEN ??= await getJSON('data/cevsen.json'));
const tefsirs = new Map();
function tefsir(n) {                // { version, text: [one commentary per verse] }
  if (!tefsirs.has(n)) tefsirs.set(n, getJSON(`data/tefsir/${n}.json`).catch((e) => { tefsirs.delete(n); throw e; }));
  return tefsirs.get(n);
}
const name = (s) => META.surahs[s - 1][0];
const count = (s) => META.surahs[s - 1][3];
const before = (x, y) => x[0] < y[0] || (x[0] === y[0] && x[1] <= y[1]);
function lastStart(list, s, a) {    // index (from 1) of the last start at or before s:a
  let lo = 0, hi = list.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (before(list[m], [s, a])) lo = m; else hi = m - 1; }
  return lo + 1;
}
const pageOf = (s, a) => lastStart(META.pages, s, a);
const juzOf = (s, a) => lastStart(META.juzs, s, a);
function step(s, a, d) {
  a += d;
  if (a < 1) { s -= 1; if (s < 1) return null; a = count(s); }
  if (a > count(s)) { s += 1; if (s > 114) return null; a = 1; }
  return [s, a];
}
const isSajda = (s, a) => META.sajdas.some((x) => x[0] === s && x[1] === a);

/* ---------- folding text for search; both keep a 1:1 index with the input ---------- */

const FOLD = { â: 'a', î: 'i', û: 'u', ı: 'i', ş: 's', ç: 'c', ğ: 'g', ö: 'o', ü: 'u', '’': "'", '‘': "'", '´': "'" };
const fold = (t) => Array.from(t, (c) => {
  const l = c === 'İ' ? 'i' : c === 'I' ? 'i' : c.toLowerCase();
  return FOLD[l] ?? (l.length === 1 ? l : c);
}).join('');
// Uthmani spelling often writes long "a" as a small mark, so alefs are ignored on both sides.
const foldAr = (t) => t.normalize('NFD').replace(/[یى]/g, 'ي').replace(/[^ء-ي ]|[اءـ]/g, '').replace(/ +/g, ' ').trim();

/* ---------- pieces ---------- */

function arabic(r, s, a) {
  if (set.yazi === 'medine') return r[0];
  const t = a === 1 && s !== 1 && s !== 9 ? r[5].slice(BASMALA.kolay.length + 1) : r[5];  // it is shown on its own line
  return /[\u064b-\u0652]/.test(t) ? t : r[0];  // letters like Elif Lâm Mîm need the long-reading signs
}
// Pause signs stand on a space of their own, so they never touch the vowels or start a line.
const arHTML = (r, s, a) => esc(arabic(r, s, a)).replace(/ ([\u06d6-\u06dc])/g, '<span class="wq">\u00a0$1</span>');
const arText = (r, s, a) => `${arHTML(r, s, a)}<span class="end">\u00a0\u06dd${num(a)}</span>`;

function mealHTML(rows, s, a, m) {
  // Some translations render a run of verses together and repeat the text; print it once.
  const same = (i) => rows[i - 1] && rows[i - 1][2 + m] === rows[a - 1][2 + m] && rows[a - 1][2 + m].length > 12;
  const label = set.meals.length > 1 ? `<b>${esc(MEALS[m])}</b> ` : '';
  if (same(a - 1)) return `<p class="meal same">${label}Bir önceki âyetle birlikte verildi.</p>`;
  let end = a;
  while (same(end + 1)) end += 1;
  return `<p class="meal">${label}${end > a ? `<i>${a}–${end}. âyetler:</i> ` : ''}${esc(rows[a - 1][2 + m])}</p>`;
}

const TEFSIR = '<details class="tef"><summary>Tefsir</summary><div></div></details>';
function diyanet(s, a) {            // their pages are numbered by the verse's place in the whole Qur'an
  let id = a;
  for (let i = 1; i < s; i += 1) id += count(i);
  return `https://kuran.diyanet.gov.tr/tefsir/${encodeURIComponent(name(s))}-suresi/${id}/${a}-ayet-tefsiri`;
}
async function fillTefsir(box, s, a) {
  const link = `<a class="out" href="${diyanet(s, a)}" target="_blank" rel="noopener">Diyanet tefsirini aç</a>`;
  try {
    const t = await tefsir(s);
    box.innerHTML = `<p class="meal">${esc(t.text[a - 1])}</p>
      <p class="src">Muhtasar Tefsir, QuranEnc.com, sürüm ${esc(t.version)}. Allah'ın sıfatlarını Selefî anlayışla açıklar. <a href="#hakkinda">Yorum farkı</a></p>${link}`;
  } catch {
    box.innerHTML = `<p class="src">Tefsir yüklenemedi. Kapatıp yeniden açın.</p>${link}`;
  }
}
function verseHTML(rows, s, a) {
  const k = `${s}:${a}`, r = rows[a - 1], saved = marks.includes(k);
  const sajda = isSajda(s, a) ? `<p class="sajda">Secde âyeti${k === '22:77' ? ' (Şâfiî mezhebine göre)' : ''}</p>` : '';
  return `<article class="verse" id="v-${s}-${a}" data-k="${k}">
    <div class="tools">
      <a class="no" href="#sure-${s}-${a}" aria-label="${esc(name(s))} ${a}. âyet">${a}</a>
      <button type="button" data-do="play" aria-label="${a}. âyeti dinle">${ICON.play}</button>
      <button type="button" data-do="mark" aria-pressed="${saved}" aria-label="${a}. âyeti kaydet">${ICON.mark}</button>
      <button type="button" data-do="copy" aria-label="${a}. âyeti kopyala">${ICON.copy}</button>
    </div>
    <div class="text">
      ${set.ar ? `<p class="ar" lang="ar" dir="rtl">${arText(r, s, a)}</p>` : ''}
      ${set.ok ? `<p class="ok">${esc(r[1])}</p>` : ''}
      ${set.meals.map((m) => mealHTML(rows, s, a, m)).join('')}
      ${sajda}${TEFSIR}
    </div></article>`;
}

const surahRow = ([n, meaning, ar, c, place], i) => `<li><a href="#sure-${i + 1}">
  <span class="n">${i + 1}</span><span class="t"><b>${esc(n)}</b><small>${esc(meaning)}, ${c} âyet, ${place}</small></span>
  <span class="a" lang="ar" dir="rtl">${esc(ar)}</span></a></li>`;

/* ---------- views ---------- */

let view = { type: '' };

async function home() {
  document.title = "Kur'an-ı Kerim";
  const d = new Date(), day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
  const [ds, da] = DAILY[day % DAILY.length].split(':').map(Number);
  const [rows, today] = await Promise.all([surah(ds), todayHTML()]);
  if (view.type !== 'ana') return;
  const cont = last && (last.view === 'sayfa'
    ? { href: `#sayfa-${last.p}`, text: `Kaldığın yer: ${last.p}. sayfa` }
    : { href: `#sure-${last.s}-${last.a}`, text: `Kaldığın yer: ${name(last.s)} ${last.a}` });
  main.innerHTML = `
  <section class="hero"><div class="in">
    <div class="say">
      <h1>Kur'an-ı Kerim</h1>
      <p>114 sûre; Arapça metni, okunuşu ve Türkçe mealleriyle.</p>
      <form id="quick" role="search"><label class="vh" for="q-home">Kur'an'da ara</label>
        <input id="q-home" type="search" placeholder="Sûre, âyet (2:255) ya da kelime" autocomplete="off" enterkeyhint="search"><button>Ara</button></form>
      <p class="go"><a class="solid" href="${cont ? cont.href : '#sure-1'}">${esc(cont ? cont.text : 'Fâtiha ile başla')}</a>
      <a href="#sayfa-${last?.view === 'sayfa' ? last.p : 1}">Mushaf sayfaları</a> <button type="button" class="install" hidden>Uygulamayı yükle</button></p>
    </div>
    <img src="img/cini.svg" alt="Lale, karanfil ve sümbüllü İznik çinisi pano" width="640" height="760">
  </div></section>
  ${today}
  ${shortcuts()}
  <section class="daily"><div class="in">
    <h2>Günün âyeti</h2>
    <p class="ar" lang="ar" dir="rtl">${arText(rows[da - 1], ds, da)}</p>
    ${set.ok ? `<p class="ok">${esc(rows[da - 1][1])}</p>` : ''}
    <p class="meal">${esc(rows[da - 1][2])}</p>
    <p><a href="#sure-${ds}-${da}">${esc(name(ds))} sûresi, ${da}. âyet</a></p>
  </div></section>
  <section class="lists"><div class="in">
    <div class="tabs" role="tablist"><button type="button" role="tab" id="tab-s" aria-controls="list" aria-selected="true">Sûreler</button><button type="button" role="tab" id="tab-j" aria-controls="list" aria-selected="false">Cüzler</button>
      <label class="vh" for="filter">Sûre süz</label><input id="filter" type="search" placeholder="Sûre adı" autocomplete="off"></div>
    <ol id="list" class="surahs" role="tabpanel">${META.surahs.map(surahRow).join('')}</ol>
  </div></section>`;
  paintInstall();
  const list = $('#list'), filter = $('#filter');
  const tab = (juz) => {
    $('#tab-s').setAttribute('aria-selected', !juz);
    $('#tab-j').setAttribute('aria-selected', juz);
    filter.hidden = juz;
    if (juz) {
      list.innerHTML = META.juzs.map(([s, a], i) => `<li><a href="#sayfa-${pageOf(s, a)}"><span class="n">${i + 1}</span>
        <span class="t"><b>${i + 1}. cüz</b><small>${esc(name(s))} ${a}. âyetten, ${pageOf(s, a)}. sayfa</small></span></a></li>`).join('');
    } else {
      const f = fold(filter.value.trim()).replace(/[' -]/g, '');
      const hits = META.surahs.map((x, i) => [x, i]).filter(([x, i]) => !f || String(i + 1) === f
        || fold(x[0]).replace(/[' -]/g, '').includes(f) || fold(x[1]).replace(/[' -]/g, '').includes(f));
      list.innerHTML = hits.map(([x, i]) => surahRow(x, i)).join('') || '<li class="none">Bu adla bir sûre yok.</li>';
    }
  };
  $('#tab-s').onclick = () => tab(false);
  $('#tab-j').onclick = () => tab(true);
  filter.oninput = () => tab(false);
  $('#quick').onsubmit = (e) => { e.preventDefault(); query = $('#q-home').value; location.hash = 'ara'; };
}

const showButtons = () => `<div class="show" role="group" aria-label="Metinde göster">${[['ar', 'Arapça', set.ar], ['ok', 'Okunuş', set.ok], ['meal', 'Meal', set.meals.length > 0]]
  .map(([k, t, on]) => `<button type="button" data-show="${k}" aria-pressed="${on}">${t}</button>`).join('')}</div>`;
function bindShow(redraw) {
  main.querySelectorAll('[data-show]').forEach((b) => {
    b.onclick = async () => {
      const k = b.dataset.show;
      if (k !== 'meal') set[k] = !set[k];
      else if (set.meals.length) { set.lastMeals = set.meals; set.meals = []; } else set.meals = set.lastMeals?.length ? set.lastMeals : [0];
      write('settings', set);
      await redraw();
      $(`[data-show="${k}"]`).focus({ preventScroll: true });
    };
  });
}

async function showSurah(s, a) {
  const [n, meaning, ar, c, place] = META.surahs[s - 1];
  document.title = `${n} sûresi | Kur'an-ı Kerim`;
  const rows = await surah(s);
  if (view.type !== 'sure' || view.s !== s) return;
  const p = pageOf(s, 1);
  const near = (x, w) => (x >= 1 && x <= 114 ? `<a href="#sure-${x}">${w}: ${esc(name(x))}</a>` : '<span></span>');
  main.innerHTML = `
  <section class="head"><div class="in">
    <div><h1>${esc(n)} sûresi</h1><p>${s}. sûre (${esc(meaning)}), ${c} âyet, ${place} döneminde indi.</p></div>
    <p class="big" lang="ar" dir="rtl">${esc(ar)}</p>
    <div class="acts"><button type="button" class="solid" id="play-all">${ICON.play} Sûreyi dinle</button>
      <a href="#sayfa-${p}">Mushaf sayfası ${p}</a> <a href="#ezber-${s}">Ezberle</a>
      <label class="jump">Âyet <select id="jump">${rows.map((_, i) => `<option>${i + 1}</option>`).join('')}</select></label>
      ${showButtons()}</div>
  </div></section>
  <div class="in reader">
    ${s !== 1 && s !== 9 ? `<p class="basmala" lang="ar" dir="rtl">${BASMALA[set.yazi]}</p>` : ''}
    ${!set.ar && !set.ok && !set.meals.length ? '<p class="note">Yukarıdan Arapça, okunuş ya da mealden en az birini açın.</p>' : ''}
    ${rows.map((_, i) => verseHTML(rows, s, i + 1)).join('')}
    <nav class="near" aria-label="Komşu sûreler">${near(s - 1, 'Önceki')}${near(s + 1, 'Sonraki')}</nav>
  </div>`;
  $('#play-all').onclick = () => play(s, 1, true);
  bindShow(async () => { await showSurah(s, 0); scrollTo(0, 0); });
  $('#jump').onchange = (e) => { location.hash = `sure-${s}-${e.target.value}`; };
  if (a) focusVerse(s, a);
  else remember({ view: 'sure', s, a: 1 });
  watchVerses();
  paintPlaying();
}

function focusVerse(s, a, smooth) {
  const el = document.getElementById(`v-${s}-${a}`);
  if (!el) return;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ block: 'start', behavior: smooth && !calm ? 'smooth' : 'instant' });
  if (smooth) return;
  main.querySelectorAll('.verse.target').forEach((x) => x.classList.remove('target'));
  el.classList.add('target');
  $('#jump').value = a;
  remember({ view: 'sure', s, a });
}

const remember = (v) => { last = v; write('last', v); };

let seen;
function watchVerses() {            // remembers the verse at the top of the screen
  seen?.disconnect();
  seen = new IntersectionObserver((es) => {
    const e = es.filter((x) => x.isIntersecting).pop();
    if (!e || view.type !== 'sure') return;
    const [s, a] = e.target.dataset.k.split(':').map(Number);
    remember({ view: 'sure', s, a });
    const j = $('#jump');
    if (j && document.activeElement !== j) j.value = a;
  }, { rootMargin: '-90px 0px -75% 0px' });
  main.querySelectorAll('.verse').forEach((v) => seen.observe(v));
}

let babWatch;
async function showCevsen(n) {
  document.title = 'Cevşen-i Kebir | Kur\'an-ı Kerim';
  const { babs, refrain } = await cevsen();
  if (view.type !== 'cevsen') return;
  const at = read('cevsen', 0);
  const lines = ([ar, ok, tr]) => `${set.ar ? `<p class="ar" lang="ar" dir="rtl">${esc(ar)}</p>` : ''}
    <div>${set.ok ? `<p class="ok">${esc(ok)}</p>` : ''}${set.meals.length ? `<p class="meal">${esc(tr)}</p>` : ''}</div>`;
  const title = (i) => (i < 100 ? `${i + 1}. bab` : 'Kapanış duası');
  main.innerHTML = `
  <section class="head"><div class="in">
    <div><h1>Cevşen-i Kebir</h1><p>100 babdan oluşan dua; her babın sonunda “Sübhâneke…” okunur.</p></div>
    <p class="big" lang="ar" dir="rtl">الجوشن الكبير</p>
    <div class="acts">${!n && at > 1 ? `<a class="solid" href="#cevsen-${at}">Kaldığın yer: ${title(at - 1)}</a>` : ''}
      <label class="jump">Bab <select id="jump">${babs.map((_, i) => `<option value="${i + 1}">${i < 100 ? i + 1 : 'Kapanış'}</option>`).join('')}</select></label>
      ${showButtons()}</div>
  </div></section>
  <div class="in reader cevsen">
    ${!set.ar && !set.ok && !set.meals.length ? '<p class="note">Yukarıdan Arapça, okunuş ya da mealden en az birini açın.</p>' : ''}
    ${babs.map((b, i) => `<section class="bab" id="b-${i + 1}" data-bab="${i + 1}"><h2>${title(i)}</h2>
      <ol>${b.map((r) => `<li>${lines(r)}</li>`).join('')}</ol>
      ${i < 100 ? `<div class="refrain">${lines(refrain[Math.floor(i / 30) % 3])}</div>` : ''}</section>`).join('')}
  </div>`;
  bindShow(async () => { const now = +$('#jump').value; await showCevsen(now); });
  const jump = $('#jump');
  jump.onchange = () => { if (location.hash === `#cevsen-${jump.value}`) focusBab(jump.value); else location.hash = `cevsen-${jump.value}`; };
  if (n) focusBab(n);
  const onScreen = new Set();
  babWatch = new IntersectionObserver((es) => {
    es.forEach((x) => onScreen[x.isIntersecting ? 'add' : 'delete'](+x.target.dataset.bab));
    if (!onScreen.size || view.type !== 'cevsen') return;
    const top = Math.min(...onScreen);
    if (document.activeElement !== jump) jump.value = top;
    if (scrollY > 200) write('cevsen', top);
  }, { rootMargin: '-90px 0px -75% 0px' });
  main.querySelectorAll('.bab').forEach((b) => babWatch.observe(b));
}
function focusBab(n) {
  document.getElementById(`b-${n}`).scrollIntoView({ block: 'start', behavior: 'instant' });
  $('#jump').value = n;
  write('cevsen', +n);
}

async function showPage(p) {
  document.title = `${p}. sayfa | Kur'an-ı Kerim`;
  const [s0, a0] = META.pages[p - 1];
  const stop = META.pages[p] ? step(...META.pages[p], -1) : [114, 6];
  const need = [];
  for (let s = s0; s <= stop[0]; s += 1) need.push(s);
  const all = await Promise.all(need.map(surah));
  if (view.type !== 'sayfa' || view.p !== p) return;
  const body = need.map((s, i) => {
    const from = s === s0 ? a0 : 1, to = s === stop[0] ? stop[1] : count(s);
    let h = from === 1 ? `<h2><span lang="ar" dir="rtl">سورة ${esc(META.surahs[s - 1][2])}</span><a href="#sure-${s}">${esc(name(s))} sûresi</a></h2>${s !== 1 && s !== 9 ? `<p class="basmala" lang="ar" dir="rtl">${BASMALA[set.yazi]}</p>` : ''}` : '';
    h += '<p class="flow" lang="ar" dir="rtl">';
    for (let a = from; a <= to; a += 1) h += `<span class="w" role="button" tabindex="0" data-k="${s}:${a}">${arText(all[i][a - 1], s, a)}</span> `;
    return h + '</p>';
  }).join('');
  main.innerHTML = `
  <div class="in mushaf">
    <div class="bar"><button type="button" data-pick="s" aria-haspopup="dialog" aria-label="Sûre seç, şu an ${need.map((s) => esc(name(s))).join(', ')}">${need.map((s) => esc(name(s))).join(', ')}</button>
      <label>Sayfa <input id="page-no" type="number" inputmode="numeric" min="1" max="604" value="${p}"> / 604</label><button type="button" data-pick="j" aria-haspopup="dialog" aria-label="Cüz seç, şu an ${juzOf(s0, a0)}. cüz">${juzOf(s0, a0)}. cüz</button></div>
    <div class="leaf">${body}</div>
    <nav class="near" aria-label="Sayfalar">${p > 1 ? `<a href="#sayfa-${p - 1}">Önceki sayfa</a>` : '<span></span>'}
      <button type="button" class="solid" id="play-page">${ICON.play} Sayfayı dinle</button>
      ${p < 604 ? `<a href="#sayfa-${p + 1}">Sonraki sayfa</a>` : '<span></span>'}</nav>
    <p class="done">${isRead(p) ? `<button type="button" class="plain" id="read" aria-pressed="true">${ICON.check} Okundu</button>` : `<button type="button" class="plain" id="read" aria-pressed="false">${p < 604 ? 'Okudum, sonraki sayfa' : 'Okudum'}</button>`}
      <a href="#hatim">Hatim: ${hatim.pages.length} / 604</a></p>
    <p class="note">Meali görmek için bir âyete dokunun.</p>
    <div id="peek" hidden></div>
  </div>`;
  $('#page-no').onchange = (e) => {
    const v = Math.min(604, Math.max(1, Math.round(+e.target.value) || p));
    location.hash = 'sayfa-' + v;
    e.target.value = v;
  };
  main.querySelectorAll('[data-pick]').forEach((b) => { b.onclick = () => openPicker(b.dataset.pick, need, juzOf(s0, a0)); });
  $('#read').onclick = () => {
    if (isRead(p)) { setRead([p], false); toast(`${p}. sayfanın işareti kaldırıldı`); showPage(p); return; }
    setRead([p], true, true);
    if (!nextUnread() || p === 604) location.hash = 'hatim'; else { toast(`${p}. sayfa okundu`); location.hash = `sayfa-${p + 1}`; }
  };
  $('#play-page').onclick = () => play(s0, a0, a0 === 1);
  remember({ view: 'sayfa', p, s: s0, a: a0 });
  paintPlaying();
}

// Surah / juz chooser opened from the mushaf page; every entry leads to a page.
function openPicker(kind, surahs, juz) {
  const box = $('#picker'), list = $('#pick-list'), find = $('#pick-find');
  const row = (p, n, title, sub, on) => `<li><a href="#sayfa-${p}"${on ? ' aria-current="true"' : ''}><span class="n">${n}</span>
    <span class="t"><b>${esc(title)}</b><small>${esc(sub)}</small></span></a></li>`;
  const draw = (k) => {
    kind = k;
    $('#pick-s').setAttribute('aria-selected', k === 's');
    $('#pick-j').setAttribute('aria-selected', k === 'j');
    find.hidden = k === 'j';
    const f = fold(find.value.trim()).replace(/[' -]/g, '');
    list.innerHTML = k === 'j'
      ? META.juzs.map(([s, a], i) => row(pageOf(s, a), i + 1, `${i + 1}. cüz`, `${name(s)} ${a}. âyetten, ${pageOf(s, a)}. sayfa`, i + 1 === juz)).join('')
      : META.surahs.map((x, i) => (!f || String(i + 1) === f || fold(x[0]).replace(/[' -]/g, '').includes(f)
        ? row(pageOf(i + 1, 1), i + 1, x[0], `${x[3]} âyet, ${pageOf(i + 1, 1)}. sayfa`, surahs.includes(i + 1)) : '')).join('') || '<li class="none">Bu adla bir sûre yok.</li>';
    if (!f) list.querySelector('[aria-current]')?.scrollIntoView({ block: 'center' });
  };
  find.value = '';
  $('#pick-s').onclick = () => draw('s');
  $('#pick-j').onclick = () => draw('j');
  find.oninput = () => { draw('s'); list.scrollTop = 0; };
  list.onclick = (e) => { if (e.target.closest('a')) box.close(); };
  box.showModal();
  draw(kind);
}
$('#pick-close').onclick = () => $('#picker').close();
$('#picker').addEventListener('click', (e) => { if (e.target.id === 'picker') e.target.close(); });

async function peek(k) {            // translation card under the mushaf page
  const [s, a] = k.split(':').map(Number), rows = await surah(s), box = $('#peek');
  if (!box) return;
  main.querySelectorAll('.w.target').forEach((x) => x.classList.remove('target'));
  $(`.w[data-k="${k}"]`)?.classList.add('target');
  box.hidden = false;
  box.dataset.k = k;
  const keep = set.meals.length ? set.meals : [0];
  box.innerHTML = `<div class="tools"><a href="#sure-${s}-${a}">${esc(name(s))} ${a}</a>
    <button type="button" data-do="play" aria-label="Âyeti dinle">${ICON.play}</button>
    <button type="button" data-do="mark" aria-pressed="${marks.includes(k)}" aria-label="Âyeti kaydet">${ICON.mark}</button>
    <button type="button" data-do="copy" aria-label="Âyeti kopyala">${ICON.copy}</button>
    <button type="button" data-do="shut">Kapat</button></div>
    ${set.ok ? `<p class="ok">${esc(rows[a - 1][1])}</p>` : ''}${keep.map((m) => mealHTML(rows, s, a, m)).join('')}${TEFSIR}`;
}

let query = '';
let index;                          // [s, a, foldedArabic, foldedTransliteration, ...foldedMeals]
async function buildIndex(progress) {
  if (index) return index;
  let done = 0;
  const all = await Promise.all(META.surahs.map((_, i) => surah(i + 1).then((r) => { done += 1; progress(done); return r; })));
  index = all.flatMap((rows, i) => rows.map((r, j) => [i + 1, j + 1, foldAr(r[5]), ...r.slice(1, 5).map(fold)]));
  return index;
}

function findRefs(q) {              // "2:255", "2/255", "bakara 255", "yasin"
  const m = q.match(/^(\d{1,3})(?:\s*[:/., -]\s*(\d{1,3}))?$/);
  if (m) {
    const s = +m[1], a = +(m[2] || 0);
    return s >= 1 && s <= 114 && a <= count(s) ? [[s, a]] : [];
  }
  const t = fold(q).match(/^(.*?)(?:\s+suresi)?(?:[\s:,]+(\d{1,3})(?:\s*\.?\s*ayet\w*)?)?$/);
  const key = t && t[1].replace(/[' -]/g, '');
  if (!key || key.length < 2) return [];
  return META.surahs.map((x, i) => [i + 1, +(t[2] || 0), fold(x[0]).replace(/[' -]/g, '')])
    .filter(([s, a, n]) => (t[2] ? n === key || n.startsWith(key) : n.startsWith(key)) && a <= count(s)).slice(0, 4);
}

function highlight(text, words) {
  const f = fold(text), on = new Array(text.length).fill(false);
  for (const w of words) for (let i = f.indexOf(w); i >= 0; i = f.indexOf(w, i + 1)) on.fill(true, i, i + w.length);
  let h = '', open = false;
  for (let i = 0; i < text.length; i += 1) {
    if (on[i] !== open) { h += on[i] ? '<mark>' : '</mark>'; open = on[i]; }
    h += esc(text[i]);
  }
  return h + (open ? '</mark>' : '');
}

function searchView() {
  document.title = "Ara | Kur'an-ı Kerim";
  main.innerHTML = `<section class="head"><div class="in">
    <h1>Kur'an'da ara</h1>
    <form id="search" role="search"><label class="vh" for="q">Aranacak</label><input id="q" type="search" value="${esc(query)}" placeholder="sabır, 2:255, Yâsîn, رحمة" autocomplete="off" enterkeyhint="search"><button>Ara</button></form>
    <label class="jump">Şurada <select id="q-in"><option value="m">Seçili mealde</option><option value="o">Okunuşta</option></select></label>
  </div></section><div class="in results" id="results" aria-live="polite"><p class="note">Sûre adı, âyet numarası, Türkçe ya da Arapça kelime yazın.</p></div>`;
  $('#search').onsubmit = (e) => { e.preventDefault(); query = $('#q').value; runSearch(); };
  $('#q-in').onchange = () => runSearch();
  if (query.trim()) runSearch(); else $('#q').focus({ preventScroll: true });
}

async function runSearch() {
  const q = query.trim(), out = $('#results'), token = (runSearch.token = {});
  if (!q) return;
  const refs = findRefs(q).map(([s, a]) => `<li><a href="#sure-${s}${a ? '-' + a : ''}"><b>${esc(name(s))} sûresi${a ? `, ${a}. âyet` : ''}</b> aç</a></li>`).join('');
  const top = refs ? `<ul class="refs">${refs}</ul>` : '';
  if (/^\d[\d\s:/.,-]*$/.test(q)) { out.innerHTML = top || '<p class="note">Böyle bir âyet yok. Örnek: 2:255</p>'; return; }
  out.innerHTML = top + '<p class="note" id="prog">Mealler yükleniyor…</p>';
  let idx;
  try {
    idx = await buildIndex((n) => { const p = $('#prog'); if (p) p.textContent = `Mealler yükleniyor: ${n} / 114 sûre`; });
  } catch {
    if (token === runSearch.token) out.innerHTML = top + '<p class="note">Meallerin bir kısmı yüklenemedi. Bağlantınızı denetleyip yeniden arayın.</p>';
    return;
  }
  if (token !== runSearch.token || !out.isConnected) return;
  const arabic = /[ء-ي]/.test(q), m = set.meals[0] ?? 0, col = arabic ? 2 : $('#q-in').value === 'o' ? 3 : 4 + m;
  const words = (arabic ? foldAr(q) : fold(q)).split(/\s+/).filter((w) => w.length > (arabic ? 0 : 1));
  // A word must begin where a word begins: "nur" should not find "onur".
  const at = (t, w) => { for (let i = t.indexOf(w); i >= 0; i = t.indexOf(w, i + 1)) if (i === 0 || !/[a-z]/.test(t[i - 1])) return true; return false; };
  const hits = words.length ? idx.filter((r) => words.every((w) => (arabic ? r[col].includes(w) : at(r[col], w)))) : [];
  const where = arabic ? 'Arapça metinde' : col === 3 ? 'okunuşta' : `${MEALS[m]} mealinde`;
  out.innerHTML = `${top}<h2>${hits.length ? `${hits.length} âyette geçiyor` : 'Sonuç yok'}</h2>
    <p class="note">${esc(where)} arandı.${hits.length ? '' : ' Daha kısa bir kelime ya da farklı bir yazım deneyin.'}</p><ol id="hits"></ol>`;
  const list = $('#hits');
  const more = async (from) => {
    const part = hits.slice(from, from + 40);
    const texts = await Promise.all(part.map(([s]) => surah(s)));
    if (!list.isConnected) return;
    list.insertAdjacentHTML('beforeend', part.map(([s, a], i) => {
      const r = texts[i][a - 1];
      return `<li><a href="#sure-${s}-${a}"><b>${esc(name(s))} ${a}</b>${arabic || set.ar ? `<span class="ar" lang="ar" dir="rtl">${arHTML(r, s, a)}</span>` : ''}
        <span>${arabic ? esc(r[2 + m]) : highlight(r[col - 2], words)}</span></a></li>`;
    }).join(''));
    $('#more')?.remove();
    if (hits.length > from + 40) {
      list.insertAdjacentHTML('afterend', `<button type="button" id="more" class="solid">Sonraki ${Math.min(40, hits.length - from - 40)} âyet</button>`);
      $('#more').onclick = () => more(from + 40);
    }
  };
  if (hits.length) more(0);
}

async function marksView() {
  document.title = "Kayıtlar | Kur'an-ı Kerim";
  const items = marks.map((k) => k.split(':').map(Number));
  const rows = await Promise.all(items.map(([s]) => surah(s)));
  if (view.type !== 'kayitlar') return;
  main.innerHTML = `<section class="head"><div class="in"><h1>Kayıtlı âyetler</h1>
    <p>${items.length ? `${items.length} âyet. Kayıtlar yalnızca bu tarayıcıda durur.` : 'Henüz kayıt yok.'}</p></div></section>
    <div class="in reader">${items.map(([s, a], i) => `<h2 class="from"><a href="#sure-${s}-${a}">${esc(name(s))} ${a}</a></h2>${verseHTML(rows[i], s, a)}`).join('')
      || '<p class="note">Okurken bir âyetin yanındaki yer imine dokunun; burada görünür. <a href="#sure-1">Fâtiha sûresini aç</a></p>'}</div>`;
  paintPlaying();
}

function about() {
  document.title = "Hakkında | Kur'an-ı Kerim";
  main.innerHTML = `<section class="head"><div class="in"><h1>Hakkında</h1><p>Metinlerin nereden geldiği ve nasıl denetlendiği.</p></div></section>
  <div class="in prose">
    <h2>Arapça metin</h2>
    <p>Âsım kıraatinin Hafs rivayeti. Ayarlar'dan iki yazıdan birini seçebilirsiniz; okunan metin aynıdır, yalnızca yazılışı farklıdır.</p>
    <p><b>Kolay okunan:</b> Yuvarlak cezm, düz tenvin ve açık yazılan eliflerle, Türkiye'de alışılan yazıya yakındır. <a href="https://tanzil.net">Tanzil Project</a>'in Simple Plain 1.1 metnidir (CC BY 3.0). Uzatma (med) işaretleri ile imâle ve işmam gibi ince okuyuş işaretleri bu yazıda yoktur; onlar için Medine yazısını seçin.</p>
    <p><b>Medine mushafı:</b> Osmânî imlâ. Metin, Amiri Quran yazı tipini hazırlayan Khaled Hosny'nin veri setinden alındı ve 6236 âyetin tamamı iki ayrı dijital nüshayla karşılaştırıldı: harfler her âyette aynı, hareke farkları tek tek incelendi. Kolay okunan yazının harf ve harekeleri de bu metinle karşılaştırıldı.</p>
    <p>Bu denetim yazılımla yapıldı; Diyanet İşleri Başkanlığı Mushafları İnceleme ve Kıraat Kurulu onayının yerini tutmaz. Türkiye'de basılan mushaflarla imlâ ve durak işareti farkları görülebilir.</p>
    <h2>Mealler</h2>
    <p>Diyanet Vakfı ve Elmalılı Hamdi Yazır (sadeleştirilmiş) mealleri Tanzil.net, Şaban Piriş meali QuranEnc.com kaynaklıdır. İlk ikisinde yalnız açık dizgi hataları (eksik harf, bitişik yazılmış kelime gibi) düzeltildi. Mealler çeviridir; Kur'an'ın kendisi yerine geçmez. Telif hakları sahiplerine aittir.</p>
    <h2>Tefsir</h2>
    <p>Âyetlerin altında açılan metin, Tefsir Merkezi'nin (Riyad) hazırladığı Muhtasar Tefsir'in Türkçe çevirisidir. <a href="https://quranenc.com/tr/browse/turkish_mokhtasar">QuranEnc.com</a>'dan alındı ve hiç değiştirilmedi.</p>
    <p>Bu tefsir, Allah'ın sıfatlarını anlatan âyetleri (arş, kürsî, el, yüz gibi) Selefî anlayışla, görünen anlamına yakın açıklar. Türkiye'de yaygın olan Mâtürîdî ve Eş'arî anlayışta bu ifadeler Allah'ın yaratılmışlara benzemediği vurgulanarak yorumlanır. Bu yüzden her âyette Diyanet İşleri Başkanlığı'nın Kur'an Yolu tefsirine giden bir bağlantı da var; o sayfa Diyanet'in sitesinde açılır ve internet gerektirir.</p>
    <h2>Özel günler</h2>
    <p>Kandil, Ramazan ve bayram tarihleri Diyanet takvimine göredir. Duaların altında kaynağı yazar; hadis dualarının okunuşu ve anlamı bu site için yazıldı. Bunları bir hoca denetlemedi.</p>
    <h2>Okunuş</h2>
    <p>Okunuş, kaynak metin esas alınıp her âyette Arapça harekelere göre düzeltildi: ü ve u ayrımı, ı ve i ayrımı, uzatmalar, yazım hataları ve bitişik okunan harfler (idgam ve iklab). Örneğin "yekun lehu" değil "yekül lehû". Virgüller durulan yerleri gösterir.</p>
    <p>Bu düzeltmeyi yazılım yaptı, bir hoca denetiminden geçmedi. Latin harfleri Arapça sesleri tam karşılamaz: ince ve kalın s, h, t gibi harfler aynı yazılır. Okunuş yalnızca yardımcıdır; doğru telaffuz için kıraati dinleyin.</p>
    <h2>Cevşen</h2>
    <p>Cevşen Kur'an'dan bir bölüm değil, Hz. Peygamber'e nispet edilen bir duadır; rivayetin sıhhati konusunda âlimler farklı görüştedir. Metin, Türkiye'de yaygın olan (Risale-i Nur geleneğindeki) tertiptedir; bu tertipte bulunan kapanış duası da eklendi.</p>
    <p>Arapça, okunuş ve meal <a href="https://github.com/alperenugus/cevsen">alperenugus/cevsen</a> veri setinden (CC BY 4.0) alındı. Okunuş, Kur'an'daki gibi Arapça harekelere göre düzeltildi ve birleşen harfler okunduğu gibi yazıldı: "Yâ Men lehü'l-mülkü" değil "Yâ Mel lehü'l-mülkü". Meal, Arapçasıyla ve aynı mealin iki ayrı kopyasıyla satır satır karşılaştırıldı: yazım hataları düzeltildi, Arapçasından ayrılan beş ifade (39, 59, 65. bablar ve kapanış duası) değiştirildi. Bunları da bir hoca denetlemedi. 100 babın Arapçası, fasiharapca.com'da yayınlanan metinle harf harf karşılaştırıldı: isimler aynı, yalnızca 37. ve 47. bablarda ikişer ismin sırası farklı. Bu denetim de yazılımla yapıldı.</p>
    <h2>Mushaf sayfaları</h2>
    <p>Sayfa sınırları 604 sayfalık Medine mushafıyla aynıdır; satır düzeni ekran genişliğine göre değişir.</p>
    <h2>Ses</h2>
    <p>Kıraat kayıtları EveryAyah.com'dan çalınır ve internet gerektirir. Metinler, bir kez açıldıktan sonra çevrimdışı da okunur.</p>
  </div>`;
}

/* ---------- hatim: which of the 604 pages have been read ---------- */

const dateStr = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const inDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return dateStr(d); };
const hatim = Object.assign({ pages: [], end: '', done: 0, day: '', today: [] }, read('hatim', {}));
const isRead = (p) => hatim.pages.includes(p);
function setRead(list, on, counts) {  // counts: pages read just now, so they belong to today's target
  if (hatim.day !== dateStr()) { hatim.day = dateStr(); hatim.today = []; }
  const fresh = list.filter((p) => !isRead(p));
  hatim.pages = hatim.pages.filter((p) => !list.includes(p));
  if (on) hatim.pages = [...hatim.pages, ...list].sort((x, y) => x - y);
  hatim.today = on ? [...hatim.today, ...(counts ? fresh : [])] : hatim.today.filter((p) => !list.includes(p));
  write('hatim', hatim);
}
const nextUnread = (from = 1, to = 604) => { for (let p = from; p <= to; p += 1) if (!isRead(p)) return p; return 0; };
function juzPages(j) {
  const from = pageOf(...META.juzs[j - 1]), to = j < 30 ? pageOf(...META.juzs[j]) - 1 : 604;
  return [...Array(to - from + 1)].map((_, i) => from + i);
}
function hatimPlan() {                // what is left for today, in words
  const left = 604 - hatim.pages.length;
  if (!hatim.end || !left) return '';
  const days = Math.round((Date.parse(hatim.end) - Date.parse(dateStr())) / 864e5) + 1;
  if (days < 1) return 'Hedef günü geçti. Yeni bir süre seçebilirsiniz.';
  const now = hatim.day === dateStr() ? hatim.today.length : 0, goal = Math.ceil((left + now) / days);
  const end = new Date(`${hatim.end}T12:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
  return `${now >= goal ? `Bugünün hedefi tamam (${now} sayfa).` : `Bugün ${goal} sayfa; ${now ? `${now} sayfası okundu` : 'henüz okunmadı'}.`} Bitiş: ${end}.`;
}
const meter = (n, all, label) => `<div class="meter" role="progressbar" aria-label="${label}" aria-valuemin="0" aria-valuemax="${all}" aria-valuenow="${n}"><i style="width:${(n / all) * 100}%"></i></div>`;

function showHatim() {
  document.title = "Hatim takibi | Kur'an-ı Kerim";
  const n = hatim.pages.length, next = nextUnread(), plan = hatimPlan();
  main.innerHTML = `<section class="head"><div class="in">
    <div><h1>Hatim takibi</h1><p>${n ? `604 sayfanın ${n} sayfası okundu${next ? `, ${604 - n} sayfa kaldı` : ''}.` : 'Okuduğunuz sayfaları işaretleyin, kaldığınız yer kaybolmasın.'}${hatim.done ? ` Tamamlanan hatim: ${hatim.done}.` : ''}</p></div>
    <p class="pct">%${Math.floor((n / 604) * 100)}</p>
    ${meter(n, 604, 'Okunan sayfa')}
    <div class="acts">${next ? `<a class="solid" href="#sayfa-${next}">${n ? 'Devam et' : 'Başla'}: ${next}. sayfa</a>` : '<button type="button" class="solid" id="h-new">Yeni hatme başla</button>'}
      ${next ? `<label class="jump">Hedef <select id="h-days"><option value="">${hatim.end ? 'Değiştir' : 'Süre seçin'}</option>${[10, 15, 30, 40, 60, 90, 180, 365].map((d) => `<option value="${d}">${d} günde</option>`).join('')}${hatim.end ? '<option value="0">Hedefi kaldır</option>' : ''}</select></label>` : ''}</div>
  </div></section>
  <div class="in reader hatim">
    ${next ? '' : '<p class="plan">Hatminiz tamam. Allah kabul etsin.</p>'}${plan ? `<p class="plan">${plan}</p>` : ''}
    <p class="note">Mushaf sayfasının altındaki “Okudum” düğmesi sayfayı işaretler. Daha önce okuduğunuz cüzleri buradan topluca işaretleyebilirsiniz. Kayıt yalnızca bu tarayıcıda durur.</p>
    <ol class="juzs">${META.juzs.map((_, i) => {
      const pages = juzPages(i + 1), c = pages.filter(isRead).length, all = c === pages.length;
      return `<li><a href="#sayfa-${nextUnread(pages[0], pages.at(-1)) || pages[0]}"><b>${i + 1}. cüz</b><small>${all ? 'Tamam' : `${c} / ${pages.length} sayfa`}</small>${meter(c, pages.length, `${i + 1}. cüz`)}</a>
        <button type="button" data-juz="${i + 1}" aria-pressed="${all}" aria-label="${i + 1}. cüzün tamamını okudum">${ICON.check}</button></li>`;
    }).join('')}</ol>
    ${n && next ? '<p><button type="button" class="plain" id="h-reset">Hatmi sıfırla</button></p>' : ''}
  </div>`;
  main.querySelectorAll('[data-juz]').forEach((b) => {
    b.onclick = () => { setRead(juzPages(+b.dataset.juz), b.getAttribute('aria-pressed') !== 'true'); showHatim(); $(`[data-juz="${b.dataset.juz}"]`).focus({ preventScroll: true }); };
  });
  const clear = (done) => { Object.assign(hatim, { pages: [], today: [], end: '', done: hatim.done + done }); write('hatim', hatim); showHatim(); scrollTo(0, 0); };
  if ($('#h-days')) $('#h-days').onchange = (e) => { hatim.end = +e.target.value ? inDays(+e.target.value - 1) : ''; write('hatim', hatim); showHatim(); $('#h-days').focus(); };
  if ($('#h-new')) $('#h-new').onclick = () => clear(1);
  if ($('#h-reset')) $('#h-reset').onclick = (e) => {   // asks once more in place
    if (e.target.dataset.sure) return clear(0);
    e.target.dataset.sure = 1;
    e.target.textContent = `${n} sayfanın işareti silinecek. Silmek için bir daha dokunun`;
  };
}

/* ---------- installing on a phone or computer ---------- */

let offer;                          // the browser's own install question, when it has one
const iPhone = /iPhone|iPad|iPod/.test(navigator.userAgent);
const canInstall = () => self === top && !matchMedia('(display-mode: standalone)').matches && !navigator.standalone && (offer || iPhone);
function paintInstall() { const b = $('.install'); if (b) b.hidden = !canInstall(); }
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e; paintInstall(); });
addEventListener('appinstalled', () => { offer = null; paintInstall(); toast('Uygulama yüklendi'); });
main.addEventListener('click', async (e) => {
  if (!e.target.closest('.install')) return;
  if (!offer) return toast("Safari'de Paylaş düğmesine, sonra “Ana Ekrana Ekle”ye dokunun.", 7000);
  offer.prompt();
  await offer.userChoice;
  offer = null;                     // a browser lets the question be asked once
  paintInstall();
});

// The service worker keeps whatever is fetched, so fetching every text once is enough to read offline.
let getting = false;
async function getAll(tell) {
  if (getting) return;
  getting = true;
  const files = [...META.surahs.flatMap((_, i) => [`data/${i + 1}.json`, `data/tefsir/${i + 1}.json`]), 'data/cevsen.json'];
  const b = $('#get-all');
  let n = 0;
  try {
    while (n < files.length) {
      await Promise.all(files.slice(n, n + 8).map((f) => fetch(f).then((r) => { if (!r.ok) throw new Error(`${f} ${r.status}`); return r.blob(); })));
      n = Math.min(files.length, n + 8);
      b.textContent = `İndiriliyor: %${Math.floor((n / files.length) * 100)}`;
    }
    write('offline', true);
    b.textContent = 'Bütün metinler indirildi';
    if (tell) toast('Metinlerin hepsi artık internetsiz de açılır');
  } catch {
    b.textContent = 'İndirme yarım kaldı, yeniden dene';
  }
  getting = false;
}
$('#get-all').onclick = () => getAll(true);
async function keepOffline() {       // an update clears the saved files, so fetch them again
  if (!navigator.serviceWorker?.controller || !read('offline', false)) return;
  $('#get-all').textContent = 'Bütün metinler indirildi';
  if (!(await caches.match('data/cevsen.json')) || !(await caches.match('data/tefsir/114.json'))) getAll(false);
}

/* ---------- shortcuts ---------- */

const NAMAZ = [1, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114];
function shortcuts() {
  const s = (n, t = name(n)) => [`sure-${n}`, t, `${n}. sûre, ${count(n)} âyet`];
  const list = [['hatim', 'Hatim takibi', hatim.pages.length ? `${hatim.pages.length} / 604 sayfa` : 'Okuduğun sayfaları işaretle'],
    ['ezber', 'Ezber', 'Dinle, tekrarla, kendini dene'], ['namaz', 'Namaz sûreleri', "Fâtiha ve Fîl'den Nâs'a"],
    s(36), s(67, 'Mülk (Tebâreke)'), ['sayfa-582', 'Amme cüzü', '30. cüz, 582. sayfadan'], ['sure-2-255', 'Âyetel Kürsî', 'Bakara 255'],
    s(18), s(55), s(56), s(48), ['cevsen', 'Cevşen', '100 bab ve kapanış duası'],
    ['gunler', 'Özel günler', 'Kandil, Ramazan, bayram, cuma']];
  return `<section class="cuts"><div class="in"><h2>Kısa yollar</h2>
    <ul>${list.map(([h, t, d]) => `<li><a href="#${h}"><b>${esc(t)}</b><small>${esc(d)}</small></a></li>`).join('')}</ul></div></section>`;
}

/* ---------- special days and their prayers ---------- */

// data/gunler.json: dates [first, last or '', day]; the order of `days` is the order of importance.
// A kandil is the night after the date given, so it lasts until the next morning.
let GUNLER;
const gunler = async () => (GUNLER ??= await getJSON('data/gunler.json'));
const plusDays = (s, n) => { const d = new Date(`${s}T12:00`); d.setDate(d.getDate() + n); return dateStr(d); };
const dayGap = (from, to) => Math.round((new Date(`${to}T12:00`) - new Date(`${from}T12:00`)) / 864e5);
const longDate = (s) => new Date(`${s}T12:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' });
function daysOn(G, now = new Date()) {
  const t = dateStr(now), night = now.getHours() < 6 ? plusDays(t, -1) : t;
  const on = G.dates.filter(([a, b, id]) => (G.days[id].night ? a === night : a <= t && t <= (b || a))).map((x) => x[2]);
  if (now.getDay() === 5) on.push('cuma');
  return Object.keys(G.days).filter((id) => on.includes(id));
}
const nextDay = (G) => G.dates.find(([a]) => a > dateStr());
const inText = (n) => (n === 1 ? 'yarın' : `${n} gün sonra`);
async function duaHTML(G, id) {
  const day = G.days[id];
  const one = async (k) => {
    if (G.duas[k]) {
      const [ar, ok, tr, src] = G.duas[k];
      return `${set.ar ? `<p class="ar" lang="ar" dir="rtl">${esc(ar)}</p>` : ''}${set.ok ? `<p class="ok">${esc(ok)}</p>` : ''}
        ${set.meals.length ? `<p class="meal">${esc(tr)}</p>` : ''}<p class="src">${esc(src)}</p>`;
    }
    const [s, a] = k.split(':').map(Number), rows = await surah(s);
    return `${set.ar ? `<p class="ar" lang="ar" dir="rtl">${arText(rows[a - 1], s, a)}</p>` : ''}${set.ok ? `<p class="ok">${esc(rows[a - 1][1])}</p>` : ''}
      ${set.meals.length ? mealHTML(rows, s, a, set.meals[0]) : ''}<p class="src"><a href="#sure-${s}-${a}">${esc(name(s))} sûresi, ${a}. âyet</a></p>`;
  };
  const parts = await Promise.all(day.dua.map(one));
  return `<p>${esc(day.note)}</p>${parts.map((x) => `<div class="dua">${x}</div>`).join('')}
    ${day.more ? `<p class="more">${day.more.map(([h, t]) => `<a href="#${h}">${esc(t)}</a>`).join('')}</p>` : ''}`;
}
async function todayHTML() {
  try {
    const G = await gunler(), [id, ...rest] = daysOn(G), next = nextDay(G);
    const soon = next ? `<p class="soon">Yaklaşan: <a href="#gunler-${next[2]}">${esc(G.days[next[2]].name)}</a>, ${longDate(next[0])} (${inText(dayGap(dateStr(), next[0]))})</p>` : '';
    if (!id) return soon && `<section class="next"><div class="in">${soon}</div></section>`;
    return `<section class="daily today"><div class="in">
      <h2>${G.days[id].night ? 'Bu gece' : 'Bugün'}: ${esc(G.days[id].name)}</h2>
      ${await duaHTML(G, id)}
      ${rest.length ? `<p>Bugün ayrıca: ${rest.map((x) => `<a href="#gunler-${x}">${esc(G.days[x].name)}</a>`).join(', ')}</p>` : ''}
      ${soon}</div></section>`;
  } catch { return ''; }            // the home page is still useful without it
}
async function showDays(id) {
  document.title = "Özel günler | Kur'an-ı Kerim";
  const G = await gunler(), t = dateStr(), now = daysOn(G);
  const when = (k) => (now.includes(k) ? '' : G.dates.find(([a, , x]) => x === k && a > t)?.[0]);
  const text = (k) => {
    if (now.includes(k)) return G.days[k].night ? 'Bu gece' : 'Bugün';
    if (k === 'cuma') return 'Her cuma';
    return when(k) ? `${longDate(when(k))}${G.days[k].night ? ' gecesi' : ''} (${inText(dayGap(t, when(k)))})` : 'Yeni tarihi henüz eklenmedi';
  };
  const order = Object.keys(G.days).sort((a, b) => (when(a) ?? '9').localeCompare(when(b) ?? '9'));
  const duas = await Promise.all(order.map((k) => duaHTML(G, k)));
  if (view.type !== 'gunler') return;
  main.innerHTML = `<section class="head"><div class="in">
    <div><h1>Özel günler ve duaları</h1><p>Günü gelince duası ana sayfada kendiliğinden görünür.</p></div>
    <div class="acts">${showButtons()}</div>
  </div></section>
  <div class="in reader">${order.map((k, i) => `<section id="g-${k}" class="short gun"><h2>${esc(G.days[k].name)}</h2><p class="date">${text(k)}</p>${duas[i]}</section>`).join('')}
    <p class="note">Tarihler Diyanet takvimine göredir. Çoğu gün için Peygamberimizden özel bir dua nakledilmemiştir; o günlere Kur'an'dan uygun bir dua seçildi.</p></div>`;
  bindShow(async () => { const y = scrollY; await showDays(); scrollTo(0, y); });
  if (id) document.getElementById(`g-${id}`)?.scrollIntoView({ block: 'start', behavior: 'instant' });
}

async function showNamaz() {
  document.title = "Namaz sûreleri | Kur'an-ı Kerim";
  const all = await Promise.all(NAMAZ.map(surah));
  if (view.type !== 'namaz') return;
  main.innerHTML = `<section class="head"><div class="in">
    <div><h1>Namaz sûreleri</h1><p>Fâtiha ile Fîl'den Nâs'a kadar olan kısa sûreler.</p></div>
    <div class="acts"><label class="jump">Sûre <select id="n-jump">${NAMAZ.map((s) => `<option value="${s}">${esc(name(s))}</option>`).join('')}</select></label>${showButtons()}</div>
  </div></section>
  <div class="in reader">${NAMAZ.map((s, i) => `<section id="n-${s}" class="short"><h2>${esc(name(s))} sûresi</h2>
    <p class="go2"><button type="button" class="solid" data-play="${s}">${ICON.play} Dinle</button> <a href="#ezber-${s}">Ezberle</a></p>
    ${s > 1 ? `<p class="basmala" lang="ar" dir="rtl">${BASMALA[set.yazi]}</p>` : ''}${all[i].map((_, j) => verseHTML(all[i], s, j + 1)).join('')}</section>`).join('')}</div>`;
  main.querySelectorAll('[data-play]').forEach((b) => { b.onclick = () => play(+b.dataset.play, 1, true); });
  $('#n-jump').onchange = (e) => document.getElementById(`n-${e.target.value}`).scrollIntoView({ block: 'start', behavior: 'instant' });
  bindShow(async () => { const y = scrollY; await showNamaz(); scrollTo(0, y); });
  paintPlaying();
}

/* ---------- memorising ---------- */

const ezber = Object.assign({ s: 112, a: 1, b: 4, each: 3, loop: false, gap: false, hide: '', known: [] }, read('ezber', {}));
async function showEzber() {
  document.title = "Ezber | Kur'an-ı Kerim";
  const { s, a, b } = ezber, rows = await surah(s);
  if (view.type !== 'ezber' || ezber.s !== s || ezber.a !== a || ezber.b !== b) return;
  const had = document.activeElement?.id, c = count(s);
  const nums = (from, on) => [...Array(c - from + 1)].map((_, i) => `<option${from + i === on ? ' selected' : ''}>${from + i}</option>`).join('');
  const known = () => ezber.known.filter((k) => k.startsWith(`${s}:`)).length;
  const score = () => `${name(s)} sûresinde ${c} âyetin ${known()} tanesi ezberlendi.${ezber.known.length > known() ? ` Toplam ${ezber.known.length} âyet.` : ''}`;
  main.innerHTML = `<section class="head"><div class="in">
    <div><h1>Ezber</h1><p id="e-score">${esc(score())}</p></div>
    <div class="acts drill">
      <label>Sûre <select id="e-s">${META.surahs.map((x, i) => `<option value="${i + 1}"${i + 1 === s ? ' selected' : ''}>${i + 1}. ${esc(x[0])}</option>`).join('')}</select></label>
      <label>İlk âyet <select id="e-a">${nums(1, a)}</select></label>
      <label>Son âyet <select id="e-b">${nums(a, b)}</select></label>
      <label>Her âyet <select id="e-each">${[1, 2, 3, 5, 7, 10, 20].map((n) => `<option value="${n}"${n === ezber.each ? ' selected' : ''}>${n} kez</option>`).join('')}</select></label>
      <label>Gizle <select id="e-hide">${[['', 'Hiçbiri'], ['ar', 'Arapça'], ['ok', 'Okunuş'], ['ar ok', 'İkisi de']].map(([v, t]) => `<option value="${v}"${v === ezber.hide ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
    </div>
    <div class="acts drill"><label class="tick"><input type="checkbox" id="e-gap"${ezber.gap ? ' checked' : ''}> Arada benim tekrar etmem için bekle</label>
      <label class="tick"><input type="checkbox" id="e-loop"${ezber.loop ? ' checked' : ''}> Bitince baştan al</label></div>
    <div class="acts"><button type="button" class="solid" id="e-go">${ICON.play} Tekrarla dinle</button><a href="#sure-${s}-${a}">Sûre sayfası</a></div>
  </div></section>
  <div class="in reader ezber" data-hide="${ezber.hide}">
    ${a === 1 && s !== 1 && s !== 9 ? `<p class="basmala" lang="ar" dir="rtl">${BASMALA[set.yazi]}</p>` : ''}
    ${rows.slice(a - 1, b).map((r, i) => {
      const v = a + i, k = `${s}:${v}`;
      return `<article class="verse" id="v-${s}-${v}" data-k="${k}"><div class="tools"><a class="no" href="#sure-${s}-${v}" aria-label="${esc(name(s))} ${v}. âyet">${v}</a>
          <button type="button" data-do="play" aria-label="${v}. âyetten başlayarak tekrarla">${ICON.play}</button></div>
        <div class="text"><p class="ar" lang="ar" dir="rtl">${arText(r, s, v)}</p><p class="ok">${esc(r[1])}</p>${mealHTML(rows, s, v, set.meals[0] ?? 0)}
          <p class="memo"><button type="button" class="plain" data-do="open" aria-pressed="false">Göster</button>
          <button type="button" class="plain" data-do="known" aria-pressed="${ezber.known.includes(k)}">${ICON.check} Ezberledim</button></p></div></article>`;
    }).join('')}
    <nav class="near" aria-label="Âyet aralığı">${a > 1 ? `<a href="#ezber-${s}-${Math.max(1, a - (b - a + 1))}-${a - 1}">Önceki âyetler</a>` : '<span></span>'}${b < c ? `<a href="#ezber-${s}-${b + 1}-${Math.min(c, b + (b - a + 1))}">Sonraki âyetler</a>` : '<span></span>'}</nav>
  </div>`;
  const go = (x, y, z) => { location.hash = `ezber-${x}-${y}-${z}`; };
  $('#e-s').onchange = (e) => { const n = +e.target.value; go(n, 1, Math.min(count(n), 5)); };
  $('#e-a').onchange = (e) => { const n = +e.target.value; go(s, n, Math.min(c, Math.max(b, n))); };
  $('#e-b').onchange = (e) => go(s, a, +e.target.value);
  const keep = () => write('ezber', ezber);
  $('#e-each').onchange = (e) => { ezber.each = +e.target.value; keep(); if (drill) drill.each = ezber.each; };
  $('#e-gap').onchange = (e) => { ezber.gap = e.target.checked; keep(); if (drill) drill.gap = ezber.gap; };
  $('#e-loop').onchange = (e) => { ezber.loop = e.target.checked; keep(); if (drill) drill.loop = ezber.loop; };
  $('#e-hide').onchange = (e) => { ezber.hide = e.target.value; keep(); $('.ezber').dataset.hide = ezber.hide; main.querySelectorAll('.verse.open').forEach(shut); };
  $('#e-go').onclick = () => startDrill(a);
  showEzber.score = () => { $('#e-score').textContent = score(); };
  if (had && /^e-/.test(had)) document.getElementById(had)?.focus({ preventScroll: true });
  paintPlaying();
}
function shut(v) { v.classList.remove('open'); const b = $('[data-do=open]', v); b.setAttribute('aria-pressed', false); b.textContent = 'Göster'; }
function startDrill(a) {
  const { s, b, each, gap, loop } = ezber;
  play(s, a);
  if (now && now.s === s && now.a === a) drill = { s, a: ezber.a, b, each, gap, loop, n: 1 };
  paintPlayer();
}
function drillOn() {                  // a verse has just ended
  let { a } = now;
  if (drill.n < drill.each) drill.n += 1;
  else {
    drill.n = 1;
    if (a < drill.b) a += 1;
    else if (drill.loop) a = drill.a;
    else { drill = null; return paintPlayer(); }
  }
  if (!drill.gap) return start(now.s, a);
  pause = setTimeout(() => start(now.s, a), Math.max(1500, (audio.duration || 3) * 1000));
  paintPlayer();
}

/* ---------- recitation ---------- */

const audio = new Audio();
audio.preload = 'auto';
const ahead = new Audio();
ahead.preload = 'auto';
let now = null;                     // {s, a, basmala}
let repeat = false;
let drill = null;                   // memorising: {s, a, b, each, gap, loop, n: which repeat this is}
let pause = 0;                      // timer of the silence left for the listener to repeat the verse
function hush() { clearTimeout(pause); pause = 0; }
// Recitations bundled with the site (tools/pack_audio.py), for hosts that block outside sound.
// Empty on a normal host: every verse then streams from everyayah.com.
let PACK = {};
const packed = new Map();           // surah -> Promise<Blob>
const SILENCE = 'data:audio/wav;base64,UklGRiwAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQgAAACAgICAgICAgA==';
let clip = '';                      // blob address of the verse being played
let waiting = false;                // a bundled verse is still loading
const voice = () => RECITERS[PACK.reciter ?? set.reciter];
const src = (s, a) => `https://everyayah.com/data/${set.reciter}/${String(s).padStart(3, '0')}${String(a).padStart(3, '0')}.mp3`;

function play(s, a, withBasmala) { drill = null; start(s, a, withBasmala); }
function start(s, a, withBasmala) {
  hush();
  if (PACK.surahs && !PACK.surahs[s]?.[a]) return toast('Bu sûrenin sesi önizlemede yok. Fâtiha, Yâsîn, Mülk ve Amme cüzü gibi çok okunanlar dinlenebilir.', 5000);
  now = { s, a, basmala: !!withBasmala && a === 1 && s !== 1 && s !== 9 };
  if (PACK.surahs) return playPacked(now.basmala ? [1, 1] : [s, a]);
  audio.src = now.basmala ? src(1, 1) : src(s, a);
  audio.play().catch((e) => { if (e.name === 'NotAllowedError') paintPlayer(); });
  const n = now.basmala ? [s, a] : step(s, a, 1);
  if (n) ahead.src = src(...n);
  paintPlayer();
  paintPlaying(true);
}
async function playPacked([s, a]) {
  const mine = now;
  waiting = true;
  // Phones only allow sound that starts inside the tap, so start with silence and swap the verse in.
  audio.src = SILENCE;
  audio.play().catch(() => {});
  paintPlayer();
  paintPlaying(true);
  try {
    if (!packed.has(s)) packed.set(s, fetch(`ses/${s}.mp3`).then((r) => { if (!r.ok) throw new Error(`ses/${s}.mp3 ${r.status}`); return r.blob(); }));
    const all = await packed.get(s);
    if (now !== mine) return;
    waiting = false;
    URL.revokeObjectURL(clip);
    clip = URL.createObjectURL(all.slice(...PACK.surahs[s][a], 'audio/mpeg'));
    audio.src = clip;
    await audio.play();
  } catch (e) {
    if (e.name === 'AbortError' || now !== mine) return;
    waiting = false;
    if (e.name !== 'NotAllowedError') { packed.delete(s); toast('Ses yüklenemedi. İnternet bağlantınızı denetleyin.'); }
    paintPlayer();
  }
}
function skip(d) {
  if (!now) return;
  const n = step(now.s, now.a, d);
  if (drill) { if (n && n[0] === drill.s && n[1] >= drill.a && n[1] <= drill.b) { drill.n = 1; start(...n); } return; }
  if (n) start(n[0], n[1], d > 0);
}
audio.onended = () => {
  if (!now || waiting) return;
  if (now.basmala || repeat) return start(now.s, now.a);
  if (drill) return drillOn();
  // Reading by surah ends with the surah; reading by page carries on.
  if (now.a === count(now.s) && view.type !== 'sayfa') return paintPlayer();
  skip(1);
};
audio.onplay = audio.onpause = () => paintPlayer();
audio.onerror = () => { if (now && !waiting) { toast('Ses yüklenemedi. İnternet bağlantınızı denetleyin.'); paintPlayer(); } };

function paintPlayer() {
  $('#player').hidden = !now;
  document.body.classList.toggle('playing', !!now);
  if (!now) return;
  const b = $('#p-toggle');
  const idle = audio.paused && !waiting && !pause;
  b.innerHTML = idle ? ICON.play : ICON.pause;
  b.setAttribute('aria-label', idle ? 'Çal' : 'Duraklat');
  const w = $('#p-where');
  w.href = `#sure-${now.s}-${now.a}`;
  w.innerHTML = `<b>${esc(name(now.s))} ${now.a}</b><small>${drill ? `Tekrar ${drill.n} / ${drill.each}` : esc(voice())}</small>`;
  $('#p-repeat').setAttribute('aria-pressed', repeat);
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: `${name(now.s)} sûresi, ${now.a}. âyet`, artist: voice(), album: "Kur'an-ı Kerim" });
  }
}
function paintPlaying(follow) {
  main.querySelectorAll('.on-air').forEach((x) => x.classList.remove('on-air'));
  if (!now) return;
  const el = main.querySelector(`.verse[data-k="${now.s}:${now.a}"], .w[data-k="${now.s}:${now.a}"]`);
  if (el) {
    el.classList.add('on-air');
    if (follow && el.classList.contains('verse')) {
      const r = el.getBoundingClientRect();
      if (r.top < 80 || r.bottom > innerHeight - 90) focusVerse(now.s, now.a, true);
    }
  } else if (follow && view.type === 'sayfa') location.hash = 'sayfa-' + pageOf(now.s, now.a);
}
$('#p-toggle').onclick = () => { if (pause) { hush(); paintPlayer(); } else if (waiting) { waiting = false; now = { ...now }; audio.pause(); paintPlayer(); } else if (audio.error || audio.ended || audio.src === SILENCE) start(now.s, now.a); else if (audio.paused) audio.play().catch(() => {}); else audio.pause(); };
$('#p-prev').onclick = () => skip(-1);
$('#p-next').onclick = () => skip(1);
$('#p-repeat').onclick = () => { repeat = !repeat; paintPlayer(); };
$('#p-close').onclick = () => { hush(); drill = null; now = null; waiting = false; audio.pause(); audio.removeAttribute('src'); paintPlayer(); paintPlaying(); };
if ('mediaSession' in navigator) {
  const on = (k, f) => { try { navigator.mediaSession.setActionHandler(k, f); } catch { /* not supported */ } };
  on('previoustrack', () => skip(-1));
  on('nexttrack', () => skip(1));
}

/* ---------- actions on a verse ---------- */

main.addEventListener('click', async (e) => {
  const w = e.target.closest('.w');
  if (w) return peek(w.dataset.k);
  const b = e.target.closest('[data-do]');
  if (!b) return;
  const k = b.closest('[data-k]').dataset.k, [s, a] = k.split(':').map(Number);
  if (b.dataset.do === 'shut') {
    $('#peek').hidden = true;
    main.querySelectorAll('.w.target').forEach((x) => x.classList.remove('target'));
  }
  if (b.dataset.do === 'play') { if (view.type === 'ezber') startDrill(a); else play(s, a); }
  if (b.dataset.do === 'open') {
    const v = b.closest('.verse');
    if (v.classList.contains('open')) shut(v); else { v.classList.add('open'); b.setAttribute('aria-pressed', true); b.textContent = 'Gizle'; }
  }
  if (b.dataset.do === 'known') {
    const had = ezber.known.includes(k);
    ezber.known = had ? ezber.known.filter((x) => x !== k) : [...ezber.known, k];
    write('ezber', ezber);
    b.setAttribute('aria-pressed', !had);
    showEzber.score();
  }
  if (b.dataset.do === 'mark') {
    const had = marks.includes(k);
    marks = had ? marks.filter((x) => x !== k) : [k, ...marks];
    write('marks', marks);
    b.setAttribute('aria-pressed', !had);
    toast(had ? 'Kayıt kaldırıldı' : `${name(s)} ${a} kaydedildi`);
  }
  if (b.dataset.do === 'copy') {
    const r = (await surah(s))[a - 1], m = set.meals[0] ?? 0;
    try {
      await navigator.clipboard.writeText(`${arabic(r, s, a)}\n\n${r[2 + m]}\n(${name(s)} ${s}:${a}, ${MEALS[m]} meali)`);
      toast('Âyet ve meali kopyalandı');
    } catch { toast('Tarayıcı kopyalamaya izin vermedi'); }
  }
});
main.addEventListener('toggle', async (e) => { // toggle does not bubble, so listen on the way down
  if (!e.target.matches('.tef[open]')) return;
  const [s, a] = e.target.closest('[data-k]').dataset.k.split(':').map(Number);
  await fillTefsir(e.target.lastElementChild, s, a);
  const card = e.target.closest('#peek'); // the card is short on a phone: bring the text into view
  if (card) card.scrollTop = e.target.offsetTop;
}, true);
main.addEventListener('keydown', (e) => {
  if (e.target.classList.contains('w') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); peek(e.target.dataset.k); }
});
addEventListener('keydown', (e) => {
  if (view.type !== 'sayfa' || e.target.closest('input, select, dialog') || e.metaKey || e.ctrlKey || e.altKey) return;
  // The mushaf opens right to left, so the left arrow turns forward.
  if (e.key === 'ArrowLeft' && view.p < 604) location.hash = `sayfa-${view.p + 1}`;
  if (e.key === 'ArrowRight' && view.p > 1) location.hash = `sayfa-${view.p - 1}`;
});
let touch;
main.addEventListener('touchstart', (e) => { touch = e.touches.length === 1 && e.target.closest('.leaf') ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
main.addEventListener('touchend', (e) => {
  if (!touch || view.type !== 'sayfa') return;
  const dx = e.changedTouches[0].clientX - touch[0], dy = e.changedTouches[0].clientY - touch[1];
  if (Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) / 2) return;
  const p = view.p + (dx > 0 ? 1 : -1);
  if (p >= 1 && p <= 604) location.hash = 'sayfa-' + p;
}, { passive: true });

/* ---------- settings ---------- */

const dlg = $('#settings');
$('#s-reciter').innerHTML = Object.entries(RECITERS).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
$('#open-settings').onclick = () => {
  dlg.querySelectorAll('[data-set]').forEach((el) => { if (el.type === 'checkbox') el.checked = set[el.dataset.set]; else el.value = set[el.dataset.set]; });
  dlg.querySelectorAll('[data-meal]').forEach((el) => { el.checked = set.meals.includes(+el.dataset.meal); });
  $('#s-reciter').disabled = !!PACK.surahs;
  if (PACK.reciter) $('#s-reciter').value = PACK.reciter;
  $('#get-all').hidden = !navigator.serviceWorker?.controller;
  dlg.showModal();
};
dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
dlg.addEventListener('input', (e) => {
  const el = e.target, k = el.dataset.set;
  if (el.dataset.meal) set.meals = [...dlg.querySelectorAll('[data-meal]:checked')].map((x) => +x.dataset.meal);
  else if (k) set[k] = el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : el.value;
  write('settings', set);
  applySettings();
  if (el.type === 'checkbox' || k === 'yazi') dlg.dirty = true;
  if (k === 'reciter') { if (now && !audio.paused) start(now.s, now.a); else if (now) { audio.src = src(now.s, now.a); paintPlayer(); } }
});
dlg.addEventListener('close', () => {
  if (!dlg.dirty) return;
  dlg.dirty = false;
  if (view.type === 'sure') { view.a = last.a; showSurah(view.s, view.a > 1 ? view.a : 0); } else if (view.type === 'cevsen') showCevsen(+$('#jump').value); else if (view.type === 'kayitlar') marksView(); else if (view.type === 'sayfa') showPage(view.p); else if (view.type === 'ezber') showEzber(); else if (view.type === 'namaz') showNamaz(); else if (view.type === 'gunler') showDays(); else if (view.type === 'ana') home();
});

/* ---------- routing ---------- */

async function route() {
  const h = location.hash.slice(1), m = h.match(/^(sure|sayfa|cevsen|ezber)-(\d+)(?:-(\d+))?(?:-(\d+))?$/);
  if (h === 'main') return;         // the skip link
  const n = m && +m[2], a = m && +(m[3] || 0);
  const was = view;
  if (m && m[1] === 'sure' && n >= 1 && n <= 114) view = { type: 'sure', s: n, a: a <= count(n) ? a : 0 };
  else if (m && m[1] === 'sayfa' && n >= 1 && n <= 604) view = { type: 'sayfa', p: n };
  else if (h === 'cevsen' || (m && m[1] === 'cevsen' && n >= 1 && n <= 101)) view = { type: 'cevsen', n: n || 0 };
  else if (h === 'ezber' || (m && m[1] === 'ezber' && n >= 1 && n <= 114)) {
    view = { type: 'ezber' };
    if (n) {
      const from = Math.min(count(n), Math.max(1, a || 1)), to = Math.min(count(n), Math.max(from, +(m[4] || from + 4)));
      if (drill && (n !== drill.s || from !== drill.a || to !== drill.b)) $('#p-close').click();
      Object.assign(ezber, { s: n, a: from, b: to });
      write('ezber', ezber);
    }
  } else if (/^gunler(-|$)/.test(h)) view = { type: 'gunler', id: h.slice(7) };
  else view = { type: ['hatim', 'namaz', 'ara', 'kayitlar', 'hakkinda'].includes(h) ? h : 'ana' };
  document.querySelectorAll('[data-nav]').forEach((x) => {
    if (x.dataset.nav === view.type) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current');
    if (x.dataset.nav === 'sayfa') x.href = `#sayfa-${view.type === 'sayfa' ? view.p : read('page', 1)}`;
  });
  if (view.type === 'sayfa') write('page', view.p);
  document.body.dataset.view = view.type;
  if (view.type === 'sure' && was.type === 'sure' && was.s === view.s && view.a && $('.verse')) return focusVerse(view.s, view.a);
  if (view.type === 'cevsen' && was.type === 'cevsen' && view.n && $('.bab')) return focusBab(view.n);
  seen?.disconnect();
  babWatch?.disconnect();
  if (!(view.type === 'sure' && view.a)) scrollTo(0, 0);
  try {
    if (view.type === 'sure') await showSurah(view.s, view.a);
    else if (view.type === 'sayfa') await showPage(view.p);
    else if (view.type === 'cevsen') await showCevsen(view.n);
    else if (view.type === 'ezber') await showEzber();
    else if (view.type === 'namaz') await showNamaz();
    else if (view.type === 'gunler') await showDays(view.id);
    else if (view.type === 'hatim') showHatim();
    else if (view.type === 'ara') searchView();
    else if (view.type === 'kayitlar') await marksView();
    else if (view.type === 'hakkinda') about();
    else await home();
  } catch (e) {
    console.error(e);
    main.innerHTML = '<p class="loading">Bu bölüm yüklenemedi. Bağlantınızı denetleyin. <button type="button" class="solid" id="retry">Yeniden dene</button></p>';
    $('#retry').onclick = route;
  }
}

applySettings();
(async function start() {
  try { META = await getJSON('data/meta.json'); } catch {
    main.innerHTML = '<p class="loading">Site verisi yüklenemedi. Bağlantınızı denetleyip sayfayı yenileyin.</p>';
    return;
  }
  PACK = await getJSON('data/ses.json').catch(() => ({}));
  addEventListener('hashchange', route);
  route();
  keepOffline();
})();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
}
