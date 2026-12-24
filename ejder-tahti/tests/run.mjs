/** Runs the suites side by side: `npm test`. */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';

const suites = [['rules'], ['play'], ['layout', 'upright'], ['layout', 'wide']];
const results = await Promise.all(suites.map(async ([suite, ...args]) => {
  const child = spawn(process.execPath, [
    fileURLToPath(new URL(`${suite}.test.mjs`, import.meta.url)), ...args]);
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  const [code] = await once(child, 'exit');
  return { name: [suite, ...args].join(' '), code, out };
}));
for (const { name, out } of results) console.log(`\n=== ${name} ===\n${out.trim()}`);
const failed = results.filter((r) => r.code).map((r) => r.name);
console.log(failed.length ? `\nFAILED: ${failed.join(', ')}` : '\nall suites passed');
process.exit(failed.length ? 1 : 0);
