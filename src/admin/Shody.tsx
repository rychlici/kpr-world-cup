import { useState } from 'preact/hooks';
import { vysledekRozstrelu } from '../core/rozstrel';
import { KRATKY_NAZEV_POLE } from '../core/konstanty';
import { najdiRozhodnuti, pojistkaShody, type OtevrenaShoda } from '../core/poradi';
import * as P from '../core/prikazy';
import type { Pole, Soutez } from '../core/types';
import { POLE } from '../core/types';
import { obchod } from '../data/obchod';
import { potvrd } from '../ui/spolecne';
import { akce } from './akce';
import { KartaRozjizdky } from './Rozjizdka';
import { oznaceniId } from '../core/jmena';

const DUVOD: Record<string, string> = {
  postup: 'Shoda ovlivní postup nebo rozdělení do dalšího kola.',
  finale: 'Shoda ovlivní umístění ve finále.',
  liga: 'Stejný počet bodů i stejné umístění ve finále.',
  semifinale: 'Shoda ovlivní rozdělení do semifinále hadem.',
  nasazeni: 'Shoda ovlivní nasazení.',
};

export function KartaShody({ s, o, vybrany, onVyber }: {
  s: Soutez;
  o: OtevrenaShoda;
  vybrany: string | null;
  onVyber: (pokusId: string) => void;
}) {
  const [poradi, setPoradi] = useState<string[]>([]);
  const [parametr, setParametr] = useState<Pole | ''>('');
  const [poznamka, setPoznamka] = useState('');
  const hodnoty = P.hodnotyProShodu(s, o, o.jednotky);
  const sh = najdiRozhodnuti(s.shody, o.koloId, o.kontext, o.klic, o.vsechny);
  const rozstrely = sh ? s.rozjizdky.filter((r) => r.shodaId === sh.id && !sh.kroky.some((k) => k.rozjizdkaId === r.id)) : [];
  // rozstřel této části shody (stejné jednotky)
  const rozstrel = rozstrely.find((r) => !P.jeOpakovaniRozstrelu(r) && o.jednotky.every((id) => r.obsazeni.some((x) => x.jednotkaId === id)));
  // Jen opakování po neplatném pokusu v tomto rozstřelu, ne rozstřel jiné skupiny.
  const opakovani = rozstrel ? P.opakovaniRozstrelu(s, rozstrel) : [];
  const rozstrelHotov = !!rozstrel && !!sh && o.jednotky.every((id) => P.pokusVRozstrelu(s, rozstrel, sh, id)?.stav === 'zverejneno');
  const jm = (id: string) => oznaceniId(s, id);
  const lisi = (p: Pole) => new Set(o.jednotky.map((id) => hodnoty[id]?.[p] ?? null)).size > 1;
  const pocitano = o.kontext === 'liga' ? 'Body a umístění ve finále jsou stejné. Porovnávají se hodnoty z finále.' : null;
  const ro = obchod.jenCteni;
  // Stejné jednotky už rozstřel měly a skončil znovu shodou.
  const uzRozstrel = !!sh?.kroky.some((k) => k.typ === 'rozstrel' && o.jednotky.every((id) => k.skupinaPred.includes(id)));

  const klik = (id: string) => {
    if (poradi.includes(id)) setPoradi(poradi.filter((x) => x !== id));
    else setPoradi([...poradi, id]);
  };

  const uloz = async () => {
    const plne = poradi.length === o.jednotky.length - 1 ? [...poradi, o.jednotky.find((id) => !poradi.includes(id))!] : poradi;
    const ok = await potvrd({
      nadpis: 'Uložit rozhodnutí lektora?',
      text: (
        <>
          Pořadí: {plne.map(jm).join(', ')}.<br />
          Rozhodl parametr: {parametr ? KRATKY_NAZEV_POLE[parametr] : 'jiný důvod (poznámka)'}.
        </>
      ),
      ano: 'Uložit rozhodnutí',
    });
    if (ok === null) return;
    const r = await akce((x, c) => P.rozhodniShodu(x, c, o, plne, parametr || null, poznamka), { hotovo: 'Rozhodnutí je uložené.' });
    if (r.ok) setPoradi([]);
  };

  return (
    <div class="shoda" data-testid="shoda">
      <div class="shoda-hlava">SHODA, ROZHODNE LEKTOR</div>
      <div style="padding:10px">
        <p style="margin-top:0">
          {DUVOD[o.kontext]} Celkové skóre je stejné. {pocitano}
        </p>
        <table class="tab">
          <thead>
            <tr>
              <th>Jednotka</th>
              <th class="cislo">Celkem</th>
              {POLE.map((p) => (
                <th key={p} class="cislo">
                  {KRATKY_NAZEV_POLE[p]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {o.jednotky.map((id) => (
              <tr key={id}>
                <td>
                  <b>{jm(id)}</b>
                </td>
                <td class="cislo">{hodnoty[id]?.celkem ?? ''}</td>
                {POLE.map((p) => (
                  <td key={p} class={`cislo ${lisi(p) ? 'lisi' : ''}`}>
                    {hodnoty[id]?.[p] ?? 'nezadáno'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <p class="pozn">Pořadí porovnání: hloubka, uvolnění, frekvence, poloha rukou. Zvýrazněné hodnoty se liší. Aplikace sama nerozhoduje.</p>

        {!rozstrel && <PojistkaPanel s={s} o={o} ro={ro} onNavrh={(ids, text) => {
          setPoradi(ids);
          setParametr('');
          setPoznamka(text);
        }} />}
        {!rozstrel && (
          <div class="sloupec">
            <b>Klikněte na jednotky od nejlepší:</b>
            <div class="shoda-poradi">
              {o.jednotky.map((id) => (
                <button key={id} class={`tl male ${poradi.includes(id) ? 'vybrano' : ''}`} disabled={ro} onClick={() => klik(id)}>
                  {poradi.includes(id) ? `${poradi.indexOf(id) + 1}. ` : ''}
                  {jm(id)}
                </button>
              ))}
            </div>
            <div class="mrizka2">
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
              <label class="pole">
                Poznámka
                <input type="text" value={poznamka} onInput={(e) => setPoznamka((e.target as HTMLInputElement).value)} />
              </label>
            </div>
            <div class="radek">
              <button
                class="tl hlavni"
                disabled={ro || poradi.length < o.jednotky.length - 1 || (!parametr && !poznamka.trim())}
                onClick={uloz}
                data-testid="ulozit-rozhodnuti"
              >
                Uložit rozhodnutí
              </button>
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
              <KartaRozjizdky key={r.id} s={s} r={r} vybrany={vybrany} onVyber={onVyber} blokovatVyvolani={false} />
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
                    text: 'Například když ho týmy odmítnou nebo není čas. Rozstřel se zruší, případně zapsané výsledky rozstřelu se uloží jen do historie. Shoda zůstane otevřená a rozhodnete ji pojistkou nebo rozhodnutím lektora.',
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

/** Pojistka při shodě: celkové % z kvalifikace, pak správná hloubka z kvalifikace. Jen návrh, potvrzuje lektor. */
function PojistkaPanel({ s, o, ro, onNavrh }: { s: Soutez; o: OtevrenaShoda; ro: boolean; onNavrh: (ids: string[], text: string) => void }) {
  const p = pojistkaShody(s, o.jednotky);
  const jm = (id: string) => oznaceniId(s, id);
  const hodnota = (v: number | null) => (v === null ? 'nezadáno' : `${v} %`);
  const text = `Pojistka podle kvalifikace: ${p.radky
    .slice()
    .sort((a, b) => p.skupiny.flat().indexOf(a.jednotkaId) - p.skupiny.flat().indexOf(b.jednotkaId))
    .map((r) => `${jm(r.jednotkaId)} ${hodnota(r.kval)}${r.hloubka !== null ? `, hloubka ${r.hloubka} %` : ''}`)
    .join('; ')}`;
  return (
    <div class="karta" style="margin:8px 0" data-testid="pojistka">
      <b>Pojistka, když se rozstřel nejede</b>
      <p class="pozn" style="margin:4px 0">Pořadí pravidla: 1. celkové % z kvalifikace, 2. správná hloubka z kvalifikace. Chybějící hodnota se nepočítá jako nula.</p>
      <table class="tab">
        <thead>
          <tr>
            <th>Jednotka</th>
            <th class="cislo">Kvalifikace celkem</th>
            <th class="cislo">Kvalifikace hloubka</th>
          </tr>
        </thead>
        <tbody>
          {p.radky.map((r) => (
            <tr key={r.jednotkaId}>
              <td>{jm(r.jednotkaId)}</td>
              <td class="cislo">{hodnota(r.kval)}</td>
              <td class="cislo">{hodnota(r.hloubka)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p class="pozn" style="margin:4px 0" data-testid="pojistka-popis">{p.popis}</p>
      <button class="tl male tmave" disabled={ro || !p.rozhodla} onClick={() => onNavrh(p.skupiny.flat(), text)} data-testid="pojistka-navrh">
        Seřadit podle pojistky
      </button>
      {p.rozhodla && <span class="pozn"> Pak zkontrolujte a uložte rozhodnutí.</span>}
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
