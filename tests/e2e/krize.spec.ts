import { expect, type Page } from '@playwright/test';
import { test } from '@playwright/test';
import { odehrajKolo, potvrdDialog, zalozSoutez, zapis } from './pomoc';

/** Připraví aktuální kolo (bez zápisu výsledků). */
async function pripravKolo(p: Page) {
  const dalsi = p.getByRole('button', { name: /^Na další kolo/ });
  if (await dalsi.isVisible()) {
    await dalsi.click();
    await expect(dalsi).toBeHidden();
  }
  await p.getByTestId('pripravit-kolo').click();
  await expect(p.locator('.rozjizdka').first()).toBeVisible();
  const kontrola = p.getByTestId('kontrola-figurin');
  if (await kontrola.isVisible()) await kontrola.click();
}

/** Potvrdí dialog s povinným důvodem. */
async function potvrdSDuvodem(p: Page, duvod: string) {
  const d = p.locator('.dialog');
  await expect(d).toBeVisible();
  await d.locator('input, textarea').first().fill(duvod);
  await d.locator('.tlacitka button').last().click();
  await expect(d).toBeHidden();
}

test('Slatina: odstoupení v malém finále, zapomenutá figurína, uzavření pořadatelem, zrušení přípravy finále', async ({ page }) => {
  test.setTimeout(120000);
  await zalozSoutez(page, { nazev: 'Krize Slatina', lidi: 24, cas: 180 });
  await expect(page.getByRole('tablist').getByRole('button')).toHaveCount(3);

  // Kvalifikace normálně.
  await odehrajKolo(page);

  // Malé finále: 5 týmů NENASTOUPIL, tým na figuríně 5 zůstane bez zásahu.
  await pripravKolo(page);
  const karta = page.locator('.rozjizdka').first();
  const vyvolat = karta.getByTestId('vyvolat');
  if (await vyvolat.isVisible()) await vyvolat.click();
  for (const f of [1, 2, 3, 4, 6]) {
    await karta.getByTestId(`figurina-${f}`).click();
    await page.getByTestId('zapis').getByTestId('nenastoupil').click();
    await potvrdSDuvodem(page, 'kontumace');
    await expect(karta.getByTestId(`figurina-${f}`).locator('.stav')).toHaveClass(/nenastoupil/);
  }
  // Žádná opravná rozjížďka nevznikla.
  await expect(page.locator('.rozjizdka')).toHaveCount(1);

  // Uzavření jmenovitě ukáže, že chybí figurína 5.
  const seznam = page.getByTestId('chybi-seznam');
  await expect(seznam).toBeVisible();
  await expect(seznam.locator('li')).toHaveCount(1);
  await expect(seznam).toContainText('5');
  await page.getByTestId('uzavrit-poradatel').click();
  await potvrdSDuvodem(page, 'Týmy nechtějí hrát o nižší místa');
  await expect(page.getByTestId('uzavrit-kolo')).toBeHidden();

  // Finále: připravit, zrušit přípravu, připravit znovu a dohrát.
  await pripravKolo(page);
  await page.getByTestId('zrusit-pripravu').click();
  await potvrdDialog(page);
  await expect(page.getByTestId('pripravit-kolo')).toBeVisible();
  await odehrajKolo(page);
  await expect(page.getByText('Soutěž je dokončená.')).toBeVisible();
});

test('NENASTOUPIL jde vrátit a tým pak výsledek zapíše', async ({ page }) => {
  test.setTimeout(60000);
  await zalozSoutez(page, { nazev: 'Krize návrat', lidi: 24 });
  await page.getByTestId('pripravit-kolo').click();
  const kontrola = page.getByTestId('kontrola-figurin');
  if (await kontrola.isVisible()) await kontrola.click();
  const karta = page.locator('.rozjizdka').first();
  await karta.getByTestId('figurina-2').click();
  await page.getByTestId('zapis').getByTestId('nenastoupil').click();
  await potvrdSDuvodem(page, 'nedostavil se');
  await karta.getByTestId('figurina-2').click();
  await expect(page.getByTestId('zapis-nenastoupil')).toBeVisible();
  await page.getByTestId('vratit-nenastoupil').click();
  if (await page.locator('.dialog').isVisible()) await potvrdDialog(page);
  await zapis(page, karta, 2, 77);
});
