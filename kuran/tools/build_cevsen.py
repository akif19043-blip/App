#!/usr/bin/env python3
"""
build_cevsen.py -- write kuran/data/cevsen.json.

    python3 kuran/tools/build_cevsen.py path/to/Cevsen.json

Source: https://github.com/alperenugus/cevsen (CC BY 4.0), Risale-i Nur
recension. The Arabic of all 100 babs was compared letter by letter with the
separately typed text at fasiharapca.com: the names are the same, only two
pairs (bab 37 and 47) stand in a different order.

The transliteration came from a scan and had many slips, so it is checked
sound by sound against the vowelled Arabic: consonants and vowel lengths are
corrected from the Arabic, and any other difference that is not in AS_IS
stops the build. finish() then writes every line, the closing prayer too, the
way okunus.py writes the Qur'an: ü / u by the letter, and joined letters as
they are read ("yekül lehû").
"""

import json
import os
import re
import sys
import unicodedata as ud

import okunus as reading

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data', 'cevsen.json')

# Words of the closing prayer the source writes as stops: the comma shows it, as in the Qur'an.
STOPS = ["seyekfîkehumullâh", "ahsaytehû aleyk", "sivâk", "halkık", "ve'l-emvât", "tenâm", "ve'l-ins", "şeyâtîn", "zelzelete'l-ard",
         "haşyetih", "cevârih", "sâire'l-âfât", "râhimîn", "ecmaîn"]

AR_FIXES = {
    (21, 1): [('\u0645\u0627\u064e\u0653\u0626', '\u0645\u064e\u0653\u0627\u0626')],     # the fatha was typed on the alef
    (44, 9): [('رَحِيمْ', 'رَحِيمٍ')],
    (101, 3): [('الَّلطِيفَةِ', 'اللَّطِيفَةِ')],
    (101, 7): [('و تَحَفْظَنَا', 'وَ تَحْفَظَنَا'), ('عَلَى كُلِّ شَيْءٍ', 'عَلٰى كُلِّ شَىْءٍ')],
}
OK_FIXES = {
    (2, 9): "Yâ Mu'tıye'l-mes'ûlât",
    (5, 10): "Yâ Ze'l-emân", (6, 7): "Yâ Meni'nşakkati'l-cibâlü min haşyetih",
    (6, 10): "Yâ Men lâ ya'tedî alâ ehli memleketih", (10, 10): 'Yâ Melcee külli mazlûm',
    (11, 7): "Yâ Gıyâsî inde'ftikârî", (11, 8): "Yâ Melceî inde'dtırârî",
    (19, 1): 'Yâ Men lâ yürcâ illâ fadlüh', (21, 1): "Fe es'elüke biesmâike Yâ Aliyy",
    (21, 2): 'Yâ Vefiyy', (21, 3): 'Yâ Veliyy', (21, 4): 'Yâ Ganiyy',
    (22, 9): 'Yâ Sâhibe külli necvâ', (22, 10): 'Yâ Müntehâ külli şekvâ',
    (31, 1): "Yâ Kerîme's-safh", (34, 5): "Yâ A'lemü min külli alîm", (44, 2): 'Yâ Ehabbu min külli habîb',
    (55, 2): "Yâ Men lehü's-sıfâtü'l-ulâ", (57, 9): "Yâ Men zahera fî külli şey'in lütfüh",
    (58, 6): "Yâ Şefî'a men lâ şefî'a leh", (61, 5): "Yâ Men haleka'l-mevte ve'l-hayâh",
    (61, 8): "Yâ Men lem yekün lehû şerîkün fi'l-mülk", (74, 5): "Yâ Men hüve bâbühü meftûhun li't-tâlibîn",
    (74, 7): "Yâ Men hüve âyâtühû bürhânün li'n-nâzırîn", (79, 7): "Yâ Kâşife'd-durri ve'l-elem",
    (84, 7): 'Yâ Ecell', (86, 1): 'Yâ Men lâ mülke illâ mülkeh', (86, 5): "Yâ Men lâ yeblüğu'l-efhâmü sıfâteh",
    (93, 6): "Yâ Mübdie külli şey'in ve mu'îdeh", (97, 3): 'Yâ Men lâ yulhîhi kavlün an kavl',
    (97, 5): "Yâ Men lâ yubrimühû ilhâhu'l-mulihhîn", (99, 10): 'Yâ Gafûru yâ Tevvâb', (87, 8): "Yâ A'leme'l-âlimîn",
    (87, 5): "Yâ Enîse'z-zâkirîn", (24, 2): "Yâ A'dele'l-âdilîn", (73, 4): "Yâ Men hüve vitrun bilâ şef'",
}
# Final say, after the check: spellings the Arabic letters alone do not settle.
FORCED = {
    (10, 10): 'Yâ Melcee külli mazlûm', (88, 8): 'Yâ Murdî',
    (44, 8): 'Yâ Er\'efu min külli raûf', (56, 6): 'Yâ Raûf', (67, 8): "Yâ Men ce'ale's-semâe binâa",
    (66, 9): "Yâ Men yüsebbihu'r-ra'dü bihamdihî ve'l-melâiketü min hîfetih",
    (72, 1): "Ve es'elüke biesmâike Yâ Mübdi'", (88, 7): "Yâ Mübdi'", (78, 7): "Yâ İsmete'l-hâifi'l-müstecîr",
    (25, 3): "Yâ Âlime'l-hafiyyât", (28, 4): 'Yâ Gıyâse men lâ gıyâse leh', (19, 3): 'Yâ Men lâ yuntezaru illâ birrüh',
}
# Right as written; the reader below just does not follow these spellings.
AS_IS = {(1, 1), (1, 2), (9, 1), (11, 7), (11, 8), (21, 1), (31, 6), (53, 3), (55, 4), (55, 5), (61, 5),
         (71, 2), (79, 4), (97, 5), *((90, i) for i in range(1, 11))}
CLOSING = [('kudsi ke', 'kudsike'), ('lâ ilahe', 'lâ ilâhe'), ('lâ uhsi ', 'lâ uhsî '), ('şânenâ', "şe'nenâ"),
           ("Ve âfinâ ve'fu", "Ve âfinâ va'fu"), ("edhilnâ'l", "edhilne'l"), ('Ğ', 'G'), ('tusallîye', 'tusalliye'),
           ('Muhammedin, Bis', 'Muhammed, Bis'), ('Yâ Rahman,', 'Yâ Rahmân,'), ('takdîye havâicenâ', 'takdiye havâyicenâ'),
           ('tuhtime', 'tahtime'), ('teczîye', 'tecziye'), ('ruknike\'l-lezî', "ruknike'llezî"), ('tahfaznâ', 'tahfazanâ'),
           ("terzuknâ's", "terzukane's"), ('Said en-Nursî', "Sa'îdi'n-Nûrsî")]
TR_FIXES = {(41, 6): [('bütün Ey mahlûkatı', 'bütün mahlûkatı')], (46, 7): [('Koruyucu ,', 'Koruyucu,')],
            (101, 2): [('bağışlayan Gafur', 'bağışlayan Gaffâr!')]}

CONS = dict(ب='b', ت='t', ث='s', ج='c', ح='h', خ='h', د='d', ذ='z', ر='r', ز='z', س='s', ش='ş', ص='s', ض='d', ط='t',
            ظ='z', غ='g', ف='f', ق='k', ك='k', ل='l', م='m', ن='n', ه='h', و='v', ى='y', ي='y', ة='t')
SHORT = {'\u064e': 'A', '\u0650': 'I', '\u064f': 'U'}
NUN = {'\u064b': 'A', '\u064d': 'I', '\u064c': 'U'}
SHADDA, SUKUN, DAGGER, HAMZA = '\u0651', '\u0652', '\u0670', '\u0654'
LATIN = dict(a='A', e='A', ı='I', i='I', u='U', ü='U', â='AA', î='II', û='UU')
LONG = dict(a='â', e='â', ı='î', i='î', u='û', ü='û')


problems = []


def arabic_sounds(text, letters=None, at=None):
    """['y', 'AA', ...]: consonants, A/I/U short, AA/II/UU long, with Arabic pausal endings.
    letters and at, when given, receive the letters and the letter each sound comes from."""
    line = []
    for c in ud.normalize('NFKD', text.replace('\u06ea', '').replace('\u0653', '')):
        if ud.category(c) == 'Lo':
            line.append([c, set(), bool(line and line[-1] is None)])
        elif c == ' ':
            line.append(None)
        elif line and line[-1]:
            line[-1][1].add(c)
    first, line = line[0], [x for x in line if x]
    first[2] = True
    out = []
    at = [] if at is None else at
    if letters is not None:
        letters += line
    for i, (c, marks, starts) in enumerate(line):
        at += [i - 1] * (len(out) - len(at))
        nxt = line[i + 1] if i + 1 < len(line) else None
        prev = out[-1] if out else ''
        vowel = next((SHORT[m] for m in marks if m in SHORT), None)
        nun = next((NUN[m] for m in marks if m in NUN), None)
        hamza = HAMZA in marks or c == 'ء'
        long_a = DAGGER in marks
        bare = not vowel and not nun and SHADDA not in marks
        if c == 'ا' and SUKUN in marks:         # a seated hamza (or the article)
            continue
        if c == 'و' and prev and 'U' in (vowel or '') and not line[i - 1][1] - {HAMZA} \
                and line[i - 1][0] != 'ا' and not starts:
            out.append('UU')                    # damma typed on the waw
            continue
        if c == 'ا' and bare and not hamza:
            if (long_a or prev == 'A') and not starts:
                out[-1:] = ['AA'] if prev == 'A' else [prev, 'AA']
            elif long_a:
                out.append('AA')
            continue
        if c in 'وىي' and bare and not hamza:
            if long_a:
                out[-1:] = ['AA'] if prev == 'A' else [prev, CONS[c], 'AA'] if SUKUN in line[i - 1][1] else [prev, 'AA']
            elif c != 'و' and (prev == 'AA' or (prev == 'A' and SUKUN not in marks)):
                out[-1] = 'AA'
            elif prev == ('U' if c == 'و' else 'I'):
                out[-1] = prev * 2
            else:
                out.append(CONS[c])
            continue
        if c not in 'اعء' and not hamza:
            if c == 'ل' and not marks and nxt and SHADDA in nxt[1] and nxt[0] != 'ل':
                continue                        # article before a sun letter
            sound = 'h' if c == 'ة' and not nxt else CONS[c]
            out += [sound] * (2 if SHADDA in marks else 1)
        if long_a:
            out.append('AA')
        elif nun:
            if nxt and not (nxt[0] == 'ا' and i + 2 == len(line)):
                out += [nun, 'n']
            elif nun == 'A':
                out.append('AA')
        elif vowel and nxt:
            out.append(vowel)
    at += [len(line) - 1] * (len(out) - len(at))
    return out


def lower(s):
    return s.replace('İ', 'i').replace('I', 'ı').lower()


def latin_sounds(text):
    s = lower(text)
    return [(LATIN.get(c, 'g' if c == 'ğ' else c), i) for i, c in enumerate(s) if c.isalpha()]


def tidy(text):
    """One spelling throughout: 'Yâ Xxx yyy', no leading ayn mark, ğ only inside a word."""
    text = re.sub(r"(^|[\s-])['’]", r'\1', re.sub(r'\s+', ' ', text.replace('’', "'")).strip())
    text = re.sub(r"^(Yâ|Ya)\b['\s]*", 'Yâ ', text)
    text = re.sub(r"(biesmâike),? [Yy]â['\s]*", r'\1 Yâ ', text)
    head, sep, tail = text.rpartition('Yâ ')
    if sep:
        first, _, rest = tail.partition(' ')
        text = head + sep + (first[0] + lower(first[1:]) + ' ' + lower(rest)).strip()
        text = re.sub(r'Yâ (\w)', lambda m: 'Yâ ' + m[1].replace('i', 'İ').upper(), text)
    text = re.sub(r"(^|[\s-])([ğĞ])", lambda m: m[1] + ('G' if m[2] == 'Ğ' else 'g'), text)
    return re.sub(r"(?<=[\w'])g(?=\w)", 'ğ', text)


def correct(key, arabic, latin):
    """Takes consonants and vowel lengths from the Arabic, and stops on any other difference."""
    want, have = arabic_sounds(arabic), latin_sounds(latin)
    same = lambda a, b: a[0] == b[0] or {a, b} == {'s', 'ş'}
    if len(want) != len(have) or not all(same(w, h) for w, (h, _) in zip(want, have)):
        if key in AS_IS:
            return latin
        problems.append(f'{key}: {arabic} | {latin}\n  {" ".join(want)}\n  {" ".join(h for h, _ in have)}')
        return latin
    chars = list(latin)
    for w, (h, i) in zip(want, have):
        c = chars[i]
        if w in ('s', 'ş') and w != h:
            chars[i] = w.upper() if c.isupper() else w
        elif len(w) == 2 and len(h) == 1 and not re.match(r"'\w{1,2}-|'n[kş]|'st", latin[i + 1:]):
            chars[i] = LONG[lower(c)].upper() if c.isupper() else LONG[c]
        elif len(w) == 1 and len(h) == 2 and w in 'AIU':
            pronoun = latin[i - 1] == 'h' and not re.match(r'\w', latin[i + 1:])
            if not pronoun:                     # lehû, fî mülkihî: customary
                near = re.search(r'[aeıioöuü](?=[^aeıioöuü]*$)', latin[:i])
                back = (near and near[0] in 'aıou') or (w == 'A' and re.search("['h]", latin[i - 1:i + 2]))
                chars[i] = {'A': 'ae', 'I': 'ıi', 'U': 'uü'}[w][0 if back else 1]
    return ''.join(chars)


def polish(arabic, text):
    text = re.sub(r"\bfı'", "fi'", text)
    text = re.sub(r"şey$", "şey'", text).replace('veyefnâ', 've yefnâ').replace('lâyezûl', 'lâ yezûl')
    text = text.replace("e-meni'", "e meni'").replace("'s sevâb", "'s-sevâb").replace('kuvvetihi ', 'kuvvetihî ')
    text = text.replace("mu'ızz", "mu'izz").replace("Mu'ızz", "Mu'izz").replace('ğayş', 'ğays').replace('gayş', 'gays').replace('zallâmın', 'zallâmin')
    # Müzeyyin, Münîr, but Mukîm, Muhsin, Mutahhir
    after = re.search(r'يَا مُ(.)', arabic)
    if after and after[1] not in 'حخقغعطظصض':
        text = re.sub(r"Yâ Mu(?=[^\Waeıioöuüâîû']{1,3}[eiîü])", 'Yâ Mü', text)
    return text


THICK = 'خصضطظغق'


def vowel_of(line, i, sound):
    """u or ü, ı or i, by the letter that carries the vowel and the one that closes its syllable."""
    c, marks, starts = line[i]
    c = '' if HAMZA in marks or c in 'اء' else c
    nxt = line[i + 1] if i + 1 < len(line) else ['', (), True]
    closed = not nxt[2] and nxt[0] in THICK and (SUKUN in nxt[1] or i + 2 == len(line))
    if sound == 'I':
        if c and c in THICK or closed and nxt[0] == 'ق':
            return 'ı'
        return '' if closed else 'i'            # Rıdvân, İsmet, hallisnâ: left as written
    if starts and c == 'م' and (nxt[0] in THICK + 'حع' or (nxt[0] == 'و' and HAMZA in nxt[1])
                                and i + 2 < len(line) and line[i + 2][0] in THICK):
        return 'u'                              # Mukîm, Musavvir, Mu'îd, Muahhir: as the names are known
    closed = closed or (not nxt[2] and nxt[0] == 'ح' and SUKUN in nxt[1])
    return 'u' if c and c in THICK + 'حعر' or closed else 'ü'


def joins(line, i, tanwin):
    """What the n of a word melts into before the next letter, or ''."""
    j = i + 1
    while j < len(line) and tanwin and not line[j][2]:
        j += 1                                  # the silent alef after a tanwin
    if j == len(line) or HAMZA in line[j][1] or line[j][0] not in CONS:
        return ''
    if line[j][0] == 'ب':
        return 'm'
    return CONS[line[j][0]] if line[j][2] and line[j][0] in 'يىنمولر' else ''


def finish(arabic, latin):
    line, at = [], []
    sounds = arabic_sounds(arabic, line, at)
    have = latin_sounds(latin)
    chars = list(latin)
    for i, j in reading.align([(s,) for s in sounds], have)[0]:
        if i is None or j is None:
            continue
        s, (h, p) = sounds[i], have[j]
        c, marks, _ = line[at[i]]
        new = ''
        if s[0] == h and h in ('I', 'U'):
            new = vowel_of(line, at[i], h)
        elif s == h == 'n':
            tanwin = c != 'ن' or any(m in NUN for m in marks) and i and at[i - 1] == at[i] and sounds[i - 1] in 'AIU'
            if (tanwin or not marks - {SUKUN}) and not re.match(r'\W*[,.]', latin[p + 1:]):
                new = joins(line, at[i], tanwin)
        if new:
            chars[p] = new.replace('i', 'İ').upper() if latin[p].isupper() else new
    return ''.join(chars)


def patch(text, fixes):
    for old, new in fixes:
        if old not in text:
            sys.exit(f'fix no longer applies: {old}')
        text = text.replace(old, new)
    return text


def main():
    chapters = json.load(open(sys.argv[1], encoding='utf-8'))['chapters']
    assert [c['bab_number'] for c in chapters] == list(range(1, 102))
    babs, changed = [], 0
    for c in chapters:
        rows = []
        for j, (ar, ok, tr) in enumerate(zip(c['arabic'], c['transliteration'], c['turkish_translation'], strict=True), 1):
            key = (c['bab_number'], j)
            ar = patch(ar, AR_FIXES.get(key, [])).replace(' ٭', '،').rstrip('،').strip()
            if c['bab_number'] <= 100:
                new = correct(key, ar, OK_FIXES.get(key) or tidy(ok))
                new = FORCED.get(key) or polish(ar, new)
                changed += new != ok
                ok = new
            else:
                for old, new in CLOSING:
                    ok = ok.replace(old, new)
                for word in STOPS:
                    ok = ok.replace(word + ' ', word + ', ')
            ok = finish(ar, ok)
            tr = patch(tr, TR_FIXES.get(key, []))
            tr = re.sub(r'yalvarıyorum: ?Ey', 'yalvarıyorum: Ey', tr).strip()
            rows.append([ar, ok, tr])
        babs.append(rows)
    if problems:
        sys.exit('\n'.join(problems))
    refrain = [[chapters[i]['dua'][k] for k in ('arabic', 'transliteration', 'turkish_translation')] for i in (0, 30, 60)]
    for i, c in enumerate(chapters[:100]):      # hallisnâ 1-30 and 91-100, ecirnâ 31-60, neccinâ 61-90
        assert c['dua']['arabic'] == refrain[i // 30 % 3][0], i
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write('{"refrain":' + json.dumps(refrain, ensure_ascii=False) + ',\n"babs":[\n'
                + ',\n'.join(json.dumps(b, ensure_ascii=False) for b in babs) + '\n]}\n')
    print(len(babs), 'babs,', sum(map(len, babs[:100])), 'lines,', changed, 'transliterations tidied')


main()
