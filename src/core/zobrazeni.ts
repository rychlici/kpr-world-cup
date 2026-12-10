// Co ukazuje veřejná obrazovka. Režim AUTOMATICKY sleduje aktuální kolo.
import { rozjizdkaHotova, stavRozjizdky } from './casovac';
import { aktivniKola, slozeniKola } from './poradi';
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
    if (los) return { ...zakl, rezim: 'los', kolo: dalsi };
  }
  if (posledni && dalsi) {
    const sl = slozeniKola(s, dalsi);
    if (sl.ok || sl.potrebujeLos) return { ...zakl, rezim: 'postupujici' };
  }
  return { ...zakl, rezim: 'cekame' };
}
