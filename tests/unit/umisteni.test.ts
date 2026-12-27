// CPR Game: pořadí zadané lektorem, rozdělení do skupin a konečné pořadí napříč rozjížďkami.
import { describe, expect, it } from 'vitest';
import * as P from '../../src/core/prikazy';
import { coBlokujeUzavreni, konecnePoradi, napovedaRozdeleni, otevreneShody, poradiKola, rozjizdkyKola, slozeniKola } from '../../src/core/poradi';
import type { Kolo, Rozjizdka } from '../../src/core/types';
import { cislo, hodnoty, idCisla, novaSim, spust, type Sim } from './pomocnik';

const kolo = (sim: Sim, druh: Kolo['druh']) => sim.s.kola.find((k) => k.druh === druh)!;
const priprav = (sim: Sim, druh: Kolo['druh']) => {
  spust(sim, (s, c) => P.pripravKolo(s, c, kolo(sim, druh).id));
  return rozjizdkyKola(sim.s, kolo(sim, druh).id).sort((a, b) => a.cislo - b.cislo);
};
type V = [cislo: number, misto: number | null, celkem: number | null, hloubka?: number];
const zapisy = (sim: Sim, r: Rozjizdka, v: V[]): P.ZapisPokusu[] =>
  v.map(([c, umisteni, celkem, hloubka]) => ({
    pokusId: sim.s.pokusy.find((p) => p.rozjizdkaId === r.id && p.jednotkaId === idCisla(sim.s, c))!.id,
    hodnoty: { celkem, hloubka: hloubka ?? null, uvolneni: null, frekvence: null, poloha: null },
    umisteni,
  }));
const zverejni = (sim: Sim, r: Rozjizdka, v: V[]) => spust(sim, (s, c) => P.zverejniRozjizdku(s, c, r.id, zapisy(sim, r, v)));
const cisla = (sim: Sim, ids: string[]) => ids.map((id) => cislo(sim.s, id));
const poradi = (sim: Sim, druh: Kolo['druh'], g = 0) => cisla(sim, [...poradiKola(sim.s, kolo(sim, druh)).skupiny[g].radky].sort((a, b) => a.pozice - b.pozice).map((r) => r.jednotkaId));

/** Kvalifikace 12 týmů s různými procenty, uzavřená. Do finále jde 1, 2, 3, 7, 8, 9. */
function poKvalifikaci() {
  const sim = novaSim(0, 'tymy', 120, { velikosti: Array(12).fill(2) });
  for (const r of priprav(sim, 'kval')) zverejni(sim, r, r.obsazeni.map((o) => [cislo(sim.s, o.jednotkaId), null, 99 - cislo(sim.s, o.jednotkaId)]));
  spust(sim, (s, c) => P.uzavriKolo(s, c, kolo(sim, 'kval').id));
  return sim;
}

describe('Pořadí v CPR Game', () => {
  it('rozhoduje místo i při stejných, chybějících nebo opačných procentech', () => {
    const sim = poKvalifikaci();
    const [r] = priprav(sim, 'male');
    const t = cisla(sim, r.obsazeni.map((o) => o.jednotkaId));
    zverejni(sim, r, [[t[0], 3, 100], [t[1], 1, 90], [t[2], 2, 90], [t[3], 6, null], [t[4], 5, 40], [t[5], 4, 40]]);
    expect(poradi(sim, 'male')).toEqual([t[1], t[2], t[0], t[5], t[4], t[3]]);
    expect(otevreneShody(sim.s)).toEqual([]);
    expect(coBlokujeUzavreni(sim.s, kolo(sim, 'male'))).toEqual([]);
    expect(poradiKola(sim.s, kolo(sim, 'male')).skupiny[0].radky.find((x) => x.misto === 6)!.skore).toBeNull();
    spust(sim, (s, c) => P.uzavriKolo(s, c, kolo(sim, 'male').id));
    expect(konecnePoradi(sim.s).filter((x) => x.misto >= 7).map((x) => cislo(sim.s, x.jednotkaId))).toEqual([t[1], t[2], t[0], t[5], t[4], t[3]]);
  });

  it('nepustí chybějící, opakované ani neplatné místo a nic nezapíše', () => {
    const sim = poKvalifikaci();
    const [r] = priprav(sim, 'male');
    const t = cisla(sim, r.obsazeni.map((o) => o.jednotkaId));
    const pred = sim.s;
    const zkus = (v: V[]) => () => P.zverejniRozjizdku(sim.s, sim.h.ctx(), r.id, zapisy(sim, r, v));
    expect(zkus([[t[0], null, 90]])).toThrow(/pořadí/);
    expect(zkus([[t[0], 7, 90]])).toThrow(/1 až 6/);
    expect(zkus([[t[0], 2, 90], [t[1], 2, 80]])).toThrow(/jen jednou/);
    expect(sim.s).toBe(pred);
    // Část výsledků: zbytek jde doplnit, obsazené místo ne.
    zverejni(sim, r, [[t[0], 2, 90]]);
    expect(zkus([[t[1], 2, 80]])).toThrow(/jen jednou/);
    zverejni(sim, r, [[t[1], 1, 80]]);
    expect(coBlokujeUzavreni(sim.s, kolo(sim, 'male')).length).toBeGreaterThan(0);
  });

  it('v Tréninku se pořadí nezadává a procenta jsou povinná', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: Array(12).fill(2) });
    const [r] = priprav(sim, 'kval');
    expect(() => P.zverejniRozjizdku(sim.s, sim.h.ctx(), r.id, zapisy(sim, r, [[1, 1, 90]]))).toThrow(/jen v CPR Game/);
    expect(() => P.zverejniRozjizdku(sim.s, sim.h.ctx(), r.id, zapisy(sim, r, [[1, null, null]]))).toThrow(/povinné/);
  });

  it('oprava prohodí místa najednou a doplní procenta', () => {
    const sim = poKvalifikaci();
    const [r] = priprav(sim, 'male');
    const t = cisla(sim, r.obsazeni.map((o) => o.jednotkaId));
    zverejni(sim, r, t.map((c, i) => [c, i + 1, null]));
    expect(() => P.opravRozjizdku(sim.s, sim.h.ctx(), r.id, zapisy(sim, r, [[t[0], 2, null]]))).toThrow(/jen jednou/);
    spust(sim, (s, c) => P.opravRozjizdku(s, c, r.id, zapisy(sim, r, [[t[0], 2, 70], [t[1], 1, 75]])));
    expect(poradi(sim, 'male').slice(0, 2)).toEqual([t[1], t[0]]);
  });

  it('opravná rozjížďka zařadí tým mezi ostatní a posune je', () => {
    const sim = poKvalifikaci();
    const [r] = priprav(sim, 'male');
    const t = cisla(sim, r.obsazeni.map((o) => o.jednotkaId));
    const vadny = sim.s.pokusy.find((p) => p.rozjizdkaId === r.id && p.jednotkaId === idCisla(sim.s, t[5]))!;
    zverejni(sim, r, t.slice(0, 5).map((c, i) => [c, i + 1, 90 - i]));
    spust(sim, (s, c) => P.oznacNeplatny(s, c, vadny.id, 'odpojená figurína'));
    const oprava = rozjizdkyKola(sim.s, kolo(sim, 'male').id).find((x) => x.typ === 'opravna')!;
    zverejni(sim, oprava, [[t[5], 2, 89]]);
    expect(poradi(sim, 'male')).toEqual([t[0], t[5], t[1], t[2], t[3], t[4]]);
    expect(sim.historie.some((h) => h.akce.startsWith('Pořadí ostatních posunuto'))).toBe(true);
  });

  it('starší záloha bez míst se dál řadí podle procent se shodami', () => {
    const sim = poKvalifikaci();
    const [r] = priprav(sim, 'male');
    for (const p of sim.s.pokusy.filter((x) => x.rozjizdkaId === r.id)) spust(sim, (s, c) => P.ulozAZverejni(s, c, p.id, hodnoty(50 + p.figurina)));
    expect(poradi(sim, 'male')[0]).toBe(cislo(sim.s, r.obsazeni.find((o) => o.figurina === 6)!.jednotkaId));
  });
});

describe('Konečné pořadí napříč rozjížďkami', () => {
  it('chybějící procenta dají sdílené místo, NENASTOUPIL je vždy pod týmem s výsledkem', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: Array(14).fill(3) });
    for (const r of priprav(sim, 'kval')) zverejni(sim, r, r.obsazeni.map((o) => [cislo(sim.s, o.jednotkaId), null, 99 - cislo(sim.s, o.jednotkaId)]));
    spust(sim, (s, c) => P.uzavriKolo(s, c, kolo(sim, 'kval').id));
    spust(sim, (s, c) => P.losujSemifinale(s, c, kolo(sim, 'semi').id));
    spust(sim, (s, c) => P.uzamkniLos(s, c, kolo(sim, 'semi').id));
    const [a, b] = rozjizdkyKola(sim.s, kolo(sim, 'semi').id).sort((x, y) => x.cislo - y.cislo);
    const ta = cisla(sim, a.obsazeni.map((o) => o.jednotkaId));
    const tb = cisla(sim, b.obsazeni.map((o) => o.jednotkaId));
    // 5. místa: jednomu chybí procenta. 6. místa: v první rozjížďce tým nenastoupil.
    zverejni(sim, a, ta.slice(0, 5).map((c, i) => [c, i + 1, 90 - i]));
    zverejni(sim, b, tb.map((c, i) => [c, i + 1, i === 4 ? null : 80 - i]));
    const p = sim.s.pokusy.find((x) => x.rozjizdkaId === a.id && x.jednotkaId === idCisla(sim.s, ta[5]))!;
    spust(sim, (s, c) => P.oznacNenastoupil(s, c, p.id, 'odstoupili'));
    spust(sim, (s, c) => P.uzavriKolo(s, c, kolo(sim, 'semi').id));
    const misto = (c: number) => konecnePoradi(sim.s).find((r) => r.jednotkaId === idCisla(sim.s, c))!.misto;
    expect([ta[3], tb[3], ta[4], tb[4], tb[5], ta[5]].map(misto)).toEqual([7, 8, 9, 9, 11, 12]);
  });
});

describe('Rozdělení do skupin', () => {
  it('24 týmů: hned po kvalifikaci, uzavření nebrání, los a návrh, postup se losovat nedá', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: Array(24).fill(4) });
    const rj = priprav(sim, 'kval');
    rj.forEach((r, i) => zverejni(sim, r, r.obsazeni.map((o, j) => [cislo(sim.s, o.jednotkaId), null, j === 0 && i < 2 ? 95 : 90 - i * 6 - j, j === 0 ? 70 + i : undefined])));
    const o = otevreneShody(sim.s);
    expect(o.map((x) => x.kontext)).toEqual(['nasazeni']);
    expect(coBlokujeUzavreni(sim.s, kolo(sim, 'kval'))).toEqual([]);
    const n = napovedaRozdeleni(sim.s, o[0].jednotky);
    expect(n.rozhodla).toBe(true);
    expect(n.duvody.join()).toContain('hloubka');
    expect(n.skupiny.flat()[0]).toBe(rj[1].obsazeni[0].jednotkaId);
    expect(() => P.rozlosujShodu(sim.s, sim.h.ctx(), { ...o[0], kontext: 'postup' })).toThrow(/ne postup/);
    spust(sim, (s, c) => P.rozlosujShodu(s, c, o[0]));
    expect(otevreneShody(sim.s)).toEqual([]);
    // Rozhodnutí platí i po uzavření kvalifikace a po bojích.
    spust(sim, (s, c) => P.uzavriKolo(s, c, kolo(sim, 'kval').id));
    for (const r of priprav(sim, 'boj')) zverejni(sim, r, r.obsazeni.map((x, i) => [cislo(sim.s, x.jednotkaId), i + 1, null]));
    spust(sim, (s, c) => P.uzavriKolo(s, c, kolo(sim, 'boj').id));
    expect(slozeniKola(sim.s, kolo(sim, 'rozstrel')).ok).toBe(true);
  });
});
