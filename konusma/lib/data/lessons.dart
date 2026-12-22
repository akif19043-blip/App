class Word {
  const Word(this.word, this.meaning, this.example);

  final String word;
  final String meaning;
  final String example;
}

/// Bir ders: kelimeleri öğren, metni oku, kalıplarla söyle, kendin anlat.
class Lesson {
  const Lesson({
    required this.id,
    required this.title,
    required this.goal,
    required this.words,
    required this.text,
    required this.starters,
    required this.outline,
  });

  /// İlerleme bununla kaydedilir; sonradan değiştirme.
  final String id;
  final String title;
  final String goal;
  final List<Word> words;

  /// Okuma metni. Dersin kelimeleri *yıldız* içindedir.
  final String text;

  /// Kullanıcının tamamlayacağı cümle başlangıçları.
  final List<String> starters;

  /// Serbest anlatımda sırayla değinilecek noktalar.
  final List<String> outline;

  /// Seslendirme için yıldızsız metin.
  String get plainText => text.replaceAll('*', '');
}

const lessons = <Lesson>[
  Lesson(
    id: 'tanitma',
    title: 'Kendini tanıt',
    goal: 'Kim olduğunu birkaç net cümleyle söyle.',
    words: [
      Word(
        'deneyim',
        'Yaşayarak ya da çalışarak kazanılan bilgi.',
        'Garsonluk bana iyi bir deneyim oldu.',
      ),
      Word(
        'ilgi alanı',
        'Merak edip vakit ayırdığın konu.',
        'İlgi alanlarım arasında müzik de var.',
      ),
      Word('önemsemek', 'Bir şeye değer vermek.', 'Dürüstlüğü çok önemserim.'),
      Word(
        'hedef',
        'Ulaşmak istediğin sonuç.',
        'Hedefim bu yıl İngilizce öğrenmek.',
      ),
      Word(
        'özetle',
        'Kısaca, ana hatlarıyla.',
        'Özetle, işimi severek yapıyorum.',
      ),
    ],
    text:
        'Merhaba, ben Deniz. Yedi yıldır bir kitapçıda çalışıyorum. '
        'Bu işin bana kattığı en büyük *deneyim*, insanları dinlemek oldu. '
        '*İlgi alanlarım* arasında tarih ve yürüyüş var. '
        'Verilen sözü tutmayı çok *önemserim*. '
        'Bu yılki *hedefim*, kalabalık önünde rahat konuşabilmek. '
        '*Özetle*, öğrenmeyi seven, sakin biriyim.',
    starters: [
      'Merhaba, ben …',
      'En çok önemsediğim şey …, çünkü …',
      'Bu yılki hedefim …',
    ],
    outline: [
      'Kimsin, ne yapıyorsun?',
      'Nelerle ilgileniyorsun?',
      'Hedefin ne?',
    ],
  ),
  Lesson(
    id: 'gun',
    title: 'Gününü anlat',
    goal: 'Olayları sırayla, birbirine bağlayarak anlat.',
    words: [
      Word('genellikle', 'Çoğu zaman.', 'Genellikle erken yatarım.'),
      Word('öncelikle', 'Her şeyden önce.', 'Öncelikle ellerimi yıkarım.'),
      Word(
        'ardından',
        'Hemen sonrasında.',
        'Yemek yedik, ardından yürüyüşe çıktık.',
      ),
      Word(
        'bu sırada',
        'Aynı anda, o iş sürerken.',
        'Ben yemek yaptım, bu sırada o sofrayı kurdu.',
      ),
      Word('nihayet', 'Uzun bir bekleyişin sonunda.', 'Nihayet otobüs geldi.'),
    ],
    text:
        'Hafta içi *genellikle* yedide uyanırım. '
        '*Öncelikle* pencereyi açar, odayı havalandırırım. '
        '*Ardından* çayı ocağa koyarım. '
        '*Bu sırada* radyodan sabah haberlerini dinlerim. '
        'Kahvaltıdan sonra otobüse yetişmek için hızlı hızlı yürürüm. '
        'Akşam eve dönünce yemeği birlikte hazırlarız. '
        '*Nihayet* koltuğa oturduğumda günün yorgunluğu gider.',
    starters: [
      'Sabahları genellikle …',
      'Öncelikle …, ardından …',
      'Günün sonunda nihayet …',
    ],
    outline: ['Sabah ne yaparsın?', 'Gün nasıl geçer?', 'Akşam nasıl biter?'],
  ),
  Lesson(
    id: 'yer',
    title: 'Bir yeri betimle',
    goal: 'Dinleyen gözünde canlandırabilsin.',
    words: [
      Word(
        'çevrelemek',
        'Etrafını sarmak.',
        'Bahçeyi alçak bir duvar çevreliyor.',
      ),
      Word('ferah', 'Geniş, aydınlık ve iç açıcı.', 'Yeni evimiz çok ferah.'),
      Word(
        'göz alıcı',
        'Güzelliğiyle dikkat çeken.',
        'Vitrinde göz alıcı bir elbise vardı.',
      ),
      Word('andırmak', 'Biraz benzemek.', 'Bu bulut bir gemiyi andırıyor.'),
      Word(
        'ıssız',
        'İçinde kimsenin bulunmadığı, sessiz.',
        'Gece sokaklar ıssızdı.',
      ),
    ],
    text:
        'Dedemin köyü yüksek bir tepenin yamacındadır. '
        'Köyü dört yandan çam ormanları *çevreler*. '
        'Evin önünde geniş ve *ferah* bir avlu vardır. '
        'Baharda bahçeler *göz alıcı* renklere bürünür. '
        'Uzaktan bakınca evler, yamaca dizilmiş kibrit kutularını *andırır*. '
        'Kışın yollar kapanır, sokaklar *ıssız* kalır. '
        'Yine de soba başında oturmak insanın içini ısıtır.',
    starters: [
      'Anlatmak istediğim yer …',
      'Oraya girince ilk gördüğün şey …',
      'Orası bana … andırıyor.',
    ],
    outline: ['Neresi?', 'Ne görür, ne duyarsın?', 'Sana ne hissettirir?'],
  ),
  Lesson(
    id: 'ani',
    title: 'Bir anını anlat',
    goal: 'Merak uyandır, sonunu sona sakla.',
    words: [
      Word(
        'telaşlanmak',
        'Kaygılanıp ne yapacağını şaşırmak.',
        'Anahtarı bulamayınca telaşlandım.',
      ),
      Word('o an', 'Tam o sırada.', 'O an ne diyeceğimi bilemedim.'),
      Word(
        'beklenmedik',
        'Olacağı hiç düşünülmeyen.',
        'Beklenmedik bir misafir geldi.',
      ),
      Word(
        'meğer',
        'Gerçeği sonradan öğrenince kullanılır.',
        'Onu arıyordum, meğer arkamdaymış.',
      ),
      Word(
        'unutulmaz',
        'Akıldan hiç çıkmayan.',
        'Unutulmaz bir tatil geçirdik.',
      ),
    ],
    text:
        'On yaşındaydım, kardeşimle pazara gitmiştik. '
        'Bir ara arkama döndüm, kardeşim yoktu. '
        'Çok *telaşlandım*, tezgâhların arasında koşmaya başladım. '
        '*O an* pazar bana dünyanın en kalabalık yeri gibi geldi. '
        'Sonra *beklenmedik* bir şey oldu, hoparlörden benim adım okundu. '
        '*Meğer* kardeşim, kaybolanın ben olduğumu söylemiş. '
        'Bizim için *unutulmaz* bir gün oldu.',
    starters: ['Bir gün …', 'O an çok …, çünkü …', 'Meğer …'],
    outline: ['Nerede, kiminleydin?', 'Ne oldu?', 'Sonu nasıl bitti?'],
  ),
  Lesson(
    id: 'fikir',
    title: 'Fikrini savun',
    goal: 'Ne düşündüğünü nedeniyle birlikte söyle.',
    words: [
      Word('bence', 'Benim düşünceme göre.', 'Bence bu film çok uzun.'),
      Word(
        'gerekçe',
        'Bir düşüncenin dayandığı neden.',
        'Gerekçeni söylersen seni anlarım.',
      ),
      Word(
        'örneğin',
        'Söylediğini bir örnekle açarken kullanılır.',
        'Meyve severim, örneğin elma.',
      ),
      Word(
        'öte yandan',
        'Konunun diğer yüzüne geçerken kullanılır.',
        'Ev güzel, öte yandan kirası yüksek.',
      ),
      Word(
        'sonuç olarak',
        'Konuşmayı toparlarken kullanılır.',
        'Sonuç olarak bu işi kabul ettim.',
      ),
    ],
    text:
        '*Bence* her mahallede bir kütüphane olmalı. '
        'İlk *gerekçem* şu, herkesin evinde sessiz bir çalışma yeri yok. '
        '*Örneğin* ben sınavlara mahalle kütüphanesinde hazırlandım. '
        '*Öte yandan* kütüphane kurmanın bir maliyeti olduğunu da biliyorum. '
        'Ama boş duran binalar bu iş için kullanılabilir. '
        '*Sonuç olarak* küçük bir oda bile birçok insanın hayatını '
        'değiştirebilir.',
    starters: ['Bence …, çünkü …', 'Örneğin …', 'Öte yandan …, ama …'],
    outline: [
      'Ne düşünüyorsun?',
      'Neden? Bir örnek ver.',
      'Tek cümleyle topla.',
    ],
  ),
  Lesson(
    id: 'ikna',
    title: 'Birini ikna et',
    goal: 'Karşındakinin aklındaki soruya da cevap ver.',
    words: [
      Word(
        'fayda',
        'Bir şeyin sağladığı iyi sonuç.',
        'Sporun herkese faydası var.',
      ),
      Word(
        'kanıt',
        'Bir şeyin doğru olduğunu gösteren şey.',
        'Elimde bunun kanıtı var.',
      ),
      Word(
        'endişe',
        'Kötü bir şey olacak diye duyulan kaygı.',
        'Endişeni anlıyorum.',
      ),
      Word(
        'çözüm',
        'Bir sorunu ortadan kaldıran yol.',
        'Birlikte bir çözüm bulduk.',
      ),
      Word('adım atmak', 'Bir işe başlamak.', 'Bu konuda ilk adımı sen attın.'),
    ],
    text:
        'Size basit bir önerim var, haftada bir gün işe yürüyerek gidelim. '
        'Bunun ilk *faydası*, güne daha dinç başlamak. '
        '*Kanıtı* da benim, üç aydır yürüyorum ve daha iyi uyuyorum. '
        'Yağmur yağarsa ne yaparız diye *endişe* edebilirsiniz. '
        'Onun *çözümü* kolay, o gün otobüse bineriz. '
        'İlk *adımı yarın atalım*. '
        'Kim benimle geliyor?',
    starters: [
      'Size bir önerim var: …',
      'Bunun en büyük faydası …',
      'Belki … diye endişe ediyorsunuz, ama …',
    ],
    outline: ['Önerin ne?', 'Ne faydası var?', 'İlk adım ne olsun?'],
  ),
];
