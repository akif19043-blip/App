import { ARENA, ATTACKS, BLOCK, CHARACTERS, FIGHTER, SPECIAL, type AttackId, type CharacterId } from './config';
import { NO_INPUT, type InputFrame } from './input';

export type FighterState =
  | 'idle'
  | 'walk'
  | 'jump'
  | 'crouch'
  | 'attack'
  | 'block'
  | 'hit'
  | 'knockdown'
  | 'rise'
  | 'win'
  /** Maçı kaybetti ama henüz düşmedi; sallanır. */
  | 'dizzy'
  /** Bitirişte havada asılı durur; yüksekliğini bitiriş belirler (`finale.ts`). */
  | 'float'
  /** Bitirişlerde kaybedenin başına gelenler: döner, sendeler, suda sürüklenir, toprağa gömülür, çarpılır, buzda kayar. */
  | 'spin'
  | 'reel'
  | 'adrift'
  | 'buried'
  | 'jolt'
  | 'slip'
  /** Bitirişini yapar. */
  | 'finale';

export type AttackPhase = 'startup' | 'active' | 'recovery' | 'done';

export interface Fighter {
  character: CharacterId;
  x: number;
  /** Ayakların yerden yüksekliği. */
  y: number;
  vx: number;
  vy: number;
  /** Vurulunca oluşan ve sönen geri itme hızı. */
  pushVelocity: number;
  /** 1: sağa bakıyor, -1: sola bakıyor. */
  facing: 1 | -1;
  state: FighterState;
  /** Bu durumda geçen kare sayısı. */
  stateFrame: number;
  health: number;
  attack: AttackId | null;
  /** Bu saldırı rakibe değdi mi? Bir saldırı yalnızca bir kez değer. */
  attackHasHit: boolean;
  /** Kombonun sıradaki vuruşları; tuşlarına saldırı sürerken basıldı. */
  queued: AttackId[];
  /** Özel hareketin dolmasına kalan kare. */
  specialWait: number;
  /** Kendine gelmeden art arda yediği vuruş sayısı. */
  hitsTaken: number;
  /** Vurulma veya blok yüzünden hareketsiz kalınan kareler. */
  stun: number;
  previousInput: InputFrame;
}

export function createFighter(character: CharacterId, x: number, facing: 1 | -1): Fighter {
  return {
    character,
    x,
    y: 0,
    vx: 0,
    vy: 0,
    pushVelocity: 0,
    facing,
    state: 'idle',
    stateFrame: 0,
    health: FIGHTER.maxHealth,
    attack: null,
    attackHasHit: false,
    queued: [],
    specialWait: SPECIAL.cooldown,
    hitsTaken: 0,
    stun: 0,
    previousInput: { ...NO_INPUT },
  };
}

export function attackPhase(id: AttackId, frame: number): AttackPhase {
  const { startup, active, recovery } = ATTACKS[id];
  if (frame < startup) return 'startup';
  if (frame < startup + active) return 'active';
  if (frame < startup + active + recovery) return 'recovery';
  return 'done';
}

export function enter(f: Fighter, state: FighterState): void {
  f.state = state;
  f.stateFrame = 0;
  f.attack = null;
  f.attackHasHit = false;
  f.queued = [];
}

/** Aynı durumda kalınıyorsa kare sayacını sıfırlamaz. */
function stay(f: Fighter, state: FighterState): void {
  if (f.state !== state) enter(f, state);
}

function startAttack(f: Fighter, id: AttackId): void {
  enter(f, 'attack');
  f.attack = id;
}

/** Saldırı sürerken kombonun sıradaki tuşuna basıldıysa aklında tutar. Çok hızlı basanın tuşları da sıraya girer. */
function queueNext(f: Fighter, input: InputFrame): void {
  const last = f.queued.at(-1) ?? f.attack;
  const next = last && ATTACKS[last].next;
  if (next && input[next.button] && !f.previousInput[next.button]) f.queued.push(next.attack);
}

/** Donmuş dövüşte yalnızca tuşları dinler; o anda basılıp bırakılan tuş kaybolmasın. */
export function listen(f: Fighter, input: InputFrame): void {
  queueNext(f, input);
  f.previousInput = { ...input };
}

interface StepContext {
  input: InputFrame;
  opponent: Fighter;
  hasWon: boolean;
}

/** Karakter serbestken girdiye göre ne yapacağına karar verir. */
function decide(f: Fighter, { input, opponent, hasWon }: StepContext): void {
  f.vx = 0;
  if (hasWon) return stay(f, 'win');

  if (opponent.x !== f.x) f.facing = opponent.x > f.x ? 1 : -1;
  const direction = Number(input.right) - Number(input.left);

  if (input.block) return stay(f, 'block');
  const kick = input.kick && !f.previousInput.kick;
  if (input.down) return kick ? startAttack(f, 'lowKick') : stay(f, 'crouch');
  if (input.special && !f.previousInput.special && f.specialWait === 0) {
    f.specialWait = SPECIAL.cooldown;
    return startAttack(f, CHARACTERS[f.character].special);
  }
  if (input.punch && !f.previousInput.punch) return startAttack(f, 'punch');
  if (kick) return startAttack(f, 'kick');
  if (input.up) {
    enter(f, 'jump');
    f.vx = direction * FIGHTER.jumpDrift;
    f.vy = FIGHTER.jumpVelocity;
    return;
  }
  if (direction !== 0) {
    stay(f, 'walk');
    f.vx = direction * (direction === f.facing ? FIGHTER.walkForward : FIGHTER.walkBack);
    return;
  }
  stay(f, 'idle');
}

/** State machine: her durumun bir karede ne yaptığı. */
const STATES: Record<FighterState, (f: Fighter, context: StepContext) => void> = {
  idle: decide,
  walk: decide,
  crouch: decide,
  win: decide,
  block(f, context) {
    if (f.stun === 0) decide(f, context);
  },
  attack(f, context) {
    if (f.attack === null || attackPhase(f.attack, f.stateFrame) === 'done') return decide(f, context);
    const { startup, active, lunge, air } = ATTACKS[f.attack];
    const struck = f.stateFrame >= startup + active;
    // Havadaki tekme zıplamanın yolunu değiştirmez; toparlanma yere değince başlar.
    if (air) {
      if (struck || f.y === 0) f.stateFrame = f.y > 0 ? startup + active : Math.max(f.stateFrame, startup + active);
      return;
    }
    // Kombo yalnızca değen vuruştan devam eder; boşa giden vuruş açık bırakır.
    if (struck && f.attackHasHit && f.queued.length > 0) {
      const [next, ...rest] = f.queued;
      startAttack(f, next);
      f.queued = rest;
      return;
    }
    const start = Math.floor(startup / 2);
    const lunging = f.stateFrame >= start && !struck && !f.attackHasHit;
    f.vx = lunging ? (f.facing * lunge) / (startup + active - start) : 0;
  },
  jump(f, context) {
    if (f.y === 0) return decide(f, context);
    if (context.input.kick && !f.previousInput.kick) startAttack(f, 'airKick');
  },
  hit(f, context) {
    if (f.stun === 0 && f.y === 0) decide(f, context);
  },
  knockdown(f) {
    // Canı biten kalkmaz.
    if (f.health > 0 && f.y === 0 && f.stateFrame >= FIGHTER.downFrames) enter(f, 'rise');
  },
  rise(f, context) {
    if (f.stateFrame >= FIGHTER.riseFrames) decide(f, context);
  },
  dizzy() {},
  spin() {},
  reel() {},
  adrift() {},
  buried() {},
  jolt() {},
  slip() {},
  float(f) {
    // Yerçekimini karşılar; havada kendiliğinden inmez.
    f.vy = FIGHTER.gravity;
  },
  finale(f, context) {
    if (context.hasWon) decide(f, context);
  },
};

function move(f: Fighter): void {
  // Bitiriş dövüşçüyü sınırın dışına götürebilir; oradaki geri sıçramaz.
  const limit = Math.max(ARENA.halfWidth, Math.abs(f.x));
  f.x += f.vx + f.pushVelocity;
  f.pushVelocity *= FIGHTER.pushFriction;

  if (f.y > 0 || f.vy > 0) {
    f.vy -= FIGHTER.gravity;
    f.y += f.vy;
    if (f.y <= 0) {
      f.y = 0;
      f.vy = 0;
      f.vx = 0;
    }
  }
  f.x = Math.max(-limit, Math.min(limit, f.x));
}

export function stepFighter(f: Fighter, context: StepContext): void {
  f.stateFrame++;
  if (f.stun > 0) f.stun--;
  if (f.specialWait > 0) f.specialWait--;
  queueNext(f, context.input);
  STATES[f.state](f, context);
  move(f);
  f.previousInput = { ...context.input };
}

/** Vuruşu uygular. `direction` rakibin itileceği yöndür. Bloklandıysa true döner. */
export function takeHit(f: Fighter, id: AttackId, direction: 1 | -1): boolean {
  const attack = ATTACKS[id];
  const blocked = f.state === 'block';

  const damage = blocked ? Math.max(1, Math.round(attack.damage * BLOCK.damage)) : attack.damage;
  const pushback = attack.pushback * (blocked ? BLOCK.pushback : 1);
  f.health = Math.max(0, f.health - damage);
  f.hitsTaken = blocked ? 0 : f.state === 'hit' && f.stun > 0 ? f.hitsTaken + 1 : 1;
  // Sönerek ilerleyen hızın toplamı tam olarak `pushback` kadar yol eder.
  f.pushVelocity = direction * pushback * (1 - FIGHTER.pushFriction);
  f.vx = 0;
  f.vy = Math.min(f.vy, 0);

  if (f.health === 0 || (attack.fells && !blocked)) {
    f.stun = 0;
    enter(f, 'knockdown');
  } else if (blocked) {
    f.stun = attack.blockStun;
  } else {
    f.stun = attack.hitStun;
    enter(f, 'hit');
  }
  return blocked;
}
