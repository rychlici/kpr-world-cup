// Účastníci: načtení prezenční listiny a míchání do týmů.
// Jména se drží mimo soutěž (vlastní úložiště), takže se nedostanou do zálohy, exportu ani historie.

import { odhadPohlavi, pohlaviZTextu, type Pohlavi } from './pohlavi';
import { MAX_V_TYMU } from './tymy';

export type Kriterium = 'pobocka' | 'pozice';
export const KRITERIA: Kriterium[] = ['pobocka', 'pozice'];
export const NAZEV_KRITERIA: Record<Kriterium, string> = { pobocka: 'Pobočka', pozice: 'Pozice' };

/** Podle čeho se dělí do týmů, v pořadí přednosti. */
export type Vlastnost = 'pohlavi' | Kriterium;
export const VLASTNOSTI: Vlastnost[] = ['pohlavi', 'pobocka', 'pozice'];
export const NAZEV_VLASTNOSTI: Record<Vlastnost, string> = { pohlavi: 'Pohlaví', pobocka: 'Pobočka', pozice: 'Pozice' };
/** michat: rozprostřít do různých týmů, spolu: stejné do jednoho týmu, ne: nebrat v potaz. */
export type Zpusob = 'michat' | 'spolu' | 'ne';
export type Rozdelit = Record<Vlastnost, Zpusob>;
export const VYCHOZI_ROZDELENI: Rozdelit = { pohlavi: 'michat', pobocka: 'ne', pozice: 'ne' };

export interface Ucastnik {
  id: string;
  jmeno: string;
  pobocka: string;
  pozice: string;
  /** M, Z, nebo prázdné (neurčeno). Starší seznamy ho nemají, doplní se odhadem ze jména. */
  pohlavi?: Pohlavi;
  /** Pohlaví určil lektor nebo soubor, při změně jména se už neodhaduje. */
  pohlaviRucne?: boolean;
  pritomen: boolean;
  tym: number | null; // číslo týmu (Jednotka.cislo)
  /** Tým, ze kterého byl odškrtnutý. Po opětovném zaškrtnutí se do něj vrátí. */
  puvodniTym?: number | null;
}

export interface SeznamUcastniku {
  soutezId: string;
  ucastnici: Ucastnik[];
  /** Starší nastavení míchání, už se nepoužívá. */
  podle: Kriterium[];
  rozdelit?: Rozdelit;
  nesmiSpolu: [string, string][];
  rozdeleno: number | null;
  zmeneno: number;
}

export const nastaveniRozdeleni = (seznam: Pick<SeznamUcastniku, 'rozdelit'>): Rozdelit => ({ ...VYCHOZI_ROZDELENI, ...seznam.rozdelit });

/** Účastník s pohlavím: u starších seznamů se doplní odhadem ze jména. */
export const sPohlavim = (u: Ucastnik): Ucastnik => (u.pohlavi === undefined ? { ...u, pohlavi: odhadPohlavi(u.jmeno) } : u);

/** Jak dlouho po konci soutěže se jména ještě drží (vyhlášení, focení). */
export const SMAZAT_PO_KONCI_MS = 2 * 60 * 60 * 1000;
/** Seznam připravený dopředu, ze kterého nikdy nebyla soutěž, se smaže po této době. */
export const SMAZAT_NEPOUZITY_MS = 30 * 24 * 60 * 60 * 1000;
export { MAX_V_TYMU };

// ---------- čtení textu a tabulek ----------

/** Rozdělí vložený text na řádky a buňky. Tabulátor (z Excelu) nebo středník, u CSV i čárka. */
export function rozdelText(text: string, carka = false): string[][] {
  const radky = text.replace(/\r\n?/g, '\n').split('\n');
  const vzorek = radky.slice(0, 30).join('\n');
  const oddelovac = vzorek.includes('\t') ? '\t' : vzorek.includes(';') ? ';' : carka && vzorek.includes(',') ? ',' : null;
  return radky
    .map((r) => (oddelovac ? rozdelRadek(r, oddelovac) : [r]).map((b) => b.trim()))
    .filter((r) => r.some((b) => b !== ''));
}

/** Řádek CSV včetně uvozovek. */
function rozdelRadek(r: string, odd: string): string[] {
  const out: string[] = [];
  let bunka = '';
  let uvoz = false;
  for (let i = 0; i < r.length; i++) {
    const z = r[i];
    if (uvoz) {
      if (z === '"' && r[i + 1] === '"') {
        bunka += '"';
        i++;
      } else if (z === '"') uvoz = false;
      else bunka += z;
    } else if (z === '"' && bunka.trim() === '') {
      uvoz = true;
      bunka = '';
    } else if (z === odd) {
      out.push(bunka);
      bunka = '';
    } else bunka += z;
  }
  out.push(bunka);
  return out;
}

export type RoleSloupce = 'jmeno' | 'prijmeni' | 'pobocka' | 'pozice' | 'pohlavi' | 'tym' | 'nic';
export const NAZEV_ROLE: Record<RoleSloupce, string> = {
  jmeno: 'Jméno',
  prijmeni: 'Příjmení',
  pobocka: 'Pobočka',
  pozice: 'Pozice',
  pohlavi: 'Pohlaví',
  tym: 'Číslo týmu',
  nic: 'Nepoužít',
};

const bezDiakritiky = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

function roleZahlavi(bunka: string): RoleSloupce | null {
  const t = bezDiakritiky(bunka);
  if (!t) return null;
  if (/^(c\.?|cislo|por\.? ?c\.?|poradi|#|podpis|datum|e-?mail|telefon|tel\.?|os\.? ?c(islo)?\.?|osobni cislo|poznamka|poznamky)$/.test(t)) return 'nic';
  if (/^(nazev tymu|jmeno tymu|team name)$/.test(t)) return 'nic';
  if (/^(tym|team|druzstvo|cislo tymu|c\.? tymu|tym c\.?|team number)$/.test(t)) return 'tym';
  if (/^(pohlavi|pohlavie|gender|sex|m ?\/ ?z|muz ?\/ ?zena)$/.test(t)) return 'pohlavi';
  // Čeština i slovenština: jméno/meno, příjmení/priezvisko.
  if (/(jmeno|meno) a (prijmeni|priezvisko)|(prijmeni|priezvisko) a (jmeno|meno)|cele (jmeno|meno)|^ucastnik|^zamestnan|^name$|^full name/.test(t)) return 'jmeno';
  if (/prijmeni|priezvisk|surname|last name/.test(t)) return 'prijmeni';
  if (/^(krestni |krstne )?(jmeno|meno)$|first name|^jm\.?$/.test(t)) return 'jmeno';
  if (/pobock|stredisk|oddeleni|oddelenie|utvar|provoz|zavod|lokalit|divize|divizia|^firma|spolecnost|spolocnost|^misto$|^mesto$|pracoviste|pracovisko|branch|department|^krajina$|^zeme$|^stat$|^country$|^region$|^kraj$/.test(t)) return 'pobocka';
  if (/pozic|funkc|profes|zarazeni|zaradenie|^role$|position|job|pracovni misto|pracovne miesto/.test(t)) return 'pozice';
  return null;
}

/** Sloupec s odpověďmi ano/ne (třeba „Zúčastním sa“) není pobočka ani pozice. */
const ANO_NE = /^(ano|ne|nie|yes|no|x|✓|✔|1|0|true|false|pravda|nepravda)$/;
export function jeAnoNe(hodnoty: string[]): boolean {
  const h = hodnoty.map(bezDiakritiky).filter(Boolean);
  return h.length > 0 && h.every((x) => ANO_NE.test(x));
}

/** Sloupec jen s M/Ž, muž/žena. */
const jePohlavi = (hodnoty: string[]) => {
  const h = hodnoty.map((x) => x.trim()).filter(Boolean);
  return h.length > 0 && h.every((x) => pohlaviZTextu(x) !== null);
};

const jeCislo = (t: string) => /^\s*\d+[.)]?\s*$/.test(t);
const maPismeno = (t: string) => /\p{L}/u.test(t);

/** Odhad, který řádek je záhlaví a co je ve kterém sloupci. Lektor to může v náhledu změnit. */
export function navrhniSloupce(radky: string[][]): { zahlavi: number | null; role: RoleSloupce[] } {
  const sirka = Math.max(0, ...radky.map((r) => r.length));
  for (let i = 0; i < Math.min(radky.length, 8); i++) {
    const role = radky[i].map(roleZahlavi);
    if (role.some((r) => r === 'jmeno' || r === 'prijmeni')) {
      const plna: RoleSloupce[] = Array.from({ length: sirka }, (_, c) => role[c] ?? 'nic');
      // Sloupec „Tým“ s texty je pracovní tým, tedy pobočka. Číslo týmu je jen s čísly.
      plna.forEach((r, c) => {
        if (r !== 'tym') return;
        const hodnoty = radky.slice(i + 1).map((x) => (x[c] ?? '').trim()).filter(Boolean);
        if (!hodnoty.every((h) => /^\d{1,2}$/.test(h))) plna[c] = plna.includes('pobocka') ? 'nic' : 'pobocka';
      });
      // Jméno i příjmení ve stejném sloupci nejde, druhý výskyt stejné role se nepoužije.
      const videno = new Set<RoleSloupce>();
      return { zahlavi: i, role: plna.map((r) => (r !== 'nic' && videno.has(r) ? 'nic' : (videno.add(r), r))) };
    }
  }
  // Bez záhlaví: první textový sloupec je jméno, další dva pobočka a pozice.
  const textovy = (c: number) => radky.filter((r) => r[c] && maPismeno(r[c])).length >= radky.filter((r) => r[c]).length / 2 && radky.some((r) => r[c]);
  const role: RoleSloupce[] = Array.from({ length: sirka }, () => 'nic');
  const poradi: RoleSloupce[] = ['jmeno', 'pobocka', 'pozice'];
  for (let c = 0, k = 0; c < sirka && k < poradi.length; c++) {
    if (radky.every((r) => !r[c] || jeCislo(r[c]))) continue;
    if (!textovy(c)) continue;
    if (jePohlavi(radky.slice(1).map((r) => r[c] ?? ''))) {
      if (k > 0 && !role.includes('pohlavi')) role[c] = 'pohlavi';
      continue;
    }
    if (k > 0 && jeAnoNe(radky.slice(1).map((r) => r[c] ?? ''))) continue;
    role[c] = poradi[k++];
  }
  return { zahlavi: null, role };
}

export interface NovyUcastnik {
  jmeno: string;
  pobocka: string;
  pozice: string;
  /** Pohlaví ze sloupce v souboru. */
  pohlavi?: Pohlavi;
  /** Číslo týmu ze souboru s hotovým rozdělením, null když ho člověk nemá. */
  tym?: number | null;
}

const SLOVA_MIMO = /^(prezencni listina|podpis|celkem|jmeno|prijmeni|ucastnici|seznam)/;

/** Z řádků a rozdělení sloupců udělá seznam lidí. Prázdné řádky a zjevné nadpisy vynechá. */
export function ucastniciZRadku(radky: string[][], zahlavi: number | null, role: RoleSloupce[]): NovyUcastnik[] {
  const sl = (r: RoleSloupce) => role.indexOf(r);
  const [cj, cp, cb, cz, ct, cg] = [sl('jmeno'), sl('prijmeni'), sl('pobocka'), sl('pozice'), sl('tym'), sl('pohlavi')];
  const out: NovyUcastnik[] = [];
  radky.forEach((r, i) => {
    if (zahlavi !== null && i <= zahlavi) return;
    const jm = cj >= 0 ? (r[cj] ?? '').trim() : '';
    const pr = cp >= 0 ? (r[cp] ?? '').trim() : '';
    const jmeno = (pr && jm ? `${pr} ${jm}` : pr || jm).replace(/\s+/g, ' ').replace(/^\d+[.)]\s+/, '').trim();
    if (!jmeno || !maPismeno(jmeno) || jmeno.length > 80 || SLOVA_MIMO.test(bezDiakritiky(jmeno))) return;
    out.push({
      jmeno,
      pobocka: cb >= 0 ? (r[cb] ?? '').trim() : '',
      pozice: cz >= 0 ? (r[cz] ?? '').trim() : '',
      ...(cg >= 0 && pohlaviZTextu(r[cg] ?? '') ? { pohlavi: pohlaviZTextu(r[cg] ?? '')! } : {}),
      ...(ct >= 0 ? { tym: /^\d{1,2}$/.test((r[ct] ?? '').trim()) ? Number((r[ct] ?? '').trim()) : null } : {}),
    });
  });
  return out;
}

const klicJmena = (j: string) => bezDiakritiky(j).split(/\s+/).filter(Boolean).sort().join(' ');

/** Skupiny stejných jmen (i v jiném pořadí slov nebo bez diakritiky). */
export function duplicity(lidi: { id: string; jmeno: string }[]): string[][] {
  const m = new Map<string, string[]>();
  for (const u of lidi) {
    const k = klicJmena(u.jmeno);
    m.set(k, [...(m.get(k) ?? []), u.id]);
  }
  return [...m.values()].filter((g) => g.length > 1);
}

export const seradJmena = <T extends { jmeno: string }>(lidi: T[]): T[] =>
  [...lidi].sort((a, b) => a.jmeno.localeCompare(b.jmeno, 'cs', { sensitivity: 'base' }));

// ---------- míchání ----------

interface Clovek {
  id: string;
  pobocka: string;
  pozice: string;
  pohlavi?: Pohlavi;
}

function zamichej<T>(pole: T[], nahoda: () => number): T[] {
  const a = [...pole];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(nahoda() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Hodnota vlastnosti, prázdná znamená neznámou (nepočítá se). */
const hodnota = (c: Clovek, k: Vlastnost) => (k === 'pohlavi' ? c.pohlavi ?? '' : bezDiakritiky(c[k]));
/** Váha podle přednosti: pohlaví, pak pobočka, pak pozice. */
const VAHA: Record<Vlastnost, number> = { pohlavi: 30, pobocka: 10, pozice: 3 };
const POKUTA_DVOJICE = 1000;

type Pravidlo = { k: Vlastnost; z: Exclude<Zpusob, 'ne'>; w: number };

/** Nastavení míchání: nové (rozdelit) nebo starší seznam kritérií (podle) = promíchat. */
export type NastaveniMichani = Partial<Rozdelit> | Kriterium[];
function pravidla(n: NastaveniMichani): Pravidlo[] {
  const r: Partial<Rozdelit> = Array.isArray(n) ? Object.fromEntries(n.map((k) => [k, 'michat'])) : n;
  return VLASTNOSTI.filter((k) => r[k] && r[k] !== 'ne').map((k) => ({ k, z: r[k] as Exclude<Zpusob, 'ne'>, w: VAHA[k] }));
}

function pocty(clenove: Clovek[], k: Vlastnost): Map<string, number> {
  const m = new Map<string, number>();
  for (const c of clenove) {
    const v = hodnota(c, k);
    if (v) m.set(v, (m.get(v) ?? 0) + 1);
  }
  return m;
}

/** Cena jednoho týmu: u promíchání dvojice se stejnou hodnotou, u dohromady dvojice s různou, plus zakázané dvojice. */
function cenaTymu(clenove: Clovek[], pr: Pravidlo[], zakazane: Set<string>): number {
  let cena = 0;
  for (const { k, z, w } of pr) {
    let stejne = 0;
    let celkem = 0;
    for (const n of pocty(clenove, k).values()) {
      stejne += (n * (n - 1)) / 2;
      celkem += n;
    }
    cena += w * (z === 'michat' ? stejne : (celkem * (celkem - 1)) / 2 - stejne);
  }
  if (zakazane.size) {
    for (let i = 0; i < clenove.length; i++) {
      for (let j = i + 1; j < clenove.length; j++) if (zakazane.has(par(clenove[i].id, clenove[j].id))) cena += POKUTA_DVOJICE;
    }
  }
  return cena;
}

const par = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

export interface VolbyMichani {
  /** Nové nastavení; když chybí, platí podle (starší: seznam kritérií k promíchání). */
  rozdelit?: Partial<Rozdelit>;
  podle?: Kriterium[];
  nesmiSpolu: [string, string][];
  nahoda: () => number;
}

/** Výběr týmů, jejichž velikosti dají přesně (nebo co nejvíc) daný součet. */
function vyberTymy(volne: number[], velikosti: number[], cil: number): number[] {
  const z: (number[] | null)[] = Array.from({ length: cil + 1 }, () => null);
  z[0] = [];
  for (const t of volne) {
    for (let s = cil; s >= velikosti[t]; s--) if (!z[s] && z[s - velikosti[t]]) z[s] = [...z[s - velikosti[t]]!, t];
  }
  for (let s = cil; s >= 0; s--) if (z[s]) return z[s]!;
  return [];
}

/**
 * Rozdělí lidi do týmů daných velikostí. Nejdřív počáteční rozdání (u Dohromady skupiny do celých týmů,
 * jinak dokola jako karty), pak výměnami dvojic sníží cenu podle zvolených pravidel.
 * Vrací pro každý tým seznam id.
 */
export function rozdelDoTymu(lidi: Clovek[], velikosti: number[], v: VolbyMichani): string[][] {
  const celkem = velikosti.reduce((a, b) => a + b, 0);
  if (celkem !== lidi.length) throw new Error(`Velikosti týmů (${celkem}) nesedí s počtem lidí (${lidi.length}).`);
  const T = velikosti.length;
  const pr = pravidla(v.rozdelit ?? v.podle ?? []);
  const zakazane = new Set(v.nesmiSpolu.map(([a, b]) => par(a, b)));
  const tymy: Clovek[][] = velikosti.map(() => []);

  // 1. Pořadí: skupiny podle pravidel (největší první), uvnitř náhodně.
  let poradi = zamichej(lidi, v.nahoda);
  if (pr.length) {
    const klic = (c: Clovek) => pr.map((p) => hodnota(c, p.k)).join('|');
    const prvni = (c: Clovek) => hodnota(c, pr[0].k);
    const velikostSkupiny = new Map<string, number>();
    for (const c of poradi) velikostSkupiny.set(prvni(c), (velikostSkupiny.get(prvni(c)) ?? 0) + 1);
    const nahodnyRad = new Map<string, number>();
    for (const c of poradi) if (!nahodnyRad.has(klic(c))) nahodnyRad.set(klic(c), v.nahoda());
    poradi = [...poradi].sort(
      (a, b) =>
        Number(!prvni(a)) - Number(!prvni(b)) ||
        velikostSkupiny.get(prvni(b))! - velikostSkupiny.get(prvni(a))! ||
        prvni(a).localeCompare(prvni(b)) ||
        nahodnyRad.get(klic(a))! - nahodnyRad.get(klic(b))!,
    );
  }

  // 2. Rozdání. U Dohromady na prvním místě: každá skupina do týmů, které přesně zaplní.
  let zbyvaji = poradi;
  if (pr[0]?.z === 'spolu') {
    let volne = zamichej(
      velikosti.map((_, i) => i),
      v.nahoda,
    );
    const skupiny = new Map<string, Clovek[]>();
    for (const c of poradi) if (hodnota(c, pr[0].k)) skupiny.set(hodnota(c, pr[0].k), [...(skupiny.get(hodnota(c, pr[0].k)) ?? []), c]);
    zbyvaji = poradi.filter((c) => !hodnota(c, pr[0].k));
    const navic: Clovek[] = [];
    for (const g of [...skupiny.values()].sort((a, b) => b.length - a.length)) {
      const vybrane = vyberTymy(volne, velikosti, g.length);
      volne = volne.filter((t) => !vybrane.includes(t));
      // Dokola po vybraných týmech, ať se uvnitř skupiny rozprostře i další pravidlo.
      let i = 0;
      for (const c of g) {
        const kam = vybrane.map((_, x) => vybrane[(i + x) % vybrane.length]).find((t) => tymy[t].length < velikosti[t]);
        if (kam === undefined) navic.push(c);
        else {
          tymy[kam].push(c);
          i = (vybrane.indexOf(kam) + 1) % Math.max(1, vybrane.length);
        }
      }
    }
    zbyvaji = [...navic, ...zbyvaji];
  }
  const kolem = zamichej(
    velikosti.map((_, i) => i),
    v.nahoda,
  );
  let t = 0;
  for (const c of zbyvaji) {
    while (tymy[kolem[t % T]].length >= velikosti[kolem[t % T]]) t++;
    tymy[kolem[t % T]].push(c);
    t++;
  }

  // 3. Vylepšení výměnami dvojic.
  if (pr.length || zakazane.size) {
    const ceny = tymy.map((x) => cenaTymu(x, pr, zakazane));
    const kroku = Math.min(60000, 400 * lidi.length);
    let bezZlepseni = 0;
    for (let i = 0; i < kroku && bezZlepseni < 6000; i++) {
      const a = Math.floor(v.nahoda() * T);
      let b = Math.floor(v.nahoda() * (T - 1));
      if (b >= a) b++;
      if (b >= T || !tymy[a].length || !tymy[b].length) continue;
      const ia = Math.floor(v.nahoda() * tymy[a].length);
      const ib = Math.floor(v.nahoda() * tymy[b].length);
      const ta = [...tymy[a]];
      const tb = [...tymy[b]];
      [ta[ia], tb[ib]] = [tb[ib], ta[ia]];
      const ca = cenaTymu(ta, pr, zakazane);
      const cb = cenaTymu(tb, pr, zakazane);
      const rozdil = ca + cb - ceny[a] - ceny[b];
      if (rozdil <= 0) {
        tymy[a] = ta;
        tymy[b] = tb;
        ceny[a] = ca;
        ceny[b] = cb;
      }
      bezZlepseni = rozdil < 0 ? 0 : bezZlepseni + 1;
    }
  }
  return tymy.map((x) => x.map((c) => c.id));
}

export interface StatistikaKriteria {
  kriterium: Vlastnost;
  zpusob: Exclude<Zpusob, 'ne'>;
  nejvic: number; // nejvíc lidí se stejnou hodnotou v jednom týmu
  nejmene: number; // lepší rozdělení neexistuje
  hodnot: number;
  smisene: number; // týmy s víc různými hodnotami (u Dohromady)
  neurceno: number; // lidé bez hodnoty
  /** Jen pohlaví: kolik žen a mužů je v týmu (nejméně, nejvíc). */
  zeny?: [number, number];
  muzi?: [number, number];
}

/** Kontrola rozdělení pro lektora: jak dobře rozdělení splnilo zvolená pravidla. */
export function statistikaRozdeleni(lidi: Clovek[], tymy: string[][], podle: NastaveniMichani): StatistikaKriteria[] {
  const podleId = new Map(lidi.map((c) => [c.id, c]));
  const plne = tymy.filter((x) => x.length);
  const T = plne.length || 1;
  return pravidla(podle).map(({ k, z }) => {
    const celkem = pocty(lidi, k);
    const vTymech = plne.map((t) => pocty(t.map((id) => podleId.get(id)!).filter(Boolean), k));
    const nejvic = Math.max(0, ...vTymech.flatMap((p) => [...p.values()]));
    const nejmene = Math.max(0, ...[...celkem.values()].map((n) => Math.ceil(n / T)));
    const smisene = vTymech.filter((p) => p.size > 1).length;
    const neurceno = lidi.filter((c) => !hodnota(c, k)).length;
    const rozsah = (h: string): [number, number] => {
      const n = vTymech.map((p) => p.get(h) ?? 0);
      return [Math.min(...n), Math.max(...n)];
    };
    return { kriterium: k, zpusob: z, nejvic, nejmene, hodnot: celkem.size, smisene, neurceno, ...(k === 'pohlavi' ? { zeny: rozsah('Z'), muzi: rozsah('M') } : {}) };
  });
}

/**
 * Kam přidat opozdilce: nejmenší tým podle pravidel (u promíchání nejméně stejných, u dohromady nejvíc stejných).
 * Do týmu s někým, s kým nesmí být spolu, nejde. Když jiný volný tým není, vrátí null a zařadí ho lektor.
 */
export function kamOpozdilce(clovek: Clovek, tymy: { cislo: number; clenove: Clovek[] }[], podle: NastaveniMichani, nahoda: () => number, nesmiSpolu: [string, string][] = []): number | null {
  const volne = tymy.filter((t) => t.clenove.length < MAX_V_TYMU && !zakazanySoused(clovek.id, t.clenove, nesmiSpolu));
  if (!volne.length) return null;
  const pr = pravidla(podle);
  const skore = (t: { clenove: Clovek[] }) => {
    let s = t.clenove.length * 1000;
    for (const { k, z, w } of pr) {
      const v = hodnota(clovek, k);
      if (!v) continue;
      if (z === 'michat') s += w * t.clenove.filter((c) => hodnota(c, k) === v).length;
      else s += w * 1000 * t.clenove.filter((c) => hodnota(c, k) && hodnota(c, k) !== v).length;
    }
    return s;
  };
  const nejlepsi = Math.min(...volne.map(skore));
  const kandidati = volne.filter((t) => skore(t) === nejlepsi);
  return kandidati[Math.floor(nahoda() * kandidati.length)].cislo;
}

const zakazanySoused = (id: string, clenove: Clovek[], nesmiSpolu: [string, string][]) =>
  nesmiSpolu.some(([a, b]) => (a === id && clenove.some((c) => c.id === b)) || (b === id && clenove.some((c) => c.id === a)));

/** Zaškrtnutý člověk jde zpátky do svého týmu. Když je plný, zmizel nebo v něm je někdo, s kým být nesmí, jde tam, kam opozdilec. */
export function kamVracejiciho(clovek: Clovek & { puvodniTym?: number | null }, tymy: { cislo: number; clenove: Clovek[] }[], podle: NastaveniMichani, nahoda: () => number, nesmiSpolu: [string, string][] = []): number | null {
  const svuj = tymy.find((t) => t.cislo === clovek.puvodniTym);
  if (svuj && svuj.clenove.length < MAX_V_TYMU && !zakazanySoused(clovek.id, svuj.clenove, nesmiSpolu)) return svuj.cislo;
  return kamOpozdilce(clovek, tymy, podle, nahoda, nesmiSpolu);
}

/** Proč opozdilec nemá tým: buď je všude plno, nebo v každém volném týmu je někdo, s kým být nesmí. */
export function procBezTymu(jmeno: string, tymy: { clenove: Clovek[] }[]): string {
  return tymy.every((t) => t.clenove.length >= MAX_V_TYMU)
    ? `${jmeno}: všechny týmy jsou plné`
    : `${jmeno}: v každém volném týmu je někdo, s kým nesmí být spolu, zařaďte ho ručně`;
}

export interface Presun {
  id: string;
  z: number | null; // původní tým (null = bez týmu, třeba opozdilec)
  do: number;
}

/**
 * DOROVNAT TÝMY: po odhlášení nebo přidání lidí přesune co nejméně lidí tak, aby se velikosti týmů
 * lišily nejvýš o 1 a co nejlépe seděla pravidla (pohlaví, pobočka, pozice, kdo nesmí spolu).
 * Týmy, které jsou v pořádku, zůstanou beze změny. Nic neukládá, vrací jen návrh přesunů.
 */
export function dorovnejTymy(pritomni: (Clovek & { tym: number | null })[], cislaTymu: number[], v: VolbyMichani): Presun[] {
  const T = cislaTymu.length;
  if (T === 0) return [];
  if (pritomni.length < T) throw new Error(`Přítomných je ${pritomni.length}, týmů ${T}. Do každého týmu musí jít aspoň jeden člověk.`);
  const pr = pravidla(v.rozdelit ?? v.podle ?? []);
  const zakazane = new Set(v.nesmiSpolu.map(([a, b]) => par(a, b)));
  const cena = (clenove: Clovek[]) => cenaTymu(clenove, pr, zakazane);
  const tymy = new Map<number, Clovek[]>(cislaTymu.map((c) => [c, []]));
  const puvodni = new Map<string, number | null>();
  const volni: Clovek[] = [];
  for (const u of pritomni) {
    puvodni.set(u.id, u.tym);
    if (u.tym !== null && tymy.has(u.tym)) tymy.get(u.tym)!.push(u);
    else volni.push(u);
  }
  // Cílové velikosti: větší cíl dostanou týmy, které jsou už teď větší (méně přesunů).
  const cile = rovnomerneVelikosti(pritomni.length, T).sort((a, b) => b - a);
  const podleVelikosti = [...cislaTymu].sort((a, b) => tymy.get(b)!.length - tymy.get(a)!.length || a - b);
  const cil = new Map(podleVelikosti.map((c, i) => [c, cile[i]]));
  const chybi = (c: number) => cil.get(c)! - tymy.get(c)!.length;

  // Po jednom: kdo bez týmu nebo z přeplněného týmu, kam s nejmenší změnou ceny.
  for (let krok = 0; krok < pritomni.length * 2; krok++) {
    const kam = cislaTymu.filter((c) => chybi(c) > 0);
    if (kam.length === 0) break;
    let nej: { c: Clovek; z: number | null; do: number; delta: number } | null = null;
    const kandidati: { c: Clovek; z: number | null; odebrani: number }[] = volni.length
      ? volni.map((c) => ({ c, z: null, odebrani: 0 }))
      : cislaTymu
          .filter((z) => chybi(z) < 0)
          .flatMap((z) => {
            const g = tymy.get(z)!;
            const pred = cena(g);
            return g.map((c) => ({ c, z, odebrani: cena(g.filter((x) => x !== c)) - pred }));
          });
    for (const k of kandidati) {
      for (const d of kam) {
        const g = tymy.get(d)!;
        const delta = k.odebrani + cena([...g, k.c]) - cena(g);
        if (!nej || delta < nej.delta || (delta === nej.delta && v.nahoda() < 0.5)) nej = { c: k.c, z: k.z, do: d, delta };
      }
    }
    if (!nej) break;
    if (nej.z === null) volni.splice(volni.indexOf(nej.c), 1);
    else tymy.set(nej.z, tymy.get(nej.z)!.filter((x) => x !== nej!.c));
    tymy.get(nej.do)!.push(nej.c);
  }

  // Vylepšení jen výměnou mezi přesunutými lidmi: nikoho dalšího to nezasáhne.
  const presunuti = () => pritomni.filter((u) => {
    const t = [...tymy.entries()].find(([, g]) => g.some((x) => x.id === u.id))?.[0] ?? null;
    return t !== puvodni.get(u.id);
  });
  const tymCloveka = (id: string) => [...tymy.entries()].find(([, g]) => g.some((x) => x.id === id))![0];
  for (let kolo = 0; kolo < 5; kolo++) {
    let zlepseno = false;
    const m = presunuti();
    for (let i = 0; i < m.length; i++) {
      for (let j = i + 1; j < m.length; j++) {
        const a = tymCloveka(m[i].id);
        const b = tymCloveka(m[j].id);
        if (a === b) continue;
        const ga = tymy.get(a)!;
        const gb = tymy.get(b)!;
        const ca = ga.find((x) => x.id === m[i].id)!;
        const cb = gb.find((x) => x.id === m[j].id)!;
        const na = [...ga.filter((x) => x !== ca), cb];
        const nb = [...gb.filter((x) => x !== cb), ca];
        if (cena(na) + cena(nb) < cena(ga) + cena(gb)) {
          tymy.set(a, na);
          tymy.set(b, nb);
          zlepseno = true;
        }
      }
    }
    if (!zlepseno) break;
  }

  const out: Presun[] = [];
  for (const [c, g] of tymy) for (const x of g) if (puvodni.get(x.id) !== c) out.push({ id: x.id, z: puvodni.get(x.id) ?? null, do: c });
  return out;
}

/** Počty členů podle čísla týmu z rozdělení (jen přítomní). */
export function poctyVTymech(ucastnici: Ucastnik[]): Map<number, number> {
  const m = new Map<number, number>();
  for (const u of ucastnici) if (u.pritomen && u.tym !== null) m.set(u.tym, (m.get(u.tym) ?? 0) + 1);
  return m;
}

/** Kontrola rozdělení načteného ze souboru: týmy 1 až N po sobě, nejvýš 6 lidí v týmu. */
export function kontrolaRozdeleniZeSouboru(lidi: { tym?: number | null }[]): { tymu: number; pocty: number[]; bezTymu: number; chyba: string | null } {
  const sTymem = lidi.filter((u) => typeof u.tym === 'number' && u.tym > 0) as { tym: number }[];
  const bezTymu = lidi.length - sTymem.length;
  const tymu = Math.max(0, ...sTymem.map((u) => u.tym));
  const pocty = Array.from({ length: tymu }, (_, i) => sTymem.filter((u) => u.tym === i + 1).length);
  let chyba: string | null = null;
  const prazdne = pocty.map((n, i) => (n === 0 ? i + 1 : 0)).filter(Boolean);
  const plne = pocty.map((n, i) => (n > MAX_V_TYMU ? i + 1 : 0)).filter(Boolean);
  if (tymu < 2) chyba = 'V souboru jsou méně než 2 týmy.';
  else if (prazdne.length) chyba = `V souboru chybí ${prazdne.length > 1 ? 'týmy' : 'tým'} ${prazdne.join(', ')}. Čísla týmů musí jít po sobě od 1.`;
  else if (plne.length) chyba = `${plne.length > 1 ? 'Týmy' : 'Tým'} ${plne.join(', ')} ${plne.length > 1 ? 'mají' : 'má'} víc než ${MAX_V_TYMU} lidí.`;
  return { tymu, pocty, bezTymu, chyba };
}

/** Velikosti týmů co nejrovnoměrněji (plán chce rozdíl nejvýš 1, skutečné počty se pak nastaví zvlášť). */
export function rovnomerneVelikosti(lidi: number, tymu: number): number[] {
  return Array.from({ length: tymu }, (_, i) => Math.floor(lidi / tymu) + (i < lidi % tymu ? 1 : 0));
}

/** Tabulka rozdělení pro Excel: po týmech a podle abecedy. Nepřítomní v ní nejsou. */
export function tabulkyRozdeleni(jednotky: { cislo: number; nazev: string }[], ucastnici: Ucastnik[]): { poTymech: (string | number | null)[][]; podleAbecedy: (string | number | null)[][] } {
  const pritomni = ucastnici.filter((u) => u.pritomen);
  const vlastni = (n: string, c: number) => (new RegExp(`^(tým|soutěžící)\\s+${c}$`, 'i').test(n.trim()) ? '' : n);
  const nazev = new Map(jednotky.map((j) => [j.cislo, vlastni(j.nazev, j.cislo)]));
  const poTymech: (string | number | null)[][] = [['Tým', 'Název týmu', 'Jméno', 'Pobočka', 'Pozice']];
  for (const j of [...jednotky].sort((a, b) => a.cislo - b.cislo)) {
    for (const u of seradJmena(pritomni.filter((x) => x.tym === j.cislo))) poTymech.push([j.cislo, nazev.get(j.cislo) ?? '', u.jmeno, u.pobocka, u.pozice]);
  }
  for (const u of seradJmena(pritomni.filter((x) => x.tym === null || !nazev.has(x.tym)))) poTymech.push([null, '', u.jmeno, u.pobocka, u.pozice]);
  const podleAbecedy: (string | number | null)[][] = [['Jméno', 'Tým']];
  for (const u of seradJmena(pritomni)) podleAbecedy.push([u.jmeno, u.tym !== null && nazev.has(u.tym) ? u.tym : null]);
  return { poTymech, podleAbecedy };
}
