// Stav administrace: provádí příkazy, ukládá je, rozesílá změny a zálohuje.
import { nazevPosledniZalohy, nazevSouboru, vytvorZalohu } from '../core/export';
import { ChybaPrikazu, PotrebujePotvrzeni, type Ctx, type Vysledek } from '../core/prikazy';
import type { Soutez } from '../core/types';
import * as db from './db';
import { posli, poslouchej } from './sync';
import { stahni, stavSlozky, umiSlozku, zapisDoSlozky } from './zaloha';

export interface StavZalohy {
  kdy: number | null;
  ok: boolean;
  kam: 'slozka' | 'stazeni' | null;
  chyba: string | null;
  ceka: boolean; // záloha čeká na stažení (bez složky)
}

export interface Odpoved {
  ok: boolean;
  zmena: boolean;
  chyba?: string;
  potvrzeni?: string;
}

type Posluchac = () => void;

class Obchod {
  soutez: Soutez | null = null;
  jenCteni = false;
  zapisuje = false;
  chybaUlozeni: string | null = null;
  ulozeno: number | null = null;
  zaloha: StavZalohy = { kdy: null, ok: true, kam: null, chyba: null, ceka: false };
  private posluchaci = new Set<Posluchac>();
  private fronta: Promise<unknown> = Promise.resolve();
  private zalohaBezi = false;
  private zalohaZnovu = false;
  private zalohaSnimek = false;

  odebirej(fn: Posluchac): () => void {
    this.posluchaci.add(fn);
    return () => this.posluchaci.delete(fn);
  }

  oznam() {
    for (const fn of this.posluchaci) fn();
  }

  async nacti(id: string | null, jenCteni = false) {
    this.soutez = id ? await db.nactiSoutez(id) : null;
    this.jenCteni = jenCteni;
    this.oznam();
  }

  async nactiAktivni() {
    const id = await db.aktivniSoutezId();
    await this.nacti(id, false);
  }

  /** Změna z jiného okna (například obnova zálohy v jiné záložce). */
  sleduj() {
    poslouchej((z) => {
      if (z.typ === 'zmena' && this.soutez && z.soutezId === this.soutez.id && z.rev > this.soutez.rev) {
        void this.nacti(this.soutez.id, this.jenCteni);
      }
    });
  }

  async aktivuj(s: Soutez) {
    await db.nastavAktivni(s.id);
    this.soutez = s;
    this.jenCteni = false;
    posli({ typ: 'aktivni', soutezId: s.id });
    posli({ typ: 'zmena', soutezId: s.id, rev: s.rev });
    this.oznam();
  }

  async zalozNovou(s: Soutez) {
    await db.ulozSoutez(s, [{ kdy: s.vytvoreno, kdo: s.lektori[s.aktivniLektor], akce: s.zkusebni ? 'Založena zkušební soutěž' : 'Soutěž založena', objekt: 'soutěž', puvodni: null, nova: { nazev: s.nazev, lidi: s.lidi, rezim: s.rezim, cas: s.cas } }], null);
    await this.aktivuj(s);
  }

  ctx(): Ctx {
    const s = this.soutez!;
    return { kdo: s.lektori[s.aktivniLektor], ted: Date.now() };
  }

  /** Provede příkaz. Příkazy jdou za sebou, takže dvojí kliknutí nic nezdvojí. */
  proved(fn: (s: Soutez, ctx: Ctx) => Vysledek): Promise<Odpoved> {
    const prace = this.fronta.then(() => this.provedTed(fn));
    this.fronta = prace.catch(() => undefined);
    return prace;
  }

  private async provedTed(fn: (s: Soutez, ctx: Ctx) => Vysledek): Promise<Odpoved> {
    const s = this.soutez;
    if (!s) return { ok: false, zmena: false, chyba: 'Není otevřená žádná soutěž.' };
    if (this.jenCteni) return { ok: false, zmena: false, chyba: 'Soutěž je otevřená jen pro čtení.' };
    let r: Vysledek;
    const ctx = this.ctx();
    try {
      r = fn(s, ctx);
    } catch (e) {
      if (e instanceof PotrebujePotvrzeni) return { ok: false, zmena: false, potvrzeni: e.message };
      if (e instanceof ChybaPrikazu) return { ok: false, zmena: false, chyba: e.message };
      console.error(e);
      return { ok: false, zmena: false, chyba: 'Neočekávaná chyba. Zkuste to znovu.' };
    }
    if (!r.zmena) return { ok: true, zmena: false };
    this.zapisuje = true;
    this.oznam();
    try {
      const ulozena = await db.ulozSoutez(
        r.s,
        r.historie.map((h) => ({ ...h, kdy: ctx.ted, kdo: ctx.kdo })),
        s.rev,
      );
      this.soutez = ulozena;
      this.chybaUlozeni = null;
      this.ulozeno = Date.now();
      posli({ typ: 'zmena', soutezId: ulozena.id, rev: ulozena.rev });
      // Záloha po každé změně. Při uzavření kola a konci soutěže navíc samostatný soubor s časem.
      const uzavrenych = (x: Soutez) => x.kola.filter((k) => k.stav === 'uzavreno').length;
      void this.zalohuj(false, uzavrenych(ulozena) > uzavrenych(s) || (!!ulozena.ukonceno && !s.ukonceno));
      return { ok: true, zmena: true };
    } catch (e) {
      console.error(e);
      this.chybaUlozeni = e instanceof Error ? e.message : 'Uložení selhalo.';
      if (e instanceof db.KonfliktVerze) await this.nacti(s.id, false);
      return { ok: false, zmena: false, chyba: 'VÝSLEDEK SE NEPODAŘILO ULOŽIT. ZKUSTE TO ZNOVU.' };
    } finally {
      this.zapisuje = false;
      this.oznam();
    }
  }

  async obsahZalohy(): Promise<{ nazev: string; obsah: string } | null> {
    const s = this.soutez;
    if (!s) return null;
    const historie = await db.nactiHistorii(s.id);
    const ted = Date.now();
    return { nazev: nazevSouboru(s, 'zaloha', ted, 'json'), obsah: JSON.stringify(vytvorZalohu(s, historie, ted), null, 1) };
  }

  /** Automatická záloha. Nikdy neblokuje soutěž: selhání jen ukáže v horní liště. */
  async zalohuj(rucne: boolean, snimek = false): Promise<void> {
    if (snimek) this.zalohaSnimek = true;
    if (this.zalohaBezi) {
      this.zalohaZnovu = true;
      return;
    }
    this.zalohaBezi = true;
    try {
      const z = await this.obsahZalohy();
      if (!z) return;
      const st = umiSlozku() ? await stavSlozky() : { stav: 'nepodporovano' as const, nazev: null };
      if (st.stav === 'povoleno') {
        await zapisDoSlozky(nazevPosledniZalohy(this.soutez!), z.obsah);
        if (this.zalohaSnimek) {
          await zapisDoSlozky(z.nazev, z.obsah);
          this.zalohaSnimek = false;
        }
        this.zaloha = { kdy: Date.now(), ok: true, kam: 'slozka', chyba: null, ceka: false };
      } else if (rucne) {
        stahni(z.nazev, z.obsah);
        this.zaloha = { kdy: Date.now(), ok: true, kam: 'stazeni', chyba: null, ceka: false };
      } else {
        const chyba =
          st.stav === 'potreba-povolit' ? 'Povolte zápis do složky záloh.'
            : st.stav === 'zadna' ? 'Vyberte složku pro zálohy.'
              : 'Stáhněte zálohu tlačítkem.';
        this.zaloha = { ...this.zaloha, ok: false, chyba, ceka: true };
      }
    } catch (e) {
      this.zaloha = { ...this.zaloha, ok: false, chyba: e instanceof Error ? e.message : 'Záloha selhala.', ceka: true };
    } finally {
      this.zalohaBezi = false;
      this.oznam();
      if (this.zalohaZnovu) {
        this.zalohaZnovu = false;
        void this.zalohuj(false);
      }
    }
  }
}

export const obchod = new Obchod();
