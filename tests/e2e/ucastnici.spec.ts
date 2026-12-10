import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { otevriObrazovku, potvrdDialog, sekce, snimek } from './pomoc';

const DATA = fileURLToPath(new URL('./data/', import.meta.url));

/** Založí soutěž týmů bez potvrzení plánu a otevře sekci Týmy. */
async function novaSoutez(p: Page, lidi: number) {
  await p.goto('./');
  await p.getByTestId('nova-soutez').click();
  await p.getByTestId('nazev').fill('Účastníci E2E');
  await p.getByTestId('lidi').fill(String(lidi));
  await expect(p.getByTestId('nahled-planu')).toBeVisible();
  await p.getByTestId('pokracovat-plan').click();
  await sekce(p, 'tymy');
  await expect(p.getByTestId('ucastnici')).toBeVisible();
}

const POBOCKY = ['Brno', 'Brno', 'Praha', 'Ostrava', 'Brno', 'Praha', 'Plzeň'];
const POZICE = ['skladník', 'řidič', 'účetní'];
const seznam = (n: number) =>
  ['Č.\tPříjmení a jméno\tStředisko\tFunkce', ...Array.from({ length: n }, (_, i) => `${i + 1}\tČlověk${String(i + 1).padStart(2, '0')} Testovací\t${POBOCKY[i % 7]}\t${POZICE[i % 3]}`)].join('\n');

test('prezenční listina: vložit, prezence, rozdělit, opozdilec, obrazovka a tisk karet', async ({ page, context }, info) => {
  const obr = await otevriObrazovku(context);
  await novaSoutez(page, 20);

  await page.getByTestId('ucastnici-text').fill(seznam(26));
  await page.getByTestId('ucastnici-nacist-text').click();
  await expect(page.getByTestId('nahled-pocet')).toContainText('26');
  await expect(page.getByTestId('role-1')).toHaveValue('jmeno');
  await expect(page.getByTestId('role-2')).toHaveValue('pobocka');
  await page.getByTestId('nacist-ucastniky').click();
  await expect(page.getByTestId('ucastnici-pocet')).toHaveText('Přítomno 26 z 26');

  // Jeden nepřišel.
  await page.getByRole('checkbox', { name: 'Člověk26 Testovací je přítomen' }).uncheck();
  await expect(page.getByTestId('ucastnici-pocet')).toHaveText('Přítomno 25 z 26');

  // Jména bez rozpoznatelného pohlaví: aplikace na to upozorní.
  await expect(page.getByTestId('pohlavi-pocet')).toContainText('neurčeno 25');
  await expect(page.getByTestId('pohlavi-neurceno')).toBeVisible();
  // Pobočky se míchají jen na přání.
  await expect(page.getByTestId('rozdelit-pobocka-ne')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('rozdelit-pobocka-michat').click();
  await expect(page.getByTestId('rozdelit-pobocka-michat')).toHaveAttribute('aria-pressed', 'true');

  // Rozdělení: plán se přepočítá na 25 lidí, velikosti týmů sedí.
  await page.getByTestId('rozdelit').click();
  const mrizka = page.getByTestId('tymy-mrizka');
  await expect(mrizka).toBeVisible();
  const velikosti = await mrizka.locator('.tym-box').evaluateAll((b) => b.map((x) => x.querySelectorAll('.tym-clen').length));
  expect(velikosti.reduce((a, b) => a + b, 0)).toBe(25);
  expect(Math.max(...velikosti)).toBeLessThanOrEqual(5);
  await expect(page.getByTestId('statistika-pobocka')).toContainText('lépe to nejde');
  // Počty členů se propsaly do soutěže.
  await expect(page.getByTestId('clenove-1')).toBeVisible();
  await snimek(page, `${info.project.name}-ucastnici-rozdeleni`);

  // Opozdilec jde do nejmenšího týmu.
  await page.getByTestId('novy-jmeno').fill('Pozdní Karel');
  await page.getByTestId('novy-pobocka').fill('Brno');
  await page.getByTestId('novy-pridat').click();
  await expect(page.getByRole('status')).toContainText('Pozdní Karel → tým');
  await expect(page.getByTestId('ucastnici-pocet')).toHaveText('Přítomno 26 z 27');

  // Obrazovka: najděte svůj tým.
  await page.getByTestId('tymy-na-obrazovku').click();
  const tymy = obr.getByTestId('o-tymy');
  await expect(tymy).toBeVisible();
  await expect(tymy.locator('.o-tymdl-tym')).toHaveCount(velikosti.length);
  await expect(tymy.locator('.o-tymy-radek')).toHaveCount(26);
  await expect(tymy).toContainText('Pozdní Karel');
  // Každá dlaždice má členy svého týmu.
  for (const [i, n] of velikosti.entries()) {
    const navic = (await tymy.getByTestId(`o-tym-${i + 1}`).textContent())?.includes('Pozdní Karel') ? 1 : 0;
    await expect(tymy.getByTestId(`o-tym-${i + 1}`).locator('li')).toHaveCount(n + navic);
  }
  await snimek(obr, `${info.project.name}-obrazovka-tymy`);
  await page.getByTestId('abeceda-na-obrazovku').click();
  await expect(obr.locator('.o-tymy .o-tymy-radek')).toHaveCount(26);
  await expect(obr.getByRole('heading', { name: 'NAJDĚTE SVÉ JMÉNO' })).toBeVisible();
  await snimek(obr, `${info.project.name}-obrazovka-abeceda`);
  // Pravidla soutěže: u týmů slovo TÝM a rychlé střídání.
  await page.getByTestId('pravidla-na-obrazovku').click();
  const pravidla = obr.getByTestId('o-pravidla');
  await expect(pravidla).toBeVisible();
  await expect(pravidla).toContainText('VYHRÁVÁ TÝM S NEJPŘESNĚJŠÍ MASÁŽÍ');
  await expect(pravidla).toContainText('NEPŘERUŠUJTE MASÁŽ, STŘÍDEJTE SE RYCHLE');
  await expect(pravidla).toContainText('Každá pauza snižuje účinnost resuscitace i vaše skóre.');
  await expect(pravidla.locator('.o-parametr')).toHaveCount(4);
  await expect(obr.getByTestId('o-pravidla-osa')).toContainText('FINÁLE');
  await snimek(obr, `${info.project.name}-obrazovka-pravidla`);

  // Karty týmů se jmény.
  const [karty] = await Promise.all([context.waitForEvent('page'), page.getByTestId('tisk-karet').click()]);
  await expect(karty.getByTestId('karta-tymu')).toHaveCount(velikosti.length);
  await expect(karty.getByTestId('karta-tymu').first()).toContainText('Testovací');
  await snimek(karty, `${info.project.name}-karty`);
  await karty.close();

  // Po zahájení se týmy už nemíchají.
  await sekce(page, 'plan');
  await page.getByTestId('potvrdit-plan').click();
  await potvrdDialog(page);
  await page.getByTestId('zahajit-kolo').click();
  await sekce(page, 'tymy');
  await expect(page.getByTestId('rozdelit')).toBeDisabled();

  // Jména jdou smazat, týmy v soutěži zůstanou.
  await page.getByTestId('smazat-jmena').click();
  await potvrdDialog(page);
  await expect(page.getByTestId('ucastnici-text')).toBeVisible();
  await expect(page.getByTestId('nazev-tymu-1')).toBeVisible();
});

test('prezenční listina z Excelu a z PDF', async ({ page }) => {
  await novaSoutez(page, 12);
  await page.getByTestId('ucastnici-soubor').setInputFiles(`${DATA}prezence.xlsx`);
  await expect(page.getByTestId('nahled-pocet')).toContainText('12');
  await expect(page.getByTestId('nahled-pocet')).toContainText('Novák Jan');
  await page.getByTestId('nacist-ucastniky').click();
  await expect(page.getByTestId('ucastnici-pocet')).toHaveText('Přítomno 12 z 12');
  await expect(page.getByTestId('rozdelit-pozice-michat')).toBeEnabled();

  // PDF nahradí seznam.
  await page.getByRole('button', { name: 'Načíst další' }).click();
  await page.getByTestId('ucastnici-soubor').setInputFiles(`${DATA}prezence.pdf`);
  await expect(page.getByTestId('nahled-pocet')).toContainText('12', { timeout: 15000 });
  await expect(page.getByTestId('nahled-pocet')).toContainText('Jan Novák');
  await page.getByTestId('nacist-ucastniky').click();
  await potvrdDialog(page);
  await expect(page.getByTestId('ucastnici-pocet')).toHaveText('Přítomno 12 z 12');
  // V PDF není pozice, podle ní míchat nejde.
  await expect(page.getByTestId('rozdelit-pozice-michat')).toBeDisabled();
  await page.getByTestId('rozdelit').click();
  await expect(page.getByTestId('tymy-mrizka').locator('.tym-box')).toHaveCount(4); // 12 lidí: 4 týmy po 3
});

test('rozdělení do Excelu a zpět do jiné soutěže se stejnými týmy', async ({ page }, info) => {
  await novaSoutez(page, 20);
  await page.getByTestId('ucastnici-text').fill(seznam(22));
  await page.getByTestId('ucastnici-nacist-text').click();
  await page.getByTestId('nacist-ucastniky').click();
  await page.getByTestId('rozdelit').click();
  const mrizka = page.getByTestId('tymy-mrizka');
  await expect(mrizka).toBeVisible();
  const puvodni = await mrizka.locator('.tym-box').evaluateAll((b) => b.map((x) => [...x.querySelectorAll('.tym-clen')].map((c) => c.textContent?.trim()).sort().join('|')));

  const [stazeni] = await Promise.all([page.waitForEvent('download'), page.getByTestId('stahnout-rozdeleni').click()]);
  expect(stazeni.suggestedFilename().normalize('NFC').replace(/_/g, ' ')).toBe('Rozdělení do týmů Účastníci E2E.xlsx'.normalize('NFC'));
  const soubor = info.outputPath('rozdeleni.xlsx');
  await stazeni.saveAs(soubor);

  // Jiná soutěž, třeba na jiném počítači: načíst soubor i s rozdělením.
  await sekce(page, 'historie');
  await page.getByTestId('nova-soutez-dalsi').click();
  await page.getByTestId('nazev').fill('Převzaté rozdělení');
  await page.getByTestId('lidi').fill('30');
  await page.getByTestId('pokracovat-plan').click();
  await sekce(page, 'tymy');
  await page.getByTestId('ucastnici-soubor').setInputFiles(soubor);
  await expect(page.getByTestId('nahled-rozdeleni')).toContainText(`${puvodni.length} týmů`);
  await page.getByTestId('nacist-ucastniky').click();
  await potvrdDialog(page);
  await expect(page.getByTestId('ucastnici-pocet')).toHaveText('Přítomno 22 z 22');
  const nove = await page.getByTestId('tymy-mrizka').locator('.tym-box').evaluateAll((b) => b.map((x) => [...x.querySelectorAll('.tym-clen')].map((c) => c.textContent?.trim()).sort().join('|')));
  expect(nove).toEqual(puvodni);
  await snimek(page, `${info.project.name}-prevzate-rozdeleni`);
});

test('pohlaví: odhad ze jména, přepnutí, rovnoměrně a muži proti ženám', async ({ page }, info) => {
  await novaSoutez(page, 12);
  const jmena = ['Novák Jan', 'Svobodová Eva', 'Dvořák Petr', 'Malá Lucie', 'Černý Tomáš', 'Veselá Hana', 'Horák Martin', 'Králová Jana', 'Pokorný Jakub', 'Marková Petra', 'Beneš Lukáš', 'Nikola Fiala'];
  await page.getByTestId('ucastnici-text').fill(jmena.join('\n'));
  await page.getByTestId('ucastnici-nacist-text').click();
  await page.getByTestId('nacist-ucastniky').click();
  await expect(page.getByTestId('pohlavi-pocet')).toHaveText('Muži 6, ženy 5, neurčeno 1');
  // Nikola: lektor určí ručně, jedním klikem M.
  await page.getByRole('button', { name: 'Pohlaví Nikola Fiala: neurčeno' }).click();
  await expect(page.getByTestId('pohlavi-pocet')).toHaveText('Muži 7, ženy 5');
  await page.getByRole('button', { name: 'Pohlaví Nikola Fiala: muž' }).click();
  await expect(page.getByTestId('pohlavi-pocet')).toHaveText('Muži 6, ženy 6');

  // Výchozí je rovnoměrně: 12 lidí ve 4 trojicích, v každém týmu 1 až 2 ženy.
  await expect(page.getByTestId('rozdelit-pohlavi-michat')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('rozdelit').click();
  await expect(page.getByTestId('statistika-pohlavi')).toContainText('v každém týmu 1 až 2 ženy a 1 až 2 muži, rovnoměrněji to nejde');

  // Muži proti ženám: 6 žen a 6 mužů do 4 trojic, týmy čisté.
  await page.getByTestId('rozdelit-pohlavi-spolu').click();
  await page.getByTestId('rozdelit').click();
  await potvrdDialog(page);
  await expect(page.getByTestId('statistika-pohlavi')).toContainText('všechny týmy jsou jen muži, nebo jen ženy');
  await snimek(page, `${info.project.name}-ucastnici-pohlavi`);
});
