// Opravy obrazovek po auditech: jistota při 2. pokusu kvalifikace, velikosti kol, los, střídání, časy kol.
import { describe, expect, it } from 'vitest';
import * as P from '../../src/core/prikazy';
import { osudVKole, pavouk, skupinaJista, type Pavouk } from '../../src/core/pavouk';
import { aktivniKola, coBlokujeUzavreni, konecnePoradi, otevreneShody, poradiKola } from '../../src/core/poradi';
import {
  mezikoliSeStridanim,
  NAZEV_REZIMU_OBRAZOVKY,
  stridaniBezi,
  urciZobrazeni,
  zacatkyKol,
  zastavenoNa,
} from '../../src/core/zobrazeni';
import type { Kolo } from '../../src/core/types';
import { cislo, hodnoty, koloDruhu, novaSim, odehrajCelou, odehrajKolo, spust, type FunkceSkore, type Sim } from './pomocnik';

const unik: FunkceSkore = (id, k, sim) => hodnoty(40 + ((cislo(sim.s, id) * 37 + k.poradi * 11) % 59));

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
    expect(coBlokujeUzavreni(sim.s, sim.s.kola.find((x) => x.id === k.id)!)).toEqual([]);
    spust(sim, (s, c) => P.uzavriKolo(s, c, k.id));
    if (k.druh === druh) return;
  }
}

const vsichni = (p: Pavouk, i: number) => p.sloupce[i].skupiny.flatMap((g) => g.ucastnici);
const stavy = (u: { stav: string }[]) => u.reduce<Record<string, number>>((a, x) => ({ ...a, [x.stav]: (a[x.stav] ?? 0) + 1 }), {});
const volna = (p: Pavouk) => Object.fromEntries(p.sloupce.map((c) => [c.druh, c.skupiny.map((g) => g.volnych)]));

describe('2. pokus kvalifikace: nic není jisté, dokud ho všichni neodehrají', () => {
  for (const [n, velikosti] of [
    [12, Array(12).fill(2)],
    [16, Array(16).fill(4)],
    [30, Array(30).fill(4)],
  ] as const) {
    it(`${n} jednotek: po přípravě 2. pokusu nikdo přeškrtnutý ani přesunutý`, () => {
      const sim = novaSim(0, 'tymy', 240, { velikosti: [...velikosti], kval2: true, male: false });
      hrajDo(sim, 'kval');
      const k2 = koloDruhu(sim.s, 'kval2');
      spust(sim, (s, c) => P.pripravKolo(s, c, k2.id));
      const p = pavouk(sim.s, 'hlavni')!;
      expect(stavy(vsichni(p, 0))).toEqual({ hraje: n });
      const kolo = sim.s.kola.find((x) => x.id === k2.id)!;
      for (const g of poradiKola(sim.s, kolo).skupiny) expect(skupinaJista(sim.s, kolo, g)).toBe(false);
    });
  }

  it('po odehrání celé rozjížďky 2. pokusu je její výsledek jistý', () => {
    const sim = novaSim(0, 'tymy', 240, { velikosti: Array(12).fill(2), kval2: true, male: false });
    hrajDo(sim, 'kval');
    const k2 = koloDruhu(sim.s, 'kval2');
    spust(sim, (s, c) => P.pripravKolo(s, c, k2.id));
    const r = sim.s.rozjizdky.filter((x) => x.koloId === k2.id).sort((a, b) => a.cislo - b.cislo)[0];
    spust(sim, (s, c) => P.vyvolejRozjizdku(s, c, r.id));
    for (const x of sim.s.pokusy.filter((x) => x.rozjizdkaId === r.id)) spust(sim, (s, c) => P.ulozAZverejni(s, c, x.id, hodnoty(99 - cislo(s, x.jednotkaId))));
    const kolo = sim.s.kola.find((x) => x.id === k2.id)!;
    const sk = poradiKola(sim.s, kolo).skupiny;
    const hrali = sk.findIndex((g) => g.jednotky.some((id) => r.obsazeni.some((o) => o.jednotkaId === id)));
    expect(skupinaJista(sim.s, kolo, sk[hrali])).toBe(true);
    expect(skupinaJista(sim.s, kolo, sk[1 - hrali])).toBe(false);
  });
});

describe('Pavouk: velikosti, místa a poznámky', () => {
  it('otevřené kolo: kompletní rozjížďka bez shody je jistá, druhá se hraje', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: Array(12).fill(2), male: false });
    const k = koloDruhu(sim.s, 'kval');
    spust(sim, (s, c) => P.pripravKolo(s, c, k.id));
    const r = sim.s.rozjizdky.find((x) => x.koloId === k.id)!;
    spust(sim, (s, c) => P.vyvolejRozjizdku(s, c, r.id));
    for (const x of sim.s.pokusy.filter((x) => x.rozjizdkaId === r.id)) spust(sim, (s, c) => P.ulozAZverejni(s, c, x.id, hodnoty(50 + cislo(s, x.jednotkaId))));
    const p = pavouk(sim.s, 'hlavni')!;
    expect(stavy(p.sloupce[0].skupiny[0].ucastnici)).toEqual({ postup: 3, ven: 3 });
    expect(stavy(p.sloupce[0].skupiny[1].ucastnici)).toEqual({ hraje: 6 });
  });

  it('prázdná místa před startem: 24, 19 a 12 jednotek', () => {
    expect(volna(pavouk(novaSim(0, 'tymy', 150, { velikosti: Array(24).fill(4) }).s, 'hlavni')!)).toEqual({ kval: [0, 0, 0, 0], boj: [4, 4], rozstrel: [6, 6, 6], semi: [6, 6], finale: [6] });
    // 19 jednotek: jen jeden boj o postup, do rozstřelů jde 17.
    expect(volna(pavouk(novaSim(0, 'tymy', 150, { velikosti: Array(19).fill(4) }).s, 'hlavni')!).rozstrel).toEqual([5, 6, 6]);
    expect(volna(pavouk(novaSim(0, 'tymy', 150, { velikosti: Array(21).fill(4) }).s, 'hlavni')!).rozstrel).toEqual([6, 6, 6]);
    expect(volna(pavouk(novaSim(0, 'tymy', 120, { velikosti: Array(12).fill(2), male: true }).s, 'hlavni')!)).toEqual({ kval: [0, 0], finale: [6] });
  });

  it('21 jednotek: jediný 6. z rozjížďky postupuje bez boje se štítkem ROZSTŘELY', () => {
    const sim = novaSim(0, 'tymy', 150, { velikosti: Array(21).fill(4) });
    hrajDo(sim, 'kval');
    const p = pavouk(sim.s, 'hlavni')!;
    expect(stavy(vsichni(p, 0))).toEqual({ postup: 17, jinam: 4 });
    const kval = koloDruhu(sim.s, 'kval');
    expect(osudVKole(sim.s, kval, 5)).toEqual({ stav: 'postup', stitek: 'ROZSTŘELY' });
  });

  it('25 až 48 před startem: kvalifikace je jedna skupina, ne 8 rozjížděk', () => {
    const p = pavouk(novaSim(0, 'tymy', 240, { velikosti: Array(48).fill(2) }).s, 'hlavni')!;
    expect(p.sloupce[0].skupiny).toHaveLength(1);
    expect(vsichni(p, 0)).toHaveLength(48);
  });

  it('uzavřené kolo nemá barvy figurín (odporovaly by dalšímu kolu)', () => {
    const sim = novaSim(0, 'tymy', 150, { velikosti: Array(16).fill(4) });
    hrajDo(sim, 'kval');
    expect(vsichni(pavouk(sim.s, 'hlavni')!, 0).every((u) => u.figurina === null)).toBe(true);
  });

  it('malé finále: místa 7 až 12, poznámka podle největší rozjížďky', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: [3, ...Array(11).fill(2)], male: true });
    odehrajCelou(sim, unik);
    const p = pavouk(sim.s, 'male')!;
    const mista = vsichni(p, 1).map((u) => u.misto).sort((a, b) => a! - b!);
    expect(mista).toEqual([7, 8, 9, 10, 11, 12]);
    const kp = konecnePoradi(sim.s);
    for (const u of vsichni(p, 1)) expect(kp.find((r) => r.jednotkaId === u.id)!.misto).toBe(u.misto);
    // 8 jednotek: rozjížďky po 4, malé finále hrají jen 4. místa.
    expect(pavouk(novaSim(0, 'tymy', 120, { velikosti: Array(8).fill(2), male: true }).s, 'hlavni')!.sloupce[0].poznamka).toBe('4. MÍSTA Z ROZJÍŽDĚK HRAJÍ MALÉ FINÁLE');
    expect(pavouk(novaSim(0, 'tymy', 120, { velikosti: Array(10).fill(2), male: true }).s, 'hlavni')!.sloupce[0].poznamka).toBe('4. A 5. MÍSTA Z ROZJÍŽDĚK HRAJÍ MALÉ FINÁLE');
  });

  it('semifinále hadem: žádné losování, rovnou dvě skupiny podle pořadí', () => {
    const sim = novaSim(0, 'tymy', 150, { velikosti: Array(16).fill(4) });
    spust(sim, (s, c) => P.zmenNastaveni(s, c, { semifinaleZpusob: 'had' }));
    hrajDo(sim, 'kval');
    const semi = pavouk(sim.s, 'hlavni')!.sloupce.find((x) => x.druh === 'semi')!;
    expect(semi.poznamka).toBe('SEMIFINÁLE PODLE POŘADÍ');
    expect(semi.skupiny.map((g) => g.ucastnici.length)).toEqual([6, 6]);
    expect(semi.skupiny.map((g) => g.nazev)).toEqual(['SEMIFINÁLE 1', 'SEMIFINÁLE 2']);
  });

  it('vylosováno a neuzamčeno: pavouk ukáže vylosované skupiny', () => {
    const sim = novaSim(0, 'tymy', 150, { velikosti: Array(16).fill(4) });
    hrajDo(sim, 'kval');
    const semi = koloDruhu(sim.s, 'semi');
    spust(sim, (s, c) => P.losujSemifinale(s, c, semi.id));
    const sl = pavouk(sim.s, 'hlavni')!.sloupce.find((x) => x.druh === 'semi')!;
    expect(sl.poznamka).toBe('LOS ČEKÁ NA UZAMČENÍ');
    expect(sl.skupiny.map((g) => g.ucastnici.map((u) => u.id))).toEqual(sim.s.losy[0].skupiny);
  });
});

describe('Obrazovka mezi koly', () => {
  it('před losem semifinále se střídá, nečeká', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: Array(16).fill(4) });
    hrajDo(sim, 'kval');
    expect(urciZobrazeni(sim.s, 0).rezim).toBe('pavouk');
    expect(urciZobrazeni(sim.s, 15_000).rezim).toBe('postupujici');
  });

  it('starý los, který už nesedí na postupující, se na obrazovce neukáže', () => {
    const sim = novaSim(0, 'tymy', 150, { velikosti: Array(16).fill(4) });
    hrajDo(sim, 'kval');
    const semi = koloDruhu(sim.s, 'semi');
    spust(sim, (s, c) => P.losujSemifinale(s, c, semi.id));
    expect(urciZobrazeni(sim.s, 0).rezim).toBe('los');
    const venku = sim.s.jednotky.map((j) => j.id).find((id) => !sim.s.losy[0].skupiny.flat().includes(id))!;
    sim.s = { ...sim.s, losy: [{ ...sim.s.losy[0], skupiny: [[venku, ...sim.s.losy[0].skupiny[0].slice(1)], sim.s.losy[0].skupiny[1]] }] };
    expect(urciZobrazeni(sim.s, 0).rezim).not.toBe('los');
  });

  it('zastavení platí jen do přípravy dalšího kola a historie má čitelný název', () => {
    const sim = novaSim(0, 'tymy', 150, { velikosti: Array(24).fill(4) });
    hrajDo(sim, 'kval');
    expect(mezikoliSeStridanim(sim.s, 0)).toBe(true);
    expect(stridaniBezi(sim.s, 0)).toBe(true);
    spust(sim, (s, c) => P.zastavStridani(s, c, 'pavouk'));
    expect(stridaniBezi(sim.s, 0)).toBe(false);
    expect(mezikoliSeStridanim(sim.s, 0)).toBe(true);
    expect(sim.historie.at(-1)!.nova).toBe(NAZEV_REZIMU_OBRAZOVKY.pavouk);
    for (const t of [0, 15_000, 30_000]) expect(urciZobrazeni(sim.s, t).rezim).toBe('pavouk');
    spust(sim, (s, c) => P.pripravKolo(s, c, koloDruhu(s, 'boj').id));
    expect(sim.s.obrazovka.zastaveno).toBeNull();
    hrajDo(sim, 'boj');
    expect(new Set([0, 15_000].map((t) => urciZobrazeni(sim.s, t).rezim))).toEqual(new Set(['pavouk', 'postupujici']));
  });

  it('během rozjížďky se nestřídá a zastavit nejde', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: Array(12).fill(2), male: false });
    const k = koloDruhu(sim.s, 'kval');
    spust(sim, (s, c) => P.pripravKolo(s, c, k.id));
    expect(mezikoliSeStridanim(sim.s, 0)).toBe(false);
    expect(stridaniBezi(sim.s, 0)).toBe(false);
  });

  it('zastaveno na pavouku malého finále, který neplatí: obrazovka zůstane na pavouku', () => {
    const sim = novaSim(0, 'tymy', 150, { velikosti: Array(16).fill(4) });
    hrajDo(sim, 'kval');
    sim.s = { ...sim.s, obrazovka: { ...sim.s.obrazovka, zastaveno: 'pavoukMale' } };
    expect(zastavenoNa(sim.s)).toBe('pavouk');
    expect(urciZobrazeni(sim.s, 15_000).rezim).toBe('pavouk');
  });
});

describe('Časy kol po zahájení', () => {
  it('zpoždění se promítne do časů dalších kol', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: Array(12).fill(2), male: true });
    const plan = zacatkyKol(sim.s);
    const fin = koloDruhu(sim.s, 'finale').id;
    spust(sim, (s, c) => P.zahajSoutez(s, c));
    sim.h.posun(30 * 60000);
    hrajDo(sim, 'kval');
    const ted = zacatkyKol(sim.s);
    const min = (x: string) => Number(x.replace(/[^0-9]/g, ''));
    // Kvalifikace začala o 20 min později než v plánu (30 místo 10).
    expect(min(ted[fin])).toBeGreaterThanOrEqual(min(plan[fin]) + 15);
  });
});

describe('Časy kol se skutečným časem zahájení', () => {
  const hhmm = (ms: number) => {
    const d = new Date(Math.round(ms / 60000) * 60000);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };
  for (const [popis, posun] of [['dřív než v plánu', 10], ['později než v plánu', -25], ['přes půlnoc', 0]] as const) {
    it(`zahájení ${popis}: kvalifikace ukáže skutečný čas startu`, () => {
      const sim = novaSim(0, 'tymy', 120, { velikosti: Array(12).fill(2), male: true });
      if (popis === 'přes půlnoc') sim.h.t = new Date(2026, 11, 10, 23, 55).getTime();
      sim.s = { ...sim.s, casStartu: hhmm(sim.h.t + posun * 60000) };
      spust(sim, (s, c) => P.zahajSoutez(s, c));
      sim.h.posun(5 * 60000);
      const kval = koloDruhu(sim.s, 'kval');
      spust(sim, (s, c) => P.pripravKolo(s, c, kval.id));
      const r = sim.s.rozjizdky.filter((x) => x.koloId === kval.id).sort((a, b) => a.cislo - b.cislo)[0];
      spust(sim, (s, c) => P.vyvolejRozjizdku(s, c, r.id));
      const z = zacatkyKol(sim.s);
      expect(z[kval.id]).toBe(hhmm(sim.s.rozjizdky.find((x) => x.id === r.id)!.vyvolano!));
      // Finále je až po kvalifikaci.
      expect(z[koloDruhu(sim.s, 'finale').id]).not.toBe(z[kval.id]);
    });
  }

  it('kolo odehrané před zahájením bez času startu neukáže záporné minuty', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: Array(12).fill(2), male: true });
    hrajDo(sim, 'kval');
    spust(sim, (s, c) => P.zahajSoutez(s, c));
    expect(Object.values(zacatkyKol(sim.s)).every((x) => !x.includes('-'))).toBe(true);
  });
});

describe('21 jednotek po kvalifikaci', () => {
  it('6. místo má štítek ROZSTŘELY a boje o postup jdou připravit', () => {
    const sim = novaSim(0, 'tymy', 150, { velikosti: Array(21).fill(4) });
    hrajDo(sim, 'kval');
    const kval = koloDruhu(sim.s, 'kval');
    expect(osudVKole(sim.s, kval, 5).stitek).toBe('ROZSTŘELY');
    spust(sim, (s, c) => P.pripravKolo(s, c, koloDruhu(s, 'boj').id));
    expect(koloDruhu(sim.s, 'boj').stav).toBe('pripraveno');
  });
});
