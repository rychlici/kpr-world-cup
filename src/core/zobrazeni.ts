// Co ukazuje veřejná obrazovka. Režim AUTOMATICKY sleduje aktuální kolo.
import { rozjizdkaHotova, stavRozjizdky } from './casovac';
import { aktivniKola, koloDruhu, losSedi, slozeniKola } from './poradi';
import { casovaOsa } from './skluz';
import { cerstvyVysledekRozstrelu } from './rozstrel';
import type { Kolo, Rozjizdka, RezimObrazovky, Soutez } from './types';

export type RezimZobrazeni = Exclude<RezimObrazovky, 'auto'>;

export interface Zobrazeni {
  rezim: RezimZobrazeni;
  kolo: Kolo | null;
  rozjizdka: Rozjizdka | null;
  naRade: Rozjizdka | null;
  postupKolo: Kolo | null; // kolo, ze kterého se postupuje
}

export const NAZEV_REZIMU_OBRAZOVKY: Record<RezimObrazovky, string> = {
  auto: 'AUTOMATICKY',
  uvod: 'ÚVODNÍ OBRAZOVKA',
  plan: 'PLÁN SOUTĚŽE',
  rozjizdka: 'AKTUÁLNÍ ROZJÍŽĎKA',
  vysledky: 'VÝSLEDKY KOLA',
  postupujici: 'ROZDĚLENÍ K FIGURÍNÁM',
  los: 'LOSOVÁNÍ SEMIFINÁLE',
  konecne: 'KONEČNÉ POŘADÍ',
  zpracovani: 'VÝSLEDKY SE ZPRACOVÁVAJÍ',
  cekame: 'ČEKÁME NA DALŠÍ KOLO',
  tymy: 'ROZDĚLENÍ DO TÝMŮ',
  abeceda: 'JMÉNA PODLE ABECEDY',
  pravidla: 'PRAVIDLA SOUTĚŽE',
  pavouk: 'CESTA DO FINÁLE',
  pavoukMale: 'CESTA DO MALÉHO FINÁLE',
  shoda: 'VÝSLEDEK ROZSTŘELU ZE SHODY',
};

export { rozjizdkaHotova };

export function aktualniRozjizdky(s: Soutez): { aktualni: Rozjizdka | null; naRade: Rozjizdka | null } {
  // Vyvolaná rozjížďka běží, dokud nejsou zveřejněné všechny výsledky. Čas měří QCPR.
  const otevrene = s.rozjizdky
    .filter((r) => r.vyvolano !== null && stavRozjizdky(s, r) !== 'DOKONCENO')
    .sort((a, b) => (a.vyvolano ?? 0) - (b.vyvolano ?? 0));
  // Ručně vyvolaná rozjížďka má přednost: dokud není hotová, nebo když ji lektor vyvolal až po posledním zveřejnění.
  const v = s.obrazovka.vyvolana;
  const vr = v ? s.rozjizdky.find((r) => r.id === v.rozjizdkaId) ?? null : null;
  const koloVr = vr ? s.kola.find((k) => k.id === vr.koloId) : null;
  const posledniZverejneni = vr ? Math.max(0, ...s.pokusy.filter((p) => p.rozjizdkaId === vr.id).map((p) => p.zverejneno ?? 0)) : 0;
  const preferovana = vr && koloVr?.stav === 'pripraveno' && (!rozjizdkaHotova(s, vr) || v!.kdy > posledniZverejneni) ? vr : null;
  const aktualni = preferovana ?? otevrene[0] ?? null;
  const naRade = otevrene.find((r) => r.id !== aktualni?.id && (r.vyvolano ?? 0) > (aktualni?.vyvolano ?? 0)) ?? null;
  return { aktualni, naRade };
}

export function aktualniKolo(s: Soutez): Kolo | null {
  const kola = aktivniKola(s);
  return kola.find((k) => k.stav === 'pripraveno') ?? null;
}

export function posledniUzavreneKolo(s: Soutez): Kolo | null {
  const kola = aktivniKola(s).filter((k) => k.stav === 'uzavreno');
  return kola[kola.length - 1] ?? null;
}

export function dalsiKolo(s: Soutez): Kolo | null {
  return aktivniKola(s).find((k) => k.stav === 'planovano') ?? null;
}

/** Index řádku, pod kterým je hranice postupu (počet postupujících), nebo null. */
export function hranicePostupu(s: Soutez, k: Kolo): number | null {
  const f = s.plan?.format;
  if (!f || f === 'liga') return null;
  if (k.druh === 'rozstrel') return 4;
  if (k.druh === 'boj') return 1;
  if (k.druh === 'kval' && f === 'k24p') return 4;
  if (k.druh === 'semi') return 3;
  if ((k.druh === 'kval' || k.druh === 'kval2') && !(k.druh === 'kval' && aktivniKola(s).some((x) => x.druh === 'kval2'))) {
    // 7 až 12: první 3 z každé rozjížďky, 13 až 18: první 4 z každé rozjížďky, 25 až 48: 18 nejlepších celkem.
    return f === 'k12' ? 3 : f === 'k24' ? 4 : 18;
  }
  return null;
}

export function urciZobrazeni(s: Soutez, ted: number): Zobrazeni {
  const { aktualni, naRade } = aktualniRozjizdky(s);
  const kolo = aktualniKolo(s);
  const posledni = posledniUzavreneKolo(s);
  const vysledkoveKolo = kolo ?? posledni;
  const zakl = { kolo: vysledkoveKolo, rozjizdka: aktualni, naRade, postupKolo: posledni };
  const rezim = s.obrazovka.rezim;
  if (rezim !== 'auto') {
    if (rezim === 'rozjizdka' && !aktualni) {
      // Ukaž poslední vyvolanou rozjížďku, aby obrazovka nebyla prázdná.
      const posl = [...s.rozjizdky].filter((r) => r.vyvolano !== null).sort((a, b) => (b.vyvolano ?? 0) - (a.vyvolano ?? 0))[0] ?? null;
      return { ...zakl, rezim, rozjizdka: posl };
    }
    return { ...zakl, rezim };
  }
  if (!s.plan?.potvrzeno || !s.kola.some((k) => k.stav !== 'planovano')) return { ...zakl, rezim: 'uvod' };
  if (cerstvyVysledekRozstrelu(s, ted)) return { ...zakl, rezim: 'shoda' };
  if (s.ukonceno) return { ...zakl, rezim: 'zpracovani' };
  if (aktualni) return { ...zakl, rezim: 'rozjizdka' };
  if (kolo) {
    const maVysledky = s.pokusy.some((p) => p.stav === 'zverejneno' && s.rozjizdky.some((r) => r.id === p.rozjizdkaId && r.koloId === kolo.id));
    return { ...zakl, rezim: maVysledky ? 'vysledky' : 'cekame' };
  }
  const dalsi = dalsiKolo(s);
  if (dalsi?.druh === 'semi') {
    const los = s.losy.find((l) => l.koloId === dalsi.id);
    // Starý los (po opravě se změnili postupující) se neukazuje.
    if (los && losSedi(los, slozeniKola(s, dalsi).kandidatiLosu)) return { ...zakl, rezim: 'los', kolo: dalsi };
  }
  if (posledni && dalsi) {
    const sl = slozeniKola(s, dalsi);
    if (sl.ok || sl.potrebujeLos) return { ...zakl, rezim: stridaniMeziKoly(s, ted) };
  }
  return { ...zakl, rezim: 'cekame' };
}

/** Jak dlouho je mezi koly vidět jedna obrazovka, než se vystřídá další. */
export const STRIDANI_MS = 15_000;

/** Obrazovky, které se mezi koly střídají: pavouk, případně pavouk malého finále, a rozdělení k figurínám. */
export function obrazovkyMeziKoly(s: Soutez): RezimZobrazeni[] {
  if (!s.plan || s.plan.format === 'liga') return ['postupujici'];
  const out: RezimZobrazeni[] = ['pavouk'];
  if (maPavoukMale(s)) out.push('pavoukMale');
  out.push('postupujici');
  return out;
}

/** Pavouk malého finále má smysl jen u 7 až 12 jednotek, když se malé finále hraje. */
export function maPavoukMale(s: Soutez): boolean {
  return s.plan?.format === 'k12' && !!koloDruhu(s, 'male');
}

/** Na které obrazovce zastavené střídání stojí (pavouk malého finále, který už neplatí, je pavouk), nebo null. */
export function zastavenoNa(s: Soutez): RezimZobrazeni | null {
  const z = s.obrazovka.zastaveno;
  if (!z || z === 'auto') return null;
  const moznosti = obrazovkyMeziKoly(s);
  if (moznosti.includes(z)) return z;
  if (z === 'pavoukMale' && moznosti.includes('pavouk')) return 'pavouk';
  return moznosti[moznosti.length - 1];
}

function stridaniMeziKoly(s: Soutez, ted: number): RezimZobrazeni {
  const moznosti = obrazovkyMeziKoly(s);
  return zastavenoNa(s) ?? moznosti[Math.floor(ted / STRIDANI_MS) % moznosti.length];
}

/** Jsme v AUTOMATICKY mezi koly, kde se obrazovky střídají (nebo by střídaly, kdyby nebylo zastaveno)? */
export function mezikoliSeStridanim(s: Soutez, ted: number): boolean {
  if (s.obrazovka.rezim !== 'auto') return false;
  const moznosti = obrazovkyMeziKoly(s);
  return moznosti.length > 1 && moznosti.includes(urciZobrazeni(s, ted).rezim);
}

/** Střídají se teď obrazovky mezi koly (AUTOMATICKY, mezi koly, nezastaveno)? */
export function stridaniBezi(s: Soutez, ted: number): boolean {
  return !s.obrazovka.zastaveno && mezikoliSeStridanim(s, ted);
}

/**
 * Začátek každého kola: čas podle času startu, jinak minuta od začátku soutěže („+12 MIN“).
 * Po zahájení se odehrané rozjížďky berou podle skutečného času a další kola se posunou za ně.
 */
export function zacatkyKol(s: Soutez): Record<string, string> {
  const n = s.nastaveni;
  const t0 = s.zahajeno;
  const min: Record<string, number> = {};
  let acc = n.uvod;
  for (const krok of casovaOsa(s)) {
    const start = t0 && krok.zacatek !== null ? (krok.zacatek - t0) / 60000 : acc;
    if (!(krok.koloId in min)) min[krok.koloId] = start;
    const konec = t0 && krok.konec !== null ? (krok.konec - t0) / 60000 : start + krok.delka;
    acc = Math.max(acc, konec + n.prechod);
  }
  const out: Record<string, string> = {};
  for (const [id, m] of Object.entries(min)) {
    // Po zahájení se počítá od skutečného startu: čas startu se posune o to, o kolik později se začalo.
    const posun = t0 && s.casStartu ? zpozdeniStartu(s.casStartu, t0) : 0;
    out[id] = s.casStartu ? pricti(s.casStartu, m + posun) : `+${Math.round(m)} MIN`;
  }
  return out;
}

/** O kolik minut po plánovaném čase startu se skutečně zahájilo (místní čas, nejvýš 12 hodin, jinak 0). */
function zpozdeniStartu(hhmm: string, t0: number): number {
  const d = new Date(t0);
  const [h, m] = hhmm.split(':').map(Number);
  let rozdil = d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60 - (h * 60 + m);
  if (rozdil < -12 * 60) rozdil += 24 * 60;
  if (rozdil > 12 * 60) rozdil -= 24 * 60;
  return Math.abs(rozdil) <= 12 * 60 && rozdil > 0 ? rozdil : 0;
}

/** Zastávky na časové ose pravidel: kola soutěže, před potvrzením plánu kola z návrhu plánu. 2. pokus kvalifikace je s kvalifikací jedna zastávka. */
export function osaPravidel(s: Soutez): { id: string; nazev: string; druh: Kolo['druh']; cas: string | null }[] {
  const liga = s.plan?.format === 'liga';
  const nazev = (druh: Kolo['druh'], n: string) => (druh === 'kval' && !liga ? 'KVALIFIKACE' : n);
  const kola = aktivniKola(s);
  if (kola.length > 0) {
    const casy = zacatkyKol(s);
    return kola.filter((k) => k.druh !== 'kval2').map((k) => ({ id: k.id, nazev: nazev(k.druh, k.nazev), druh: k.druh, cas: casy[k.id] ?? null }));
  }
  if (!s.plan) return [];
  const n = s.nastaveni;
  let acc = n.uvod;
  const out: { id: string; nazev: string; druh: Kolo['druh']; cas: string | null }[] = [];
  s.plan.kola.forEach((k, i) => {
    if (k.druh !== 'kval2') out.push({ id: `plan-${i}`, nazev: nazev(k.druh, k.nazev), druh: k.druh, cas: s.casStartu ? pricti(s.casStartu, acc) : `+${acc} MIN` });
    acc += k.rozjizdek * (k.delka + n.prechod);
  });
  return out;
}

function pricti(hhmm: string, minut: number): string {
  const [h, m] = hhmm.split(':').map(Number);
  const t = (h * 60 + m + Math.round(minut)) % (24 * 60);
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}
