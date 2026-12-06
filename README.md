# KPR World Cup: návod pro lektory

Aplikace pro soutěž v resuscitaci na figurínách s QCPR. Lektor v **administraci** zapisuje výsledky z aplikace QCPR, **obrazovka** na projektoru ukazuje rozjížďky, časy a výsledky. Vše běží jen na vašem MacBooku, bez internetu a bez přihlášení.

## Co potřebujete

* MacBook s prohlížečem **Google Chrome** (Safari funguje také, ale automatické zálohy do složky umí jen Chrome).
* Projektor připojený jako **rozšířená plocha**, ne zrcadlení (Nastavení systému, Monitory).
* 6 figurín připojených v aplikaci QCPR. Pevné barvy a čísla:

| Figurína | Barva |
|---|---|
| 1 | RŮŽOVÁ |
| 2 | MODRÁ |
| 3 | ORANŽOVÁ |
| 4 | FIALOVÁ |
| 5 | ČERVENÁ |
| 6 | ZELENÁ |

## Instalace

### Varianta A: aplikace z webu (doporučeno)

1. V Chrome otevřete adresu aplikace na GitHub Pages (dostanete ji od správce).
2. V adresním řádku klikněte na ikonu instalace a zvolte **Instalovat**. Aplikace se objeví mezi aplikacemi v Docku.
3. Jednou ji otevřete s internetem. Od té chvíle funguje **úplně offline**.

### Varianta B: záloha z disku

Když web nejde, použijte složku **KPR World Cup** (balíček od správce).

1. Složku zkopírujte na MacBook, například na Plochu.
2. Dvakrát klikněte na **Spustit KPR World Cup.command**. Poprvé macOS soubor zablokuje: klikněte na něj pravým tlačítkem, zvolte **Otevřít** a potvrďte.
3. Otevře se Chrome s administrací. **Okno Terminálu nechte otevřené** po celou soutěž.

Varianta B potřebuje Python 3. Když chybí, macOS nabídne instalaci nástrojů pro vývojáře. Instalaci udělejte doma předem, trvá několik minut.

### Důležité: kde jsou data

Data soutěže se ukládají v prohlížeči, a to zvlášť pro každou variantu. Aplikace z webu a aplikace z disku **nevidí data té druhé**. Když přecházíte z jedné na druhou, přeneste soutěž zálohou: v sekci **Historie** klikněte na **Stáhnout zálohu teď** a v druhé variantě na úvodní obrazovce na **Načíst zálohu (JSON)**. Stejně se přenáší soutěž na jiný počítač.

## Před soutěží

1. **Vyzkoušejte si to.** Na úvodní obrazovce zvolte **Zkušební soutěž**. Je oddělená od ostré, po vyzkoušení ji v sekci Historie smažete jedním tlačítkem.
2. **Založte soutěž.** Název, počet lidí, týmy nebo jednotlivci, čas na soutěž, lektoři, případně čas startu. Aplikace hned ukáže, jestli se soutěž do času vejde.
3. **Zkontrolujte plán** v sekci **Plán**. Aplikace navrhne formát, počet a velikost týmů a délky pokusů v QCPR. Když se soutěž nevejde, nabídne zkrácení. Plán potvrďte.
4. **Pojmenujte týmy** v sekci **Týmy** (nepovinné). Všude, i na obrazovce a v listině, se pak ukazuje číslo i jméno, například „5. Záchranáři“.
5. **Vyberte složku pro zálohy** v sekci **Historie** (jen Chrome). Aplikace pak po každém zveřejnění a uzavření kola uloží zálohu do této složky sama. Bez složky horní lišta připomene, že je čas stáhnout zálohu.
6. **Otevřete obrazovku** v sekci **Obraz.** tlačítkem **Otevřít obrazovku**. Okno přetáhněte na projektor, klikněte do něj a stiskněte klávesu **F** pro celou obrazovku. Kurzor vraťte na MacBook.
7. **Připojte figuríny v QCPR v pořadí 1 až 6**, aby čísla v QCPR seděla s cedulemi a s obrazovkou. Před první rozjížďkou to aplikace chce potvrdit.

## Formáty soutěže

| Počet týmů nebo jednotlivců | Formát |
|---|---|
| 2 až 6 | Liga: všichni v každém kole, body za umístění |
| 7 až 12 | Kvalifikace a finále (případně malé finále) |
| 13 až 18 | Kvalifikace, 2 semifinále, finále |
| 19 až 24 | Kvalifikace, boje o postup, 3 rozstřely, 2 semifinále, finále |
| 25 až 48 | Kvalifikace, 3 rozstřely, 2 semifinále, finále |

Kvalifikace je vždy v režimu **Trénink**, všechna další kola v režimu **CPR Game**.

### Formát 19 až 24 (soutěž na 6 figurínách)

1. **Kvalifikace** (Trénink): 4 rozjížďky. Z každé postupují první 4, tedy 16.
2. **Boj o 17. místo** (CPR Game, figuríny 1 až 4): týmy z 5. míst všech rozjížděk. Vítěz postupuje.
3. **Boj o 18. místo** (CPR Game, figuríny 1 až 4): týmy z 6. míst. Vítěz postupuje.
4. **3 rozstřely** po 6: 16 přímo postupujících se seřadí podle procent z kvalifikace, vítěz boje o 17. místo je 17., o 18. místo 18. Do rozstřelů se rozdělí hadem (1. do rozstřelu 1, 2. do 2, 3. do 3, 4. do 3, 5. do 2, 6. do 1 a tak dál). Z každého rozstřelu postupují první 4.
5. **2 semifinále** po 6 (los nebo had), z každého první 3.
6. **Finále** 6 týmů.

Shodu na hranici postupu (4. a 5. místo, 5. a 6. místo v rozjížďce) nebo shodu, která mění rozdělení do rozstřelů, rozhoduje lektor.

Tým má nejméně 4 lidi. Při méně než 8 lidech aplikace doporučí jednotlivce. Jednotlivců může být nejvýš 48.

## Průběh soutěže

Na začátku úvodu klikněte na **Zahájit soutěž**. Od té chvíle aplikace měří skluz a v horní liště ukazuje, jestli jste napřed nebo pozadu. Při skluzu nabídne zkrácení nebo vypuštění volitelného kola.

V sekci **Kolo**:

1. **Připravit kolo.** Aplikace rozdělí soutěžící do rozjížděk. Nahoře je pokyn, co nastavit v QCPR (režim a délka).
2. **Vyvolat na obrazovku.** Obrazovka ukáže rozjížďku s barvami figurín a jmény. Vyvolání vždy přepne obrazovku zpět na AUTOMATICKY, i když byla předtím ručně přepnutá jinam. Hotovou rozjížďku jde vyvolat znovu tlačítkem **Znovu na obrazovku**.
3. **Start.** Jedno tlačítko spustí všechny figuríny najednou s odpočtem 3, 2, 1 (CPR Game i Trénink). Stejně tak **Pauza všem** a **Pokračovat všem**. Na konci časovač pípne.
4. **Zápis výsledku.** Klikněte na figurínu, zapište **celkové skóre** (povinné) a podle chuti dílčí hodnoty. **Zveřejnit** pošle výsledek na obrazovku a zápis se sám přesune na další tým v rozjížďce.
5. **Uzavřít kolo.** Jde to, až jsou všechny výsledky zveřejněné a shody vyřešené. Když něco chybí, aplikace napíše co.

Klávesy při zápisu:

* **Enter**: další pole, na posledním poli zveřejní.
* **Ctrl+Enter**: zveřejnit hned.
* **Alt+šipka dolů / nahoru**: další nebo předchozí figurína.
* **Alt+1 až 6**: figurína podle čísla.

### Oprava, neplatný pokus, poznámka

* **Oprava zveřejněného výsledku**: otevřete figurínu, **Opravit výsledek**. Původní i nová hodnota se uloží do historie.
* **Neplatný pokus** (technická chyba figuríny nebo QCPR): soutěžící jde znovu v nejbližší rozjížďce téhož kola, jinak v opravné rozjížďce.
* **Poznámka**: například proč chybí dílčí hodnota. Na obrazovce se neukáže.

### Shoda

Aplikace shodu nikdy nerozhodne sama. Když stejné celkové skóre ovlivní postup nebo pořadí, objeví se karta **SHODA, ROZHODNE LEKTOR** se srovnáním dílčích hodnot (hloubka, uvolnění, frekvence, poloha rukou). Lektor klikne na jednotky od nejlepší a uloží rozhodnutí s parametrem nebo poznámkou. Když rozhodnout nejde, založí **rozstřel ze shody**: CPR Game, 1 minuta, za tým jeden člověk bez střídání.

### Losování semifinále

Při 13 a více jednotkách se semifinále losuje. Los se ukáže na obrazovce s animací a po potvrzení se uzamkne. V plánu lze místo losu zvolit rozdělení **hadem podle pořadí z kvalifikace**: 1. do SF1, 2. do SF2, 3. do SF2, 4. do SF1 a tak dál, aby obě semifinále byla stejně silná.

## Obrazovka

Obrazovka se ovládá jen z administrace, sekce **Obraz.** Režim **AUTOMATICKY** sleduje soutěž sám: úvod, aktuální rozjížďka s časy a s tím, kdo je na řadě, výsledky kola, postupující, los. Ručně lze přepnout třeba na plán soutěže. Horní lišta pak ukazuje **Obrazovka: RUČNĚ** a obrazovka se sama nemění, dokud nevyvoláte rozjížďku nebo nezvolíte AUTOMATICKY. Obrazovka ukazuje **jen zveřejněné výsledky**.

**Vyhlášení:** po uzavření finále klikejte na **Odhalit místo**. Odhaluje se od 6. místa k vítězi.

Klávesa **F** v okně obrazovky přepíná celou obrazovku. Když se okno obrazovky zavře, otevřete ho znovu tlačítkem **Otevřít obrazovku**. Nic se neztratí.

## Po soutěži

V sekci **Historie**:

* **CSV konečného pořadí** a **CSV všech pokusů** (otevřete v Excelu nebo Numbers).
* **Tisková výsledková listina** (v dialogu tisku lze zvolit Uložit jako PDF).
* **Stáhnout zálohu teď**: soubor JSON s celou soutěží a historií.
* **Nová soutěž s převzetím nastavení** pro další akci.

Starší soutěže zůstávají v archivu a jdou otevřít jen pro čtení.

## Když se něco pokazí

| Co se stalo | Co udělat |
|---|---|
| Obrazovka neukazuje změny | Horní lišta ukazuje stav spojení. Klikněte do okna obrazovky a stiskněte Cmd+R. |
| „Administrace je už otevřená v jiném okně“ | Zapisovat smí jen jedno okno administrace. Pracujte v tom původním, nebo ho zavřete a klikněte na Zkusit znovu. |
| Prohlížeč spadl nebo se restartoval MacBook | Otevřete aplikaci znovu. Soutěž pokračuje tam, kde skončila. |
| Je potřeba jiný počítač | Na starém stáhněte zálohu (nebo vezměte poslední ze složky záloh), na novém ji načtěte na úvodní obrazovce. |
| Varianta B hlásí chybějící Python | Potvrďte instalaci nástrojů pro vývojáře, nebo použijte aplikaci z webu. |
| Varianta B hlásí obsazený port | Aplikace už běží. Soubor Spustit jen otevře prohlížeč. |

Každá změna se zapisuje do **historie** (sekce Historie): kdo, kdy, co a jaká byla původní hodnota. Nic se z ní nemaže.

---

## Pro správce

Technika: Preact, Vite, TypeScript, IndexedDB, service worker (PWA). Písma Saira a Rubik jsou přibalená, aplikace nic nestahuje z internetu.

```bash
npm install
```

```bash
npm run dev
```

```bash
npm test
```

```bash
npx playwright install chromium webkit
```

```bash
npm run test:e2e
```

```bash
npm run balicek
```

* `npm test`: testy plánovače, pořadí, shod, losu a celých simulovaných soutěží.
* `npm run test:e2e`: Playwright v Chromiu a WebKitu, dvě okna (administrace a obrazovka), obnovení stránky, offline, dvojklik, oprava, záloha a obnova v čistém prohlížeči.
* `npm run balicek`: sestaví záložní složku `balicek/KPR World Cup` a zip pro variantu B. Otestovat ji lze takto: v té složce spusťte `python3 server.py` a v jiném terminálu `E2E_URL=http://127.0.0.1:8765/ npx playwright test --project=chromium`.
* `node scripts/ikony.mjs`: znovu vyrenderuje PNG ikony z `public/ikona.svg`.

### Nasazení na GitHub Pages

1. Nahrajte projekt do repozitáře na GitHubu (větev `main`).
2. V repozitáři: Settings, Pages, Source: **GitHub Actions**.
3. Každý push do `main` spustí `.github/workflows/pages.yml`: unit testy, E2E testy, build a nasazení. Adresa se objeví v záložce Actions a v Settings, Pages.

Aplikace používá relativní cesty, takže funguje na adrese projektu (`https://uzivatel.github.io/repozitar/`) i z disku. Po novém nasazení si nainstalovaná aplikace stáhne novou verzi při příštím otevření s internetem.

## Autorská práva

© Rychlíci. Všechna práva vyhrazena. Kód je veřejný jen kvůli provozu na GitHub Pages, jeho použití bez souhlasu Rychlíků není dovoleno (viz soubor LICENSE). Stránka je skrytá před vyhledávači.
