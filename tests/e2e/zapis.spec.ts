// Zápis celé rozjížďky v jedné tabulce: pořadí v CPR Game, klávesnice, oddělené a zamčené rozjížďky.
import { expect, test } from '@playwright/test';
import { odehrajKolo, otevriObrazovku, potvrdDialog, SNIMKY, zalozSoutez } from './pomoc';

test('CPR Game: pořadí zadává lektor, procenta jsou nepovinná, vše se zveřejní najednou', async ({ page, context }) => {
  test.setTimeout(120000);
  const obr = await otevriObrazovku(context);
  await zalozSoutez(page, { nazev: 'Zápis', lidi: 107 });
  await odehrajKolo(page);
  const dalsi = page.getByRole('button', { name: /^Na další kolo/ });
  if (await dalsi.isVisible()) await dalsi.click();
  await page.getByTestId('pripravit-kolo').click();

  // Boje o 17. a 18. místo: otevřená je jen jedna rozjížďka, nevyvolaná je zamčená.
  const karty = page.locator('.rozjizdka');
  await expect(karty).toHaveCount(2);
  await expect(page.getByTestId('zapis')).toHaveCount(1);
  await expect(karty.nth(0)).toHaveClass(/otevrena/);
  await expect(karty.nth(0).getByTestId('misto-1')).toBeDisabled();
  await karty.nth(1).getByTestId('vyvolat').click();
  // Otevře se ta, která je na obrazovce.
  await expect(karty.nth(1)).toHaveClass(/otevrena/);
  await expect(karty.nth(0)).toHaveClass(/sbalena/);
  // Do druhé, nevyvolané, jde zapsat až po potvrzení s názvem.
  await karty.nth(0).getByTestId('prepnout-rozjizdku').click();
  await karty.nth(0).getByTestId('zapsat-i-tak').click();
  await expect(page.locator('.dialog')).toContainText('BOJ O 17. MÍSTO');
  await page.locator('.dialog .tlacitka button').first().click();
  await expect(karty.nth(0).getByTestId('misto-1')).toBeDisabled();
  await karty.nth(1).getByTestId('prepnout-rozjizdku').click();

  // Název rozjížďky není schovaný pod horním pruhem.
  const pruh = (await page.locator('.pruh').boundingBox())!;
  await expect.poll(async () => (await karty.nth(1).locator('h3').boundingBox())!.y).toBeGreaterThanOrEqual(pruh.y + pruh.height);

  // Enter skáče po polích. Pořadí a procenta si odporují: jen upozornění.
  const karta = karty.nth(1);
  await expect(karta.getByTestId('misto-1')).toBeFocused();
  for (const x of ['2', '90', '1', '80', '3', '', '3']) {
    await page.keyboard.type(x);
    await page.keyboard.press('Enter');
  }
  await expect(karta.getByTestId('rozpor')).toContainText('Platí zadané pořadí');
  await expect(obr.getByTestId('o-misto-1')).toHaveCount(0);
  if (SNIMKY) await page.screenshot({ path: `${SNIMKY}/zapis-hra.png` });
  // Dvakrát 3. místo nepustí.
  await karta.getByTestId('zverejnit').click();
  await expect(karta.getByTestId('zapis-zprava')).toContainText('Každé místo jen jednou');
  await expect(obr.getByTestId('o-misto-1')).toHaveCount(0);

  // Rozepsané hodnoty přežijí obnovení stránky.
  await page.reload();
  await page.locator('nav [data-sekce="kolo"]').click();
  await expect(karta.getByTestId('celkem-1')).toHaveValue('90');
  // Jeden výsledek chybí: po potvrzení se zveřejní zbytek.
  await karta.getByTestId('misto-4').fill('');
  await karta.getByTestId('misto-4').press('Control+Enter');
  await potvrdDialog(page);
  await expect(obr.getByTestId('o-misto-1')).toHaveText('2.');
  await expect(obr.getByTestId('o-misto-2')).toHaveText('1.');
  await expect(obr.getByTestId('o-misto-3')).toHaveText('3. MÍSTO');
  await expect(obr.getByTestId('o-skore-2')).toHaveText('80 %');
  if (SNIMKY) {
    await obr.waitForTimeout(1000);
    await obr.screenshot({ path: `${SNIMKY}/obr-hra.png` });
  }

  // Doplnění posledního: rozjížďka je hotová a obrazovka ukáže výsledky kola.
  await karta.getByTestId('misto-4').fill('4');
  await karta.getByTestId('misto-4').press('Enter');
  await karta.getByTestId('celkem-4').press('Enter');
  await expect(karta.getByTestId('zverejnit')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(obr.locator('[data-rezim="vysledky"]')).toBeVisible();
  if (SNIMKY) {
    await obr.waitForTimeout(1000);
    await obr.screenshot({ path: `${SNIMKY}/obr-hra-vysledky.png` });
  }

  // Oprava: prohození míst najednou.
  await karta.getByTestId('prepnout-rozjizdku').click();
  await karta.getByTestId('opravit').click();
  await karta.getByTestId('misto-1').fill('1');
  await karta.getByTestId('misto-2').fill('2');
  await karta.getByTestId('ulozit-opravu').click();
  await potvrdDialog(page);
  await expect(karta.getByTestId('souhrn').or(karta.getByTestId('zapis'))).toContainText('1.');
  await expect(karta.getByTestId('zapis-zprava')).toHaveCount(0);
  await expect(karta.getByTestId('ulozit-opravu')).toHaveCount(0);
});
