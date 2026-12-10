// Slavnostní vyhlášení. Každý tým se odkryje jen jednou:
// u 7 a více jednotek nejdřív karta se 7. místem a dalšími, pak tabulka odkryje 6. až 4. místo,
// bednu (3. až 1.) odkryjí stupně vítězů.
// Lektor má jediné tlačítko Další, s.obrazovka.odhaleno počítá kliknutí.

export const NA_STUPNICH = 3;

export interface StavVyhlaseni {
  pohled: 'zbytek' | 'tabulka' | 'stupne';
  odkrytoTabulka: number; // kolik řádků tabulky (od posledního) je odkrytých
  odkrytoStupne: number; // kolik stupňů (od 3. místa) je odkrytých
  naStupnich: number; // kolik míst je na stupních (u malé soutěže méně než 3)
  max: number; // kolik kliknutí má celé vyhlášení
  hotovo: boolean;
  dalsi: { tlacitko: string; napoveda: string } | null;
}

/**
 * pocet: kolik míst se vyhlašuje po jednom (nejvýš 6), odhaleno: kolik kliknutí už lektor udělal,
 * celkem: kolik je v konečném pořadí všech jednotek. Nad 6 je první krok karta 7. až posledního místa.
 */
export function stavVyhlaseni(pocet: number, odhaleno: number, celkem = pocet): StavVyhlaseni {
  if (celkem > pocet) {
    const hlavni = poJednom(pocet, Math.max(1, odhaleno - 1));
    const max = hlavni.max + 1;
    if (odhaleno <= 1) {
      const dalsi = odhaleno === 0
        ? { tlacitko: `Další: pořadí od ${pocet + 1}. místa`, napoveda: `Další klik ukáže kartu ${rozsahMist(pocet + 1, celkem)}. Poděkujte všem na kartě, potlesk.` }
        : { tlacitko: `Další: odkrýt ${pocet}. místo`, napoveda: `Další klik přepne na tabulku 1. až ${pocet}. místa a odkryje ${pocet}. místo. Tým zůstane u stolu, potlesk.` };
      return { pohled: 'zbytek', odkrytoTabulka: 0, odkrytoStupne: 0, naStupnich: hlavni.naStupnich, max, hotovo: false, dalsi };
    }
    return { ...hlavni, max, hotovo: odhaleno >= max };
  }
  return poJednom(pocet, odhaleno);
}

/** „7. AŽ 12. MÍSTO“, u jednoho místa „7. MÍSTO“. */
export const rozsahMist = (od: number, po: number) => (po > od ? `${od}. AŽ ${po}. MÍSTO` : `${od}. MÍSTO`);

function poJednom(pocet: number, odhaleno: number): StavVyhlaseni {
  const naStupnich = Math.min(NA_STUPNICH, pocet);
  const vTabulce = Math.max(0, pocet - NA_STUPNICH);
  // Se 4 a více místy je mezi tabulkou a stupni jedno kliknutí na přepnutí. Se 3 a méně se jde rovnou na stupně.
  const zacatekStupnu = vTabulce > 0 ? vTabulce + 1 : 0;
  const max = zacatekStupnu + naStupnich;
  const k = Math.max(0, Math.min(odhaleno, max));
  const tabulka = k < zacatekStupnu;
  const odkrytoTabulka = tabulka ? k : vTabulce;
  const odkrytoStupne = tabulka ? 0 : k - zacatekStupnu;

  let dalsi: StavVyhlaseni['dalsi'] = null;
  if (k < vTabulce) {
    dalsi = { tlacitko: `Další: odkrýt ${pocet - k}. místo`, napoveda: `Další klik odkryje ${pocet - k}. místo v tabulce. Tým zůstane u stolu, potlesk.` };
  } else if (tabulka) {
    dalsi = { tlacitko: 'Další: stupně vítězů', napoveda: 'Další klik přepne na stupně vítězů. Stupně budou zatím prázdné.' };
  } else if (odkrytoStupne < naStupnich) {
    const misto = naStupnich - odkrytoStupne;
    dalsi = misto === 1
      ? { tlacitko: 'Další: odkrýt vítěze', napoveda: 'Další klik odkryje vítěze, pustí konfety a závěrečnou hlášku. Pozvěte tým dopředu, pogratulujte a předejte cenu.' }
      : { tlacitko: `Další: odkrýt ${misto}. místo`, napoveda: `Další klik odkryje ${misto}. místo na stupních. Pozvěte tým dopředu, pogratulujte a předejte cenu.` };
  }
  return { pohled: tabulka ? 'tabulka' : 'stupne', odkrytoTabulka, odkrytoStupne, naStupnich, max, hotovo: k >= max, dalsi };
}
