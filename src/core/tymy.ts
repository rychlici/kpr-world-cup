// Návrh týmů podle bodu 4.1 zadání.
// Pořadí kritérií: aspoň 4 týmy, co nejméně dvojic, co nejméně trojic,
// co nejlépe zaplněné rozjížďky (6 figurín), větší týmy.

export const MAX_JEDNOTEK = 48;
/** Nejvíc lidí v týmu, platí všude. Nad doporučený počet aplikace jen upozorní. */
export const MAX_V_TYMU = 6;
export const DOPORUCENO_V_TYMU = 5;

/** Upozornění na týmy nad doporučenou velikost, nebo null. */
export function varovaniVelkeTymy(cisla: number[]): string | null {
  if (!cisla.length) return null;
  return `${cisla.length > 1 ? 'Týmy' : 'Tým'} ${cisla.join(', ')} ${cisla.length > 1 ? 'mají' : 'má'} víc než ${DOPORUCENO_V_TYMU} lidí. Jde to, ale každý bude masírovat kratší dobu.`;
}

export function rozdelVelikosti(lidi: number, tymu: number): number[] {
  const zaklad = Math.floor(lidi / tymu);
  const zbytek = lidi % tymu;
  return Array.from({ length: tymu }, (_, i) => (i < zbytek ? zaklad + 1 : zaklad));
}

export function maxVelikostTymu(lidi: number): number {
  // Nad 240 lidí se do 48 jednotek nevejdou týmy po 5, proto výjimečně tým o 6 lidech.
  return lidi > MAX_JEDNOTEK * 5 ? 6 : 5;
}

export interface NavrhTymu {
  tymu: number;
  velikosti: number[];
  varovani: string[];
}

export function zaplneni(jednotek: number): number {
  return jednotek / (6 * Math.ceil(jednotek / 6));
}

export function navrhTymu(lidi: number): NavrhTymu | null {
  if (!Number.isInteger(lidi) || lidi < 4) return null;
  const maxVel = maxVelikostTymu(lidi);
  let nejlepsi: { klic: number[]; tymu: number; velikosti: number[] } | null = null;
  for (let tymu = 2; tymu <= MAX_JEDNOTEK; tymu++) {
    const v = rozdelVelikosti(lidi, tymu);
    if (Math.min(...v) < 2 || Math.max(...v) > maxVel) continue;
    const klic = [
      tymu >= 4 ? 0 : 1,
      v.filter((x) => x === 2).length,
      v.filter((x) => x === 3).length,
      -zaplneni(tymu),
      tymu,
    ];
    if (!nejlepsi || porovnejKlic(klic, nejlepsi.klic) < 0) nejlepsi = { klic, tymu, velikosti: v };
  }
  if (!nejlepsi) return null;
  const varovani: string[] = [];
  if (nejlepsi.tymu < 4) {
    varovani.push('Při tomto počtu lidí nevzniknou aspoň 4 týmy. Doporučujeme režim jednotlivci.');
  }
  if (maxVel > 5) varovani.push('Při více než 240 lidech mají některé týmy 6 členů.');
  return { tymu: nejlepsi.tymu, velikosti: nejlepsi.velikosti, varovani };
}

/** Nejmenší možný počet týmů (pro přechod na jednodušší formát). */
export function nejmeneTymu(lidi: number): number | null {
  const maxVel = maxVelikostTymu(lidi);
  for (let tymu = 2; tymu <= MAX_JEDNOTEK; tymu++) {
    const v = rozdelVelikosti(lidi, tymu);
    if (Math.min(...v) >= 2 && Math.max(...v) <= maxVel) return tymu;
  }
  return null;
}

function porovnejKlic(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}
