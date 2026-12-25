export type Track = 'menu' | 'fight';

/** Müzik `start + length` saniyesine gelince `start` saniyesine atlar. Süreler `sound/music.py` ile aynıdır. */
export const TRACKS: Record<Track, { start: number; length: number }> = {
  menu: { start: 13.68, length: (16 * 4 * 60) / 90 },
  fight: { start: 1.5, length: (48 * 4 * 60) / 146 },
};

/** Tarayıcının sesi açmaya izin verdiği dokunuşlar. */
export const GESTURES = ['pointerup', 'touchend', 'keydown', 'click'] as const;
/** Müzikler birbirine bu kadar saniyede geçer. */
const FADE = 0.6;

/** Menü ve dövüş müziğini çalar. Müzik açılamazsa oyun müziksiz devam eder. */
export class MusicPlayer {
  // Ses efektlerinden ayrıdır; böylece duraklatınca yalnızca müzik olduğu yerde bekler.
  private readonly context: AudioContext | null;
  private readonly master: GainNode | null = null;
  private readonly files = new Map<Track, Promise<ArrayBuffer>>();
  private track: Track | null = null;
  private playing: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
  private waiting = false;
  private loudness = 0;

  constructor() {
    this.context = typeof AudioContext === 'undefined' ? null : new AudioContext();
    if (!this.context) return;
    this.master = this.context.createGain();
    this.master.connect(this.context.destination);
    for (const type of GESTURES) window.addEventListener(type, () => this.update(), { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => this.update());
  }

  /** 0 ile 1 arası. */
  set volume(value: number) {
    this.loudness = value;
    if (this.master) this.master.gain.value = value * value;
    this.update();
  }

  /** Duraklatılan müzik olduğu yerden devam eder. */
  set paused(value: boolean) {
    this.waiting = value;
    this.update();
  }

  play(track: Track): void {
    if (!this.context || this.track === track) return;
    this.track = track;
    this.start(track, this.context).catch((error: unknown) => {
      console.warn('Müzik yüklenemedi', error);
      if (this.track === track) this.track = null;
    });
  }

  private async start(track: Track, context: AudioContext): Promise<void> {
    this.stop(context);
    // Açılmış müzik telefonda çok yer kaplar; yalnızca çalanı bellekte durur.
    const file = await this.file(track);
    if (this.track !== track) return;
    const buffer = await context.decodeAudioData(file.slice(0));
    if (this.track !== track) return;
    const { start, length } = TRACKS[track];
    const source = new AudioBufferSourceNode(context, { buffer, loop: true, loopStart: start, loopEnd: start + length });
    const gain = new GainNode(context);
    source.connect(gain).connect(this.master!);
    source.start();
    this.playing = { source, gain };
  }

  private stop(context: AudioContext): void {
    if (!this.playing) return;
    const { source, gain } = this.playing;
    const now = context.currentTime;
    gain.gain.setValueAtTime(1, now);
    gain.gain.linearRampToValueAtTime(0, now + FADE);
    source.stop(now + FADE);
    this.playing = null;
  }

  private file(track: Track): Promise<ArrayBuffer> {
    let file = this.files.get(track);
    if (!file) {
      file = fetch(`${import.meta.env.BASE_URL}music/${track}.mp3`).then((response) => {
        if (!response.ok) throw new Error(`${track}.mp3: ${response.status}`);
        return response.arrayBuffer();
      });
      // Başarısız yükleme saklanmaz; ekran değişince yeniden denenir.
      file.catch(() => this.files.delete(track));
      this.files.set(track, file);
    }
    return file;
  }

  /** Duraklatılınca, uygulamadan çıkılınca veya sesi kısılınca susar. */
  private update(): void {
    const { context } = this;
    if (!context) return;
    const silent = this.waiting || document.hidden || this.loudness === 0;
    const wanted = silent ? 'suspended' : 'running';
    if (context.state === wanted) return;
    (silent ? context.suspend() : context.resume()).catch(() => {});
  }
}
