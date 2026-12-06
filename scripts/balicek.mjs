// Sestaví záložní balíček pro spuštění z disku: balicek/KPR World Cup/ a balicek/KPR-World-Cup.zip
import { cpSync, existsSync, mkdirSync, rmSync, chmodSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const koren = fileURLToPath(new URL('..', import.meta.url));
const vystup = `${koren}balicek`;
const cil = `${vystup}/KPR World Cup`;
if (!existsSync(`${koren}dist/index.html`)) throw new Error('Nejdřív spusťte npm run build.');
rmSync(vystup, { recursive: true, force: true });
mkdirSync(cil, { recursive: true });
cpSync(`${koren}dist`, `${cil}/aplikace`, { recursive: true });
for (const f of ['server.py', 'Spustit KPR World Cup.command', 'NAVOD.txt']) copyFileSync(`${koren}balicek-sablona/${f}`, `${cil}/${f}`);
if (existsSync(`${koren}README.md`)) copyFileSync(`${koren}README.md`, `${cil}/README.md`);
chmodSync(`${cil}/Spustit KPR World Cup.command`, 0o755);
try {
  execFileSync('zip', ['-r', '-q', '-X', 'KPR-World-Cup.zip', 'KPR World Cup'], { cwd: vystup });
  console.log('Hotovo: balicek/KPR World Cup a balicek/KPR-World-Cup.zip');
} catch {
  console.log('Hotovo: balicek/KPR World Cup (zip se nepodařilo vytvořit, složku zabalte ručně).');
}
