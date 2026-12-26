import { ARENA, ATTACKS, BODY, FIGHTER, FIRST_PAIR, IMPACT, type AttackId, type Pair } from './config';
import { bodybox, contact, guardbox, hitbox, hurtbox, mirrors, overlaps, type Box } from './boxes';
import { createFighter, listen, stepFighter, takeHit, type Fighter } from './fighter';
import { guide, isPerforming, stepFinale, type Finale, type FinaleMoment } from './finale';
import type { InputFrame } from './input';
import { canBeHeld, seize, stepThrow, type Hold } from './throw';

/** Bu adımda olanlar. Çizim ve ses bunları izler, dövüş mantığı kullanmaz. */
export type FightEvent =
  | { type: 'attack'; fighter: 0 | 1; attack: AttackId }
  | {
      type: 'hit';
      /** Vurulan. */
      fighter: 0 | 1;
      attack: AttackId;
      blocked: boolean;
      /** Raundu bitirdi mi? */
      ko: boolean;
      /** Kombonun kaçıncı vuruşu? Bloklanınca 0. */
      combo: number;
      /** İtildiği yön. */
      direction: 1 | -1;
      x: number;
      y: number;
      /** Gövdenin neresine değdi? 0 ayak, 1 baş. */
      height: number;
    }
  | { type: 'jump' | 'land' | 'fall' | 'dash'; fighter: 0 | 1 }
  /** Rakibini tuttu, yerden kaldırdı. */
  | { type: 'seize' | 'throw'; fighter: 0 | 1 }
  /** Tutulan kurtuldu; `x` ellerinin ayrıldığı yer. */
  | { type: 'part'; fighter: 0 | 1; x: number }
  /** Rakibin attığı şey ateş duvarında söndü; `fighter` duvarın sahibi. */
  | { type: 'stopped'; fighter: 0 | 1; attack: AttackId; x: number; y: number }
  /** Rakibin attığı şeyi geri yolladı. */
  | { type: 'reflected'; fighter: 0 | 1; attack: AttackId; x: number; y: number }
  /** Kaybolup başka yerde belirdi. */
  | { type: 'blink'; fighter: 0 | 1; from: number; x: number }
  /** Taş zırh vuruşu yuttu ve döküldü. */
  | { type: 'absorbed'; fighter: 0 | 1; attack: AttackId; x: number; y: number }
  /** Buz ayna vuruşu geri çevirdi ve kırıldı. */
  | { type: 'countered'; fighter: 0 | 1; attack: AttackId; x: number; y: number }
  /** Taş duvarı yıkıldı. */
  | { type: 'crumbled'; fighter: 0 | 1; x: number }
  /** Yerde beliren sütun patladı. */
  | { type: 'erupt'; fighter: 0 | 1; attack: AttackId; x: number }
  /** Bitirişin bir anı. */
  | { type: 'finale'; fighter: 0 | 1; moment: FinaleMoment };

/** Dövüşçüden ayrılmış saldırı: ileri gider veya çıktığı yerde durur. */
export interface Projectile {
  owner: 0 | 1;
  attack: AttackId;
  x: number;
  direction: 1 | -1;
  frame: number;
}

export interface Fight {
  fighters: [Fighter, Fighter];
  projectiles: Projectile[];
  /** Vuruşun etkisi için dövüşün duracağı kare sayısı. */
  freeze: number;
  /** Bu adım donma yüzünden hiçbir şey kımıldamadan geçti. */
  frozen: boolean;
  /** Yalnızca son adımda olanlar. */
  events: FightEvent[];
  /** Dövüş bitti; artık girdi alınmaz ve vuruşlar değmez. */
  over: boolean;
  /** Kazananın sırası. Dövüş sürerken veya berabere bitince boştur. */
  winner: 0 | 1 | null;
  /** Süren fırlatma. */
  hold: Hold | null;
  /** Raundu bitiren vuruştan sonraki bitiriş. */
  finale: Finale | null;
}

export function createFight([left, right]: Pair = FIRST_PAIR): Fight {
  return {
    fighters: [createFighter(left, -ARENA.startX, 1), createFighter(right, ARENA.startX, -1)],
    projectiles: [],
    freeze: 0,
    frozen: false,
    events: [],
    over: false,
    winner: null,
    hold: null,
    finale: null,
  };
}

/** Dövüşü bitirir. Canı çok olan kazanır, eşitse kimse kazanmaz. */
export function endFight(fight: Fight): void {
  const [a, b] = fight.fighters;
  fight.over = true;
  fight.winner = a.health === b.health ? null : a.health > b.health ? 0 : 1;
}

/** İç içe geçen karakterleri ayırır. Duvardaki karakterin payını diğeri üstlenir. */
function separate(a: Fighter, b: Fighter): void {
  const boxA = bodybox(a);
  const boxB = bodybox(b);
  if (!boxA || !boxB || !overlaps(boxA, boxB)) return;

  const aIsLeft = a.x < b.x || (a.x === b.x && a.facing === 1);
  const [left, right] = aIsLeft ? [a, b] : [b, a];
  const overlap = BODY.halfWidth * 2 - (right.x - left.x);
  const shift = Math.min(overlap, ARENA.maxSeparation) / 2;
  left.x -= shift;
  right.x += shift;

  const wall = ARENA.halfWidth;
  if (left.x < -wall) {
    right.x += -wall - left.x;
    left.x = -wall;
  }
  if (right.x > wall) {
    left.x -= right.x - wall;
    right.x = wall;
  }
}

export function projectileBox(p: Projectile): Box {
  const { box, projectile } = ATTACKS[p.attack];
  const half = projectile!.halfWidth;
  return { minX: p.x - half, maxX: p.x + half, minY: box.bottom, maxY: box.top };
}

/** Fırlatma karesine gelen saldırıyı havaya salar. */
function launch(fight: Fight, owner: 0 | 1): void {
  const f = fight.fighters[owner];
  if (f.attack === null) return;
  const { projectile, startup, box } = ATTACKS[f.attack];
  if (!projectile || f.stateFrame !== startup) return;
  const { attack, facing: direction } = f;
  const away = Math.abs(fight.fighters[1 - owner].x - f.x);
  const ahead = projectile.seek === undefined ? box.to : Math.min(away, projectile.seek);
  // Yenisi kurulunca eski tuzak söner.
  if (projectile.speed === 0) fight.projectiles = fight.projectiles.filter((p) => p.owner !== owner || p.attack !== attack);
  fight.projectiles.push({ owner, attack, x: f.x + direction * ahead, direction, frame: 0 });
}

/** Isınan yer henüz, yükselmiş duvar artık can yakmaz. */
export const isLive = ({ attack, frame }: Projectile): boolean => {
  const { delay = 0, solid = Infinity } = ATTACKS[attack].projectile!;
  return frame >= delay && frame < solid;
};

/** Taş duvar rakibi geçirmez. Rakibin vuruşu veya sahibinin gövdesi değince yıkılır. */
function bar(fight: Fight): void {
  fight.projectiles = fight.projectiles.filter((wall) => {
    const { solid, halfWidth } = ATTACKS[wall.attack].projectile!;
    if (!solid) return true;
    const box = projectileBox(wall);
    const owner = bodybox(fight.fighters[wall.owner]);
    const rival = fight.fighters[1 - wall.owner];
    const fist = rival.attackHasHit ? null : hitbox(rival);
    const broken = fist !== null && overlaps(fist, box);
    if (broken || (owner && overlaps(owner, box))) {
      if (broken) rival.attackHasHit = true;
      fight.events.push({ type: 'crumbled', fighter: wall.owner, x: wall.x });
      return false;
    }
    const body = bodybox(rival);
    if (!body || !overlaps(body, box)) return true;
    // Çıkarken rakibi hep önüne iter; sonra geldiği yanda tutar.
    const side = (!isLive(wall) && Math.sign(rival.x - wall.x)) || wall.direction;
    const limit = ARENA.halfWidth;
    rival.x = Math.max(-limit, Math.min(limit, wall.x + side * (halfWidth + BODY.halfWidth)));
    return true;
  });
}

/** Duvara çarpan atışlar söner; duvar yanmayı sürdürür. */
function douse(fight: Fight): void {
  const { projectiles } = fight;
  for (const wall of projectiles) {
    if (!ATTACKS[wall.attack].projectile!.stops) continue;
    fight.projectiles = fight.projectiles.filter((p) => {
      const box = projectileBox(p);
      if (p.owner === wall.owner || ATTACKS[p.attack].projectile!.speed === 0 || !overlaps(box, projectileBox(wall))) return true;
      fight.events.push({ type: 'stopped', fighter: wall.owner, attack: p.attack, ...contact(box, projectileBox(wall)) });
      return false;
    });
  }
}

/** Su aynasına gelen atış yön ve sahip değiştirir. */
function reflect(fight: Fight): void {
  for (const owner of [0, 1] as const) {
    const f = fight.fighters[owner];
    const mirror = guardbox(f);
    if (!mirror) continue;
    for (const p of fight.projectiles) {
      const box = projectileBox(p);
      if (p.owner === owner || ATTACKS[p.attack].projectile!.speed === 0 || !overlaps(box, mirror)) continue;
      Object.assign(p, { owner, direction: f.facing, frame: 0 });
      fight.events.push({ type: 'reflected', fighter: owner, attack: p.attack, ...contact(box, mirror) });
    }
  }
}

function fly(p: Projectile): boolean {
  const { speed, frames } = ATTACKS[p.attack].projectile!;
  p.x += p.direction * speed;
  p.frame++;
  return p.frame < frames && Math.abs(p.x) < ARENA.halfWidth + BODY.halfWidth;
}

interface Strike {
  target: 0 | 1;
  attack: AttackId;
  direction: 1 | -1;
  point: { x: number; y: number; height: number };
}

/** Vuruşun değdiği nokta ve gövdedeki yüksekliği. */
function touch(strike: Box, body: Box): Strike['point'] {
  const { x, y } = contact(strike, body);
  return { x, y, height: (y - body.minY) / (body.maxY - body.minY) };
}

/** Bu karede değen bütün vuruşlar. Uygulanmadan önce toplanır; iki taraf aynı karede vurabilir. */
function findStrikes(fight: Fight): Strike[] {
  const strikes: Strike[] = [];
  for (const target of [1, 0] as const) {
    const attacker = fight.fighters[target === 1 ? 0 : 1];
    const body = hurtbox(fight.fighters[target]);
    if (!body) continue;
    const fist = attacker.attackHasHit ? null : hitbox(attacker);
    const holds = attacker.attack !== null && ATTACKS[attacker.attack].grabs;
    if (attacker.attack && fist && overlaps(fist, body) && (!holds || canBeHeld(fight.fighters[target]))) {
      attacker.attackHasHit = true;
      const { attack, facing: direction } = attacker;
      strikes.push({ target, attack, direction, point: touch(fist, body) });
    }
    fight.projectiles = fight.projectiles.filter((p) => {
      const box = projectileBox(p);
      if (p.owner === target || !isLive(p) || !overlaps(box, body)) return true;
      // Yerinde duran ateş, içine gireni geldiği yana iter.
      const still = ATTACKS[p.attack].projectile!.speed === 0;
      const side = Math.sign(fight.fighters[target].x - p.x) as 1 | -1 | 0;
      const { solid } = ATTACKS[p.attack].projectile!;
      strikes.push({ target, attack: p.attack, direction: (still && !solid && side) || p.direction, point: touch(box, body) });
      // Duvar vurunca kaybolmaz, yalnızca artık can yakmaz.
      if (solid) p.frame = Math.max(p.frame, solid);
      return solid !== undefined;
    });
  }
  return strikes;
}

function apply(fight: Fight, { target, attack, direction, point }: Strike): void {
  const victim = fight.fighters[target];
  const { projectile } = ATTACKS[attack];
  const from = projectile ? victim.x - direction : fight.fighters[1 - target].x;
  if (projectile?.speed !== 0 && mirrors(victim, from)) {
    victim.stateFrame = ATTACKS[victim.attack!].startup + ATTACKS[victim.attack!].active;
    victim.attackHasHit = true;
    fight.events.push({ type: 'countered', fighter: target, attack, x: point.x, y: point.y });
    if (!projectile) apply(fight, { target: target === 0 ? 1 : 0, attack: victim.attack!, direction: victim.facing, point });
    return;
  }
  if (victim.armour > 0 && victim.state !== 'block') {
    victim.armour = 0;
    fight.freeze = Math.max(fight.freeze, Math.round(ATTACKS[attack].freeze * IMPACT.blocked));
    fight.events.push({ type: 'absorbed', fighter: target, attack, x: point.x, y: point.y });
    return;
  }
  const blocked = takeHit(victim, attack, direction);
  const ko = victim.health === 0;
  const { freeze } = ATTACKS[attack];
  const pause = ko ? IMPACT.koFreeze : Math.round(freeze * (blocked ? IMPACT.blocked : 1));
  fight.freeze = Math.max(fight.freeze, pause);
  const combo = victim.hitsTaken;
  fight.events.push({ type: 'hit', fighter: target, attack, blocked, ko, combo, direction, ...point });
}

/** Dövüşü bir kare (1/60 sn) ilerletir. */
export function stepFight(fight: Fight, inputs: readonly [InputFrame, InputFrame]): void {
  const { fighters, events } = fight;
  events.length = 0;
  fight.frozen = fight.freeze > 0;
  if (fight.frozen) {
    fight.freeze--;
    fighters.forEach((f, i) => listen(f, inputs[i]));
    return;
  }

  for (const i of [0, 1] as const) {
    const f = fighters[i];
    const wasInAir = f.y > 0;
    const from = f.x;
    const input = fight.over ? guide(fight, i) : inputs[i];
    stepFighter(f, { input, opponent: fighters[1 - i], hasWon: fight.winner === i && !isPerforming(fight) });
    if (f.state === 'attack' && f.attack && f.stateFrame === 0) {
      events.push({ type: 'attack', fighter: i, attack: f.attack });
    }
    if (f.attack && f.stateFrame === ATTACKS[f.attack].behind?.at) events.push({ type: 'blink', fighter: i, from, x: f.x });
    if ((f.state === 'dash' || f.state === 'backdash') && f.stateFrame === 0) events.push({ type: 'dash', fighter: i });
    if (f.state === 'jump' && f.stateFrame === 0) events.push({ type: 'jump', fighter: i });
    if (wasInAir && f.y === 0 && f.state !== 'aloft') events.push({ type: 'land', fighter: i });
    if (f.state === 'knockdown' && f.stateFrame === FIGHTER.fallFrames) events.push({ type: 'fall', fighter: i });
  }
  separate(fighters[0], fighters[1]);
  if (!fight.over) bar(fight);
  fight.projectiles = fight.projectiles.filter(fly);
  douse(fight);
  if (!fight.over) reflect(fight);
  for (const { owner, attack, x, frame } of fight.projectiles) {
    if (frame === ATTACKS[attack].projectile!.delay) events.push({ type: 'erupt', fighter: owner, attack, x });
  }
  stepThrow(fight);
  stepFinale(fight);
  if (fight.over) return;

  launch(fight, 0);
  launch(fight, 1);
  const strikes = findStrikes(fight);
  for (const strike of strikes) if (!ATTACKS[strike.attack].grabs) apply(fight, strike);
  // Aynı karede vurulan tutamaz.
  const grab = strikes.find(({ target, attack }) => ATTACKS[attack].grabs && fighters[1 - target].attack === attack);
  if (grab && canBeHeld(fighters[grab.target])) seize(fight, grab.target === 0 ? 1 : 0);
  if (fighters.some((f) => f.health === 0)) endFight(fight);
}
