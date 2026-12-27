import { useEffect, useRef, useState } from 'preact/hooks';
import { rozjizdkaHotova, stavRozjizdky } from '../core/casovac';
import { figurina, KRATKY_NAZEV_POLE, NAZEV_POLE, pokynFigurin } from '../core/konstanty';
import * as P from '../core/prikazy';
import type { Hodnoty, Pokus, Pole, Rozjizdka, Soutez } from '../core/types';
import { POLE } from '../core/types';
import { obchod } from '../data/obchod';
import { Ikona, potvrd } from '../ui/spolecne';
import { akce, oznam } from './akce';
import { oznaceniId } from '../core/jmena';

const NAZEV_STAVU = { PRIPRAVENO: 'PŘIPRAVENO', PROBIHA: 'PROBÍHÁ', DOKONCENO: 'DOKONČENO' } as const;
const NAZEV_VYSLEDKU = { nezadano: 'NEZADÁNO', zadano: 'ZADÁNO', zverejneno: 'ZVEŘEJNĚNO', neplatny: 'NEPLATNÝ', nenastoupil: 'NENASTOUPIL' } as const;

type Klic = 'misto' | 'celkem' | Pole;
type Radek = Partial<Record<Klic, string>>;

const naText = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v));
const zPokusu = (p: Pokus): Radek => ({
  misto: naText(p.umisteni), celkem: naText(p.hodnoty.celkem), hloubka: naText(p.hodnoty.hloubka),
  uvolneni: naText(p.hodnoty.uvolneni), frekvence: naText(p.hodnoty.frekvence), poloha: naText(p.hodnoty.poloha),
});

/** Celé číslo z pole, prázdné pole je null, nesmysl je NaN (odmítne ho kontrola). */
export function naCislo(t: string | undefined): number | null {
  const x = (t ?? '').trim();
  if (x === '') return null;
  return /^\d{1,3}$/.test(x) ? Number(x) : NaN;
}

// Rozepsané výsledky přežijí přepnutí sekce i obnovení stránky. Do soutěže se dostanou až zveřejněním.
const klicRozepsano = (rozjId: string) => `kpr-rozepsano-${rozjId}`;
function nactiRozepsane(rozjId: string): Record<string, Radek> {
  try {
    return JSON.parse(sessionStorage.getItem(klicRozepsano(rozjId)) ?? '{}') as Record<string, Radek>;
  } catch {
    return {};
  }
}
function ulozRozepsane(rozjId: string, r: Record<string, Radek>) {
  try {
    if (Object.keys(r).length) sessionStorage.setItem(klicRozepsano(rozjId), JSON.stringify(r));
    else sessionStorage.removeItem(klicRozepsano(rozjId));
  } catch {
    // Plné nebo zakázané úložiště: rozepsané hodnoty zůstanou jen v okně.
  }
}

const prazdny = (r: Radek | undefined) => !r || Object.values(r).every((v) => !v?.trim());

/** Rozpor mezi zadaným pořadím a procenty. Jen upozornění, platí pořadí. */
function rozporPoradi(radky: { id: string; misto: number | null; celkem: number | null }[], jm: (id: string) => string): string | null {
  const r = radky.filter((x) => x.misto !== null && x.celkem !== null).sort((a, b) => a.misto! - b.misto!);
  for (let i = 1; i < r.length; i++) {
    if (r[i].misto! > r[i - 1].misto! && r[i].celkem! > r[i - 1].celkem!) {
      return `Zkontrolujte překlep: ${r[i - 1].misto}. místo ${jm(r[i - 1].id)} má ${r[i - 1].celkem} %, ale ${r[i].misto}. místo ${jm(r[i].id)} má ${r[i].celkem} %. Platí zadané pořadí.`;
    }
  }
  return null;
}

export function KartaRozjizdky({ s, r, otevrena, onPrepnout, blokovatVyvolani }: {
  s: Soutez;
  r: Rozjizdka;
  otevrena: boolean;
  onPrepnout: (() => void) | null; // null = karta je vždy otevřená (rozstřel ze shody)
  blokovatVyvolani: boolean;
}) {
  const [rozepsane, setRozepsane] = useState<Record<string, Radek>>(() => nactiRozepsane(r.id));
  const [oprava, setOprava] = useState<Record<string, Radek> | null>(null);
  const [detail, setDetail] = useState(false);
  const [iTak, setITak] = useState(false);
  const [moznosti, setMoznosti] = useState<string | null>(null);
  const [zprava, setZprava] = useState<string | null>(null);
  const [bezi, setBezi] = useState(false);
  const telo = useRef<HTMLDivElement>(null);
  const tlacitko = useRef<HTMLButtonElement>(null);

  const stav = stavRozjizdky(s, r);
  const pokusy = s.pokusy.filter((p) => p.rozjizdkaId === r.id).sort((a, b) => a.figurina - b.figurina);
  const ro = obchod.jenCteni;
  const jm = (id: string) => oznaceniId(s, id);
  const jmPokusu = (p: Pokus) => jm(p.jednotkaId);
  const pokynFig = pokynFigurin(r);
  const hra = P.zadavaPoradi(r);
  const pocetMist = hra ? P.skupinaRozjizdky(s, r).ids.length : 0;
  const zamceno = r.typ !== 'shoda' && r.vyvolano === null && stav === 'PRIPRAVENO' && !iTak;

  const otevreny = (p: Pokus) => p.stav === 'nezadano' || p.stav === 'zadano';
  const radek = (p: Pokus): Radek => (oprava && p.stav === 'zverejneno' ? oprava[p.id] ?? zPokusu(p) : otevreny(p) ? rozepsane[p.id] ?? zPokusu(p) : zPokusu(p));
  const lzePsat = (p: Pokus) => !ro && !zamceno && (oprava ? p.stav === 'zverejneno' : otevreny(p));

  const povolena = POLE.filter((p) => r.typ === 'shoda' || s.nastaveni.pole[r.rezimQcpr][p]);
  const procenta = pokusy.map((p) => radek(p).celkem?.trim()).filter(Boolean);
  const stejnaProcenta = !hra && new Set(procenta).size < procenta.length;
  const ukazDetail = detail || stejnaProcenta || pokusy.some((p) => POLE.some((k) => radek(p)[k]?.trim()));
  const klice: Klic[] = [...(hra ? (['misto'] as Klic[]) : []), 'celkem', ...(ukazDetail ? povolena : [])];

  const rozepsano = pokusy.filter((p) => otevreny(p) && !prazdny(radek(p)));
  const cekajici = pokusy.filter(otevreny);
  const zverejnene = pokusy.filter((p) => p.stav === 'zverejneno');
  const bezProcent = hra ? zverejnene.filter((p) => p.hodnoty.celkem === null) : [];
  const rozpor = hra ? rozporPoradi(pokusy.filter((p) => p.stav !== 'neplatny').map((p) => ({ id: p.jednotkaId, misto: naCislo(radek(p).misto), celkem: naCislo(radek(p).celkem) })), jm) : null;

  useEffect(() => {
    // Po otevření karty rovnou piš do prvního prázdného pole.
    if (otevrena && !zamceno) zaostri();
  }, [otevrena, zamceno, !!oprava]);

  const zaostri = () => {
    const pole = [...(telo.current?.querySelectorAll<HTMLInputElement>('input:not(:disabled)') ?? [])];
    (pole.find((x) => !x.value) ?? pole[0])?.focus({ preventScroll: true });
  };

  const zmen = (p: Pokus, k: Klic, v: string) => {
    setZprava(null);
    const novy = { ...radek(p), [k]: v };
    if (oprava) {
      setOprava({ ...oprava, [p.id]: novy });
      return;
    }
    const dalsi = { ...rozepsane, [p.id]: novy };
    if (prazdny(novy)) delete dalsi[p.id];
    setRozepsane(dalsi);
    ulozRozepsane(r.id, dalsi);
  };

  /** Převede řádky na zápis, nebo vrátí chybu. */
  const zapisZ = (vybrane: Pokus[]): P.ZapisPokusu[] | string => {
    const out: P.ZapisPokusu[] = [];
    for (const p of vybrane) {
      const x = radek(p);
      const hodnoty: Hodnoty = { celkem: null, hloubka: null, uvolneni: null, frekvence: null, poloha: null };
      for (const k of ['celkem', ...POLE] as (Pole | 'celkem')[]) {
        const v = naCislo(x[k]);
        if (Number.isNaN(v) || (v !== null && v > 100)) return `${jmPokusu(p)}, ${NAZEV_POLE[k]}: zadejte celé číslo 0 až 100.`;
        hodnoty[k] = v;
      }
      const umisteni = hra ? naCislo(x.misto) : null;
      if (hra && umisteni === null) return `${jmPokusu(p)}: zadejte pořadí z CPR Game.`;
      if (Number.isNaN(umisteni)) return `${jmPokusu(p)}: pořadí musí být 1 až ${pocetMist}.`;
      if (!hra && hodnoty.celkem === null) return `${jmPokusu(p)}: celkové skóre je povinné.`;
      out.push({ pokusId: p.id, hodnoty, umisteni });
    }
    return out;
  };

  const zverejni = async () => {
    if (bezi) return;
    const z = zapisZ(rozepsano);
    if (typeof z === 'string') return setZprava(z);
    if (z.length === 0) return setZprava(hra ? 'Nejdřív zapište pořadí.' : 'Celkové skóre je povinné.');
    setBezi(true);
    setZprava(null);
    try {
      const chybi = cekajici.filter((p) => !rozepsano.includes(p));
      if (chybi.length > 0) {
        const ok = await potvrd({
          nadpis: 'Zveřejnit jen část výsledků?',
          text: `Bez výsledku zatím zůstane: ${chybi.map((p) => `figurína ${p.figurina} ${jmPokusu(p)}`).join(', ')}. Doplnit ho půjde později.`,
          ano: 'Zveřejnit zapsané',
        });
        if (ok === null) return;
      }
      const o = await obchod.proved((x, c) => P.zverejniRozjizdku(x, c, r.id, z));
      if (!o.ok) return setZprava(o.chyba ?? 'VÝSLEDKY SE NEPODAŘILO ULOŽIT. ZKUSTE TO ZNOVU.');
      setRozepsane({});
      ulozRozepsane(r.id, {});
      oznam(`${r.nazev}: výsledky jsou na obrazovce.`, 'ok');
    } finally {
      setBezi(false);
    }
  };

  const ulozOpravu = async () => {
    if (bezi || !oprava) return;
    const zmenene = zverejnene.filter((p) => oprava[p.id] && klice.concat(povolena).some((k) => (oprava[p.id][k] ?? '').trim() !== (zPokusu(p)[k] ?? '')));
    if (zmenene.length === 0) return setOprava(null);
    const z = zapisZ(zmenene);
    if (typeof z === 'string') return setZprava(z);
    setBezi(true);
    setZprava(null);
    try {
      const popis = (misto: number | null | undefined, celkem: number | null) => [misto ? `${misto}. místo` : '', celkem !== null ? `${celkem} %` : ''].filter(Boolean).join(', ') || 'bez procent';
      const ok = await potvrd({
        nadpis: 'Opravit zveřejněné výsledky?',
        text: (
          <>
            {zmenene.map((p, i) => (
              <div key={p.id}>
                {jmPokusu(p)}: {popis(p.umisteni, p.hodnoty.celkem)} se změní na {popis(z[i].umisteni, z[i].hodnoty.celkem)}.
              </div>
            ))}
            Původní i nové hodnoty se uloží do historie.
          </>
        ),
        ano: 'Opravit',
        nebezpeci: true,
      });
      if (ok === null) return;
      const odhalenoPred = obchod.soutez?.obrazovka.odhaleno ?? 0;
      const ukoncenoPred = !!obchod.soutez?.ukonceno;
      const o = await obchod.proved((x, c) => P.opravRozjizdku(x, c, r.id, z));
      if (!o.ok) return setZprava(o.chyba ?? 'VÝSLEDKY SE NEPODAŘILO ULOŽIT. ZKUSTE TO ZNOVU.');
      setOprava(null);
      if (ukoncenoPred && !obchod.soutez?.ukonceno) {
        oznam('Oprava znovu otevřela kolo, soutěž už není ukončená. Rozhodněte shodu a kolo znovu uzavřete, pak vyhlaste znovu.', 'varovani');
      } else if (odhalenoPred > 0 && obchod.soutez?.ukonceno && obchod.soutez.obrazovka.odhaleno === 0) {
        oznam('Oprava změnila prvních 6 míst. Vyhlášení začne znovu od začátku.', 'varovani');
      } else oznam('Oprava je na obrazovce.', 'ok');
    } finally {
      setBezi(false);
    }
  };

  const zahodRozepsane = (p: Pokus) => {
    const dalsi = { ...rozepsane };
    delete dalsi[p.id];
    setRozepsane(dalsi);
    ulozRozepsane(r.id, dalsi);
    setMoznosti(null);
  };

  const neplatnyPokus = async (p: Pokus) => {
    const pozn = await potvrd({
      nadpis: 'Označit pokus jako NEPLATNÝ?',
      text: `${jmPokusu(p)} půjde znovu v nejbližší rozjížďce tohoto kola. Použijte jen při technické chybě figuríny nebo QCPR. Když tým nesoutěží (odstoupil, nedostavil se), použijte NENASTOUPIL.`,
      ano: 'Pokus je neplatný',
      nebezpeci: true,
      vstup: { popis: 'Co se stalo (zapíše se do historie)', povinny: true },
    });
    if (pozn === null) return;
    if ((await akce((x, c) => P.oznacNeplatny(x, c, p.id, pozn), { hotovo: `${jmPokusu(p)}: pokus je neplatný, jde znovu.` })).ok) zahodRozepsane(p);
  };

  const nenastoupil = async (p: Pokus) => {
    const pozn = await potvrd({
      nadpis: 'Tým NENASTOUPIL?',
      text: `${jmPokusu(p)} tento pokus neodjede (odstoupil, nedostavil se, odmítl). Nejde znovu a nedostane žádná procenta. V pořadí kola bude pod všemi s výsledkem. Jde to vrátit.`,
      ano: 'Nenastoupil',
      nebezpeci: true,
      vstup: { popis: 'Důvod (zapíše se do historie)', povinny: true },
    });
    if (pozn === null) return;
    if ((await akce((x, c) => P.oznacNenastoupil(x, c, p.id, pozn), { hotovo: `${jmPokusu(p)}: NENASTOUPIL.` })).ok) zahodRozepsane(p);
  };

  const poznamka = async (p: Pokus) => {
    const t = await potvrd({ nadpis: 'Poznámka k pokusu', text: 'Například proč chybí dílčí hodnota. Na obrazovce se nezobrazí.', ano: 'Uložit', vstup: { popis: 'Poznámka' } });
    if (t !== null) await akce((x, c) => P.upravPoznamku(x, c, p.id, t));
    setMoznosti(null);
  };

  const naEnter = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' || !(e.target instanceof HTMLInputElement)) return;
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) return void (oprava ? ulozOpravu() : zverejni());
    const pole = [...(telo.current?.querySelectorAll<HTMLInputElement>('input:not(:disabled)') ?? [])];
    const dalsi = pole[pole.indexOf(e.target) + 1];
    if (dalsi) {
      dalsi.focus();
      dalsi.select();
    } else tlacitko.current?.focus();
  };

  const souhrn = [...pokusy]
    .sort((a, b) => (a.umisteni ?? 99) - (b.umisteni ?? 99) || (b.hodnoty.celkem ?? -1) - (a.hodnoty.celkem ?? -1) || a.figurina - b.figurina)
    .map((p) => `${jmPokusu(p)}${p.stav === 'zverejneno' ? ` (${[p.umisteni ? `${p.umisteni}.` : '', p.hodnoty.celkem !== null ? `${p.hodnoty.celkem} %` : ''].filter(Boolean).join(' ')})` : p.stav === 'nenastoupil' ? ' (nenastoupil)' : p.stav === 'neplatny' ? ' (neplatný)' : ''}`)
    .join(', ');

  return (
    <section class={`rozjizdka ${stav === 'PROBIHA' ? 'bezi' : ''} ${otevrena ? 'otevrena' : 'sbalena'}`} data-testid={`rozjizdka-${r.cislo}`} data-rozjizdka={r.id} aria-label={r.nazev}>
      <div class="rozjizdka-hlava">
        {onPrepnout ? (
          <button class="rozjizdka-titul" onClick={onPrepnout} aria-expanded={otevrena} data-testid="prepnout-rozjizdku">
            <span class="sipka" aria-hidden="true">{otevrena ? '▾' : '▸'}</span>
            <h3>{r.nazev}</h3>
          </button>
        ) : (
          <div class="rozjizdka-titul">
            <h3>{r.nazev}</h3>
          </div>
        )}
        <span class={`stav ${stav}`}>{NAZEV_STAVU[stav]}</span>
        <button class={`tl male ${r.vyvolano || rozjizdkaHotova(s, r) ? '' : 'hlavni'}`} disabled={ro || (blokovatVyvolani && !r.vyvolano)} onClick={() => akce((x, c) => P.vyvolejRozjizdku(x, c, r.id), { hotovo: `${r.nazev} je na obrazovce.` })} data-testid="vyvolat">
          <Ikona nazev="vyvolat" /> {r.vyvolano ? 'Znovu na obrazovku' : 'Vyvolat na obrazovku'}
        </button>
      </div>
      {!otevrena && <div class="rozjizdka-souhrn" data-testid="souhrn">{souhrn}</div>}
      {otevrena && (
        <div class="rozjizdka-telo" ref={telo} onKeyDown={naEnter} data-testid="zapis">
          <p class="pozn" style="margin:0 0 8px">
            {hra ? 'CPR Game' : 'Trénink'} · {r.delka} min · start a čas jen v QCPR.{' '}
            {hra ? 'Zapište pořadí z CPR Game, to rozhoduje. Procenta jsou nepovinná.' : 'Pořadí se určí podle procent.'}
          </p>
          {r.typ === 'opravna' && stav === 'PRIPRAVENO' && (
            <label class="radek" style="margin:0 0 8px">
              Délka opravné rozjížďky
              <select
                value={r.delka}
                disabled={ro}
                data-testid="delka-opravne"
                onChange={(e) => {
                  const d = Number((e.target as HTMLSelectElement).value);
                  void akce((x, c) => P.zmenDelkuOpravne(x, c, r.id, d), { hotovo: `${r.nazev}: ${d} min. Stejnou délku nastavte v QCPR.` });
                }}
              >
                {P.delkyOpravne(s, r).map((d, i) => (
                  <option key={d} value={d}>
                    {d} min{i === 0 ? ' (jako kolo)' : ''}
                  </option>
                ))}
              </select>
            </label>
          )}
          {pokynFig && (
            <div class="zprava info" data-testid="pokyn-figuriny">
              {pokynFig}
            </div>
          )}
          {blokovatVyvolani && stav === 'PRIPRAVENO' && <div class="zprava varovani">Nejdřív potvrďte kontrolu připojení figurín výše.</div>}
          {zamceno && !blokovatVyvolani && (
            <div class="zprava varovani radek mezera" data-testid="nevyvolana">
              <span>
                <b>{r.nazev}</b> ještě nebyla na obrazovce, zápis je zamčený. Nejdřív ji vyvolejte.
              </span>
              <button
                class="tl male"
                disabled={ro}
                data-testid="zapsat-i-tak"
                onClick={async () => {
                  const ok = await potvrd({ nadpis: `Zapsat do nevyvolané rozjížďky ${r.nazev}?`, text: `Zkontrolujte, že výsledky patří opravdu sem: ${pokusy.map(jmPokusu).join(', ')}.`, ano: 'Ano, patří sem', nebezpeci: true });
                  if (ok !== null) setITak(true);
                }}
              >
                Zapsat i tak
              </button>
            </div>
          )}
          <table class="zapis-tab">
            <thead>
              <tr>
                <th>Figurína a tým</th>
                {klice.map((k) => (
                  <th key={k} class="cislo">
                    {k === 'misto' ? 'Pořadí' : k === 'celkem' ? 'Celkem %' : KRATKY_NAZEV_POLE[k]}
                  </th>
                ))}
                <th />
              </tr>
            </thead>
            <tbody>
              {[1, 2, 3, 4, 5, 6].flatMap((n) => {
                const naFigurine = pokusy.filter((p) => p.figurina === n);
                if (naFigurine.length === 0) {
                  // Všech 6 figurín je vždy vidět. Nepoužitá figurína nic nevyžaduje.
                  return [
                    <tr key={`volna-${n}`} class={`f-${n} nepouzita`} data-testid={`nepouzita-figurina-${n}`}>
                      <td colSpan={klice.length + 2}>
                        <span class="zapis-figurina">{n}</span> NEPOUŽITA
                      </td>
                    </tr>,
                  ];
                }
                return naFigurine.flatMap((p) => {
                  const x = radek(p);
                  const radky = [
                    <tr key={p.id} class={`f-${n} ${p.stav}`} data-testid={`figurina-${n}`} data-pokus={p.id}>
                      <td>
                        <div class="zapis-tym">
                          <span class="zapis-figurina" title={`Figurína ${n} ${figurina(n)?.nazev ?? ''}`}>{n}</span>
                          <span>
                            <b>{jmPokusu(p)}</b>
                            <br />
                            <span class={`stav ${p.stav}`}>{NAZEV_VYSLEDKU[p.stav]}</span>
                          </span>
                        </div>
                      </td>
                      {klice.map((k) => (
                        <td key={k} class="cislo">
                          {lzePsat(p) || (otevreny(p) && !oprava) ? (
                            <input
                              type="text"
                              inputMode="numeric"
                              autoComplete="off"
                              maxLength={k === 'misto' ? 1 : 3}
                              class={`zapis-pole ${k === 'misto' ? 'misto' : ''}`}
                              disabled={!lzePsat(p)}
                              value={x[k] ?? ''}
                              onInput={(e) => zmen(p, k, (e.target as HTMLInputElement).value)}
                              aria-label={`${k === 'misto' ? 'Pořadí' : NAZEV_POLE[k]}, figurína ${n}, ${jmPokusu(p)}`}
                              data-testid={`${k}-${n}`}
                            />
                          ) : (
                            <span class={`zapis-hodnota ${k === 'celkem' && hra && p.stav === 'zverejneno' && !x.celkem ? 'chybi' : ''}`}>
                              {p.stav === 'neplatny' ? '' : k === 'misto' ? (x.misto ? `${x.misto}.` : '') : x[k] ? `${x[k]} %` : k === 'celkem' && hra && p.stav === 'zverejneno' ? 'chybí' : ''}
                            </span>
                          )}
                        </td>
                      ))}
                      <td class="cislo">
                        {!oprava && !ro && (
                          <button class="tl male" aria-label={`Další možnosti, ${jmPokusu(p)}`} title="Nenastoupil, neplatný pokus, poznámka" onClick={() => setMoznosti(moznosti === p.id ? null : p.id)} data-testid={`moznosti-${n}`}>
                            …
                          </button>
                        )}
                      </td>
                    </tr>,
                  ];
                  if (moznosti === p.id || p.stav === 'nenastoupil' || p.poznamka) {
                    radky.push(
                      <tr key={`${p.id}-m`} class="zapis-moznosti">
                        <td colSpan={klice.length + 2}>
                          <div class="radek">
                            {p.poznamka && <span class="pozn">Poznámka: {p.poznamka}</span>}
                            {p.stav === 'nenastoupil' && (
                              <button class="tl male" disabled={ro} onClick={() => akce((y, c) => P.vratNenastoupil(y, c, p.id), { hotovo: 'Tým může soutěžit, zapište výsledek.' })} data-testid={`vratit-nenastoupil-${n}`}>
                                Zrušit nenastoupil, tým soutěží
                              </button>
                            )}
                            {moznosti === p.id && otevreny(p) && r.typ !== 'shoda' && (
                              <button class="tl male" onClick={() => nenastoupil(p)} data-testid={`nenastoupil-${n}`}>
                                Nenastoupil
                              </button>
                            )}
                            {moznosti === p.id && otevreny(p) && (
                              <button class="tl male nebezpeci" onClick={() => neplatnyPokus(p)} data-testid={`neplatny-${n}`}>
                                Neplatný pokus
                              </button>
                            )}
                            {moznosti === p.id && (
                              <button class="tl male" onClick={() => poznamka(p)}>
                                Poznámka
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>,
                    );
                  }
                  return radky;
                });
              })}
            </tbody>
          </table>
          {rozpor && <div class="zprava varovani" data-testid="rozpor">{rozpor}</div>}
          {stejnaProcenta && cekajici.length > 0 && <div class="zprava info">Stejná procenta: opište z QCPR i hloubku, aplikace pak navrhne pořadí.</div>}
          {bezProcent.length > 0 && !oprava && <div class="zprava info">Chybí procenta: {bezProcent.map(jmPokusu).join(', ')}. Doplníte je přes Opravit výsledky, i později.</div>}
          {zprava && (
            <div class="zprava chyba" data-testid="zapis-zprava" role="alert">
              {zprava}
            </div>
          )}
          <div class="radek" style="margin-top:10px">
            {cekajici.length > 0 && !oprava && (
              <button ref={tlacitko} class="tl hlavni velke" disabled={bezi || ro || zamceno} onClick={zverejni} data-testid="zverejnit">
                Zveřejnit: {r.nazev}
              </button>
            )}
            {zverejnene.length > 0 && !oprava && (
              <button class="tl" disabled={ro} onClick={() => { setZprava(null); setOprava({}); }} data-testid="opravit">
                Opravit výsledky
              </button>
            )}
            {oprava && (
              <>
                <button ref={tlacitko} class="tl tmave" disabled={bezi} onClick={ulozOpravu} data-testid="ulozit-opravu">
                  Uložit opravu
                </button>
                <button class="tl" onClick={() => { setZprava(null); setOprava(null); }}>
                  Zrušit opravu
                </button>
              </>
            )}
            <span style="flex:1" />
            {povolena.length > 0 && !ukazDetail && (
              <button class="tl male" onClick={() => setDetail(true)} data-testid="podrobne">
                Hloubka a další hodnoty
              </button>
            )}
            {stav === 'PROBIHA' && (
              <button
                class="tl male"
                disabled={ro}
                onClick={async () => {
                  const ok = await potvrd({ nadpis: 'Ukončit rozjížďku?', text: 'Rozjížďka se označí jako dokončená, i když nemá všechny výsledky. Výsledky půjde dál zapisovat.', ano: 'Ukončit' });
                  if (ok !== null) await akce((x, c) => P.ukonciRozjizdku(x, c, r.id));
                }}
              >
                <Ikona nazev="stop" /> Ukončit
              </button>
            )}
          </div>
          <p class="pozn" style="margin-bottom:0">Enter: další pole. Ctrl+Enter: zveřejnit celou rozjížďku.</p>
        </div>
      )}
    </section>
  );
}
