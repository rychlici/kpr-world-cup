import { useEffect, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { figurina } from '../core/konstanty';

// ---------- linkové ikony ----------
const cesty: Record<string, string> = {
  plan: 'M4 5h16v15H4z M4 9h16 M8 3v4 M16 3v4 M8 13h3 M8 16h6',
  tymy: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6 M16 11a2.5 2.5 0 1 0 0-5 M17 14c2.4.4 4 2.6 4 5',
  kolo: 'M5 4v16 M5 5h12l-2.5 4L17 13H5',
  poradi: 'M4 20V10h4v10 M10 20V4h4v16 M16 20v-7h4v7',
  obrazovka: 'M3 4h18v12H3z M8 20h8 M12 16v4',
  historie: 'M12 7v5l3 2 M3.5 12a8.5 8.5 0 1 0 2.5-6 M3 4v4h4',
  start: 'M7 4l12 8-12 8z',
  pauza: 'M7 5h3v14H7z M14 5h3v14h-3z',
  reset: 'M4 12a8 8 0 1 0 2.4-5.7 M4 4v4h4',
  stop: 'M6 6h12v12H6z',
  vyvolat: 'M3 11l15-6v14L3 13z M7 13v4h3',
  ok: 'M5 12l4 4 10-10',
  pozor: 'M12 3l10 18H2z M12 10v5 M12 18v.5',
  stahnout: 'M12 4v11 M7 10l5 5 5-5 M5 20h14',
  nahrat: 'M12 20V9 M7 14l5-5 5 5 M5 4h14',
  tisk: 'M7 9V3h10v6 M5 9h14v7H5z M7 14h10v7H7z',
  slozka: 'M3 6h6l2 2h10v11H3z',
  hledat: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13z M15.5 15.5L21 21',
  zamek: 'M6 11h12v9H6z M8 11V8a4 4 0 0 1 8 0v3',
};

export function Ikona({ nazev, velikost = 20 }: { nazev: keyof typeof cesty | string; velikost?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={velikost} height={velikost} fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d={cesty[nazev] ?? ''} />
    </svg>
  );
}

// ---------- figurína ----------
export function ZnakFiguriny({ cislo, nazev = false }: { cislo: number; nazev?: boolean }) {
  const f = figurina(cislo);
  return (
    <span class={`figurina-znak f-${cislo}`} title={`Figurína ${cislo} ${f?.nazev ?? ''}`}>
      <span class="sanitka" />
      <span class="cara" />
      <span>{cislo}</span>
      {nazev && <span style="font-size:0.75em;letter-spacing:0.06em">{f?.nazev}</span>}
    </span>
  );
}

// ---------- čas ----------
export function useTed(interval = 250): number {
  const [ted, setTed] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setTed(Date.now()), interval);
    return () => clearInterval(id);
  }, [interval]);
  return ted;
}

export const hodiny = (t: number) => new Date(t).toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });
export const hodinySek = (t: number) => new Date(t).toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

export function pricistMinuty(hhmm: string, minut: number): string {
  const [h, m] = hhmm.split(':').map(Number);
  const celk = (h * 60 + m + Math.round(minut)) % (24 * 60);
  return `${Math.floor(celk / 60).toString().padStart(2, '0')}:${(celk % 60).toString().padStart(2, '0')}`;
}

// ---------- dialog potvrzení ----------
export interface Dotaz {
  nadpis: string;
  text: ComponentChildren;
  ano: string;
  ne?: string;
  nebezpeci?: boolean;
  vstup?: { popis: string; povinny?: boolean };
}

let otevriDialog: ((d: Dotaz) => Promise<string | null>) | null = null;

/** Zeptá se lektora. Vrací null při zrušení, jinak text vstupu (nebo prázdný řetězec). */
export function potvrd(d: Dotaz): Promise<string | null> {
  if (!otevriDialog) return Promise.resolve(window.confirm(d.nadpis) ? '' : null);
  return otevriDialog(d);
}

export function DialogHost() {
  const [d, setD] = useState<{ dotaz: Dotaz; hotovo: (v: string | null) => void } | null>(null);
  const [text, setText] = useState('');
  useEffect(() => {
    otevriDialog = (dotaz) =>
      new Promise((resolve) => {
        setText('');
        setD({ dotaz, hotovo: resolve });
      });
    return () => {
      otevriDialog = null;
    };
  }, []);
  useEffect(() => {
    if (!d) return;
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        d.hotovo(null);
        setD(null);
      }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [d]);
  if (!d) return null;
  const { dotaz } = d;
  const lzePotvrdit = !dotaz.vstup?.povinny || text.trim().length > 0;
  const zavri = (v: string | null) => {
    d.hotovo(v);
    setD(null);
  };
  return (
    <div class="dialog-pozadi" role="dialog" aria-modal="true">
      <div class={`dialog ${dotaz.nebezpeci ? 'nebezpeci' : ''}`}>
        <h2>{dotaz.nadpis}</h2>
        <div>{dotaz.text}</div>
        {dotaz.vstup && (
          <label class="pole" style="margin-top:10px">
            {dotaz.vstup.popis}
            <input
              type="text"
              value={text}
              autoFocus
              onInput={(e) => setText((e.target as HTMLInputElement).value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && lzePotvrdit) zavri(text);
              }}
            />
          </label>
        )}
        <div class="tlacitka">
          <button class="tl" onClick={() => zavri(null)}>
            {dotaz.ne ?? 'Zpět'}
          </button>
          <button
            class={`tl ${dotaz.nebezpeci ? 'tmave' : 'hlavni'}`}
            disabled={!lzePotvrdit}
            autoFocus={!dotaz.vstup}
            onClick={() => zavri(text)}
          >
            {dotaz.ano}
          </button>
        </div>
      </div>
    </div>
  );
}
