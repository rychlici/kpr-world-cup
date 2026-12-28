# KPR World Cup: návod pro lektory

Aplikace pro soutěž v resuscitaci na figurínách s QCPR. Lektor v **administraci** zapisuje výsledky z aplikace QCPR, **obrazovka** na projektoru ukazuje rozjížďky, časy a výsledky. Vše běží jen na vašem MacBooku, bez internetu a bez přihlášení.

## Co potřebujete

* MacBook s prohlížečem **Google Chrome** (Safari funguje také, ale automatické zálohy do složky umí jen Chrome).
* Projektor připojený jako **rozšířená plocha**, ne zrcadlení. Postup je v kapitole **Zapojení MacBooku a projektoru**.
* Tablet s aplikací QCPR. Když ho chcete ukazovat na projektoru, redukci z tabletu na HDMI a podle počtu projektorů HDMI přepínač (viz níže).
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

**Nové verze:** když je MacBook online a vyjde nová verze, aplikace se sama neobnoví. Otevřená aplikace se po nové verzi ptá sama, při návratu do okna a každých 30 minut. Nahoře v administraci se pak objeví lišta **Je připravená nová verze aplikace**. Klikněte na **Načíst novou verzi** mezi koly nebo po soutěži, obnoví se administrace i obrazovka a data zůstanou. Když lištu necháte být, nová verze se načte při dalším otevření aplikace.

### Varianta B: záloha z disku

Když web nejde, použijte složku **KPR World Cup** (balíček od správce).

1. Složku zkopírujte na MacBook, například na Plochu.
2. Dvakrát klikněte na **Spustit KPR World Cup.command**. Poprvé macOS soubor zablokuje: klikněte na něj pravým tlačítkem, zvolte **Otevřít** a potvrďte.
3. Otevře se Chrome s administrací. **Okno Terminálu nechte otevřené** po celou soutěž.

Varianta B potřebuje Python 3. Když chybí, macOS nabídne instalaci nástrojů pro vývojáře. Instalaci udělejte doma předem, trvá několik minut.

### Důležité: kde jsou data

Data soutěže se ukládají v prohlížeči, a to zvlášť pro každou variantu. Aplikace z webu a aplikace z disku **nevidí data té druhé**. Když přecházíte z jedné na druhou, přeneste soutěž zálohou: v sekci **Soutěže** klikněte na **Stáhnout zálohu teď** a v druhé variantě na úvodní obrazovce na **Načíst zálohu (JSON)**. Stejně se přenáší soutěž na jiný počítač.

## Před soutěží

1. **Vyzkoušejte si to.** Na úvodní obrazovce zvolte **Zkušební soutěž**. Je oddělená od ostré, po vyzkoušení ji v sekci **Soutěže** smažete jedním tlačítkem.
2. **Založte soutěž.** Název, počet lidí, týmy nebo jednotlivci, čas na soutěž, lektoři, případně čas startu. Aplikace hned ukáže, jestli se soutěž do času vejde. Když se po otevření aplikace ukáže minulá nebo zkušební soutěž, založte novou v sekci **Soutěže** tlačítkem **Nová soutěž**, viz kapitola **Nová soutěž a smazání staré**.
3. **Zkontrolujte plán** v sekci **Plán**. Aplikace navrhne formát, počet a velikost týmů a délky pokusů v QCPR. Když se soutěž nevejde, nabídne zkrácení. Pod harmonogramem je odhad **Masáž na člověka**: kolik minut bude průměrně masírovat jeden člověk a jaké je rozpětí podle velikosti týmu a podle toho, jak daleko tým dojde. Počítá s rovnoměrným střídáním. Plán potvrďte.
4. **Rozdělte lidi do týmů** v sekci **Týmy** podle prezenční listiny (nepovinné), viz kapitola **Účastníci a rozdělení do týmů**.
5. **Pojmenujte týmy** v sekci **Týmy** (nepovinné). Všude, i na obrazovce a v listině, se pak ukazuje číslo i jméno, například „5. Záchranáři“.
6. **Vyberte složku pro zálohy** v sekci **Soutěže** (jen Chrome). Aplikace pak po každé změně uloží zálohu do této složky sama, už od založení soutěže. Soubor s koncovkou POSLEDNI je vždy aktuální, po každém uzavřeném kole a na konci soutěže přibude navíc soubor s časem. Bez složky horní lišta připomene, že je čas stáhnout zálohu.
7. **Zapojte projektor a otevřete obrazovku** podle kapitoly **Zapojení MacBooku a projektoru**.
8. **Připojte figuríny v QCPR v pořadí 1 až 6**, aby čísla v QCPR seděla s cedulemi a s obrazovkou. Před první rozjížďkou to aplikace chce potvrdit.
9. **Stáhněte nouzový Excel** tlačítkem **Nouzový Excel** v sekci **Plán**, viz kapitola **Nouzový Excel**.

## Účastníci a rozdělení do týmů

Aplikace umí z prezenční listiny sama namíchat týmy, třeba tak, aby v každém týmu byli muži i ženy, nebo aby se promíchaly pobočky a pozice napříč firmou. Najdete to nahoře v sekci **Týmy**.

**1. Načtěte seznam.** Jde to předem doma i ráno na místě.

| Co máte | Jak to načíst |
|---|---|
| Excel (.xlsx) nebo CSV | Tlačítko **Vybrat soubor**, nebo soubor přetáhněte myší. |
| PDF z počítače (text jde označit) | Stejně, aplikace text přečte sama. |
| Fotka nebo naskenované PDF | Otevřete ji na Macu v Náhledu, označte text myší, zkopírujte (Cmd+C) a vložte do pole (Cmd+V). Mac text přečte sám a bez internetu. Ručně psaná jména po načtení projděte. |
| Cokoliv jiného | Vložte do pole: jedno jméno na řádek, pobočku a pozici za středník. Z Excelu stačí označit sloupce a zkopírovat. |

Aplikace pak ukáže náhled a sama odhadne, kde je jméno, příjmení, pobočka, pozice a případně pohlaví (sloupec Pohlaví, M/Ž). Rozumí českému i slovenskému záhlaví (Meno a priezvisko, Krajina, Pozícia). Když se splete, sloupec v náhledu přepnete. Starý formát .xls a soubory z Numbers uložte jako .xlsx nebo tabulku zkopírujte.

**Filtr v Excelu:** řádky skryté filtrem nebo ručně aplikace nenačte, stejně jako je v Excelu nevidíte. V náhledu napíše, kolik jich vynechala. Když chcete načíst všechny, zrušte v Excelu filtr a soubor uložte.

**2. Odškrtejte prezenci.** Kdo nepřišel, tomu zrušte zaškrtnutí. Kdo chybí na seznamu, toho dopište dole. Stejná jména aplikace hlásí.

**Pohlaví.** Aplikace ho odhadne ze jména (Nováková, Jana, Petr, Malý…), nebo ho vezme ze sloupce Pohlaví v souboru. U každého je ve sloupci M/Ž štítek **M**, **Ž** nebo **?**, kliknutím ho přepnete. Otazník znamená, že si aplikace není jistá, třeba u jmen Nikola, Saša nebo cizích jmen. Nahoře vidíte součet, například „Muži 14, ženy 10, neurčeno 2“.

**3. Rozdělte.** U pohlaví, pobočky a pozice zvolte, jak s nimi naložit:

| | Promíchat | Dohromady | Nerozlišovat |
|---|---|---|---|
| **Pohlaví** | **Rovnoměrně** (výchozí): v každém týmu co nejvyrovnanější poměr mužů a žen | **Muži proti ženám**: týmy jen mužské a jen ženské | na pohlaví se nehledí |
| **Pobočka** | lidé z jedné pobočky do různých týmů | tým z jedné pobočky, pobočky proti sobě | výchozí, nehledí se |
| **Pozice** | různé pozice v jednom týmu | stejná pozice spolu | výchozí, nehledí se |

Přednost má pohlaví, pak pobočka, pak pozice. Když je všude Nerozlišovat, míchá se čistě náhodně. Lidé s pohlavím **?** jdou kamkoli, aplikace na ně upozorní. U Muži proti ženám aplikace upozorní, když jedno pohlaví nestačí ani na jeden tým. Volitelně zadejte dvojice, které nesmí být spolu, třeba vedoucí a podřízený. Tlačítko **Rozdělit** spočítá týmy z počtu přítomných a plán se podle toho sám přepočítá. Byl už plán potvrzený, aplikace ho odemkne a vy ho potvrdíte znovu. Pod tlačítkem uvidíte kontrolu, například „v každém týmu 0 až 1 žena a 1 až 2 muži, rovnoměrněji to nejde“ nebo „všechny týmy jsou jen muži, nebo jen ženy“. Nelíbí se vám výsledek? **Zamíchat znovu**.

**Velikost týmu.** V jednom týmu může být nejvýš 6 lidí. Nad 5 aplikace upozorní, protože každý pak masíruje kratší dobu.

**4. Rozdejte týmy.**
- **Týmy na obrazovku**: projektor ukáže každý tým jako dlaždici s číslem a jmény členů, aby se lidé rovnou seskupili. Písmo se samo zvětší, aby bylo co největší. Když je týmů hodně a písmo by bylo moc malé, střídají se dvě strany po 20 sekundách.
- **Jména podle abecedy**: projektor ukáže abecední seznam „jméno a číslo týmu“. Hodí se u velké skupiny, kde si člověk rychleji najde své jméno. Stránky se po 15 sekundách střídají.
- **Karty týmů se jmény**: karty k vytištění, dvě na A4, se jmény členů. Tým si dopíše název.
- **Seznam podle abecedy**: k vyvěšení u vstupu, na druhé straně přehled týmů pro lektory.

**Opozdilec.** Dopište ho dole nebo mu zaškrtněte prezenci. Aplikace ho dá do nejmenšího vhodného týmu podle zvoleného rozdělení (třeba ženu do týmu, kde žena chybí) a řekne kam. Hlídá přitom i dvojice, které nesmí být spolu. Když ho kvůli tomu nebo kvůli plným týmům nemá kam dát, řekne to a zařadíte ho ručně. Ručně jde kohokoliv přesunout v seznamu ve sloupci Tým. Po zahájení soutěže se týmy už znovu nemíchají.

**Někdo odešel.** Odškrtněte mu prezenci. Když ho zaškrtnete znovu, vrátí se do svého týmu. Tým, ve kterém nikdo nezbyl, aplikace červeně ohlásí.

**Dorovnat týmy.** Když po odškrtnutí nebo přidání lidí nejsou týmy stejně velké, klikněte na **Dorovnat týmy**. Aplikace přesune co nejméně lidí a před potvrzením ukáže všechny přesuny. Ostatní týmy zůstanou, jak byly. **Zamíchat znovu** naopak rozdělí všechny od začátku a vytištěné karty týmů pak neplatí. Zamíchat jde jen do začátku soutěže.

**Rozdělení ke schválení a přenos.** Tlačítko **Rozdělení do Excelu** stáhne soubor se dvěma listy: týmy se jmény a seznam podle abecedy. Pošlete ho klientovi. Chce někoho přehodit? Ať v listu „Rozdělení do týmů“ přepíše číslo ve sloupci Tým, nic jiného měnit nemusí. Na akci založte novou soutěž (sekce Soutěže, tlačítko Nová soutěž) a v Účastnících načtěte tento soubor jako seznam. Aplikace pozná sloupec Tým, ukáže kolik týmů a lidí v souboru je, a po potvrzení převezme rozdělení přesně podle souboru, včetně počtu týmů. Nic se znovu nemíchá. Takhle přenesete rozdělení i na jiný počítač nebo do jiné soutěže. Načíst rozdělení jde jen před zahájením soutěže. V jednom týmu může být nejvýš 6 lidí a týmy musí být číslované od 1 bez mezer.

**Jména a soukromí.** Jména i pohlaví zůstávají jen v prohlížeči na tomto MacBooku. Pohlaví se nikde neukazuje, ani na obrazovce, ani v Excelu s rozdělením. Nejsou v soutěži, takže se nedostanou do zálohy, exportu výsledků ani historie, ukládají se tam jen počty členů. Jediná výjimka je soubor Rozdělení do Excelu, který stáhnete sami, ten posílejte jen klientovi. Aplikace je sama smaže 2 hodiny po konci soutěže (seznam, ze kterého soutěž nikdy nebyla, po 30 dnech). Smazat je jde i hned tlačítkem **Smazat jména teď**. Když soutěž obnovujete ze zálohy na jiném počítači, jména tam nebudou. Vytištěné karty a seznam proto ponechte u sebe.

## Zapojení MacBooku a projektoru

MacBook má dvě plochy. **Displej MacBooku** patří lektorovi: je na něm **administrace**, kde se zapisují výsledky, a účastníci ji nevidí. **Projektor** patří účastníkům: je na něm **obrazovka** soutěže, nebo aplikace QCPR z tabletu.

### Nastavení MacBooku (jednou předem)

1. **Připojte projektor** k MacBooku kabelem HDMI přes redukci z USB-C na HDMI. MacBook Air M1 umí jeden externí monitor nebo projektor, to stačí.
2. **Rozšířená plocha, ne zrcadlení.** Nastavení systému, **Monitory**. Klikněte na projektor a u volby **Použít jako** vyberte **Rozšířený monitor**. Kdyby byl projektor nastavený jako zrcadlení, účastníci by viděli administraci.
3. **Posuňte projektor vedle MacBooku.** Ve stejném okně klikněte na **Uspořádat…**. Uvidíte dva obdélníky: menší je MacBook, větší projektor. Projektor myší přetáhněte na tu stranu, kde ve skutečnosti stojí, třeba vpravo vedle MacBooku. Obdélníky se musí dotýkat hranou, nejlépe ve stejné výšce. Bílý pruh nahoře (horní lišta) nechte na MacBooku, MacBook tak zůstane hlavní plochou. Klikněte na **Hotovo**.
   * Kurzor pak přejde na projektor tím okrajem displeje, kam jste projektor posunuli. Když je projektor vpravo, vyjedete myší za pravý okraj MacBooku a jste na projektoru. Zpátky se vrátíte stejnou cestou.
   * Když kurzor na projektor nejde, nebo vyjíždí jinde, než čekáte, je uspořádání špatně. Otevřete znovu **Uspořádat…** a obdélníky posuňte.
4. **Oddělené plochy pro monitory.** Nastavení systému, **Plocha a Dock**, část **Mission Control**: zapněte **Monitory mají oddělené prostory**. Většinou je zapnuté. Bez toho by po přepnutí obrazovky na celou plochu zčernal displej MacBooku.
5. **Bez uspávání.** Nastavení systému, **Zamčená obrazovka**: volby pro vypnutí displeje nastavte na **Nikdy**. MacBook mějte celou dobu na nabíječce.
6. **Nerušit.** V Ovládacím centru vpravo nahoře zapněte **Nerušit**, ať na projektoru nevyskakují upozornění.

### Otevření obrazovky na projektoru

1. V administraci otevřete sekci **Obraz.** a klikněte na **Otevřít obrazovku**. Otevře se druhé okno. Když ho prohlížeč zablokuje, aplikace to napíše. Povolte v adresním řádku vyskakovací okna pro tuto stránku, nebo použijte odkaz **otevřít obrazovku v nové kartě** a kartu vytáhněte z okna ven.
2. Okno obrazovky chyťte za horní lištu a přetáhněte ho přes okraj displeje na projektor.
3. Klikněte do okna na projektoru a stiskněte klávesu **F**. Obrazovka se přepne na celou plochu projektoru.
4. Kurzor vraťte na MacBook a pracujte jen v administraci. Do okna obrazovky už neklikejte a nezavírejte ho.

Kontrola: v horní liště administrace je **Obrazovka: AUTO** a žádné červené upozornění.

### Varianta 1: jeden projektor, přepínání mezi MacBookem a tabletem

Když máte jen jeden projektor a účastníci mají v kvalifikaci vidět zpětnou vazbu z QCPR, projektor přepínáte mezi MacBookem (obrazovka soutěže) a tabletem (QCPR). Obrazovku nedělte na půlky, z dálky by nebylo nic vidět.

Co potřebujete:

* **HDMI přepínač 2 vstupy na 1 výstup**, nejlépe s dálkovým ovladačem. Do vstupu 1 MacBook, do vstupu 2 tablet, výstup do projektoru. Když má projektor dva vstupy HDMI, přepínač není potřeba, přepíná se tlačítkem Source na ovladači projektoru.
* **Redukci z tabletu na HDMI**: iPad s USB-C redukci USB-C na HDMI, starší iPad Apple Lightning Digital AV adaptér. U tabletu s Androidem předem vyzkoušejte, že obraz přes USB-C vůbec posílá, mnoho levnějších tabletů to neumí.
* Tablet na nabíječce, pokud to redukce dovolí.

Průběh jedné rozjížďky:

1. **Projektor na MacBooku.** V administraci vyvolejte rozjížďku. Účastníci vidí, kdo jde ke které figuríně, a rozejdou se k figurínám.
2. **Přepněte na tablet.** Spusťte pokus v QCPR. V administraci se nic nespouští, čas měří jen QCPR. Účastníci sledují zpětnou vazbu (Trénink) nebo závod sanitek (CPR Game).
3. **Po skončení** přepište výsledky z QCPR do administrace a zveřejněte je. Administraci vidíte na displeji MacBooku pořád, ať je projektor přepnutý kamkoliv.
4. **Přepněte zpátky na MacBook.** Obrazovka se mezitím aktualizovala sama a ukazuje výsledky a další rozjížďku.

Úvod a výklad k QCPR můžete ukázat stejně: přepněte na tablet, po úvodu zpátky na MacBook.

### Varianta 2: dva projektory

Projektor A připojte k MacBooku, je na něm obrazovka soutěže. Projektor B připojte přímo k tabletu přes redukci na HDMI, je na něm QCPR. Nic se nepřepíná, účastníci vidí obojí současně. MacBook Air M1 umí jen jeden externí monitor, proto druhý projektor vždy patří tabletu, ne MacBooku.

### Než přijdou účastníci

Celé zapojení jednou vyzkoušejte se **Zkušební soutěží**. U varianty 1 zkontrolujte, že po přepnutí z tabletu zpátky na MacBook obrazovka zůstane přes celou plochu a projektor nezmění rozlišení. Kdyby okno obrazovky celou plochu opustilo, klikněte do něj a stiskněte znovu **F**.

## Formáty soutěže

| Počet týmů nebo jednotlivců | Formát |
|---|---|
| 2 až 6 | Liga: všichni v každém kole, body za umístění |
| 7 až 12 | Kvalifikace ve 2 rozjížďkách, z každé první 3 do finále (případně malé finále) |
| 13 až 18 | Kvalifikace ve 3 rozjížďkách, z každé první 4 do 2 semifinále, finále |
| 19 až 24 | Kvalifikace, boje o postup, 3 rozstřely, 2 semifinále, finále |
| 25 až 48 | Kvalifikace, 3 rozstřely, 2 semifinále, finále |

Kvalifikace je vždy v režimu **Trénink**, všechna další kola v režimu **CPR Game**.

**Podle čeho se určuje pořadí v rozjížďce:**

* **Kvalifikace (Trénink)**: podle celkového skóre v procentech.
* **CPR Game**: podle pořadí, které ukáže QCPR a které lektor zapíše (1 je nejlepší). Procenta jsou tu nepovinná a o pořadí v rozjížďce nerozhodují.

O postupu rozhoduje vždy jen výkon z daného kola. Lepší výsledek v kvalifikaci v dalších kolech nikomu k postupu nepomůže. Dřívější výsledky smí ovlivnit jen to, do které skupiny už postupující tým půjde.

### Formát 19 až 24 (soutěž na 6 figurínách)

1. **Kvalifikace** (Trénink): 4 rozjížďky. Z každé postupují první 4, tedy 16.
2. **Boj o 17. místo** (CPR Game, figuríny 1 až 4): týmy z 5. míst všech rozjížděk. Vítěz postupuje.
3. **Boj o 18. místo** (CPR Game, figuríny 1 až 4): týmy z 6. míst. Vítěz postupuje.
4. **3 rozstřely** po 6: 16 přímo postupujících se seřadí podle místa v rozjížďce, pak podle procent z kvalifikace, vítěz boje o 17. místo je 17., o 18. místo 18. Do rozstřelů se rozdělí hadem (1. do rozstřelu 1, 2. do 2, 3. do 3, 4. do 3, 5. do 2, 6. do 1 a tak dál). Z každého rozstřelu postupují první 4.
5. **2 semifinále** po 6 (los nebo had), z každého první 3.
6. **Finále** 6 týmů.

Shodu v kvalifikaci na hranici postupu (4. a 5. místo, 5. a 6. místo v rozjížďce), shodu mezi 1. až 4. místem v rozjížďce (mění nasazení) nebo shodu, která mění rozdělení do rozstřelů, rozhoduje lektor.

Celkové pořadí je turnajové: kdo došel dál, je výš. Kdo vypadl ve stejném kole, řadí se podle místa v rozjížďce, pak podle procent. Když na stejném místě někomu procenta chybí, mají ty týmy místo sdílené, chybějící hodnota se nikdy nebere jako nula. Výsledky kola se započítají po jeho uzavření, finále hned, jakmile jsou všechny jeho výsledky zveřejněné. Jen u 7 až 12 týmů se s výsledky finále čeká, až bude uzavřené nebo zrušené i malé finále. Poražení z boje o 17. místo jsou při 24 týmech na 19. až 21. místě, z boje o 18. místo na 22. až 24. Jen u 25 až 48 týmů se kvalifikace počítá ze všech rozjížděk dohromady podle procent.

Aplikace navrhuje týmy nejlépe po 4 až 5 lidech. Menší navrhne, jen když to počtem lidí jinak nevychází, nejmenší tým je dvojice. Velikost jde v plánu upravit. Při méně než 8 lidech aplikace doporučí jednotlivce. Týmů i jednotlivců může být nejvýš 48.

## Průběh soutěže

Na začátku úvodu klikněte na **Zahájit soutěž**. Od té chvíle aplikace měří skluz a v horní liště ukazuje, jestli jste napřed nebo pozadu. Při skluzu nabídne zkrácení nebo vypuštění volitelného kola.

**Čas navíc.** Když soutěž skončí víc než 5 minut před koncem vašeho času, horní lišta ukáže **Čas navíc**. V sekci **Plán** pak aplikace navrhne delší pokusy v kolech, která ještě nezačala, od finále dozadu. Finále týmů prodlouží nejvýš na 10 minut, ostatní kola CPR Game na 5 minut. Kvalifikaci ani pokusy jednotlivců neprodlužuje. Aspoň 5 minut nechá vždy volných. Návrh použijete tlačítkem **Použít návrh**, délku kteréhokoli kola, které ještě nezačalo, jde změnit i ručně v harmonogramu. Novou délku pak nastavte v QCPR. Když zbývá hodně času a žádné kolo ještě nezačalo, jde plán odemknout a přidat další kolo CPR Game. Měření skluzu přitom běží dál.

V sekci **Kolo**:

1. **Připravit kolo.** Aplikace rozdělí soutěžící do rozjížděk. Nahoře je pokyn, co nastavit v QCPR (režim a délka). Každá rozjížďka má svou kartu a otevřená je vždy jen jedna, ta na řadě. Ostatní jsou sbalené, kliknutím na název je otevřete.
2. **Vyvolat na obrazovku.** Obrazovka ukáže rozjížďku s barvami figurín a jmény. Vyvolání vždy přepne obrazovku zpět na AUTOMATICKY, i když byla předtím ručně přepnutá jinam. Hotovou rozjížďku jde vyvolat znovu tlačítkem **Znovu na obrazovku**.
3. **Start a čas jen v QCPR.** Aplikace nic nespouští ani neodpočítává, dvě ručně spouštěné hodiny by se nikdy nesešly. V Tréninku startuje každý tým v QCPR sám, jakmile je připravený. V CPR Game spustí Lektor 1 společný start v QCPR a odpočítá nahlas 3, 2, 1. Obrazovka během pokusu ukazuje **PROBÍHÁ · ČAS MĚŘÍ QCPR**. Rozjížďka končí posledním zveřejněným výsledkem. Když rozjížďka nevyužije všech 6 figurín (rozstřel, rozstřel ze shody, opravná rozjížďka), aplikace u ní napíše, které figuríny se použijí. Nepoužité figuríny nechte v QCPR připojené, jinak by čísla přestala sedět.
4. **Zapsat výsledky.** Přímo v kartě rozjížďky je tabulka se 6 řádky, jeden pro každou figurínu. Zapište celou rozjížďku a klikněte na **Zveřejnit**. Všechny výsledky se na obrazovce ukážou najednou. Podrobnosti jsou v části **Zápis výsledků**.
5. **Rozhodnout shodu**, když se objeví. Karta je hned pod rozjížďkou, které se týká.
6. **Uzavřít kolo.** Jde to, až jsou všechny výsledky zveřejněné a shody vyřešené. Když něco chybí, aplikace vypíše tým, figurínu a rozjížďku a tlačítkem **Otevřít zápis** vás tam rovnou přenese.

### Zápis výsledků

| Kolo | Co zapsat | Co rozhoduje |
|---|---|---|
| Kvalifikace (Trénink) | **Celkem %**, povinné | procenta |
| Ostatní kola (CPR Game) | **Pořadí** z QCPR, povinné, každé místo jen jednou | pořadí |

* **Procenta v CPR Game** zapište, když to stíháte. Slouží pro statistiku a pro pořadí týmů, které vypadly ve stejném kole na stejném místě. Doplnit je jde i později přes **Opravit výsledky**. Když procenta nesedí se zapsaným pořadím, aplikace upozorní, ale platí pořadí.
* **Hloubka, uvolnění, frekvence a poloha rukou** jsou pod tlačítkem **Hloubka a další hodnoty**. Povinné nejsou. Hodí se hlavně při stejných procentech v kvalifikaci, aplikace pak z nich navrhne, kdo je výš.
* **Rozepsané hodnoty se neztratí**, ani když kartu sbalíte nebo stránku obnovíte.
* **Chybí jeden výsledek?** Zapsané jde zveřejnit hned, aplikace se jen zeptá. Zbytek doplníte potom.
* **Ještě nevyvolaná rozjížďka je zamčená**, aby se výsledky nezapsaly jinam. Nejdřív ji vyvolejte na obrazovku. Když ji potřebujete zapsat bez vyvolání, klikněte na **Zapsat i tak** a potvrďte, že výsledky patří opravdu sem.
* **Ukončit** označí rozjížďku jako dokončenou, i když nemá všechny výsledky. Zapisovat jde dál.

Klávesy při zápisu:

* **Enter**: další pole, z posledního pole na tlačítko Zveřejnit.
* **Ctrl+Enter** (nebo Cmd+Enter): zveřejnit celou rozjížďku.

### Oprava, nenastoupil, neplatný pokus, poznámka

**Oprava zveřejněného výsledku**: v kartě rozjížďky klikněte na **Opravit výsledky**, přepište hodnoty a **Uložit opravu**. Původní i nová hodnota se uloží do historie.

Ostatní volby jsou pod tlačítkem **…** na konci řádku týmu:

* **Nenastoupil**: tým odstoupil, nedostavil se nebo dál nechce. Zadáte důvod. Tým nejde znovu, nedostane žádná procenta a v kole je pod všemi, kdo výsledek mají. V lize dostane 0 bodů. Dokud je kolo otevřené, jde to vrátit tlačítkem **Zrušit nenastoupil, tým soutěží**. V rozstřelu ze shody tato volba není, tam rozstřel zrušte.
* **Neplatný pokus**: jen při technické chybě figuríny nebo QCPR. Zadáte, co se stalo, a tým jde znovu v nejbližší rozjížďce téhož kola, jinak v opravné rozjížďce. V bojích o postup jde znovu jen v rámci svého boje, například BOJ O 17. MÍSTO, OPRAVNÁ ROZJÍŽĎKA. V rozstřelu ze shody jde znovu v opakování svého rozstřelu, nikdy do rozstřelu jiné skupiny.
* **Poznámka**: například proč chybí dílčí hodnota. Na obrazovce se neukáže.

**Tým nesoutěží, nebo selhala technika?** Na tom záleží. Neplatný pokus vždy znamená, že tým pojede znovu, a kolo na něj čeká. Když tým dál nesoutěží, použijte Nenastoupil.

**Opravná rozjížďka** trvá stejně jako kolo. Než ji vyvoláte, jde v její kartě zkrátit. Stejnou délku pak nastavte v QCPR, pokyn nahoře ji ukazuje. V CPR Game zapište opakujícímu týmu místo v celé jeho skupině, ostatní se sami posunou.

### Když kolo nejde uzavřít

* **Tým výsledek mít nebude**: označte ho Nenastoupil, nebo klikněte na **Uzavřít kolo rozhodnutím pořadatele** a napište důvod. Všechny týmy bez výsledku pak dostanou Nenastoupil. Pozor, může to ovlivnit postup. Zadané výsledky nejdřív zveřejněte a shody rozhodněte.
* **Chyba v předchozím kole, a další už je připravené**: dokud v novém kole není žádný výsledek, klikněte dole na **Zrušit přípravu kola**. Předchozí kolo pak jde opravit a další připravíte znovu.

### Malé finále a finále

U 7 až 12 týmů finále **nečeká na malé finále**. Když se malé finále zdrží, připravte a odehrajte finále a výsledky malého finále doplňte potom. Soutěž skončí, až jsou obě uzavřená. Do té doby obrazovka výsledky odehraného finále neukáže.

Když se malé finále nedohraje, klikněte na **Zrušit malé finále** a napište důvod. Jeho výsledky se nezveřejní a místa za finále určí kvalifikace. Do začátku vyhlášení ho jde vrátit tlačítkem **Vrátit malé finále**.

### Shoda

Aplikace shodu nikdy nerozhodne sama. Navrhne pořadí a vy ho potvrdíte, změníte, nebo založíte rozstřel. Karta se objeví hned po rozjížďce, které se týká.

**SHODA, ROZHODNE LEKTOR**: stejná procenta, která ovlivní postup nebo umístění. Porovnává se jen výkon ze stejné rozjížďky, v pořadí hloubka, uvolnění, frekvence, poloha rukou. Aplikace navrhne pořadí podle první hodnoty, která se liší.

* **Potvrdit návrh**: souhlasíte s návrhem.
* Hodnota chybí? Opište ji z QCPR přímo do karty a klikněte na **Uložit doplněné hodnoty**. Chybějící hodnota se nikdy nebere jako nula.
* Chcete jiné pořadí? Klikněte na týmy od nejlepšího, vyberte parametr nebo napište poznámku a **Uložit rozhodnutí**.
* Všechny čtyři hodnoty jsou stejné, nebo rozhodnout nejde? Klikněte na **Lektor nemůže rozhodnout: rozstřel**.

**Rozstřel ze shody**: CPR Game, 1 minuta, za tým jeden člověk bez střídání. Po **Potvrdit výsledek rozstřelu** aplikace napíše, jak rozstřel dopadl a kam kdo jde, a obrazovka to na 20 sekund ukáže všem. Když rozstřel skončí znovu shodou, rozhodněte podle hodnot z rozstřelu, jinak tlačítkem **Lektor nemůže rozhodnout: další rozstřel**. Když ho týmy odmítnou nebo není čas, klikněte na **Zrušit rozstřel** a rozhodněte sami.

**ROZDĚLENÍ DO SKUPIN, ROZHODNE LEKTOR**: týmy už postoupily a rozhoduje se jen, kdo půjde do které skupiny. Uzavření kola to neblokuje. Aplikace navrhne pořadí podle procent z kvalifikace, pak hloubky z kvalifikace a pak místa v kvalifikační rozjížďce. Návrh potvrďte, seřaďte týmy jinak, nebo klikněte na **Losovat**.

### Losování semifinále

Při 13 a více jednotkách se semifinále losuje. Los se ukáže na obrazovce s animací a po potvrzení se uzamkne. V plánu lze místo losu zvolit rozdělení **hadem podle pořadí** (13 až 18 jednotek podle kvalifikace, od 19 podle rozstřelů): 1. do SF1, 2. do SF2, 3. do SF2, 4. do SF1 a tak dál, aby obě semifinále byla stejně silná.

## Obrazovka

Obrazovka se ovládá jen z administrace, sekce **Obraz.** Režim **AUTOMATICKY** sleduje soutěž sám: úvod, aktuální rozjížďka a kdo je na řadě, výsledky kola, rozdělení týmů k figurínám pro další kolo, los. Ručně lze přepnout třeba na plán soutěže. Horní lišta pak ukazuje **Obrazovka: RUČNĚ** a obrazovka se sama nemění, dokud nevyvoláte rozjížďku nebo nezvolíte AUTOMATICKY. Obrazovka ukazuje **jen zveřejněné výsledky**.

**Pravidla soutěže:** před úvodem dejte na projektor obrazovku **PRAVIDLA SOUTĚŽE**. Tlačítko **Pravidla na obrazovku** je v sekci Účastníci, režim je i v sekci Obraz. Ukazuje, že vyhrává nejpřesnější masáž, čtyři hodnocené parametry, výzvu nepřerušovat masáž a časovou osu kol.

**Mezi koly** se v režimu AUTOMATICKY po 15 sekundách střídá **CESTA DO FINÁLE** (pavouk celé soutěže), u 7 až 12 jednotek s malým finále i **CESTA DO MALÉHO FINÁLE**, a **ROZDĚLENÍ K FIGURÍNÁM**. Tlačítko **Zastavit střídání** v sekci Obraz podrží obrazovku, která je právě vidět, **Spustit střídání** ho vrátí. Zastavení platí do přípravy dalšího kola. Obě cesty do finále lze zvolit i ručně.

**Co znamená obrazovka ve výsledcích a v cestě do finále:** limetková čára je hranice postupu. Červeně přeškrtnutá jednotka v soutěži jistě skončila, přeškrtne se, až když o ní nerozhoduje žádný další výsledek ani shoda. Štítek nebo popisek pod čarou říká, kam jednotka jde jinam (MALÉ FINÁLE, BOJ O POSTUP, ROZSTŘELY). Nad 18 jednotek ve sloupci ukazuje cesta do finále jen čísla.

**Vyhlášení:** po uzavření finále (a malého finále, když se hraje) klikejte na **Další**. Nad tlačítkem je vždy napsané, co další klik udělá.

1. Při 7 a více týmech první klik ukáže kartu **KONEČNÉ POŘADÍ, 7. AŽ 12. MÍSTO** (nebo až do posledního místa) se všemi týmy najednou, bez procent. Poděkujte všem, potlesk.
2. Další kliky přepnou na tabulku konečného pořadí a odkryjí 6., 5. a 4. místo. Tyto týmy dostanou potlesk od stolů. Řádky 1 až 3 zůstanou zakryté s nápisem **NA STUPNÍCH VÍTĚZŮ**.
3. Další klik přepne na **stupně vítězů**, zatím prázdné.
4. Kliky odkryjí 3., 2. a nakonec 1. místo i se jmény členů týmu. Mezi kliky pozvěte tým dopředu, pogratulujte a předejte cenu.
5. Po vítězi přijdou konfety a hláška **GRATULUJEME VÍTĚZŮM, DĚKUJEME VŠEM**. Obrazovka zůstane na stupních, dokud ji nepřepnete, třeba na společnou fotku.

Při 6 a méně týmech se karta neukáže. Při 4 týmech tabulka odkryje jen 4. místo, při 3 a méně se jde rovnou na stupně. Karta je bez procent, protože místa od 7. dál vznikají v různých kolech.

Klávesa **F** v okně obrazovky přepíná celou obrazovku. Když se okno obrazovky zavře, otevřete ho znovu tlačítkem **Otevřít obrazovku**. Nic se neztratí.

## Nová soutěž a smazání staré

Aplikace si pamatuje poslední otevřenou soutěž. Po otevření odkazu proto uvidíte minulou akci nebo zkušební soutěž. Novou založíte takto:

1. V levém menu otevřete sekci **Soutěže**.
2. Klikněte na **Nová soutěž**.
3. Vyplňte název, počet lidí, týmy nebo jednotlivce a čas. Jména lektorů a délka úvodu a vyhlášení se převezmou z minulé soutěže.
4. Nová soutěž je hned aktivní a obrazovka začne ukazovat ji.

Minulá soutěž se tím nesmaže. Zůstane v seznamu **Soutěže v tomto počítači**. Když ji už nepotřebujete, klikněte u ní na **Smazat** a potvrďte. Smaže se i s výsledky, historií a jmény účastníků. Vrátit ji půjde jen ze zálohy. Otevřenou soutěž smazat nejde, nejdřív založte novou nebo přepněte na jinou.

Výsledky pro klienta si před smazáním stáhněte, viz kapitola **Po soutěži**.

## Po soutěži

V sekci **Soutěže**:

* **CSV konečného pořadí** a **CSV všech pokusů** (otevřete v Excelu nebo Numbers).
* **Tisková výsledková listina** (v dialogu tisku lze zvolit Uložit jako PDF).
* **Stáhnout zálohu teď**: soubor JSON s celou soutěží a historií.
* **Nouzový Excel**: viz další kapitola.
* **Nová soutěž** pro další akci.

Starší soutěže zůstávají v seznamu a jdou otevřít jen pro čtení. Postup, jak začít novou soutěž a smazat starou, je v kapitole **Nová soutěž a smazání staré**.

**Průměr všech pokusů** najdete v sekci **Pořadí**, v tiskové listině a v CSV konečného pořadí. Je to průměr celkového skóre ze všech pokusů, u kterých jsou zapsaná procenta, v závorce je jejich počet. Rozstřely ze shody se nepočítají. O pořadí nerozhoduje a na projektoru není.

## Nouzový Excel

Sešit se vzorci, ve kterém jde soutěž dohrát, kdyby aplikace přestala fungovat. Tlačítko **Nouzový Excel** je po potvrzení plánu v sekci **Plán** a v sekci **Soutěže**, část Export.

* **Kdy ho stáhnout:** před startem a po každém kole. Je v něm to, co bylo zveřejněné ve chvíli stažení.
* **Jak s ním pracovat:** pište jen do žlutých políček. V kvalifikaci procenta, v kolech CPR Game pořadí. Když tým nenastoupil, napište místo toho písmeno N. Další kola a průběžné pořadí se dopočítají samy. Návod je i na prvním listu.
* **Shodu o postup nerozhodne.** Políčko v dalším kole zůstane prázdné, dokud pořadí nedoplníte.
* **Zpátky do aplikace se nenačte.** Používejte ho, jen když aplikace opravdu nejde.
* Jména účastníků v něm nejsou.

## Když se něco pokazí

| Co se stalo | Co udělat |
|---|---|
| Obrazovka neukazuje změny | Horní lišta ukazuje stav spojení. Klikněte do okna obrazovky a stiskněte Cmd+R. |
| Na projektoru je administrace | Projektor zrcadlí MacBook. Nastavení systému, Monitory, Použít jako: Rozšířený monitor. |
| Kurzor nejde na projektor | Nastavení systému, Monitory, Uspořádat…: posuňte projektor na správnou stranu MacBooku, obdélníky se musí dotýkat. |
| Displej MacBooku zčernal, když je obrazovka přes celou plochu | Plocha a Dock, Mission Control: zapněte Monitory mají oddělené prostory. |
| Okno obrazovky se zavřelo, horní lišta ukazuje Obrazovka není otevřená | Sekce Obraz., Otevřít obrazovku. Nic se neztratí. |
| „Administrace je už otevřená v jiném okně“ | Zapisovat smí jen jedno okno administrace. Pracujte v tom původním. Když ho nemůžete najít, klikněte na **Převzít zápis do tohoto okna**. Nic se neztratí, staré okno se zamkne a ukáže „Zápis převzalo jiné okno“, tlačítkem Převzít zpět ho jde zase použít. |
| Kolo nejde uzavřít | Pod nadpisem Uzavření kola je seznam, co chybí. Klikněte na **Otevřít zápis**. Když tým výsledek mít nebude, označte ho Nenastoupil. |
| Tým odstoupil nebo nepřišel | V jeho řádku **…**, **Nenastoupil**. Ne Neplatný pokus, na ten by kolo čekalo. |
| Zápis je zamčený | Rozjížďka ještě nebyla na obrazovce. Klikněte na **Vyvolat na obrazovku**. |
| Výsledky jsou zapsané u špatného týmu | **Opravit výsledky** v kartě rozjížďky. Když už je připravené další kolo bez výsledků, nejdřív **Zrušit přípravu kola**. |
| Malé finále se zdrželo | Pokračujte finále, na malé finále nečeká. Když se nedohraje, zrušte ho. |
| „Aplikace narazila na chybu“ | Klikněte na **Obnovit stránku**, výsledky jsou uložené. Když se to opakuje, stáhněte zálohu a pokračujte v nouzovém Excelu nebo na papíře. Obrazovka na projektoru se zkusí obnovit sama. |
| Aplikace nejde vůbec | Pokračujte v nouzovém Excelu, nebo podle papírové zálohy turnaje. |
| Prohlížeč spadl nebo se restartoval MacBook | Otevřete aplikaci znovu. Soutěž pokračuje tam, kde skončila. |
| Je potřeba jiný počítač | Na starém stáhněte zálohu (nebo vezměte soubor POSLEDNI ze složky záloh), na novém ji načtěte na úvodní obrazovce. Když tam soutěž už je, aplikace před přepsáním sama stáhne současný stav a varuje, když je načítaná záloha starší. |
| Varianta B hlásí chybějící Python | Potvrďte instalaci nástrojů pro vývojáře, nebo použijte aplikaci z webu. |
| Varianta B hlásí obsazený port | Aplikace už běží. Soubor Spustit jen otevře prohlížeč. |

Každá změna se zapisuje do **historie** (sekce Soutěže, dole): kdo, kdy, co a jaká byla původní hodnota. Nic se z ní nemaže.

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
