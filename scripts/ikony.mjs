// Vyrenderuje PNG ikony aplikace z public/ikona.svg (spouští se ručně: node scripts/ikony.mjs).
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const koren = fileURLToPath(new URL('..', import.meta.url));
const svg = readFileSync(`${koren}public/ikona.svg`, 'utf8');
const prohlizec = await chromium.launch();
for (const v of [192, 512]) {
  const p = await prohlizec.newPage({ viewport: { width: v, height: v } });
  await p.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg', `<svg width="${v}" height="${v}"`)}</body></html>`);
  await p.screenshot({ path: `${koren}public/ikona-${v}.png`, omitBackground: true });
  await p.close();
}
await prohlizec.close();
console.log('Ikony hotové.');
