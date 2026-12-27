// Veřejná obrazovka pro projektor. Nic neovládá, jen čte uložený stav soutěže.
import { Fragment } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import logoBile from '../assets/logo-bile.png';
import { figurina, KRATKY_NAZEV_POLE, NAZEV_REZIMU } from '../core/konstanty';
import { maVysledek, aktivniKola, konecnePoradi, nazevSkupiny, poradiKola, rozjizdkyKola, slozeniKola, tabulkaLigy } from '../core/poradi';
import { hodnotyProShodu } from '../core/prikazy';
import { cerstvyVysledekRozstrelu } from '../core/rozstrel';
import { NA_STUPNICH, rozsahMist, stavVyhlaseni } from '../core/vyhlaseni';
import { casovaOsa } from '../core/skluz';
import type { Kolo, Rozjizdka, Soutez } from '../core/types';
import { POLE } from '../core/types';
import { dalsiKolo, hranicePostupu, osaPravidel, rozjizdkaHotova, urciZobrazeni, type Zobrazeni } from '../core/zobrazeni';
import { osudVKole, pavouk, skupinaJista, type SloupecPavouka, type UcastnikPavouka } from '../core/pavouk';
import * as db from '../data/db';
import { posli, poslouchej } from '../data/sync';
import { hodiny, pricistMinuty, useTed } from '../ui/spolecne';
import { oznaceniId } from '../core/jmena';
import { seradJmena } from '../core/ucastnici';
import { useUcastnici } from '../data/ucastnici';

const NAHLED = new URLSearchParams(location.search).has('nahled');

// ---------- data ----------

function useSoutez(): { s: Soutez | null; nacteno: boolean } {
  const [stav, setStav] = useState<{ s: Soutez | null; nacteno: boolean }>({ s: null, nacteno: false });
  const ref = useRef<Soutez | null>(null);

  useEffect(() => {
    let bezi = false;
    let znovu = false;
    const nacti = async () => {
      if (bezi) {
        znovu = true;
        return;
      }
      bezi = true;
      try {
        do {
          znovu = false;
          const id = await db.aktivniSoutezId();
          const s = id ? await db.nactiSoutez(id) : null;
          const puv = ref.current;
          if (!puv || !s || puv.id !== s.id || puv.rev !== s.rev) {
            ref.current = s;
            setStav({ s, nacteno: true });
          } else {
            setStav((x) => (x.nacteno ? x : { ...x, nacteno: true }));
          }
        } while (znovu);
      } catch (e) {
        console.error(e);
      } finally {
        bezi = false;
      }
    };
    void nacti();
    const zrus = poslouchej((z) => {
      if (z.typ === 'zmena' || z.typ === 'aktivni') void nacti();
      // Administrace načítá novou verzi aplikace: obrazovka ji načte po ní.
      if (z.typ === 'obnovit' && !NAHLED) setTimeout(() => location.reload(), 2500);
    });
    const poll = setInterval(nacti, 2000);
    const signal = () => {
      if (NAHLED) return;
      posli({ typ: 'obrazovka', soutezId: ref.current?.id ?? null, rev: ref.current?.rev ?? 0, t: Date.now() });
    };
    signal();
    const tep = setInterval(signal, 2000);
    const viditelnost = () => {
      if (!document.hidden) void nacti();
    };
    document.addEventListener('visibilitychange', viditelnost);
    return () => {
      zrus();
      clearInterval(poll);
      clearInterval(tep);
      document.removeEventListener('visibilitychange', viditelnost);
    };
  }, []);

  return stav;
}

/** Plátno 1920 × 1080 zmenšené nebo zvětšené na okno. */
function useMeritko(): number {
  const spocti = () => Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
  const [m, setM] = useState(spocti());
  useEffect(() => {
    const fn = () => setM(spocti());
    window.addEventListener('resize', fn);
    return () => window.removeEventListener('resize', fn);
  }, []);
  return m;
}

function useCelaObrazovka() {
  useEffect(() => {
    if (NAHLED) return;
    const klavesa = (e: KeyboardEvent) => {
      if (e.key === 'f' || e.key === 'F') {
        if (document.fullscreenElement) void document.exitFullscreen();
        else void document.documentElement.requestFullscreen?.().catch(() => undefined);
      }
    };
    let casovac: ReturnType<typeof setTimeout> | undefined;
    const pohyb = () => {
      document.body.classList.remove('bez-kurzoru');
      clearTimeout(casovac);
      casovac = setTimeout(() => document.body.classList.add('bez-kurzoru'), 2500);
    };
    window.addEventListener('keydown', klavesa);
    window.addEventListener('mousemove', pohyb);
    pohyb();
    return () => {
      window.removeEventListener('keydown', klavesa);
      window.removeEventListener('mousemove', pohyb);
      clearTimeout(casovac);
    };
  }, []);
}

// ---------- pomocné ----------

const jmeno = (s: Soutez, id: string) => (s.jednotky.some((j) => j.id === id) ? oznaceniId(s, id) : '');
const cislo = (s: Soutez, id: string) => s.jednotky.find((j) => j.id === id)?.cislo ?? 0;
/** Jméno bez čísla na začátku („6. ODDĚLENÍ…“ → „ODDĚLENÍ…“): číslo má v seznamech vlastní sloupec. */
const jmenoBezCisla = (s: Soutez, id: string) => {
  const j = jmeno(s, id);
  const pred = `${cislo(s, id)}. `;
  return j.startsWith(pred) ? j.slice(pred.length) : j;
};

function Sanitka({ cislo: c }: { cislo: number }) {
  return (
    <span class={`o-znak f-${c}`}>
      <span class="sanitka" />
      <span>{c}</span>
    </span>
  );
}

function Logo({ velke = false }: { velke?: boolean }) {
  return (
    <div class={`o-logo ${velke ? 'velke' : ''}`}>
      <span class="o-logo-kpr">KPR</span>
      <span class="o-logo-wc">WORLD CUP</span>
    </div>
  );
}

function Hlava({ s, titul, podtitul, ted }: { s: Soutez; titul: string; podtitul?: string; ted: number }) {
  return (
    <header class="o-hlava">
      <Logo />
      <div class="o-titul">
        <h1>{titul}</h1>
        {podtitul && <div class="o-podtitul">{podtitul}</div>}
      </div>
      <div class="o-hodiny">
        {s.zkusebni && <span class="o-zkusebni">ZKUŠEBNÍ</span>}
        {hodiny(ted)}
      </div>
    </header>
  );
}

/** Během rozjížďky: čas běží jen v QCPR, aplikace ho nezobrazuje. */
function Probiha() {
  return (
    <div class="o-probiha" data-testid="o-probiha">
      <span class="o-probiha-titul">PROBÍHÁ</span>
      <span class="o-probiha-tecka">·</span>
      <span class="o-probiha-text">ČAS MĚŘÍ QCPR</span>
    </div>
  );
}

// ---------- režimy ----------

function Uvod({ s }: { s: Soutez }) {
  const tymy = s.rezim === 'tymy';
  return (
    <div class="o-uvod">
      <Logo velke />
      <div class="o-uvod-nazev">{s.nazev}</div>
      <div class="o-sanitky">
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <Sanitka key={n} cislo={n} />
        ))}
      </div>
      <div class="o-uvod-info">
        {s.jednotky.length > 0 && (
          <span>
            {s.jednotky.length} {tymy ? (s.jednotky.length >= 5 ? 'TÝMŮ' : 'TÝMY') : 'SOUTĚŽÍCÍCH'}
          </span>
        )}
        {s.casStartu && <span>ZAČÁTEK {s.casStartu}</span>}
      </div>
      <img class="o-rychlici" src={logoBile} alt="Rychlíci, kurzy první pomoci" />
    </div>
  );
}

function PlanSouteze({ s, ted }: { s: Soutez; ted: number }) {
  const kola = aktivniKola(s);
  const osa = casovaOsa(s);
  const n = s.nastaveni;
  const zacatky: Record<string, number> = {};
  let acc = n.uvod;
  for (const krok of osa) {
    if (!(krok.koloId in zacatky)) zacatky[krok.koloId] = acc;
    acc += krok.delka + n.prechod;
  }
  return (
    <>
      <Hlava s={s} titul="PLÁN SOUTĚŽE" podtitul={s.nazev} ted={ted} />
      <div class={`o-plan ${s.casStartu ? '' : 'bez-casu'}`}>
        {kola.map((k) => {
          const heats = osa.filter((x) => x.koloId === k.id).length;
          return (
            <div key={k.id} class={`o-plan-radek ${k.stav}`}>
              {(s.casStartu || k.stav !== 'planovano') && (
                <span class="o-plan-cas">{k.stav === 'uzavreno' ? 'HOTOVO' : k.stav === 'pripraveno' ? 'TEĎ' : pricistMinuty(s.casStartu!, zacatky[k.id] ?? 0)}</span>
              )}
              {!s.casStartu && k.stav === 'planovano' && <span class="o-plan-cas" />}
              <span class="o-plan-nazev">{k.nazev}</span>
              <span class="o-plan-qcpr">
                {NAZEV_REZIMU[k.rezimQcpr]}, {k.delka} MIN
              </span>
              <span class="o-plan-rozj">{heats === 1 ? '1 ROZJÍŽĎKA' : heats < 5 ? `${heats} ROZJÍŽĎKY` : `${heats} ROZJÍŽDĚK`}</span>
            </div>
          );
        })}
        {s.casStartu && (
          <div class="o-plan-radek vyhlaseni">
            <span class="o-plan-cas">{pricistMinuty(s.casStartu, acc)}</span>
            <span class="o-plan-nazev">VYHLÁŠENÍ VÝSLEDKŮ</span>
            <span />
            <span />
          </div>
        )}
      </div>
    </>
  );
}

function Dlazdice({ s, r, n }: { s: Soutez; r: Rozjizdka; n: number }) {
  const ob = r.obsazeni.find((o) => o.figurina === n);
  const f = figurina(n);
  if (!ob) {
    return (
      <div class={`o-dlazdice volna f-${n}`}>
        <div class="o-dl-hlava">
          <span class="sanitka" />
          <span class="o-dl-cislo">{n}</span>
          <span class="o-dl-barva">{f.nazev}</span>
        </div>
        <div class="o-dl-jmeno">VOLNÁ</div>
      </div>
    );
  }
  const pokus = s.pokusy.find((p) => p.rozjizdkaId === r.id && p.jednotkaId === ob.jednotkaId && p.figurina === n);
  const zverejneno = pokus?.stav === 'zverejneno' && maVysledek(pokus);
  return (
    <div class={`o-dlazdice f-${n} ${zverejneno ? 'vysledek' : ''}`} data-testid={`o-figurina-${n}`}>
      <div class="o-dl-hlava">
        <span class="sanitka" />
        <span class="o-dl-cislo">{n}</span>
        <span class="o-dl-barva">{f.nazev}</span>
      </div>
      <div class="o-dl-jmeno">{jmeno(s, ob.jednotkaId)}</div>
      <div class="o-dl-pata">
        {zverejneno ? (
          <>
            {pokus!.umisteni && (
              <span class="o-dl-misto" data-testid={`o-misto-${n}`}>
                {pokus!.umisteni}.{pokus!.hodnoty.celkem === null ? ' MÍSTO' : ''}
              </span>
            )}
            {pokus!.hodnoty.celkem !== null && (
              <span class="o-dl-skore" data-testid={`o-skore-${n}`}>
                {pokus!.hodnoty.celkem} %
              </span>
            )}
          </>
        ) : pokus?.stav === 'neplatny' ? (
          <span class="o-dl-neplatny">POKUS SE OPAKUJE</span>
        ) : pokus?.stav === 'nenastoupil' ? (
          <span class="o-dl-neplatny">NENASTOUPIL</span>
        ) : null}
      </div>
    </div>
  );
}

function RozjizdkaPohled({ s, z, ted }: { s: Soutez; z: Zobrazeni; ted: number }) {
  const r = z.rozjizdka;
  if (!r) return <Cekame s={s} z={z} ted={ted} />;
  const kolo = s.kola.find((k) => k.id === r.koloId);
  const podtitul = `${NAZEV_REZIMU[r.rezimQcpr]}, ${r.delka} ${r.delka === 1 ? 'MINUTA' : r.delka <= 4 ? 'MINUTY' : 'MINUT'}`;
  const titul = r.typ === 'shoda' ? `${kolo?.nazev ?? ''}: ${r.nazev}` : r.nazev;
  return (
    <>
      <Hlava s={s} titul={titul} podtitul={podtitul} ted={ted} />
      <div class={`o-rozjizdka ${r.rezimQcpr}`}>
        {!rozjizdkaHotova(s, r) && (
          <div class="o-spolecny-cas">
            <Probiha />
          </div>
        )}
        <div class="o-dlazdice-mrizka">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <Dlazdice key={n} s={s} r={r} n={n} />
          ))}
        </div>
      </div>
      {z.naRade && (
        <div class="o-na-rade">
          <span class="o-na-rade-titul">NA ŘADĚ</span>
          <span class="o-na-rade-nazev">{z.naRade.nazev}</span>
          <span class="o-na-rade-jmena">
            {[...z.naRade.obsazeni]
              .sort((a, b) => a.figurina - b.figurina)
              .map((o) => (
                <span key={o.figurina} class={`o-na-rade-jm f-${o.figurina}`}>
                  <span class="o-tecka" />
                  {jmeno(s, o.jednotkaId)}
                </span>
              ))}
          </span>
        </div>
      )}
    </>
  );
}

function rozmerTabulky(pocet: number): { sloupcu: number; radku: number; vel: string } {
  if (pocet <= 6) return { sloupcu: 1, radku: Math.max(pocet, 1), vel: 'xl' };
  if (pocet <= 9) return { sloupcu: 1, radku: pocet, vel: 'l' };
  if (pocet <= 12) return { sloupcu: 1, radku: pocet, vel: 'm' };
  if (pocet <= 24) return { sloupcu: 2, radku: Math.ceil(pocet / 2), vel: 'm' };
  return { sloupcu: 3, radku: Math.ceil(pocet / 3), vel: 's' };
}

function VysledkyPohled({ s, z, ted }: { s: Soutez; z: Zobrazeni; ted: number }) {
  const kolo = z.kolo;
  if (!kolo) return <Cekame s={s} z={z} ted={ted} />;
  const pk = poradiKola(s, kolo);
  const hranice = hranicePostupu(s, kolo);
  const liga = s.plan?.format === 'liga';
  const t = liga && kolo.stav === 'uzavreno' ? tabulkaLigy(s) : null;
  const vice = pk.skupiny.length > 1;
  const relevantni = pk.skupiny.flatMap((g) => g.shody.filter((o) => o.relevantni));
  return (
    <>
      <Hlava s={s} titul={`VÝSLEDKY: ${kolo.nazev}`} podtitul={kolo.stav === 'uzavreno' ? 'KONEČNÉ VÝSLEDKY KOLA' : 'PRŮBĚŽNÉ VÝSLEDKY'} ted={ted} />
      <div class={`o-vysledky ${vice || t ? 'vedle' : ''} ${pk.skupiny.length >= 4 ? 'ctyri' : ''} ${relevantni.length > 0 ? 'se-shodou' : ''}`}>
        {pk.skupiny.map((g, gi) => {
          const radky = [...g.radky].sort((a, b) => a.pozice - b.pozice);
          const pocet = radky.length + g.bezVysledku.length;
          const rm = vice || t ? { sloupcu: 1, radku: Math.max(pocet, 1), vel: pocet > 9 ? 's' : pocet > 6 || pk.skupiny.length >= 4 ? 'm' : 'l' } : rozmerTabulky(pocet);
          // Pod tabulkou je rámeček shody: menší řádky, ať se vejde obojí.
          if (relevantni.length > 0) rm.vel = rm.vel === 'xl' ? 'l' : rm.vel === 'l' ? 'm' : rm.radku > 12 ? 'xs' : 's';
          return (
            <section key={gi} class="o-skupina">
              {(vice || kolo.druh === 'boj') && <h2>{g.nazev}</h2>}
              <div class={`o-tabulka vel-${rm.vel}`} style={{ gridTemplateRows: `repeat(${rm.radku}, auto)`, gridTemplateColumns: `repeat(${rm.sloupcu}, 1fr)` }}>
                {radky.map((r, idx) => {
                  const shoda = g.shody.find((o) => o.jednotky.includes(r.jednotkaId) && o.relevantni);
                  // Pod čarou: když je výsledek skupiny jistý, ukaž, kam jednotka jde, nebo ji přeškrtni.
                  const jiste = skupinaJista(s, kolo, g);
                  const osud = hranice !== null && r.pozice >= hranice && jiste ? osudVKole(s, kolo, r.pozice) : null;
                  return (
                    <div
                      key={r.jednotkaId}
                      class={`o-radek ${hranice !== null && idx === hranice - 1 ? 'hranice' : ''} ${(hranice !== null && r.pozice < hranice && !shoda) || osud?.stav === 'postup' ? 'postup' : ''} ${osud?.stav === 'ven' ? 'ven' : ''} ${osud?.stav === 'jinam' ? 'jinam' : ''}`}
                      data-testid="o-radek"
                    >
                      <span class="o-misto">{r.misto}.</span>
                      <span class="o-jmeno">{jmeno(s, r.jednotkaId)}</span>
                      {shoda && <span class="o-shoda-znak">SHODA</span>}
                      {osud?.stitek && !vice && <span class="o-stitek">{osud.stitek}</span>}
                      <span class="o-skore">{r.nenastoupil ? 'NENASTOUPIL' : r.skore === null ? '' : `${r.skore} %`}</span>
                    </div>
                  );
                })}
                {g.bezVysledku.map((id) => (
                  <div key={id} class="o-radek ceka">
                    <span class="o-misto" />
                    <span class="o-jmeno">{jmeno(s, id)}</span>
                    <span class="o-skore">ČEKÁ</span>
                  </div>
                ))}
              </div>
              {vice && <PodCarou s={s} kolo={kolo} radky={radky} hranice={hranice} jiste={skupinaJista(s, kolo, g)} />}
            </section>
          );
        })}
        {t && (
          <section class="o-skupina">
            <h2>CELKOVÉ POŘADÍ LIGY</h2>
            <div class={`o-tabulka vel-${t.radky.length > 10 ? 'm' : 'l'}`} style={{ gridTemplateRows: `repeat(${t.radky.length}, auto)` }}>
              {t.radky.map((r) => (
                <div key={r.jednotkaId} class="o-radek">
                  <span class="o-misto">{r.misto}.</span>
                  <span class="o-jmeno">{jmeno(s, r.jednotkaId)}</span>
                  <span class="o-skore">{r.body} B</span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
      {relevantni.length > 0 && (
        <div class="o-shody">
          {relevantni.map((o) => {
            const h = hodnotyProShodu(s, o, o.jednotky);
            return (
              <div key={o.klic + o.jednotky.join()} class="o-shoda">
                <div class="o-shoda-titul">SHODA, ROZHODNE LEKTOR</div>
                <table>
                  <thead>
                    <tr>
                      <th />
                      {POLE.map((p) => (
                        <th key={p}>{KRATKY_NAZEV_POLE[p]}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {o.jednotky.map((id) => (
                      <tr key={id}>
                        <td class="o-shoda-jm">{jmeno(s, id)}</td>
                        {POLE.map((p) => (
                          <td key={p}>{h[id]?.[p] ?? ''}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

/** Pod čarou u více skupin vedle sebe: kam jdou místa pod hranicí („5. A 6. MÍSTO: BOJ O POSTUP“). */
function PodCarou({ s, kolo, radky, hranice, jiste }: { s: Soutez; kolo: Kolo; radky: { pozice: number; misto: number }[]; hranice: number | null; jiste: boolean }) {
  if (hranice === null || !jiste) return null;
  const podle = new Map<string, number[]>();
  for (const r of radky) {
    if (r.pozice < hranice) continue;
    const o = osudVKole(s, kolo, r.pozice);
    if ((o.stav === 'jinam' || o.stav === 'postup') && o.stitek) podle.set(o.stitek, [...(podle.get(o.stitek) ?? []), r.misto]);
  }
  if (podle.size === 0) return null;
  const mista = (m: number[]) => {
    const u = [...new Set(m)].sort((a, b) => a - b);
    // Tři a víc jednotek (i se sdíleným místem) jsou rozsah: 4., 4. a 6. je „4. AŽ 6.“.
    if (m.length >= 3 && u.length >= 2) return `${u[0]}. AŽ ${u[u.length - 1]}.`;
    return u.length === 1 ? `${u[0]}.` : u.length === 2 ? `${u[0]}. A ${u[1]}.` : `${u[0]}. AŽ ${u[u.length - 1]}.`;
  };
  return (
    <div class="o-pod-carou" data-testid="o-pod-carou">
      {[...podle].map(([stitek, m]) => (
        <span key={stitek}>
          {mista(m)} MÍSTO: {stitek}
        </span>
      ))}
    </div>
  );
}

const POSTUP_DO: Partial<Record<Kolo['druh'], string>> = {
  boj: 'POSTUPUJÍ DO BOJŮ O POSTUP',
  rozstrel: 'POSTUPUJÍ DO ROZSTŘELŮ',
  semi: 'POSTUPUJÍ DO SEMIFINÁLE',
  male: 'POSTUPUJÍ DO MALÉHO FINÁLE',
  finale: 'POSTUPUJÍ DO FINÁLE',
};

/** Nadpis po kole: liga a 2. pokus kvalifikace název dalšího kola, vyřazovací formát kam se postupuje. */
function titulPostupu(s: Soutez, dalsi: Kolo): string {
  if (s.plan?.format === 'liga' || dalsi.druh === 'kval2') return dalsi.nazev;
  return POSTUP_DO[dalsi.druh] ?? dalsi.nazev;
}

function PostupujiciPohled({ s, z, ted }: { s: Soutez; z: Zobrazeni; ted: number }) {
  const dalsi = dalsiKolo(s);
  if (!dalsi) return <Cekame s={s} z={z} ted={ted} />;
  const sl = slozeniKola(s, dalsi);
  const skupiny = sl.potrebujeLos ? [sl.kandidatiLosu] : sl.skupiny.length > 0 ? sl.skupiny : [sl.jednotky];
  const kFigurinam = sl.ok && !sl.potrebujeLos && dalsi.druh !== 'kval2';
  const podtitul = sl.potrebujeLos
    ? 'SEMIFINÁLE SE BUDE LOSOVAT'
    : kFigurinam
      ? s.rezim === 'tymy' ? 'ROZDĚLENÍ TÝMŮ K FIGURÍNÁM' : 'ROZDĚLENÍ SOUTĚŽÍCÍCH K FIGURÍNÁM'
      : undefined;
  return (
    <>
      <Hlava s={s} titul={titulPostupu(s, dalsi)} podtitul={podtitul} ted={ted} />
      <div class={`o-postup sloupcu-${Math.min(skupiny.length, 4)}`}>
        {skupiny.map((g, i) => (
          <section key={i} class="o-postup-skupina" style={{ animationDelay: `${i * 0.25}s` }}>
            {(skupiny.length > 1 || dalsi.druh === 'boj') && <h2>{nazevSkupiny(s, dalsi, i)}</h2>}
            <ul>
              {g.map((id, j) => (
                <li key={id} style={{ animationDelay: `${i * 0.25 + j * 0.08}s` }}>
                  {kFigurinam ? <Sanitka cislo={(j % 6) + 1} /> : <span class="o-cislo">{cislo(s, id)}</span>}
                  <span>{kFigurinam ? jmeno(s, id) : jmenoBezCisla(s, id)}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      {!sl.ok && !sl.potrebujeLos && <div class="o-poznamka">ČEKÁME NA ROZHODNUTÍ LEKTORA</div>}
    </>
  );
}

function RozstrelPohled({ s, z, ted }: { s: Soutez; z: Zobrazeni; ted: number }) {
  const v = cerstvyVysledekRozstrelu(s, ted);
  if (!v) return <Cekame s={s} z={z} ted={ted} />;
  return (
    <>
      <Hlava s={s} titul="VÝSLEDEK ROZSTŘELU ZE SHODY" podtitul={v.kolo?.nazev} ted={ted} />
      <div class="o-postup sloupcu-1 o-rozstrel" data-testid="o-vysledek-rozstrelu">
        <section class="o-postup-skupina">
          <ul>
            {v.radky.map((r, j) => (
              <li key={r.id} style={{ animationDelay: `${j * 0.15}s` }}>
                <span class="o-cislo">{r.misto}.</span>
                <span class="o-rozstrel-jmeno">{jmeno(s, r.id)}</span>
                {r.celkem !== null && <span class="o-rozstrel-skore">{r.celkem} %</span>}
                {r.dale && <span class="o-rozstrel-dale">{r.dale}</span>}
              </li>
            ))}
          </ul>
        </section>
      </div>
      {v.znovuShoda && <div class="o-poznamka">ZNOVU SHODA, ROZHODNE LEKTOR</div>}
    </>
  );
}

const ANIMACE_LOSU_MS = 5000;

function michej<T>(pole: T[], semeno: number): T[] {
  const a = [...pole];
  let x = semeno || 1;
  for (let i = a.length - 1; i > 0; i--) {
    x = (x * 1103515245 + 12345) & 0x7fffffff;
    const j = x % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function LosPohled({ s, ted }: { s: Soutez; ted: number }) {
  const semi = aktivniKola(s).find((k) => k.druh === 'semi') ?? null;
  const los = semi ? s.losy.find((l) => l.koloId === semi.id) : null;
  if (!semi || !los) {
    const kand = semi ? slozeniKola(s, semi).kandidatiLosu : [];
    return (
      <>
        <Hlava s={s} titul="LOSOVÁNÍ SEMIFINÁLE" ted={ted} />
        <div class="o-postup sloupcu-1">
          <section class="o-postup-skupina">
            <h2>DO LOSOVÁNÍ JDOU</h2>
            <ul>
              {kand.map((id) => (
                <li key={id}>
                  <span class="o-cislo">{cislo(s, id)}</span>
                  <span>{jmenoBezCisla(s, id)}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </>
    );
  }
  const od = s.obrazovka.losOd ?? 0;
  const uplynulo = ted - od;
  const animace = uplynulo >= 0 && uplynulo < ANIMACE_LOSU_MS && los.zpusob === 'los';
  const vsichni = los.skupiny.flat();
  const zamichane = animace ? michej(vsichni, Math.floor(uplynulo / 120) + 7) : null;
  let idx = 0;
  return (
    <>
      <Hlava s={s} titul={los.zpusob === 'los' ? 'LOSOVÁNÍ SEMIFINÁLE' : 'ROZDĚLENÍ DO SEMIFINÁLE'} podtitul={los.uzamceno ? 'LOS JE UZAMČEN' : los.zpusob === 'had' ? (s.plan?.format === 'k24' ? 'PODLE POŘADÍ V KVALIFIKACI' : 'PODLE POŘADÍ V ROZSTŘELECH') : undefined} ted={ted} />
      <div class={`o-postup sloupcu-${los.skupiny.length} ${animace ? 'losuje' : 'odhaleno'}`}>
        {los.skupiny.map((g, i) => (
          <section key={i} class="o-postup-skupina">
            <h2>SEMIFINÁLE {i + 1}</h2>
            <ul>
              {g.map((id, j) => {
                const zobraz = zamichane ? zamichane[idx++ % zamichane.length] : id;
                return (
                  <li key={j} class={animace ? 'tocime' : ''} style={animace ? undefined : { animationDelay: `${(j * los.skupiny.length + i) * 0.18}s` }}>
                    {!animace && <Sanitka cislo={j + 1} />}
                    <span>{jmeno(s, zobraz)}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

/** První krok vyhlášení: 7. místo a další najednou, bez procent (místa vznikají v různých kolech). */
function ZbytekPoradi({ s, ted, radky }: { s: Soutez; ted: number; radky: ReturnType<typeof konecnePoradi> }) {
  const sloupcu = radky.length <= 9 ? 1 : radky.length <= 18 ? 2 : 3;
  const vSloupci = Math.ceil(radky.length / sloupcu);
  return (
    <>
      <Hlava s={s} titul="KONEČNÉ POŘADÍ" podtitul={rozsahMist(radky[0].misto, radky[radky.length - 1].misto)} ted={ted} />
      <div
        class={`o-zbytek ${vSloupci > 9 ? 'hustsi' : ''} sloupcu-${sloupcu}`}
        style={{ gridTemplateRows: `repeat(${vSloupci}, auto)` }}
        data-testid="o-zbytek"
      >
        {radky.map((r, i) => (
          <div key={r.jednotkaId} class="o-zbytek-radek" style={{ animationDelay: `${Math.round(i * Math.min(60, 900 / radky.length))}ms` }} data-testid="o-zbytek-radek">
            <span class="o-zbytek-misto">{r.misto}.</span>
            <span class="o-zbytek-jmeno">{jmeno(s, r.jednotkaId)}</span>
          </div>
        ))}
      </div>
    </>
  );
}

function KonecnePohled({ s, ted }: { s: Soutez; ted: number }) {
  const kon = konecnePoradi(s);
  const n = Math.min(6, kon.length);
  const v = stavVyhlaseni(n, s.obrazovka.odhaleno, kon.length);
  if (v.pohled === 'zbytek') return <ZbytekPoradi s={s} ted={ted} radky={kon.slice(n)} />;
  if (v.pohled === 'stupne') return <StupneVitezu s={s} ted={ted} radky={kon.slice(0, v.naStupnich)} odkryto={v.odkrytoStupne} />;
  const top = kon.slice(0, n);
  const odhaleno = v.odkrytoTabulka;
  const liga = s.plan?.format === 'liga';
  return (
    <>
      <Hlava s={s} titul="KONEČNÉ POŘADÍ" podtitul={s.nazev} ted={ted} />
      <div class="o-konecne">
        {top.map((r, i) => {
          const bedna = i < NA_STUPNICH;
          const videt = !bedna && i >= n - odhaleno;
          const posledni = videt && i === n - odhaleno;
          return (
            <div
              key={r.jednotkaId}
              class={`o-konecne-radek misto-${i + 1} ${bedna ? 'bedna' : ''} ${videt ? 'videt' : 'skryto'} ${posledni ? 'nove' : ''}`}
              data-testid={videt ? 'o-odhaleno' : undefined}
            >
              <span class="o-konecne-misto">{r.misto}.</span>
              <span class="o-konecne-jmeno">{videt ? jmeno(s, r.jednotkaId) : bedna ? 'NA STUPNÍCH VÍTĚZŮ' : ''}</span>
              <span class="o-konecne-skore">{videt ? (liga ? `${r.body} B` : r.skore !== null ? `${r.skore} %` : '') : ''}</span>
            </div>
          );
        })}
      </div>
    </>
  );
}

/** Konfety při odkrytí vítěze: čisté CSS, funguje offline. Pozice jsou pevné, ne náhodné, ať se obrazovka nepřekresluje jinak. */
function Konfety() {
  const barvy = ['#dcef24', '#ffffff', '#c9ced6', '#c98a4b', '#e81685', '#1356c4', '#ff7900', '#079a38'];
  return (
    <div class="o-konfety" aria-hidden="true">
      {Array.from({ length: 90 }, (_, i) => (
        <span
          key={i}
          style={{
            left: `${(i * 37) % 100}%`,
            background: barvy[i % barvy.length],
            animationDelay: `${((i * 53) % 30) / 10}s`,
            animationDuration: `${3.5 + ((i * 17) % 20) / 10}s`,
            transform: `rotate(${(i * 47) % 360}deg)`,
          }}
        />
      ))}
    </div>
  );
}

function StupneVitezu({ s, ted, radky, odkryto }: { s: Soutez; ted: number; radky: ReturnType<typeof konecnePoradi>; odkryto: number }) {
  const { seznam } = useUcastnici(s.id);
  const vitez = odkryto >= radky.length && radky.length > 0;
  // Pořadí na stupních zleva: 2., 1., 3.
  const poradiZleva = [1, 0, 2].filter((i) => i < radky.length);
  const clenove = (jednotkaId: string) => {
    const j = s.jednotky.find((x) => x.id === jednotkaId);
    if (!j || s.rezim !== 'tymy') return [];
    return seradJmena((seznam?.ucastnici ?? []).filter((u) => u.pritomen && u.tym === j.cislo)).map((u) => u.jmeno);
  };
  return (
    <>
      <Hlava s={s} titul="STUPNĚ VÍTĚZŮ" podtitul={s.nazev} ted={ted} />
      <div class="o-stupne" data-testid="o-stupne">
        {poradiZleva.map((i) => {
          const r = radky[i];
          // Odkrývá se od nejnižšího stupně: s 3 místy nejdřív 3., pak 2., pak 1.
          const videt = i >= radky.length - odkryto;
          const lidi = videt ? clenove(r.jednotkaId) : [];
          return (
            <div key={r.jednotkaId} class={`o-stupen misto-${i + 1} ${videt ? 'videt' : 'skryto'}`} data-testid={videt ? `o-stupen-${i + 1}` : undefined}>
              <div class="o-stupen-tym">
                {videt && (
                  <>
                    <div class={`o-stupen-jmeno ${jmeno(s, r.jednotkaId).length > 24 ? 'dlouhe' : ''}`}>{jmeno(s, r.jednotkaId)}</div>
                    {lidi.length > 0 && (
                      <div class={`o-stupen-clenove ${lidi.length > 5 ? 'mnoho' : ''}`}>
                        {lidi.map((x) => (
                          <span key={x}>{x}</span>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
              <div class="o-stupen-blok">{r.misto}</div>
            </div>
          );
        })}
      </div>
      {vitez && (
        <div class="o-zaver" data-testid="o-zaver">
          <div class="o-zaver-titul">GRATULUJEME VÍTĚZŮM, DĚKUJEME VŠEM</div>
          <div class="o-zaver-text">Než dorazí záchranka, o životě rozhoduje ten, kdo stojí vedle. Dnes jste to byli vy.</div>
        </div>
      )}
      {vitez && <Konfety />}
    </>
  );
}

const pocetLidi = (n: number) => `${n} ${n === 1 ? 'ČLOVĚK' : n >= 2 && n <= 4 ? 'LIDÉ' : 'LIDÍ'}`;
const pocetTymu = (n: number) => `${n} ${n === 1 ? 'TÝM' : n >= 2 && n <= 4 ? 'TÝMY' : 'TÝMŮ'}`;

const NA_STRANU_TYMU = 76; // 4 sloupce po 19 řádcích
const STRANA_TYMU_MS = 15000;

/** Jména podle abecedy s číslem týmu, při velkém počtu lidí se stránky střídají. */
function AbecedaPohled({ s, ted }: { s: Soutez; ted: number }) {
  const { seznam } = useUcastnici(s.id);
  const lidi = seradJmena((seznam?.ucastnici ?? []).filter((u) => u.pritomen && u.tym !== null));
  const stran = Math.max(1, Math.ceil(lidi.length / NA_STRANU_TYMU));
  const strana = Math.floor(ted / STRANA_TYMU_MS) % stran;
  const vyrez = lidi.slice(strana * NA_STRANU_TYMU, (strana + 1) * NA_STRANU_TYMU);
  const tymu = new Set(lidi.map((u) => u.tym)).size;
  // Málo lidí: méně řádků a větší písmo, ať je seznam čitelný i zezadu.
  const radku = Math.min(19, Math.max(8, Math.ceil(vyrez.length / 4)));
  const sloupcu = Math.max(1, Math.min(4, Math.ceil(vyrez.length / radku)));
  return (
    <>
      <Hlava s={s} titul="NAJDĚTE SVÉ JMÉNO" podtitul={lidi.length ? `${pocetLidi(lidi.length)}, ${pocetTymu(tymu)}${stran > 1 ? `, STRANA ${strana + 1} Z ${stran}` : ''}` : s.nazev} ted={ted} />
      {lidi.length === 0 ? (
        <div class="o-stred">
          <div class="o-velky-text">TÝMY SE PRÁVĚ MÍCHAJÍ</div>
        </div>
      ) : (
        <div
          class={`o-tymy ${radku <= 12 ? 'velke' : ''}`}
          data-testid="o-tymy"
          style={{ gridTemplateRows: `repeat(${radku}, minmax(0, ${radku <= 12 ? 66 : 42}px))`, gridTemplateColumns: `repeat(${sloupcu}, minmax(0, 1fr))` }}
        >
          {vyrez.map((u) => (
            <div key={u.id} class="o-tymy-radek">
              <span class="o-tymy-jmeno">{u.jmeno}</span>
              <span class="o-tymy-cislo">{u.tym}</span>
            </div>
          ))}
        </div>
      )}
      {stran > 1 && (
        <div class="o-tymy-strany">
          {Array.from({ length: stran }, (_, i) => (
            <span key={i} class={i === strana ? 'aktivni' : ''} />
          ))}
        </div>
      )}
    </>
  );
}

const MEZERA_TYMU = 20;
const HLAVA_DLAZDICE = 100; // pruh, číslo týmu a okraje

/** Rozvržení dlaždic týmů: kolik sloupců a jak velké písmo, aby se všechno vešlo a bylo co největší. */
export function rozvrhTymu(tymu: number, nejvicClenu: number, nejdelsiJmeno: number, w: number, h: number) {
  const mezera = MEZERA_TYMU;
  let nej = { sloupcu: 1, pismo: 0 };
  for (let sloupcu = 1; sloupcu <= Math.min(8, tymu); sloupcu++) {
    const radku = Math.ceil(tymu / sloupcu);
    const sirka = (w - mezera * (sloupcu - 1)) / sloupcu - 36;
    const vyska = (h - mezera * (radku - 1)) / radku - HLAVA_DLAZDICE;
    const pismo = Math.min(vyska / Math.max(1, nejvicClenu) / 1.3, sirka / Math.max(8, nejdelsiJmeno) / 0.56, 44);
    if (pismo > nej.pismo + 0.5) nej = { sloupcu, pismo };
  }
  return { sloupcu: nej.sloupcu, pismo: Math.floor(nej.pismo) };
}

const MIN_PISMO_TYMU = 22;
const STRANA_DLAZDIC_MS = 20000;

/** Najděte svůj tým: dlaždice s číslem týmu a jeho členy. Když se nevejdou čitelně, střídají se dvě strany. */
function TymyPohled({ s, ted }: { s: Soutez; ted: number }) {
  const { seznam } = useUcastnici(s.id);
  const mrizka = useRef<HTMLDivElement>(null);
  const [plocha, setPlocha] = useState({ w: 1792, h: 760 });
  useEffect(() => {
    const el = mrizka.current;
    if (el && (Math.abs(el.clientWidth - plocha.w) > 1 || Math.abs(el.clientHeight - plocha.h) > 1)) setPlocha({ w: el.clientWidth, h: el.clientHeight });
  });
  const lidi = (seznam?.ucastnici ?? []).filter((u) => u.pritomen && u.tym !== null);
  const tymy = s.jednotky
    .map((j) => ({ j, clenove: seradJmena(lidi.filter((u) => u.tym === j.cislo)) }))
    .filter((t) => t.clenove.length > 0);
  const nejvic = Math.max(1, ...tymy.map((t) => t.clenove.length));
  const nejdelsi = Math.max(0, ...lidi.map((u) => u.jmeno.length));
  let stran = 1;
  let r = rozvrhTymu(tymy.length, nejvic, nejdelsi, plocha.w, plocha.h);
  if (r.pismo < MIN_PISMO_TYMU && tymy.length > 8) {
    stran = 2;
    r = rozvrhTymu(Math.ceil(tymy.length / 2), nejvic, nejdelsi, plocha.w, plocha.h);
  }
  const naStranu = Math.ceil(tymy.length / stran);
  const strana = Math.floor(ted / STRANA_DLAZDIC_MS) % stran;
  const vyrez = tymy.slice(strana * naStranu, (strana + 1) * naStranu);
  const radku = Math.max(1, Math.ceil(naStranu / r.sloupcu));
  return (
    <>
      <Hlava
        s={s}
        titul="NAJDĚTE SVŮJ TÝM"
        podtitul={tymy.length ? `${pocetLidi(lidi.length)}, ${pocetTymu(tymy.length)}${stran > 1 ? `, TÝMY ${vyrez[0].j.cislo} AŽ ${vyrez[vyrez.length - 1].j.cislo}` : ''}` : s.nazev}
        ted={ted}
      />
      {tymy.length === 0 ? (
        <div class="o-stred">
          <div class="o-velky-text">TÝMY SE PRÁVĚ MÍCHAJÍ</div>
        </div>
      ) : (
        <div
          class="o-tymdl"
          ref={mrizka}
          data-testid="o-tymy"
          style={{ gridTemplateColumns: `repeat(${r.sloupcu}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${radku}, minmax(0, 1fr))`, '--pismo': `${r.pismo}px` }}
        >
          {vyrez.map(({ j, clenove }) => {
            const vlastni = !/^(tým|soutěžící)\s+\d+$/i.test(j.nazev.trim());
            return (
              <div key={j.id} class="o-tymdl-tym" data-testid={`o-tym-${j.cislo}`}>
                <div class="o-tymdl-hlava">
                  <span class="o-tymdl-cislo">{j.cislo}</span>
                  <span class="o-tymdl-nazev">{vlastni ? j.nazev : 'TÝM'}</span>
                </div>
                <ul class="o-tymdl-clenove">
                  {clenove.map((u) => (
                    <li key={u.id} class="o-tymy-radek">
                      {u.jmeno}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
      {stran > 1 && (
        <div class="o-tymy-strany">
          {Array.from({ length: stran }, (_, i) => (
            <span key={i} class={i === strana ? 'aktivni' : ''} />
          ))}
        </div>
      )}
    </>
  );
}

// ---------- pravidla soutěže ----------

function InfoHloubka() {
  return (
    <svg viewBox="0 0 70 62" aria-hidden="true">
      <rect x="30" y="2" width="10" height="58" fill="none" stroke="#a9b2cf" stroke-width="1.2" />
      <rect x="30" y="34" width="10" height="12" fill="#dcef24" />
      <line x1="40" y1="34" x2="48" y2="34" stroke="#dcef24" stroke-width="1.2" />
      <line x1="40" y1="46" x2="48" y2="46" stroke="#dcef24" stroke-width="1.2" />
      <text x="50" y="38" fill="#fff" font-size="10" font-family="Saira" font-weight="800">5</text>
      <text x="50" y="50" fill="#fff" font-size="10" font-family="Saira" font-weight="800">6</text>
      <path d="M14 6 v22 l-5 -6 M14 28 l5 -6" stroke="#fff" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  );
}
function InfoFrekvence() {
  return (
    <svg viewBox="0 0 90 62" aria-hidden="true">
      <path d="M8 54 A37 37 0 0 1 82 54" fill="none" stroke="#3b4a80" stroke-width="8" />
      <path d="M33 20.5 A37 37 0 0 1 57 20.5" fill="none" stroke="#dcef24" stroke-width="8" />
      <line x1="45" y1="54" x2="50" y2="24" stroke="#fff" stroke-width="2.2" stroke-linecap="round" />
      <circle cx="45" cy="54" r="3.4" fill="#fff" />
    </svg>
  );
}
function InfoUvolneni() {
  return (
    <svg viewBox="0 0 70 62" aria-hidden="true">
      <path d="M8 46 Q35 22 62 46" fill="none" stroke="#fff" stroke-width="2.2" />
      <path d="M8 54 Q35 40 62 54" fill="none" stroke="#5a678f" stroke-width="2" stroke-dasharray="3 3" />
      <path d="M35 30 v-24 l-6 7 M35 6 l6 7" stroke="#dcef24" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  );
}
function InfoPoloha() {
  return (
    <svg viewBox="0 0 70 62" aria-hidden="true">
      <circle cx="35" cy="9" r="7" fill="none" stroke="#a9b2cf" stroke-width="1.6" />
      <path d="M18 60 V26 Q18 18 26 18 H44 Q52 18 52 26 V60" fill="none" stroke="#a9b2cf" stroke-width="1.6" />
      <line x1="35" y1="20" x2="35" y2="44" stroke="#5a678f" stroke-width="2" />
      <circle cx="35" cy="38" r="6" fill="#dcef24" />
    </svg>
  );
}

const PARAMETRY = [
  { nazev: 'HLOUBKA', hodnota: '5 AŽ 6 CM', obr: InfoHloubka },
  { nazev: 'FREKVENCE', hodnota: '100 AŽ 120 / MIN', obr: InfoFrekvence },
  { nazev: 'UVOLNĚNÍ', hodnota: 'ÚPLNÉ', obr: InfoUvolneni },
  { nazev: 'POLOHA RUKOU', hodnota: 'STŘED HRUDNÍKU', obr: InfoPoloha },
];

function PravidlaPohled({ s }: { s: Soutez }) {
  const tymy = s.rezim === 'tymy';
  const zastavky = osaPravidel(s);
  // Dlouhá liga (8 a víc kol) se na jeden řádek nevejde: první kolo, kolik kol je mezi, a poslední dvě.
  const osa: ({ id: string; nazev: string; druh: string; cas: string | null } | null)[] =
    zastavky.length > 7 ? [zastavky[0], null, ...zastavky.slice(-2)] : zastavky;
  const mezi = zastavky.length - 3;
  return (
    <div class="o-pravidla" data-testid="o-pravidla">
      <div class="o-pravidla-hlava">
        <Logo />
        <span class="o-pravidla-stitek">PRAVIDLA SOUTĚŽE</span>
      </div>
      <h1 class="o-pravidla-claim">
        VYHRÁVÁ {tymy ? 'TÝM' : 'HRÁČ'} S <em>NEJPŘESNĚJŠÍ</em> MASÁŽÍ
      </h1>
      <p class="o-pravidla-perex">Nejde o rychlost ani o sílu. Figurína měří každé stlačení.</p>
      <div class="o-pravidla-parametry">
        {PARAMETRY.map((p) => (
          <div key={p.nazev} class="o-parametr">
            <p.obr />
            <span class="o-parametr-nazev">{p.nazev}</span>
            <span class="o-parametr-hodnota">{p.hodnota}</span>
          </div>
        ))}
      </div>
      <div class="o-pravidla-pauza">
        <span class="o-pravidla-pauza-titul">{tymy ? 'NEPŘERUŠUJTE MASÁŽ, STŘÍDEJTE SE RYCHLE' : 'NEPŘERUŠUJTE MASÁŽ'}</span>
        <span class="o-pravidla-pauza-text">Každá pauza snižuje účinnost resuscitace i vaše skóre.</span>
      </div>
      <div class="o-pravidla-pata">
        {zastavky.length > 0 && (
          <div class="o-pravidla-osa" data-testid="o-pravidla-osa">
            {osa.map((k, i) => (
              <Fragment key={k?.id ?? 'mezi'}>
                {i > 0 && <span class="o-osa-cara" />}
                {k ? (
                  <span class={`o-osa-kolo ${k.druh === 'finale' ? 'finale' : ''}`}>
                    {k.cas && <span class="o-osa-cas">{k.cas}</span>}
                    {k.nazev}
                  </span>
                ) : (
                  <span class="o-osa-kolo">+ {mezi} {mezi < 5 ? 'KOLA' : 'KOL'}</span>
                )}
              </Fragment>
            ))}
          </div>
        )}
        <div class="o-pravidla-shoda">
          <em>SHODA?</em> Hloubka, uvolnění, frekvence, poloha rukou. Pak rozstřel 1 min.
        </div>
      </div>
    </div>
  );
}

// ---------- pavouk ----------

function UcastnikRadek({ s, u }: { s: Soutez; u: UcastnikPavouka }) {
  return (
    <div class={`o-pv-radek ${u.stav}`} data-testid="o-pv-radek" data-stav={u.stav}>
      <span class={`o-pv-pruh ${u.figurina && u.stav !== 'ven' ? `f-${u.figurina}` : ''}`} />
      {u.misto !== null && <span class="o-pv-misto">{u.misto}.</span>}
      <span class="o-pv-jmeno">{jmeno(s, u.id)}</span>
      {u.stitek && <span class="o-pv-stitek">{u.stitek}</span>}
      {u.skore !== null && <span class="o-pv-skore">{u.skore} %</span>}
    </div>
  );
}

function UcastnikCip({ s, u }: { s: Soutez; u: UcastnikPavouka }) {
  return (
    <span class={`o-pv-cip ${u.stav} ${u.figurina && u.stav !== 'ven' ? `f-${u.figurina}` : ''}`} data-testid="o-pv-radek" data-stav={u.stav} title={jmeno(s, u.id)}>
      {cislo(s, u.id)}
    </span>
  );
}

function SloupecPohled({ s, sl, kompaktni, velikost }: { s: Soutez; sl: SloupecPavouka; kompaktni: boolean; velikost: string }) {
  return (
    <section class={`o-pv-sloupec ${sl.cil ? 'cil' : ''} ${sl.stav} ${kompaktni ? 'kompaktni' : ''} vel-${velikost}`} data-testid={`o-pv-${sl.druh}`}>
      <header class="o-pv-hlava">
        <span class="o-pv-nazev">{sl.nazev}</span>
        <span class={`o-pv-cas ${sl.stav}`}>{sl.stav === 'uzavreno' ? 'HOTOVO' : sl.stav === 'pripraveno' ? 'TEĎ' : sl.cas ?? ''}</span>
      </header>
      <div class="o-pv-skupiny">
        {sl.skupiny.map((g, i) => (
          <div key={i} class="o-pv-skupina">
            {g.nazev && <div class="o-pv-skupina-nazev">{g.nazev}</div>}
            {kompaktni ? (
              <div class="o-pv-cipy">
                {g.ucastnici.map((u) => (
                  <UcastnikCip key={u.id} s={s} u={u} />
                ))}
                {Array.from({ length: g.volnych }, (_, j) => (
                  <span key={`v${j}`} class="o-pv-cip volno" />
                ))}
              </div>
            ) : (
              <>
                {g.ucastnici.map((u) => (
                  <UcastnikRadek key={u.id} s={s} u={u} />
                ))}
                {g.volnych > 0 && <div class="o-pv-volno">{g.volnych} {g.volnych === 1 ? 'MÍSTO' : g.volnych <= 4 ? 'MÍSTA' : 'MÍST'}</div>}
              </>
            )}
          </div>
        ))}
      </div>
      {sl.poznamka && <div class="o-pv-poznamka">{sl.poznamka}</div>}
    </section>
  );
}

/** Nad kolik jednotek ve sloupci se místo řádků se jmény ukazují čipy s čísly. */
const PAVOUK_RADKU_MAX = 18;

function PavoukPohled({ s, ted, druh }: { s: Soutez; ted: number; druh: 'hlavni' | 'male' }) {
  const p = pavouk(s, druh) ?? (druh === 'male' ? pavouk(s, 'hlavni') : null);
  if (!p || p.sloupce.length === 0) return <PlanSouteze s={s} ted={ted} />;
  const bojHotovy = s.kola.some((k) => k.druh === 'boj' && k.stav === 'uzavreno');
  const pocty = p.sloupce.map((sl) => sl.skupiny.reduce((a, g) => a + Math.max(g.ucastnici.length, g.volnych), 0));
  const kompaktni = pocty.map((n) => n > PAVOUK_RADKU_MAX);
  const nejvic = Math.max(1, ...pocty.filter((_, i) => !kompaktni[i]));
  const velikost = nejvic <= 6 ? 'xl' : nejvic <= 9 ? 'l' : nejvic <= 13 ? 'm' : 's';
  const sablona = p.sloupce.map((_, i) => (kompaktni[i] ? 'minmax(0, 0.85fr)' : 'minmax(0, 1fr)')).join(' 56px ');
  const barevneCipy = p.sloupce.some((sl, i) => kompaktni[i] && sl.skupiny.some((g) => g.ucastnici.some((u) => u.figurina !== null && u.stav !== 'ven')));
  const stavyCipu = new Set(p.sloupce.filter((_, i) => kompaktni[i]).flatMap((sl) => sl.skupiny.flatMap((g) => g.ucastnici.map((u) => u.stav))));
  return (
    <>
      <Hlava s={s} titul={p.titul} podtitul={s.nazev} ted={ted} />
      <div class={`o-pavouk sloupcu-${p.sloupce.length}`} style={{ gridTemplateColumns: sablona }} data-testid="o-pavouk">
        {p.sloupce.map((sl, i) => (
          <Fragment key={sl.koloId}>
            {i > 0 && (
              <div class="o-pv-sipka" aria-hidden="true">
                <svg viewBox="0 0 24 48">
                  <path d="M4 4 L20 24 L4 44" fill="none" stroke="#dcef24" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </div>
            )}
            <SloupecPohled s={s} sl={sl} kompaktni={kompaktni[i]} velikost={velikost} />
          </Fragment>
        ))}
      </div>
      {kompaktni.some((x) => x) && (
        <div class="o-pv-legenda" data-testid="o-pv-legenda">
          <span>
            <span class={`o-pv-cip hraje ${barevneCipy ? 'f-2' : ''}`}>12</span> {s.rezim === 'tymy' ? 'ČÍSLO TÝMU' : 'ČÍSLO SOUTĚŽÍCÍHO'}
          </span>
          {stavyCipu.has('ven') && (
            <span>
              <span class="o-pv-cip ven">12</span> V SOUTĚŽI SKONČIL
            </span>
          )}
          {stavyCipu.has('jinam') && (
            <span>
              <span class="o-pv-cip jinam">12</span> {bojHotovy ? 'HRÁL BOJ O POSTUP' : 'HRAJE BOJ O POSTUP'}
            </span>
          )}
        </div>
      )}
    </>
  );
}

function Zpracovani({ s, ted }: { s: Soutez; ted: number }) {
  return (
    <div class="o-stred">
      <Logo velke />
      <div class="o-velky-text">VÝSLEDKY SE ZPRACOVÁVAJÍ</div>
      <div class="o-tecky">
        <span />
        <span />
        <span />
      </div>
      <div class="o-mensi-text">{s.nazev}</div>
      <div class="o-roh-hodiny">{hodiny(ted)}</div>
    </div>
  );
}

function Cekame({ s, z, ted }: { s: Soutez; z: Zobrazeni; ted: number }) {
  const kolo = z.kolo && z.kolo.stav === 'pripraveno' ? z.kolo : dalsiKolo(s);
  const heats = kolo && kolo.stav === 'pripraveno' ? rozjizdkyKola(s, kolo.id).sort((a, b) => a.cislo - b.cislo) : [];
  if (heats.length === 0) {
    return (
      <div class="o-stred">
        <Logo velke />
        <div class="o-velky-text">{kolo ? 'ČEKÁME NA DALŠÍ KOLO' : 'ČEKÁME NA SOUTĚŽ'}</div>
        {kolo && <div class="o-mensi-text">DALŠÍ: {kolo.nazev}</div>}
        <div class="o-roh-hodiny">{hodiny(ted)}</div>
      </div>
    );
  }
  return (
    <>
      <Hlava s={s} titul={kolo!.nazev} podtitul={`ROZPIS ROZJÍŽDĚK, ${NAZEV_REZIMU[kolo!.rezimQcpr]}, ${kolo!.delka} MIN`} ted={ted} />
      <div class={`o-rozpis pocet-${Math.min(heats.length, 8)}`}>
        {heats.map((r) => (
          <section key={r.id} class="o-rozpis-karta">
            <h2>{r.nazev}{r.delka !== kolo!.delka ? `, ${r.delka} MIN` : ''}</h2>
            <ul>
              {[...r.obsazeni]
                .sort((a, b) => a.figurina - b.figurina)
                .map((o) => (
                  <li key={o.figurina} class={`f-${o.figurina}`}>
                    <span class="o-tecka" />
                    {jmeno(s, o.jednotkaId)}
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

// ---------- hlavní ----------

export function Obrazovka() {
  const { s, nacteno } = useSoutez();
  const ted = useTed(200);
  const meritko = useMeritko();
  useCelaObrazovka();

  let obsah;
  if (!nacteno) obsah = <div class="o-stred" />;
  else if (!s) {
    obsah = (
      <div class="o-stred">
        <Logo velke />
        <div class="o-velky-text">ČEKÁME NA SOUTĚŽ</div>
        <div class="o-roh-hodiny">{hodiny(ted)}</div>
      </div>
    );
  } else {
    const z = urciZobrazeni(s, ted);
    switch (z.rezim) {
      case 'uvod':
        obsah = <Uvod s={s} />;
        break;
      case 'plan':
        obsah = <PlanSouteze s={s} ted={ted} />;
        break;
      case 'rozjizdka':
        obsah = <RozjizdkaPohled s={s} z={z} ted={ted} />;
        break;
      case 'vysledky':
        obsah = <VysledkyPohled s={s} z={z} ted={ted} />;
        break;
      case 'postupujici':
        obsah = <PostupujiciPohled s={s} z={z} ted={ted} />;
        break;
      case 'los':
        obsah = <LosPohled s={s} ted={ted} />;
        break;
      case 'konecne':
        obsah = <KonecnePohled s={s} ted={ted} />;
        break;
      case 'zpracovani':
        obsah = <Zpracovani s={s} ted={ted} />;
        break;
      case 'tymy':
        obsah = <TymyPohled s={s} ted={ted} />;
        break;
      case 'abeceda':
        obsah = <AbecedaPohled s={s} ted={ted} />;
        break;
      case 'shoda':
        obsah = <RozstrelPohled s={s} z={z} ted={ted} />;
        break;
      case 'pravidla':
        obsah = <PravidlaPohled s={s} />;
        break;
      case 'pavouk':
        obsah = <PavoukPohled s={s} ted={ted} druh="hlavni" />;
        break;
      case 'pavoukMale':
        obsah = <PavoukPohled s={s} ted={ted} druh="male" />;
        break;
      default:
        obsah = <Cekame s={s} z={z} ted={ted} />;
    }
    obsah = (
      <div class={`o-rezim o-rezim-${z.rezim}`} data-rezim={z.rezim} key={z.rezim}>
        {obsah}
      </div>
    );
  }

  return (
    <div class="o-okno">
      <div class="o-jeviste" style={{ transform: `translate(-50%, -50%) scale(${meritko})` }} data-testid="jeviste">
        {obsah}
      </div>
    </div>
  );
}
