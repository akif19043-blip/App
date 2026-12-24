/**
 * Shared by everything that drives the real page: a static server, headless
 * Chromium, and a list of whatever went wrong on the page.
 */

import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

// require() rather than import, so a globally installed Playwright is found too.
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png',
  '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
};

export async function openGame({ width = 390, height = 844 } = {}) {
  const server = createServer((req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
    const file = join(ROOT, path === '/' ? 'index.html' : path);
    if (!file.startsWith(ROOT) || !existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' });
    createReadStream(file).pipe(res);
  });
  await new Promise((done) => { server.listen(0, '127.0.0.1', done); });

  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--disable-dev-shm-usage'],
  });
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push('CONSOLE ' + m.text()); });
  page.on('pageerror', (e) => problems.push('PAGEERROR ' + e.message));
  const url = `http://127.0.0.1:${server.address().port}/index.html`;
  await page.goto(url);
  await page.waitForSelector('#home-buttons:not([hidden])');
  return {
    page, context, problems, url, server,
    close: async () => { await browser.close(); server.close(); },
  };
}

export function checker() {
  let failures = 0;
  const check = (name, ok, extra = '') => {
    if (!ok) failures += 1;
    console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (extra ? '  ' + extra : ''));
  };
  check.finish = (suite) => {
    console.log(failures ? `\n${suite}: ${failures} check(s) failed` : `\n${suite}: all passed`);
    process.exit(failures ? 1 : 0);
  };
  return check;
}
