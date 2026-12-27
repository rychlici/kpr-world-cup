import { expect, test } from '@playwright/test';
import { odehrajKolo, potvrdDialog, snimek, zalozSoutez, zapisVse } from './pomoc';

test('shoda v nasazení do rozstřelů: rozstřel ze shody jde zapsat po uzavření kvalifikace', async ({ page }) => {
  test.setTimeout(120000);
  await zalozSoutez(page, { nazev: 'Shoda nasazení', lidi: 107 });

  // Kvalifikace: vítězové 1. a 2. rozjížďky mají stejné procento.
  await page.getByTestId('pripravit-kolo').click();
  const kontrola = page.getByTestId('kontrola-figurin');
  await kontrola.click();
  const karty = page.locator('.rozjizdka');
  await expect(karty).toHaveCount(4);
  for (let i = 0; i < 4; i++) {
    await zapisVse(page, karty.nth(i), [1, 2, 3, 4, 5, 6].map((f) => [f, f === 1 && i < 2 ? 95 : 90 - i * 6 - f]));
  }
  // Shoda o rozdělení se ukáže hned po poslední rozjížďce a uzavření kola nebrání.
  await expect(page.getByTestId('shoda')).toHaveAttribute('data-kontext', 'nasazeni');
  await page.getByTestId('uzavrit-kolo').click();
  await potvrdDialog(page);
  await expect(page.getByTestId('uzavrit-kolo')).toBeHidden();

  // Boje o postup.
  await odehrajKolo(page);

  // Rozstřely: nejdřív nasazení, shodu lektor nerozhodne, založí rozstřel.
  const dalsi = page.getByRole('button', { name: /^Na další kolo/ });
  if (await dalsi.isVisible()) await dalsi.click();
  const shoda = page.getByTestId('shoda');
  await expect(shoda).toBeVisible();
  await shoda.getByTestId('zalozit-rozstrel').click();
  await potvrdDialog(page);
  const rozstrel = shoda.locator('.rozjizdka');
  await expect(rozstrel).toHaveCount(1);
  // V CPR Game rozhoduje zadané pořadí, i když jsou procenta stejná.
  await zapisVse(page, rozstrel, [[1, 80], [2, 80]]);
  await shoda.getByTestId('potvrdit-rozstrel').click();
  await expect(page.getByTestId('shoda')).toHaveCount(0);
  await expect(page.getByTestId('pripravit-kolo')).toBeVisible();
});

test('kvalifikace: shoda o postup se řeší hned pod rozjížďkou, návrh podle hloubky z téhle rozjížďky', async ({ page }) => {
  await zalozSoutez(page, { nazev: 'Shoda postup', lidi: 107 });
  await page.getByTestId('pripravit-kolo').click();
  await page.getByTestId('kontrola-figurin').click();
  const karta = page.locator('.rozjizdka').first();
  await karta.getByTestId('vyvolat').click();
  // 4. a 5. místo: jen jeden z nich postupuje přímo.
  await zapisVse(page, karta, [[1, 95], [2, 90], [3, 85], [4, 80], [5, 80], [6, 60]]);
  const shoda = page.locator('.rozjizdka-obal').first().getByTestId('shoda');
  await expect(shoda).toBeVisible();
  await expect(shoda.locator('.shoda-hlava')).toBeInViewport();
  await expect(shoda.getByTestId('losovat-shodu')).toHaveCount(0);
  await expect(shoda.getByTestId('napoveda')).toContainText('Chybí hloubka');
  await shoda.locator('[data-testid^="doplnit-hloubka-"]').nth(0).fill('70');
  await shoda.locator('[data-testid^="doplnit-hloubka-"]').nth(1).fill('75');
  await shoda.getByTestId('ulozit-doplneni').click();
  await expect(shoda.getByTestId('napoveda')).toContainText('hloubka: 75 % proti 70 %');
  await shoda.scrollIntoViewIfNeeded();
  await snimek(page, 'shoda-postup');
  await shoda.getByTestId('potvrdit-navrh').click();
  await expect(page.getByTestId('shoda')).toHaveCount(0);
});

test('rozdělení do rozstřelů: návrh jedním klepnutím, nebo los', async ({ page }) => {
  test.setTimeout(60000);
  await zalozSoutez(page, { nazev: 'Shoda los', lidi: 107 });
  await page.getByTestId('pripravit-kolo').click();
  await page.getByTestId('kontrola-figurin').click();
  const karty = page.locator('.rozjizdka');
  await expect(karty).toHaveCount(4);
  for (let i = 0; i < 4; i++) await zapisVse(page, karty.nth(i), [1, 2, 3, 4, 5, 6].map((f) => [f, f === 1 && i < 2 ? 95 : 90 - i * 6 - f]));
  const shoda = page.getByTestId('shoda');
  // Bez hloubky a se stejným místem aplikace nic nevymýšlí.
  await expect(shoda.getByTestId('potvrdit-navrh')).toHaveCount(0);
  await shoda.scrollIntoViewIfNeeded();
  await snimek(page, 'shoda-rozdeleni');
  await shoda.getByTestId('losovat-shodu').click();
  await potvrdDialog(page);
  await expect(page.getByTestId('shoda')).toHaveCount(0);
  await expect(page.getByTestId('uzavrit-kolo')).toBeEnabled();
});
