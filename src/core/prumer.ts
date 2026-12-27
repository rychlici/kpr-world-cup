// Průměr procent týmu za všechny jeho pokusy. Jen statistika, o pořadí nerozhoduje.
import type { Soutez } from './types';

export interface PrumerTymu {
  prumer: number;
  pokusu: number;
}

/**
 * Počítají se zveřejněné pokusy, u kterých lektor zapsal celkem %. Chybějící procenta nejsou nula.
 * Rozstřel ze shody (jeden člověk, 1 minuta) a zrušené kolo se nepočítají.
 */
export function prumerTymu(s: Soutez, jednotkaId: string): PrumerTymu | null {
  const kola = new Set(s.kola.filter((k) => !k.vypusteno).map((k) => k.id));
  const rozj = new Set(s.rozjizdky.filter((r) => r.typ !== 'shoda' && kola.has(r.koloId)).map((r) => r.id));
  const h = s.pokusy
    .filter((p) => p.jednotkaId === jednotkaId && p.stav === 'zverejneno' && p.hodnoty.celkem !== null && rozj.has(p.rozjizdkaId))
    .map((p) => p.hodnoty.celkem!);
  return h.length ? { prumer: h.reduce((a, x) => a + x, 0) / h.length, pokusu: h.length } : null;
}

export const cisloPrumeru = (p: PrumerTymu): string => (Math.round(p.prumer * 10) / 10).toFixed(1).replace('.', ',');

export const popisPrumeru = (p: PrumerTymu | null): string => (p ? `${cisloPrumeru(p)} % (${p.pokusu}×)` : '');

export const POZNAMKA_PRUMERU = 'Průměr všech pokusů: průměr celkem % ze všech pokusů, u kterých jsou zapsaná procenta, v závorce jejich počet. O pořadí nerozhoduje. Rozstřely ze shody se nepočítají.';
