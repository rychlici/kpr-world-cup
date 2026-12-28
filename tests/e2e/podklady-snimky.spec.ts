// Snímky obrazovky a administrace do provozních pravidel pro lektory (npm run podklady:snimky).
// Projde ukázkovou soutěž pro 107 lidí a uloží snímky do podklady/snimky. Bez proměnné SNIMKY_PODKLADY se přeskočí.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { odehrajKolo, potvrdDialog, sekce, zalozSoutez, zapis, zapisVse } from './pomoc';

const CIL = process.env.SNIMKY_PODKLADY ?? '';
test.skip(!CIL, 'Snímky do podkladů jen na vyžádání (SNIMKY_PODKLADY).');
test.use({ deviceScaleFactor: 2 }); // ostré v tisku

const cesta = (nazev: string, typ = 'png') => resolve(CIL, `${nazev}.${typ}`);

async function obrazovka(o: Page, nazev: string) {
  await o.waitForTimeout(1300); // doběhnou animace
  await o.screenshot({ path: cesta(nazev, 'jpg'), type: 'jpeg', quality: 86 });
}

/** Snímek části administrace od horního po spodní prvek. */
async function vyrez(p: Page, nazev: string, od: Locator, po: Locator = od) {
  await od.scrollIntoViewIfNeeded();
  await p.waitForTimeout(300);
  const a = (await od.boundingBox())!;
  const b = (await po.boundingBox())!;
  const x = Math.min(a.x, b.x) - 6;
  const y = a.y - 6;
  await p.screenshot({ path: cesta(nazev), clip: { x: Math.max(0, x), y: Math.max(0, y), width: Math.max(a.x + a.width, b.x + b.width) - x + 6, height: b.y + b.height - y + 6 } });
}

test('snímky do provozních pravidel', async ({ page, context }) => {
  test.setTimeout(600_000);
  mkdirSync(CIL, { recursive: true });
  await page.setViewportSize({ width: 1100, height: 1000 });
  const obr = await context.newPage();
  await obr.setViewportSize({ width: 1600, height: 900 });
  await obr.goto('obrazovka.html');

  await zalozSoutez(page, { nazev: 'Ukázka', lidi: 107 });

  // Kvalifikace: vítězové 1. a 2. rozjížďky mají stejné procento (shoda při nasazení).
  await page.getByTestId('pripravit-kolo').click();
  await page.getByTestId('kontrola-figurin').click();
  const karty = page.locator('.rozjizdka');
  await expect(karty).toHaveCount(4);
  await karty.nth(0).getByTestId('vyvolat').click();
  await zapis(page, karty.nth(0), 1, 95);
  await zapis(page, karty.nth(0), 2, 88);
  await expect(obr.getByTestId('o-probiha')).toBeVisible();
  await obrazovka(obr, 'obr-rozjizdka');
  await vyrez(page, 'admin-qcpr', page.getByTestId('qcpr-pokyn'));
  await page.waitForTimeout(3800); // zmizí oznámení o zveřejnění
  await vyrez(page, 'admin-rozjizdka', karty.nth(0));
  for (let i = 0; i < 4; i++) {
    if (i > 0) await karty.nth(i).getByTestId('vyvolat').click();
    const figuriny = i === 0 ? [3, 4, 5, 6] : [1, 2, 3, 4, 5, 6];
    await zapisVse(page, karty.nth(i), figuriny.map((f) => [f, f === 1 && i < 2 ? 95 : 90 - i * 6 - f]));
  }
  await page.getByTestId('uzavrit-kolo').click();
  await potvrdDialog(page);
  // Mezi koly se střídá pavouk a rozdělení: obě obrazovky do podkladů.
  // Počkej na přechod rozdělení → pavouk, ať snímek nechytí konec 15s okna.
  await expect(obr.locator('[data-rezim="postupujici"]')).toBeVisible({ timeout: 35_000 });
  await expect(obr.locator('[data-rezim="pavouk"]')).toBeVisible({ timeout: 20_000 });
  await obrazovka(obr, 'obr-pavouk');
  await expect(obr.locator('[data-rezim="postupujici"]')).toBeVisible({ timeout: 20_000 });
  await obrazovka(obr, 'obr-postup');

  // Boje o postup: rozjížďka se 4 týmy, pokyn k nepoužitým figurínám.
  const dalsi = page.getByRole('button', { name: /^Na další kolo/ });
  if (await dalsi.isVisible()) await dalsi.click();
  await page.getByTestId('pripravit-kolo').click();
  await expect(karty.first().getByTestId('pokyn-figuriny')).toBeVisible();
  await karty.first().getByTestId('vyvolat').click();
  for (const [f, misto] of [[1, 2], [2, 1], [3, 4], [4, 3]]) await karty.first().getByTestId(`misto-${f}`).fill(String(misto));
  await page.waitForTimeout(3800); // zmizí oznámení o vyvolání
  await vyrez(page, 'admin-figuriny', karty.first());
  await odehrajKolo(page);

  // Shoda při nasazení do rozstřelů a rozstřel ze shody.
  if (await dalsi.isVisible()) await dalsi.click();
  const shoda = page.getByTestId('shoda');
  await expect(shoda).toBeVisible();
  // Doplněná hloubka: karta ukáže návrh pořadí.
  await shoda.getByTestId('doplnit-hloubka-1').fill('88');
  await shoda.getByTestId('doplnit-hloubka-7').fill('81');
  await shoda.getByTestId('ulozit-doplneni').click();
  await expect(shoda.getByTestId('potvrdit-navrh')).toBeVisible();
  await page.waitForTimeout(3800);
  await vyrez(page, 'admin-shoda', shoda);
  await shoda.getByTestId('zalozit-rozstrel').click();
  await potvrdDialog(page);
  const rozstrel = shoda.locator('.rozjizdka');
  await zapisVse(page, rozstrel, [[1, 84], [2, 79]]);
  await shoda.getByTestId('potvrdit-rozstrel').click();
  await expect(obr.getByTestId('o-vysledek-rozstrelu')).toBeVisible();
  await obrazovka(obr, 'obr-rozstrel');

  // Zbytek soutěže.
  for (let i = 0; i < 5; i++) {
    if (await page.getByText('Soutěž je dokončená').isVisible()) break;
    await odehrajKolo(page);
  }
  await expect(page.getByText('Soutěž je dokončená')).toBeVisible();

  // Vyhlášení.
  await sekce(page, 'obrazovka');
  const dalsiKlik = page.getByTestId('odhalit');
  await dalsiKlik.click();
  await expect(obr.getByTestId('o-zbytek')).toBeVisible();
  await obr.waitForTimeout(2500); // dojedou řádky karty
  await obrazovka(obr, 'obr-zbytek');
  for (let i = 0; i < 3; i++) await dalsiKlik.click();
  await expect(obr.getByText('NA STUPNÍCH VÍTĚZŮ')).toHaveCount(3);
  await obrazovka(obr, 'obr-tabulka');
  await page.waitForTimeout(3800); // zmizí oznámení o uzavření kola
  await vyrez(page, 'admin-vyhlaseni', page.getByTestId('napoveda-vyhlaseni').locator('xpath=..'));
  for (let i = 0; i < 4; i++) await dalsiKlik.click();
  await expect(obr.getByTestId('o-zaver')).toBeVisible();
  await obr.waitForTimeout(1200);
  await obrazovka(obr, 'obr-stupne');
});
