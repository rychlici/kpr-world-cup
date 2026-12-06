import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import '../ui/pisma';
import '../styles/zaklad.css';
import '../styles/tisk.css';
import { KRATKY_NAZEV_POLE, NAZEV_FORMATU, NAZEV_REZIMU } from '../core/konstanty';
import { aktivniKola, konecnePoradi, poradiKola, rozjizdkyKola, tabulkaLigy } from '../core/poradi';
import type { Kolo, Soutez } from '../core/types';
import { POLE } from '../core/types';
import * as db from '../data/db';

const jm = (s: Soutez, id: string) => {
  const j = s.jednotky.find((x) => x.id === id);
  return j ? j.nazev : id;
};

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
        <div class="l-rychlici">RYCHLÍCI</div>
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
          </tr>
        </thead>
        <tbody>
          {liga && t
            ? t.radky.map((r) => (
                <tr key={r.jednotkaId}>
                  <td class="c">{r.misto}.</td>
                  <td>{jm(s, r.jednotkaId)}</td>
                  <td class="c">{r.body}</td>
                </tr>
              ))
            : kon.map((r) => (
                <tr key={r.jednotkaId}>
                  <td class="c">{r.misto}.</td>
                  <td>{jm(s, r.jednotkaId)}</td>
                  <td>{r.faze}</td>
                  <td class="c">{r.skore === null ? '' : `${r.skore} %`}</td>
                </tr>
              ))}
        </tbody>
      </table>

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
                            <td class="c">{r.skore} %</td>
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
                Semifinále {l.zpusob === 'los' ? 'losem' : 'hadem podle kvalifikace'}: {l.skupiny.map((g, i) => `SF${i + 1} ${g.map((id) => jm(s, id)).join(', ')}`).join('; ')}.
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

function Tisk() {
  const [s, setS] = useState<Soutez | null | undefined>(undefined);
  useEffect(() => {
    (async () => {
      const id = new URLSearchParams(location.search).get('id') ?? (await db.aktivniSoutezId());
      setS(id ? await db.nactiSoutez(id) : null);
    })();
  }, []);
  useEffect(() => {
    if (s) document.title = `Výsledková listina: ${s.nazev}`;
  }, [s]);
  if (s === undefined) return <p style="padding:24px">Načítám…</p>;
  if (s === null) return <p style="padding:24px">Soutěž nebyla nalezena.</p>;
  return <Listina s={s} />;
}

render(<Tisk />, document.getElementById('app')!);
