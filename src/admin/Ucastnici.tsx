// Účastníci: načtení prezenční listiny, prezence, míchání do týmů a výstupy.
import { useState } from 'preact/hooks';
import { oznaceni } from '../core/jmena';
import * as P from '../core/prikazy';
import type { Soutez } from '../core/types';
import {
  dorovnejTymy,
  duplicity,
  kamOpozdilce,
  kamVracejiciho,
  kontrolaRozdeleniZeSouboru,
  MAX_V_TYMU,
  NAZEV_ROLE,
  NAZEV_VLASTNOSTI,
  nastaveniRozdeleni,
  navrhniSloupce,
  poctyVTymech,
  procBezTymu,
  rozdelDoTymu,
  rozdelText,
  rovnomerneVelikosti,
  sPohlavim,
  seradJmena,
  statistikaRozdeleni,
  tabulkyRozdeleni,
  ucastniciZRadku,
  VLASTNOSTI,
  type Kriterium,
  type NovyUcastnik,
  type StatistikaKriteria,
  type Vlastnost,
  type Zpusob,
  type RoleSloupce,
  type SeznamUcastniku,
  type Ucastnik,
} from '../core/ucastnici';
import { DOPORUCENO_V_TYMU, varovaniVelkeTymy } from '../core/tymy';
import { DALSI_POHLAVI, odhadPohlavi, ZNACKA_POHLAVI } from '../core/pohlavi';
import { obchod } from '../data/obchod';
import { vytvorXlsx } from '../data/xlsx';
import { ChybaSouboru, nactiSoubor, type InfoSouboru } from '../data/soubory';
import { kdySmazat, prazdnySeznam, smazSeznam, ulozSeznam, useUcastnici } from '../data/ucastnici';
import { hodiny, Ikona, potvrd } from '../ui/spolecne';
import { akce, oznam } from './akce';
import { useObchod } from './useObchod';

function nahoda(): number {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0] / 2 ** 32;
}

const soutezBezi = (s: Soutez) => !!s.zahajeno || s.kola.some((k) => k.stav !== 'planovano');

interface Nacitani {
  radky: string[][];
  zahlavi: number | null;
  role: RoleSloupce[];
  zdroj: string;
  skryte: number;
}

/** Přidá nové lidi. Když už jsou týmy rozdělené, každého hned zařadí jako opozdilce. */
function pridejDoSeznamu(seznam: SeznamUcastniku, novi: NovyUcastnik[], s: Soutez): { seznam: SeznamUcastniku; zarazeni: string[] } {
  const ucastnici = [...seznam.ucastnici];
  const zarazeni: string[] = [];
  for (const n of novi) {
    const u: Ucastnik = { id: P.noveId(), jmeno: n.jmeno, pobocka: n.pobocka, pozice: n.pozice, pohlavi: n.pohlavi ?? odhadPohlavi(n.jmeno), pohlaviRucne: !!n.pohlavi, pritomen: true, tym: null };
    const zeSouboru = typeof n.tym === 'number' && s.jednotky.some((j) => j.cislo === n.tym) ? n.tym : null;
    if (seznam.rozdeleno && zeSouboru !== null && ucastnici.filter((x) => x.pritomen && x.tym === zeSouboru).length < MAX_V_TYMU) {
      u.tym = zeSouboru;
      zarazeni.push(`${u.jmeno} → tým ${u.tym}`);
    } else if (seznam.rozdeleno) {
      const tymy = s.jednotky.map((j) => ({ cislo: j.cislo, clenove: ucastnici.filter((x) => x.pritomen && x.tym === j.cislo) }));
      u.tym = kamOpozdilce(u, tymy, nastaveniRozdeleni(seznam), nahoda, seznam.nesmiSpolu);
      zarazeni.push(u.tym === null ? procBezTymu(u.jmeno, tymy) : `${u.jmeno} → tým ${u.tym}`);
    }
    ucastnici.push(u);
  }
  return { seznam: { ...seznam, ucastnici }, zarazeni };
}

/** Počty členů v soutěži srovná s rozdělením (jen počty, jména zůstávají mimo soutěž). */
async function srovnejPocty(seznam: SeznamUcastniku) {
  const s = obchod.soutez;
  if (!s || !seznam.rozdeleno || obchod.jenCteni) return;
  const pocty = poctyVTymech(seznam.ucastnici);
  const zmena: Record<number, number> = {};
  for (const j of s.jednotky) {
    const n = pocty.get(j.cislo) ?? 0;
    if (n >= 1 && n !== j.clenu) zmena[j.cislo] = n;
  }
  if (Object.keys(zmena).length) await akce((x, c) => P.nastavClenyTymu(x, c, zmena));
}

async function uloz(seznam: SeznamUcastniku) {
  if (obchod.jenCteni) {
    oznam('Soutěž je otevřená jen pro čtení, seznam se neuloží.', 'chyba');
    return;
  }
  try {
    await ulozSeznam(seznam);
    await srovnejPocty(seznam);
  } catch (e) {
    console.error(e);
    oznam('Seznam účastníků se nepodařilo uložit.', 'chyba');
  }
}

export function UcastniciSekce() {
  const o = useObchod();
  const s = o.soutez!;
  const { seznam: ulozeny, nacteno } = useUcastnici(s.id);
  const [nacitani, setNacitani] = useState<Nacitani | null>(null);
  const [import_, setImport] = useState(false);
  const [text, setText] = useState('');
  const [chyba, setChyba] = useState<string | null>(null);
  const [cte, setCte] = useState(false);
  const [hledat, setHledat] = useState('');
  const [novy, setNovy] = useState<NovyUcastnik>({ jmeno: '', pobocka: '', pozice: '' });
  const [dvojice, setDvojice] = useState<[string, string]>(['', '']);

  if (!nacteno) return null;
  const puvodni = ulozeny ?? prazdnySeznam(s.id);
  const seznam: SeznamUcastniku = { ...puvodni, ucastnici: puvodni.ucastnici.map(sPohlavim) };
  const nastaveni = nastaveniRozdeleni(seznam);
  const lidi = seznam.ucastnici;
  const pritomni = lidi.filter((u) => u.pritomen);
  const bezi = soutezBezi(s);
  const ro = o.jenCteni;
  const ukazImport = import_ || lidi.length === 0;

  const pripravRadky = (radky: string[][], zdroj: string, skryte = 0) => {
    if (ro) return;
    if (!radky.length) {
      setChyba('V seznamu nejsou žádné řádky.');
      return;
    }
    const n = navrhniSloupce(radky);
    setNacitani({ radky, zahlavi: n.zahlavi, role: n.role, zdroj, skryte });
    setChyba(null);
  };

  const nactiSouborVstup = async (f: File | undefined) => {
    if (!f || ro) return;
    setCte(true);
    setChyba(null);
    try {
      const info: InfoSouboru = { skryteRadky: 0 };
      const radky = await nactiSoubor(f, info);
      pripravRadky(radky, f.name, info.skryteRadky);
    } catch (e) {
      console.error(e);
      setChyba(e instanceof ChybaSouboru ? e.message : 'Soubor se nepodařilo přečíst. Zkuste tabulku zkopírovat a vložit do pole.');
    } finally {
      setCte(false);
    }
  };

  const dokonciNacteni = async (nahradit: boolean) => {
    if (!nacitani) return;
    const novi = ucastniciZRadku(nacitani.radky, nacitani.zahlavi, nacitani.role);
    if (!novi.length) {
      setChyba('Nenašel jsem žádná jména. Zkontrolujte, který sloupec je Jméno.');
      return;
    }
    const sRozdelenim = nacitani.role.includes('tym') && (nahradit || lidi.length === 0);
    if (sRozdelenim) {
      await nactiSRozdelenim(novi);
      return;
    }
    let zaklad = seznam;
    if (nahradit && lidi.length) {
      const ok = await potvrd({ nadpis: 'Nahradit seznam?', text: `Současných ${lidi.length} účastníků i jejich rozdělení se zahodí.`, ano: 'Nahradit', nebezpeci: true });
      if (ok === null) return;
      zaklad = { ...seznam, ucastnici: [], rozdeleno: null, nesmiSpolu: [] };
    }
    const r = pridejDoSeznamu(zaklad, novi, s);
    await uloz(r.seznam);
    setNacitani(null);
    setImport(false);
    setText('');
    oznam(`Načteno ${novi.length} účastníků.${r.zarazeni.length ? ` ${r.zarazeni.join(', ')}.` : ''}`, 'ok');
  };

  /** Soubor s hotovým rozdělením (třeba export schválený klientkou): týmy se převezmou, nic se nemíchá. */
  const nactiSRozdelenim = async (novi: NovyUcastnik[]) => {
    const k = kontrolaRozdeleniZeSouboru(novi);
    if (k.chyba) {
      setChyba(`${k.chyba} Opravte soubor, nebo ve sloupci s čísly týmů zvolte Nepoužít a týmy rozdělte znovu.`);
      return;
    }
    if (bezi) {
      setChyba('Soutěž už běží, rozdělení ze souboru už nejde načíst. Lidi přidejte jako opozdilce.');
      return;
    }
    const ok = await potvrd({
      nadpis: 'Načíst i rozdělení do týmů?',
      text: `Soubor obsahuje ${k.tymu} týmů. ${lidi.length ? `Současných ${lidi.length} účastníků se nahradí. ` : ''}Týmy se převezmou přesně podle souboru, nic se nemíchá.${k.bezTymu ? ` ${k.bezTymu} lidí v souboru nemá číslo týmu, zařadíte je ručně.` : ''}`,
      ano: 'Načíst s rozdělením',
    });
    if (ok === null) return;
    let soutez = obchod.soutez!;
    const n = k.pocty.reduce((a, b) => a + b, 0);
    if (soutez.jednotky.length !== k.tymu) {
      if (soutez.plan?.potvrzeno) {
        const ok2 = await potvrd({
          nadpis: 'Počet týmů se změnil',
          text: `V souboru je ${k.tymu} týmů, plán počítá s ${soutez.jednotky.length}. Plán se odemkne a přepočítá. Pak ho v sekci Plán znovu potvrďte.`,
          ano: 'Přepočítat plán',
        });
        if (ok2 === null) return;
        if (!(await akce((x, c) => P.odemkniPlan(x, c))).ok) return;
      }
      if (!(await akce((x, c) => P.nastavPlan(x, c, { velikosti: rovnomerneVelikosti(n, k.tymu) }))).ok) return;
      soutez = obchod.soutez!;
    }
    const ucastnici: Ucastnik[] = novi.map((x) => ({
      id: P.noveId(),
      jmeno: x.jmeno,
      pobocka: x.pobocka,
      pozice: x.pozice,
      pohlavi: x.pohlavi ?? odhadPohlavi(x.jmeno),
      pohlaviRucne: !!x.pohlavi,
      pritomen: true,
      tym: typeof x.tym === 'number' && soutez.jednotky.some((j) => j.cislo === x.tym) ? x.tym : null,
    }));
    await uloz({ ...seznam, ucastnici, nesmiSpolu: [], rozdeleno: Date.now() });
    setNacitani(null);
    setImport(false);
    setText('');
    oznam(`Načteno ${novi.length} lidí i s rozdělením do ${k.tymu} týmů.${k.bezTymu ? ` ${k.bezTymu} bez týmu, zařaďte je.` : ''}`, 'ok');
  };

  const stahniRozdeleni = () => {
    const t = tabulkyRozdeleni(s.jednotky, lidi);
    const data = vytvorXlsx([
      { nazev: 'Rozdělení do týmů', radky: t.poTymech, sirky: [6, 22, 28, 18, 18] },
      { nazev: 'Podle abecedy', radky: t.podleAbecedy, sirky: [28, 6] },
    ]);
    const blob = new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Rozdělení do týmů ${(s.nazev || 'soutěž').replace(/[\\/:*?"<>|]/g, '')}.xlsx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    oznam('Rozdělení je stažené. Soubor obsahuje jména, posílejte ho jen klientovi.', 'ok');
  };

  const rozdel = async () => {
    const n = pritomni.length;
    if (n < 4) {
      oznam('Do týmů jde rozdělit aspoň 4 přítomné.', 'chyba');
      return;
    }
    if (bezi) {
      oznam('Soutěž už běží. Opozdilce přidejte dole, týmy už znovu nemíchejte.', 'chyba');
      return;
    }
    if (seznam.rozdeleno) {
      const ok = await potvrd({ nadpis: 'Zamíchat týmy znovu?', text: 'Současné rozdělení se zahodí. Vytištěné karty týmů pak už nebudou platit.', ano: 'Zamíchat znovu' });
      if (ok === null) return;
    }
    let soutez = obchod.soutez!;
    const soucet = soutez.jednotky.reduce((a, j) => a + j.clenu, 0);
    let prepocteno = false;
    if (!soutez.plan || soucet !== n) {
      if (soutez.plan?.potvrzeno) {
        const ok = await potvrd({
          nadpis: 'Počet lidí se změnil',
          text: `Přítomných je ${n}, plán počítá s ${soucet}. Plán se odemkne a přepočítá. Pak ho v sekci Plán znovu potvrďte.`,
          ano: 'Přepočítat plán',
        });
        if (ok === null) return;
        if (!(await akce((x, c) => P.odemkniPlan(x, c))).ok) return;
      }
      if (!(await akce((x, c) => P.nastavLidiZPrezence(x, c, n))).ok) return;
      soutez = obchod.soutez!;
      prepocteno = true;
    }
    const velikosti = soutez.jednotky.map((j) => j.clenu);
    const idPritomnych = new Set(pritomni.map((u) => u.id));
    const tymy = rozdelDoTymu(pritomni, velikosti, {
      rozdelit: nastaveni,
      nesmiSpolu: seznam.nesmiSpolu.filter(([a, b]) => idPritomnych.has(a) && idPritomnych.has(b)),
      nahoda,
    });
    const kam = new Map<string, number>();
    tymy.forEach((t, i) => t.forEach((id) => kam.set(id, soutez.jednotky[i].cislo)));
    await uloz({ ...seznam, ucastnici: lidi.map((u) => ({ ...u, tym: u.pritomen ? kam.get(u.id) ?? null : null, puvodniTym: null })), rozdeleno: Date.now() });
    oznam(`Rozděleno do ${velikosti.length} týmů.${prepocteno ? ' Plán se přepočítal podle prezence, zkontrolujte ho.' : ''}`, 'ok');
  };

  /** Dorovná týmy po odhlášení nebo přidání lidí: přesune co nejméně lidí, ostatní týmy nechá být. */
  const dorovnej = async () => {
    const idPritomnych = new Set(pritomni.map((u) => u.id));
    let presuny;
    try {
      presuny = dorovnejTymy(pritomni, s.jednotky.map((j) => j.cislo), {
        rozdelit: nastaveni,
        nesmiSpolu: seznam.nesmiSpolu.filter(([a, b]) => idPritomnych.has(a) && idPritomnych.has(b)),
        nahoda,
      });
    } catch (e) {
      oznam(e instanceof Error ? e.message : 'Týmy nejde dorovnat.', 'chyba');
      return;
    }
    if (presuny.length === 0) {
      oznam('Týmy jsou vyrovnané, nikoho není potřeba přesouvat.', 'ok');
      return;
    }
    const jmeno = (id: string) => lidi.find((u) => u.id === id)?.jmeno ?? '';
    const kam = new Map(presuny.map((x) => [x.id, x.do]));
    const pocty = new Map<number, number>();
    for (const u of pritomni) {
      const t = kam.get(u.id) ?? u.tym;
      if (t !== null) pocty.set(t, (pocty.get(t) ?? 0) + 1);
    }
    const dotcene = [...new Set(presuny.flatMap((x) => [x.z, x.do]).filter((x): x is number => x !== null))].sort((a, b) => a - b);
    const ok = await potvrd({
      nadpis: `Dorovnat týmy: ${presuny.length} ${presuny.length === 1 ? 'přesun' : presuny.length < 5 ? 'přesuny' : 'přesunů'}?`,
      text: (
        <>
          <ul style="margin:4px 0;padding-left:20px">
            {presuny.map((x) => (
              <li key={x.id}>
                <b>{jmeno(x.id)}</b>: {x.z === null ? 'bez týmu' : `tým ${x.z}`} → tým {x.do}
              </li>
            ))}
          </ul>
          Mění se jen týmy {dotcene.join(', ')}. Ostatní zůstávají, jak byly. Velikosti po změně: {dotcene.map((c) => `tým ${c}: ${pocty.get(c) ?? 0}`).join(', ')}.
        </>
      ),
      ano: 'Dorovnat',
    });
    if (ok === null) return;
    await uloz({ ...seznam, ucastnici: lidi.map((u) => (kam.has(u.id) ? { ...u, tym: kam.get(u.id)! } : u)) });
    oznam(`Přesunuto ${presuny.length}. Mění se jen týmy ${dotcene.join(', ')}.`, 'ok');
  };

  /** Odešel poslední člověk týmu: řekni to hned, tým by nastoupil prázdný. */
  const hlasPrazdnyTym = (odesel: Ucastnik) => {
    if (!seznam.rozdeleno || !odesel.pritomen || odesel.tym === null) return;
    if (!lidi.some((x) => x.id !== odesel.id && x.pritomen && x.tym === odesel.tym)) oznam(`Tým ${odesel.tym} nemá ani jednoho člověka. Dorovnejte týmy.`, 'chyba');
  };
  const zmenUcastnika = async (id: string, zmena: Partial<Ucastnik>) => {
    const u = lidi.find((x) => x.id === id);
    if (!u) return;
    const nova = { ...u, ...zmena };
    if (zmena.pritomen === false) {
      nova.puvodniTym = u.tym;
      nova.tym = null;
    }
    if (zmena.jmeno !== undefined && !u.pohlaviRucne) nova.pohlavi = odhadPohlavi(nova.jmeno);
    let hlaseni = '';
    if (zmena.pritomen === true && seznam.rozdeleno && nova.tym === null) {
      const tymy = s.jednotky.map((j) => ({ cislo: j.cislo, clenove: lidi.filter((x) => x.pritomen && x.tym === j.cislo) }));
      nova.tym = kamVracejiciho(nova, tymy, nastaveni, nahoda, seznam.nesmiSpolu);
      hlaseni = nova.tym === null ? `${procBezTymu(nova.jmeno, tymy)}.` : nova.tym === nova.puvodniTym ? `${nova.jmeno} se vrací do týmu ${nova.tym}.` : `${nova.jmeno} jde do týmu ${nova.tym}.`;
      nova.puvodniTym = null;
    }
    if (zmena.tym !== undefined && zmena.tym !== null) {
      const v = lidi.filter((x) => x.pritomen && x.tym === zmena.tym && x.id !== id).length;
      if (v >= MAX_V_TYMU) {
        oznam(`Tým ${zmena.tym} už má ${MAX_V_TYMU} lidí.`, 'chyba');
        return;
      }
    }
    await uloz({ ...seznam, ucastnici: lidi.map((x) => (x.id === id ? nova : x)) });
    if (hlaseni) oznam(hlaseni, nova.tym === null ? 'chyba' : 'ok');
    if (nova.tym !== u.tym) hlasPrazdnyTym(u);
  };

  const vsichniPritomni = async () => {
    const ucastnici = lidi.map((u) => ({ ...u }));
    const zarazeni: string[] = [];
    for (const u of ucastnici) {
      if (u.pritomen) continue;
      u.pritomen = true;
      if (seznam.rozdeleno) {
        const tymy = s.jednotky.map((j) => ({ cislo: j.cislo, clenove: ucastnici.filter((x) => x.pritomen && x.tym === j.cislo) }));
        u.tym = kamVracejiciho(u, tymy, nastaveni, nahoda, seznam.nesmiSpolu);
        u.puvodniTym = null;
        zarazeni.push(u.tym === null ? procBezTymu(u.jmeno, tymy) : `${u.jmeno} → tým ${u.tym}`);
      }
    }
    await uloz({ ...seznam, ucastnici });
    if (zarazeni.length) oznam(zarazeni.join(', '), 'ok');
  };

  const odeber = async (u: Ucastnik) => {
    const ok = await potvrd({ nadpis: `Odebrat ${u.jmeno}?`, text: 'Člověk zmizí ze seznamu. Když jen nepřišel, stačí odškrtnout přítomnost.', ano: 'Odebrat' });
    if (ok === null) return;
    await uloz({ ...seznam, ucastnici: lidi.filter((x) => x.id !== u.id), nesmiSpolu: seznam.nesmiSpolu.filter((p) => !p.includes(u.id)) });
    hlasPrazdnyTym(u);
  };

  const smazJmena = async () => {
    const ok = await potvrd({ nadpis: 'Smazat jména?', text: 'Seznam účastníků i rozdělení se smaže z tohoto MacBooku. Týmy, počty členů a výsledky v soutěži zůstanou.', ano: 'Smazat jména', nebezpeci: true });
    if (ok === null) return;
    await smazSeznam(s.id);
    oznam('Jména účastníků jsou smazaná.', 'ok');
  };

  // ---------- přehled ----------
  const dupl = duplicity(lidi);
  const podleId = new Map(lidi.map((u) => [u.id, u]));
  const soucet = s.jednotky.reduce((a, j) => a + j.clenu, 0);
  const vTymech = s.jednotky.map((j) => ({ j, clenove: seradJmena(pritomni.filter((u) => u.tym === j.cislo)) }));
  const prazdne = seznam.rozdeleno ? vTymech.filter((t) => t.clenove.length === 0).map((t) => t.j.cislo) : [];
  const velke = varovaniVelkeTymy(vTymech.filter((t) => t.clenove.length > DOPORUCENO_V_TYMU).map((t) => t.j.cislo));
  const nezarazeni = pritomni.filter((u) => u.tym === null || !s.jednotky.some((j) => j.cislo === u.tym));
  const statistika = seznam.rozdeleno ? statistikaRozdeleni(pritomni, vTymech.map((t) => t.clenove.map((u) => u.id)), nastaveni) : [];
  const maSloupec = (k: Kriterium) => lidi.some((u) => u[k].trim());
  const muzu = pritomni.filter((u) => u.pohlavi === 'M').length;
  const zen = pritomni.filter((u) => u.pohlavi === 'Z').length;
  const neurceno = pritomni.length - muzu - zen;
  const nejmensiTym = Math.min(...s.jednotky.map((j) => j.clenu), MAX_V_TYMU);
  const lzeNastavit = (k: Vlastnost) => (k === 'pohlavi' ? muzu + zen > 0 : maSloupec(k));
  const zmenRozdeleni = (k: Vlastnost, z: Zpusob) => void uloz({ ...seznam, rozdelit: { ...nastaveni, [k]: z } });
  const h = hledat.trim().toLowerCase();
  const zobrazeni = seradJmena(lidi).filter((u) => !h || `${u.jmeno} ${u.pobocka} ${u.pozice}`.toLowerCase().includes(h) || String(u.tym) === h);
  const smazaniKdy = ulozeny ? kdySmazat(ulozeny, s.ukonceno) : null;

  return (
    <>
      <div class="karta" data-testid="ucastnici">
        <div class="radek mezera">
          <h2>Účastníci</h2>
          {lidi.length > 0 && (
            <span class="stitek svetly" data-testid="ucastnici-pocet">
              Přítomno {pritomni.length} z {lidi.length}
            </span>
          )}
          {pritomni.length > 0 && (
            <span class="stitek svetly" data-testid="pohlavi-pocet">
              Muži {muzu}, ženy {zen}
              {neurceno > 0 ? `, neurčeno ${neurceno}` : ''}
            </span>
          )}
        </div>
        <p class="pozn">
          Jména zůstávají jen v tomto MacBooku, do zálohy, exportu ani historie se nedostanou.
          {smazaniKdy && s.ukonceno ? ` Smažou se samy v ${hodiny(smazaniKdy)}.` : ' Smažou se samy 2 hodiny po konci soutěže.'}
        </p>

        {ukazImport && !nacitani && (
          <div class="ucastnici-import">
            <div
              class="pretazeni"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void nactiSouborVstup(e.dataTransfer?.files[0]);
              }}
            >
              <Ikona nazev="nahrat" />
              <div>
                <b>Prezenční listina ze souboru</b>
                <div class="pozn">Excel (.xlsx), CSV nebo PDF. Soubor sem přetáhněte, nebo ho vyberte.</div>
              </div>
              <label class="tl male">
                {cte ? 'Čtu…' : 'Vybrat soubor'}
                <input
                  type="file"
                  accept=".xlsx,.csv,.txt,.pdf,.xls,.ods,image/*"
                  hidden
                  disabled={ro || cte}
                  data-testid="ucastnici-soubor"
                  onChange={(e) => {
                    const i = e.target as HTMLInputElement;
                    void nactiSouborVstup(i.files?.[0]);
                    i.value = '';
                  }}
                />
              </label>
            </div>
            <label class="pole" style="margin-top:10px">
              Nebo seznam vložte: jedno jméno na řádek, pobočku a pozici můžete připsat za středník. Z Excelu stačí označit sloupce a zkopírovat.
              <textarea rows={5} value={text} disabled={ro} placeholder={'Novák Jan; Brno; skladník\nSvobodová Eva; Praha; účetní'} onInput={(e) => setText((e.target as HTMLTextAreaElement).value)} data-testid="ucastnici-text" />
            </label>
            <div class="radek" style="margin-top:6px">
              <button class="tl" disabled={ro || !text.trim()} onClick={() => pripravRadky(rozdelText(text), 'vložený text')} data-testid="ucastnici-nacist-text">
                Načíst vložený text
              </button>
              {lidi.length > 0 && (
                <button class="tl male" onClick={() => setImport(false)}>
                  Zpět
                </button>
              )}
            </div>
            <details class="pozn" style="margin-top:8px">
              <summary>Mám jen fotku nebo naskenovanou prezenčku</summary>
              Fotku otevřete na Macu v aplikaci Náhled. Označte text myší jako v dokumentu, zkopírujte ho (Cmd+C) a vložte do pole výše (Cmd+V). Mac text přečte sám a bez internetu. Ručně psaná jména čte hůř, po načtení je projděte.
            </details>
          </div>
        )}
        {chyba && <div class="zprava chyba">{chyba}</div>}

        {nacitani && (
          <NahledSloupcu
            n={nacitani}
            onZmena={setNacitani}
            maSeznam={lidi.length > 0}
            onZrus={() => setNacitani(null)}
            onHotovo={(nahradit) => void dokonciNacteni(nahradit)}
          />
        )}

        {lidi.length > 0 && !nacitani && (
          <>
            {dupl.length > 0 && (
              <div class="zprava varovani">
                Na seznamu jsou stejná jména: {dupl.map((g) => podleId.get(g[0])?.jmeno).join(', ')}. Pokud jde o jednoho člověka, jeden řádek odeberte.
              </div>
            )}
            <div class="radek" style="margin:8px 0">
              <label class="radek" style="flex:1;min-width:200px">
                <Ikona nazev="hledat" />
                <input type="search" placeholder="Hledat jméno, pobočku nebo číslo týmu" value={hledat} onInput={(e) => setHledat((e.target as HTMLInputElement).value)} style="flex:1" />
              </label>
              <button class="tl male" disabled={ro} onClick={() => void vsichniPritomni()}>
                Všichni přítomni
              </button>
              {!seznam.rozdeleno && (
                <button class="tl male" disabled={ro} onClick={() => void uloz({ ...seznam, ucastnici: lidi.map((u) => ({ ...u, pritomen: false })) })}>
                  Nikdo
                </button>
              )}
              {!import_ && (
                <button class="tl male" disabled={ro} onClick={() => setImport(true)}>
                  Načíst další
                </button>
              )}
            </div>
            <div class="ucastnici-tabulka">
              <table class="tab" data-testid="ucastnici-tabulka">
                <thead>
                  <tr>
                    <th title="Přítomen">Je tu</th>
                    <th>Jméno</th>
                    <th title="Pohlaví: kliknutím přepnete M, Ž, ?">M/Ž</th>
                    <th>Pobočka</th>
                    <th>Pozice</th>
                    <th>Tým</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {zobrazeni.map((u) => (
                    <tr key={u.id} class={u.pritomen ? '' : 'nepritomen'}>
                      <td>
                        <input type="checkbox" checked={u.pritomen} disabled={ro} aria-label={`${u.jmeno} je přítomen`} onChange={(e) => void zmenUcastnika(u.id, { pritomen: (e.target as HTMLInputElement).checked })} />
                      </td>
                      {(['jmeno', 'pohlavi', 'pobocka', 'pozice'] as const).map((k) =>
                        k === 'pohlavi' ? (
                          <td key={k}>
                            <button
                              type="button"
                              class={`tl male pohlavi ${u.pohlavi ? '' : 'neurceno'}`}
                              disabled={ro}
                              title="Pohlaví pro rozdělení do týmů. Kliknutím přepnete M, Ž, neurčeno."
                              aria-label={`Pohlaví ${u.jmeno}: ${u.pohlavi === 'M' ? 'muž' : u.pohlavi === 'Z' ? 'žena' : 'neurčeno'}`}
                              data-testid="pohlavi-prepnout"
                              onClick={() => void zmenUcastnika(u.id, { pohlavi: DALSI_POHLAVI[u.pohlavi ?? ''], pohlaviRucne: true })}
                            >
                              {ZNACKA_POHLAVI[u.pohlavi ?? '']}
                            </button>
                          </td>
                        ) : (
                          <td key={k}>
                            <input type="text" value={u[k]} disabled={ro} maxLength={80} onChange={(e) => void zmenUcastnika(u.id, { [k]: (e.target as HTMLInputElement).value.trim() })} />
                          </td>
                        ),
                      )}
                      <td>
                        <select
                          value={u.tym ?? ''}
                          disabled={ro || !u.pritomen || !seznam.rozdeleno}
                          aria-label={`Tým pro ${u.jmeno}`}
                          onChange={(e) => {
                            const v = (e.target as HTMLSelectElement).value;
                            void zmenUcastnika(u.id, { tym: v ? Number(v) : null });
                          }}
                        >
                          <option value="">žádný</option>
                          {s.jednotky.map((j) => (
                            <option key={j.cislo} value={j.cislo}>
                              {j.cislo}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <button class="tl male" disabled={ro} title="Odebrat ze seznamu" aria-label={`Odebrat ${u.jmeno}`} onClick={() => void odeber(u)}>
                          ×
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <form
              class="radek pridat-ucastnika"
              onSubmit={(e) => {
                e.preventDefault();
                if (!novy.jmeno.trim()) return;
                const r = pridejDoSeznamu(seznam, [{ jmeno: novy.jmeno.trim(), pobocka: novy.pobocka.trim(), pozice: novy.pozice.trim() }], s);
                void uloz(r.seznam).then(() => oznam(r.zarazeni.length ? r.zarazeni.join(', ') : `${novy.jmeno.trim()} přidán.`, 'ok'));
                setNovy({ jmeno: '', pobocka: '', pozice: '' });
              }}
            >
              <b>Opozdilec nebo chybí na seznamu:</b>
              <input type="text" placeholder="Jméno" value={novy.jmeno} disabled={ro} onInput={(e) => setNovy({ ...novy, jmeno: (e.target as HTMLInputElement).value })} data-testid="novy-jmeno" />
              <input type="text" placeholder="Pobočka" value={novy.pobocka} disabled={ro} onInput={(e) => setNovy({ ...novy, pobocka: (e.target as HTMLInputElement).value })} data-testid="novy-pobocka" />
              <input type="text" placeholder="Pozice" value={novy.pozice} disabled={ro} onInput={(e) => setNovy({ ...novy, pozice: (e.target as HTMLInputElement).value })} />
              <button class="tl" type="submit" disabled={ro || !novy.jmeno.trim()} data-testid="novy-pridat">
                Přidat
              </button>
            </form>
            {seznam.rozdeleno && <p class="pozn">Když jsou týmy rozdělené, přidaný člověk jde do nejmenšího vhodného týmu podle nastavení rozdělení. Pohlaví aplikace odhadne ze jména, v seznamu ho můžete přepnout.</p>}
          </>
        )}
      </div>

      {pritomni.length > 0 && !nacitani && (
        <div class="karta" data-testid="michani">
          <div class="radek mezera">
            <h2>Rozdělení do týmů</h2>
            {seznam.rozdeleno && <span class="stitek ok">Rozděleno v {hodiny(seznam.rozdeleno)}</span>}
          </div>
          <div class="rozdelit-volby" data-testid="rozdelit-volby">
            {VLASTNOSTI.map((k) => (
              <div key={k} class="radek" style="margin:4px 0">
                <b style="min-width:80px">{NAZEV_VLASTNOSTI[k]}</b>
                {(['michat', 'spolu', 'ne'] as const).map((z) => (
                  <button
                    key={z}
                    type="button"
                    class={`tl male ${nastaveni[k] === z ? 'tmave' : ''}`}
                    aria-pressed={nastaveni[k] === z}
                    disabled={ro || bezi || (!lzeNastavit(k) && z !== 'ne')}
                    data-testid={`rozdelit-${k}-${z}`}
                    onClick={() => zmenRozdeleni(k, z)}
                  >
                    {NAZEV_ZPUSOBU[k][z]}
                  </button>
                ))}
                {!lzeNastavit(k) && <span class="pozn">({k === 'pohlavi' ? 'u nikoho není určené' : 'v seznamu chybí'})</span>}
              </div>
            ))}
          </div>
          <p class="pozn">Přednost má pohlaví, pak pobočka, pak pozice. Nerozlišovat znamená, že se na to při míchání nehledí.</p>
          {nastaveni.pohlavi !== 'ne' && neurceno > 0 && (
            <div class="zprava info" data-testid="pohlavi-neurceno">
              {neurceno} {neurceno === 1 ? 'člověk nemá' : neurceno < 5 ? 'lidé nemají' : 'lidí nemá'} určené pohlaví, aplikace {neurceno === 1 ? 'ho' : 'je'} zařadí kamkoli. Určete ho v seznamu kliknutím na otazník.
            </div>
          )}
          {nastaveni.pohlavi === 'spolu' && muzu > 0 && zen > 0 && Math.min(muzu, zen) < nejmensiTym && (
            <div class="zprava varovani" data-testid="pohlavi-malo">
              {zen < muzu ? `Žen je jen ${zen}` : `Mužů je jen ${muzu}`}, na samostatný tým to nestačí. Zvolte u pohlaví Rovnoměrně.
            </div>
          )}

          <details style="margin:8px 0">
            <summary>
              <b>Nesmí být spolu</b> {seznam.nesmiSpolu.length > 0 && `(${seznam.nesmiSpolu.length})`}
            </summary>
            <p class="pozn">Třeba vedoucí a jeho podřízený. Aplikace je dá do různých týmů.</p>
            {seznam.nesmiSpolu.map(([a, b], i) => (
              <div class="radek" key={i}>
                {podleId.get(a)?.jmeno} a {podleId.get(b)?.jmeno}
                <button class="tl male" disabled={ro} onClick={() => void uloz({ ...seznam, nesmiSpolu: seznam.nesmiSpolu.filter((_, x) => x !== i) })}>
                  ×
                </button>
              </div>
            ))}
            <div class="radek">
              {[0, 1].map((i) => (
                <select key={i} value={dvojice[i]} disabled={ro} onChange={(e) => setDvojice(i === 0 ? [(e.target as HTMLSelectElement).value, dvojice[1]] : [dvojice[0], (e.target as HTMLSelectElement).value])}>
                  <option value="">Vyberte</option>
                  {seradJmena(lidi).map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.jmeno}
                    </option>
                  ))}
                </select>
              ))}
              <button
                class="tl male"
                disabled={ro || !dvojice[0] || !dvojice[1] || dvojice[0] === dvojice[1]}
                onClick={() => {
                  void uloz({ ...seznam, nesmiSpolu: [...seznam.nesmiSpolu, dvojice] });
                  setDvojice(['', '']);
                }}
              >
                Přidat dvojici
              </button>
            </div>
          </details>

          {!seznam.rozdeleno && s.plan && soucet !== pritomni.length && (
            <div class="zprava info">
              Přítomných je {pritomni.length}, plán počítá s {soucet} lidmi. Při rozdělení se plán přepočítá podle prezence.
            </div>
          )}
          <div class="radek" style="margin:8px 0">
            <button class="tl hlavni velke" disabled={ro || bezi || pritomni.length < 4} onClick={() => void rozdel()} data-testid="rozdelit">
              {seznam.rozdeleno ? 'Zamíchat znovu' : `Rozdělit ${pritomni.length} lidí do týmů`}
            </button>
            {seznam.rozdeleno && (
              <button class="tl velke tmave" disabled={ro || pritomni.length < s.jednotky.length} onClick={() => void dorovnej()} data-testid="dorovnat">
                Dorovnat týmy
              </button>
            )}
          </div>
          {seznam.rozdeleno && (
            <p class="pozn" style="margin-top:0">
              DOROVNAT TÝMY: po odškrtnutí nebo přidání lidí přesune co nejméně lidí, aby byly týmy stejně velké a sedělo pohlaví, pobočka a pozice podle nastavení. Ostatní dvojice a týmy zůstanou. Před potvrzením uvidíte všechny přesuny. ZAMÍCHAT ZNOVU rozdělí všechny od začátku.
            </p>
          )}
          {bezi && <p class="pozn">Soutěž běží, týmy už se nemíchají. Přesouvat jde jen jednotlivce v seznamu výše.</p>}

          {seznam.rozdeleno && (
            <>
              {prazdne.length > 0 && (
                <div class="zprava chyba" data-testid="tym-bez-lidi">
                  {prazdne.length > 1 ? 'Týmy' : 'Tým'} {prazdne.join(', ')} {prazdne.length > 1 ? 'nemají' : 'nemá'} ani jednoho člověka. Klikněte na Dorovnat týmy, nebo někoho přesuňte v seznamu výše.
                </div>
              )}
              {velke && (
                <div class="zprava varovani" data-testid="tym-velky">
                  {velke}
                </div>
              )}
              {nezarazeni.length > 0 && (
                <div class="zprava varovani">
                  Bez týmu: {nezarazeni.map((u) => u.jmeno).join(', ')}. {bezi ? 'Přiřaďte je v seznamu ručně.' : 'Rozdělení nesedí s plánem, zamíchejte znovu.'}
                </div>
              )}
              {statistika.map((x) => (
                <p key={x.kriterium} class="pozn" data-testid={`statistika-${x.kriterium}`}>
                  {popisStatistiky(x)}
                </p>
              ))}
              <div class="tymy-mrizka" data-testid="tymy-mrizka">
                {vTymech.map(({ j, clenove }) => (
                  <div key={j.id} class="tym-box">
                    <div class="tym-box-hlava">{oznaceni(j)}</div>
                    {clenove.length === 0 && <div class="tym-clen tym-prazdny">Nikdo</div>}
                    {clenove.map((u) => (
                      <div key={u.id} class="tym-clen">
                        {u.jmeno}
                        {(u.pobocka || u.pozice) && <span class="pozn"> {[u.pobocka, u.pozice].filter(Boolean).join(', ')}</span>}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
              <div class="radek" style="margin-top:10px">
                <button class="tl tmave" disabled={ro} onClick={() => akce((x, c) => P.nastavObrazovku(x, c, 'tymy'), { hotovo: 'Obrazovka ukazuje rozdělení do týmů.' })} data-testid="tymy-na-obrazovku">
                  <Ikona nazev="obrazovka" /> Týmy na obrazovku
                </button>
                <button class="tl" disabled={ro} onClick={() => akce((x, c) => P.nastavObrazovku(x, c, 'abeceda'), { hotovo: 'Obrazovka ukazuje jména podle abecedy.' })} data-testid="abeceda-na-obrazovku">
                  Jména podle abecedy
                </button>
                <button class="tl" disabled={ro} onClick={() => akce((x, c) => P.nastavObrazovku(x, c, 'pravidla'), { hotovo: 'Obrazovka ukazuje pravidla soutěže.' })} data-testid="pravidla-na-obrazovku">
                  <Ikona nazev="obrazovka" /> Pravidla na obrazovku
                </button>
                <button class="tl" onClick={() => window.open(`./tisk.html?co=karty&id=${s.id}`, '_blank')} data-testid="tisk-karet">
                  <Ikona nazev="tisk" /> Karty týmů se jmény
                </button>
                <button class="tl" onClick={() => window.open(`./tisk.html?co=seznam&id=${s.id}`, '_blank')} data-testid="tisk-seznamu">
                  <Ikona nazev="tisk" /> Seznam podle abecedy
                </button>
                <button class="tl" onClick={stahniRozdeleni} data-testid="stahnout-rozdeleni">
                  <Ikona nazev="stahnout" /> Rozdělení do Excelu
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {lidi.length > 0 && (
        <div class="radek" style="justify-content:flex-end;margin:-4px 0 12px">
          <button class="tl male nebezpeci" disabled={ro} onClick={() => void smazJmena()} data-testid="smazat-jmena">
            Smazat jména teď
          </button>
        </div>
      )}
    </>
  );
}

const NAZEV_ZPUSOBU: Record<Vlastnost, Record<Zpusob, string>> = {
  pohlavi: { michat: 'Rovnoměrně', spolu: 'Muži proti ženám', ne: 'Nerozlišovat' },
  pobocka: { michat: 'Promíchat', spolu: 'Dohromady', ne: 'Nerozlišovat' },
  pozice: { michat: 'Promíchat', spolu: 'Dohromady', ne: 'Nerozlišovat' },
};

const lidiSlovo = (n: number) => (n === 1 ? 'člověk' : n < 5 ? 'lidé' : 'lidí');

/** Jedna věta pod rozdělením: jak dobře se splnilo pravidlo. */
function popisStatistiky(x: StatistikaKriteria): string {
  const nazev = NAZEV_VLASTNOSTI[x.kriterium];
  const neurceno = x.kriterium === 'pohlavi' && x.neurceno ? ` ${x.neurceno} ${x.neurceno === 1 ? 'člověk nemá' : x.neurceno < 5 ? 'lidé nemají' : 'lidí nemá'} pohlaví určené.` : '';
  if (x.kriterium === 'pohlavi' && x.zpusob === 'michat') {
    const r = ([a, b]: [number, number]) => (a === b ? `${a}` : `${a} až ${b}`);
    return `Pohlaví: v každém týmu ${r(x.zeny!)} ${x.zeny![1] === 1 ? 'žena' : x.zeny![1] < 5 ? 'ženy' : 'žen'} a ${r(x.muzi!)} ${x.muzi![1] === 1 ? 'muž' : x.muzi![1] < 5 ? 'muži' : 'mužů'}${x.nejvic <= x.nejmene ? ', rovnoměrněji to nejde.' : '. Zkuste zamíchat znovu.'}${neurceno}`;
  }
  if (x.zpusob === 'spolu') {
    const cisty = x.kriterium === 'pohlavi' ? 'jen muži, nebo jen ženy' : `z jedné ${x.kriterium === 'pobocka' ? 'pobočky' : 'pozice'}`;
    return x.smisene === 0
      ? `${nazev}: všechny týmy jsou ${cisty}.${neurceno}`
      : `${nazev}: ${x.smisene} ${x.smisene === 1 ? 'tým je smíšený' : x.smisene < 5 ? 'týmy jsou smíšené' : 'týmů je smíšených'}, ostatní jsou ${cisty}.${neurceno}`;
  }
  const ze = x.kriterium === 'pobocka' ? 'pobočky' : 'pozice';
  return `${nazev}: v jednom týmu ${x.nejvic === 1 ? 'je nejvýš 1 člověk' : `jsou nejvýš ${x.nejvic} ${lidiSlovo(x.nejvic)}`} ze stejné ${ze}${x.nejvic <= x.nejmene ? ', lépe to nejde.' : `, nejlépe by šlo ${x.nejmene}. Zkuste zamíchat znovu nebo ubrat podmínky.`}`;
}

function NahledSloupcu({
  n,
  onZmena,
  maSeznam,
  onZrus,
  onHotovo,
}: {
  n: Nacitani;
  onZmena: (n: Nacitani) => void;
  maSeznam: boolean;
  onZrus: () => void;
  onHotovo: (nahradit: boolean) => void;
}) {
  const sirka = Math.max(...n.radky.map((r) => r.length));
  const novi = ucastniciZRadku(n.radky, n.zahlavi, n.role);
  const kontrola = kontrolaRozdeleniZeSouboru(novi);
  const ukazka = n.radky.slice(0, 8);
  const role: RoleSloupce[] = ['jmeno', 'prijmeni', 'pobocka', 'pozice', 'pohlavi', 'tym', 'nic'];
  return (
    <div class="nahled-sloupcu" data-testid="nahled-sloupcu">
      <h3>Co je ve kterém sloupci</h3>
      <p class="pozn">
        Zdroj: {n.zdroj}, {n.radky.length} řádků. Zkontrolujte, že sloupec Jméno sedí. Řádek se záhlavím se nenačte.
      </p>
      <label class="radek" style="margin:6px 0">
        Záhlaví:
        <select value={n.zahlavi ?? ''} onChange={(e) => onZmena({ ...n, zahlavi: (e.target as HTMLSelectElement).value === '' ? null : Number((e.target as HTMLSelectElement).value) })}>
          <option value="">žádné</option>
          {ukazka.map((_, i) => (
            <option key={i} value={i}>
              {i === 0 ? 'první řádek' : `řádky 1 až ${i + 1}`}
            </option>
          ))}
        </select>
      </label>
      <div class="ucastnici-tabulka">
        <table class="tab">
          <thead>
            <tr>
              {Array.from({ length: sirka }, (_, c) => (
                <th key={c}>
                  <select
                    value={n.role[c] ?? 'nic'}
                    data-testid={`role-${c}`}
                    onChange={(e) => {
                      const r = [...n.role];
                      r[c] = (e.target as HTMLSelectElement).value as RoleSloupce;
                      onZmena({ ...n, role: r });
                    }}
                  >
                    {role.map((x) => (
                      <option key={x} value={x}>
                        {NAZEV_ROLE[x]}
                      </option>
                    ))}
                  </select>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ukazka.map((r, i) => (
              <tr key={i} class={n.zahlavi !== null && i <= n.zahlavi ? 'nepritomen' : ''}>
                {Array.from({ length: sirka }, (_, c) => (
                  <td key={c}>{r[c] ?? ''}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p style="margin:8px 0" data-testid="nahled-pocet">
        Načte se <b>{novi.length}</b> lidí{novi.length ? `, například ${novi.slice(0, 3).map((x) => x.jmeno).join(', ')}` : ''}.
      </p>
      {n.role.includes('tym') && novi.length > 0 && (
        <div class={`zprava ${kontrola.chyba ? 'chyba' : 'info'}`} data-testid="nahled-rozdeleni">
          {kontrola.chyba
            ? `Soubor má čísla týmů, ale rozdělení nejde převzít: ${kontrola.chyba}`
            : `Soubor obsahuje hotové rozdělení do ${kontrola.tymu} týmů. ${maSeznam ? 'Nahrazením se' : 'Načtením se'} týmy převezmou přesně podle souboru.`}
        </div>
      )}
      {n.skryte > 0 && (
        <div class="zprava info" data-testid="nahled-skryte">
          V Excelu je skrytých {n.skryte} řádků (například filtrem). Aplikace je vynechala, načte jen ty, které v Excelu vidíte.
        </div>
      )}
      <div class="radek">
        <button class="tl hlavni" disabled={!novi.length} onClick={() => onHotovo(true)} data-testid="nacist-ucastniky">
          {maSeznam ? 'Nahradit seznam' : `Načíst ${novi.length} lidí`}
        </button>
        {maSeznam && (
          <button class="tl" disabled={!novi.length} onClick={() => onHotovo(false)}>
            Přidat k seznamu
          </button>
        )}
        <button class="tl male" onClick={onZrus}>
          Zrušit
        </button>
      </div>
    </div>
  );
}
