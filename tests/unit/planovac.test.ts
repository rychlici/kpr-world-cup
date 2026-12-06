import { describe, expect, it } from 'vitest';
import { vychoziNastaveni } from '../../src/core/konstanty';
import { celkemSRezervou, formatPro, kolikKolNavic, naplanuj, vychoziVolby, type VstupPlanu } from '../../src/core/planovac';
import { navrhTymu } from '../../src/core/tymy';
import type { Rezim, VolbyPlanu } from '../../src/core/types';

const vstup = (lidi: number, cas: number, rezim: Rezim = 'tymy', volby: Partial<VolbyPlanu> = {}): VstupPlanu => {
  const n = vychoziNastaveni();
  return {
    lidi, rezim, cas, uvod: 10, vyhlaseni: 10, prechod: 3, rezervaProcent: 10,
    delkyTrenink: n.delkyTrenink, delkyHra: n.delkyHra, volby: { ...vychoziVolby(), ...volby },
  };
};

describe('návrh týmů (akceptační příklady 4.1)', () => {
  const pripady: [number, number, number[]][] = [
    [25, 6, [5, 4, 4, 4, 4, 4]],
    [8, 4, [2, 2, 2, 2]],
    [12, 4, [3, 3, 3, 3]],
    [30, 6, [5, 5, 5, 5, 5, 5]],
  ];
  for (const [lidi, tymu, vel] of pripady) {
    it(`${lidi} lidí = ${tymu} týmů`, () => {
      const n = navrhTymu(lidi)!;
      expect(n.tymu).toBe(tymu);
      expect([...n.velikosti].sort()).toEqual([...vel].sort());
    });
  }
  it('31 lidí = 7 týmů', () => expect(navrhTymu(31)!.tymu).toBe(7));
  it('50 lidí = 12 týmů', () => expect(navrhTymu(50)!.tymu).toBe(12));
  it('110 lidí = 24 týmů', () => expect(navrhTymu(110)!.tymu).toBe(24));
  it('pod 4 lidi týmy nevzniknou', () => {
    expect(navrhTymu(2)).toBeNull();
    expect(navrhTymu(3)).toBeNull();
  });
  it('dvojice jen když jinak nevzniknou 4 týmy', () => {
    for (let lidi = 12; lidi <= 240; lidi++) {
      const n = navrhTymu(lidi)!;
      expect(n.velikosti.includes(2), `${lidi}`).toBe(false);
      expect(n.tymu).toBeGreaterThanOrEqual(4);
    }
  });
});

describe('formát podle počtu jednotek (4.2)', () => {
  it('hranice formátů', () => {
    expect(formatPro(2)).toBe('liga');
    expect(formatPro(6)).toBe('liga');
    expect(formatPro(7)).toBe('k12');
    expect(formatPro(12)).toBe('k12');
    expect(formatPro(13)).toBe('k24');
    expect(formatPro(18)).toBe('k24');
    expect(formatPro(19)).toBe('k24p');
    expect(formatPro(24)).toBe('k24p');
    expect(formatPro(25)).toBe('k48');
    expect(formatPro(48)).toBe('k48');
    expect(formatPro(49)).toBeNull();
  });
});

describe('akceptační kontrola 4.3', () => {
  it('24 týmů, 120 min, úvod 10, vyhlášení 10 vyjde ve výchozích délkách', () => {
    const p = naplanuj(vstup(0, 120, 'tymy', { velikosti: Array(24).fill(4) }));
    expect(p.ok).toBe(true);
    expect(p.vejdeSe).toBe(true);
    expect(p.delkaKval).toBe(5);
    expect(p.delkaHra).toBe(4);
    expect(p.format).toBe('k24p');
    expect(p.celkem).toBe(120);
    expect(p.kola.map((k) => [k.druh, k.rozjizdek, k.rezimQcpr])).toEqual([
      ['kval', 4, 'trenink'],
      ['boj', 2, 'hra'],
      ['rozstrel', 3, 'hra'],
      ['semi', 2, 'hra'],
      ['finale', 1, 'hra'],
    ]);
  });
  it('6 týmů a 4 dvojice vyjdou jako liga', () => {
    expect(naplanuj(vstup(25, 60)).format).toBe('liga');
    expect(naplanuj(vstup(8, 60)).format).toBe('liga');
  });
});

describe('příklady z návrhu (8, 25, 110 lidí)', () => {
  it('8 lidí, 60 min: 47 min, nabídka jednoho kola navíc', () => {
    const v = vstup(8, 60);
    const p = naplanuj(v);
    expect(p.celkem).toBe(47);
    expect(p.zbyva).toBe(13);
    expect(p.nabidky[0]).toMatchObject({ typ: 'ligaKolo', celkemPak: 55, vejdeSe: true });
    expect(kolikKolNavic(p, v)).toBe(1);
  });
  it('25 lidí, 120 min: 47 min, vejde se až 9 kol navíc', () => {
    const v = vstup(25, 120);
    const p = naplanuj(v);
    expect(p.celkem).toBe(47);
    expect(kolikKolNavic(p, v)).toBe(9);
  });
  it('110 lidí (24 týmů), 120 min: 120 min, druhý kvalifikační pokus se nenabízí', () => {
    const p = naplanuj(vstup(110, 120));
    expect(p.format).toBe('k24p');
    expect(p.celkem).toBe(120);
    expect(p.rezerva).toBe(12);
    expect(p.nabidky.find((n) => n.typ === 'kval2')).toBeUndefined();
  });
  it('110 lidí, 60 min: nevejde se, délky na minimu', () => {
    const p = naplanuj(vstup(110, 60));
    expect(p.vejdeSe).toBe(false);
    expect(p.chybi).toBe(29);
    expect(p.delkaKval).toBe(2);
    expect(p.delkaHra).toBe(2);
  });
  it('110 lidí, 90 min: vejde se se zkrácenými pokusy', () => {
    const p = naplanuj(vstup(110, 90));
    expect(p.vejdeSe).toBe(true);
    expect(p.celkem).toBe(89);
    expect([p.delkaKval, p.delkaHra]).toEqual([2, 2]);
  });
});

describe('zkracování a malé finále', () => {
  it('nejdřív se zkracuje CPR Game, pak kvalifikace', () => {
    // 50 lidí = 12 týmů, k12 s malým finále
    const p = naplanuj(vstup(50, 70));
    expect(p.format).toBe('k12');
    if (p.delkaKval < 5) expect(p.delkaHra).toBe(2);
  });
  it('malé finále se vypustí až po zkrácení pokusů', () => {
    const plne = naplanuj(vstup(50, 120));
    expect(plne.maleZarazeno).toBe(true);
    const sMalym = naplanuj(vstup(50, 49));
    expect(sMalym.maleZarazeno).toBe(true);
    expect([sMalym.delkaKval, sMalym.delkaHra]).toEqual([4, 2]);
    const tesne = naplanuj(vstup(50, 44));
    expect(tesne.vejdeSe).toBe(true);
    expect(tesne.maleZarazeno).toBe(false);
    expect([tesne.delkaKval, tesne.delkaHra]).toEqual([4, 2]);
  });
  it('malé finále jen když zbývají aspoň 2 jednotky', () => {
    const p = naplanuj(vstup(7, 120, 'jednotlivci'));
    expect(p.format).toBe('k12');
    expect(p.kola.some((k) => k.druh === 'male')).toBe(false);
  });
  it('rezerva je 10 % celkového času', () => {
    expect(celkemSRezervou(42, 10)).toBe(47);
    expect(celkemSRezervou(45, 10)).toBe(50);
  });
});

describe('plánovač pro všechny počty 2 až 250 a časy 45, 60, 90, 120', () => {
  for (const rezim of ['tymy', 'jednotlivci'] as Rezim[]) {
    it(`režim ${rezim}`, () => {
      for (let lidi = 2; lidi <= 250; lidi++) {
        for (const cas of [45, 60, 90, 120]) {
          const p = naplanuj(vstup(lidi, cas, rezim));
          const tag = `${rezim} ${lidi} lidí ${cas} min`;
          if (rezim === 'tymy' && lidi < 4) {
            expect(p.ok, tag).toBe(false);
            continue;
          }
          if (rezim === 'jednotlivci' && lidi > 48) {
            expect(p.ok, tag).toBe(false);
            expect(p.chyba, tag).toContain('48');
            continue;
          }
          expect(p.ok, tag).toBe(true);
          const J = p.velikosti.length;
          expect(p.jednotek, tag).toBe(J);
          // formát vždy odpovídá bodu 4.2
          expect(p.format, tag).toBe(formatPro(J));
          // součet lidí sedí, týmy se liší nejvýš o 1
          expect(p.velikosti.reduce((a, b) => a + b, 0), tag).toBe(lidi);
          expect(Math.max(...p.velikosti) - Math.min(...p.velikosti), tag).toBeLessThanOrEqual(1);
          if (rezim === 'tymy') {
            expect(Math.min(...p.velikosti), tag).toBeGreaterThanOrEqual(2);
            expect(Math.max(...p.velikosti), tag).toBeLessThanOrEqual(lidi > 240 ? 6 : 5);
          }
          // délky jen z hodnot QCPR a v rozsahu, nikdy pod minimem
          const maxK = rezim === 'jednotlivci' ? 2 : 5;
          const maxH = rezim === 'jednotlivci' ? 2 : 4;
          expect([1, 2, 3, 4, 5, 10]).toContain(p.delkaKval);
          expect(p.delkaKval, tag).toBeGreaterThanOrEqual(2);
          expect(p.delkaKval, tag).toBeLessThanOrEqual(maxK);
          expect(p.delkaHra, tag).toBeGreaterThanOrEqual(2);
          expect(p.delkaHra, tag).toBeLessThanOrEqual(maxH);
          for (const k of p.kola) expect(k.delka, tag).toBe(k.rezimQcpr === 'trenink' ? p.delkaKval : p.delkaHra);
          // plán se vejde, nebo říká, kolik chybí
          expect(p.celkem, tag).toBe(celkemSRezervou(p.jadro, 10));
          if (p.vejdeSe) {
            expect(p.celkem, tag).toBeLessThanOrEqual(cas);
            expect(p.chybi, tag).toBe(0);
          } else {
            expect(p.chybi, tag).toBe(p.celkem - cas);
            expect(p.chybi, tag).toBeGreaterThan(0);
            expect(p.delkaKval, tag).toBe(2);
            expect(p.delkaHra, tag).toBe(2);
          }
          // struktura kol
          const druhy = p.kola.map((k) => k.druh);
          expect(druhy[0], tag).toBe('kval');
          expect(druhy[druhy.length - 1], tag).toBe('finale');
          const kval = p.kola[0];
          if (p.format === 'liga') {
            expect(p.kola.every((k) => k.rozjizdek === 1), tag).toBe(true);
          } else {
            expect(kval.rozjizdek, tag).toBe(Math.ceil(J / 6));
          }
          if (p.format === 'k24') expect(druhy, tag).toEqual(['kval', 'semi', 'finale']);
          if (p.format === 'k24p') expect(druhy, tag).toEqual(['kval', 'boj', 'rozstrel', 'semi', 'finale']);
          if (p.format === 'k48') expect(druhy, tag).toEqual(['kval', 'rozstrel', 'semi', 'finale']);
          if (p.format === 'k12') expect(druhy.filter((d) => d !== 'male'), tag).toEqual(['kval', 'finale']);
        }
      }
    });
  }
});

describe('ruční přepis a volby', () => {
  it('ruční velikosti týmů přepíšou návrh', () => {
    const p = naplanuj(vstup(25, 60, 'tymy', { velikosti: [5, 5, 5, 5, 5] }));
    expect(p.jednotek).toBe(5);
    expect(p.format).toBe('liga');
  });
  it('ruční délka mimo seznam QCPR se odmítne', () => {
    const p = naplanuj(vstup(25, 60, 'tymy', { delkaHra: 7 }));
    expect(p.ok).toBe(false);
    for (const d of [1, 2, 3, 4, 5, 10]) expect(naplanuj(vstup(25, 120, 'tymy', { delkaHra: d, delkaKval: d })).ok).toBe(true);
  });
  it('liga s více koly', () => {
    const p = naplanuj(vstup(25, 120, 'tymy', { ligaKol: 5 }));
    expect(p.kola.map((k) => k.druh)).toEqual(['kval', 'hra', 'hra', 'hra', 'finale']);
    expect(p.kola[4].nazev).toContain('FINÁLE');
  });
  it('druhý kvalifikační pokus', () => {
    const p = naplanuj(vstup(0, 120, 'tymy', { kval2: true, velikosti: Array(18).fill(4) }));
    expect(p.kola.map((k) => k.druh)).toEqual(['kval', 'kval2', 'semi', 'finale']);
    expect(p.celkem).toBe(99);
    // 19 až 24: postupuje se z každé rozjížďky, druhý pokus tam není
    const q = naplanuj(vstup(110, 120, 'tymy', { kval2: true }));
    expect(q.kola.map((k) => k.druh)).toEqual(['kval', 'boj', 'rozstrel', 'semi', 'finale']);
  });
  it('jednotlivci mají pokus nejvýš 2 minuty', () => {
    const p = naplanuj(vstup(20, 120, 'jednotlivci'));
    expect(p.delkaKval).toBe(2);
    expect(p.delkaHra).toBe(2);
  });
});
