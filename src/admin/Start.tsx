import { useEffect, useState } from 'preact/hooks';
import { nactiZalohu, nazevSouboru, vytvorZalohu } from '../core/export';
import { stahni } from '../data/zaloha';
import { NAZEV_FORMATU, vychoziNastaveni } from '../core/konstanty';
import { naplanuj, vychoziVolby } from '../core/planovac';
import * as P from '../core/prikazy';
import type { Rezim, Soutez } from '../core/types';
import * as db from '../data/db';
import { obchod } from '../data/obchod';
import { Ikona, potvrd } from '../ui/spolecne';
import { oznam } from './akce';
import logoBile from '../assets/logo-bile.png';

export function Start({ rezim, onHotovo, onZpet }: { rezim: 'nova' | 'zkusebni' | 'prevzit' | null; onHotovo: () => void; onZpet: (() => void) | null }) {
  const [pruvodce, setPruvodce] = useState<'nova' | 'zkusebni' | 'prevzit' | null>(rezim);
  const [souteze, setSouteze] = useState<Soutez[]>([]);
  useEffect(() => {
    void db.seznamSoutezi().then(setSouteze);
  }, []);

  if (pruvodce) return <Pruvodce rezim={pruvodce} onHotovo={onHotovo} onZpet={onZpet ?? (() => setPruvodce(null))} />;

  return (
    <div class="uvod-stranka">
      <div class="logo">
        <h1>KPR WORLD CUP</h1>
        <img class="pod" src={logoBile} alt="Rychlíci, kurzy první pomoci" />
      </div>
      <div class="karta sloupec">
        <button class="tl hlavni velke" onClick={() => setPruvodce('nova')} data-testid="nova-soutez">
          Nová soutěž
        </button>
        <button class="tl" onClick={() => setPruvodce('zkusebni')}>
          Zkušební soutěž (vyzkoušet zápis a obrazovku)
        </button>
        <NacistZalohu onHotovo={onHotovo} />
      </div>
      <Archiv souteze={souteze} onHotovo={onHotovo} />
      <p class="pozn" style="text-align:center">© Rychlíci. Všechna práva vyhrazena.</p>
    </div>
  );
}

export function NacistZalohu({ onHotovo }: { onHotovo: () => void }) {
  const nacti = async (soubor: File) => {
    try {
      const z = nactiZalohu(await soubor.text());
      const existuje = await db.nactiSoutez(z.soutez.id);
      if (existuje) {
        const starsi = z.soutez.rev < existuje.rev;
        const ok = await potvrd({
          nadpis: starsi ? 'POZOR: záloha je STARŠÍ než stav v počítači' : 'Přepsat soutěž?',
          text: `Soutěž „${z.soutez.nazev || 'bez názvu'}“ už v tomto počítači je (verze ${existuje.rev}, změna ${new Date(existuje.zmeneno).toLocaleString('cs-CZ')}). V záloze je verze ${z.soutez.rev} (${new Date(z.soutez.zmeneno).toLocaleString('cs-CZ')}). ${starsi ? 'Novější výsledky v počítači by se přepsaly. ' : ''}Před načtením se současný stav automaticky stáhne jako záloha, takže o nic nepřijdete.`,
          ano: starsi ? 'Přesto načíst starší zálohu' : 'Načíst zálohu',
          nebezpeci: true,
        });
        if (ok === null) return;
        // Pojistka: současný stav se stáhne dřív, než se přepíše.
        const ted = Date.now();
        stahni(nazevSouboru(existuje, 'zaloha-pred-obnovou', ted, 'json'), JSON.stringify(vytvorZalohu(existuje, await db.nactiHistorii(existuje.id), ted), null, 1));
      }
      await db.importujSoutez(z.soutez, z.historie);
      await obchod.aktivuj(z.soutez);
      oznam('Záloha je načtená. Soutěž pokračuje.', 'ok');
      onHotovo();
    } catch (e) {
      oznam(e instanceof Error ? e.message : 'Zálohu se nepodařilo načíst.', 'chyba');
    }
  };
  return (
    <label class="tl" style="cursor:pointer">
      <Ikona nazev="nahrat" /> Načíst zálohu (JSON)
      <input
        type="file"
        accept=".json,application/json"
        style="display:none"
        data-testid="nacist-zalohu"
        onChange={(e) => {
          const f = (e.target as HTMLInputElement).files?.[0];
          if (f) void nacti(f);
          (e.target as HTMLInputElement).value = '';
        }}
      />
    </label>
  );
}

export function Archiv({ souteze, onHotovo }: { souteze: Soutez[]; onHotovo?: () => void }) {
  const [smazane, setSmazane] = useState<string[]>([]);
  const [aktivni, setAktivni] = useState<string | null>(null);
  useEffect(() => {
    void db.aktivniSoutezId().then(setAktivni);
  }, [souteze]);
  const zbyva = souteze.filter((s) => !smazane.includes(s.id));
  if (zbyva.length === 0) return null;
  const smaz = async (s: Soutez) => {
    const ok = await potvrd({
      nadpis: 'Smazat soutěž?',
      text: `Soutěž „${s.nazev || 'bez názvu'}“ se z tohoto počítače smaže i s výsledky, historií a jmény účastníků. Vrátit to půjde jen ze zálohy, pokud ji máte.`,
      ano: 'Smazat soutěž',
      nebezpeci: true,
    });
    if (ok === null) return;
    await db.smazSoutez(s.id);
    setSmazane((x) => [...x, s.id]);
    oznam(`Soutěž „${s.nazev || 'bez názvu'}“ je smazaná.`, 'ok');
  };
  return (
    <div class="karta">
      <h3>Soutěže v tomto počítači</h3>
      <table class="tab" data-testid="archiv">
        <thead>
          <tr>
            <th>Název</th>
            <th>Založeno</th>
            <th>Stav</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {zbyva.map((s) => {
            const otevrena = s.id === aktivni || s.id === obchod.soutez?.id;
            return (
              <tr key={s.id}>
                <td>
                  {s.nazev || 'Bez názvu'} {s.zkusebni && <span class="stitek svetly">zkušební</span>} {s.id === aktivni && <span class="stitek ok">aktivní</span>}
                </td>
                <td>{new Date(s.vytvoreno).toLocaleString('cs-CZ', { dateStyle: 'short', timeStyle: 'short' })}</td>
                <td>{s.ukonceno ? 'dokončená' : s.zahajeno ? 'rozběhnutá' : 'připravená'}</td>
                <td class="radek" style="justify-content:flex-end">
                  <button class="tl male" onClick={async () => { await obchod.nacti(s.id, true); onHotovo?.(); }}>
                    Jen číst
                  </button>
                  <button
                    class="tl male"
                    onClick={async () => {
                      if (obchod.soutez?.id === s.id && !obchod.jenCteni) return;
                      const ok = await potvrd({ nadpis: 'Pokračovat v této soutěži?', text: 'Soutěž se stane aktivní. Obrazovka začne ukazovat ji.', ano: 'Pokračovat' });
                      if (ok === null) return;
                      await obchod.aktivuj(s);
                      onHotovo?.();
                    }}
                  >
                    Pokračovat
                  </button>
                  {!otevrena && (
                    <button class="tl male nebezpeci" onClick={() => void smaz(s)} data-testid="smazat-soutez">
                      Smazat
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p class="pozn">Otevřenou soutěž smazat nejde. Nejdřív založte novou nebo přepněte na jinou.</p>
    </div>
  );
}

function cislo(v: string): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n) : 0;
}

function Pruvodce({ rezim, onHotovo, onZpet }: { rezim: 'nova' | 'zkusebni' | 'prevzit'; onHotovo: () => void; onZpet: () => void }) {
  const pred = rezim === 'prevzit' || rezim === 'zkusebni' ? obchod.soutez : null;
  const [nazev, setNazev] = useState(rezim === 'zkusebni' ? 'Zkušební soutěž' : '');
  const [lidi, setLidi] = useState(rezim === 'zkusebni' ? '12' : '');
  const [rez, setRez] = useState<Rezim>('tymy');
  const [cas, setCas] = useState(rezim === 'zkusebni' ? '60' : '90');
  const [uvod, setUvod] = useState(String(pred?.nastaveni.uvod ?? 10));
  const [vyhl, setVyhl] = useState(String(pred?.nastaveni.vyhlaseni ?? 10));
  const [l1, setL1] = useState(pred?.lektori[0] ?? '');
  const [l2, setL2] = useState(pred?.lektori[1] ?? '');
  const [start, setStart] = useState('');
  const [bezi, setBezi] = useState(false);

  const nastaveni = { ...(pred?.nastaveni ?? vychoziNastaveni()), uvod: cislo(uvod), vyhlaseni: cislo(vyhl) };
  const n = cislo(lidi);
  const t = cislo(cas);
  const nahled =
    n > 0 && t > 0
      ? naplanuj({
          lidi: n, rezim: rez, cas: t, uvod: nastaveni.uvod, vyhlaseni: nastaveni.vyhlaseni, prechod: nastaveni.prechod,
          rezervaProcent: nastaveni.rezervaProcent, delkyTrenink: nastaveni.delkyTrenink, delkyHra: nastaveni.delkyHra, volby: vychoziVolby(),
        })
      : null;

  const zaloz = async () => {
    if (!nahled?.ok) return;
    setBezi(true);
    try {
      const ted = Date.now();
      let s = P.zalozSoutez(
        { nazev, lidi: n, rezim: rez, cas: t, lektori: [l1, l2], casStartu: start || null, nastaveni, zkusebni: rezim === 'zkusebni' },
        ted,
      );
      s = P.nastavPlan(s, { kdo: s.lektori[1], ted }, {}).s;
      if (rezim === 'zkusebni' && obchod.soutez && !obchod.soutez.zkusebni) await db.zapisMeta('predZkusebni', obchod.soutez.id);
      await obchod.zalozNovou(s);
      onHotovo();
    } catch (e) {
      oznam(e instanceof Error ? e.message : 'Soutěž se nepodařilo založit.', 'chyba');
    } finally {
      setBezi(false);
    }
  };

  return (
    <div class="uvod-stranka">
      <div class="logo">
        <h1>{rezim === 'zkusebni' ? 'Zkušební soutěž' : 'Nová soutěž'}</h1>
        <div class="pod">PRŮVODCE ZALOŽENÍM</div>
      </div>
      {rezim === 'zkusebni' && <div class="zprava info">Zkušební soutěž nezasahuje do ostré. Po vyzkoušení ji jedním tlačítkem smažete v sekci Soutěže.</div>}
      <div class="karta kroky-zalozeni">
        <div class="krok-zalozeni">
          <label class="pole">
            Název akce (nepovinné)
            <input type="text" value={nazev} onInput={(e) => setNazev((e.target as HTMLInputElement).value)} data-testid="nazev" maxLength={60} />
          </label>
        </div>
        <div class="krok-zalozeni">
          <label class="pole">
            Počet soutěžících lidí
            <input type="number" min={2} max={250} inputMode="numeric" value={lidi} onInput={(e) => setLidi((e.target as HTMLInputElement).value)} data-testid="lidi" />
          </label>
        </div>
        <div class="krok-zalozeni">
          <div class="pole">
            Režim
            <div class="prepinac">
              <button class={rez === 'tymy' ? 'zvoleno' : ''} onClick={() => setRez('tymy')}>
                Týmy
              </button>
              <button class={rez === 'jednotlivci' ? 'zvoleno' : ''} onClick={() => setRez('jednotlivci')}>
                Jednotlivci
              </button>
            </div>
          </div>
        </div>
        <div class="krok-zalozeni">
          <label class="pole">
            Čas na soutěž v minutách (typicky 45 až 120)
            <input type="number" min={15} max={480} value={cas} onInput={(e) => setCas((e.target as HTMLInputElement).value)} data-testid="cas" />
          </label>
        </div>
        <div class="krok-zalozeni">
          <div class="mrizka2">
            <label class="pole">
              Úvod a ukázka (min)
              <input type="number" min={0} max={60} value={uvod} onInput={(e) => setUvod((e.target as HTMLInputElement).value)} />
            </label>
            <label class="pole">
              Vyhlášení (min)
              <input type="number" min={0} max={60} value={vyhl} onInput={(e) => setVyhl((e.target as HTMLInputElement).value)} />
            </label>
          </div>
        </div>
        <div class="krok-zalozeni">
          <div class="mrizka2">
            <label class="pole">
              Lektor 1 (stanoviště)
              <input type="text" value={l1} onInput={(e) => setL1((e.target as HTMLInputElement).value)} data-testid="lektor1" maxLength={30} />
            </label>
            <label class="pole">
              Lektor 2 (administrace)
              <input type="text" value={l2} onInput={(e) => setL2((e.target as HTMLInputElement).value)} data-testid="lektor2" maxLength={30} />
            </label>
          </div>
        </div>
        <div class="krok-zalozeni">
          <label class="pole">
            Čas startu (nepovinné, jinak plán ukazuje jen délky)
            <input type="time" value={start} onInput={(e) => setStart((e.target as HTMLInputElement).value)} />
          </label>
        </div>
      </div>

      {nahled && (
        <div class={`zprava ${nahled.ok ? (nahled.vejdeSe ? 'ok' : 'varovani') : 'chyba'}`} data-testid="nahled-planu">
          {nahled.ok ? (
            <>
              {rez === 'tymy' ? `${nahled.jednotek} týmů (${popisVelikosti(nahled.velikosti)})` : `${nahled.jednotek} jednotlivců`}, {NAZEV_FORMATU[nahled.format]}.{' '}
              Soutěž potřebuje {nahled.celkem} min z {t} min.{' '}
              {nahled.vejdeSe ? `Zbývá ${nahled.zbyva} min.` : `Ani při nejkratších pokusech se nevejde, chybí ${nahled.chybi} min.`}
              {nahled.varovani.map((v) => (
                <div key={v}>{v}</div>
              ))}
            </>
          ) : (
            nahled.chyba
          )}
        </div>
      )}
      <div class="radek mezera">
        <button class="tl" onClick={onZpet}>
          Zpět
        </button>
        <button class="tl hlavni velke" disabled={!nahled?.ok || bezi} onClick={zaloz} data-testid="pokracovat-plan">
          Pokračovat na plán
        </button>
      </div>
    </div>
  );
}

export function popisVelikosti(v: number[]): string {
  const pocty = new Map<number, number>();
  for (const x of v) pocty.set(x, (pocty.get(x) ?? 0) + 1);
  return [...pocty.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([vel, n]) => `${n} po ${vel}`)
    .join(', ');
}
