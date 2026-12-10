import { render } from 'preact';
import '../ui/pisma';
import '../styles/zaklad.css';
import '../styles/obrazovka.css';
import { Obrazovka } from './Obrazovka';
import { ZachytChyby } from '../ui/ZachytChyby';

render(
  <ZachytChyby znovuZa={3000}>
    <Obrazovka />
  </ZachytChyby>,
  document.getElementById('app')!,
);
