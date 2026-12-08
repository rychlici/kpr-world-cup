import { expect, test } from '@playwright/test';
import { potvrdDialog, zalozSoutez } from './pomoc';

test('druhé okno administrace převezme zápis, první se zamkne a jde vzít zpět', async ({ page, context }) => {
  await zalozSoutez(page, { nazev: 'Okna', lidi: 12 });
  await expect(page.getByTestId('horni-pruh')).toBeVisible();

  const druhe = await context.newPage();
  await druhe.goto('./');
  await expect(druhe.getByTestId('admin-zamcena')).toBeVisible();
  await druhe.getByTestId('prevzit-zapis').click();
  await potvrdDialog(druhe);
  await expect(druhe.getByTestId('horni-pruh')).toBeVisible();

  // Původní okno přestane zapisovat.
  await expect(page.getByTestId('zapis-prevzat')).toBeVisible();
  await expect(page.getByTestId('horni-pruh')).toHaveCount(0);

  // A jde vzít zpět.
  await page.getByTestId('prevzit-zapis').click();
  await potvrdDialog(page);
  await expect(page.getByTestId('horni-pruh')).toBeVisible();
  await expect(druhe.getByTestId('zapis-prevzat')).toBeVisible();
});
