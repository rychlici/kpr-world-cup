// Stavy soutěží pro galerii obrazovek (tests/e2e/galerie.spec.ts). Spuštění: npx vite-node tests/galerie/stavy.ts <výstup.json>
import { writeFileSync } from 'node:fs';
import * as P from '../../src/core/prikazy';
import { aktivniKola, coBlokujeUzavreni, otevreneShody } from '../../src/core/poradi';
import type { Kolo, RezimObrazovky, Soutez } from '../../src/core/types';
import { cislo, hodnoty, novaSim, odehrajKolo, spust, type FunkceSkore, type Sim } from '../unit/pomocnik';

const unik: FunkceSkore = (id, k, sim) => hodnoty(40 + ((cislo(sim.s, id) * 37 + k.poradi * 11) % 59));
const out: { nazev: string; s: Soutez }[] = [];

function uloz(nazev: string, sim: Sim, rezim: RezimObrazovky, upravy: Partial<Soutez> = {}) {
  const s = structuredClone(sim.s) as Soutez;
  s.obrazovka = { ...s.obrazovka, rezim, zastaveno: null };
  Object.assign(s, upravy);
  s.id = `galerie-${nazev}`;
  out.push({ nazev, s });
}

/** Dohraje kola až po (včetně) daný druh. Shody rozhodne podle pořadí jednotek. */
function hrajDo(sim: Sim, druh: Kolo['druh'] | null) {
  for (let i = 0; i < 20; i++) {
    const k = aktivniKola(sim.s).find((x) => x.stav !== 'uzavreno');
    if (!k) return;
    odehrajKolo(sim, k, unik);
    for (let j = 0; j < 30; j++) {
      const o = otevreneShody(sim.s)[0];
      if (!o) break;
      spust(sim, (s, c) => P.rozhodniShodu(s, c, o, o.jednotky, 'hloubka', ''));
    }
    const kk = sim.s.kola.find((x) => x.id === k.id)!;
    if (coBlokujeUzavreni(sim.s, kk).length) throw new Error(coBlokujeUzavreni(sim.s, kk).join(' '));
    spust(sim, (s, c) => P.uzavriKolo(s, c, k.id));
    if (k.druh === druh) return;
  }
}

const tymy = (n: number, clenu = 4) => Array(n).fill(clenu);

// Slatina: 12 týmů, 25 lidí, s malým finále.
{
  const sim = novaSim(0, 'tymy', 120, { velikosti: [3, ...Array(11).fill(2)], male: true });
  uloz('12-pravidla', sim, 'pravidla', { casStartu: '13:00' });
  uloz('12-plan', sim, 'plan', { casStartu: '13:00' });
  uloz('12-uvod', sim, 'uvod', { casStartu: '13:00' });
  uloz('12-pavouk-pred', sim, 'pavouk', { casStartu: '13:00' });
  const kval = aktivniKola(sim.s)[0];
  odehrajKolo(sim, kval, unik);
  uloz('12-vysledky-kval', sim, 'vysledky');
  spust(sim, (s, c) => P.uzavriKolo(s, c, kval.id));
  uloz('12-vysledky-kval-uzavreno', sim, 'vysledky');
  uloz('12-pavouk', sim, 'pavouk', { casStartu: '13:00' });
  uloz('12-pavouk-male', sim, 'pavoukMale', { casStartu: '13:00' });
  uloz('12-postupujici', sim, 'postupujici');
  const male = aktivniKola(sim.s).find((k) => k.druh === 'male')!;
  odehrajKolo(sim, male, unik);
  spust(sim, (s, c) => P.uzavriKolo(s, c, male.id));
  const fin = aktivniKola(sim.s).find((k) => k.druh === 'finale')!;
  spust(sim, (s, c) => P.pripravKolo(s, c, fin.id));
  const r = sim.s.rozjizdky.find((x) => x.koloId === fin.id)!;
  spust(sim, (s, c) => P.vyvolejRozjizdku(s, c, r.id));
  uloz('12-rozjizdka-finale', sim, 'rozjizdka');
  uloz('12-pavouk-finale-bezi', sim, 'pavouk');
  for (const p of sim.s.pokusy.filter((x) => x.rozjizdkaId === r.id)) spust(sim, (s, c) => P.ulozAZverejni(s, c, p.id, hodnoty(60 + cislo(s, p.jednotkaId))));
  spust(sim, (s, c) => P.uzavriKolo(s, c, fin.id));
  uloz('12-pavouk-konec', sim, 'pavouk');
  uloz('12-pavouk-male-konec', sim, 'pavoukMale');
  spust(sim, (s, c) => P.odhalDalsiMisto(s, c, 99));
  uloz('12-konecne-zbytek', sim, 'konecne');
  for (let i = 0; i < 3; i++) spust(sim, (s, c) => P.odhalDalsiMisto(s, c, 99));
  uloz('12-konecne', sim, 'konecne');
}
// 12 týmů bez malého finále.
{
  const sim = novaSim(0, 'tymy', 120, { velikosti: tymy(12, 2), male: false });
  hrajDo(sim, 'kval');
  uloz('12bez-pavouk', sim, 'pavouk');
  uloz('12bez-vysledky', sim, 'vysledky');
}
// 7 týmů.
{
  const sim = novaSim(0, 'tymy', 90, { velikosti: tymy(7, 3) });
  hrajDo(sim, 'kval');
  uloz('7-pavouk', sim, 'pavouk');
  uloz('7-pavouk-male', sim, 'pavoukMale');
}
// 16 týmů: kvalifikace, semifinále, finále.
{
  const sim = novaSim(0, 'tymy', 120, { velikosti: tymy(16) });
  uloz('16-pravidla', sim, 'pravidla');
  hrajDo(sim, 'kval');
  uloz('16-pavouk-kval', sim, 'pavouk');
  uloz('16-vysledky-kval', sim, 'vysledky');
  hrajDo(sim, 'semi');
  uloz('16-pavouk-semi', sim, 'pavouk');
}
// Ramirent: 24 týmů.
for (const n of [24, 19]) {
  const sim = novaSim(0, 'tymy', 120, { velikosti: tymy(n) });
  if (n === 24) uloz('24-pravidla', sim, 'pravidla', { casStartu: '09:00' });
  if (n === 24) uloz('24-pavouk-pred', sim, 'pavouk', { casStartu: '09:00' });
  hrajDo(sim, 'kval');
  uloz(`${n}-pavouk-kval`, sim, 'pavouk');
  uloz(`${n}-vysledky-kval`, sim, 'vysledky');
  uloz(`${n}-postupujici-boj`, sim, 'postupujici');
  hrajDo(sim, 'boj');
  uloz(`${n}-pavouk-boj`, sim, 'pavouk');
  hrajDo(sim, 'rozstrel');
  uloz(`${n}-pavouk-rozstrel`, sim, 'pavouk');
  uloz(`${n}-vysledky-rozstrel`, sim, 'vysledky');
  hrajDo(sim, 'semi');
  uloz(`${n}-pavouk-semi`, sim, 'pavouk');
  hrajDo(sim, 'finale');
  uloz(`${n}-pavouk-konec`, sim, 'pavouk');
  spust(sim, (s, c) => P.odhalDalsiMisto(s, c, 99));
  uloz(`${n}-konecne-zbytek`, sim, 'konecne');
}
// 25 až 48.
for (const n of [36, 48]) {
  const sim = novaSim(0, 'tymy', 150, { velikosti: tymy(n, 2) });
  hrajDo(sim, 'kval');
  uloz(`${n}-pavouk-kval`, sim, 'pavouk');
  uloz(`${n}-vysledky-kval`, sim, 'vysledky');
  hrajDo(sim, 'rozstrel');
  uloz(`${n}-pavouk-rozstrel`, sim, 'pavouk');
  hrajDo(sim, 'finale');
  spust(sim, (s, c) => P.odhalDalsiMisto(s, c, 99));
  uloz(`${n}-konecne-zbytek`, sim, 'konecne');
}
// Liga a jednotlivci.
{
  const sim = novaSim(5, 'jednotlivci', 60);
  uloz('liga5-jednotlivci-pravidla', sim, 'pravidla', { casStartu: '10:30' });
  hrajDo(sim, 'kval');
  uloz('liga5-vysledky', sim, 'vysledky');
  uloz('liga5-pavouk', sim, 'pavouk');
}
{
  const sim = novaSim(9, 'jednotlivci', 90);
  uloz('jedn-pravidla-bez-casu', sim, 'pravidla');
}
{
  const sim = novaSim(0, 'tymy', 120, { velikosti: tymy(18, 5) });
  uloz('18-pravidla-kval2', sim, 'pravidla', { casStartu: '14:15' });
}

// Nálezy z auditů: 2. pokus kvalifikace, 21 a 19 jednotek, shoda na hranici, dlouhá liga, velká kvalifikace před startem, dlouhá jména.
{
  const sim = novaSim(0, 'tymy', 240, { velikosti: tymy(16), kval2: true });
  hrajDo(sim, 'kval');
  const k2 = aktivniKola(sim.s).find((k) => k.druh === 'kval2')!;
  spust(sim, (s, c) => P.pripravKolo(s, c, k2.id));
  const r = sim.s.rozjizdky.filter((x) => x.koloId === k2.id).sort((a, b) => a.cislo - b.cislo)[0];
  spust(sim, (s, c) => P.vyvolejRozjizdku(s, c, r.id));
  for (const p of sim.s.pokusy.filter((x) => x.rozjizdkaId === r.id)) spust(sim, (s, c) => P.ulozAZverejni(s, c, p.id, hodnoty(99 - cislo(s, p.jednotkaId))));
  uloz('16-kval2-pavouk', sim, 'pavouk');
  uloz('16-kval2-vysledky', sim, 'vysledky');
}
{
  const sim = novaSim(0, 'tymy', 150, { velikosti: tymy(21) });
  hrajDo(sim, 'kval');
  uloz('21-vysledky-kval', sim, 'vysledky');
}
{
  const sim = novaSim(0, 'tymy', 150, { velikosti: tymy(19) });
  hrajDo(sim, 'boj');
  uloz('19-vysledky-boj', sim, 'vysledky');
}
{
  // 12 týmů, v 1. rozjížďce shoda 3. a 4. místa: rámeček shody pod výsledky.
  const sim = novaSim(0, 'tymy', 120, { velikosti: [3, ...Array(11).fill(2)], male: false });
  const kval = aktivniKola(sim.s)[0];
  spust(sim, (s, c) => P.pripravKolo(s, c, kval.id));
  const prvni = sim.s.rozjizdky.filter((r) => r.koloId === kval.id).sort((a, b) => a.cislo - b.cislo)[0].obsazeni.map((o) => o.jednotkaId);
  const body = [90, 80, 70, 70, 50, 40];
  odehrajKolo(sim, sim.s.kola.find((k) => k.id === kval.id)!, (id, _k, x) => hodnoty(prvni.includes(id) ? body[prvni.indexOf(id)] : 40 + cislo(x.s, id)));
  uloz('12-vysledky-shoda', sim, 'vysledky');
}
for (const n of [36, 48]) {
  // 25 až 48: shoda tří jednotek na hranici 18. a 19. místa.
  const sim = novaSim(0, 'tymy', 240, { velikosti: tymy(n, 2) });
  const kval = aktivniKola(sim.s)[0];
  odehrajKolo(sim, kval, (id, _k, x) => hodnoty([18, 19, 20].includes(cislo(x.s, id)) ? 81 : 99 - cislo(x.s, id)));
  uloz(`${n}-vysledky-shoda`, sim, 'vysledky');
}
for (const kol of [8, 12]) {
  const sim = novaSim(0, 'tymy', 300, { velikosti: Array(6).fill(4), ligaKol: kol });
  uloz(`liga${kol}-pravidla`, sim, 'pravidla', { casStartu: '10:30' });
}
for (const n of [37, 48]) {
  const sim = novaSim(0, 'tymy', 240, { velikosti: tymy(n, 2) });
  uloz(`${n}-pavouk-pred`, sim, 'pavouk');
}
{
  const dlouhe = ['Oddělení logistiky a skladu Brno', 'Zdravotní úsek Nemocnice Ústí nad Labem', 'Servisní středisko Kostelec nad Orlicí', 'Technická podpora a údržba Praha'];
  for (const [n, male] of [[24, null], [12, true]] as const) {
    const sim = novaSim(0, 'tymy', 150, { velikosti: n === 12 ? [3, ...Array(11).fill(2)] : tymy(n), ...(male ? { male } : {}) });
    sim.s.jednotky.forEach((j, i) => spust(sim, (s, c) => P.upravJednotku(s, c, j.id, { nazev: `${dlouhe[i % dlouhe.length]} ${i + 1}`.slice(0, 40) })));
    hrajDo(sim, 'kval');
    uloz(`dlouha-${n}-vysledky-kval`, sim, 'vysledky');
    uloz(`dlouha-${n}-postupujici`, sim, 'postupujici');
    if (n === 24) {
      hrajDo(sim, 'boj');
      uloz('dlouha-24-postupujici-rozstrel', sim, 'postupujici');
    }
    hrajDo(sim, 'finale');
    spust(sim, (s, c) => P.odhalDalsiMisto(s, c, 99));
    spust(sim, (s, c) => P.odhalDalsiMisto(s, c, 99));
    spust(sim, (s, c) => P.odhalDalsiMisto(s, c, 99));
    spust(sim, (s, c) => P.odhalDalsiMisto(s, c, 99));
    spust(sim, (s, c) => P.odhalDalsiMisto(s, c, 99));
    spust(sim, (s, c) => P.odhalDalsiMisto(s, c, 99));
    spust(sim, (s, c) => P.odhalDalsiMisto(s, c, 99));
    uloz(`dlouha-${n}-konecne`, sim, 'konecne');
  }
}

writeFileSync(process.argv[2], JSON.stringify(out));
console.log(out.length, 'stavů');
