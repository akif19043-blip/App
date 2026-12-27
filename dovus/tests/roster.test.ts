import { existsSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ATTACKS, CHARACTER_IDS, CHARACTERS, FIGHTER, MATCH, SPECIAL, type CharacterId } from '../src/game/config';
import { createFight, stepFight } from '../src/game/fight';
import { NO_INPUT, type Button } from '../src/game/input';
import { createMatch, resetMatch, stepMatch } from '../src/game/match';
import { ARENA_IDS } from '../src/render/arena';
import { BANNERS } from '../src/render/banners';
import { FIRES } from '../src/render/braziers';
import { announcement } from '../src/ui/announce';
import { ARENA_NAMES, ROSTER } from '../src/ui/roster';
import { press } from './helpers';

const asset = (path: string) => new URL(`../public/${path}`, import.meta.url);

/** Özel hareketi hazır iki dövüşçü, aralarında `gap` metre. */
function duel(attacker: CharacterId, gap: number) {
  const fight = createFight([attacker, attacker === 'kor' ? 'poyraz' : 'kor']);
  const [a, b] = fight.fighters;
  a.x = -gap / 2;
  b.x = gap / 2;
  a.specialWait = b.specialWait = 0;
  return fight;
}

/** `attacker` özelini yapar; rakip hep `answer` tuşlarına basar. Yediği hasarı verir. */
function special(attacker: CharacterId, gap: number, answer: Button[] = [], frames = 150): number {
  const fight = duel(attacker, gap);
  for (let i = 0; i < frames; i++) stepFight(fight, [i === 0 ? press('special') : NO_INPUT, press(...answer)]);
  return FIGHTER.maxHealth - fight.fighters[1].health;
}

describe('dövüşçüler', () => {
  it.each(CHARACTER_IDS)('%s: adı, resmi ve modeli var; özeli kendine ait', (id) => {
    expect(ROSTER[id].name).toBeTruthy();
    expect(statSync(asset(`portraits/${id}.webp`)).size).toBeLessThan(40_000);
    expect(existsSync(asset(`models/${id}.glb`))).toBe(true);
    const owners = CHARACTER_IDS.filter((other) => CHARACTERS[other].special === CHARACTERS[id].special);
    expect(owners).toEqual([id]);
  });

  it.each(CHARACTER_IDS)('%s özelini yapınca karşısındaki hasarı yer, bloklayınca az yer', (id) => {
    const { damage } = ATTACKS[CHARACTERS[id].special];
    expect(special(id, 1.5)).toBe(damage);
    const blocked = special(id, 1.5, ['block']);
    expect(blocked).toBeLessThan(damage / 2);
    expect(blocked).toBeGreaterThanOrEqual(0);
  });

  it('buz kıymığının altından eğilinir, dalganın altından eğilinmez', () => {
    expect(special('ayaz', 2.5, ['down'])).toBe(0);
    expect(special('derya', 2.5, ['down'])).toBe(ATTACKS.tide.damage);
  });

  it('yer sarsıntısı uzağa gitmez, dalga gider', () => {
    expect(special('toprak', 4.5)).toBe(0);
    expect(special('derya', 4.5, [], 220)).toBe(ATTACKS.tide.damage);
  });

  it('özel hareket her dövüşçüde aynı sürede dolar', () => {
    for (const id of CHARACTER_IDS) {
      const fight = duel(id, 4);
      stepFight(fight, [press('special'), NO_INPUT]);
      expect(fight.fighters[0].attack).toBe(CHARACTERS[id].special);
      expect(fight.fighters[0].specialWait).toBeGreaterThanOrEqual(SPECIAL.cooldown - 1);
    }
  });
});

describe('seçilen dövüşçüler', () => {
  it('sonraki rauntta ve yeni maçta aynı kalır', () => {
    const match = createMatch(['ayaz', 'simsek']);
    const names = () => match.fight.fighters.map((f) => f.character);
    match.timeLeft = 1;
    match.fight.fighters[1].health = 10;
    for (let i = 0; i < MATCH.introFrames + 2; i++) stepMatch(match, [NO_INPUT, NO_INPUT]);
    expect(announcement(match)).toBeTruthy();
    for (let i = 0; i < 1200 && match.round === 1; i++) stepMatch(match, [NO_INPUT, NO_INPUT]);
    expect(match.round).toBe(2);
    expect(names()).toEqual(['ayaz', 'simsek']);
    resetMatch(match);
    expect(names()).toEqual(['ayaz', 'simsek']);
    resetMatch(match, ['derya', 'toprak']);
    expect(names()).toEqual(['derya', 'toprak']);
    expect(match.wins).toEqual([0, 0]);
  });
});

/** Yerin modelindeki parçaların köşeleri ve üçgen sayısı (`arena/solid.py` yazar). */
function arenaModel(id: string) {
  const file = readFileSync(asset(`arenas/${id}.glb`));
  const length = file.readUInt32LE(12);
  const { meshes, accessors, bufferViews } = JSON.parse(file.toString('utf8', 20, 20 + length));
  const part = (name: string) => meshes.find((mesh: { name: string }) => mesh.name === name).primitives[0];
  return {
    triangles: (name: string): number => accessors[part(name).indices].count / 3,
    corners(name: string): [number, number, number][] {
      const { bufferView, count } = accessors[part(name).attributes.POSITION];
      const start = 28 + length + bufferViews[bufferView].byteOffset;
      return Array.from({ length: count }, (_, i) => [0, 4, 8].map((k) => file.readFloatLE(start + i * 12 + k)) as [number, number, number]);
    },
  };
}

describe('dövüş yerleri', () => {
  it.each(ARENA_IDS)('%s: adı, görüntüsü ve ışığı var', (id) => {
    expect(ARENA_NAMES[id]).toBeTruthy();
    expect(statSync(asset(`arenas/${id}.webp`)).size).toBeLessThan(2_500_000);
    expect(statSync(asset(`arenas/${id}-kucuk.webp`)).size).toBeLessThan(40_000);
    const { envSize, env, sun, wall, front } = JSON.parse(readFileSync(asset(`arenas/${id}.json`)).toString());
    expect(Buffer.from(env, 'base64').length).toBe(envSize[0] * envSize[1] * 4);
    expect(sun[1]).toBeGreaterThan(0.3); // Işık yukarıdan gelir.
    expect(wall).toBeGreaterThan(10);
    if (front) expect(statSync(asset(`arenas/${id}-on.webp`)).size).toBeLessThan(1_500_000);
  });

  const solid = ARENA_IDS.filter((id) => JSON.parse(readFileSync(asset(`arenas/${id}.json`)).toString()).solid);
  it('Yanardağ Eteği dışındaki yerler gerçek 3D', () => expect(solid).toEqual(['orman', 'sahil', 'gol', 'avlu', 'gece']));

  it.each(solid)('%s: 3D modeli hafif, dövüş alanı düz ve boş', (id) => {
    for (const part of ['yapi', 'zemin']) expect(statSync(asset(`arenas/${id}-${part}.webp`)).size).toBeLessThan(2_500_000);
    const { corners, triangles } = arenaModel(id);
    const { nature } = JSON.parse(readFileSync(asset(`arenas/${id}.json`)).toString());
    // Yapılar buzdaki ve sudaki aynaları için iki kez çizilir. Yer başına söz verilen sınır 30 bin üçgendir.
    expect(triangles('zemin') + (['forest', 'high', 'desert'].includes(nature) ? 1 : 2) * triangles('yapi')).toBeLessThan(27_000);
    for (const [x, y, z] of corners('zemin')) if (Math.abs(x) < 6 && Math.abs(z) < 3.5) expect(Math.abs(y)).toBeLessThan(0.005);
    // Dövüşçüler ve kamera yapıların önünde kalır.
    for (const [, , z] of corners('yapi')) expect(z).toBeLessThan(-2.5);
  });

  it.each([['orman', 10], ['sahil', 4], ['avlu', 6], ['gece', 6]] as const)('%s: yaprak levhaları ve ışık demetleri dövüşçülerin arkasında', (id, fewest) => {
    const { leaves, beams = [] } = JSON.parse(readFileSync(asset(`arenas/${id}.json`)).toString());
    expect(statSync(asset(`arenas/${id}-yaprak.webp`)).size).toBeLessThan(1_500_000);
    expect(leaves.length).toBeGreaterThan(fewest);
    for (const { far, left, right, bottom, top, uv, hung } of leaves) {
      expect(far).toBeGreaterThan(8); // Dövüşçüler kameradan 5 metre ötededir.
      expect(right).toBeGreaterThan(left);
      expect(top).toBeGreaterThan(bottom);
      expect(Math.min(...uv)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...uv)).toBeLessThanOrEqual(1);
      expect(id === 'avlu' ? [0, 1, 2] : [0, 1]).toContain(hung);
    }
    for (const [, , , , z] of beams) expect(z).toBeLessThan(-2.5);
  });

  it('Gün Batımı Sahili: deniz dövüş alanından alçakta, sular taş çanağın ağzından dökülür', () => {
    const { level, falls, low } = JSON.parse(readFileSync(asset('arenas/sahil.json')).toString());
    const shore = readFileSync(new URL('../arena/sahil.py', import.meta.url), 'utf8');
    const numbers = (name: string) => shore.match(new RegExp(`^${name} = (.*)$`, 'm'))![1].match(/-?[\d.]+/g)!.map(Number);
    expect(level).toBe(numbers('SEA')[0]);
    expect(level).toBeLessThan(-0.1);
    expect(low).toEqual(numbers('SUN_TURN, SUN_UP'));
    const [x0, y0, radius, rim] = numbers('BASIN');
    for (const [x, z, wide, from, to, top, bottom, power] of falls) {
      expect([x, z]).toEqual([x0, expect.closeTo(5 - y0)]);
      expect(wide).toBeGreaterThan(radius); // Taşın önünden akar, içinden geçmez.
      expect(to).toBeGreaterThan(from);
      expect([top, bottom]).toEqual([rim, level]);
      expect(power).toBeGreaterThan(0);
    }
  });

  it('Terk Edilmiş Avlu: bayraklar direklerde, çark kapının önünde, bulutlar avludan alçakta', () => {
    const { leaves, flags, strings, mists } = JSON.parse(readFileSync(asset('arenas/avlu.json')).toString());
    const yard = readFileSync(new URL('../arena/avlu.py', import.meta.url), 'utf8');
    const numbers = (name: string) => yard.match(new RegExp(`^${name} = (.*)$`, 'm'))![1].match(/-?[\d.]+/g)!.map(Number);
    const poles = numbers('POLES');
    for (const [x, y, z, long, tall, tip] of flags) {
      const pole = [0, 3].find((i) => Math.abs(poles[i] - x) < 0.1 && Math.abs(5 - poles[i + 1] - z) < 0.01)!;
      expect(pole).toBeDefined();
      expect(y).toBeLessThan(poles[pole + 2]);
      expect(y - tall).toBeGreaterThan(1.9); // Dövüşçülerin başından yukarıda.
      expect(z).toBeLessThan(-2.5);
      expect(long).toBeGreaterThan(tall);
      expect(tip).toBeLessThan(tall);
    }
    for (const [, y0, z0, , y1, z1, sag] of strings) {
      expect(Math.max(z0, z1)).toBeLessThan(-2.5);
      expect(Math.min(y0, y1) - sag).toBeGreaterThan(2.5);
    }
    const wheels = leaves.filter(({ hung }: { hung: number }) => hung === 2);
    expect(wheels).toHaveLength(1);
    const [cx, cy, cz, size] = numbers('WHEEL, WHEEL_SIZE');
    const [{ far, left, right, top, bottom }] = wheels;
    expect(far).toBeCloseTo(cy, 1);
    // Döndüğü yer resminin ortasıdır; göbeği orada değilse yalpalar.
    expect(((left + right) / 2) * far).toBeCloseTo(cx, 1);
    expect(1.6 + ((top + bottom) / 2) * far).toBeCloseTo(cz, 1);
    expect(((right - left) * far) / 2).toBeCloseTo(size, 0);
    for (const [, y, z, , , speed, power] of mists) {
      expect(y).toBeLessThan(0);
      expect(z).toBeLessThan(-5.3); // Uçurumun kenarından ötede.
      expect(speed).toBeGreaterThan(0);
      expect(power).toBeLessThan(1);
    }
  });

  it('Yıldızlı Çöl: kıvılcımlar direklerin tepesinde, yıldızlar yukarıda, fırtına uzakta', () => {
    const { storms, arcs, stars, mists } = JSON.parse(readFileSync(asset('arenas/gece.json')).toString());
    const desert = readFileSync(new URL('../arena/gece.py', import.meta.url), 'utf8');
    const numbers = (name: string) => desert.match(new RegExp(`^${name} = (.*)$`, 'm'))![1].match(/-?[\d.]+/g)!.map(Number);
    expect(storms.flat()).toEqual(numbers('STORMS'));
    const rods = numbers('RODS');
    const [rx, ry, rz, size] = numbers('RING_AT, RING_SIZE');
    for (const [x0, y0, z0, x1, y1, z1, wide, often] of arcs) {
      const onRod = [...Array(rods.length / 3).keys()].some((i) => Math.hypot(rods[i * 3] - x0, rods[i * 3 + 2] - y0, 5 - rods[i * 3 + 1] - z0) < 0.01);
      const inRing = Math.hypot(rx - x0, rz - y0) < size && Math.abs(5 - ry - z0) < 1;
      expect(onRod || inRing).toBe(true);
      expect(Math.min(z0, z1)).toBeLessThan(-2.5);
      expect(Math.min(y0, y1)).toBeGreaterThan(1.2);
      expect(Math.hypot(x1 - x0, y1 - y0)).toBeGreaterThan(wide);
      expect(often).toBeLessThanOrEqual(0.5); // Dövüşte göz oraya kaymasın diye çoğu zaman sönüktür.
    }
    for (const [turn, up, wide] of stars) {
      expect(Math.abs(turn)).toBeLessThan(72);
      expect(up).toBeGreaterThan(4);
      expect(wide).toBeLessThan(0.25);
    }
    for (const [, y, z, , tall, , power] of mists) {
      expect(z).toBeLessThan(-2.5);
      expect(y + tall / 2).toBeLessThan(2.6);
      expect(power).toBeLessThan(0.5);
    }
  });

  it('Yıldızlı Çöl: alevler çanakların üstünde', () => {
    const desert = readFileSync(new URL('../arena/gece.py', import.meta.url), 'utf8');
    const [x0, y0, x1, y1, top] = desert.match(/^BOWLS, BOWL_TOP = (.*)$/m)![1].match(/-?[\d.]+/g)!.map(Number);
    const { places, height, flame } = FIRES.gece!;
    expect(places).toEqual([[x0, expect.closeTo(5 - y0)], [x1, expect.closeTo(5 - y1)]]);
    expect(height + 0.2 - flame.height * 0.05).toBeLessThan(top);
    expect(height + 0.2 - flame.height * 0.05).toBeGreaterThan(top - 0.3);
  });

  it('Donmuş Göl: buz alevleri çanakların üstünde', () => {
    const lake = readFileSync(new URL('../arena/gol.py', import.meta.url), 'utf8');
    const [x0, y0, x1, y1, top] = lake.match(/^BOWLS, BOWL_TOP = (.*)$/m)![1].match(/-?[\d.]+/g)!.map(Number);
    const { places, height, flame } = FIRES.gol!;
    expect(places).toEqual([[x0, expect.closeTo(5 - y0)], [x1, expect.closeTo(5 - y1)]]);
    // Alevin dibi çanağın içinde kalır.
    expect(height + 0.2 - flame.height * 0.05).toBeLessThan(top);
    expect(height + 0.2 - flame.height * 0.05).toBeGreaterThan(top - 0.3);
  });

  it('Yanardağ Eteği: alevler ve bayraklar resimdeki çanakların ve demirlerin üstünde', () => {
    const temple = readFileSync(new URL('../arena/temple.py', import.meta.url), 'utf8');
    const numbers = (name: string) => temple.match(new RegExp(`^${name} = (.*)$`, 'm'))![1].match(/-?[\d.]+/g)!.map(Number);
    // Blender'da ileri +Y ve kamera 0'da; oyunda dövüş çizgisi 0'dadır ve ileri -Z.
    const [x0, y0, x1, y1] = numbers('BOWLS');
    expect(FIRES.yanardag!.places).toEqual([[x0, expect.closeTo(5 - y0)], [x1, expect.closeTo(5 - y1)]]);
    const [terrace] = numbers('TERRACE');
    expect(FIRES.yanardag!.height).toBeCloseTo(terrace + 1.4, 1);
    const bars = numbers('HANGERS');
    BANNERS.yanardag!.forEach(({ at: [x, y, z], width }, i) => {
      const [end, away, height] = bars.slice(i * 3);
      expect(z).toBeCloseTo(5 - away);
      expect(y).toBeLessThan(height);
      expect(height - y).toBeLessThan(0.1);
      expect(Math.abs(x) - width / 2).toBeGreaterThan(Math.abs(end)); // Bayrak çubuğun ucundan taşmaz.
    });
  });
});
