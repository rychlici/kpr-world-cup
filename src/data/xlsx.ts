// Zápis jednoduchého Excelu (.xlsx) bez knihoven: ZIP bez komprese, texty přímo v buňkách.

const enc = new TextEncoder();

let tabulkaCrc: Uint32Array | null = null;
function crc32(b: Uint8Array): number {
  if (!tabulkaCrc) {
    tabulkaCrc = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      tabulkaCrc[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = tabulkaCrc[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function zip(soubory: [string, string][]): Uint8Array<ArrayBuffer> {
  const casti: Uint8Array[] = [];
  const centralni: Uint8Array[] = [];
  let offset = 0;
  for (const [nazev, obsah] of soubory) {
    const jm = enc.encode(nazev);
    const data = enc.encode(obsah);
    const crc = crc32(data);
    const lok = new Uint8Array(30);
    const v = new DataView(lok.buffer);
    v.setUint32(0, 0x04034b50, true);
    v.setUint16(4, 20, true);
    v.setUint16(6, 0x0800, true); // názvy v UTF-8
    v.setUint32(14, crc, true);
    v.setUint32(18, data.length, true);
    v.setUint32(22, data.length, true);
    v.setUint16(26, jm.length, true);
    const cen = new Uint8Array(46);
    const w = new DataView(cen.buffer);
    w.setUint32(0, 0x02014b50, true);
    w.setUint16(4, 20, true);
    w.setUint16(6, 20, true);
    w.setUint16(8, 0x0800, true);
    w.setUint32(16, crc, true);
    w.setUint32(20, data.length, true);
    w.setUint32(24, data.length, true);
    w.setUint16(28, jm.length, true);
    w.setUint32(42, offset, true);
    casti.push(lok, jm, data);
    centralni.push(cen, jm);
    offset += lok.length + jm.length + data.length;
  }
  const delkaCd = centralni.reduce((a, b) => a + b.length, 0);
  const konec = new Uint8Array(22);
  const k = new DataView(konec.buffer);
  k.setUint32(0, 0x06054b50, true);
  k.setUint16(8, soubory.length, true);
  k.setUint16(10, soubory.length, true);
  k.setUint32(12, delkaCd, true);
  k.setUint32(16, offset, true);
  const vse = [...casti, ...centralni, konec];
  const out = new Uint8Array(vse.reduce((a, b) => a + b.length, 0));
  let o = 0;
  for (const b of vse) {
    out.set(b, o);
    o += b.length;
  }
  return out;
}

const xml = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const sloupec = (i: number) => {
  let s = '';
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};

/** Styly buněk (pořadí odpovídá cellXfs). */
export const STYL = { bezny: 0, tucny: 1, vstup: 2, pruh: 3, zalomit: 4 } as const;

/** Hodnota, hodnota se stylem, nebo vzorec (anglické názvy funkcí, oddělovač čárka, bez rovnítka). */
export type BunkaXlsx = string | number | null | { v: string | number | null; s: number } | { f: string; s: number };

export interface ListXlsx {
  nazev: string;
  radky: BunkaXlsx[][];
  sirky?: number[];
  skryte?: number[]; // skryté sloupce (od 0)
  zvyraznit?: { oblast: string; text: string }; // buňky, které začínají textem, červeně
}

/** Sešit s listy. První řádek každého listu je tučné záhlaví a zůstává při posouvání nahoře. */
export function vytvorXlsx(listy: ListXlsx[]): Uint8Array<ArrayBuffer> {
  const listyXml = listy.map((l) => {
    const sloupce = l.sirky?.length ? `<cols>${l.sirky.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"${l.skryte?.includes(i) ? ' hidden="1"' : ''}/>`).join('')}</cols>` : '';
    const radky = l.radky
      .map((r, ri) => {
        const bunky = r
          .map((b, ci) => {
            const ref = `${sloupec(ci)}${ri + 1}`;
            const s = ri === 0 ? 1 : b !== null && typeof b === 'object' ? b.s : 0;
            const styl = s ? ` s="${s}"` : '';
            if (b !== null && typeof b === 'object' && 'f' in b) return `<c r="${ref}"${styl}><f>${xml(b.f)}</f></c>`;
            const h = b !== null && typeof b === 'object' ? b.v : b;
            if (h === null || h === '') return s > 1 ? `<c r="${ref}"${styl}/>` : '';
            return typeof h === 'number' ? `<c r="${ref}"${styl}><v>${h}</v></c>` : `<c r="${ref}"${styl} t="inlineStr"><is><t xml:space="preserve">${xml(h)}</t></is></c>`;
          })
          .join('');
        return `<row r="${ri + 1}">${bunky}</row>`;
      })
      .join('');
    const z = l.zvyraznit;
    const podminka = z ? `<conditionalFormatting sqref="${z.oblast}"><cfRule type="beginsWith" dxfId="0" priority="1" operator="beginsWith" text="${xml(z.text)}"><formula>LEFT(${z.oblast.split(':')[0]},${z.text.length})="${xml(z.text)}"</formula></cfRule></conditionalFormatting>` : '';
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${sloupce}<sheetData>${radky}</sheetData>${podminka}</worksheet>`;
  });
  const soubory: [string, string][] = [
    [
      '[Content_Types].xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${listy.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
    ],
    ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    [
      'xl/workbook.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${listy.map((l, i) => `<sheet name="${xml(l.nazev.slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${listy.some((l) => l.radky.some((r) => r.some((b) => b !== null && typeof b === 'object' && 'f' in b))) ? '<calcPr calcId="191029" fullCalcOnLoad="1"/>' : ''}</workbook>`,
    ],
    [
      'xl/_rels/workbook.xml.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${listy.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${listy.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    ],
    [
      'xl/styles.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF6CC"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEDF1F5"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFC9CED4"/></left><right style="thin"><color rgb="FFC9CED4"/></right><top style="thin"><color rgb="FFC9CED4"/></top><bottom style="thin"><color rgb="FFC9CED4"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="0" fillId="2" borderId="1" xfId="0" applyFill="1" applyBorder="1"/><xf numFmtId="0" fontId="0" fillId="3" borderId="0" xfId="0" applyFill="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="1"><dxf><font><b/><color rgb="FFB00020"/></font><fill><patternFill><bgColor rgb="FFFFD9DE"/></patternFill></fill></dxf></dxfs></styleSheet>`,
    ],
    ...listyXml.map((x, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, x]),
  ];
  return zip(soubory);
}
