import { render } from 'preact';
import '../ui/pisma';
import '../styles/zaklad.css';
import '../styles/obrazovka.css';
import { Obrazovka } from './Obrazovka';

render(<Obrazovka />, document.getElementById('app')!);
