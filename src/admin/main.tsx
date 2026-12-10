import { render } from 'preact';
import '../ui/pisma';
import '../styles/zaklad.css';
import '../styles/admin.css';
import { zaregistrujAktualizace } from '../data/verze';
import { App } from './App';
import { ZachytChyby } from '../ui/ZachytChyby';
import { obchod } from '../data/obchod';
import { stahni } from '../data/zaloha';

const zalohaPriChybe = async () => {
  const z = await obchod.obsahZalohy();
  if (z) stahni(z.nazev, z.obsah);
};

render(
  <ZachytChyby zaloha={zalohaPriChybe}>
    <App />
  </ZachytChyby>,
  document.getElementById('app')!,
);
zaregistrujAktualizace();
