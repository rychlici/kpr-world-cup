import { useState } from 'preact/hooks';
import { KRATKY_NAZEV_POLE } from '../core/konstanty';
import { najdiRozhodnuti, type OtevrenaShoda } from '../core/poradi';
import * as P from '../core/prikazy';
import type { Pole, Soutez } from '../core/types';
import { POLE } from '../core/types';
import { obchod } from '../data/obchod';
import { potvrd } from '../ui/spolecne';
import { akce } from './akce';
import { KartaRozjizdky } from './Rozjizdka';

const DUVOD: Record<string, string> = {
  postup: 'Shoda ovlivní postup nebo rozdělení do dalšího kola.',
  finale: 'Shoda ovlivní umístění ve finále.',
  liga: 'Stejný počet bodů i stejné umístění ve finále.',
  semifinale: 'Shoda ovlivní rozdělení do semifinále hadem.',
  nasazeni: 'Shoda ovlivní nasazení.',
};

export function KartaShody({ s, o, ted, vybrany, onVyber }: {
  s: Soutez;
  o: OtevrenaShoda;
  ted: number;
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
  const rozstrel = rozstrely.find((r) => o.jednotky.every((id) => r.obsazeni.some((x) => x.jednotkaId === id)));
  const opakovani = rozstrely.filter((r) => r !== rozstrel);
  const rozstrelHotov =
    !!rozstrel &&
    o.jednotky.every((id) =>
      s.pokusy.some((p) => p.jednotkaId === id && p.stav === 'zverejneno' && (p.rozjizdkaId === rozstrel.id || opakovani.some((r) => r.id === p.rozjizdkaId))),
    );
  const jm = (id: string) => {
    const j = s.jednotky.find((x) => x.id === id);
    return j ? `${j.cislo}. ${j.nazev}` : id;
  };
  const lisi = (p: Pole) => new Set(o.jednotky.map((id) => hodnoty[id]?.[p] ?? null)).size > 1;
  const pocitano = o.kontext === 'liga' ? 'Body a umístění ve finále jsou stejné. Porovnávají se hodnoty z finále.' : null;
  const ro = obchod.jenCteni;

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
    const r = await akce((x, c) => P.rozhodniShodu(x, c, o, plne, parametr || null, poznamka), { zaloha: true, hotovo: 'Rozhodnutí je uložené.' });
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
                Lektor nemůže rozhodnout: rozstřel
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
              <KartaRozjizdky key={r.id} s={s} r={r} ted={ted} vybrany={vybrany} onVyber={onVyber} blokovatStart={false} />
            ))}
            <button
              class="tl hlavni"
              disabled={ro || !rozstrelHotov}
              onClick={() => akce((x, c) => P.potvrdRozstrel(x, c, rozstrel.id), { zaloha: true, hotovo: 'Výsledek rozstřelu je zapsaný.' })}
              data-testid="potvrdit-rozstrel"
            >
              Potvrdit výsledek rozstřelu
            </button>
            {!rozstrelHotov && <p class="pozn">Nejdřív zapište a zveřejněte výsledky rozstřelu.</p>}
          </>
        )}
      </div>
    </div>
  );
}
