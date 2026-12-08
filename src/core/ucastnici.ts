// Účastníci: načtení prezenční listiny a míchání do týmů.
// Jména se drží mimo soutěž (vlastní úložiště), takže se nedostanou do zálohy, exportu ani historie.

export type Kriterium = 'pobocka' | 'pozice';
export const KRITERIA: Kriterium[] = ['pobocka', 'pozice'];
export const NAZEV_KRITERIA: Record<Kriterium, string> = { pobocka: 'Pobočka', pozice: 'Pozice' };

export interface Ucastnik {
  id: string;
  jmeno: string;
  pobocka: string;
  pozice: string;
  pritomen: boolean;
  tym: number | null; // číslo týmu (Jednotka.cislo)
}

export interface SeznamUcastniku {
  soutezId: string;
  ucastnici: Ucastnik[];
  podle: Kriterium[];
  nesmiSpolu: [string, string][];
  rozdeleno: number | null;
  zmeneno: number;
}

/** Jak dlouho po konci soutěže se jména ještě drží (vyhlášení, focení). */
export const SMAZAT_PO_KONCI_MS = 2 * 60 * 60 * 1000;
/** Seznam připravený dopředu, ze kterého nikdy nebyla soutěž, se smaže po této době. */
export const SMAZAT_NEPOUZITY_MS = 30 * 24 * 60 * 60 * 1000;
export const MAX_V_TYMU = 6;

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

export type RoleSloupce = 'jmeno' | 'prijmeni' | 'pobocka' | 'pozice' | 'nic';
export const NAZEV_ROLE: Record<RoleSloupce, string> = {
  jmeno: 'Jméno',
  prijmeni: 'Příjmení',
  pobocka: 'Pobočka',
  pozice: 'Pozice',
  nic: 'Nepoužít',
};

const bezDiakritiky = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

function roleZahlavi(bunka: string): RoleSloupce | null {
  const t = bezDiakritiky(bunka);
  if (!t) return null;
  if (/^(c\.?|cislo|por\.? ?c\.?|poradi|#|podpis|datum|e-?mail|telefon|tel\.?|os\.? ?c(islo)?\.?|osobni cislo|poznamka|poznamky)$/.test(t)) return 'nic';
  // Čeština i slovenština: jméno/meno, příjmení/priezvisko.
  if (/(jmeno|meno) a (prijmeni|priezvisko)|(prijmeni|priezvisko) a (jmeno|meno)|cele (jmeno|meno)|^ucastnik|^zamestnan|^name$|^full name/.test(t)) return 'jmeno';
  if (/prijmeni|priezvisk|surname|last name/.test(t)) return 'prijmeni';
  if (/^(krestni |krstne )?(jmeno|meno)$|first name|^jm\.?$/.test(t)) return 'jmeno';
  if (/pobock|stredisk|oddeleni|oddelenie|utvar|provoz|zavod|lokalit|divize|divizia|^firma|spolecnost|spolocnost|^misto$|^mesto$|pracoviste|pracovisko|branch|department|^tym$|^krajina$|^zeme$|^stat$|^country$|^region$|^kraj$/.test(t)) return 'pobocka';
  if (/pozic|funkc|profes|zarazeni|zaradenie|^role$|position|job|pracovni misto|pracovne miesto/.test(t)) return 'pozice';
  return null;
}

/** Sloupec s odpověďmi ano/ne (třeba „Zúčastním sa“) není pobočka ani pozice. */
const ANO_NE = /^(ano|ne|nie|yes|no|x|✓|✔|1|0|true|false|pravda|nepravda)$/;
export function jeAnoNe(hodnoty: string[]): boolean {
  const h = hodnoty.map(bezDiakritiky).filter(Boolean);
  return h.length > 0 && h.every((x) => ANO_NE.test(x));
}

const jeCislo = (t: string) => /^\s*\d+[.)]?\s*$/.test(t);
const maPismeno = (t: string) => /\p{L}/u.test(t);

/** Odhad, který řádek je záhlaví a co je ve kterém sloupci. Lektor to může v náhledu změnit. */
export function navrhniSloupce(radky: string[][]): { zahlavi: number | null; role: RoleSloupce[] } {
  const sirka = Math.max(0, ...radky.map((r) => r.length));
  for (let i = 0; i < Math.min(radky.length, 8); i++) {
    const role = radky[i].map(roleZahlavi);
    if (role.some((r) => r === 'jmeno' || r === 'prijmeni')) {
      const plna: RoleSloupce[] = Array.from({ length: sirka }, (_, c) => role[c] ?? 'nic');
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
    if (k > 0 && jeAnoNe(radky.slice(1).map((r) => r[c] ?? ''))) continue;
    role[c] = poradi[k++];
  }
  return { zahlavi: null, role };
}

export interface NovyUcastnik {
  jmeno: string;
  pobocka: string;
  pozice: string;
}

const SLOVA_MIMO = /^(prezencni listina|podpis|celkem|jmeno|prijmeni|ucastnici|seznam)/;

/** Z řádků a rozdělení sloupců udělá seznam lidí. Prázdné řádky a zjevné nadpisy vynechá. */
export function ucastniciZRadku(radky: string[][], zahlavi: number | null, role: RoleSloupce[]): NovyUcastnik[] {
  const sl = (r: RoleSloupce) => role.indexOf(r);
  const [cj, cp, cb, cz] = [sl('jmeno'), sl('prijmeni'), sl('pobocka'), sl('pozice')];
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
}

function zamichej<T>(pole: T[], nahoda: () => number): T[] {
  const a = [...pole];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(nahoda() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const hodnota = (c: Clovek, k: Kriterium) => bezDiakritiky(c[k]);
/** Váha kritéria: první zvolené je nejdůležitější. */
const vahy = (podle: Kriterium[]) => podle.map((k, i) => ({ k, w: i === 0 ? 10 : 3 }));
const POKUTA_DVOJICE = 1000;

/** Cena jednoho týmu: počet dvojic se stejnou pobočkou nebo pozicí a zakázané dvojice. */
function cenaTymu(clenove: Clovek[], podle: { k: Kriterium; w: number }[], zakazane: Set<string>): number {
  let cena = 0;
  for (const { k, w } of podle) {
    const pocty = new Map<string, number>();
    for (const c of clenove) {
      const v = hodnota(c, k);
      if (v) pocty.set(v, (pocty.get(v) ?? 0) + 1);
    }
    for (const n of pocty.values()) cena += (w * n * (n - 1)) / 2;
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
  podle: Kriterium[];
  nesmiSpolu: [string, string][];
  nahoda: () => number;
}

/**
 * Rozdělí lidi do týmů daných velikostí. Nejdřív rozdá lidi seřazené podle pobočky a pozice dokola
 * jako karty, pak výměnami dvojic sníží počet lidí ze stejné pobočky a pozice v jednom týmu.
 * Vrací pro každý tým seznam id.
 */
export function rozdelDoTymu(lidi: Clovek[], velikosti: number[], v: VolbyMichani): string[][] {
  const celkem = velikosti.reduce((a, b) => a + b, 0);
  if (celkem !== lidi.length) throw new Error(`Velikosti týmů (${celkem}) nesedí s počtem lidí (${lidi.length}).`);
  const T = velikosti.length;
  const w = vahy(v.podle);
  const zakazane = new Set(v.nesmiSpolu.map(([a, b]) => par(a, b)));

  // 1. Pořadí: skupiny podle kritérií (největší první), uvnitř náhodně.
  let poradi = zamichej(lidi, v.nahoda);
  if (v.podle.length) {
    const klic = (c: Clovek) => v.podle.map((k) => hodnota(c, k)).join('|');
    const prvni = (c: Clovek) => hodnota(c, v.podle[0]);
    const velikostSkupiny = new Map<string, number>();
    for (const c of poradi) velikostSkupiny.set(prvni(c), (velikostSkupiny.get(prvni(c)) ?? 0) + 1);
    const nahodnyRad = new Map<string, number>();
    for (const c of poradi) if (!nahodnyRad.has(klic(c))) nahodnyRad.set(klic(c), v.nahoda());
    poradi = [...poradi].sort(
      (a, b) =>
        velikostSkupiny.get(prvni(b))! - velikostSkupiny.get(prvni(a))! ||
        prvni(a).localeCompare(prvni(b)) ||
        nahodnyRad.get(klic(a))! - nahodnyRad.get(klic(b))!,
    );
  }

  // 2. Rozdání dokola, týmy v náhodném pořadí, plný tým se přeskočí.
  const tymy: Clovek[][] = velikosti.map(() => []);
  const kolem = zamichej(
    velikosti.map((_, i) => i),
    v.nahoda,
  );
  let t = 0;
  for (const c of poradi) {
    while (tymy[kolem[t % T]].length >= velikosti[kolem[t % T]]) t++;
    tymy[kolem[t % T]].push(c);
    t++;
  }

  // 3. Vylepšení výměnami dvojic.
  if (w.length || zakazane.size) {
    const ceny = tymy.map((x) => cenaTymu(x, w, zakazane));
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
      const ca = cenaTymu(ta, w, zakazane);
      const cb = cenaTymu(tb, w, zakazane);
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
  kriterium: Kriterium;
  nejvic: number; // nejvíc lidí se stejnou hodnotou v jednom týmu
  nejmene: number; // lepší rozdělení neexistuje
  hodnot: number;
}

/** Kontrola rozdělení pro lektora: kolik nejvíc lidí ze stejné pobočky je v jednom týmu a jestli to jde lépe. */
export function statistikaRozdeleni(lidi: Clovek[], tymy: string[][], podle: Kriterium[]): StatistikaKriteria[] {
  const podleId = new Map(lidi.map((c) => [c.id, c]));
  const T = tymy.filter((x) => x.length).length || 1;
  return podle.map((k) => {
    const celkem = new Map<string, number>();
    for (const c of lidi) {
      const v = hodnota(c, k);
      if (v) celkem.set(v, (celkem.get(v) ?? 0) + 1);
    }
    let nejvic = 0;
    for (const t of tymy) {
      const p = new Map<string, number>();
      for (const id of t) {
        const c = podleId.get(id);
        const v = c ? hodnota(c, k) : '';
        if (v) p.set(v, (p.get(v) ?? 0) + 1);
      }
      nejvic = Math.max(nejvic, ...p.values(), 0);
    }
    const nejmene = Math.max(0, ...[...celkem.values()].map((n) => Math.ceil(n / T)));
    return { kriterium: k, nejvic, nejmene, hodnot: celkem.size };
  });
}

/** Kam přidat opozdilce: nejmenší tým, kde je nejméně lidí z jeho pobočky a pozice. */
export function kamOpozdilce(clovek: Clovek, tymy: { cislo: number; clenove: Clovek[] }[], podle: Kriterium[], nahoda: () => number): number | null {
  const volne = tymy.filter((t) => t.clenove.length < MAX_V_TYMU);
  if (!volne.length) return null;
  const skore = (t: { clenove: Clovek[] }) => {
    let s = t.clenove.length * 1000;
    for (const { k, w } of vahy(podle)) {
      const v = hodnota(clovek, k);
      if (v) s += w * t.clenove.filter((c) => hodnota(c, k) === v).length;
    }
    return s;
  };
  const nejlepsi = Math.min(...volne.map(skore));
  const kandidati = volne.filter((t) => skore(t) === nejlepsi);
  return kandidati[Math.floor(nahoda() * kandidati.length)].cislo;
}

/** Počty členů podle čísla týmu z rozdělení (jen přítomní). */
export function poctyVTymech(ucastnici: Ucastnik[]): Map<number, number> {
  const m = new Map<number, number>();
  for (const u of ucastnici) if (u.pritomen && u.tym !== null) m.set(u.tym, (m.get(u.tym) ?? 0) + 1);
  return m;
}
