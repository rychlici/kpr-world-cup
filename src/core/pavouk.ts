// Pavouk pro obrazovku: cesta turnajem po kolech, kdo postoupil, kdo jde jinam a kdo skončil.
// Nic nerozhoduje, jen čte pořadí kol a složení dalších kol.
import {
  aktivniKola,
  had,
  koloDruhu,
  kvalKontext,
  losSedi,
  poradiProSemiHadem,
  primychPostupu,
  rozdelHadem,
  vysledekVKole,
  nazevSkupiny,
  poradiKola,
  postupZKvalRozjizdky,
  POSTUP_Z_ROZJIZDKY,
  rozjizdkyKola,
  slotProKolo,
  slozeniKola,
  vyrovnaneRozjizdky,
} from './poradi';
import type { Kolo, Soutez } from './types';
import type { SkupinaPoradi } from './poradi';
import { maPavoukMale, zacatkyKol } from './zobrazeni';

/**
 * postup: jde dál po cestě pavouka, jinam: hraje jiné kolo (malé finále, boj o postup),
 * ven: v soutěži skončil, hraje: kolo ještě běží nebo teprve začne, misto: konečné místo (finále, malé finále).
 */
export type StavVPavouku = 'postup' | 'jinam' | 'ven' | 'hraje' | 'misto';

export interface UcastnikPavouka {
  id: string;
  misto: number | null;
  skore: number | null;
  figurina: number | null;
  stav: StavVPavouku;
  stitek: string | null;
}

export interface SkupinaPavouka {
  nazev: string | null;
  ucastnici: UcastnikPavouka[];
  volnych: number; // místa, o kterých se ještě rozhoduje
}

export interface SloupecPavouka {
  koloId: string;
  druh: Kolo['druh'];
  nazev: string;
  stav: Kolo['stav'];
  cas: string | null;
  skupiny: SkupinaPavouka[];
  poznamka: string | null;
  cil: boolean; // poslední sloupec (finále, malé finále)
}

export interface Pavouk {
  druh: 'hlavni' | 'male';
  titul: string;
  sloupce: SloupecPavouka[];
}

const NAZEV_SLOUPCE: Partial<Record<Kolo['druh'], string>> = {
  kval: 'KVALIFIKACE',
  kval2: 'KVALIFIKACE',
  boj: 'BOJE O POSTUP',
  rozstrel: 'ROZSTŘELY',
  semi: 'SEMIFINÁLE',
  male: 'MALÉ FINÁLE',
  finale: 'FINÁLE',
};

const jeKval = (k: Kolo) => k.druh === 'kval' || k.druh === 'kval2';

/**
 * Je výsledek skupiny jistý? Kolo je uzavřené, nebo má skupina všechny výsledky a žádnou otevřenou shodu.
 * U 2. pokusu kvalifikace se počítá lepší z obou pokusů, takže výsledky z 1. pokusu tam jsou hned:
 * jistota je až ve chvíli, kdy každý ze skupiny odehrál i 2. pokus.
 */
export function skupinaJista(s: Soutez, kolo: Kolo, g: Pick<SkupinaPoradi, 'kompletni' | 'shody' | 'radky' | 'bezVysledku'>): boolean {
  if (kolo.stav === 'uzavreno') return true;
  if (!g.kompletni || g.shody.some((o) => o.relevantni)) return false;
  if (kolo.druh === 'kval2') return [...g.radky.map((r) => r.jednotkaId), ...g.bezVysledku].every((id) => vysledekVKole(s, kolo.id, id) !== null);
  return true;
}

/** Co čeká jednotku podle její pozice v uzavřeném (nebo rozhodnutém) kole. */
export function osudVKole(s: Soutez, kolo: Kolo, pozice: number): { stav: StavVPavouku; stitek: string | null } {
  if (kolo.druh === 'finale' || kolo.druh === 'male' || s.plan?.format === 'liga') return { stav: 'misto', stitek: null };
  const { slot } = slotProKolo(s, kolo);
  if (!slot) return { stav: 'hraje', stitek: null };
  const x = slot(pozice);
  if (x === 'X') {
    if (jeKval(kolo) && s.plan?.format === 'k12' && koloDruhu(s, 'male')) return { stav: 'jinam', stitek: 'MALÉ FINÁLE' };
    return { stav: 'ven', stitek: null };
  }
  if (x === 'B5' || x === 'B6') {
    const p = x === 'B5' ? POSTUP_Z_ROZJIZDKY : POSTUP_Z_ROZJIZDKY + 1;
    const skupiny = kolo.skupiny.length > 0 ? kolo.skupiny : vyrovnaneRozjizdky(s.jednotky.map((j) => j.id));
    // Kdo je v boji sám, postupuje bez boje rovnou do rozstřelů.
    if (skupiny.filter((g) => g.length > p).length <= 1) return { stav: 'postup', stitek: 'ROZSTŘELY' };
    return { stav: 'jinam', stitek: 'BOJ O POSTUP' };
  }
  return { stav: 'postup', stitek: null };
}

/** Na které figuríně jednotka v kole hraje (poslední běžná rozjížďka kola, kde je). */
function figurinaVKole(s: Soutez, kolo: Kolo, id: string): number | null {
  const r = [...rozjizdkyKola(s, kolo.id)].sort((a, b) => b.cislo - a.cislo).find((x) => x.obsazeni.some((o) => o.jednotkaId === id));
  return r?.obsazeni.find((o) => o.jednotkaId === id)?.figurina ?? null;
}

/** Kolik míst čeká v kole, jehož složení ještě není jasné. */
function velikostiNeznamehoKola(s: Soutez, kolo: Kolo): number[] {
  switch (kolo.druh) {
    case 'finale':
      return [Math.min(6, s.jednotky.length)];
    case 'semi':
      return [6, 6];
    case 'rozstrel': {
      // 19 a 20 jednotek: jen jeden boj o postup, do rozstřelů jde 17 (5, 6, 6).
      let celkem = 18;
      if (s.plan?.format === 'k24p') {
        const kval = koloDruhu(s, 'kval');
        const sk = kval && kval.skupiny.length > 0 ? kval.skupiny : vyrovnaneRozjizdky(s.jednotky.map((j) => j.id));
        celkem = primychPostupu(s) + [POSTUP_Z_ROZJIZDKY, POSTUP_Z_ROZJIZDKY + 1].filter((p) => sk.some((g) => g.length > p)).length;
      }
      return rozdelHadem(Array.from({ length: celkem }, (_, i) => String(i)), 3).map((g) => g.length);
    }
    case 'male':
      return [Math.max(0, s.jednotky.length - 6)];
    case 'boj': {
      const kval = koloDruhu(s, 'kval');
      const sk = kval && kval.skupiny.length > 0 ? kval.skupiny : vyrovnaneRozjizdky(s.jednotky.map((j) => j.id));
      return [POSTUP_Z_ROZJIZDKY, POSTUP_Z_ROZJIZDKY + 1].map((p) => sk.filter((g) => g.length > p).length).filter((n) => n > 1);
    }
    default:
      return vyrovnaneRozjizdky(s.jednotky.map((j) => j.id)).map((g) => g.length);
  }
}

function sloupec(s: Soutez, kolo: Kolo, casy: Record<string, string>, cil: boolean): SloupecPavouka {
  const zaklad = { koloId: kolo.id, druh: kolo.druh, nazev: NAZEV_SLOUPCE[kolo.druh] ?? kolo.nazev, stav: kolo.stav, cas: casy[kolo.id] ?? null, poznamka: null, cil };
  const nazevSk = (i: number, n: number) => (n > 1 || kolo.druh === 'boj' ? nazevSkupiny(s, kolo, i) : null);
  if (kolo.stav !== 'planovano') {
    const pk = poradiKola(s, kolo);
    const skupiny = pk.skupiny.map((g, gi) => {
      const jiste = skupinaJista(s, kolo, g);
      const radky = [...g.radky].sort((a, b) => a.pozice - b.pozice).map((r): UcastnikPavouka => {
        const o = jiste ? osudVKole(s, kolo, r.pozice) : { stav: 'hraje' as StavVPavouku, stitek: null };
        // Barva figuríny jen u kola, které se hraje: v uzavřeném kole by odporovala figurínám dalšího kola.
        const figurina = kolo.stav === 'uzavreno' ? null : figurinaVKole(s, kolo, r.jednotkaId);
        return { id: r.jednotkaId, misto: r.misto, skore: r.skore, figurina, stav: o.stav, stitek: o.stitek };
      });
      const bez = g.bezVysledku.map((id): UcastnikPavouka => ({ id, misto: null, skore: null, figurina: figurinaVKole(s, kolo, id), stav: 'hraje', stitek: null }));
      return { nazev: nazevSk(gi, pk.skupiny.length), ucastnici: [...radky, ...bez], volnych: 0 };
    });
    return { ...zaklad, skupiny };
  }
  // Finále 7 až 12 záleží jen na kvalifikaci: malé finále před ním na složení nic nemění.
  const bezMalehoFinale = kolo.druh === 'finale' && s.plan?.format === 'k12' ? { ...s, kola: s.kola.map((k) => (k.druh === 'male' ? { ...k, vypusteno: true } : k)) } : s;
  const sl = slozeniKola(bezMalehoFinale, kolo);
  if (sl.ok && sl.skupiny.length > 0 && jeKval(kolo) && s.plan?.format === 'k48') {
    // 25 až 48: kvalifikace se počítá ze všech rozjížděk dohromady, stejně jako po startu jedna skupina.
    return { ...zaklad, skupiny: [{ nazev: null, ucastnici: sl.jednotky.map((id) => ({ id, misto: null, skore: null, figurina: null, stav: 'hraje', stitek: null })), volnych: 0 }] };
  }
  if (sl.ok && sl.skupiny.length > 0) {
    const skupiny = sl.skupiny.map((g, gi) => ({
      nazev: nazevSk(gi, sl.skupiny.length),
      ucastnici: g.map((id, j): UcastnikPavouka => ({ id, misto: null, skore: null, figurina: (j % 6) + 1, stav: 'hraje', stitek: null })),
      volnych: 0,
    }));
    return { ...zaklad, skupiny };
  }
  if (sl.potrebujeLos) {
    const bez = (ids: string[]) => ids.map((id): UcastnikPavouka => ({ id, misto: null, skore: null, figurina: null, stav: 'hraje', stitek: null }));
    const dveSkupiny = (g: string[][], poznamka: string) => ({
      ...zaklad,
      poznamka,
      skupiny: g.map((x, gi) => ({ nazev: nazevSk(gi, g.length), ucastnici: bez(x), volnych: 0 })),
    });
    // Vylosováno, ale ještě neuzamčeno: ukaž vylosované skupiny.
    const los = s.losy.find((l) => l.koloId === kolo.id);
    if (los && !los.uzamceno && losSedi(los, sl.kandidatiLosu)) return dveSkupiny(los.skupiny, los.zpusob === 'los' ? 'LOS ČEKÁ NA UZAMČENÍ' : 'ROZDĚLENÍ ČEKÁ NA UZAMČENÍ');
    if (s.nastaveni.semifinaleZpusob === 'had') {
      // Hadem: rozdělení je dané pořadím, jakmile nerozhoduje žádná shoda.
      const r = poradiProSemiHadem(s, sl.kandidatiLosu);
      if (r && !r.shody.some((x) => x.relevantni)) {
        const g: string[][] = [[], []];
        [...r.radky].sort((a, b) => a.pozice - b.pozice).forEach((x, p) => g[had(p, 2)].push(x.jednotkaId));
        return dveSkupiny(g, 'SEMIFINÁLE PODLE POŘADÍ');
      }
      return { ...zaklad, poznamka: 'SEMIFINÁLE SE ROZDĚLÍ PODLE POŘADÍ', skupiny: [{ nazev: null, ucastnici: bez(sl.kandidatiLosu), volnych: 0 }] };
    }
    return { ...zaklad, poznamka: 'SEMIFINÁLE SE BUDE LOSOVAT', skupiny: [{ nazev: null, ucastnici: bez(sl.kandidatiLosu), volnych: 0 }] };
  }
  const vel = velikostiNeznamehoKola(s, kolo);
  return { ...zaklad, skupiny: vel.map((n, i) => ({ nazev: nazevSk(i, vel.length), ucastnici: [], volnych: n })) };
}

/** Pavouk cesty do finále, nebo do malého finále. U ligy není. */
export function pavouk(s: Soutez, druh: 'hlavni' | 'male'): Pavouk | null {
  const f = s.plan?.format;
  if (!f || f === 'liga') return null;
  if (druh === 'male' && !maPavoukMale(s)) return null;
  const casy = zacatkyKol(s);
  const kola = aktivniKola(s);
  // Kvalifikace je jeden sloupec: po 2. pokusu platí jeho pořadí, do té doby první.
  const K = kvalKontext(s);
  const kval = K && K.druh === 'kval2' && K.stav === 'planovano' ? koloDruhu(s, 'kval') : K;
  const kvalSloupec = kval ? sloupec(s, kval, casy, false) : null;
  if (kvalSloupec && kval && kval.druh === 'kval2') kvalSloupec.cas = casy[koloDruhu(s, 'kval')?.id ?? ''] ?? kvalSloupec.cas;
  const n = postupZKvalRozjizdky(f);

  if (druh === 'male') {
    const male = koloDruhu(s, 'male')!;
    if (kvalSloupec) {
      for (const g of kvalSloupec.skupiny) {
        const hotovo = g.ucastnici.every((u) => u.stav !== 'hraje');
        g.ucastnici = hotovo ? g.ucastnici.filter((u) => u.stav === 'jinam').map((u) => ({ ...u, stav: 'postup', stitek: null })) : g.ucastnici;
      }
      kvalSloupec.poznamka = `PRVNÍ ${n} Z KAŽDÉ ROZJÍŽĎKY HRAJÍ FINÁLE`;
    }
    const cil = sloupec(s, male, casy, true);
    // V malém finále se hraje o 7. místo a níž: místo v kole posuň za finalisty.
    const finalistu = Math.min(6, s.jednotky.length);
    for (const g of cil.skupiny) g.ucastnici = g.ucastnici.map((u) => (u.misto !== null ? { ...u, misto: u.misto + finalistu } : u));
    return {
      druh,
      titul: `MALÉ FINÁLE O ${Math.min(6, s.jednotky.length) + 1}. AŽ ${s.jednotky.length}. MÍSTO`,
      sloupce: [kvalSloupec, cil].filter((x): x is SloupecPavouka => !!x),
    };
  }

  const ostatni = kola.filter((k) => !jeKval(k) && k.druh !== 'male');
  const sloupce: SloupecPavouka[] = [];
  if (kvalSloupec) {
    if (f === 'k12' && koloDruhu(s, 'male')) {
      // Cesta do finále ukazuje jen postupující, malé finále má svůj pavouk.
      for (const g of kvalSloupec.skupiny) {
        const hotovo = g.ucastnici.every((u) => u.stav !== 'hraje');
        if (hotovo) g.ucastnici = g.ucastnici.filter((u) => u.stav !== 'jinam');
      }
      // Kolikátá místa hrají malé finále, podle největší rozjížďky (8 jednotek: jen 4. místa).
      const sk = kval?.skupiny.length ? kval.skupiny : vyrovnaneRozjizdky(s.jednotky.map((j) => j.id));
      const max = Math.min(6, Math.max(...sk.map((g) => g.length)));
      const mista = max <= n + 1 ? `${n + 1}. MÍSTA` : max === n + 2 ? `${n + 1}. A ${n + 2}. MÍSTA` : `${n + 1}. AŽ ${max}. MÍSTA`;
      kvalSloupec.poznamka = `${mista} Z ROZJÍŽDĚK HRAJÍ MALÉ FINÁLE`;
    }
    sloupce.push(kvalSloupec);
  }
  ostatni.forEach((k, i) => sloupce.push(sloupec(s, k, casy, i === ostatni.length - 1)));
  return { druh, titul: 'CESTA DO FINÁLE', sloupce };
}
