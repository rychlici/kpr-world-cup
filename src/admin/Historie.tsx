import { useEffect, useState } from 'preact/hooks';
import { csvPokusy, csvPoradi, nazevSouboru } from '../core/export';
import type { Soutez, ZaznamHistorie } from '../core/types';
import * as db from '../data/db';
import { obchod } from '../data/obchod';
import { povolSlozku, stahni, stavSlozky, umiSlozku, vyberSlozku, type StavSlozky } from '../data/zaloha';
import { hodinySek, Ikona, potvrd } from '../ui/spolecne';
import { oznam } from './akce';
import { NouzovyExcel } from './NouzovyExcel';
import { Archiv, NacistZalohu } from './Start';
import { useObchod } from './useObchod';

function hodnota(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number') return v > 1_000_000_000_000 ? hodinySek(v) : String(v);
  try {
    const t = JSON.stringify(v);
    return t.length > 220 ? t.slice(0, 220) + '…' : t;
  } catch {
    return String(v);
  }
}

export function HistorieSekce({ onNova }: { onNova: (r: 'nova' | 'zkusebni' | 'prevzit') => void }) {
  const o = useObchod();
  const s = o.soutez!;
  const [historie, setHistorie] = useState<ZaznamHistorie[]>([]);
  const [filtr, setFiltr] = useState('');
  const [slozka, setSlozka] = useState<{ stav: StavSlozky; nazev: string | null }>({ stav: 'zadna', nazev: null });
  const [souteze, setSouteze] = useState<Soutez[]>([]);

  useEffect(() => {
    void db.nactiHistorii(s.id).then(setHistorie);
  }, [s.id, s.rev]);
  useEffect(() => {
    void stavSlozky().then(setSlozka);
    void db.seznamSoutezi().then(setSouteze);
  }, [s.rev, o.zaloha.kdy]);

  const f = filtr.trim().toLowerCase();
  const zobrazene = [...historie]
    .reverse()
    .filter((h) => !f || `${h.akce} ${h.objekt} ${h.kdo} ${hodnota(h.puvodni)} ${hodnota(h.nova)}`.toLowerCase().includes(f));

  const smazZkusebni = async () => {
    const ok = await potvrd({
      nadpis: 'Smazat zkušební soutěž?',
      text: 'Zkušební soutěž se smaže i s historií. Ostrá soutěž zůstane beze změny.',
      ano: 'Smazat zkušební soutěž',
      nebezpeci: true,
    });
    if (ok === null) return;
    const pred = await db.ctiMeta<string>('predZkusebni');
    await db.smazSoutez(s.id);
    const zpet = pred ? await db.nactiSoutez(pred) : null;
    if (zpet) await obchod.aktivuj(zpet);
    else {
      await db.nastavAktivni(null);
      await obchod.nacti(null);
    }
    oznam('Zkušební soutěž je smazaná.', 'ok');
  };

  return (
    <>
      <div class="karta">
        <h2>Soutěže</h2>
        <div class="radek" style="margin-bottom:8px">
          <button class="tl hlavni" onClick={() => onNova('prevzit')} data-testid="nova-soutez-dalsi">
            Nová soutěž
          </button>
          {!s.zkusebni && (
            <button class="tl" onClick={() => onNova('zkusebni')}>
              Zkušební soutěž
            </button>
          )}
          {s.zkusebni && !o.jenCteni && (
            <button class="tl nebezpeci" onClick={smazZkusebni} data-testid="smazat-zkusebni">
              Smazat zkušební soutěž
            </button>
          )}
        </div>
        <p class="pozn">Nová soutěž převezme jména lektorů a délku úvodu a vyhlášení. Název, počet lidí a čas vyplníte znovu. Tahle soutěž zůstane v seznamu níže.</p>
        <Archiv souteze={souteze} />
      </div>
      <div class="karta">
        <h2>Záloha a obnova</h2>
        <div class="sloupec">
          {umiSlozku() ? (
            <div class="radek">
              <button
                class="tl"
                onClick={async () => {
                  try {
                    const n = await vyberSlozku();
                    setSlozka(await stavSlozky());
                    oznam(`Zálohy se budou ukládat do složky ${n}.`, 'ok');
                    void obchod.zalohuj(false);
                  } catch {
                    /* lektor výběr zrušil */
                  }
                }}
              >
                <Ikona nazev="slozka" /> {slozka.nazev ? 'Změnit složku záloh' : 'Vybrat složku pro automatické zálohy'}
              </button>
              {slozka.stav === 'potreba-povolit' && (
                <button
                  class="tl hlavni"
                  onClick={async () => {
                    if (await povolSlozku()) {
                      setSlozka(await stavSlozky());
                      void obchod.zalohuj(false);
                    }
                  }}
                >
                  Povolit zápis do složky {slozka.nazev}
                </button>
              )}
              <span class="pozn">
                {slozka.stav === 'povoleno' ? `Automatická záloha do složky ${slozka.nazev} po každé změně. Soubor POSLEDNI je vždy aktuální, po každém uzavřeném kole přibude navíc soubor s časem.` : slozka.stav === 'zadna' ? 'Složka zatím není vybraná.' : ''}
              </span>
            </div>
          ) : (
            <div class="zprava info">Tento prohlížeč neumí ukládat do složky. Zálohu stáhněte tlačítkem (horní lišta upozorní, když čeká).</div>
          )}
          <div class="radek">
            <button class="tl hlavni" onClick={() => obchod.zalohuj(true)} data-testid="stahnout-zalohu">
              <Ikona nazev="stahnout" /> Stáhnout zálohu teď
            </button>
            <NacistZalohu onHotovo={() => undefined} />
          </div>
          <p class="pozn" style="margin:0">
            Záloha jde načíst na jiném počítači a pokračovat v soutěži. Poslední záloha: {o.zaloha.kdy ? hodinySek(o.zaloha.kdy) : 'zatím žádná'}
            {o.zaloha.chyba ? `. ${o.zaloha.chyba}` : ''}
          </p>
        </div>
      </div>

      <div class="karta">
        <h2>Export</h2>
        <div class="radek">
          <button class="tl" onClick={() => stahni(nazevSouboru(s, 'pokusy', Date.now(), 'csv'), csvPokusy(s), 'text/csv')} data-testid="csv-pokusy">
            <Ikona nazev="stahnout" /> CSV všech pokusů
          </button>
          <button class="tl" onClick={() => stahni(nazevSouboru(s, 'poradi', Date.now(), 'csv'), csvPoradi(s), 'text/csv')} data-testid="csv-poradi">
            <Ikona nazev="stahnout" /> CSV konečného pořadí
          </button>
          <button class="tl" onClick={() => window.open(`./tisk.html?id=${encodeURIComponent(s.id)}`, '_blank')}>
            <Ikona nazev="tisk" /> Tisková výsledková listina
          </button>
        </div>
        {s.kola.length > 0 && <NouzovyExcel />}
      </div>


      <div class="karta">
        <div class="radek mezera">
          <h2>Historie</h2>
          <span class="pozn">Jen přidávaná, nic se nemaže. Záznamů: {historie.length}</span>
        </div>
        <input type="search" placeholder="Hledat v historii" value={filtr} onInput={(e) => setFiltr((e.target as HTMLInputElement).value)} style="width:100%;margin:8px 0" />
        <table class="tab" data-testid="historie">
          <thead>
            <tr>
              <th>Čas</th>
              <th>Kdo</th>
              <th>Akce</th>
              <th>Původně</th>
              <th>Nově</th>
            </tr>
          </thead>
          <tbody>
            {zobrazene.slice(0, 300).map((h) => (
              <tr key={h.seq}>
                <td style="white-space:nowrap">{hodinySek(h.kdy)}</td>
                <td>{h.kdo}</td>
                <td>
                  <b>{h.akce}</b>
                  <div class="pozn">{h.objekt}</div>
                </td>
                <td class="pozn" style="word-break:break-word">{hodnota(h.puvodni)}</td>
                <td class="pozn" style="word-break:break-word">{hodnota(h.nova)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {zobrazene.length > 300 && <p class="pozn">Zobrazeno posledních 300 záznamů. Celá historie je v záloze JSON.</p>}
      </div>
    </>
  );
}
