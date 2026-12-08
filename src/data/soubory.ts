// Čtení prezenční listiny ze souboru: Excel (.xlsx), CSV a text, PDF s textovou vrstvou.
// Všechno běží v prohlížeči bez internetu. Soubor nikam neodchází.
import { rozdelText } from '../core/ucastnici';

export class ChybaSouboru extends Error {}

/** Co se při čtení souboru vynechalo, aby to lektor viděl v náhledu. */
export interface InfoSouboru {
  skryteRadky: number;
}

export async function nactiSoubor(f: File, info?: InfoSouboru): Promise<string[][]> {
  const nazev = f.name.toLowerCase();
  const data = await f.arrayBuffer();
  const b = new Uint8Array(data);
  if (nazev.endsWith('.xls') || nazev.endsWith('.ods') || nazev.endsWith('.numbers') || nazev.endsWith('.doc') || nazev.endsWith('.docx')) {
    throw new ChybaSouboru('Tento formát aplikace neumí. V Excelu nebo Numbers soubor uložte jako .xlsx nebo CSV, nebo tabulku označte, zkopírujte a vložte do pole níže.');
  }
  if (/\.(jpe?g|png|heic|gif|webp)$/.test(nazev)) {
    throw new ChybaSouboru('Fotku aplikace nepřečte sama. Otevřete ji na Macu v Náhledu, označte text myší, zkopírujte ho a vložte do pole níže.');
  }
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return radkyZPdf(data);
  if (b[0] === 0x50 && b[1] === 0x4b) return radkyZXlsx(data, info);
  return rozdelText(dekodujText(b), true);
}

/** UTF-8, a když to nejde, Windows-1250 (český Excel ukládá CSV často tak). */
export function dekodujText(b: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(b).replace(/^﻿/, '');
  } catch {
    return new TextDecoder('windows-1250').decode(b);
  }
}

// ---------- XLSX ----------

const u16 = (v: DataView, o: number) => v.getUint16(o, true);
const u32 = (v: DataView, o: number) => v.getUint32(o, true);

/** Vybalí soubory ze ZIPu (jen ty, o které je zájem). */
export async function rozbalZip(data: ArrayBuffer, chci: (nazev: string) => boolean): Promise<Map<string, string>> {
  const v = new DataView(data);
  let eocd = -1;
  for (let i = data.byteLength - 22; i >= Math.max(0, data.byteLength - 66000); i--) {
    if (u32(v, i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new ChybaSouboru('Soubor není platný Excel (.xlsx).');
  const pocet = u16(v, eocd + 10);
  let o = u32(v, eocd + 16);
  const out = new Map<string, string>();
  const dek = new TextDecoder();
  for (let n = 0; n < pocet; n++) {
    if (u32(v, o) !== 0x02014b50) break;
    const metoda = u16(v, o + 10);
    const velikost = u32(v, o + 20);
    const delkaJmena = u16(v, o + 28);
    const delkaExtra = u16(v, o + 30);
    const delkaKom = u16(v, o + 32);
    const lokalni = u32(v, o + 42);
    const jmeno = dek.decode(new Uint8Array(data, o + 46, delkaJmena));
    o += 46 + delkaJmena + delkaExtra + delkaKom;
    if (!chci(jmeno)) continue;
    const start = lokalni + 30 + u16(v, lokalni + 26) + u16(v, lokalni + 28);
    const surova = new Uint8Array(data, start, velikost);
    let bajty: Uint8Array;
    if (metoda === 0) bajty = surova;
    else if (metoda === 8) {
      const proud = new Blob([surova]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      bajty = new Uint8Array(await new Response(proud).arrayBuffer());
    } else throw new ChybaSouboru('Soubor používá neznámou kompresi. Uložte ho v Excelu znovu jako .xlsx.');
    out.set(jmeno, dek.decode(bajty));
  }
  return out;
}

const ENTITY: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const odentituj = (t: string) =>
  t.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) =>
    e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENTITY[e.toLowerCase()],
  );
/** Text ze všech <t> uvnitř (bez fonetických přepisů). */
const textT = (xml: string) =>
  [...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>|<t\b[^>]*\/>/g)].map((m) => odentituj(m[1] ?? '')).join('');

function sloupecZOdkazu(r: string): number {
  const p = /^([A-Z]+)/.exec(r)?.[1] ?? 'A';
  let c = 0;
  for (const z of p) c = c * 26 + (z.charCodeAt(0) - 64);
  return c - 1;
}

/** Řádky prvního viditelného listu. Řádky skryté v Excelu (třeba filtrem) vynechá, stejně jako je nevidí lektor. */
export async function radkyZXlsx(data: ArrayBuffer, info?: InfoSouboru): Promise<string[][]> {
  const soubory = await rozbalZip(data, (n) => /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(n));
  const wb = soubory.get('xl/workbook.xml');
  if (!wb) throw new ChybaSouboru('Soubor není Excel (.xlsx).');
  // První viditelný list.
  const listy = [...wb.matchAll(/<sheet\b([^>]*)\/?>/g)].map((m) => m[1]);
  const list = listy.find((a) => !/state="(hidden|veryHidden)"/.test(a)) ?? listy[0];
  const rid = list ? /r:id="([^"]+)"/.exec(list)?.[1] : undefined;
  const rels = soubory.get('xl/_rels/workbook.xml.rels') ?? '';
  let cesta = 'xl/worksheets/sheet1.xml';
  if (rid) {
    const rel = [...rels.matchAll(/<Relationship\b([^>]*)\/?>/g)].map((m) => m[1]).find((a) => a.includes(`Id="${rid}"`));
    const cil = rel ? /Target="([^"]+)"/.exec(rel)?.[1] : undefined;
    if (cil) cesta = cil.startsWith('/') ? cil.slice(1) : `xl/${cil.replace(/^\.\//, '')}`;
  }
  const xml = soubory.get(cesta) ?? [...soubory.entries()].find(([n]) => n.startsWith('xl/worksheets/'))?.[1];
  if (!xml) throw new ChybaSouboru('V souboru není žádný list s daty.');
  const sdilene = [...(soubory.get('xl/sharedStrings.xml') ?? '').matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>|<si\b[^>]*\/>/g)].map((m) => textT(m[1] ?? ''));

  const radky: string[][] = [];
  let skryte = 0;
  for (const r of xml.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)) {
    if (/\bhidden="(1|true)"/.test(r[1])) {
      if (/<v\b|<is\b/.test(r[2])) skryte++;
      continue;
    }
    const radek: string[] = [];
    let dalsi = 0;
    for (const c of r[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const atr = c[1];
      const obsah = c[2] ?? '';
      const ref = /\br="([A-Z]+\d+)"/.exec(atr)?.[1];
      const sl = ref ? sloupecZOdkazu(ref) : dalsi;
      dalsi = sl + 1;
      const typ = /\bt="([^"]+)"/.exec(atr)?.[1] ?? 'n';
      const hod = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(obsah)?.[1];
      let text = '';
      if (typ === 's') text = sdilene[Number(hod)] ?? '';
      else if (typ === 'inlineStr') text = textT(obsah);
      else if (hod !== undefined) text = odentituj(hod);
      radek[sl] = text.trim();
    }
    for (let i = 0; i < radek.length; i++) radek[i] ??= '';
    if (radek.some((b) => b)) radky.push(radek);
  }
  if (info) info.skryteRadky = skryte;
  if (!radky.length) throw new ChybaSouboru(skryte ? 'Všechny řádky v listu jsou v Excelu skryté. Zrušte filtr a uložte soubor znovu.' : 'První list v souboru je prázdný.');
  return radky;
}

// ---------- PDF ----------

interface PolozkaTextu {
  str: string;
  transform: number[];
  width: number;
  height: number;
}

export async function radkyZPdf(data: ArrayBuffer): Promise<string[][]> {
  const pdfjs = await import('pdfjs-dist');
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  let doc;
  try {
    doc = await pdfjs.getDocument({ data: new Uint8Array(data) }).promise;
  } catch {
    throw new ChybaSouboru('PDF se nepodařilo otevřít. Je možná chráněné heslem.');
  }
  const radky: string[][] = [];
  for (let s = 1; s <= doc.numPages; s++) {
    const strana = await doc.getPage(s);
    const obsah = await strana.getTextContent();
    const polozky = (obsah.items as PolozkaTextu[]).filter((p) => typeof p.str === 'string' && p.str.trim() !== '');
    radky.push(...radkyZPolozek(polozky));
  }
  await doc.destroy();
  if (!radky.length) {
    throw new ChybaSouboru('PDF neobsahuje text, je to nejspíš sken. Otevřete ho na Macu v Náhledu, označte text myší, zkopírujte ho a vložte do pole níže.');
  }
  return radky;
}

/** Poskládá kousky textu z PDF do řádků a buněk podle jejich polohy na stránce. */
export function radkyZPolozek(polozky: PolozkaTextu[]): string[][] {
  const kusy = polozky.map((p) => ({ t: p.str, x: p.transform[4], y: p.transform[5], w: p.width, h: Math.abs(p.height || p.transform[3]) || 10 }));
  kusy.sort((a, b) => b.y - a.y || a.x - b.x);
  const radky: (typeof kusy)[] = [];
  for (const k of kusy) {
    const r = radky[radky.length - 1];
    if (r && Math.abs(r[0].y - k.y) <= Math.max(2, r[0].h * 0.45)) r.push(k);
    else radky.push([k]);
  }
  return radky.map((r) => {
    r.sort((a, b) => a.x - b.x);
    const bunky: string[] = [];
    let konec = -Infinity;
    for (const k of r) {
      const mezera = k.x - konec;
      if (!bunky.length || mezera > Math.max(6, k.h * 0.9)) bunky.push(k.t.trim());
      else bunky[bunky.length - 1] += (mezera > k.h * 0.15 ? ' ' : '') + k.t.trim();
      konec = Math.max(konec, k.x + k.w);
    }
    return bunky.map((b) => b.replace(/\s+/g, ' ').trim());
  });
}
