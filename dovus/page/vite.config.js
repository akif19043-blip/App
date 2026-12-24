import { fileURLToPath } from 'node:url';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));

// Bağlantıdan açılan sayfa: oyunun aynısı, çevresinde ekran düğmeleri.
export default {
  base: './',
  publicDir: here('../public'),
  build: { outDir: here('../dist-page'), emptyOutDir: true, chunkSizeWarningLimit: 900 },
};
