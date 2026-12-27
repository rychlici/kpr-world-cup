// Automatická záloha: v Chrome do složky (File System Access), jinde stažením souboru.
import { ctiMeta, zapisMeta } from './db';

type Adresar = FileSystemDirectoryHandle & {
  queryPermission?: (o: { mode: 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (o: { mode: 'readwrite' }) => Promise<PermissionState>;
};

export const umiSlozku = (): boolean => typeof window !== 'undefined' && 'showDirectoryPicker' in window;

export async function vyberSlozku(): Promise<string> {
  const picker = (window as unknown as { showDirectoryPicker: (o?: object) => Promise<Adresar> }).showDirectoryPicker;
  const h = await picker({ id: 'kpr-zalohy', mode: 'readwrite' });
  await zapisMeta('slozkaZalohy', h);
  return h.name;
}

export async function slozka(): Promise<Adresar | null> {
  if (!umiSlozku()) return null;
  return ctiMeta<Adresar>('slozkaZalohy');
}

export type StavSlozky = 'zadna' | 'povoleno' | 'potreba-povolit' | 'nepodporovano';

export async function stavSlozky(): Promise<{ stav: StavSlozky; nazev: string | null }> {
  if (!umiSlozku()) return { stav: 'nepodporovano', nazev: null };
  const h = await slozka();
  if (!h) return { stav: 'zadna', nazev: null };
  const p = h.queryPermission ? await h.queryPermission({ mode: 'readwrite' }) : 'granted';
  return { stav: p === 'granted' ? 'povoleno' : 'potreba-povolit', nazev: h.name };
}

/** Po restartu prohlížeče je potřeba přístup jednou potvrdit kliknutím. */
export async function povolSlozku(): Promise<boolean> {
  const h = await slozka();
  if (!h?.requestPermission) return !!h;
  return (await h.requestPermission({ mode: 'readwrite' })) === 'granted';
}

export async function zapisDoSlozky(nazev: string, obsah: string): Promise<void> {
  const h = await slozka();
  if (!h) throw new Error('Složka pro zálohy není vybraná.');
  const p = h.queryPermission ? await h.queryPermission({ mode: 'readwrite' }) : 'granted';
  if (p !== 'granted') throw new Error('Chybí povolení zapisovat do složky záloh.');
  const soubor = await h.getFileHandle(nazev, { create: true });
  const w = await soubor.createWritable();
  await w.write(obsah);
  await w.close();
}

export function stahni(nazev: string, obsah: string | Uint8Array<ArrayBuffer>, typ = 'application/json') {
  const blob = new Blob([obsah], { type: typeof obsah === 'string' ? `${typ};charset=utf-8` : typ });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nazev;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
