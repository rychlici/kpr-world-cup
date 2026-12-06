import { useEffect, useState } from 'preact/hooks';
import type { Ctx, Vysledek } from '../core/prikazy';
import type { Soutez } from '../core/types';
import { obchod, type Odpoved } from '../data/obchod';

type Typ = 'ok' | 'chyba' | 'varovani' | 'info';
let zobraz: ((t: string, typ: Typ) => void) | null = null;

export function oznam(text: string, typ: Typ = 'info') {
  zobraz?.(text, typ);
}

export function Oznameni() {
  const [z, setZ] = useState<{ text: string; typ: Typ; id: number } | null>(null);
  useEffect(() => {
    zobraz = (text, typ) => setZ({ text, typ, id: Date.now() });
    return () => {
      zobraz = null;
    };
  }, []);
  useEffect(() => {
    if (!z) return;
    const t = setTimeout(() => setZ(null), z.typ === 'chyba' ? 7000 : 3500);
    return () => clearTimeout(t);
  }, [z]);
  if (!z) return null;
  return (
    <div class={`zprava ${z.typ}`} role="status" style="position:fixed;bottom:12px;right:12px;left:84px;z-index:90;margin:0;box-shadow:none;border:2px solid currentColor" onClick={() => setZ(null)}>
      {z.text}
    </div>
  );
}

/** Provede příkaz a chybu ukáže jako oznámení. */
export async function akce(fn: (s: Soutez, ctx: Ctx) => Vysledek, moznosti: { zaloha?: boolean; hotovo?: string } = {}): Promise<Odpoved> {
  const r = await obchod.proved(fn, moznosti);
  if (r.chyba) oznam(r.chyba, 'chyba');
  else if (r.ok && r.zmena && moznosti.hotovo) oznam(moznosti.hotovo, 'ok');
  return r;
}
