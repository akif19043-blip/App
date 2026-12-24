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
};

export interface InputSource {
  /** Her sabit adımda bir kez çağrılır. */
  read(): InputFrame;
}
