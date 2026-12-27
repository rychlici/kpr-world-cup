import { aktivniKola, konecnePoradi, poradiKola, tabulkaLigy } from '../core/poradi';
import { popisPrumeru, POZNAMKA_PRUMERU, prumerTymu } from '../core/prumer';
import type { Kolo, Soutez } from '../core/types';
import { hranicePostupu } from '../core/zobrazeni';
import { useObchod } from './useObchod';
import { oznaceniId } from '../core/jmena';

const jm = (s: Soutez, id: string) => oznaceniId(s, id);

function TabulkaKola({ s, k }: { s: Soutez; k: Kolo }) {
  const pk = poradiKola(s, k);
  const hranice = hranicePostupu(s, k);
  return (
    <div class="karta">
      <div class="radek mezera">
        <h3>{k.nazev}</h3>
        <span class={`stav ${k.stav === 'uzavreno' ? 'DOKONCENO' : 'PROBIHA'}`}>{k.stav === 'uzavreno' ? 'uzavřeno' : 'průběžně'}</span>
      </div>
      {k.druh === 'kval2' && <p class="pozn">Počítá se lepší z obou kvalifikačních pokusů.</p>}
      {pk.skupiny.map((g, gi) => (
        <div key={gi}>
          {pk.skupiny.length > 1 && <h4 style="margin:8px 0 4px">{g.nazev}</h4>}
          <table class="tab">
            <thead>
              <tr>
                <th class="cislo">Místo</th>
                <th>Jednotka</th>
                <th class="cislo">Skóre</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {[...g.radky]
                .sort((a, b) => a.pozice - b.pozice)
                .map((r) => {
                  const otevrena = g.shody.find((x) => x.jednotky.includes(r.jednotkaId));
                  return (
                    <tr key={r.jednotkaId} class={hranice !== null && r.pozice === hranice - 1 ? 'hranice' : ''}>
                      <td class="cislo">{r.misto}.</td>
                      <td>{jm(s, r.jednotkaId)}</td>
                      <td class="cislo">{r.nenastoupil ? 'NENASTOUPIL' : r.skore === null ? '' : `${r.skore} %`}</td>
                      <td>
                        {otevrena?.relevantni && <span class="stitek limetka">SHODA, ROZHODNE LEKTOR</span>}
                        {otevrena && !otevrena.relevantni && <span class="pozn">sdílené místo</span>}
                      </td>
                    </tr>
                  );
                })}
              {g.bezVysledku.map((id) => (
                <tr key={id}>
                  <td />
                  <td>{jm(s, id)}</td>
                  <td class="cislo pozn">čeká</td>
                  <td />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      {hranice !== null && <p class="pozn">Silná čára: hranice postupu.</p>}
    </div>
  );
}

export function PoradiSekce() {
  const o = useObchod();
  const s = o.soutez!;
  if (!s.plan?.potvrzeno) return <div class="karta">Pořadí bude po potvrzení plánu.</div>;
  const kola = aktivniKola(s).filter((k) => k.stav !== 'planovano');
  const liga = s.plan.format === 'liga';
  const kon = konecnePoradi(s);
  const t = liga ? tabulkaLigy(s) : null;

  return (
    <>
      <div class="karta">
        <h2>{s.ukonceno ? 'Konečné pořadí' : 'Průběžné celkové pořadí'}</h2>
        <table class="tab" data-testid="konecne-poradi">
          <thead>
            <tr>
              <th class="cislo">Místo</th>
              <th>Jednotka</th>
              {liga ? (
                <>
                  {aktivniKola(s).map((k) => (
                    <th key={k.id} class="cislo">
                      {k.nazev.replace(/: .*/, '')}
                    </th>
                  ))}
                  <th class="cislo">Body</th>
                </>
              ) : (
                <>
                  <th>Fáze</th>
                  <th class="cislo">Skóre</th>
                </>
              )}
              <th class="cislo">Průměr všech pokusů</th>
            </tr>
          </thead>
          <tbody>
            {liga && t
              ? t.radky.map((r) => (
                  <tr key={r.jednotkaId}>
                    <td class="cislo">{r.misto}.</td>
                    <td>{jm(s, r.jednotkaId)}</td>
                    {aktivniKola(s).map((k) => (
                      <td key={k.id} class="cislo">
                        {r.bodyKola[k.id] ?? ''}
                      </td>
                    ))}
                    <td class="cislo">
                      <b>{r.body}</b>
                    </td>
                    <td class="cislo">{popisPrumeru(prumerTymu(s, r.jednotkaId))}</td>
                  </tr>
                ))
              : kon.map((r) => (
                  <tr key={r.jednotkaId}>
                    <td class="cislo">{r.misto}.</td>
                    <td>{jm(s, r.jednotkaId)}</td>
                    <td>{r.faze}</td>
                    <td class="cislo">{r.skore === null ? '' : `${r.skore} %`}</td>
                    <td class="cislo">{popisPrumeru(prumerTymu(s, r.jednotkaId))}</td>
                  </tr>
                ))}
          </tbody>
        </table>
        <p class="pozn">{POZNAMKA_PRUMERU}</p>
        {liga && <p class="pozn">Body za umístění v kole: první {s.jednotky.length} bodů, poslední 1 bod. Při rovnosti bodů rozhoduje lepší umístění ve finále.</p>}
        {!liga && <p class="pozn">Pod finále: podle toho, kam jednotka došla, uvnitř fáze podle místa v rozjížďce a pak podle procent z té fáze. Stejné místo i procenta znamenají sdílené místo.</p>}
      </div>
      {[...kola].reverse().map((k) => (
        <TabulkaKola key={k.id} s={s} k={k} />
      ))}
      {s.losy.length > 0 && (
        <div class="karta">
          <h3>Los semifinále</h3>
          {s.losy.map((l) => (
            <div key={l.koloId}>
              <p class="pozn">
                {l.zpusob === 'los' ? 'Náhodný los' : 'Hadem podle pořadí'}, {l.uzamceno ? `uzamčeno ${new Date(l.uzamceno).toLocaleTimeString('cs-CZ')} (${l.kdo})` : 'neuzamčeno'}
              </p>
              {l.skupiny.map((g, i) => (
                <p key={i}>
                  <b>Semifinále {i + 1}:</b> {g.map((id) => jm(s, id)).join(', ')}
                </p>
              ))}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
