import { expect, test } from '@playwright/test';
import { odehrajKolo, potvrdDialog, sekce, snimek, zalozSoutez } from './pomoc';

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

test('soutěž otevřená jen pro čtení nedovolí zapsat jména', async ({ page }) => {
  await zalozSoutez(page, { nazev: 'Archivní', lidi: 12 });
  await sekce(page, 'historie');
  await page.getByTestId('nova-soutez-dalsi').click();
  await page.getByTestId('nazev').fill('Nová');
  await page.getByTestId('lidi').fill('12');
  await page.getByTestId('pokracovat-plan').click();
  await sekce(page, 'historie');
  const radek = page.getByTestId('archiv').locator('tr', { hasText: 'Archivní' });
  await radek.getByRole('button', { name: 'Jen číst' }).click();

  await sekce(page, 'tymy');
  await expect(page.getByTestId('ucastnici')).toBeVisible();
  await expect(page.getByTestId('ucastnici-text')).toBeDisabled();
  // Přetažení souboru do zóny pro import.
  await page.locator('.pretazeni').evaluate((el) => {
    const dt = new DataTransfer();
    dt.items.add(new File(['Jméno;Pobočka\nNovák Jan;Brno\nSvobodová Eva;Praha\nDvořák Petr;Brno\nKrál Adam;Praha'], 'prezence.csv', { type: 'text/csv' }));
    el.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  });
  await page.waitForTimeout(800);
  await expect(page.getByTestId('nahled-pocet')).toHaveCount(0);
  await expect(page.getByTestId('ucastnici-pocet')).toHaveCount(0);
});

test('automatická záloha do složky po každé změně, jeden průběžný soubor', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Složku pro zálohy umí jen Chrome.');
  await page.goto('./');
  await expect(page.getByTestId('nova-soutez')).toBeVisible();
  // Místo výběru složky (dialog systému) podstrčíme soukromou složku prohlížeče.
  await page.evaluate(async () => {
    const h = await navigator.storage.getDirectory();
    const db = await new Promise<IDBDatabase>((ok, chyba) => {
      const r = indexedDB.open('kpr-world-cup');
      r.onsuccess = () => ok(r.result);
      r.onerror = () => chyba(r.error);
    });
    await new Promise((ok) => {
      const tx = db.transaction('meta', 'readwrite');
      tx.objectStore('meta').put({ klic: 'slozkaZalohy', hodnota: h });
      tx.oncomplete = ok;
    });
  });
  const soubory = () =>
    page.evaluate(async () => {
      const out: string[] = [];
      const h = (await navigator.storage.getDirectory()) as unknown as { keys(): AsyncIterable<string> };
      for await (const k of h.keys()) out.push(k);
      return out.sort();
    });

  await page.getByTestId('nova-soutez').click();
  await page.getByTestId('nazev').fill('Záloha');
  await page.getByTestId('lidi').fill('12');
  await page.getByTestId('pokracovat-plan').click();
  await page.getByTestId('potvrdit-plan').click();
  await potvrdDialog(page);
  // Záloha vznikne už před prvním výsledkem.
  await expect.poll(soubory).toEqual([expect.stringMatching(/^KPR-zaloha-Zaloha-.*-POSLEDNI\.json$/)]);
  await page.getByTestId('zahajit-kolo').click();
  await expect(page.getByTestId('zahajit-kolo')).toBeHidden();
  await page.waitForTimeout(500);
  // Další změny přepisují stejný soubor, složka neroste.
  expect((await soubory()).length).toBe(1);
  const zahajeno = () =>
    page.evaluate(async () => {
      const h = await navigator.storage.getDirectory();
      for await (const [, f] of (h as unknown as { entries(): AsyncIterable<[string, FileSystemFileHandle]> }).entries()) {
        return JSON.parse(await (await f.getFile()).text()).soutez.zahajeno as number | null;
      }
      return null;
    });
  await expect.poll(zahajeno).not.toBeNull();
  expect((await soubory()).length).toBe(1);

  // Po uzavření kola přibude soubor s časem, průběžný zůstává jeden.
  await odehrajKolo(page);
  await expect.poll(async () => (await soubory()).length).toBe(2);
  const [s1, s2] = await soubory();
  expect([s1, s2].filter((x) => x.endsWith('-POSLEDNI.json')).length).toBe(1);
});
