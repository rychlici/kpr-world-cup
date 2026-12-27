import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { odehrajKolo, otevriKartu, sekce, snimek, zalozSoutez } from './pomoc';

test('odhad masáže v plánu, průměr v pořadí, listině a exportu', async ({ page, context }, info) => {
  test.setTimeout(120000);
  await zalozSoutez(page, { nazev: 'Etapa 3', lidi: 60, cas: 180 });
  await sekce(page, 'plan');
  await expect(page.getByTestId('odhad-masaze')).toContainText('Masáž na člověka: asi');
  await page.getByTestId('odhad-masaze').scrollIntoViewIfNeeded();
  await snimek(page, 'etapa3-plan');
  await sekce(page, 'kolo');
  await odehrajKolo(page);
  await sekce(page, 'poradi');
  await expect(page.getByTestId('konecne-poradi')).toContainText(/\d+,0 % \(1×\)/);
  await snimek(page, 'etapa3-poradi');

  await sekce(page, 'historie');
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByTestId('csv-poradi').click()]);
  const cesta = info.outputPath('poradi.csv');
  await d.saveAs(cesta);
  expect(readFileSync(cesta, 'utf8')).toContain('Průměr všech pokusů');
  const [tisk] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Tisková výsledková listina' }).click()]);
  await expect(tisk.locator('.listina table').first()).toContainText('Průměr všech pokusů');
  await snimek(tisk, 'etapa3-listina');
});

test('opravné rozjížďce jde před vyvoláním zkrátit čas a pokyn k QCPR to ukáže', async ({ page }) => {
  await zalozSoutez(page, { nazev: 'Opravná', lidi: 60, cas: 180 });
  await page.getByTestId('pripravit-kolo').click();
  await page.getByTestId('kontrola-figurin').click();
  const karty = page.locator('.rozjizdka');
  await karty.nth(0).getByTestId('vyvolat').click();
  await karty.nth(1).getByTestId('vyvolat').click();
  await otevriKartu(karty.nth(0));
  await karty.nth(0).getByTestId('moznosti-1').click();
  await karty.nth(0).getByRole('button', { name: 'Neplatný pokus' }).click();
  const d = page.locator('.dialog');
  await d.locator('input, textarea').first().fill('výpadek');
  await d.locator('.tlacitka button').last().click();
  await expect(karty).toHaveCount(3);
  await otevriKartu(karty.nth(2));
  await page.getByTestId('delka-opravne').selectOption('2');
  await expect(page.getByTestId('qcpr-pokyn')).toContainText('2 MIN');
  await expect(karty.nth(2)).toContainText('Trénink · 2 min');
  await snimek(page, 'etapa3-opravna');
  await karty.nth(2).getByTestId('vyvolat').click();
  await expect(page.getByTestId('delka-opravne')).toHaveCount(0);
});
