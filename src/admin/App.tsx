import { useEffect, useState } from 'preact/hooks';
import { otevreneShody } from '../core/poradi';
import { trvaleUloziste } from '../data/db';
import { obchod } from '../data/obchod';
import { ziskejZamekAdministrace } from '../data/sync';
import { DialogHost, Ikona } from '../ui/spolecne';
import { Oznameni } from './akce';
import { HistorieSekce } from './Historie';
import { HorniPruh } from './HorniPruh';
import { KoloSekce } from './Kolo';
import { ObrazovkaSekce } from './ObrazovkaSprava';
import { PlanSekce } from './Plan';
import { PoradiSekce } from './Poradi';
import { Start } from './Start';
import { TymySekce } from './Tymy';
import { useObchod } from './useObchod';
import { uklidUcastniky } from '../data/ucastnici';
import { Zvuk } from './Zvuk';

export type Sekce = 'plan' | 'tymy' | 'kolo' | 'poradi' | 'obrazovka' | 'historie';

const SEKCE: { id: Sekce; nazev: string; ikona: string }[] = [
  { id: 'plan', nazev: 'Plán', ikona: 'plan' },
  { id: 'tymy', nazev: 'Týmy', ikona: 'tymy' },
  { id: 'kolo', nazev: 'Kolo', ikona: 'kolo' },
  { id: 'poradi', nazev: 'Pořadí', ikona: 'poradi' },
  { id: 'obrazovka', nazev: 'Obraz.', ikona: 'obrazovka' },
  { id: 'historie', nazev: 'Historie', ikona: 'historie' },
];

function sekceZAdresy(): Sekce | null {
  const h = location.hash.replace('#', '');
  return SEKCE.some((s) => s.id === h) ? (h as Sekce) : null;
}

export function App() {
  const o = useObchod();
  const [stav, setStav] = useState<'nacitam' | 'zamceno' | 'ok' | 'chyba'>('nacitam');
  const [sekce, setSekceStav] = useState<Sekce | null>(sekceZAdresy());
  const [zakladam, setZakladam] = useState<'nova' | 'zkusebni' | 'prevzit' | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const zamek = await ziskejZamekAdministrace();
        if (!zamek) {
          setStav('zamceno');
          return;
        }
        await obchod.nactiAktivni();
        obchod.sleduj();
        void trvaleUloziste();
        // Jména účastníků: smazat po konci soutěže, i když aplikace zůstane otevřená.
        void uklidUcastniky().catch(console.error);
        setInterval(() => void uklidUcastniky().catch(console.error), 5 * 60 * 1000);
        setStav('ok');
      } catch (e) {
        console.error(e);
        setStav('chyba');
      }
    })();
    const naHash = () => setSekceStav(sekceZAdresy());
    window.addEventListener('hashchange', naHash);
    return () => window.removeEventListener('hashchange', naHash);
  }, []);

  const setSekce = (s: Sekce) => {
    location.hash = s;
    setSekceStav(s);
    window.scrollTo(0, 0);
  };

  if (stav === 'nacitam') return <div class="uvod-stranka">Načítám…</div>;
  if (stav === 'chyba') {
    return (
      <div class="uvod-stranka">
        <div class="zprava chyba">Úložiště prohlížeče se nepodařilo otevřít. Zavřete ostatní okna aplikace a obnovte stránku.</div>
      </div>
    );
  }
  if (stav === 'zamceno') {
    return (
      <div class="uvod-stranka">
        <div class="logo">
          <h1>KPR WORLD CUP</h1>
        </div>
        <div class="zprava varovani">
          Administrace je už otevřená v jiném okně nebo záložce. Pracujte v tom okně. Zapisovat smí vždy jen jedno okno administrace.
        </div>
        <button class="tl" onClick={() => location.reload()}>
          Zkusit znovu
        </button>
      </div>
    );
  }

  const s = o.soutez;
  if (!s || zakladam) {
    return (
      <>
        <Start rezim={zakladam} onHotovo={() => { setZakladam(null); setSekce('plan'); }} onZpet={s ? () => setZakladam(null) : null} />
        <DialogHost />
        <Oznameni />
      </>
    );
  }

  const vychozi: Sekce = s.plan?.potvrzeno ? 'kolo' : 'plan';
  const aktivni = sekce ?? vychozi;
  const shod = otevreneShody(s).length;

  return (
    <div class="app">
      <HorniPruh onSekce={setSekce} />
      <nav class="nav" aria-label="Sekce">
        {SEKCE.map((x) => (
          <button key={x.id} class={aktivni === x.id ? 'aktivni' : ''} onClick={() => setSekce(x.id)} data-sekce={x.id}>
            <Ikona nazev={x.ikona} />
            {x.nazev}
            {x.id === 'kolo' && shod > 0 && <span class="znacka">{shod}</span>}
          </button>
        ))}
      </nav>
      <main class="obsah">
        {o.jenCteni && (
          <div class="cteni-pruh radek" style="justify-content:center;margin-bottom:10px">
            Soutěž je otevřená jen pro čtení.
            <button class="tl male" onClick={() => obchod.nactiAktivni()}>
              Zpět na aktivní soutěž
            </button>
          </div>
        )}
        {aktivni === 'plan' && <PlanSekce onSekce={setSekce} />}
        {aktivni === 'tymy' && <TymySekce />}
        {aktivni === 'kolo' && <KoloSekce onSekce={setSekce} />}
        {aktivni === 'poradi' && <PoradiSekce />}
        {aktivni === 'obrazovka' && <ObrazovkaSekce />}
        {aktivni === 'historie' && <HistorieSekce onNova={(r) => setZakladam(r)} />}
      </main>
      <Zvuk />
      <DialogHost />
      <Oznameni />
    </div>
  );
}
