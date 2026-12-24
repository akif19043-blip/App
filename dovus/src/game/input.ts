/**
 * Ortak girdi sistemi. Klavye, dokunmatik ve yapay zekâ aynı InputFrame'i üretir;
 * dövüş mantığı girdinin nereden geldiğini bilmez.
 */

export interface InputFrame {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  punch: boolean;
  kick: boolean;
  block: boolean;
  /** Özel hareket. Dövüş mantığı Aşama 5'e kadar bunu yok sayar. */
  special: boolean;
}

export type Button = keyof InputFrame;

export const NO_INPUT: Readonly<InputFrame> = {
  left: false,
  right: false,
  up: false,
  down: false,
  punch: false,
  kick: false,
  block: false,
  special: false,
};

export interface InputSource {
  /** Her sabit adımda bir kez çağrılır. */
  read(): InputFrame;
}

/** Birkaç kaynağı tek oyuncu gibi okur: herhangi birinde basılan tuş basılı sayılır. */
export function combine(...sources: InputSource[]): InputSource {
  return {
    read() {
      const result = { ...NO_INPUT };
      for (const source of sources) {
        const frame = source.read();
        for (const button of Object.keys(result) as Button[]) result[button] ||= frame[button];
      }
      return result;
    },
  };
}
