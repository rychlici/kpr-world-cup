import { stavRozjizdky } from '../core/casovac';
import { figurina, pokynFigurin } from '../core/konstanty';
import * as P from '../core/prikazy';
import type { Pokus, Rozjizdka, Soutez } from '../core/types';
import { obchod } from '../data/obchod';
import { Ikona, potvrd } from '../ui/spolecne';
import { akce } from './akce';
import { oznaceni } from '../core/jmena';

const NAZEV_STAVU = { PRIPRAVENO: 'PŘIPRAVENO', PROBIHA: 'PROBÍHÁ', DOKONCENO: 'DOKONČENO' } as const;
const NAZEV_VYSLEDKU = { nezadano: 'NEZADÁNO', zadano: 'ZADÁNO', zverejneno: 'ZVEŘEJNĚNO', neplatny: 'NEPLATNÝ', nenastoupil: 'NENASTOUPIL' } as const;

export function KartaRozjizdky({ s, r, vybrany, onVyber, blokovatVyvolani }: {
  s: Soutez;
  r: Rozjizdka;
  vybrany: string | null;
  onVyber: (pokusId: string) => void;
  blokovatVyvolani: boolean;
}) {
  const stav = stavRozjizdky(s, r);
  const pokusy = s.pokusy.filter((p) => p.rozjizdkaId === r.id).sort((a, b) => a.figurina - b.figurina);
  const ro = obchod.jenCteni;
  const jmeno = (p: Pokus) => s.jednotky.find((j) => j.id === p.jednotkaId);
  const pokynFig = pokynFigurin(r);

  return (
    <div class={`rozjizdka ${stav === 'PROBIHA' ? 'bezi' : ''}`} data-testid={`rozjizdka-${r.cislo}`} data-rozjizdka={r.id}>
      <div class="rozjizdka-hlava">
        <h3>{r.nazev}</h3>
        <span class={`stav ${stav}`}>{NAZEV_STAVU[stav]}</span>
        {r.vyvolano ? <span class="stitek svetly">vyvoláno</span> : null}
      </div>
      <div class="radek" style="padding:8px 10px;border-bottom:1px solid var(--seda-2)">
        <button class={r.vyvolano ? 'tl male' : 'tl hlavni'} disabled={ro || (blokovatVyvolani && !r.vyvolano)} onClick={() => akce((x, c) => P.vyvolejRozjizdku(x, c, r.id), { hotovo: 'Rozjížďka je na obrazovce.' })} data-testid="vyvolat">
          <Ikona nazev="vyvolat" /> {r.vyvolano ? 'Znovu na obrazovku' : 'Vyvolat na obrazovku'}
        </button>
        {stav === 'PROBIHA' && (
          <button
            class="tl male"
            disabled={ro}
            onClick={async () => {
              const ok = await potvrd({ nadpis: 'Ukončit rozjížďku?', text: 'Rozjížďka se označí jako dokončená, i když nemá všechny výsledky. Výsledky půjde dál zapisovat.', ano: 'Ukončit' });
              if (ok !== null) await akce((x, c) => P.ukonciRozjizdku(x, c, r.id));
            }}
          >
            <Ikona nazev="stop" /> Ukončit
          </button>
        )}
        <span class="pozn">
          {r.rezimQcpr === 'hra' ? 'CPR Game' : 'Trénink'} · {r.delka} min · start a čas jen v QCPR
        </span>
      </div>
      {pokynFig && (
        <div class="zprava info" style="margin:8px 10px" data-testid="pokyn-figuriny">
          {pokynFig}
        </div>
      )}
      {blokovatVyvolani && stav === 'PRIPRAVENO' && <div class="zprava varovani" style="margin:8px 10px">Nejdřív potvrďte kontrolu připojení figurín výše.</div>}
      <div class="figuriny">
        {[1, 2, 3, 4, 5, 6].flatMap((n): (Pokus | { prazdna: number })[] => {
          const naFigurine = pokusy.filter((p) => p.figurina === n);
          return naFigurine.length > 0 ? naFigurine : [{ prazdna: n }];
        }).map((p) => {
          if ('prazdna' in p) {
            // Všech 6 figurín je vždy vidět. Nepoužitá figurína nic nevyžaduje.
            return (
              <div key={`volna-${p.prazdna}`} class={`fkarta f-${p.prazdna} nepouzita`} data-testid={`nepouzita-figurina-${p.prazdna}`}>
                <div class="fkarta-hlava">
                  <span class="sanitka" />
                  <span class="cislo">{p.prazdna}</span>
                  <span class="barva">{figurina(p.prazdna)?.nazev}</span>
                </div>
                <div class="fkarta-telo">
                  <div class="tym">NEPOUŽITA</div>
                  <div class="pozn">V této rozjížďce nikdo, výsledek se nezadává.</div>
                </div>
              </div>
            );
          }
          const j = jmeno(p);
          return (
            <div
              key={p.id}
              role="button"
              tabIndex={0}
              class={`fkarta f-${p.figurina} ${vybrany === p.id ? 'vybrano' : ''}`}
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
              <div class="fkarta-telo">
                <div class="tym">
                  {j ? oznaceni(j) : ''}
                </div>
                <div class="radek">
                  <span class={`stav ${p.stav}`}>{NAZEV_VYSLEDKU[p.stav]}</span>
                  {p.hodnoty.celkem !== null && p.stav !== 'neplatny' && <span class="skore">{p.hodnoty.celkem} %</span>}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
