// Finále nečeká na malé finále a malé finále jde zrušit bez zveřejnění výsledků.
import { describe, expect, it } from 'vitest';
import { csvPokusy } from '../../src/core/export';
import { aktivniKola, konecnePoradi, slozeniKola } from '../../src/core/poradi';
import { pavouk } from '../../src/core/pavouk';
import * as P from '../../src/core/prikazy';
import { prubeh } from '../../src/core/prubeh';
import { casovaOsa } from '../../src/core/skluz';
import { aktualniKolo, urciZobrazeni } from '../../src/core/zobrazeni';
import { cislo, hodnoty, koloDruhu, novaSim, odehrajKolo, spust, type FunkceSkore, type Sim } from './pomocnik';

const unik: FunkceSkore = (id, k, sim) => hodnoty(10 + ((cislo(sim.s, id) * 37 + k.poradi * 11) % 89));
const kolo = (sim: Sim, d: 'kval' | 'male' | 'finale') => koloDruhu(sim.s, d);

function poKvalifikaci(): Sim {
  const sim = novaSim(0, 'tymy', 120, { velikosti: Array(12).fill(2), male: true });
  spust(sim, (s, c) => P.zahajSoutez(s, c));
  odehrajKolo(sim, kolo(sim, 'kval'), unik);
  spust(sim, (s, c) => P.uzavriKolo(s, c, kolo(sim, 'kval').id));
  return sim;
}

/** Malé finále: vyvolané, zapsaných jen `n` výsledků. */
function rozehrajMale(sim: Sim, n: number) {
  const m = kolo(sim, 'male');
  spust(sim, (s, c) => P.pripravKolo(s, c, m.id));
  const r = sim.s.rozjizdky.find((x) => x.koloId === m.id)!;
  spust(sim, (s, c) => P.vyvolejRozjizdku(s, c, r.id));
  for (const p of sim.s.pokusy.filter((x) => x.rozjizdkaId === r.id).slice(0, n)) spust(sim, (s, c) => P.ulozAZverejni(s, c, p.id, unik(p.jednotkaId, m, sim)));
  return r;
}

const dohrajFinale = (sim: Sim) => {
  odehrajKolo(sim, kolo(sim, 'finale'), unik);
  spust(sim, (s, c) => P.uzavriKolo(s, c, kolo(sim, 'finale').id));
};

describe('finále nečeká na malé finále', () => {
  it('jde připravit při rozehraném malém finále a obrazovka i průběh přejdou na finále', () => {
    const sim = poKvalifikaci();
    const r = rozehrajMale(sim, 5);
    expect(slozeniKola(sim.s, kolo(sim, 'finale')).ok).toBe(true);
    spust(sim, (s, c) => P.pripravKolo(s, c, kolo(sim, 'finale').id));
    expect(aktualniKolo(sim.s)!.druh).toBe('finale');
    const rf = sim.s.rozjizdky.find((x) => x.koloId === kolo(sim, 'finale').id)!;
    spust(sim, (s, c) => P.vyvolejRozjizdku(s, c, rf.id));
    expect(urciZobrazeni(sim.s, sim.h.t).rozjizdka!.id).toBe(rf.id);

    // Finále je hotové, soutěž čeká na malé finále.
    dohrajFinale(sim);
    expect(sim.s.ukonceno).toBeNull();
    expect(prubeh(sim.s).kolo!.druh).toBe('male');
    expect(urciZobrazeni(sim.s, sim.h.t).rozjizdka!.id).toBe(r.id);
    odehrajKolo(sim, kolo(sim, 'male'), unik);
    spust(sim, (s, c) => P.uzavriKolo(s, c, kolo(sim, 'male').id));
    expect(sim.s.ukonceno).not.toBeNull();
    expect(konecnePoradi(sim.s).filter((x) => x.faze === 'MALÉ FINÁLE').map((x) => x.misto)).toEqual([7, 8, 9, 10, 11, 12]);
  });

  it('pořadí je stejné, ať se hraje nejdřív malé finále, nebo finále', () => {
    const a = poKvalifikaci();
    odehrajKolo(a, kolo(a, 'male'), unik);
    spust(a, (s, c) => P.uzavriKolo(s, c, kolo(a, 'male').id));
    dohrajFinale(a);
    const b = poKvalifikaci();
    dohrajFinale(b);
    // Výsledky finále se na obrazovce neprozradí, dokud soutěž neskončí.
    expect(urciZobrazeni(b.s, b.h.t).rezim).toBe('zpracovani');
    expect(casovaOsa(b.s).map((k) => k.koloId).slice(-2)).toEqual([kolo(b, 'finale').id, kolo(b, 'male').id]);
    odehrajKolo(b, kolo(b, 'male'), unik);
    spust(b, (s, c) => P.uzavriKolo(s, c, kolo(b, 'male').id));
    const klic = (x: Sim) => konecnePoradi(x.s).map((r) => `${r.misto}:${cislo(x.s, r.jednotkaId)}:${r.faze}`);
    expect(klic(b)).toEqual(klic(a));
  });

  it('kvalifikaci před finále stále uzavřít musí a přípravu malého finále jde zrušit i vedle finále', () => {
    const sim = novaSim(0, 'tymy', 120, { velikosti: Array(12).fill(2), male: true });
    expect(slozeniKola(sim.s, kolo(sim, 'finale')).chyba).toMatch(/KVALIFIKACE/);
    const x = poKvalifikaci();
    spust(x, (s, c) => P.pripravKolo(s, c, kolo(x, 'male').id));
    spust(x, (s, c) => P.pripravKolo(s, c, kolo(x, 'finale').id));
    expect(() => P.zrusPripravuKola(x.s, x.h.ctx(), kolo(x, 'kval').id)).toThrow();
    spust(x, (s, c) => P.zrusPripravuKola(s, c, kolo(x, 'male').id));
    expect(kolo(x, 'male').stav).toBe('planovano');
    expect(kolo(x, 'finale').stav).toBe('pripraveno');
  });
});

describe('zrušení malého finále', () => {
  it('výsledky se nezveřejní, místa určí kvalifikace a zrušená rozjížďka zmizí z obrazovky', () => {
    const sim = poKvalifikaci();
    const podleKval = konecnePoradi(sim.s).slice(6).map((r) => r.jednotkaId);
    const r = rozehrajMale(sim, 4);
    const id = kolo(sim, 'male').id;
    expect(() => P.zrusMaleFinale(sim.s, sim.h.ctx(), id, ' ')).toThrow(/důvod/);
    spust(sim, (s, c) => P.zrusMaleFinale(s, c, id, 'týmy odešly'));
    expect(aktivniKola(sim.s).map((k) => k.druh)).toEqual(['kval', 'finale']);
    expect(urciZobrazeni(sim.s, sim.h.t).rozjizdka).toBeNull();
    expect(pavouk(sim.s, 'male')).toBeNull();
    expect(JSON.stringify(pavouk(sim.s, 'hlavni'))).not.toMatch(/MALÉ FINÁLE/);
    dohrajFinale(sim);
    expect(sim.s.ukonceno).not.toBeNull();
    const kon = konecnePoradi(sim.s);
    expect(kon.slice(6).map((x) => x.jednotkaId)).toEqual(podleKval);
    expect(kon.slice(6).every((x) => x.faze === 'KVALIFIKACE')).toBe(true);
    // Zapsané výsledky zůstaly uložené, v exportu jsou označené.
    expect(sim.s.pokusy.filter((p) => p.rozjizdkaId === r.id && p.stav === 'zverejneno').length).toBe(4);
    expect(csvPokusy(sim.s)).toMatch(/ZRUŠENO, NEZVEŘEJNĚNO/);
  });

  it('po odehraném finále zrušení soutěž ukončí, vrácení ji zase otevře, po začátku vyhlášení už ne', () => {
    const sim = poKvalifikaci();
    rozehrajMale(sim, 4);
    dohrajFinale(sim);
    expect(sim.s.ukonceno).toBeNull();
    const id = kolo(sim, 'male').id;
    spust(sim, (s, c) => P.zrusMaleFinale(s, c, id, 'nedohrané'));
    expect(sim.s.ukonceno).not.toBeNull();
    spust(sim, (s, c) => P.vratMaleFinale(s, c, id));
    expect(sim.s.ukonceno).toBeNull();
    expect(kolo(sim, 'male').stav).toBe('pripraveno');
    spust(sim, (s, c) => P.zrusMaleFinale(s, c, id, 'nedohrané'));
    sim.s = { ...sim.s, obrazovka: { ...sim.s.obrazovka, odhaleno: 1 } };
    expect(() => P.vratMaleFinale(sim.s, sim.h.ctx(), id)).toThrow(/Vyhlášení/);
  });

  it('jiné kolo zrušit nejde a vypuštění z plánu po finále soutěž také ukončí', () => {
    const sim = poKvalifikaci();
    expect(() => P.zrusMaleFinale(sim.s, sim.h.ctx(), kolo(sim, 'finale').id, 'x')).toThrow(/jen malé finále/);
    dohrajFinale(sim);
    spust(sim, (s, c) => P.vypustKolo(s, c, kolo(sim, 'male').id));
    expect(sim.s.ukonceno).not.toBeNull();
  });
});
