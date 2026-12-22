"""
okunus.py -- correct the Turkish reading (okunuş) from the vowelled Arabic.

Used by build_data.py. The source, tur-latinalphabet1, writes "u" for both u
and ü, leaves idgam and iklab out ("yekun lehu") and has typing slips. Here
every verse is read from the marks of the Medina text, letter by letter, and
the source is aligned with it. What gets corrected:

  ü / u     ü after a thin letter, u after a thick one (خ ص ض ط ظ غ ق ع ح ر)
  ı / i     ı after خ ص ض ط ظ غ ق ح or in a syllable closed by a thick letter
  a / e     a before the name Allah: innallâhe, not innellâhe; and a word the source writes
            in one way at least twice as often as in the other gets that way
  length    lehû, bihî; a long vowel is shortened before a wasl alef (fil ard)
  joining   a vowelless letter or tanwin that melts into the next word, as
            the text itself marks it: yekül lehû, mim ba'd, kat tebeyyene
  words     letters dropped or mistyped, words split or run together
  stops     a comma where the source stops, no case ending at a verse's end

A second, independent reading (tur-latinalphabet) decides e / a in the few
vowels this shortens. PATCH holds what was corrected by hand. check() reads the
result against the Arabic again; anything unexplained stops the build.
"""

import collections
import re
import sys
import unicodedata as ud
from multiprocessing import Pool

CONS=dict(zip('بتثجحخدذرزسشصضطظغفقكلمنهوىيیةک','b t s c h h d z r z s ş s d t z g f k k l m n h v y y y t k'.split()))
SH={'\u064e':'A','\u0650':'I','\u064f':'U'}
TN={'\u064b':'A','\u064d':'I','\u064c':'U','\u08f0':'A','\u08f2':'I','\u08f1':'U','\u0657':'A','\u0656':'I','\u065e':'U'}
SHADDA='\u0651';SUK='\u06e1';DAG='\u0670';SIL='\u06df'
def letters(t):
    out=[];new=True;seat=False;held=''
    for c in t:
        cat=ud.category(c)
        if c==' ': new=True; continue
        if c in '\u0640\u200a':
            seat=True; continue
        if c in '\u2060': continue
        if c in '\u0654\u0655' and seat: out.append(['ء',held,new]); seat=False; held=''; new=False; continue
        if seat and cat!='Lo' and c in '\u064e\u0650\u064f\u06e1\u0651\u08f0\u08f1\u08f2\u064b\u064c\u064d': held+=c; pend=True; continue
        if seat and held: out[-1][1]+=held; held=''
        seat=False
        if c in '\u06e5\u06e6': out.append([c,'',False]); continue
        if cat=='Lo': out.append([c,'',new]); new=False
        elif out: out[-1][1]+=c
    return out
HZ='ءأإؤئ'
IQ='\u06e2\u06ed'; OPEN='\u08f0\u08f1\u08f2\u0657\u0656\u065e'
def joined(L,i,c,m):
    """What a vowelless letter (or the n of a tanwin) turns into before the next one."""
    if any(x in m for x in IQ): return 'm'
    nx=L[i+1] if i+1<len(L) else None
    if nx and nx[0] in 'اىی' and not nx[2] and not re.search('[\u064b-\u0652\u06e1\u0670\u0654\u0655\u08f0-\u08f2]',nx[1]) and i+2<len(L) and c=='tn': nx=L[i+2]
    if not nx or nx[0] in HZ+'اعٱ' or nx[0] not in CONS or SUK in m: return ''
    if SHADDA in nx[1]: return CONS[nx[0]]
    if nx[2] and nx[0] in 'یيو' and (c=='ن' or c=='tn' and any(x in m for x in OPEN)): return CONS[nx[0]]
    return ''
POS=[]
def read(t):
    """tokens (sound, letter, wordstart); sounds: consonant, A I U, AA II UU"""
    L=letters(t);o=[]; POS.clear()
    for i,(c,m,st) in enumerate(L):
        while len(POS)<len(o): POS.append(i-1)
        nx=L[i+1] if i+1<len(L) else None
        v=next((SH[x] for x in m if x in SH),None); tn=next((TN[x] for x in m if x in TN),None)
        hz=c in HZ or '\u0654' in m or '\u0655' in m
        if c in '\u06e5\u06e6':
            if o and len(o[-1][0])==1 and o[-1][0] in 'IU': o[-1]=(o[-1][0]*2,)+o[-1][1:]
            continue
        if SIL in m and not v: continue
        if '\u06e0' in m and i+1<len(L): continue          # ene: long only when stopping on it
        if c=='و' and not v and not tn and not (set(m)&{SHADDA,SUK,DAG}) and o and o[-1][0]=='A' and o[-1][1]!='ء' or c=='و' and not m and o and o[-1][0]=='A':
            o.append(('v',c,st,'','v')); continue
        if '\u06e7' in m and not c in '\u06e5\u06e6' and v=='I': v='II'
        if c=='ٱ':
            if not o:
                n2=L[i+1]; q='A' if n2[0]=='ل' else ('U' if i+2<len(L) and '\u064f' in L[i+2][1] else 'I')
                o.append((q,'ٱ',st))
            else:
                if len(o[-1][0])==2: o[-1]=(o[-1][0][0],o[-1][1],o[-1][2],'was long')
                elif o[-1][0]=='n' and len(o[-1])>3 and o[-1][3]=='tn': o.append(('I','ن',False))
            continue
        if v and any(x in m for x in IQ): tn,v=v,None
        bare=not v and not tn and SHADDA not in m and SUK not in m
        if c in 'اىویي' and not hz and bare:
            p=o[-1][0] if o else ''
            if DAG in m or c in 'اى' or (p and p=='A'):
                if p=='A': o[-1]=('AA',)+o[-1][1:]
                elif p not in('AA',) and DAG in m: o.append(('AA',c,st))
                continue
            if p in('U','I'): o[-1]=(p*2,)+o[-1][1:]
            continue
        if c=='ا' and not hz and not v: 
            continue
        if c not in 'اعء' and not hz:
            if c not in CONS: raise Exception((c,t))
            if c=='ل' and not m and nx and SHADDA in nx[1] and L[i-1][0] in 'ٱل' : continue
            for _ in range(2 if SHADDA in m and not (i and o and len(o[-1])>4 and o[-1][4]) else 1): o.append((CONS[c],c,st,'',joined(L,i,c,m) if bare else ''))
        hold='ء' if hz or c=='ا' else c
        if c=='ل' and v=='A' and SHADDA in m and L[i-1][0]=='ل' and nx and nx[0]=='ه' and (i+2>=len(L) or L[i+2][2] or L[i+2][0]=='م' and SHADDA in L[i+2][1] or L[i+2][0]=='ٱ'): v=None; m+=DAG
        if DAG in m and v in('A',None): o.append(('AA',hold,st))
        elif v: o.append((v,hold,st))
        elif tn: o+= [(tn,hold,st),('n','ن',False,'tn',joined(L,i,'tn',m))]
    while len(POS)<len(o): POS.append(len(L)-1)
    return o
VOW=dict(a='A',e='A',ı='I',i='I',u='U',ü='U',â='AA',î='II',û='UU',o='U',ö='U')
def low(s): return s.replace('İ','i').replace('I','ı').lower()
def lat(s):
    return [(VOW.get(c,'g' if c=='ğ' else c),i) for i,c in enumerate(low(s)) if c.isalpha()]
def cost(a,b):
    if a==b: return 0
    va,vb=a[0] in 'AIU',b[0] in 'AIU'
    if va and vb: return .25 if a[0]==b[0] else .9
    if va or vb: return 9
    return 1.1
def align(T,Q):
    n,m=len(T),len(Q); G=1
    prev=[j*G for j in range(m+1)]; bt=[]
    for i in range(1,n+1):
        cur=[i*G]; row=[1]
        for j in range(1,m+1):
            d=prev[j-1]+cost(T[i-1][0],Q[j-1][0]); u=prev[j]+G; l=cur[j-1]+G
            b=min(d,u,l); cur.append(b); row.append(0 if b==d else 1 if b==u else 2)
        prev=cur; bt.append(row)
    i,j=n,m; out=[]
    while i or j:
        k=2 if i==0 else 1 if j==0 else bt[i-1][j]
        if k==0: i-=1;j-=1; out.append((i,j))
        elif k==1: i-=1; out.append((i,None))
        else: j-=1; out.append((None,j))
    return out[::-1],prev[m]


THICK='خصضطظغقحعر'; CLOSE='خصضطظغقح'; VS=('A','I','U','AA','II','UU')
PATCH={
 (38,51):[('Muttekîne','Muttekiîne')],(70,1):[('vâkı’n','vâkı’')],(67,2):[('azî zul','azîzul')],(90,17):[('merhame','merhameti')],(75,37):[('menî yin','meniyyin')],
 (9,11):[('âtuz','âtevuz')],(29,3):[('ya’lemenel','ya’lemennel')],(38,65):[('ilallahul','illallâhul')],(39,29):[('mesel, el hamduli','mesel, elhamduli')],(41,44):[('arabîy,','arabiyy,')],
 (42,44):[('velîyin','veliyyin')],(42,45):[('hafîy,','hafiyy,')],(43,6):[('nebîyin','nebiyyin')],(43,7):[('nebîyin','nebiyyin')],(43,10):[('cealekumul','ceale lekumul')],
 (51,4):[('ukassimâti','ukassimâti emrâ')],(53,32):[('fevâhışe lemem','fevâhışe illel lemem')],(58,5):[('yuhâdûn','yuhâddûn')],(59,11):[('ullezîe keferû','ullezîne keferû')],
 (61,8):[('li utfiû','li yutfiû')],(61,14):[('havâriyûne','havâriyyûne')],(67,9):[('şey’in entum','şey’in in entum')],(98,6):[('beriyeh','beriyyeh')],(10,68):[('ganiy,','ganiyy,')],(17,62):[('aley,','aleyye,')],
 (77,32):[('şerarin kasr','şerarin kel kasr')],(4,30):[('nâra ve','nârâ ve')],(5,17):[('cemîa ve','cemîâ ve')],(5,32):[('cemîa ve','cemîâ ve')],(5,64):[('fesâda vallâhu','fesâdâ vallâhu')],
 (7,44):[('hakka fe','hakkâ fe'),('hakka kâlû','hakkâ kâlû')],(7,57):[('sikâle suknâhu','sikâlen suknâhu')],(64,2):[('kâfiru ve','kâfirun ve')],
 (2,1):[('mim','mîm')],(7,1):[('mim','mîm')],(13,1):[('mim','mîm')],(26,1):[('sin, mim','sîn, mîm')],(42,1):[('mim','mîm')],(42,2):[('sin','sîn')],(43,1):[('mim','mîm')],
 (2,178):[('katlâ el','katlâ, el')],(3,58):[('hakîm hakîmi','hakîm')],(4,154):[('ehaznâ ve minhum','ehaznâ minhum')],
 (6,90):[('hudâyuhumuktedih','hudâhumuktedih')],(6,140):[('Ve kad','Kad')],(7,89):[('necceynallâhu','neccânallâhu')],(7,177):[('meselennil','meselenil')],
 (9,45):[('yeste’zinulkellezîne','yeste’zinukellezîne')],(10,74):[('mugtedîn','mu’tedîn')],(10,88):[('melâhu','meleehû')],(13,12):[('Huveellezî','Huvellezî')],
 (14,37):[('beytilkel','beytikel')],(24,62):[('İnnelmel','İnnemel')],(30,37):[('EE ve','E ve')],(31,20):[('EE lem','E lem')],(31,15):[('magrûfen','ma’rûfen')],
 (39,15):[('hâsirîne ellezîne','hâsirînellezîne')],(39,32):[('kezzebe alâ','kezebe alâ')],(47,8):[('tağsen','ta’sen')],(49,12):[('eyyyuhe','eyyuhe')],(51,2):[('vırken','vıkren')],
 (53,12):[('tumâr rûnehu','tumârûnehu')],(58,22):[('ve ebnâe','ev ebnâe'),('ve ihvâne','ev ihvâne')],
 (59,4):[('şâ akkûllâhe','şâkkûllâhe'),('yuşâ akkıllâhe','yuşâkkıllâhe')],(59,23):[('huve, elmeli','huv, elmeli')],(60,4):[('bedee','bedâ')],
 (61,6):[('bagdîsmuhû','ba’dîsmuhû')],(67,4):[('lieykel','ileykel')],(71,23):[('tezerrunne','tezerunne')],(94,2):[('vedagnâ','vada’nâ')],(99,5):[('ehvâlehâ','evhâ lehâ')],
 (52,1):[('TURi','tûri')],(12,93):[('Yezhebû','İzhebû')],
 (4,9):[('zurriyeten','zurriyyeten')],(4,46):[('vesme’ gayra','vesma’ gayra'),('ve ata’nârnâ','ve ata’nâ vesma’ venzurnâ')],(4,84):[('valâhu','vallâhu')],(6,7):[('kâlelezîne','kâlellezîne')],
 (5,46):[('mev’ızeten muttekîn','mev’ızeten lil muttekîn')],(5,75):[('taâm unzur','taâm, unzur')],(6,20):[('ebnâehum ellezîne','ebnâehum, ellezîne')],(5,3):[('vahşevn el','vahşevn, el')],
 (7,49):[('rahmeh udhulûl','rahmeh, udhulûl')],(2,259):[('yevme ev','yevmen ev')],(9,36):[('huruma zâlike','hurum, zâlike')],(9,121):[('vâdien','vâdiyen')],(12,86):[('a’lemu inallâhi','a’lemu minallâhi')],
 (16,45):[('mekerû seyyiâti','mekerûs seyyiâti')],(23,33):[('minhu yeşrebu','minhu ve yeşrebu')],(24,35):[('şarkîyetin','şarkiyyetin')],(9,5):[('âtûz','âtevûz')],(9,48):[('ibtegûl','ibtegavûl')],
 (5,103):[('alâllâhi kezib','alâllâhil kezib')],
}
KEEP={(7,196):'veliyyiyallâhu',(68,6):'eyyikum',(41,44):'e a’cemiyy',(21,88):'nuncil',(27,36):'âtâniyallâhu',(2,72):'feddâre’tum'}
def damma(T,i):
    l=T[i][1]
    if l=='ر' and i+1<len(T) and T[i+1][1]=='ی' and T[i+1][0]=='y': return 'ü'
    if l in THICK: return 'u'
    n=T[i+1:i+3]
    if len(n)==2 and n[0][0] not in VS and n[0][1] in CLOSE and n[1][0] not in VS and n[1][0]!=n[0][0]: return 'u'
    return 'ü'
def fix(k,ar,s,other):
    T=read(ar); odd=[]
    for a,b in PATCH.get(k,[]):
        if a not in s: odd.append(('PATCH','','',a+' | '+s))
        s=s.replace(a,b)
    ch=list(s); B=lat(s); al,_=align(T,B); lo=low(s)
    C=lat(other); la=low(other); ref={i:la[C[j][1]] for i,j in align(T,C)[0] if i is not None and j is not None}
    def put(p,c): ch[p]=('İ' if c=='i' else c.upper()) if s[p].isupper() else c
    def near(p): return s[max(0,p-9):p]+'['+s[p:p+1]+']'+s[p+1:p+9]
    def short(p,i):
        q,l=T[i][0][0],T[i][1]
        if q=='U': return damma(T,i)
        if q=='A': return 'a' if l in THICK else ref.get(i) if ref.get(i) in('a','e') else 'e'
        return 'ı' if l in THICK[:7] else 'i'
    kp=[(m.start(),m.end()) for w in [KEEP.get(k)] if w for m in re.finditer(w,s)]
    seen=[j for _,j in al]; dead=set(); comma=set()
    for n,(i,j) in enumerate(al):
        if j is None:
            p=next((B[x][1] for x in seen[n+1:] if x is not None),None); q=next((B[x][1] for x in seen[n-1::-1] if x is not None),None) if n else None
            if p is None and q is not None:
                if i<len(T)-3: odd.append(('missing',T[i][0],T[i][1],near(q)))
            if p is not None and q is not None:
                gap=s[q+1:p]
                if T[i][1]=='ة' or i+1<len(T) and T[i+1][1]=='ة' or s[p] in 'nN' and re.match('[nN]($|[ ,.;])',s[p:]) or re.match('h,|h ',s[p:p+2]): continue
                if re.search(r'[,.;!?:]',gap): continue
                if ' ' in gap and (T[i][0] in VS or T[i][0] in 'nt') : comma.add((q,T[i][0],T[i][1],near(p)+('  <KISA>' if lo[q] in 'aeıiuü' else '')))
                else: odd.append(('missing',T[i][0],T[i][1],near(p)))
            continue
        p=B[j][1]; c=lo[p]; b=B[j][0]
        if any(x<=p<y for x,y in kp) and not(c=='u' and i is not None and T[i][0]=='U'): continue
        if i is None:
            if c=='y' and j and B[j-1][0] in('II','I') : dead.add(p); odd.append(('sil y','',c,near(p))); continue
            odd.append(('extra','',c,near(p))); continue
        a,l=T[i][:2]; more=p+1<len(s) and s[p+1].isalpha(); wl=len(T[i])>3 and T[i][3]=='was long'
        last= not more and re.match(r'[^\w]*([,.]|$)',s[p+1:])
        paused= i+1<len(T) and T[i+1][3:4]==('tn',) and seen[n+1:n+2]==[None]
        start=re.search(r'(^|[,.] )$',s[:p]) and l not in 'ءأإ'
        if (a[0]!=b[0] and not(len(T[i])>4 and T[i][4]==b)) or (a not in VS)!=(b not in VS):
            if b=='h' and (l=='ة' or a=='n') : pass
            elif (a in VS)==(b in VS):
                if a in VS and re.search(r'[,.] $',s[:p]): odd.append(('baş',a,l,near(p))); continue
                odd.append(('degis',a,l,near(p)))
                if a in VS: put(p,{'AA':'â','II':'î','UU':'û'}.get(a) or short(p,i))
                else: put(p,a)
            else: odd.append(('OTHER',a,l,near(p)))
        elif a in VS:
            if len(a)==1:
                if len(b)==1:
                    if a=='U': put(p,damma(T,i))
                    elif wl and more and a=='A' and c=='a' and l not in THICK and l!='ل': put(p,short(p,i))
                elif wl and more: put(p,short(p,i))
                elif wl or paused or last: pass
                else: put(p,short(p,i)); odd.append(('kisalt',a,l,near(p)+'>'+short(p,i)))
            elif len(b)==1:
                put(p,{'A':'â','I':'î','U':'û'}[a[0]])
                if l!='ه' or a=='AA': odd.append(('uzat',a,l,near(p)))
        elif T[i][3:4]==('tn',) and n and al[n-1][1] is None and al[n-1][0] is not None:
            if s[p+1:p+2]==' ': comma.add((p,'n','ن',near(p)))      # the word itself ends in n and stops here
        elif len(T[i])>4 and T[i][4]==b: pass
        elif len(T[i])>4 and T[i][4] and T[i][4]!=a:
            m=re.match(r"[^\w]*",s[p+1:])
            if s[p+1:]:
                put(p,T[i][4])
                if ',' in m[0]: dead.add(p+1+m[0].index(',')); odd.append(('durak',a,T[i][4],near(p)))
        elif l=='غ' and c=='g' and p and (s[p-1].isalpha() or s[p-1] in "’'´"): put(p,'ğ')
    # Stopping at the end of a verse: the last short vowel or tanwin is not read.
    at=dict((i,j) for i,j in al if i is not None and j is not None); z=len(T)-1
    tn=T[z][3:4]==('tn',); v=z-1 if tn else z
    if T[v][0] in ('A','I','U') and not (T[v][1]=='ة' and lo.endswith('h')) and v in at and not (tn and z not in at and T[v][0]!='A') and at[v]>=len(B)-2 and T[z][3:4]!=('was long',):
        p=B[at[v]][1]; l=T[v][1]; odd.append(('son',T[v][0],l,s[-14:]))
        if tn and z in at: dead.add(B[at[z]][1])
        if l=='ة':
            dead.add(p); q=B[at[v]-1][1]; ch[q]='h'
        elif tn and T[v][0]=='A': ch[p]='â'
        elif l in 'عءئؤأ': ch[p]='' if s[p-1] in "’'" else '’'
        else: dead.add(p)
    for q,*w in comma: ch[q]+=',' if s[q+1]!=',' else ''
    odd+=[('virgül',)+tuple(w) for q,*w in comma]
    out=''.join(c for i,c in enumerate(ch) if i not in dead).strip(' ,')
    return out,odd


PRO='ve fe bi li ke le se e el er es eş ed ez en et yâ hâ'.split()
def opens(L,x):
    if L[x][2]: return True
    y=x-1
    while y>0 and L[y][0] in 'اىیيو' and not L[y][1]: y-=1
    return L[y][0]=='ٱ' or L[y][0]=='ل' and (L[y-1][0]=='ٱ' or L[y-1][0]=='ل' and (L[y-1][2] or L[y-2][0] in 'وف'))
def look(ar,s):
    T=read(ar); P=list(POS); L=letters(ar); B=lat(s); o=[]; prev=None
    for i,j in align(T,B)[0]:
        if i is None or j is None: continue
        if prev:
            a,b=B[prev[1]][1],B[j][1]; gap=s[a+1:b]; left=re.split(r"[ ,.;:?!]",low(s[:a+1]))[-1]; near=s[max(0,b-14):b+9]; w=P[i]
            if re.search(r'\s',gap):
                if not opens(L,w) and left not in PRO and P[prev[0]]<=w and not(T[i][1]=='ٱ'): o.append(('böl',left,near,b))
            elif L[w][2] and w!=P[prev[0]] and L[w][0]!='ٱ': o.append(('bitişik',re.split(r'[ ,]',s[b:])[0],near,b))
        prev=(i,j)
    return o


STAY='menzellezî küllemâ mimmâ ilyâsîn'.split()
FORCE={(9,94),(12,6),(16,41),(56,53),(55,29),(68,40),(71,10),(75,3),(10,62),(59,6),(59,7),(92,18),(2,159),(5,19),(5,5),(5,57),(5,95),(58,17)}
APART='lev fel vel sümmel em eyne vey kul mâ ızâ izâ hattâ sel lekad illâ innî ittebi’'.split()
def tidy(s):
    s=s.replace(",’","’,").replace(',’','’,'); s=re.sub(r'\s*,[\s,]*',', ',s); s=re.sub(r'\s+',' ',s).strip(' ,')
    s=re.sub(r'- ?','',s)
    s=re.sub(r"(?<=[^\W\d_])[A-ZÇĞİÖŞÜÂÎÛ]",lambda m:low(m[0]),s); s=re.sub(r"(?<=[^\W\d_]’)[A-ZÇĞİÖŞÜÂÎÛ]",lambda m:low(m[0]),s)
    return re.sub('M[üu]hammed','Muhammed',s).replace('müstakîm','müstekîm')
def space(k,ar,s):
    s=tidy(s)
    for step in('bitişik','böl'):
        o=look(ar,s); ch=list(s)
        for w,left,near,b in o:
            if w!=step: continue
            word=re.split(r'[ ,.]',s[b:])[0]; ws=max(s.rfind(' ',0,b),s.rfind(',',0,b))+1
            if w=='bitişik':
                full=low(re.split(r'[ ,]',s[ws:])[0])
                if any(full.startswith(x) or full=='fe'+x for x in STAY): continue
                if s[b]=='l' and s[b+1:b+2]==' ': continue      # ثم ليقطع is read sümmel yakta’
                ch[b]=' '+ch[b]
            elif s[b-1]==' ' and s[b-2]!=',' and not(k[1]==1 or k==(42,2)):
                if k not in FORCE and (left in APART or left=='fî' and word.startswith('m') or left=='inne' and word in('men','mâ') or re.match("(el|en|all|ell|ih|in|ed|ist|ict|it|i’)",word) and left!='iz' and not re.match('(imra|irt)',word)) or left=='mâ' and word=='efâ': continue
                ch[b-1]='’' if s[b] in 'aeıiuüâîû' and s[b-2] not in "aeıiuüâîû’" and k not in FORCE and not re.match('(imra|irt)',word) else ''
        s=tidy(''.join(ch))
    return s

# Slips that only show once the words are apart.
LAST={(68,1):('Nûv vel','Nûn vel'),(13,26):('metâ’u','metâ’'),(51,6):('vâkıu','vâkı’'),(25,49):('nühyîye','nuhyiye'),(46,33):('yühyîyel','yuhyiyel'),(75,40):('yühyîyel','yuhyiyel'),(4,174):('mübîn','mübînâ'),(9,16):('ve lîceh','velîceh'),(43,86):('şefâte','şefâate'),(47,15):('âsiv ve','âsin, ve'),(42,6):('evliyâllâhü','evliyâallâhü')}


# Words the source writes in two, though the first part is no particle here.
GLUE={(2,158):['bi himâ'],(4,11):['le hünne'],(4,12):['le hünner','le hünnes'],(4,176):['le hümes'],(7,138):['ke mâ'],(9,98):['bi kümüd'],
 (11,8):['bi him'],(12,2):['le alleküm'],(15,90):['Ke mâ'],(17,66):['bi küm'],(19,4):['ve henel'],(36,18):['bi küm'],(38,50):['le hümül'],
 (52,39):['le hül','le kümül'],(55,43):['bi hel'],(56,1):['ve kaatil'],(57,8):['e haze'],(57,10):['ve adallâhül'],(59,15):['ve bâle'],
 (60,10):['le hünn'],(62,3):['bi him'],(63,6):['le hüm'],(64,1):['le hül'],(64,5):['ve bâle'],(65,9):['ve bâle'],(68,17):['ke mâ'],(72,10):['bi him']}

# The article written into the next word.
ARTICLE={(2,61):('tümbitülardu','tümbitül ardu'),(2,71):('kâlül’âne','kâlül âne'),(2,130):('filâhireti','fil âhireti'),(3,19):('câehümülılmü','câehümül ılmü'),
 (4,18):('tübtül’âne','tübtül âne'),(5,3):('elyevme','el yevme'),(6,1):('Elhamdü','El hamdü'),(6,111):('kellemehümülmevtâ','kellemehümül mevtâ'),
 (6,165):('halâifelardı','halâifel ardı'),(7,24):('fil’ardı','fil ardı'),(7,47):('mealkavmiz','meal kavmiz'),(7,48):('ashâbül’a’râfi','ashâbül a’râfi'),
 (7,51):('felyevme','fel yevme'),(7,54):('rabbülâlemîn','rabbül âlemîn'),(7,66):('Kâlelmeleüllezîne','Kâlel meleüllezîne'),(8,62):('bilmü’minîn','bil mü’minîn'),
 (8,66):('El’âne','El âne'),(9,107):('illelhusnâ','illel husnâ'),(11,107):('vel’ardu','vel ardu'),(12,72):('suvâalmeliki','suvâal meliki'),
 (12,94):('fasalatil’îru','fasalatil îru'),(14,39):('Elhamdü','El hamdü'),(16,75):('elhamdü','el hamdü'),(21,85):('zelkifl','zel kifl'),
 (26,176):('ashâbül’eyketil','ashâbül eyketil'),(27,25):('yuhricülhab’e','yuhricül hab’e'),(29,29):('nâdîkümülmünker','nâdîkümül münker'),
 (33,29):('veddârel’âhırete','ved dârel âhırete'),(33,30):('lehel’azâbü','lehel azâbü'),(35,1):('Elhamdü','El hamdü'),(36,36):('tümbitülardu','tümbitül ardu'),
 (38,13):('ashâbül’eykeh','ashâbül eykeh'),(39,29):('elhamdü','el hamdü'),(43,85):('vel’ardı','vel ardı'),(59,23):('elmelikül','el melikül'),
 (73,20):('fil’ardı','fil ardı'),(75,36):('yahsebül’insânü','yahsebül insânü'),(81,3):('izelcibâlü','izel cibâlü'),(83,34):('Felyevmellezîne','Fel yevmellezîne'),
 (98,6):('velmüşrikîne','vel müşrikîne')}

# Looked at one by one: correct, but the check cannot explain them.
KNOWN={(2,178),(4,100),(5,8),(6,65),(7,92),(25,49),(29,60),(39,29),(45,28),(46,33),(47,18),(48,29),(52,8),(55,39),(55,56),(55,74),(56,7),(69,10),
 (69,14),(70,1),(74,52),(75,12),(75,40),(79,11),(88,4),(88,11),(89,28),(98,2)}


# Verses that open with letter names (elif, lâm, mîm): read out, not spelled by the marks.
NAMES={(s,1) for s in (2,3,7,10,11,12,13,14,15,19,20,26,27,28,29,30,31,32,36,38,40,41,42,43,44,45,46,50,68)}|{(42,2)}


def stops(ar,s):
    """A word written in its stopping form (rahmeh) needs the comma that shows the stop."""
    T=read(ar); B=lat(s); al=align(T,B)[0]; at=set()
    for n,(i,j) in enumerate(al):
        if j is None and i is not None and T[i][1]=='ة':
            for m in re.finditer('h (?=[^ ])',s):
                q=next((B[y][1] for _,y in al[n::-1] if y is not None),0)
                if q<=m.start()+1<=q+3: at.add(m.start()+1)
    for p in sorted(at,reverse=True): s=s[:p]+','+s[p:]
    return s


def kasra(L,p):
    """ı or i for the kasra on letter p. Both sources agree on this in 95-99 % of the places."""
    l=L[p][0]; n=L[p+1] if p+1<len(L) else None
    if l in THICK[:7]+'ح': return 'ı'
    if n and not n[2] and n[0] in THICK[:7] and (SUK in n[1] or SHADDA in n[1] or p+2==len(L)): return 'ı'
    if n and n[0] in 'زس' and p+2<len(L) and L[p+2][0]=='ق' and not L[p+2][2] and SUK in n[1]: return 'ı'       # rızk, fısk
    return 'i'
def silent(L,p):
    """Index after p, past the written but unread alef of ilâ, alâ, mâ."""
    p+=1
    return p+1 if p+1<len(L) and L[p][0] in 'اىی' and not L[p][2] and L[p+1][0]=='ٱ' and not set(L[p][1])&set(SH)|{SHADDA,SUK}&set(L[p][1]) else p
def lafza(L,p):
    """Is the next word the name Allah?"""
    p=silent(L,p)-1; w=L[p+1:p+5]; return [x[0] for x in w]==['ٱ','ل','ل','ه'] and SHADDA in w[2][1] and '\u064f\u06e5' not in w[3][1] and not(p+5<len(L) and L[p+5][0]=='و' and not L[p+5][2])
def voiced(k,ar,s):
    """Places where ı / i, or a before Allah, differs from the rule: [(position, letter)]."""
    T=read(ar); P=list(POS); L=letters(ar); lo=low(s); B=lat(s); o=[]
    for i,j in align(T,B)[0]:
        if i is None or j is None or T[i][0] not in('A','I') or B[j][0]!=T[i][0]: continue
        p=B[j][1]; n=kasra(L,P[i]) if T[i][0]=='I' else 'a' if lafza(L,P[i]) else lo[p]
        if n!=lo[p]: o.append((p,n))
    return o


def check(k,ar,s):
    """Differences between a finished reading and the Arabic that no rule explains."""
    T=read(ar); B=lat(s); lo=low(s); bad=[]; al=align(T,B)[0]
    if k in NAMES or k in KEEP: return bad
    for n,(i,j) in enumerate(al):
        if i is None: bad.append('extra '+lo[B[j][1]]); continue
        a,l=T[i][:2]; to=T[i][4] if len(T[i])>4 else ''
        if j is None:
            q=next((B[y][1] for _,y in al[n::-1] if y is not None),0); p=next((B[y][1] for _,y in al[n:] if y is not None),None)
            if n<2 or p is None or re.search('[,.]',s[q:p+3]): continue
            if p==len(s)-1 and (s[p]=='h' or a in('n','I','U') and s[p]=='n'): continue
            bad.append('missing %s %s [%s]'%(a,l,s[max(0,q-9):p+4]))
            continue
        p=B[j][1]; b=B[j][0]; stop=re.match(r"[’h]*([,.]|$)",s[p+1:]); first=re.search(r'(^|[,.] )$',s[:p])
        if a in VS and b in VS:
            if a[0]!=b[0] and not first: bad.append('vowel %s %s %s'%(a,b,l))
            elif len(a)<len(b) and not stop and not re.match('[nN],',s[p+1:]) and not(len(T[i])>3 and T[i][3]=='was long'): bad.append('long %s %s'%(b,l))
            elif len(a)>len(b): bad.append('short %s %s'%(a,l))
            elif a=='U' and b=='U' and lo[p]!=damma(T,i): bad.append('u/ü '+l)
        elif a!=b and to!=b and not(b=='h' and l=='ة') and not(a=='n' and T[i][3:4]==('tn',)): bad.append('letter %s %s'%(a,b))
        elif to and to!=b and p+1<len(s) and s[p+1]!=',': bad.append('unjoined %s %s'%(a,to))
    bad+=['ı/i, a/e '+s[max(0,p-6):p+6] for p,_ in voiced(k,ar,s)]
    return bad


def one(job):
    k,ar,s,other=job
    s,odd=fix(k,ar,s,other)
    lost=[o[3] for o in odd if o[0]=='PATCH']
    s=stops(ar,space(k,ar,s))
    for table in(LAST,ARTICLE):
        if k in table:
            if table[k][0] not in s: lost.append(table[k][0]+' | '+s)
            s=s.replace(*table[k])
    for w in GLUE.get(k,[]):
        if not re.search(r'\b'+w+r'\b',s): lost.append(w+' | '+s)
        s=re.sub(r'\b'+w+r'\b',w.replace(' ',''),s)
    ch=list(s)
    for p,n in voiced(k,ar,s): ch[p]=n.replace('i','İ').upper() if s[p].isupper() else n
    s=''.join(ch)
    return k,s,lost,check(k,ar,s)


def RA(L,p):
    """A ر with fatha is never thinned to e here (1); before a hamza and in "tera" it is always ra (2)."""
    if L[p][0]!='ر': return 0
    return 2 if p+1<len(L) and not L[p+1][2] and L[p+1][0] in HZ or L[p-1][0]=='ت' and L[p-1][2] and (p+1==len(L) or L[p+1][2]) else 1


def fathas(job):
    """Every short a / e: [((the word with its marks, letter number, RA), position in s, a or e)]."""
    k,ar,s=job
    if k in NAMES: return []
    T=read(ar); P=list(POS); L=letters(ar); lo=low(s); B=lat(s); o=[]
    first=[0]*len(L)
    for n in range(1,len(L)): first[n]=n if L[n][2] else first[n-1]
    for i,j in align(T,B)[0]:
        if i is None or j is None or T[i][0]!='A' or lo[B[j][1]] not in 'ae' or lafza(L,P[i]): continue
        p=P[i]; f=first[p]; e=p+1
        while e<len(L) and not L[e][2]: e+=1
        q=silent(L,p)
        if q<len(L) and L[q][0]=='ٱ' and L[q][2]:                   # inn(a)htelefû, ve l(a)d dâllîn: the next word colours it
            t=next((x for x in L[q+1:q+4] if x[0]!='ل' or SHADDA in x[1]),None)
            if t and t[0] in THICK+'خ': continue
        o.append(((''.join(x[0]+x[1] for x in L[f:e]),p-f,RA(L,p)),B[j][1],lo[B[j][1]]))
    return o


def correct(ar,ok,other):
    with Pool() as pool:
        rows=pool.map(one,[(k,ar[k],ok[k],other[k]) for k in sorted(ok)],50)
        ours=pool.map(fathas,[(k,ar[k],s) for k,s,_,_ in rows],50)
    votes=collections.Counter((key,c) for v in ours for key,_,c in v)
    for n,v in enumerate(ours):
        k,s,lost,bad=rows[n]; ch=list(s)
        for key,p,c in v:
            a,e=votes[key,'a'],votes[key,'e']; to='a' if a>=2*e else 'e' if e>=2*a else c
            if to=='e' and key[2]: to=c
            if key[2]==2: to='a'
            if to!=c: ch[p]=to.upper() if s[p].isupper() else to
        rows[n]=(k,''.join(ch),lost,bad)
    lost=[(k,x) for k,_,l,_ in rows for x in l]; bad={k:b for k,_,_,b in rows if b}
    if lost: sys.exit('okunuş: fix no longer applies: %r'%lost[:5])
    if set(bad)!=KNOWN: sys.exit('okunuş differs from the Arabic: %r'%sorted((k,bad.get(k)) for k in set(bad)^KNOWN)[:10])
    print('okunuş: %d of %d verses corrected; read against the Arabic again, %d known exceptions'%(sum(s!=ok[k] for k,s,_,_ in rows),len(rows),len(KNOWN)))
    return {k:s for k,s,_,_ in rows}
