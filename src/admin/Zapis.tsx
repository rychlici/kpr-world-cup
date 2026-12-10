import { useEffect, useRef, useState } from 'preact/hooks';
import { figurina, NAZEV_POLE } from '../core/konstanty';
import * as P from '../core/prikazy';
import type { Hodnoty, Kolo, Pokus, Pole, Rozjizdka, Soutez } from '../core/types';
import { POLE } from '../core/types';
import { obchod } from '../data/obchod';
import { potvrd } from '../ui/spolecne';
import { oznam } from './akce';
import { oznaceni } from '../core/jmena';

type Klic = 'celkem' | Pole;

const naText = (v: number | null) => (v === null ? '' : String(v));

function naCislo(t: string): number | null | 'chyba' {
  const x = t.trim();
  if (x === '') return null;
  if (!/^\d{1,3}$/.test(x)) return 'chyba';
  const n = Number(x);
  return n >= 0 && n <= 100 ? n : 'chyba';
}

export function Zapis({ s, pokus, rozjizdka, kolo, onDalsi, onZverejneno }: {
  s: Soutez;
  pokus: Pokus;
  rozjizdka: Rozjizdka;
  kolo: Kolo;
  onDalsi: (smer: 1 | -1 | number) => void;
  onZverejneno: (pokusId: string) => void;
}) {
  const jednotka = s.jednotky.find((j) => j.id === pokus.jednotkaId)!;
  const f = figurina(pokus.figurina);
  const povolena = s.nastaveni.pole[rozjizdka.rezimQcpr];
  const klice: Klic[] = ['celkem', ...POLE.filter((p) => rozjizdka.typ === 'shoda' || povolena[p])];
  const [hodnoty, setHodnoty] = useState<Record<Klic, string>>(() => ({
    celkem: naText(pokus.hodnoty.celkem), hloubka: naText(pokus.hodnoty.hloubka), uvolneni: naText(pokus.hodnoty.uvolneni),
    frekvence: naText(pokus.hodnoty.frekvence), poloha: naText(pokus.hodnoty.poloha),
  }));
  const [oprava, setOprava] = useState(false);
  const [zprava, setZprava] = useState<{ text: string; typ: 'ok' | 'chyba' } | null>(null);
  const [bezi, setBezi] = useState(false);
  const vstupy = useRef<Record<string, HTMLInputElement | null>>({});
  const zverejneno = pokus.stav === 'zverejneno';
  const neplatny = pokus.stav === 'neplatny';
  const nenastoupil = pokus.stav === 'nenastoupil';
  const lzeUpravit = !neplatny && !nenastoupil && (!zverejneno || oprava) && !obchod.jenCteni;

  useEffect(() => {
    if (lzeUpravit) setTimeout(() => vstupy.current.celkem?.focus(), 0);
  }, [pokus.id, oprava]);

  // Klávesové zkratky: Alt+šipka dolů/nahoru další/předchozí figurína, Alt+1 až 6 přímo.
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (!e.altKey) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        onDalsi(1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        onDalsi(-1);
      } else if (/^Digit[1-6]$/.test(e.code)) {
        e.preventDefault();
        onDalsi(100 + Number(e.code.slice(5)));
      }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onDalsi]);

  const prevod = (): Hodnoty | string => {
    const out: Hodnoty = { celkem: null, hloubka: null, uvolneni: null, frekvence: null, poloha: null };
    for (const k of klice) {
      const v = naCislo(hodnoty[k]);
      if (v === 'chyba') return `${NAZEV_POLE[k]}: zadejte celé číslo 0 až 100.`;
      out[k] = v;
    }
    if (out.celkem === null) return 'Celkové skóre je povinné.';
    return out;
  };

  const uloz = async (zverejnit: boolean) => {
    if (bezi) return;
    const h = prevod();
    if (typeof h === 'string') {
      setZprava({ text: h, typ: 'chyba' });
      return;
    }
    setBezi(true);
    setZprava(null);
    try {
      if (zverejneno) {
        const ok = await potvrd({
          nadpis: 'Opravit zveřejněný výsledek?',
          text: `${oznaceni(jednotka)}, figurína ${pokus.figurina}: celkové skóre ${pokus.hodnoty.celkem} % se změní na ${h.celkem} %. Původní i nová hodnota se uloží do historie.`,
          ano: 'Opravit',
          nebezpeci: true,
        });
        if (ok === null) return;
        const odhalenoPred = obchod.soutez?.obrazovka.odhaleno ?? 0;
        const ukoncenoPred = !!obchod.soutez?.ukonceno;
        const r = await obchod.proved((x, c) => P.opravVysledek(x, c, pokus.id, h));
        if (r.ok) {
          setOprava(false);
          setZprava({ text: 'VÝSLEDEK JE NA OBRAZOVCE.', typ: 'ok' });
          if (ukoncenoPred && !obchod.soutez?.ukonceno) {
            oznam('Oprava znovu otevřela kolo, soutěž už není ukončená. Rozhodněte shodu a kolo znovu uzavřete, pak vyhlaste znovu.', 'varovani');
          } else if (odhalenoPred > 0 && obchod.soutez?.ukonceno && obchod.soutez.obrazovka.odhaleno === 0) {
            oznam('Oprava změnila prvních 6 míst. Vyhlášení začne znovu od začátku.', 'varovani');
          }
        } else setZprava({ text: r.chyba ?? 'VÝSLEDEK SE NEPODAŘILO ULOŽIT. ZKUSTE TO ZNOVU.', typ: 'chyba' });
        return;
      }
      const fn = zverejnit ? P.ulozAZverejni : P.ulozVysledek;
      let r = await obchod.proved((x, c) => fn(x, c, pokus.id, h, false));
      if (r.potvrzeni) {
        const ok = await potvrd({
          nadpis: 'Přepsat zadaný výsledek?',
          text: `${oznaceni(jednotka)} už má zadané celkové skóre ${pokus.hodnoty.celkem} %. Opravdu ho přepsat na ${h.celkem} %?`,
          ano: 'Přepsat',
          nebezpeci: true,
        });
        if (ok === null) return;
        r = await obchod.proved((x, c) => fn(x, c, pokus.id, h, true));
      }
      if (r.ok && zverejnit) {
        oznam(`${oznaceni(jednotka)}: ${h.celkem} % je na obrazovce.`, 'ok');
        onZverejneno(pokus.id);
      } else if (r.ok) setZprava({ text: 'VÝSLEDEK ULOŽEN.', typ: 'ok' });
      else setZprava({ text: r.chyba ?? 'VÝSLEDEK SE NEPODAŘILO ULOŽIT. ZKUSTE TO ZNOVU.', typ: 'chyba' });
    } finally {
      setBezi(false);
    }
  };

  const neplatnyPokus = async () => {
    const pozn = await potvrd({
      nadpis: 'Označit pokus jako NEPLATNÝ?',
      text: `${oznaceni(jednotka)} půjde znovu v nejbližší rozjížďce tohoto kola. Použijte jen při technické chybě figuríny nebo QCPR. Když tým nesoutěží (odstoupil, nedostavil se), použijte NENASTOUPIL.`,
      ano: 'Pokus je neplatný',
      nebezpeci: true,
      vstup: { popis: 'Co se stalo (zapíše se do historie)', povinny: true },
    });
    if (pozn === null) return;
    const r = await obchod.proved((x, c) => P.oznacNeplatny(x, c, pokus.id, pozn));
    if (r.ok) oznam('Pokus je neplatný. Jednotka jde znovu.', 'varovani');
    else if (r.chyba) setZprava({ text: r.chyba, typ: 'chyba' });
  };

  const nenastoupilPokus = async () => {
    const pozn = await potvrd({
      nadpis: 'Tým NENASTOUPIL?',
      text: `${oznaceni(jednotka)} tento pokus neodjede (odstoupil, nedostavil se, odmítl). Nejde znovu a nedostane žádná procenta. V pořadí kola bude pod všemi s výsledkem. Jde to vrátit.`,
      ano: 'Nenastoupil',
      nebezpeci: true,
      vstup: { popis: 'Důvod (zapíše se do historie)', povinny: true },
    });
    if (pozn === null) return;
    const r = await obchod.proved((x, c) => P.oznacNenastoupil(x, c, pokus.id, pozn));
    if (r.ok) {
      oznam(`${oznaceni(jednotka)}: NENASTOUPIL.`, 'varovani');
      onZverejneno(pokus.id);
    } else if (r.chyba) setZprava({ text: r.chyba, typ: 'chyba' });
  };

  const vratitNenastoupil = async () => {
    const r = await obchod.proved((x, c) => P.vratNenastoupil(x, c, pokus.id));
    if (r.ok) setZprava({ text: 'Tým může soutěžit, zapište výsledek.', typ: 'ok' });
    else if (r.chyba) setZprava({ text: r.chyba, typ: 'chyba' });
  };

  const poznamka = async () => {
    const t = await potvrd({ nadpis: 'Poznámka k pokusu', text: 'Například proč chybí dílčí hodnota. Na obrazovce se nezobrazí.', ano: 'Uložit', vstup: { popis: 'Poznámka' } });
    if (t !== null) await obchod.proved((x, c) => P.upravPoznamku(x, c, pokus.id, t));
  };

  return (
    <section class={`zapis f-${pokus.figurina}`} data-testid="zapis" aria-label="Zápis výsledku">
      <div class="zapis-hlava">
        <span class="sanitka" />
        <span class="cislo">{pokus.figurina}</span>
        <span class="cara" />
        <div style="flex:1;min-width:0">
          <div class="tym" data-testid="zapis-tym">
            {oznaceni(jednotka)}
          </div>
          <div class="kolo">
            FIGURÍNA {pokus.figurina} {f?.nazev} · {rozjizdka.typ === 'shoda' ? `${kolo.nazev}, ${rozjizdka.nazev}` : rozjizdka.nazev}
          </div>
        </div>
      </div>
      <div class="zapis-telo">
        {neplatny && <div class="zprava chyba">Pokus je NEPLATNÝ. {pokus.poznamka}</div>}
        {nenastoupil && (
          <div class="zprava varovani radek mezera" data-testid="zapis-nenastoupil">
            <span>Tým NENASTOUPIL. {pokus.poznamka}</span>
            <button class="tl male" disabled={obchod.jenCteni} onClick={vratitNenastoupil} data-testid="vratit-nenastoupil">
              Zrušit, tým soutěží
            </button>
          </div>
        )}
        {zverejneno && !oprava && <div class="zprava ok">Výsledek je zkontrolovaný a zveřejněný.</div>}
        <form
          class="zapis-pole"
          onSubmit={(e) => {
            e.preventDefault();
          }}
        >
          {(['celkem', ...POLE] as Klic[]).map((k, i) => {
            const aktivni = klice.includes(k);
            const chyba = aktivni && naCislo(hodnoty[k]) === 'chyba';
            return (
              <label key={k} class={`pole ${k === 'celkem' ? 'hlavni' : ''}`}>
                {NAZEV_POLE[k]} (%) {k === 'celkem' ? '*' : aktivni ? '' : '(vypnuto)'}
                <input
                  ref={(el) => {
                    vstupy.current[k] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  data-testid={`pole-${k}`}
                  class={chyba ? 'chybne' : ''}
                  disabled={!aktivni || !lzeUpravit}
                  value={hodnoty[k]}
                  onInput={(e) => setHodnoty({ ...hodnoty, [k]: (e.target as HTMLInputElement).value })}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter') return;
                    e.preventDefault();
                    const idx = klice.indexOf(k);
                    if (e.ctrlKey || e.metaKey) {
                      void uloz(true);
                      return;
                    }
                    if (idx < klice.length - 1) vstupy.current[klice[idx + 1]]?.focus();
                    else void uloz(true);
                  }}
                  tabIndex={aktivni ? 0 : -1}
                  aria-label={NAZEV_POLE[k]}
                  data-poradi={i}
                />
              </label>
            );
          })}
        </form>
        {zprava && (
          <div class={`zprava ${zprava.typ}`} data-testid="zapis-zprava" role="status">
            {zprava.text}
          </div>
        )}
        {pokus.poznamka && !neplatny && !nenastoupil && <p class="pozn">Poznámka: {pokus.poznamka}</p>}
        <div class="radek" style="margin-top:10px">
          {!zverejneno && !neplatny && !nenastoupil && (
            <>
              <button class="tl hlavni velke" disabled={bezi || obchod.jenCteni} onClick={() => uloz(true)} data-testid="zverejnit">
                Zveřejnit
              </button>
            </>
          )}
          {zverejneno && !oprava && (
            <button class="tl" disabled={obchod.jenCteni} onClick={() => setOprava(true)} data-testid="opravit">
              Opravit výsledek
            </button>
          )}
          {zverejneno && oprava && (
            <>
              <button class="tl" onClick={() => setOprava(false)}>
                Zrušit opravu
              </button>
              <button class="tl tmave" disabled={bezi} onClick={() => uloz(true)} data-testid="ulozit-opravu">
                Uložit opravu
              </button>
            </>
          )}
          <span style="flex:1" />
          {!zverejneno && !neplatny && !nenastoupil && rozjizdka.typ !== 'shoda' && (
            <button class="tl male" disabled={obchod.jenCteni} onClick={nenastoupilPokus} data-testid="nenastoupil">
              Nenastoupil
            </button>
          )}
          {!zverejneno && !neplatny && !nenastoupil && (
            <button class="tl male nebezpeci" disabled={obchod.jenCteni} onClick={neplatnyPokus}>
              Neplatný pokus
            </button>
          )}
          <button class="tl male" disabled={obchod.jenCteni} onClick={poznamka}>
            Poznámka
          </button>
        </div>
        <p class="pozn" style="margin-bottom:0">
          Enter: další pole, na posledním poli zveřejní. Ctrl+Enter: zveřejnit hned. Po zveřejnění se otevře další tým. Alt+šipka dolů: další figurína. Alt+1 až 6: figurína podle čísla.
        </p>
      </div>
    </section>
  );
}
