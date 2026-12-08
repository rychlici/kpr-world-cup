import { render } from 'preact';
import '../ui/pisma';
import '../styles/zaklad.css';
import '../styles/admin.css';
import { zaregistrujAktualizace } from '../data/verze';
import { App } from './App';

render(<App />, document.getElementById('app')!);
zaregistrujAktualizace();
