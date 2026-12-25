import type * as THREE from 'three';

/** Modelin biçimlerini (yüz ifadesi, açık el) adıyla değiştirir. Beden ve saç ayrı parçalardır, ikisi birlikte değişir. */
export class Morphs {
  private readonly slots = new Map<string, { influences: number[]; index: number }[]>();

  constructor(root: THREE.Object3D) {
    root.traverse((object) => {
      const { morphTargetDictionary: names, morphTargetInfluences: influences } = object as THREE.Mesh;
      if (!names || !influences) return;
      for (const [name, index] of Object.entries(names)) {
        const slots = this.slots.get(name) ?? [];
        slots.push({ influences, index });
        this.slots.set(name, slots);
      }
    });
  }

  set(name: string, amount: number): void {
    // Yok denecek kadar azı sıfırdır: ekran kartı sıfır olanı hiç hesaplamaz.
    for (const { influences, index } of this.slots.get(name) ?? []) influences[index] = amount < 0.01 ? 0 : amount;
  }

  reset(): void {
    for (const name of this.slots.keys()) this.set(name, 0);
  }
}
