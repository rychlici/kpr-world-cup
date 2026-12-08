import { useEffect, useState } from 'preact/hooks';
import { otevreneShody } from '../core/poradi';
import { trvaleUloziste } from '../data/db';
import { obchod } from '../data/obchod';
import { ziskejZamekAdministrace } from '../data/sync';
import { DialogHost, Ikona, potvrd } from '../ui/spolecne';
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

const KLIC_PREVZIT = 'kpr-prevzit-zapis';

export type Sekce = 'plan' | 'tymy' | 'kolo' | 'poradi' | 'obrazovka' | 'historie';

const SEKCE: { id: Sekce; nazev: string; ikona: string }[] = [
  { id: 'plan', nazev: 'Plán', ikona: 'plan' },
  { id: 'tymy', nazev: 'Týmy', ikona: 'tymy' },
  { id: 'kolo', nazev: 'Kolo', ikona: 'kolo' },
  { id: 'poradi', nazev: 'Pořadí', ikona: 'poradi' },
  { id: 'obrazovka', nazev: 'Obraz.', ikona: 'obrazovka' },
  { id: 'historie', nazev: 'Soutěže', ikona: 'historie' },
];

function sekceZAdresy(): Sekce | null {
  const h = location.hash.replace('#', '');
  return SEKCE.some((s) => s.id === h) ? (h as Sekce) : null;
}

export function App() {
  const o = useObchod();
  const [stav, setStav] = useState<'nacitam' | 'zamceno' | 'prevzato' | 'ok' | 'chyba'>('nacitam');
  const [sekce, setSekceStav] = useState<Sekce | null>(sekceZAdresy());
  const [zakladam, setZakladam] = useState<'nova' | 'zkusebni' | 'prevzit' | null>(null);

  const spust = async (prevzit: boolean) => {
    try {
      const zamek = await ziskejZamekAdministrace({ prevzit, priZtrate: () => setStav('prevzato') });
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
  };

  const prevzitZapis = async (poNacteni: boolean) => {
    const ok = await potvrd({
      nadpis: 'Převzít zápis do tohoto okna?',
      text: 'Pokud je administrace otevřená v jiném okně, to okno se zamkne a přestane zapisovat. Nic se neztratí, vše je uložené.',
      ano: 'Převzít zápis',
    });
    if (ok === null) return;
    if (poNacteni) {
      // Okno, kterému zápis vzali: načíst znovu, ať má čerstvá data.
      sessionStorage.setItem(KLIC_PREVZIT, '1');
      location.reload();
      return;
    }
    setStav('nacitam');
    await spust(true);
  };

  useEffect(() => {
    const prevzit = sessionStorage.getItem(KLIC_PREVZIT) === '1';
    sessionStorage.removeItem(KLIC_PREVZIT);
    void spust(prevzit);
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
  if (stav === 'zamceno' || stav === 'prevzato') {
    const prevzato = stav === 'prevzato';
    return (
      <div class="uvod-stranka">
        <div class="logo">
          <h1>KPR WORLD CUP</h1>
        </div>
        <div class="zprava varovani" data-testid={prevzato ? 'zapis-prevzat' : 'admin-zamcena'}>
          {prevzato
            ? 'Zápis převzalo jiné okno. Toto okno je zamčené, aby dvě okna nepřepisovala výsledky jedno druhému.'
            : 'Administrace je už otevřená v jiném okně nebo záložce. Zapisovat smí vždy jen jedno okno administrace. Když to okno nemůžete najít, převezměte zápis sem.'}
        </div>
        <div class="radek">
          <button class="tl hlavni" onClick={() => void prevzitZapis(prevzato)} data-testid="prevzit-zapis">
            {prevzato ? 'Převzít zpět' : 'Převzít zápis do tohoto okna'}
          </button>
          {!prevzato && (
            <button class="tl" onClick={() => location.reload()}>
              Zkusit znovu
            </button>
          )}
        </div>
        <DialogHost />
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
