import { formatCasu, stavCasovace, stavRozjizdky } from '../core/casovac';
import { figurina } from '../core/konstanty';
import * as P from '../core/prikazy';
import type { Casovac, Pokus, Rozjizdka, Soutez } from '../core/types';
import { obchod } from '../data/obchod';
import { Ikona, potvrd } from '../ui/spolecne';
import { akce } from './akce';
import { oznaceni } from '../core/jmena';

const NAZEV_STAVU = { PRIPRAVENO: 'PŘIPRAVENO', PROBIHA: 'PROBÍHÁ', DOKONCENO: 'DOKONČENO' } as const;
const NAZEV_VYSLEDKU = { nezadano: 'NEZADÁNO', zadano: 'ZADÁNO', zverejneno: 'ZVEŘEJNĚNO', neplatny: 'NEPLATNÝ' } as const;

function TextCasovace({ c, delka, ted }: { c: Casovac | null; delka: number; ted: number }) {
  if (!c) return <span class="casovac-velky">{formatCasu(delka * 60000)}</span>;
  const st = stavCasovace(c, delka, ted);
  if (st.stav === 'odpocet') return <span class="casovac-velky">{st.odpocet}</span>;
  return <span class={`casovac-velky ${st.stav === 'dobehl' ? 'dobehl' : ''}`}>{st.stav === 'dobehl' ? 'KONEC' : formatCasu(st.zbyvaMs)}</span>;
}

export function KartaRozjizdky({ s, r, ted, vybrany, onVyber, blokovatStart }: {
  s: Soutez;
  r: Rozjizdka;
  ted: number;
  vybrany: string | null;
  onVyber: (pokusId: string) => void;
  blokovatStart: boolean;
}) {
  const stav = stavRozjizdky(r, ted);
  const pokusy = s.pokusy.filter((p) => p.rozjizdkaId === r.id).sort((a, b) => a.figurina - b.figurina);
  const spolecny = r.rezimQcpr === 'hra';
  const st = r.casovac ? stavCasovace(r.casovac, r.delka, ted) : null;
  const ro = obchod.jenCteni;
  const jmeno = (p: Pokus) => s.jednotky.find((j) => j.id === p.jednotkaId);

  const neplatneFig = new Set(pokusy.filter((p) => p.stav === 'neplatny').map((p) => p.figurina));
  const stavyFig = r.obsazeni.map((o) => (r.casovace[String(o.figurina)] ? stavCasovace(r.casovace[String(o.figurina)], r.delka, ted).stav : null));
  const nespustene = r.obsazeni.filter((o) => !r.casovace[String(o.figurina)] && !neplatneFig.has(o.figurina)).length;
  const bezi = stavyFig.filter((x) => x === 'bezi').length;
  const pauz = stavyFig.filter((x) => x === 'pauza').length;

  const reset = async (fig: number | null) => {
    const ok = await potvrd({ nadpis: 'Resetovat časovač?', text: 'Časovač se vynuluje a pokus půjde spustit znovu.', ano: 'Resetovat', nebezpeci: true });
    if (ok !== null) await akce((x, c) => P.resetujCasovac(x, c, r.id, fig));
  };

  return (
    <div class={`rozjizdka ${stav === 'PROBIHA' ? 'bezi' : ''}`} data-testid={`rozjizdka-${r.cislo}`} data-rozjizdka={r.id}>
      <div class="rozjizdka-hlava">
        <h3>{r.nazev}</h3>
        <span class={`stav ${stav}`}>{NAZEV_STAVU[stav]}</span>
        {r.vyvolano ? <span class="stitek svetly">vyvoláno</span> : null}
        {spolecny && <TextCasovace c={r.casovac} delka={r.delka} ted={ted} />}
      </div>
      <div class="radek" style="padding:8px 10px;border-bottom:1px solid var(--seda-2)">
        <button class={r.vyvolano ? 'tl male' : 'tl'} disabled={ro} onClick={() => akce((x, c) => P.vyvolejRozjizdku(x, c, r.id), { hotovo: 'Rozjížďka je na obrazovce.' })} data-testid="vyvolat">
          <Ikona nazev="vyvolat" /> {r.vyvolano ? 'Znovu na obrazovku' : 'Vyvolat na obrazovku'}
        </button>
        {spolecny && !r.casovac && stav !== 'DOKONCENO' && (
          <button class="tl hlavni" disabled={ro || blokovatStart} onClick={() => akce((x, c) => P.spustCasovac(x, c, r.id, null))} data-testid="start">
            <Ikona nazev="start" /> Start 3, 2, 1
          </button>
        )}
        {!spolecny && nespustene > 0 && stav !== 'DOKONCENO' && (
          <button class="tl hlavni" disabled={ro || blokovatStart} onClick={() => akce((x, c) => P.spustVsechnyFiguriny(x, c, r.id))} data-testid="start">
            <Ikona nazev="start" /> {nespustene === r.obsazeni.length ? 'Start všem 3, 2, 1' : `Start zbývajícím (${nespustene})`}
          </button>
        )}
        {!spolecny && bezi > 0 && (
          <button class="tl" disabled={ro} onClick={() => akce((x, c) => P.pauzaVsech(x, c, r.id, true))}>
            <Ikona nazev="pauza" /> Pauza všem
          </button>
        )}
        {!spolecny && pauz > 0 && (
          <button class="tl hlavni" disabled={ro} onClick={() => akce((x, c) => P.pauzaVsech(x, c, r.id, false))}>
            <Ikona nazev="start" /> Pokračovat všem
          </button>
        )}
        {spolecny && st && (st.stav === 'bezi' || st.stav === 'odpocet') && (
          <button class="tl" disabled={ro || st.stav === 'odpocet'} onClick={() => akce((x, c) => P.pozastavCasovac(x, c, r.id, null))}>
            <Ikona nazev="pauza" /> Pauza
          </button>
        )}
        {spolecny && st?.stav === 'pauza' && (
          <button class="tl hlavni" disabled={ro} onClick={() => akce((x, c) => P.pokracujCasovac(x, c, r.id, null))}>
            <Ikona nazev="start" /> Pokračovat
          </button>
        )}
        {spolecny && r.casovac && (
          <button class="tl male" disabled={ro} onClick={() => reset(null)}>
            <Ikona nazev="reset" /> Reset
          </button>
        )}
        {stav === 'PROBIHA' && (
          <button
            class="tl male"
            disabled={ro}
            onClick={async () => {
              const ok = await potvrd({ nadpis: 'Ukončit rozjížďku?', text: 'Časovače se zastaví. Výsledky půjde dál zapisovat.', ano: 'Ukončit' });
              if (ok !== null) await akce((x, c) => P.ukonciRozjizdku(x, c, r.id));
            }}
          >
            <Ikona nazev="stop" /> Ukončit
          </button>
        )}
        <span class="pozn">
          {spolecny ? 'CPR Game, společný start' : 'Trénink, start všem najednou'} · {r.delka} min
        </span>
      </div>
      {blokovatStart && stav === 'PRIPRAVENO' && <div class="zprava varovani" style="margin:8px 10px">Nejdřív potvrďte kontrolu připojení figurín výše.</div>}
      <div class="figuriny">
        {pokusy.map((p) => {
          const j = jmeno(p);
          const c = r.casovace[String(p.figurina)] ?? null;
          const stc = !spolecny && c ? stavCasovace(c, r.delka, ted) : null;
          const dobehl = (spolecny ? st?.stav === 'dobehl' : stc?.stav === 'dobehl') && p.stav === 'nezadano';
          return (
            <div
              key={p.id}
              role="button"
              tabIndex={0}
              class={`fkarta f-${p.figurina} ${vybrany === p.id ? 'vybrano' : ''} ${dobehl ? 'dobehl' : ''}`}
              onClick={() => onVyber(p.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') onVyber(p.id);
              }}
              data-testid={`figurina-${p.figurina}`}
            >
              <div class="fkarta-hlava">
                <span class="sanitka" />
                <span class="cislo">{p.figurina}</span>
                <span class="barva">{figurina(p.figurina)?.nazev}</span>
              </div>
              {dobehl && <div class="dobehl-upozorneni">Čas doběhl, zapište výsledek</div>}
              <div class="fkarta-telo">
                <div class="tym">
                  {j ? oznaceni(j) : ''}
                </div>
                <div class="radek">
                  <span class={`stav ${p.stav}`}>{NAZEV_VYSLEDKU[p.stav]}</span>
                  {p.hodnoty.celkem !== null && p.stav !== 'neplatny' && <span class="skore">{p.hodnoty.celkem} %</span>}
                </div>
                {!spolecny && p.stav !== 'neplatny' && (
                  <div class="radek" onClick={(e) => e.stopPropagation()}>
                    <TextCasovace c={c} delka={r.delka} ted={ted} />
                    {!c && stav !== 'DOKONCENO' && nespustene < r.obsazeni.length && (
                      <button class="tl male" disabled={ro || blokovatStart} onClick={() => akce((x, cx) => P.spustCasovac(x, cx, r.id, p.figurina))} data-testid={`start-${p.figurina}`}>
                        Start
                      </button>
                    )}
                    {c && stc?.stav === 'bezi' && (
                      <button class="tl male" disabled={ro} onClick={() => akce((x, cx) => P.pozastavCasovac(x, cx, r.id, p.figurina))}>
                        Pauza
                      </button>
                    )}
                    {c && stc?.stav === 'pauza' && (
                      <button class="tl male hlavni" disabled={ro} onClick={() => akce((x, cx) => P.pokracujCasovac(x, cx, r.id, p.figurina))}>
                        Dál
                      </button>
                    )}
                    {c && (
                      <button class="tl male" disabled={ro} onClick={() => reset(p.figurina)} title="Reset časovače">
                        <Ikona nazev="reset" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
