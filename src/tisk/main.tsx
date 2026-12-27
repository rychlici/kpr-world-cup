import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import '../ui/pisma';
import '../styles/zaklad.css';
import '../styles/tisk.css';
import logoBile from '../assets/logo-bile.png';
import logoModre from '../assets/logo-modre.png';
import { KRATKY_NAZEV_POLE, NAZEV_FORMATU, NAZEV_REZIMU } from '../core/konstanty';
import { aktivniKola, konecnePoradi, poradiKola, rozjizdkyKola, tabulkaLigy } from '../core/poradi';
import { popisPrumeru, POZNAMKA_PRUMERU, prumerTymu } from '../core/prumer';
import type { Kolo, Soutez } from '../core/types';
import { POLE } from '../core/types';
import * as db from '../data/db';
import { oznaceni, oznaceniId } from '../core/jmena';
import { seradJmena, type SeznamUcastniku } from '../core/ucastnici';

const jm = (s: Soutez, id: string) => oznaceniId(s, id);

function hodnotyPokusu(s: Soutez, k: Kolo, id: string) {
  const rozj = new Set(rozjizdkyKola(s, k.id).map((r) => r.id));
  const p = s.pokusy
    .filter((x) => rozj.has(x.rozjizdkaId) && x.jednotkaId === id && x.stav === 'zverejneno')
    .sort((a, b) => (b.zverejneno ?? 0) - (a.zverejneno ?? 0))[0];
  return p?.hodnoty ?? null;
}

function Listina({ s }: { s: Soutez }) {
  const liga = s.plan?.format === 'liga';
  const kon = konecnePoradi(s);
  const t = liga ? tabulkaLigy(s) : null;
  const kola = aktivniKola(s).filter((k) => k.stav !== 'planovano');
  const datum = new Date(s.zahajeno ?? s.vytvoreno).toLocaleDateString('cs-CZ', { day: 'numeric', month: 'long', year: 'numeric' });
  const rozhodnuti = s.shody.flatMap((sh) => sh.kroky.map((k) => ({ sh, k })));

  return (
    <div class="listina">
      <div class="ovladani">
        <button onClick={() => window.print()}>Vytisknout</button>
        <span>Tip: v dialogu tisku lze zvolit Uložit jako PDF.</span>
      </div>
      <header class="l-hlava">
        <div class="l-logo">
          <span class="l-kpr">KPR</span>
          <span class="l-wc">WORLD CUP</span>
        </div>
        <div class="l-info">
          <h1>{s.nazev}</h1>
          <p>
            {datum}. Výsledková listina{s.zkusebni ? ', ZKUŠEBNÍ SOUTĚŽ' : ''}.
          </p>
          <p>
            {s.rezim === 'tymy' ? 'Týmy' : 'Jednotlivci'}: {s.jednotky.length}. Formát: {s.plan ? NAZEV_FORMATU[s.plan.format] : 'nepotvrzen'}. Lektoři: {s.lektori.filter(Boolean).join(', ')}.
          </p>
        </div>
        <img class="l-rychlici" src={logoModre} alt="Rychlíci, kurzy první pomoci" />
      </header>

      {!s.ukonceno && <p class="l-varovani">Soutěž ještě není ukončená. Pořadí je průběžné.</p>}

      <h2>{s.ukonceno ? 'Konečné pořadí' : 'Průběžné pořadí'}</h2>
      <table>
        <thead>
          <tr>
            <th class="c">Místo</th>
            <th>{s.rezim === 'tymy' ? 'Tým' : 'Soutěžící'}</th>
            {liga ? <th class="c">Body</th> : <th>Fáze</th>}
            {!liga && <th class="c">Skóre</th>}
            <th class="c">Průměr všech pokusů</th>
          </tr>
        </thead>
        <tbody>
          {liga && t
            ? t.radky.map((r) => (
                <tr key={r.jednotkaId}>
                  <td class="c">{r.misto}.</td>
                  <td>{jm(s, r.jednotkaId)}</td>
                  <td class="c">{r.body}</td>
                  <td class="c">{popisPrumeru(prumerTymu(s, r.jednotkaId))}</td>
                </tr>
              ))
            : kon.map((r) => (
                <tr key={r.jednotkaId}>
                  <td class="c">{r.misto}.</td>
                  <td>{jm(s, r.jednotkaId)}</td>
                  <td>{r.faze}</td>
                  <td class="c">{r.skore === null ? '' : `${r.skore} %`}</td>
                  <td class="c">{popisPrumeru(prumerTymu(s, r.jednotkaId))}</td>
                </tr>
              ))}
        </tbody>
      </table>

      <p class="l-pozn">{POZNAMKA_PRUMERU}</p>

      {kola.map((k) => {
        const pk = poradiKola(s, k);
        return (
          <section key={k.id} class="l-kolo">
            <h2>
              {k.nazev} <small>({NAZEV_REZIMU[k.rezimQcpr]}, {k.delka} min)</small>
            </h2>
            {pk.skupiny.map((g, gi) => (
              <div key={gi}>
                {pk.skupiny.length > 1 && <h3>{g.nazev}</h3>}
                <table>
                  <thead>
                    <tr>
                      <th class="c">Místo</th>
                      <th>Jednotka</th>
                      <th class="c">Celkem</th>
                      {POLE.map((p) => (
                        <th key={p} class="c">
                          {KRATKY_NAZEV_POLE[p]}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {[...g.radky]
                      .sort((a, b) => a.pozice - b.pozice)
                      .map((r) => {
                        const h = hodnotyPokusu(s, k, r.jednotkaId);
                        return (
                          <tr key={r.jednotkaId}>
                            <td class="c">{r.misto}.</td>
                            <td>{jm(s, r.jednotkaId)}</td>
                            <td class="c">{r.nenastoupil ? 'NENASTOUPIL' : r.skore === null ? '' : `${r.skore} %`}</td>
                            {POLE.map((p) => (
                              <td key={p} class="c">
                                {h?.[p] ?? ''}
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    {g.bezVysledku.map((id) => (
                      <tr key={id}>
                        <td />
                        <td>{jm(s, id)}</td>
                        <td class="c">bez výsledku</td>
                        {POLE.map((p) => (
                          <td key={p} />
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </section>
        );
      })}

      {(rozhodnuti.length > 0 || s.losy.length > 0) && (
        <section class="l-kolo">
          <h2>Rozhodnutí lektorů a los</h2>
          <ul>
            {rozhodnuti.map(({ sh, k }, i) => (
              <li key={i}>
                {s.kola.find((x) => x.id === sh.koloId)?.nazev}: shoda {k.skupinaPred.map((id) => jm(s, id)).join(', ')}.{' '}
                {k.typ === 'rozstrel' ? 'Rozhodl rozstřel ze shody.' : `Rozhodl lektor ${k.kdo}${k.parametr ? ` podle parametru ${KRATKY_NAZEV_POLE[k.parametr]}` : ''}.`} Pořadí: {k.vysledek.map((g) => g.map((id) => jm(s, id)).join(' = ')).join(', ')}.
                {k.poznamka ? ` Poznámka: ${k.poznamka}` : ''}
              </li>
            ))}
            {s.losy.map((l) => (
              <li key={l.koloId}>
                Semifinále {l.zpusob === 'los' ? 'losem' : 'hadem podle pořadí'}: {l.skupiny.map((g, i) => `SF${i + 1} ${g.map((id) => jm(s, id)).join(', ')}`).join('; ')}.
              </li>
            ))}
          </ul>
        </section>
      )}

      <footer class="l-pata">
        Vytištěno {new Date().toLocaleString('cs-CZ')}. KPR World Cup, © Rychlíci. Výsledky z QCPR, zapsané lektory.
      </footer>
    </div>
  );
}

const CO = new URLSearchParams(location.search).get('co') ?? 'listina';
const VYCHOZI_KOLA = ['Kvalifikace', 'Boj o postup', 'Rozstřel', 'Semifinále', 'Finále'];
const vychoziNazev = (n: string, cislo: number) => new RegExp(`^(tým|soutěžící)\\s+${cislo}$`, 'i').test(n.trim());

function Ovladani({ tip }: { tip: string }) {
  return (
    <div class="ovladani">
      <button onClick={() => window.print()}>Vytisknout</button>
      <span>{tip}</span>
    </div>
  );
}

/** Karty týmů s předvyplněnými jmény, dvě na stránku A4. */
function KartyTymu({ s, seznam }: { s: Soutez; seznam: SeznamUcastniku }) {
  const kola = s.plan ? [...new Set(s.plan.kola.map((k) => k.nazev.replace(/^\d+\. KOLO: /, '')))].slice(0, 5) : VYCHOZI_KOLA;
  return (
    <div class="karty-tymu">
      <Ovladani tip="Tisk na A4 na výšku, dvě karty na stránku. Kartu dostane tým k sobě." />
      {s.jednotky.map((j) => {
        const clenove = seradJmena(seznam.ucastnici.filter((u) => u.pritomen && u.tym === j.cislo));
        const radku = Math.min(6, Math.max(5, clenove.length + 1));
        return (
          <section key={j.id} class="k-karta" data-testid="karta-tymu">
            <div class="k-pas">
              <div class="k-tym">TÝM</div>
              <div class="k-cislo">{j.cislo}</div>
              <div class="k-wc">
                <span />
                KPR WORLD CUP
                <img class="k-logo" src={logoBile} alt="Rychlíci, kurzy první pomoci" />
              </div>
            </div>
            <div class="k-telo">
              <h3>Název týmu</h3>
              <div class="k-nazev">{vychoziNazev(j.nazev, j.cislo) ? '' : j.nazev}</div>
              <h3>Členové týmu</h3>
              {Array.from({ length: radku }, (_, i) => (
                <div key={i} class="k-clen">
                  <span>{i + 1}</span>
                  {clenove[i]?.jmeno ?? ''}
                </div>
              ))}
              <div class="k-vysledky" style={{ gridTemplateColumns: `repeat(${kola.length}, 1fr)` }}>
                {kola.map((k) => (
                  <div key={k}>
                    {k}
                    <i>%</i>
                  </div>
                ))}
              </div>
              <p class="k-tip">
                <b>Číslo týmu si pamatujte.</b> Podle něj vás volá lektor a hledáte se na obrazovce. Kdy se vystřídáte, je na vás. Výměnu dělejte rychle.
              </p>
            </div>
          </section>
        );
      })}
    </div>
  );
}

/** Abecední seznam ke vstupu a přehled týmů pro lektory. */
function SeznamLidi({ s, seznam }: { s: Soutez; seznam: SeznamUcastniku }) {
  const lidi = seradJmena(seznam.ucastnici.filter((u) => u.pritomen && u.tym !== null));
  return (
    <div class="listina">
      <Ovladani tip="Abecední seznam vyvěste u vstupu, přehled týmů si nechte u administrace." />
      <header class="l-hlava">
        <div class="l-logo">
          <span class="l-kpr">KPR</span>
          <span class="l-wc">WORLD CUP</span>
        </div>
        <div class="l-info">
          <h1>Najděte svůj tým</h1>
          <p>
            {s.nazev}. {lidi.length} lidí, {s.jednotky.length} týmů.
          </p>
        </div>
        <img class="l-rychlici" src={logoModre} alt="Rychlíci, kurzy první pomoci" />
      </header>
      <div class="s-abeceda" data-testid="seznam-abeceda">
        {lidi.map((u) => (
          <div key={u.id}>
            <span>{u.jmeno}</span>
            <b>{u.tym}</b>
          </div>
        ))}
      </div>
      <h2 class="s-zlom">Týmy</h2>
      <div class="s-tymy">
        {s.jednotky.map((j) => (
          <div key={j.id}>
            <h3>{oznaceni(j)}</h3>
            {seradJmena(seznam.ucastnici.filter((u) => u.pritomen && u.tym === j.cislo)).map((u) => (
              <div key={u.id}>
                {u.jmeno}
                {(u.pobocka || u.pozice) && <small> {[u.pobocka, u.pozice].filter(Boolean).join(', ')}</small>}
              </div>
            ))}
          </div>
        ))}
      </div>
      <footer class="l-pata">Vytištěno {new Date().toLocaleString('cs-CZ')}. Jména slouží jen pro tuto akci.</footer>
    </div>
  );
}

function Tisk() {
  const [s, setS] = useState<Soutez | null | undefined>(undefined);
  const [seznam, setSeznam] = useState<SeznamUcastniku | null>(null);
  useEffect(() => {
    (async () => {
      const id = new URLSearchParams(location.search).get('id') ?? (await db.aktivniSoutezId());
      const soutez = id ? await db.nactiSoutez(id) : null;
      if (soutez && CO !== 'listina') setSeznam(await db.nactiUcastniky(soutez.id));
      setS(soutez);
    })();
  }, []);
  useEffect(() => {
    if (s) document.title = `${CO === 'karty' ? 'Karty týmů' : CO === 'seznam' ? 'Seznam účastníků' : 'Výsledková listina'}: ${s.nazev}`;
  }, [s]);
  if (s === undefined) return <p style="padding:24px">Načítám…</p>;
  if (s === null) return <p style="padding:24px">Soutěž nebyla nalezena.</p>;
  if (CO !== 'listina' && !seznam) return <p style="padding:24px">Seznam účastníků není načtený nebo už byl smazán.</p>;
  if (CO === 'karty') return <KartyTymu s={s} seznam={seznam!} />;
  if (CO === 'seznam') return <SeznamLidi s={s} seznam={seznam!} />;
  return <Listina s={s} />;
}

render(<Tisk />, document.getElementById('app')!);
