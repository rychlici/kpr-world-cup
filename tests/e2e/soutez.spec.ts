import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { odehrajKolo, otevriObrazovku, potvrdDialog, resetSkore, sekce, snimek, zalozSoutez, zapis } from './pomoc';

test('celá soutěž ve dvou oknech: zápis je na obrazovce do 1 s, vyhlášení, export', async ({ page, context }, info) => {
  const obr = await otevriObrazovku(context);
  await expect(obr.getByText('ČEKÁME NA SOUTĚŽ')).toBeVisible();

  await zalozSoutez(page, { nazev: 'Test E2E', lidi: 8, jednotlivci: true, cas: 60 });
  await expect(obr.locator('[data-rezim="uvod"]')).toBeVisible();
  await snimek(obr, `${info.project.name}-1-uvod`);

  // První kolo: příprava, kontrola figurín, vyvolání a zápis.
  await page.getByTestId('pripravit-kolo').click();
  await page.getByTestId('kontrola-figurin').click();
  const prvni = page.locator('.rozjizdka').first();
  await prvni.getByTestId('vyvolat').click();
  await expect(obr.locator('[data-rezim="rozjizdka"]')).toBeVisible();
  // Přejmenovaný soutěžící: na obrazovce i v administraci číslo i jméno.
  await sekce(page, 'tymy');
  await page.getByTestId('nazev-tymu-1').fill('Jana');
  await page.getByTestId('nazev-tymu-1').blur();
  await sekce(page, 'kolo');
  await expect(obr.getByTestId('o-figurina-1')).toContainText('1. Jana');
  await expect(prvni.getByTestId('figurina-1')).toContainText('1. Jana');
  // Start a čas jen v QCPR: v aplikaci žádné tlačítko Start, obrazovka ukáže jen PROBÍHÁ.
  await expect(prvni.getByTestId('start')).toHaveCount(0);
  await expect(obr.getByTestId('o-probiha')).toContainText('ČAS MĚŘÍ QCPR');
  await snimek(obr, `${info.project.name}-2-rozjizdka`);

  const t0 = Date.now();
  await zapis(page, prvni, 1, 91);
  await expect(obr.getByTestId('o-skore-1')).toHaveText('91 %', { timeout: 1000 });
  expect(Date.now() - t0).toBeLessThan(3000);
  await snimek(page, `${info.project.name}-admin-kolo`);

  // Zbytek kola a další kola.
  await odehrajKolo(page);
  await expect(obr.locator('[data-rezim="postupujici"], [data-rezim="pavouk"], [data-rezim="pavoukMale"], [data-rezim="vysledky"], [data-rezim="cekame"]')).toBeVisible();
  await snimek(obr, `${info.project.name}-3-po-kole`);

  // Výsledky kola ručně.
  await sekce(page, 'obrazovka');
  await page.getByTestId('rezim-vysledky').click();
  await expect(obr.locator('[data-rezim="vysledky"]')).toBeVisible();
  await expect(obr.getByTestId('o-radek').first()).toBeVisible();
  await snimek(obr, `${info.project.name}-4-vysledky`);
  await page.getByTestId('rezim-auto').click();

  await sekce(page, 'kolo');
  for (let i = 0; i < 6; i++) {
    if (await page.getByText('Soutěž je dokončená').isVisible()) break;
    await odehrajKolo(page);
  }
  await expect(page.getByText('Soutěž je dokončená')).toBeVisible();
  await expect(obr.locator('[data-rezim="zpracovani"]')).toBeVisible();

  // Vyhlášení: nejdřív karta 7. a 8. místa, pak tabulka odkryje 6. až 4. místo, bedna zůstane na stupně vítězů.
  await sekce(page, 'obrazovka');
  await expect(page.getByTestId('odhalit')).toHaveText('Další: pořadí od 7. místa');
  await page.getByTestId('odhalit').click();
  await expect(obr.getByTestId('o-zbytek-radek')).toHaveCount(2);
  await expect(obr.getByText('7. AŽ 8. MÍSTO')).toBeVisible();
  await expect(page.getByTestId('odhalit')).toHaveText('Další: odkrýt 6. místo');
  for (let i = 0; i < 3; i++) await page.getByTestId('odhalit').click();
  await expect(obr.getByTestId('o-odhaleno')).toHaveCount(3);
  await expect(obr.getByText('NA STUPNÍCH VÍTĚZŮ')).toHaveCount(3);
  await snimek(obr, `${info.project.name}-5-konecne`);
  // Stupně vítězů: prázdné, pak 3., 2. a vítěz se závěrečnou hláškou.
  await expect(page.getByTestId('odhalit')).toHaveText('Další: stupně vítězů');
  await page.getByTestId('odhalit').click();
  await expect(obr.getByTestId('o-stupne')).toBeVisible();
  await expect(obr.locator('.o-stupen.videt')).toHaveCount(0);
  await page.getByTestId('odhalit').click();
  await expect(obr.getByTestId('o-stupen-3')).toBeVisible();
  await expect(obr.getByTestId('o-stupen-1')).toHaveCount(0);
  await page.getByTestId('odhalit').click();
  await expect(obr.getByTestId('o-stupen-2')).toBeVisible();
  await expect(page.getByTestId('odhalit')).toHaveText('Další: odkrýt vítěze');
  await page.getByTestId('odhalit').click();
  await expect(obr.getByTestId('o-stupen-1')).toBeVisible();
  await expect(obr.getByTestId('o-zaver')).toContainText('GRATULUJEME VÍTĚZŮM, DĚKUJEME VŠEM');
  await expect(page.getByTestId('odhalit')).toBeDisabled();
  await obr.waitForTimeout(1500);
  await snimek(obr, `${info.project.name}-6-stupne`);

  // Export a záloha.
  await sekce(page, 'historie');
  const [csv] = await Promise.all([page.waitForEvent('download'), page.getByTestId('csv-poradi').click()]);
  const obsah = readFileSync((await csv.path())!, 'utf8');
  expect(csv.suggestedFilename()).toMatch(/^KPR-poradi-.*\.csv$/);
  expect(obsah).toContain(';');
  const [json] = await Promise.all([page.waitForEvent('download'), page.getByTestId('stahnout-zalohu').click()]);
  expect(json.suggestedFilename()).toMatch(/^KPR-zaloha-.*\.json$/);
  await expect(page.getByTestId('historie')).toContainText('Kolo uzavřeno');

  // Tisková listina.
  const [tisk] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Tisková výsledková listina' }).click()]);
  await expect(tisk.getByRole('heading', { name: 'Konečné pořadí' })).toBeVisible();
  await expect(tisk.locator('table').first().locator('tbody tr')).toHaveCount(8);
  await snimek(tisk, `${info.project.name}-6-tisk`);
});

test('obrazovka a administrace přežijí obnovení stránky', async ({ page, context }) => {
  const obr = await otevriObrazovku(context);
  await zalozSoutez(page, { nazev: 'Obnova', lidi: 8, jednotlivci: true });
  await page.getByTestId('pripravit-kolo').click();
  await page.getByTestId('kontrola-figurin').click();
  const karta = page.locator('.rozjizdka').first();
  await karta.getByTestId('vyvolat').click();
  await zapis(page, karta, 1, 77);
  await expect(obr.getByTestId('o-skore-1')).toHaveText('77 %');

  await page.reload();
  await obr.reload();
  await expect(page.getByTestId('pocet-zverejnenych')).toContainText('Zveřejněno 1 z');
  await expect(obr.getByTestId('o-skore-1')).toHaveText('77 %');
  await sekce(page, 'kolo');
  await expect(page.locator('.rozjizdka').first().getByTestId('figurina-1')).toContainText('77 %');
});

test('chybějící výsledek blokuje uzavření, dvojklik nezdvojí zápis, oprava zveřejněného', async ({ page, context }) => {
  const obr = await otevriObrazovku(context);
  await zalozSoutez(page, { nazev: 'Odolnost', lidi: 8, jednotlivci: true });
  await page.getByTestId('pripravit-kolo').click();
  await page.getByTestId('kontrola-figurin').click();
  const karta = page.locator('.rozjizdka').first();

  // Obrazovka ručně přepnutá jinam: vyvolání ji vrátí na AUTOMATICKY a rozjížďku ukáže.
  await sekce(page, 'obrazovka');
  await page.getByTestId('rezim-plan').click();
  await expect(obr.locator('[data-rezim="plan"]')).toBeVisible();
  await expect(page.getByTestId('stav-obrazovky')).toContainText('RUČNĚ');
  await sekce(page, 'kolo');
  await karta.getByTestId('vyvolat').click();
  await expect(obr.locator('[data-rezim="rozjizdka"]')).toBeVisible();
  await expect(page.getByTestId('stav-obrazovky')).toContainText('AUTO');

  // Chybí výsledky: uzavřít nejde a aplikace řekne proč.
  await expect(page.getByTestId('uzavrit-kolo')).toBeDisabled();
  await expect(page.getByTestId('duvody-uzavreni')).not.toBeEmpty();

  // Povinné celkové skóre.
  await karta.getByTestId('figurina-1').click();
  await page.getByTestId('zverejnit').click();
  await expect(page.getByTestId('zapis-zprava')).toContainText('Celkové skóre je povinné');

  // Dvojklik na zveřejnění.
  await page.getByTestId('pole-celkem').fill('64');
  await page.getByTestId('zverejnit').dblclick();
  await expect(karta.getByTestId('figurina-1').locator('.stav')).toHaveClass(/zverejneno/);
  // Po zveřejnění se zápis sám přesune na další figurínu.
  await expect(page.getByTestId('zapis')).toContainText('FIGURÍNA 2');
  await expect(page.getByTestId('pocet-zverejnenych')).toContainText('Zveřejněno 1 z');
  await sekce(page, 'historie');
  await expect(page.getByTestId('historie').locator('tbody tr', { hasText: 'Výsledek zkontrolován a zveřejněn' })).toHaveCount(1);

  // Oprava zveřejněného výsledku.
  await sekce(page, 'kolo');
  await page.locator('.rozjizdka').first().getByTestId('figurina-1').click();
  await page.getByTestId('opravit').click();
  await page.getByTestId('pole-celkem').fill('66');
  await page.getByTestId('ulozit-opravu').click();
  await potvrdDialog(page);
  await expect(obr.getByTestId('o-skore-1')).toHaveText('66 %');
  await sekce(page, 'historie');
  await expect(page.getByTestId('historie')).toContainText('OPRAVA');
});

test('záloha jde načíst v čistém prohlížeči', async ({ page, browser }) => {
  await zalozSoutez(page, { nazev: 'Prenos', lidi: 8, jednotlivci: true });
  await page.getByTestId('pripravit-kolo').click();
  await page.getByTestId('kontrola-figurin').click();
  const karta = page.locator('.rozjizdka').first();
  await zapis(page, karta, 1, 88);
  await sekce(page, 'historie');
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByTestId('stahnout-zalohu').click()]);
  const cesta = (await d.path())!;

  const cisty = await browser.newContext({ viewport: { width: 720, height: 900 } });
  const p2 = await cisty.newPage();
  await p2.goto('./');
  await p2.getByTestId('nacist-zalohu').setInputFiles(cesta);
  await expect(p2.getByTestId('horni-pruh')).toBeVisible();
  await expect(p2.getByTestId('pocet-zverejnenych')).toContainText('Zveřejněno 1 z');
  await sekce(p2, 'kolo');
  await expect(p2.locator('.rozjizdka').first().getByTestId('figurina-1')).toContainText('88 %');
  await cisty.close();
});

test('aplikace běží offline po prvním načtení', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Service worker offline v Playwright spolehlivě jen v Chromiu.');
  await page.goto('./');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('nova-soutez')).toBeVisible();
  const obr = await context.newPage();
  await obr.goto('obrazovka.html');
  await expect(obr.getByText('ČEKÁME NA SOUTĚŽ')).toBeVisible();
  await context.setOffline(false);
});

test('14 soutěžících: kvalifikace, los semifinále na obrazovce, finále', async ({ page, context }, info) => {
  const obr = await otevriObrazovku(context);
  await zalozSoutez(page, { nazev: 'Velka soutez', lidi: 14, jednotlivci: true, cas: 90 });
  await sekce(page, 'obrazovka');
  await page.getByTestId('rezim-plan').click();
  await expect(obr.locator('[data-rezim="plan"]')).toBeVisible();
  await snimek(obr, `${info.project.name}-k24-1-plan`);
  await page.getByTestId('rezim-auto').click();
  await sekce(page, 'kolo');
  await page.getByTestId('pripravit-kolo').click();
  await expect(obr.locator('[data-rezim="cekame"]')).toBeVisible();
  await snimek(obr, `${info.project.name}-k24-2-rozpis`);

  await odehrajKolo(page);
  await expect(page.getByTestId('losovat')).toBeVisible();
  await snimek(obr, `${info.project.name}-k24-3-postupujici`);
  await page.getByTestId('losovat').click();
  await expect(obr.locator('[data-rezim="los"]')).toBeVisible();
  await snimek(obr, `${info.project.name}-k24-4-los-animace`);
  await obr.waitForTimeout(8000);
  await snimek(obr, `${info.project.name}-k24-5-los`);

  for (let i = 0; i < 4; i++) {
    if (await page.getByText('Soutěž je dokončená').isVisible()) break;
    await odehrajKolo(page);
  }
  await expect(page.getByText('Soutěž je dokončená')).toBeVisible();
  await sekce(page, 'poradi');
  await expect(page.getByTestId('konecne-poradi').locator('tbody tr')).toHaveCount(14);
});

test('24 týmů: první 4 z rozjížďky, boje o 17. a 18. místo, rozstřely, semifinále, finále', async ({ page, context }, info) => {
  test.setTimeout(240_000);
  resetSkore();
  const obr = await otevriObrazovku(context);
  await zalozSoutez(page, { nazev: 'Svetovy pohar', lidi: 110, cas: 120 });
  await expect(page.getByText('BOJE O POSTUP').first()).toBeVisible();

  // Kvalifikace: 4 rozjížďky, Trénink. Po poslední výsledky po rozjížďkách s hranicí postupu.
  let hotovo = 0;
  await odehrajKolo(page, async () => {
    if (++hotovo < 4) return;
    await expect(obr.locator('[data-rezim="vysledky"]')).toBeVisible();
    await expect(obr.getByText('ROZJÍŽĎKA 4', { exact: true })).toBeVisible();
    await snimek(obr, `${info.project.name}-k24p-0-vysledky-kvalifikace`);
  });
  // Mezi koly se střídá pavouk a rozdělení k figurínám.
  await sekce(page, 'obrazovka');
  await expect(page.getByTestId('stridani-stav')).toContainText('cesta do finále, rozdělení k figurínám');
  // Počkej na přechod rozdělení → pavouk, ať je na kontroly celých 15 s.
  await expect(obr.locator('[data-rezim="postupujici"]')).toBeVisible({ timeout: 35_000 });
  await expect(obr.locator('[data-rezim="pavouk"]')).toBeVisible({ timeout: 20_000 });
  // Zastavení během pavouka: obrazovka zůstane na pavouku, ne na záložním rozdělení.
  await page.getByTestId('zastavit-stridani').click();
  await expect(page.getByTestId('stridani-stav')).toContainText('Střídání zastaveno');
  await expect(page.getByTestId('stridani-stav')).toContainText('CESTA DO FINÁLE');
  // Kvalifikace: 16 postupuje, 8 jde do bojů o postup, nikdo není přeškrtnutý.
  const kvalSloupec = obr.getByTestId('o-pv-kval');
  await expect(kvalSloupec.locator('[data-stav="postup"]')).toHaveCount(16);
  await expect(kvalSloupec.locator('[data-stav="jinam"]')).toHaveCount(8);
  await expect(kvalSloupec.locator('[data-stav="ven"]')).toHaveCount(0);
  await expect(obr.getByTestId('o-pv-boj').locator('[data-stav="hraje"]')).toHaveCount(8);
  await snimek(obr, `${info.project.name}-k24p-1-pavouk`);
  await obr.waitForTimeout(16_000);
  await expect(obr.locator('[data-rezim]')).toHaveAttribute('data-rezim', 'pavouk');
  await page.getByTestId('spustit-stridani').click();
  await expect(page.getByTestId('stridani-stav')).toContainText('střídá');
  await page.getByTestId('rezim-postupujici').click();
  await expect(obr.locator('[data-rezim="postupujici"]')).toBeVisible();
  await expect(obr.getByText('BOJ O 17. MÍSTO')).toBeVisible();
  await expect(obr.getByText('BOJ O 18. MÍSTO')).toBeVisible();
  await snimek(obr, `${info.project.name}-k24p-1-postupujici-boje`);
  await page.getByTestId('rezim-auto').click();
  await sekce(page, 'kolo');

  // Boje o postup: CPR Game, 4 týmy na figurínách 1 až 4.
  const dalsi = page.getByRole('button', { name: /^Na další kolo/ });
  await expect(dalsi.or(page.getByTestId('pripravit-kolo'))).toBeVisible();
  if (await dalsi.isVisible()) await dalsi.click();
  await page.getByTestId('pripravit-kolo').click();
  const karta = page.locator('.rozjizdka').first();
  await expect(karta).toContainText('BOJ O 17. MÍSTO');
  await karta.getByTestId('vyvolat').click();
  await expect(obr.locator('[data-rezim="rozjizdka"]')).toBeVisible();
  await expect(obr.getByTestId('o-figurina-4')).toBeVisible();
  await expect(obr.locator('.o-dlazdice.volna')).toHaveCount(2);
  await snimek(obr, `${info.project.name}-k24p-2-boj`);
  await odehrajKolo(page);
  const rozdeleni = obr.locator('[data-rezim="postupujici"]');
  await expect(rozdeleni).toBeVisible({ timeout: 35_000 });
  await expect(rozdeleni.getByText('ROZSTŘEL 3')).toBeVisible();
  await snimek(obr, `${info.project.name}-k24p-3-postupujici-rozstrely`);

  for (let i = 0; i < 4; i++) {
    if (await page.getByText('Soutěž je dokončená').isVisible()) break;
    await odehrajKolo(page);
  }
  await expect(page.getByText('Soutěž je dokončená')).toBeVisible();
  await sekce(page, 'poradi');
  const radky = page.getByTestId('konecne-poradi').locator('tbody tr');
  await expect(radky).toHaveCount(24);
  await expect(radky.nth(18)).toContainText('BOJ O 17. MÍSTO');
  await expect(radky.nth(23)).toContainText('BOJ O 18. MÍSTO');
  await snimek(page, `${info.project.name}-k24p-4-poradi`);
});
