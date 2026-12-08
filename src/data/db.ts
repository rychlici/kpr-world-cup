// Trvalé úložiště v IndexedDB. Soutěž a záznamy historie se zapisují v jedné transakci.
import type { Soutez, ZaznamHistorie } from '../core/types';
import type { SeznamUcastniku } from '../core/ucastnici';

const NAZEV_DB = 'kpr-world-cup';
const VERZE_DB = 2;

let dbSlib: Promise<IDBDatabase> | null = null;

export function otevriDb(): Promise<IDBDatabase> {
  if (dbSlib) return dbSlib;
  dbSlib = new Promise((resolve, reject) => {
    const req = indexedDB.open(NAZEV_DB, VERZE_DB);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('souteze')) db.createObjectStore('souteze', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('historie')) {
        const h = db.createObjectStore('historie', { keyPath: ['soutezId', 'seq'] });
        h.createIndex('soutez', 'soutezId');
      }
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'klic' });
      // Jména účastníků zvlášť: do zálohy, exportu ani historie se nedostanou.
      if (!db.objectStoreNames.contains('ucastnici')) db.createObjectStore('ucastnici', { keyPath: 'soutezId' });
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbSlib = null;
      };
      resolve(db);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('Databázi blokuje jiné okno.'));
  });
  dbSlib.catch(() => {
    dbSlib = null;
  });
  return dbSlib;
}

function pozadavek<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function dokonceni(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Zápis selhal.'));
    tx.onabort = () => reject(tx.error ?? new Error('Zápis byl přerušen.'));
  });
}

export class KonfliktVerze extends Error {}

/**
 * Uloží novou verzi soutěže a záznamy historie atomicky.
 * ocekavanaRev: verze, ze které změna vychází. Když se v úložišti mezitím změnila, nic se neuloží.
 */
export async function ulozSoutez(s: Soutez, historie: Omit<ZaznamHistorie, 'soutezId' | 'seq'>[], ocekavanaRev: number | null): Promise<Soutez> {
  const db = await otevriDb();
  const tx = db.transaction(['souteze', 'historie'], 'readwrite');
  const hotovo = dokonceni(tx);
  const st = tx.objectStore('souteze');
  const ht = tx.objectStore('historie');
  const ulozena = s;
  const req = st.get(s.id);
  req.onsuccess = () => {
    const aktualni = req.result as Soutez | undefined;
    if (ocekavanaRev !== null && aktualni && aktualni.rev !== ocekavanaRev) {
      tx.abort();
      return;
    }
    let seq = aktualni?.historieSeq ?? s.historieSeq;
    for (const h of historie) {
      seq += 1;
      ht.add({ ...h, soutezId: s.id, seq });
    }
    ulozena.historieSeq = seq;
    st.put(ulozena);
  };
  try {
    await hotovo;
  } catch (e) {
    if (tx.error === null) throw new KonfliktVerze('Soutěž změnilo jiné okno. Načtěte ji znovu.');
    throw e;
  }
  return ulozena;
}

export async function nactiSoutez(id: string): Promise<Soutez | null> {
  const db = await otevriDb();
  const r = await pozadavek(db.transaction('souteze').objectStore('souteze').get(id));
  return (r as Soutez | undefined) ?? null;
}

export async function seznamSoutezi(): Promise<Soutez[]> {
  const db = await otevriDb();
  const all = (await pozadavek(db.transaction('souteze').objectStore('souteze').getAll())) as Soutez[];
  return all.sort((a, b) => b.vytvoreno - a.vytvoreno);
}

export async function nactiHistorii(soutezId: string): Promise<ZaznamHistorie[]> {
  const db = await otevriDb();
  const idx = db.transaction('historie').objectStore('historie').index('soutez');
  const all = (await pozadavek(idx.getAll(soutezId))) as ZaznamHistorie[];
  return all.sort((a, b) => a.seq - b.seq);
}

/** Smaže soutěž i s historií. Používá se jen pro zkušební soutěž (výslovně tlačítkem). */
export async function smazSoutez(id: string): Promise<void> {
  const db = await otevriDb();
  const tx = db.transaction(['souteze', 'historie', 'ucastnici'], 'readwrite');
  const hotovo = dokonceni(tx);
  tx.objectStore('souteze').delete(id);
  tx.objectStore('ucastnici').delete(id);
  tx.objectStore('historie').index('soutez').openKeyCursor(IDBKeyRange.only(id)).onsuccess = (e) => {
    const c = (e.target as IDBRequest<IDBCursor | null>).result;
    if (c) {
      tx.objectStore('historie').delete(c.primaryKey);
      c.continue();
    }
  };
  await hotovo;
}

/** Načtení zálohy: přepíše soutěž se stejným id včetně historie. */
export async function importujSoutez(s: Soutez, historie: ZaznamHistorie[]): Promise<void> {
  const db = await otevriDb();
  const tx = db.transaction(['souteze', 'historie'], 'readwrite');
  const hotovo = dokonceni(tx);
  const ht = tx.objectStore('historie');
  ht.index('soutez').openKeyCursor(IDBKeyRange.only(s.id)).onsuccess = (e) => {
    const c = (e.target as IDBRequest<IDBCursor | null>).result;
    if (c) {
      ht.delete(c.primaryKey);
      c.continue();
    } else {
      for (const h of historie) ht.put({ ...h, soutezId: s.id });
    }
  };
  tx.objectStore('souteze').put(s);
  await hotovo;
}

export async function nactiUcastniky(soutezId: string): Promise<SeznamUcastniku | null> {
  const db = await otevriDb();
  const r = await pozadavek(db.transaction('ucastnici').objectStore('ucastnici').get(soutezId));
  return (r as SeznamUcastniku | undefined) ?? null;
}

export async function vsechnySeznamyUcastniku(): Promise<SeznamUcastniku[]> {
  const db = await otevriDb();
  return (await pozadavek(db.transaction('ucastnici').objectStore('ucastnici').getAll())) as SeznamUcastniku[];
}

export async function ulozUcastniky(seznam: SeznamUcastniku): Promise<void> {
  const db = await otevriDb();
  const tx = db.transaction('ucastnici', 'readwrite');
  const hotovo = dokonceni(tx);
  tx.objectStore('ucastnici').put(seznam);
  await hotovo;
}

export async function smazUcastniky(soutezId: string): Promise<void> {
  const db = await otevriDb();
  const tx = db.transaction('ucastnici', 'readwrite');
  const hotovo = dokonceni(tx);
  tx.objectStore('ucastnici').delete(soutezId);
  await hotovo;
}

export async function ctiMeta<T>(klic: string): Promise<T | null> {
  const db = await otevriDb();
  const r = (await pozadavek(db.transaction('meta').objectStore('meta').get(klic))) as { hodnota: T } | undefined;
  return r ? r.hodnota : null;
}

export async function zapisMeta<T>(klic: string, hodnota: T): Promise<void> {
  const db = await otevriDb();
  const tx = db.transaction('meta', 'readwrite');
  const hotovo = dokonceni(tx);
  tx.objectStore('meta').put({ klic, hodnota });
  await hotovo;
}

export async function aktivniSoutezId(): Promise<string | null> {
  return ctiMeta<string>('aktivni');
}

export async function nastavAktivni(id: string | null): Promise<void> {
  await zapisMeta('aktivni', id);
}

/** Požádá prohlížeč, aby data neodstraňoval při nedostatku místa. */
export async function trvaleUloziste(): Promise<boolean> {
  try {
    if (navigator.storage?.persist) return await navigator.storage.persist();
  } catch {
    /* není podstatné */
  }
  return false;
}
