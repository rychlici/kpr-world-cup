import { expect, type BrowserContext, type Locator, type Page } from '@playwright/test';

export const SNIMKY = process.env.SNIMKY ?? '';

export async function snimek(p: Page, nazev: string) {
  if (!SNIMKY) return;
  await p.waitForTimeout(1200);
  await p.screenshot({ path: `${SNIMKY}/${nazev}.png` });
}

/** Potvrdí otevřený dialog lektora. */
export async function potvrdDialog(p: Page) {
  const d = p.locator('.dialog');
  await expect(d).toBeVisible();
  await d.locator('.tlacitka button').last().click();
  await expect(d).toBeHidden();
}

export async function otevriObrazovku(ctx: BrowserContext): Promise<Page> {
  const o = await ctx.newPage();
  await o.setViewportSize({ width: 1280, height: 720 });
  await o.goto('obrazovka.html');
  return o;
}

/** Založí soutěž průvodcem a potvrdí plán. Vrátí se v sekci Kolo. */
export async function zalozSoutez(p: Page, v: { nazev: string; lidi: number; jednotlivci?: boolean; cas?: number }) {
  await p.goto('./');
  await p.getByTestId('nova-soutez').click();
  await p.getByTestId('nazev').fill(v.nazev);
  await p.getByTestId('lidi').fill(String(v.lidi));
  if (v.jednotlivci) await p.getByRole('button', { name: 'Jednotlivci', exact: true }).click();
  if (v.cas) await p.getByTestId('cas').fill(String(v.cas));
  await expect(p.getByTestId('nahled-planu')).toBeVisible();
  await p.getByTestId('pokracovat-plan').click();
  await p.getByTestId('potvrdit-plan').click();
  await potvrdDialog(p);
  await p.getByTestId('zahajit-kolo').click();
  await expect(p.getByTestId('zahajit-kolo')).toBeHidden();
}

export async function sekce(p: Page, id: string) {
  await p.locator(`nav [data-sekce="${id}"]`).click();
}

let skore = 99;
export const resetSkore = () => {
  skore = 99;
};
export const dalsiSkore = () => {
  skore -= 1;
  if (skore < 20) skore = 98;
  return skore;
};

/** Zapíše a zveřejní výsledek vybrané figuríny. */
export async function zapis(p: Page, karta: Locator, figurina: number, celkem: number) {
  await karta.getByTestId(`figurina-${figurina}`).click();
  const z = p.getByTestId('zapis');
  await expect(z).toBeVisible();
  await z.getByTestId('pole-celkem').fill(String(celkem));
  await z.getByTestId('zverejnit').click();
  await expect(karta.getByTestId(`figurina-${figurina}`).locator('.stav')).toHaveClass(/zverejneno/);
}

/** Odehraje aktuální kolo v administraci: příprava, los, vyvolání, zápis všech výsledků, uzavření. */
export async function odehrajKolo(p: Page, poRozjizdce?: (karta: Locator) => Promise<void>) {
  const dalsi = p.getByRole('button', { name: /^Na další kolo/ });
  if (await dalsi.isVisible()) {
    await dalsi.click();
    await expect(dalsi).toBeHidden();
  }
  const pripravit = p.getByTestId('pripravit-kolo');
  const losovat = p.getByTestId('losovat');
  await expect(pripravit.or(losovat).or(p.locator('.rozjizdka').first())).toBeVisible();
  if (await losovat.isVisible()) {
    await losovat.click();
    await p.getByTestId('uzamknout-los').click();
    if (await p.locator('.dialog').isVisible()) await potvrdDialog(p);
  } else if (await pripravit.isVisible()) {
    await pripravit.click();
  }
  const kontrola = p.getByTestId('kontrola-figurin');
  await expect(p.locator('.rozjizdka').first()).toBeVisible();
  if (await kontrola.isVisible()) await kontrola.click();

  const karty = p.locator('.rozjizdka');
  const n = await karty.count();
  for (let i = 0; i < n; i++) {
    const karta = karty.nth(i);
    const vyvolat = karta.getByTestId('vyvolat');
    if (await vyvolat.isVisible()) await vyvolat.click();
    const figuriny = karta.locator('[data-testid^="figurina-"]');
    const cisla: number[] = [];
    for (let j = 0; j < (await figuriny.count()); j++) {
      const id = await figuriny.nth(j).getAttribute('data-testid');
      const stav = await figuriny.nth(j).locator('.stav').getAttribute('class');
      if (id && stav && !stav.includes('zverejneno') && !stav.includes('neplatny')) cisla.push(Number(id.split('-')[1]));
    }
    for (const c of cisla) await zapis(p, karta, c, dalsiSkore());
    if (poRozjizdce) await poRozjizdce(karta);
  }
  await expect(p.getByTestId('uzavrit-kolo')).toBeEnabled();
  await p.getByTestId('uzavrit-kolo').click();
  await potvrdDialog(p);
  await expect(p.getByTestId('uzavrit-kolo')).toBeHidden();
}
