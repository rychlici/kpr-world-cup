// Opravy z auditu: pořadí finalistů během finále, kam po rozstřelu, řetěz pokusů v rozstřelu,
// vyhlášení po opravě, semifinále hadem podle rozstřelů a počet bojů o postup v plánu.
import { describe, expect, it } from 'vitest';
import * as P from '../../src/core/prikazy';
import { konecnePoradi, otevreneShody, poradiKola, poradiProSemiHadem, postupZRozstrelu } from '../../src/core/poradi';
import { pocetBoju } from '../../src/core/planovac';
import { vysledekRozstrelu } from '../../src/core/rozstrel';
import type { Kolo, Pokus } from '../../src/core/types';
import { cislo, hodnoty, idCisla, koloDruhu, novaSim, odehrajCelou, odehrajKolo, spust, type FunkceSkore, type Sim } from './pomocnik';

const velikosti12 = [3, ...Array(11).fill(2)];
const pokusVKole = (sim: Sim, koloId: string, c: number): Pokus => {
  const rozj = new Set(sim.s.rozjizdky.filter((r) => r.koloId === koloId && r.typ !== 'shoda').map((r) => r.id));
  return sim.s.pokusy.find((p) => rozj.has(p.rozjizdkaId) && cislo(sim.s, p.jednotkaId) === c && p.stav === 'zverejneno')!;
};
const kp = (sim: Sim) => konecnePoradi(sim.s).map((r) => cislo(sim.s, r.jednotkaId));

/** Odehraje rozstřel ze shody: založí, vyvolá, zapíše skóre a potvrdí. Vrátí rozjížďku. */
function rozstrel(sim: Sim, o: ReturnType<typeof otevreneShody>[number], skore: (c: number) => number) {
  const pred = new Set(sim.s.rozjizdky.map((r) => r.id));
  spust(sim, (s, c) => P.zalozRozstrelZeShody(s, c, o));
  const r = sim.s.rozjizdky.find((x) => !pred.has(x.id))!;
  spust(sim, (s, c) => P.vyvolejRozjizdku(s, c, r.id));
  sim.h.posun(65000);
  for (const p of sim.s.pokusy.filter((x) => x.rozjizdkaId === r.id && x.stav === 'nezadano')) {
    spust(sim, (s, c) => P.ulozAZverejni(s, c, p.id, hodnoty(skore(cislo(s, p.jednotkaId)))));
  }
  spust(sim, (s, c) => P.potvrdRozstrel(s, c, r.id));
  return r;
}

describe('Finále během hry: finalisté bez všech výsledků podle předchozího kola', () => {
  it('7 až 12: podle místa v kvalifikační rozjížďce a procent, po všech výsledcích podle finále', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: velikosti12, male: false });
    const kval = koloDruhu(sim.s, 'kval');
    odehrajKolo(sim, kval, (id, _k, s) => hodnoty(40 + cislo(s.s, id)));
    spust(sim, (s, c) => P.uzavriKolo(s, c, kval.id));
    // Rozjížďka 1: týmy 1 až 6, rozjížďka 2: 7 až 12. Postupují 6, 5, 4 a 12, 11, 10.
    const fin = koloDruhu(sim.s, 'finale');
    spust(sim, (s, c) => P.pripravKolo(s, c, fin.id));
    const r = sim.s.rozjizdky.find((x) => x.koloId === fin.id)!;
    spust(sim, (s, c) => P.vyvolejRozjizdku(s, c, r.id));
    // Zapíše se jen jeden výsledek, tým 4 (ve finále 0 %). Pořadí se nesmí změnit podle finále.
    const p4 = sim.s.pokusy.find((p) => p.rozjizdkaId === r.id && cislo(sim.s, p.jednotkaId) === 4)!;
    spust(sim, (s, c) => P.ulozAZverejni(s, c, p4.id, hodnoty(99)));
    const k = konecnePoradi(sim.s);
    expect(kp(sim).slice(0, 6)).toEqual([12, 6, 11, 5, 10, 4]);
    expect(k.slice(0, 6).every((x) => x.faze === 'KVALIFIKACE')).toBe(true);
    expect(new Set(k.slice(0, 6).map((x) => x.misto)).size).toBe(6);
    // Všechny výsledky: finále hned rozhoduje.
    for (const p of sim.s.pokusy.filter((x) => x.rozjizdkaId === r.id && x.stav === 'nezadano')) {
      spust(sim, (s, c) => P.ulozAZverejni(s, c, p.id, hodnoty(50 + cislo(s, p.jednotkaId))));
    }
    expect(kp(sim).slice(0, 6)).toEqual([4, 12, 11, 10, 6, 5]);
    expect(konecnePoradi(sim.s)[0].faze).toBe('FINÁLE');
  });

  it('13 až 18: podle semifinále', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: Array(16).fill(4) });
    const unik: FunkceSkore = (id, k, s) => hodnoty(10 + ((cislo(s.s, id) * 37 + k.poradi * 11) % 89));
    for (const druh of ['kval', 'semi'] as Kolo['druh'][]) {
      const k = koloDruhu(sim.s, druh);
      odehrajKolo(sim, k, unik);
      spust(sim, (s, c) => P.uzavriKolo(s, c, k.id));
    }
    const semi = koloDruhu(sim.s, 'semi');
    const fin = koloDruhu(sim.s, 'finale');
    spust(sim, (s, c) => P.pripravKolo(s, c, fin.id));
    const pk = poradiKola(sim.s, semi);
    const ocek = [0, 1, 2].flatMap((m) =>
      pk.skupiny.map((g) => [...g.radky].sort((a, b) => a.pozice - b.pozice)[m]).sort((a, b) => (b.skore ?? 0) - (a.skore ?? 0)),
    ).map((r) => cislo(sim.s, r.jednotkaId));
    expect(kp(sim).slice(0, 6)).toEqual(ocek);
    expect(konecnePoradi(sim.s)[0].faze).toBe('SEMIFINÁLE');
  });
});

describe('Rozstřel ze shody v běžícím kole: obrazovka ukáže, kam kdo jde', () => {
  const sKvalShodou = (male: boolean) => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: velikosti12, male });
    const kval = koloDruhu(sim.s, 'kval');
    // Rozjížďka 1: týmy 3 a 4 mají stejné skóre na 3. a 4. místě (hranice finále).
    odehrajKolo(sim, kval, (id, _k, s) => {
      const c = cislo(s.s, id);
      return hodnoty(c === 3 || c === 4 ? 70 : c <= 2 ? 90 - c : 40 + c);
    });
    const o = otevreneShody(sim.s).find((x) => x.relevantni)!;
    expect(o.jednotky.map((id) => cislo(sim.s, id)).sort()).toEqual([3, 4]);
    return { sim, o };
  };

  it('s malým finále: FINÁLE a MALÉ FINÁLE', () => {
    const { sim, o } = sKvalShodou(true);
    rozstrel(sim, o, (c) => (c === 3 ? 80 : 60));
    const v = sim.s.obrazovka.vysledekShody!;
    expect(vysledekRozstrelu(sim.s, v.shodaId, v.krok)!.radky.map((x) => [cislo(sim.s, x.id), x.dale])).toEqual([
      [3, 'FINÁLE'],
      [4, 'MALÉ FINÁLE'],
    ]);
  });

  it('bez malého finále: FINÁLE a NEPOSTUPUJE', () => {
    const { sim, o } = sKvalShodou(false);
    rozstrel(sim, o, (c) => (c === 4 ? 80 : 60));
    const v = sim.s.obrazovka.vysledekShody!;
    expect(vysledekRozstrelu(sim.s, v.shodaId, v.krok)!.radky.map((x) => [cislo(sim.s, x.id), x.dale])).toEqual([
      [4, 'FINÁLE'],
      [3, 'NEPOSTUPUJE'],
    ]);
  });

  it('24 týmů: přímý postup do rozstřelů a boj o postup', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: Array(24).fill(4) });
    const kval = koloDruhu(sim.s, 'kval');
    // Rozjížďka 1 (týmy 1 až 6): 4. a 5. místo se shodou.
    odehrajKolo(sim, kval, (id, _k, s) => {
      const c = cislo(s.s, id);
      return hodnoty(c === 4 || c === 5 ? 70 : c <= 3 ? 90 - c : 20 + c);
    });
    const o = otevreneShody(sim.s).find((x) => x.jednotky.some((id) => cislo(sim.s, id) === 4))!;
    rozstrel(sim, o, (c) => (c === 5 ? 80 : 60));
    const v = sim.s.obrazovka.vysledekShody!;
    expect(vysledekRozstrelu(sim.s, v.shodaId, v.krok)!.radky.map((x) => [cislo(sim.s, x.id), x.dale])).toEqual([
      [5, 'ROZSTŘELY'],
      [4, 'BOJ O 17. MÍSTO'],
    ]);
  });
});

describe('Oprava staršího rozstřelu ze shody', () => {
  it('bere hodnoty jen z toho rozstřelu, ne z pozdějšího', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: Array(8).fill(4), male: false });
    const kval = koloDruhu(sim.s, 'kval');
    odehrajKolo(sim, kval, (id, _k, s) => hodnoty(50 + cislo(s.s, id)));
    spust(sim, (s, c) => P.uzavriKolo(s, c, kval.id));
    const fin = koloDruhu(sim.s, 'finale');
    // Ve finále mají 6, 7 a 8 stejné skóre o 1. místo.
    odehrajKolo(sim, fin, (id, _k, s) => hodnoty(cislo(s.s, id) >= 6 ? 95 : 60 + cislo(s.s, id)));
    let o = otevreneShody(sim.s)[0];
    const r1 = rozstrel(sim, o, (c) => (c === 8 ? 90 : 70)); // 8, pak shoda 6 a 7
    o = otevreneShody(sim.s)[0];
    expect(o.jednotky.map((id) => cislo(sim.s, id)).sort()).toEqual([6, 7]);
    rozstrel(sim, o, (c) => (c === 6 ? 50 : 40)); // 6 před 7
    const sh = sim.s.shody.find((x) => x.kontext === 'finale')!;
    expect(sh.skupiny.map((g) => g.map((id) => cislo(sim.s, id)))).toEqual([[8], [6], [7]]);
    // Oprava týmu 7 v 1. rozstřelu na 71: 7 je v 1. rozstřelu druhý, 2. rozstřel se zruší.
    const p7 = sim.s.pokusy.find((p) => p.rozjizdkaId === r1.id && cislo(sim.s, p.jednotkaId) === 7)!;
    spust(sim, (s, c) => P.opravVysledek(s, c, p7.id, hodnoty(71)));
    const sh2 = sim.s.shody.find((x) => x.id === sh.id)!;
    expect(sh2.kroky[0].vysledek.map((g) => g.map((id) => cislo(sim.s, id)))).toEqual([[8], [7], [6]]);
    expect(sh2.kroky[0].hodnoty[idCisla(sim.s, 6)].celkem).toBe(70);
    expect(sh2.kroky[0].hodnoty[idCisla(sim.s, 7)].celkem).toBe(71);
    expect(sh2.kroky.length).toBe(1);
    expect(sh2.skupiny.map((g) => g.map((id) => cislo(sim.s, id)))).toEqual([[8], [7], [6]]);
  });
});

describe('Oprava po konci a vyhlášení', () => {
  const dokoncena = () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: Array(8).fill(4), male: false });
    odehrajCelou(sim, (id, _k, s) => hodnoty(50 + cislo(s.s, id)));
    spust(sim, (s, c) => P.odhalDalsiMisto(s, c, 6));
    spust(sim, (s, c) => P.odhalDalsiMisto(s, c, 6));
    return sim;
  };

  it('změní prvních 6 míst: vyhlášení začne znovu od 6. místa', () => {
    const sim = dokoncena();
    const fin = koloDruhu(sim.s, 'finale');
    const p3 = pokusVKole(sim, fin.id, 3);
    spust(sim, (s, c) => P.opravVysledek(s, c, p3.id, hodnoty(99)));
    expect(sim.s.ukonceno).not.toBeNull();
    expect(kp(sim)[0]).toBe(3);
    expect(sim.s.obrazovka.odhaleno).toBe(0);
    expect(sim.historie.some((h) => h.akce === 'Vyhlášení začne znovu, oprava změnila prvních 6 míst')).toBe(true);
  });

  it('nezmění pořadí: vyhlášení pokračuje', () => {
    const sim = dokoncena();
    const fin = koloDruhu(sim.s, 'finale');
    const p8 = pokusVKole(sim, fin.id, 8);
    spust(sim, (s, c) => P.opravVysledek(s, c, p8.id, hodnoty(99)));
    expect(sim.s.obrazovka.odhaleno).toBe(2);
  });
});

describe('Semifinále hadem u 19 až 48: podle místa v rozstřelu, pak procent', () => {
  for (const tymu of [24, 36]) {
    it(`${tymu} týmů`, () => {
      const sim = novaSim(0, 'tymy', 150, { velikosti: Array(tymu).fill(4) });
      spust(sim, (s, c) => P.zmenNastaveni(s, c, { semifinaleZpusob: 'had' }));
      const unik: FunkceSkore = (id, k, s) => hodnoty(10 + ((cislo(s.s, id) * 37 + k.poradi * 11) % 89));
      for (const druh of ['kval', 'boj', 'rozstrel'] as Kolo['druh'][]) {
        const k = sim.s.kola.find((x) => x.druh === druh && !x.vypusteno);
        if (!k) continue;
        odehrajKolo(sim, k, unik);
        for (const o of otevreneShody(sim.s)) spust(sim, (s, c) => P.rozhodniShodu(s, c, o, o.jednotky, 'hloubka', ''));
        spust(sim, (s, c) => P.uzavriKolo(s, c, k.id));
      }
      const roz = koloDruhu(sim.s, 'rozstrel');
      const pk = poradiKola(sim.s, roz);
      const ocek = [0, 1, 2, 3].flatMap((m) =>
        pk.skupiny.map((g) => [...g.radky].sort((a, b) => a.pozice - b.pozice)[m]).sort((a, b) => (b.skore ?? 0) - (a.skore ?? 0)),
      ).map((r) => r.jednotkaId);
      const r = poradiProSemiHadem(sim.s, postupZRozstrelu(sim.s)!)!;
      expect([...r.radky].sort((a, b) => a.pozice - b.pozice).map((x) => x.jednotkaId)).toEqual(ocek);
      const semi = koloDruhu(sim.s, 'semi');
      spust(sim, (s, c) => P.losujSemifinale(s, c, semi.id));
      const los = sim.s.losy.find((l) => l.koloId === semi.id)!;
      expect(los.skupiny[0]).toEqual([ocek[0], ocek[3], ocek[4], ocek[7], ocek[8], ocek[11]]);
      expect(los.skupiny[1]).toEqual([ocek[1], ocek[2], ocek[5], ocek[6], ocek[9], ocek[10]]);
    });
  }
});

describe('Plán: počet bojů o postup podle skutečných rozjížděk', () => {
  it('19 až 21 jeden boj, 22 až 24 dva', () => {
    expect([19, 20, 21, 22, 23, 24].map(pocetBoju)).toEqual([1, 1, 1, 2, 2, 2]);
    for (const n of [19, 20, 21, 22, 23, 24]) {
      const sim = novaSim(0, 'tymy', 150, { velikosti: Array(n).fill(4) });
      expect(sim.s.plan!.format).toBe('k24p');
      expect(sim.s.plan!.kola.find((k) => k.druh === 'boj')?.rozjizdek, String(n)).toBe(pocetBoju(n));
    }
  });

  it('ve hře se opravdu odehraje tolik bojů, kolik plán počítá', () => {
    for (const n of [19, 20, 21, 22, 24]) {
      const sim = novaSim(0, 'tymy', 150, { velikosti: Array(n).fill(4) });
      const kval = koloDruhu(sim.s, 'kval');
      odehrajKolo(sim, kval, (id, _k, s) => hodnoty(20 + cislo(s.s, id)));
      spust(sim, (s, c) => P.uzavriKolo(s, c, kval.id));
      const boj = koloDruhu(sim.s, 'boj');
      spust(sim, (s, c) => P.pripravKolo(s, c, boj.id));
      expect(sim.s.rozjizdky.filter((r) => r.koloId === boj.id).length, String(n)).toBe(sim.s.plan!.kola.find((k) => k.druh === 'boj')!.rozjizdek);
    }
  });
});

describe('Oprava malého finále při připraveném finále', () => {
  const doFinale = () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: velikosti12, male: true });
    for (const druh of ['kval', 'male'] as const) {
      odehrajKolo(sim, koloDruhu(sim.s, druh), (id, _k, s) => hodnoty(50 + cislo(s.s, id)));
      spust(sim, (s, c) => P.uzavriKolo(s, c, koloDruhu(s, druh).id));
    }
    spust(sim, (s, c) => P.pripravKolo(s, c, koloDruhu(s, 'finale').id));
    return sim;
  };

  it('jde opravit a změní pořadí 7. až 12. místa', () => {
    const sim = doFinale();
    const male = koloDruhu(sim.s, 'male');
    expect(koloDruhu(sim.s, 'finale').stav).toBe('pripraveno');
    const nejslabsi = pokusVKole(sim, male.id, 1);
    spust(sim, (s, c) => P.opravVysledek(s, c, nejslabsi.id, hodnoty(99)));
    expect(koloDruhu(sim.s, 'male').stav).toBe('uzavreno');
    expect(koloDruhu(sim.s, 'finale').stav).toBe('pripraveno');
    odehrajKolo(sim, koloDruhu(sim.s, 'finale'), (id, _k, s) => hodnoty(50 + cislo(s.s, id)));
    spust(sim, (s, c) => P.uzavriKolo(s, c, koloDruhu(s, 'finale').id));
    const poradi = konecnePoradi(sim.s);
    expect(cislo(sim.s, poradi.find((r) => r.misto === 7)!.jednotkaId)).toBe(1);
  });

  it('i po konci soutěže a během vyhlášení; vyhlášení pokračuje', () => {
    const sim = doFinale();
    odehrajKolo(sim, koloDruhu(sim.s, 'finale'), (id, _k, s) => hodnoty(50 + cislo(s.s, id)));
    spust(sim, (s, c) => P.uzavriKolo(s, c, koloDruhu(s, 'finale').id));
    expect(sim.s.ukonceno).not.toBeNull();
    spust(sim, (s, c) => P.odhalDalsiMisto(s, c, 6));
    const male = koloDruhu(sim.s, 'male');
    spust(sim, (s, c) => P.opravVysledek(s, c, pokusVKole(sim, male.id, 1).id, hodnoty(99)));
    expect(sim.s.ukonceno).not.toBeNull();
    expect(sim.s.obrazovka.odhaleno).toBe(1);
  });

  it('kvalifikaci při připraveném dalším kole opravit pořád nejde', () => {
    const sim = doFinale();
    const kval = koloDruhu(sim.s, 'kval');
    expect(() => P.opravVysledek(sim.s, { ted: sim.h.t } as never, pokusVKole(sim, kval.id, 5).id, hodnoty(10))).toThrow('Další kolo už je připravené');
  });
});

describe('Neplatný pokus v boji o postup zůstane ve svém boji', () => {
  it('boj o 17. místo nejde do rozjížďky boje o 18. místo', () => {
    const sim = novaSim(0, 'tymy', 150, { velikosti: Array(24).fill(4) });
    const kval = koloDruhu(sim.s, 'kval');
    odehrajKolo(sim, kval, (id, _k, s) => hodnoty(20 + cislo(s.s, id)));
    spust(sim, (s, c) => P.uzavriKolo(s, c, kval.id));
    const boj = koloDruhu(sim.s, 'boj');
    spust(sim, (s, c) => P.pripravKolo(s, c, boj.id));
    const ko = sim.s.kola.find((k) => k.id === boj.id)!;
    const [r17, r18] = sim.s.rozjizdky.filter((r) => r.koloId === boj.id).sort((a, b) => a.cislo - b.cislo);
    expect(r17.obsazeni.every((o) => ko.skupiny[0].includes(o.jednotkaId))).toBe(true);
    spust(sim, (s, c) => P.vyvolejRozjizdku(s, c, r17.id));
    const p = sim.s.pokusy.find((x) => x.rozjizdkaId === r17.id)!;
    spust(sim, (s, c) => P.oznacNeplatny(s, c, p.id, 'figurína nevyhodnotila'));
    // Boj o 18. místo zůstane jen se svými 4 týmy, opakování jde do opravné rozjížďky boje o 17. místo.
    expect(sim.s.rozjizdky.find((r) => r.id === r18.id)!.obsazeni.length).toBe(4);
    const opr = sim.s.rozjizdky.find((r) => r.koloId === boj.id && r.typ === 'opravna')!;
    expect(opr.nazev).toBe('BOJ O 17. MÍSTO, OPRAVNÁ ROZJÍŽĎKA');
    expect(opr.obsazeni.map((o) => o.jednotkaId)).toEqual([p.jednotkaId]);
    // Neplatný pokus v boji o 18. místo nejde do opravné rozjížďky boje o 17. místo.
    spust(sim, (s, c) => P.vyvolejRozjizdku(s, c, r18.id));
    const p18 = sim.s.pokusy.find((x) => x.rozjizdkaId === r18.id)!;
    spust(sim, (s, c) => P.oznacNeplatny(s, c, p18.id, 'chyba'));
    expect(sim.s.rozjizdky.find((r) => r.id === opr.id)!.obsazeni.length).toBe(1);
    const opr18 = sim.s.rozjizdky.find((r) => r.koloId === boj.id && r.typ === 'opravna' && r.id !== opr.id)!;
    expect(opr18.nazev).toBe('BOJ O 18. MÍSTO, OPRAVNÁ ROZJÍŽĎKA');
    // Druhý neplatný pokus z boje o 17. místo se přidá k opravné rozjížďce svého boje.
    const p2 = sim.s.pokusy.find((x) => x.rozjizdkaId === r17.id && x.id !== p.id)!;
    spust(sim, (s, c) => P.oznacNeplatny(s, c, p2.id, 'chyba'));
    expect(sim.s.rozjizdky.find((r) => r.id === opr.id)!.obsazeni.length).toBe(2);
  });
});

describe('Opakování v rozstřelu ze shody zůstane ve své skupině', () => {
  it('dvě skupiny shody naráz: opakování, hodnoty i potvrzení patří správné skupině', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: Array(8).fill(4), male: false });
    const kval = koloDruhu(sim.s, 'kval');
    odehrajKolo(sim, kval, (id, _k, s) => hodnoty(50 + cislo(s.s, id)));
    spust(sim, (s, c) => P.uzavriKolo(s, c, kval.id));
    const fin = koloDruhu(sim.s, 'finale');
    // Ve finále (týmy 2, 3, 4, 6, 7, 8) mají 4, 6, 7 a 8 stejné skóre o 1. místo.
    odehrajKolo(sim, fin, (id, _k, s) => hodnoty(cislo(s.s, id) >= 6 || cislo(s.s, id) === 4 ? 95 : 60 + cislo(s.s, id)));
    rozstrel(sim, otevreneShody(sim.s)[0], (c) => (c <= 6 ? 80 : 70)); // zbydou dvě skupiny: 4 a 6, 7 a 8
    const os = otevreneShody(sim.s);
    const oA = os.find((x) => x.jednotky.some((id) => cislo(sim.s, id) === 4))!;
    const oB = os.find((x) => x.jednotky.some((id) => cislo(sim.s, id) === 7))!;
    expect(oA.jednotky.map((id) => cislo(sim.s, id)).sort()).toEqual([4, 6]);
    // Oba rozstřely založené, rozstřel skupiny 7 a 8 čeká.
    const pred = new Set(sim.s.rozjizdky.map((r) => r.id));
    spust(sim, (s, c) => P.zalozRozstrelZeShody(s, c, oA));
    const rA = sim.s.rozjizdky.find((x) => !pred.has(x.id))!;
    spust(sim, (s, c) => P.zalozRozstrelZeShody(s, c, oB));
    const rB = sim.s.rozjizdky.find((x) => !pred.has(x.id) && x.id !== rA.id)!;
    spust(sim, (s, c) => P.vyvolejRozjizdku(s, c, rA.id));
    sim.h.posun(65000);
    const p4 = sim.s.pokusy.find((p) => p.rozjizdkaId === rA.id && cislo(sim.s, p.jednotkaId) === 4)!;
    const p6 = sim.s.pokusy.find((p) => p.rozjizdkaId === rA.id && cislo(sim.s, p.jednotkaId) === 6)!;
    spust(sim, (s, c) => P.ulozAZverejni(s, c, p6.id, hodnoty(60)));
    spust(sim, (s, c) => P.oznacNeplatny(s, c, p4.id, 'figurína se nepřipojila'));
    // Tým 4 nejde do rozstřelu 7 a 8, ale do vlastního opakování.
    expect(sim.s.rozjizdky.find((r) => r.id === rB.id)!.obsazeni.map((o) => cislo(sim.s, o.jednotkaId)).sort()).toEqual([7, 8]);
    const op = sim.s.rozjizdky.find((r) => P.jeOpakovaniRozstrelu(r))!;
    expect(op.obsazeni.map((o) => cislo(sim.s, o.jednotkaId))).toEqual([4]);
    expect(P.opakovaniRozstrelu(sim.s, rA).map((r) => r.id)).toEqual([op.id]);
    expect(P.opakovaniRozstrelu(sim.s, rB)).toEqual([]);
    // Opakování: tým 4 má 50. Hodnoty pro shodu 4 a 6 jsou z opakování, ne z prvního rozstřelu.
    spust(sim, (s, c) => P.vyvolejRozjizdku(s, c, op.id));
    sim.h.posun(65000);
    const p4b = sim.s.pokusy.find((p) => p.rozjizdkaId === op.id)!;
    spust(sim, (s, c) => P.ulozAZverejni(s, c, p4b.id, hodnoty(50)));
    const h = P.hodnotyProShodu(sim.s, oA, oA.jednotky);
    expect(h[idCisla(sim.s, 4)]!.celkem).toBe(50);
    expect(h[idCisla(sim.s, 6)]!.celkem).toBe(60);
    spust(sim, (s, c) => P.potvrdRozstrel(s, c, rA.id));
    const sh = sim.s.shody.find((x) => x.kontext === 'finale')!;
    expect(sh.skupiny.map((g) => g.map((id) => cislo(sim.s, id)).sort())).toEqual([[6], [4], [7, 8]]);
  });
});
