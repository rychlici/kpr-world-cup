import { DELKY_QCPR, KRATKY_NAZEV_POLE, NAZEV_FORMATU, NAZEV_REZIMU } from '../core/konstanty';
import { celkemSRezervou, kolikKolNavic, naplanuj, rucneDelky, vychoziVolby } from '../core/planovac';
import { stavRozjizdky } from '../core/casovac';
import { aktivniKola, rozjizdkyKola } from '../core/poradi';
import { odhadMasaze, popisMasaze, popisPrumeruMasaze } from '../core/masaz';
import * as P from '../core/prikazy';
import { REZERVA_PRODLOUZENI, spocitejSkluz } from '../core/skluz';
import { obchod } from '../data/obchod';
import { rozdelVelikosti } from '../core/tymy';
import type { DruhKola, Format, Nastaveni, Pole, RezimQcpr, Soutez, VolbyPlanu } from '../core/types';
import { POLE } from '../core/types';
import { pricistMinuty, potvrd, useTed } from '../ui/spolecne';
import { akce } from './akce';
import type { Sekce } from './App';
import { NouzovyExcel } from './NouzovyExcel';
import { popisVelikosti } from './Start';
import { useObchod } from './useObchod';

const cislo = (v: string) => Math.round(Number(v) || 0);

export function PlanSekce({ onSekce }: { onSekce: (s: Sekce) => void }) {
  const o = useObchod();
  const s = o.soutez!;
  return (
    <>
      {s.plan?.potvrzeno ? <PotvrzenyPlan s={s} onSekce={onSekce} /> : <NavrhPlanu s={s} onSekce={onSekce} />}
      <Nastaveni s={s} />
    </>
  );
}

function Zalozeni({ s }: { s: Soutez }) {
  const zmen = (z: P.ZmenaZalozeni) => akce((x, c) => P.upravZalozeni(x, c, z));
  return (
    <div class="karta">
      <h2>Založení</h2>
      <div class="mrizka2">
        <label class="pole">
          Název akce
          <input type="text" value={s.nazev} onChange={(e) => zmen({ nazev: (e.target as HTMLInputElement).value })} />
        </label>
        <label class="pole">
          Počet lidí
          <input type="number" value={s.lidi} min={2} max={250} onChange={(e) => zmen({ lidi: cislo((e.target as HTMLInputElement).value) })} data-testid="plan-lidi" />
        </label>
        <div class="pole">
          Režim
          <div class="prepinac">
            <button class={s.rezim === 'tymy' ? 'zvoleno' : ''} onClick={() => zmen({ rezim: 'tymy' })}>
              Týmy
            </button>
            <button class={s.rezim === 'jednotlivci' ? 'zvoleno' : ''} onClick={() => zmen({ rezim: 'jednotlivci' })}>
              Jednotlivci
            </button>
          </div>
        </div>
        <label class="pole">
          Čas na soutěž (min)
          <input type="number" value={s.cas} onChange={(e) => zmen({ cas: cislo((e.target as HTMLInputElement).value) })} data-testid="plan-cas" />
        </label>
        <label class="pole">
          Úvod a ukázka (min)
          <input type="number" value={s.nastaveni.uvod} onChange={(e) => zmen({ uvod: cislo((e.target as HTMLInputElement).value) })} />
        </label>
        <label class="pole">
          Vyhlášení (min)
          <input type="number" value={s.nastaveni.vyhlaseni} onChange={(e) => zmen({ vyhlaseni: cislo((e.target as HTMLInputElement).value) })} />
        </label>
        <label class="pole">
          Přechod mezi rozjížďkami (min)
          <input type="number" min={1} max={15} value={s.nastaveni.prechod} onChange={(e) => zmen({ prechod: cislo((e.target as HTMLInputElement).value) })} />
        </label>
        <label class="pole">
          Čas startu (nepovinné)
          <input type="time" value={s.casStartu ?? ''} onChange={(e) => zmen({ casStartu: (e.target as HTMLInputElement).value || null })} />
        </label>
        <label class="pole">
          Lektor 1
          <input type="text" value={s.lektori[0]} onChange={(e) => zmen({ lektori: [(e.target as HTMLInputElement).value, s.lektori[1]] })} />
        </label>
        <label class="pole">
          Lektor 2
          <input type="text" value={s.lektori[1]} onChange={(e) => zmen({ lektori: [s.lektori[0], (e.target as HTMLInputElement).value] })} />
        </label>
      </div>
    </div>
  );
}

function NavrhPlanu({ s, onSekce }: { s: Soutez; onSekce: (x: Sekce) => void }) {
  const volby = s.plan?.volby;
  const vstup = P.vstupPlanu(s, volby ?? vychoziVolby());
  const p = naplanuj(vstup);
  const nastav = (v: Partial<VolbyPlanu>) => akce((x, c) => P.nastavPlan(x, c, v));
  const moznK = rucneDelky(s.nastaveni.delkyTrenink);
  const moznH = rucneDelky(s.nastaveni.delkyHra);

  return (
    <>
      <Zalozeni s={s} />
      {!p.ok || !s.plan ? (
        <div class="zprava chyba radek mezera">
          {p.ok ? 'Plán ještě není sestavený.' : p.chyba ?? 'Plán zatím nejde sestavit. Zkontrolujte počet lidí a čas.'}
          {p.ok && (
            <button class="tl hlavni" onClick={() => nastav({})} data-testid="sestavit-plan">
              Sestavit plán
            </button>
          )}
        </div>
      ) : (
        <>
          <div class="karta">
            <div class="radek mezera">
              <h2>{s.rezim === 'tymy' ? 'Návrh týmů' : 'Jednotlivci'}</h2>
              {volby?.velikosti && (
                <button class="tl male" onClick={() => nastav({ velikosti: null })}>
                  Vrátit návrh aplikace
                </button>
              )}
            </div>
            <p>
              <b>{p.jednotek}</b> {s.rezim === 'tymy' ? `týmů (${popisVelikosti(p.velikosti)})` : 'soutěžících'}, formát <b>{NAZEV_FORMATU[p.format]}</b>.
            </p>
            {p.varovani.map((v) => (
              <div class="zprava varovani" key={v}>
                {v}
              </div>
            ))}
            {s.rezim === 'tymy' && (
              <div class="sloupec">
                <label class="pole" style="max-width:220px">
                  Počet týmů
                  <input
                    type="number"
                    min={2}
                    max={48}
                    value={p.jednotek}
                    data-testid="pocet-tymu"
                    onChange={(e) => {
                      const t = cislo((e.target as HTMLInputElement).value);
                      if (t >= 2 && t <= 48) void nastav({ velikosti: rozdelVelikosti(s.lidi, t) });
                    }}
                  />
                </label>
                <div class="radek">
                  {p.velikosti.map((v, i) => (
                    <label key={i} class="pole" style="width:72px;font-size:12px">
                      Tým {i + 1}
                      <input
                        type="number"
                        min={1}
                        max={6}
                        value={v}
                        onChange={(e) => {
                          const nove = [...p.velikosti];
                          nove[i] = cislo((e.target as HTMLInputElement).value);
                          void nastav({ velikosti: nove });
                        }}
                      />
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div class="karta">
            <h2>Harmonogram</h2>
            <Harmonogram s={s} kola={p.kola.map((k) => ({ ...k, id: k.druh + k.nazev }))} prechod={s.nastaveni.prechod} jadro={p.jadro} celkem={p.celkem} />
            <OdhadMasaze format={p.format} kola={p.kola} velikosti={p.velikosti} />
            <div class="mrizka2" style="margin-top:10px">
              <label class="pole">
                Délka pokusu v kvalifikaci (Trénink)
                <select value={volby?.delkaKval ?? ''} onChange={(e) => nastav({ delkaKval: (e.target as HTMLSelectElement).value ? cislo((e.target as HTMLSelectElement).value) : null })}>
                  <option value="">Automaticky ({p.delkaKval} min)</option>
                  {[...moznK].reverse().map((d) => (
                    <option key={d} value={d}>
                      {d} min
                    </option>
                  ))}
                </select>
              </label>
              <label class="pole">
                Délka pokusu v dalších kolech (CPR Game)
                <select value={volby?.delkaHra ?? ''} onChange={(e) => nastav({ delkaHra: (e.target as HTMLSelectElement).value ? cislo((e.target as HTMLSelectElement).value) : null })}>
                  <option value="">Automaticky ({p.delkaHra} min)</option>
                  {[...moznH].reverse().map((d) => (
                    <option key={d} value={d}>
                      {d} min
                    </option>
                  ))}
                </select>
              </label>
              {p.format === 'liga' && (
                <label class="pole">
                  Počet kol ligy
                  <input type="number" min={2} max={12} value={volby?.ligaKol ?? 3} onChange={(e) => nastav({ ligaKol: Math.max(2, cislo((e.target as HTMLInputElement).value)) })} />
                </label>
              )}
              {p.format !== 'liga' && p.format !== 'k24p' && (
                <label class="pole">
                  Druhý kvalifikační pokus
                  <select value={volby?.kval2 ? 'ano' : 'ne'} onChange={(e) => nastav({ kval2: (e.target as HTMLSelectElement).value === 'ano' })}>
                    <option value="ne">Ne</option>
                    <option value="ano">Ano, počítá se lepší výsledek</option>
                  </select>
                </label>
              )}
              {p.format === 'k12' && p.jednotek - 6 >= 2 && (
                <label class="pole">
                  Malé finále
                  <select value={volby?.male === null ? 'auto' : volby?.male ? 'ano' : 'ne'} onChange={(e) => {
                    const v = (e.target as HTMLSelectElement).value;
                    void nastav({ male: v === 'auto' ? null : v === 'ano' });
                  }}>
                    <option value="auto">Když se vejde ({p.maleZarazeno ? 'zařazeno' : 'vypuštěno'})</option>
                    <option value="ano">Ano</option>
                    <option value="ne">Ne</option>
                  </select>
                </label>
              )}
            </div>
          </div>

          <div class="karta">
            <h2>Kolik času soutěž potřebuje</h2>
            <div class="souhrn">
              <div>
                Potřeba
                <b data-testid="potreba">{p.celkem} min</b>
              </div>
              <div>
                Čas na soutěž
                <b>{s.cas} min</b>
              </div>
              <div class={p.vejdeSe ? 'ok' : 'spatne'}>
                {p.vejdeSe ? 'Zbude' : 'Chybí'}
                <b data-testid="zbyva">{p.vejdeSe ? p.zbyva : p.chybi} min</b>
              </div>
              <div>
                Rezerva
                <b>{p.rezerva} min</b>
              </div>
            </div>
            {!p.vejdeSe && (
              <div class="zprava chyba">
                Plán se nevejde ani při nejkratších pokusech. Chybí {p.chybi} min. Zkraťte úvod, vyhlášení nebo přechod, nebo přidejte čas.
              </div>
            )}
            {p.upravy.map((u) => (
              <div class="zprava varovani" key={u}>
                {u}
              </div>
            ))}
            {p.nabidky.filter((n) => n.vejdeSe).length > 0 && (
              <div class="sloupec" style="margin-top:8px">
                <b>Čas zbývá. Můžete přidat:</b>
                {p.nabidky
                  .filter((n) => n.vejdeSe)
                  .map((n) => (
                    <div class="radek" key={n.typ}>
                      <button
                        class="tl male"
                        onClick={() =>
                          nastav(n.typ === 'ligaKolo' ? { ligaKol: (volby?.ligaKol ?? 3) + 1 } : n.typ === 'kval2' ? { kval2: true } : { male: true })
                        }
                      >
                        {n.popis}
                      </button>
                      <span class="pozn">
                        +{n.pridaMinut} min, celkem {n.celkemPak} min
                        {n.typ === 'ligaKolo' && vstup && ` (vejde se až ${kolikKolNavic(p, vstup)} kol navíc)`}
                      </span>
                    </div>
                  ))}
              </div>
            )}
          </div>
          <div class="radek mezera">
            <button class="tl" onClick={() => onSekce('tymy')}>
              Názvy týmů
            </button>
            <button
              class="tl hlavni velke"
              data-testid="potvrdit-plan"
              onClick={async () => {
                const ok = await potvrd({
                  nadpis: 'Potvrdit plán?',
                  text: `${NAZEV_FORMATU[p.format]}, ${p.kola.length} kol, ${p.celkem} min. Po potvrzení se formát mění jen s potvrzením a záznamem v historii.`,
                  ano: 'Potvrdit plán',
                });
                if (ok !== null) {
                  const r = await akce((x, c) => P.potvrdPlan(x, c), { hotovo: 'Plán je potvrzený.' });
                  if (r.ok) onSekce('kolo');
                }
              }}
            >
              Potvrdit plán
            </button>
          </div>
        </>
      )}
    </>
  );
}

interface RadekPlanu {
  id: string;
  nazev: string;
  rezimQcpr: RezimQcpr;
  delka: number;
  rozjizdek: number;
  volitelne: boolean;
}

function Harmonogram({ s, kola, prechod, jadro, celkem, akceKola }: {
  s: Soutez;
  kola: RadekPlanu[];
  prechod: number;
  jadro: number;
  celkem: number;
  akceKola?: (k: RadekPlanu) => preact.ComponentChildren;
}) {
  let t = 0;
  const cas = (min: number) => (s.casStartu ? pricistMinuty(s.casStartu, min) : null);
  const radky: preact.ComponentChildren[] = [];
  radky.push(
    <tr key="uvod">
      {s.casStartu && <td>{cas(0)}</td>}
      <td class="nazev">Úvod a ukázka</td>
      <td />
      <td />
      <td class="cislo">{s.nastaveni.uvod} min</td>
      {akceKola && <td />}
    </tr>,
  );
  t += s.nastaveni.uvod;
  for (const k of kola) {
    const blok = k.rozjizdek * (k.delka + prechod);
    radky.push(
      <tr key={k.id}>
        {s.casStartu && <td>{cas(t)}</td>}
        <td class="nazev">
          {k.nazev} {k.volitelne && <span class="stitek svetly">volitelné</span>}
        </td>
        <td>{k.rezimQcpr === 'trenink' ? 'Trénink' : 'CPR Game'}</td>
        <td>
          {k.rozjizdek} × ({k.delka} + {prechod}) min
        </td>
        <td class="cislo">{blok} min</td>
        {akceKola && <td>{akceKola(k)}</td>}
      </tr>,
    );
    t += blok;
  }
  radky.push(
    <tr key="vyhl">
      {s.casStartu && <td>{cas(t)}</td>}
      <td class="nazev">Vyhlášení</td>
      <td />
      <td />
      <td class="cislo">{s.nastaveni.vyhlaseni} min</td>
      {akceKola && <td />}
    </tr>,
  );
  t += s.nastaveni.vyhlaseni;
  radky.push(
    <tr key="rez">
      {s.casStartu && <td>{cas(t)}</td>}
      <td class="nazev">Rezerva ({s.nastaveni.rezervaProcent} %)</td>
      <td />
      <td />
      <td class="cislo">{celkem - jadro} min</td>
      {akceKola && <td />}
    </tr>,
  );
  radky.push(
    <tr key="celk" class="zvyrazneno">
      {s.casStartu && <td>{cas(celkem)}</td>}
      <td class="nazev">Celkem</td>
      <td />
      <td />
      <td class="cislo">
        <b>{celkem} min</b>
      </td>
      {akceKola && <td />}
    </tr>,
  );
  return (
    <table class="tab harmonogram" data-testid="harmonogram">
      <thead>
        <tr>
          {s.casStartu && <th>Čas</th>}
          <th>Část</th>
          <th>QCPR</th>
          <th>Rozjížďky</th>
          <th class="cislo">Délka</th>
          {akceKola && <th />}
        </tr>
      </thead>
      <tbody>{radky}</tbody>
    </table>
  );
}

function OdhadMasaze({ format, kola, velikosti }: { format: Format; kola: { druh: DruhKola; delka: number }[]; velikosti: number[] }) {
  const o = odhadMasaze(format, kola, velikosti);
  if (!o) return null;
  return (
    <p data-testid="odhad-masaze" style="margin:10px 0 0">
      <b>Masáž na člověka: asi {popisPrumeruMasaze(o)}.</b>{' '}
      {o.velikosti.map((v) => `${v.clenu === 1 ? 'Jednotlivec' : `Tým po ${v.clenu}`}: ${popisMasaze(v)}`).join(', ')}.{' '}
      <span class="pozn">Odhad při rovnoměrném střídání, podle toho, jak daleko tým dojde.</span>
    </p>
  );
}

function PotvrzenyPlan({ s, onSekce }: { s: Soutez; onSekce: (x: Sekce) => void }) {
  const ted = useTed(5000);
  const kola = aktivniKola(s);
  const vypustena = s.kola.filter((k) => k.vypusteno);
  const radky: RadekPlanu[] = kola.map((k) => ({
    id: k.id, nazev: k.nazev, rezimQcpr: k.rezimQcpr, delka: k.delka, volitelne: k.volitelne,
    rozjizdek: k.stav === 'planovano' ? s.plan!.kola.find((p) => p.druh === k.druh)?.rozjizdek ?? 1 : rozjizdkyKola(s, k.id).length,
  }));
  const jadro = s.nastaveni.uvod + s.nastaveni.vyhlaseni + radky.reduce((a, k) => a + k.rozjizdek * (k.delka + s.nastaveni.prechod), 0);
  const celkem = celkemSRezervou(jadro, s.nastaveni.rezervaProcent);
  const sk = spocitejSkluz(s, ted);

  const akceKola = (r: RadekPlanu) => {
    const k = s.kola.find((x) => x.id === r.id)!;
    if (k.stav === 'uzavreno') return <span class="stav DOKONCENO">uzavřeno</span>;
    const bezi = rozjizdkyKola(s, k.id).some((x) => stavRozjizdky(s, x) !== 'PRIPRAVENO');
    if (bezi) return <span class="stav PROBIHA">probíhá</span>;
    const mozne = rucneDelky(k.rezimQcpr === 'trenink' ? s.nastaveni.delkyTrenink : s.nastaveni.delkyHra);
    return (
      <div class="radek" style="gap:4px;flex-wrap:nowrap">
        <select
          value={k.delka}
          style="min-height:34px;padding:2px 4px"
          onChange={async (e) => {
            const d = cislo((e.target as HTMLSelectElement).value);
            const ok = await potvrd({ nadpis: 'Změnit délku pokusu?', text: `${k.nazev}: ${k.delka} min na ${d} min. Nastavte stejnou délku v QCPR.`, ano: 'Změnit' });
            if (ok !== null) await akce((x, c) => P.zmenDelkuKola(x, c, k.id, d), { hotovo: 'Délka pokusu změněna.' });
            else (e.target as HTMLSelectElement).value = String(k.delka);
          }}
        >
          {mozne.map((d) => (
            <option key={d} value={d}>
              {d} min
            </option>
          ))}
        </select>
        {k.volitelne && k.stav === 'planovano' && (
          <button
            class="tl male nebezpeci"
            onClick={async () => {
              const ok = await potvrd({ nadpis: 'Vypustit kolo?', text: `Kolo ${k.nazev} se neodehraje.`, ano: 'Vypustit', nebezpeci: true });
              if (ok !== null) await akce((x, c) => P.vypustKolo(x, c, k.id), { hotovo: 'Kolo vypuštěno.' });
            }}
          >
            Vypustit
          </button>
        )}
      </div>
    );
  };

  return (
    <>
      {!s.zahajeno && (
        <div class="karta">
          <h2>Před startem</h2>
          <p>Plán je potvrzený. Až začne úvod a ukázka, zahajte soutěž. Od té chvíle aplikace měří skluz.</p>
          <div class="radek">
            <button class="tl hlavni velke" data-testid="zahajit" onClick={async () => {
              const r = await akce((x, c) => P.zahajSoutez(x, c), { hotovo: 'Soutěž zahájena.' });
              if (r.ok) onSekce('kolo');
            }}>
              Zahájit soutěž
            </button>
            <button
              class="tl"
              onClick={async () => {
                const ok = await potvrd({ nadpis: 'Odemknout plán?', text: 'Plán půjde znovu upravit včetně formátu. Změna se zapíše do historie.', ano: 'Odemknout', nebezpeci: true });
                if (ok !== null) await akce((x, c) => P.odemkniPlan(x, c));
              }}
            >
              Odemknout plán
            </button>
          </div>
          <NouzovyExcel />
        </div>
      )}
      {sk.zahajeno && (
        <div class="karta" data-testid="skluz">
          <h2>Skluz</h2>
          <div class="souhrn">
            <div class={sk.skluzMin > 0 ? 'spatne' : 'ok'}>
              {sk.skluzMin >= 0 ? 'Pozadu' : 'Napřed'}
              <b>{Math.abs(sk.skluzMin)} min</b>
            </div>
            <div class={sk.pres > 0 ? 'spatne' : 'ok'}>
              Odhad konce
              <b>
                {sk.odhadKonceMin} / {sk.casMin} min
              </b>
            </div>
            <div>
              Přechod měřený
              <b>{sk.prechodMeren === null ? 'zatím ne' : `${sk.prechodMeren} min`}</b>
              <span class="pozn">plán {sk.prechodPlan} min</span>
            </div>
          </div>
          {sk.pres > 0 && (
            <div class="zprava varovani">
              Soutěž přesáhne čas o {sk.pres} min.{' '}
              {sk.navrh.length > 0 ? (
                <>
                  Návrh úpravy:{' '}
                  {sk.navrh.map((u) => (u.typ === 'zkratit' ? `${u.nazev} ${u.z} na ${u.na} min` : `vypustit ${u.nazev}`)).join(', ')}
                  {!sk.navrhStaci && '. Ani to nestačí úplně.'}
                  <div style="margin-top:6px">
                    <button
                      class="tl male tmave"
                      onClick={async () => {
                        const ok = await potvrd({ nadpis: 'Použít návrh úpravy?', text: 'Délky pokusů v QCPR pak nastavte podle nového plánu.', ano: 'Použít' });
                        if (ok === null) return;
                        for (const u of sk.navrh) {
                          if (u.typ === 'zkratit') await akce((x, c) => P.zmenDelkuKola(x, c, u.koloId, u.na));
                          else await akce((x, c) => P.vypustKolo(x, c, u.koloId));
                        }
                      }}
                    >
                      Použít návrh
                    </button>
                  </div>
                </>
              ) : (
                'Další kola už nejde zkrátit. Kvalifikaci a finále aplikace nikdy neškrtá.'
              )}
            </div>
          )}
          {sk.pres === 0 && sk.prodlouzeni.length > 0 && (
            <div class="zprava info" data-testid="navrh-prodlouzeni">
              Soutěž skončí o {sk.volno} min dřív, než máte čas. Návrh prodloužení:{' '}
              {sk.prodlouzeni.map((u) => `${u.nazev} ${u.z} na ${u.na} min`).join(', ')}. Přidá {sk.prodlouzeni.reduce((a, u) => a + u.usetri, 0)} min, aspoň {REZERVA_PRODLOUZENI} min zůstane volných.
              {sk.volno - sk.prodlouzeni.reduce((a, u) => a + u.usetri, 0) >= 15 && s.kola.every((k) => k.stav === 'planovano') && (
                <> Pak zbude ještě {sk.volno - sk.prodlouzeni.reduce((a, u) => a + u.usetri, 0)} min. Víc času vyplní další kolo. Přidat ho jde jen do přípravy prvního kola: odemkněte plán a v návrhu klikněte na přidání kola.</>
              )}
              <div style="margin-top:6px">
                <button
                  class="tl male tmave"
                  disabled={obchod.jenCteni}
                  data-testid="pouzit-prodlouzeni"
                  onClick={async () => {
                    const ok = await potvrd({ nadpis: 'Prodloužit pokusy?', text: `${sk.prodlouzeni.map((u) => `${u.nazev}: ${u.na} min`).join(', ')}. Délky pokusů v QCPR pak nastavte podle nového plánu.`, ano: 'Prodloužit' });
                    if (ok === null) return;
                    for (const u of sk.prodlouzeni) await akce((x, c) => P.zmenDelkuKola(x, c, u.koloId, u.na));
                  }}
                >
                  Použít návrh
                </button>
                {s.kola.every((k) => k.stav === 'planovano') && (
                  <button
                    class="tl male"
                    style="margin-left:6px"
                    disabled={obchod.jenCteni}
                    data-testid="odemknout-pro-kolo"
                    onClick={async () => {
                      const ok = await potvrd({ nadpis: 'Odemknout plán?', text: 'Plán půjde upravit a přidat další kolo. Pak ho znovu potvrďte. Měření skluzu běží dál.', ano: 'Odemknout' });
                      if (ok !== null) await akce((x, c) => P.odemkniPlan(x, c));
                    }}
                  >
                    Odemknout plán a přidat kolo
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
      <div class="karta">
        <div class="radek mezera">
          <h2>Harmonogram</h2>
          <span class="stitek svetly">{NAZEV_FORMATU[s.plan!.format]}</span>
        </div>
        <Harmonogram s={s} kola={radky} prechod={s.nastaveni.prechod} jadro={jadro} celkem={celkem} akceKola={akceKola} />
        <OdhadMasaze format={s.plan!.format} kola={kola} velikosti={s.jednotky.map((j) => j.clenu)} />
        {vypustena.length > 0 && <p class="pozn">Vypuštěno: {vypustena.map((k) => k.nazev).join(', ')}</p>}
      </div>
    </>
  );
}

function Nastaveni({ s }: { s: Soutez }) {
  const zmen = (z: Partial<Nastaveni>) => akce((x, c) => P.zmenNastaveni(x, c, z));
  const prepniDelku = (rezim: RezimQcpr, d: number) => {
    const klic = rezim === 'trenink' ? 'delkyTrenink' : 'delkyHra';
    const akt = s.nastaveni[klic];
    const nove = akt.includes(d) ? akt.filter((x) => x !== d) : [...akt, d].sort((a, b) => a - b);
    void zmen({ [klic]: nove } as Partial<Nastaveni>);
  };
  const prepniPole = (rezim: RezimQcpr, p: Pole) => {
    const pole = structuredClone(s.nastaveni.pole);
    pole[rezim][p] = !pole[rezim][p];
    void zmen({ pole });
  };
  return (
    <details class="karta">
      <summary class="nadpis" style="cursor:pointer;font-size:18px">Nastavení soutěže</summary>
      <div class="sloupec" style="margin-top:10px">
        {(['trenink', 'hra'] as RezimQcpr[]).map((r) => (
          <div key={r}>
            <b>{NAZEV_REZIMU[r]}</b>
            <div class="pozn">Délky, které umí QCPR (ověřte v aplikaci QCPR):</div>
            <div class="radek">
              {DELKY_QCPR.map((d) => (
                <label key={d} class="radek" style="gap:4px">
                  <input type="checkbox" checked={(r === 'trenink' ? s.nastaveni.delkyTrenink : s.nastaveni.delkyHra).includes(d)} onChange={() => prepniDelku(r, d)} />
                  {d} min
                </label>
              ))}
            </div>
            <div class="pozn">Zadávaná dílčí pole:</div>
            <div class="radek">
              {POLE.map((p) => (
                <label key={p} class="radek" style="gap:4px">
                  <input type="checkbox" checked={s.nastaveni.pole[r][p]} onChange={() => prepniPole(r, p)} />
                  {KRATKY_NAZEV_POLE[p]}
                </label>
              ))}
            </div>
          </div>
        ))}
        <label class="pole" style="max-width:360px">
          Rozdělení do semifinále
          <select value={s.nastaveni.semifinaleZpusob} onChange={(e) => zmen({ semifinaleZpusob: (e.target as HTMLSelectElement).value as 'los' | 'had' })}>
            <option value="los">Náhodný los (výchozí)</option>
            <option value="had">Podle pořadí (hadem)</option>
          </select>
        </label>
        <p class="pozn" style="margin:0;max-width:640px">
          Týká se jen soutěže s 13 a více týmy, kde jsou dvě semifinále.
          <b> Náhodný los:</b> postupující se do dvou semifinále rozlosují náhodně, bez ohledu na skóre.
          <b> Podle pořadí (hadem):</b> u 13 až 18 týmů rozhoduje kvalifikace (nejdřív vítězové rozjížděk, pak druzí a tak dál), od 19 týmů rozstřely (nejdřív vítězové rozstřelů, pak druzí a tak dál). Postupující se rozdělí rovnoměrně: 1. do prvního semifinále, 2. do druhého, 3. do druhého, 4. do prvního a tak dál. Silní se tak nepotkají hned v jednom semifinále.
        </p>
      </div>
    </details>
  );
}
