// Nouzový Excel: když aplikace nejde použít, soutěž se dohraje v sešitu se vzorci.
// Vzorce počítají místa, postupy i průběžné pořadí stejně jako aplikace. Shodu o postup nikdy nerozhodnou,
// políčko dalšího kola zůstane prázdné, dokud lektor nezapíše pořadí. Jména účastníků v sešitu nejsou.
import type { BunkaXlsx, ListXlsx } from '../data/xlsx';
import { STYL } from '../data/xlsx';
import { NAZEV_REZIMU } from './konstanty';
import {
  aktivniKola, had, koloDruhu, nenastoupilVKole, poradiKola, postupZKvalRozjizdky, slozeniKola, tabulkaLigy, vyrovnaneRozjizdky, vysledekVKole,
} from './poradi';
import type { Kolo, Soutez } from './types';

/** Kam vede pozice ve skupině: do pozice `po` platí `text`. */
interface Slot {
  po: number;
  text: string;
}

interface Skupina {
  od: number; // první řádek
  po: number; // poslední řádek
}

interface ListKola {
  nazev: string; // název listu
  faze: string;
  kval: boolean;
  skupiny: Skupina[]; // skupiny, ve kterých se počítá místo
  od: number;
  po: number;
}

const f = (vzorec: string, s: number = STYL.bezny): BunkaXlsx => ({ f: vzorec, s });
const vstup = (v: string | number | null): BunkaXlsx => ({ v, s: STYL.vstup });

const ref = (l: ListKola, sl: string, x: { od: number; po: number }) => `'${l.nazev}'!$${sl}$${x.od}:$${sl}$${x.po}`;
/** Číslo týmu, který je ve skupině na dané pozici (prázdné, dokud skupina nemá všechny výsledky nebo je tam shoda). */
const zPozice = (l: ListKola, sk: Skupina, pozice: number) => `IFERROR(INDEX(${ref(l, 'C', sk)},MATCH(${pozice},${ref(l, 'J', sk)},0)),"")`;
/** Kolo má u všech týmů výsledek. */
const hotovo = (l: ListKola) => `SUMPRODUCT((${ref(l, 'C', l)}="")+(${ref(l, 'K', l)}=""))=0`;

const HLAVICKA_KVAL = ['Rozjížďka', 'Figurína', 'Tým', 'Název', 'Výsledek %', '2. pokus %', 'Při shodě pořadí', 'Místo', 'Kam dál', 'Pozice', 'Počítá se', 'Klíč', 'Hotovo', 'Nasazení'];
const HLAVICKA_HRA = ['Rozjížďka', 'Figurína', 'Tým', 'Název', 'Výsledek % (nepovinné)', '2. pokus %', 'POŘADÍ z CPR Game', 'Místo', 'Kam dál', 'Pozice', 'Počítá se', 'Klíč', 'Hotovo', 'Nasazení'];

interface Rozjizdka {
  nazev: string;
  tymy: (number | string | null)[]; // číslo týmu, nebo vzorec
  ids: (string | null)[]; // jednotka, když je složení známé
}

export function nouzovyExcel(s: Soutez): ListXlsx[] {
  const kola = aktivniKola(s);
  if (!s.plan || kola.length === 0) throw new Error('Nouzový Excel jde stáhnout po potvrzení plánu.');
  const format = s.plan.format;
  const jednotky = [...s.jednotky].sort((a, b) => a.cislo - b.cislo);
  const J = jednotky.length;
  const cislo = new Map(jednotky.map((j) => [j.id, j.cislo]));
  const tymyOd = 2;
  const tymyPo = J + 1;
  const hotove = new Map<string, ListKola>();
  const listy: ListXlsx[] = [];

  /** Složí list kola. `rozdeleni` = tabulka nasazení vpravo (pořadí, vzorec týmu). */
  const pridejKolo = (kolo: Kolo, nazev: string, faze: string, rozj: Rozjizdka[], slotyListu: Slot[], volby: { spolecne?: boolean; druhy?: Kolo | null; nasazeniDo?: number; nasazeni?: string[]; zdroj?: ListKola; poznamka?: string } = {}) => {
    const kval = kolo.rezimQcpr === 'trenink';
    const l: ListKola = { nazev, faze, kval, skupiny: [], od: 2, po: 1 + rozj.reduce((a, r) => a + r.tymy.length, 0) };
    const radky: BunkaXlsx[][] = [[...(kval ? HLAVICKA_KVAL : HLAVICKA_HRA)]];
    let r = 2;
    const casti = rozj.map((x) => {
      const c = { od: r, po: r + x.tymy.length - 1 };
      r += x.tymy.length;
      return c;
    });
    l.skupiny = volby.spolecne ? [{ od: 2, po: l.po }] : casti;
    rozj.forEach((x, xi) => {
      const barva = xi % 2 ? STYL.pruh : STYL.bezny;
      const sk = volby.spolecne ? l.skupiny[0] : casti[xi];
      const R = (sl: string) => `$${sl}$${sk.od}:$${sl}$${sk.po}`;
      const vse = (sl: string) => `$${sl}$${l.od}:$${sl}$${l.po}`;
      x.tymy.forEach((t, i) => {
        const n = casti[xi].od + i;
        const h = predvypln(s, kolo, volby.druhy ?? null, x.ids[i]);
        const spolu = `SUMPRODUCT(--(${R('H')}=H${n}))`;
        const shoda = slotyListu.slice(0, -1).map((z) => `AND(H${n}<=${z.po},H${n}+${spolu}-1>${z.po})`);
        const oPostup = shoda.length ? `OR(${shoda.join(',')})` : 'FALSE';
        const kam = slotyListu.reduceRight((zbytek, z) => `IF(J${n}<=${z.po},"${z.text}",${zbytek})`, '""');
        // Shodu rozhodne pořadí od lektora, u týmů s N stejně.
        const rucne = `SUMPRODUCT((${R('K')}=K${n})*ISNUMBER(${R('G')})*(${R('G')}<G${n}))`;
        const misto = kval
          ? `SUMPRODUCT(ISNUMBER(${R('K')})*(${R('K')}>K${n}))+1+${rucne}`
          : `SUMPRODUCT(ISNUMBER(${R('K')})*(${R('K')}<K${n}))+1`;
        const procenta = kval ? `K${n}` : `IF(SUMPRODUCT((${vse('H')}=H${n})*(${vse('K')}<>"N")*(1-ISNUMBER(${vse('E')})))>0,0,E${n})`;
        radky.push([
          { v: x.nazev, s: barva },
          { v: (i % 6) + 1, s: barva },
          typeof t === 'string' ? f(t, STYL.vstup) : vstup(t),
          f(`IF(C${n}="","",IFERROR(INDEX('Týmy'!$B$${tymyOd}:$B$${tymyPo},MATCH(C${n},'Týmy'!$A$${tymyOd}:$A$${tymyPo},0)),"NEZNÁMÝ TÝM"))`, barva),
          vstup(h.vysledek),
          vstup(h.druhy),
          vstup(h.poradi),
          f(`IF(K${n}="","",IF(K${n}="N",COUNT(${R('K')})+1+${rucne},${misto}))`, STYL.tucny),
          f(`IF(OR(K${n}="",M${n}=0),"",IF(${oPostup},"SHODA O POSTUP: zapište pořadí",${slotyListu.length ? kam : `IF(${spolu}>1,"SHODA: stejné místo","")`}))`, barva),
          f(`IF(OR(H${n}="",M${n}=0),"",IF(${oPostup},"",H${n}+COUNTIF($H$${sk.od}:H${n},H${n})-1))`),
          f(kval ? `IF(COUNT(E${n}:F${n})>0,MAX(E${n}:F${n}),IF(COUNTA(E${n}:F${n})>0,"N",""))` : `IF(OR(E${n}="N",G${n}="N"),"N",IF(ISNUMBER(G${n}),G${n},""))`),
          f(`IF(H${n}="",99000,IF(K${n}="N",H${n}*1000+500,H${n}*1000-${procenta}))`),
          f(`IF(SUMPRODUCT((${R('C')}="")+(${R('K')}=""))=0,1,0)`),
          f(volby.nasazeniDo ? `IF(ISNUMBER(J${n}),IF(J${n}<=${volby.nasazeniDo},L${n}+ROW()/1000000,""),"")` : '""'),
        ]);
      });
    });
    if (volby.nasazeni) {
      radky[0].push(null, 'Nasazení', 'Tým', 'Shoda v nasazení');
      const z = volby.zdroj;
      const klic = (n: number) => `INDEX(${ref(z!, 'L', z!)},MATCH(Q${n},${ref(z!, 'C', z!)},0))`;
      const stejny = (n: number, m: number) => (m < 2 || m > volby.nasazeni!.length + 1 ? 'FALSE' : `IFERROR(${klic(n)}=${klic(m)},FALSE)`);
      volby.nasazeni.forEach((v, i) => {
        while (radky.length <= i + 1) radky.push(Array(14).fill(null));
        const n = i + 2;
        radky[i + 1].push(null, i + 1, f(v), z ? f(`IF(Q${n}="","",IF(OR(${stejny(n, n - 1)},${stejny(n, n + 1)}),"SHODA: pořadí můžete přepsat",""))`) : null);
      });
    }
    if (volby.poznamka) radky.push([], [{ v: volby.poznamka, s: STYL.bezny }]);
    listy.push({
      nazev,
      radky,
      sirky: [24, 9, 7, 24, 13, 13, 18, 8, 34, 8, 8, 8, 8, 8, 3, 10, 8, 32],
      skryte: [...(volby.druhy ? [] : [5]), 9, 10, 11, 12, 13],
      zvyraznit: { oblast: `I2:I${l.po}`, text: 'SHODA' },
    });
    hotove.set(kolo.druh, l);
    return l;
  };

  /** Složení, které už aplikace zná (i s rozhodnutými shodami a losem), nebo null. */
  const zAplikace = (kolo: Kolo): string[][] | null => {
    if (kolo.stav !== 'planovano') return kolo.skupiny;
    const sl = slozeniKola(s, kolo);
    return sl.ok ? sl.skupiny : null;
  };
  /** Složení kola: podle aplikace, když ho už zná, jinak vzorce. */
  const slozeni = (kolo: Kolo, nazvy: string[], vzorce: string[][]): Rozjizdka[] => {
    const zname = zAplikace(kolo);
    return zname
      ? zname.map((g, i) => ({ nazev: nazvy[i] ?? kolo.nazev, tymy: g.map((id) => cislo.get(id)!), ids: g }))
      : vzorce.map((g, i) => ({ nazev: nazvy[i] ?? kolo.nazev, tymy: g, ids: g.map(() => null) }));
  };

  const zakladni = (kolo: Kolo, skupiny: string[][]): Rozjizdka[] =>
    skupiny.map((g, i) => ({ nazev: skupiny.length > 1 ? `${kolo.nazev} ${i + 1}` : kolo.nazev, tymy: g.map((id) => cislo.get(id)!), ids: g }));

  const liga = format === 'liga' ? rozhodnuteShodyLigy(s) : null;
  listy.push({ nazev: 'Týmy', radky: [['Tým', 'Název', 'Členů', ...(liga ? ['Při shodě bodů pořadí'] : [])], ...jednotky.map((j): BunkaXlsx[] => [j.cislo, vstup(j.nazev), j.clenu, ...(liga ? [vstup(liga.get(j.id) ?? null)] : [])])], sirky: [8, 32, 8, 22] });

  const vsechny = jednotky.map((j) => j.id);
  if (format === 'liga') {
    const kolaListu = kola.map((k, i) => {
      const l = pridejKolo(k, `Kolo ${i + 1}`, k.nazev, zakladni(k, [vsechny]), []);
      return l;
    });
    listy.splice(1, 0, listLigy(kolaListu, J, tymyOd, tymyPo));
  } else {
    const kvalKolo = koloDruhu(s, 'kval')!;
    const kval2 = koloDruhu(s, 'kval2');
    const skupinyKval = vyrovnaneRozjizdky(vsechny);
    const n = format === 'k48' ? 18 : postupZKvalRozjizdky(format);
    const male = koloDruhu(s, 'male');
    const boj = koloDruhu(s, 'boj');
    const roz = koloDruhu(s, 'rozstrel');
    const semi = koloDruhu(s, 'semi');
    const fin = koloDruhu(s, 'finale')!;
    const mimo = 99;
    const slotyKval: Slot[] =
      format === 'k12' ? [{ po: 3, text: 'FINÁLE' }, { po: mimo, text: male ? 'MALÉ FINÁLE' : 'KONČÍ' }]
      : format === 'k24' ? [{ po: 4, text: 'SEMIFINÁLE' }, { po: mimo, text: 'KONČÍ' }]
      : format === 'k24p' ? [{ po: 4, text: 'ROZSTŘELY' }, { po: 5, text: 'BOJ O 17. MÍSTO' }, { po: mimo, text: 'BOJ O 18. MÍSTO' }]
      : [{ po: 18, text: 'ROZSTŘELY' }, { po: mimo, text: 'KONČÍ' }];
    const kv = pridejKolo(kvalKolo, 'Kvalifikace', 'KVALIFIKACE', zakladni(kvalKolo, skupinyKval), slotyKval, { spolecne: format === 'k48', druhy: kval2, nasazeniDo: format === 'k48' ? undefined : n });

    /** Týmy s postupem seřazené podle místa a procent (nasazení hadem). */
    const nasazeniZ = (l: ListKola, pocet: number) =>
      Array.from({ length: pocet }, (_, i) => `IF(COUNT(${ref(l, 'N', l)})=${pocet},INDEX(${ref(l, 'C', l)},MATCH(SMALL(${ref(l, 'N', l)},${i + 1}),${ref(l, 'N', l)},0)),"")`);
    const hadem = (pocet: number, skupin: number) => {
      const g: string[][] = Array.from({ length: skupin }, () => []);
      for (let i = 0; i < pocet; i++) g[had(i, skupin)].push(`Q${i + 2}`);
      return g;
    };

    if (format === 'k12') {
      if (male) {
        const poradi: string[] = [];
        for (let p = 3; p < 6; p++) skupinyKval.forEach((g, i) => g[p] && poradi.push(zPozice(kv, kv.skupiny[i], p + 1)));
        pridejKolo(male, 'Malé finále', 'MALÉ FINÁLE', slozeni(male, [male.nazev], [poradi]), []);
      }
      const poradi: string[] = [];
      for (let p = 0; p < 3; p++) skupinyKval.forEach((g, i) => g[p] && poradi.push(zPozice(kv, kv.skupiny[i], p + 1)));
      pridejKolo(fin, 'Finále', 'FINÁLE', slozeni(fin, [fin.nazev], [poradi]), []);
    } else {
      let zdroj = kv;
      if (roz) {
        let serie: string[];
        if (format === 'k24p') {
          serie = nasazeniZ(kv, skupinyKval.length * 4);
          const boje: { nazev: string; tymy: string[] }[] = [];
          const vitezove: (number | string)[] = [];
          for (let p = 4; p < 6; p++) {
            const t = skupinyKval.map((g, i) => (g[p] ? zPozice(kv, kv.skupiny[i], p + 1) : '')).filter(Boolean);
            if (t.length === 1) vitezove.push(t[0]);
            else if (t.length > 1) {
              vitezove.push(boje.length);
              boje.push({ nazev: `BOJ O ${skupinyKval.length * 4 + 1 + (p - 4)}. MÍSTO`, tymy: t });
            }
          }
          if (boj && boje.length) {
            const b = pridejKolo(boj, 'Boje o postup', 'BOJ O POSTUP', slozeni(boj, boje.map((x) => x.nazev), boje.map((x) => x.tymy)), [{ po: 1, text: 'ROZSTŘELY' }, { po: mimo, text: 'KONČÍ' }]);
            // Kdo je v boji sám, postupuje bez boje, stejně jako v aplikaci až po odehrání bojů.
            serie.push(...vitezove.map((v) => (typeof v === 'number' ? zPozice(b, b.skupiny[v], 1) : `IF(${hotovo(b)},${v},"")`)));
          }
        } else serie = Array.from({ length: 18 }, (_, i) => zPozice(kv, kv.skupiny[0], i + 1));
        zdroj = pridejKolo(roz, 'Rozstřely', 'ROZSTŘEL', slozeni(roz, ['ROZSTŘEL 1', 'ROZSTŘEL 2', 'ROZSTŘEL 3'], hadem(serie.length, 3)), [{ po: 4, text: 'SEMIFINÁLE' }, { po: mimo, text: 'KONČÍ' }], {
          nasazeniDo: 4, nasazeni: zAplikace(roz) ? undefined : serie, zdroj: format === 'k24p' ? kv : undefined,
        });
      }
      const znameSemi = !!zAplikace(semi!);
      const se = pridejKolo(semi!, 'Semifinále', 'SEMIFINÁLE', slozeni(semi!, ['SEMIFINÁLE 1', 'SEMIFINÁLE 2'], hadem(12, 2)), [{ po: 3, text: 'FINÁLE' }, { po: mimo, text: 'KONČÍ' }], {
        nasazeni: znameSemi ? undefined : nasazeniZ(zdroj, 12), zdroj,
        poznamka: s.nastaveni.semifinaleZpusob === 'los' && !znameSemi ? 'Sešit dělí semifinále podle pořadí. Když losujete, přepište čísla týmů ve sloupci Tým podle losu.' : undefined,
      });
      const poradi: string[] = [];
      for (let p = 1; p <= 3; p++) poradi.push(zPozice(se, se.skupiny[0], p), zPozice(se, se.skupiny[1], p));
      pridejKolo(fin, 'Finále', 'FINÁLE', slozeni(fin, [fin.nazev], [poradi]), []);
    }
    listy.splice(1, 0, listPoradi(hotove, J, tymyOd, tymyPo));
  }
  return [navod(s, kola), ...listy];
}

/** Místa týmů, u kterých lektor rozhodl shodu bodů i místa ve finále. */
function rozhodnuteShodyLigy(s: Soutez): Map<string, number> {
  const { radky } = tabulkaLigy(s);
  const out = new Map<string, number>();
  for (const r of radky) {
    if (r.mistoFinale !== null && radky.some((x) => x !== r && x.body === r.body && x.mistoFinale === r.mistoFinale && x.misto !== r.misto)) out.set(r.jednotkaId, r.misto);
  }
  return out;
}

/** Co už aplikace o týmu v kole ví. */
function predvypln(s: Soutez, kolo: Kolo, druhy: Kolo | null, id: string | null): { vysledek: number | string | null; druhy: number | string | null; poradi: number | string | null } {
  const prazdne = { vysledek: null, druhy: null, poradi: null };
  if (!id || kolo.stav === 'planovano') return prazdne;
  const celkem = (k: Kolo) => (k.stav === 'planovano' ? null : vysledekVKole(s, k.id, id)?.hodnoty.celkem ?? (nenastoupilVKole(s, k.id, id) ? 'N' : null));
  // O postupu a pořadí rozhoduje poslední pokus kvalifikace (počítá se lepší z obou).
  const skupina = poradiKola(s, druhy && druhy.stav !== 'planovano' ? druhy : kolo).skupiny.find((g) => g.radky.some((r) => r.jednotkaId === id));
  const radek = skupina?.radky.find((r) => r.jednotkaId === id);
  if (kolo.rezimQcpr === 'trenink') {
    // Rozhodnutá shoda: stejná procenta, ale jiné místo.
    const stejni = radek && !radek.nenastoupil ? skupina!.radky.filter((r) => r.skore === radek.skore && !r.nenastoupil) : [];
    const rozhodnuto = new Set(stejni.map((r) => r.misto)).size > 1;
    return { vysledek: celkem(kolo), druhy: druhy ? celkem(druhy) : null, poradi: rozhodnuto ? radek!.misto : null };
  }
  const v = vysledekVKole(s, kolo.id, id);
  if (nenastoupilVKole(s, kolo.id, id)) return { ...prazdne, poradi: 'N' };
  // Starší soutěže pořadí z CPR Game nemají, řadí se podle procent.
  return { ...prazdne, vysledek: v?.hodnoty.celkem ?? null, poradi: v ? v.umisteni ?? radek?.misto ?? null : null };
}

const HLAVICKA_PORADI = ['Místo', 'Tým', 'Název', 'Fáze', '', 'Tým', 'Klíč', 'Klíč s řádkem', 'Fáze'];

/** Seřazené pořadí ze sloupců F až I: tým, klíč (menší = lepší), klíč bez shod, popis. */
function serazene(vypocet: (n: number) => [BunkaXlsx, BunkaXlsx], J: number, tymyOd: number, tymyPo: number, hlavicka: BunkaXlsx[]): ListXlsx {
  const radky: BunkaXlsx[][] = [hlavicka];
  const sl = (x: string) => `$${x}$2:$${x}$${J + 1}`;
  for (let i = 0; i < J; i++) {
    const n = i + 2;
    const kde = `MATCH(SMALL(${sl('H')},${i + 1}),${sl('H')},0)`;
    const [klic, faze] = vypocet(n);
    radky.push([
      f(`SUMPRODUCT(--(${sl('G')}<INDEX(${sl('G')},${kde})))+1`, STYL.tucny),
      f(`INDEX(${sl('F')},${kde})`),
      f(`INDEX('Týmy'!$B$${tymyOd}:$B$${tymyPo},${kde})`),
      f(`INDEX(${sl('I')},${kde})`),
      null,
      f(`'Týmy'!A${n}`),
      klic,
      f(`G${n}+ROW()/1000000`),
      faze,
    ]);
  }
  return { nazev: 'Průběžné pořadí', radky, sirky: [8, 8, 32, 20, 3, 8, 8, 8, 8], skryte: [5, 6, 7, 8] };
}

/** Kdo postoupil dál, je vždy výš. Nedohrané kolo řadí své týmy podle předchozího. */
function listPoradi(kola: Map<string, ListKola>, J: number, tymyOd: number, tymyPo: number): ListXlsx {
  const kv = kola.get('kval')!;
  const roz = kola.get('rozstrel');
  const semi = kola.get('semi');
  const boj = kola.get('boj');
  // Boje o postup a malé finále mění pořadí až po dohrání, do té doby platí kvalifikace.
  type Uroven = { l: ListKola; cast: { od: number; po: number }; pred: ListKola; azHotove?: boolean };
  const urovne: Uroven[] = [];
  const fin = kola.get('finale')!;
  urovne.push({ l: fin, cast: fin, pred: semi ?? kv });
  if (semi) urovne.push({ l: semi, cast: semi, pred: roz ?? kv });
  if (roz) urovne.push({ l: roz, cast: roz, pred: kv });
  if (boj) for (const sk of boj.skupiny) urovne.push({ l: boj, cast: sk, pred: kv, azHotove: true });
  const male = kola.get('male');
  if (male) urovne.push({ l: male, cast: male, pred: kv, azHotove: true });
  const klicV = (l: ListKola, n: number) => `IFERROR(INDEX(${ref(l, 'L', l)},MATCH(F${n},${ref(l, 'C', l)},0)),99000)`;
  return serazene(
    (n) => {
      let klic = `9000000+${klicV(kv, n)}`;
      let faze = `"${kv.faze}"`;
      for (let i = urovne.length - 1; i >= 0; i--) {
        const { l, cast, pred, azHotove } = urovne[i];
        const jeTam = `ISNUMBER(MATCH(F${n},${ref(l, 'C', cast)},0))`;
        const je = azHotove ? `AND(${jeTam},${hotovo(l)})` : jeTam;
        klic = `IF(${je},${(i + 1) * 1000000}+IF(${hotovo(l)},${klicV(l, n)},${klicV(pred, n)}),${klic})`;
        faze = `IF(${je},IF(${hotovo(l)},"${l.faze}","${pred.faze}"),${faze})`;
      }
      return [f(klic), f(faze)];
    },
    J, tymyOd, tymyPo, HLAVICKA_PORADI,
  );
}

/** Liga: součet bodů (první má tolik bodů, kolik je týmů, NENASTOUPIL nulu), při shodě lepší místo ve finále. */
function listLigy(kola: ListKola[], J: number, tymyOd: number, tymyPo: number): ListXlsx {
  const posledni = kola[kola.length - 1];
  return serazene(
    (n) => {
      const body = kola.map((l) => `IF(ISNUMBER('${l.nazev}'!$H$${n}),IF('${l.nazev}'!$K$${n}="N",0,${J + 1}-'${l.nazev}'!$H$${n}),0)`).join('+');
      return [f(`1000000-(${body})*100+IF(ISNUMBER('${posledni.nazev}'!$H$${n}),'${posledni.nazev}'!$H$${n},99)+IF(ISNUMBER('Týmy'!$D$${n}),'Týmy'!$D$${n}/100,0)`), f(body)];
    },
    J, tymyOd, tymyPo, ['Místo', 'Tým', 'Název', 'Body', '', 'Tým', 'Klíč', 'Klíč s řádkem', 'Body'],
  );
}

function navod(s: Soutez, kola: Kolo[]): ListXlsx {
  const text = (t: string): BunkaXlsx[] => [{ v: t, s: STYL.zalomit }];
  return {
    nazev: 'Návod',
    sirky: [110],
    radky: [
      [`Nouzový sešit: ${s.nazev || 'KPR World Cup'}`],
      text('Použijte ho, jen když aplikace nejde. Obsahuje zveřejněné výsledky ve chvíli stažení, dál pište sem.'),
      text('1. Pište jen do žlutých políček. Ostatní počítají vzorce.'),
      text('2. Kvalifikace: do sloupce Výsledek % napište celkové skóre z QCPR.'),
      text('3. Kola v CPR Game: do sloupce POŘADÍ napište pořadí z QCPR, 1 je nejlepší. Rozhoduje pořadí, procenta jsou nepovinná.'),
      text('4. Tým nenastoupil: v kvalifikaci napište N místo procent, v CPR Game N místo pořadí.'),
      text('5. SHODA O POSTUP: sešit ji nerozhodne a políčko v dalším kole zůstane prázdné. V kvalifikaci zapište 1, 2 do sloupce Při shodě pořadí, v CPR Game opravte pořadí. U shody dvou týmů s N přepište číslo týmu v dalším kole.'),
      text('6. Týmy v dalším kole se doplní samy, až jsou zapsané všechny výsledky. Číslo týmu jde kdykoliv přepsat.'),
      text('7. SHODA v nasazení (sloupec vpravo) nemění, kdo postupuje, jen do které skupiny jde. Pořadí ve sloupci Tým u nasazení můžete přepsat.'),
      text('8. List Průběžné pořadí ukazuje celkové pořadí. Kdo postoupil dál, je vždy výš.'),
      ...(s.plan?.format === 'liga' ? [text('Liga: rozhodují body, pak místo ve finále. Zbylou shodu zapište na listu Týmy do sloupce Při shodě bodů pořadí.')] : []),
      [],
      text(`Kola: ${kola.map((k) => `${k.nazev} (${NAZEV_REZIMU[k.rezimQcpr]}, ${k.delka} min)`).join(', ')}.`),
      text('Jména účastníků v sešitu nejsou.'),
    ],
  };
}
