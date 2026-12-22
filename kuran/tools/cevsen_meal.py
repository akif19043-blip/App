"""Corrections to the Turkish meal of the Cevşen (used by build_cevsen.py).

Found by reading all 1001 lines beside the Arabic and against two other copies
of the same meal (fasiharapca.com, nukteler.com). FIXES names single lines;
the build stops if one no longer applies. WORDS gives a word one spelling
where the source had two ("hatâ" / "hata").
"""

import re

FIXES = {
    # Meaning: these said something else than the Arabic.
    (39, 0): [('kendisine kaçılanların', 'kendisinden korkulanların')],              # merhûb, as irhebûn in 2:40
    (59, 2): [('gizlenecek yer arayanların üstünü örten', 'Kendisinden korunma isteyenleri koruyan')],  # kelee, as in 21:42
    (65, 5): [('muhafaza edip ayıplarımı örten', 'muhafaza edip koruyan')],
    (65, 9): [('rızıklandıran', 'barındıran')],                                      # âvâ, as in 8:26
    (101, 2): [('Aleyhisselâtü Vesselâma, onun', 'Aleyhissalâtü Vesselâma, âl ve ashâbına, onun'), ('De ki; O', 'De ki: O')],
    (94, 2): [('övülenlerin ve övenlerin', 'övenlerin ve övülenlerin')],
    # Slips of the keyboard.
    (4, 8): [('Ümmül-Kitap', "Ümmü'l-Kitap")],
    (5, 3): [('Ğufrân', 'Gufrân')],
    (5, 7): [('kendinden', 'kendisinden')],
    (13, 9): [('Melik', 'Melîk')],
    (21, 1): [('sözünden', 'sözünde')],
    (25, 9): [('asilere', 'âsilere')],
    (27, 0): [('Beytül Haramın', "Beytü'l-Haram'ın")],
    (27, 2): [('Mescidül Haramın', "Mescidü'l-Haram'ın")],
    (27, 4): [('Hacerül-Esved', "Hacerü'l-Esved")],
    (27, 5): [("Meş'aril-Haramın", "Meş'ari'l-Haram'ın")],
    (32, 1): [('Lâtîf', 'Latîf')],
    (33, 6): [('yalnız ona', "yalnız O'na")],
    (33, 8): [('Nâfi', "Nâfi'")],
    (34, 9): [('Lâtif', 'Latîf')],
    (36, 6): [('onunla', "O'nunla")],
    (36, 9): [('ona bakan', "O'na bakan")],
    (41, 5): [('bütün Ey', 'Ey bütün')],
    (43, 6): [('onunla', "O'nunla")],
    (46, 6): [('Koruyucu ,', 'Koruyucu,')],
    (46, 9): [('olmayan yakın', 'olmayan Yakın')],
    (55, 3): [("Cennetül-Mevâ'nın", "Cennetü'l-Me'vâ'nın")],
    (67, 3): [("ay'ı", 'ayı')],
    (73, 6): [('Sultan', 'Sultân')],
    (74, 2): [('hamdı', 'hamdi')],
    (77, 5): [('olmayan yakın', 'olmayan Yakın')],
    (85, 8): [('merğubu', 'mergûbu')],
    (88, 2): [("Müna'ım", "Müna'im")],
    (88, 6): [('Mübdî', 'Mübdi')],
    (88, 9): [('Muhsîn', 'Muhsin')],
    (89, 1): [('kaim', 'Kâim')],
    (91, 9): [('Azîmür-Recâ', "Azîmü'r-Recâ")],
    (101, 1): [('bağışlayan Gafur', 'bağışlayan Gaffâr!')],
    (101, 7): [('sallât', 'salât')],
}

# wrong or rarer = the one spelling used; a final * keeps whatever ending follows.
WORDS = """
itaatkar=itaatkâr günahkar*=günahkâr mükafat*=mükâfat mahlûkâtın=mahlûkatın mevcudâtın=mevcudatın layık=lâyık
baki=bâkî bâki=bâkî ilah=ilâh belaları=belâları ikabı=ikâbı hataları=hatâları hakiki=hakikî bürhan=burhan
nimet*=nîmet beyan=beyân eman=emân Eman=Emân zelil=zelîl ihsanı=ihsânı fani=fâni daim=dâim münasip=münâsip
vefalı=vefâlı vefasında=vefâsında hesaba=hesâba hesabı*=hesâbı azabı*=azâbı maddi=maddî manevi=mânevî
manevî=mânevî idare=idâre muhâfaza=muhafaza mağlup=mağlûp hidayet*=hidâyet davet=dâvet ibadet=ibâdet necat=necât
nuru=nûru adalet=adâlet hale=hâle imdadına=imdâdına nüfuz=nüfûz hakikatine=hakîkatine bekası=bekâsı ait=âit
kaza=kazâ evlat=evlât zeval=zevâl mabudu=mâbudu Ma'bud=Mâbud ahiret*=âhiret dualara=duâlara lütfü=lütfu
lütfünde=lütfunda kibriyasının=kibriyâsının rızasına=rızâsına cemalini=cemâlini kemalât=kemâlât Kahir=Kâhir
Kuddüs=Kuddûs Rahman=Rahmân Kâfi=Kâfî Vâfi=Vâfî Şâfi=Şâfî Muâfi=Muâfî Âli=Âlî Dâi=Dâî Râzi=Râzî Kâdi=Kâdî Hâdi=Hâdî
Mu'ti=Mu'tî
"""
RULES = []
for pair in WORDS.split():
    old, new = pair.split('=')
    RULES.append((re.compile(r"(?<![\w'])" + re.escape(old.rstrip('*')) + ('' if old.endswith('*') else r"(?!\w)")), new))


def correct(key, text):
    for old, new in FIXES.get(key, []):
        if old not in text:
            raise SystemExit('meal fix no longer applies: %d.%d %s' % (key + (old,)))
        text = text.replace(old, new)
    for old, new in RULES:
        # "Mâni'" and "Şâfi'" (with ayn) are names of their own.
        text = old.sub(lambda m: m[0] if text[m.end():m.end() + 1] == "'" and new.endswith('î') else new, text)
    # "Kendisi" is always Allah here; the source had it both ways.
    text = re.sub(r"(?<!\w)kendi(?=(?:si\w*|ne)(?!\w))", 'Kendi', text)
    if key[0] <= 100 and text[-1] not in ',:!':
        text += ','
    return text
