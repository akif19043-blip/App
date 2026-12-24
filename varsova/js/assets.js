import * as THREE from 'three';
const base = new URL('../assets/', import.meta.url).href;
export const url = (n) => base + n;
async function inflate(buf, raw) {
  if (typeof DecompressionStream === 'undefined') throw new Error('Bu tarayıcı çok eski: DecompressionStream desteklenmiyor.');
  const s = new Blob([buf]).stream().pipeThrough(new DecompressionStream('deflate-raw')); const o = await new Response(s).arrayBuffer(); if (raw && o.byteLength !== raw) throw new Error('Bozuk veri dosyası'); return o;
}
export async function bytes(name, onp) {
  const r = await fetch(url(name)); if (!r.ok) throw new Error(`${name}: ${r.status}`); if (!r.body || !onp) return r.arrayBuffer();
  const rd = r.body.getReader(), parts = []; let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; onp(n); } const o = new Uint8Array(n); let k = 0; for (const p of parts) { o.set(p, k); k += p.length; } return o.buffer;
}
export async function pack(name, onp) { const [m, b] = await Promise.all([fetch(url(name + '.json')).then((r) => r.json()), bytes(name + '.bin.json', onp)]); const t = atob(JSON.parse(new TextDecoder().decode(b))), u = new Uint8Array(t.length); for (let i = 0; i < u.length; i++) u[i] = t.charCodeAt(i); return { m, b: await inflate(u, m.raw) }; }
export function image(name) { return new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(name)); i.src = url(name); }); }
export function pixels(im, w = im.width, h = im.height) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, w, h); return g.getImageData(0, 0, w, h).data; }
export function tex(im, o = {}) { const t = new THREE.Texture(im); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = o.aniso || 1; t.colorSpace = o.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.generateMipmaps = o.mip ?? true; t.minFilter = t.generateMipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.needsUpdate = true; return t; }
/** dikey şerit görüntüler -> doku dizisi; alfa kanalı ikinci görüntüden gelir */
export function array(rgb, alpha, ch, S, srgb, aniso) {
  const n = Math.round(rgb.height / rgb.width), A = pixels(rgb, S, S * n), B = alpha ? pixels(alpha, S, S * n) : null, out = new Uint8Array(S * S * n * 4);
  for (let l = 0; l < n; l++) for (let y = 0; y < S; y++) { let s = (l * S + (S - 1 - y)) * S * 4, d = (l * S + y) * S * 4; for (let x = 0; x < S; x++, s += 4, d += 4) { out[d] = A[s]; out[d + 1] = A[s + 1]; out[d + 2] = A[s + 2]; out[d + 3] = B ? B[s + ch] : 255; } }
  const t = new THREE.DataArrayTexture(out, S, S, n); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true; t.onUpdate = () => { t.image.data = null; }; return t;
}
