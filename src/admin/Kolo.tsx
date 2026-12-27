import { useEffect, useState } from 'preact/hooks';
import { NAZEV_REZIMU } from '../core/konstanty';
import {
  aktivniKola, chybejiciVysledky, coBlokujeUzavreni, nazevSkupiny, otevreneShody, poradiKola, rozjizdkyKola, slozeniKola, tabulkaLigy, type OtevrenaShoda,
} from '../core/poradi';
import * as P from '../core/prikazy';
import { stavRozjizdky } from '../core/casovac';
import type { Kolo, Rozjizdka, Soutez } from '../core/types';
import { figurina } from '../core/konstanty';
import { aktualniKolo, dalsiKolo, posledniUzavreneKolo } from '../core/zobrazeni';
import { obchod } from '../data/obchod';
import { potvrd } from '../ui/spolecne';
import { akce, oznam } from './akce';
import type { Sekce } from './App';
import { KartaRozjizdky } from './Rozjizdka';
import { KartaShody, VysledekRozstreluKarta } from './Shody';
import { useObchod } from './useObchod';
import { oznaceniId } from '../core/jmena';

const jm = (s: Soutez, id: string) => oznaceniId(s, id);

export function PokynQcpr({ kolo, delka }: { kolo: Kolo; delka: number }) {
  return (
    <div class="qcpr" data-testid="qcpr-pokyn">
      <span>V QCPR NASTAVTE:</span>
      <span class="co">{NAZEV_REZIMU[kolo.rezimQcpr]}</span>
      <span class="delka">{delka} MIN</span>
      <span>{kolo.rezimQcpr === 'trenink' ? 'Start a čas měří jen QCPR. Každý tým začne v QCPR, až je připravený, aplikace nic nespouští.' : 'Start a čas měří jen QCPR. Společný start 3, 2, 1 spusťte v QCPR, aplikace nic nespouští.'}</span>
    </div>
  );
}

/** Která rozjížďka čeká na výsledky: nejdřív ta, která byla vyvolaná jako první, pak první bez výsledků. */
function rozjizdkaNaRade(s: Soutez, rozj: Rozjizdka[]): string | null {
  const ceka = rozj.filter((r) => s.pokusy.some((p) => p.rozjizdkaId === r.id && (p.stav === 'nezadano' || p.stav === 'zadano')));
  const vyvolane = ceka.filter((r) => r.vyvolano !== null && stavRozjizdky(s, r) !== 'DOKONCENO').sort((a, b) => a.vyvolano! - b.vyvolano!);
  return (vyvolane[0] ?? [...ceka].sort((a, b) => a.cislo - b.cislo)[0])?.id ?? null;
}

/** Shoda mezi týmy jedné rozjížďky patří hned pod ni. Shody napříč rozjížďkami jsou pod všemi. */
const shodaVRozjizdce = (x: OtevrenaShoda, r: Rozjizdka) =>
  x.kontext !== 'nasazeni' && x.kontext !== 'semifinale' && x.jednotky.every((id) => r.obsazeni.some((o) => o.jednotkaId === id));

function shodyKola(s: Soutez, kolo: Kolo): OtevrenaShoda[] {
  const vsechny = otevreneShody(s);
  return vsechny.filter((o) => o.koloId === kolo.id || (o.kontext === 'liga' && kolo.druh === 'finale'));
}

export function KoloSekce({ onSekce }: { onSekce: (s: Sekce) => void }) {
  const o = useObchod();
  const s = o.soutez!;
  const kola = aktivniKola(s);
  const vychozi = aktualniKolo(s) ?? dalsiKolo(s) ?? posledniUzavreneKolo(s);
  const [koloId, setKoloId] = useState<string | null>(null);
  // Ručně otevřená (nebo sbalená) rozjížďka. undefined = otevřená je ta, která je na řadě.
  const [rucne, setRucne] = useState<string | null | undefined>(undefined);
  const kolo = kola.find((k) => k.id === koloId) ?? vychozi;

  useEffect(() => {
    // Po uzavření kola přejdi na další.
    if (koloId && kola.find((k) => k.id === koloId)?.stav === 'uzavreno' && vychozi && vychozi.id !== koloId && vychozi.stav !== 'uzavreno') setKoloId(null);
  }, [s.rev]);

  const naRadeId = kolo ? rozjizdkaNaRade(s, rozjizdkyKola(s, kolo.id)) : null;
  useEffect(() => {
    // Jiné kolo nebo další rozjížďka na řadě: otevři ji a ruční volbu zapomeň.
    setRucne(undefined);
  }, [kolo?.id, naRadeId]);
  const otevrenaId = rucne === undefined ? naRadeId : rucne;
  useEffect(() => {
    // Otevřená rozjížďka musí být vidět bez rolování i s názvem, který by jinak zakryl horní pruh.
    // Shoda z právě zveřejněné rozjížďky má přednost, ať ji lektor nepřejede.
    const shoda = rucne === undefined ? document.querySelector('.rozjizdka-obal .shoda') : null;
    const karta = (shoda ?? (otevrenaId ? document.querySelector(`[data-rozjizdka="${otevrenaId}"]`) : null))?.getBoundingClientRect();
    const pruh = document.querySelector('.pruh')?.getBoundingClientRect().height ?? 0;
    if (karta && (karta.top < pruh || karta.bottom > window.innerHeight)) window.scrollBy(0, karta.top - pruh - 6);
  }, [otevrenaId]);

  /** Otevře rozjížďku a skočí do řádku chybějícího výsledku. */
  const otevriPokus = (pokusId: string | null) => {
    const p = s.pokusy.find((x) => x.id === pokusId);
    if (!p) return;
    setRucne(p.rozjizdkaId);
    setTimeout(() => {
      const radek = document.querySelector(`[data-pokus="${p.id}"]`);
      radek?.scrollIntoView({ block: 'center' });
      radek?.querySelector<HTMLInputElement>('input:not(:disabled)')?.focus();
    }, 50);
  };

  if (!s.plan?.potvrzeno) {
    return (
      <div class="karta">
        <h2>Kolo</h2>
        <p>Nejdřív potvrďte plán.</p>
        <button class="tl hlavni" onClick={() => onSekce('plan')}>
          Na plán
        </button>
      </div>
    );
  }
  if (!kolo) return <div class="karta">Žádné kolo.</div>;

  const blokovatVyvolani = s.kontrolaFigurin === null;
  const rozj = rozjizdkyKola(s, kolo.id).sort((a, b) => a.cislo - b.cislo);
  const shody = shodyKola(s, kolo);
  const duvody = kolo.stav === 'pripraveno' ? coBlokujeUzavreni(s, kolo) : [];
  const chybi = kolo.stav === 'pripraveno' ? chybejiciVysledky(s, kolo) : [];
  const rozjIdsKola = new Set(s.rozjizdky.filter((r) => r.koloId === kolo.id).map((r) => r.id));
  const bezVysledku = kolo.stav === 'pripraveno' && !s.pokusy.some((p) => rozjIdsKola.has(p.rozjizdkaId) && p.stav !== 'nezadano');
  const nezverejnene = s.pokusy.filter((p) => rozjIdsKola.has(p.rozjizdkaId) && p.stav === 'zadano');
  const neshodyInfo = kolo.stav !== 'planovano' && s.plan.format !== 'liga'
    ? poradiKola(s, kolo).skupiny.flatMap((g) => g.shody.filter((x) => !x.relevantni && g.kompletni))
    : [];

  const maleCeka = kolo.druh === 'finale' ? kola.find((k) => k.druh === 'male' && k.stav !== 'uzavreno') : undefined;
  const finaleCeka = kolo.druh === 'male' && kolo.stav !== 'uzavreno' ? kola.find((k) => k.druh === 'finale' && k.stav !== 'uzavreno') : undefined;

  return (
    <>
      <div class="radek" style="margin-bottom:10px" role="tablist">
        {kola.map((k) => (
          <button
            key={k.id}
            class={`tl male ${k.id === kolo.id ? 'tmave' : ''}`}
            onClick={() => {
              setKoloId(k.id);
            }}
          >
            {k.nazev}
            {k.stav === 'uzavreno' ? ' (uzavřeno)' : ''}
          </button>
        ))}
      </div>

      {!s.zahajeno && (
        <div class="zprava varovani radek mezera">
          Soutěž ještě není zahájená. Zahajte ji se začátkem úvodu, aby aplikace měřila skluz.
          <button class="tl male tmave" onClick={() => akce((x, c) => P.zahajSoutez(x, c))} data-testid="zahajit-kolo">
            Zahájit soutěž
          </button>
        </div>
      )}

      <PokynQcpr kolo={kolo} delka={rozj.find((r) => r.id === otevrenaId && r.typ === 'opravna')?.delka ?? kolo.delka} />

      <VysledekRozstreluKarta s={s} />

      {s.kola.filter((k) => k.zruseno).map((k) => (
        <div key={k.id} class="zprava varovani radek mezera" data-testid="male-zrusene">
          <span>
            <b>{k.nazev} je zrušené</b> ({k.zruseno!.duvod}). Jeho výsledky se nezveřejní, místa za finále určí kvalifikace.
          </span>
          {!(s.ukonceno && s.obrazovka.odhaleno > 0) && (
            <button class="tl male" disabled={o.jenCteni} data-testid="vratit-male" onClick={() => akce((x, c) => P.vratMaleFinale(x, c, k.id), { hotovo: 'Malé finále je zpět v soutěži.' })}>
              Vrátit malé finále
            </button>
          )}
        </div>
      ))}

      {maleCeka && (
        <div class="zprava info radek mezera" data-testid="male-ceka">
          Malé finále ještě není uzavřené. Finále na něj nečeká, soutěž ale skončí, až ho uzavřete nebo zrušíte.
          <button class="tl male tmave" onClick={() => setKoloId(maleCeka.id)}>
            Na malé finále
          </button>
        </div>
      )}

      {kolo.stav === 'planovano' && <PripravaKola s={s} kolo={kolo} />}

      {kolo.stav !== 'planovano' && blokovatVyvolani && (
        <div class="karta" style="border:3px solid var(--limetka)">
          <h3>Kontrolní bod před první rozjížďkou</h3>
          <p>
            Figuríny jsou v aplikaci QCPR připojené postupně v pořadí 1 až 6, takže čísla v QCPR sedí s cedulemi a s obrazovkou. Barvy v QCPR sedí s cedulemi.
          </p>
          <button class="tl hlavni" disabled={o.jenCteni} onClick={() => akce((x, c) => P.potvrdKontroluFigurin(x, c))} data-testid="kontrola-figurin">
            Potvrzuji, figuríny 1 až 6 sedí
          </button>
        </div>
      )}

      {kolo.druh === 'semi' && kolo.stav === 'pripraveno' && <ResetLosu s={s} kolo={kolo} />}

      {rozj.map((r) => (
        <div key={r.id} class="rozjizdka-obal">
          <KartaRozjizdky s={s} r={r} otevrena={otevrenaId === r.id} onPrepnout={() => setRucne(otevrenaId === r.id ? null : r.id)} blokovatVyvolani={blokovatVyvolani} />
          {shody.filter((x) => shodaVRozjizdce(x, r)).map((x) => (
            <KartaShody key={x.klic + x.jednotky.join()} s={s} o={x} />
          ))}
        </div>
      ))}

      {shody.filter((x) => !rozj.some((r) => shodaVRozjizdce(x, r))).map((x) => (
        <KartaShody key={x.kontext + x.klic + x.jednotky.join()} s={s} o={x} />
      ))}

      {neshodyInfo.length > 0 && (
        <div class="zprava info">
          Sdílené místo (shoda nemění výsledek, nerozhoduje se):{' '}
          {neshodyInfo.map((x) => x.jednotky.map((id) => jm(s, id)).join(' a ')).join('; ')}.
        </div>
      )}

      {kolo.stav === 'pripraveno' && (
        <div class="karta">
          <div class="radek mezera">
            <div>
              <h3>Uzavření kola</h3>
              {duvody.length > 0 ? (
                <div class="pozn" data-testid="duvody-uzavreni">{duvody.join(' ')}</div>
              ) : (
                <div class="pozn">Všechny výsledky jsou zveřejněné a shody vyřešené.</div>
              )}
              {(chybi.length > 0 || nezverejnene.length > 0) && (
                <ul class="chybi-seznam" data-testid="chybi-seznam">
                  {chybi.map((c) => (
                    <li key={c.jednotkaId}>
                      <b>{jm(s, c.jednotkaId)}</b>
                      {c.pokusId ? `: figurína ${c.figurina} ${figurina(c.figurina!)?.nazev ?? ''}, ${c.rozjizdka}, ${c.stav === 'zadano' ? 'zadáno, nezveřejněno' : 'nezadáno'} ` : ': nemá otevřený pokus '}
                      {c.pokusId && (
                        <button class="tl male tmave" onClick={() => otevriPokus(c.pokusId)} data-testid="otevrit-chybejici">
                          Otevřít zápis
                        </button>
                      )}
                    </li>
                  ))}
                  {nezverejnene.filter((p) => !chybi.some((c) => c.pokusId === p.id)).map((p) => (
                    <li key={p.id}>
                      <b>{jm(s, p.jednotkaId)}</b>: figurína {p.figurina}, {s.rozjizdky.find((r) => r.id === p.rozjizdkaId)?.nazev}, zadáno, nezveřejněno{' '}
                      <button class="tl male tmave" onClick={() => otevriPokus(p.id)}>
                        Otevřít zápis
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <button
              class={`tl velke ${duvody.length === 0 ? 'hlavni' : ''}`}
              disabled={duvody.length > 0 || o.jenCteni}
              data-testid="uzavrit-kolo"
              onClick={async () => {
                const ok = await potvrd({ nadpis: `Uzavřít kolo ${kolo.nazev}?`, text: 'Po uzavření se určí postupující. Opravy výsledků pak půjdou jen do přípravy dalšího kola.', ano: 'Uzavřít kolo' });
                if (ok !== null) await akce((x, c) => P.uzavriKolo(x, c, kolo.id), { hotovo: 'Kolo je uzavřené.' });
              }}
            >
              Uzavřít kolo
            </button>
          </div>
          {duvody.length > 0 && chybi.length > 0 && (
            <div class="radek mezera" style="margin-top:10px;border-top:1px solid var(--seda-2);padding-top:10px">
              <span class="pozn">
                Tým výsledek mít nebude (odstoupil, nedostavil se, nechce dál)? Pořadatel může kolo uzavřít: týmy bez výsledku dostanou NENASTOUPIL a budou v kole pod všemi s výsledkem.
              </span>
              <button
                class="tl nebezpeci"
                disabled={o.jenCteni}
                data-testid="uzavrit-poradatel"
                onClick={async () => {
                  const duvod = await potvrd({
                    nadpis: `Uzavřít kolo ${kolo.nazev} rozhodnutím pořadatele?`,
                    text: (
                      <>
                        NENASTOUPIL dostanou: {chybi.map((c) => jm(s, c.jednotkaId)).join(', ')}. Žádná procenta se jim nevymýšlí, v kole budou pod všemi s výsledkem. Pozor, může to ovlivnit postup.
                        {nezverejnene.length > 0 ? ' Zadané, ale nezveřejněné výsledky nejdřív zveřejněte.' : ''}
                        {' '}Nevyřešenou shodu je potřeba rozhodnout zvlášť. Zapíše se do historie.
                      </>
                    ),
                    ano: 'Uzavřít rozhodnutím pořadatele',
                    nebezpeci: true,
                    vstup: { popis: 'Důvod (zapíše se do historie)', povinny: true },
                  });
                  if (duvod === null) return;
                  const r = await akce((x, c) => P.uzavriKoloPoradatelem(x, c, kolo.id, duvod));
                  if (r.ok) {
                    const k2 = obchod.soutez?.kola.find((x) => x.id === kolo.id);
                    oznam(k2?.stav === 'uzavreno' ? 'Kolo je uzavřené rozhodnutím pořadatele.' : 'Týmy bez výsledku mají NENASTOUPIL. Kolo čeká na zbylé body výše.', k2?.stav === 'uzavreno' ? 'ok' : 'varovani');
                  }
                }}
              >
                Uzavřít kolo rozhodnutím pořadatele
              </button>
            </div>
          )}
          {bezVysledku && kola.findIndex((x) => x.id === kolo.id) > 0 && (
            <div class="radek mezera" style="margin-top:10px;border-top:1px solid var(--seda-2);padding-top:10px">
              <span class="pozn">V kole ještě není žádný výsledek. Zrušením přípravy se kolo vrátí do plánu a předchozí kolo jde znovu opravit.</span>
              <button
                class="tl male"
                disabled={o.jenCteni}
                data-testid="zrusit-pripravu"
                onClick={async () => {
                  const ok = await potvrd({ nadpis: `Zrušit přípravu kola ${kolo.nazev}?`, text: 'Rozjížďky tohoto kola se zruší (nemají žádný výsledek). Kolo se pak připraví znovu podle aktuálních výsledků. Zapíše se do historie.', ano: 'Zrušit přípravu' });
                  if (ok !== null) await akce((x, c) => P.zrusPripravuKola(x, c, kolo.id), { hotovo: 'Příprava kola je zrušená.' });
                }}
              >
                Zrušit přípravu kola
              </button>
            </div>
          )}
        </div>
      )}
      {kolo.druh === 'male' && kolo.stav !== 'uzavreno' && (
        <div class="karta" data-testid="male-moznosti">
          {finaleCeka && (
            <div class="radek mezera">
              <span class="pozn">Finále na malé finále nečeká. Když se tu něco zdrží, pokračujte finále a výsledky doplňte potom.</span>
              <button class="tl tmave" data-testid="na-finale" onClick={() => setKoloId(finaleCeka.id)}>
                Na finále
              </button>
            </div>
          )}
          <div class="radek mezera" style="margin-top:10px">
            <span class="pozn">Malé finále se nedohraje? Zrušte ho. Výsledky se nezveřejní a místa za finále určí kvalifikace.</span>
            <button
              class="tl nebezpeci"
              disabled={o.jenCteni}
              data-testid="zrusit-male"
              onClick={async () => {
                const duvod = await potvrd({
                  nadpis: 'Zrušit malé finále?',
                  text: 'Výsledky malého finále se nikde nezveřejní, ani ty už zapsané. Místa za finále určí kvalifikace. Do začátku vyhlášení jde malé finále vrátit.',
                  ano: 'Zrušit malé finále',
                  nebezpeci: true,
                  vstup: { popis: 'Důvod (zapíše se do historie)', povinny: true },
                });
                if (duvod === null) return;
                const r = await akce((x, c) => P.zrusMaleFinale(x, c, kolo.id, duvod), { hotovo: 'Malé finále je zrušené.' });
                if (r.ok) setKoloId(null);
              }}
            >
              Zrušit malé finále
            </button>
          </div>
        </div>
      )}
      {kolo.stav === 'uzavreno' && dalsiKolo(s) && (
        <div class="zprava ok radek mezera">
          Kolo {kolo.nazev} je uzavřené.
          <button class="tl male tmave" onClick={() => {
            setKoloId(dalsiKolo(s)!.id);
          }}>
            Na další kolo: {dalsiKolo(s)!.nazev}
          </button>
        </div>
      )}
      {s.ukonceno && (
        <div class="zprava ok radek mezera">
          Soutěž je dokončená. Vyhlaste konečné pořadí na obrazovce, stáhněte export a uložte zálohu.
          <button class="tl male tmave" onClick={() => onSekce('obrazovka')}>
            Vyhlášení
          </button>
        </div>
      )}
    </>
  );
}

function PripravaKola({ s, kolo }: { s: Soutez; kolo: Kolo }) {
  const sl = slozeniKola(s, kolo);
  const ro = obchod.jenCteni;
  const nasazeni = kolo.druh === 'rozstrel' ? otevreneShody(s).filter((x) => x.kontext === 'nasazeni') : [];
  if (nasazeni.length > 0)
    return (
      <div class="karta">
        <h2>Nasazení do rozstřelů</h2>
        <p class="pozn">Přímo postupující se do rozstřelů nasadí nejdřív podle místa v rozjížďce, pak podle procent z kvalifikace, a rozdělí hadem. Stejné místo i procento mění rozdělení, rozhodněte proto pořadí.</p>
        {nasazeni.map((x) => (
          <KartaShody key={x.klic + x.jednotky.join()} s={s} o={x} />
        ))}
      </div>
    );
  if (sl.chyba) return <div class="zprava info">{sl.chyba}</div>;
  if (sl.potrebujeLos) return <Losovani s={s} kolo={kolo} kandidati={sl.kandidatiLosu} />;
  const liga = s.plan?.format === 'liga';
  return (
    <div class="karta">
      <h2>Příprava kola {kolo.nazev}</h2>
      {liga && <LigaTabulkaMala s={s} />}
      {sl.skupiny.map((g, i) => (
        <p key={i}>
          <b>{sl.skupiny.length > 1 || kolo.druh === 'boj' ? `${nazevSkupiny(s, kolo, i)}: ` : ''}</b>
          {g.map((id) => jm(s, id)).join(', ')}
        </p>
      ))}
      <button class="tl hlavni velke" disabled={ro} onClick={() => akce((x, c) => P.pripravKolo(x, c, kolo.id), { hotovo: 'Kolo je připravené.' })} data-testid="pripravit-kolo">
        Připravit kolo
      </button>
    </div>
  );
}

function LigaTabulkaMala({ s }: { s: Soutez }) {
  const t = tabulkaLigy(s);
  return (
    <p class="pozn">
      Průběžně: {t.radky.map((r) => `${r.misto}. ${jm(s, r.jednotkaId)} (${r.body} b.)`).join(', ')}
    </p>
  );
}

function Losovani({ s, kolo, kandidati }: { s: Soutez; kolo: Kolo; kandidati: string[] }) {
  const los = s.losy.find((l) => l.koloId === kolo.id);
  const had = s.nastaveni.semifinaleZpusob === 'had';
  const ro = obchod.jenCteni;
  const o = useObchod();
  const shody = otevreneShody(s).filter((x) => x.kontext === 'semifinale');
  return (
    <div class="karta">
      <h2>{had ? 'Rozdělení do semifinále hadem' : 'Los semifinále'}</h2>
      <p>
        Postupuje 12: {kandidati.map((id) => jm(s, id)).join(', ')}.
      </p>
      <p class="pozn">{had ? (s.plan?.format === 'k24' ? 'Rozdělení hadem podle pořadí v kvalifikaci.' : 'Rozdělení hadem podle pořadí v rozstřelech.') : 'Náhodný los do dvou skupin po 6, nezávislý na skóre. Po potvrzení se uzamkne.'}</p>
      {shody.map((x) => (
        <KartaShody key={x.klic} s={s} o={x} />
      ))}
      {los && (
        <div class="mrizka2" data-testid="los">
          {los.skupiny.map((g, i) => (
            <div key={i} class="karta" style="margin:0">
              <h3>Semifinále {i + 1}</h3>
              <ol style="margin:4px 0;padding-left:20px">
                {g.map((id) => (
                  <li key={id}>{jm(s, id)}</li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      )}
      {los?.uzamceno && (
        <div class="zprava varovani radek mezera">
          Uzamčený los už nesedí s postupujícími (například po opravě výsledku). Losujte znovu.
          <button class="tl male nebezpeci" disabled={ro || o.zapisuje} onClick={() => akce((x, c) => P.resetujLos(x, c, kolo.id), { hotovo: 'Los je zrušený, losujte znovu.' })}>
            Resetovat a znovu vylosovat
          </button>
        </div>
      )}
      <div class="radek" style="margin-top:10px">
        <button class={`tl ${los ? '' : 'hlavni velke'}`} disabled={ro || o.zapisuje || shody.length > 0 || !!los?.uzamceno} onClick={() => akce((x, c) => P.losujSemifinale(x, c, kolo.id))} data-testid="losovat">
          {los ? (had ? 'Rozdělit znovu' : 'Losovat znovu') : had ? 'Rozdělit hadem' : 'Vylosovat'}
        </button>
        {los && (
          <button
            class="tl hlavni velke"
            disabled={ro || o.zapisuje || !!los.uzamceno}
            data-testid="uzamknout-los"
            onClick={async () => {
              const ok = await potvrd({ nadpis: 'Potvrdit a uzamknout los?', text: 'Los se uzamkne. Opakovat ho půjde jen přes RESETOVAT A ZNOVU VYLOSOVAT se záznamem v historii.', ano: 'Uzamknout' });
              if (ok !== null) await akce((x, c) => P.uzamkniLos(x, c, kolo.id), { hotovo: 'Los je uzamčený, semifinále připravené.' });
            }}
          >
            Potvrdit a uzamknout
          </button>
        )}
      </div>
    </div>
  );
}

function ResetLosu({ s, kolo }: { s: Soutez; kolo: Kolo }) {
  const los = s.losy.find((l) => l.koloId === kolo.id);
  if (!los) return null;
  return (
    <div class="radek" style="justify-content:flex-end;margin-bottom:8px">
      <span class="pozn">Los uzamčen {los.kdo ? `(${los.kdo})` : ''}.</span>
      <button
        class="tl male nebezpeci"
        disabled={obchod.jenCteni}
        onClick={async () => {
          const ok = await potvrd({
            nadpis: 'RESETOVAT A ZNOVU VYLOSOVAT?',
            text: 'Uzamčený los se zruší a semifinále se vylosuje znovu. Jde to jen před startem semifinále. Zapíše se do historie.',
            ano: 'Resetovat los',
            nebezpeci: true,
          });
          if (ok !== null) await akce((x, c) => P.resetujLos(x, c, kolo.id), { hotovo: 'Los je zrušený, losujte znovu.' });
        }}
      >
        Resetovat a znovu vylosovat
      </button>
    </div>
  );
}
