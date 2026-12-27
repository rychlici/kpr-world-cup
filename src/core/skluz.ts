// Skluz: porovnání skutečného průběhu s plánem, měření přechodů a návrh úprav.
import { casyRozjizdky, stavRozjizdky } from './casovac';
import { moznostiDelky, rucneDelky } from './planovac';
import { aktivniKola, rozjizdkyKola } from './poradi';
import type { Kolo, Soutez } from './types';

export interface KrokCasu {
  koloId: string;
  nazev: string;
  delka: number;
  zacatek: number | null;
  konec: number | null;
}

export interface Uprava {
  typ: 'zkratit' | 'vypustit' | 'prodlouzit';
  koloId: string;
  nazev: string;
  z: number;
  na: number;
  usetri: number; // o kolik minut se soutěž zkrátí (u prodloužení o kolik se prodlouží)
}

/** Kolik minut nechat volných, i když je čas navíc (vyhlášení a nečekané zdržení). */
export const REZERVA_PRODLOUZENI = 5;
/** Nejdelší pokus, který aplikace sama navrhne: finále týmů 10 min, ostatní kola CPR Game 5 min. */
export const PRODLOUZENI_MAX = { finale: 10, ostatni: 5 };

export interface Skluz {
  zahajeno: boolean;
  skluzMin: number; // kladný = pozadu, záporný = napřed
  odhadKonceMin: number; // od zahájení
  planKonceMin: number; // jádro plánu bez rezervy
  casMin: number;
  rezervaMin: number;
  prechodMeren: number | null;
  prechodPlan: number;
  pres: number; // o kolik odhad přesahuje čas na soutěž
  navrh: Uprava[];
  navrhStaci: boolean;
  volno: number; // o kolik minut skončí soutěž dřív, než je čas
  prodlouzeni: Uprava[];
}

function planovanychRozjizdek(s: Soutez, k: Kolo): number {
  if (k.stav !== 'planovano') return rozjizdkyKola(s, k.id).length;
  return s.plan?.kola.find((p) => p.druh === k.druh)?.rozjizdek ?? 1;
}

export function casovaOsa(s: Soutez): KrokCasu[] {
  const out: KrokCasu[] = [];
  const kola = aktivniKola(s);
  // Finále se může hrát před malým finále: v ose jdou tak, jak opravdu začaly.
  const zacatekKola = (k: Kolo) => Math.min(...rozjizdkyKola(s, k.id).map((r) => casyRozjizdky(s, r).zacatek ?? Infinity));
  const im = kola.findIndex((k) => k.druh === 'male');
  const fi = kola.findIndex((k) => k.druh === 'finale');
  if (im >= 0 && fi === im + 1 && zacatekKola(kola[fi]) < zacatekKola(kola[im])) [kola[im], kola[fi]] = [kola[fi], kola[im]];
  for (const k of kola) {
    if (k.stav === 'planovano') {
      for (let i = 0; i < planovanychRozjizdek(s, k); i++) out.push({ koloId: k.id, nazev: k.nazev, delka: k.delka, zacatek: null, konec: null });
    } else {
      for (const r of rozjizdkyKola(s, k.id).sort((a, b) => a.cislo - b.cislo)) {
        const c = casyRozjizdky(s, r);
        out.push({ koloId: k.id, nazev: r.nazev, delka: r.delka, zacatek: c.zacatek, konec: c.konec });
      }
    }
  }
  return out;
}

export function spocitejSkluz(s: Soutez, ted: number): Skluz {
  const n = s.nastaveni;
  const planJadro = s.plan?.jadro ?? 0;
  const zaklad: Skluz = {
    zahajeno: !!s.zahajeno, skluzMin: 0, odhadKonceMin: planJadro, planKonceMin: planJadro, casMin: s.cas,
    rezervaMin: Math.max(0, s.cas - planJadro), prechodMeren: null, prechodPlan: n.prechod, pres: 0, navrh: [], navrhStaci: true,
    volno: 0, prodlouzeni: [],
  };
  if (!s.zahajeno || !s.plan) return zaklad;
  const osa = casovaOsa(s);
  const t0 = s.zahajeno;
  const minut = (ms: number) => ms / 60000;

  // Plánované začátky.
  const planStart: number[] = [];
  let acc = n.uvod;
  for (const krok of osa) {
    planStart.push(acc);
    acc += krok.delka + n.prechod;
  }

  // Měřené přechody: od konce jedné rozjížďky do startu další.
  const prechody: number[] = [];
  for (let i = 1; i < osa.length; i++) {
    const a = osa[i - 1];
    const b = osa[i];
    if (a.konec !== null && b.zacatek !== null && b.zacatek >= a.konec) prechody.push(minut(b.zacatek - a.konec));
  }
  const prechodMeren = prechody.length >= 2 ? prechody.reduce((x, y) => x + y, 0) / prechody.length : null;
  const prechod = prechodMeren ?? n.prechod;

  // Odhad konce: teď + zbytek běžící rozjížďky + zbylé rozjížďky s měřeným přechodem + vyhlášení.
  const tedMin = minut(ted - t0);
  let posledniZacata = -1;
  osa.forEach((k, i) => {
    if (k.zacatek !== null) posledniZacata = i;
  });
  let zbytek = 0;
  let skluz: number;
  if (posledniZacata < 0) {
    zbytek = Math.max(0, n.uvod - tedMin) + osa.reduce((a, k) => a + k.delka + prechod, 0);
    skluz = Math.max(0, tedMin - n.uvod);
  } else {
    const p = osa[posledniZacata];
    const skutecnyStart = minut(p.zacatek! - t0);
    skluz = skutecnyStart - planStart[posledniZacata];
    if (p.konec === null || p.konec > ted) {
      const konec = p.konec ?? p.zacatek! + p.delka * 60000;
      zbytek += Math.max(0, minut(konec - ted));
    } else if (posledniZacata + 1 < osa.length) {
      const zpozdeniDalsi = tedMin - planStart[posledniZacata + 1];
      skluz = Math.max(skluz, zpozdeniDalsi);
    }
    for (let i = posledniZacata + 1; i < osa.length; i++) zbytek += prechod + osa[i].delka;
  }
  zbytek += n.vyhlaseni;
  const odhad = tedMin + zbytek;
  const pres = Math.ceil(odhad - s.cas);

  const navrh: Uprava[] = [];
  let usetreno = 0;
  if (pres > 0) {
    // 1. zkrátit pokusy v dalších kolech (nejméně 2 minuty), od posledních kol, CPR Game dřív než Trénink
    const dalsi = aktivniKola(s).filter((k) => {
      if (k.stav === 'uzavreno') return false;
      const rozj = rozjizdkyKola(s, k.id);
      return rozj.every((r) => stavRozjizdky(s, r) === 'PRIPRAVENO');
    });
    const poradiZkraceni = [...dalsi].sort((a, b) => (a.rezimQcpr === b.rezimQcpr ? 0 : a.rezimQcpr === 'hra' ? -1 : 1));
    for (const k of poradiZkraceni) {
      if (usetreno >= pres) break;
      const mozne = moznostiDelky(k.rezimQcpr === 'trenink' ? 'kval' : 'hra', s.rezim, k.rezimQcpr === 'trenink' ? n.delkyTrenink : n.delkyHra);
      const kratsi = mozne.filter((d) => d < k.delka);
      if (kratsi.length === 0) continue;
      const rozj = planovanychRozjizdek(s, k);
      // nejmenší zkrácení, které stačí, jinak na minimum
      let na = kratsi[kratsi.length - 1];
      for (const d of kratsi) {
        if ((k.delka - d) * rozj >= pres - usetreno) {
          na = d;
          break;
        }
      }
      const u = (k.delka - na) * rozj;
      navrh.push({ typ: 'zkratit', koloId: k.id, nazev: k.nazev, z: k.delka, na, usetri: u });
      usetreno += u;
    }
    // 2. vypustit volitelná kola
    if (usetreno < pres) {
      for (const k of [...dalsi].reverse()) {
        if (usetreno >= pres) break;
        if (!k.volitelne || k.stav !== 'planovano') continue;
        const zkr = navrh.find((x) => x.koloId === k.id);
        const delka = zkr ? zkr.na : k.delka;
        const u = planovanychRozjizdek(s, k) * (delka + prechod);
        if (zkr) {
          usetreno -= zkr.usetri;
          navrh.splice(navrh.indexOf(zkr), 1);
          navrh.push({ typ: 'vypustit', koloId: k.id, nazev: k.nazev, z: k.delka, na: 0, usetri: planovanychRozjizdek(s, k) * (k.delka + prechod) });
          usetreno += planovanychRozjizdek(s, k) * (k.delka + prechod);
        } else {
          navrh.push({ typ: 'vypustit', koloId: k.id, nazev: k.nazev, z: k.delka, na: 0, usetri: u });
          usetreno += u;
        }
      }
    }
  }

  // Čas navíc: návrh prodloužit pokusy v dalších kolech CPR Game, od finále dozadu.
  const volno = Math.floor(s.cas - odhad);
  const prodlouzeni: Uprava[] = [];
  let pridano = 0;
  const kPrid = volno - REZERVA_PRODLOUZENI;
  if (kPrid > 0) {
    const dalsi = aktivniKola(s)
      .filter((k) => k.stav !== 'uzavreno' && k.rezimQcpr === 'hra' && rozjizdkyKola(s, k.id).every((r) => stavRozjizdky(s, r) === 'PRIPRAVENO'))
      .reverse();
    const mozne = rucneDelky(n.delkyHra);
    for (const k of dalsi) {
      const strop = s.rezim === 'jednotlivci' ? Math.max(k.delka, moznostiDelky('hra', s.rezim, n.delkyHra)[0] ?? k.delka) : k.druh === 'finale' ? PRODLOUZENI_MAX.finale : PRODLOUZENI_MAX.ostatni;
      const rozj = planovanychRozjizdek(s, k);
      const na = mozne.find((d) => d > k.delka && d <= strop && (d - k.delka) * rozj <= kPrid - pridano);
      if (na === undefined) continue;
      const u = (na - k.delka) * rozj;
      prodlouzeni.push({ typ: 'prodlouzit', koloId: k.id, nazev: k.nazev, z: k.delka, na, usetri: u });
      pridano += u;
    }
  }

  return {
    volno: Math.max(0, volno),
    prodlouzeni,
    zahajeno: true,
    skluzMin: Math.round(skluz),
    odhadKonceMin: Math.ceil(odhad),
    planKonceMin: planJadro,
    casMin: s.cas,
    rezervaMin: Math.max(0, s.cas - planJadro),
    prechodMeren: prechodMeren === null ? null : Math.round(prechodMeren * 10) / 10,
    prechodPlan: n.prechod,
    pres: Math.max(0, pres),
    navrh,
    navrhStaci: usetreno >= pres,
  };
}
