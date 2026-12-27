// Plánovač podle bodů 4.2 a 4.3 zadání. Pracuje jen s délkami v minutách.
import { ROZSAH } from './konstanty';
import { DOPORUCENO_V_TYMU, MAX_JEDNOTEK, MAX_V_TYMU, navrhTymu, nejmeneTymu, rozdelVelikosti, varovaniVelkeTymy } from './tymy';
import type { Format, PlanKola, Rezim, VolbyPlanu } from './types';

export interface VstupPlanu {
  lidi: number;
  rezim: Rezim;
  cas: number;
  uvod: number;
  vyhlaseni: number;
  prechod: number;
  rezervaProcent: number;
  delkyTrenink: number[];
  delkyHra: number[];
  volby: VolbyPlanu;
}

export interface Nabidka {
  typ: 'ligaKolo' | 'kval2' | 'male';
  popis: string;
  pridaMinut: number;
  celkemPak: number;
  vejdeSe: boolean;
}

export interface VystupPlanu {
  ok: boolean;
  chyba: string | null;
  jednotek: number;
  velikosti: number[];
  format: Format;
  kola: PlanKola[];
  delkaKval: number;
  delkaHra: number;
  jadro: number;
  rezerva: number;
  celkem: number;
  zbyva: number;
  vejdeSe: boolean;
  chybi: number;
  upravy: string[];
  nabidky: Nabidka[];
  varovani: string[];
  maleZarazeno: boolean;
}

export const vychoziVolby = (): VolbyPlanu => ({
  ligaKol: 3,
  kval2: false,
  male: null,
  delkaKval: null,
  delkaHra: null,
  velikosti: null,
});

export function formatPro(jednotek: number): Format | null {
  if (jednotek >= 2 && jednotek <= 6) return 'liga';
  if (jednotek >= 7 && jednotek <= 12) return 'k12';
  if (jednotek >= 13 && jednotek <= 18) return 'k24';
  if (jednotek >= 19 && jednotek <= 24) return 'k24p';
  if (jednotek >= 25 && jednotek <= MAX_JEDNOTEK) return 'k48';
  return null;
}

const PORADI_FORMATU: Record<Format, number> = { liga: 0, k12: 1, k24: 2, k24p: 3, k48: 4 };

export function celkemSRezervou(jadro: number, rezervaProcent: number): number {
  return Math.ceil((jadro * 100) / (100 - rezervaProcent));
}

/** Délky, které lektor může vybrat ručně: všechny povolené v nastavení (1, 2, 3, 4, 5, 10 min), sestupně. */
export function rucneDelky(povolene: number[]): number[] {
  return [...new Set(povolene)].sort((a, b) => b - a);
}

/** Délky, ze kterých plánovač vybírá sám (doporučený rozsah), sestupně. */
export function moznostiDelky(druh: 'kval' | 'hra', rezim: Rezim, povolene: number[]): number[] {
  const r = ROZSAH[druh];
  const max = rezim === 'jednotlivci' ? Math.min(r.max, ROZSAH.jednotlivciMax) : r.max;
  return [...new Set(povolene)].filter((d) => d >= r.min && d <= max).sort((a, b) => b - a);
}

/** Kolik týmů je v které kvalifikační rozjížďce (vyrovnané, nejvýš 6). */
export function velikostiRozjizdek(jednotek: number): number[] {
  const pocet = Math.ceil(jednotek / 6);
  const zaklad = Math.floor(jednotek / pocet);
  const zbytek = jednotek % pocet;
  return Array.from({ length: pocet }, (_, r) => (r < zbytek ? zaklad + 1 : zaklad));
}

/**
 * Kolik bojů o postup se opravdu hraje (19 až 24): boj pátých a boj šestých z kvalifikačních rozjížděk.
 * Kdo je v boji sám, postupuje bez boje, takový boj se neplánuje. Rozjížďky jsou vyrovnané jako v aplikaci.
 */
export function pocetBoju(jednotek: number): number {
  const velikosti = velikostiRozjizdek(jednotek);
  const patych = velikosti.filter((v) => v >= 5).length;
  const sestych = velikosti.filter((v) => v >= 6).length;
  return (patych > 1 ? 1 : 0) + (sestych > 1 ? 1 : 0);
}

export function sestavKola(
  format: Format,
  jednotek: number,
  volby: VolbyPlanu,
  sMalym: boolean,
  dK: number,
  dH: number,
): PlanKola[] {
  const kvalRozj = Math.ceil(jednotek / 6);
  const kola: PlanKola[] = [];
  if (format === 'liga') {
    const pocet = Math.max(2, volby.ligaKol);
    kola.push({ druh: 'kval', nazev: '1. KOLO: KVALIFIKACE', rezimQcpr: 'trenink', delka: dK, rozjizdek: 1, volitelne: false });
    for (let i = 2; i < pocet; i++) {
      kola.push({ druh: 'hra', nazev: `${i}. KOLO`, rezimQcpr: 'hra', delka: dH, rozjizdek: 1, volitelne: true });
    }
    kola.push({ druh: 'finale', nazev: `${pocet}. KOLO: FINÁLE`, rezimQcpr: 'hra', delka: dH, rozjizdek: 1, volitelne: false });
    return kola;
  }
  kola.push({ druh: 'kval', nazev: 'KVALIFIKACE', rezimQcpr: 'trenink', delka: dK, rozjizdek: kvalRozj, volitelne: false });
  if (volby.kval2 && format !== 'k24p') {
    kola.push({ druh: 'kval2', nazev: 'KVALIFIKACE, 2. POKUS', rezimQcpr: 'trenink', delka: dK, rozjizdek: kvalRozj, volitelne: true });
  }
  if (format === 'k24p') {
    kola.push({ druh: 'boj', nazev: 'BOJE O POSTUP', rezimQcpr: 'hra', delka: dH, rozjizdek: pocetBoju(jednotek), volitelne: false });
  }
  if (format === 'k48' || format === 'k24p') {
    kola.push({ druh: 'rozstrel', nazev: 'ROZSTŘELY', rezimQcpr: 'hra', delka: dH, rozjizdek: 3, volitelne: false });
  }
  if (format === 'k24' || format === 'k24p' || format === 'k48') {
    kola.push({ druh: 'semi', nazev: 'SEMIFINÁLE', rezimQcpr: 'hra', delka: dH, rozjizdek: 2, volitelne: false });
  }
  if (format === 'k12' && sMalym) {
    kola.push({ druh: 'male', nazev: 'MALÉ FINÁLE', rezimQcpr: 'hra', delka: dH, rozjizdek: 1, volitelne: true });
  }
  kola.push({ druh: 'finale', nazev: 'FINÁLE', rezimQcpr: 'hra', delka: dH, rozjizdek: 1, volitelne: false });
  return kola;
}

export function jadroPlanu(kola: PlanKola[], uvod: number, vyhlaseni: number, prechod: number): number {
  return uvod + vyhlaseni + kola.reduce((s, k) => s + k.rozjizdek * (k.delka + prechod), 0);
}

function prazdnyVystup(chyba: string, varovani: string[] = []): VystupPlanu {
  return {
    ok: false, chyba, jednotek: 0, velikosti: [], format: 'liga', kola: [], delkaKval: 0, delkaHra: 0,
    jadro: 0, rezerva: 0, celkem: 0, zbyva: 0, vejdeSe: false, chybi: 0, upravy: [], nabidky: [], varovani, maleZarazeno: false,
  };
}

interface Varianta {
  kola: PlanKola[];
  dK: number;
  dH: number;
  jadro: number;
  celkem: number;
  sMalym: boolean;
}

function hledejVariantu(
  v: VstupPlanu,
  format: Format,
  jednotek: number,
  moznK: number[],
  moznH: number[],
): { nejlepsi: Varianta | null; minimalni: Varianta; vychozi: Varianta } {
  const lzeMale = format === 'k12' && jednotek - 6 >= 2;
  const maleVolby = v.volby.male;
  const struktury: boolean[] = [];
  if (lzeMale && maleVolby !== false) {
    struktury.push(true);
    if (maleVolby === null) struktury.push(false); // automatické malé finále lze vypustit
  } else {
    struktury.push(false);
  }
  const radaK = v.volby.delkaKval !== null ? [v.volby.delkaKval] : moznK;
  const radaH = v.volby.delkaHra !== null ? [v.volby.delkaHra] : moznH;
  // Pořadí zkracování: nejdřív CPR Game, pak kvalifikace.
  const kroky: [number, number][] = [];
  for (const h of radaH) kroky.push([radaK[0], h]);
  for (const k of radaK.slice(1)) kroky.push([k, radaH[radaH.length - 1]]);

  const spocti = (sMalym: boolean, dK: number, dH: number): Varianta => {
    const kola = sestavKola(format, jednotek, v.volby, sMalym, dK, dH);
    const jadro = jadroPlanu(kola, v.uvod, v.vyhlaseni, v.prechod);
    return { kola, dK, dH, jadro, celkem: celkemSRezervou(jadro, v.rezervaProcent), sMalym };
  };
  const vychozi = spocti(struktury[0], kroky[0][0], kroky[0][1]);
  let minimalni = vychozi;
  for (const sMalym of struktury) {
    for (const [dK, dH] of kroky) {
      const var_ = spocti(sMalym, dK, dH);
      if (var_.celkem <= v.cas) return { nejlepsi: var_, minimalni: var_, vychozi };
      if (var_.celkem < minimalni.celkem) minimalni = var_;
    }
  }
  return { nejlepsi: null, minimalni, vychozi };
}

export function naplanuj(v: VstupPlanu): VystupPlanu {
  const varovani: string[] = [];
  let velikosti: number[];
  let rucne = false;
  if (v.volby.velikosti && v.volby.velikosti.length > 0) {
    velikosti = [...v.volby.velikosti];
    rucne = true;
    if (velikosti.some((x) => !Number.isInteger(x) || x < 1 || x > MAX_V_TYMU)) {
      return prazdnyVystup(`Velikost týmu musí být 1 až ${MAX_V_TYMU} lidí.`);
    }
    if (Math.max(...velikosti) - Math.min(...velikosti) > 1) {
      varovani.push('Týmy se liší o více než jednoho člověka.');
    }
    const velke = varovaniVelkeTymy(velikosti.map((x, i) => (x > DOPORUCENO_V_TYMU ? i + 1 : 0)).filter(Boolean));
    if (velke) varovani.push(velke);
  } else if (v.rezim === 'jednotlivci') {
    if (!Number.isInteger(v.lidi) || v.lidi < 2) return prazdnyVystup('Soutěž potřebuje aspoň 2 soutěžící.');
    if (v.lidi > MAX_JEDNOTEK) {
      return prazdnyVystup(`Jednotlivců může být nejvýš ${MAX_JEDNOTEK}. Zvolte režim týmy.`);
    }
    velikosti = Array(v.lidi).fill(1);
  } else {
    const n = navrhTymu(v.lidi);
    if (!n) return prazdnyVystup('Na týmy je potřeba aspoň 4 lidí. Zvolte režim jednotlivci.');
    velikosti = n.velikosti;
    varovani.push(...n.varovani);
  }
  const jednotek = velikosti.length;
  const format = formatPro(jednotek);
  if (!format) return prazdnyVystup(`Počet soutěžních jednotek musí být 2 až ${MAX_JEDNOTEK}.`, varovani);

  const moznK = moznostiDelky('kval', v.rezim, v.delkyTrenink);
  const moznH = moznostiDelky('hra', v.rezim, v.delkyHra);
  if (moznK.length === 0) return prazdnyVystup('V nastavení není povolená žádná délka pokusu pro Trénink v rozsahu 2 až 5 min.');
  if (moznH.length === 0) return prazdnyVystup('V nastavení není povolená žádná délka pokusu pro CPR Game v rozsahu 2 až 4 min.');
  for (const [d, mozn, co] of [
    [v.volby.delkaKval, rucneDelky(v.delkyTrenink), 'kvalifikace'],
    [v.volby.delkaHra, rucneDelky(v.delkyHra), 'dalších kol'],
  ] as const) {
    if (d !== null && !mozn.includes(d)) {
      return prazdnyVystup(`Délka pokusu ${co} ${d} min není povolená (${[...mozn].reverse().join(', ')} min).`);
    }
  }

  const upravy: string[] = [];
  let h = hledejVariantu(v, format, jednotek, moznK, moznH);
  let pouzitFormat = format;
  let pouzitVelikosti = velikosti;

  if (!h.nejlepsi && v.rezim === 'tymy' && !rucne) {
    const min = nejmeneTymu(v.lidi);
    const f2 = min ? formatPro(min) : null;
    if (min && f2 && PORADI_FORMATU[f2] < PORADI_FORMATU[format]) {
      const h2 = hledejVariantu(v, f2, min, moznK, moznH);
      if (h2.nejlepsi) {
        h = h2;
        pouzitFormat = f2;
        pouzitVelikosti = rozdelVelikosti(v.lidi, min);
        upravy.push(`Jednodušší formát: ${min} týmů místo ${jednotek}, aby se soutěž vešla do času.`);
      }
    }
  }

  const zvolena = h.nejlepsi ?? h.minimalni;
  const jedn = pouzitVelikosti.length;
  if (zvolena.dH < h.vychozi.dH) upravy.push(`Pokusy CPR Game zkráceny na ${zvolena.dH} min.`);
  if (zvolena.dK < h.vychozi.dK) upravy.push(`Pokusy v kvalifikaci zkráceny na ${zvolena.dK} min.`);
  if (h.vychozi.sMalym && !zvolena.sMalym) upravy.push('Malé finále vypuštěno, nevejde se do času.');

  const vejdeSe = zvolena.celkem <= v.cas;
  const nabidky: Nabidka[] = [];
  if (vejdeSe) {
    const pridej = (typ: Nabidka['typ'], popis: string, minut: number) => {
      const celkemPak = celkemSRezervou(zvolena.jadro + minut, v.rezervaProcent);
      nabidky.push({ typ, popis, pridaMinut: celkemPak - zvolena.celkem, celkemPak, vejdeSe: celkemPak <= v.cas });
    };
    if (pouzitFormat === 'liga') {
      pridej('ligaKolo', 'Přidat další kolo CPR Game', zvolena.dH + v.prechod);
    } else {
      if (!v.volby.kval2 && pouzitFormat !== 'k24p') {
        pridej('kval2', 'Přidat druhý kvalifikační pokus, počítá se lepší výsledek', Math.ceil(jedn / 6) * (zvolena.dK + v.prechod));
      }
      if (pouzitFormat === 'k12' && jedn - 6 >= 2 && !zvolena.sMalym) {
        pridej('male', `Přidat malé finále o 7. až ${jedn}. místo`, zvolena.dH + v.prechod);
      }
    }
  }

  return {
    ok: true,
    chyba: null,
    jednotek: jedn,
    velikosti: pouzitVelikosti,
    format: pouzitFormat,
    kola: zvolena.kola,
    delkaKval: zvolena.dK,
    delkaHra: zvolena.dH,
    jadro: zvolena.jadro,
    rezerva: zvolena.celkem - zvolena.jadro,
    celkem: zvolena.celkem,
    zbyva: v.cas - zvolena.celkem,
    vejdeSe,
    chybi: vejdeSe ? 0 : zvolena.celkem - v.cas,
    upravy,
    nabidky,
    varovani,
    maleZarazeno: zvolena.sMalym,
  };
}

/** Kolik kol CPR Game navíc se v lize ještě vejde. */
export function kolikKolNavic(p: VystupPlanu, v: VstupPlanu): number {
  if (p.format !== 'liga' || !p.vejdeSe) return 0;
  let n = 0;
  while (celkemSRezervou(p.jadro + (n + 1) * (p.delkaHra + v.prechod), v.rezervaProcent) <= v.cas) n++;
  return n;
}
