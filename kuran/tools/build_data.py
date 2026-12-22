#!/usr/bin/env python3
"""
build_data.py -- download, clean, cross-check and write kuran/data/.

    python3 kuran/tools/build_data.py

Writes data/<1..114>.json (one verse per line: Arabic, transliteration, then
the
translations in MEALS order, then the familiar Arabic spelling) and data/meta.json (surahs, page and juz
starts), and data/TANZIL.txt (Tanzil's notice). The transliteration is corrected from the Arabic by okunus.py. The Arabic text is never edited by hand: it is taken from Khaled
Hosny's quran-data (the author of the Amiri Quran font we ship) and compared,
verse by verse, with two other editions. Any difference that is not listed in
AR_FIXES or EDITION2_SLIPS stops the build.

The last column is the same text in the spelling most readers in Turkey know
(round sukun, plain tanwin, full alefs): Tanzil's Simple Plain, stored exactly
as received. Its letters and vowels are compared with the main text too.
"""

import json
import os
import re
import sys
import unicodedata as ud
import urllib.request

import meal_fixes
import okunus as reading

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data')
BASE = 'https://raw.githubusercontent.com/fawazahmed0/quran-api/1/'

MEALS = ['tur-diyanetvakfi', 'tur-elmalilihamdiya', 'tur-shabanbritch']

# The one real defect in the source: 33:1 lacks the fatha on "Allaha" and
# carries a different pause mark. The other editions agree with each other.
AR_FIXES = {
    (33, 1): [('\u0647\u06da ', '\u0647\u064e '), ('\u0646\u064e\u06d7 ', '\u0646\u064e\u06da ')],
}

# Verses where edition 2 itself slips (a dropped fatha on "wa", a respelled
# hamza or alef). Edition 3 sides with our text here.
EDITION2_SLIPS = {(2, 72), (7, 73), (8, 54), (18, 31), (29, 8), (33, 72), (57, 7), (88, 22)}

# Typing slips in the transliteration and translations.
TR_FIXES = {
    ('ok', 3, 26): [('teşâ’(teşâu, bi', 'teşâ’, bi')],
    ('ok', 11, 94): [('?uayben', 'şuayben')],
    ('ok', 13, 13): [('ye?âu', 'yeşâu'), ('?edîdul', 'şedîdul')],
    ('ok', 29, 24): [('harrýkûhu', 'harrikûhu')],
    ('ok', 7, 127): [('fìl', 'fîl')],
    ('ok', 52, 2): [('mesTURin', 'mestûrin')],
    ('tur-diyanetvakfi', 7, 158): [('Allah`a', "Allah'a")],
    # Openings lost on the way from Tanzil's own file.
    ('tur-diyanetvakfi', 2, 117): [('göklerin ve yerin eşsiz', '(O), göklerin ve yerin eşsiz')],
    ('tur-diyanetvakfi', 9, 56): [('(münafıklar)', '(O münafıklar)')],
    ('tur-diyanetvakfi', 19, 65): [('göklerin, yerin', '(O) göklerin, yerin')],
    ('tur-diyanetvakfi', 45, 9): [('ayetlerimizden bir şey', '(O) ayetlerimizden bir şey')],
    ('tur-diyanetvakfi', 69, 43): [('alemlerin Rabbi', '(O), alemlerin Rabbi')],
    ('tur-diyanetvakfi', 104, 3): [('malının', '(O), malının')],
    ('tur-elmalilihamdiya', 21, 50): [("Kwr'ân", "Kur'ân")],
}

SURAHS = """
Fâtiha|Açılış|الفاتحة
Bakara|İnek|البقرة
Âl-i İmrân|İmrân ailesi|آل عمران
Nisâ|Kadınlar|النساء
Mâide|Sofra|المائدة
En'âm|Hayvanlar|الأنعام
A'râf|Yüksek yerler|الأعراف
Enfâl|Ganimetler|الأنفال
Tevbe|Tövbe|التوبة
Yûnus|Yûnus peygamber|يونس
Hûd|Hûd peygamber|هود
Yûsuf|Yûsuf peygamber|يوسف
Ra'd|Gök gürültüsü|الرعد
İbrâhîm|İbrâhîm peygamber|إبراهيم
Hicr|Semûd kavminin yurdu|الحجر
Nahl|Bal arısı|النحل
İsrâ|Gece yürüyüşü|الإسراء
Kehf|Mağara|الكهف
Meryem|Hz. Meryem|مريم
Tâhâ|Tâ-Hâ harfleri|طه
Enbiyâ|Peygamberler|الأنبياء
Hac|Hac ibadeti|الحج
Mü'minûn|Müminler|المؤمنون
Nûr|Işık|النور
Furkân|Hakkı bâtıldan ayıran|الفرقان
Şuarâ|Şairler|الشعراء
Neml|Karıncalar|النمل
Kasas|Kıssalar|القصص
Ankebût|Örümcek|العنكبوت
Rûm|Rumlar|الروم
Lokmân|Hz. Lokmân|لقمان
Secde|Secde etmek|السجدة
Ahzâb|Birlikler|الأحزاب
Sebe'|Sebe halkı|سبأ
Fâtır|Yaratan|فاطر
Yâsîn|Yâ-Sîn harfleri|يس
Sâffât|Saf tutanlar|الصافات
Sâd|Sâd harfi|ص
Zümer|Zümreler|الزمر
Mü'min|İnanan kişi|المؤمن
Fussilet|Açıklandı|فصلت
Şûrâ|Danışma|الشورى
Zuhruf|Altın süsler|الزخرف
Duhân|Duman|الدخان
Câsiye|Diz çöken|الجاثية
Ahkâf|Kum tepeleri|الأحقاف
Muhammed|Hz. Muhammed|محمد
Fetih|Fetih|الفتح
Hucurât|Odalar|الحجرات
Kâf|Kâf harfi|ق
Zâriyât|Savuran rüzgârlar|الذاريات
Tûr|Tûr dağı|الطور
Necm|Yıldız|النجم
Kamer|Ay|القمر
Rahmân|Çok merhametli|الرحمن
Vâkıa|Gerçekleşecek olay|الواقعة
Hadîd|Demir|الحديد
Mücâdele|Tartışan kadın|المجادلة
Haşr|Toplanma|الحشر
Mümtehine|İmtihan edilen kadın|الممتحنة
Saf|Saf|الصف
Cuma|Cuma günü|الجمعة
Münâfikûn|Münafıklar|المنافقون
Tegâbün|Aldanış|التغابن
Talâk|Boşama|الطلاق
Tahrîm|Yasaklama|التحريم
Mülk|Hükümranlık|الملك
Kalem|Kalem|القلم
Hâkka|Gerçekleşecek kıyamet|الحاقة
Meâric|Yükselme yolları|المعارج
Nûh|Nûh peygamber|نوح
Cin|Cinler|الجن
Müzzemmil|Örtünen|المزمل
Müddessir|Bürünen|المدثر
Kıyâme|Kıyamet|القيامة
İnsân|İnsan|الإنسان
Mürselât|Gönderilenler|المرسلات
Nebe'|Haber|النبأ
Nâziât|Söküp çıkaranlar|النازعات
Abese|Yüzünü ekşitti|عبس
Tekvîr|Dürülme|التكوير
İnfitâr|Yarılma|الانفطار
Mutaffifîn|Ölçüde hile yapanlar|المطففين
İnşikâk|Parçalanma|الانشقاق
Bürûc|Burçlar|البروج
Târık|Gece gelen yıldız|الطارق
A'lâ|En yüce|الأعلى
Gâşiye|Kaplayan|الغاشية
Fecr|Tan yeri|الفجر
Beled|Şehir|البلد
Şems|Güneş|الشمس
Leyl|Gece|الليل
Duhâ|Kuşluk vakti|الضحى
İnşirâh|Ferahlama|الشرح
Tîn|İncir|التين
Alak|Asılıp tutunan|العلق
Kadr|Kadir gecesi|القدر
Beyyine|Apaçık delil|البينة
Zilzâl|Sarsıntı|الزلزلة
Âdiyât|Koşan atlar|العاديات
Kâria|Kapıyı çalan|القارعة
Tekâsür|Çoklukla övünme|التكاثر
Asr|Zaman|العصر
Hümeze|Arkadan çekiştiren|الهمزة
Fîl|Fil|الفيل
Kureyş|Kureyş kabilesi|قريش
Mâûn|Yardım|الماعون
Kevser|Bolluk|الكوثر
Kâfirûn|İnkâr edenler|الكافرون
Nasr|Yardım ve zafer|النصر
Tebbet|Kurusun|المسد
İhlâs|Samimiyet|الإخلاص
Felak|Sabah aydınlığı|الفلق
Nâs|İnsanlar|الناس
""".strip().split('\n')


def fetch(path):
    with urllib.request.urlopen(BASE + path, timeout=120) as r:
        return json.load(r)


def edition(name):
    rows = fetch('editions/%s.json' % name)['quran']
    return {(v['chapter'], v['verse']): v['text'].strip() for v in rows}


def canon(t):
    """Fold away spelling conventions, keep every letter and vowel sign."""
    t = ud.normalize('NFD', t)
    t = re.sub('[يیى]', 'ی', t)
    # Pause signs, tatweel and layout characters are compared separately.
    t = re.sub('[^\u0600-\u08ff]|[\u0640\u06de\u06e9\u06d6-\u06dc]', '', t)
    t = t.replace('ء', '\u0654').replace('\u0655', '\u0654')
    t = t.replace('\u06eb', '\u06ec').replace('\u06ea', '\u065c')
    out, marks = [], []
    for c in t:
        if ud.category(c) in ('Mn', 'Lm'):
            marks.append(c)
        else:
            out += sorted(marks) + [c]
            marks = []
    return ''.join(out + sorted(marks))


def letters(t):
    return re.sub('[^ء-ي]', '', re.sub('[یى]', 'ي', ''.join(
        c for c in ud.normalize('NFD', t) if ud.category(c) == 'Lo')).replace('ٱ', 'ا')).replace('ء', '')


def arabic():
    main = edition('ara-qurankhaledhosn')
    basmala = canon(main[1, 1])
    for (s, a), t in main.items():
        if a == 1 and s not in (1, 9):
            words = t.split(' ')
            # 95 and 97 assimilate the first letter with a shadda.
            if canon(' '.join(words[:4])).replace('\u0651', '', 1) not in (
                    basmala, basmala.replace('\u0651', '', 1)):
                sys.exit('no basmala before %d:1' % s)
            main[s, a] = ' '.join(words[4:])
    for key, subs in AR_FIXES.items():
        for old, new in subs:
            if main[key].count(old) != 1:
                sys.exit('fix no longer applies: %d:%d' % key)
            main[key] = main[key].replace(old, new)

    second = edition('ara-quranacademy')
    third = edition('ara-quranuthmanihaf')
    differ = [k for k in main if canon(main[k]) != canon(second[k])]
    loose = [k for k in main if letters(main[k]) != letters(third[k])]
    if set(differ) == EDITION2_SLIPS:
        differ = []
    print('vowelled text: %d of %d verses equal to edition 2' % (len(main) - len(differ or EDITION2_SLIPS), len(main)))
    print('letters only:  %d of %d verses equal to edition 3' % (len(main) - len(loose), len(main)))
    return main, differ, loose


TANZIL = ('https://tanzil.net/pub/download/index.php?quranType=simple-plain'
          '&marks=true&sajdah=true&rub=true&alef=true&outType=txt-2&agree=true')

# Known spelling differences between the two: sad or sin (2:245, 7:69), the
# imala and sakta signs (11:41, 18:1), a small noon (21:88), "an law" (72:16).
SPELLING = {(2, 245), (7, 69), (11, 41), (18, 1), (21, 88), (72, 16)}


def sounds(t):
    """Each strong consonant with its vowel; alef, waw, ya and hamza are left out."""
    t = re.sub('[^\u0600-\u08ff]|\u0651', '', ud.normalize('NFD', t))
    t = t.translate({0x8f0: 0x64b, 0x8f1: 0x64c, 0x8f2: 0x64d})
    # A vowel and a small meem is tanwin before ba.
    for vowel, tanwin in ('\u064e\u064b', '\u064f\u064c', '\u0650\u064d'):
        t = re.sub(vowel + '[\u06e2\u06ed]', tanwin, t)
    out = []
    for c in t:
        if ud.category(c) in ('Lo', 'Lm') or c in '\u0654\u0655':
            weak = c not in 'بتثجحخدذرزسشصضطظعغفقكلمنهة'
            if out and out[-1] == ['ت' if c == 'ة' else c, ''] and not weak:
                continue                                 # assimilated: written once or twice
            out.append(['' if weak else 'ت' if c == 'ة' else c, ''])
        elif '\u064b' <= c <= '\u0650' and out:
            out[-1][1] += c
    return [c + v for c, v in out if c]


def familiar(main):
    with urllib.request.urlopen(TANZIL, timeout=120) as r:
        lines = r.read().decode('utf-8').splitlines()
    text = {(int(s), int(a)): t for s, a, t in (x.split('|') for x in lines if x[:1].isdigit())}
    if set(text) != set(main):
        sys.exit('Tanzil: verses missing')
    differ = set()
    for (s, a), t in text.items():
        if a == 1 and s not in (1, 9):                   # the page shows the basmala on its own line
            if not t.startswith(text[1, 1] + ' '):
                sys.exit('Tanzil: no basmala before %d:1' % s)
            t = t[len(text[1, 1]) + 1:]
        if sounds(t) != sounds(main[s, a]):
            differ.add((s, a))
    if differ != SPELLING:
        sys.exit('Tanzil text differs: %s' % sorted(differ ^ SPELLING))
    with open(os.path.join(OUT, 'TANZIL.txt'), 'w', encoding='utf-8') as f:
        f.write('\n'.join(x for x in lines if x.startswith('#')) + '\n')
    print('familiar spelling: letters and vowels equal, %d known spelling differences' % len(SPELLING))
    return text


def okunus(t):
    t = re.sub('[\u200e\u200f]', '', t).replace('´', '’').replace('”', '').replace('!', '')
    t = re.sub(r'\s*\([^()]*\)', '', t)          # full-vowel and sajda notes
    t = re.sub(r'\s+([,.;])', r'\1', t)
    return re.sub(r'\s+', ' ', t).strip(' .,;')


def main():
    ar, differ, loose = arabic()
    if differ or loose:
        for k in differ[:12]:
            print('  marks', k)
        for k in loose[:12]:
            print('  letters', k)
        sys.exit('Arabic editions disagree')

    plain = familiar(ar)
    ok = edition('tur-latinalphabet1')
    meals = [edition(m) for m in MEALS]
    for (name, s, a), subs in TR_FIXES.items():
        d = ok if name == 'ok' else meals[MEALS.index(name)]
        for old, new in subs:
            if old not in d[s, a]:
                sys.exit('fix no longer applies: %s %d:%d' % (name, s, a))
            d[s, a] = d[s, a].replace(old, new)
    print('meals: %d typing slips put right' % meal_fixes.correct(meals[0], meals[1]))
    ok[19, 80] = ok[19, 80].split('.Ve onun')[0]
    ok = {k: okunus(t) for k, t in ok.items()}
    ok = reading.correct(ar, ok, edition('tur-latinalphabet'))
    odd = [(k, t) for k, t in ok.items() if re.search(r"[^a-zâîûçğışöüA-ZÂÎÛÇĞİŞÖÜ’', .;:\-]", t)]
    if odd:
        sys.exit('odd characters in transliteration: %r' % odd[:10])

    info = fetch('info.json')
    os.makedirs(OUT, exist_ok=True)
    surahs = []
    for i, c in enumerate(info['chapters'], 1):
        n = len(c['verses'])
        rows = [[ar[i, a], ok[i, a]] + [m[i, a] for m in meals] + [plain[i, a]] for a in range(1, n + 1)]
        if not all(all(r) for r in rows):
            sys.exit('empty text in surah %d' % i)
        with open(os.path.join(OUT, '%d.json' % i), 'w', encoding='utf-8') as f:
            f.write('[\n' + ',\n'.join(json.dumps(r, ensure_ascii=False) for r in rows) + '\n]\n')
        name, meaning, arabic_name = SURAHS[i - 1].split('|')
        surahs.append([name, meaning, arabic_name, n, 'Mekke' if c['revelation'] == 'Mecca' else 'Medine'])

    start = lambda refs: [[r['start']['chapter'], r['start']['verse']] for r in refs['references']]
    meta = {
        'surahs': surahs,
        'pages': start(info['pages']),
        'juzs': start(info['juzs']),
        'sajdas': [[r['chapter'], r['verse']] for r in info['sajdas']['references']],
    }
    assert len(surahs) == 114 and sum(s[3] for s in surahs) == 6236
    assert len(meta['pages']) == 604 and len(meta['juzs']) == 30 and len(meta['sajdas']) == 15
    with open(os.path.join(OUT, 'meta.json'), 'w', encoding='utf-8') as f:
        f.write('{\n' + ',\n'.join('"%s": %s' % (k, json.dumps(v, ensure_ascii=False)) for k, v in meta.items()) + '\n}\n')
    print('wrote 114 surahs, 6236 verses')


if __name__ == '__main__':
    main()
