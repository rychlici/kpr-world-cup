// Výsledek rozstřelu ze shody: pořadí v rozstřelu a co rozhodl (kam kdo jde, nebo místo).
import { aktivniKola, konecnePoradi, nazevSkupiny, slozeniKola } from './poradi';
import type { Kolo, KontextShody, Shoda, Soutez } from './types';

/** Jak dlouho obrazovka v režimu AUTOMATICKY ukazuje výsledek rozstřelu ze shody. */
export const ZOBRAZIT_VYSLEDEK_ROZSTRELU_MS = 20_000;

export interface RadekRozstrelu {
  id: string;
  misto: number; // místo v rozstřelu, při shodě sdílené
  celkem: number | null;
  dale: string | null; // „ROZSTŘEL 1“, „FINÁLE“, „NEPOSTUPUJE“, „3. MÍSTO“
}

export interface VysledekRozstrelu {
  shodaId: string;
  krok: number;
  kolo: Kolo | null;
  kontext: KontextShody;
  radky: RadekRozstrelu[];
  znovuShoda: boolean;
  kdy: number;
}

/** Kam jednotka po rozhodnutí shody jde: skupina nebo kolo, do kterého postupuje, jinak „NEPOSTUPUJE“. */
function kamDal(s: Soutez, sh: Shoda, id: string): string | null {
  if (sh.kontext === 'finale' || sh.kontext === 'liga') {
    const r = konecnePoradi(s).find((x) => x.jednotkaId === id);
    return r ? `${r.misto}. MÍSTO` : null;
  }
  const kola = aktivniKola(s);
  const i = kola.findIndex((k) => k.id === sh.koloId);
  let nejakeOk = false;
  for (const k of kola.slice(i + 1)) {
    if (k.stav === 'uzavreno') continue;
    const sl = k.stav === 'planovano' ? slozeniKola(s, k) : { ok: true, potrebujeLos: false, kandidatiLosu: [] as string[], skupiny: k.skupiny, jednotky: k.jednotky };
    if (!sl.ok && !sl.potrebujeLos) return null; // složení ještě není jasné (čeká jiná shoda)
    nejakeOk = true;
    if (sl.potrebujeLos) {
      if (sl.kandidatiLosu.includes(id)) return k.nazev;
      continue;
    }
    if (sl.skupiny.length > 1) {
      const g = sl.skupiny.findIndex((x) => x.includes(id));
      if (g >= 0) return nazevSkupiny(s, k, g);
    }
    if (sl.jednotky.includes(id)) return k.nazev;
  }
  return nejakeOk ? 'NEPOSTUPUJE' : null;
}

export function vysledekRozstrelu(s: Soutez, shodaId: string, krok: number): VysledekRozstrelu | null {
  const sh = s.shody.find((x) => x.id === shodaId);
  const kr = sh?.kroky[krok];
  if (!sh || !kr || kr.typ !== 'rozstrel') return null;
  const radky: RadekRozstrelu[] = [];
  let misto = 1;
  for (const g of kr.vysledek) {
    for (const id of g) radky.push({ id, misto, celkem: kr.hodnoty[id]?.celkem ?? null, dale: g.length > 1 ? null : kamDal(s, sh, id) });
    misto += g.length;
  }
  return {
    shodaId,
    krok,
    kolo: s.kola.find((k) => k.id === sh.koloId) ?? null,
    kontext: sh.kontext,
    radky,
    znovuShoda: kr.vysledek.some((g) => g.length > 1),
    kdy: kr.kdy,
  };
}

/** Všechny rozstřely ze shody daných shod, od nejstaršího. */
export function vysledkyRozstrelu(s: Soutez, shody: Shoda[]): VysledekRozstrelu[] {
  const out: VysledekRozstrelu[] = [];
  for (const sh of shody) {
    sh.kroky.forEach((kr, i) => {
      if (kr.typ !== 'rozstrel') return;
      const v = vysledekRozstrelu(s, sh.id, i);
      if (v) out.push(v);
    });
  }
  return out.sort((a, b) => a.kdy - b.kdy);
}

/** Výsledek rozstřelu, který má právě teď ukázat obrazovka (AUTOMATICKY), jinak null. */
export function cerstvyVysledekRozstrelu(s: Soutez, ted: number): VysledekRozstrelu | null {
  const v = s.obrazovka.vysledekShody;
  if (!v || ted - v.kdy > ZOBRAZIT_VYSLEDEK_ROZSTRELU_MS || ted < v.kdy - 5000) return null;
  return vysledekRozstrelu(s, v.shodaId, v.krok);
}
