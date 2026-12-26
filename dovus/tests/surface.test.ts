import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Dye } from '../src/render/outfits';
import { Surface } from '../src/render/surface';

const { vertexShader, fragmentShader } = THREE.ShaderLib.physical;

function compiled(detailed: boolean) {
  const material = new THREE.MeshStandardMaterial();
  const dye = new Dye('kor');
  dye.apply(material, detailed);
  const shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader, fragmentShader };
  material.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
  return { material, dye, shader };
}

describe('dövüşçünün malzemesi', () => {
  it('ayrıntılı modelde ten, göz, ince doku, kor ve kenar ışığı gölgelendiriciye girer', () => {
    const { shader } = compiled(true);
    expect(shader.vertexShader).toContain('vKind = _kind;');
    for (const part of ['fleshy = vKind.x;', 'vec3 through =', 'fine.xy', 'hot * ember', 'vKind.z * 0.8', 'edgeColor * rim']) {
      expect(shader.fragmentShader, part).toContain(part);
    }
    for (const name of ['grain', 'ember', 'edgeColor', 'clock']) expect(shader.uniforms).toHaveProperty(name);
  });

  it('tene işleyen ışık parlamaya karışmaz', () => {
    const { fragmentShader: text } = compiled(true).shader;
    expect(text).toContain('vec3 irradiance = dotNL * directLight.color;');
    expect(text.indexOf('vec3 through =')).toBeGreaterThan(text.indexOf('reflectedLight.directSpecular += irradiance * specularBRDF'));
  });

  it('köşeleri türünü bilmeyen model eskisi gibi çizilir', () => {
    const plain = compiled(false);
    expect(plain.shader.vertexShader).toBe(vertexShader);
    expect(plain.shader.fragmentShader).not.toContain('vKind');
    expect(plain.material.customProgramCacheKey()).not.toBe(compiled(true).material.customProgramCacheKey());
  });

  it('gücü dolan dövüşçünün koru yavaşça parlar, harcayınca söner', () => {
    const surface = new Surface();
    const calm = surface.ember.value;
    surface.charged = true;
    surface.step();
    const first = surface.ember.value;
    expect(first).toBeGreaterThan(calm);
    for (let i = 0; i < 120; i++) surface.step();
    expect(surface.ember.value).toBeGreaterThan(first * 1.5);
    surface.charged = false;
    for (let i = 0; i < 120; i++) surface.step();
    expect(surface.ember.value).toBeCloseTo(calm, 1);
  });
});
