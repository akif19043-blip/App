import type { CharacterId } from '../game/config';
import type { ArenaId } from '../render/arena';

export interface Persona {
  name: string;
  power: string;
  /** Can barı ve seçim çerçevesinin rengi. */
  color: string;
  /** Özel hareketin adı ve nasıl işlediği. */
  special: string;
  about: string;
  /** Bitirişinin adı. */
  finale?: string;
}

export const ROSTER: Record<CharacterId, Persona> = {
  kor: { name: 'Kor', power: 'Ateş', color: '#f0622f', special: 'Ateş Yumruğu', about: 'Uzaktan atılıp yumruğunu saplar.', finale: 'Sıcak Hava' },
  poyraz: { name: 'Poyraz', power: 'Rüzgâr', color: '#1fa892', special: 'Rüzgâr Dalgası', about: 'Uzağa giden dalga. Üstünden zıplanır.' },
  derya: { name: 'Derya', power: 'Su', color: '#2f7fe6', special: 'Dev Dalga', about: 'Yavaş ama geniş su dalgası. Üstünden zıplanır.' },
  toprak: { name: 'Toprak', power: 'Kaya', color: '#b0763c', special: 'Yer Sarsıntısı', about: 'En sert vuruş. Yavaştır, uzağa gitmez.' },
  simsek: { name: 'Şimşek', power: 'Yıldırım', color: '#e9b200', special: 'Yıldırım Tekmesi', about: 'En hızlı atılış. Hasarı azdır.' },
  ayaz: { name: 'Ayaz', power: 'Buz', color: '#6fb9e8', special: 'Buz Kıymığı', about: 'Değerse uzun süre dondurur. Altından eğilinir.' },
};

export const ARENA_NAMES: Record<ArenaId, string> = {
  orman: 'Sonbahar Ormanı',
  sahil: 'Gün Batımı Sahili',
  gol: 'Donmuş Göl',
  avlu: 'Terk Edilmiş Avlu',
  gece: 'Yıldızlı Çöl',
  yanardag: 'Yanardağ Eteği',
};
