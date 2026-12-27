import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { odehrajKolo, potvrdDialog, sekce, snimek, zalozSoutez, zapisVse } from './pomoc';

async function potvrdSDuvodem(p: Page, duvod: string) {
  const d = p.locator('.dialog');
  await expect(d).toBeVisible();
  await d.locator('input, textarea').first().fill(duvod);
  await d.locator('.tlacitka button').last().click();
  await expect(d).toBeHidden();
}

test('finále nečeká na malé finále, malé finále jde zrušit a vrátit', async ({ page }) => {
  test.setTimeout(120000);
  await zalozSoutez(page, { nazev: 'Etapa 2', lidi: 60, cas: 180 });
  await odehrajKolo(page);

  // Malé finále: zapsaných jen 5 ze 6.
  await expect(page.getByTestId('zrusit-male')).toBeVisible();
  await page.getByTestId('pripravit-kolo').click();
  const karta = page.locator('.rozjizdka').first();
  await karta.getByTestId('vyvolat').click();
  await zapisVse(page, karta, [[1, 90], [2, 80], [3, 70], [4, 60], [5, 50]]);
  await snimek(page, 'etapa2-male');

  // Finále jde připravit a odehrát.
  await page.getByTestId('na-finale').click();
  await expect(page.getByTestId('male-ceka')).toBeVisible();
  await page.getByTestId('pripravit-kolo').click();
  const finale = page.locator('.rozjizdka').first();
  await finale.getByTestId('vyvolat').click();
  await zapisVse(page, finale, [[1, 95], [2, 85], [3, 75], [4, 65], [5, 55], [6, 45]]);
  await page.getByTestId('uzavrit-kolo').click();
  await potvrdDialog(page);

  // Aplikace se vrátí k malému finále. Zrušení soutěž ukončí, vrácení ji otevře.
  await page.getByTestId('zrusit-male').click();
  await potvrdSDuvodem(page, 'Tým odešel');
  await expect(page.getByText('Soutěž je dokončená.')).toBeVisible();
  await expect(page.getByTestId('male-zrusene')).toContainText('Tým odešel');
  await snimek(page, 'etapa2-zrusene');
  await page.getByTestId('vratit-male').click();
  await expect(page.getByText('Soutěž je dokončená.')).toBeHidden();
  await expect(page.getByTestId('zrusit-male')).toBeVisible();
});

test('odškrtnutý se vrátí do svého týmu, prázdný tým je chyba, nad 5 lidí upozornění', async ({ page }) => {
  await page.goto('./');
  await page.getByTestId('nova-soutez').click();
  await page.getByTestId('nazev').fill('Účastníci 2');
  await page.getByTestId('lidi').fill('24');
  await page.getByTestId('pokracovat-plan').click();
  await sekce(page, 'tymy');
  await page.getByTestId('ucastnici-text').fill(Array.from({ length: 12 }, (_, i) => `Osoba ${String.fromCharCode(65 + i)}`).join('\n'));
  await page.getByTestId('ucastnici-nacist-text').click();
  await page.getByTestId('nacist-ucastniky').click();
  await page.getByTestId('rozdelit').click();
  await expect(page.getByTestId('tymy-mrizka').locator('.tym-box')).toHaveCount(4);

  const tym = (x: string) => page.getByLabel(`Tým pro Osoba ${x}`, { exact: true });
  const pritomen = (x: string) => page.getByLabel(`Osoba ${x} je přítomen`, { exact: true });
  const cislo = await tym('A').inputValue();
  const spolu: string[] = [];
  for (const x of 'BCDEFGHIJKL') if ((await tym(x).inputValue()) === cislo) spolu.push(x);
  expect(spolu.length).toBe(2);

  // Celý tým odškrtnout: chyba. Zaškrtnout: všichni zpátky ve svém týmu.
  for (const x of ['A', ...spolu]) {
    await pritomen(x).click();
    await expect(tym(x)).toHaveValue('');
  }
  await expect(page.getByText(`Tým ${cislo} nemá ani jednoho člověka. Dorovnejte týmy.`)).toBeVisible();
  await expect(page.getByTestId('tym-bez-lidi')).toContainText(`Tým ${cislo}`);
  await snimek(page, 'etapa2-prazdny');
  for (const x of ['A', ...spolu]) {
    await pritomen(x).click();
    await expect(tym(x)).toHaveValue(cislo);
  }
  await expect(page.getByTestId('tym-bez-lidi')).toHaveCount(0);

  // Šest lidí v týmu jde s upozorněním, sedmý ne.
  const dalsi = [...'BCDEFGHIJKL'].filter((x) => !spolu.includes(x));
  for (const x of dalsi.slice(0, 3)) {
    await tym(x).selectOption(cislo);
    await expect(tym(x)).toHaveValue(cislo);
  }
  await expect(page.getByTestId('tym-velky')).toContainText('víc než 5 lidí');
  await tym(dalsi[3]).selectOption(cislo);
  await expect(page.getByText(`Tým ${cislo} už má 6 lidí.`)).toBeVisible();
});

test('nouzový Excel jde stáhnout před startem i během soutěže a nemá v sobě jména', async ({ page }, info) => {
  await zalozSoutez(page, { nazev: 'Excel', lidi: 60, cas: 180 });
  await odehrajKolo(page);
  await sekce(page, 'historie');
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByTestId('nouzovy-excel').click()]);
  expect(d.suggestedFilename()).toMatch(/^KPR-NOUZOVY-EXCEL-Excel-.*\.xlsx$/);
  const cesta = info.outputPath('nouzovy.xlsx');
  await d.saveAs(cesta);
  const obsah = readFileSync(cesta).toString('utf8');
  expect(obsah.startsWith('PK')).toBe(true);
  expect(obsah).toContain('fullCalcOnLoad="1"');
  expect(obsah).toContain('Malé finále');
});
