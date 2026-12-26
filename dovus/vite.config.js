import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';

/**
 * Dövüş kurallarının özeti. İnternetten maçta iki telefon da aynı kuralları işletmelidir;
 * özetleri farklıysa maç başlamaz.
 */
function rules() {
  const files = ['src/game', 'src/net'].flatMap((folder) => readdirSync(new URL(`${folder}/`, import.meta.url)).sort().map((name) => `${folder}/${name}`));
  const hash = createHash('sha256');
  // Sunucunun adresi kural değildir.
  for (const file of files.filter((name) => !name.endsWith('/server.ts'))) hash.update(file).update(readFileSync(new URL(file, import.meta.url)));
  return hash.digest('hex').slice(0, 12);
}

// Göreli yol: oyun sunucunun kökünde de, claude.ai sayfasında da açılabilsin.
export default {
  base: './',
  build: { chunkSizeWarningLimit: 900 },
  define: { __RULES__: JSON.stringify(rules()) },
  // Denge testleri yüzlerce maç oynatır.
  test: { testTimeout: 20_000 },
};
