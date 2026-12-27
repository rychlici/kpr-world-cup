// Malý vyhodnocovač vzorců Excelu pro testy: jen funkce, které používá nouzový sešit.
import type { ListXlsx } from '../../src/data/xlsx';

type H = number | string | boolean | null; // null = prázdná buňka
type Oblast = H[];
type V = H | Oblast;

class Chyba extends Error {}

const cislo = (h: H): number => {
  if (h === null) return 0;
  if (typeof h === 'boolean') return h ? 1 : 0;
  if (typeof h === 'number') return h;
  throw new Chyba(`#HODNOTA ${h}`);
};
const rad = (h: H) => (typeof h === 'number' ? 0 : typeof h === 'string' ? 1 : 2);
function porovnej(a: H, b: H): number {
  if (a === null) a = typeof b === 'string' ? '' : 0;
  if (b === null) b = typeof a === 'string' ? '' : 0;
  if (rad(a) !== rad(b)) return rad(a) - rad(b); // číslo < text < logická hodnota
  if (typeof a === 'string') return a.toLowerCase() < (b as string).toLowerCase() ? -1 : a.toLowerCase() > (b as string).toLowerCase() ? 1 : 0;
  return cislo(a) - cislo(b);
}
const poPrvcich = (a: V, b: V, fn: (x: H, y: H) => H): V => {
  if (!Array.isArray(a) && !Array.isArray(b)) return fn(a, b);
  const n = Array.isArray(a) ? a.length : (b as Oblast).length;
  if (Array.isArray(a) && Array.isArray(b) && a.length !== b.length) throw new Chyba('různě dlouhé oblasti');
  return Array.from({ length: n }, (_, i) => fn(Array.isArray(a) ? a[i] : a, Array.isArray(b) ? b[i] : b));
};
const jedna = (v: V): H => {
  if (Array.isArray(v)) throw new Chyba('oblast místo hodnoty');
  return v;
};
const pole = (v: V): Oblast => (Array.isArray(v) ? v : [v]);

const sloupec = (t: string) => [...t].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;

export class Sesit {
  private static tokeny = new Map<string, string[]>();
  private pamet = new Map<string, H | Chyba>();
  constructor(public listy: ListXlsx[]) {}

  list(nazev: string): ListXlsx {
    const l = this.listy.find((x) => x.nazev === nazev);
    if (!l) throw new Error(`Chybí list ${nazev}`);
    return l;
  }

  zapis(nazev: string, radek: number, sl: string, h: number | string) {
    this.list(nazev).radky[radek - 1][sloupec(sl)] = h;
    this.pamet.clear();
  }

  hodnota(nazev: string, sl: string, radek: number): H {
    const klic = `${nazev}!${sl}${radek}`;
    const z = this.pamet.get(klic);
    if (z !== undefined) {
      if (z instanceof Chyba) throw z;
      return z;
    }
    const b = this.list(nazev).radky[radek - 1]?.[sloupec(sl)] ?? null;
    let v: H;
    try {
      if (b !== null && typeof b === 'object') v = 'f' in b ? jedna(this.vzorec(b.f, nazev, radek)) ?? 0 : b.v;
      else v = b;
    } catch (e) {
      if (e instanceof Chyba) this.pamet.set(klic, e);
      throw e;
    }
    this.pamet.set(klic, v);
    return v;
  }

  private vzorec(t: string, list: string, radek: number): V {
    const tok = Sesit.tokeny.get(t) ?? t.match(/'[^']+'!|"[^"]*"|\$?[A-Z]+\$?\d+|[A-Z]+(?=\()|TRUE|FALSE|\d+(?:\.\d+)?|<=|>=|<>|[-+*/(),:<>=]/g) ?? [];
    if (!Sesit.tokeny.has(t) && tok.join('') !== t) throw new Error(`Nečitelný vzorec: ${t}`);
    Sesit.tokeny.set(t, tok);
    let i = 0;
    const cti = (x: string) => {
      if (tok[i] !== x) throw new Error(`Čekám ${x}, je ${tok[i]} (${i}) v ${t}`);
      i++;
    };
    const lin = (vyh: boolean): V => {
      let a = soucet(vyh);
      while (['=', '<>', '<', '>', '<=', '>='].includes(tok[i])) {
        const op = tok[i++];
        const b = soucet(vyh);
        if (vyh) a = poPrvcich(a, b, (x, y) => {
          const p = porovnej(x, y);
          return op === '=' ? p === 0 : op === '<>' ? p !== 0 : op === '<' ? p < 0 : op === '>' ? p > 0 : op === '<=' ? p <= 0 : p >= 0;
        });
      }
      return a;
    };
    const soucet = (vyh: boolean): V => {
      let a = soucin(vyh);
      while (tok[i] === '+' || tok[i] === '-') {
        const op = tok[i++];
        const b = soucin(vyh);
        if (vyh) a = poPrvcich(a, b, (x, y) => (op === '+' ? cislo(x) + cislo(y) : cislo(x) - cislo(y)));
      }
      return a;
    };
    const soucin = (vyh: boolean): V => {
      let a = clen(vyh);
      while (tok[i] === '*' || tok[i] === '/') {
        const op = tok[i++];
        const b = clen(vyh);
        if (vyh) a = poPrvcich(a, b, (x, y) => (op === '*' ? cislo(x) * cislo(y) : cislo(x) / cislo(y)));
      }
      return a;
    };
    const clen = (vyh: boolean): V => {
      const x = tok[i++];
      if (x === '-') {
        const v = clen(vyh);
        return vyh ? poPrvcich(v, 0, (a) => -cislo(a)) : null;
      }
      if (x === '(') {
        const v = lin(vyh);
        cti(')');
        return v;
      }
      if (x.startsWith('"')) return x.slice(1, -1);
      if (x === 'TRUE' || x === 'FALSE') return x === 'TRUE';
      if (/^\d/.test(x)) return Number(x);
      let l = list;
      let r = x;
      if (x.endsWith('!')) {
        l = x.slice(1, -2);
        r = tok[i++];
      } else if (tok[i] === '(') return volej(x, vyh);
      const [, s1, r1] = r.match(/^\$?([A-Z]+)\$?(\d+)$/)!;
      if (tok[i] !== ':') return vyh ? this.hodnota(l, s1, Number(r1)) : null;
      i++;
      const [, s2, r2] = tok[i++].match(/^\$?([A-Z]+)\$?(\d+)$/)!;
      if (!vyh) return null;
      const out: H[] = [];
      for (let rr = Number(r1); rr <= Number(r2); rr++) for (let c = sloupec(s1); c <= sloupec(s2); c++) out.push(this.hodnota(l, String.fromCharCode(65 + c), rr));
      return out;
    };
    const funkce = (n: string, vyh: boolean): V => {
      cti('(');
      if (n === 'IF' || n === 'IFERROR') {
        const start = i;
        if (n === 'IFERROR') {
          lin(false);
          cti(',');
          const nahrada = i;
          const konec = (lin(false), cti(')'), i);
          if (!vyh) return null;
          try {
            i = start;
            const v = lin(true);
            i = konec;
            return v;
          } catch (e) {
            if (!(e instanceof Chyba)) throw e;
            i = nahrada;
            const v = lin(true);
            i = konec;
            return v;
          }
        }
        const p = lin(vyh);
        const ano = vyh && !!cislo(jedna(p));
        cti(',');
        const a = lin(vyh && ano);
        cti(',');
        const b = lin(vyh && !ano);
        cti(')');
        return ano ? a : b;
      }
      const arg: V[] = [];
      while (tok[i] !== ')') {
        arg.push(lin(vyh));
        if (tok[i] === ',') i++;
      }
      cti(')');
      if (!vyh) return null;
      switch (n) {
        case 'SUMPRODUCT': return pole(arg[0]).reduce<number>((a, x) => a + (typeof x === 'number' ? x : 0), 0);
        case 'COUNT': return arg.flatMap(pole).filter((x) => typeof x === 'number').length;
        case 'COUNTA': return arg.flatMap(pole).filter((x) => x !== null).length;
        case 'COUNTIF': return pole(arg[0]).filter((x) => x !== null && porovnej(x, jedna(arg[1])) === 0).length;
        case 'MAX': return Math.max(0, ...arg.flatMap(pole).filter((x): x is number => typeof x === 'number'));
        case 'ISNUMBER': return Array.isArray(arg[0]) ? arg[0].map((x) => typeof x === 'number') : typeof arg[0] === 'number';
        case 'AND': return arg.every((x) => !!cislo(jedna(x)));
        case 'OR': return arg.some((x) => !!cislo(jedna(x)));
        case 'ROW': return radek;
        case 'SMALL': {
          const c = pole(arg[0]).filter((x): x is number => typeof x === 'number').sort((a, b) => a - b);
          const k = cislo(jedna(arg[1]));
          if (k > c.length) throw new Chyba('#ČÍSLO');
          return c[k - 1];
        }
        case 'MATCH': {
          const ix = pole(arg[0]).length === 1 ? pole(arg[1]).findIndex((x) => x !== null && porovnej(x, jedna(arg[0])) === 0) : -1;
          if (ix < 0) throw new Chyba('#NENÍ_K_DISPOZICI');
          return ix + 1;
        }
        case 'INDEX': return pole(arg[0])[cislo(jedna(arg[1])) - 1] ?? 0;
        default: throw new Error(`Neznámá funkce ${n}`);
      }
    };
    /** ISNUMBER(MATCH(...)) chybu pohltí. */
    const volej = (n: string, vyh: boolean): V => {
      if (n !== 'ISNUMBER' || !vyh) return funkce(n, vyh);
      const start = i;
      try {
        return funkce(n, vyh);
      } catch (e) {
        if (!(e instanceof Chyba)) throw e;
        i = start;
        funkce(n, false);
        return false;
      }
    };
    const v = lin(true);
    if (i !== tok.length) throw new Error(`Zbytek vzorce: ${tok.slice(i).join('')}`);
    return v;
  }
}
