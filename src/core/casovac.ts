// Stav rozjížďky. Čas pokusu měří jen QCPR, aplikace nic nespouští ani neodpočítává.
// Rozjížďka běží od vyvolání na obrazovku a končí posledním zveřejněným výsledkem.
import type { Rozjizdka, Soutez } from './types';

export type StavRozjizdky = 'PRIPRAVENO' | 'PROBIHA' | 'DOKONCENO';

function pokusyRozjizdky(s: Soutez, r: Rozjizdka) {
  return s.pokusy.filter((p) => p.rozjizdkaId === r.id);
}

/** Rozjížďka je hotová, když jsou všechny pokusy zveřejněné, neplatné nebo nenastoupené. */
export function rozjizdkaHotova(s: Soutez, r: Rozjizdka): boolean {
  const p = pokusyRozjizdky(s, r);
  return p.length > 0 && p.every((x) => x.stav === 'zverejneno' || x.stav === 'neplatny' || x.stav === 'nenastoupil');
}

export function stavRozjizdky(s: Soutez, r: Rozjizdka): StavRozjizdky {
  if (r.ukonceno !== null || rozjizdkaHotova(s, r)) return 'DOKONCENO';
  if (r.vyvolano !== null || pokusyRozjizdky(s, r).some((p) => p.stav !== 'nezadano')) return 'PROBIHA';
  return 'PRIPRAVENO';
}

/** Skutečný začátek (vyvolání) a konec (poslední zveřejněný výsledek) rozjížďky pro měření skluzu. */
export function casyRozjizdky(s: Soutez, r: Rozjizdka): { zacatek: number | null; konec: number | null } {
  const zverejneni = pokusyRozjizdky(s, r)
    .map((p) => p.zverejneno)
    .filter((t): t is number => t !== null);
  const zacatek = r.vyvolano ?? (zverejneni.length ? Math.min(...zverejneni) : null);
  let konec: number | null = null;
  if (rozjizdkaHotova(s, r)) konec = zverejneni.length ? Math.max(...zverejneni) : r.ukonceno;
  else if (r.ukonceno !== null) konec = r.ukonceno;
  return { zacatek, konec };
}
