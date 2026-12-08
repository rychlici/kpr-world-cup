// Časovače se vždy počítají z uloženého času startu a pauz.
import type { Casovac, Rozjizdka } from './types';

export const ODPOCET_MS = 3000;

export function novyCasovac(ted: number, sOdpoctem: boolean): Casovac {
  return { start: ted + (sOdpoctem ? ODPOCET_MS : 0), pauzaOd: null, pauzyMs: 0 };
}

export function uplynuloMs(c: Casovac, ted: number): number {
  const konec = c.pauzaOd ?? ted;
  return konec - c.start - c.pauzyMs;
}

export interface StavCasovace {
  stav: 'odpocet' | 'bezi' | 'pauza' | 'dobehl';
  odpocet: number; // sekundy do startu
  zbyvaMs: number;
  uplynuloMs: number;
}

export function stavCasovace(c: Casovac, delkaMin: number, ted: number): StavCasovace {
  const delka = delkaMin * 60000;
  const up = uplynuloMs(c, ted);
  if (up < 0 && c.pauzaOd === null) {
    return { stav: 'odpocet', odpocet: Math.ceil(-up / 1000), zbyvaMs: delka, uplynuloMs: 0 };
  }
  const zbyva = Math.max(0, delka - Math.max(0, up));
  if (zbyva === 0) return { stav: 'dobehl', odpocet: 0, zbyvaMs: 0, uplynuloMs: delka };
  return { stav: c.pauzaOd !== null ? 'pauza' : 'bezi', odpocet: 0, zbyvaMs: zbyva, uplynuloMs: Math.max(0, up) };
}

export function pozastav(c: Casovac, ted: number): Casovac {
  if (c.pauzaOd !== null) return c;
  return { ...c, pauzaOd: ted };
}

export function pokracuj(c: Casovac, ted: number): Casovac {
  if (c.pauzaOd === null) return c;
  return { ...c, pauzaOd: null, pauzyMs: c.pauzyMs + (ted - c.pauzaOd) };
}

/** Čas, kdy časovač doběhne (nebo doběhl). Při pauze null. */
export function konecCasovace(c: Casovac, delkaMin: number): number | null {
  if (c.pauzaOd !== null) return null;
  return c.start + c.pauzyMs + delkaMin * 60000;
}

export function formatCasu(ms: number): string {
  const s = Math.ceil(ms / 1000);
  const m = Math.floor(s / 60);
  const ss = s % 60;
  return `${m}:${ss.toString().padStart(2, '0')}`;
}

export type StavRozjizdky = 'PRIPRAVENO' | 'PROBIHA' | 'DOKONCENO';

/** Časovače rozjížďky: společný, nebo podle obsazených figurín. */
export function casovaceRozjizdky(r: Rozjizdka): Casovac[] {
  if (r.rezimQcpr === 'hra') return r.casovac ? [r.casovac] : [];
  return r.obsazeni.map((o) => r.casovace[String(o.figurina)]).filter((c): c is Casovac => !!c);
}

/** Kolik figurín v rozjížďce má běžet (bez těch, jejichž pokus byl NEPLATNÝ ještě před startem). */
export function pocetSpoustenych(r: Rozjizdka): number {
  const vynechane = new Set(r.vynechane ?? []);
  return r.obsazeni.filter((o) => !vynechane.has(o.figurina) || r.casovace[String(o.figurina)]).length;
}

export function stavRozjizdky(r: Rozjizdka, ted: number): StavRozjizdky {
  if (r.ukonceno !== null) return 'DOKONCENO';
  const cs = casovaceRozjizdky(r);
  const pocet = pocetSpoustenych(r);
  if (cs.length === 0) return pocet === 0 && r.obsazeni.length > 0 && r.rezimQcpr !== 'hra' ? 'DOKONCENO' : 'PRIPRAVENO';
  const vsechnyBezi = r.rezimQcpr === 'hra' || cs.length >= pocet;
  if (vsechnyBezi && cs.every((c) => stavCasovace(c, r.delka, ted).stav === 'dobehl')) return 'DOKONCENO';
  return 'PROBIHA';
}

/** Skutečný začátek a konec rozjížďky (pro měření skluzu). */
export function casyRozjizdky(r: Rozjizdka): { zacatek: number | null; konec: number | null } {
  const cs = casovaceRozjizdky(r);
  if (cs.length === 0) return { zacatek: null, konec: r.ukonceno };
  const zacatek = Math.min(...cs.map((c) => c.start));
  const konce = cs.map((c) => konecCasovace(c, r.delka));
  const vsechny = r.rezimQcpr === 'hra' || cs.length >= pocetSpoustenych(r);
  let konec: number | null = null;
  if (vsechny && konce.every((k): k is number => k !== null)) konec = Math.max(...konce);
  if (r.ukonceno !== null) konec = konec === null ? r.ukonceno : Math.min(konec, r.ukonceno);
  return { zacatek, konec };
}
