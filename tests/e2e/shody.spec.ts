import { expect, test } from '@playwright/test';
import { odehrajKolo, potvrdDialog, zalozSoutez, zapis } from './pomoc';

test('shoda v nasazení do rozstřelů: rozstřel ze shody jde zapsat po uzavření kvalifikace', async ({ page }) => {
  test.setTimeout(120000);
  await zalozSoutez(page, { nazev: 'Shoda nasazení', lidi: 107 });

  // Kvalifikace: vítězové 1. a 2. rozjížďky mají stejné procento.
  await page.getByTestId('pripravit-kolo').click();
  const kontrola = page.getByTestId('kontrola-figurin');
  if (await kontrola.isVisible()) await kontrola.click();
  const karty = page.locator('.rozjizdka');
  await expect(karty).toHaveCount(4);
  for (let i = 0; i < 4; i++) {
    for (let f = 1; f <= 6; f++) {
      await zapis(page, karty.nth(i), f, f === 1 && i < 2 ? 95 : 90 - i * 6 - f);
    }
  }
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
  // První rozstřel skončí znovu shodou: lektor může založit další rozstřel.
  await zapis(page, rozstrel, 1, 80);
  await zapis(page, rozstrel, 2, 80);
  await shoda.getByTestId('potvrdit-rozstrel').click();
  await expect(shoda.getByTestId('zalozit-rozstrel')).toBeVisible();
  await expect(shoda.getByTestId('ulozit-rozhodnuti')).toBeVisible();
  await shoda.getByTestId('zalozit-rozstrel').click();
  await potvrdDialog(page);
  const druhy = shoda.locator('.rozjizdka');
  await expect(druhy).toHaveCount(1);
  await zapis(page, druhy, 1, 80);
  await zapis(page, druhy, 2, 70);
  await shoda.getByTestId('potvrdit-rozstrel').click();
  await expect(page.getByTestId('shoda')).toHaveCount(0);
  await expect(page.getByTestId('pripravit-kolo')).toBeVisible();
});
