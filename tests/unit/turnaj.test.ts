// Turnajová logika: postup podle místa v rozjížďce (7 až 24 jednotek) a turnajové celkové pořadí.
import { describe, expect, it } from 'vitest';
import * as P from '../../src/core/prikazy';
import { coBlokujeUzavreni, konecnePoradi, otevreneShody, poradiKola, postupZRozstrelu, slozeniKola, type RadekKonecny } from '../../src/core/poradi';
import type { Kolo } from '../../src/core/types';
import { cislo, hodnoty, idCisla, koloDruhu, novaSim, rozhodniShody, spust, type FunkceSkore, type Sim } from './pomocnik';

/** Skóre bez shod: v každém kole jiné, mezi jednotkami různé. */
const unik: FunkceSkore = (id, k, sim) => hodnoty(10 + ((cislo(sim.s, id) * 37 + k.poradi * 11) % 89));

const kolo = (sim: Sim, druh: Kolo['druh']) => koloDruhu(sim.s, druh);

function priprav(sim: Sim, k: Kolo) {
  const sl = slozeniKola(sim.s, k);
  if (sl.potrebujeLos) {
    spust(sim, (s, c) => P.losujSemifinale(s, c, k.id));
    spust(sim, (s, c) => P.uzamkniLos(s, c, k.id));
  } else spust(sim, (s, c) => P.pripravKolo(s, c, k.id));
}

function hrajRozjizdku(sim: Sim, k: Kolo, i: number, skore: FunkceSkore) {
  const r = sim.s.rozjizdky.filter((x) => x.koloId === k.id && x.typ !== 'shoda')[i];
  spust(sim, (s, c) => P.vyvolejRozjizdku(s, c, r.id));
  sim.h.posun(r.delka * 60000 + 4000);
  const kk = sim.s.kola.find((x) => x.id === k.id)!;
  for (const p of sim.s.pokusy.filter((x) => x.rozjizdkaId === r.id && x.stav === 'nezadano')) {
    spust(sim, (s, c) => P.ulozAZverejni(s, c, p.id, skore(p.jednotkaId, kk, sim)));
  }
}

function dohraj(sim: Sim, druh: Kolo['druh'], skore: FunkceSkore = unik, odRozjizdky = 0) {
  let k = kolo(sim, druh);
  if (k.stav === 'planovano') priprav(sim, k);
  k = kolo(sim, druh);
  const n = sim.s.rozjizdky.filter((x) => x.koloId === k.id && x.typ !== 'shoda').length;
  for (let i = odRozjizdky; i < n; i++) hrajRozjizdku(sim, k, i, skore);
  rozhodniShody(sim, (x) => x);
  spust(sim, (s, c) => P.uzavriKolo(s, c, k.id));
}

const cisla = (sim: Sim, kon: RadekKonecny[], od: number, doo: number) => kon.slice(od, doo).map((r) => cislo(sim.s, r.jednotkaId));
const mnozina = (sim: Sim, kon: RadekKonecny[], od: number, doo: number) => new Set(cisla(sim, kon, od, doo));

/** Vyřazení ve stejném kole: nejdřív podle místa v rozjížďce, pak podle procent. */
function radiTurnajove(sim: Sim, druh: Kolo['druh'], radky: RadekKonecny[]) {
  const pk = poradiKola(sim.s, kolo(sim, druh));
  const m = new Map(pk.skupiny.flatMap((g) => g.radky).map((r) => [r.jednotkaId, r]));
  for (let i = 1; i < radky.length; i++) {
    const a = m.get(radky[i - 1].jednotkaId)!;
    const b = m.get(radky[i].jednotkaId)!;
    expect(a.misto < b.misto || (a.misto === b.misto && (a.skore ?? -1) >= (b.skore ?? -1))).toBe(true);
    expect(radky[i].skore).toBe(b.skore);
  }
}

function zakladniKontrola(sim: Sim) {
  const kon = konecnePoradi(sim.s);
  expect(kon.length).toBe(sim.s.jednotky.length);
  expect(new Set(kon.map((r) => r.jednotkaId)).size).toBe(sim.s.jednotky.length);
  kon.forEach((r, i) => {
    expect(r.misto).toBeLessThanOrEqual(i + 1);
    if (i > 0) expect(r.misto).toBeGreaterThanOrEqual(kon[i - 1].misto);
  });
  return kon;
}

describe('Slatina: 25 lidí ve 12 týmech, první 3 z každé rozjížďky do finále', () => {
  const velikosti = [3, ...Array(11).fill(2)];
  // Rozjížďka 1 (týmy 1 až 6) je mnohem silnější než rozjížďka 2 (7 až 12).
  const kvalSk: FunkceSkore = (id, _k, sim) => {
    const c = cislo(sim.s, id);
    return hodnoty(c <= 6 ? 96 - c : 60 - c);
  };

  it('bez malého finále: postup, figuríny ve finále, pořadí po kvalifikaci i na konci', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti, male: false });
    expect(sim.s.jednotky.reduce((a, j) => a + j.clenu, 0)).toBe(25);
    expect(sim.s.plan!.format).toBe('k12');
    dohraj(sim, 'kval', kvalSk);
    expect(sim.s.rozjizdky.filter((r) => r.koloId === kolo(sim, 'kval').id).map((r) => r.obsazeni.length)).toEqual([6, 6]);

    // Celkové pořadí po kvalifikaci: finalisté podle místa v rozjížďce, pak 4., 5., 6. místa.
    let kon = zakladniKontrola(sim);
    expect(cisla(sim, kon, 0, 12)).toEqual([1, 7, 2, 8, 3, 9, 4, 10, 5, 11, 6, 12]);
    expect(kon.map((r) => r.misto)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
    expect(kon.every((r) => r.faze === 'KVALIFIKACE')).toBe(true);

    // Finále: figurína 1 vítěz rozjížďky 1, 2 vítěz rozjížďky 2, 3 a 4 druzí, 5 a 6 třetí.
    const fin = kolo(sim, 'finale');
    expect(slozeniKola(sim.s, fin).jednotky.map((id) => cislo(sim.s, id))).toEqual([1, 7, 2, 8, 3, 9]);
    priprav(sim, fin);
    const r = sim.s.rozjizdky.find((x) => x.koloId === fin.id)!;
    expect([...r.obsazeni].sort((a, b) => a.figurina - b.figurina).map((o) => cislo(sim.s, o.jednotkaId))).toEqual([1, 7, 2, 8, 3, 9]);
    // Během finále se ukazuje finále, zbytek beze změny.
    hrajRozjizdku(sim, kolo(sim, 'finale'), 0, (id, _k, s) => hodnoty(50 + cislo(s.s, id)));
    kon = zakladniKontrola(sim);
    expect(cisla(sim, kon, 0, 6)).toEqual([9, 8, 7, 3, 2, 1]);
    expect(cisla(sim, kon, 6, 12)).toEqual([4, 10, 5, 11, 6, 12]);
    spust(sim, (s, c) => P.uzavriKolo(s, c, fin.id));
    kon = zakladniKontrola(sim);
    expect(kon.slice(0, 6).every((x) => x.faze === 'FINÁLE')).toBe(true);
    expect(cisla(sim, kon, 6, 12)).toEqual([4, 10, 5, 11, 6, 12]);
    expect(kon.map((x) => x.misto)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
  });

  it('s malým finále: hrají ho 4. až 6. místa, místa 7 až 12 určí malé finále', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti, male: true });
    expect(kolo(sim, 'male')).toBeTruthy();
    dohraj(sim, 'kval', kvalSk);
    const male = kolo(sim, 'male');
    expect(slozeniKola(sim.s, male).jednotky.map((id) => cislo(sim.s, id))).toEqual([4, 10, 5, 11, 6, 12]);
    // Malé finále: nejlepší je 12, výsledky se započítají až po uzavření.
    priprav(sim, male);
    hrajRozjizdku(sim, kolo(sim, 'male'), 0, (id, _k, s) => hodnoty(50 + cislo(s.s, id)));
    let kon = zakladniKontrola(sim);
    expect(cisla(sim, kon, 6, 12)).toEqual([4, 10, 5, 11, 6, 12]);
    spust(sim, (s, c) => P.uzavriKolo(s, c, kolo(sim, 'male').id));
    kon = zakladniKontrola(sim);
    expect(cisla(sim, kon, 0, 6)).toEqual([1, 7, 2, 8, 3, 9]);
    expect(cisla(sim, kon, 6, 12)).toEqual([12, 11, 10, 6, 5, 4]);
    expect(kon.slice(6).every((x) => x.faze === 'MALÉ FINÁLE')).toBe(true);
    dohraj(sim, 'finale');
    kon = zakladniKontrola(sim);
    expect(kon.slice(0, 6).every((x) => x.faze === 'FINÁLE')).toBe(true);
    expect(cisla(sim, kon, 6, 12)).toEqual([12, 11, 10, 6, 5, 4]);
  });

  it('7 až 12 týmů: vždy 6 finalistů, první 3 z každé rozjížďky', () => {
    for (let n = 7; n <= 12; n++) {
      const sim = novaSim(0, 'tymy', 120, { velikosti: Array(n).fill(4), male: false });
      expect(sim.s.plan!.format).toBe('k12');
      dohraj(sim, 'kval');
      const pk = poradiKola(sim.s, kolo(sim, 'kval'));
      expect(pk.skupiny.length).toBe(2);
      const prvni3 = pk.skupiny.flatMap((g) => [...g.radky].sort((a, b) => a.pozice - b.pozice).slice(0, 3).map((r) => r.jednotkaId));
      expect(new Set(slozeniKola(sim.s, kolo(sim, 'finale')).jednotky)).toEqual(new Set(prvni3));
      const kon = zakladniKontrola(sim);
      expect(new Set(kon.slice(0, 6).map((r) => r.jednotkaId))).toEqual(new Set(prvni3));
      radiTurnajove(sim, 'kval', kon.slice(6));
      dohraj(sim, 'finale');
      radiTurnajove(sim, 'kval', zakladniKontrola(sim).slice(6));
    }
  });
});

describe('13 až 18 týmů: první 4 z každé rozjížďky do semifinále', () => {
  it('15 týmů: postup, pořadí mezi koly a konečné pořadí', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: Array(15).fill(4) });
    expect(sim.s.plan!.format).toBe('k24');
    // Rozjížďka 1 (1 až 5) silná: její 5. místo má víc procent než všichni z ostatních rozjížděk.
    dohraj(sim, 'kval', (id, _k, s) => hodnoty(cislo(s.s, id) <= 5 ? 96 - cislo(s.s, id) : 70 - cislo(s.s, id)));
    let kon = zakladniKontrola(sim);
    expect(mnozina(sim, kon, 0, 12)).toEqual(new Set([1, 2, 3, 4, 6, 7, 8, 9, 11, 12, 13, 14]));
    expect(cisla(sim, kon, 12, 15)).toEqual([5, 10, 15]);
    const semi = kolo(sim, 'semi');
    expect(new Set(slozeniKola(sim.s, semi).kandidatiLosu.map((id) => cislo(sim.s, id)))).toEqual(new Set([1, 2, 3, 4, 6, 7, 8, 9, 11, 12, 13, 14]));
    dohraj(sim, 'semi');
    kon = zakladniKontrola(sim);
    expect(kon.slice(0, 6).every((r) => r.faze === 'SEMIFINÁLE')).toBe(true);
    expect(new Set(kon.slice(0, 6).map((r) => r.jednotkaId))).toEqual(new Set(slozeniKola(sim.s, kolo(sim, 'finale')).jednotky));
    radiTurnajove(sim, 'semi', kon.slice(6, 12));
    dohraj(sim, 'finale');
    kon = zakladniKontrola(sim);
    expect(kon.slice(0, 6).every((r) => r.faze === 'FINÁLE')).toBe(true);
    expect(kon.slice(6, 12).every((r) => r.faze === 'SEMIFINÁLE')).toBe(true);
    radiTurnajove(sim, 'semi', kon.slice(6, 12));
    expect(kon.slice(12).every((r) => r.faze === 'KVALIFIKACE')).toBe(true);
    expect(cisla(sim, kon, 12, 15)).toEqual([5, 10, 15]);
  });

  it('13 až 18 týmů: vždy 12 do semifinále', () => {
    for (let n = 13; n <= 18; n++) {
      const sim = novaSim(0, 'tymy', 120, { velikosti: Array(n).fill(4) });
      expect(sim.s.plan!.format).toBe('k24');
      dohraj(sim, 'kval');
      expect(slozeniKola(sim.s, kolo(sim, 'semi')).kandidatiLosu.length).toBe(12);
      dohraj(sim, 'semi');
      dohraj(sim, 'finale');
      const kon = zakladniKontrola(sim);
      radiTurnajove(sim, 'kval', kon.slice(12));
    }
  });
});

describe('Ramirent: 99 lidí ve 24 týmech, pořadí v každé chvíli soutěže', () => {
  it('mezi koly i během kol: kdo postoupil, je nad vyřazenými; vyřazení podle místa v rozjížďce', () => {
    const sim = novaSim(99, 'tymy', 120);
    expect(sim.s.jednotky.length).toBe(24);
    expect(sim.s.plan!.format).toBe('k24p');
    // Rozjížďka 1 (1 až 6) silná, ostatní slabé.
    dohraj(sim, 'kval', (id, _k, s) => hodnoty(cislo(s.s, id) <= 6 ? 96 - cislo(s.s, id) : 70 - cislo(s.s, id)));

    // A: po kvalifikaci, boje ještě nepřipravené.
    let kon = zakladniKontrola(sim);
    expect(cisla(sim, kon, 0, 4)).toEqual([1, 7, 13, 19]);
    expect(mnozina(sim, kon, 0, 16)).toEqual(new Set([1, 2, 3, 4, 7, 8, 9, 10, 13, 14, 15, 16, 19, 20, 21, 22]));
    expect(cisla(sim, kon, 16, 24)).toEqual([5, 11, 17, 23, 6, 12, 18, 24]);
    expect(kon.map((r) => r.misto)).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));

    // Boje o postup: výsledky se započítají až po uzavření.
    const boj = kolo(sim, 'boj');
    priprav(sim, boj);
    hrajRozjizdku(sim, kolo(sim, 'boj'), 0, unik);
    expect(cisla(sim, zakladniKontrola(sim), 16, 24)).toEqual([5, 11, 17, 23, 6, 12, 18, 24]);
    dohraj(sim, 'boj', unik, 1);
    kon = zakladniKontrola(sim);
    const pkb = poradiKola(sim.s, kolo(sim, 'boj'));
    const poz = (i: number) => [...pkb.skupiny[i].radky].sort((a, b) => a.pozice - b.pozice).map((r) => r.jednotkaId);
    expect(kon[16]).toMatchObject({ misto: 17, jednotkaId: poz(0)[0], faze: 'BOJ O 17. MÍSTO' });
    expect(kon[17]).toMatchObject({ misto: 18, jednotkaId: poz(1)[0], faze: 'BOJ O 18. MÍSTO' });
    expect(kon.slice(18, 21).map((r) => r.jednotkaId)).toEqual(poz(0).slice(1));
    expect(kon.slice(21, 24).map((r) => r.jednotkaId)).toEqual(poz(1).slice(1));

    // Nasazení do rozstřelů: vítězové rozjížděk, druzí, třetí, čtvrtí, pak vítězové bojů.
    const roz = kolo(sim, 'rozstrel');
    const nas = slozeniKola(sim.s, roz).jednotky;
    expect(nas.slice(0, 16).map((id) => cislo(sim.s, id))).toEqual([1, 7, 13, 19, 2, 8, 14, 20, 3, 9, 15, 21, 4, 10, 16, 22]);
    expect(nas.slice(16)).toEqual([poz(0)[0], poz(1)[0]]);

    // B: rozstřely připravené bez výsledků, pak jen jeden rozstřel odehraný: pořadí podle nasazení.
    priprav(sim, roz);
    kon = zakladniKontrola(sim);
    expect(kon.slice(0, 18).map((r) => r.jednotkaId)).toEqual(nas);
    expect(kon.map((r) => r.misto)).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
    hrajRozjizdku(sim, kolo(sim, 'rozstrel'), 0, unik);
    expect(zakladniKontrola(sim).slice(0, 18).map((r) => r.jednotkaId)).toEqual(nas);

    // C: po rozstřelech, před losem semifinále.
    dohraj(sim, 'rozstrel', unik, 1);
    kon = zakladniKontrola(sim);
    expect(new Set(kon.slice(0, 12).map((r) => r.jednotkaId))).toEqual(new Set(postupZRozstrelu(sim.s)!));
    expect(kon.slice(0, 12).every((r) => r.faze === 'ROZSTŘEL')).toBe(true);
    radiTurnajove(sim, 'rozstrel', kon.slice(12, 18));
    expect(kon.slice(12, 18).every((r) => r.faze === 'ROZSTŘEL')).toBe(true);
    const pkr = poradiKola(sim.s, kolo(sim, 'rozstrel'));
    const mistoR = (id: string) => pkr.skupiny.flatMap((g) => g.radky).find((r) => r.jednotkaId === id)!.misto;
    expect(kon.slice(12, 15).every((r) => mistoR(r.jednotkaId) === 5)).toBe(true);
    expect(kon.slice(15, 18).every((r) => mistoR(r.jednotkaId) === 6)).toBe(true);

    // C: po semifinále, před finále.
    dohraj(sim, 'semi');
    kon = zakladniKontrola(sim);
    const finalisti = slozeniKola(sim.s, kolo(sim, 'finale')).jednotky;
    expect(new Set(kon.slice(0, 6).map((r) => r.jednotkaId))).toEqual(new Set(finalisti));
    radiTurnajove(sim, 'semi', kon.slice(6, 12));
    const pks = poradiKola(sim.s, kolo(sim, 'semi'));
    const mistoS = (id: string) => pks.skupiny.flatMap((g) => g.radky).find((r) => r.jednotkaId === id)!.misto;
    expect(kon.slice(6, 12).map((r) => mistoS(r.jednotkaId))).toEqual([4, 4, 5, 5, 6, 6]);

    // Konec.
    dohraj(sim, 'finale');
    kon = zakladniKontrola(sim);
    expect(sim.s.ukonceno).not.toBeNull();
    expect(kon.map((r) => r.misto)).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
    expect(kon.slice(0, 6).every((r) => r.faze === 'FINÁLE')).toBe(true);
    expect(kon.slice(6, 12).map((r) => mistoS(r.jednotkaId))).toEqual([4, 4, 5, 5, 6, 6]);
    expect(kon.slice(12, 15).every((r) => mistoR(r.jednotkaId) === 5)).toBe(true);
    expect(kon.slice(15, 18).every((r) => mistoR(r.jednotkaId) === 6)).toBe(true);
    expect(kon.slice(18, 24).map((r) => r.jednotkaId)).toEqual([...poz(0).slice(1), ...poz(1).slice(1)]);
  });
});

describe('25 až 48 týmů zůstává podle procent', () => {
  it('30 týmů: 18 nejlepších do rozstřelů, po rozstřelech semifinalisté nahoře', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: Array(30).fill(4) });
    expect(sim.s.plan!.format).toBe('k48');
    dohraj(sim, 'kval');
    let kon = zakladniKontrola(sim);
    const roz = kolo(sim, 'rozstrel');
    expect(new Set(kon.slice(0, 18).map((r) => r.jednotkaId))).toEqual(new Set(slozeniKola(sim.s, roz).jednotky));
    dohraj(sim, 'rozstrel');
    kon = zakladniKontrola(sim);
    expect(new Set(kon.slice(0, 12).map((r) => r.jednotkaId))).toEqual(new Set(postupZRozstrelu(sim.s)!));
    radiTurnajove(sim, 'rozstrel', kon.slice(12, 18));
    dohraj(sim, 'semi');
    dohraj(sim, 'finale');
    kon = zakladniKontrola(sim);
    radiTurnajove(sim, 'semi', kon.slice(6, 12));
    radiTurnajove(sim, 'rozstrel', kon.slice(12, 18));
    expect(idCisla(sim.s, 1)).toBeTruthy();
  });
});

describe('Opravy po auditu', () => {
  it('druhý pokus kvalifikace: do jeho uzavření platí 1. kvalifikace (místo v rozjížďce, pak procenta)', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: [3, ...Array(11).fill(2)], male: false, kval2: true });
    // Rozjížďka 1 (1 až 6) silná, rozjížďka 2 (7 až 12) slabá.
    const sk: FunkceSkore = (id, _k, sim) => {
      const c = cislo(sim.s, id);
      return hodnoty(c <= 6 ? 96 - c : 60 - c);
    };
    const poKval = [1, 7, 2, 8, 3, 9, 4, 10, 5, 11, 6, 12];
    // Během 1. kvalifikace i po jejím uzavření podle místa v rozjížďce.
    const k1 = kolo(sim, 'kval');
    priprav(sim, k1);
    hrajRozjizdku(sim, k1, 0, sk);
    hrajRozjizdku(sim, k1, 1, sk);
    expect(cisla(sim, zakladniKontrola(sim), 0, 12)).toEqual(poKval);
    dohraj(sim, 'kval', sk, 2);
    expect(kolo(sim, 'kval').stav).toBe('uzavreno');
    expect(cisla(sim, zakladniKontrola(sim), 0, 12)).toEqual(poKval);
    // 2. pokus běží: jeho výsledky se do uzavření nepočítají.
    const k2 = kolo(sim, 'kval2');
    priprav(sim, k2);
    hrajRozjizdku(sim, k2, 1, (id, k, sim) => (cislo(sim.s, id) === 12 ? hodnoty(99) : sk(id, k, sim)));
    expect(cisla(sim, zakladniKontrola(sim), 0, 12)).toEqual(poKval);
    // Po uzavření platí lepší z obou pokusů: 12 vyhraje rozjížďku 2 s 99 %, oba vítězové rozjížděk nahoře.
    hrajRozjizdku(sim, kolo(sim, 'kval2'), 0, sk);
    rozhodniShody(sim, (x) => x);
    spust(sim, (s, c) => P.uzavriKolo(s, c, k2.id));
    const kon = zakladniKontrola(sim);
    expect(cisla(sim, kon, 0, 2)).toEqual([12, 1]);
  });

  it('19 až 24 týmů: shoda 1. a 2. místa v rozjížďce se rozhoduje, protože mění nasazení do rozstřelů', () => {
    const sim = novaSim(99, 'tymy', 120);
    const sk: FunkceSkore = (id, _k, sim) => {
      const c = cislo(sim.s, id);
      return hodnoty(c === 1 || c === 2 ? 90 : 20 + c);
    };
    const k = kolo(sim, 'kval');
    priprav(sim, k);
    for (let i = 0; i < 4; i++) hrajRozjizdku(sim, k, i, sk);
    expect(coBlokujeUzavreni(sim.s, kolo(sim, 'kval'))).not.toEqual([]);
    const sh = otevreneShody(sim.s);
    expect(sh.map((x) => new Set(x.jednotky.map((id) => cislo(sim.s, id))))).toEqual([new Set([1, 2])]);
    spust(sim, (s, c) => P.rozhodniShodu(s, c, sh[0], [idCisla(s, 2), idCisla(s, 1)], 'hloubka', ''));
    const m = new Map(poradiKola(sim.s, kolo(sim, 'kval')).skupiny[0].radky.map((r) => [cislo(sim.s, r.jednotkaId), r.misto]));
    expect([m.get(2), m.get(1)]).toEqual([1, 2]);
    expect(coBlokujeUzavreni(sim.s, kolo(sim, 'kval'))).toEqual([]);
  });

  it('13 až 18 týmů: shoda uvnitř prvních 4 se rozhoduje jen při rozdělení do semifinále hadem', () => {
    const sk: FunkceSkore = (id, _k, sim) => {
      const c = cislo(sim.s, id);
      return hodnoty(c === 1 || c === 2 ? 90 : 20 + c);
    };
    for (const zpusob of ['los', 'had'] as const) {
      const sim = novaSim(0, 'tymy', 120, { velikosti: Array(15).fill(4) });
      if (zpusob === 'had') spust(sim, (s, c) => P.zmenNastaveni(s, c, { semifinaleZpusob: 'had' }));
      const k = kolo(sim, 'kval');
      priprav(sim, k);
      for (let i = 0; i < 3; i++) hrajRozjizdku(sim, k, i, sk);
      expect(otevreneShody(sim.s).length).toBe(zpusob === 'had' ? 1 : 0);
    }
  });
});

describe('Vypuštění 2. pokusu kvalifikace', () => {
  it('shoda na hranici postupu z 1. kvalifikace se po vypuštění 2. pokusu musí rozhodnout', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: [3, ...Array(11).fill(2)], male: false, kval2: true });
    // Rozjížďka 1: 90, 80, 70, 70, 60, 50 (shoda 3. a 4. místa), rozjížďka 2: 40 + číslo.
    const sk: FunkceSkore = (id, _k, sim) => {
      const c = cislo(sim.s, id);
      return hodnoty(c <= 6 ? [90, 80, 70, 70, 60, 50][c - 1] : 40 + c);
    };
    dohraj(sim, 'kval', sk);
    expect(kolo(sim, 'kval').stav).toBe('uzavreno');
    spust(sim, (s, c) => P.vypustKolo(s, c, kolo(sim, 'kval2').id));
    expect(kolo(sim, 'kval').stav).toBe('pripraveno');
    const sh = otevreneShody(sim.s);
    expect(sh.map((x) => new Set(x.jednotky.map((id) => cislo(sim.s, id))))).toEqual([new Set([3, 4])]);
    expect(slozeniKola(sim.s, kolo(sim, 'finale')).ok).toBe(false);
    spust(sim, (s, c) => P.rozhodniShodu(s, c, sh[0], [idCisla(s, 4), idCisla(s, 3)], 'hloubka', ''));
    spust(sim, (s, c) => P.uzavriKolo(s, c, kolo(sim, 'kval').id));
    const fin = slozeniKola(sim.s, kolo(sim, 'finale'));
    expect(fin.ok).toBe(true);
    expect(fin.jednotky.map((id) => cislo(sim.s, id)).sort((a, b) => a - b)).toEqual([1, 2, 4, 10, 11, 12]);
    const kon = zakladniKontrola(sim);
    expect(cisla(sim, kon, 0, 6)).toEqual([1, 12, 2, 11, 4, 10]);
  });

  it('bez shody na hranici zůstane 1. kvalifikace po vypuštění 2. pokusu uzavřená', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: [3, ...Array(11).fill(2)], male: false, kval2: true });
    dohraj(sim, 'kval');
    spust(sim, (s, c) => P.vypustKolo(s, c, kolo(sim, 'kval2').id));
    expect(kolo(sim, 'kval').stav).toBe('uzavreno');
  });
});
