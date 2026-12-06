import { useEffect, useRef } from 'preact/hooks';
import { konecCasovace } from '../core/casovac';
import type { Casovac, Soutez } from '../core/types';
import { useObchod } from './useObchod';

let ctx: AudioContext | null = null;

function zvukovyKontext(): AudioContext | null {
  try {
    if (!ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** Tři krátká pípnutí. */
export function pipni() {
  const c = zvukovyKontext();
  if (!c) return;
  const t0 = c.currentTime + 0.02;
  for (let i = 0; i < 3; i++) {
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'square';
    osc.frequency.value = i === 2 ? 1320 : 880;
    const t = t0 + i * 0.28;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.25, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (i === 2 ? 0.45 : 0.18));
    osc.connect(g).connect(c.destination);
    osc.start(t);
    osc.stop(t + 0.5);
  }
}

function koncePodleKlice(s: Soutez): Map<string, number> {
  const out = new Map<string, number>();
  for (const r of s.rozjizdky) {
    if (r.ukonceno !== null) continue;
    const pridej = (klic: string, c: Casovac | null | undefined) => {
      if (!c) return;
      const k = konecCasovace(c, r.delka);
      if (k !== null) out.set(`${r.id}:${klic}:${c.start}`, k);
    };
    if (r.rezimQcpr === 'hra') pridej('spolecny', r.casovac);
    else for (const [f, c] of Object.entries(r.casovace)) pridej(f, c);
  }
  return out;
}

/** Pípne v administraci, když doběhne časovač. Staré časovače ignoruje. */
export function Zvuk() {
  const o = useObchod();
  const odehrane = useRef(new Set<string>());

  useEffect(() => {
    // Prohlížeč pustí zvuk až po první interakci lektora.
    const odemkni = () => zvukovyKontext();
    window.addEventListener('pointerdown', odemkni, { once: true });
    window.addEventListener('keydown', odemkni, { once: true });
    return () => {
      window.removeEventListener('pointerdown', odemkni);
      window.removeEventListener('keydown', odemkni);
    };
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      const s = o.soutez;
      if (!s || !s.nastaveni.zvuk || o.jenCteni) return;
      const ted = Date.now();
      let pipnout = false;
      for (const [klic, konec] of koncePodleKlice(s)) {
        if (odehrane.current.has(klic)) continue;
        if (konec <= ted) {
          odehrane.current.add(klic);
          if (ted - konec < 4000) pipnout = true; // jen čerstvě doběhlé
        }
      }
      if (pipnout) pipni();
    }, 250);
    return () => clearInterval(id);
  }, []);

  return null;
}
