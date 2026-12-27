// Formát zálohy JSON a export CSV pro Excel.
import { figurina, NAZEV_POLE } from './konstanty';
import { konecnePoradi } from './poradi';
import { cisloPrumeru, prumerTymu } from './prumer';
import type { Soutez, ZaznamHistorie } from './types';
import { POLE } from './types';

export const FORMAT_ZALOHY = 'kpr-world-cup-zaloha';

export interface Zaloha {
  format: typeof FORMAT_ZALOHY;
  verze: 1;
  vytvoreno: number;
  soutez: Soutez;
  historie: ZaznamHistorie[];
}

export function vytvorZalohu(s: Soutez, historie: ZaznamHistorie[], ted: number): Zaloha {
  return { format: FORMAT_ZALOHY, verze: 1, vytvoreno: ted, soutez: s, historie };
}

export function nactiZalohu(text: string): Zaloha {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('Soubor není platný JSON.');
  }
  const z = data as Partial<Zaloha>;
  if (!z || z.format !== FORMAT_ZALOHY) throw new Error('Soubor není záloha KPR World Cup.');
  if (z.verze !== 1) throw new Error('Nepodporovaná verze zálohy.');
  const s = z.soutez as Soutez | undefined;
  if (!s || typeof s.id !== 'string' || !Array.isArray(s.jednotky) || !Array.isArray(s.kola) || !Array.isArray(s.pokusy)) {
    throw new Error('Záloha je poškozená: chybí data soutěže.');
  }
  const historie = Array.isArray(z.historie) ? z.historie : [];
  return { format: FORMAT_ZALOHY, verze: 1, vytvoreno: z.vytvoreno ?? 0, soutez: s, historie };
}

const dvoj = (n: number) => n.toString().padStart(2, '0');

export function casSouboru(ted: number): string {
  const d = new Date(ted);
  return `${d.getFullYear()}-${dvoj(d.getMonth() + 1)}-${dvoj(d.getDate())}_${dvoj(d.getHours())}-${dvoj(d.getMinutes())}-${dvoj(d.getSeconds())}`;
}

export function bezDiakritiky(t: string): string {
  return t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

/** Průběžná záloha: jeden soubor na soutěž, který se po každé změně přepíše. */
export function nazevPosledniZalohy(s: Soutez): string {
  const nazev = bezDiakritiky(s.nazev) || 'soutez';
  return `KPR-zaloha-${s.zkusebni ? 'ZKUSEBNI-' : ''}${nazev}-${s.id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6)}-POSLEDNI.json`;
}

export function nazevSouboru(s: Soutez, druh: string, ted: number, pripona: string): string {
  const nazev = bezDiakritiky(s.nazev) || 'soutez';
  return `KPR-${druh}-${s.zkusebni ? 'ZKUSEBNI-' : ''}${nazev}-${casSouboru(ted)}.${pripona}`;
}

// ---------- CSV ----------

function bunka(v: unknown): string {
  if (v === null || v === undefined) return '';
  const t = String(v);
  return /[;"\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

function csv(radky: unknown[][]): string {
  // Středník a BOM, aby to český Excel otevřel správně.
  return '﻿' + radky.map((r) => r.map(bunka).join(';')).join('\r\n') + '\r\n';
}

const STAV_POKUSU: Record<string, string> = {
  nezadano: 'NEZADÁNO',
  zadano: 'ZADÁNO',
  zverejneno: 'ZVEŘEJNĚNO',
  neplatny: 'NEPLATNÝ',
  nenastoupil: 'NENASTOUPIL',
};

export function csvPokusy(s: Soutez): string {
  const hlavicka = ['Kolo', 'Rozjížďka', 'Figurína', 'Barva', 'Číslo týmu', 'Tým', 'Pořadí v CPR Game', NAZEV_POLE.celkem, ...POLE.map((p) => NAZEV_POLE[p]), 'Stav', 'Zveřejněno', 'Poznámka'];
  const radky: unknown[][] = [hlavicka];
  const kola = [...s.kola].sort((a, b) => a.poradi - b.poradi);
  for (const k of kola) {
    const rozj = s.rozjizdky.filter((r) => r.koloId === k.id).sort((a, b) => a.cislo - b.cislo);
    for (const r of rozj) {
      for (const p of s.pokusy.filter((x) => x.rozjizdkaId === r.id).sort((a, b) => a.figurina - b.figurina)) {
        const j = s.jednotky.find((x) => x.id === p.jednotkaId);
        radky.push([
          k.zruseno ? `${k.nazev} (ZRUŠENO, NEZVEŘEJNĚNO)` : k.nazev, r.nazev, p.figurina, figurina(p.figurina)?.nazev ?? '', j?.cislo ?? '', j?.nazev ?? '',
          p.umisteni ?? '', p.hodnoty.celkem, ...POLE.map((x) => p.hodnoty[x]), STAV_POKUSU[p.stav],
          p.zverejneno ? new Date(p.zverejneno).toLocaleString('cs-CZ') : '', p.poznamka,
        ]);
      }
    }
  }
  return csv(radky);
}

export function csvPoradi(s: Soutez): string {
  const liga = s.plan?.format === 'liga';
  const radky: unknown[][] = [['Místo', 'Číslo týmu', 'Tým', 'Členů', liga ? 'Body' : 'Fáze', liga ? '' : 'Skóre v té fázi (%)', 'Průměr všech pokusů (%), nerozhoduje o pořadí', 'Pokusů v průměru']];
  for (const r of konecnePoradi(s)) {
    const j = s.jednotky.find((x) => x.id === r.jednotkaId);
    const pr = prumerTymu(s, r.jednotkaId);
    radky.push([r.misto, j?.cislo, j?.nazev, j?.clenu, liga ? r.body : r.faze, liga ? '' : r.skore, pr ? cisloPrumeru(pr) : '', pr?.pokusu ?? 0]);
  }
  return csv(radky);
}
