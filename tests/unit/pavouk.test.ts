// Pavouk na obrazovce, střídání obrazovek mezi koly a časy kol.
import { describe, expect, it } from 'vitest';
import * as P from '../../src/core/prikazy';
import { osudVKole, pavouk, type Pavouk, type UcastnikPavouka } from '../../src/core/pavouk';
import { aktivniKola, coBlokujeUzavreni, otevreneShody, poradiKola } from '../../src/core/poradi';
import { obrazovkyMeziKoly, osaPravidel, STRIDANI_MS, stridaniBezi, urciZobrazeni, zacatkyKol } from '../../src/core/zobrazeni';
import type { Kolo } from '../../src/core/types';
import { cislo, hodnoty, koloDruhu, novaSim, odehrajKolo, spust, type FunkceSkore, type Sim } from './pomocnik';

const unik: FunkceSkore = (id, k, sim) => hodnoty(40 + ((cislo(sim.s, id) * 37 + k.poradi * 11) % 59));
const velikosti12 = [3, ...Array(11).fill(2)];
const tymy = (n: number, clenu = 2) => Array(n).fill(clenu);

function hrajDo(sim: Sim, druh: Kolo['druh']) {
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
    expect(coBlokujeUzavreni(sim.s, kk)).toEqual([]);
    spust(sim, (s, c) => P.uzavriKolo(s, c, k.id));
    if (k.druh === druh) return;
  }
}

const vsichni = (p: Pavouk, i: number): UcastnikPavouka[] => p.sloupce[i].skupiny.flatMap((g) => g.ucastnici);
const stavy = (u: UcastnikPavouka[]) => u.reduce<Record<string, number>>((a, x) => ({ ...a, [x.stav]: (a[x.stav] ?? 0) + 1 }), {});

describe('Pavouk 7 až 12 s malým finále', () => {
  it('před soutěží: kvalifikace, finále, místo pro 6, nikdo přeškrtnutý', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: velikosti12, male: true });
    const p = pavouk(sim.s, 'hlavni')!;
    expect(p.titul).toBe('CESTA DO FINÁLE');
    expect(p.sloupce.map((x) => x.druh)).toEqual(['kval', 'finale']);
    expect(vsichni(p, 0).every((u) => u.stav === 'hraje')).toBe(true);
    expect(p.sloupce[1].cil).toBe(true);
  });

  it('po kvalifikaci: hlavní pavouk skryje malé finále, finalisté známí ještě před malým finále', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: velikosti12, male: true });
    hrajDo(sim, 'kval');
    const p = pavouk(sim.s, 'hlavni')!;
    expect(vsichni(p, 0)).toHaveLength(6);
    expect(stavy(vsichni(p, 0))).toEqual({ postup: 6 });
    expect(p.sloupce[0].poznamka).toBe('4. AŽ 6. MÍSTA Z ROZJÍŽDĚK HRAJÍ MALÉ FINÁLE');
    // Finále: 6 známých jmen podle figurín, ne prázdná místa.
    const fin = vsichni(p, 1);
    expect(fin).toHaveLength(6);
    expect(fin.map((u) => u.figurina)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(new Set(fin.map((u) => u.id))).toEqual(new Set(vsichni(p, 0).map((u) => u.id)));
  });

  it('pavouk malého finále: 4. až 6. místa, nikdo přeškrtnutý, cíl je malé finále', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: velikosti12, male: true });
    hrajDo(sim, 'kval');
    const p = pavouk(sim.s, 'male')!;
    expect(p.titul).toBe('MALÉ FINÁLE O 7. AŽ 12. MÍSTO');
    expect(p.sloupce.map((x) => x.druh)).toEqual(['kval', 'male']);
    const kval = vsichni(p, 0);
    expect(kval).toHaveLength(6);
    expect(kval.every((u) => u.stav === 'postup' && u.misto !== null && u.misto >= 4)).toBe(true);
    expect(vsichni(p, 1)).toHaveLength(6);
  });

  it('osud ve výsledcích kola: 4. až 6. místo jde do malého finále, nikdo není přeškrtnutý', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: velikosti12, male: true });
    const k = koloDruhu(sim.s, 'kval');
    for (let poz = 3; poz < 6; poz++) expect(osudVKole(sim.s, k, poz)).toEqual({ stav: 'jinam', stitek: 'MALÉ FINÁLE' });
    expect(osudVKole(sim.s, k, 0).stav).toBe('postup');
  });
});

describe('Pavouk 7 až 12 bez malého finále', () => {
  it('4. až 6. místa jsou přeškrtnutá, pavouk malého finále není', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: tymy(12), male: false });
    hrajDo(sim, 'kval');
    expect(pavouk(sim.s, 'male')).toBeNull();
    const p = pavouk(sim.s, 'hlavni')!;
    expect(stavy(vsichni(p, 0))).toEqual({ postup: 6, ven: 6 });
    expect(p.sloupce[0].poznamka).toBeNull();
    expect(obrazovkyMeziKoly(sim.s)).toEqual(['pavouk', 'postupujici']);
  });
});

describe('Pavouk 19 až 24', () => {
  it('kvalifikace: 5. a 6. místa jdou do boje o postup, nikdo přeškrtnutý', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: tymy(24, 4) });
    hrajDo(sim, 'kval');
    const p = pavouk(sim.s, 'hlavni')!;
    expect(p.sloupce.map((x) => x.druh)).toEqual(['kval', 'boj', 'rozstrel', 'semi', 'finale']);
    expect(stavy(vsichni(p, 0))).toEqual({ postup: 16, jinam: 8 });
    expect(vsichni(p, 0).filter((u) => u.stav === 'jinam').every((u) => u.stitek === 'BOJ O POSTUP')).toBe(true);
    // Boje o postup už mají známé složení.
    expect(vsichni(p, 1)).toHaveLength(8);
  });

  it('po bojích: z každého boje postupuje vítěz, ostatní jsou venku', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: tymy(24, 4) });
    hrajDo(sim, 'boj');
    const p = pavouk(sim.s, 'hlavni')!;
    expect(stavy(vsichni(p, 1))).toEqual({ postup: 2, ven: 6 });
    expect(vsichni(p, 2)).toHaveLength(18);
  });

  it('19 týmů: jeden boj o postup a v plánu i v pavouku', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: tymy(19, 4) });
    hrajDo(sim, 'kval');
    const p = pavouk(sim.s, 'hlavni')!;
    expect(p.sloupce[1].skupiny).toHaveLength(1);
  });

  it('po rozstřelech: semifinále se bude losovat, 12 kandidátů', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: tymy(24, 4) });
    hrajDo(sim, 'rozstrel');
    const p = pavouk(sim.s, 'hlavni')!;
    expect(stavy(vsichni(p, 2))).toEqual({ postup: 12, ven: 6 });
    expect(p.sloupce[3].poznamka).toBe('SEMIFINÁLE SE BUDE LOSOVAT');
    expect(vsichni(p, 3)).toHaveLength(12);
  });

  it('na konci: finále ukazuje konečná místa 1 až 6', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: tymy(24, 4) });
    hrajDo(sim, 'finale');
    const p = pavouk(sim.s, 'hlavni')!;
    const fin = vsichni(p, 4);
    expect(fin.map((u) => u.misto)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(fin.every((u) => u.stav === 'misto')).toBe(true);
  });
});

describe('Pavouk 25 až 48 a liga', () => {
  it('48: z kvalifikace postupuje 18, zbytek je venku', () => {
    const sim = novaSim(0, 'tymy', 150, { velikosti: tymy(48) });
    hrajDo(sim, 'kval');
    const p = pavouk(sim.s, 'hlavni')!;
    expect(p.sloupce.map((x) => x.druh)).toEqual(['kval', 'rozstrel', 'semi', 'finale']);
    expect(stavy(vsichni(p, 0))).toEqual({ postup: 18, ven: 30 });
    expect(vsichni(p, 1)).toHaveLength(18);
  });

  it('liga pavouk nemá, mezi koly jen rozdělení', () => {
    const sim = novaSim(5, 'jednotlivci', 60);
    expect(pavouk(sim.s, 'hlavni')).toBeNull();
    expect(obrazovkyMeziKoly(sim.s)).toEqual(['postupujici']);
  });
});

describe('Nejistý výsledek se nepřeškrtává', () => {
  it('rozjížďka bez všech výsledků: všichni hrají', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: tymy(12), male: false });
    const k = koloDruhu(sim.s, 'kval');
    spust(sim, (s, c) => P.pripravKolo(s, c, k.id));
    const r = sim.s.rozjizdky.find((x) => x.koloId === k.id)!;
    spust(sim, (s, c) => P.vyvolejRozjizdku(s, c, r.id));
    const pok = sim.s.pokusy.filter((x) => x.rozjizdkaId === r.id);
    for (const x of pok.slice(0, 5)) spust(sim, (s, c) => P.ulozAZverejni(s, c, x.id, hodnoty(50 + cislo(s, x.jednotkaId))));
    const p = pavouk(sim.s, 'hlavni')!;
    expect(p.sloupce[0].skupiny[0].ucastnici.every((u) => u.stav === 'hraje')).toBe(true);
  });

  it('kompletní rozjížďka se shodou na hranici: nikdo přeškrtnutý, dokud se shoda nerozhodne', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: tymy(12), male: false });
    const k = koloDruhu(sim.s, 'kval');
    // Týmy 3 a 4 mají stejné skóre na hranici postupu (3. a 4. místo v rozjížďce 1).
    odehrajKolo(sim, k, (id, _k, s) => {
      const c = cislo(s.s, id);
      return hodnoty(c === 3 || c === 4 ? 70 : c <= 2 ? 90 - c : 40 + c);
    });
    const g = poradiKola(sim.s, sim.s.kola.find((x) => x.id === k.id)!).skupiny[0];
    expect(g.shody.some((o) => o.relevantni)).toBe(true);
    const p = pavouk(sim.s, 'hlavni')!;
    expect(p.sloupce[0].skupiny[0].ucastnici.every((u) => u.stav === 'hraje')).toBe(true);
  });
});

describe('Střídání obrazovek mezi koly', () => {
  function meziKoly() {
    const sim = novaSim(0, 'tymy', 120, { velikosti: velikosti12, male: true });
    hrajDo(sim, 'kval');
    return sim;
  }

  it('po 15 s pavouk, pavouk malého finále, rozdělení a znovu', () => {
    const sim = meziKoly();
    expect(obrazovkyMeziKoly(sim.s)).toEqual(['pavouk', 'pavoukMale', 'postupujici']);
    const t0 = Math.ceil(sim.h.t / (3 * STRIDANI_MS)) * 3 * STRIDANI_MS;
    expect([0, 1, 2, 3].map((i) => urciZobrazeni(sim.s, t0 + i * STRIDANI_MS + 10).rezim)).toEqual(['pavouk', 'pavoukMale', 'postupujici', 'pavouk']);
    expect(stridaniBezi(sim.s, t0)).toBe(true);
  });

  it('zastavení drží zvolenou obrazovku, spuštění střídání obnoví; oboje se zapíše do historie', () => {
    const sim = meziKoly();
    const r = spust(sim, (s, c) => P.zastavStridani(s, c, 'pavoukMale'));
    expect(r.historie.map((h) => h.akce)).toEqual(['Střídání obrazovek zastaveno']);
    for (let i = 0; i < 4; i++) expect(urciZobrazeni(sim.s, sim.h.t + i * STRIDANI_MS).rezim).toBe('pavoukMale');
    expect(stridaniBezi(sim.s, sim.h.t)).toBe(false);
    // Opakované zastavení na stejné obrazovce nic nemění.
    expect(spust(sim, (s, c) => P.zastavStridani(s, c, 'pavoukMale')).historie).toEqual([]);
    const r2 = spust(sim, (s, c) => P.spustStridani(s, c));
    expect(r2.historie.map((h) => h.akce)).toEqual(['Střídání obrazovek spuštěno']);
    expect(sim.s.obrazovka.zastaveno).toBeNull();
    expect(spust(sim, (s, c) => P.spustStridani(s, c)).historie).toEqual([]);
  });

  it('během rozjížďky se nestřídá: obrazovka ukazuje rozjížďku', () => {
    const sim = meziKoly();
    const male = koloDruhu(sim.s, 'male');
    spust(sim, (s, c) => P.pripravKolo(s, c, male.id));
    const r = sim.s.rozjizdky.find((x) => x.koloId === male.id)!;
    spust(sim, (s, c) => P.vyvolejRozjizdku(s, c, r.id));
    expect(urciZobrazeni(sim.s, sim.h.t).rezim).toBe('rozjizdka');
    expect(stridaniBezi(sim.s, sim.h.t)).toBe(false);
  });
});

describe('Časy kol', () => {
  it('s časem startu hodiny HH:MM, bez něj minuty od začátku', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: velikosti12, male: true });
    const bez = zacatkyKol(sim.s);
    const kola = aktivniKola(sim.s);
    expect(kola.every((k) => /^\+\d+ MIN$/.test(bez[k.id]))).toBe(true);
    const s2 = { ...sim.s, casStartu: '13:00' };
    const s = zacatkyKol(s2);
    expect(kola.every((k) => /^\d\d:\d\d$/.test(s[k.id]))).toBe(true);
    // Kola jdou po sobě.
    const minuty = kola.map((k) => Number(s[k.id].slice(0, 2)) * 60 + Number(s[k.id].slice(3)));
    expect([...minuty].sort((a, b) => a - b)).toEqual(minuty);
    expect(minuty[0]).toBeGreaterThanOrEqual(13 * 60);
  });

  it('přes půlnoc se hodiny přetočí', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: velikosti12, male: true });
    const s = zacatkyKol({ ...sim.s, casStartu: '23:55' });
    expect(Object.values(s).every((x) => /^\d\d:\d\d$/.test(x) && Number(x.slice(0, 2)) < 24)).toBe(true);
  });

  it('osa pravidel: s koly podle kol, před potvrzením plánu podle návrhu plánu, stejné časy', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: velikosti12, male: true });
    const s = { ...sim.s, casStartu: '13:00' };
    const sKoly = osaPravidel(s);
    expect(sKoly.map((x) => x.nazev)).toEqual(['KVALIFIKACE', 'MALÉ FINÁLE', 'FINÁLE']);
    const zPlanu = osaPravidel({ ...s, kola: [] });
    expect(zPlanu.map((x) => [x.nazev, x.cas])).toEqual(sKoly.map((x) => [x.nazev, x.cas]));
    expect(osaPravidel({ ...s, kola: [], plan: null })).toEqual([]);
  });
});
