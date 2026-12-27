// Nouzový Excel musí dojít ke stejnému pořadí a postupům jako aplikace.
import { describe, expect, it } from 'vitest';
import { nouzovyExcel } from '../../src/core/nouzovyExcel';
import { aktivniKola, konecnePoradi } from '../../src/core/poradi';
import * as P from '../../src/core/prikazy';
import type { Kolo } from '../../src/core/types';
import { cislo, hodnoty, novaSim, odehrajKolo, rozhodniShody, spust, type FunkceSkore, type Sim } from './pomocnik';
import { Sesit } from './vzorce';

const LIST: Record<string, string> = { kval: 'Kvalifikace', male: 'Malé finále', finale: 'Finále', boj: 'Boje o postup', rozstrel: 'Rozstřely', semi: 'Semifinále' };
const listKola = (sim: Sim, k: Kolo) => (sim.s.plan!.format === 'liga' ? `Kolo ${aktivniKola(sim.s).findIndex((x) => x.id === k.id) + 1}` : LIST[k.druh]);

/** Procenta bez shod: v každém kole jiná permutace. */
const skoreTymu = (c: number, kolo: number, semeno: number) => 3 + ((c * 53 + kolo * 29 + semeno * 17) % 97);
const skore = (semeno: number): FunkceSkore => (id, k, sim) => hodnoty(skoreTymu(cislo(sim.s, id), k.poradi, semeno));

function sim(tymu: number, volby = {}): Sim {
  const x = novaSim(0, 'tymy', 240, { velikosti: Array(tymu).fill(2), ...volby });
  x.s = { ...x.s, nastaveni: { ...x.s.nastaveni, semifinaleZpusob: 'had' } };
  return x;
}

/** Zapíše do listu kola výsledky všech týmů, které v něm jsou. */
function zapisKolo(sesit: Sesit, sm: Sim, k: Kolo, semeno: number) {
  const nazev = listKola(sm, k);
  const radky = sesit.list(nazev).radky;
  const tymy: { r: number; c: number; rozj: string }[] = [];
  for (let r = 2; r <= radky.length && radky[r - 1][0] !== null && radky[r - 1].length > 5; r++) {
    const c = sesit.hodnota(nazev, 'C', r);
    expect(typeof c, `${nazev} řádek ${r}: tým se nedoplnil`).toBe('number');
    tymy.push({ r, c: c as number, rozj: String(sesit.hodnota(nazev, 'A', r)) });
  }
  for (const t of tymy) {
    const sk = skoreTymu(t.c, k.poradi, semeno);
    sesit.zapis(nazev, t.r, 'E', sk);
    if (k.rezimQcpr === 'hra') sesit.zapis(nazev, t.r, 'G', 1 + tymy.filter((x) => x.rozj === t.rozj && skoreTymu(x.c, k.poradi, semeno) > sk).length);
  }
}

const poradiSesitu = (sesit: Sesit, J: number) =>
  Array.from({ length: J }, (_, i) => `${sesit.hodnota('Průběžné pořadí', 'A', i + 2)}:${sesit.hodnota('Průběžné pořadí', 'B', i + 2)}`).sort();
const poradiAplikace = (sm: Sim) => konecnePoradi(sm.s).map((r) => `${r.misto}:${cislo(sm.s, r.jednotkaId)}`).sort();

function odehraj(sm: Sim, k: Kolo, semeno: number) {
  odehrajKolo(sm, aktivniKola(sm.s).find((x) => x.id === k.id)!, skore(semeno));
  rozhodniShody(sm, (ids) => ids);
  spust(sm, (s, c) => P.uzavriKolo(s, c, k.id));
}

describe('nouzový Excel počítá stejně jako aplikace', () => {
  it.each([[2, 12], [13, 24], [25, 36], [37, 48]])('stažený před startem, %i až %i týmů: celý turnaj jen v Excelu', (od, po) => {
    for (let J = od; J <= po; J++) {
      const sm = sim(J, J <= 12 && J > 7 ? { male: true } : {});
      const sesit = new Sesit(nouzovyExcel(sm.s));
      for (const k of aktivniKola(sm.s)) {
        zapisKolo(sesit, sm, k, J);
        odehraj(sm, k, J);
      }
      expect(sm.s.ukonceno).not.toBeNull();
      expect(poradiSesitu(sesit, J), `${J} týmů`).toEqual(poradiAplikace(sm));
    }
  });

  it('stažený po každém kole: převezme výsledky, průběžné pořadí sedí a zbytek jde dohrát', () => {
    for (const J of [5, 12, 15, 21, 24, 30]) {
      const pocet = aktivniKola(sim(J).s).length;
      for (let po = 1; po <= pocet; po++) {
        const sm = sim(J);
        const kola = aktivniKola(sm.s);
        for (const k of kola.slice(0, po)) odehraj(sm, k, J + po);
        const sesit = new Sesit(nouzovyExcel(sm.s));
        expect(poradiSesitu(sesit, J), `${J} týmů po ${po}. kole`).toEqual(poradiAplikace(sm));
        for (const k of kola.slice(po)) {
          zapisKolo(sesit, sm, k, J + po);
          odehraj(sm, k, J + po);
        }
        expect(poradiSesitu(sesit, J)).toEqual(poradiAplikace(sm));
      }
    }
  });

  it('shodu o postup nerozhodne: políčko ve finále je prázdné, dokud lektor nezapíše pořadí', () => {
    const sm = sim(12, { male: true });
    const sesit = new Sesit(nouzovyExcel(sm.s));
    [90, 80, 70, 70, 60, 50].forEach((x, i) => sesit.zapis('Kvalifikace', i + 2, 'E', x));
    [91, 81, 71, 61, 51, 41].forEach((x, i) => sesit.zapis('Kvalifikace', i + 8, 'E', x));
    const finale = () => [2, 3, 4, 5, 6, 7].map((r) => sesit.hodnota('Finále', 'C', r));
    expect(finale()).toEqual([1, 7, 2, 8, '', 9]);
    expect(sesit.hodnota('Kvalifikace', 'I', 4)).toBe('SHODA O POSTUP: zapište pořadí');
    sesit.zapis('Kvalifikace', 4, 'G', 2);
    sesit.zapis('Kvalifikace', 5, 'G', 1);
    expect(finale()).toEqual([1, 7, 2, 8, 4, 9]);
    expect(sesit.hodnota('Malé finále', 'C', 2)).toBe(3);
    expect(sesit.hodnota('Kvalifikace', 'I', 4)).toBe('MALÉ FINÁLE');
  });

  it('N je pod všemi s výsledkem, nejlepší výsledek ze dvou pokusů kvalifikace se počítá', () => {
    const sm = sim(12, { male: true, kval2: true });
    const sesit = new Sesit(nouzovyExcel(sm.s));
    expect(sesit.list('Kvalifikace').skryte).not.toContain(5);
    ['N', 80, 70, 65, 60, 50].forEach((x, i) => sesit.zapis('Kvalifikace', i + 2, 'E', x));
    [2, 3, 4, 5, 6, 7].forEach((r) => sesit.zapis('Kvalifikace', r, 'F', r === 7 ? 99 : r === 2 ? 'N' : 10));
    expect([2, 3, 4, 5, 6, 7].map((r) => sesit.hodnota('Kvalifikace', 'H', r))).toEqual([6, 2, 3, 4, 5, 1]);
  });

  it('jména účastníků ani lektorů v sešitu nejsou a bez plánu nejde stáhnout', () => {
    const sm = sim(12);
    expect(JSON.stringify(nouzovyExcel(sm.s))).not.toMatch(/Anna|Petr/);
    expect(() => nouzovyExcel({ ...sm.s, kola: [] })).toThrow(/po potvrzení plánu/);
  });
});
