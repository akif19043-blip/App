/// Hakkında konuşulacak bir konu ve takılınca yardımcı olacak bir ipucu.
class Topic {
  const Topic(this.title, this.hint);

  final String title;
  final String hint;
}

const topics = <Topic>[
  Topic('En sevdiğin yemek', 'Tadı nasıl, ilk nerede yedin, nasıl yapılır?'),
  Topic('Unutamadığın bir yolculuk', 'Nereye, kiminle, neden aklında kaldı?'),
  Topic(
    'Seni en çok etkileyen kitap ya da film',
    'Konusu ne, sana ne düşündürdü?',
  ),
  Topic(
    'Çocukluğundan bir anı',
    'Kaç yaşındaydın, kimler vardı, ne hissettin?',
  ),
  Topic('İdeal bir hafta sonu', 'Sabahtan akşama nasıl geçerdi?'),
  Topic('Öğrenmek istediğin bir beceri', 'Neden o, nereden başlarsın?'),
  Topic('Yaşadığın şehir', 'Neyini seviyorsun, neyini değiştirirdin?'),
  Topic('Telefonsuz bir gün', 'Neler zorlaşır, neler güzelleşir?'),
  Topic('Hayran olduğun biri', 'Kim, ne yaptı, ondan ne öğrendin?'),
  Topic(
    'Evden çalışmak mı, ofiste çalışmak mı?',
    'Bir taraf seç ve iki gerekçe ver.',
  ),
  Topic('Aldığın en iyi tavsiye', 'Kimden aldın, nerede işine yaradı?'),
  Topic('Bir hatadan öğrendiğin ders', 'Ne oldu, bugün neyi farklı yaparsın?'),
  Topic('On yıl sonraki sen', 'Nerede yaşıyorsun, ne yapıyorsun?'),
  Topic(
    'Okullarda mutlaka öğretilmesi gereken bir şey',
    'Ne, neden, nasıl öğretilmeli?',
  ),
  Topic('Küçük ama seni mutlu eden bir şey', 'En son ne zaman yaşadın?'),
  Topic('Sosyal medya', 'Hayatına ne kattı, senden ne aldı?'),
  Topic('Kendini bir dakikada tanıt', 'Kimsin, ne yaparsın, neyi önemsersin?'),
  Topic(
    'Sevdiğin bir oyunu ya da sporu anlat',
    'Hiç bilmeyen birine anlatır gibi.',
  ),
  Topic('Zor bir karar', 'Seçenekler neydi, neye göre seçtin?'),
  Topic('Bir günlüğüne istediğin meslek', 'Hangisi, o gün neler yapardın?'),
];
