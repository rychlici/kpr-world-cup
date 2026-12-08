// Veřejná obrazovka pro projektor. Nic neovládá, jen čte uložený stav soutěže.
import { useEffect, useRef, useState } from 'preact/hooks';
import logoBile from '../assets/logo-bile.png';
import { figurina, KRATKY_NAZEV_POLE, NAZEV_REZIMU } from '../core/konstanty';
import { aktivniKola, konecnePoradi, nazevSkupiny, poradiKola, rozjizdkyKola, slozeniKola, tabulkaLigy } from '../core/poradi';
import { hodnotyProShodu } from '../core/prikazy';
import { cerstvyVysledekRozstrelu } from '../core/rozstrel';
import { NA_STUPNICH, stavVyhlaseni } from '../core/vyhlaseni';
import { casovaOsa } from '../core/skluz';
import type { Kolo, Rozjizdka, Soutez } from '../core/types';
import { POLE } from '../core/types';
import { dalsiKolo, hranicePostupu, rozjizdkaHotova, urciZobrazeni, type Zobrazeni } from '../core/zobrazeni';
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
  const zverejneno = pokus?.stav === 'zverejneno' && pokus.hodnoty.celkem !== null;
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
          <span class="o-dl-skore" data-testid={`o-skore-${n}`}>
            {pokus!.hodnoty.celkem} %
          </span>
        ) : pokus?.stav === 'neplatny' ? (
          <span class="o-dl-neplatny">POKUS SE OPAKUJE</span>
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
      <div class={`o-vysledky ${vice || t ? 'vedle' : ''} ${pk.skupiny.length >= 4 ? 'ctyri' : ''}`}>
        {pk.skupiny.map((g, gi) => {
          const radky = [...g.radky].sort((a, b) => a.pozice - b.pozice);
          const pocet = radky.length + g.bezVysledku.length;
          const rm = vice || t ? { sloupcu: 1, radku: Math.max(pocet, 1), vel: pocet > 9 ? 's' : pocet > 6 || pk.skupiny.length >= 4 ? 'm' : 'l' } : rozmerTabulky(pocet);
          return (
            <section key={gi} class="o-skupina">
              {vice && <h2>{g.nazev}</h2>}
              <div class={`o-tabulka vel-${rm.vel}`} style={{ gridTemplateRows: `repeat(${rm.radku}, auto)`, gridTemplateColumns: `repeat(${rm.sloupcu}, 1fr)` }}>
                {radky.map((r) => {
                  const shoda = g.shody.find((o) => o.jednotky.includes(r.jednotkaId) && o.relevantni);
                  return (
                    <div key={r.jednotkaId} class={`o-radek ${hranice !== null && r.pozice === hranice - 1 ? 'hranice' : ''} ${hranice !== null && r.pozice < hranice ? 'postup' : ''}`} data-testid="o-radek">
                      <span class="o-misto">{r.misto}.</span>
                      <span class="o-jmeno">{jmeno(s, r.jednotkaId)}</span>
                      {shoda && <span class="o-shoda-znak">SHODA</span>}
                      <span class="o-skore">{r.skore} %</span>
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
                  <span>{jmeno(s, id)}</span>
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
                  <span>{jmeno(s, id)}</span>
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
      <Hlava s={s} titul={los.zpusob === 'los' ? 'LOSOVÁNÍ SEMIFINÁLE' : 'ROZDĚLENÍ DO SEMIFINÁLE'} podtitul={los.uzamceno ? 'LOS JE UZAMČEN' : los.zpusob === 'had' ? 'PODLE POŘADÍ V KVALIFIKACI' : undefined} ted={ted} />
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

function KonecnePohled({ s, ted }: { s: Soutez; ted: number }) {
  const kon = konecnePoradi(s);
  const n = Math.min(6, kon.length);
  const v = stavVyhlaseni(n, s.obrazovka.odhaleno);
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
                    <div class="o-stupen-jmeno">{jmeno(s, r.jednotkaId)}</div>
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
            <h2>{r.nazev}</h2>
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
