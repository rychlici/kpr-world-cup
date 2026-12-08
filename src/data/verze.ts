// Aktualizace aplikace: nová verze se nikdy nenačte sama uprostřed soutěže.
// Počká, až lektor klikne na Obnovit, nebo až se všechna okna aplikace zavřou.
// Otevřená aplikace se po nové verzi ptá sama: při návratu do okna a každých 30 minut (jen s internetem).
/// <reference types="vite-plugin-pwa/client" />
import { useEffect, useState } from 'preact/hooks';
import { registerSW } from 'virtual:pwa-register';
import { posli } from './sync';

let aktualizuj: ((obnovit?: boolean) => Promise<void>) | null = null;
const KONTROLA_VERZE_MS = 30 * 60 * 1000;
const NEJDRIV_ZNOVU_MS = 60 * 1000;
let pripravena = false;
const posluchaci = new Set<() => void>();

export function zaregistrujAktualizace() {
  aktualizuj = registerSW({
    immediate: true,
    onNeedRefresh() {
      pripravena = true;
      posluchaci.forEach((f) => f());
    },
    onRegisteredSW(_url, registrace) {
      if (!registrace) return;
      let posledni = Date.now();
      const zkontroluj = () => {
        if (!navigator.onLine || pripravena || Date.now() - posledni < NEJDRIV_ZNOVU_MS) return;
        posledni = Date.now();
        void registrace.update().catch(() => undefined);
      };
      setInterval(zkontroluj, KONTROLA_VERZE_MS);
      window.addEventListener('focus', zkontroluj);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') zkontroluj();
      });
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
