import type { DruhKola, Format, Nastaveni, Pole, RezimQcpr } from './types';

export const FIGURINY = [
  { cislo: 1, nazev: 'RŮŽOVÁ', barva: '#e81685' },
  { cislo: 2, nazev: 'MODRÁ', barva: '#1356c4' },
  { cislo: 3, nazev: 'ORANŽOVÁ', barva: '#ff7900' },
  { cislo: 4, nazev: 'FIALOVÁ', barva: '#7413a5' },
  { cislo: 5, nazev: 'ČERVENÁ', barva: '#e40813' },
  { cislo: 6, nazev: 'ZELENÁ', barva: '#079a38' },
] as const;

export const figurina = (n: number) => FIGURINY[n - 1];

export const DELKY_QCPR = [1, 2, 3, 4, 5, 10];

export const ROZSAH = {
  kval: { min: 2, max: 5, vychozi: 5 },
  hra: { min: 2, max: 4, vychozi: 4 },
  jednotlivciMax: 2,
  rozstrelZeShody: 1,
};

export const NAZEV_POLE: Record<Pole | 'celkem', string> = {
  celkem: 'CELKOVÉ SKÓRE',
  hloubka: 'SPRÁVNÁ HLOUBKA',
  uvolneni: 'ÚPLNÉ UVOLNĚNÍ',
  frekvence: 'SPRÁVNÁ FREKVENCE',
  poloha: 'SPRÁVNÁ POLOHA RUKOU',
};

export const KRATKY_NAZEV_POLE: Record<Pole | 'celkem', string> = {
  celkem: 'Celkem',
  hloubka: 'Hloubka',
  uvolneni: 'Uvolnění',
  frekvence: 'Frekvence',
  poloha: 'Poloha rukou',
};

export const NAZEV_REZIMU: Record<RezimQcpr, string> = {
  trenink: 'TRÉNINK, CPR, POUZE MASÁŽ',
  hra: 'CPR GAME',
};

export const NAZEV_FORMATU: Record<Format, string> = {
  liga: 'LIGA',
  k12: 'KVALIFIKACE A FINÁLE',
  k24: 'KVALIFIKACE, SEMIFINÁLE, FINÁLE',
  k24p: 'KVALIFIKACE, BOJE O POSTUP, ROZSTŘELY, SEMIFINÁLE, FINÁLE',
  k48: 'KVALIFIKACE, ROZSTŘELY, SEMIFINÁLE, FINÁLE',
};

export const NAZEV_DRUHU: Record<DruhKola, string> = {
  kval: 'KVALIFIKACE',
  kval2: 'KVALIFIKACE, 2. POKUS',
  hra: 'KOLO',
  boj: 'BOJE O POSTUP',
  rozstrel: 'ROZSTŘEL',
  semi: 'SEMIFINÁLE',
  male: 'MALÉ FINÁLE',
  finale: 'FINÁLE',
};

export const vychoziNastaveni = (): Nastaveni => ({
  delkyTrenink: [...DELKY_QCPR],
  delkyHra: [...DELKY_QCPR],
  prechod: 3,
  uvod: 10,
  vyhlaseni: 10,
  rezervaProcent: 10,
  pole: {
    trenink: { hloubka: true, uvolneni: true, frekvence: true, poloha: true },
    hra: { hloubka: true, uvolneni: true, frekvence: true, poloha: true },
  },
  semifinaleZpusob: 'los',
  zvuk: true,
});

export const BRAND = {
  modra: '#243054',
  limetka: '#dcef24',
  seda: '#f8f9f9',
};
