// Odhad, jak dlouho v průměru masíruje jeden člověk: délky kol, která tým odjede, dělené velikostí týmu.
// Počítá s tím, že se tým střídá rovnoměrně. Rozstřely ze shody a opravné rozjížďky v odhadu nejsou.
import { velikostiRozjizdek } from './planovac';
import type { DruhKola, Format } from './types';

export interface MasazVelikosti {
  clenu: number;
  /** Minuty na člověka v týmu, který vypadne nejdřív, a v týmu, který dojde nejdál. */
  od: number;
  po: number;
}

export interface OdhadMasaze {
  /** Průměr na jednoho účastníka přes celou soutěž (minuty). */
  prumer: number;
  velikosti: MasazVelikosti[];
}

/** Kolik týmů jede které kolo. */
export function tymuVKole(format: Format, jednotek: number, druh: DruhKola): number {
  if (format === 'liga' || druh === 'kval' || druh === 'kval2') return jednotek;
  if (druh === 'finale') return 6;
  if (druh === 'semi') return 12;
  if (druh === 'male') return jednotek - 6;
  if (format !== 'k24p') return druh === 'rozstrel' ? 18 : 0;
  // 19 až 24: páté a šesté týmy z rozjížděk. Kdo je v boji sám, postupuje bez boje.
  const v = velikostiRozjizdek(jednotek);
  const boje = [5, 6].map((misto) => v.filter((x) => x >= misto).length).filter((n) => n > 0);
  if (druh === 'boj') return boje.filter((n) => n > 1).reduce((a, n) => a + n, 0);
  return 4 * v.length + boje.length;
}

export function odhadMasaze(format: Format, kola: { druh: DruhKola; delka: number }[], velikosti: number[]): OdhadMasaze | null {
  const lidi = velikosti.reduce((a, v) => a + v, 0);
  if (!lidi || !kola.length || velikosti.some((v) => v < 1)) return null;
  const J = velikosti.length;
  const min = (...druhy: DruhKola[]) => kola.filter((k) => druhy.includes(k.druh)).reduce((a, k) => a + k.delka, 0);
  const vsichni = min('kval', 'kval2');
  let od = vsichni;
  let po = vsichni + min('boj', 'rozstrel', 'semi', 'finale');
  if (format === 'liga') {
    od = po = kola.reduce((a, k) => a + k.delka, 0);
  } else if (format === 'k12') {
    const male = min('male');
    od = vsichni + Math.min(male, min('finale'));
    po = vsichni + Math.max(male, min('finale'));
  } else if (format === 'k24p') {
    od = vsichni + Math.min(min('boj'), min('rozstrel'));
  }
  const celkem = kola.reduce((a, k) => a + k.delka * tymuVKole(format, J, k.druh), 0);
  return {
    prumer: celkem / lidi,
    velikosti: [...new Set(velikosti)].sort((a, b) => a - b).map((clenu) => ({ clenu, od: od / clenu, po: po / clenu })),
  };
}

const cislo = (x: number) => (Math.round(x * 10) / 10).toLocaleString('cs-CZ');

export function popisMasaze(v: MasazVelikosti): string {
  const [a, b] = [cislo(v.od), cislo(v.po)];
  return a === b ? `${a} min` : `${a} až ${b} min`;
}

export const popisPrumeruMasaze = (o: OdhadMasaze): string => `${cislo(o.prumer)} min`;
