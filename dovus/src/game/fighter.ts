import { ARENA, ATTACKS, BLOCK, BODY, CHARACTERS, DASH, FIGHTER, followUps, SPECIAL, THROW, type AttackId, type CharacterId, type ThrowKind } from './config';
import { NO_INPUT, type Button, type InputFrame } from './input';

export type FighterState =
  | 'idle'
  | 'walk'
  /** Öne ve geriye atılma. */
  | 'dash'
  | 'backdash'
  | 'jump'
  | 'crouch'
  | 'attack'
  | 'block'
  | 'hit'
  /** Hortum havaya kaldırdı; inince sırtüstü düşer. */
  | 'aloft'
  | 'knockdown'
  | 'rise'
  /** Tuttuğu rakibi fırlatır; öbürü tutulmuştur. Yerlerini `throw.ts` belirler. */
  | 'throw'
  | 'held'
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
  /** Girdap ayağını bu kadar kare daha tutar. */
  rooted: number;
  /** Taş zırhı bu kadar kare daha durur. */
  armour: number;
  /** Bu kadar kare daha yavaş yürür. */
  slowed: number;
  /** Son basılan yön, üstünden geçen kare ve arka arkaya ikinci kez mi basıldığı. */
  tap: { direction: -1 | 0 | 1; age: number; twice: boolean };
  /** Hangi atışla fırlatılıyor? Yalnızca tutulmuşken doludur. */
  thrown: ThrowKind | null;
  /** Tutulmuşken Tut'a bastı mı? */
  escapes: boolean;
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
    rooted: 0,
    armour: 0,
    slowed: 0,
    tap: { direction: 0, age: 0, twice: false },
    thrown: null,
    escapes: false,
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
  f.thrown = null;
  f.escapes = false;
  // Yerden kesilen girdaptan kurtulur, taşı da dökülür.
  if (state === 'held' || state === 'aloft' || state === 'knockdown') f.rooted = f.armour = 0;
}

/** Aynı durumda kalınıyorsa kare sayacını sıfırlamaz. */
function stay(f: Fighter, state: FighterState): void {
  if (f.state !== state) enter(f, state);
}

function startAttack(f: Fighter, id: AttackId): void {
  enter(f, 'attack');
  f.attack = id;
  if (spendsSpecial(f.character, id)) f.specialWait = SPECIAL.cooldown;
}

/** Özel'i harcayan hareket mi? Yönsüz olan ve yönlü güçler aynı dolmayı paylaşır. */
export function spendsSpecial(character: CharacterId, id: AttackId): boolean {
  const { special, powers } = CHARACTERS[character];
  return id === special || Object.values<AttackId>(powers).includes(id);
}

/** Karda yavaşlayanın hızı. */
const pace = (f: Fighter): number => (f.slowed > 0 ? FIGHTER.slowed : 1);
const directionOf = (input: InputFrame): -1 | 0 | 1 => (Number(input.right) - Number(input.left)) as -1 | 0 | 1;
const pressed = (f: Fighter, input: InputFrame, button: Button) => input[button] && !f.previousInput[button];

/** Özel'e basınca çıkan hareket; basılı yöne göre değişir. */
function chosenSpecial(f: Fighter, input: InputFrame): AttackId {
  const { special, powers } = CHARACTERS[f.character];
  if (input.down) return powers.down;
  const direction = directionOf(input);
  if (direction === 0) return special;
  return direction === f.facing ? powers.forward : powers.back;
}

/** Ayaktayken yeni basılan vuruş tuşunun saldırısı. */
function chosenAttack(f: Fighter, input: InputFrame): AttackId | null {
  if (pressed(f, input, 'special') && f.specialWait === 0) return chosenSpecial(f, input);
  if (pressed(f, input, 'grab')) return 'grab';
  if (pressed(f, input, 'punch')) return 'punch';
  return pressed(f, input, 'kick') ? 'kick' : null;
}

/** Aynı yöne arka arkaya iki kez basıldığını fark eder. Araya başka tuş girerse sayılmaz. */
function noticeTap(f: Fighter, input: InputFrame): void {
  const { left, right, ...others } = input;
  if (Object.values(others).some(Boolean)) f.tap.direction = 0;
  f.tap.age++;
  const direction = directionOf(input);
  if (direction === 0 || direction === directionOf(f.previousInput)) return;
  f.tap = { direction, age: 0, twice: f.tap.direction === direction && f.tap.age <= DASH.window };
}

/** Saldırı sürerken kombonun sıradaki tuşuna basıldıysa aklında tutar. Çok hızlı basanın tuşları da sıraya girer. */
function queueNext(f: Fighter, input: InputFrame): void {
  if (f.state !== 'attack') return;
  const last = f.queued.at(-1) ?? f.attack;
  const next = last && followUps(f.character, last).find(({ button }) => pressed(f, input, button));
  if (next) f.queued.push(next.attack);
}

/** Basılan tuşları, dövüşçü o an bir şey yapamasa da not eder. */
function hear(f: Fighter, input: InputFrame): void {
  queueNext(f, input);
  noticeTap(f, input);
  if (f.state === 'held' && pressed(f, input, 'grab')) f.escapes = true;
}

/** Donmuş dövüşte yalnızca tuşları dinler; o anda basılıp bırakılan tuş kaybolmasın. */
export function listen(f: Fighter, input: InputFrame): void {
  hear(f, input);
  f.previousInput = { ...input };
}

/** Kaybolan, rakibin bu kadar yanında belirir (metre). */
const VANISH_GAP = 0.85;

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
  const direction = directionOf(input);

  if (input.block) return stay(f, 'block');
  if (input.down) {
    if (pressed(f, input, 'special') && f.specialWait === 0) return startAttack(f, chosenSpecial(f, input));
    return pressed(f, input, 'kick') ? startAttack(f, 'lowKick') : stay(f, 'crouch');
  }
  const attack = chosenAttack(f, input);
  if (attack) return startAttack(f, attack);
  if (f.rooted > 0) return stay(f, 'idle');
  if (input.up) {
    enter(f, 'jump');
    f.vx = direction * FIGHTER.jumpDrift * pace(f);
    f.vy = FIGHTER.jumpVelocity;
    return;
  }
  if (direction !== 0) {
    if (f.tap.twice && f.tap.age <= DASH.memory && direction === f.tap.direction) {
      f.tap.direction = 0;
      f.tap.twice = false;
      return startDash(f, direction, opponent);
    }
    stay(f, 'walk');
    f.vx = direction * (direction === f.facing ? FIGHTER.walkForward : FIGHTER.walkBack) * pace(f);
    return;
  }
  stay(f, 'idle');
}

function startDash(f: Fighter, direction: 1 | -1, opponent: Fighter): void {
  enter(f, direction === f.facing ? 'dash' : 'backdash');
  glide(f, opponent);
}

/** Atılmanın bu karedeki hızı: baştan hızlı, sonra yavaşlar. Yerdeki rakibi itmez, önünde durur. */
function glide(f: Fighter, opponent: Fighter): void {
  const forward = f.state === 'dash';
  const { frames, distance } = forward ? DASH.forward : DASH.back;
  const step = ((distance * 2 * (frames - f.stateFrame - 0.5)) / frames ** 2) * pace(f);
  const room = opponent.y > 0 ? Infinity : Math.max(0, Math.abs(opponent.x - f.x) - 2 * BODY.halfWidth);
  f.vx = f.facing * (forward ? Math.min(step, room) : -step);
}

/** Rakibin arkasına geçer ve ona döner. Çok uzaktaysa olabildiğince yaklaşır. */
function vanish(f: Fighter, { x }: Fighter, reach: number): void {
  const [side, limit] = [f.facing, ARENA.halfWidth];
  const goal = Math.abs(x - f.x) <= reach ? x + side * VANISH_GAP : f.x + side * Math.min(reach, Math.abs(x - f.x) - VANISH_GAP);
  // Arkasında yer yoksa önünde belirir.
  f.x = Math.abs(goal) <= limit ? goal : x - side * VANISH_GAP;
  f.facing = x > f.x ? 1 : -1;
}

function dash(f: Fighter, context: StepContext): void {
  const { input, opponent } = context;
  const attack = chosenAttack(f, input);
  if (attack) f.queued = [attack];
  const { frames } = f.state === 'dash' ? DASH.forward : DASH.back;
  if (f.stateFrame >= frames || (f.stateFrame >= DASH.commit && (f.queued.length > 0 || input.block))) {
    const [next] = f.queued;
    if (!next || context.hasWon) return decide(f, context);
    f.vx = 0;
    return startAttack(f, next);
  }
  glide(f, opponent);
}

/** State machine: her durumun bir karede ne yaptığı. */
const STATES: Record<FighterState, (f: Fighter, context: StepContext) => void> = {
  idle: decide,
  walk: decide,
  crouch: decide,
  win: decide,
  dash,
  backdash: dash,
  block(f, context) {
    if (f.stun === 0) decide(f, context);
  },
  attack(f, context) {
    if (f.attack === null || attackPhase(f.attack, f.stateFrame) === 'done') return decide(f, context);
    const { startup, active, lunge, air, armours, behind } = ATTACKS[f.attack];
    if (armours && f.stateFrame === startup) f.armour = armours;
    if (behind && f.stateFrame === behind.at) vanish(f, context.opponent, behind.reach);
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
    const lunging = f.stateFrame >= start && !struck && !f.attackHasHit && f.rooted === 0;
    f.vx = lunging ? (f.facing * lunge) / (startup + active - start) : 0;
  },
  jump(f, context) {
    if (f.y === 0) return decide(f, context);
    if (context.input.kick && !f.previousInput.kick) startAttack(f, 'airKick');
  },
  hit(f, context) {
    if (f.stun === 0 && f.y === 0) decide(f, context);
  },
  aloft(f) {
    if (f.y > 0 || f.vy > 0) return;
    enter(f, 'knockdown');
    f.stateFrame = FIGHTER.fallFrames;
  },
  knockdown(f) {
    // Canı biten kalkmaz.
    if (f.health > 0 && f.y === 0 && f.stateFrame >= FIGHTER.downFrames) enter(f, 'rise');
  },
  rise(f, context) {
    if (f.stateFrame < FIGHTER.riseFrames) return;
    if (f.health > 0) return decide(f, context);
    // Fırlatılarak kaybeden, bitiriş için sallanarak kalkar.
    enter(f, 'dizzy');
    f.facing = context.opponent.x > f.x ? 1 : -1;
  },
  throw(f, context) {
    if (f.stateFrame >= THROW.end) decide(f, context);
  },
  held() {},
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
  if (f.rooted > 0) f.rooted--;
  if (f.armour > 0) f.armour--;
  if (f.slowed > 0) f.slowed--;
  hear(f, context.input);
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
  const helpless = (f.state === 'hit' && f.stun > 0) || f.state === 'aloft';
  f.hitsTaken = blocked ? 0 : helpless ? f.hitsTaken + 1 : 1;
  // Sönerek ilerleyen hızın toplamı tam olarak `pushback` kadar yol eder.
  f.pushVelocity = direction * pushback * (1 - FIGHTER.pushFriction);
  f.vx = 0;
  f.vy = Math.min(f.vy, 0);

  // Havaya kaldırılan yalnızca bir kez daha vurulur; bitmeyen kombo olmasın.
  if (f.health === 0 || (!blocked && (attack.fells || f.state === 'aloft'))) {
    f.stun = 0;
    enter(f, 'knockdown');
  } else if (blocked) {
    f.stun = attack.blockStun;
  } else {
    f.stun = attack.hitStun;
    enter(f, attack.lifts ? 'aloft' : 'hit');
    f.vy = attack.lifts ?? f.vy;
    f.rooted = attack.roots ?? f.rooted;
    f.slowed = attack.slows ?? f.slowed;
  }
  return blocked;
}
