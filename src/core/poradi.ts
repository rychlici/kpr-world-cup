// Pořadí, shody, postupy, liga a konečné pořadí.
// V CPR Game rozhodují místa zadaná lektorem, v Tréninku procenta.
// Aplikace nikdy nerozhoduje shodu sama: shodu rozhodne jen záznam lektora nebo rozstřel.
import { KRATKY_NAZEV_POLE } from './konstanty';
import type { Format, Hodnoty, KontextShody, Kolo, Pokus, Pole, Shoda, Soutez } from './types';
import { POLE } from './types';

export interface Polozka {
  jednotkaId: string;
  skore: number;
  klic: string;
}

export interface Radek {
  jednotkaId: string;
  misto: number; // sdílené místo (1 = nejlepší)
  pozice: number; // pořadí po rozhodnutých shodách (0 = první)
  sdilene: boolean;
  skore: number | null;
  klic: string | null;
  nenastoupil?: boolean; // tým pokus neodjel: pod všemi s výsledkem, bez procent
}

/** Má pokus výsledek? V CPR Game stačí místo zadané lektorem, procenta mohou chybět. */
export const maVysledek = (p: Pokus): boolean => p.hodnoty.celkem !== null || (p.umisteni ?? null) !== null;

export interface OtevrenaShoda {
  koloId: string;
  kontext: KontextShody;
  klic: string;
  vsechny: string[]; // celá skupina se stejnou hodnotou
  jednotky: string[]; // ještě nerozhodnutá část
  od: number;
  do: number;
  relevantni: boolean;
  shodaId: string | null;
}

export interface VysledekRazeni {
  radky: Radek[];
  shody: OtevrenaShoda[];
}

const stejnaMnozina = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

export function najdiRozhodnuti(shody: Shoda[], koloId: string, kontext: KontextShody, klic: string, jednotky: string[]): Shoda | null {
  return shody.find((s) => s.koloId === koloId && s.kontext === kontext && s.klic === klic && stejnaMnozina(s.jednotky, jednotky)) ?? null;
}

/**
 * Seřadí položky podle skóre sestupně. Stejné skóre = shoda.
 * Rozhodnutí lektora (Shoda) se použije jen pro přesně stejnou skupinu se stejným klíčem.
 * slot(pozice) vrací, kam pozice vede (postup, rozstřel, místo ve finále). Shoda je relevantní,
 * když se sloty v jejím rozsahu liší. Bez slotu se shoda nikdy neřeší (sdílené místo).
 */
export function seradSeShodami(
  polozky: Polozka[],
  shody: Shoda[],
  koloId: string,
  kontext: KontextShody,
  slot: ((pozice: number) => string) | null,
  kompletni: boolean,
): VysledekRazeni {
  const serazene = [...polozky].sort((a, b) => b.skore - a.skore);
  const radky: Radek[] = [];
  const otevrene: OtevrenaShoda[] = [];
  let i = 0;
  while (i < serazene.length) {
    let j = i;
    while (j + 1 < serazene.length && serazene[j + 1].klic === serazene[i].klic) j++;
    const skupina = serazene.slice(i, j + 1);
    const ids = skupina.map((p) => p.jednotkaId);
    if (ids.length === 1) {
      radky.push({ jednotkaId: ids[0], misto: i + 1, pozice: i, sdilene: false, skore: skupina[0].skore, klic: skupina[0].klic });
    } else {
      const rozh = najdiRozhodnuti(shody, koloId, kontext, skupina[0].klic, ids);
      const casti = rozh ? rozh.skupiny : [ids];
      let poz = i;
      for (const cast of casti) {
        for (const id of cast) {
          radky.push({ jednotkaId: id, misto: poz + 1, pozice: poz, sdilene: cast.length > 1, skore: skupina[0].skore, klic: skupina[0].klic });
        }
        if (cast.length > 1) {
          const od = poz;
          const doo = poz + cast.length - 1;
          let relevantni = false;
          if (slot && kompletni) {
            const s0 = slot(od);
            for (let p = od + 1; p <= doo; p++) if (slot(p) !== s0) relevantni = true;
          }
          otevrene.push({ koloId, kontext, klic: skupina[0].klic, vsechny: ids, jednotky: [...cast], od, do: doo, relevantni, shodaId: rozh?.id ?? null });
        }
        poz += cast.length;
      }
      // Pozice uvnitř nerozhodnuté části jsou jen pro zobrazení, místo je sdílené.
    }
    i = j + 1;
  }
  return { radky, shody: otevrene };
}

// ---------- pomocné dotazy ----------

export const aktivniKola = (s: Soutez): Kolo[] => s.kola.filter((k) => !k.vypusteno).sort((a, b) => a.poradi - b.poradi);

export function rozjizdkyKola(s: Soutez, koloId: string, sRozstrely = false) {
  return s.rozjizdky.filter((r) => r.koloId === koloId && (sRozstrely || r.typ !== 'shoda'));
}

/** Platný zveřejněný výsledek jednotky v kole (bez rozstřelů ze shody). */
export function vysledekVKole(s: Soutez, koloId: string, jednotkaId: string): Pokus | null {
  const rozj = new Set(rozjizdkyKola(s, koloId).map((r) => r.id));
  const kandidati = s.pokusy.filter(
    (p) => rozj.has(p.rozjizdkaId) && p.jednotkaId === jednotkaId && p.stav === 'zverejneno' && maVysledek(p),
  );
  if (kandidati.length === 0) return null;
  return kandidati.sort((a, b) => (b.zverejneno ?? 0) - (a.zverejneno ?? 0))[0];
}

/** Tým v kole nemá výsledek, protože nenastoupil (odstoupil, nedostavil se), a nemá ani otevřený pokus. */
export function nenastoupilVKole(s: Soutez, koloId: string, jednotkaId: string): boolean {
  if (vysledekVKole(s, koloId, jednotkaId)) return false;
  const rozj = new Set(rozjizdkyKola(s, koloId).map((r) => r.id));
  const jeho = s.pokusy.filter((p) => rozj.has(p.rozjizdkaId) && p.jednotkaId === jednotkaId);
  return jeho.some((p) => p.stav === 'nenastoupil') && !jeho.some((p) => p.stav === 'nezadano' || p.stav === 'zadano');
}

/** Co chybí k uzavření kola: tým, jeho otevřený pokus (kde ho zapsat) a stav. */
export interface ChybejiciVysledek {
  jednotkaId: string;
  pokusId: string | null;
  rozjizdka: string | null;
  figurina: number | null;
  stav: Pokus['stav'] | null;
}

export function chybejiciVysledky(s: Soutez, kolo: Kolo): ChybejiciVysledek[] {
  const rozj = rozjizdkyKola(s, kolo.id).sort((a, b) => a.cislo - b.cislo);
  const out: ChybejiciVysledek[] = [];
  for (const id of kolo.jednotky) {
    if (vysledekVKole(s, kolo.id, id) || nenastoupilVKole(s, kolo.id, id)) continue;
    let nalez: ChybejiciVysledek = { jednotkaId: id, pokusId: null, rozjizdka: null, figurina: null, stav: null };
    for (const r of rozj) {
      const p = s.pokusy.find((x) => x.rozjizdkaId === r.id && x.jednotkaId === id && (x.stav === 'nezadano' || x.stav === 'zadano'));
      if (p) {
        nalez = { jednotkaId: id, pokusId: p.id, rozjizdka: r.nazev, figurina: p.figurina, stav: p.stav };
        break;
      }
    }
    out.push(nalez);
  }
  return out;
}

export function koloDruhu(s: Soutez, druh: Kolo['druh']): Kolo | null {
  return aktivniKola(s).find((k) => k.druh === druh) ?? null;
}

/** Kolo, jehož pořadí rozhoduje o postupu z kvalifikace (2. pokus, jinak 1.). */
export function kvalKontext(s: Soutez): Kolo | null {
  return koloDruhu(s, 'kval2') ?? koloDruhu(s, 'kval');
}

/** Lepší z kvalifikačních pokusů. */
export function kvalVysledek(s: Soutez, jednotkaId: string): Pokus | null {
  const kola = aktivniKola(s).filter((k) => k.druh === 'kval' || k.druh === 'kval2');
  let nej: Pokus | null = null;
  for (const k of kola) {
    const p = vysledekVKole(s, k.id, jednotkaId);
    if (p && (nej === null || (p.hodnoty.celkem ?? -1) > (nej.hodnoty.celkem ?? -1))) nej = p;
  }
  return nej;
}

export function had(pozice: number, skupin: number): number {
  const kolo = Math.floor(pozice / skupin);
  const idx = pozice % skupin;
  return kolo % 2 === 0 ? idx : skupin - 1 - idx;
}

/** Rozdělení seřazeného seznamu hadem do skupin. */
export function rozdelHadem(serazene: string[], skupin: number): string[][] {
  const out: string[][] = Array.from({ length: skupin }, () => []);
  serazene.forEach((id, p) => out[had(p, skupin)].push(id));
  return out;
}

/** Vyrovnané rozjížďky po nejvýš 6 (14 = 5, 5, 4). */
export function vyrovnaneRozjizdky(ids: string[]): string[][] {
  const pocet = Math.ceil(ids.length / 6);
  const zaklad = Math.floor(ids.length / pocet);
  const zbytek = ids.length % pocet;
  const out: string[][] = [];
  let i = 0;
  for (let r = 0; r < pocet; r++) {
    const n = r < zbytek ? zaklad + 1 : zaklad;
    out.push(ids.slice(i, i + n));
    i += n;
  }
  return out;
}

const formatSouteze = (s: Soutez): Format => s.plan?.format ?? 'liga';

/** Kolik jich v 19 až 24 postupuje z každé kvalifikační rozjížďky přímo. */
export const POSTUP_Z_ROZJIZDKY = 4;

/** Formáty, kde se z kvalifikace postupuje podle místa v rozjížďce (7 až 24 jednotek). */
export const kvalPoRozjizdkachFormat = (f: Format): boolean => f === 'k12' || f === 'k24' || f === 'k24p';

/** Kolik jich postupuje z každé kvalifikační rozjížďky: 7 až 12 první 3 do finále, jinak první 4. */
export const postupZKvalRozjizdky = (f: Format): number => (f === 'k12' ? 3 : POSTUP_Z_ROZJIZDKY);

/** Název skupiny (rozjížďky) v kole: ROZJÍŽĎKA 2, BOJ O 17. MÍSTO, ROZSTŘEL 1, SEMIFINÁLE 2. */
export function nazevSkupiny(s: Soutez, kolo: Kolo, i: number): string {
  switch (kolo.druh) {
    case 'kval':
    case 'kval2':
      return `ROZJÍŽĎKA ${i + 1}`;
    case 'boj':
      return `BOJ O ${primychPostupu(s) + 1 + i}. MÍSTO`;
    case 'rozstrel':
      return `ROZSTŘEL ${i + 1}`;
    case 'semi':
      return `SEMIFINÁLE ${i + 1}`;
    default:
      return kolo.nazev;
  }
}

/** Kolo je odehrané: uzavřené, nebo má všechny výsledky a nerozhodnutá není žádná shoda uvnitř rozjížděk. */
export function koloOdehrano(s: Soutez, kolo: Kolo): boolean {
  if (kolo.stav === 'uzavreno') return true;
  if (kolo.stav !== 'pripraveno') return false;
  // Lepší ze dvou pokusů je jistý až po odehrání 2. pokusu.
  if (kolo.jednotky.some((id) => !vysledekVKole(s, kolo.id, id) && !nenastoupilVKole(s, kolo.id, id))) return false;
  return poradiKola(s, kolo).skupiny.every((g) => g.kompletni && !g.shody.some((x) => x.relevantni));
}

/**
 * Kvalifikační rozjížďky (skupiny) v pořadí po rozhodnutých shodách. Jen formáty 7 až 24.
 * predem: stačí odehraná kvalifikace, ještě před uzavřením (shody v nasazení se tak rozhodnou hned).
 */
function kvalPoRozjizdkach(s: Soutez, predem = false): string[][] | null {
  const kval = kvalKontext(s);
  if (!kval || !(predem ? koloOdehrano(s, kval) : kval.stav === 'uzavreno') || !kvalPoRozjizdkachFormat(formatSouteze(s))) return null;
  return poradiKola(s, kval).skupiny.map((g) => [...g.radky].sort((a, b) => a.pozice - b.pozice).map((r) => r.jednotkaId));
}

/** Počet týmů, které z kvalifikace postupují přímo (první 4 z každé rozjížďky). */
export function primychPostupu(s: Soutez): number {
  const kval = koloDruhu(s, 'kval');
  if (!kval) return 0;
  const skupiny = kval.skupiny.length > 0 ? kval.skupiny : vyrovnaneRozjizdky(s.jednotky.map((j) => j.id));
  return skupiny.reduce((a, g) => a + Math.min(POSTUP_Z_ROZJIZDKY, g.length), 0);
}

/** Přímo postupující z kvalifikace (první 3 nebo 4 z každé rozjížďky). */
export function primoPostupujici(s: Soutez, predem = false): string[] | null {
  const g = kvalPoRozjizdkach(s, predem);
  const n = postupZKvalRozjizdky(formatSouteze(s));
  return g ? g.flatMap((x) => x.slice(0, n)) : null;
}

/** Místo jednotky v její kvalifikační rozjížďce (sdílené při nerozhodnuté shodě). */
function mistoVKvalRozjizdce(s: Soutez): (id: string) => number {
  const ctx = kvalKontext(s);
  const m = new Map<string, number>();
  if (ctx) for (const g of poradiKola(s, ctx).skupiny) for (const r of g.radky) m.set(r.jednotkaId, r.misto);
  return (id) => m.get(id) ?? 99;
}

/**
 * Seřadí jednotky nejdřív podle místa v kvalifikační rozjížďce, pak podle procent z kvalifikace.
 * Shoda = stejné místo i stejné procento; rozhoduje ji lektor v daném kontextu.
 */
function seradPodleMistaVRozjizdce(s: Soutez, ids: string[], kontext: KontextShody, slot: (p: number) => string): VysledekRazeni | null {
  const ctx = kvalKontext(s);
  if (!ctx) return null;
  const misto = mistoVKvalRozjizdce(s);
  const procenta = (id: string) => kvalVysledek(s, id)?.hodnoty.celkem ?? null;
  const polozky: Polozka[] = ids.map((id) => {
    const m = misto(id);
    const sk = procenta(id) ?? -1;
    return { jednotkaId: id, skore: (100 - m) * 1000 + sk, klic: `misto:${m}|skore:${sk}` };
  });
  const r = seradSeShodami(polozky, s.shody, ctx.id, kontext, slot, true);
  return { radky: r.radky.map((x) => ({ ...x, skore: procenta(x.jednotkaId) })), shody: r.shody };
}

/** Kdo hraje boje o postup: [5. místa ze všech rozjížděk, 6. místa], jen neprázdné. */
export function kandidatiBoju(s: Soutez): string[][] | null {
  const g = kvalPoRozjizdkach(s);
  if (!g) return null;
  const out: string[][] = [];
  for (let p = POSTUP_Z_ROZJIZDKY; p < 6; p++) {
    const ids = g.map((x) => x[p]).filter((x): x is string => !!x);
    if (ids.length > 0) out.push(ids);
  }
  return out;
}

/** Vítězové bojů o postup v pořadí míst (17., 18.). Kdo je v boji sám, postupuje bez boje. */
export function vitezoveBoju(s: Soutez): string[] | null {
  const kand = kandidatiBoju(s);
  if (!kand) return null;
  const boj = koloDruhu(s, 'boj');
  const hraji = kand.filter((g) => g.length > 1);
  if (hraji.length > 0 && (!boj || boj.stav !== 'uzavreno')) return null;
  const pk = boj && boj.stav === 'uzavreno' ? poradiKola(s, boj) : null;
  let gi = 0;
  return kand.map((g) => {
    if (g.length === 1) return g[0];
    const sk = pk!.skupiny[gi++];
    return [...sk.radky].sort((a, b) => a.pozice - b.pozice)[0].jednotkaId;
  });
}

/** Nasazení přímo postupujících do rozstřelů: nejdřív podle místa v rozjížďce, pak podle procent z kvalifikace. */
export function poradiProNasazeni(s: Soutez, predem = false): VysledekRazeni | null {
  const ids = primoPostupujici(s, predem);
  if (!ids) return null;
  return seradPodleMistaVRozjizdce(s, ids, 'nasazeni', (p) => `R${had(p, 3)}`);
}

// ---------- pořadí kola ----------

export interface SkupinaPoradi {
  nazev: string;
  jednotky: string[];
  radky: Radek[];
  shody: OtevrenaShoda[];
  kompletni: boolean;
  bezVysledku: string[];
}

export interface PoradiKola {
  kolo: Kolo;
  skupiny: SkupinaPoradi[];
}

export function slotProKolo(s: Soutez, kolo: Kolo): { slot: ((p: number) => string) | null; kontext: KontextShody } {
  const f = formatSouteze(s);
  if (f === 'liga') return { slot: null, kontext: 'liga' };
  switch (kolo.druh) {
    case 'kval':
    case 'kval2': {
      const ctx = kvalKontext(s);
      if (!ctx || ctx.id !== kolo.id) return { slot: null, kontext: 'postup' };
      // 7 až 12: v každé rozjížďce první 3 do finále.
      if (f === 'k12') return { slot: (p) => (p < 3 ? 'F' : 'X'), kontext: 'postup' };
      // 19 až 24: v každé rozjížďce první 4 postupují, 5. a 6. jdou do bojů o postup.
      // Místo v rozjížďce rozhoduje i o nasazení do rozstřelů, proto se řeší každá shoda mezi 1. až 4. místem.
      if (f === 'k24p') return { slot: (p) => (p < POSTUP_Z_ROZJIZDKY ? `P${p}` : p === POSTUP_Z_ROZJIZDKY ? 'B5' : p === POSTUP_Z_ROZJIZDKY + 1 ? 'B6' : 'X'), kontext: 'postup' };
      // 13 až 18: v každé rozjížďce první 4 do semifinále. Při rozdělení hadem rozhoduje i místo v rozjížďce.
      if (f === 'k24') {
        const had = s.nastaveni.semifinaleZpusob === 'had';
        return { slot: (p) => (p < POSTUP_Z_ROZJIZDKY ? (had ? `S${p}` : 'S') : 'X'), kontext: 'postup' };
      }
      return { slot: (p) => (p < 18 ? `R${had(p, 3)}` : 'X'), kontext: 'postup' };
    }
    case 'boj':
      return { slot: (p) => (p === 0 ? 'P' : 'X'), kontext: 'postup' };
    case 'rozstrel':
      return { slot: (p) => (p < 4 ? 'S' : 'X'), kontext: 'postup' };
    case 'semi':
      return { slot: (p) => (p < 3 ? 'F' : 'X'), kontext: 'postup' };
    case 'finale':
      return { slot: (p) => String(p), kontext: 'finale' };
    default:
      return { slot: null, kontext: 'postup' };
  }
}

/** O pořadí skupiny rozhodují místa zadaná lektorem: CPR Game a místo mají všechny zveřejněné výsledky. */
export function rozhodujeUmisteni(s: Soutez, kolo: Kolo, ids: string[]): boolean {
  if (kolo.rezimQcpr !== 'hra') return false;
  const vysledky = ids.map((id) => vysledekVKole(s, kolo.id, id)).filter((p): p is Pokus => p !== null);
  return vysledky.length > 0 && vysledky.every((p) => (p.umisteni ?? null) !== null);
}

export function poradiKola(s: Soutez, kolo: Kolo): PoradiKola {
  const { slot, kontext } = slotProKolo(s, kolo);
  const jeKvalKontext = (kolo.druh === 'kval' || kolo.druh === 'kval2') && kvalKontext(s)?.id === kolo.id && kolo.druh === 'kval2';
  const skupinove =
    kolo.druh === 'rozstrel' || kolo.druh === 'semi' || kolo.druh === 'boj' ||
    ((kolo.druh === 'kval' || kolo.druh === 'kval2') && kvalPoRozjizdkachFormat(formatSouteze(s)) && kolo.skupiny.length > 0);
  const skupinyIds = skupinove ? kolo.skupiny : [kolo.jednotky];
  const skupiny: SkupinaPoradi[] = skupinyIds.map((ids, gi) => {
    const podleMista = rozhodujeUmisteni(s, kolo, ids);
    const procenta = new Map<string, number | null>();
    const umisteni = new Map<string, number>();
    const polozky: Polozka[] = [];
    const bez: string[] = [];
    const nenastoupili = new Set<string>();
    for (const id of ids) {
      const p = jeKvalKontext ? kvalVysledek(s, id) : vysledekVKole(s, kolo.id, id);
      if (p) procenta.set(id, p.hodnoty.celkem);
      if (p && podleMista) {
        umisteni.set(id, p.umisteni!);
        polozky.push({ jednotkaId: id, skore: 1000 - p.umisteni!, klic: `misto:${p.umisteni}` });
      } else if (p && p.hodnoty.celkem !== null) polozky.push({ jednotkaId: id, skore: p.hodnoty.celkem, klic: `skore:${p.hodnoty.celkem}` });
      else if (nenastoupilVKole(s, kolo.id, id)) {
        // Nenastoupil: pod všemi s výsledkem, mezi sebou sdílené místo. Žádná vymyšlená procenta.
        nenastoupili.add(id);
        polozky.push({ jednotkaId: id, skore: -1, klic: 'nenastoupil' });
      } else bez.push(id);
    }
    const kompletni = bez.length === 0;
    const r = seradSeShodami(polozky, s.shody, kolo.id, kontext, slot, kompletni);
    const radky = r.radky.map((x) => {
      if (nenastoupili.has(x.jednotkaId)) return { ...x, skore: null, nenastoupil: true };
      if (!podleMista) return x;
      // Dokud výsledky nejsou všechny, ukaž přímo zadané místo, ne pořadí mezi zatím zveřejněnými.
      return { ...x, skore: procenta.get(x.jednotkaId) ?? null, misto: kompletni ? x.misto : umisteni.get(x.jednotkaId)! };
    });
    const nazev = skupinove ? nazevSkupiny(s, kolo, gi) : kolo.nazev;
    return { nazev, jednotky: ids, radky, shody: r.shody, kompletni, bezVysledku: bez };
  });
  return { kolo, skupiny };
}

/** Pokus, jehož hodnoty se porovnávají při shodě v daném kole. */
export function pokusProShodu(s: Soutez, kolo: Kolo, jednotkaId: string): Pokus | null {
  if (kolo.druh === 'kval2' || (kolo.druh === 'kval' && kvalKontext(s)?.id === kolo.id)) return kvalVysledek(s, jednotkaId);
  return vysledekVKole(s, kolo.id, jednotkaId);
}

// ---------- liga ----------

export interface RadekLigy extends Radek {
  body: number;
  bodyKola: Record<string, number>;
  mistoFinale: number | null;
}

export interface TabulkaLigy {
  radky: RadekLigy[];
  shody: OtevrenaShoda[];
  kompletni: boolean;
  finaleId: string | null;
}

/** Body za umístění v kole: první J bodů, poslední 1. Sdílené místo = body vyššího místa. */
export function bodyKola(s: Soutez, kolo: Kolo): { body: Record<string, number>; mista: Record<string, number> } {
  const J = s.jednotky.length;
  const pk = poradiKola(s, kolo);
  const body: Record<string, number> = {};
  const mista: Record<string, number> = {};
  for (const r of pk.skupiny[0]?.radky ?? []) {
    body[r.jednotkaId] = r.nenastoupil ? 0 : J - r.misto + 1;
    mista[r.jednotkaId] = r.misto;
  }
  return { body, mista };
}

export function tabulkaLigy(s: Soutez): TabulkaLigy {
  const kola = aktivniKola(s);
  const finale = kola.find((k) => k.druh === 'finale') ?? null;
  const soucty: Record<string, number> = {};
  const poKolech: Record<string, Record<string, number>> = {};
  let mistaFinale: Record<string, number> = {};
  for (const j of s.jednotky) {
    soucty[j.id] = 0;
    poKolech[j.id] = {};
  }
  for (const k of kola) {
    if (k.stav === 'planovano') continue;
    const { body, mista } = bodyKola(s, k);
    for (const [id, b] of Object.entries(body)) {
      soucty[id] += b;
      poKolech[id][k.id] = b;
    }
    if (finale && k.id === finale.id) mistaFinale = mista;
  }
  const kompletni = !!finale && finale.stav !== 'planovano' && kola.every((k) => k.stav !== 'planovano') &&
    kola.every((k) => k.jednotky.every((id) => vysledekVKole(s, k.id, id) !== null || nenastoupilVKole(s, k.id, id)));
  const J = s.jednotky.length;
  // Klíč: body, pak umístění ve finále (lepší = menší číslo).
  const polozky: Polozka[] = s.jednotky.map((j) => {
    const mf = mistaFinale[j.id] ?? 99;
    return { jednotkaId: j.id, skore: soucty[j.id] * 100 + (J + 1 - Math.min(mf, J + 1)), klic: `body:${soucty[j.id]}|finale:${mf}` };
  });
  const r = seradSeShodami(polozky, s.shody, finale?.id ?? 'liga', 'liga', (p) => String(p), kompletni);
  const radky: RadekLigy[] = r.radky.map((x) => ({
    ...x,
    body: soucty[x.jednotkaId],
    bodyKola: poKolech[x.jednotkaId],
    mistoFinale: mistaFinale[x.jednotkaId] ?? null,
  }));
  return { radky, shody: r.shody, kompletni, finaleId: finale?.id ?? null };
}

// ---------- semifinále hadem podle kvalifikace (formát 25 až 48) ----------

/** Místo pro porovnání napříč rozjížďkami: NENASTOUPIL je vždy pod týmem, který na stejném místě výsledek má. */
const mistoKRazeni = (r: Radek) => (r.nenastoupil ? r.misto + 0.5 : r.misto);

export function poradiProSemiHadem(s: Soutez, ids: string[], predem = false): VysledekRazeni | null {
  // 13 až 18: nejdřív podle místa v kvalifikační rozjížďce, pak podle procent.
  if (formatSouteze(s) === 'k24') return seradPodleMistaVRozjizdce(s, ids, 'semifinale', (p) => `S${had(p, 2)}`);
  // 19 až 48: nejdřív podle místa v rozstřelu, pak podle procent z rozstřelu.
  const roz = koloDruhu(s, 'rozstrel');
  if (!roz || !(predem ? koloOdehrano(s, roz) : roz.stav === 'uzavreno')) return null;
  const v = new Map<string, { misto: number; skore: number | null }>();
  for (const g of poradiKola(s, roz).skupiny) for (const r of g.radky) v.set(r.jednotkaId, { misto: mistoKRazeni(r), skore: r.skore });
  // Chybějící procenta nejsou nula: kde některému týmu na stejném místě chybí, procenta mezi nimi nerozhodnou.
  const chybi = new Set(ids.filter((id) => (v.get(id)?.skore ?? null) === null).map((id) => v.get(id)?.misto ?? 99));
  const polozky: Polozka[] = ids.map((id) => {
    const m = v.get(id)?.misto ?? 99;
    const sk = chybi.has(m) ? -1 : v.get(id)!.skore!;
    return { jednotkaId: id, skore: (100 - m) * 1000 + sk, klic: `misto:${m}|skore:${sk}` };
  });
  const r = seradSeShodami(polozky, s.shody, roz.id, 'semifinale', (p) => `S${had(p, 2)}`, true);
  return { radky: r.radky.map((x) => ({ ...x, skore: v.get(x.jednotkaId)?.skore ?? null })), shody: r.shody };
}

// ---------- otevřené shody, které blokují ----------

export function otevreneShody(s: Soutez): OtevrenaShoda[] {
  const out: OtevrenaShoda[] = [];
  const f = formatSouteze(s);
  for (const k of aktivniKola(s)) {
    if (k.stav !== 'pripraveno') continue;
    if (f === 'liga') continue;
    for (const g of poradiKola(s, k).skupiny) out.push(...g.shody.filter((x) => x.relevantni));
  }
  if (f === 'liga') {
    const t = tabulkaLigy(s);
    const fin = aktivniKola(s).find((k) => k.druh === 'finale');
    if (fin && fin.stav === 'pripraveno') out.push(...t.shody.filter((x) => x.relevantni));
  }
  const roz = koloDruhu(s, 'rozstrel');
  if (f === 'k24p' && roz && roz.stav === 'planovano') {
    // Hned po poslední kvalifikační rozjížďce, ne až po bojích o postup.
    const r = poradiProNasazeni(s, true);
    if (r) out.push(...r.shody.filter((x) => x.relevantni));
  }
  const semi = koloDruhu(s, 'semi');
  if (f === 'k24' && semi && semi.stav === 'planovano' && s.nastaveni.semifinaleZpusob === 'had') {
    const ids = primoPostupujici(s, true);
    if (ids) {
      const r = poradiProSemiHadem(s, ids, true);
      if (r) out.push(...r.shody.filter((x) => x.relevantni));
    }
  }
  if ((f === 'k48' || f === 'k24p') && semi && semi.stav === 'planovano' && s.nastaveni.semifinaleZpusob === 'had') {
    const ids = postupZRozstrelu(s, true);
    if (ids) {
      const r = poradiProSemiHadem(s, ids, true);
      if (r) out.push(...r.shody.filter((x) => x.relevantni));
    }
  }
  return out;
}

function prvniZeSkupin(pk: PoradiKola, kolik: number): string[] {
  const out: string[] = [];
  for (const g of pk.skupiny) {
    const serazene = [...g.radky].sort((a, b) => a.pozice - b.pozice);
    out.push(...serazene.slice(0, kolik).map((r) => r.jednotkaId));
  }
  return out;
}

export function postupZRozstrelu(s: Soutez, predem = false): string[] | null {
  const roz = koloDruhu(s, 'rozstrel');
  if (!roz || !(predem ? koloOdehrano(s, roz) : roz.stav === 'uzavreno')) return null;
  return prvniZeSkupin(poradiKola(s, roz), 4);
}

/** Pořadí kvalifikace podle pozic (po rozhodnutých shodách). */
export function kvalSerazene(s: Soutez): string[] {
  const ctx = kvalKontext(s);
  if (!ctx) return [];
  const pk = poradiKola(s, ctx);
  return [...pk.skupiny[0].radky].sort((a, b) => a.pozice - b.pozice).map((r) => r.jednotkaId);
}

export interface Slozeni {
  ok: boolean;
  chyba: string | null;
  jednotky: string[];
  skupiny: string[][]; // rozjížďky nebo skupiny kola
  potrebujeLos: boolean;
  kandidatiLosu: string[];
}

const chybaSlozeni = (chyba: string): Slozeni => ({ ok: false, chyba, jednotky: [], skupiny: [], potrebujeLos: false, kandidatiLosu: [] });

/** Spočítá, kdo nastoupí do kola a v jakých skupinách. Nic nemění. */
/** Los obsahuje právě ty, kdo mají do semifinále postoupit. */
export function losSedi(los: { skupiny: string[][] }, kandidati: string[]): boolean {
  const v = los.skupiny.flat();
  return v.length === kandidati.length && kandidati.every((id) => v.includes(id));
}

export function slozeniKola(s: Soutez, kolo: Kolo): Slozeni {
  const kola = aktivniKola(s);
  const idx = kola.findIndex((k) => k.id === kolo.id);
  const pred = kola.slice(0, idx);
  // Na malém finále žádné další kolo nestojí: finále na něj nečeká.
  const neuzavrene = pred.find((k) => k.stav !== 'uzavreno' && k.druh !== 'male');
  if (neuzavrene) return chybaSlozeni(`Nejdřív uzavřete kolo ${neuzavrene.nazev}.`);
  const vsechny = [...s.jednotky].sort((a, b) => a.cislo - b.cislo).map((j) => j.id);
  const f = formatSouteze(s);

  if (f === 'liga') {
    return { ok: true, chyba: null, jednotky: vsechny, skupiny: [vsechny], potrebujeLos: false, kandidatiLosu: [] };
  }
  switch (kolo.druh) {
    case 'kval':
    case 'kval2':
      return { ok: true, chyba: null, jednotky: vsechny, skupiny: vyrovnaneRozjizdky(vsechny), potrebujeLos: false, kandidatiLosu: [] };
    case 'boj': {
      const kand = kandidatiBoju(s);
      if (!kand) return chybaSlozeni('Nejdřív uzavřete kvalifikaci.');
      const hraji = kand.filter((g) => g.length > 1);
      return { ok: true, chyba: null, jednotky: hraji.flat(), skupiny: hraji, potrebujeLos: false, kandidatiLosu: [] };
    }
    case 'rozstrel': {
      if (f === 'k24p') {
        const nas = poradiProNasazeni(s);
        const vitezove = vitezoveBoju(s);
        if (!nas || !vitezove) return chybaSlozeni('Nejdřív uzavřete boje o postup.');
        if (nas.shody.some((x) => x.relevantni)) return chybaSlozeni('Rozhodněte shodu, která mění nasazení do rozstřelů.');
        const ser = [...[...nas.radky].sort((a, b) => a.pozice - b.pozice).map((x) => x.jednotkaId), ...vitezove];
        return { ok: true, chyba: null, jednotky: ser, skupiny: rozdelHadem(ser, 3), potrebujeLos: false, kandidatiLosu: [] };
      }
      const ser = kvalSerazene(s).slice(0, 18);
      const g = rozdelHadem(ser, 3);
      return { ok: true, chyba: null, jednotky: ser, skupiny: g, potrebujeLos: false, kandidatiLosu: [] };
    }
    case 'semi': {
      let kandidati: string[];
      if (f === 'k24') {
        const z = primoPostupujici(s);
        if (!z) return chybaSlozeni('Nejdřív uzavřete kvalifikaci.');
        kandidati = z;
      } else {
        const z = postupZRozstrelu(s);
        if (!z) return chybaSlozeni('Nejdřív uzavřete rozstřely.');
        kandidati = z;
      }
      const los = s.losy.find((l) => l.koloId === kolo.id);
      if (los && !losSedi(los, kandidati)) {
        return { ok: false, chyba: 'Po opravě výsledku se změnili postupující do semifinále. Vylosujte semifinále znovu.', jednotky: kandidati, skupiny: [], potrebujeLos: true, kandidatiLosu: kandidati };
      }
      if (!los || los.uzamceno === null) {
        return { ok: false, chyba: null, jednotky: kandidati, skupiny: [], potrebujeLos: true, kandidatiLosu: kandidati };
      }
      return { ok: true, chyba: null, jednotky: kandidati, skupiny: los.skupiny, potrebujeLos: false, kandidatiLosu: kandidati };
    }
    case 'male': {
      // Kdo nepostoupil do finále: 4. místa z rozjížděk, pak 5., pak 6.
      const g = kvalPoRozjizdkach(s);
      if (!g) return chybaSlozeni('Nejdřív uzavřete kvalifikaci.');
      const n = postupZKvalRozjizdky(f);
      const ven: string[] = [];
      for (let p = n; p < 6; p++) for (const x of g) if (x[p]) ven.push(x[p]);
      return { ok: true, chyba: null, jednotky: ven, skupiny: [ven], potrebujeLos: false, kandidatiLosu: [] };
    }
    case 'finale': {
      let fin: string[];
      if (f === 'k12') {
        // Figurína 1 vítěz rozjížďky 1, 2 vítěz rozjížďky 2, 3 a 4 druzí, 5 a 6 třetí.
        const g = kvalPoRozjizdkach(s);
        if (!g) return chybaSlozeni('Nejdřív uzavřete kvalifikaci.');
        fin = [];
        for (let p = 0; p < postupZKvalRozjizdky(f); p++) for (const x of g) if (x[p]) fin.push(x[p]);
      } else {
        const semi = koloDruhu(s, 'semi');
        if (!semi) return chybaSlozeni('Chybí semifinále.');
        const pk = poradiKola(s, semi);
        const a = [...pk.skupiny[0].radky].sort((x, y) => x.pozice - y.pozice).slice(0, 3).map((r) => r.jednotkaId);
        const b = [...pk.skupiny[1].radky].sort((x, y) => x.pozice - y.pozice).slice(0, 3).map((r) => r.jednotkaId);
        fin = [];
        for (let i = 0; i < 3; i++) fin.push(a[i], b[i]);
        fin = fin.filter(Boolean);
      }
      return { ok: true, chyba: null, jednotky: fin, skupiny: [fin], potrebujeLos: false, kandidatiLosu: [] };
    }
    default:
      return chybaSlozeni('Neznámé kolo.');
  }
}

// ---------- uzavření kola ----------

export function coBlokujeUzavreni(s: Soutez, kolo: Kolo): string[] {
  const duvody: string[] = [];
  if (kolo.stav === 'planovano') duvody.push('Kolo ještě není připravené.');
  if (kolo.stav === 'uzavreno') duvody.push('Kolo je už uzavřené.');
  const rozj = new Set(rozjizdkyKola(s, kolo.id, true).map((r) => r.id));
  const chybi = kolo.jednotky.filter((id) => vysledekVKole(s, kolo.id, id) === null && !nenastoupilVKole(s, kolo.id, id));
  if (chybi.length > 0) duvody.push(`Chybí zveřejněný výsledek: ${chybi.length}.`);
  const nezverejnene = s.pokusy.filter((p) => rozj.has(p.rozjizdkaId) && p.stav === 'zadano').length;
  if (nezverejnene > 0) duvody.push(`Zadané, ale nezveřejněné výsledky: ${nezverejnene}.`);
  const f = formatSouteze(s);
  if (chybi.length === 0) {
    if (f === 'liga') {
      if (kolo.druh === 'finale') {
        const t = tabulkaLigy(s);
        const n = t.shody.filter((x) => x.relevantni).length;
        if (n > 0) duvody.push(`Nevyřešené shody v pořadí ligy: ${n}.`);
      }
    } else {
      const n = poradiKola(s, kolo).skupiny.reduce((a, g) => a + g.shody.filter((x) => x.relevantni).length, 0);
      if (n > 0) duvody.push(`Nevyřešené shody: ${n}.`);
    }
  }
  return duvody;
}

// ---------- konečné pořadí ----------

export interface RadekKonecny {
  misto: number;
  jednotkaId: string;
  faze: string;
  skore: number | null;
  body: number | null;
}

/** Postupující z uzavřeného kola podle slotů (bez bojů o postup). */
function postupujiciZKola(s: Soutez, kolo: Kolo): string[] {
  const { slot } = slotProKolo(s, kolo);
  if (!slot) return [];
  return poradiKola(s, kolo).skupiny.flatMap((g) =>
    g.radky
      .filter((r) => {
        const x = slot(r.pozice);
        return x !== 'X' && !x.startsWith('B');
      })
      .map((r) => r.jednotkaId),
  );
}

/**
 * Celkové (průběžné i konečné) pořadí jako v turnaji:
 * kdo postoupil dál, je vždy nad tím, kdo vypadl dřív; kdo vypadl ve stejném kole, řadí se nejdřív
 * podle místa ve své rozjížďce, pak podle procent z toho kola. Výsledky kola se započítají až po jeho
 * uzavření, finále hned. Procenta z různých kol se nikdy neporovnávají.
 */
export function konecnePoradi(s: Soutez): RadekKonecny[] {
  const f = formatSouteze(s);
  if (f === 'liga') {
    const t = tabulkaLigy(s);
    return t.radky.map((r) => ({ misto: r.misto, jednotkaId: r.jednotkaId, faze: 'LIGA', skore: null, body: r.body }));
  }
  const out: RadekKonecny[] = [];
  const umisteni = new Set<string>();
  let offset = 0;
  type Klic = { misto: (id: string) => number; skore: (id: string) => number | null };
  const pridejVrstvu = (ids: string[], faze: string, k: Klic) => {
    const zbyle = ids.filter((id) => !umisteni.has(id)).map((id) => ({ id, m: k.misto(id), sk: k.skore(id) }));
    // Kde na stejném místě někomu procenta chybí, nerozhodují a místo je sdílené (chybějící není nula).
    const chybi = new Set(zbyle.filter((x) => x.sk === null).map((x) => x.m));
    zbyle.sort((a, b) => a.m - b.m || (chybi.has(a.m) ? 0 : b.sk! - a.sk!));
    zbyle.forEach((x, i) => {
      const pred = zbyle[i - 1];
      const misto = pred && pred.m === x.m && (chybi.has(x.m) || pred.sk === x.sk) ? out[out.length - 1].misto : offset + i + 1;
      out.push({ misto, jednotkaId: x.id, faze, skore: x.sk, body: null });
      umisteni.add(x.id);
    });
    offset += zbyle.length;
  };
  const vKole = (kolo: Kolo): Klic => {
    const m = new Map<string, { misto: number; skore: number | null }>();
    for (const g of poradiKola(s, kolo).skupiny) for (const r of g.radky) m.set(r.jednotkaId, { misto: mistoKRazeni(r), skore: r.skore });
    return { misto: (id) => m.get(id)?.misto ?? 99, skore: (id) => m.get(id)?.skore ?? null };
  };
  const nazevEtapy = (kolo: Kolo): string =>
    kolo.druh === 'finale' ? 'FINÁLE' : kolo.druh === 'semi' ? 'SEMIFINÁLE' : kolo.druh === 'rozstrel' ? 'ROZSTŘEL' : 'KVALIFIKACE';

  const K = kvalKontext(s);
  const boj = koloDruhu(s, 'boj');
  const male = koloDruhu(s, 'male');
  const etapy = [K, koloDruhu(s, 'rozstrel'), koloDruhu(s, 'semi'), koloDruhu(s, 'finale')].filter((k): k is Kolo => !!k);

  for (let i = etapy.length - 1; i >= 0; i--) {
    const k = etapy[i];
    if (k.druh === 'finale' && k.stav !== 'planovano') {
      const pk = poradiKola(s, k);
      if (pk.skupiny[0].bezVysledku.length > 0 && i > 0) {
        // Finále bez všech výsledků: finalisté zatím podle předchozího kola (semifinále, u 7 až 12 kvalifikace).
        pridejVrstvu(k.jednotky, nazevEtapy(etapy[i - 1]), vKole(etapy[i - 1]));
        continue;
      }
      // Finále se všemi výsledky se ukazuje hned, i před uzavřením kola.
      const radky = [...pk.skupiny[0].radky].sort((a, b) => a.pozice - b.pozice);
      for (const r of radky) {
        out.push({ misto: r.misto, jednotkaId: r.jednotkaId, faze: 'FINÁLE', skore: r.skore, body: null });
        umisteni.add(r.jednotkaId);
      }
      for (const id of pk.skupiny[0].bezVysledku) {
        out.push({ misto: radky.length + 1, jednotkaId: id, faze: 'FINÁLE', skore: null, body: null });
        umisteni.add(id);
      }
      offset = k.jednotky.length;
      continue;
    }
    if (i === 0) {
      // Druhý pokus se počítá až po uzavření, do té doby platí první kvalifikace.
      const kv = k.druh === 'kval2' && k.stav !== 'uzavreno' ? koloDruhu(s, 'kval') ?? k : k;
      // Boje o postup (19 až 24): vítězové jsou už výš, poražení podle místa v boji, nejdřív boj o 17. místo.
      if (boj && boj.stav === 'uzavreno') boj.skupiny.forEach((g, gi) => pridejVrstvu(g, nazevSkupiny(s, boj, gi), vKole(boj)));
      // Malé finále (7 až 12): místa za finále podle malého finále.
      if (male && male.stav === 'uzavreno') pridejVrstvu(male.jednotky, 'MALÉ FINÁLE', vKole(male));
      if (kv.stav === 'uzavreno') pridejVrstvu(s.jednotky.map((j) => j.id), 'KVALIFIKACE', vKole(kv));
      else {
        // Kvalifikace běží: průběžně podle místa v rozjížďce (u jedné skupiny podle procent).
        const v = kv.stav === 'planovano' ? null : vKole(kv);
        pridejVrstvu(s.jednotky.map((j) => j.id), 'KVALIFIKACE', {
          misto: (id) => v?.misto(id) ?? 99,
          skore: (id) => (kv.druh === 'kval' ? vysledekVKole(s, kv.id, id) : kvalVysledek(s, id))?.hodnoty.celkem ?? null,
        });
      }
      continue;
    }
    const pred = etapy[i - 1];
    if (k.stav === 'uzavreno') {
      pridejVrstvu(k.jednotky, nazevEtapy(k), vKole(k));
      continue;
    }
    if (pred.stav !== 'uzavreno') continue; // kdo jde do kola, ještě není jasné
    if (f === 'k24p' && k.druh === 'rozstrel') {
      // Před koncem rozstřelů: přímo postupující, pak vítěz boje o 17. a o 18. místo, bez ohledu na procenta.
      pridejVrstvu(primoPostupujici(s) ?? [], 'KVALIFIKACE', vKole(pred));
      const vitezove = vitezoveBoju(s) ?? [];
      vitezove.forEach((id, gi) => {
        const vBoji = boj && boj.stav === 'uzavreno' && boj.jednotky.includes(id);
        pridejVrstvu([id], vBoji ? nazevSkupiny(s, boj!, boj!.skupiny.findIndex((g) => g.includes(id))) : `BOJ O ${primychPostupu(s) + 1 + gi}. MÍSTO`, vBoji ? vKole(boj!) : vKole(pred));
      });
      continue;
    }
    // Kolo ještě není uzavřené: jeho účastníci podle předchozího kola.
    const ucastnici = k.stav !== 'planovano' ? k.jednotky : postupujiciZKola(s, pred);
    pridejVrstvu(ucastnici, nazevEtapy(pred), vKole(pred));
  }
  return out;
}

// ---------- našeptávání při shodě ----------

export interface UdajNapovedy {
  jednotkaId: string;
  kval: number | null; // celkové % z kvalifikace
  hloubka: number | null; // správná hloubka (%) z téhož kvalifikačního pokusu
  mistoKval: number | null; // místo v kvalifikační rozjížďce
}

export interface Napoveda {
  skupiny: string[][]; // návrh pořadí, nejlepší první; skupina s více jednotkami = nerozhodnuto
  rozhodla: boolean;
  duvody: string[]; // čím se návrh řídil, pro lektora a historii
}

/** Postupně dělí skupinu podle údajů (vyšší = lepší). Kde údaj někomu ve skupině chybí, krok se přeskočí, nikdy se nebere jako nula. */
function rozdelPodle(ids: string[], kroky: { nazev: string; jednotka: string; hodnota: (id: string) => number | null; mensiLepsi?: boolean }[]): Napoveda {
  const duvody: string[] = [];
  let skupiny: string[][] = [ids];
  for (const k of kroky) {
    skupiny = skupiny.flatMap((g) => {
      if (g.length < 2 || g.some((id) => k.hodnota(id) === null)) return [g];
      const smer = k.mensiLepsi ? 1 : -1;
      const ser = [...g].sort((a, b) => smer * (k.hodnota(a)! - k.hodnota(b)!));
      const out: string[][] = [];
      for (const id of ser) {
        const posl = out[out.length - 1];
        if (posl && k.hodnota(posl[0]) === k.hodnota(id)) posl.push(id);
        else out.push([id]);
      }
      if (out.length > 1) duvody.push(`${k.nazev}: ${ser.map((id) => `${k.hodnota(id)}${k.jednotka}`).join(' proti ')}`);
      return out;
    });
  }
  return { skupiny, rozhodla: skupiny.every((g) => g.length === 1), duvody };
}

export function udajeNapovedy(s: Soutez, ids: string[]): UdajNapovedy[] {
  const kval = kvalKontext(s);
  const poRozjizdkach = kval && kvalPoRozjizdkachFormat(formatSouteze(s)) && kval.skupiny.length > 0;
  const misto = poRozjizdkach ? mistoVKvalRozjizdce(s) : null;
  return ids.map((id) => {
    const p = kvalVysledek(s, id);
    const m = misto && p ? misto(id) : 99;
    return { jednotkaId: id, kval: p?.hodnoty.celkem ?? null, hloubka: p?.hodnoty.hloubka ?? null, mistoKval: m === 99 ? null : m };
  });
}

/**
 * Návrh při shodě o rozdělení do skupin: procenta z kvalifikace, hloubka z kvalifikace, místo v kvalifikační rozjížďce.
 * O postupu takhle nikdy nerozhoduje. Jen návrh, potvrzuje lektor.
 */
export function napovedaRozdeleni(s: Soutez, ids: string[]): Napoveda {
  const u = new Map(udajeNapovedy(s, ids).map((x) => [x.jednotkaId, x]));
  return rozdelPodle(ids, [
    { nazev: 'procenta z kvalifikace', jednotka: ' %', hodnota: (id) => u.get(id)!.kval },
    { nazev: 'hloubka z kvalifikace', jednotka: ' %', hodnota: (id) => u.get(id)!.hloubka },
    { nazev: 'místo v kvalifikační rozjížďce', jednotka: '.', hodnota: (id) => u.get(id)!.mistoKval, mensiLepsi: true },
  ]);
}

/**
 * Návrh při shodě o postup nebo umístění: jen výkon ze stejného pokusu, první parametr v pořadí hloubka, uvolnění,
 * frekvence, poloha rukou, který se liší. Parametr, který někomu chybí, zastaví návrh: mohl by rozhodnout právě on.
 */
export function napovedaVykonu(hodnoty: Record<string, Hodnoty | null>, ids: string[]): Napoveda & { chybi: Pole | null; parametr: Pole | null } {
  let chybi: Pole | null = null;
  let parametr: Pole | null = null;
  const kroky: { nazev: string; jednotka: string; hodnota: (id: string) => number | null }[] = [];
  for (const p of POLE) {
    if (ids.some((id) => (hodnoty[id]?.[p] ?? null) === null)) {
      chybi = p;
      break;
    }
    if (!parametr && new Set(ids.map((id) => hodnoty[id]![p])).size > 1) parametr = p;
    kroky.push({ nazev: KRATKY_NAZEV_POLE[p].toLowerCase(), jednotka: ' %', hodnota: (id) => hodnoty[id]![p] });
  }
  const n = rozdelPodle(ids, kroky);
  return { ...n, chybi: n.rozhodla ? null : chybi, parametr };
}
