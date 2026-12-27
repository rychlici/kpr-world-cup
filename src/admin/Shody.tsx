import { useState } from 'preact/hooks';
import { vysledekRozstrelu } from '../core/rozstrel';
import { KRATKY_NAZEV_POLE } from '../core/konstanty';
import { kvalVysledek, najdiRozhodnuti, napovedaRozdeleni, napovedaVykonu, udajeNapovedy, type OtevrenaShoda } from '../core/poradi';
import * as P from '../core/prikazy';
import type { Pole, Soutez } from '../core/types';
import { POLE } from '../core/types';
import { obchod } from '../data/obchod';
import { potvrd } from '../ui/spolecne';
import { akce, oznam } from './akce';
import { KartaRozjizdky, naCislo } from './Rozjizdka';
import { oznaceniId } from '../core/jmena';

const DUVOD: Record<string, string> = {
  postup: 'Shoda ovlivní postup nebo rozdělení do dalšího kola.',
  finale: 'Shoda ovlivní umístění ve finále.',
  liga: 'Stejný počet bodů i stejné umístění ve finále.',
  semifinale: 'Shoda ovlivní rozdělení do semifinále hadem.',
  nasazeni: 'Shoda ovlivní rozdělení do rozstřelů.',
};

const NAZEV_CHYBEJICIHO: Record<Pole, string> = { hloubka: 'hloubka', uvolneni: 'uvolnění', frekvence: 'frekvence', poloha: 'poloha rukou' };

export function KartaShody({ s, o }: { s: Soutez; o: OtevrenaShoda }) {
  const [poradi, setPoradi] = useState<string[]>([]);
  const [parametr, setParametr] = useState<Pole | ''>('');
  const [poznamka, setPoznamka] = useState('');
  const [doplneno, setDoplneno] = useState<Record<string, string>>({});
  // Rozdělení do skupin smí určit i dřívější výsledky. Postup a umístění jen výkon z téhle rozjížďky.
  const rozdeleni = o.kontext === 'nasazeni' || o.kontext === 'semifinale';
  const jm = (id: string) => oznaceniId(s, id);
  const ro = obchod.jenCteni;
  const pokusy = P.pokusyProShodu(s, o, o.jednotky);
  const hodnoty = P.hodnotyProShodu(s, o, o.jednotky);
  const sh = najdiRozhodnuti(s.shody, o.koloId, o.kontext, o.klic, o.vsechny);
  const rozstrely = sh ? s.rozjizdky.filter((r) => r.shodaId === sh.id && !sh.kroky.some((k) => k.rozjizdkaId === r.id)) : [];
  // rozstřel této části shody (stejné jednotky)
  const rozstrel = rozstrely.find((r) => !P.jeOpakovaniRozstrelu(r) && o.jednotky.every((id) => r.obsazeni.some((x) => x.jednotkaId === id)));
  // Jen opakování po neplatném pokusu v tomto rozstřelu, ne rozstřel jiné skupiny.
  const opakovani = rozstrel ? P.opakovaniRozstrelu(s, rozstrel) : [];
  const rozstrelHotov = !!rozstrel && !!sh && o.jednotky.every((id) => P.pokusVRozstrelu(s, rozstrel, sh, id)?.stav === 'zverejneno');
  // Stejné jednotky už rozstřel měly a skončil znovu shodou.
  const uzRozstrel = !!sh?.kroky.some((k) => k.typ === 'rozstrel' && o.jednotky.every((id) => k.skupinaPred.includes(id)));

  const vykon = napovedaVykonu(hodnoty, o.jednotky);
  const navrh = rozdeleni ? napovedaRozdeleni(s, o.jednotky) : vykon;
  const udaje = rozdeleni ? udajeNapovedy(s, o.jednotky) : [];
  const poradiText = (ids: string[]) => ids.map((id, i) => `${i + 1}. ${jm(id)}`).join(', ');

  // Chybějící hodnoty jdou doplnit přímo tady, do stejného pokusu.
  const pokusKDoplneni = (id: string) => (rozdeleni ? kvalVysledek(s, id) : pokusy[id]);
  const uloz = async () => {
    const zmeny = Object.entries(doplneno).filter(([, v]) => v.trim() !== '');
    for (const [klic, v] of zmeny) {
      const n = naCislo(v);
      if (n === null || Number.isNaN(n) || n > 100) {
        oznam('Doplněná hodnota musí být celé číslo 0 až 100.', 'chyba');
        return;
      }
      const [id, pole] = klic.split('|') as [string, Pole];
      const pokusId = pokusKDoplneni(id)?.id;
      if (!pokusId) continue;
      const r = await akce((x, c) => {
        const p = x.pokusy.find((y) => y.id === pokusId)!;
        return P.opravVysledek(x, c, pokusId, { ...p.hodnoty, [pole]: n });
      });
      if (!r.ok) return;
    }
    setDoplneno({});
  };
  const bunka = (id: string, pole: Pole, v: number | null | undefined) =>
    v !== null && v !== undefined ? (
      v
    ) : rozstrel || !pokusKDoplneni(id) ? (
      'nezadáno'
    ) : (
      <input
        type="text"
        inputMode="numeric"
        maxLength={3}
        class="zapis-pole male"
        disabled={ro}
        placeholder="doplnit"
        value={doplneno[`${id}|${pole}`] ?? ''}
        onInput={(e) => setDoplneno({ ...doplneno, [`${id}|${pole}`]: (e.target as HTMLInputElement).value })}
        onKeyDown={(e) => {
          if (e.key === 'Enter') void uloz();
        }}
        aria-label={`${KRATKY_NAZEV_POLE[pole]}, ${jm(id)}`}
        data-testid={`doplnit-${pole}-${s.jednotky.find((j) => j.id === id)?.cislo}`}
      />
    );
  const lisi = (p: Pole) => new Set(o.jednotky.map((id) => hodnoty[id]?.[p] ?? null)).size > 1;

  const klik = (id: string) => setPoradi(poradi.includes(id) ? poradi.filter((x) => x !== id) : [...poradi, id]);

  const rozhodni = async (ids: string[], par: Pole | null, pozn: string) => {
    const r = await akce((x, c) => P.rozhodniShodu(x, c, o, ids, par, pozn), { hotovo: `Rozhodnuto: ${poradiText(ids)}.` });
    if (r.ok) setPoradi([]);
  };

  const ulozPoradi = async () => {
    const plne = poradi.length === o.jednotky.length - 1 ? [...poradi, o.jednotky.find((id) => !poradi.includes(id))!] : poradi;
    const pozn = poznamka.trim() || (rozdeleni ? 'Rozhodnutí lektora' : '');
    const ok = await potvrd({
      nadpis: 'Uložit rozhodnutí lektora?',
      text: (
        <>
          Pořadí: {plne.map(jm).join(', ')}.<br />
          Důvod: {parametr ? KRATKY_NAZEV_POLE[parametr] : pozn}.
        </>
      ),
      ano: 'Uložit rozhodnutí',
    });
    if (ok !== null) await rozhodni(plne, parametr || null, pozn);
  };

  const vysvetleni = navrh.rozhodla
    ? null
    : rozdeleni
      ? 'Podle kvalifikace jsou týmy stejné, nebo údaj chybí. Doplňte ho, seřaďte týmy sami, nebo losujte.'
      : vykon.chybi
        ? `Chybí ${NAZEV_CHYBEJICIHO[vykon.chybi]}. Doplňte hodnoty z QCPR a aplikace navrhne pořadí. Chybějící se nebere jako nula.`
        : 'Všechny čtyři parametry jsou stejné. Rozhodne rozstřel.';

  return (
    <div class="shoda" data-testid="shoda" data-kontext={o.kontext}>
      <div class="shoda-hlava">{rozdeleni ? 'ROZDĚLENÍ DO SKUPIN, ROZHODNE LEKTOR' : 'SHODA, ROZHODNE LEKTOR'}</div>
      <div style="padding:10px">
        <p style="margin-top:0">
          {DUVOD[o.kontext]} {o.kontext === 'liga' ? 'Porovnávají se hodnoty z finále.' : rozdeleni ? 'O postupu se tu nerozhoduje, všechny tyto týmy už postoupily.' : 'Celkové skóre je stejné.'}
        </p>
        <table class="tab">
          <thead>
            {rozdeleni ? (
              <tr>
                <th>Jednotka</th>
                <th class="cislo">Kvalifikace %</th>
                <th class="cislo">Kvalifikace hloubka</th>
                <th class="cislo">Místo v kvalifikační rozjížďce</th>
              </tr>
            ) : (
              <tr>
                <th>Jednotka</th>
                <th class="cislo">Celkem</th>
                {POLE.map((p) => (
                  <th key={p} class="cislo">
                    {KRATKY_NAZEV_POLE[p]}
                  </th>
                ))}
              </tr>
            )}
          </thead>
          <tbody>
            {rozdeleni
              ? udaje.map((u) => (
                  <tr key={u.jednotkaId}>
                    <td>
                      <b>{jm(u.jednotkaId)}</b>
                    </td>
                    <td class="cislo">{u.kval ?? 'nezadáno'}</td>
                    <td class="cislo">{bunka(u.jednotkaId, 'hloubka', u.hloubka)}</td>
                    <td class="cislo">{u.mistoKval ? `${u.mistoKval}.` : ''}</td>
                  </tr>
                ))
              : o.jednotky.map((id) => (
                  <tr key={id}>
                    <td>
                      <b>{jm(id)}</b>
                    </td>
                    <td class="cislo">{hodnoty[id]?.celkem ?? ''}</td>
                    {POLE.map((p) => (
                      <td key={p} class={`cislo ${lisi(p) ? 'lisi' : ''}`}>
                        {bunka(id, p, hodnoty[id]?.[p])}
                      </td>
                    ))}
                  </tr>
                ))}
          </tbody>
        </table>
        {Object.values(doplneno).some((v) => v.trim()) && (
          <button class="tl male tmave" style="margin-top:8px" disabled={ro} onClick={uloz} data-testid="ulozit-doplneni">
            Uložit doplněné hodnoty
          </button>
        )}

        {!rozstrel && (
          <div class={`zprava ${navrh.rozhodla ? 'ok' : 'info'} radek mezera`} style="margin-top:10px" data-testid="napoveda">
            <span>
              {navrh.rozhodla ? (
                <>
                  <b>Návrh: {poradiText(navrh.skupiny.flat())}.</b> Důvod: {navrh.duvody.join('; ')}.
                </>
              ) : (
                vysvetleni
              )}
            </span>
            {navrh.rozhodla && (
              <button class="tl hlavni" disabled={ro} onClick={() => rozhodni(navrh.skupiny.flat(), rozdeleni ? null : vykon.parametr, `Potvrzený návrh: ${navrh.duvody.join('; ')}`)} data-testid="potvrdit-navrh">
                Potvrdit návrh
              </button>
            )}
          </div>
        )}
        {!rozstrel && (
          <div class="sloupec">
            <b>Nebo klikněte na týmy od nejlepšího:</b>
            <div class="shoda-poradi">
              {o.jednotky.map((id) => (
                <button key={id} class={`tl male ${poradi.includes(id) ? 'vybrano' : ''}`} disabled={ro} onClick={() => klik(id)}>
                  {poradi.includes(id) ? `${poradi.indexOf(id) + 1}. ` : ''}
                  {jm(id)}
                </button>
              ))}
            </div>
            <div class="mrizka2">
              {!rozdeleni && (
                <label class="pole">
                  Rozhodující parametr
                  <select value={parametr} onChange={(e) => setParametr((e.target as HTMLSelectElement).value as Pole | '')}>
                    <option value="">Vyberte</option>
                    {POLE.map((p) => (
                      <option key={p} value={p}>
                        {KRATKY_NAZEV_POLE[p]}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label class="pole">
                Poznámka{rozdeleni ? ' (nepovinná)' : ''}
                <input type="text" value={poznamka} onInput={(e) => setPoznamka((e.target as HTMLInputElement).value)} />
              </label>
            </div>
            <div class="radek">
              <button
                class="tl tmave"
                disabled={ro || poradi.length < o.jednotky.length - 1 || (!rozdeleni && !parametr && !poznamka.trim())}
                onClick={ulozPoradi}
                data-testid="ulozit-rozhodnuti"
              >
                Uložit rozhodnutí
              </button>
              {rozdeleni && (
                <button
                  class="tl"
                  disabled={ro}
                  data-testid="losovat-shodu"
                  onClick={async () => {
                    const ok = await potvrd({ nadpis: 'Losovat pořadí?', text: `Aplikace náhodně seřadí: ${o.jednotky.map(jm).join(', ')}. Výsledek platí hned a zapíše se do historie.`, ano: 'Losovat' });
                    if (ok !== null) await akce((x, c) => P.rozlosujShodu(x, c, o), { hotovo: 'Vylosováno, pořadí je v historii.' });
                  }}
                >
                  Losovat
                </button>
              )}
              <button
                class="tl"
                disabled={ro || o.jednotky.length > 6}
                onClick={async () => {
                  const ok = await potvrd({
                    nadpis: 'Založit rozstřel?',
                    text: 'Rozstřel 1 minuta, za každý tým soutěží jeden člověk bez střídání. V QCPR nastavte CPR Game, 1 minuta.',
                    ano: 'Založit rozstřel',
                  });
                  if (ok !== null) await akce((x, c) => P.zalozRozstrelZeShody(x, c, o), { hotovo: 'Rozstřel je založený.' });
                }}
                data-testid="zalozit-rozstrel"
              >
                {uzRozstrel ? 'Lektor nemůže rozhodnout: další rozstřel' : 'Lektor nemůže rozhodnout: rozstřel'}
              </button>
            </div>
          </div>
        )}
        {rozstrel && (
          <>
            <div class="qcpr" style="margin-top:8px">
              <span class="co">V QCPR nastavte: CPR Game</span>
              <span class="delka">1 MINUTA</span>
            </div>
            {[rozstrel, ...opakovani].map((r) => (
              <KartaRozjizdky key={r.id} s={s} r={r} otevrena onPrepnout={null} blokovatVyvolani={false} />
            ))}
            <button
              class="tl hlavni"
              disabled={ro || !rozstrelHotov}
              onClick={() => akce((x, c) => P.potvrdRozstrel(x, c, rozstrel.id), { hotovo: 'Výsledek rozstřelu je zapsaný.' })}
              data-testid="potvrdit-rozstrel"
            >
              Potvrdit výsledek rozstřelu
            </button>
            {!rozstrelHotov && <p class="pozn">Nejdřív zapište a zveřejněte výsledky rozstřelu.</p>}
            <div class="radek" style="margin-top:8px">
              <button
                class="tl male nebezpeci"
                disabled={ro}
                data-testid="zrusit-rozstrel"
                onClick={async () => {
                  const ok = await potvrd({
                    nadpis: 'Zrušit rozstřel ze shody?',
                    text: 'Například když ho týmy odmítnou nebo není čas. Rozstřel se zruší, případně zapsané výsledky rozstřelu se uloží jen do historie. Shoda zůstane otevřená a rozhodnete ji sami.',
                    ano: 'Zrušit rozstřel',
                    nebezpeci: true,
                  });
                  if (ok !== null) await akce((x, c) => P.zrusRozstrelZeShody(x, c, rozstrel.id), { hotovo: 'Rozstřel je zrušený. Rozhodněte shodu.' });
                }}
              >
                Zrušit rozstřel (odmítli ho nebo není čas)
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const KLIC_SKRYTO = 'kpr-skryty-rozstrel';

/** Zpráva v administraci po potvrzení rozstřelu ze shody: pořadí a co rozhodl. */
export function VysledekRozstreluKarta({ s }: { s: Soutez }) {
  const v0 = s.obrazovka.vysledekShody;
  const [skryto, setSkryto] = useState(() => sessionStorage.getItem(KLIC_SKRYTO));
  if (!v0) return null;
  const klic = `${v0.shodaId}:${v0.krok}:${v0.kdy}`;
  // Po uzavření dalšího kola už zpráva nepatří k aktuálnímu dění.
  if (skryto === klic || s.kola.some((k) => k.uzavreno && k.uzavreno.kdy > v0.kdy)) return null;
  const v = vysledekRozstrelu(s, v0.shodaId, v0.krok);
  if (!v) return null;
  const jm = (id: string) => oznaceniId(s, id);
  const dale = v.radky.filter((r) => r.dale);
  return (
    <div class={`zprava ${v.znovuShoda ? 'varovani' : 'ok'}`} data-testid="vysledek-rozstrelu">
      <div class="radek mezera">
        <b>{v.znovuShoda ? 'Rozstřel ze shody skončil znovu shodou' : 'Rozstřel ze shody rozhodl'}</b>
        <button
          class="tl male"
          onClick={() => {
            sessionStorage.setItem(KLIC_SKRYTO, klic);
            setSkryto(klic);
          }}
        >
          Skrýt
        </button>
      </div>
      <div>
        {v.radky.map((r) => `${r.misto}. ${jm(r.id)}${r.celkem !== null ? ` (${r.celkem} %)` : ''}`).join(', ')}.
      </div>
      {dale.length > 0 && <div>{dale.map((r) => `${jm(r.id)}: ${r.dale}`).join(', ')}.</div>}
      {v.znovuShoda && <div>Rozhodněte podle parametrů z rozstřelu, jinak další rozstřel.</div>}
    </div>
  );
}
