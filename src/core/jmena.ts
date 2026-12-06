// Jak se jmenuje tým nebo soutěžící všude v aplikaci: číslo i jméno.
import type { Jednotka, Soutez } from './types';

/** "5. Záchranáři". Výchozí jméno ("Tým 5", "Soutěžící 5") už číslo obsahuje, zůstává beze změny. */
export function oznaceni(j: Jednotka): string {
  const n = j.nazev.trim();
  if (!n) return String(j.cislo);
  if (new RegExp(`^(tým|soutěžící)\\s+${j.cislo}$`, 'i').test(n)) return n;
  return `${j.cislo}. ${n}`;
}

export function oznaceniId(s: Soutez, id: string): string {
  const j = s.jednotky.find((x) => x.id === id);
  return j ? oznaceni(j) : id;
}
