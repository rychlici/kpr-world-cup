// Příkazy: každá změna soutěže jde přes jednu funkci, která zkontroluje pravidla,
// vrátí novou soutěž a záznamy do historie. Nic se nemaže automaticky.
import { stavRozjizdky } from './casovac';
import { NAZEV_POLE, ROZSAH, vychoziNastaveni } from './konstanty';
import { naplanuj, rucneDelky, vychoziVolby, type VstupPlanu } from './planovac';
import {
  aktivniKola,
  chybejiciVysledky,
  coBlokujeUzavreni,
  had,
  koloDruhu,
  konecnePoradi,
  losSedi,
  najdiRozhodnuti,
  pokusProShodu,
  nazevSkupiny,
  poradiProSemiHadem,
  rozhodujeUmisteni,
  vysledekVKole,
  rozjizdkyKola,
  slozeniKola,
  type OtevrenaShoda,
} from './poradi';
import type {
  Hodnoty, Kolo, KontextShody, KrokShody, Los, Nastaveni, Pokus, Pole, Rezim, RezimObrazovky, Rozjizdka, Shoda, Soutez, VolbyPlanu, ZaznamHistorie,
} from './types';
import { POLE } from './types';
import { NAZEV_REZIMU_OBRAZOVKY } from './zobrazeni';
import { oznaceni, oznaceniId } from './jmena';
import { MAX_V_TYMU } from './tymy';

export class ChybaPrikazu extends Error {}
/** Akce potřebuje výslovné potvrzení lektora (například přepsání výsledku). */
export class PotrebujePotvrzeni extends Error {}

export interface Ctx {
  kdo: string;
  ted: number;
  nahoda?: () => number;
}

export type ZapisHistorie = Pick<ZaznamHistorie, 'akce' | 'objekt' | 'puvodni' | 'nova'>;

export interface Vysledek {
  s: Soutez;
  historie: ZapisHistorie[];
  zmena: boolean;
}

export const noveId = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

function nahodneCislo(): number {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const a = new Uint32Array(1);
    crypto.getRandomValues(a);
    return a[0] / 2 ** 32;
  }
  return Math.random();
}

const beze = (s: Soutez): Vysledek => ({ s, historie: [], zmena: false });

function zmen(s: Soutez, ctx: Ctx, fn: (k: Soutez, h: ZapisHistorie[]) => void): Vysledek {
  const k = structuredClone(s) as Soutez;
  const h: ZapisHistorie[] = [];
  fn(k, h);
  k.rev = s.rev + 1;
  k.zmeneno = ctx.ted;
  return { s: k, historie: h, zmena: true };
}

const jmeno = (s: Soutez, id: string) => oznaceniId(s, id);

function najdi<T extends { id: string }>(pole: T[], id: string, co: string): T {
  const x = pole.find((p) => p.id === id);
  if (!x) throw new ChybaPrikazu(`${co} nenalezeno.`);
  return x;
}

// ---------- založení a plán ----------

export interface VstupZalozeni {
  nazev: string;
  lidi: number;
  rezim: Rezim;
  cas: number;
  lektori: [string, string];
  casStartu: string | null;
  nastaveni?: Nastaveni;
  zkusebni?: boolean;
}

export function zalozSoutez(v: VstupZalozeni, ted: number): Soutez {
  return {
    id: noveId(),
    verze: 1,
    rev: 1,
    nazev: v.nazev.trim(),
    vytvoreno: ted,
    zmeneno: ted,
    rezim: v.rezim,
    zkusebni: !!v.zkusebni,
    lektori: [v.lektori[0].trim() || 'Lektor 1', v.lektori[1].trim() || 'Lektor 2'],
    aktivniLektor: 1,
    casStartu: v.casStartu,
    lidi: v.lidi,
    cas: v.cas,
    nastaveni: v.nastaveni ? structuredClone(v.nastaveni) : vychoziNastaveni(),
    jednotky: [],
    plan: null,
    kola: [],
    rozjizdky: [],
    pokusy: [],
    shody: [],
    losy: [],
    obrazovka: { rezim: 'auto', odhaleno: 0, losOd: null },
    kontrolaFigurin: null,
    zahajeno: null,
    ukonceno: null,
    historieSeq: 0,
  };
}

export function vstupPlanu(s: Soutez, volby: VolbyPlanu): VstupPlanu {
  const n = s.nastaveni;
  return {
    lidi: s.lidi, rezim: s.rezim, cas: s.cas, uvod: n.uvod, vyhlaseni: n.vyhlaseni, prechod: n.prechod,
    rezervaProcent: n.rezervaProcent, delkyTrenink: n.delkyTrenink, delkyHra: n.delkyHra, volby,
  };
}

const planPotvrzen = (s: Soutez) => !!s.plan?.potvrzeno;

export interface ZmenaZalozeni {
  nazev?: string;
  lidi?: number;
  rezim?: Rezim;
  cas?: number;
  casStartu?: string | null;
  lektori?: [string, string];
  uvod?: number;
  vyhlaseni?: number;
  prechod?: number;
}

export function upravZalozeni(s: Soutez, ctx: Ctx, z: ZmenaZalozeni): Vysledek {
  return zmen(s, ctx, (k, h) => {
    const meniPlan = z.lidi !== undefined || z.rezim !== undefined || z.cas !== undefined || z.uvod !== undefined || z.vyhlaseni !== undefined || z.prechod !== undefined;
    if (meniPlan && planPotvrzen(k)) throw new ChybaPrikazu('Plán je potvrzený. Nejdřív ho odemkněte.');
    const pred = { nazev: k.nazev, lidi: k.lidi, rezim: k.rezim, cas: k.cas, casStartu: k.casStartu, lektori: k.lektori };
    if (z.nazev !== undefined) k.nazev = z.nazev.trim();
    if (z.lidi !== undefined) k.lidi = z.lidi;
    if (z.rezim !== undefined) k.rezim = z.rezim;
    if (z.cas !== undefined) k.cas = z.cas;
    if (z.casStartu !== undefined) k.casStartu = z.casStartu;
    if (z.lektori !== undefined) k.lektori = [z.lektori[0].trim() || 'Lektor 1', z.lektori[1].trim() || 'Lektor 2'];
    if (z.uvod !== undefined) k.nastaveni.uvod = z.uvod;
    if (z.vyhlaseni !== undefined) k.nastaveni.vyhlaseni = z.vyhlaseni;
    if (z.prechod !== undefined) k.nastaveni.prechod = z.prechod;
    h.push({ akce: 'Úprava založení soutěže', objekt: 'soutěž', puvodni: pred, nova: z });
    // Plán se přepočítá vždy, i když předchozí hodnoty plán sestavit nešlo (třeba při přepisování čísla).
    if (meniPlan) prepocitejPlan(k, k.plan?.volby ?? vychoziVolby());
  });
}

function prepocitejPlan(k: Soutez, volby: VolbyPlanu) {
  const p = naplanuj(vstupPlanu(k, volby));
  if (!p.ok) {
    k.plan = null;
    return;
  }
  k.plan = { format: p.format, kola: p.kola, jadro: p.jadro, celkem: p.celkem, rezerva: p.rezerva, volby, potvrzeno: null };
  // Jednotky podle návrhu, názvy zůstávají podle pořadí.
  const stare = k.jednotky;
  const tymy = k.rezim === 'tymy';
  k.jednotky = p.velikosti.map((clenu, i) => ({
    id: stare[i]?.id ?? noveId(),
    cislo: i + 1,
    // Výchozí název (Tým 3, Soutěžící 3) se přepíše podle režimu, vlastní název zůstává.
    nazev: stare[i] && !/^(tým|soutěžící) \d+$/i.test(stare[i].nazev) ? stare[i].nazev : tymy ? `Tým ${i + 1}` : `Soutěžící ${i + 1}`,
    clenu,
  }));
  if (tymy && !volby.velikosti) k.lidi = p.velikosti.reduce((a, b) => a + b, 0);
}

export function nastavPlan(s: Soutez, ctx: Ctx, volby: Partial<VolbyPlanu>): Vysledek {
  if (planPotvrzen(s)) throw new ChybaPrikazu('Plán je potvrzený. Nejdřív ho odemkněte.');
  return zmen(s, ctx, (k, h) => {
    const nove = { ...(k.plan?.volby ?? vychoziVolby()), ...volby };
    if (nove.velikosti) k.lidi = nove.velikosti.reduce((a, b) => a + b, 0);
    prepocitejPlan(k, nove);
    if (!k.plan) throw new ChybaPrikazu(naplanuj(vstupPlanu(k, nove)).chyba ?? 'Plán nejde sestavit.');
    h.push({ akce: 'Návrh plánu', objekt: 'plán', puvodni: s.plan?.volby ?? null, nova: nove });
  });
}

export function potvrdPlan(s: Soutez, ctx: Ctx): Vysledek {
  if (!s.plan) throw new ChybaPrikazu('Plán ještě není sestavený.');
  if (planPotvrzen(s)) return beze(s);
  return zmen(s, ctx, (k, h) => {
    const plan = k.plan!;
    plan.potvrzeno = ctx.ted;
    k.kola = plan.kola.map((pk, i) => ({
      id: noveId(),
      poradi: i,
      druh: pk.druh,
      nazev: pk.nazev,
      rezimQcpr: pk.rezimQcpr,
      delka: pk.delka,
      volitelne: pk.volitelne,
      vypusteno: false,
      stav: 'planovano',
      jednotky: [],
      skupiny: [],
      uzavreno: null,
    }));
    h.push({ akce: 'Plán potvrzen', objekt: 'plán', puvodni: null, nova: { format: plan.format, kola: plan.kola.map((x) => `${x.nazev} ${x.delka} min`) } });
  });
}

export function odemkniPlan(s: Soutez, ctx: Ctx): Vysledek {
  if (!planPotvrzen(s)) return beze(s);
  if (s.kola.some((k) => k.stav !== 'planovano')) {
    throw new ChybaPrikazu('Soutěž už běží, formát nejde změnit. Upravit jde jen délka a volitelná kola.');
  }
  return zmen(s, ctx, (k, h) => {
    k.plan!.potvrzeno = null;
    k.kola = [];
    h.push({ akce: 'Plán odemčen pro změnu formátu', objekt: 'plán', puvodni: 'potvrzeno', nova: 'návrh' });
  });
}

// ---------- týmy ----------

export function upravJednotku(s: Soutez, ctx: Ctx, id: string, zmena: { nazev?: string; clenu?: number }): Vysledek {
  return zmen(s, ctx, (k, h) => {
    const j = najdi(k.jednotky, id, 'Tým');
    const pred = { nazev: j.nazev, clenu: j.clenu };
    if (zmena.nazev !== undefined) {
      const n = zmena.nazev.trim();
      if (!n) throw new ChybaPrikazu('Název nesmí být prázdný.');
      j.nazev = n.slice(0, 40);
    }
    if (zmena.clenu !== undefined) {
      if (!Number.isInteger(zmena.clenu) || zmena.clenu < 1 || zmena.clenu > MAX_V_TYMU) throw new ChybaPrikazu(`Počet členů musí být 1 až ${MAX_V_TYMU}.`);
      j.clenu = zmena.clenu;
    }
    h.push({ akce: 'Úprava týmu', objekt: oznaceni(j), puvodni: pred, nova: { nazev: j.nazev, clenu: j.clenu } });
  });
}

/** Počet lidí podle prezence účastníků. Přepočítá plán a velikosti týmů. */
export function nastavLidiZPrezence(s: Soutez, ctx: Ctx, n: number): Vysledek {
  if (planPotvrzen(s)) throw new ChybaPrikazu('Plán je potvrzený. Nejdřív ho odemkněte.');
  if (s.rezim !== 'tymy') throw new ChybaPrikazu('Rozdělení do týmů platí jen pro soutěž týmů.');
  if (!Number.isInteger(n) || n < 4) throw new ChybaPrikazu('Do týmů jde rozdělit aspoň 4 lidi.');
  const volby = { ...(s.plan?.volby ?? vychoziVolby()) };
  if (volby.velikosti && volby.velikosti.reduce((a, b) => a + b, 0) !== n) volby.velikosti = null;
  if (s.lidi === n && s.plan && s.jednotky.reduce((a, j) => a + j.clenu, 0) === n) return beze(s);
  return zmen(s, ctx, (k, h) => {
    const pred = k.lidi;
    k.lidi = n;
    prepocitejPlan(k, volby);
    if (!k.plan) throw new ChybaPrikazu(naplanuj(vstupPlanu(k, volby)).chyba ?? 'Plán nejde sestavit.');
    h.push({ akce: 'Počet lidí podle prezence', objekt: 'soutěž', puvodni: pred, nova: n });
  });
}

/** Počty členů týmů podle rozdělení účastníků. Jména se do soutěže neukládají, jen počty. */
export function nastavClenyTymu(s: Soutez, ctx: Ctx, pocty: Record<number, number>): Vysledek {
  const zmeny = s.jednotky.filter((j) => pocty[j.cislo] !== undefined && pocty[j.cislo] !== j.clenu);
  if (!zmeny.length) return beze(s);
  for (const j of zmeny) {
    const n = pocty[j.cislo];
    if (!Number.isInteger(n) || n < 1 || n > MAX_V_TYMU) throw new ChybaPrikazu(`${oznaceni(j)} by měl ${n} členů. Tým může mít 1 až ${MAX_V_TYMU} lidí.`);
  }
  return zmen(s, ctx, (k, h) => {
    const pred: Record<number, number> = {};
    const nova: Record<number, number> = {};
    for (const j of k.jednotky) {
      if (pocty[j.cislo] === undefined || pocty[j.cislo] === j.clenu) continue;
      pred[j.cislo] = j.clenu;
      nova[j.cislo] = pocty[j.cislo];
      j.clenu = pocty[j.cislo];
    }
    h.push({ akce: 'Počty členů podle rozdělení účastníků', objekt: 'týmy', puvodni: pred, nova });
  });
}

export function nastavAktivnihoLektora(s: Soutez, ctx: Ctx, idx: 0 | 1): Vysledek {
  if (s.aktivniLektor === idx) return beze(s);
  return zmen(s, ctx, (k) => {
    k.aktivniLektor = idx;
  });
}

export function zahajSoutez(s: Soutez, ctx: Ctx): Vysledek {
  if (s.zahajeno) return beze(s);
  if (!planPotvrzen(s)) throw new ChybaPrikazu('Nejdřív potvrďte plán.');
  return zmen(s, ctx, (k, h) => {
    k.zahajeno = ctx.ted;
    h.push({ akce: 'Soutěž zahájena', objekt: 'soutěž', puvodni: null, nova: ctx.ted });
  });
}

export function potvrdKontroluFigurin(s: Soutez, ctx: Ctx): Vysledek {
  return zmen(s, ctx, (k, h) => {
    k.kontrolaFigurin = ctx.ted;
    h.push({ akce: 'Kontrola: figuríny připojené v QCPR v pořadí 1 až 6', objekt: 'figuríny', puvodni: null, nova: 'potvrzeno' });
  });
}

// ---------- kola a rozjížďky ----------

function novaRozjizdka(k: Soutez, kolo: Kolo, cislo: number, nazev: string, obsazeni: string[] | { figurina: number; jednotkaId: string }[], typ: Rozjizdka['typ'] = 'bezna', shodaId: string | null = null): Rozjizdka {
  const obs = (obsazeni as unknown[]).map((x, i) =>
    typeof x === 'string' ? { figurina: i + 1, jednotkaId: x } : (x as { figurina: number; jednotkaId: string }),
  );
  const r: Rozjizdka = {
    id: noveId(),
    koloId: kolo.id,
    cislo,
    typ,
    shodaId,
    nazev,
    delka: typ === 'shoda' ? ROZSAH.rozstrelZeShody : kolo.delka,
    rezimQcpr: typ === 'shoda' ? 'hra' : kolo.rezimQcpr,
    obsazeni: obs,
    vyvolano: null,
    ukonceno: null,
  };
  k.rozjizdky.push(r);
  for (const o of obs) {
    k.pokusy.push({
      id: noveId(), rozjizdkaId: r.id, jednotkaId: o.jednotkaId, figurina: o.figurina,
      hodnoty: { celkem: null, hloubka: null, uvolneni: null, frekvence: null, poloha: null },
      stav: 'nezadano', poznamka: '', zverejneno: null,
    });
  }
  return r;
}

function vytvorRozjizdkyKola(k: Soutez, kolo: Kolo) {
  const f = k.plan?.format ?? 'liga';
  if (f === 'liga') {
    const idx = aktivniKola(k).findIndex((x) => x.id === kolo.id);
    const obs = kolo.jednotky.map((id, i) => ({ figurina: ((i + idx) % 6) + 1, jednotkaId: id }));
    obs.sort((a, b) => a.figurina - b.figurina);
    novaRozjizdka(k, kolo, 1, kolo.nazev, obs);
    return;
  }
  const nazev = (i: number) => (kolo.druh === 'kval' || kolo.druh === 'kval2' ? `${kolo.nazev}, ROZJÍŽĎKA ${i + 1}` : nazevSkupiny(k, kolo, i));
  kolo.skupiny.forEach((g, i) => novaRozjizdka(k, kolo, i + 1, nazev(i), g));
}

export function pripravKolo(s: Soutez, ctx: Ctx, koloId: string): Vysledek {
  const kolo = najdi(s.kola, koloId, 'Kolo');
  if (kolo.stav !== 'planovano') return beze(s);
  if (kolo.vypusteno) throw new ChybaPrikazu('Kolo je vypuštěné.');
  const sl = slozeniKola(s, kolo);
  if (sl.potrebujeLos) throw new ChybaPrikazu('Nejdřív vylosujte a uzamkněte semifinále.');
  if (!sl.ok) throw new ChybaPrikazu(sl.chyba ?? 'Kolo nejde připravit.');
  return zmen(s, ctx, (k, h) => {
    const ko = najdi(k.kola, koloId, 'Kolo');
    ko.jednotky = sl.jednotky;
    ko.skupiny = sl.skupiny;
    ko.stav = 'pripraveno';
    vytvorRozjizdkyKola(k, ko);
    // Zastavené střídání platí jen pro jednu přestávku mezi koly.
    k.obrazovka.zastaveno = null;
    h.push({ akce: 'Kolo připraveno', objekt: ko.nazev, puvodni: null, nova: sl.skupiny.map((g) => g.map((id) => jmeno(k, id))) });
  });
}

// ---------- los semifinále ----------

function zamichej<T>(pole: T[], nahoda: () => number): T[] {
  const a = [...pole];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(nahoda() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function losujSemifinale(s: Soutez, ctx: Ctx, koloId: string): Vysledek {
  const kolo = najdi(s.kola, koloId, 'Kolo');
  if (kolo.druh !== 'semi') throw new ChybaPrikazu('Los je jen pro semifinále.');
  const existujici = s.losy.find((l) => l.koloId === koloId);
  if (existujici?.uzamceno) throw new ChybaPrikazu('Los je uzamčený. Použijte RESETOVAT A ZNOVU VYLOSOVAT.');
  const sl = slozeniKola(s, kolo);
  if (!sl.potrebujeLos) throw new ChybaPrikazu(sl.chyba ?? 'Semifinále nejde losovat.');
  if (sl.kandidatiLosu.length !== 12) throw new ChybaPrikazu('Do semifinále musí postoupit 12 jednotek.');
  const zpusob = s.nastaveni.semifinaleZpusob;
  let skupiny: string[][];
  if (zpusob === 'los') {
    const m = zamichej(sl.kandidatiLosu, ctx.nahoda ?? nahodneCislo);
    skupiny = [m.slice(0, 6), m.slice(6)];
  } else {
    const r = poradiProSemiHadem(s, sl.kandidatiLosu);
    if (!r) throw new ChybaPrikazu('Chybí pořadí pro rozdělení do semifinále.');
    if (r.shody.some((x) => x.relevantni)) throw new ChybaPrikazu('Nejdřív rozhodněte shody, které mění rozdělení do semifinále.');
    const serazene = [...r.radky].sort((a, b) => a.pozice - b.pozice).map((x) => x.jednotkaId);
    skupiny = [[], []];
    serazene.forEach((id, p) => skupiny[had(p, 2)].push(id));
  }
  return zmen(s, ctx, (k, h) => {
    k.losy = k.losy.filter((l) => l.koloId !== koloId);
    const los: Los = { koloId, zpusob, skupiny, uzamceno: null, kdo: ctx.kdo };
    k.losy.push(los);
    k.obrazovka.losOd = ctx.ted;
    h.push({ akce: zpusob === 'los' ? 'Los semifinále' : 'Rozdělení semifinále hadem', objekt: 'SEMIFINÁLE', puvodni: existujici?.skupiny ?? null, nova: skupiny.map((g) => g.map((id) => jmeno(k, id))) });
  });
}

export function uzamkniLos(s: Soutez, ctx: Ctx, koloId: string): Vysledek {
  const los = s.losy.find((l) => l.koloId === koloId);
  if (!los) throw new ChybaPrikazu('Nejdřív losujte.');
  if (los.uzamceno) return beze(s);
  const kolo = najdi(s.kola, koloId, 'Kolo');
  const sl = slozeniKola(s, kolo);
  if (!losSedi(los, sl.kandidatiLosu)) throw new ChybaPrikazu('Postupující do semifinále se od losu změnili. Vylosujte semifinále znovu.');
  const r1 = zmen(s, ctx, (k, h) => {
    const l = k.losy.find((x) => x.koloId === koloId)!;
    l.uzamceno = ctx.ted;
    l.kdo = ctx.kdo;
    h.push({ akce: 'Los uzamčen', objekt: 'SEMIFINÁLE', puvodni: null, nova: l.skupiny.map((g) => g.map((id) => jmeno(k, id))) });
  });
  const r2 = pripravKolo(r1.s, ctx, koloId);
  return { s: r2.s, historie: [...r1.historie, ...r2.historie], zmena: true };
}

export function resetujLos(s: Soutez, ctx: Ctx, koloId: string): Vysledek {
  const los = s.losy.find((l) => l.koloId === koloId);
  if (!los) throw new ChybaPrikazu('Los neexistuje.');
  const rozj = s.rozjizdky.filter((r) => r.koloId === koloId);
  const rozjIds = new Set(rozj.map((r) => r.id));
  if (rozj.some((r) => stavRozjizdky(s, r) !== 'PRIPRAVENO') || s.pokusy.some((p) => rozjIds.has(p.rozjizdkaId) && p.stav !== 'nezadano')) {
    throw new ChybaPrikazu('Semifinále už začalo, los nejde opakovat.');
  }
  return zmen(s, ctx, (k, h) => {
    k.losy = k.losy.filter((l) => l.koloId !== koloId);
    k.rozjizdky = k.rozjizdky.filter((r) => !rozjIds.has(r.id));
    k.pokusy = k.pokusy.filter((p) => !rozjIds.has(p.rozjizdkaId));
    const kolo = najdi(k.kola, koloId, 'Kolo');
    kolo.stav = 'planovano';
    kolo.jednotky = [];
    kolo.skupiny = [];
    h.push({ akce: 'RESETOVAT A ZNOVU VYLOSOVAT', objekt: 'SEMIFINÁLE', puvodni: los.skupiny.map((g) => g.map((id) => jmeno(k, id))), nova: null });
  });
}

// ---------- vyvolání ----------

/** Vyvolá rozjížďku na obrazovku. Jde i opakovaně. Obrazovku vždy přepne na AUTOMATICKY. */
export function vyvolejRozjizdku(s: Soutez, ctx: Ctx, rozjId: string): Vysledek {
  const r = najdi(s.rozjizdky, rozjId, 'Rozjížďka');
  return zmen(s, ctx, (k, h) => {
    const x = najdi(k.rozjizdky, rozjId, 'Rozjížďka');
    if (!x.vyvolano) x.vyvolano = ctx.ted;
    if (k.obrazovka.rezim !== 'auto') h.push({ akce: 'Režim obrazovky', objekt: 'obrazovka', puvodni: k.obrazovka.rezim, nova: 'auto' });
    k.obrazovka.rezim = 'auto';
    k.obrazovka.vyvolana = { rozjizdkaId: rozjId, kdy: ctx.ted };
    h.push({ akce: 'Rozjížďka vyvolána', objekt: r.nazev, puvodni: null, nova: ctx.ted });
  });
}

export function ukonciRozjizdku(s: Soutez, ctx: Ctx, rozjId: string): Vysledek {
  const r = najdi(s.rozjizdky, rozjId, 'Rozjížďka');
  if (r.ukonceno) return beze(s);
  return zmen(s, ctx, (k, h) => {
    najdi(k.rozjizdky, rozjId, 'Rozjížďka').ukonceno = ctx.ted;
    h.push({ akce: 'Rozjížďka ukončena', objekt: r.nazev, puvodni: null, nova: ctx.ted });
  });
}

// ---------- výsledky ----------

export function zkontrolujHodnoty(s: Soutez, r: Rozjizdka, h: Hodnoty, umisteni: number | null = null): Hodnoty {
  const povolena = s.nastaveni.pole[r.rezimQcpr];
  const out: Hodnoty = { celkem: null, hloubka: null, uvolneni: null, frekvence: null, poloha: null };
  const over = (v: number | null, nazev: string) => {
    if (v === null) return null;
    if (!Number.isInteger(v) || v < 0 || v > 100) throw new ChybaPrikazu(`${nazev}: zadejte celé číslo 0 až 100.`);
    return v;
  };
  out.celkem = over(h.celkem, NAZEV_POLE.celkem);
  // V CPR Game rozhoduje zadané místo, procenta se dají doplnit později.
  if (out.celkem === null && umisteni === null) throw new ChybaPrikazu('Celkové skóre je povinné.');
  for (const p of POLE) {
    if (r.typ === 'shoda' || povolena[p]) out[p] = over(h[p], NAZEV_POLE[p]);
  }
  return out;
}

const stejneHodnoty = (a: Hodnoty, b: Hodnoty) =>
  a.celkem === b.celkem && POLE.every((p) => a[p] === b[p]);

/** Hodnoty do historie, v CPR Game i se zadaným místem. */
const doHistorie = (h: Hodnoty, umisteni: number | null) => (umisteni === null ? h : { misto: umisteni, ...h });

function popisPokusu(s: Soutez, p: Pokus) {
  const r = s.rozjizdky.find((x) => x.id === p.rozjizdkaId);
  return `${jmeno(s, p.jednotkaId)}, figurína ${p.figurina}, ${r?.nazev ?? ''}`;
}

function koloPokusu(s: Soutez, p: Pokus): Kolo {
  const r = najdi(s.rozjizdky, p.rozjizdkaId, 'Rozjížďka');
  return najdi(s.kola, r.koloId, 'Kolo');
}

export function ulozVysledek(s: Soutez, ctx: Ctx, pokusId: string, hodnoty: Hodnoty, prepsat = false, umisteni: number | null = null): Vysledek {
  const p = najdi(s.pokusy, pokusId, 'Pokus');
  const r = najdi(s.rozjizdky, p.rozjizdkaId, 'Rozjížďka');
  if (p.stav === 'neplatny') throw new ChybaPrikazu('Pokus je označený jako NEPLATNÝ.');
  if (p.stav === 'zverejneno') throw new ChybaPrikazu('Výsledek je zveřejněný. Použijte opravu.');
  if (koloPokusu(s, p).stav === 'uzavreno' && r.typ !== 'shoda') throw new ChybaPrikazu('Kolo je uzavřené.');
  const h = zkontrolujHodnoty(s, r, hodnoty, umisteni);
  if (p.stav === 'zadano' && stejneHodnoty(p.hodnoty, h) && (p.umisteni ?? null) === umisteni) return beze(s);
  if (p.stav === 'zadano' && !prepsat) throw new PotrebujePotvrzeni('Tento výsledek už je zadaný. Opravdu ho přepsat?');
  return zmen(s, ctx, (k, hist) => {
    const x = najdi(k.pokusy, pokusId, 'Pokus');
    const pred = doHistorie({ ...x.hodnoty }, x.umisteni ?? null);
    x.hodnoty = h;
    if (umisteni !== null) x.umisteni = umisteni;
    else delete x.umisteni;
    const prvni = x.stav === 'nezadano';
    x.stav = 'zadano';
    hist.push({ akce: prvni ? 'Výsledek zadán' : 'Výsledek přepsán', objekt: popisPokusu(k, x), puvodni: prvni ? null : pred, nova: doHistorie(h, umisteni) });
  });
}

export function zverejniVysledek(s: Soutez, ctx: Ctx, pokusId: string): Vysledek {
  const p = najdi(s.pokusy, pokusId, 'Pokus');
  if (p.stav === 'zverejneno') return beze(s);
  if (p.stav !== 'zadano') throw new ChybaPrikazu('Nejdřív zadejte výsledek.');
  return zmen(s, ctx, (k, h) => {
    const x = najdi(k.pokusy, pokusId, 'Pokus');
    x.stav = 'zverejneno';
    x.zverejneno = ctx.ted;
    h.push({ akce: 'Výsledek zkontrolován a zveřejněn', objekt: popisPokusu(k, x), puvodni: null, nova: doHistorie(x.hodnoty, x.umisteni ?? null) });
  });
}

/** ZKONTROLOVAT A ZVEŘEJNIT: uloží (pokud se hodnoty liší) a zveřejní v jednom kroku. */
export function ulozAZverejni(s: Soutez, ctx: Ctx, pokusId: string, hodnoty: Hodnoty, prepsat = false): Vysledek {
  const p = najdi(s.pokusy, pokusId, 'Pokus');
  if (p.stav === 'zverejneno') {
    const r = najdi(s.rozjizdky, p.rozjizdkaId, 'Rozjížďka');
    if (stejneHodnoty(p.hodnoty, zkontrolujHodnoty(s, r, hodnoty))) return beze(s);
    throw new ChybaPrikazu('Výsledek je zveřejněný. Použijte opravu.');
  }
  const a = ulozVysledek(s, ctx, pokusId, hodnoty, prepsat);
  const b = zverejniVysledek(a.s, ctx, pokusId);
  return { s: b.s, historie: [...a.historie, ...b.historie], zmena: a.zmena || b.zmena };
}

// ---------- zápis celé rozjížďky ----------

export interface ZapisPokusu {
  pokusId: string;
  hodnoty: Hodnoty;
  umisteni: number | null; // místo ve skupině, jen v CPR Game
}

/** V CPR Game zadává pořadí lektor. V Tréninku se řadí podle procent. */
export const zadavaPoradi = (r: Pick<Rozjizdka, 'rezimQcpr'>): boolean => r.rezimQcpr === 'hra';

/** Opravná rozjížďka nebo opakování rozstřelu: tým se zařazuje mezi ty, kdo už výsledek mají. */
const zarazujeSe = (r: Rozjizdka) => r.typ === 'opravna' || jeOpakovaniRozstrelu(r);

/** Kdo se s rozjížďkou řadí do jednoho pořadí a jejich platné zveřejněné pokusy mimo tuto rozjížďku. */
export function skupinaRozjizdky(s: Soutez, r: Rozjizdka): { ids: string[]; jinde: Pokus[] } {
  const prvni = r.obsazeni[0]?.jednotkaId ?? '';
  let ids: string[];
  let platny: (id: string) => Pokus | null;
  if (r.typ === 'shoda') {
    const sh = najdi(s.shody, r.shodaId!, 'Shoda');
    const hlavni = hlavniRozstrel(s, r, prvni);
    ids = [...new Set(hlavni.obsazeni.map((o) => o.jednotkaId))];
    platny = (id) => {
      const p = pokusVRozstrelu(s, hlavni, sh, id);
      return p?.stav === 'zverejneno' ? p : null;
    };
  } else {
    const kolo = najdi(s.kola, r.koloId, 'Kolo');
    ids = kolo.skupiny.find((g) => g.includes(prvni)) ?? kolo.jednotky;
    platny = (id) => vysledekVKole(s, kolo.id, id);
  }
  const jinde = ids.map(platny).filter((p): p is Pokus => p !== null && p.rozjizdkaId !== r.id);
  return { ids, jinde };
}

/** Zkontroluje místa zadaná v CPR Game: každý má jedno, žádné se neopakuje. */
function zkontrolujUmisteni(s: Soutez, r: Rozjizdka, zapisy: ZapisPokusu[]) {
  if (!zadavaPoradi(r)) {
    if (zapisy.some((z) => z.umisteni !== null)) throw new ChybaPrikazu('Pořadí se zadává jen v CPR Game.');
    return;
  }
  const { ids, jinde } = skupinaRozjizdky(s, r);
  const obsazeno = new Map<number, string>();
  const jm = (pokusId: string) => jmeno(s, najdi(s.pokusy, pokusId, 'Pokus').jednotkaId);
  const zapsane = new Set(zapisy.map((z) => z.pokusId));
  for (const p of s.pokusy) {
    if (p.rozjizdkaId === r.id && p.stav === 'zverejneno' && !zapsane.has(p.id) && p.umisteni) obsazeno.set(p.umisteni, jmeno(s, p.jednotkaId));
  }
  if (!zarazujeSe(r)) for (const p of jinde) if (p.umisteni) obsazeno.set(p.umisteni, jmeno(s, p.jednotkaId));
  for (const z of zapisy) {
    if (z.umisteni === null) throw new ChybaPrikazu(`${jm(z.pokusId)}: zadejte pořadí z CPR Game.`);
    if (!Number.isInteger(z.umisteni) || z.umisteni < 1 || z.umisteni > ids.length) throw new ChybaPrikazu(`${jm(z.pokusId)}: pořadí musí být 1 až ${ids.length}.`);
    const kdo = obsazeno.get(z.umisteni);
    if (kdo) throw new ChybaPrikazu(`${z.umisteni}. místo má ${kdo} i ${jm(z.pokusId)}. Každé místo jen jednou.`);
    obsazeno.set(z.umisteni, jm(z.pokusId));
  }
  // Soutěž rozehraná ve starší verzi: část skupiny pořadí nemá, do doplnění se řadí podle procent.
  const bezPoradi = [...jinde, ...s.pokusy.filter((p) => p.rozjizdkaId === r.id && p.stav === 'zverejneno' && !zapsane.has(p.id))].some((p) => !p.umisteni);
  if (bezPoradi && zapisy.some((z) => z.hodnoty.celkem === null)) throw new ChybaPrikazu('Některý tým ze skupiny ještě nemá zadané pořadí, proto jsou teď povinná i procenta.');
}

/** Po zařazení týmu z opravné rozjížďky posune ostatní, aby se žádné místo neopakovalo. */
function posunOstatni(k: Soutez, r: Rozjizdka, h: ZapisHistorie[]) {
  if (!zadavaPoradi(r) || !zarazujeSe(r)) return;
  const { ids, jinde } = skupinaRozjizdky(k, r);
  const pevna = new Set(k.pokusy.filter((p) => p.rozjizdkaId === r.id && p.stav === 'zverejneno' && p.umisteni).map((p) => p.umisteni!));
  const ostatni = jinde.filter((p) => p.umisteni).sort((a, b) => a.umisteni! - b.umisteni!);
  if (!ostatni.some((p) => pevna.has(p.umisteni!))) return;
  const volna = ids.map((_, i) => i + 1).filter((m) => !pevna.has(m));
  const popis = () => ostatni.map((p) => `${p.umisteni}. ${jmeno(k, p.jednotkaId)}`);
  const pred = popis();
  ostatni.forEach((p, i) => {
    p.umisteni = volna[i];
  });
  h.push({ akce: 'Pořadí ostatních posunuto po opravné rozjížďce', objekt: r.nazev, puvodni: pred, nova: popis() });
}

/** ZVEŘEJNIT ROZJÍŽĎKU: zapíše a zveřejní výsledky rozjížďky najednou. Pokusy, které v zápisu nejsou, zůstanou otevřené. */
export function zverejniRozjizdku(s: Soutez, ctx: Ctx, rozjId: string, zapisy: ZapisPokusu[]): Vysledek {
  const r = najdi(s.rozjizdky, rozjId, 'Rozjížďka');
  // Dvojklik: stejný zápis podruhé nic nemění.
  const nove = zapisy.filter((z) => {
    const p = najdi(s.pokusy, z.pokusId, 'Pokus');
    if (p.rozjizdkaId !== rozjId) throw new ChybaPrikazu('Výsledek patří do jiné rozjížďky.');
    return !(p.stav === 'zverejneno' && stejneHodnoty(p.hodnoty, zkontrolujHodnoty(s, r, z.hodnoty, z.umisteni)) && (p.umisteni ?? null) === z.umisteni);
  });
  if (zapisy.length === 0) throw new ChybaPrikazu('Nejdřív zapište aspoň jeden výsledek.');
  if (nove.length === 0) return beze(s);
  zkontrolujUmisteni(s, r, nove);
  let x = s;
  const historie: ZapisHistorie[] = [];
  for (const z of nove) {
    const a = ulozVysledek(x, ctx, z.pokusId, z.hodnoty, true, z.umisteni);
    const b = zverejniVysledek(a.s, ctx, z.pokusId);
    historie.push(...a.historie, ...b.historie);
    x = b.s;
  }
  const c = zmen(x, ctx, (k, h) => posunOstatni(k, najdi(k.rozjizdky, rozjId, 'Rozjížďka'), h));
  return { s: c.s, historie: [...historie, ...c.historie], zmena: true };
}

/** Oprava jednoho zveřejněného výsledku. Zadané místo zůstává. */
export function opravVysledek(s: Soutez, ctx: Ctx, pokusId: string, hodnoty: Hodnoty): Vysledek {
  const p = najdi(s.pokusy, pokusId, 'Pokus');
  return oprav(s, ctx, p.rozjizdkaId, [{ pokusId, hodnoty, umisteni: p.umisteni ?? null }]);
}

/** OPRAVIT ROZJÍŽĎKU: změní zveřejněné výsledky jedné rozjížďky najednou, takže jde i prohodit místa. */
export function opravRozjizdku(s: Soutez, ctx: Ctx, rozjId: string, zmeny: ZapisPokusu[]): Vysledek {
  zkontrolujUmisteni(s, najdi(s.rozjizdky, rozjId, 'Rozjížďka'), zmeny);
  return oprav(s, ctx, rozjId, zmeny);
}

function oprav(s: Soutez, ctx: Ctx, rozjId: string, zapisy: ZapisPokusu[]): Vysledek {
  const r = najdi(s.rozjizdky, rozjId, 'Rozjížďka');
  const zmeny = zapisy
    .map((z) => ({ p: najdi(s.pokusy, z.pokusId, 'Pokus'), h: zkontrolujHodnoty(s, r, z.hodnoty, z.umisteni), umisteni: z.umisteni }))
    .filter((z) => !stejneHodnoty(z.p.hodnoty, z.h) || (z.p.umisteni ?? null) !== z.umisteni);
  if (zmeny.length === 0) return beze(s);
  if (zmeny.some((z) => z.p.rozjizdkaId !== rozjId)) throw new ChybaPrikazu('Výsledek patří do jiné rozjížďky.');
  if (zmeny.some((z) => z.p.stav !== 'zverejneno')) throw new ChybaPrikazu('Opravit jde jen zveřejněný výsledek.');
  const kolo = najdi(s.kola, r.koloId, 'Kolo');
  // Doplnění procent nebo parametrů, které pořadí neurčují, postupy nezmění a jde kdykoliv.
  const podleMista = r.typ !== 'shoda' && rozhodujeUmisteni(s, kolo, skupinaRozjizdky(s, r).ids);
  const meniPoradi = zmeny.some((z) => (z.p.umisteni ?? null) !== z.umisteni || (!podleMista && z.p.hodnoty.celkem !== z.h.celkem));
  const kola = aktivniKola(s);
  // Na malém finále žádné další kolo nestojí: jeho oprava postupy nezmění, jde i při připraveném finále.
  const dalsiPripravene = kolo.druh !== 'male' && kola.slice(kola.findIndex((x) => x.id === kolo.id) + 1).some((x) => x.stav !== 'planovano');
  if (meniPoradi && kolo.stav === 'uzavreno' && dalsiPripravene && r.typ !== 'shoda') {
    throw new ChybaPrikazu('Další kolo už je připravené. Oprava by mohla změnit postupy. Dokud v dalším kole není žádný výsledek, zrušte jeho přípravu (tlačítko ZRUŠIT PŘÍPRAVU KOLA) a opravu proveďte potom.');
  }
  // Oprava v rozstřelu ze shody: když změní jeho pořadí, shoda se přepočítá.
  let rozstrel: { shodaId: string; krok: number; skupiny: string[][]; hodnoty: Record<string, Hodnoty>; zmena: boolean } | null = null;
  const sh = r.typ === 'shoda' && r.shodaId ? s.shody.find((x) => x.id === r.shodaId) : undefined;
  if (sh) {
    const kroky = sh.kroky
      .map((kr, i) => ({ kr, i, rr: kr.rozjizdkaId ? s.rozjizdky.find((y) => y.id === kr.rozjizdkaId) : undefined }))
      .filter((x) => x.kr.typ === 'rozstrel' && x.rr && zmeny.some((z) => x.kr.skupinaPred.includes(z.p.jednotkaId) && pokusVRozstrelu(s, x.rr!, sh, z.p.jednotkaId)?.id === z.p.id));
    const posl = kroky[kroky.length - 1];
    if (posl?.rr) {
      const s2 = structuredClone(s) as Soutez;
      for (const z of zmeny) {
        const x = najdi(s2.pokusy, z.p.id, 'Pokus');
        x.hodnoty = z.h;
        x.umisteni = z.umisteni;
      }
      posunOstatni(s2, najdi(s2.rozjizdky, rozjId, 'Rozjížďka'), []);
      const nove = poradiRozstrelu(s2, posl.rr, sh);
      const zmena = klicSkupin(nove.skupiny) !== klicSkupin(posl.kr.vysledek);
      if (zmena && dalsiPripravene) {
        throw new ChybaPrikazu('Oprava by změnila výsledek rozstřelu ze shody a tím postupy. Další kolo už je připravené, proto ji nejde provést.');
      }
      rozstrel = { shodaId: sh.id, krok: posl.i, skupiny: nove.skupiny, hodnoty: Object.fromEntries(nove.ucastnici.map((id) => [id, { ...nove.vysl[id].hodnoty }])), zmena };
    }
  }
  return zmen(s, ctx, (k, hist) => {
    for (const z of zmeny) {
      const x = najdi(k.pokusy, z.p.id, 'Pokus');
      const pred = doHistorie({ ...x.hodnoty }, x.umisteni ?? null);
      x.hodnoty = z.h;
      if (z.umisteni !== null) x.umisteni = z.umisteni;
      x.zverejneno = ctx.ted;
      hist.push({ akce: 'OPRAVA zveřejněného výsledku', objekt: popisPokusu(k, x), puvodni: pred, nova: doHistorie(z.h, z.umisteni) });
    }
    posunOstatni(k, najdi(k.rozjizdky, rozjId, 'Rozjížďka'), hist);
    // Neuzamčený los dalšího kola mohl vzniknout z původních výsledků.
    const poradiKol = aktivniKola(k).map((x) => x.id);
    for (const l of [...k.losy]) {
      if (l.uzamceno || poradiKol.indexOf(l.koloId) <= poradiKol.indexOf(kolo.id)) continue;
      const losKolo = najdi(k.kola, l.koloId, 'Kolo');
      const sl = slozeniKola(k, losKolo);
      if (l.zpusob === 'had' || !losSedi(l, sl.kandidatiLosu)) {
        k.losy = k.losy.filter((y) => y !== l);
        hist.push({ akce: 'Los zrušen po opravě výsledku', objekt: losKolo.nazev, puvodni: l.skupiny.map((g) => g.map((id) => jmeno(k, id))), nova: 'vylosujte znovu' });
      }
    }
    if (rozstrel) {
      const shx = najdi(k.shody, rozstrel.shodaId, 'Shoda');
      const kr = shx.kroky[rozstrel.krok];
      kr.hodnoty = rozstrel.hodnoty;
      if (rozstrel.zmena) {
        const pred = kr.vysledek;
        kr.vysledek = rozstrel.skupiny;
        const zrusene = prehrajShodu(shx);
        hist.push({ akce: 'Rozstřel ze shody přepočítán po opravě', objekt: kr.skupinaPred.map((id) => jmeno(k, id)).join(', '), puvodni: pred.map((g) => g.map((id) => jmeno(k, id))), nova: rozstrel.skupiny.map((g) => g.map((id) => jmeno(k, id))) });
        if (zrusene.length) {
          hist.push({ akce: 'Navazující rozhodnutí shody zrušeno, rozhodněte znovu', objekt: zrusene.map((z) => z.skupinaPred.map((id) => jmeno(k, id)).join(', ')).join('; '), puvodni: zrusene.map((z) => z.vysledek.map((g) => g.map((id) => jmeno(k, id)))), nova: null });
        }
      }
    }
    const ko = najdi(k.kola, kolo.id, 'Kolo');
    if (ko.stav === 'uzavreno') {
      ko.stav = 'pripraveno';
      const duvody = coBlokujeUzavreni(k, ko);
      if (duvody.length === 0) ko.stav = 'uzavreno';
      else {
        ko.uzavreno = null;
        hist.push({ akce: 'Kolo znovu otevřeno po opravě', objekt: ko.nazev, puvodni: 'uzavřeno', nova: duvody });
        if (k.ukonceno) {
          // Soutěž už nemá konečné pořadí: vyhlášení počká, až se kolo znovu uzavře.
          k.ukonceno = null;
          k.obrazovka.odhaleno = 0;
          hist.push({ akce: 'Soutěž znovu otevřena po opravě', objekt: 'soutěž', puvodni: 'dokončená', nova: 'probíhá' });
        }
      }
    }
    if (k.ukonceno && k.obrazovka.odhaleno > 0) {
      // Oprava po konci: když změní prvních 6 míst, vyhlášení začne znovu od začátku.
      const prvnich6 = (x: Soutez) => konecnePoradi(x).filter((r) => r.misto <= 6).map((r) => `${r.misto}:${r.jednotkaId}`).join('|');
      if (prvnich6(s) !== prvnich6(k)) {
        k.obrazovka.odhaleno = 0;
        hist.push({ akce: 'Vyhlášení začne znovu, oprava změnila prvních 6 míst', objekt: 'vyhlášení', puvodni: 'odhaleno', nova: 'od začátku' });
      }
    }
  });
}

export function upravPoznamku(s: Soutez, ctx: Ctx, pokusId: string, poznamka: string): Vysledek {
  const p = najdi(s.pokusy, pokusId, 'Pokus');
  if (p.poznamka === poznamka) return beze(s);
  return zmen(s, ctx, (k, h) => {
    const x = najdi(k.pokusy, pokusId, 'Pokus');
    h.push({ akce: 'Poznámka k pokusu', objekt: popisPokusu(k, x), puvodni: x.poznamka, nova: poznamka });
    x.poznamka = poznamka;
  });
}

/** Technická chyba: pokus je NEPLATNÝ, jednotka jde znovu v nejbližší rozjížďce stejného kola. */
export function oznacNeplatny(s: Soutez, ctx: Ctx, pokusId: string, poznamka: string): Vysledek {
  const p = najdi(s.pokusy, pokusId, 'Pokus');
  if (p.stav === 'neplatny') return beze(s);
  if (p.stav === 'zverejneno') throw new ChybaPrikazu('Zveřejněný výsledek nejde označit jako neplatný. Použijte opravu.');
  const r = najdi(s.rozjizdky, p.rozjizdkaId, 'Rozjížďka');
  const kolo = koloPokusu(s, p);
  if (kolo.stav === 'uzavreno' && r.typ !== 'shoda') throw new ChybaPrikazu('Kolo je uzavřené.');
  return zmen(s, ctx, (k, h) => {
    const x = najdi(k.pokusy, pokusId, 'Pokus');
    x.stav = 'neplatny';
    x.poznamka = poznamka;
    const ko = najdi(k.kola, kolo.id, 'Kolo');
    let cil: Rozjizdka | null = null;
    // Boje o postup: každý boj zvlášť, opakování nesmí do rozjížďky jiného boje.
    const gi = ko.druh === 'boj' ? ko.skupiny.findIndex((g) => g.includes(p.jednotkaId)) : -1;
    const skupina = gi >= 0 ? ko.skupiny[gi] : null;
    if (r.typ === 'shoda') {
      // Opakování jen k rozstřelu stejné části shody, nikdy do rozstřelu jiné skupiny.
      cil =
        opakovaniRozstrelu(k, hlavniRozstrel(k, r, p.jednotkaId)).find(
          (y) => y.id !== r.id && stavRozjizdky(k, y) === 'PRIPRAVENO' && y.obsazeni.length < 6 && !y.obsazeni.some((o) => o.jednotkaId === p.jednotkaId),
        ) ?? null;
    } else {
      const kandidati = rozjizdkyKola(k, ko.id)
        .filter(
          (y) =>
            y.id !== r.id &&
            (y.cislo > r.cislo || y.typ === 'opravna') &&
            stavRozjizdky(k, y) === 'PRIPRAVENO' &&
            y.obsazeni.length < 6 &&
            (!skupina || y.obsazeni.every((o) => skupina.includes(o.jednotkaId))),
        )
        .sort((a, b) => a.cislo - b.cislo);
      cil = kandidati[0] ?? null;
    }
    let figurina: number;
    if (cil) {
      const obsazene = new Set(cil.obsazeni.map((o) => o.figurina));
      figurina = obsazene.has(p.figurina) ? [1, 2, 3, 4, 5, 6].find((f) => !obsazene.has(f))! : p.figurina;
      cil.obsazeni.push({ figurina, jednotkaId: p.jednotkaId });
      cil.obsazeni.sort((a, b) => a.figurina - b.figurina);
      k.pokusy.push({
        id: noveId(), rozjizdkaId: cil.id, jednotkaId: p.jednotkaId, figurina,
        hodnoty: { celkem: null, hloubka: null, uvolneni: null, frekvence: null, poloha: null },
        stav: 'nezadano', poznamka: '', zverejneno: null,
      });
    } else {
      const cislo = Math.max(...k.rozjizdky.filter((y) => y.koloId === ko.id).map((y) => y.cislo)) + 1;
      const nazev = r.typ === 'shoda' ? NAZEV_OPAKOVANI : `${skupina ? nazevSkupiny(k, ko, gi) : ko.nazev}, OPRAVNÁ ROZJÍŽĎKA`;
      cil = novaRozjizdka(k, ko, cislo, nazev, [{ figurina: p.figurina, jednotkaId: p.jednotkaId }], r.typ === 'shoda' ? 'shoda' : 'opravna', r.shodaId);
    }
    h.push({ akce: 'Pokus NEPLATNÝ, jednotka jde znovu', objekt: popisPokusu(k, x), puvodni: x.hodnoty, nova: { poznamka, novaRozjizdka: cil.nazev } });
  });
}

/**
 * Tým pokus neodjel (odstoupil, nedostavil se, odmítl). Nejde znovu, nedostane žádná procenta,
 * v pořadí kola je pod všemi s výsledkem. Jde vrátit (vratNenastoupil).
 */
export function oznacNenastoupil(s: Soutez, ctx: Ctx, pokusId: string, duvod: string): Vysledek {
  const p = najdi(s.pokusy, pokusId, 'Pokus');
  if (p.stav === 'nenastoupil') return beze(s);
  if (!duvod.trim()) throw new ChybaPrikazu('Napište důvod (zapíše se do historie).');
  if (p.stav === 'zverejneno') throw new ChybaPrikazu('Výsledek je zveřejněný. Když tým nesoutěžil, nejdřív výsledek opravte, nebo ho nechte platit.');
  if (p.stav === 'neplatny') throw new ChybaPrikazu('Pokus je NEPLATNÝ. Označte jeho opakování.');
  const r = najdi(s.rozjizdky, p.rozjizdkaId, 'Rozjížďka');
  if (r.typ === 'shoda') throw new ChybaPrikazu('V rozstřelu ze shody použijte ZRUŠIT ROZSTŘEL a rozhodněte shodu jinak.');
  if (koloPokusu(s, p).stav === 'uzavreno') throw new ChybaPrikazu('Kolo je uzavřené.');
  return zmen(s, ctx, (k, h) => {
    const x = najdi(k.pokusy, pokusId, 'Pokus');
    const pred = { stav: x.stav, hodnoty: { ...x.hodnoty } };
    x.stav = 'nenastoupil';
    x.hodnoty = { celkem: null, hloubka: null, uvolneni: null, frekvence: null, poloha: null };
    x.poznamka = duvod.trim();
    h.push({ akce: 'NENASTOUPIL (bez opakování, bez procent)', objekt: popisPokusu(k, x), puvodni: pred, nova: { duvod: duvod.trim() } });
  });
}

export function vratNenastoupil(s: Soutez, ctx: Ctx, pokusId: string): Vysledek {
  const p = najdi(s.pokusy, pokusId, 'Pokus');
  if (p.stav !== 'nenastoupil') return beze(s);
  if (koloPokusu(s, p).stav === 'uzavreno') throw new ChybaPrikazu('Kolo je uzavřené. Nejdřív zrušte přípravu dalšího kola a kolo znovu otevřete.');
  return zmen(s, ctx, (k, h) => {
    const x = najdi(k.pokusy, pokusId, 'Pokus');
    x.stav = 'nezadano';
    h.push({ akce: 'Zrušeno NENASTOUPIL, tým může soutěžit', objekt: popisPokusu(k, x), puvodni: x.poznamka, nova: 'nezadáno' });
    x.poznamka = '';
  });
}

/** Zavře kolo a případně celou soutěž. Volá se uvnitř zmen. */
function zavriKolo(k: Soutez, ctx: Ctx, koloId: string, h: ZapisHistorie[], akce = 'Kolo uzavřeno') {
  const ko = najdi(k.kola, koloId, 'Kolo');
  ko.stav = 'uzavreno';
  ko.uzavreno = { kdy: ctx.ted, kdo: ctx.kdo };
  for (const r of k.rozjizdky.filter((x) => x.koloId === koloId && !x.ukonceno)) r.ukonceno = ctx.ted;
  h.push({ akce, objekt: ko.nazev, puvodni: 'otevřené', nova: 'uzavřené' });
  dokonciSoutez(k, ctx, h);
}

/** Když jsou všechna hraná kola uzavřená, soutěž končí. Volá se uvnitř zmen. */
function dokonciSoutez(k: Soutez, ctx: Ctx, h: ZapisHistorie[]) {
  if (k.ukonceno || aktivniKola(k).some((x) => x.stav !== 'uzavreno')) return;
  k.ukonceno = ctx.ted;
  h.push({ akce: 'Soutěž dokončena', objekt: 'soutěž', puvodni: null, nova: ctx.ted });
}

/**
 * ZRUŠIT MALÉ FINÁLE: nedohraje se (nebo nezačne) a jeho výsledky se nezveřejní.
 * Místa za finále určí kvalifikace. Nic se nemaže, dokud nezačne vyhlášení, jde malé finále vrátit.
 */
export function zrusMaleFinale(s: Soutez, ctx: Ctx, koloId: string, duvod: string): Vysledek {
  const kolo = najdi(s.kola, koloId, 'Kolo');
  if (kolo.druh !== 'male') throw new ChybaPrikazu('Zrušit jde jen malé finále.');
  if (kolo.vypusteno) return beze(s);
  if (kolo.stav === 'uzavreno') throw new ChybaPrikazu('Malé finále je už uzavřené.');
  if (!duvod.trim()) throw new ChybaPrikazu('Napište důvod (zapíše se do historie).');
  return zmen(s, ctx, (k, h) => {
    const ko = najdi(k.kola, koloId, 'Kolo');
    ko.vypusteno = true;
    ko.zruseno = { kdy: ctx.ted, duvod: duvod.trim() };
    const vyv = k.obrazovka.vyvolana;
    if (vyv && k.rozjizdky.some((r) => r.id === vyv.rozjizdkaId && r.koloId === koloId)) k.obrazovka.vyvolana = null;
    h.push({ akce: 'Malé finále zrušeno, výsledky se nezveřejní', objekt: ko.nazev, puvodni: 'v plánu', nova: { duvod: duvod.trim() } });
    dokonciSoutez(k, ctx, h);
  });
}

/** Vrátí zrušené malé finále i s tím, co v něm bylo zapsané. Jen do začátku vyhlášení. */
export function vratMaleFinale(s: Soutez, ctx: Ctx, koloId: string): Vysledek {
  const kolo = najdi(s.kola, koloId, 'Kolo');
  if (!kolo.zruseno) return beze(s);
  if (s.ukonceno && s.obrazovka.odhaleno > 0) throw new ChybaPrikazu('Vyhlášení už začalo, malé finále nejde vrátit.');
  return zmen(s, ctx, (k, h) => {
    const ko = najdi(k.kola, koloId, 'Kolo');
    ko.vypusteno = false;
    ko.zruseno = null;
    k.ukonceno = null;
    h.push({ akce: 'Malé finále vráceno do soutěže', objekt: ko.nazev, puvodni: 'zrušené', nova: 'v plánu' });
  });
}

/**
 * UZAVŘÍT KOLO ROZHODNUTÍM POŘADATELE: týmy bez výsledku dostanou NENASTOUPIL s důvodem
 * a kolo se uzavře. Nevyřešenou shodu ani zadaný nezveřejněný výsledek za lektora nerozhodne:
 * ty zůstanou jako důvod a kolo počká.
 */
export function uzavriKoloPoradatelem(s: Soutez, ctx: Ctx, koloId: string, duvod: string): Vysledek {
  const kolo = najdi(s.kola, koloId, 'Kolo');
  if (kolo.stav === 'uzavreno') return beze(s);
  if (kolo.stav !== 'pripraveno') throw new ChybaPrikazu('Kolo ještě není připravené.');
  if (!duvod.trim()) throw new ChybaPrikazu('Napište důvod (zapíše se do historie).');
  const chybi = chybejiciVysledky(s, kolo);
  return zmen(s, ctx, (k, h) => {
    const rozj = new Set(rozjizdkyKola(k, koloId).map((r) => r.id));
    const oznaceno: string[] = [];
    for (const c of chybi) {
      for (const x of k.pokusy.filter((p) => rozj.has(p.rozjizdkaId) && p.jednotkaId === c.jednotkaId && p.stav === 'nezadano')) {
        x.stav = 'nenastoupil';
        x.poznamka = duvod.trim();
        if (!oznaceno.includes(c.jednotkaId)) oznaceno.push(c.jednotkaId);
      }
    }
    if (oznaceno.length) h.push({ akce: 'NENASTOUPIL rozhodnutím pořadatele', objekt: najdi(k.kola, koloId, 'Kolo').nazev, puvodni: null, nova: { tymy: oznaceno.map((id) => jmeno(k, id)), duvod: duvod.trim() } });
    const ko = najdi(k.kola, koloId, 'Kolo');
    if (coBlokujeUzavreni(k, ko).length === 0) zavriKolo(k, ctx, koloId, h, 'Kolo uzavřeno rozhodnutím pořadatele');
  });
}

/**
 * Zruší přípravu kola, dokud v něm není žádný výsledek. Kolo se vrátí do plánu a předchozí kolo
 * jde zase opravit. Uzamčený los semifinále zůstává.
 */
export function zrusPripravuKola(s: Soutez, ctx: Ctx, koloId: string): Vysledek {
  const kolo = najdi(s.kola, koloId, 'Kolo');
  if (kolo.stav !== 'pripraveno') throw new ChybaPrikazu(kolo.stav === 'uzavreno' ? 'Kolo je uzavřené.' : 'Kolo není připravené.');
  const rozjIds = new Set(s.rozjizdky.filter((r) => r.koloId === koloId).map((r) => r.id));
  if (s.pokusy.some((p) => rozjIds.has(p.rozjizdkaId) && p.stav !== 'nezadano')) {
    throw new ChybaPrikazu('V kole už je zapsaný výsledek nebo stav pokusu. Přípravu nejde zrušit.');
  }
  const kola = aktivniKola(s);
  // Na malém finále finále nestojí, jeho příprava jde zrušit i vedle připraveného finále.
  if (kolo.druh !== 'male' && kola.slice(kola.findIndex((x) => x.id === koloId) + 1).some((x) => x.stav !== 'planovano')) throw new ChybaPrikazu('Další kolo už je připravené.');
  return zmen(s, ctx, (k, h) => {
    k.rozjizdky = k.rozjizdky.filter((r) => !rozjIds.has(r.id));
    k.pokusy = k.pokusy.filter((p) => !rozjIds.has(p.rozjizdkaId));
    k.shody = k.shody.filter((x) => !(x.koloId === koloId && x.kroky.length === 0));
    if (k.obrazovka.vyvolana && rozjIds.has(k.obrazovka.vyvolana.rozjizdkaId)) k.obrazovka.vyvolana = null;
    const ko = najdi(k.kola, koloId, 'Kolo');
    const pred = ko.skupiny.map((g) => g.map((id) => jmeno(k, id)));
    ko.stav = 'planovano';
    ko.jednotky = [];
    ko.skupiny = [];
    if (k.ukonceno) k.ukonceno = null;
    h.push({ akce: 'Příprava kola zrušena (bez výsledků)', objekt: ko.nazev, puvodni: pred, nova: 'v plánu' });
  });
}

/** Zruší rozstřel ze shody, který ještě nerozhodl (například ho týmy odmítly). Shoda zůstane otevřená. */
export function zrusRozstrelZeShody(s: Soutez, ctx: Ctx, rozjId: string): Vysledek {
  const r = najdi(s.rozjizdky, rozjId, 'Rozjížďka');
  if (r.typ !== 'shoda' || !r.shodaId) throw new ChybaPrikazu('Nejde o rozstřel ze shody.');
  const sh = najdi(s.shody, r.shodaId, 'Shoda');
  if (sh.kroky.some((kr) => kr.rozjizdkaId === rozjId)) throw new ChybaPrikazu('Rozstřel už rozhodl, nejde zrušit.');
  const hlavni = hlavniRozstrel(s, r, r.obsazeni[0]?.jednotkaId ?? '');
  const ids = new Set([hlavni.id, ...opakovaniRozstrelu(s, hlavni).map((x) => x.id)]);
  return zmen(s, ctx, (k, h) => {
    const zapsane = k.pokusy.filter((p) => ids.has(p.rozjizdkaId) && p.stav === 'zverejneno').map((p) => ({ tym: jmeno(k, p.jednotkaId), misto: p.umisteni ?? null, celkem: p.hodnoty.celkem }));
    k.rozjizdky = k.rozjizdky.filter((x) => !ids.has(x.id));
    k.pokusy = k.pokusy.filter((p) => !ids.has(p.rozjizdkaId));
    if (k.obrazovka.vyvolana && ids.has(k.obrazovka.vyvolana.rozjizdkaId)) k.obrazovka.vyvolana = null;
    h.push({ akce: 'ROZSTŘEL ZE SHODY zrušen, shoda zůstává k rozhodnutí', objekt: hlavni.obsazeni.map((o) => jmeno(k, o.jednotkaId)).join(', '), puvodni: zapsane, nova: null });
  });
}

// ---------- shody ----------

const NAZEV_OPAKOVANI = 'ROZSTŘEL ZE SHODY, OPAKOVÁNÍ';
/** Rozjížďka shody, kde jdou znovu jednotky po neplatném pokusu v rozstřelu. */
export const jeOpakovaniRozstrelu = (r: Rozjizdka) => r.typ === 'shoda' && r.nazev === NAZEV_OPAKOVANI;

/** Rozstřel, ke kterému patří rozjížďka shody r pro jednotku: r sám, u opakování poslední rozstřel před ním s touto jednotkou. */
function hlavniRozstrel(s: Soutez, r: Rozjizdka, jednotkaId: string): Rozjizdka {
  if (!jeOpakovaniRozstrelu(r)) return r;
  const pred = s.rozjizdky
    .filter((y) => y.shodaId === r.shodaId && !jeOpakovaniRozstrelu(y) && y.cislo < r.cislo && y.obsazeni.some((o) => o.jednotkaId === jednotkaId))
    .sort((a, b) => b.cislo - a.cislo);
  return pred[0] ?? r;
}

/** Opakování k rozstřelu h: rozjížďky shody, kde jdou znovu jen jednotky právě z tohoto rozstřelu. */
export function opakovaniRozstrelu(s: Soutez, h: Rozjizdka): Rozjizdka[] {
  return s.rozjizdky.filter(
    (y) => y.shodaId === h.shodaId && jeOpakovaniRozstrelu(y) && y.cislo > h.cislo && y.obsazeni.length > 0 && y.obsazeni.every((o) => hlavniRozstrel(s, y, o.jednotkaId).id === h.id),
  );
}

function koloShody(s: Soutez, o: { koloId: string }): Kolo {
  return najdi(s.kola, o.koloId, 'Kolo');
}

/** Pokusy, které lektor porovnává. Po rozstřelu pokusy z posledního rozstřelu dané skupiny. */
export function pokusyProShodu(s: Soutez, o: { koloId: string; kontext: KontextShody; klic: string; vsechny: string[] }, ids: string[]): Record<string, Pokus | null> {
  const out: Record<string, Pokus | null> = {};
  const sh = najdiRozhodnuti(s.shody, o.koloId, o.kontext, o.klic, o.vsechny);
  const rozstrely = sh ? s.rozjizdky.filter((r) => r.shodaId === sh.id) : [];
  const kolo = koloShody(s, o);
  for (const id of ids) {
    let p: Pokus | null = null;
    // Poslední rozstřel, ve kterém byly všechny porovnávané jednotky. Po neplatném pokusu platí jeho opakování.
    for (const r of [...rozstrely].reverse()) {
      if (jeOpakovaniRozstrelu(r) || !ids.every((other) => r.obsazeni.some((x) => x.jednotkaId === other))) continue;
      const kand = pokusVRozstrelu(s, r, sh!, id);
      if (kand && kand.stav === 'zverejneno') {
        p = kand;
        break;
      }
    }
    if (!p) p = pokusProShodu(s, kolo, id);
    out[id] = p;
  }
  return out;
}

export function hodnotyProShodu(s: Soutez, o: { koloId: string; kontext: KontextShody; klic: string; vsechny: string[] }, ids: string[]): Record<string, Hodnoty | null> {
  return Object.fromEntries(Object.entries(pokusyProShodu(s, o, ids)).map(([id, p]) => [id, p ? { ...p.hodnoty } : null]));
}

function zajistiShodu(k: Soutez, o: OtevrenaShoda): Shoda {
  let sh = najdiRozhodnuti(k.shody, o.koloId, o.kontext, o.klic, o.vsechny);
  if (!sh) {
    sh = { id: noveId(), koloId: o.koloId, kontext: o.kontext, klic: o.klic, jednotky: [...o.vsechny], skupiny: [[...o.vsechny]], kroky: [] };
    k.shody.push(sh);
  }
  return sh;
}

function nahradSkupinu(sh: Shoda, pred: string[], vysledek: string[][]) {
  const idx = sh.skupiny.findIndex((g) => g.length === pred.length && g.every((x) => pred.includes(x)));
  if (idx < 0) throw new ChybaPrikazu('Tato shoda už byla rozhodnutá jinak. Obnovte přehled.');
  const plocha = vysledek.flat();
  if (plocha.length !== pred.length || !plocha.every((x) => pred.includes(x))) throw new ChybaPrikazu('Pořadí musí obsahovat právě jednotky ve shodě.');
  sh.skupiny.splice(idx, 1, ...vysledek.filter((g) => g.length > 0));
}

export function rozhodniShodu(
  s: Soutez,
  ctx: Ctx,
  o: OtevrenaShoda,
  poradi: string[],
  parametr: Pole | null,
  poznamka: string,
): Vysledek {
  if (poradi.length !== o.jednotky.length) throw new ChybaPrikazu('Určete pořadí všech jednotek ve shodě.');
  if (!parametr && !poznamka.trim()) throw new ChybaPrikazu('Vyberte parametr, podle kterého lektor rozhodl, nebo napište poznámku.');
  return zmen(s, ctx, (k, h) => {
    const sh = zajistiShodu(k, o);
    const hodnoty = hodnotyProShodu(k, o, o.jednotky);
    nahradSkupinu(sh, o.jednotky, poradi.map((id) => [id]));
    sh.kroky.push({
      typ: 'lektor', skupinaPred: [...o.jednotky], vysledek: poradi.map((id) => [id]), parametr,
      hodnoty: Object.fromEntries(Object.entries(hodnoty).filter(([, v]) => v !== null)) as Record<string, Hodnoty>,
      rozjizdkaId: null, kdo: ctx.kdo, kdy: ctx.ted, poznamka,
    });
    h.push({
      akce: 'SHODA rozhodnuta lektorem',
      objekt: o.jednotky.map((id) => jmeno(k, id)).join(', '),
      puvodni: { skupina: o.jednotky.map((id) => jmeno(k, id)), hodnoty },
      nova: { poradi: poradi.map((id) => jmeno(k, id)), parametr: parametr ? NAZEV_POLE[parametr] : null, poznamka },
    });
  });
}

/** Los při shodě o rozdělení do skupin. O postupu ani o umístění se nelosuje. */
export function rozlosujShodu(s: Soutez, ctx: Ctx, o: OtevrenaShoda): Vysledek {
  if (o.kontext !== 'nasazeni' && o.kontext !== 'semifinale') throw new ChybaPrikazu('Losovat jde jen rozdělení do skupin, ne postup.');
  return rozhodniShodu(s, ctx, o, zamichej([...o.jednotky], ctx.nahoda ?? nahodneCislo), null, 'Los');
}

export function zalozRozstrelZeShody(s: Soutez, ctx: Ctx, o: OtevrenaShoda): Vysledek {
  if (o.jednotky.length > 6) throw new ChybaPrikazu('Rozstřel je nejvýš pro 6 jednotek.');
  const sh0 = najdiRozhodnuti(s.shody, o.koloId, o.kontext, o.klic, o.vsechny);
  if (sh0) {
    const bezi = s.rozjizdky.find((r) => r.shodaId === sh0.id && r.obsazeni.length === o.jednotky.length && o.jednotky.every((id) => r.obsazeni.some((x) => x.jednotkaId === id)) && !sh0.kroky.some((kr) => kr.rozjizdkaId === r.id));
    if (bezi) throw new ChybaPrikazu('Rozstřel pro tuto shodu už je založený.');
  }
  return zmen(s, ctx, (k, h) => {
    const sh = zajistiShodu(k, o);
    const kolo = koloShody(k, o);
    const cislo = Math.max(0, ...k.rozjizdky.filter((y) => y.koloId === kolo.id).map((y) => y.cislo)) + 1;
    const r = novaRozjizdka(k, kolo, cislo, 'ROZSTŘEL ZE SHODY', o.jednotky, 'shoda', sh.id);
    h.push({ akce: 'Založen ROZSTŘEL ZE SHODY (1 minuta, jeden člověk bez střídání)', objekt: o.jednotky.map((id) => jmeno(k, id)).join(', '), puvodni: null, nova: r.nazev });
  });
}

/** Pokus jednotky, který platí pro rozstřel r: její pokus v r, nebo jeho opakování po neplatném pokusu. */
export function pokusVRozstrelu(s: Soutez, r: Rozjizdka, sh: Shoda, id: string): Pokus | undefined {
  const rozjShody = new Set(s.rozjizdky.filter((y) => y.shodaId === sh.id).map((y) => y.id));
  const retez = s.pokusy.filter((x) => x.jednotkaId === id && rozjShody.has(x.rozjizdkaId));
  let i = retez.findIndex((x) => x.rozjizdkaId === r.id);
  if (i < 0) return undefined;
  while (i < retez.length && retez[i].stav === 'neplatny') i++;
  return retez[i];
}

function poradiRozstrelu(s: Soutez, r: Rozjizdka, sh: Shoda): { ucastnici: string[]; vysl: Record<string, Pokus>; skupiny: string[][] } {
  const ucastnici = [...new Set(r.obsazeni.map((o) => o.jednotkaId))];
  // Pokus může být neplatný a opakovaný v jiné rozjížďce stejné shody. Platí jen řetěz opakování
  // od pokusu v této rozjížďce, nikdy pokus z pozdějšího rozstřelu stejné shody.
  const vysl: Record<string, Pokus> = {};
  for (const id of ucastnici) {
    const p = pokusVRozstrelu(s, r, sh, id);
    if (!p || p.stav !== 'zverejneno') throw new ChybaPrikazu('Nejdřív zveřejněte výsledky všech v rozstřelu.');
    vysl[id] = p;
  }
  // V CPR Game rozhoduje zadané místo. Starší rozstřely bez míst se řadí podle procent.
  if (ucastnici.every((id) => (vysl[id].umisteni ?? null) !== null)) {
    return { ucastnici, vysl, skupiny: [...ucastnici].sort((a, b) => vysl[a].umisteni! - vysl[b].umisteni!).map((id) => [id]) };
  }
  const skupiny: string[][] = [];
  const serazene = [...ucastnici].sort((a, b) => (vysl[b].hodnoty.celkem ?? 0) - (vysl[a].hodnoty.celkem ?? 0));
  for (const id of serazene) {
    const posl = skupiny[skupiny.length - 1];
    if (posl && vysl[posl[0]].hodnoty.celkem === vysl[id].hodnoty.celkem) posl.push(id);
    else skupiny.push([id]);
  }
  return { ucastnici, vysl, skupiny };
}

const klicSkupin = (g: string[][]) => g.map((x) => [...x].sort().join(',')).join('|');

/** Znovu sestaví částečné pořadí shody z jejích kroků. Kroky, které už nejdou použít, vrátí jako zrušené. */
function prehrajShodu(sh: Shoda): KrokShody[] {
  let skupiny: string[][] = [[...sh.jednotky]];
  const platne: KrokShody[] = [];
  const zrusene: KrokShody[] = [];
  for (const kr of sh.kroky) {
    const idx = skupiny.findIndex((g) => g.length === kr.skupinaPred.length && g.every((x) => kr.skupinaPred.includes(x)));
    if (idx < 0) {
      zrusene.push(kr);
      continue;
    }
    skupiny = [...skupiny.slice(0, idx), ...kr.vysledek.filter((g) => g.length > 0), ...skupiny.slice(idx + 1)];
    platne.push(kr);
  }
  sh.skupiny = skupiny;
  sh.kroky = platne;
  return zrusene;
}

/** Výsledek rozstřelu: pořadí podle celkového skóre rozstřelu, rovnost zůstává shodou. */
export function potvrdRozstrel(s: Soutez, ctx: Ctx, rozjId: string): Vysledek {
  const r = najdi(s.rozjizdky, rozjId, 'Rozjížďka');
  if (r.typ !== 'shoda' || !r.shodaId) throw new ChybaPrikazu('Nejde o rozstřel ze shody.');
  const sh = najdi(s.shody, r.shodaId, 'Shoda');
  if (sh.kroky.some((kr) => kr.rozjizdkaId === rozjId)) return beze(s);
  const { ucastnici, vysl, skupiny } = poradiRozstrelu(s, r, sh);
  return zmen(s, ctx, (k, h) => {
    const x = najdi(k.shody, sh.id, 'Shoda');
    nahradSkupinu(x, ucastnici, skupiny);
    x.kroky.push({
      typ: 'rozstrel', skupinaPred: ucastnici, vysledek: skupiny, parametr: 'celkem',
      hodnoty: Object.fromEntries(ucastnici.map((id) => [id, { ...vysl[id].hodnoty }])), rozjizdkaId: rozjId, kdo: ctx.kdo, kdy: ctx.ted, poznamka: '',
    });
    // Obrazovka (AUTOMATICKY) krátce ukáže, jak rozstřel dopadl.
    k.obrazovka.vysledekShody = { shodaId: sh.id, krok: x.kroky.length - 1, kdy: ctx.ted };
    h.push({
      akce: skupiny.some((g) => g.length > 1) ? 'Rozstřel ze shody: znovu shoda' : 'Rozstřel ze shody rozhodl',
      objekt: ucastnici.map((id) => jmeno(k, id)).join(', '),
      puvodni: Object.fromEntries(ucastnici.map((id) => [jmeno(k, id), vysl[id].hodnoty.celkem])),
      nova: skupiny.map((g) => g.map((id) => jmeno(k, id))),
    });
  });
}

// ---------- uzavření kola, úpravy plánu za běhu ----------

export function uzavriKolo(s: Soutez, ctx: Ctx, koloId: string): Vysledek {
  const kolo = najdi(s.kola, koloId, 'Kolo');
  if (kolo.stav === 'uzavreno') return beze(s);
  const duvody = coBlokujeUzavreni(s, kolo);
  if (duvody.length > 0) throw new ChybaPrikazu(`Kolo nejde uzavřít. ${duvody.join(' ')}`);
  return zmen(s, ctx, (k, h) => zavriKolo(k, ctx, koloId, h));
}

export function zmenDelkuKola(s: Soutez, ctx: Ctx, koloId: string, delka: number): Vysledek {
  const kolo = najdi(s.kola, koloId, 'Kolo');
  if (kolo.delka === delka) return beze(s);
  const mozne = rucneDelky(kolo.rezimQcpr === 'trenink' ? s.nastaveni.delkyTrenink : s.nastaveni.delkyHra);
  if (!mozne.includes(delka)) throw new ChybaPrikazu(`Povolené délky: ${[...mozne].reverse().join(', ')} min.`);
  if (kolo.stav === 'uzavreno') throw new ChybaPrikazu('Kolo je uzavřené.');
  const rozj = rozjizdkyKola(s, koloId);
  if (rozj.some((r) => stavRozjizdky(s, r) !== 'PRIPRAVENO')) throw new ChybaPrikazu('Kolo už běží, délku nejde změnit.');
  return zmen(s, ctx, (k, h) => {
    const ko = najdi(k.kola, koloId, 'Kolo');
    const pred = ko.delka;
    ko.delka = delka;
    for (const r of k.rozjizdky.filter((x) => x.koloId === koloId && x.typ !== 'shoda')) r.delka = delka;
    h.push({ akce: 'Změna délky pokusu', objekt: ko.nazev, puvodni: pred, nova: delka });
  });
}

/** Délky, které jdou nastavit opravné rozjížďce: stejná jako u kola, nebo kratší. */
export function delkyOpravne(s: Soutez, r: Rozjizdka): number[] {
  const kolo = najdi(s.kola, r.koloId, 'Kolo');
  const mozne = rucneDelky(kolo.rezimQcpr === 'trenink' ? s.nastaveni.delkyTrenink : s.nastaveni.delkyHra);
  return [...new Set([kolo.delka, ...mozne.filter((d) => d < kolo.delka)])];
}

/** Opravná rozjížďka má délku kola. Lektor ji může před vyvoláním zkrátit. */
export function zmenDelkuOpravne(s: Soutez, ctx: Ctx, rozjizdkaId: string, delka: number): Vysledek {
  const r = najdi(s.rozjizdky, rozjizdkaId, 'Rozjížďka');
  if (r.delka === delka) return beze(s);
  if (r.typ !== 'opravna') throw new ChybaPrikazu('Délku jde změnit jen u opravné rozjížďky.');
  if (najdi(s.kola, r.koloId, 'Kolo').stav === 'uzavreno') throw new ChybaPrikazu('Kolo je uzavřené.');
  if (stavRozjizdky(s, r) !== 'PRIPRAVENO') throw new ChybaPrikazu('Rozjížďka už běží, délku nejde změnit.');
  const mozne = delkyOpravne(s, r);
  if (!mozne.includes(delka)) throw new ChybaPrikazu(`Povolené délky: ${[...mozne].reverse().join(', ')} min.`);
  return zmen(s, ctx, (k, h) => {
    najdi(k.rozjizdky, rozjizdkaId, 'Rozjížďka').delka = delka;
    h.push({ akce: 'Změna délky opravné rozjížďky', objekt: r.nazev, puvodni: r.delka, nova: delka });
  });
}

export function vypustKolo(s: Soutez, ctx: Ctx, koloId: string): Vysledek {
  const kolo = najdi(s.kola, koloId, 'Kolo');
  if (kolo.vypusteno) return beze(s);
  if (!kolo.volitelne) throw new ChybaPrikazu('Kvalifikaci, finále ani povinná kola nejde vypustit.');
  if (kolo.stav !== 'planovano') throw new ChybaPrikazu('Kolo už je připravené, nejde vypustit.');
  return zmen(s, ctx, (k, h) => {
    najdi(k.kola, koloId, 'Kolo').vypusteno = true;
    h.push({ akce: 'Volitelné kolo vypuštěno', objekt: kolo.nazev, puvodni: 'v plánu', nova: 'vypuštěno' });
    // Bez 2. pokusu rozhoduje o postupu 1. kvalifikace: shoda na hranici postupu se musí rozhodnout.
    const kv = kolo.druh === 'kval2' ? k.kola.find((x) => x.druh === 'kval' && !x.vypusteno) : undefined;
    if (kv && kv.stav === 'uzavreno') {
      kv.stav = 'pripraveno';
      const duvody = coBlokujeUzavreni(k, kv);
      if (duvody.length === 0) kv.stav = 'uzavreno';
      else {
        kv.uzavreno = null;
        h.push({ akce: 'Kolo znovu otevřeno po vypuštění 2. pokusu', objekt: kv.nazev, puvodni: 'uzavřeno', nova: duvody });
      }
    }
    // Finále už může být odehrané: vypuštěním malého finále pak soutěž končí.
    dokonciSoutez(k, ctx, h);
  });
}

// ---------- obrazovka a nastavení ----------

export function nastavObrazovku(s: Soutez, ctx: Ctx, rezim: RezimObrazovky): Vysledek {
  if (s.obrazovka.rezim === rezim) return beze(s);
  return zmen(s, ctx, (k, h) => {
    h.push({ akce: 'Režim obrazovky', objekt: 'obrazovka', puvodni: k.obrazovka.rezim, nova: rezim });
    k.obrazovka.rezim = rezim;
    if (rezim === 'konecne') k.obrazovka.odhaleno = 0;
    if (rezim === 'los') k.obrazovka.losOd = ctx.ted;
  });
}

/** Zastaví střídání obrazovek mezi koly na té, kterou obrazovka právě ukazuje. */
export function zastavStridani(s: Soutez, ctx: Ctx, rezim: RezimObrazovky): Vysledek {
  if (s.obrazovka.zastaveno === rezim) return beze(s);
  return zmen(s, ctx, (k, h) => {
    k.obrazovka.zastaveno = rezim;
    h.push({ akce: 'Střídání obrazovek zastaveno', objekt: 'obrazovka', puvodni: 'střídá se', nova: NAZEV_REZIMU_OBRAZOVKY[rezim] });
  });
}

/** Znovu spustí střídání obrazovek mezi koly. */
export function spustStridani(s: Soutez, ctx: Ctx): Vysledek {
  if (!s.obrazovka.zastaveno) return beze(s);
  return zmen(s, ctx, (k, h) => {
    h.push({ akce: 'Střídání obrazovek spuštěno', objekt: 'obrazovka', puvodni: k.obrazovka.zastaveno ? NAZEV_REZIMU_OBRAZOVKY[k.obrazovka.zastaveno] : null, nova: 'střídá se' });
    k.obrazovka.zastaveno = null;
  });
}

/** od: kolik bylo odhaleno, když lektor klikl. Dvojklik tak neodhalí dvě místa najednou. */
export function odhalDalsiMisto(s: Soutez, ctx: Ctx, max: number, od?: number): Vysledek {
  if (s.obrazovka.odhaleno >= max) return beze(s);
  if (od !== undefined && s.obrazovka.odhaleno !== od) return beze(s);
  return zmen(s, ctx, (k, h) => {
    k.obrazovka.rezim = 'konecne';
    k.obrazovka.odhaleno += 1;
    h.push({ akce: 'Odhalení konečného pořadí', objekt: 'obrazovka', puvodni: s.obrazovka.odhaleno, nova: k.obrazovka.odhaleno });
  });
}

export function nastavOdhaleni(s: Soutez, ctx: Ctx, n: number): Vysledek {
  if (s.obrazovka.odhaleno === n) return beze(s);
  return zmen(s, ctx, (k) => {
    k.obrazovka.odhaleno = n;
  });
}

export function zmenNastaveni(s: Soutez, ctx: Ctx, zmena: Partial<Nastaveni>): Vysledek {
  if ((zmena.delkyTrenink || zmena.delkyHra) && planPotvrzen(s)) {
    // Seznam povolených délek ovlivní jen další úpravy, plán se nemění.
  }
  if (zmena.semifinaleZpusob && s.losy.some((l) => l.uzamceno)) throw new ChybaPrikazu('Los je uzamčený, způsob nejde změnit.');
  return zmen(s, ctx, (k, h) => {
    const pred: Partial<Nastaveni> = {};
    for (const key of Object.keys(zmena) as (keyof Nastaveni)[]) (pred as Record<string, unknown>)[key] = k.nastaveni[key];
    k.nastaveni = { ...k.nastaveni, ...structuredClone(zmena) };
    h.push({ akce: 'Změna nastavení', objekt: 'nastavení', puvodni: pred, nova: zmena });
    if (k.plan && !k.plan.potvrzeno) prepocitejPlan(k, k.plan.volby);
  });
}

export { koloDruhu };
