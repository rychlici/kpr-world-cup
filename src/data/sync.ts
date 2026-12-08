// Synchronizace oken: BroadcastChannel, jako pojistka událost storage a pravidelné načtení.

export type Zprava =
  | { typ: 'zmena'; soutezId: string; rev: number }
  | { typ: 'aktivni'; soutezId: string | null }
  | { typ: 'obrazovka'; soutezId: string | null; rev: number; t: number }
  | { typ: 'ucastnici'; soutezId: string }
  | { typ: 'obnovit' };

const KANAL = 'kpr-world-cup';
const KLIC_ZMENA = 'kpr-zmena';
const KLIC_OBRAZOVKA = 'kpr-obrazovka';

let kanal: BroadcastChannel | null = null;
function ziskejKanal(): BroadcastChannel | null {
  if (kanal) return kanal;
  try {
    kanal = new BroadcastChannel(KANAL);
  } catch {
    kanal = null;
  }
  return kanal;
}

export function posli(z: Zprava) {
  try {
    ziskejKanal()?.postMessage(z);
  } catch {
    /* pojistka níže */
  }
  try {
    if (z.typ === 'obrazovka') localStorage.setItem(KLIC_OBRAZOVKA, JSON.stringify(z));
    else localStorage.setItem(KLIC_ZMENA, JSON.stringify({ ...z, t: Date.now() }));
  } catch {
    /* localStorage nemusí být dostupné */
  }
}

export function poslouchej(fn: (z: Zprava) => void): () => void {
  const k = ziskejKanal();
  const naZpravu = (e: MessageEvent) => fn(e.data as Zprava);
  k?.addEventListener('message', naZpravu);
  const naStorage = (e: StorageEvent) => {
    if (!e.newValue) return;
    if (e.key === KLIC_ZMENA || e.key === KLIC_OBRAZOVKA) {
      try {
        fn(JSON.parse(e.newValue) as Zprava);
      } catch {
        /* ignorovat */
      }
    }
  };
  window.addEventListener('storage', naStorage);
  return () => {
    k?.removeEventListener('message', naZpravu);
    window.removeEventListener('storage', naStorage);
  };
}

/** Poslední známý signál obrazovky (pro administraci). */
export function posledniSignalObrazovky(): { soutezId: string | null; rev: number; t: number } | null {
  try {
    const v = localStorage.getItem(KLIC_OBRAZOVKA);
    return v ? JSON.parse(v) : null;
  } catch {
    return null;
  }
}

/** Jen jedno okno administrace smí zapisovat. Vrací true, když tohle okno zámek získalo. */
export function ziskejZamekAdministrace(): Promise<boolean> {
  const locks = (navigator as Navigator & { locks?: LockManager }).locks;
  if (!locks) return Promise.resolve(true);
  return new Promise((resolve) => {
    locks
      .request('kpr-administrace', { ifAvailable: true }, (lock) => {
        if (!lock) {
          resolve(false);
          return undefined;
        }
        resolve(true);
        return new Promise<void>(() => {
          /* zámek se drží, dokud je okno otevřené */
        });
      })
      .catch(() => resolve(true));
  });
}
