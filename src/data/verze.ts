// Aktualizace aplikace: nová verze se nikdy nenačte sama uprostřed soutěže.
// Počká, až lektor klikne na Obnovit, nebo až se všechna okna aplikace zavřou.
/// <reference types="vite-plugin-pwa/client" />
import { useEffect, useState } from 'preact/hooks';
import { registerSW } from 'virtual:pwa-register';
import { posli } from './sync';

let aktualizuj: ((obnovit?: boolean) => Promise<void>) | null = null;
let pripravena = false;
const posluchaci = new Set<() => void>();

export function zaregistrujAktualizace() {
  aktualizuj = registerSW({
    immediate: true,
    onNeedRefresh() {
      pripravena = true;
      posluchaci.forEach((f) => f());
    },
  });
}

export function useNovaVerze(): boolean {
  const [v, setV] = useState(pripravena);
  useEffect(() => {
    const f = () => setV(true);
    posluchaci.add(f);
    return () => {
      posluchaci.delete(f);
    };
  }, []);
  return v;
}

/** Načte novou verzi v administraci a po chvíli i v okně obrazovky. */
export async function nactiNovouVerzi() {
  posli({ typ: 'obnovit' });
  // Pojistka: obnovit stránku, jakmile ji převezme nová verze, i kdyby to knihovna neudělala sama.
  navigator.serviceWorker?.addEventListener('controllerchange', () => location.reload(), { once: true });
  setTimeout(() => location.reload(), 5000);
  if (aktualizuj) await aktualizuj(true);
}
