// Rozdělení do týmů podle pohlaví, pobočky a pozice: Promíchat, Dohromady, Nerozlišovat.
import { describe, expect, it } from 'vitest';
import { odhadPohlavi, pohlaviZTextu, type Pohlavi } from '../../src/core/pohlavi';
import { navrhniSloupce, kamOpozdilce, rozdelDoTymu, statistikaRozdeleni, ucastniciZRadku } from '../../src/core/ucastnici';

function semenna(seed: number) {
  let x = seed * 9301 + 49297;
  return () => {
    x = (x * 9301 + 49297) % 233280;
    return x / 233280;
  };
}

describe('odhad pohlaví ze jména', () => {
  const pripady: [string, Pohlavi][] = [
    ['Novák Jan', 'M'],
    ['Jan Novák', 'M'],
    ['Svobodová Eva', 'Z'],
    ['Eva Svobodová', 'Z'],
    ['Petr Malý', 'M'],
    ['Malá Lucie', 'Z'],
    ['Nováková Nikola', 'Z'],
    ['Jiří Skála', 'M'],
    ['Kateřina Dvořáková', 'Z'],
    ['Zuzana Kováčová', 'Z'],
    ['Peter Horváth', 'M'],
    ['Nikola Novák', ''],
    ['Saša Král', ''],
    ['John Smith', ''],
    ['Krejčí Tomáš', 'M'],
    ['Krejčí Hana', 'Z'],
    ['Veselá', 'Z'],
    ['Novotný', 'M'],
  ];
  for (const [jmeno, ma] of pripady) it(`${jmeno}: ${ma || 'neurčeno'}`, () => expect(odhadPohlavi(jmeno)).toBe(ma));

  it('běžná česká a slovenská jména', () => {
    const zeny = ['Šárka Nová', 'Jana Krejčí', 'Andrea Kučerová', 'Klára Šťastná', 'Michala Bílá', 'Iva Horká', 'Ľubica Kováčová', 'Soňa Benešová', 'Mária Horváthová', 'Viktória Molnár', 'Natálie Procházková'];
    const muzi = ['Ondřej Kučera', 'Dominik Skála', 'Pavel Šťastný', 'Honza Novák', 'Matúš Horváth', 'Václav Bureš', 'Ivo Fiala', 'René Hruška', 'Ján Kováč', 'Štěpán Vrba', 'Kryštof Jelínek', 'Tibor Molnár'];
    expect(zeny.filter((x) => odhadPohlavi(x) !== 'Z')).toEqual([]);
    expect(muzi.filter((x) => odhadPohlavi(x) !== 'M')).toEqual([]);
  });

  it('sloupec Pohlaví: M, Ž, muž, žena, female', () => {
    expect(['M', 'Ž', 'muž', 'Žena', 'female', 'x'].map(pohlaviZTextu)).toEqual(['M', 'Z', 'M', 'Z', 'Z', null]);
  });

  it('sloupec Pohlaví se pozná se záhlavím i bez něj', () => {
    const se = [['Jméno', 'Pohlaví', 'Pobočka'], ['Saša Král', 'Ž', 'Brno'], ['Nikola Novák', 'M', 'Praha']];
    const n = navrhniSloupce(se);
    expect(n.role).toEqual(['jmeno', 'pohlavi', 'pobocka']);
    expect(ucastniciZRadku(se, n.zahlavi, n.role).map((x) => x.pohlavi)).toEqual(['Z', 'M']);
    const bez = [['Saša Král', 'Brno', 'Ž'], ['Nikola Novák', 'Praha', 'M'], ['Eva Malá', 'Praha', 'Ž']];
    expect(navrhniSloupce(bez).role).toEqual(['jmeno', 'pobocka', 'pohlavi']);
  });
});

describe('rozdělení podle pohlaví', () => {
  const lidi = (zen: number, muzu: number, neurceno = 0) => [
    ...Array.from({ length: zen }, (_, i) => ({ id: `z${i}`, pobocka: ['Brno', 'Praha'][i % 2], pozice: '', pohlavi: 'Z' as Pohlavi })),
    ...Array.from({ length: muzu }, (_, i) => ({ id: `m${i}`, pobocka: ['Brno', 'Praha', 'Ostrava'][i % 3], pozice: '', pohlavi: 'M' as Pohlavi })),
    ...Array.from({ length: neurceno }, (_, i) => ({ id: `n${i}`, pobocka: '', pozice: '', pohlavi: '' as Pohlavi })),
  ];
  const zenVTymech = (t: string[][]) => t.map((x) => x.filter((id) => id.startsWith('z')).length);

  it('rovnoměrně: 10 žen a 14 mužů do 12 dvojic, v každém týmu nejvýš 1 žena', () => {
    for (const seed of [1, 2, 3]) {
      const t = rozdelDoTymu(lidi(10, 14), Array(12).fill(2), { rozdelit: { pohlavi: 'michat' }, nesmiSpolu: [], nahoda: semenna(seed) });
      expect(Math.max(...zenVTymech(t))).toBe(1);
      const [st] = statistikaRozdeleni(lidi(10, 14), t, { pohlavi: 'michat' });
      expect(st.zeny).toEqual([0, 1]);
      expect(st.nejvic).toBeLessThanOrEqual(st.nejmene);
    }
  });

  it('rovnoměrně: 9 žen a 27 mužů do 12 trojic, v každém týmu 0 až 1 žena', () => {
    const t = rozdelDoTymu(lidi(9, 27), Array(12).fill(3), { rozdelit: { pohlavi: 'michat' }, nesmiSpolu: [], nahoda: semenna(4) });
    expect(Math.max(...zenVTymech(t))).toBe(1);
  });

  it('muži proti ženám: týmy jen mužské nebo jen ženské, když to počty dovolí', () => {
    for (const seed of [1, 2, 3, 4]) {
      // 25 lidí do 12 týmů: jeden tým po 3. 10 žen = 5 dvojic, 15 mužů = 6 dvojic a trojice.
      const v = [3, ...Array(11).fill(2)];
      const t = rozdelDoTymu(lidi(10, 15), v, { rozdelit: { pohlavi: 'spolu' }, nesmiSpolu: [], nahoda: semenna(seed) });
      expect(t.map((x) => x.length)).toEqual(v);
      for (const x of t) expect(new Set(x.map((id) => id[0])).size).toBe(1);
      expect(statistikaRozdeleni(lidi(10, 15), t, { pohlavi: 'spolu' })[0].smisene).toBe(0);
    }
  });

  it('muži proti ženám s lichým počtem: jen jeden smíšený tým', () => {
    const t = rozdelDoTymu(lidi(11, 13), Array(12).fill(2), { rozdelit: { pohlavi: 'spolu' }, nesmiSpolu: [], nahoda: semenna(5) });
    expect(t.filter((x) => new Set(x.map((id) => id[0])).size > 1).length).toBe(1);
  });

  it('neurčení se zařadí kamkoli a velikosti sedí', () => {
    const t = rozdelDoTymu(lidi(8, 12, 4), Array(12).fill(2), { rozdelit: { pohlavi: 'michat' }, nesmiSpolu: [], nahoda: semenna(6) });
    expect(new Set(t.flat()).size).toBe(24);
    expect(statistikaRozdeleni(lidi(8, 12, 4), t, { pohlavi: 'michat' })[0].neurceno).toBe(4);
  });

  it('nerozlišovat: na pohlaví se nehledí', () => {
    const t = rozdelDoTymu(lidi(12, 12), Array(12).fill(2), { rozdelit: { pohlavi: 'ne' }, nesmiSpolu: [], nahoda: semenna(7) });
    expect(new Set(t.flat()).size).toBe(24);
    expect(statistikaRozdeleni(lidi(12, 12), t, { pohlavi: 'ne' })).toEqual([]);
  });

  it('pobočky dohromady: každý tým z jedné pobočky', () => {
    const p = ['Brno', 'Brno', 'Brno', 'Brno', 'Brno', 'Brno', 'Praha', 'Praha', 'Praha', 'Praha', 'Zlín', 'Zlín'];
    const l = p.map((pobocka, i) => ({ id: `${pobocka}${i}`, pobocka, pozice: '', pohlavi: '' as Pohlavi }));
    const t = rozdelDoTymu(l, Array(6).fill(2), { rozdelit: { pohlavi: 'ne', pobocka: 'spolu' }, nesmiSpolu: [], nahoda: semenna(8) });
    for (const x of t) expect(new Set(x.map((id) => id.replace(/\d+$/, ''))).size).toBe(1);
    expect(statistikaRozdeleni(l, t, { pobocka: 'spolu' })[0].smisene).toBe(0);
  });

  it('přednost: pohlaví rovnoměrně má přednost před pobočkou dohromady', () => {
    const l = lidi(12, 12);
    const t = rozdelDoTymu(l, Array(12).fill(2), { rozdelit: { pohlavi: 'michat', pobocka: 'spolu' }, nesmiSpolu: [], nahoda: semenna(9) });
    expect(zenVTymech(t).every((n) => n === 1)).toBe(true);
  });

  it('nesmí spolu platí i s pohlavím', () => {
    const l = lidi(12, 12);
    const zakaz: [string, string][] = [['z0', 'm0'], ['z1', 'm1']];
    for (const seed of [10, 11]) {
      const t = rozdelDoTymu(l, Array(12).fill(2), { rozdelit: { pohlavi: 'michat' }, nesmiSpolu: zakaz, nahoda: semenna(seed) });
      for (const [a, b] of zakaz) expect(t.some((x) => x.includes(a) && x.includes(b))).toBe(false);
    }
  });

  it('opozdilec: u rovnoměrně jde do týmu bez ženy, u muži proti ženám do ženského', () => {
    const c = (id: string, pohlavi: Pohlavi) => ({ id, pobocka: '', pozice: '', pohlavi });
    const tymy = [
      { cislo: 1, clenove: [c('a', 'Z'), c('b', 'M')] },
      { cislo: 2, clenove: [c('c', 'M'), c('d', 'M')] },
      { cislo: 3, clenove: [c('e', 'Z'), c('f', 'Z'), c('g', 'Z')] },
    ];
    expect(kamOpozdilce(c('x', 'Z'), tymy, { pohlavi: 'michat' }, semenna(1))).toBe(2);
    expect(kamOpozdilce(c('y', 'Z'), tymy, { pohlavi: 'spolu' }, semenna(1))).toBe(3);
    expect(kamOpozdilce(c('w', 'M'), tymy, { pohlavi: 'spolu' }, semenna(1))).toBe(2);
  });
});
