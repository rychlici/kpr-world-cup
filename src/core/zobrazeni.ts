// Co ukazuje veřejná obrazovka. Režim AUTOMATICKY sleduje aktuální kolo.
import { stavRozjizdky } from './casovac';
import { aktivniKola, slozeniKola } from './poradi';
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
  postupujici: 'POSTUPUJÍCÍ',
  los: 'LOSOVÁNÍ SEMIFINÁLE',
  konecne: 'KONEČNÉ POŘADÍ',
  zpracovani: 'VÝSLEDKY SE ZPRACOVÁVAJÍ',
  cekame: 'ČEKÁME NA DALŠÍ KOLO',
  tymy: 'ROZDĚLENÍ DO TÝMŮ',
  abeceda: 'JMÉNA PODLE ABECEDY',
};

/** Rozjížďka je hotová, když jsou všechny pokusy zveřejněné nebo neplatné. */
export function rozjizdkaHotova(s: Soutez, r: Rozjizdka): boolean {
  const p = s.pokusy.filter((x) => x.rozjizdkaId === r.id);
  return p.length > 0 && p.every((x) => x.stav === 'zverejneno' || x.stav === 'neplatny');
}

export function aktualniRozjizdky(s: Soutez, ted: number): { aktualni: Rozjizdka | null; naRade: Rozjizdka | null } {
  const otevrene = s.rozjizdky.filter((r) => r.vyvolano !== null && !rozjizdkaHotova(s, r));
  const bezici = otevrene.filter((r) => stavRozjizdky(r, ted) !== 'PRIPRAVENO').sort((a, b) => (a.vyvolano ?? 0) - (b.vyvolano ?? 0));
  const cekajici = otevrene.filter((r) => stavRozjizdky(r, ted) === 'PRIPRAVENO').sort((a, b) => (a.vyvolano ?? 0) - (b.vyvolano ?? 0));
  // Ručně vyvolaná rozjížďka má přednost: dokud není hotová, nebo když ji lektor vyvolal až po posledním zveřejnění.
  const v = s.obrazovka.vyvolana;
  const vr = v ? s.rozjizdky.find((r) => r.id === v.rozjizdkaId) ?? null : null;
  const koloVr = vr ? s.kola.find((k) => k.id === vr.koloId) : null;
  const posledniZverejneni = vr ? Math.max(0, ...s.pokusy.filter((p) => p.rozjizdkaId === vr.id).map((p) => p.zverejneno ?? 0)) : 0;
  const preferovana = vr && koloVr?.stav === 'pripraveno' && (!rozjizdkaHotova(s, vr) || v!.kdy > posledniZverejneni) ? vr : null;
  const aktualni = preferovana ?? bezici[0] ?? cekajici[0] ?? null;
  const naRade = cekajici.find((r) => r.id !== aktualni?.id) ?? null;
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
    return f === 'k12' ? 6 : f === 'k24' ? 12 : 18;
  }
  return null;
}

export function urciZobrazeni(s: Soutez, ted: number): Zobrazeni {
  const { aktualni, naRade } = aktualniRozjizdky(s, ted);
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
  if (s.ukonceno) return { ...zakl, rezim: 'zpracovani' };
  if (aktualni) return { ...zakl, rezim: 'rozjizdka' };
  if (kolo) {
    const maVysledky = s.pokusy.some((p) => p.stav === 'zverejneno' && s.rozjizdky.some((r) => r.id === p.rozjizdkaId && r.koloId === kolo.id));
    return { ...zakl, rezim: maVysledky ? 'vysledky' : 'cekame' };
  }
  const dalsi = dalsiKolo(s);
  if (dalsi?.druh === 'semi') {
    const los = s.losy.find((l) => l.koloId === dalsi.id);
    if (los) return { ...zakl, rezim: 'los', kolo: dalsi };
  }
  if (posledni && dalsi) {
    const sl = slozeniKola(s, dalsi);
    if (sl.ok || sl.potrebujeLos) return { ...zakl, rezim: 'postupujici' };
  }
  return { ...zakl, rezim: 'cekame' };
}
