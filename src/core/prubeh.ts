// Kde soutěž je a co je další krok (pro horní pruh administrace).
import { stavRozjizdky } from './casovac';
import { aktivniKola, otevreneShody, rozjizdkyKola, slozeniKola, vysledekVKole } from './poradi';
import type { Kolo, Soutez } from './types';
import { aktualniKolo, dalsiKolo } from './zobrazeni';

export interface Prubeh {
  cast: string;
  dalsiKrok: string;
  kolo: Kolo | null;
  zverejneno: number;
  celkem: number;
}

export function prubeh(s: Soutez): Prubeh {
  const prazdne = { kolo: null, zverejneno: 0, celkem: 0 };
  if (!s.plan) return { cast: 'ZALOŽENÍ', dalsiKrok: 'Vyplňte údaje a sestavte plán.', ...prazdne };
  if (!s.plan.potvrzeno) return { cast: 'PLÁN', dalsiKrok: 'Zkontrolujte a potvrďte plán.', ...prazdne };
  if (s.ukonceno) return { cast: 'SOUTĚŽ DOKONČENA', dalsiKrok: 'Vyhlaste pořadí, stáhněte export a uložte zálohu.', ...prazdne };
  if (!s.zahajeno) return { cast: 'PŘED STARTEM', dalsiKrok: 'Zahajte soutěž (úvod a ukázka).', ...prazdne };
  const kolo = aktualniKolo(s);
  if (!kolo) {
    const d = dalsiKolo(s);
    if (!d) return { cast: 'SOUTĚŽ', dalsiKrok: '', ...prazdne };
    const sl = slozeniKola(s, d);
    return {
      cast: 'MEZI KOLY',
      dalsiKrok: otevreneShody(s).length > 0
        ? 'Rozhodněte shodu, která mění složení dalšího kola.'
        : sl.potrebujeLos ? 'Vylosujte a uzamkněte semifinále.' : `Připravte kolo ${d.nazev}.`,
      ...prazdne,
    };
  }
  const celkem = kolo.jednotky.length;
  const zverejneno = kolo.jednotky.filter((id) => vysledekVKole(s, kolo.id, id) !== null).length;
  const rozj = rozjizdkyKola(s, kolo.id, true).sort((a, b) => a.cislo - b.cislo);
  const nezverejnene = s.pokusy.filter((p) => p.stav === 'zadano' && rozj.some((r) => r.id === p.rozjizdkaId));
  const bezici = rozj.find((r) => stavRozjizdky(s, r) === 'PROBIHA');
  const nevyvolana = rozj.find((r) => r.vyvolano === null && s.pokusy.some((p) => p.rozjizdkaId === r.id && p.stav === 'nezadano'));
  const nezadane = s.pokusy.filter((p) => p.stav === 'nezadano' && rozj.some((r) => r.id === p.rozjizdkaId && stavRozjizdky(s, r) === 'DOKONCENO'));
  let krok: string;
  if (nezverejnene.length > 0) krok = `Zkontrolujte a zveřejněte výsledky (${nezverejnene.length}).`;
  else if (nezadane.length > 0) krok = `Zapište výsledky (${nezadane.length}).`;
  else if (bezici) krok = `Probíhá ${bezici.nazev}, čas měří QCPR. Zapište výsledky, připravte další soutěžící.`;
  else if (nevyvolana) krok = `Vyvolejte ${nevyvolana.nazev}.`;
  else if (otevreneShody(s).length > 0) krok = 'Rozhodněte shodu.';
  else if (zverejneno === celkem) krok = `Uzavřete kolo ${kolo.nazev}.`;
  else krok = 'Zapište chybějící výsledky.';
  const poradi = aktivniKola(s).findIndex((k) => k.id === kolo.id) + 1;
  return { cast: `${kolo.nazev} (${poradi}/${aktivniKola(s).length})`, dalsiKrok: krok, kolo, zverejneno, celkem };
}
