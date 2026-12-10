// Galerie obrazovek: každý stav z tests/galerie/stavy.ts vykreslí v plném rozlišení 1920 × 1080 a ověří,
// že nic nepřetéká z plátna ani se neořezává tam, kde se ořezávat nemá.
// Spuštění: GALERIE=<složka> GALERIE_STAVY=<stavy.json> npx playwright test galerie --project=chromium
import { expect, test } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const CIL = process.env.GALERIE ?? '';
const STAVY = process.env.GALERIE_STAVY ?? '';
test.skip(!CIL || !STAVY, 'Galerie jen na vyžádání (GALERIE, GALERIE_STAVY).');

test('galerie obrazovek', async ({ page }) => {
  test.setTimeout(600_000);
  mkdirSync(CIL, { recursive: true });
  const stavy = JSON.parse(readFileSync(STAVY, 'utf8')) as { nazev: string; s: { id: string } }[];
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('obrazovka.html?nahled=1');
  await expect(page.getByTestId('jeviste')).toBeVisible();
  const zprava: Record<string, string[]> = {};
  for (const { nazev, s } of stavy) {
    await page.evaluate(async (soutez) => {
      await new Promise<void>((ok, chyba) => {
        const req = indexedDB.open('kpr-world-cup');
        req.onerror = () => chyba(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction(['souteze', 'meta'], 'readwrite');
          tx.objectStore('souteze').put(soutez);
          tx.objectStore('meta').put({ klic: 'aktivni', hodnota: soutez.id });
          tx.oncomplete = () => {
            db.close();
            ok();
          };
          tx.onerror = () => chyba(tx.error);
        };
      });
    }, s);
    await page.reload();
    await page.waitForTimeout(1400);
    const problemy = await page.evaluate(() => {
      const out: string[] = [];
      const jev = document.querySelector('[data-testid="jeviste"]')!.getBoundingClientRect();
      for (const el of Array.from(document.querySelectorAll<HTMLElement>('.o-rezim *'))) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        const cs = getComputedStyle(el);
        if (cs.position === 'absolute' && el.closest('.o-konfety')) continue;
        if (r.right > jev.right + 1 || r.bottom > jev.bottom + 1 || r.left < jev.left - 1) out.push(`mimo plátno: ${el.className || el.tagName} „${(el.textContent ?? '').slice(0, 40)}“`);
        // Text, který se nemá ořezávat ani zalamovat.
        if (el.matches('.o-pravidla-claim, .o-parametr-hodnota, .o-pravidla-pauza-titul, .o-pravidla-pauza-text, .o-osa-kolo') && el.scrollWidth > el.clientWidth + 1) out.push(`ořezáno: ${el.className} „${el.textContent}“`);
        if (el.matches('.o-pv-jmeno, .o-jmeno') && el.scrollWidth > el.clientWidth + 1) out.push(`zkrácené jméno: „${el.textContent}“`);
      }
      return [...new Set(out)];
    });
    zprava[nazev] = problemy;
    // Stavy „dlouha-“ zkoušejí jména na 40 znaků: zkrácení tečkami je u nich v pořádku, z plátna ale nesmí nic vyjet.
    expect.soft(nazev.startsWith('dlouha-') ? problemy.filter((x) => !x.startsWith('zkrácené jméno')) : problemy, nazev).toEqual([]);
    await page.screenshot({ path: resolve(CIL, `${nazev}.png`) });
  }
  writeFileSync(resolve(CIL, 'zprava.json'), JSON.stringify(zprava, null, 2));
});
