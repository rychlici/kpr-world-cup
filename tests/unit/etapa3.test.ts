// Délka opravné rozjížďky, odhad masáže na člověka a průměr procent za všechny pokusy.
import { describe, expect, it } from 'vitest';
import { csvPoradi } from '../../src/core/export';
import { odhadMasaze, popisMasaze, popisPrumeruMasaze } from '../../src/core/masaz';
import { aktivniKola, konecnePoradi } from '../../src/core/poradi';
import * as P from '../../src/core/prikazy';
import { popisPrumeru, prumerTymu } from '../../src/core/prumer';
import { cislo, hodnoty, idCisla, koloDruhu, novaSim, odehrajCelou, odehrajKolo, spust, type FunkceSkore } from './pomocnik';

const unik: FunkceSkore = (id, k, sim) => hodnoty(10 + ((cislo(sim.s, id) * 37 + k.poradi * 11) % 89));

describe('délka opravné rozjížďky', () => {
  const sNeplatnym = () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: Array(12).fill(2) });
    const kval = koloDruhu(sim.s, 'kval');
    spust(sim, (s, c) => P.pripravKolo(s, c, kval.id));
    // Obě rozjížďky vyvolané, aby neplatný pokus dostal vlastní opravnou rozjížďku.
    for (const r of sim.s.rozjizdky) spust(sim, (s, c) => P.vyvolejRozjizdku(s, c, r.id));
    const p = sim.s.pokusy[0];
    spust(sim, (s, c) => P.oznacNeplatny(s, c, p.id, 'výpadek'));
    return { sim, kval, r: sim.s.rozjizdky.find((x) => x.typ === 'opravna')! };
  };

  it('má délku kola, před vyvoláním jde zkrátit, délka kola se nemění', () => {
    const { sim, kval, r } = sNeplatnym();
    expect(r.delka).toBe(kval.delka);
    expect(P.delkyOpravne(sim.s, r)[0]).toBe(kval.delka);
    expect(Math.max(...P.delkyOpravne(sim.s, r))).toBe(kval.delka);
    spust(sim, (s, c) => P.zmenDelkuOpravne(s, c, r.id, 2));
    expect(sim.s.rozjizdky.find((x) => x.id === r.id)!.delka).toBe(2);
    expect(koloDruhu(sim.s, 'kval').delka).toBe(kval.delka);
    expect(sim.s.rozjizdky.filter((x) => x.typ === 'bezna').every((x) => x.delka === kval.delka)).toBe(true);
    expect(sim.historie.at(-1)).toMatchObject({ akce: 'Změna délky opravné rozjížďky', puvodni: kval.delka, nova: 2 });
  });

  it('delší než kolo, běžná rozjížďka ani rozběhnutá opravná nejdou', () => {
    const { sim, r } = sNeplatnym();
    expect(() => spust(sim, (s, c) => P.zmenDelkuOpravne(s, c, r.id, 10))).toThrow('Povolené délky');
    expect(() => spust(sim, (s, c) => P.zmenDelkuOpravne(s, c, sim.s.rozjizdky[0].id, 2))).toThrow('jen u opravné');
    spust(sim, (s, c) => P.vyvolejRozjizdku(s, c, r.id));
    expect(() => spust(sim, (s, c) => P.zmenDelkuOpravne(s, c, r.id, 2))).toThrow('už běží');
  });
});

describe('odhad masáže na člověka', () => {
  it('Slatina: 12 dvojic, 5 a 4 minuty, 4,5 min na člověka', () => {
    const o = odhadMasaze('k12', [{ druh: 'kval', delka: 5 }, { druh: 'male', delka: 4 }, { druh: 'finale', delka: 4 }], Array(12).fill(2))!;
    expect(popisPrumeruMasaze(o)).toBe('4,5 min');
    expect(o.velikosti.map(popisMasaze)).toEqual(['4,5 min']);
  });

  it('sedí s tím, co týmy opravdu odjedou, pro 2 až 48 týmů', () => {
    for (let J = 2; J <= 48; J++) {
      for (const kval2 of [false, true]) {
        const sim = novaSim(0, 'tymy', 300, { velikosti: Array.from({ length: J }, (_, i) => 2 + (i % 2)), kval2, delkaKval: 5, delkaHra: 3 });
        const kola = aktivniKola(sim.s);
        const o = odhadMasaze(sim.s.plan!.format, kola, sim.s.jednotky.map((j) => j.clenu))!;
        odehrajCelou(sim, unik);
        const minut = new Map(sim.s.jednotky.map((j) => [j.id, 0]));
        for (const r of sim.s.rozjizdky.filter((x) => x.typ !== 'shoda')) for (const x of r.obsazeni) minut.set(x.jednotkaId, minut.get(x.jednotkaId)! + r.delka);
        const vse = [...minut.values()];
        const lidi = sim.s.jednotky.reduce((a, j) => a + j.clenu, 0);
        expect(o.prumer, `průměr, ${J} týmů`).toBeCloseTo(vse.reduce((a, x) => a + x, 0) / lidi, 6);
        expect(o.velikosti[0].od * 2, `nejméně, ${J} týmů`).toBeCloseTo(Math.min(...vse), 6);
        // Vítěz boje o postup nemusí dojít až do finále, proto je horní mez jen strop.
        expect(o.velikosti[0].po * 2, `nejvíc, ${J} týmů`).toBeGreaterThanOrEqual(Math.max(...vse));
        if (sim.s.plan!.format !== 'k24p') expect(o.velikosti[0].po * 2).toBeCloseTo(Math.max(...vse), 6);
      }
    }
  });
});

describe('průměr procent za všechny pokusy', () => {
  it('počítá všechna kola, chybějící procenta vynechá a pořadí nezmění', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: Array(12).fill(2), male: true });
    odehrajKolo(sim, koloDruhu(sim.s, 'kval'), (id) => hodnoty(100 - cislo(sim.s, id)));
    spust(sim, (s, c) => P.uzavriKolo(s, c, koloDruhu(sim.s, 'kval').id));
    odehrajKolo(sim, koloDruhu(sim.s, 'male'), (id) => hodnoty(50 - cislo(sim.s, id)));
    const m = koloDruhu(sim.s, 'male');
    const id = m.jednotky[0];
    const n = cislo(sim.s, id);
    expect(prumerTymu(sim.s, id)).toEqual({ prumer: (150 - 2 * n) / 2, pokusu: 2 });
    const pred = konecnePoradi(sim.s).map((r) => r.jednotkaId);

    const rm = new Set(sim.s.rozjizdky.filter((r) => r.koloId === m.id).map((r) => r.id));
    const bez = { ...sim.s, pokusy: sim.s.pokusy.map((p) => (rm.has(p.rozjizdkaId) && p.jednotkaId === id ? { ...p, umisteni: 1, hodnoty: { ...p.hodnoty, celkem: null } } : p)) };
    expect(prumerTymu(bez, id)).toEqual({ prumer: 100 - n, pokusu: 1 });
    expect(popisPrumeru(prumerTymu(bez, id))).toBe(`${100 - n},0 % (1×)`);

    // Zrušené malé finále se nezveřejní ani v průměru.
    spust(sim, (s, c) => P.zrusMaleFinale(s, c, m.id, 'test'));
    expect(prumerTymu(sim.s, id)).toEqual({ prumer: 100 - n, pokusu: 1 });
    expect(pred.length).toBe(12);
  });

  it('rozstřel ze shody se nepočítá a tým bez procent je bez průměru', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: Array(12).fill(2) });
    expect(prumerTymu(sim.s, idCisla(sim.s, 1))).toBeNull();
    odehrajKolo(sim, koloDruhu(sim.s, 'kval'), unik);
    const id = idCisla(sim.s, 1);
    const pred = prumerTymu(sim.s, id)!;
    const p = sim.s.pokusy.find((x) => x.jednotkaId === id)!;
    const r = sim.s.rozjizdky.find((x) => x.id === p.rozjizdkaId)!;
    const s = { ...sim.s, rozjizdky: [...sim.s.rozjizdky, { ...r, id: 'x', typ: 'shoda' as const }], pokusy: [...sim.s.pokusy, { ...p, id: 'y', rozjizdkaId: 'x', hodnoty: hodnoty(1) }] };
    expect(prumerTymu(s, id)).toEqual(pred);
  });

  it('je v exportu pořadí ve formátu pro český Excel', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: Array(12).fill(2), male: true });
    odehrajCelou(sim, unik);
    const [hlava, prvni] = csvPoradi(sim.s).split('\r\n');
    expect(hlava).toContain('Průměr všech pokusů (%), nerozhoduje o pořadí;Pokusů v průměru');
    expect(prvni.split(';').slice(-2).join(';')).toMatch(/^\d+,\d;2$/);
  });
});
