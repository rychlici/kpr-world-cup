import { describe, expect, it } from 'vitest';
import {
  duplicity,
  kamOpozdilce,
  kamVracejiciho,
  procBezTymu,
  kontrolaRozdeleniZeSouboru,
  rovnomerneVelikosti,
  tabulkyRozdeleni,
  navrhniSloupce,
  rozdelDoTymu,
  rozdelText,
  statistikaRozdeleni,
  ucastniciZRadku,
} from '../../src/core/ucastnici';
import { navrhTymu } from '../../src/core/tymy';
import { dekodujText, radkyZPolozek, radkyZXlsx } from '../../src/data/soubory';
import { vytvorXlsx } from '../../src/data/xlsx';

function semenna(seed: number) {
  let x = seed >>> 0;
  return () => {
    x = (x * 1664525 + 1013904223) >>> 0;
    return x / 2 ** 32;
  };
}

/** Malý ZIP (jako .xlsx) pro testy, jen webová API. */
async function zip(soubory: Record<string, string>): Promise<ArrayBuffer> {
  const enc = new TextEncoder();
  const casti: Uint8Array<ArrayBuffer>[] = [];
  const centralni: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;
  const hlava = (n: number, fn: (v: DataView) => void) => {
    const b = new Uint8Array(n);
    fn(new DataView(b.buffer));
    return b;
  };
  for (const [nazev, obsah] of Object.entries(soubory)) {
    const jm = enc.encode(nazev);
    const surova = enc.encode(obsah);
    const data = new Uint8Array(await new Response(new Blob([surova]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
    const lok = hlava(30, (v) => {
      v.setUint32(0, 0x04034b50, true);
      v.setUint16(8, 8, true);
      v.setUint32(18, data.length, true);
      v.setUint32(22, surova.length, true);
      v.setUint16(26, jm.length, true);
    });
    const cen = hlava(46, (v) => {
      v.setUint32(0, 0x02014b50, true);
      v.setUint16(10, 8, true);
      v.setUint32(20, data.length, true);
      v.setUint32(24, surova.length, true);
      v.setUint16(28, jm.length, true);
      v.setUint32(42, offset, true);
    });
    casti.push(lok, jm, data);
    centralni.push(cen, jm);
    offset += lok.length + jm.length + data.length;
  }
  const delkaCd = centralni.reduce((a, b) => a + b.length, 0);
  const pocet = Object.keys(soubory).length;
  const konec = hlava(22, (v) => {
    v.setUint32(0, 0x06054b50, true);
    v.setUint16(8, pocet, true);
    v.setUint16(10, pocet, true);
    v.setUint32(12, delkaCd, true);
    v.setUint32(16, offset, true);
  });
  return new Blob([...casti, ...centralni, konec]).arrayBuffer();
}

describe('načtení seznamu', () => {
  it('text z Excelu (tabulátory) se záhlavím', () => {
    const r = rozdelText('Č.\tPříjmení\tJméno\tStředisko\tFunkce\tPodpis\n1\tNovák\tJan\tBrno\tskladník\t\n2\tSvobodová\tEva\tPraha\túčetní\t\n');
    const n = navrhniSloupce(r);
    expect(n.zahlavi).toBe(0);
    expect(n.role).toEqual(['nic', 'prijmeni', 'jmeno', 'pobocka', 'pozice', 'nic']);
    expect(ucastniciZRadku(r, n.zahlavi, n.role)).toEqual([
      { jmeno: 'Novák Jan', pobocka: 'Brno', pozice: 'skladník' },
      { jmeno: 'Svobodová Eva', pobocka: 'Praha', pozice: 'účetní' },
    ]);
  });

  it('jen jména bez záhlaví, s číslováním', () => {
    const r = rozdelText('1. Jan Novák\n2. Eva Svobodová\n\nPetr Malý\n');
    const n = navrhniSloupce(r);
    expect(n.zahlavi).toBeNull();
    expect(ucastniciZRadku(r, n.zahlavi, n.role).map((x) => x.jmeno)).toEqual(['Jan Novák', 'Eva Svobodová', 'Petr Malý']);
  });

  it('středníky a uvozovky, CSV s čárkou', () => {
    expect(rozdelText('Novák Jan; Brno; skladník')).toEqual([['Novák Jan', 'Brno', 'skladník']]);
    expect(rozdelText('jméno,pobočka\n"Novák, Jan",Brno', true)).toEqual([['jméno', 'pobočka'], ['Novák, Jan', 'Brno']]);
    // Vložený text čárky nerozděluje (Novák, Jan je jedno jméno).
    expect(rozdelText('Novák, Jan')).toEqual([['Novák, Jan']]);
  });

  it('bez záhlaví: číslo, jméno, pobočka, pozice', () => {
    const r = rozdelText('1\tNovák Jan\tBrno\tskladník\n2\tMalá Eva\tPraha\túčetní');
    const n = navrhniSloupce(r);
    expect(n.role).toEqual(['nic', 'jmeno', 'pobocka', 'pozice']);
  });

  it('Windows-1250 z českého Excelu', () => {
    const b = new Uint8Array([0x8a, 0x9d, 0x61, 0x73, 0x74, 0x6e, 0xfd]); // Šťastný
    expect(dekodujText(b)).toBe('Šťastný');
  });

  it('stejná jména najde i v jiném pořadí a bez diakritiky', () => {
    expect(duplicity([{ id: 'a', jmeno: 'Novák Jan' }, { id: 'b', jmeno: 'jan novak' }, { id: 'c', jmeno: 'Eva Malá' }])).toEqual([['a', 'b']]);
  });

  it('xlsx: sdílené texty, vložený text, prázdné buňky', async () => {
    const data = await zip({
      'xl/workbook.xml': '<workbook><sheets><sheet name="Prezence" sheetId="1" r:id="rId1"/></sheets></workbook>',
      'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml" Type="x"/></Relationships>',
      'xl/sharedStrings.xml': '<sst><si><t>Jméno</t></si><si><t>Pobočka</t></si><si><r><t>Nová</t></r><r><t xml:space="preserve">k Jan</t></r></si><si><t>Brno &amp; okolí</t></si></sst>',
      'xl/worksheets/sheet1.xml':
        '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row>' +
        '<row r="2"><c r="A2" t="s"><v>2</v></c><c r="C2" t="s"><v>3</v></c></row>' +
        '<row r="3"><c r="A3" t="inlineStr"><is><t>Malá Eva</t></is></c><c r="C3" t="str"><v>Praha</v></c></row></sheetData></worksheet>',
    });
    expect(await radkyZXlsx(data)).toEqual([
      ['Jméno', '', 'Pobočka'],
      ['Novák Jan', '', 'Brno & okolí'],
      ['Malá Eva', '', 'Praha'],
    ]);
  });

  it('xlsx: řádky skryté filtrem vynechá a spočítá', async () => {
    const data = await zip({
      'xl/workbook.xml': '<workbook><sheets><sheet name="Odpovede" sheetId="1" r:id="rId1"/></sheets></workbook>',
      'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml" Type="x"/></Relationships>',
      'xl/worksheets/sheet1.xml':
        '<worksheet><sheetData>' +
        '<row r="1"><c r="A1" t="inlineStr"><is><t>Meno a priezvisko</t></is></c><c r="B1" t="inlineStr"><is><t>Krajina</t></is></c><c r="C1" t="inlineStr"><is><t>Zúčastním sa</t></is></c></row>' +
        '<row r="2"><c r="A2" t="inlineStr"><is><t>Adam Schneider</t></is></c><c r="B2" t="inlineStr"><is><t>CZ</t></is></c><c r="C2" t="inlineStr"><is><t>Áno</t></is></c></row>' +
        '<row r="3" hidden="1"><c r="A3" t="inlineStr"><is><t>Lucia Popovcová</t></is></c><c r="B3" t="inlineStr"><is><t>CZ</t></is></c><c r="C3" t="inlineStr"><is><t>Nie</t></is></c></row>' +
        '<row r="4"><c r="A4" t="inlineStr"><is><t>Andrej Sláma</t></is></c><c r="B4" t="inlineStr"><is><t>SK</t></is></c><c r="C4" t="inlineStr"><is><t>Áno</t></is></c></row>' +
        '</sheetData></worksheet>',
    });
    const info = { skryteRadky: 0 };
    const r = await radkyZXlsx(data, info);
    expect(info.skryteRadky).toBe(1);
    const n = navrhniSloupce(r);
    expect(n.zahlavi).toBe(0);
    expect(n.role).toEqual(['jmeno', 'pobocka', 'nic']);
    expect(ucastniciZRadku(r, n.zahlavi, n.role)).toEqual([
      { jmeno: 'Adam Schneider', pobocka: 'CZ', pozice: '' },
      { jmeno: 'Andrej Sláma', pobocka: 'SK', pozice: '' },
    ]);
  });

  it('slovenské záhlaví: priezvisko a meno, pozícia', () => {
    const r = rozdelText('Priezvisko\tMeno\tStredisko\tPozícia\nNovák\tJán\tŽilina\tvodič');
    const n = navrhniSloupce(r);
    expect(n.zahlavi).toBe(0);
    expect(n.role).toEqual(['prijmeni', 'jmeno', 'pobocka', 'pozice']);
  });

  it('bez záhlaví: sloupec ano/ne není pozice', () => {
    const r = rozdelText('Jan Novák\tBrno\tano\nEva Malá\tPraha\tne\nPetr Sýkora\tBrno\tano');
    expect(navrhniSloupce(r).role).toEqual(['jmeno', 'pobocka', 'nic']);
  });

  it('PDF: kousky textu se složí do řádků a buněk podle polohy', () => {
    const p = (str: string, x: number, y: number, width: number) => ({ str, transform: [10, 0, 0, 10, x, y], width, height: 10 });
    expect(
      radkyZPolozek([p('Novák', 50, 700, 30), p('Jan', 82, 700, 16), p('Brno', 200, 700, 22), p('Malá Eva', 50, 685, 40), p('Praha', 200, 685.5, 26)]),
    ).toEqual([
      ['Novák Jan', 'Brno'],
      ['Malá Eva', 'Praha'],
    ]);
  });
});

describe('míchání do týmů', () => {
  const firma = () => {
    const pobocky = ['Brno', 'Praha', 'Ostrava', 'Plzeň'];
    const pozice = ['skladník', 'řidič', 'účetní'];
    // Nerovnoměrné: Brno 40, Praha 30, Ostrava 25, Plzeň 15.
    const pocty = [40, 30, 25, 15];
    const lidi: { id: string; pobocka: string; pozice: string }[] = [];
    pocty.forEach((n, i) => {
      for (let j = 0; j < n; j++) lidi.push({ id: `${i}-${j}`, pobocka: pobocky[i], pozice: pozice[j % 3] });
    });
    return lidi;
  };

  it('dodrží velikosti týmů a každý je právě jednou', () => {
    const lidi = firma();
    const v = navrhTymu(lidi.length)!.velikosti;
    const t = rozdelDoTymu(lidi, v, { podle: ['pobocka', 'pozice'], nesmiSpolu: [], nahoda: semenna(1) });
    expect(t.map((x) => x.length)).toEqual(v);
    expect(new Set(t.flat()).size).toBe(lidi.length);
  });

  it('rozprostře pobočky co nejrovnoměrněji', () => {
    const lidi = firma();
    const v = navrhTymu(lidi.length)!.velikosti; // 110 lidí: 24 týmů
    for (const seed of [1, 2, 3]) {
      const t = rozdelDoTymu(lidi, v, { podle: ['pobocka', 'pozice'], nesmiSpolu: [], nahoda: semenna(seed) });
      const [pob, poz] = statistikaRozdeleni(lidi, t, ['pobocka', 'pozice']);
      expect(pob.nejvic).toBe(pob.nejmene); // Brno 40 lidí do 24 týmů: nejvýš 2 v týmu
      expect(pob.nejmene).toBe(2);
      expect(poz.nejvic).toBeLessThanOrEqual(poz.nejmene + 1);
    }
  });

  it('bez kritérií je to čistě náhodné a pokaždé jinak', () => {
    const lidi = firma();
    const v = navrhTymu(lidi.length)!.velikosti;
    const a = rozdelDoTymu(lidi, v, { podle: [], nesmiSpolu: [], nahoda: semenna(5) });
    const b = rozdelDoTymu(lidi, v, { podle: [], nesmiSpolu: [], nahoda: semenna(6) });
    expect(a).not.toEqual(b);
  });

  it('dvojice, které nesmí být spolu, dá do různých týmů', () => {
    const lidi = firma();
    const v = navrhTymu(lidi.length)!.velikosti;
    const zakaz: [string, string][] = [
      ['0-0', '0-1'],
      ['0-0', '1-0'],
      ['2-3', '3-4'],
    ];
    for (const seed of [7, 8]) {
      const t = rozdelDoTymu(lidi, v, { podle: ['pobocka'], nesmiSpolu: zakaz, nahoda: semenna(seed) });
      for (const [a, b] of zakaz) expect(t.some((x) => x.includes(a) && x.includes(b))).toBe(false);
    }
  });

  it('nesedí počet lidí s velikostmi týmů', () => {
    expect(() => rozdelDoTymu(firma(), [5, 5], { podle: [], nesmiSpolu: [], nahoda: semenna(1) })).toThrow();
  });

  it('opozdilec nejde do týmu s někým, s kým nesmí být spolu', () => {
    const c = (id: string) => ({ id, pobocka: '', pozice: '' });
    const tymy = [
      { cislo: 1, clenove: [c('a')] },
      { cislo: 2, clenove: [c('b'), c('d'), c('e')] },
    ];
    expect(kamOpozdilce(c('x'), tymy, [], semenna(1))).toBe(1);
    expect(kamOpozdilce(c('x'), tymy, [], semenna(1), [['a', 'x']])).toBe(2);
    expect(kamOpozdilce(c('x'), tymy, [], semenna(1), [['x', 'a']])).toBe(2);
    expect(kamOpozdilce(c('x'), tymy, [], semenna(1), [['x', 'a'], ['b', 'x']])).toBeNull();
    expect(procBezTymu('X', tymy)).toMatch(/nesmí být spolu/);
    expect(procBezTymu('X', [{ clenove: Array.from({ length: 6 }, (_, i) => c(String(i))) }])).toMatch(/plné/);
  });

  it('odškrtnutý člověk se vrátí do svého týmu, i když je jiný menší', () => {
    const c = (id: string) => ({ id, pobocka: '', pozice: '' });
    const tymy = [
      { cislo: 1, clenove: [c('a')] },
      { cislo: 2, clenove: [c('b'), c('d'), c('e')] },
    ];
    expect(kamVracejiciho({ ...c('x'), puvodniTym: 2 }, tymy, [], semenna(1))).toBe(2);
    expect(kamVracejiciho({ ...c('x'), puvodniTym: 2 }, tymy, [], semenna(1), [['x', 'b']])).toBe(1);
    expect(kamVracejiciho({ ...c('x'), puvodniTym: 9 }, tymy, [], semenna(1))).toBe(1);
    const plny = [tymy[0], { cislo: 2, clenove: Array.from({ length: 6 }, (_, i) => c(`p${i}`)) }];
    expect(kamVracejiciho({ ...c('x'), puvodniTym: 2 }, plny, [], semenna(1))).toBe(1);
  });

  it('opozdilec jde do nejmenšího týmu bez lidí z jeho pobočky', () => {
    const c = (id: string, pobocka: string) => ({ id, pobocka, pozice: '' });
    const tymy = [
      { cislo: 1, clenove: [c('a', 'Brno'), c('b', 'Praha'), c('c', 'Plzeň'), c('d', 'Kolín')] },
      { cislo: 2, clenove: [c('e', 'Brno'), c('f', 'Praha'), c('g', 'Plzeň')] },
      { cislo: 3, clenove: [c('h', 'Brno'), c('i', 'Praha'), c('j', 'Ostrava')] },
      { cislo: 4, clenove: [c('k', 'Brno'), c('l', 'Brno'), c('m', 'Praha'), c('n', 'Praha'), c('o', 'Plzeň'), c('p', 'Kolín')] },
    ];
    expect(kamOpozdilce(c('x', 'Ostrava'), tymy, ['pobocka'], semenna(1))).toBe(2);
    expect(kamOpozdilce(c('y', 'Plzeň'), tymy, ['pobocka'], semenna(1))).toBe(3);
    const plne = tymy.map((t) => ({ ...t, clenove: [...t.clenove, ...Array.from({ length: 6 - t.clenove.length }, (_, i) => c(`z${t.cislo}${i}`, ''))] }));
    expect(kamOpozdilce(c('w', 'Brno'), plne, ['pobocka'], semenna(1))).toBeNull();
  });
});

describe('rozdělení do Excelu a zpět', () => {
  it('export se načte zpátky se stejnými týmy', async () => {
    const jednotky = [
      { cislo: 1, nazev: 'Tým 1' },
      { cislo: 2, nazev: 'Záchranáři' },
    ];
    const u = (jmeno: string, tym: number | null, pritomen = true) => ({ id: jmeno, jmeno, pobocka: 'Brno', pozice: 'řidič', pritomen, tym });
    const lidi = [u('Novák Jan', 1), u('Malá Eva', 2), u('Šťastný Petr', 1), u('Řehoř Ivo', 2), u('Nepřišel Karel', null, false)];
    const t = tabulkyRozdeleni(jednotky, lidi);
    expect(t.poTymech).toEqual([
      ['Tým', 'Název týmu', 'Jméno', 'Pobočka', 'Pozice'],
      [1, '', 'Novák Jan', 'Brno', 'řidič'],
      [1, '', 'Šťastný Petr', 'Brno', 'řidič'],
      [2, 'Záchranáři', 'Malá Eva', 'Brno', 'řidič'],
      [2, 'Záchranáři', 'Řehoř Ivo', 'Brno', 'řidič'],
    ]);
    const data = vytvorXlsx([{ nazev: 'Rozdělení', radky: t.poTymech }, { nazev: 'Podle abecedy', radky: t.podleAbecedy }]);
    const radky = await radkyZXlsx(data.buffer);
    const n = navrhniSloupce(radky);
    expect(n.role).toEqual(['tym', 'nic', 'jmeno', 'pobocka', 'pozice']);
    const novi = ucastniciZRadku(radky, n.zahlavi, n.role);
    expect(novi.map((x) => [x.jmeno, x.tym])).toEqual([
      ['Novák Jan', 1],
      ['Šťastný Petr', 1],
      ['Malá Eva', 2],
      ['Řehoř Ivo', 2],
    ]);
    expect(kontrolaRozdeleniZeSouboru(novi)).toEqual({ tymu: 2, pocty: [2, 2], bezTymu: 0, chyba: null });
  });

  it('sloupec Tým s texty je pobočka, ne číslo týmu', () => {
    const r = rozdelText('Jméno\tTým\nJan Novák\tsklad\nEva Malá\tobchod');
    expect(navrhniSloupce(r).role).toEqual(['jmeno', 'pobocka']);
  });

  it('kontrola rozdělení ze souboru', () => {
    const z = (...t: (number | null)[]) => t.map((tym) => ({ tym }));
    expect(kontrolaRozdeleniZeSouboru(z(1, 1, 3, 3)).chyba).toMatch(/chybí tým 2/);
    expect(kontrolaRozdeleniZeSouboru(z(1, 1, 1, 1, 1, 1, 1, 2)).chyba).toMatch(/Tým 1 má víc než 6/);
    expect(kontrolaRozdeleniZeSouboru(z(1, 2, null)).bezTymu).toBe(1);
    expect(rovnomerneVelikosti(107, 24).reduce((a, b) => a + b, 0)).toBe(107);
    expect(Math.max(...rovnomerneVelikosti(107, 24)) - Math.min(...rovnomerneVelikosti(107, 24))).toBeLessThanOrEqual(1);
  });
});
