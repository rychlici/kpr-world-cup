import { expect, test } from '@playwright/test';
import { potvrdDialog, sekce, snimek, zalozSoutez } from './pomoc';

test('nová soutěž ze sekce Soutěže a smazání staré', async ({ page }, info) => {
  await zalozSoutez(page, { nazev: 'Starý test', lidi: 12 });
  await sekce(page, 'historie');
  await expect(page.locator('nav [data-sekce="historie"]')).toHaveText(/Soutěže/);
  // Otevřenou soutěž smazat nejde.
  await expect(page.getByTestId('archiv').getByTestId('smazat-soutez')).toHaveCount(0);

  await page.getByTestId('nova-soutez-dalsi').click();
  await page.getByTestId('nazev').fill('Ostrá akce');
  await page.getByTestId('lidi').fill('20');
  await expect(page.getByTestId('nahled-planu')).toBeVisible();
  await page.getByTestId('pokracovat-plan').click();
  await expect(page.getByTestId('horni-pruh')).toBeVisible();

  await sekce(page, 'historie');
  const archiv = page.getByTestId('archiv');
  await expect(archiv).toContainText('Starý test');
  await expect(archiv.getByTestId('smazat-soutez')).toHaveCount(1);
  await snimek(page, `${info.project.name}-souteze`);
  await archiv.getByTestId('smazat-soutez').click();
  await potvrdDialog(page);
  await expect(archiv).not.toContainText('Starý test');
  await expect(archiv).toContainText('Ostrá akce');

  // Po obnovení stránky je stará soutěž pořád pryč.
  await page.reload();
  await sekce(page, 'historie');
  await expect(page.getByTestId('archiv')).not.toContainText('Starý test');
});
