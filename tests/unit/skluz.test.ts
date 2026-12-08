import { describe, expect, it } from 'vitest';
import * as P from '../../src/core/prikazy';
import { aktivniKola } from '../../src/core/poradi';
import { spocitejSkluz } from '../../src/core/skluz';
import { cislo, hodnoty, koloDruhu, novaSim, odehrajKolo, spust } from './pomocnik';

describe('návrh prodloužení, když je čas navíc', () => {
  it('25 lidí na 120 minut: finále na 10 min, ostatní kola CPR Game na 5 min, kvalifikace beze změny', () => {
    const sim = novaSim(25, 'tymy', 120);
    spust(sim, (s, c) => P.zahajSoutez(s, c));
    const sk = spocitejSkluz(sim.s, sim.h.t);
    expect(sk.pres).toBe(0);
    expect(sk.volno).toBeGreaterThan(60);
    const finale = koloDruhu(sim.s, 'finale');
    const navrh = Object.fromEntries(sk.prodlouzeni.map((u) => [u.koloId, u.na]));
    expect(navrh[finale.id]).toBe(10);
    for (const k of aktivniKola(sim.s)) {
      if (k.rezimQcpr === 'trenink') expect(navrh[k.id]).toBeUndefined();
      else if (k.druh !== 'finale') expect(navrh[k.id]).toBe(5);
    }
    // Po použití návrhu už nic dalšího nenavrhne.
    for (const u of sk.prodlouzeni) spust(sim, (s, c) => P.zmenDelkuKola(s, c, u.koloId, u.na));
    expect(spocitejSkluz(sim.s, sim.h.t).prodlouzeni).toEqual([]);
  });

  it('málo času navíc: navrhne jen to, co se vejde, a 5 minut nechá volných', () => {
    const sim = novaSim(25, 'tymy', 50);
    spust(sim, (s, c) => P.zahajSoutez(s, c));
    const sk = spocitejSkluz(sim.s, sim.h.t);
    const pridano = sk.prodlouzeni.reduce((a, u) => a + u.usetri, 0);
    expect(pridano).toBeGreaterThan(0);
    expect(pridano).toBeLessThanOrEqual(sk.volno - 5);
    expect(sk.prodlouzeni.every((u) => u.na <= 5)).toBe(true);
  });

  it('kolo, které už běží nebo skončilo, se neprodlužuje', () => {
    const sim = novaSim(25, 'tymy', 120);
    spust(sim, (s, c) => P.zahajSoutez(s, c));
    const kval = koloDruhu(sim.s, 'kval');
    odehrajKolo(sim, kval, (id, _k, x) => hodnoty(40 + cislo(x.s, id) * 7));
    spust(sim, (s, c) => P.uzavriKolo(s, c, kval.id));
    const druhe = aktivniKola(sim.s).find((k) => k.druh === 'hra')!;
    spust(sim, (s, c) => P.pripravKolo(s, c, druhe.id));
    const r = sim.s.rozjizdky.find((x) => x.koloId === druhe.id)!;
    spust(sim, (s, c) => P.spustCasovac(s, c, r.id, null));
    const sk = spocitejSkluz(sim.s, sim.h.t);
    expect(sk.prodlouzeni.some((u) => u.koloId === druhe.id || u.koloId === kval.id)).toBe(false);
    expect(sk.prodlouzeni.some((u) => u.koloId === koloDruhu(sim.s, 'finale').id)).toBe(true);
  });

  it('jednotlivci: pokusy neprodlužuje nad doporučené maximum', () => {
    const sim = novaSim(8, 'jednotlivci', 120);
    spust(sim, (s, c) => P.zahajSoutez(s, c));
    const sk = spocitejSkluz(sim.s, sim.h.t);
    expect(sk.prodlouzeni.every((u) => u.na <= 2)).toBe(true);
  });

  it('když je soutěž pozadu, prodloužení nenavrhuje', () => {
    const sim = novaSim(25, 'tymy', 50);
    spust(sim, (s, c) => P.zahajSoutez(s, c));
    sim.h.posun(30 * 60000);
    const sk = spocitejSkluz(sim.s, sim.h.t);
    expect(sk.pres).toBeGreaterThan(0);
    expect(sk.prodlouzeni).toEqual([]);
  });
});
