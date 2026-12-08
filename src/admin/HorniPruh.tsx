import { otevreneShody } from '../core/poradi';
import * as P from '../core/prikazy';
import { prubeh } from '../core/prubeh';
import { spocitejSkluz } from '../core/skluz';
import { NAZEV_REZIMU_OBRAZOVKY, urciZobrazeni } from '../core/zobrazeni';
import { obchod } from '../data/obchod';
import { posledniSignalObrazovky } from '../data/sync';
import { nactiNovouVerzi, useNovaVerze } from '../data/verze';
import { hodiny, hodinySek, potvrd, useTed } from '../ui/spolecne';
import { akce } from './akce';
import type { Sekce } from './App';
import { useObchod } from './useObchod';

/** Výpadek spojení delší než tohle už znamená, že okno obrazovky je zavřené. */
const OBRAZOVKA_ZAVRENA_MS = 60_000;

export function stavObrazovky(ted: number, soutezId: string, rev: number): { text: string; ok: boolean; zavrena?: boolean } {
  const sig = posledniSignalObrazovky();
  if (!sig) return { text: 'není otevřená', ok: false, zavrena: true };
  const stari = ted - sig.t;
  if (stari > OBRAZOVKA_ZAVRENA_MS) return { text: 'není otevřená', ok: false, zavrena: true };
  if (stari > 10000) return { text: `bez spojení ${Math.round(stari / 1000)} s`, ok: false };
  if (sig.soutezId !== soutezId) return { text: 'jiná soutěž', ok: false };
  if (sig.rev < rev && stari > 4000) return { text: 'nedorovnaná', ok: false };
  return { text: 'v pořádku', ok: true };
}

export function HorniPruh({ onSekce }: { onSekce: (s: Sekce) => void }) {
  const o = useObchod();
  const ted = useTed(1000);
  const s = o.soutez!;
  const pr = prubeh(s);
  const sk = spocitejSkluz(s, ted);
  const shod = otevreneShody(s).length;
  const zobr = urciZobrazeni(s, ted);
  const obr = stavObrazovky(ted, s.id, s.rev);
  const z = o.zaloha;
  const novaVerze = useNovaVerze();
  const obnov = async () => {
    const ok = await potvrd({
      nadpis: 'Načíst novou verzi aplikace?',
      text: 'Administrace i obrazovka se na pár sekund obnoví. Výsledky a stav soutěže zůstanou. Nedělejte to během běžící rozjížďky.',
      ano: 'Načíst novou verzi',
    });
    if (ok !== null) await nactiNovouVerzi();
  };

  return (
    <header class="pruh" data-testid="horni-pruh">
      {s.zkusebni && <div class="zkusebni-pruh">ZKUŠEBNÍ SOUTĚŽ</div>}
      {novaVerze && (
        <div class="verze-pruh radek" data-testid="nova-verze">
          <span>Je připravená nová verze aplikace. Načtěte ji mezi koly nebo po soutěži, sama se během soutěže nenačte.</span>
          <button class="tl male" onClick={() => void obnov()}>
            Načíst novou verzi
          </button>
        </div>
      )}
      <div class="pruh-radek">
        <div class="krok">
          <b>{pr.cast}</b>
          {pr.dalsiKrok && <span> · Další krok: {pr.dalsiKrok}</span>}
        </div>
        {sk.zahajeno && (
          <span class={`stitek ${sk.pres > 0 ? 'chyba' : sk.skluzMin > 0 ? '' : 'ok'}`} title={`Odhad konce ${sk.odhadKonceMin} min z ${sk.casMin} min`}>
            {sk.skluzMin > 0 ? `Pozadu ${sk.skluzMin} min` : sk.skluzMin < 0 ? `Napřed ${-sk.skluzMin} min` : 'Podle plánu'}
          </span>
        )}
        {sk.zahajeno && sk.pres === 0 && sk.prodlouzeni.length > 0 && (
          <button class="stitek limetka" onClick={() => onSekce('plan')} title="Návrh prodloužení pokusů najdete v sekci Plán." data-testid="cas-navic">
            Čas navíc {sk.volno} min
          </button>
        )}
        {pr.kolo && (
          <span class={`stitek ${pr.zverejneno === pr.celkem ? 'ok' : ''}`} data-testid="pocet-zverejnenych">
            Zveřejněno {pr.zverejneno} z {pr.celkem}
          </span>
        )}
        {shod > 0 && (
          <button class="stitek limetka" onClick={() => onSekce('kolo')}>
            Shody: {shod}
          </button>
        )}
      </div>
      <div class="pruh-radek">
        <button
          class={`stitek ${!obr.ok ? 'chyba' : s.obrazovka.rezim !== 'auto' ? 'limetka' : ''}`}
          onClick={() => onSekce('obrazovka')}
          title={s.obrazovka.rezim === 'auto' ? 'Obrazovka sleduje soutěž sama' : 'Obrazovka je přepnutá ručně. Vyvolání rozjížďky ji vrátí na AUTOMATICKY.'}
          data-testid="stav-obrazovky"
        >
          {obr.zavrena ? (
            'Obrazovka není otevřená'
          ) : (
            <>
              Obrazovka: {s.obrazovka.rezim === 'auto' ? 'AUTO, ' : 'RUČNĚ, '}
              {NAZEV_REZIMU_OBRAZOVKY[zobr.rezim]} {obr.ok ? '' : `(${obr.text})`}
            </>
          )}
        </button>
        <span class={`stitek ${o.chybaUlozeni ? 'chyba' : ''}`} data-testid="stav-ulozeni">
          {o.zapisuje ? 'Ukládám…' : o.chybaUlozeni ? 'Uložení selhalo' : o.ulozeno ? `Uloženo ${hodinySek(o.ulozeno)}` : 'Uloženo'}
        </span>
        <button class={`stitek ${z.ok ? '' : 'chyba'}`} onClick={() => (z.ceka ? void obchod.zalohuj(true) : onSekce('historie'))} title={z.chyba ?? ''}>
          {z.ceka ? `Záloha: ${z.chyba} Stáhnout` : z.kdy ? `Záloha ${hodiny(z.kdy)}` : 'Záloha zatím nebyla'}
        </button>
        <span style="flex:1" />
        <label class="radek" style="gap:4px;font-size:13px">
          Lektor
          <select
            value={String(s.aktivniLektor)}
            onChange={(e) => akce((x, c) => P.nastavAktivnihoLektora(x, c, Number((e.target as HTMLSelectElement).value) as 0 | 1))}
            disabled={o.jenCteni}
          >
            <option value="0">{s.lektori[0]}</option>
            <option value="1">{s.lektori[1]}</option>
          </select>
        </label>
      </div>
    </header>
  );
}
