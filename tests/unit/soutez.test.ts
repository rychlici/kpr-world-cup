import { describe, expect, it } from 'vitest';
import { casyRozjizdky, stavRozjizdky } from '../../src/core/casovac';
import { pokynFigurin } from '../../src/core/konstanty';
import * as P from '../../src/core/prikazy';
import {
  aktivniKola, coBlokujeUzavreni, konecnePoradi, kvalVysledek, otevreneShody, poradiKola, rozdelHadem, slozeniKola, tabulkaLigy, vyrovnaneRozjizdky,
} from '../../src/core/poradi';
import { vysledekRozstrelu, ZOBRAZIT_VYSLEDEK_ROZSTRELU_MS } from '../../src/core/rozstrel';
import { stavVyhlaseni } from '../../src/core/vyhlaseni';
import { urciZobrazeni } from '../../src/core/zobrazeni';
import { cislo, hodnoty, idCisla, koloDruhu, novaSim, odehrajCelou, odehrajKolo, rozhodniShody, spust, type FunkceSkore } from './pomocnik';

const ruzne: FunkceSkore = (id, kolo, sim) => hodnoty(30 + ((cislo(sim.s, id) * 7 + kolo.poradi * 13) % 61));

describe('vyrovnané rozjížďky a had', () => {
  const ids = (n: number) => Array.from({ length: n }, (_, i) => String(i + 1));
  it('14 jednotek = 5, 5, 4', () => expect(vyrovnaneRozjizdky(ids(14)).map((g) => g.length)).toEqual([5, 5, 4]));
  it('25 jednotek = 5 po 5', () => expect(vyrovnaneRozjizdky(ids(25)).map((g) => g.length)).toEqual([5, 5, 5, 5, 5]));
  it('7 jednotek = 4, 3', () => expect(vyrovnaneRozjizdky(ids(7)).map((g) => g.length)).toEqual([4, 3]));
  it('48 jednotek = 8 po 6', () => expect(vyrovnaneRozjizdky(ids(48)).every((g) => g.length === 6)).toBe(true));
  it('rozstřely hadem podle zadání', () => {
    const g = rozdelHadem(ids(18), 3);
    expect(g[0]).toEqual(['1', '6', '7', '12', '13', '18']);
    expect(g[1]).toEqual(['2', '5', '8', '11', '14', '17']);
    expect(g[2]).toEqual(['3', '4', '9', '10', '15', '16']);
  });
});

describe('celá simulovaná soutěž', () => {
  it('25 lidí (6 týmů), liga od založení po konečné pořadí', () => {
    const sim = novaSim(25, 'tymy', 60);
    expect(sim.s.plan!.format).toBe('liga');
    expect(sim.s.jednotky.length).toBe(6);
    odehrajCelou(sim, ruzne);
    expect(sim.s.ukonceno).not.toBeNull();
    const kon = konecnePoradi(sim.s);
    expect(kon.length).toBe(6);
    expect(kon.map((r) => r.misto)).toEqual([1, 2, 3, 4, 5, 6]);
    // součet bodů: 3 kola po 6 + 5 + ... + 1 = 21 bodů na kolo
    expect(kon.reduce((a, r) => a + (r.body ?? 0), 0)).toBe(63);
    // figuríny se mezi koly točí
    const kola = aktivniKola(sim.s);
    const fig = (koloId: string, id: string) =>
      sim.s.rozjizdky.find((r) => r.koloId === koloId)!.obsazeni.find((o) => o.jednotkaId === id)!.figurina;
    const prvni = sim.s.jednotky[0].id;
    expect(new Set(kola.map((k) => fig(k.id, prvni))).size).toBe(3);
  });

  it('24 týmů (110 lidí): první 4 z rozjížďky, boje o 17. a 18. místo, 3 rozstřely, semifinále, finále', () => {
    const sim = novaSim(110, 'tymy', 120);
    expect(sim.s.jednotky.length).toBe(24);
    expect(sim.s.plan!.format).toBe('k24p');
    odehrajCelou(sim, ruzne);
    expect(sim.s.ukonceno).not.toBeNull();
    const poz = (g: { radky: { pozice: number; jednotkaId: string }[] }) => [...g.radky].sort((a, b) => a.pozice - b.pozice).map((r) => r.jednotkaId);

    const kval = koloDruhu(sim.s, 'kval');
    expect(sim.s.rozjizdky.filter((r) => r.koloId === kval.id).map((r) => r.obsazeni.length)).toEqual([6, 6, 6, 6]);
    const pk = poradiKola(sim.s, kval);
    expect(pk.skupiny.map((g) => g.nazev)).toEqual(['ROZJÍŽĎKA 1', 'ROZJÍŽĎKA 2', 'ROZJÍŽĎKA 3', 'ROZJÍŽĎKA 4']);
    const prvni4 = pk.skupiny.flatMap((g) => poz(g).slice(0, 4));
    const pate = pk.skupiny.map((g) => poz(g)[4]);
    const seste = pk.skupiny.map((g) => poz(g)[5]);

    // Boje o postup: CPR Game na figurínách 1 až 4.
    const boj = koloDruhu(sim.s, 'boj');
    expect(boj.skupiny).toEqual([pate, seste]);
    const rb = sim.s.rozjizdky.filter((r) => r.koloId === boj.id && r.typ !== 'shoda');
    expect(rb.map((r) => r.nazev)).toEqual(['BOJ O 17. MÍSTO', 'BOJ O 18. MÍSTO']);
    expect(rb.every((r) => r.rezimQcpr === 'hra')).toBe(true);
    expect(rb.map((r) => r.obsazeni.map((o) => o.figurina))).toEqual([[1, 2, 3, 4], [1, 2, 3, 4]]);
    const pkb = poradiKola(sim.s, boj);
    const v17 = poz(pkb.skupiny[0])[0];
    const v18 = poz(pkb.skupiny[1])[0];

    // Rozstřely: 16 přímo + 2 vítězové, hadem; 17. nasazený jde do rozstřelu 2, 18. do rozstřelu 1.
    const roz = koloDruhu(sim.s, 'rozstrel');
    expect(new Set(roz.jednotky)).toEqual(new Set([...prvni4, v17, v18]));
    expect(roz.skupiny.map((g) => g.length)).toEqual([6, 6, 6]);
    expect(roz.skupiny[1]).toContain(v17);
    expect(roz.skupiny[0]).toContain(v18);
    // Nasazení: nejdřív podle místa v rozjížďce, pak podle procent z kvalifikace.
    const kvalSk = (id: string) => kvalVysledek(sim.s, id)!.hodnoty.celkem!;
    const mistoVR = (id: string) => pk.skupiny.flatMap((g) => g.radky).find((r) => r.jednotkaId === id)!.misto;
    const nasazeni = [...prvni4].sort((a, b) => mistoVR(a) - mistoVR(b) || kvalSk(b) - kvalSk(a));
    expect(roz.skupiny[0][0]).toBe(nasazeni[0]);
    expect(roz.skupiny[1][0]).toBe(nasazeni[1]);
    expect(roz.skupiny[2][0]).toBe(nasazeni[2]);

    const semi = koloDruhu(sim.s, 'semi');
    expect(semi.jednotky.length).toBe(12);
    const fin = koloDruhu(sim.s, 'finale');
    expect(fin.jednotky.length).toBe(6);

    const kon = konecnePoradi(sim.s);
    expect(kon.length).toBe(24);
    expect(kon.slice(0, 6).every((r) => r.faze === 'FINÁLE')).toBe(true);
    expect(kon.slice(6, 12).every((r) => r.faze === 'SEMIFINÁLE')).toBe(true);
    expect(kon.slice(12, 18).every((r) => r.faze === 'ROZSTŘEL')).toBe(true);
    expect(kon.slice(18, 21).every((r) => r.faze === 'BOJ O 17. MÍSTO')).toBe(true);
    expect(kon.slice(21).every((r) => r.faze === 'BOJ O 18. MÍSTO')).toBe(true);
    expect(kon.map((r) => r.misto)).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
  });

  it('24 týmů (99 lidí): po bojích o postup jsou vítězové na 17. a 18. místě bez ohledu na procenta z CPR Game', () => {
    const sim = novaSim(99, 'tymy', 120);
    expect(sim.s.jednotky.length).toBe(24);
    expect(sim.s.plan!.format).toBe('k24p');
    let n = 0;
    const kval = koloDruhu(sim.s, 'kval');
    odehrajKolo(sim, kval, () => hodnoty(40 + n++));
    spust(sim, (s, c) => P.uzavriKolo(s, c, kval.id));
    const poz = (g: { radky: { pozice: number; jednotkaId: string }[] }) => [...g.radky].sort((a, b) => a.pozice - b.pozice).map((r) => r.jednotkaId);
    const pk = poradiKola(sim.s, koloDruhu(sim.s, 'kval'));
    const prvni4 = pk.skupiny.flatMap((g) => poz(g).slice(0, 4));
    expect(prvni4.length).toBe(16);

    // V bojích mají všichni víc procent než kdokoliv v kvalifikaci.
    let m = 0;
    const boj = koloDruhu(sim.s, 'boj');
    odehrajKolo(sim, boj, () => hodnoty(99 - m++));
    const behem = konecnePoradi(sim.s);
    expect(new Set(behem.slice(0, 16).map((r) => r.jednotkaId))).toEqual(new Set(prvni4));
    spust(sim, (s, c) => P.uzavriKolo(s, c, boj.id));

    const pkb = poradiKola(sim.s, koloDruhu(sim.s, 'boj'));
    const v17 = poz(pkb.skupiny[0])[0];
    const v18 = poz(pkb.skupiny[1])[0];
    const kon = konecnePoradi(sim.s);
    expect(kon.length).toBe(24);
    expect(kon.map((r) => r.misto)).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
    expect(new Set(kon.slice(0, 16).map((r) => r.jednotkaId))).toEqual(new Set(prvni4));
    expect(kon.slice(0, 16).every((r) => r.faze === 'KVALIFIKACE')).toBe(true);
    expect(kon[16]).toMatchObject({ misto: 17, jednotkaId: v17, faze: 'BOJ O 17. MÍSTO' });
    expect(kon[17]).toMatchObject({ misto: 18, jednotkaId: v18, faze: 'BOJ O 18. MÍSTO' });
    expect(kon.slice(18, 21).every((r) => r.faze === 'BOJ O 17. MÍSTO')).toBe(true);
    expect(kon.slice(21).every((r) => r.faze === 'BOJ O 18. MÍSTO')).toBe(true);

    // Nasazení do rozstřelů se nemění: 16 přímo podle kvalifikace, pak vítěz boje o 17. a o 18. místo.
    const roz = koloDruhu(sim.s, 'rozstrel');
    expect(slozeniKola(sim.s, roz).jednotky.slice(16)).toEqual([v17, v18]);
  });

  it('22 týmů: boj o 18. místo jen ze dvou rozjížděk, kdo je sám, postupuje bez boje', () => {
    const sim = novaSim(0, 'tymy', 200, { velikosti: Array(22).fill(4) });
    expect(sim.s.plan!.format).toBe('k24p');
    odehrajCelou(sim, ruzne);
    const boj = koloDruhu(sim.s, 'boj');
    expect(boj.skupiny.map((g) => g.length)).toEqual([4, 2]);
    expect(koloDruhu(sim.s, 'rozstrel').jednotky.length).toBe(18);
    const sim2 = novaSim(0, 'tymy', 200, { velikosti: Array(21).fill(4) });
    odehrajCelou(sim2, ruzne);
    expect(koloDruhu(sim2.s, 'boj').skupiny.map((g) => g.length)).toEqual([4]);
    expect(koloDruhu(sim2.s, 'rozstrel').jednotky.length).toBe(18);
    expect(sim2.s.ukonceno).not.toBeNull();
  });

  it('24 týmů: shoda 2. a 3. místa v rozjížďce blokuje (mění nasazení), shoda v nasazení do rozstřelů rozhodne lektor', () => {
    const sim = novaSim(110, 'tymy', 120);
    const sk: Record<number, number> = {};
    for (let c = 1; c <= 24; c++) sk[c] = 30 + c;
    sk[3] = 60; sk[2] = 60; // shoda 2. a 3. místa nemění postup, ale mění nasazení (druhý, nebo třetí z rozjížďky)
    sk[1] = 95; sk[7] = 95; // nejlepší z rozjížďky 1 a 2 mají stejné procento
    const kval = koloDruhu(sim.s, 'kval');
    odehrajKolo(sim, kval, (id) => hodnoty(sk[cislo(sim.s, id)]));
    // Rozjížďka 1 = čísla 1 až 6: 1 (95), 2 a 3 (60), 6, 5, 4 → shodu 2. a 3. místa je nutné rozhodnout.
    expect(coBlokujeUzavreni(sim.s, koloDruhu(sim.s, 'kval'))).not.toEqual([]);
    const sh = otevreneShody(sim.s);
    expect(sh.map((x) => new Set(x.jednotky))).toEqual([new Set([idCisla(sim.s, 2), idCisla(sim.s, 3)])]);
    spust(sim, (s, c) => P.rozhodniShodu(s, c, sh[0], [idCisla(sim.s, 3), idCisla(sim.s, 2)], 'hloubka', ''));
    expect(coBlokujeUzavreni(sim.s, koloDruhu(sim.s, 'kval'))).toEqual([]);
    spust(sim, (s, c) => P.uzavriKolo(s, c, kval.id));
    const boj = koloDruhu(sim.s, 'boj');
    odehrajKolo(sim, boj, ruzne);
    spust(sim, (s, c) => P.uzavriKolo(s, c, boj.id));
    const roz = koloDruhu(sim.s, 'rozstrel');
    expect(slozeniKola(sim.s, roz).ok).toBe(false);
    const nas = otevreneShody(sim.s).filter((x) => x.kontext === 'nasazeni');
    expect(nas.map((x) => new Set(x.jednotky))).toEqual([new Set([idCisla(sim.s, 1), idCisla(sim.s, 7)])]);
    spust(sim, (s, c) => P.rozhodniShodu(s, c, nas[0], [idCisla(sim.s, 7), idCisla(sim.s, 1)], 'hloubka', ''));
    const sl = slozeniKola(sim.s, roz);
    expect(sl.ok).toBe(true);
    expect(sl.skupiny[0][0]).toBe(idCisla(sim.s, 7));
    expect(sl.skupiny[1][0]).toBe(idCisla(sim.s, 1));
    // 3 je druhý z rozjížďky 1, 2 je třetí: v konečném pořadí 3 před 2.
    const kp = konecnePoradi(sim.s).map((r) => cislo(sim.s, r.jednotkaId));
    expect(kp.indexOf(3)).toBeLessThan(kp.indexOf(2));
  });

  it('24 týmů: shoda v nasazení do rozstřelů jde rozhodnout rozstřelem, výsledky jdou zapsat i po uzavření kvalifikace', () => {
    const sim = novaSim(110, 'tymy', 120);
    const sk: Record<number, number> = {};
    for (let c = 1; c <= 24; c++) sk[c] = 30 + c;
    sk[1] = 95; sk[7] = 95;
    const kval = koloDruhu(sim.s, 'kval');
    odehrajKolo(sim, kval, (id) => hodnoty(sk[cislo(sim.s, id)]));
    spust(sim, (s, c) => P.uzavriKolo(s, c, kval.id));
    const boj = koloDruhu(sim.s, 'boj');
    odehrajKolo(sim, boj, ruzne);
    spust(sim, (s, c) => P.uzavriKolo(s, c, boj.id));
    const o = otevreneShody(sim.s).find((x) => x.kontext === 'nasazeni')!;
    spust(sim, (s, c) => P.zalozRozstrelZeShody(s, c, o));
    const r = sim.s.rozjizdky.find((x) => x.typ === 'shoda')!;
    spust(sim, (s, c) => P.vyvolejRozjizdku(s, c, r.id));
    sim.h.posun(65000);
    for (const p of sim.s.pokusy.filter((x) => x.rozjizdkaId === r.id)) {
      spust(sim, (s, c) => P.ulozAZverejni(s, c, p.id, hodnoty(cislo(s, p.jednotkaId) === 7 ? 88 : 77)));
    }
    spust(sim, (s, c) => P.potvrdRozstrel(s, c, r.id));
    const sl = slozeniKola(sim.s, koloDruhu(sim.s, 'rozstrel'));
    expect(sl.ok).toBe(true);
    expect(sl.skupiny[0][0]).toBe(idCisla(sim.s, 7));
    // Výsledek rozstřelu: pořadí, procenta a kam kdo jde. Obrazovka ho krátce ukáže.
    const v0 = sim.s.obrazovka.vysledekShody!;
    const v = vysledekRozstrelu(sim.s, v0.shodaId, v0.krok)!;
    expect(v.znovuShoda).toBe(false);
    expect(v.radky.map((x) => [cislo(sim.s, x.id), x.misto, x.celkem, x.dale])).toEqual([
      [7, 1, 88, 'ROZSTŘEL 1'],
      [1, 2, 77, 'ROZSTŘEL 2'],
    ]);
    expect(urciZobrazeni(sim.s, sim.h.t).rezim).toBe('shoda');
    sim.h.posun(ZOBRAZIT_VYSLEDEK_ROZSTRELU_MS + 1000);
    expect(urciZobrazeni(sim.s, sim.h.t).rezim).not.toBe('shoda');
  });

  it('24 týmů: shoda na hranici 4. a 5. místa v rozjížďce musí rozhodnout lektor', () => {
    const sim = novaSim(110, 'tymy', 120);
    const kval = koloDruhu(sim.s, 'kval');
    // rozjížďka 1: 1..6, skóre 90 - číslo, ale 4. a 5. stejně
    odehrajKolo(sim, kval, (id) => {
      const c = cislo(sim.s, id);
      return hodnoty(c === 4 || c === 5 ? 70 : 90 - c);
    });
    const duvody = coBlokujeUzavreni(sim.s, koloDruhu(sim.s, 'kval'));
    expect(duvody.join(' ')).toContain('Nevyřešené shody: 1');
  });

  it('30 týmů: 18 do rozstřelů hadem, 4 z každého, semifinále, finále', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: Array(30).fill(4) });
    expect(sim.s.plan!.format).toBe('k48');
    odehrajCelou(sim, ruzne);
    const kval = koloDruhu(sim.s, 'kval');
    const roz = koloDruhu(sim.s, 'rozstrel');
    const kvalPor = poradiKola(sim.s, kval).skupiny[0].radky.sort((a, b) => a.pozice - b.pozice).map((r) => r.jednotkaId);
    expect(roz.jednotky.length).toBe(18);
    expect(roz.skupiny[0]).toEqual([0, 5, 6, 11, 12, 17].map((p) => kvalPor[p]));
    expect(roz.skupiny[1]).toEqual([1, 4, 7, 10, 13, 16].map((p) => kvalPor[p]));
    expect(roz.skupiny[2]).toEqual([2, 3, 8, 9, 14, 15].map((p) => kvalPor[p]));
    const semi = koloDruhu(sim.s, 'semi');
    expect(semi.jednotky.length).toBe(12);
    const pkR = poradiKola(sim.s, roz);
    for (const g of pkR.skupiny) {
      const top4 = [...g.radky].sort((a, b) => a.pozice - b.pozice).slice(0, 4).map((r) => r.jednotkaId);
      expect(top4.every((id) => semi.jednotky.includes(id))).toBe(true);
    }
    expect(koloDruhu(sim.s, 'finale').jednotky.length).toBe(6);
    const kon = konecnePoradi(sim.s);
    expect(kon.length).toBe(30);
    expect(kon.filter((r) => r.faze === 'ROZSTŘEL').length).toBe(6);
    expect(kon.filter((r) => r.faze === 'KVALIFIKACE').length).toBe(12);
  });

  it('12 týmů: finále šesti nejlepších a malé finále ostatních', () => {
    const sim = novaSim(50, 'tymy', 120);
    expect(sim.s.plan!.format).toBe('k12');
    odehrajCelou(sim, ruzne);
    expect(koloDruhu(sim.s, 'finale').jednotky.length).toBe(6);
    expect(koloDruhu(sim.s, 'male').jednotky.length).toBe(6);
    const kon = konecnePoradi(sim.s);
    expect(kon.slice(6).every((r) => r.faze === 'MALÉ FINÁLE')).toBe(true);
  });

  it('druhý kvalifikační pokus: počítá se lepší výsledek', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: Array(8).fill(4), kval2: true });
    const kval = koloDruhu(sim.s, 'kval');
    const kval2 = koloDruhu(sim.s, 'kval2');
    // jednotka 8 je v 1. pokusu nejhorší, ve 2. nejlepší
    const sk: FunkceSkore = (id, k, s) => {
      const c = cislo(s.s, id);
      if (k.id === kval.id) return hodnoty(c === 8 ? 10 : 50 + c);
      if (k.id === kval2.id) return hodnoty(c === 8 ? 99 : 20 + c);
      return hodnoty(50 + c);
    };
    odehrajCelou(sim, sk);
    expect(koloDruhu(sim.s, 'finale').jednotky).toContain(idCisla(sim.s, 8));
  });
});

describe('shody', () => {
  const sShodou = (poziceShody: [number, number]) => {
    // 8 jednotek, k12; jednotky na zadaných pozicích mají stejné skóre
    const sim = novaSim(0, 'tymy', 120, { velikosti: Array(8).fill(4), male: false });
    const kval = koloDruhu(sim.s, 'kval');
    const skore = [90, 85, 80, 75, 70, 65, 60, 55];
    skore[poziceShody[1]] = skore[poziceShody[0]];
    odehrajKolo(sim, kval, (id, _k, s) => hodnoty(skore[cislo(s.s, id) - 1], { hloubka: 50 + cislo(s.s, id) }));
    return { sim, kval: sim.s.kola.find((k) => k.id === kval.id)! };
  };

  it('shoda na hranici postupu blokuje uzavření kola', () => {
    // 8 jednotek: rozjížďka 1 = 1 až 4, rozjížďka 2 = 5 až 8; z každé první 3. Shoda 7 a 8 je o 3. místo v rozjížďce 2.
    const { sim, kval } = sShodou([6, 7]);
    const o = otevreneShody(sim.s);
    expect(o.length).toBe(1);
    expect(o[0].jednotky.map((id) => cislo(sim.s, id)).sort()).toEqual([7, 8]);
    expect(coBlokujeUzavreni(sim.s, kval).join(' ')).toContain('Nevyřešené shody');
    expect(() => spust(sim, (s, c) => P.uzavriKolo(s, c, kval.id))).toThrow(P.ChybaPrikazu);
    // lektor rozhodne podle hloubky: 8 je lepší
    spust(sim, (s, c) => P.rozhodniShodu(s, c, o[0], [idCisla(s, 8), idCisla(s, 7)], 'hloubka', 'vyšší hloubka'));
    expect(otevreneShody(sim.s).length).toBe(0);
    spust(sim, (s, c) => P.uzavriKolo(s, c, kval.id));
    const fin = koloDruhu(sim.s, 'finale');
    expect(slozeniKola(sim.s, fin).jednotky).toContain(idCisla(sim.s, 8));
    expect(slozeniKola(sim.s, fin).jednotky).not.toContain(idCisla(sim.s, 7));
    // záznam rozhodnutí
    const sh = sim.s.shody[0];
    expect(sh.kroky[0]).toMatchObject({ typ: 'lektor', parametr: 'hloubka', kdo: 'Test', poznamka: 'vyšší hloubka' });
    expect(Object.keys(sh.kroky[0].hodnoty).length).toBe(2);
    expect(sim.historie.some((h) => h.akce === 'SHODA rozhodnuta lektorem')).toBe(true);
  });

  it('shoda uvnitř postupujících neblokuje (sdílené místo)', () => {
    const { sim, kval } = sShodou([1, 2]);
    expect(otevreneShody(sim.s).length).toBe(0);
    const g = poradiKola(sim.s, kval).skupiny[0];
    expect(g.shody.length).toBe(1);
    expect(g.shody[0].relevantni).toBe(false);
    expect(g.radky.filter((r) => r.sdilene).map((r) => r.misto)).toEqual([2, 2]);
    expect(coBlokujeUzavreni(sim.s, kval)).toEqual([]);
  });

  it('rozhodnutí vyžaduje parametr nebo poznámku', () => {
    const { sim } = sShodou([6, 7]);
    const o = otevreneShody(sim.s)[0];
    expect(() => P.rozhodniShodu(sim.s, sim.h.ctx(), o, [...o.jednotky], null, '')).toThrow(P.ChybaPrikazu);
  });

  it('shoda ve finále: rozstřel, znovu shoda, opakovaný rozstřel', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: Array(8).fill(4), male: false });
    const kval = koloDruhu(sim.s, 'kval');
    odehrajKolo(sim, kval, (id, _k, s) => hodnoty(50 + cislo(s.s, id)));
    spust(sim, (s, c) => P.uzavriKolo(s, c, kval.id));
    const fin = koloDruhu(sim.s, 'finale');
    // ve finále mají jednotky 7 a 8 stejné skóre
    odehrajKolo(sim, fin, (id, _k, s) => hodnoty(cislo(s.s, id) >= 7 ? 95 : 60 + cislo(s.s, id)));
    let o = otevreneShody(sim.s);
    expect(o.length).toBe(1);
    expect(o[0].kontext).toBe('finale');
    // lektor nerozhodne, založí rozstřel
    spust(sim, (s, c) => P.zalozRozstrelZeShody(s, c, o[0]));
    const r1 = sim.s.rozjizdky.find((r) => r.typ === 'shoda')!;
    expect(r1.delka).toBe(1);
    expect(r1.obsazeni.length).toBe(2);
    expect(() => P.zalozRozstrelZeShody(sim.s, sim.h.ctx(), o[0])).toThrow(P.ChybaPrikazu);
    spust(sim, (s, c) => P.vyvolejRozjizdku(s, c, r1.id));
    for (const p of sim.s.pokusy.filter((x) => x.rozjizdkaId === r1.id)) {
      spust(sim, (s, c) => P.ulozAZverejni(s, c, p.id, hodnoty(80)));
    }
    spust(sim, (s, c) => P.potvrdRozstrel(s, c, r1.id));
    const v1 = sim.s.obrazovka.vysledekShody!;
    expect(vysledekRozstrelu(sim.s, v1.shodaId, v1.krok)!.znovuShoda).toBe(true);
    o = otevreneShody(sim.s);
    expect(o.length).toBe(1); // znovu shoda
    expect(coBlokujeUzavreni(sim.s, sim.s.kola.find((k) => k.id === fin.id)!).join(' ')).toContain('shody');
    spust(sim, (s, c) => P.zalozRozstrelZeShody(s, c, o[0]));
    const r2 = sim.s.rozjizdky.filter((r) => r.typ === 'shoda')[1];
    for (const p of sim.s.pokusy.filter((x) => x.rozjizdkaId === r2.id)) {
      spust(sim, (s, c) => P.ulozAZverejni(s, c, p.id, hodnoty(cislo(s, p.jednotkaId) === 7 ? 90 : 70)));
    }
    spust(sim, (s, c) => P.potvrdRozstrel(s, c, r2.id));
    expect(otevreneShody(sim.s).length).toBe(0);
    const v2 = sim.s.obrazovka.vysledekShody!;
    expect(vysledekRozstrelu(sim.s, v2.shodaId, v2.krok)!.radky.map((x) => [cislo(sim.s, x.id), x.dale])).toEqual([
      [7, '1. MÍSTO'],
      [8, '2. MÍSTO'],
    ]);
    const kon = konecnePoradi(sim.s);
    expect(cislo(sim.s, kon[0].jednotkaId)).toBe(7);
    expect(cislo(sim.s, kon[1].jednotkaId)).toBe(8);
    spust(sim, (s, c) => P.uzavriKolo(s, c, fin.id));
    const sh = sim.s.shody[0];
    expect(sh.kroky.map((k) => k.typ)).toEqual(['rozstrel', 'rozstrel']);
    // výsledky rozstřelu se nepočítají do výsledku kola
    expect(poradiKola(sim.s, sim.s.kola.find((k) => k.id === fin.id)!).skupiny[0].radky.find((r) => cislo(sim.s, r.jednotkaId) === 7)!.skore).toBe(95);
  });

  it('shoda, která nemění rozdělení do rozstřelů, neblokuje', () => {
    // 30 jednotek; pozice 6 a 7 (index 5, 6) jsou oba v rozstřelu 1
    const sim = novaSim(0, 'tymy', 120, { velikosti: Array(30).fill(4) });
    const kval = koloDruhu(sim.s, 'kval');
    odehrajKolo(sim, kval, (id, _k, s) => {
      const c = cislo(s.s, id);
      return hodnoty(c === 7 ? 94 : 100 - c); // jednotky 6 a 7 obě 94
    });
    expect(otevreneShody(sim.s).length).toBe(0);
    // shoda na pozicích 1 a 2 (index 0, 1) mění rozstřel
    const sim2 = novaSim(0, 'tymy', 120, { velikosti: Array(30).fill(4) });
    const kval2 = koloDruhu(sim2.s, 'kval');
    odehrajKolo(sim2, kval2, (id, _k, s) => {
      const c = cislo(s.s, id);
      return hodnoty(c === 2 ? 99 : 100 - c);
    });
    expect(otevreneShody(sim2.s).length).toBe(1);
  });
});

describe('liga', () => {
  it('body za umístění a sdílené místo v průběžném kole', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: [4, 4, 4, 4] });
    const k1 = koloDruhu(sim.s, 'kval');
    odehrajKolo(sim, k1, (id, _k, s) => hodnoty([80, 80, 70, 60][cislo(s.s, id) - 1]));
    expect(otevreneShody(sim.s).length).toBe(0);
    spust(sim, (s, c) => P.uzavriKolo(s, c, k1.id));
    const t = tabulkaLigy(sim.s);
    const body = (n: number) => t.radky.find((r) => cislo(sim.s, r.jednotkaId) === n)!.body;
    expect([body(1), body(2), body(3), body(4)]).toEqual([4, 4, 2, 1]);
  });

  it('rovnost bodů rozhodne lepší umístění ve finále', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: [4, 4, 4], ligaKol: 2 });
    // kolo 1: A 3b, B 2b, C 1b; finále: B 3b, A 2b, C 1b => A i B 5 bodů, B lepší ve finále
    const sk: FunkceSkore = (id, k, s) => {
      const c = cislo(s.s, id);
      if (k.druh === 'kval') return hodnoty([90, 80, 70][c - 1]);
      return hodnoty([80, 90, 70][c - 1]);
    };
    odehrajCelou(sim, sk);
    const kon = konecnePoradi(sim.s);
    expect(kon.map((r) => cislo(sim.s, r.jednotkaId))).toEqual([2, 1, 3]);
    expect(kon.map((r) => r.body)).toEqual([5, 5, 2]);
  });

  it('rovnost bodů i umístění ve finále: rozhodne lektor, do té doby nejde finále uzavřít', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: [4, 4, 4], ligaKol: 2 });
    const k1 = koloDruhu(sim.s, 'kval');
    odehrajKolo(sim, k1, (id, _k, s) => hodnoty([90, 90, 70][cislo(s.s, id) - 1]));
    spust(sim, (s, c) => P.uzavriKolo(s, c, k1.id));
    const fin = koloDruhu(sim.s, 'finale');
    odehrajKolo(sim, fin, (id, _k, s) => hodnoty([85, 85, 70][cislo(s.s, id) - 1], { hloubka: [70, 75, 60][cislo(s.s, id) - 1] }));
    const o = otevreneShody(sim.s);
    expect(o.length).toBe(1);
    expect(o[0].kontext).toBe('liga');
    expect(() => spust(sim, (s, c) => P.uzavriKolo(s, c, fin.id))).toThrow(P.ChybaPrikazu);
    const hod = P.hodnotyProShodu(sim.s, o[0], o[0].jednotky);
    expect(hod[idCisla(sim.s, 2)]!.hloubka).toBe(75);
    rozhodniShody(sim, () => [idCisla(sim.s, 2), idCisla(sim.s, 1)]);
    spust(sim, (s, c) => P.uzavriKolo(s, c, fin.id));
    expect(cislo(sim.s, konecnePoradi(sim.s)[0].jednotkaId)).toBe(2);
  });
});

describe('los semifinále', () => {
  const pripravSemi = (nahoda?: () => number) => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: Array(18).fill(4) });
    const kval = koloDruhu(sim.s, 'kval');
    odehrajKolo(sim, kval, (id, _k, s) => hodnoty(30 + cislo(s.s, id) * 2));
    spust(sim, (s, c) => P.uzavriKolo(s, c, kval.id));
    const semi = koloDruhu(sim.s, 'semi');
    if (nahoda) sim.h.ctx = ((orig) => () => ({ ...orig.call(sim.h), nahoda }))(sim.h.ctx);
    return { sim, semi };
  };

  it('los je náhodný a nezávislý na skóre', () => {
    const { sim, semi } = pripravSemi();
    const vNejlepsiSkupine: Record<string, number> = {};
    const N = 2000;
    for (let i = 0; i < N; i++) {
      const r = P.losujSemifinale(sim.s, sim.h.ctx(), semi.id);
      const los = r.s.losy.find((l) => l.koloId === semi.id)!;
      expect(los.skupiny.map((g) => g.length)).toEqual([6, 6]);
      for (const id of los.skupiny[0]) vNejlepsiSkupine[id] = (vNejlepsiSkupine[id] ?? 0) + 1;
    }
    const podily = Object.values(vNejlepsiSkupine).map((n) => n / N);
    expect(Object.keys(vNejlepsiSkupine).length).toBe(12);
    for (const p of podily) expect(Math.abs(p - 0.5)).toBeLessThan(0.06);
  });

  it('po uzamčení nejde losovat znovu, reset jen s historií a před startem', () => {
    const { sim, semi } = pripravSemi();
    spust(sim, (s, c) => P.losujSemifinale(s, c, semi.id));
    spust(sim, (s, c) => P.uzamkniLos(s, c, semi.id));
    expect(sim.s.kola.find((k) => k.id === semi.id)!.stav).toBe('pripraveno');
    expect(() => P.losujSemifinale(sim.s, sim.h.ctx(), semi.id)).toThrow(/uzamčený/);
    spust(sim, (s, c) => P.resetujLos(s, c, semi.id));
    expect(sim.historie.some((h) => h.akce === 'RESETOVAT A ZNOVU VYLOSOVAT')).toBe(true);
    expect(sim.s.rozjizdky.filter((r) => r.koloId === semi.id).length).toBe(0);
    spust(sim, (s, c) => P.losujSemifinale(s, c, semi.id));
    spust(sim, (s, c) => P.uzamkniLos(s, c, semi.id));
    const r = sim.s.rozjizdky.find((x) => x.koloId === semi.id)!;
    spust(sim, (s, c) => P.vyvolejRozjizdku(s, c, r.id));
    expect(() => P.resetujLos(sim.s, sim.h.ctx(), semi.id)).toThrow(/začalo/);
  });

  it('rozdělení hadem podle kvalifikace', () => {
    const { sim, semi } = pripravSemi();
    spust(sim, (s, c) => P.zmenNastaveni(s, c, { semifinaleZpusob: 'had' }));
    spust(sim, (s, c) => P.losujSemifinale(s, c, semi.id));
    const los = sim.s.losy[0];
    // Rozjížďky 1 až 6, 7 až 12, 13 až 18. Pořadí podle místa v rozjížďce, pak procent:
    // vítězové 18, 12, 6, druzí 17, 11, 5, třetí 16, 10, 4, čtvrtí 15, 9, 3; hadem do dvou semifinále.
    expect(los.skupiny[0].map((id) => cislo(sim.s, id))).toEqual([18, 17, 11, 10, 4, 3]);
    expect(los.skupiny[1].map((id) => cislo(sim.s, id))).toEqual([12, 6, 5, 16, 15, 9]);
  });
});

describe('zápis výsledků', () => {
  const start = () => {
    const sim = novaSim(25, 'tymy', 60);
    const k = koloDruhu(sim.s, 'kval');
    spust(sim, (s, c) => P.pripravKolo(s, c, k.id));
    const p = sim.s.pokusy[0];
    return { sim, k, p };
  };

  it('celkové skóre je povinné, rozsah 0 až 100, celá čísla', () => {
    const { sim, p } = start();
    expect(() => P.ulozVysledek(sim.s, sim.h.ctx(), p.id, hodnoty(null as unknown as number))).toThrow(/povinné/);
    expect(() => P.ulozVysledek(sim.s, sim.h.ctx(), p.id, hodnoty(101))).toThrow(/0 až 100/);
    expect(() => P.ulozVysledek(sim.s, sim.h.ctx(), p.id, hodnoty(50.5))).toThrow(/celé číslo/);
    expect(() => P.ulozVysledek(sim.s, sim.h.ctx(), p.id, hodnoty(50, { hloubka: -1 }))).toThrow(/HLOUBKA/);
  });

  it('dvojí kliknutí na uložit nic nezdvojí', () => {
    const { sim, p } = start();
    const r1 = spust(sim, (s, c) => P.ulozVysledek(s, c, p.id, hodnoty(77)));
    const r2 = spust(sim, (s, c) => P.ulozVysledek(s, c, p.id, hodnoty(77)));
    expect(r1.zmena).toBe(true);
    expect(r2.zmena).toBe(false);
    const z1 = spust(sim, (s, c) => P.ulozAZverejni(s, c, p.id, hodnoty(77)));
    const z2 = spust(sim, (s, c) => P.ulozAZverejni(s, c, p.id, hodnoty(77)));
    expect(z1.zmena).toBe(true);
    expect(z2.zmena).toBe(false);
    expect(sim.historie.filter((h) => h.akce === 'Výsledek zkontrolován a zveřejněn').length).toBe(1);
  });

  it('přepsání zadaného výsledku potřebuje potvrzení', () => {
    const { sim, p } = start();
    spust(sim, (s, c) => P.ulozVysledek(s, c, p.id, hodnoty(77)));
    expect(() => P.ulozVysledek(sim.s, sim.h.ctx(), p.id, hodnoty(78))).toThrow(P.PotrebujePotvrzeni);
    spust(sim, (s, c) => P.ulozVysledek(s, c, p.id, hodnoty(78), true));
    expect(sim.s.pokusy.find((x) => x.id === p.id)!.hodnoty.celkem).toBe(78);
  });

  it('oprava zveřejněného výsledku uloží původní i novou hodnotu', () => {
    const { sim, p } = start();
    spust(sim, (s, c) => P.ulozAZverejni(s, c, p.id, hodnoty(77)));
    spust(sim, (s, c) => P.opravVysledek(s, c, p.id, hodnoty(87)));
    const h = sim.historie.find((x) => x.akce === 'OPRAVA zveřejněného výsledku')!;
    expect((h.puvodni as { celkem: number }).celkem).toBe(77);
    expect((h.nova as { celkem: number }).celkem).toBe(87);
  });

  it('chybějící výsledek blokuje uzavření kola', () => {
    const { sim, k } = start();
    for (const p of sim.s.pokusy.slice(1)) spust(sim, (s, c) => P.ulozAZverejni(s, c, p.id, hodnoty(50 + Math.floor(Math.random() * 40))));
    expect(coBlokujeUzavreni(sim.s, sim.s.kola.find((x) => x.id === k.id)!).join(' ')).toContain('Chybí zveřejněný výsledek: 1');
    expect(() => P.uzavriKolo(sim.s, sim.h.ctx(), k.id)).toThrow(P.ChybaPrikazu);
  });

  it('zadaný, ale nezveřejněný výsledek blokuje uzavření', () => {
    const { sim, k } = start();
    const ps = sim.s.pokusy;
    ps.slice(1).forEach((p, i) => spust(sim, (s, c) => P.ulozAZverejni(s, c, p.id, hodnoty(60 + i))));
    spust(sim, (s, c) => P.ulozVysledek(s, c, ps[0].id, hodnoty(40)));
    expect(coBlokujeUzavreni(sim.s, sim.s.kola.find((x) => x.id === k.id)!).join(' ')).toContain('nezveřejněné');
  });

  it('neplatný pokus: jednotka jde znovu (opravná rozjížďka), zapíše se do historie', () => {
    const { sim, k, p } = start();
    spust(sim, (s, c) => P.oznacNeplatny(s, c, p.id, 'figurína nevyhodnotila'));
    const oprava = sim.s.rozjizdky.find((r) => r.typ === 'opravna')!;
    expect(oprava.koloId).toBe(k.id);
    expect(oprava.obsazeni.map((o) => o.jednotkaId)).toEqual([p.jednotkaId]);
    expect(sim.historie.some((h) => h.akce.includes('NEPLATNÝ'))).toBe(true);
    expect(coBlokujeUzavreni(sim.s, sim.s.kola.find((x) => x.id === k.id)!).join(' ')).toContain('Chybí');
  });

  it('neplatný pokus v kvalifikaci jde do nejbližší rozjížďky s volnou figurínou', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: Array(10).fill(4) });
    const k = koloDruhu(sim.s, 'kval');
    spust(sim, (s, c) => P.pripravKolo(s, c, k.id));
    const r1 = sim.s.rozjizdky.find((r) => r.koloId === k.id && r.cislo === 1)!;
    const r2 = sim.s.rozjizdky.find((r) => r.koloId === k.id && r.cislo === 2)!;
    expect(r2.obsazeni.length).toBe(5);
    const p = sim.s.pokusy.find((x) => x.rozjizdkaId === r1.id)!;
    spust(sim, (s, c) => P.oznacNeplatny(s, c, p.id, 'chyba'));
    const r2po = sim.s.rozjizdky.find((r) => r.id === r2.id)!;
    expect(r2po.obsazeni.length).toBe(6);
    expect(r2po.obsazeni.some((o) => o.jednotkaId === p.jednotkaId)).toBe(true);
  });
});

describe('stav rozjížďky (čas měří jen QCPR)', () => {
  it('běží od vyvolání do posledního zveřejněného výsledku', () => {
    const sim = novaSim(25, 'tymy', 60);
    const k = koloDruhu(sim.s, 'kval');
    spust(sim, (s, c) => P.pripravKolo(s, c, k.id));
    const r = sim.s.rozjizdky[0];
    expect(stavRozjizdky(sim.s, r)).toBe('PRIPRAVENO');
    spust(sim, (s, c) => P.vyvolejRozjizdku(s, c, r.id));
    const vyvolano = sim.h.t;
    const rx = () => sim.s.rozjizdky.find((x) => x.id === r.id)!;
    expect(stavRozjizdky(sim.s, rx())).toBe('PROBIHA');
    // Čas pokusu aplikace nehlídá: ani po uplynutí délky pokusu rozjížďka sama neskončí.
    sim.h.posun(r.delka * 60000 + 60000);
    expect(stavRozjizdky(sim.s, rx())).toBe('PROBIHA');
    const pokusy = sim.s.pokusy.filter((p) => p.rozjizdkaId === r.id);
    for (const p of pokusy.slice(0, -1)) spust(sim, (s, c) => P.ulozAZverejni(s, c, p.id, hodnoty(70)));
    expect(stavRozjizdky(sim.s, rx())).toBe('PROBIHA');
    sim.h.posun(30000);
    spust(sim, (s, c) => P.ulozAZverejni(s, c, pokusy[pokusy.length - 1].id, hodnoty(71)));
    expect(stavRozjizdky(sim.s, rx())).toBe('DOKONCENO');
    expect(casyRozjizdky(sim.s, rx())).toEqual({ zacatek: vyvolano, konec: sim.h.t });
  });

  it('po obnovení stránky (uložení a načtení) je stav stejný', () => {
    const sim = novaSim(25, 'tymy', 60);
    const k = koloDruhu(sim.s, 'kval');
    spust(sim, (s, c) => P.pripravKolo(s, c, k.id));
    const r = sim.s.rozjizdky[0];
    spust(sim, (s, c) => P.vyvolejRozjizdku(s, c, r.id));
    const ulozeno = JSON.parse(JSON.stringify(sim.s));
    expect(stavRozjizdky(ulozeno, ulozeno.rozjizdky[0])).toBe('PROBIHA');
  });

  it('pokus NEPLATNÝ nebrání dokončení rozjížďky', () => {
    const sim = novaSim(25, 'tymy', 60);
    const k = koloDruhu(sim.s, 'kval');
    spust(sim, (s, c) => P.pripravKolo(s, c, k.id));
    const r = sim.s.rozjizdky[0];
    spust(sim, (s, c) => P.vyvolejRozjizdku(s, c, r.id));
    const [prvni, ...ostatni] = sim.s.pokusy.filter((p) => p.rozjizdkaId === r.id);
    spust(sim, (s, c) => P.oznacNeplatny(s, c, prvni.id, 'figurína se nepřipojila'));
    for (const p of ostatni) spust(sim, (s, c) => P.ulozAZverejni(s, c, p.id, hodnoty(60)));
    expect(stavRozjizdky(sim.s, sim.s.rozjizdky.find((x) => x.id === r.id)!)).toBe('DOKONCENO');
  });

  it('ruční ukončení rozjížďky bez všech výsledků', () => {
    const sim = novaSim(25, 'tymy', 60);
    const k = koloDruhu(sim.s, 'kval');
    spust(sim, (s, c) => P.pripravKolo(s, c, k.id));
    const r = sim.s.rozjizdky[0];
    spust(sim, (s, c) => P.vyvolejRozjizdku(s, c, r.id));
    spust(sim, (s, c) => P.ukonciRozjizdku(s, c, r.id));
    expect(stavRozjizdky(sim.s, sim.s.rozjizdky.find((x) => x.id === r.id)!)).toBe('DOKONCENO');
  });
});

describe('pokyn k figurínám', () => {
  const r = (fig: number[]) => ({ obsazeni: fig.map((f) => ({ figurina: f, jednotkaId: String(f) })) }) as unknown as Parameters<typeof pokynFigurin>[0];
  it('všech 6 figurín: bez pokynu', () => {
    expect(pokynFigurin(r([1, 2, 3, 4, 5, 6]))).toBeNull();
  });
  it('rozstřel se 3 týmy', () => {
    expect(pokynFigurin(r([1, 2, 3]))).toBe('Tato rozjížďka: figuríny 1 až 3. Figuríny 4 až 6 se nepoužívají, nechte je připojené.');
  });
  it('rozstřel ze shody se 2 a opravná rozjížďka s 1', () => {
    expect(pokynFigurin(r([1, 2]))).toBe('Tato rozjížďka: figuríny 1 a 2. Figuríny 3 až 6 se nepoužívají, nechte je připojené.');
    expect(pokynFigurin(r([4]))).toBe('Tato rozjížďka: figurína 4. Figuríny 1, 2, 3, 5 a 6 se nepoužívají, nechte je připojené.');
    expect(pokynFigurin(r([1, 2, 3, 4, 5]))).toBe('Tato rozjížďka: figuríny 1 až 5. Figurína 6 se nepoužívá, nechte ji připojenou.');
  });
});

describe('plán po potvrzení', () => {
  it('formát se po startu nemění, volitelná kola jde vypustit, kvalifikaci a finále ne', () => {
    const sim = novaSim(25, 'tymy', 60);
    const kval = koloDruhu(sim.s, 'kval');
    const hra = koloDruhu(sim.s, 'hra');
    const fin = koloDruhu(sim.s, 'finale');
    expect(() => P.vypustKolo(sim.s, sim.h.ctx(), kval.id)).toThrow();
    expect(() => P.vypustKolo(sim.s, sim.h.ctx(), fin.id)).toThrow();
    spust(sim, (s, c) => P.vypustKolo(s, c, hra.id));
    expect(aktivniKola(sim.s).length).toBe(2);
    spust(sim, (s, c) => P.pripravKolo(s, c, kval.id));
    expect(() => P.odemkniPlan(sim.s, sim.h.ctx())).toThrow(/formát nejde změnit/);
  });

  it('změna délky pokusu jen na povolenou délku (1, 2, 3, 4, 5, 10 minut)', () => {
    const sim = novaSim(25, 'tymy', 60);
    const fin = koloDruhu(sim.s, 'finale');
    expect(() => P.zmenDelkuKola(sim.s, sim.h.ctx(), fin.id, 7)).toThrow();
    spust(sim, (s, c) => P.zmenDelkuKola(s, c, fin.id, 1));
    expect(sim.s.kola.find((k) => k.id === fin.id)!.delka).toBe(1);
    spust(sim, (s, c) => P.zmenDelkuKola(s, c, fin.id, 2));
    expect(sim.s.kola.find((k) => k.id === fin.id)!.delka).toBe(2);
  });
});

describe('úprava založení', () => {
  it('plán se znovu sestaví po dočasně neplatné hodnotě (přepisování počtu lidí)', () => {
    const ctx = { kdo: 'L', ted: 1_000 };
    let s = P.zalozSoutez({ nazev: 'X', lidi: 40, rezim: 'tymy', cas: 120, lektori: ['A', 'B'], casStartu: '14:00', zkusebni: true }, 1_000);
    s = P.nastavPlan(s, ctx, {}).s;
    expect(s.plan).not.toBeNull();
    s = P.upravZalozeni(s, ctx, { lidi: 1 }).s; // lektor smazal číslo a píše nové
    expect(s.plan).toBeNull();
    s = P.upravZalozeni(s, ctx, { lidi: 100 }).s;
    expect(s.plan).not.toBeNull();
    expect(s.plan!.format).toBe('k24p');
    s = P.upravZalozeni(s, ctx, { cas: 5 }).s;
    s = P.upravZalozeni(s, ctx, { cas: 120 }).s;
    expect(s.plan).not.toBeNull();
  });
});

describe('obrazovka a vyvolání', () => {
  const priprav = () => {
    const sim = novaSim(40, 'tymy', 120);
    const kval = koloDruhu(sim.s, 'kval');
    spust(sim, (s, c) => P.zahajSoutez(s, c));
    spust(sim, (s, c) => P.pripravKolo(s, c, kval.id));
    const rozj = sim.s.rozjizdky.filter((r) => r.koloId === kval.id);
    return { sim, rozj };
  };

  it('vyvolání vrátí ručně přepnutou obrazovku na AUTOMATICKY a ukáže rozjížďku', () => {
    const { sim, rozj } = priprav();
    spust(sim, (s, c) => P.nastavObrazovku(s, c, 'postupujici'));
    expect(urciZobrazeni(sim.s, sim.h.t).rezim).toBe('postupujici');
    spust(sim, (s, c) => P.vyvolejRozjizdku(s, c, rozj[1].id));
    expect(sim.s.obrazovka.rezim).toBe('auto');
    const z = urciZobrazeni(sim.s, sim.h.t);
    expect(z.rezim).toBe('rozjizdka');
    expect(z.rozjizdka!.id).toBe(rozj[1].id);
  });

  it('hotovou rozjížďku jde vyvolat znovu', () => {
    const { sim, rozj } = priprav();
    const r = rozj[0];
    spust(sim, (s, c) => P.vyvolejRozjizdku(s, c, r.id));
    for (const p of sim.s.pokusy.filter((x) => x.rozjizdkaId === r.id)) spust(sim, (s, c) => P.ulozAZverejni(s, c, p.id, hodnoty(70)));
    expect(urciZobrazeni(sim.s, sim.h.t).rozjizdka?.id ?? null).not.toBe(r.id);
    spust(sim, (s, c) => P.vyvolejRozjizdku(s, c, r.id));
    const z = urciZobrazeni(sim.s, sim.h.t);
    expect(z.rezim).toBe('rozjizdka');
    expect(z.rozjizdka!.id).toBe(r.id);
  });
});

describe('jména týmů', () => {
  it('všude číslo i jméno, výchozí jméno beze změny', async () => {
    const { oznaceni } = await import('../../src/core/jmena');
    expect(oznaceni({ id: 'a', cislo: 5, nazev: 'Tým 5', clenu: 4 })).toBe('Tým 5');
    expect(oznaceni({ id: 'a', cislo: 5, nazev: 'Záchranáři', clenu: 4 })).toBe('5. Záchranáři');
    expect(oznaceni({ id: 'a', cislo: 5, nazev: 'Tým 3', clenu: 4 })).toBe('5. Tým 3');
  });
});

describe('oprava výsledku po dalších krocích', () => {
  const pokusVKole = (sim: { s: import('../../src/core/types').Soutez }, koloId: string, n: number) => {
    const rozj = new Set(sim.s.rozjizdky.filter((r) => r.koloId === koloId && r.typ !== 'shoda').map((r) => r.id));
    return sim.s.pokusy.find((p) => rozj.has(p.rozjizdkaId) && p.jednotkaId === idCisla(sim.s, n) && p.stav === 'zverejneno')!;
  };

  it('oprava po neuzamčeném losu semifinále los zruší, nový los už sedí', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: Array(18).fill(4) });
    const kval = koloDruhu(sim.s, 'kval');
    odehrajKolo(sim, kval, (id, _k, s) => hodnoty(30 + cislo(s.s, id) * 2));
    spust(sim, (s, c) => P.uzavriKolo(s, c, kval.id));
    const semi = koloDruhu(sim.s, 'semi');
    spust(sim, (s, c) => P.losujSemifinale(s, c, semi.id));
    expect(sim.s.losy[0].skupiny.flat()).not.toContain(idCisla(sim.s, 1));
    // Jednotka 1 měla nejhorší výsledek, po opravě je nejlepší a do semifinále postupuje místo jednotky 7.
    spust(sim, (s, c) => P.opravVysledek(s, c, pokusVKole(sim, kval.id, 1).id, hodnoty(100)));
    expect(sim.s.losy.length).toBe(0);
    expect(sim.historie.some((h) => h.akce === 'Los zrušen po opravě výsledku')).toBe(true);
    spust(sim, (s, c) => P.losujSemifinale(s, c, semi.id));
    spust(sim, (s, c) => P.uzamkniLos(s, c, semi.id));
    const ko = sim.s.kola.find((k) => k.id === semi.id)!;
    expect(ko.jednotky).toContain(idCisla(sim.s, 1));
    expect(ko.jednotky).not.toContain(idCisla(sim.s, 7));
    const vRozjizdkach = sim.s.rozjizdky.filter((r) => r.koloId === semi.id).flatMap((r) => r.obsazeni.map((o) => o.jednotkaId));
    expect(vRozjizdkach.sort()).toEqual([...ko.jednotky].sort());
  });

  it('oprava výsledku rozstřelu ze shody přepočítá postup, po přípravě dalšího kola ji nejde udělat', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: Array(8).fill(4), male: false });
    const kval = koloDruhu(sim.s, 'kval');
    // Shoda 7 a 8 o 3. místo v rozjížďce 2 (5 až 8), tedy o finále.
    const skore = [90, 85, 80, 75, 70, 65, 60, 60];
    odehrajKolo(sim, kval, (id, _k, s) => hodnoty(skore[cislo(s.s, id) - 1]));
    const o = otevreneShody(sim.s)[0];
    spust(sim, (s, c) => P.zalozRozstrelZeShody(s, c, o));
    const r = sim.s.rozjizdky.find((x) => x.typ === 'shoda')!;
    for (const p of sim.s.pokusy.filter((x) => x.rozjizdkaId === r.id)) {
      spust(sim, (s, c) => P.ulozAZverejni(s, c, p.id, hodnoty(cislo(s, p.jednotkaId) === 7 ? 80 : 70)));
    }
    spust(sim, (s, c) => P.potvrdRozstrel(s, c, r.id));
    spust(sim, (s, c) => P.uzavriKolo(s, c, kval.id));
    const fin = koloDruhu(sim.s, 'finale');
    expect(slozeniKola(sim.s, fin).jednotky).toContain(idCisla(sim.s, 7));

    const p7 = sim.s.pokusy.find((x) => x.rozjizdkaId === r.id && x.jednotkaId === idCisla(sim.s, 8))!;
    spust(sim, (s, c) => P.opravVysledek(s, c, p7.id, hodnoty(90)));
    expect(sim.historie.some((h) => h.akce === 'Rozstřel ze shody přepočítán po opravě')).toBe(true);
    expect(slozeniKola(sim.s, fin).jednotky).toContain(idCisla(sim.s, 8));
    expect(slozeniKola(sim.s, fin).jednotky).not.toContain(idCisla(sim.s, 7));

    spust(sim, (s, c) => P.pripravKolo(s, c, fin.id));
    expect(() => P.opravVysledek(sim.s, sim.h.ctx(), p7.id, hodnoty(60))).toThrow(/rozstřelu ze shody/);
    // Oprava, která pořadí nezmění, projde.
    spust(sim, (s, c) => P.opravVysledek(s, c, p7.id, hodnoty(95)));
  });

  it('oprava finále, která vytvoří shodu o 1. místo, znovu otevře soutěž a vyhlášení počká', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: Array(8).fill(4), male: false });
    odehrajCelou(sim, (id, _k, s) => hodnoty(50 + cislo(s.s, id)));
    expect(sim.s.ukonceno).not.toBeNull();
    spust(sim, (s, c) => P.odhalDalsiMisto(s, c, 6));
    const fin = koloDruhu(sim.s, 'finale');
    const p7 = pokusVKole(sim, fin.id, 7);
    const p8 = pokusVKole(sim, fin.id, 8);
    spust(sim, (s, c) => P.opravVysledek(s, c, p7.id, hodnoty(p8.hodnoty.celkem!)));
    expect(sim.s.ukonceno).toBeNull();
    expect(sim.s.obrazovka.odhaleno).toBe(0);
    expect(sim.s.kola.find((k) => k.id === fin.id)!.stav).toBe('pripraveno');
    expect(sim.historie.some((h) => h.akce === 'Soutěž znovu otevřena po opravě')).toBe(true);
  });
});

describe('slavnostní vyhlášení', () => {
  it('6 míst: tabulka 6. až 4., přepnutí, stupně 3., 2., 1.', () => {
    const kroky = Array.from({ length: 9 }, (_, i) => stavVyhlaseni(6, i));
    expect(kroky[0].max).toBe(7);
    expect(kroky.map((v) => [v.pohled, v.odkrytoTabulka, v.odkrytoStupne])).toEqual([
      ['tabulka', 0, 0],
      ['tabulka', 1, 0],
      ['tabulka', 2, 0],
      ['tabulka', 3, 0],
      ['stupne', 3, 0],
      ['stupne', 3, 1],
      ['stupne', 3, 2],
      ['stupne', 3, 3],
      ['stupne', 3, 3],
    ]);
    expect(kroky[3].dalsi!.tlacitko).toBe('Další: stupně vítězů');
    expect(kroky[4].dalsi!.napoveda).toContain('3. místo');
    expect(kroky[6].dalsi!.tlacitko).toBe('Další: odkrýt vítěze');
    expect(kroky[7].hotovo).toBe(true);
    expect(kroky[7].dalsi).toBeNull();
  });

  it('4 týmy: v tabulce jen 4. místo, 3 a méně rovnou stupně', () => {
    expect(stavVyhlaseni(4, 0).dalsi!.tlacitko).toBe('Další: odkrýt 4. místo');
    expect(stavVyhlaseni(4, 1).pohled).toBe('tabulka');
    expect(stavVyhlaseni(4, 2).pohled).toBe('stupne');
    expect(stavVyhlaseni(4, 0).max).toBe(5);
    const tri = stavVyhlaseni(3, 0);
    expect(tri.pohled).toBe('stupne');
    expect(tri.max).toBe(3);
    expect(tri.dalsi!.tlacitko).toBe('Další: odkrýt 3. místo');
    const dva = stavVyhlaseni(2, 0);
    expect([dva.pohled, dva.naStupnich, dva.max]).toEqual(['stupne', 2, 2]);
  });
});

describe('vyhlášení s kartou 7. místa a dalších', () => {
  it('12 jednotek: karta, pak tabulka od 6. místa, stupně, konfety', () => {
    const kroky = Array.from({ length: 10 }, (_, i) => stavVyhlaseni(6, i, 12));
    expect(kroky[0].max).toBe(8);
    expect(kroky.map((v) => [v.pohled, v.odkrytoTabulka, v.odkrytoStupne])).toEqual([
      ['zbytek', 0, 0],
      ['zbytek', 0, 0],
      ['tabulka', 1, 0],
      ['tabulka', 2, 0],
      ['tabulka', 3, 0],
      ['stupne', 3, 0],
      ['stupne', 3, 1],
      ['stupne', 3, 2],
      ['stupne', 3, 3],
      ['stupne', 3, 3],
    ]);
    expect(kroky[0].dalsi!.tlacitko).toBe('Další: pořadí od 7. místa');
    expect(kroky[0].dalsi!.napoveda).toContain('7. AŽ 12. MÍSTO');
    expect(kroky[1].dalsi!.tlacitko).toBe('Další: odkrýt 6. místo');
    expect(kroky[2].dalsi!.tlacitko).toBe('Další: odkrýt 5. místo');
    expect(kroky[4].dalsi!.tlacitko).toBe('Další: stupně vítězů');
    expect(kroky[7].dalsi!.tlacitko).toBe('Další: odkrýt vítěze');
    expect(kroky[8].hotovo).toBe(true);
    expect(kroky[7].hotovo).toBe(false);
  });

  it('7 jednotek: karta s jedním místem; 6 a méně bez karty', () => {
    expect(stavVyhlaseni(6, 0, 7).dalsi!.napoveda).toContain('7. MÍSTO');
    expect(stavVyhlaseni(6, 0, 6).pohled).toBe('tabulka');
    expect(stavVyhlaseni(6, 0, 6).max).toBe(7);
  });

  it('celá soutěž: první klik ukáže kartu, druhý odkryje 6. místo', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: Array(8).fill(4), male: false });
    odehrajCelou(sim, (id, _k, s) => hodnoty(50 + cislo(s.s, id)));
    spust(sim, (s, c) => P.odhalDalsiMisto(s, c, 8));
    expect(sim.s.obrazovka.rezim).toBe('konecne');
    expect(stavVyhlaseni(6, sim.s.obrazovka.odhaleno, konecnePoradi(sim.s).length).pohled).toBe('zbytek');
    spust(sim, (s, c) => P.odhalDalsiMisto(s, c, 8));
    expect(stavVyhlaseni(6, sim.s.obrazovka.odhaleno, 8).odkrytoTabulka).toBe(1);
  });
});
