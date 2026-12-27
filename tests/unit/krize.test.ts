// Krizové situace z ostré akce: odstoupení, neplatné pokusy, uzavření kola pořadatelem,
// zrušení přípravy kola, zrušení rozstřelu, pojistka při shodě. Pořadatel se nesmí zamknout.
import { describe, expect, it } from 'vitest';
import * as P from '../../src/core/prikazy';
import {
  aktivniKola, chybejiciVysledky, coBlokujeUzavreni, konecnePoradi, otevreneShody, napovedaRozdeleni, poradiKola, primoPostupujici, slozeniKola, tabulkaLigy,
} from '../../src/core/poradi';
import type { Hodnoty, Kolo, Pokus } from '../../src/core/types';
import { dorovnejTymy, rozdelDoTymu } from '../../src/core/ucastnici';
import { cislo, hodnoty, idCisla, koloDruhu, novaSim, odehrajKolo, rozhodniShody, spust, type FunkceSkore, type Sim } from './pomocnik';

const kolo = (sim: Sim, druh: Kolo['druh']) => koloDruhu(sim.s, druh);

/** Otevřené pokusy kola (bez rozstřelů ze shody), seřazené podle rozjížďky a figuríny. */
function pokusyKola(sim: Sim, k: Kolo, stav: Pokus['stav'] = 'nezadano'): Pokus[] {
  const rozj = sim.s.rozjizdky.filter((r) => r.koloId === k.id && r.typ !== 'shoda').sort((a, b) => a.cislo - b.cislo);
  return rozj.flatMap((r) => sim.s.pokusy.filter((p) => p.rozjizdkaId === r.id && p.stav === stav).sort((a, b) => a.figurina - b.figurina));
}

const pokusTymu = (sim: Sim, k: Kolo, n: number) => pokusyKola(sim, k).find((p) => p.jednotkaId === idCisla(sim.s, n))!;

function priprav(sim: Sim, druh: Kolo['druh']) {
  const k = kolo(sim, druh);
  const sl = slozeniKola(sim.s, k);
  if (sl.potrebujeLos) {
    spust(sim, (s, c) => P.losujSemifinale(s, c, k.id));
    spust(sim, (s, c) => P.uzamkniLos(s, c, k.id));
  } else spust(sim, (s, c) => P.pripravKolo(s, c, k.id));
  return kolo(sim, druh);
}

/** Zapíše všem otevřeným pokusům kola výsledek. */
function zapisVse(sim: Sim, druh: Kolo['druh'], skore: FunkceSkore) {
  const k = kolo(sim, druh);
  for (const p of pokusyKola(sim, k)) spust(sim, (s, c) => P.ulozAZverejni(s, c, p.id, skore(p.jednotkaId, k, sim)));
}

/** Skóre bez shod. */
const unik: FunkceSkore = (id, k, sim) => hodnoty(10 + ((cislo(sim.s, id) * 37 + k.poradi * 11) % 89), { hloubka: 50 + (cislo(sim.s, id) % 40) });

function zakladniKontrola(sim: Sim) {
  const kon = konecnePoradi(sim.s);
  expect(kon.length).toBe(sim.s.jednotky.length);
  expect(new Set(kon.map((r) => r.jednotkaId)).size).toBe(sim.s.jednotky.length);
  kon.forEach((r, i) => {
    expect(r.misto).toBeLessThanOrEqual(i + 1);
    expect(Number.isNaN(r.misto)).toBe(false);
    if (r.skore !== null) expect(r.skore).toBeGreaterThanOrEqual(0);
  });
  return kon;
}

describe('Slatina 10. 12.: přesně dnešní průběh už pořadatele nezamkne', () => {
  const velikosti = Array(12).fill(2);

  it('odpojené figuríny v kvalifikaci, odstoupení 5 týmů z malého finále, šestý tým zapomenutý na figuríně 5', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti, delkaKval: 4 });
    expect(sim.s.plan!.format).toBe('k12');
    expect(aktivniKola(sim.s).map((k) => k.druh)).toEqual(['kval', 'male', 'finale']);
    const kv = priprav(sim, 'kval');
    // Rozjížďka 1: tým 4 odpojená figurína. Rozjížďka 2: tým 12 odpojená figurína.
    spust(sim, (s, c) => P.oznacNeplatny(s, c, pokusTymu(sim, kv, 4).id, 'ODPOJENÁ FIGURÍNA'));
    spust(sim, (s, c) => P.oznacNeplatny(s, c, pokusTymu(sim, kv, 12).id, 'figurína odpojena'));
    const skore = [0, 90, 92, 98, 95, 96, 83, 98, 85, 80, 96, 94, 99];
    zapisVse(sim, 'kval', (id, _k, sm) => hodnoty(skore[cislo(sm.s, id)]));
    expect(coBlokujeUzavreni(sim.s, kolo(sim, 'kval'))).toEqual([]);
    spust(sim, (s, c) => P.uzavriKolo(s, c, kolo(sim, 'kval').id));

    // Malé finále: 5 týmů odstoupí (dnes 2x neplatný pokus), tým na figuríně 5 zůstane bez zásahu.
    const mf = priprav(sim, 'male');
    const vMalem = pokusyKola(sim, mf);
    expect(vMalem.map((p) => p.figurina)).toEqual([1, 2, 3, 4, 5, 6]);
    for (const p of vMalem.filter((x) => x.figurina !== 5)) spust(sim, (s, c) => P.oznacNenastoupil(s, c, p.id, 'kontumace'));
    // Žádná opravná rozjížďka nevznikla, nikdo nejde znovu.
    expect(sim.s.rozjizdky.filter((r) => r.koloId === mf.id).length).toBe(1);
    // Uzavření kola jmenovitě řekne, kdo chybí a kde ho zapsat: figurína 5 v rozjížďce MALÉ FINÁLE.
    const chybi = chybejiciVysledky(sim.s, kolo(sim, 'male'));
    expect(chybi.length).toBe(1);
    expect(chybi[0].figurina).toBe(5);
    expect(chybi[0].rozjizdka).toBe('MALÉ FINÁLE');
    expect(chybi[0].pokusId).toBe(vMalem.find((p) => p.figurina === 5)!.id);
    // Pořadatel kolo uzavře, i když šestý tým výsledek nemá.
    spust(sim, (s, c) => P.uzavriKoloPoradatelem(s, c, kolo(sim, 'male').id, 'Týmy nechtějí hrát o nižší místa'));
    expect(kolo(sim, 'male').stav).toBe('uzavreno');
    // Finále jde připravit a dohrát.
    const fin = priprav(sim, 'finale');
    expect(fin.stav).toBe('pripraveno');
    zapisVse(sim, 'finale', (id, _k, sm) => hodnoty(70 + cislo(sm.s, id)));
    spust(sim, (s, c) => P.uzavriKolo(s, c, kolo(sim, 'finale').id));
    expect(sim.s.ukonceno).not.toBeNull();
    const kon = zakladniKontrola(sim);
    // Žádná vymyšlená procenta: 6 týmů malého finále bez výsledku sdílí 7. místo.
    const male = kon.filter((r) => r.faze === 'MALÉ FINÁLE');
    expect(male.length).toBe(6);
    expect(male.every((r) => r.misto === 7 && r.skore === null)).toBe(true);
  });

  it('neplatný pokus a jeho opakování: opakování jde označit NENASTOUPIL a kolo uzavřít', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti });
    const kv = priprav(sim, 'kval');
    zapisVse(sim, 'kval', unik);
    spust(sim, (s, c) => P.uzavriKolo(s, c, kv.id));
    const mf = priprav(sim, 'male');
    const prvni = pokusyKola(sim, mf)[0];
    spust(sim, (s, c) => P.oznacNeplatny(s, c, prvni.id, 'tým odešel'));
    const opak = pokusyKola(sim, kolo(sim, 'male')).find((p) => p.jednotkaId === prvni.jednotkaId)!;
    expect(sim.s.rozjizdky.find((r) => r.id === opak.rozjizdkaId)!.typ).toBe('opravna');
    spust(sim, (s, c) => P.oznacNenastoupil(s, c, opak.id, 'odstoupil'));
    zapisVse(sim, 'male', unik);
    expect(coBlokujeUzavreni(sim.s, kolo(sim, 'male'))).toEqual([]);
    spust(sim, (s, c) => P.uzavriKolo(s, c, kolo(sim, 'male').id));
    // V pořadí malého finále je poslední, bez procent.
    const rad = poradiKola(sim.s, kolo(sim, 'male')).skupiny[0].radky.sort((a, b) => a.pozice - b.pozice);
    expect(rad[rad.length - 1].jednotkaId).toBe(prvni.jednotkaId);
    expect(rad[rad.length - 1].nenastoupil).toBe(true);
    expect(rad[rad.length - 1].skore).toBeNull();
  });
});

describe('NENASTOUPIL: pravidla a návrat', () => {
  it('jde vrátit, dokud je kolo otevřené; zveřejněný výsledek ani rozstřel ze shody nejde označit', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: Array(12).fill(2) });
    const kv = priprav(sim, 'kval');
    const p = pokusyKola(sim, kv)[0];
    expect(() => P.oznacNenastoupil(sim.s, sim.h.ctx(), p.id, '  ')).toThrow(/důvod/);
    spust(sim, (s, c) => P.oznacNenastoupil(s, c, p.id, 'nedostavil se'));
    expect(sim.s.pokusy.find((x) => x.id === p.id)!.stav).toBe('nenastoupil');
    spust(sim, (s, c) => P.vratNenastoupil(s, c, p.id));
    expect(sim.s.pokusy.find((x) => x.id === p.id)!.stav).toBe('nezadano');
    zapisVse(sim, 'kval', unik);
    expect(() => P.oznacNenastoupil(sim.s, sim.h.ctx(), p.id, 'x')).toThrow(/zveřejněný/);
    spust(sim, (s, c) => P.uzavriKolo(s, c, kv.id));
    expect(sim.historie.some((h) => h.akce.startsWith('NENASTOUPIL'))).toBe(true);
    expect(sim.historie.some((h) => h.akce.startsWith('Zrušeno NENASTOUPIL'))).toBe(true);
  });

  it('v lize dostane nenastoupený tým za kolo 0 bodů', () => {
    const sim = novaSim(5, 'jednotlivci', 60);
    expect(sim.s.plan!.format).toBe('liga');
    const k = aktivniKola(sim.s)[0];
    spust(sim, (s, c) => P.pripravKolo(s, c, k.id));
    const ps = pokusyKola(sim, aktivniKola(sim.s)[0]);
    spust(sim, (s, c) => P.oznacNenastoupil(s, c, ps[0].id, 'odešel'));
    for (const p of ps.slice(1)) spust(sim, (s, c) => P.ulozAZverejni(s, c, p.id, hodnoty(50 + cislo(sim.s, p.jednotkaId))));
    expect(coBlokujeUzavreni(sim.s, aktivniKola(sim.s)[0])).toEqual([]);
    const t = tabulkaLigy(sim.s);
    expect(t.radky.find((r) => r.jednotkaId === ps[0].jednotkaId)!.body).toBe(0);
  });
});

describe('Zrušení přípravy kola a oprava předchozího kola', () => {
  it('oprava kvalifikace po připravení bojů o postup: zrušit přípravu, opravit, připravit znovu', () => {
    const sim = novaSim(0, 'tymy', 180, { velikosti: Array(24).fill(4) });
    expect(sim.s.plan!.format).toBe('k24p');
    priprav(sim, 'kval');
    zapisVse(sim, 'kval', unik);
    spust(sim, (s, c) => P.uzavriKolo(s, c, kolo(sim, 'kval').id));
    priprav(sim, 'boj');
    const p = sim.s.pokusy.find((x) => x.rozjizdkaId === sim.s.rozjizdky.find((r) => r.koloId === kolo(sim, 'kval').id)!.id)!;
    expect(() => P.opravVysledek(sim.s, sim.h.ctx(), p.id, hodnoty(1))).toThrow(/ZRUŠIT PŘÍPRAVU KOLA/);
    spust(sim, (s, c) => P.zrusPripravuKola(s, c, kolo(sim, 'boj').id));
    expect(kolo(sim, 'boj').stav).toBe('planovano');
    expect(sim.s.rozjizdky.some((r) => r.koloId === kolo(sim, 'boj').id)).toBe(false);
    spust(sim, (s, c) => P.opravVysledek(s, c, p.id, hodnoty(1)));
    priprav(sim, 'boj');
    expect(kolo(sim, 'boj').jednotky).toContain(p.jednotkaId);
  });

  it('přípravu nejde zrušit, když už je v kole výsledek', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: Array(12).fill(2) });
    priprav(sim, 'kval');
    zapisVse(sim, 'kval', unik);
    spust(sim, (s, c) => P.uzavriKolo(s, c, kolo(sim, 'kval').id));
    const mf = priprav(sim, 'male');
    spust(sim, (s, c) => P.ulozAZverejni(s, c, pokusyKola(sim, mf)[0].id, hodnoty(50)));
    expect(() => P.zrusPripravuKola(sim.s, sim.h.ctx(), mf.id)).toThrow(/zapsaný výsledek/);
  });
});

describe('Shoda: zrušení rozstřelu a pojistka podle kvalifikace', () => {
  it('pojistka nepočítá chybějící hodnotu jako nulu', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: Array(12).fill(2) });
    priprav(sim, 'kval');
    const [a, b, c] = [1, 2, 3].map((n) => idCisla(sim.s, n));
    // Bez kvalifikace pojistka nerozhodne.
    expect(napovedaRozdeleni(sim.s, [a, b]).rozhodla).toBe(false);
    const k = kolo(sim, 'kval');
    const zapis = (n: number, h: Hodnoty) => spust(sim, (s, x) => P.ulozAZverejni(s, x, pokusTymu(sim, kolo(sim, 'kval'), n).id, h));
    zapis(1, hodnoty(96, { hloubka: 90 }));
    zapis(2, hodnoty(96, { hloubka: 95 }));
    zapis(3, hodnoty(96));
    void k;
    // Stejné celkové %, hloubka rozhodne.
    const p = napovedaRozdeleni(sim.s, [a, b]);
    expect(p.rozhodla).toBe(true);
    expect(p.skupiny).toEqual([[b], [a]]);
    // Tým 3 hloubku nemá: mezi týmy se stejným % pojistka nerozhodne.
    expect(napovedaRozdeleni(sim.s, [a, c]).rozhodla).toBe(false);
  });

  it('rozstřel, který týmy odmítnou: zrušit a rozhodnout pojistkou', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: Array(12).fill(2) });
    // Kvalifikace: v rozjížďce 1 shoda 3. a 4. místa (hranice finále).
    priprav(sim, 'kval');
    const sk = [0, 99, 98, 90, 90, 80, 70, 97, 96, 95, 60, 50, 40];
    zapisVse(sim, 'kval', (id, _k, sm) => hodnoty(sk[cislo(sm.s, id)], { hloubka: cislo(sm.s, id) === 4 ? 88 : 77 }));
    const o = otevreneShody(sim.s)[0];
    expect(o.jednotky.map((id) => cislo(sim.s, id)).sort()).toEqual([3, 4]);
    spust(sim, (s, c) => P.zalozRozstrelZeShody(s, c, o));
    const rz = sim.s.rozjizdky.find((r) => r.typ === 'shoda')!;
    // Tým v rozstřelu nejde označit NENASTOUPIL, jen zrušit rozstřel.
    const pr = sim.s.pokusy.find((p) => p.rozjizdkaId === rz.id)!;
    expect(() => P.oznacNenastoupil(sim.s, sim.h.ctx(), pr.id, 'odmítli')).toThrow(/ZRUŠIT ROZSTŘEL/);
    spust(sim, (s, c) => P.ulozAZverejni(s, c, pr.id, hodnoty(70)));
    spust(sim, (s, c) => P.zrusRozstrelZeShody(s, c, rz.id));
    expect(sim.s.rozjizdky.some((r) => r.typ === 'shoda')).toBe(false);
    expect(sim.historie.some((h) => h.akce.startsWith('ROZSTŘEL ZE SHODY zrušen'))).toBe(true);
    // Shoda je dál otevřená a pojistka ji rozhodne podle hloubky z kvalifikace.
    const o2 = otevreneShody(sim.s)[0];
    const pj = napovedaRozdeleni(sim.s, o2.jednotky);
    expect(pj.rozhodla).toBe(true);
    expect(cislo(sim.s, pj.skupiny[0][0])).toBe(4);
    spust(sim, (s, c) => P.rozhodniShodu(s, c, o2, pj.skupiny.flat(), null, 'Pojistka podle kvalifikace'));
    expect(otevreneShody(sim.s)).toEqual([]);
    spust(sim, (s, c) => P.uzavriKolo(s, c, kolo(sim, 'kval').id));
    // U 7 až 12 týmů postupují první 3 z rozjížďky do finále.
    expect(primoPostupujici(sim.s)).toContain(idCisla(sim.s, 4));
    expect(primoPostupujici(sim.s)).not.toContain(idCisla(sim.s, 3));
  });
});

describe('Vyhlášení: dvojklik neodhalí dvě místa', () => {
  it('druhé kliknutí se stejným výchozím stavem nic neudělá', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: Array(12).fill(2), male: false });
    for (const k of aktivniKola(sim.s)) {
      odehrajKolo(sim, kolo(sim, k.druh), unik);
      rozhodniShody(sim, (x) => x);
      spust(sim, (s, c) => P.uzavriKolo(s, c, kolo(sim, k.druh).id));
    }
    expect(sim.s.ukonceno).not.toBeNull();
    const od = sim.s.obrazovka.odhaleno;
    spust(sim, (s, c) => P.odhalDalsiMisto(s, c, 8, od));
    spust(sim, (s, c) => P.odhalDalsiMisto(s, c, 8, od));
    expect(sim.s.obrazovka.odhaleno).toBe(od + 1);
  });
});

describe('Ramirent: 24 týmů s krizovými zásahy pořadatele až do konce', () => {
  it('odpojení, nedostavený tým, odstoupení v rozstřelu i semifinále, shoda bez rozstřelu, oprava po přípravě dalšího kola', () => {
    const velikosti = [...Array(21).fill(4), 5, 5, 5];
    const sim = novaSim(0, 'tymy', 180, { velikosti });
    expect(sim.s.jednotky.reduce((a, j) => a + j.clenu, 0)).toBe(99);
    expect(sim.s.plan!.format).toBe('k24p');
    expect(aktivniKola(sim.s).map((k) => k.druh)).toEqual(['kval', 'boj', 'rozstrel', 'semi', 'finale']);

    // KVALIFIKACE: tým 24 se nedostavil, týmu 3 se odpojila figurína.
    const kv = priprav(sim, 'kval');
    expect(sim.s.rozjizdky.filter((r) => r.koloId === kv.id).map((r) => r.obsazeni.length)).toEqual([6, 6, 6, 6]);
    spust(sim, (s, c) => P.oznacNenastoupil(s, c, pokusTymu(sim, kv, 24).id, 'nedostavil se'));
    spust(sim, (s, c) => P.oznacNeplatny(s, c, pokusTymu(sim, kv, 3).id, 'odpojená figurína'));
    zapisVse(sim, 'kval', unik);
    rozhodniShody(sim, (x) => x);
    expect(coBlokujeUzavreni(sim.s, kolo(sim, 'kval'))).toEqual([]);
    spust(sim, (s, c) => P.uzavriKolo(s, c, kolo(sim, 'kval').id));
    // Nedostavený tým je ve své rozjížďce poslední, jde do boje o 18. místo.
    const g4 = poradiKola(sim.s, kolo(sim, 'kval')).skupiny[3].radky.sort((a, b) => a.pozice - b.pozice);
    expect(cislo(sim.s, g4[5].jednotkaId)).toBe(24);

    // BOJE O POSTUP: připravit, pak zjistíme chybu v kvalifikaci, zrušit přípravu, opravit, připravit znovu.
    priprav(sim, 'boj');
    const chybny = sim.s.pokusy.find((p) => p.jednotkaId === idCisla(sim.s, 1) && p.stav === 'zverejneno')!;
    spust(sim, (s, c) => P.zrusPripravuKola(s, c, kolo(sim, 'boj').id));
    spust(sim, (s, c) => P.opravVysledek(s, c, chybny.id, hodnoty((chybny.hodnoty.celkem ?? 50) + 1, { hloubka: 60 })));
    rozhodniShody(sim, (x) => x);
    spust(sim, (s, c) => P.uzavriKolo(s, c, kolo(sim, 'kval').id));
    const bj = priprav(sim, 'boj');
    // Tým 24 v boji také nenastoupí.
    const p24 = pokusyKola(sim, bj).find((p) => p.jednotkaId === idCisla(sim.s, 24));
    if (p24) spust(sim, (s, c) => P.oznacNenastoupil(s, c, p24.id, 'odjeli domů'));
    zapisVse(sim, 'boj', unik);
    rozhodniShody(sim, (x) => x);
    spust(sim, (s, c) => P.uzavriKolo(s, c, kolo(sim, 'boj').id));

    // ROZSTŘELY: v první skupině shoda na hranici postupu, rozstřel se nejede, rozhodne pojistka.
    const rs = priprav(sim, 'rozstrel');
    const g0 = rs.skupiny[0];
    const sk0 = [95, 90, 85, 80, 80, 60];
    for (const p of pokusyKola(sim, rs)) {
      const i = g0.indexOf(p.jednotkaId);
      spust(sim, (s, c) => P.ulozAZverejni(s, c, p.id, i >= 0 ? hodnoty(sk0[i]) : unik(p.jednotkaId, rs, sim)));
    }
    const shoda = otevreneShody(sim.s).find((o) => o.koloId === rs.id)!;
    expect(shoda).toBeTruthy();
    const pj = napovedaRozdeleni(sim.s, shoda.jednotky);
    expect(pj.rozhodla).toBe(true);
    spust(sim, (s, c) => P.rozhodniShodu(s, c, shoda, pj.skupiny.flat(), null, pj.duvody.join("; ")));
    rozhodniShody(sim, (x) => x);
    spust(sim, (s, c) => P.uzavriKolo(s, c, kolo(sim, 'rozstrel').id));

    // SEMIFINÁLE: jeden tým odejde během kola, výsledek nemá. Pořadatel uzavře kolo.
    const sf = priprav(sim, 'semi');
    const odchazi = pokusyKola(sim, sf)[2];
    for (const p of pokusyKola(sim, sf).filter((x) => x.id !== odchazi.id)) spust(sim, (s, c) => P.ulozAZverejni(s, c, p.id, unik(p.jednotkaId, sf, sim)));
    expect(coBlokujeUzavreni(sim.s, kolo(sim, 'semi')).join(' ')).toMatch(/Chybí zveřejněný výsledek: 1/);
    spust(sim, (s, c) => P.uzavriKoloPoradatelem(s, c, kolo(sim, 'semi').id, 'tým odešel, zranění zad'));
    rozhodniShody(sim, (x) => x);
    if (kolo(sim, 'semi').stav !== 'uzavreno') spust(sim, (s, c) => P.uzavriKolo(s, c, kolo(sim, 'semi').id));
    expect(kolo(sim, 'semi').stav).toBe('uzavreno');
    expect(slozeniKola(sim.s, kolo(sim, 'finale')).jednotky).not.toContain(odchazi.jednotkaId);

    // FINÁLE.
    priprav(sim, 'finale');
    zapisVse(sim, 'finale', unik);
    rozhodniShody(sim, (x) => x);
    spust(sim, (s, c) => P.uzavriKolo(s, c, kolo(sim, 'finale').id));
    expect(sim.s.ukonceno).not.toBeNull();

    const kon = zakladniKontrola(sim);
    // Tým, který odešel ze semifinále, je mezi 7. a 12. místem, pod všemi s výsledkem ze semifinále.
    const semiRady = kon.filter((r) => r.faze === 'SEMIFINÁLE');
    expect(semiRady.length).toBe(6);
    expect(semiRady[semiRady.length - 1].jednotkaId).toBe(odchazi.jednotkaId);
    expect(semiRady[semiRady.length - 1].skore).toBeNull();
    // Tým 24 skončil v posledních šesti.
    expect(kon.slice(18).map((r) => cislo(sim.s, r.jednotkaId))).toContain(24);
    // Žádné vymyšlené výsledky: každý pokus NENASTOUPIL je bez procent.
    expect(sim.s.pokusy.filter((p) => p.stav === 'nenastoupil').every((p) => p.hodnoty.celkem === null)).toBe(true);
  });
});

describe('Dorovnat týmy: po odhlášení přesune co nejméně lidí', () => {
  // Deterministická náhoda pro opakovatelný test.
  const nahodaZ = (sem: number) => () => {
    sem = (sem * 1103515245 + 12345) % 2 ** 31;
    return sem / 2 ** 31;
  };
  const lidi = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ id: `u${i}`, pobocka: `B${i % 3}`, pozice: '', pohlavi: (i % 3 === 0 ? 'Z' : 'M') as 'Z' | 'M', tym: null as number | null }));

  it('99 lidí ve 24 týmech, 6 odejde: velikosti se liší nejvýš o 1, většina týmů zůstane beze změny', () => {
    const vsichni = lidi(99);
    const velikosti = [...Array(21).fill(4), 5, 5, 5];
    const tymy = rozdelDoTymu(vsichni, velikosti, { rozdelit: { pohlavi: 'michat' }, nesmiSpolu: [], nahoda: nahodaZ(7) });
    tymy.forEach((g, i) => g.forEach((id) => (vsichni.find((u) => u.id === id)!.tym = i + 1)));
    // Odejdou dva lidé z týmu 22 (pětice) a po jednom ze 4 čtveřic.
    const odchazi = new Set([...tymy[21].slice(0, 2), tymy[0][0], tymy[1][0], tymy[2][0], tymy[3][0]]);
    const pritomni = vsichni.filter((u) => !odchazi.has(u.id));
    const cisla = Array.from({ length: 24 }, (_, i) => i + 1);
    const presuny = dorovnejTymy(pritomni, cisla, { rozdelit: { pohlavi: 'michat' }, nesmiSpolu: [], nahoda: nahodaZ(3) });
    const po = new Map(pritomni.map((u) => [u.id, presuny.find((x) => x.id === u.id)?.do ?? u.tym!]));
    const velikostiPo = cisla.map((c) => [...po.values()].filter((t) => t === c).length);
    expect(Math.max(...velikostiPo) - Math.min(...velikostiPo)).toBeLessThanOrEqual(1);
    expect(velikostiPo.reduce((a, b) => a + b, 0)).toBe(93);
    // 93 lidí do 24 týmů: 21 čtveřic a 3 trojice. Stačí přesunout 2 lidi z pětic do trojic.
    expect(presuny.length).toBeLessThanOrEqual(3);
    const dotcene = new Set(presuny.flatMap((x) => [x.z, x.do]));
    expect(dotcene.size).toBeLessThanOrEqual(6);
  });

  it('opozdilec bez týmu jde do nejmenšího týmu, nikdo jiný se nehne', () => {
    const vsichni = lidi(12);
    vsichni.forEach((u, i) => (u.tym = (i % 3) + 1));
    vsichni[0].tym = null; // tým 1 má teď 3, ostatní 4
    vsichni.push({ id: 'novy', pobocka: '', pozice: '', pohlavi: 'Z', tym: null });
    const presuny = dorovnejTymy(vsichni, [1, 2, 3], { rozdelit: { pohlavi: 'michat' }, nesmiSpolu: [], nahoda: nahodaZ(1) });
    expect(presuny.every((x) => x.z === null)).toBe(true);
    expect(presuny.length).toBe(2);
  });

  it('vyrovnané týmy: žádný přesun', () => {
    const vsichni = lidi(8);
    vsichni.forEach((u, i) => (u.tym = (i % 4) + 1));
    expect(dorovnejTymy(vsichni, [1, 2, 3, 4], { rozdelit: {}, nesmiSpolu: [], nahoda: nahodaZ(2) })).toEqual([]);
  });
});
