import { useEffect, useRef, useState } from 'preact/hooks';
import { konecnePoradi } from '../core/poradi';
import * as P from '../core/prikazy';
import type { RezimObrazovky } from '../core/types';
import { stavVyhlaseni } from '../core/vyhlaseni';
import { maPavoukMale, mezikoliSeStridanim, NAZEV_REZIMU_OBRAZOVKY, obrazovkyMeziKoly, STRIDANI_MS, urciZobrazeni, zastavenoNa } from '../core/zobrazeni';
import { obchod } from '../data/obchod';
import { Ikona, potvrd, useTed } from '../ui/spolecne';
import { akce } from './akce';
import { stavObrazovky } from './HorniPruh';
import { useObchod } from './useObchod';

const REZIMY: RezimObrazovky[] = ['auto', 'uvod', 'pravidla', 'plan', 'rozjizdka', 'vysledky', 'pavouk', 'pavoukMale', 'postupujici', 'los', 'konecne', 'zpracovani', 'cekame', 'tymy', 'abeceda'];

/** Otevře okno obrazovky. Vrátí false, když ho prohlížeč zablokoval. */
export function otevriObrazovku(): boolean {
  const w = window.open('./obrazovka.html', 'kpr-obrazovka', 'popup=yes,width=1280,height=720');
  if (!w) return false;
  w.focus();
  return true;
}

export function ObrazovkaSekce() {
  const o = useObchod();
  const s = o.soutez!;
  const ted = useTed(1000);
  const z = urciZobrazeni(s, ted);
  const st = stavObrazovky(ted, s.id, s.rev);
  const pavoukJde = !!s.plan?.potvrzeno && s.plan.format !== 'liga';
  const zastaveno = zastavenoNa(s);
  const vyhl = stavVyhlaseni(Math.min(6, konecnePoradi(s).length), s.obrazovka.odhaleno, konecnePoradi(s).length);
  const ram = useRef<HTMLDivElement>(null);
  const [meritko, setMeritko] = useState(0.3);
  const [zablokovano, setZablokovano] = useState(false);
  useEffect(() => {
    const el = ram.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setMeritko(el.clientWidth / 1920));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <>
      <div class="karta">
        <div class="radek mezera">
          <h2>Obrazovka na projektoru</h2>
          <span class={`stitek ${st.ok ? 'ok' : 'chyba'}`}>Obrazovka: {st.text}</span>
        </div>
        <div class="radek" style="margin:8px 0">
          <button class="tl hlavni velke" onClick={() => setZablokovano(!otevriObrazovku())} data-testid="otevrit-obrazovku">
            <Ikona nazev="obrazovka" /> Otevřít obrazovku
          </button>
        </div>
        {zablokovano && (
          <div class="zprava varovani" data-testid="obrazovka-zablokovana">
            Prohlížeč okno obrazovky zablokoval. Povolte pro tuto stránku vyskakovací okna (ikona v adresním řádku vpravo) a klikněte znovu na Otevřít obrazovku. Nebo otevřete obrazovku ručně:{' '}
            <a href="./obrazovka.html" target="_blank" rel="noopener" onClick={() => setZablokovano(false)}>
              otevřít obrazovku v nové kartě
            </a>
            . Kartu pak myší vytáhněte z okna ven a přesuňte na projektor.
          </div>
        )}
        <ol class="pozn" style="margin:0;padding-left:18px">
          <li>Projektor připojte jako rozšířenou plochu (Nastavení systému, Monitory, ne zrcadlení).</li>
          <li>Nové okno obrazovky přetáhněte myší na projektor.</li>
          <li>Na projektoru klikněte do okna a stiskněte klávesu F (nebo Ctrl+Cmd+F) pro celou obrazovku.</li>
          <li>Kurzor myši vraťte na MacBook. Obrazovka se ovládá jen odsud.</li>
        </ol>
      </div>

      <div class="karta">
        <div class="radek mezera">
          <h3>Co se zobrazí</h3>
          <span class="stitek svetly">Teď: {NAZEV_REZIMU_OBRAZOVKY[z.rezim]}</span>
        </div>
        <div class="mrizka-rezimu" style="margin:8px 0">
          {REZIMY.filter((r) => r !== 'pavoukMale' || maPavoukMale(s)).filter((r) => (r !== 'pavouk' && r !== 'pavoukMale') || pavoukJde).map((r) => (
            <button
              key={r}
              class={`tl male ${s.obrazovka.rezim === r ? 'zvoleno' : ''}`}
              disabled={o.jenCteni}
              onClick={() => akce((x, c) => P.nastavObrazovku(x, c, r))}
              data-testid={`rezim-${r}`}
            >
              {NAZEV_REZIMU_OBRAZOVKY[r]}
            </button>
          ))}
        </div>
        <p class="pozn">AUTOMATICKY sleduje aktuální kolo. Obrazovka ukazuje jen zveřejněné výsledky.</p>
        {pavoukJde && obrazovkyMeziKoly(s).length > 1 && (
          <div class="radek" style="margin:6px 0 10px;align-items:center" data-testid="stridani">
            {zastaveno ? (
              <>
                <span class="stitek svetly" data-testid="stridani-stav">Střídání zastaveno do přípravy dalšího kola: {NAZEV_REZIMU_OBRAZOVKY[zastaveno]}</span>
                <button class="tl hlavni" disabled={o.jenCteni} onClick={() => akce((x, c) => P.spustStridani(x, c), { hotovo: 'Obrazovky se mezi koly zase střídají.' })} data-testid="spustit-stridani">
                  Spustit střídání
                </button>
              </>
            ) : (
              <>
                <span class="stitek svetly" data-testid="stridani-stav">
                  Mezi koly se po {STRIDANI_MS / 1000} s střídá: {obrazovkyMeziKoly(s).map((r) => NAZEV_REZIMU_OBRAZOVKY[r].toLowerCase()).join(', ')}
                </span>
                {mezikoliSeStridanim(s, ted) ? (
                  <button
                    class="tl"
                    disabled={o.jenCteni}
                    onClick={() => {
                      // Zastaví na obrazovce, kterou lektor právě vidí v řádku Teď.
                      const tedRezim = urciZobrazeni(s, Date.now()).rezim;
                      const na = obrazovkyMeziKoly(s).includes(tedRezim) ? tedRezim : obrazovkyMeziKoly(s)[obrazovkyMeziKoly(s).length - 1];
                      void akce((x, c) => P.zastavStridani(x, c, na), { hotovo: `Střídání zastaveno, obrazovka zůstane na: ${NAZEV_REZIMU_OBRAZOVKY[na].toLowerCase()}.` });
                    }}
                    data-testid="zastavit-stridani"
                  >
                    Zastavit střídání
                  </button>
                ) : (
                  <span class="pozn">Zastavit jde, když obrazovka v režimu AUTOMATICKY ukazuje přestávku mezi koly.</span>
                )}
              </>
            )}
          </div>
        )}
        <div class="nahled-obrazovky" ref={ram}>
          <iframe src="./obrazovka.html?nahled=1" title="Náhled obrazovky" style={{ transform: `scale(${meritko})` }} tabIndex={-1} />
        </div>
      </div>

      <div class="karta">
        <h3>Vyhlášení: konečné pořadí a stupně vítězů</h3>
        <p class="pozn">
          Nejdřív karta se 7. místem a dalšími, pak tabulka odkryje 6. až 4. místo, týmy zůstanou u stolů. Místa 1 až 3 odkryjí až stupně vítězů, tým po týmu. Každý tým se odkryje jen jednou.
        </p>
        {s.ukonceno && (
          <p class="zprava info" data-testid="napoveda-vyhlaseni">
            {vyhl.dalsi ? vyhl.dalsi.napoveda : 'Vyhlášení je hotové. Obrazovka zůstane na stupních vítězů, dokud ji nepřepnete.'}
          </p>
        )}
        <div class="radek">
          <button
            class="tl hlavni velke"
            disabled={o.jenCteni || o.zapisuje || !s.ukonceno || vyhl.hotovo}
            onClick={() => {
              const od = s.obrazovka.odhaleno;
              void akce((x, c) => P.odhalDalsiMisto(x, c, vyhl.max, od));
            }}
            data-testid="odhalit"
          >
            {vyhl.dalsi ? vyhl.dalsi.tlacitko : 'Vše odhaleno'}
          </button>
          <button
            class="tl male"
            disabled={o.jenCteni || s.obrazovka.odhaleno === 0}
            onClick={async () => {
              const ok = await potvrd({ nadpis: 'Začít vyhlášení znovu?', text: 'Obrazovka skryje odhalená místa a vrátí se na začátek vyhlášení.', ano: 'Znovu' });
              if (ok !== null) await akce((x, c) => P.nastavOdhaleni(x, c, 0));
            }}
          >
            Znovu od začátku
          </button>
        </div>
        {!s.ukonceno && <p class="pozn">Odhalovat jde po uzavření finále.</p>}
      </div>
      {obchod.jenCteni && <div class="zprava varovani">Jen pro čtení.</div>}
    </>
  );
}
