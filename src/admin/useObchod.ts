import { useEffect, useReducer } from 'preact/hooks';
import { obchod } from '../data/obchod';

/** Překreslí komponentu při každé změně stavu administrace. */
export function useObchod() {
  const [, prekresli] = useReducer((x: number) => x + 1, 0);
  useEffect(() => obchod.odebirej(() => prekresli(undefined)), []);
  return obchod;
}
