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

/** Otevře kartu rozjížďky, když je sbalená. */
export async function otevriKartu(karta: Locator) {
  const hlava = karta.getByTestId('prepnout-rozjizdku');
  if ((await hlava.count()) > 0 && (await hlava.getAttribute('aria-expanded')) === 'false') await hlava.click();
  await expect(karta.getByTestId('zapis')).toBeVisible();
}

/** Zapíše výsledky figurín a zveřejní je najednou. V CPR Game je pořadí podle procent (první = nejvyšší). */
export async function zapisVse(p: Page, karta: Locator, vysledky: [figurina: number, celkem: number][], prvniMisto = 1) {
  await otevriKartu(karta);
  // Nevyvolaná rozjížďka je zamčená. Překreslení po vyvolání chvilku trvá, proto opakovaně.
  const iTak = karta.getByTestId('zapsat-i-tak');
  let pokus = 0;
  await expect(async () => {
    if (await karta.getByTestId(`celkem-${vysledky[0][0]}`).isEnabled({ timeout: 500 })) return;
    if (pokus++ > 1 && (await iTak.isVisible())) {
      await iTak.click({ timeout: 500 });
      await potvrdDialog(p);
    }
    throw new Error('Zápis je zatím zamčený.');
  }).toPass({ intervals: [150], timeout: 10_000 });
  const poradi = [...vysledky].sort((a, b) => b[1] - a[1]);
  for (const [f, celkem] of vysledky) {
    const misto = karta.getByTestId(`misto-${f}`);
    if ((await misto.count()) > 0) await misto.fill(String(poradi.findIndex((x) => x[0] === f) + prvniMisto));
    await karta.getByTestId(`celkem-${f}`).fill(String(celkem));
  }
  const otevrenych = await karta.locator('[data-testid^="celkem-"]').count();
  await karta.getByTestId('zverejnit').click();
  // Část výsledků chybí: potvrdit zveřejnění zbytku.
  if (otevrenych > vysledky.length) await potvrdDialog(p);
  if (otevrenych > vysledky.length) for (const [f] of vysledky) await expect(karta.getByTestId(`figurina-${f}`).locator('.stav')).toHaveClass(/zverejneno/);
  else await expect(karta.getByTestId('zverejnit')).toHaveCount(0);
}

export const zapis = (p: Page, karta: Locator, figurina: number, celkem: number) => zapisVse(p, karta, [[figurina, celkem]], figurina);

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
    if ((await karta.locator('.rozjizdka-hlava .stav').getAttribute('class'))?.includes('DOKONCENO')) continue;
    await otevriKartu(karta);
    const pole = karta.locator('[data-testid^="celkem-"]');
    const vysledky: [number, number][] = [];
    for (let j = 0; j < (await pole.count()); j++) vysledky.push([Number((await pole.nth(j).getAttribute('data-testid'))!.split('-')[1]), dalsiSkore()]);
    const hotovych = await karta.locator('.zapis-tab .stav.zverejneno').count();
    if (vysledky.length > 0) await zapisVse(p, karta, vysledky, hotovych + 1);
    if (poRozjizdce) await poRozjizdce(karta);
  }
  await expect(p.getByTestId('uzavrit-kolo')).toBeEnabled();
  await p.getByTestId('uzavrit-kolo').click();
  await potvrdDialog(p);
  await expect(p.getByTestId('uzavrit-kolo')).toBeHidden();
}
