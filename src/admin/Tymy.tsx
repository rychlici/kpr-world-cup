import { useState } from 'preact/hooks';
import { aktivniKola, konecnePoradi, vysledekVKole } from '../core/poradi';
import * as P from '../core/prikazy';
import type { Soutez } from '../core/types';
import { Ikona } from '../ui/spolecne';
import { akce } from './akce';
import { useObchod } from './useObchod';
import { UcastniciSekce } from './Ucastnici';
import { useUcastnici } from '../data/ucastnici';
import { seradJmena } from '../core/ucastnici';

export function stavJednotky(s: Soutez, id: string): string {
  if (s.ukonceno) {
    const r = konecnePoradi(s).find((x) => x.jednotkaId === id);
    return r ? `${r.misto}. místo` : '';
  }
  const kola = aktivniKola(s).filter((k) => k.stav !== 'planovano');
  if (kola.length === 0) return 'čeká na start';
  const posledniS = [...kola].reverse().find((k) => k.jednotky.includes(id));
  const posledni = kola[kola.length - 1];
  if (!posledniS) return 'čeká';
  if (posledniS.id !== posledni.id) return `vypadl v kole ${posledniS.nazev}`;
  const v = vysledekVKole(s, posledniS.id, id);
  const vysledek = v ? [v.umisteni ? `${v.umisteni}. místo` : '', v.hodnoty.celkem !== null ? `${v.hodnoty.celkem} %` : ''].filter(Boolean).join(', ') : '';
  return v ? `${posledniS.nazev}: ${vysledek}` : `${posledniS.nazev}: čeká na výsledek`;
}

export function TymySekce() {
  const o = useObchod();
  const s = o.soutez!;
  const [hledat, setHledat] = useState('');
  const h = hledat.trim().toLowerCase();
  const seznam = s.jednotky.filter((j) => !h || String(j.cislo) === h || j.nazev.toLowerCase().includes(h));
  const tymy = s.rezim === 'tymy';
  const { seznam: ucast } = useUcastnici(s.id);
  const clenove = (cislo: number) => seradJmena((ucast?.ucastnici ?? []).filter((u) => u.pritomen && u.tym === cislo)).map((u) => u.jmeno);

  return (
    <>
    {tymy && <UcastniciSekce />}
    <div class="karta">
      <div class="radek mezera">
        <h2>{tymy ? 'Týmy' : 'Soutěžící'}</h2>
        <span class="pozn">{tymy ? 'V soutěži se ukládá jen název týmu a počet členů.' : 'Bez jmen, stačí číslo nebo přezdívka.'}</span>
      </div>
      <label class="radek" style="margin:8px 0">
        <Ikona nazev="hledat" />
        <input type="search" placeholder="Hledat podle čísla nebo názvu" value={hledat} onInput={(e) => setHledat((e.target as HTMLInputElement).value)} style="flex:1" data-testid="hledat-tym" />
      </label>
      {s.jednotky.length === 0 && <div class="zprava info">Týmy vzniknou po sestavení plánu.</div>}
      <table class="tab">
        <thead>
          <tr>
            <th class="cislo">Číslo</th>
            <th>Název</th>
            {tymy && <th class="cislo">Členů</th>}
            <th>Stav v soutěži</th>
          </tr>
        </thead>
        <tbody>
          {seznam.map((j) => (
            <tr key={j.id}>
              <td class="cislo">
                <b>{j.cislo}</b>
              </td>
              <td>
                {/* Bez řízené hodnoty: překreslení sekce (třeba po načtení jmen) nesmí smazat rozepsaný text. */}
                <input
                  key={`n:${j.id}:${j.nazev}`}
                  type="text"
                  defaultValue={j.nazev}
                  maxLength={40}
                  disabled={o.jenCteni}
                  style="width:100%;min-height:36px;padding:4px 8px"
                  data-testid={`nazev-tymu-${j.cislo}`}
                  onChange={(e) => akce((x, c) => P.upravJednotku(x, c, j.id, { nazev: (e.target as HTMLInputElement).value }))}
                />
                {tymy && clenove(j.cislo).length > 0 && <div class="pozn" data-testid={`clenove-${j.cislo}`}>{clenove(j.cislo).join(', ')}</div>}
              </td>
              {tymy && (
                <td class="cislo">
                  <input
                    type="number"
                    min={1}
                    max={6}
                    key={`c:${j.id}:${j.clenu}`}
                    defaultValue={String(j.clenu)}
                    disabled={o.jenCteni}
                    style="width:64px;min-height:36px;padding:4px 6px"
                    onChange={(e) => akce((x, c) => P.upravJednotku(x, c, j.id, { clenu: Math.round(Number((e.target as HTMLInputElement).value)) }))}
                  />
                </td>
              )}
              <td>{stavJednotky(s, j.id)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
  );
}
