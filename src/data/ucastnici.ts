// Seznam účastníků aktivní soutěže: načtení, uložení, rozeslání oknům a automatické mazání.
import { useEffect, useState } from 'preact/hooks';
import { SMAZAT_NEPOUZITY_MS, SMAZAT_PO_KONCI_MS, type SeznamUcastniku } from '../core/ucastnici';
import * as db from './db';
import { posli, poslouchej } from './sync';

export const prazdnySeznam = (soutezId: string): SeznamUcastniku => ({
  soutezId,
  ucastnici: [],
  podle: ['pobocka', 'pozice'],
  nesmiSpolu: [],
  rozdeleno: null,
  zmeneno: Date.now(),
});

const UDALOST = 'kpr-ucastnici';

/** Ostatním oknům přes kanál, vlastnímu oknu událostí (kanál odesílateli nic nedoručí). */
function oznamZmenu(soutezId: string) {
  posli({ typ: 'ucastnici', soutezId });
  window.dispatchEvent(new CustomEvent(UDALOST, { detail: soutezId }));
}

export async function ulozSeznam(seznam: SeznamUcastniku): Promise<void> {
  await db.ulozUcastniky({ ...seznam, zmeneno: Date.now() });
  oznamZmenu(seznam.soutezId);
}

export async function smazSeznam(soutezId: string): Promise<void> {
  await db.smazUcastniky(soutezId);
  oznamZmenu(soutezId);
}

/** Kdy se jména smažou sama (null = zatím neplatí). */
export function kdySmazat(seznam: SeznamUcastniku, ukonceno: number | null): number {
  return ukonceno ? ukonceno + SMAZAT_PO_KONCI_MS : seznam.zmeneno + SMAZAT_NEPOUZITY_MS;
}

/** Smaže jména u soutěží, které skončily před víc než 2 hodinami, smazaných soutěží a dlouho nepoužitých seznamů. */
export async function uklidUcastniky(ted = Date.now()): Promise<number> {
  let smazano = 0;
  for (const seznam of await db.vsechnySeznamyUcastniku()) {
    const s = await db.nactiSoutez(seznam.soutezId);
    if (!s || ted >= kdySmazat(seznam, s.ukonceno)) {
      await smazSeznam(seznam.soutezId);
      smazano++;
    }
  }
  return smazano;
}

/** Seznam účastníků soutěže, živě (změny z jiného okna se projeví samy). */
export function useUcastnici(soutezId: string | null): { seznam: SeznamUcastniku | null; nacteno: boolean } {
  const [stav, setStav] = useState<{ seznam: SeznamUcastniku | null; nacteno: boolean; id: string | null }>({ seznam: null, nacteno: false, id: null });
  useEffect(() => {
    if (!soutezId) {
      setStav({ seznam: null, nacteno: true, id: null });
      return;
    }
    let zivy = true;
    const nacti = async () => {
      try {
        const seznam = await db.nactiUcastniky(soutezId);
        if (zivy) setStav({ seznam, nacteno: true, id: soutezId });
      } catch (e) {
        console.error(e);
      }
    };
    void nacti();
    const zrus = poslouchej((z) => {
      if (z.typ === 'ucastnici' && z.soutezId === soutezId) void nacti();
    });
    const mistni = (e: Event) => {
      if ((e as CustomEvent<string>).detail === soutezId) void nacti();
    };
    window.addEventListener(UDALOST, mistni);
    return () => {
      zivy = false;
      zrus();
      window.removeEventListener(UDALOST, mistni);
    };
  }, [soutezId]);
  return stav.id === soutezId ? stav : { seznam: null, nacteno: false };
}
