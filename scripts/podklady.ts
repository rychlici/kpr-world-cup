// Tiskové podklady KPR World Cup do PDF: cedule figurín, karty týmů, pravidla pro účastníky,
// provozní pravidla pro lektory a papírová záloha turnaje.
// Spuštění: npm run podklady  (výstup ve složce podklady/)
// Barvy figurín, rozdělení do týmů a had se berou přímo z aplikace, aby papír seděl s obrazovkou.
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { FIGURINY } from '../src/core/konstanty';
import { had, vyrovnaneRozjizdky } from '../src/core/poradi';
import { navrhTymu } from '../src/core/tymy';

const KOREN = resolve(import.meta.dirname ?? dirname(new URL(import.meta.url).pathname), '..');
const VYSTUP = resolve(KOREN, 'podklady');
const HTML = resolve(VYSTUP, 'html');
const NAHLED = process.env.NAHLED ?? '';
// Snímky obrazovky a administrace do provozních pravidel (tests/e2e/podklady-snimky.spec.ts).
const SNIMKY = resolve(VYSTUP, 'snimky');

// ---------- písma (lokálně, ne z internetu) ----------

function pismo(rodina: string, vaha: number): string {
  const css = readFileSync(resolve(KOREN, `node_modules/@fontsource/${rodina}/${vaha}.css`), 'utf8');
  const zaklad = pathToFileURL(resolve(KOREN, `node_modules/@fontsource/${rodina}/files`)).href;
  return css.replaceAll('url(./files', `url(${zaklad}`);
}
const PISMA = [pismo('saira', 700), pismo('saira', 800), pismo('rubik', 400), pismo('rubik', 500), pismo('rubik', 700)].join('\n');

const SANITKA = `data:image/svg+xml;base64,${readFileSync(resolve(KOREN, 'src/assets/sanitka.svg')).toString('base64')}`;
const LOGO = `data:image/png;base64,${readFileSync(resolve(KOREN, 'src/assets/logo-bile.png')).toString('base64')}`;
const logo = (trida: string) => `<img class="${trida}" src="${LOGO}" alt="Rychlíci, kurzy první pomoci">`;
const sanitka = (vyska: string) => `<img class="sanitka" src="${SANITKA}" style="height:${vyska}" alt="">`;

const barva = (n: number) => FIGURINY[n - 1].barva;
const nazevBarvy = (n: number) => FIGURINY[n - 1].nazev;

// ---------- společný vzhled ----------

const ZAKLAD_CSS = `
${PISMA}
:root { --modra:#243054; --limetka:#dcef24; --seda:#f8f9f9; --linka:#b9c0cc; --svetla:#e9ecf1; }
* { box-sizing:border-box; margin:0; padding:0; }
html, body { -webkit-print-color-adjust:exact; print-color-adjust:exact; }
body { font-family:Rubik, Arial, sans-serif; color:var(--modra); font-size:10pt; line-height:1.38; }
h1, h2, h3, .saira { font-family:Saira, Rubik, sans-serif; font-weight:800; text-transform:uppercase; letter-spacing:.02em; line-height:1.1; }
b, strong { font-weight:700; }
.strana { width:210mm; height:297mm; position:relative; overflow:hidden; break-after:page; background:#fff; }
.strana:last-child { break-after:auto; }
.hlava { background:var(--modra); color:#fff; padding:6mm 12mm; display:flex; align-items:center; justify-content:space-between; }
.hlava .znacka { display:flex; align-items:center; gap:3.5mm; font-family:Saira; font-weight:800; font-size:19pt; }
.hlava .znacka::before { content:''; width:2.2mm; height:8.5mm; background:var(--limetka); }
.hlava .rych { height:11mm; width:auto; display:block; }
.hlava.velka { padding:9mm 12mm 7mm; display:block; }
.hlava.velka .radek { display:flex; justify-content:space-between; align-items:center; }
.hlava.velka .znacka { font-size:30pt; }
.hlava.velka .rych { height:15mm; }
.hlava.velka .znacka::before { display:none; }
.stitek { display:inline-block; margin-top:4mm; background:var(--limetka); color:var(--modra); font-family:Saira; font-weight:800; font-size:11.5pt; letter-spacing:.05em; padding:1.6mm 4mm; text-transform:uppercase; }
.obsah { padding:6mm 12mm 18mm; }
.pata { position:absolute; left:12mm; right:12mm; bottom:6mm; border-top:1mm solid var(--modra); padding-top:2mm; display:flex; justify-content:space-between; font-size:8pt; }
.pata b { font-family:Saira; font-weight:800; }
.sekce { display:flex; align-items:center; gap:3mm; font-size:13pt; margin:5mm 0 2.5mm; }
.sekce .c { display:inline-flex; align-items:center; justify-content:center; width:7mm; height:7mm; background:var(--modra); color:#fff; font-size:10.5pt; border-radius:1mm; }
p + p { margin-top:1.6mm; }
.pozn { font-size:8.5pt; color:#4a5470; }
.mrizka { display:grid; gap:3mm; }
.m2 { grid-template-columns:1fr 1fr; } .m3 { grid-template-columns:1fr 1fr 1fr; } .m4 { grid-template-columns:repeat(4, 1fr); } .m5 { grid-template-columns:repeat(5, 1fr); }
.box { border:.35mm solid var(--svetla); border-radius:1.2mm; padding:3mm 3.5mm; background:#fff; }
.box h3 { font-size:9.5pt; margin-bottom:1.6mm; letter-spacing:.04em; }
.box.tmavy { background:var(--modra); color:#fff; border-color:var(--modra); }
.box.tmavy h3 { color:var(--limetka); }
.box.limetka { background:var(--limetka); border-color:var(--limetka); }
.box.horni { border-top:1.4mm solid var(--modra); }
.zvyrazni { border-left:1.6mm solid var(--limetka); background:var(--seda); padding:3mm 4mm; }
ul.odr { list-style:none; } ul.odr li { position:relative; padding-left:5mm; margin:.8mm 0; }
ul.odr li::before { content:''; position:absolute; left:0; top:1.6mm; width:2.2mm; height:2.2mm; background:var(--modra); }
ul.check { list-style:none; } ul.check li { position:relative; padding-left:6mm; margin:1mm 0; }
ul.check li::before { content:''; position:absolute; left:0; top:.6mm; width:3.4mm; height:3.4mm; border:.35mm solid var(--modra); background:#fff; }
ol.kroky { list-style:none; counter-reset:k; } ol.kroky > li { counter-increment:k; position:relative; padding-left:8.5mm; margin:1.6mm 0; }
ol.kroky > li::before { content:counter(k); position:absolute; left:0; top:-.2mm; width:6mm; height:6mm; background:var(--modra); color:#fff; font-family:Saira; font-weight:800; font-size:9pt; display:flex; align-items:center; justify-content:center; border-radius:1mm; }
.cip { display:inline-flex; align-items:center; justify-content:center; gap:1.2mm; color:#fff; font-family:Saira; font-weight:800; border-radius:1mm; }
.sanitka { filter:brightness(0) invert(1); display:block; }
table.tab { width:100%; border-collapse:collapse; }
table.tab th { font-family:Saira; font-weight:800; font-size:7pt; letter-spacing:.03em; text-transform:uppercase; text-align:left; background:var(--modra); color:#fff; padding:1.4mm 1.5mm; line-height:1.1; vertical-align:bottom; }
table.tab td { border:.3mm solid var(--linka); padding:0 1.5mm; height:9.6mm; font-size:9pt; vertical-align:middle; }
table.tab td.pred { font-size:7.6pt; color:#4a5470; line-height:1.15; }
table.tab td.sedy { background:var(--seda); }
table.tab td.volna { background:repeating-linear-gradient(135deg, #fff 0 2mm, var(--svetla) 2mm 3mm); }
table.tab.nizka td { height:7.6mm; }
table.tab.mini td { height:6.3mm; font-size:8.5pt; }
.vyplnit { display:inline-block; border-bottom:.3mm solid var(--modra); min-width:22mm; height:4.5mm; vertical-align:bottom; }
`;

function dokument(nazev: string, telo: string, extraCss = '', naSirku = false): string {
  return `<!DOCTYPE html><html lang="cs"><head><meta charset="utf-8"><title>${nazev}</title>
<style>@page { size:A4 ${naSirku ? 'landscape' : 'portrait'}; margin:0; } ${ZAKLAD_CSS} ${extraCss}</style></head><body>${telo}</body></html>`;
}

const hlava = (podtitul = '') =>
  `<div class="hlava"><div class="znacka">KPR WORLD CUP${podtitul ? `<span style="font-size:11pt;letter-spacing:.06em;color:var(--limetka);margin-left:3mm">${podtitul}</span>` : ''}</div>${logo('rych')}</div>`;
const velkaHlava = (stitek: string) =>
  `<div class="hlava velka"><div class="radek"><div class="znacka">KPR WORLD CUP</div>${logo('rych')}</div><div class="stitek">${stitek}</div></div>`;
const pata = (text: string, strana?: number) =>
  `<div class="pata"><span>${text}${strana ? ` · strana ${strana}` : ''}</span><b>rychlici.cz</b></div>`;
const sekce = (c: number | string, nazev: string) => `<h2 class="sekce"><span class="c">${c}</span>${nazev}</h2>`;

// ---------- 1. cedule figurín ----------

function cedule(): string {
  const css = `
  .strana { width:297mm; height:210mm; background:var(--seda); }
  .hlava { padding:6mm 14mm; }
  .panel { position:absolute; left:14mm; right:14mm; top:30mm; bottom:24mm; border-radius:3mm; display:flex; align-items:center; color:#fff; }
  .panel .lev { flex:1.55; display:flex; align-items:center; justify-content:center; }
  .panel .cara { width:1.2mm; align-self:stretch; margin:16mm 0; background:rgba(255,255,255,.85); border-radius:1mm; }
  .panel .prav { flex:1; text-align:center; font-family:Saira; font-weight:800; }
  .panel .slovo { font-size:24pt; letter-spacing:.2em; }
  .panel .cislo { font-size:205pt; line-height:.95; margin:2mm 0; }
  .patka { position:absolute; left:14mm; right:14mm; bottom:8mm; border-top:1mm solid var(--modra); padding-top:2.5mm; display:flex; justify-content:space-between; font-size:10pt; }
  .patka b { font-family:Saira; font-weight:800; }`;
  const strany = FIGURINY.map(
    (f) => `<section class="strana">${hlava()}
      <div class="panel" style="background:${f.barva}">
        <div class="lev">${sanitka('112mm')}</div><div class="cara"></div>
        <div class="prav"><div class="slovo">FIGURÍNA</div><div class="cislo">${f.cislo}</div><div class="slovo">${f.nazev}</div></div>
      </div>
      <div class="patka"><span>Na kterou figurínu jdete, ukáže obrazovka. Řiďte se pokyny lektora.</span><b>rychlici.cz</b></div>
    </section>`,
  );
  return dokument('KPR World Cup, cedule figurín 1 až 6', strany.join(''), css, true);
}

// ---------- 2. karty týmů ----------

function kartyTymu(): string {
  const css = `
  .karta { height:148.5mm; padding:9mm 12mm 8mm; position:relative; display:flex; gap:7mm; }
  .karta + .karta { border-top:.4mm dashed var(--linka); }
  .strih { position:absolute; top:-2.6mm; left:50%; transform:translateX(-50%); background:#fff; padding:0 2mm; font-size:7pt; color:#8a93a8; }
  .pas { width:44mm; background:var(--modra); color:#fff; border-radius:2mm; display:flex; flex-direction:column; align-items:center; justify-content:space-between; padding:6mm 3mm 5mm; }
  .pas .tym { font-family:Saira; font-weight:800; font-size:20pt; letter-spacing:.14em; }
  .pas .cislo { font-family:Saira; font-weight:800; font-size:86pt; line-height:1; }
  .pas .cislo.prazdne { width:32mm; height:34mm; border-bottom:.8mm solid var(--limetka); }
  .pas .wc { font-family:Saira; font-weight:800; font-size:8.5pt; letter-spacing:.08em; text-align:center; line-height:1.25; }
  .pas .wc .wc-logo { display:block; width:30mm; height:auto; margin:3mm auto 0; }
  .pas .wc span { display:block; width:10mm; height:1mm; background:var(--limetka); margin:0 auto 2mm; }
  .telo { flex:1; display:flex; flex-direction:column; }
  .telo h3 { font-size:9pt; letter-spacing:.06em; margin-bottom:1.5mm; }
  .nazevpole { border:.4mm solid var(--modra); border-radius:1.2mm; height:15mm; margin-bottom:4.5mm; }
  .clen { display:flex; align-items:flex-end; gap:3mm; height:9.6mm; border-bottom:.3mm solid var(--linka); }
  .clen span { font-family:Saira; font-weight:800; font-size:10pt; width:5mm; padding-bottom:1mm; }
  .vysl { display:grid; grid-template-columns:repeat(5,1fr); gap:2mm; margin-top:4.5mm; }
  .vysl div { border:.35mm solid var(--linka); border-radius:1mm; height:15mm; padding:1.2mm 1.6mm; font-family:Saira; font-weight:800; font-size:6.8pt; letter-spacing:.03em; display:flex; flex-direction:column; justify-content:space-between; }
  .vysl div i { font-style:normal; font-family:Rubik; font-weight:400; font-size:9pt; text-align:right; color:#8a93a8; }
  .tip { margin-top:auto; font-size:8.5pt; padding-top:3mm; }`;
  const karta = (n: number | null) => `<div class="karta">${n === null || n % 2 === 0 ? '<span class="strih">zde rozstřihněte</span>' : ''}
    <div class="pas"><div class="tym">TÝM</div>${n === null ? '<div class="cislo prazdne"></div>' : `<div class="cislo">${n}</div>`}<div class="wc"><span></span>KPR WORLD CUP${logo('wc-logo')}</div></div>
    <div class="telo">
      <h3>Název týmu</h3><div class="nazevpole"></div>
      <h3>Členové týmu</h3>
      ${[1, 2, 3, 4, 5].map((i) => `<div class="clen"><span>${i}</span></div>`).join('')}
      <div class="vysl">${['Kvalifikace', 'Boj o postup', 'Rozstřel', 'Semifinále', 'Finále'].map((x) => `<div>${x}<i>${x === 'Kvalifikace' ? '%' : 'místo'}</i></div>`).join('')}</div>
      <div class="tip"><b>Číslo týmu si pamatujte.</b> Podle něj vás volá lektor a hledáte se na obrazovce. Kdy se vystřídáte, je na vás. Výměnu dělejte rychle.</div>
    </div></div>`;
  const strany: string[] = [];
  for (let n = 1; n <= 24; n += 2) strany.push(`<section class="strana">${karta(n)}${karta(n + 1)}</section>`);
  strany.push(`<section class="strana">${karta(null)}${karta(null)}</section>`);
  return dokument('KPR World Cup, karty týmů', strany.join(''), css);
}

// ---------- 3. pravidla pro účastníky ----------

function pravidla(): string {
  const css = `
  .param .hod { font-family:Saira; font-weight:800; font-size:15pt; line-height:1.1; margin:.6mm 0 .8mm; }
  .param h3 { font-size:8pt; color:#4a5470; }
  table.tab.prubeh td { font-size:8.4pt; line-height:1.22; padding:.7mm 2mm; vertical-align:top; height:auto; }
  table.tab.prubeh td:first-child { font-family:Saira; font-weight:800; white-space:nowrap; }
  .tok { display:flex; align-items:stretch; gap:1.6mm; }
  .tok .box { flex:1; padding:2.6mm 2.8mm; }
  .tok .box h3 { font-size:9pt; }
  .tok .sip { align-self:center; font-family:Saira; font-weight:800; font-size:12pt; }
  .tok .box p { font-size:8.3pt; line-height:1.3; }
  .figs { display:grid; grid-template-columns:repeat(6,1fr); gap:2mm; }
  .figs .cip { height:10mm; font-size:11pt; flex-direction:column; gap:0; line-height:1.05; }
  .figs .cip small { font-size:6.8pt; letter-spacing:.06em; }
  .shoda .box { padding:2mm 2.4mm; font-size:8.6pt; line-height:1.25; display:flex; gap:1.6mm; align-items:baseline; }
  .shoda .box b { font-family:Saira; font-size:11pt; }
  .sekce { margin:2.2mm 0 1.4mm; }
  .param .box { padding:2mm 3mm; font-size:9pt; }
  .dole { position:absolute; left:0; right:0; bottom:0; background:var(--modra); color:#fff; padding:5mm 12mm; display:flex; justify-content:space-between; font-family:Saira; font-weight:800; font-size:10.5pt; letter-spacing:.04em; }
  .dole span:last-child { color:var(--limetka); }`;
  const telo = `<section class="strana">${velkaHlava('Pravidla soutěže')}<div class="obsah" style="padding-top:3mm">
    ${sekce(1, 'O co jde')}
    <p>Soutěžíte v nepřímé srdeční masáži na figurínách, které měří každé stlačení. Nevyhrává ten, kdo mačká nejrychleji. Vyhrává ten, kdo mačká nejpřesněji.</p>
    <div class="mrizka m4 param" style="margin-top:2.4mm">
      <div class="box horni"><h3>Hloubka</h3><div class="hod">5 až 6 cm</div>Pořádně, ale ne víc.</div>
      <div class="box horni"><h3>Frekvence</h3><div class="hod">100 až 120</div>stlačení za minutu</div>
      <div class="box horni"><h3>Uvolnění</h3><div class="hod">Úplné</div>Hrudník se po každém stlačení vrátí.</div>
      <div class="box horni"><h3>Poloha rukou</h3><div class="hod">Střed hrudníku</div>Dolní polovina hrudní kosti.</div>
    </div>
    ${sekce(2, 'Jak soutěž probíhá')}
    <p>Soutěží se v rozjížďkách po nejvýš šesti týmech. Kvalifikace se hraje v QCPR v režimu Trénink, další kola v režimu CPR Game. Kola záleží na počtu týmů:</p>
    <table class="tab prubeh" style="margin-top:1.5mm"><thead><tr><th style="width:19mm">Týmů</th><th>Průběh soutěže</th></tr></thead><tbody>
      <tr><td>2 až 6</td><td><b>Liga.</b> Všichni hrají v každém kole a sbírají body za umístění. Poslední kolo je finále.</td></tr>
      <tr><td>7 až 12</td><td><b>Kvalifikace</b> ve 2 rozjížďkách, z každé jdou první 3 do <b>finále</b>. Ostatní mohou hrát malé finále.</td></tr>
      <tr><td>13 až 18</td><td><b>Kvalifikace</b> ve 3 rozjížďkách, z každé jdou první 4 do 2 <b>semifinále</b>, z každého semifinále první 3 do <b>finále</b>.</td></tr>
      <tr><td>19 až 24</td><td><b>Kvalifikace</b> ve 4 rozjížďkách, z každé jdou první 4 přímo do <b>rozstřelů</b>. Pátí a šestí hrají <b>boje o postup</b> o poslední dvě místa. Ze 3 rozstřelů jdou první 4 do 2 <b>semifinále</b>, ze semifinále první 3 do <b>finále</b>.</td></tr>
      <tr><td>25 až 48</td><td><b>Kvalifikace</b>, 18 nejlepších podle procent jde do 3 <b>rozstřelů</b>. Z každého rozstřelu jdou první 4 do 2 <b>semifinále</b>, z každého semifinále první 3 do <b>finále</b>.</td></tr>
    </tbody></table>
    ${sekce(3, 'Šest figurín, šest barev')}
    <p>Každá figurína má číslo a barvu. Stejné barvy vidíte na obrazovce i v aplikaci QCPR.</p>
    <div class="figs" style="margin-top:2.5mm">${FIGURINY.map((f) => `<div class="cip" style="background:${f.barva}">${f.cislo}<small>${f.nazev}</small></div>`).join('')}</div>
    ${sekce(4, 'Kdo vyhrává a co při shodě')}
    <p>V kvalifikaci rozhodují procenta z aplikace QCPR, v dalších kolech pořadí, které ukáže CPR Game. O postupu rozhoduje vždy jen výkon v daném kole. V celkovém pořadí je výš, kdo došel dál. Při shodě o postup lektor porovná hodnoty z téže rozjížďky v tomto pořadí:</p>
    <div class="mrizka m5 shoda" style="margin-top:2mm">
      <div class="box"><b>1.</b>správná hloubka</div><div class="box"><b>2.</b>úplné uvolnění</div><div class="box"><b>3.</b>správná frekvence</div><div class="box"><b>4.</b>správná poloha rukou</div>
      <div class="box limetka"><b>5.</b>rozstřel 1 minuta, jeden člověk bez střídání</div>
    </div>
    <p style="margin-top:2mm">Výsledek rozstřelu ukáže obrazovka. Skončí znovu shodou? Rozhodnou hodnoty z rozstřelu, jinak další rozstřel.</p>
    ${sekce(5, 'Co si pohlídat')}
    <div class="mrizka m2" style="gap:0 8mm"><ul class="odr">
      <li>Pamatujte si číslo a název svého týmu. Kartu týmu mějte u sebe.</li>
      <li>Nepřerušujte masáž, střídejte se rychle. Každá pauza snižuje účinnost resuscitace i vaše skóre.</li>
      <li>Když vás bolí záda nebo kolena, řekněte to lektorovi.</li>
    </ul><ul class="odr">
      <li>Sledujte obrazovku. Mezi koly se na ní střídá cesta do finále a rozdělení k figurínám. Pokus odstartuje lektor.</li>
      <li>Fandit ostatním je povolené i vítané.</li>
    </ul></div>
  </div><div class="dole"><span>NEŠKOLÍME, PŘIPRAVUJEME NA REÁLNÉ SITUACE</span><span>rychlici.cz</span></div></section>`;
  return dokument('KPR World Cup, pravidla pro účastníky', telo, css);
}

// ---------- 4. provozní pravidla pro lektory ----------

/** Snímek jako data URL, nebo null, když ještě nebyl pořízen. */
function snimek(nazev: string): string | null {
  for (const [typ, mime] of [['jpg', 'image/jpeg'], ['png', 'image/png']] as const) {
    const cesta = resolve(SNIMKY, `${nazev}.${typ}`);
    if (existsSync(cesta)) return `data:${mime};base64,${readFileSync(cesta).toString('base64')}`;
  }
  return null;
}

/** Obrázek s popiskem pod ním, nebo vedle něj přes celou šířku. Šířka obrázku v mm, bez snímku nic. */
function obrazek(nazev: string, popis: string, sirka: number, vedle = false): string {
  const src = snimek(nazev);
  if (!src) return '';
  return vedle
    ? `<figure class="snimek vedle" style="grid-template-columns:${sirka}mm 1fr"><img src="${src}" alt=""><figcaption>${popis}</figcaption></figure>`
    : `<figure class="snimek" style="width:${sirka}mm"><img src="${src}" alt=""><figcaption>${popis}</figcaption></figure>`;
}

function provozni(): string {
  const css = `.kroky2 { display:grid; grid-template-columns:1fr 1fr; gap:1.4mm 7mm; } .kroky2 > div { display:flex; gap:2.5mm; align-items:flex-start; }
  .kroky2 .n { flex:none; width:6mm; height:6mm; background:var(--modra); color:#fff; font-family:Saira; font-weight:800; font-size:9pt; display:flex; align-items:center; justify-content:center; border-radius:1mm; }
  .shoda5 .box { padding:2mm 2.4mm; font-size:8.6pt; line-height:1.25; display:flex; gap:1.6mm; align-items:baseline; } .shoda5 .box b { font-family:Saira; font-size:11pt; }
  .sekce { margin:3.4mm 0 1.8mm; } .obsah { padding-top:4mm; } .box { padding:2.4mm 3mm; } ul.check li { margin:.6mm 0; }
  .box ul li { font-size:9pt; }
  .snimky { display:flex; flex-wrap:wrap; gap:3.5mm 4mm; justify-content:space-between; margin-top:2mm; }
  .snimek img { display:block; width:100%; border:.35mm solid var(--linka); border-radius:1mm; }
  .snimek figcaption { font-size:8.6pt; line-height:1.3; margin-top:1.3mm; }
  .snimek.vedle { width:100%; display:grid; gap:5mm; align-items:center; } .snimek.vedle figcaption { margin-top:0; font-size:9.4pt; }
  .snimek figcaption b { font-family:Saira; font-weight:800; text-transform:uppercase; letter-spacing:.03em; }
  .s1 .sekce { margin:2.6mm 0 1.5mm; } .s1 .box { padding:2mm 2.8mm; } .s1 ul.check li, .s1 ul.odr li { margin:.4mm 0; } .s1 .zvyrazni { padding:2.4mm 3.5mm; }
  .sekce .c.obr { width:auto; padding:0 2mm; background:none; color:var(--modra); border:.4mm solid var(--modra); font-size:8pt; letter-spacing:.06em; }`;
  const sObr = snimek('obr-rozjizdka') !== null;
  const krok = (n: number, t: string) => `<div><span class="n">${n}</span><span>${t}</span></div>`;
  // Obrazové strany navazují na textovou část: místo čísla mají odkaz na ni, ať se čísla neopakují.
  const sekceObr = (k: number, nazev: string) => `<h2 class="sekce"><span class="c obr">K ČÁSTI ${k}</span>${nazev}</h2>`;
  const s1 = `<section class="strana s1">${velkaHlava('Provozní pravidla pro lektory')}<div class="obsah" style="padding-top:2.5mm">
    <div class="zvyrazni"><b>Aplikace plánuje a počítá. Lektoři řídí a rozhodují.</b> Na začátku zadáte počet lidí, režim a čas, aplikace navrhne plán kol a délky pokusů. Plán zkontrolujete a potvrdíte. Během soutěže hlídá skluz a pořadí, rozhodnutí ale vždy dělá lektor. Když selže technika, pokračujete podle papírové zálohy.</div>
    ${sekce(1, 'Kdo co dělá')}
    <div class="mrizka m2">
      <div class="box"><h3>Lektor 1 · stanoviště</h3><ul class="odr">
        <li>Moderuje a dává pokyny k nástupu.</li><li>Nastavuje režim a délku pokusu v QCPR a pokus v QCPR startuje. Čas měří jen QCPR.</li>
        <li>Při jednom projektoru přepíná mezi tabletem a MacBookem.</li><li>Po pokusu čte nahlas procenta, v CPR Game pořadí.</li></ul></div>
      <div class="box"><h3>Lektor 2 · administrace</h3><ul class="odr">
        <li>Vyvolá rozjížďku na obrazovku. Nic dalšího nespouští.</li><li>V kvalifikaci zapisuje procenta, v CPR Game pořadí.</li>
        <li>Kontroluje, že sedí tým, figurína a barva, a zveřejňuje.</li><li>Svolává další soutěžící předem.</li></ul></div>
    </div>
    ${sekce(2, 'Před akcí')}
    <div class="mrizka m2">
      <div class="box"><h3>Ve skladu</h3><ul class="check">
        <li>Šest figurín nabitých a spárovaných v QCPR, tablet nabitý.</li><li>Barvy v QCPR sedí s cedulemi 1 až 6.</li>
        <li>Šest zalaminovaných cedulí, karty týmů, propisky.</li><li>Pravidla pro účastníky a vytištěná papírová záloha.</li>
        <li>Seznam účastníků načtený v sekci Týmy, štítky M/Ž zkontrolované.</li>
        <li>MacBook, nabíječka, redukce na HDMI, při jednom projektoru HDMI přepínač a redukce pro tablet.</li></ul></div>
      <div class="box"><h3>Na místě</h3><ul class="check">
        <li>Projektor jako rozšířený monitor, ne zrcadlení, a posunutý v Uspořádat… na správnou stranu.</li>
        <li>Aplikace ve dvou oknech: administrace na MacBooku, obrazovka na projektoru přes celou plochu (klávesa F).</li>
        <li>Nová soutěž pro tuto akci: sekce Soutěže, tlačítko Nová soutěž. Starou soutěž tam můžete smazat.</li>
        <li>Zadaný počet lidí, režim a čas. Plán potvrzený, nouzový Excel stažený.</li><li>MacBook se neuspává, zapnuté Nerušit.</li>
        <li>Zkušební pokus se propsal na obrazovku.</li></ul></div>
    </div>
    ${sekce(3, 'Nastavení aplikace QCPR')}
    <div class="mrizka m2">
      <div class="box"><h3>Kvalifikace · režim Trénink</h3><ul class="check"><li>Zvolte Trénink, CPR, pouze masáž.</li><li>Délku nastavte podle plánu kola v naší aplikaci.</li><li>Každý tým startuje v QCPR sám, jakmile je připravený.</li></ul></div>
      <div class="box"><h3>Další kola · režim CPR Game</h3><ul class="check"><li>Zvolte CPR Game.</li><li>Délku nastavte podle plánu kola v naší aplikaci.</li><li>Společný start v QCPR, Lektor 1 odpočítá nahlas 3, 2, 1.</li></ul></div>
    </div>
    <p style="margin-top:2.5mm"><b>Figuríny připojujte postupně v pořadí 1 až 6.</b> Jako první připojte figurínu 1, pak 2, 3 a dál. Jen tak čísla v QCPR sedí s cedulemi a s obrazovkou. Rozjížďka s méně než 6 týmy (rozstřel, rozstřel ze shody, opravná rozjížďka): aplikace u ní napíše, které figuríny se použijí. Nepoužité figuríny nechte připojené, neodpojujte je.</p>
    ${sekce(4, 'Úvod a ukázka')}
    <p>Na projektor dejte <b>Pravidla soutěže</b>: tlačítko Pravidla na obrazovku v sekci Účastníci, nebo PRAVIDLA SOUTĚŽE v sekci Obraz. Ukažte čtyři hodnocené parametry: hloubku 5 až 6 cm, frekvenci 100 až 120 za minutu, úplné uvolnění a ruce ve středu hrudníku. Předveďte rychlé střídání v týmu. Kdy se kdo vystřídá, je na týmu. Řekněte nahlas, že kdo nemůže klečet nebo má potíže se zády, může fandit nebo zapisovat bez ztráty bodů pro tým. Připomeňte, že soutěž hodnotí jen stlačování hrudníku. Skutečná pomoc začíná bezpečností a voláním 155, celý postup podle ERC Guidelines 2025 trénujeme na kurzu.</p>
  </div>${pata('KPR WORLD CUP · Provozní pravidla pro lektory', 1)}</section>`;
  const s2 = `<section class="strana">${hlava()}<div class="obsah">
    ${sekce(5, 'Průběh každé rozjížďky')}
    <div class="kroky2">
      ${krok(1, '<b>Lektor 2</b> vyvolá rozjížďku. Obrazovka ukáže týmy, čísla figurín a barvy.')}
      ${krok(2, 'Týmy nastoupí k figurínám podle cedulí.')}
      ${krok(3, '<b>Lektor 1</b> nastaví v QCPR režim a délku. Při jednom projektoru přepne na tablet.')}
      ${krok(4, 'Start jen v QCPR. Obrazovka ukazuje PROBÍHÁ · ČAS MĚŘÍ QCPR.')}
      ${krok(5, 'Po pokusu <b>Lektor 1</b> čte výsledky podle figurín, <b>Lektor 2</b> je zapisuje do tabulky.')}
      ${krok(6, 'Kontrola ve dvou: tým, figurína, barva, čísla.')}
      ${krok(7, 'Tlačítko Zveřejnit pošle na obrazovku celou rozjížďku najednou. Shodu rozhodněte hned.')}
      ${krok(8, 'Projektor zpátky na MacBook. Další tým už stojí připravený.')}
    </div>
    <p style="margin-top:2mm"><b>Mezi koly</b> obrazovka v režimu AUTOMATICKY každých 15 sekund střídá <b>cestu do finále</b>, u 7 až 12 týmů s malým finále i <b>cestu do malého finále</b>, a <b>rozdělení k figurínám</b>. Podržíte ji v sekci Obraz tlačítkem <b>Zastavit střídání</b>.</p>
    ${sekce(6, 'Zápis výsledků')}
    <div class="mrizka m2">
      <div class="box"><h3>Zapisujeme</h3><ul class="check"><li><b>Kvalifikace:</b> celkové skóre v procentech.</li><li><b>CPR Game:</b> pořadí z QCPR, to rozhoduje. Procenta jen když to stíháte.</li><li>Při stejných procentech v kvalifikaci i hloubku.</li></ul></div>
      <div class="box"><h3>Nikdy</h3><ul class="check"><li>Neodhadujeme chybějící hodnotu.</li><li>Nevymýšlíme výsledek týmu, který nesoutěžil. Označíme ho NENASTOUPIL.</li><li>Nezapisujeme do nevyvolané rozjížďky.</li></ul></div>
    </div>
    ${sekce(7, 'Shoda')}
    <p>Karta shody se ukáže hned pod rozjížďkou. Aplikace navrhne pořadí, lektor ho potvrdí nebo změní. O postupu rozhoduje jen výkon z téže rozjížďky, v tomto pořadí:</p>
    <div class="mrizka m5 shoda5" style="margin-top:2.5mm">
      <div class="box tmavy"><b>1.</b>správná hloubka</div><div class="box tmavy"><b>2.</b>úplné uvolnění</div><div class="box tmavy"><b>3.</b>správná frekvence</div><div class="box tmavy"><b>4.</b>správná poloha rukou</div>
      <div class="box limetka"><b>5.</b>rozstřel 1 minuta, jeden člověk bez střídání</div>
    </div>
    <p style="margin-top:2mm"><b>Rozdělení do skupin:</b> týmy už postoupily. Lektor návrh potvrdí, změní, nebo losuje.</p>
    ${sekce(8, 'Když nabíráte skluz')}
    <p>Aplikace ukazuje, kolik minut jste za plánem, a navrhne úpravu. Pořadí zásahů:</p>
    <div class="kroky2" style="margin-top:2mm">
      ${krok(1, 'Zrychlit nástupy a zápis.')}${krok(2, 'Zkrátit pokusy ve vyřazovacích kolech, nejméně na 2 minuty.')}
      ${krok(3, 'Vynechat nebo zrušit malé finále.')}${krok(4, 'Kvalifikaci a finále nikdy neškrtáme.')}
    </div>
    ${sekce(9, 'Když něco selže')}
    <div class="mrizka m2">
      <div class="box"><h3>Figurína nebo QCPR</h3>Pokus nejde vyhodnotit? Lektor 1 rozhodne o opakování. V řádku týmu klikněte na <b>…</b> a <b>Neplatný pokus</b>, tým jde znovu v témže kole.</div>
      <div class="box"><h3>Tým nesoutěží</h3>Odstoupil nebo nepřišel? V řádku týmu <b>…</b> a <b>Nenastoupil</b>. Nikdy ne Neplatný pokus, kolo by na tým čekalo.</div>
      <div class="box"><h3>Projektor</h3>Soutěž jede dál. Výsledky jsou uložené v administraci, obrazovka se po obnovení dorovná.</div>
      <div class="box"><h3>MacBook nebo aplikace</h3>Když nejde rychle obnovit, pokračujte v nouzovém Excelu nebo podle papírové zálohy turnaje.</div>
    </div>
  </div>${pata('KPR WORLD CUP · Provozní pravidla pro lektory', 2)}</section>`;
  const s3 = `<section class="strana">${hlava()}<div class="obsah">
    ${sekce(10, 'Jak se počítá pořadí')}
    <p>Pro dotazy účastníků. Formát volí aplikace podle počtu týmů:</p>
    <table class="tab mini" style="margin-top:2mm"><thead><tr><th style="width:22mm">Týmů</th><th>Formát</th></tr></thead><tbody>
      <tr><td>2 až 6</td><td><b>Liga.</b> Všichni v každém kole.</td></tr>
      <tr><td>7 až 12</td><td>Kvalifikace ve 2 rozjížďkách, z každé první 3 do finále. Kdo nepostoupí, může hrát malé finále.</td></tr>
      <tr><td>13 až 18</td><td>Kvalifikace ve 3 rozjížďkách, z každé první 4 do 2 semifinále, finále.</td></tr>
      <tr><td>19 až 24</td><td>Kvalifikace, boje o postup, 3 rozstřely, 2 semifinále, finále.</td></tr>
      <tr><td>25 až 48</td><td>Kvalifikace, 3 rozstřely, 2 semifinále, finále.</td></tr>
    </tbody></table>
    <div class="mrizka m2" style="margin-top:3mm">
      <div class="box"><h3>Vyřazovací kola</h3><ul class="odr">
        <li>V kvalifikaci rozhodují procenta, v CPR Game pořadí.</li>
        <li>Postupuje se podle místa v rozjížďce. Jen u 25 až 48 týmů se kvalifikace počítá ze všech rozjížděk dohromady podle procent.</li>
        <li>Celkové pořadí: kdo došel dál, je výš. Kdo vypadl ve stejném kole, řadí se podle místa v rozjížďce, pak podle procent. Když někomu chybí, místo je sdílené.</li>
        <li>Pořadí ve finále je konečné pořadí na místech 1 až 6.</li></ul></div>
      <div class="box"><h3>Liga</h3><ul class="odr">
        <li>Body za místo v kole: 1. místo tolik bodů, kolik je týmů, poslední 1 bod.</li>
        <li>Body se sčítají ze všech kol včetně prvního.</li>
        <li>Při rovnosti bodů rozhoduje místo ve finále, tedy v posledním kole.</li></ul></div>
      <div class="box"><h3>Sdílené místo</h3><ul class="odr">
        <li>Stejné procento v kvalifikaci znamená stejné místo. Další místo se přeskočí: 1., 1., 3.</li>
        <li>Postup se řídí pořadím v tabulce, ne číslem místa.</li>
        <li>Rozhoduje se jen shoda na hranici postupu, při rozdělení do dalšího kola nebo o místo ve finále. Postup viz část 7.</li></ul></div>
      <div class="box"><h3>Malé finále</h3><ul class="odr">
        <li>Jen u 7 až 12 týmů. Hrají ho týmy, které nepostoupily do finále, o 7. místo a níž.</li>
        <li>Je volitelné. Finále na něj nečeká, soutěž ale skončí, až jsou obě uzavřená.</li><li>Když se nedohraje, zrušte ho. Místa pak určí kvalifikace.</li></ul></div>
    </div>
    ${sekce(11, 'Vyhlášení')}
    <p>V sekci Obraz klikáte na jediné tlačítko <b>Další</b>. Nad ním je vždy napsané, co další klik udělá. Každý tým se odkryje jen jednou.</p>
    <div class="kroky2" style="margin-top:2mm">
      ${krok(1, 'Při 7 a více týmech první klik ukáže kartu se 7. místem a dalšími, bez procent. Potlesk všem.')}
      ${krok(2, 'Tabulka odkryje 6., 5. a 4. místo. Místa 1 až 3 zůstanou zakrytá s nápisem NA STUPNÍCH VÍTĚZŮ.')}
      ${krok(3, 'Další klik přepne na stupně vítězů, zatím prázdné.')}
      ${krok(4, 'Kliky odkryjí 3., 2. a 1. místo i se jmény členů. Mezi kliky zvěte tým dopředu a předejte cenu.')}
      ${krok(5, 'Po vítězi konfety a hláška Gratulujeme vítězům, děkujeme všem.')}
      ${krok(6, 'Obrazovka zůstane na stupních, třeba na společnou fotku.')}
    </div>
    <p style="margin-top:2mm">Při 6 a méně týmech se karta neukáže. Při 4 týmech tabulka odkryje jen 4. místo, při 3 a méně se jde rovnou na stupně.</p>
    <div class="box tmavy" style="margin-top:3mm"><h3>Na konci</h3>Vyhlaste pořadí na obrazovce, stáhněte export výsledků a nechte aplikaci uložit zálohu. Teprve potom zavírejte okna.</div>
  </div>${pata('KPR WORLD CUP · Provozní pravidla pro lektory', sObr ? (snimek('obr-pavouk') ? 5 : 4) : 3)}</section>`;
  // Obrazové strany: každá hned za textem, ke kterému patří. Bez snímků se vynechají.
  const PATA = 'KPR WORLD CUP · Provozní pravidla pro lektory';
  const obrA = !sObr ? '' : `<section class="strana">${hlava()}<div class="obsah">
    ${sekceObr(5, 'Rozjížďka v obrazech')}
    <div class="snimky">
      ${obrazek('admin-qcpr', '<b>Pruh nad rozjížďkami.</b> Co nastavit v QCPR a jak dlouhý je pokus. Lektor 1 podle něj nastaví tablet.', 186)}
      ${obrazek('admin-rozjizdka', '<b>Karta rozjížďky v administraci.</b> Lektor 2 ji vyvolá na obrazovku, zapíše do tabulky všechny figuríny a klikne na Zveřejnit. Enter skočí na další pole. Zelený štítek ZVEŘEJNĚNO znamená, že výsledek už je na obrazovce.', 128, true)}
      ${obrazek('obr-rozjizdka', '<b>Obrazovka během rozjížďky.</b> Tým, číslo a barva figuríny. Aplikace nic neměří, čas běží jen v QCPR. Výsledky naskočí po zveřejnění.', 91, true)}
      ${obrazek('admin-figuriny', '<b>Kolo v CPR Game, méně než 6 týmů.</b> Do sloupce Pořadí se píše pořadí z QCPR. Aplikace napíše, které figuríny se použijí, ostatní nechte připojené.', 128, true)}
    </div>
  </div>${pata(PATA, 3)}</section>`;
  const obrM = !sObr || !snimek('obr-pavouk') ? '' : `<section class="strana">${hlava()}<div class="obsah">
    ${sekceObr(5, 'Mezi koly v obrazech')}
    <div class="snimky">
      ${obrazek('obr-pavouk', '<b>Cesta do finále.</b> Celá cesta turnajem s časy kol. Mezi koly se v režimu AUTOMATICKY po 15 sekundách střídá s rozdělením k figurínám, u 7 až 12 týmů s malým finále i s cestou do malého finále.', 186)}
      ${obrazek('obr-postup', '<b>Rozdělení k figurínám.</b> Nadpis říká, kam se postupuje. Pod ním rozdělení týmů do rozjížděk a k figurínám. Chcete ho podržet? V sekci Obraz klikněte Zastavit střídání.', 91, true)}
    </div>
    <div class="box" style="margin-top:4mm"><h3>Co ukazuje obrazovka ve výsledcích a v cestě do finále</h3><ul class="odr">
      <li>Limetková čára je hranice postupu. Kdo je nad ní, jde dál.</li>
      <li>Červeně přeškrtnutý tým v soutěži jistě skončil. Přeškrtne se, až když o něm nerozhoduje žádný další výsledek ani shoda.</li>
      <li>Štítek nebo popisek pod čarou říká, kam tým jde jinam: MALÉ FINÁLE, BOJ O POSTUP, ROZSTŘELY.</li>
      <li>Nad 18 týmy ve sloupci ukazuje cesta do finále jen čísla týmů.</li></ul></div>
  </div>${pata(PATA, 4)}</section>`;
  const obrB = !sObr ? '' : `<section class="strana">${hlava()}<div class="obsah">
    ${sekceObr(7, 'Shoda v obrazech')}
    <div class="snimky">
      ${obrazek('admin-shoda', '<b>Karta v administraci, tady rozdělení do skupin.</b> Aplikace navrhne pořadí a důvod. Lektor klikne na Potvrdit návrh, nebo na týmy od nejlepšího a Uložit rozhodnutí. U shody o postup vypadá stejně, porovnává čtyři hodnoty z rozjížďky.', 110, true)}
      ${obrazek('obr-rozstrel', '<b>Výsledek rozstřelu na obrazovce.</b> Ukáže se sám na 20 sekund po potvrzení rozstřelu. Vpravo je napsané, kam tým jde dál. Stejný výsledek zůstane v administraci nad rozjížďkami, dokud ho neskryjete. Skončí rozstřel znovu shodou? Rozhodněte podle parametrů, jinak založte další rozstřel.', 91, true)}
    </div>
    ${sekceObr(11, 'Vyhlášení v obrazech')}
    <div class="snimky">
      ${obrazek('obr-zbytek', '<b>Karta od 7. místa.</b> První klik. Všechny týmy od 7. místa najednou, bez procent.', 59)}
      ${obrazek('obr-tabulka', '<b>Tabulka.</b> Kliky odkryjí 6., 5. a 4. místo s výsledky. První tři zůstanou zakrytá.', 59)}
      ${obrazek('obr-stupne', '<b>Stupně vítězů.</b> Odkrývají se 3., 2. a 1. místo. Po vítězi konfety a poděkování všem.', 59)}
      ${obrazek('admin-vyhlaseni', '<b>Ovládání v sekci Obraz.</b> Jedno tlačítko Další. Nad ním je vždy napsané, co další klik udělá.', 110, true)}
    </div>
  </div>${pata(PATA, snimek('obr-pavouk') ? 6 : 5)}</section>`;
  return dokument('KPR World Cup, provozní pravidla pro lektory', s1 + s2 + obrA + obrM + s3 + obrB, css);
}

// ---------- 5. papírová záloha turnaje ----------

interface RadekArchu {
  fig: number;
  pred?: string;
  volna?: boolean;
}

/** Arch jedné rozjížďky. Hodnoty se zapisují ručně. */
function arch(o: { nazev: string; rezim: string; radky: RadekArchu[]; predNazev?: string; pravidlo: string; poznamka?: string }): string {
  const sPred = !!o.predNazev;
  return `<div class="arch">
    <div class="arch-hlava"><h3>${o.nazev}</h3><div class="meta">${o.rezim} · délka <span class="vyplnit" style="min-width:9mm"></span> min · začátek <span class="vyplnit" style="min-width:14mm"></span> · zapsal <span class="vyplnit" style="min-width:24mm"></span></div></div>
    ${o.poznamka ? `<div class="pozn" style="margin:-0.5mm 0 1.5mm">${o.poznamka}</div>` : ''}
    <table class="tab"><thead><tr>
      <th style="width:16mm">Figurína</th>${sPred ? `<th style="width:21mm">${o.predNazev}</th>` : ''}
      <th style="width:13mm">Tým č.</th><th>Název týmu</th><th style="width:16mm">Celkem %</th>
      <th style="width:13.5mm">Hloubka %</th><th style="width:13.5mm">Uvolnění %</th><th style="width:13.5mm">Frekvence %</th><th style="width:13.5mm">Poloha rukou %</th>
      <th style="width:11.5mm">Místo</th><th style="width:15mm">Postup</th></tr></thead><tbody>
      ${o.radky
        .map((r) => {
          const tridaVolna = r.volna ? 'volna' : '';
          return `<tr><td style="padding:1mm"><div class="cip" style="background:${barva(r.fig)};height:7.2mm;width:100%;flex-direction:column;gap:0;line-height:1"><span style="font-size:10pt">${r.fig}</span><span style="font-size:5.4pt;letter-spacing:.04em">${nazevBarvy(r.fig)}</span></div></td>
            ${sPred ? `<td class="pred ${r.volna ? 'volna' : 'sedy'}">${r.pred ?? ''}</td>` : ''}
            ${r.volna ? `<td class="volna" colspan="9" style="font-size:7.6pt;color:#6b7591">figurína zůstane volná</td>` : `<td class="${tridaVolna}"></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td>`}</tr>`;
        })
        .join('')}
    </tbody></table>
    <div class="arch-pata">${o.pravidlo}</div></div>`;
}

const rad6 = (pred?: (i: number) => string, volneOd = 7): RadekArchu[] =>
  [1, 2, 3, 4, 5, 6].map((fig) => ({ fig, pred: fig >= volneOd ? '' : pred?.(fig - 1), volna: fig >= volneOd }));

function zaloha(): string {
  const css = `
  .arch { margin-bottom:6mm; }
  .arch-hlava { display:flex; justify-content:space-between; align-items:baseline; gap:4mm; margin-bottom:1.8mm; border-bottom:.8mm solid var(--modra); padding-bottom:1.2mm; }
  .arch-hlava h3 { font-size:13pt; white-space:nowrap; }
  .arch-hlava .meta { font-size:7.8pt; white-space:nowrap; }
  .arch table.tab td { height:11.5mm; }
  .arch-pata { font-size:8.3pt; margin-top:1.4mm; padding:1.6mm 2.5mm; background:var(--seda); border-left:1.2mm solid var(--limetka); }
  .tok { display:grid; grid-template-columns:repeat(5,1fr); gap:2mm; }
  .tok .box { padding:2.6mm; font-size:8.4pt; line-height:1.3; }
  .tok .box h3 { font-size:9.5pt; }
  .tok .velke { font-family:Saira; font-weight:800; font-size:15pt; display:block; margin:.5mm 0 1mm; }
  .uvod h1 { font-size:24pt; margin:2mm 0 1mm; }
  .nahled td, .nahled th { text-align:center; }
  .tymy { columns:5; column-gap:4mm; font-size:8.2pt; }
  .tymy div { break-inside:avoid; display:flex; justify-content:space-between; border-bottom:.25mm solid var(--svetla); padding:.45mm 1mm; }
  .tymy div b { font-family:Saira; font-weight:800; }
  ol.kroky > li { font-size:9.4pt; }`;
  const str: string[] = [];
  let strana = 0;
  const pridej = (obsah: string) => {
    strana += 1;
    str.push(`<section class="strana">${hlava('PAPÍROVÁ ZÁLOHA')}<div class="obsah">${obsah}</div>${pata('KPR WORLD CUP · Papírová záloha turnaje', strana)}</section>`);
  };

  // Strana 1: kdy a jak
  pridej(`<div class="uvod"><div class="stitek" style="margin-top:0">Když selže technika</div><h1>Celý turnaj na papíře</h1>
    <p>Tento sešit stačí k tomu, abyste celý turnaj odehráli a vyhodnotili bez MacBooku, bez projektoru a bez naší aplikace. Pochopí ho i lektor, který soutěž nikdy neviděl. Měří dál figuríny a aplikace QCPR na tabletu, vy jen zapisujete, řadíte a vyhlašujete.</p></div>
    ${sekce(1, 'Kdy přejít na papír')}
    <ul class="odr"><li>MacBook nebo naše aplikace nefunguje a do 5 minut se nepodaří obnovit (zavřít a znovu otevřít aplikaci, načíst zálohu).</li>
    <li>Funguje počítač, jen ne naše aplikace? Rychlejší je stažený nouzový Excel.</li>
    <li>O přechodu rozhodne vedoucí lektor. Nahlas to oznámí účastníkům a turnaj pokračuje.</li>
    <li>Když nefunguje ani QCPR, výsledky nejde férově změřit. Pokračujte jako trénink bez pořadí a vyhlášení vynechte.</li></ul>
    ${sekce(2, 'Co potřebujete')}
    <ul class="check"><li>Tento sešit, dvě propisky, podložku.</li><li>Tablet s QCPR a šest figurín s cedulemi 1 až 6.</li><li>Stopky v telefonu pro hlídání času mezi rozjížďkami.</li><li>Karty týmů. Čísla týmů platí stejně jako v aplikaci.</li></ul>
    ${sekce(3, 'Kdo co dělá')}
    <div class="mrizka m2">
      <div class="box"><h3>Lektor 1 · stanoviště</h3><ul class="odr"><li>Volá týmy k figurínám a startuje pokus v QCPR, v CPR Game povelem 3, 2, 1.</li><li>Po pokusu čte nahlas z QCPR výsledky po figurínách.</li><li>Rozhoduje o neplatném pokusu a o shodě.</li></ul></div>
      <div class="box"><h3>Lektor 2 · zapisovatel</h3><ul class="odr"><li>Předem vyplní do archu, kdo jde na kterou figurínu, a přečte to nahlas.</li><li>Zapisuje výsledky, řadí, vyznačí postup.</li><li>Vyhlašuje, kdo jde dál, a připraví arch dalšího kola.</li></ul></div>
    </div>
    ${sekce(4, 'Přechod uprostřed turnaje')}
    <p>Rozjížďky, jejichž výsledky znáte (z obrazovky, z poznámek nebo z QCPR), opište do archů. Rozjížďku, jejíž výsledky neznáte, nechte odehrát znovu. Pokračujte tam, kde jste skončili.</p>
    ${sekce(5, 'Zásady zápisu')}
    <ul class="odr"><li>Zapisujte jen hodnoty, které ukázala aplikace QCPR. Chybějící hodnotu nedopočítávejte, nechte ji prázdnou a napište poznámku na okraj.</li>
    <li>Po zapsání přečtěte řádek zpátky nahlas: „figurína 3, tým 15, 78 procent“, v CPR Game „druhé místo“. Lektor 1 potvrdí.</li>
    <li>Oprava: starou hodnotu přeškrtněte jednou čarou, napište novou a připojte parafu. Nikdy nepřepisujte přes sebe.</li>
    <li>Pořadí v kvalifikaci: místo 1 má nejvyšší celkové skóre. Shodu řešte podle části 8.</li>
    <li>Pořadí v CPR Game: do sloupce Místo opište pořadí z QCPR. To rozhoduje.</li></ul>`);

  // Strana 2: průběh a pravidla postupu
  pridej(`${sekce(6, 'Průběh turnaje pro 19 až 24 týmů')}
    <div class="tok">
      <div class="box tmavy"><h3>Kvalifikace</h3><span class="velke">4 × 6</span>Trénink, CPR, pouze masáž. Z každé rozjížďky první 4 přímo dál.</div>
      <div class="box tmavy"><h3>Boje o postup</h3><span class="velke">2 × 4</span>CPR Game, figuríny 1 až 4. 5. místa hrají o 17. místo, 6. místa o 18. místo.</div>
      <div class="box tmavy"><h3>Rozstřely</h3><span class="velke">3 × 6</span>CPR Game. 16 přímo postupujících a 2 vítězové bojů. Z každého první 4.</div>
      <div class="box tmavy"><h3>Semifinále</h3><span class="velke">2 × 6</span>CPR Game. Z každého první 3.</div>
      <div class="box limetka"><h3>Finále</h3><span class="velke">6</span>CPR Game. Konečné pořadí.</div>
    </div>
    <p style="margin-top:2.5mm"><b>Délky pokusů:</b> kvalifikace 5 minut, ostatní kola 4 minuty, mezi rozjížďkami 3 minuty na přechod. S úvodem 10 minut a vyhlášením 10 minut to je 108 minut. Když nabíráte skluz, zkraťte pokusy ve vyřazovacích kolech na 3 nebo 2 minuty. Kvalifikaci a finále neškrtejte.</p>
    ${sekce(7, 'Pravidla postupu krok za krokem')}
    <ol class="kroky">
      <li><b>Kvalifikace.</b> Týmy jdou do rozjížděk podle čísel: rozjížďka 1 týmy 1 až 6, rozjížďka 2 týmy 7 až 12 a tak dál. Tým s nejnižším číslem v rozjížďce jde na figurínu 1. Pořadí se počítá v každé rozjížďce zvlášť. Místa 1 až 4 postupují přímo do rozstřelů.</li>
      <li><b>Boj o 17. místo.</b> Týmy z 5. míst všech rozjížděk, na figuríny 1 až 4 v pořadí rozjížděk. Vítěz postupuje do rozstřelů.</li>
      <li><b>Boj o 18. místo.</b> Týmy z 6. míst všech rozjížděk, stejně. Vítěz postupuje do rozstřelů.</li>
      <li><b>Nasazení do rozstřelů.</b> 16 přímo postupujících seřaďte nejdřív podle místa v rozjížďce: vítězové rozjížděk, pak druzí, třetí a čtvrtí. Týmy se stejným místem seřaďte podle procent z kvalifikace, nejvyšší první. Vítěz boje o 17. místo je nasazený 17, vítěz boje o 18. místo nasazený 18. Do rozstřelů je rozdělí hadem tabulka Nasazení do rozstřelů.</li>
      <li><b>Rozstřely.</b> Z každého rozstřelu postupují první 4, celkem 12.</li>
      <li><b>Rozdělení do semifinále.</b> Losem (výchozí), nebo hadem podle pořadí v rozstřelech. Postup je na archu Rozdělení do semifinále.</li>
      <li><b>Semifinále.</b> Z každého semifinále postupují první 3 do finále.</li>
      <li><b>Finále.</b> Na figurínu 1 jde vítěz semifinále 1, na figurínu 2 vítěz semifinále 2, na 3 druhý ze semifinále 1, na 4 druhý ze semifinále 2, na 5 a 6 třetí. Pořadí ve finále je konečné pořadí na místech 1 až 6.</li>
      <li><b>Konečné pořadí 7 až 24.</b> Vyplňte podle archu Konečné pořadí. Kdo vypadl v pozdějším kole, je vždy před tím, kdo vypadl dřív.</li>
    </ol>
    ${sekce(8, 'Shoda')}
    <p>V kvalifikaci rozhodněte každou shodu v rozjížďce hned: místa 1 až 4 určují nasazení do rozstřelů, 5. a 6. místo boje o postup. Porovnávejte jen hodnoty z téže rozjížďky. V CPR Game určuje místa pořadí z QCPR, shodu tam řešte jen tehdy, když QCPR pořadí neurčí. Rozhoduje v tomto pořadí: <b>1.</b> správná hloubka, <b>2.</b> úplné uvolnění, <b>3.</b> správná frekvence, <b>4.</b> správná poloha rukou. Vyhrává vyšší procento, chybějící hodnota není nula. Když nerozhodne nic, <b>rozstřel</b>: CPR Game, 1 minuta, za tým jeden člověk bez střídání. Každou shodu zapište do archu Shody a rozhodnutí.`);

  // Strana 3: rozjížďka krok za krokem, neplatný pokus, jiný počet týmů
  const velikosti = [24, 23, 22, 21, 20, 19].map((n) => `<tr><td>${n}</td><td>${vyrovnaneRozjizdky(Array.from({ length: n }, (_, i) => String(i))).map((g) => g.length).join(', ')}</td><td>${n >= 22 ? '4 týmy' : n === 21 ? '4 týmy' : n === 20 ? '4 týmy' : '3 týmy'}</td><td>${n >= 22 ? `${n === 24 ? 4 : n === 23 ? 3 : 2} týmy` : n === 21 ? '1 tým, postupuje bez boje' : 'nehraje se'}</td><td>${n >= 21 ? 18 : 17}</td></tr>`).join('');
  pridej(`${sekce(9, 'Jedna rozjížďka krok za krokem')}
    <ol class="kroky">
      <li>Zapisovatel vyplní do archu čísla a názvy týmů podle figurín a přečte je nahlas. Týmy nastoupí k figurínám podle cedulí.</li>
      <li>Lektor 1 nastaví v QCPR režim a délku z hlavičky archu. Zapisovatel napíše délku a čas začátku.</li>
      <li>Start v QCPR. V Tréninku startuje každý tým sám, jakmile je připravený. V CPR Game společný start, Lektor 1 odpočítá nahlas 3, 2, 1. Čas hlídá QCPR.</li>
      <li>Po pokusu Lektor 1 čte z QCPR po figurínách v kvalifikaci celkové skóre, v CPR Game pořadí. Zapisovatel zapisuje a čte zpátky.</li>
      <li>V kvalifikaci zapisovatel seřadí týmy podle celkového skóre a vyplní sloupec Místo. V CPR Game do něj rovnou patří pořadí z QCPR.</li>
      <li>Do sloupce Postup napíše, kam tým jde, podle pravidla pod tabulkou. Shoda na hranici postupu? Rozhodněte ji hned.</li>
      <li>Lektor 1 vyhlásí, kdo postupuje. Zapisovatel přepíše postupující do archu dalšího kola.</li>
    </ol>
    ${sekce(10, 'Neplatný pokus a tým, který nesoutěží')}
    <p>Když figurína nebo QCPR selže a pokus nejde vyhodnotit, rozhodne Lektor 1 o opakování. Do řádku napište NEPLATNÝ. Tým jde znovu na konci téhož kola. Zapište ho na prázdný arch jako opravnou rozjížďku a jeho nový výsledek přeneste do původního archu.</p>
    <p>Když tým odstoupí nebo nepřijde, napište NENASTOUPIL a důvod. Znovu nejde a je pod všemi s výsledkem.</p>
    ${sekce(11, 'Méně než 24 týmů')}
    <p>Pravidla zůstávají stejná, mění se jen velikost rozjížděk. V rozjížďce s 5 týmy není 6. místo. Kdo je v boji o místo sám, postupuje bez boje. Když v rozstřelu chybí nasazený, jeho figurína zůstane volná.</p>
    <table class="tab mini nahled" style="margin-top:2mm"><thead><tr><th>Týmů</th><th>Kvalifikační rozjížďky</th><th>Boj o 17. místo</th><th>Boj o 18. místo</th><th>Do rozstřelů</th></tr></thead><tbody>${velikosti}</tbody></table>
    ${sekce(12, 'Jiný počet týmů')}
    <table class="tab mini"><thead><tr><th style="width:22mm">Týmů</th><th>Průběh</th></tr></thead><tbody>
      <tr><td>2 až 6</td><td><b>Liga.</b> Počet kol je v plánu z aplikace, obvykle 3. Všichni v každém kole, první kolo Trénink, další CPR Game. Body za místo v kole: 1. místo tolik bodů, kolik je týmů, poslední 1 bod. Vítěz má nejvíc bodů, při rovnosti rozhoduje místo ve finále (posledním kole).</td></tr>
      <tr><td>7 až 12</td><td>Kvalifikace ve 2 rozjížďkách. Z každé rozjížďky jdou první 3 do finále: figurína 1 vítěz rozjížďky 1, 2 vítěz rozjížďky 2, 3 a 4 druzí, 5 a 6 třetí. Ostatní mohou hrát malé finále, finále na něj nečeká.</td></tr>
      <tr><td>13 až 18</td><td>Kvalifikace ve 3 rozjížďkách. Z každé rozjížďky jdou první 4 do 2 semifinále (los, nebo had podle místa v rozjížďce a procent), z každého první 3 do finále.</td></tr>
      <tr><td>19 až 24</td><td>Tento sešit.</td></tr>
      <tr><td>25 až 48</td><td>Kvalifikace. 18 nejlepších podle procent jde do 3 rozstřelů, rozdělení podle tabulky Nasazení. Z každého první 4 do semifinále, z každého semifinále první 3 do finále.</td></tr>
    </tbody></table>
    <p class="pozn" style="margin-top:1.5mm">Pro jiný počet týmů použijte prázdné archy na konci sešitu. Méně než 8 lidí soutěží jako jednotlivci.</p>`);

  // Strana 4: rozdělení do týmů
  const radkyTymu: string[] = [];
  for (let lidi = 16; lidi <= 125; lidi++) {
    const n = navrhTymu(lidi)!;
    const po5 = n.velikosti.filter((x) => x === 5).length;
    const po4 = n.velikosti.filter((x) => x === 4).length;
    const po3 = n.velikosti.filter((x) => x === 3).length;
    const rozpis = [po5 && `${po5}×5`, po4 && `${po4}×4`, po3 && `${po3}×3`].filter(Boolean).join(' ');
    radkyTymu.push(`<div><span><b>${lidi}</b> lidí</span><span><b>${n.tymu}</b> (${rozpis})</span></div>`);
  }
  pridej(`${sekce(13, 'Rozdělení do týmů')}
    <ol class="kroky">
      <li>Spočítejte lidi a v tabulce najděte, kolik bude týmů a jak velkých. Například 110 lidí je 24 týmů: 14 týmů po 5 a 10 týmů po 4.</li>
      <li>Rozdělte lidi do týmů a každému týmu dejte kartu týmu. Karty rozdávejte v pořadí čísel od 1.</li>
      <li>Tým napíše na kartu název a jména členů. Číslo týmu určuje, ve které kvalifikační rozjížďce a na které figuríně začíná.</li>
      <li>Do Soupisky týmů zapište název a počet členů každého týmu.</li>
    </ol>
    <p style="margin:2mm 0 3mm">Tým má 4 nebo 5 lidí. Počet týmů aplikace volí tak, aby byly co nejvíc zaplněné rozjížďky po 6 figurínách.</p>
    <div class="tymy">${radkyTymu.join('')}</div>`);

  // Strana 5: soupiska
  const sk = vyrovnaneRozjizdky(Array.from({ length: 24 }, (_, i) => String(i + 1)));
  const kde = (n: number) => {
    const r = sk.findIndex((g) => g.includes(String(n)));
    return `${r + 1} / ${sk[r].indexOf(String(n)) + 1}`;
  };
  pridej(`${sekce(14, 'Soupiska týmů')}
    <p class="pozn" style="margin-bottom:2mm">Sloupec Rozjížďka / figurína platí pro 24 týmů. Při menším počtu použijte tabulku Méně než 24 týmů.</p>
    <table class="tab nizka"><thead><tr><th style="width:13mm">Tým č.</th><th>Název týmu</th><th style="width:17mm">Počet členů</th><th style="width:26mm">Rozjížďka / figurína</th><th style="width:44mm">Poznámka</th></tr></thead><tbody>
      ${Array.from({ length: 24 }, (_, i) => `<tr><td class="saira" style="text-align:center">${i + 1}</td><td></td><td></td><td class="pred sedy" style="text-align:center">${kde(i + 1)}</td><td></td></tr>`).join('')}
    </tbody></table>`);

  // Kvalifikace
  const kvalPravidlo = '<b>Místa 1 až 4</b> postupují do rozstřelů (napište R). <b>5. místo</b> jde do boje o 17. místo (napište 17), <b>6. místo</b> do boje o 18. místo (napište 18).';
  const kval = (i: number) =>
    arch({ nazev: `Kvalifikace · rozjížďka ${i}`, rezim: 'Trénink, CPR, pouze masáž', radky: rad6(), pravidlo: kvalPravidlo, poznamka: `Při 24 týmech týmy ${(i - 1) * 6 + 1} až ${i * 6}, tým s nejnižším číslem na figurínu 1.` });
  pridej(`${kval(1)}${kval(2)}`);
  pridej(`${kval(3)}${kval(4)}`);

  // Boje
  const boj = (misto: number, z: string) =>
    arch({
      nazev: `Boj o ${misto}. místo`, rezim: 'CPR Game', predNazev: 'Kdo',
      radky: rad6((i) => `${z} z rozjížďky ${i + 1}`, 5), pravidlo: `<b>Vítěz</b> postupuje do rozstřelů jako nasazený ${misto}.`,
      poznamka: `Hrají týmy z ${z === '5.' ? '5.' : '6.'} míst kvalifikačních rozjížděk.`,
    });
  pridej(`${boj(17, '5.')}${boj(18, '6.')}`);

  // Nasazení do rozstřelů
  const nas = Array.from({ length: 18 }, (_, p) => ({ s: p + 1, r: had(p, 3) + 1, f: Math.floor(p / 3) + 1 }));
  pridej(`${sekce(15, 'Nasazení do rozstřelů')}
    <ol class="kroky"><li>Vypište 16 přímo postupujících (místa 1 až 4 ze všech kvalifikačních rozjížděk) a jejich procenta z kvalifikace.</li>
    <li>Seřaďte je nejdřív podle místa v rozjížďce: 4 vítězové rozjížděk jsou nasazení 1 až 4, druzí 5 až 8, třetí 9 až 12, čtvrtí 13 až 16. Uvnitř stejného místa rozhoduje vyšší procento z kvalifikace.</li>
    <li>Nasazený 17 je vítěz boje o 17. místo, nasazený 18 vítěz boje o 18. místo.</li>
    <li>Sloupce Rozstřel a Figurína jsou předvyplněné. Přepište týmy do archů rozstřelů.</li></ol>
    <p class="pozn" style="margin:1.5mm 0 2.5mm">Stejné místo v rozjížďce i stejné procento u dvou nasazených, kteří by šli do různých rozstřelů? Výš je ten s lepší hloubkou z kvalifikace, jinak losujte. Všichni už postoupili.</p>
    <table class="tab nizka"><thead><tr><th style="width:18mm">Nasazený</th><th style="width:15mm">Tým č.</th><th>Název týmu</th><th style="width:22mm">Kvalifikace %</th><th style="width:20mm">Rozstřel</th><th style="width:24mm">Figurína</th></tr></thead><tbody>
      ${nas.map((x) => `<tr><td class="saira" style="text-align:center">${x.s}</td><td></td><td>${x.s === 17 ? '<span class="pozn">vítěz boje o 17. místo</span>' : x.s === 18 ? '<span class="pozn">vítěz boje o 18. místo</span>' : ''}</td><td></td><td class="sedy saira" style="text-align:center">${x.r}</td><td style="padding:1mm"><div class="cip" style="background:${barva(x.f)};height:6mm;width:100%;font-size:8pt;white-space:nowrap">${x.f} ${nazevBarvy(x.f)}</div></td></tr>`).join('')}
    </tbody></table>`);

  // Rozstřely
  const roz = (r: number) =>
    arch({
      nazev: `Rozstřel ${r}`, rezim: 'CPR Game', predNazev: 'Nasazený',
      radky: rad6((i) => `nasazený ${nas.find((x) => x.r === r && x.f === i + 1)!.s}`),
      pravidlo: '<b>Místa 1 až 4</b> postupují do semifinále (napište S).',
    });
  pridej(`${roz(1)}${roz(2)}`);
  pridej(`${roz(3)}
    ${sekce(16, 'Postupující do semifinále')}
    <p style="margin-bottom:2mm">Sem vypište 12 postupujících z rozstřelů. Místo a procento z rozstřelu potřebujete jen pro rozdělení hadem. Chybí procento? Použijte procento z kvalifikace.</p>
    <table class="tab mini"><thead><tr><th style="width:12mm">#</th><th style="width:16mm">Tým č.</th><th>Název týmu</th><th style="width:24mm">Z rozstřelu</th><th style="width:30mm">Místo v rozstřelu</th><th style="width:24mm">Rozstřel %</th></tr></thead><tbody>
      ${Array.from({ length: 12 }, (_, i) => `<tr><td class="saira" style="text-align:center">${i + 1}</td><td></td><td></td><td></td><td></td><td></td></tr>`).join('')}
    </tbody></table>`);

  // Rozdělení do semifinále
  const sfHad = Array.from({ length: 12 }, (_, p) => ({ s: p + 1, g: had(p, 2) + 1, f: Math.floor(p / 2) + 1 }));
  pridej(`${sekce(17, 'Rozdělení do semifinále')}
    <div class="mrizka m2">
      <div class="box"><h3>A. Losem (výchozí)</h3><ol class="kroky">
        <li>Čísla 12 postupujících týmů napište na stejné papírky, přeložte je a zamíchejte.</li>
        <li>Losujte před všemi. Prvních 6 vylosovaných jde do semifinále 1, na figuríny 1 až 6 v pořadí, jak byli vylosovaní.</li>
        <li>Zbylých 6 jde stejně do semifinále 2.</li></ol></div>
      <div class="box"><h3>B. Hadem podle rozstřelů</h3><ol class="kroky">
        <li>12 postupujících seřaďte: nejdřív vítězové rozstřelů, pak druzí, třetí a čtvrtí. Při stejném místě rozhodují procenta z rozstřelu. Když je nemají všichni, procenta z kvalifikace. Nejlepší je pořadí 1.</li>
        <li>Rozdělte je podle tabulky níže. Obě semifinále jsou pak stejně silná.</li></ol></div>
    </div>
    <table class="tab mini" style="margin-top:4mm"><thead><tr><th style="width:24mm">Pořadí z rozstřelů</th><th style="width:15mm">Tým č.</th><th>Název týmu</th><th style="width:26mm">Semifinále</th><th style="width:24mm">Figurína</th></tr></thead><tbody>
      ${sfHad.map((x) => `<tr><td class="saira" style="text-align:center">${x.s}</td><td></td><td></td><td class="sedy saira" style="text-align:center">${x.g}</td><td style="padding:.8mm"><div class="cip" style="background:${barva(x.f)};height:5mm;width:100%;font-size:8pt;white-space:nowrap">${x.f} ${nazevBarvy(x.f)}</div></td></tr>`).join('')}
    </tbody></table>
    ${sekce(18, 'Výsledek losu')}
    <div class="mrizka m2">${[1, 2].map((g) => `<table class="tab mini"><thead><tr><th colspan="3">Semifinále ${g}</th></tr><tr><th style="width:20mm">Figurína</th><th style="width:15mm">Tým č.</th><th>Název týmu</th></tr></thead><tbody>${[1, 2, 3, 4, 5, 6].map((f) => `<tr><td style="padding:.8mm"><div class="cip" style="background:${barva(f)};height:5mm;width:100%;font-size:8.5pt">${f}</div></td><td></td><td></td></tr>`).join('')}</tbody></table>`).join('')}</div>`);

  // Semifinále
  const sf = (g: number) => arch({ nazev: `Semifinále ${g}`, rezim: 'CPR Game', radky: rad6(), pravidlo: '<b>Místa 1 až 3</b> postupují do finále (napište F).' });
  pridej(`${sf(1)}${sf(2)}`);

  // Finále a shody
  const finPred = ['1. ze semifinále 1', '1. ze semifinále 2', '2. ze semifinále 1', '2. ze semifinále 2', '3. ze semifinále 1', '3. ze semifinále 2'];
  pridej(`${arch({ nazev: 'Finále', rezim: 'CPR Game', predNazev: 'Kdo', radky: rad6((i) => finPred[i]), pravidlo: 'Pořadí ve finále je konečné pořadí na místech 1 až 6. Rozhoduje pořadí z QCPR. <b>Kdyby ho QCPR neurčilo</b>, rozhodněte podle pravidel shody.' })}
    ${sekce(19, 'Shody a rozhodnutí')}
    <table class="tab"><thead><tr><th style="width:30mm">Kolo a rozjížďka</th><th style="width:28mm">Týmy ve shodě</th><th style="width:16mm">Skóre %</th><th>Rozhodlo (hloubka, uvolnění, frekvence, poloha, rozstřel)</th><th style="width:28mm">Pořadí po rozhodnutí</th><th style="width:16mm">Lektor</th></tr></thead><tbody>
      ${Array.from({ length: 7 }, () => '<tr><td></td><td></td><td></td><td></td><td></td><td></td></tr>').join('')}
    </tbody></table>`);

  // Konečné pořadí
  const faze = (m: number) => (m <= 6 ? 'Finále' : m <= 12 ? 'Semifinále' : m <= 18 ? 'Rozstřel' : m <= 21 ? 'Boj o 17. místo' : 'Boj o 18. místo');
  pridej(`${sekce(20, 'Konečné pořadí')}
    <ul class="odr" style="margin-bottom:2.5mm"><li><b>1 až 6:</b> pořadí ve finále.</li>
    <li><b>7 až 12:</b> ze semifinále nejdřív čtvrtí (7. a 8.), pak pátí (9. a 10.), pak šestí (11. a 12.). Stejné místo seřaďte podle procent v semifinále.</li>
    <li><b>13 až 18:</b> z rozstřelů nejdřív pátí (13. až 15.), pak šestí (16. až 18.). Stejné místo seřaďte podle procent v rozstřelu.</li>
    <li><b>19 až 21:</b> poražení v boji o 17. místo, <b>22 až 24:</b> poražení v boji o 18. místo, vždy podle místa v boji.</li>
    <li>Stejné nebo chybějící procento mimo finále znamená stejné místo.</li></ul>
    <table class="tab nizka"><thead><tr><th style="width:14mm">Místo</th><th style="width:15mm">Tým č.</th><th>Název týmu</th><th style="width:34mm">Vypadl v kole</th><th style="width:20mm">Skóre %</th></tr></thead><tbody>
      ${Array.from({ length: 24 }, (_, i) => `<tr${i === 5 || i === 11 || i === 17 || i === 20 ? ' style="border-bottom:.8mm solid var(--modra)"' : ''}><td class="saira" style="text-align:center">${i + 1}.</td><td></td><td></td><td class="pred sedy">${faze(i + 1)}</td><td></td></tr>`).join('')}
    </tbody></table>`);

  // Prázdné archy
  const prazdny = () => arch({ nazev: 'Rozjížďka <span class="vyplnit" style="min-width:60mm"></span>', rezim: 'Trénink / CPR Game', radky: rad6(), pravidlo: 'Postup: <span class="vyplnit" style="min-width:120mm"></span>' });
  pridej(`${prazdny()}${prazdny()}`);
  pridej(`${prazdny()}${prazdny()}`);

  return dokument('KPR World Cup, papírová záloha turnaje', str.join(''), css);
}

// ---------- výstup ----------

const DOKUMENTY: [string, () => string][] = [
  ['1 Papirova zaloha turnaje', zaloha],
  ['2 Cedule figurin 1 az 6', cedule],
  ['3 Karty tymu', kartyTymu],
  ['4 Pravidla pro ucastniky', pravidla],
  ['5 Provozni pravidla pro lektory', provozni],
];

mkdirSync(HTML, { recursive: true });
const prohlizec = await chromium.launch();
const stranka = await prohlizec.newPage();
for (const [nazev, fn] of DOKUMENTY) {
  const soubor = resolve(HTML, `${nazev}.html`);
  writeFileSync(soubor, fn());
  await stranka.goto(pathToFileURL(soubor).href);
  await stranka.evaluate(() => document.fonts.ready);
  await stranka.pdf({ path: resolve(VYSTUP, `KPR World Cup ${nazev}.pdf`), preferCSSPageSize: true, printBackground: true });
  if (NAHLED) {
    mkdirSync(NAHLED, { recursive: true });
    const strany = stranka.locator('.strana');
    const n = await strany.count();
    for (let i = 0; i < n; i++) await strany.nth(i).screenshot({ path: resolve(NAHLED, `${nazev.replaceAll(' ', '_')}_${i + 1}.png`) });
  }
  console.log(`Hotovo: KPR World Cup ${nazev}.pdf`);
}
await prohlizec.close();
