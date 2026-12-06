/// <reference types="vite-plugin-pwa/client" />
import { render } from 'preact';
import { registerSW } from 'virtual:pwa-register';
import '../ui/pisma';
import '../styles/zaklad.css';
import '../styles/admin.css';
import { App } from './App';

render(<App />, document.getElementById('app')!);
registerSW({ immediate: true });
