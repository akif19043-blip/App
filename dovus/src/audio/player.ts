import type { Cue, SoundName } from './cues';
import { GESTURES } from './music';

/** Sık duyulan darbelerin birkaç kaydı var; hep aynı ses çıkmasın. */
export const SOUND_FILES: Record<SoundName, string[]> = {
  swing: ['swing'],
  swingHeavy: ['swingHeavy'],
  ember: ['ember'],
  gale: ['gale'],
  tide: ['tide'],
  quake: ['quake'],
  bolt: ['bolt'],
  frost: ['frost'],
  hit: ['hit1', 'hit2', 'hit3'],
  heavy: ['heavy1', 'heavy2', 'heavy3'],
  blast: ['blast'],
  splash: ['splash'],
  zap: ['zap'],
  shatter: ['shatter'],
  click: ['click'],
  block: ['block1', 'block2'],
  jump: ['jump'],
  land: ['land'],
  fall: ['fall'],
  flames: ['flames'],
  clap: ['clap'],
  wind: ['wind'],
  thunder: ['thunder'],
  snap: ['snap'],
  skid: ['skid'],
  bloom: ['bloom'],
  flare: ['flare'],
  curtain: ['curtain'],
  stoke: ['stoke'],
  erupt: ['erupt'],
  bell: ['bell'],
  ko: ['ko'],
};

/** Sesleri çalar. Ses açılamazsa oyun sessiz devam eder. */
export class SoundPlayer {
  private readonly context: AudioContext | null;
  private readonly output: AudioNode | null = null;
  private readonly master: GainNode | null = null;
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly lastTake = new Map<SoundName, number>();

  constructor() {
    this.context = typeof AudioContext === 'undefined' ? null : new AudioContext();
    if (!this.context) return;
    // Aynı anda çalan sesler üst üste binince cızırdamasın.
    this.output = this.context.createDynamicsCompressor();
    this.master = this.context.createGain();
    this.output.connect(this.master).connect(this.context.destination);
    // Tarayıcı sesi ilk dokunuşta açtırır. Telefon araması gibi kesintilerden sonra da yeniden açılır.
    for (const type of GESTURES) window.addEventListener(type, () => this.resume(), { capture: true, passive: true });
  }

  /** Bütün seslerin yüksekliği, 0 ile 1 arası. */
  set volume(value: number) {
    // Kulak sesi doğrusal duymaz; karesi alınınca kaydırıcı düzgün hissettirir.
    if (this.master) this.master.gain.value = value * value * 1.5;
  }

  private resume(): void {
    if (this.context && this.context.state !== 'running') this.context.resume().catch(() => {});
  }

  async load(): Promise<void> {
    const { context } = this;
    if (!context) return;
    const names = Object.values(SOUND_FILES).flat();
    await Promise.all(
      names.map(async (name) => {
        const response = await fetch(`${import.meta.env.BASE_URL}sounds/${name}.wav`);
        if (!response.ok) throw new Error(`${name}.wav: ${response.status}`);
        this.buffers.set(name, await context.decodeAudioData(await response.arrayBuffer()));
      }),
    );
  }

  play({ sound, volume, pan }: Cue): void {
    // Ses kapalıyken biriktirilen sesler açılınca hep birden patlamasın.
    if (!this.context || !this.output || this.context.state !== 'running') return;
    const takes = SOUND_FILES[sound];
    const last = this.lastTake.get(sound) ?? 0;
    const take = (last + 1 + Math.floor(Math.random() * Math.max(1, takes.length - 1))) % takes.length;
    this.lastTake.set(sound, take);
    const buffer = this.buffers.get(takes[take]);
    if (!buffer) return;

    const source = new AudioBufferSourceNode(this.context, { buffer, playbackRate: 0.95 + Math.random() * 0.1 });
    const gain = new GainNode(this.context, { gain: volume });
    source.connect(gain).connect(new StereoPannerNode(this.context, { pan })).connect(this.output);
    source.start();
  }
}
