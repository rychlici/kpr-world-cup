// Pomocné funkce pro simulaci soutěže v testech.
import * as P from '../../src/core/prikazy';
import { aktivniKola, coBlokujeUzavreni, otevreneShody, slozeniKola } from '../../src/core/poradi';
import type { Hodnoty, Kolo, Rezim, Soutez, VolbyPlanu } from '../../src/core/types';

export class Hodiny {
  t = Date.UTC(2026, 11, 6, 9, 0, 0);
  ctx(kdo = 'Test'): P.Ctx {
    this.t += 1000;
    return { kdo, ted: this.t };
  }
  posun(ms: number) {
    this.t += ms;
  }
}

export interface Sim {
  s: Soutez;
  h: Hodiny;
  historie: P.ZapisHistorie[];
}

export function spust(sim: Sim, fn: (s: Soutez, ctx: P.Ctx) => P.Vysledek) {
  const r = fn(sim.s, sim.h.ctx());
  sim.s = r.s;
  sim.historie.push(...r.historie);
  return r;
}

export function novaSim(lidi: number, rezim: Rezim = 'tymy', cas = 120, volby: Partial<VolbyPlanu> = {}): Sim {
  const h = new Hodiny();
  const s = P.zalozSoutez({ nazev: 'Test', lidi, rezim, cas, lektori: ['Anna', 'Petr'], casStartu: null }, h.t);
  const sim: Sim = { s, h, historie: [] };
  spust(sim, (s, c) => P.nastavPlan(s, c, volby));
  spust(sim, (s, c) => P.potvrdPlan(s, c));
  return sim;
}

export const hodnoty = (celkem: number, d: Partial<Hodnoty> = {}): Hodnoty => ({
  celkem, hloubka: null, uvolneni: null, frekvence: null, poloha: null, ...d,
});

export type FunkceSkore = (jednotkaId: string, kolo: Kolo, sim: Sim) => Hodnoty;

/** Připraví kolo (i s losem), odehraje všechny rozjížďky a zveřejní výsledky. */
export function odehrajKolo(sim: Sim, kolo: Kolo, skore: FunkceSkore) {
  if (kolo.stav === 'planovano') {
    const sl = slozeniKola(sim.s, kolo);
    if (sl.potrebujeLos) {
      spust(sim, (s, c) => P.losujSemifinale(s, c, kolo.id));
      spust(sim, (s, c) => P.uzamkniLos(s, c, kolo.id));
    } else {
      spust(sim, (s, c) => P.pripravKolo(s, c, kolo.id));
    }
  }
  const k = sim.s.kola.find((x) => x.id === kolo.id)!;
  for (const r of sim.s.rozjizdky.filter((x) => x.koloId === k.id && x.typ !== 'shoda')) {
    if (r.rezimQcpr === 'hra') spust(sim, (s, c) => P.spustCasovac(s, c, r.id, null));
    else for (const o of r.obsazeni) spust(sim, (s, c) => P.spustCasovac(s, c, r.id, o.figurina));
    sim.h.posun(r.delka * 60000 + 4000);
    for (const p of sim.s.pokusy.filter((x) => x.rozjizdkaId === r.id && x.stav === 'nezadano')) {
      spust(sim, (s, c) => P.ulozAZverejni(s, c, p.id, skore(p.jednotkaId, k, sim)));
    }
  }
}

/** Lektor rozhodne všechny relevantní shody podle zadaného pořadí (nejlepší první). */
export function rozhodniShody(sim: Sim, poradi: (ids: string[]) => string[]) {
  for (let i = 0; i < 50; i++) {
    const o = otevreneShody(sim.s)[0];
    if (!o) return;
    spust(sim, (s, c) => P.rozhodniShodu(s, c, o, poradi(o.jednotky), 'hloubka', ''));
  }
  throw new Error('Shody se nepodařilo rozhodnout.');
}

export function odehrajCelou(sim: Sim, skore: FunkceSkore, poradiShody: (ids: string[]) => string[] = (x) => x) {
  for (let i = 0; i < 20; i++) {
    const kolo = aktivniKola(sim.s).find((k) => k.stav !== 'uzavreno');
    if (!kolo) return;
    odehrajKolo(sim, kolo, skore);
    rozhodniShody(sim, poradiShody);
    const k = sim.s.kola.find((x) => x.id === kolo.id)!;
    const duvody = coBlokujeUzavreni(sim.s, k);
    if (duvody.length) throw new Error(`${k.nazev}: ${duvody.join(' ')}`);
    spust(sim, (s, c) => P.uzavriKolo(s, c, kolo.id));
  }
}

export const koloDruhu = (s: Soutez, druh: Kolo['druh']) => aktivniKola(s).find((k) => k.druh === druh)!;
export const cislo = (s: Soutez, id: string) => s.jednotky.find((j) => j.id === id)!.cislo;
export const idCisla = (s: Soutez, n: number) => s.jednotky.find((j) => j.cislo === n)!.id;
