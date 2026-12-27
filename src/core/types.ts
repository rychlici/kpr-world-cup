// Datový model KPR World Cup.
// Ukládá se jen to, co lektor zadal nebo rozhodl. Pořadí, body, postupy a skluz se počítají.

export type Rezim = 'tymy' | 'jednotlivci';
export type RezimQcpr = 'trenink' | 'hra';
export type Format = 'liga' | 'k12' | 'k24' | 'k24p' | 'k48';
export type DruhKola = 'kval' | 'kval2' | 'hra' | 'boj' | 'rozstrel' | 'semi' | 'male' | 'finale';
export type Pole = 'hloubka' | 'uvolneni' | 'frekvence' | 'poloha';
export const POLE: Pole[] = ['hloubka', 'uvolneni', 'frekvence', 'poloha'];

export interface Nastaveni {
  delkyTrenink: number[];
  delkyHra: number[];
  prechod: number;
  uvod: number;
  vyhlaseni: number;
  rezervaProcent: number;
  pole: Record<RezimQcpr, Record<Pole, boolean>>;
  semifinaleZpusob: 'los' | 'had';
}

export interface Jednotka {
  id: string;
  cislo: number;
  nazev: string;
  clenu: number;
}

export interface PlanKola {
  druh: DruhKola;
  nazev: string;
  rezimQcpr: RezimQcpr;
  delka: number;
  rozjizdek: number;
  volitelne: boolean;
}

export interface VolbyPlanu {
  ligaKol: number;
  kval2: boolean;
  male: boolean | null; // null = automaticky (zařadit, když to jde)
  delkaKval: number | null; // ruční délka, jinak plánovač
  delkaHra: number | null;
  velikosti: number[] | null; // ruční přepis týmů
}

export interface Plan {
  format: Format;
  kola: PlanKola[];
  jadro: number;
  celkem: number;
  rezerva: number;
  volby: VolbyPlanu;
  potvrzeno: number | null;
}

export type StavKola = 'planovano' | 'pripraveno' | 'uzavreno';

export interface Kolo {
  id: string;
  poradi: number;
  druh: DruhKola;
  nazev: string;
  rezimQcpr: RezimQcpr;
  delka: number;
  volitelne: boolean;
  vypusteno: boolean;
  stav: StavKola;
  jednotky: string[];
  skupiny: string[][]; // složení skupin (rozstřely, semifinále) nebo rozjížděk
  uzavreno: { kdy: number; kdo: string } | null;
  /** Malé finále zrušené lektorem (má i `vypusteno`). Výsledky zůstávají uložené, ale nikde se nezveřejní. */
  zruseno?: { kdy: number; duvod: string } | null;
}

export type TypRozjizdky = 'bezna' | 'opravna' | 'shoda';

export interface Obsazeni {
  figurina: number;
  jednotkaId: string;
}

export interface Rozjizdka {
  id: string;
  koloId: string;
  cislo: number;
  typ: TypRozjizdky;
  shodaId: string | null;
  nazev: string;
  delka: number;
  rezimQcpr: RezimQcpr;
  obsazeni: Obsazeni[];
  // Čas pokusu měří jen QCPR. Rozjížďka běží od vyvolání do posledního zveřejněného výsledku.
  // Starší zálohy mohou mít navíc pole casovac, casovace a vynechane, aplikace je nepoužívá.
  vyvolano: number | null;
  ukonceno: number | null; // ruční ukončení, když výsledky nedorazí
}

// nenastoupil: tým pokus neodjel (odstoupil, nedostavil se, odmítl). Nejde znovu, nemá procenta.
export type StavPokusu = 'nezadano' | 'zadano' | 'zverejneno' | 'neplatny' | 'nenastoupil';

export interface Hodnoty {
  celkem: number | null;
  hloubka: number | null;
  uvolneni: number | null;
  frekvence: number | null;
  poloha: number | null;
}

export interface Pokus {
  id: string;
  rozjizdkaId: string;
  jednotkaId: string;
  figurina: number;
  hodnoty: Hodnoty;
  // Místo zadané lektorem v CPR Game (1 = nejlepší v celé skupině). Rozhoduje o pořadí, procenta jsou pak jen doplněk.
  // Starší zálohy ho nemají: tam pořadí určují procenta.
  umisteni?: number | null;
  stav: StavPokusu;
  poznamka: string;
  zverejneno: number | null;
}

export type KontextShody = 'postup' | 'nasazeni' | 'semifinale' | 'finale' | 'liga';

export interface KrokShody {
  typ: 'lektor' | 'rozstrel';
  skupinaPred: string[];
  vysledek: string[][];
  parametr: Pole | 'celkem' | null;
  hodnoty: Record<string, Hodnoty>;
  rozjizdkaId: string | null;
  kdo: string;
  kdy: number;
  poznamka: string;
}

export interface Shoda {
  id: string;
  koloId: string;
  kontext: KontextShody;
  klic: string;
  jednotky: string[];
  skupiny: string[][]; // částečné pořadí, nejlepší první
  kroky: KrokShody[];
}

export interface Los {
  koloId: string;
  zpusob: 'los' | 'had';
  skupiny: string[][];
  uzamceno: number | null;
  kdo: string;
}

export type RezimObrazovky =
  | 'auto'
  | 'uvod'
  | 'plan'
  | 'rozjizdka'
  | 'vysledky'
  | 'postupujici'
  | 'los'
  | 'konecne'
  | 'zpracovani'
  | 'cekame'
  | 'tymy'
  | 'abeceda'
  | 'pravidla'
  | 'pavouk' // cesta do finále
  | 'pavoukMale' // cesta do malého finále (7 až 12 jednotek)
  | 'shoda'; // výsledek rozstřelu ze shody, jen krátce v režimu AUTOMATICKY

export interface StavObrazovky {
  rezim: RezimObrazovky;
  odhaleno: number; // kolik míst konečného pořadí je odhaleno (od 6. místa)
  losOd: number | null; // čas spuštění animace losu
  vyvolana?: { rozjizdkaId: string; kdy: number } | null; // naposledy ručně vyvolaná rozjížďka
  vysledekShody?: { shodaId: string; krok: number; kdy: number } | null; // naposledy potvrzený rozstřel ze shody
  zastaveno?: RezimObrazovky | null; // AUTOMATICKY mezi koly: zastavené střídání obrazovek na této obrazovce
}

export interface Soutez {
  id: string;
  verze: 1;
  rev: number;
  nazev: string;
  vytvoreno: number;
  zmeneno: number;
  rezim: Rezim;
  zkusebni: boolean;
  lektori: [string, string];
  aktivniLektor: 0 | 1;
  casStartu: string | null; // HH:MM
  lidi: number;
  cas: number;
  nastaveni: Nastaveni;
  jednotky: Jednotka[];
  plan: Plan | null;
  kola: Kolo[];
  rozjizdky: Rozjizdka[];
  pokusy: Pokus[];
  shody: Shoda[];
  losy: Los[];
  obrazovka: StavObrazovky;
  kontrolaFigurin: number | null;
  zahajeno: number | null;
  ukonceno: number | null;
  historieSeq: number;
}

export interface ZaznamHistorie {
  soutezId: string;
  seq: number;
  kdy: number;
  kdo: string;
  akce: string;
  objekt: string;
  puvodni: unknown;
  nova: unknown;
}
