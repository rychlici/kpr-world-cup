// Odhad pohlaví z českého nebo slovenského jména. Jen pro rozdělení do týmů,
// drží se se jmény mimo soutěž. Když si odhad není jistý, vrátí prázdno a lektor určí ručně.

export type Pohlavi = 'M' | 'Z' | '';

const bez = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const ZENSKA = new Set(
  (
    'adela adriana agata aleksandra alena alexandra alice alzbeta amalie anastazie andrea aneta aneza anezka angelika anna antonie barbara barbora bara beata bianka blanka bohdana bohumila bozena bronislava dagmar dana daniela denisa diana dita dominika drahomira edita eliska ema emilie emma erika ester eva frantiska gabriela gita hana hanka hedvika helena ilona ingrid irena iva iveta ivana ivona jana jarmila jaroslava jasmina jindriska jirina jitka jolana julie julia justyna kamila karin karina karolina katarina katerina klara kristina kristyna kveta kvetoslava lada laura lea lenka leona liliana linda libuse livie lubica lubomira lucia lucie ludmila lydie magda magdalena maja marcela margita maria marie marika marketa marta martina michaela michala milada milena miriam miroslava mirka monika nada nadezda natalie natalia nela nikol nina olga olivie otilie patricie patricia paula pavla pavlina petra petronela radka radmila regina renata romana rozalie rut sabina sandra sara sarah silvie simona slavka sona sofie stanislava stepanka svetlana sylva sylvie tamara tatana tereza terezie timea valerie vanda vendula vera veronika viera viktorie vladimira vladislava vladka vlasta yvona zaneta zdena zdenka zlata zofie zora zuzana zuzka sarka miloslava vlastimila radana libena jarka elena silvia livia viktoria klaudia ivanka majka denisa sabina'
  ).split(' '),
);

const MUZSKA = new Set(
  (
    'adam ales alexandr alexander alois antonin arnost augustin bedrich benjamin blahoslav bohdan bohumil bohuslav boris bretislav ctibor dalibor daniel david denis dominik dusan eduard emil erik filip frantisek franta gabriel hubert hynek igor ivan ivo jakub jan jarda jaromir jaroslav jindrich jiri jirka jonas josef jozef julius juraj kamil karel kristian kristof krystof kuba ladislav leopold leos libor lubomir lubos ludek ludvik lukas lumir marek marian martin matej matous matyas metodej michal mikulas milan milos miloslav miroslav mojmir norbert oldrich ondra ondrej oskar otakar oto patrik pavel pavol pepa peter petr premysl radek radim radomir radovan rene richard robert roman rostislav rudolf samuel sebastian simon slavomir stanislav standa stefan stepan svatopluk tadeas teodor tobias tomas tonda vaclav vasek viktor viliam vilem vit vitezslav vladimir vladislav vlastimil vojta vojtech vratislav zbynek zdenek zdenko zdenda honza borivoj matus tibor ernest alexej anton rastislav branislav lubor prokop hugo max maxmilian jachym vitek jarek mirek pavlik tomik'
  ).split(' '),
);

/** Odhad podle jména (pořadí jméno a příjmení je jedno). */
export function odhadPohlavi(jmeno: string): Pohlavi {
  const slova = jmeno.split(/[\s,.;]+/).filter((s) => /\p{L}{2,}/u.test(s));
  let zSilne = 0;
  let mSilne = 0;
  let zSlabe = 0;
  let mSlabe = 0;
  for (const puvodni of slova) {
    const s = bez(puvodni).replace(/[^a-z]/g, '');
    const maly = puvodni.toLowerCase();
    if (ZENSKA.has(s)) zSilne++;
    else if (MUZSKA.has(s)) mSilne++;
    else if (s.length >= 4 && s.endsWith('ova')) zSilne++;
    else if (s.length >= 3 && maly.endsWith('á')) zSlabe++;
    else if (s.length >= 3 && maly.endsWith('ý')) mSlabe++;
  }
  if (zSilne && !mSilne) return 'Z';
  if (mSilne && !zSilne) return 'M';
  if (zSilne || mSilne) return '';
  if (zSlabe && !mSlabe) return 'Z';
  if (mSlabe && !zSlabe) return 'M';
  return '';
}

/** Hodnota ze sloupce Pohlaví: M, Ž, muž, žena, male, female… */
export function pohlaviZTextu(text: string): Pohlavi | null {
  const t = bez(text).trim().replace(/\.$/, '');
  if (/^(m|muz|muzi|male|man|men|chlap|pan)$/.test(t)) return 'M';
  if (/^(z|zena|zeny|f|female|woman|women|w|pani|slecna)$/.test(t)) return 'Z';
  return null;
}

export const DALSI_POHLAVI: Record<Pohlavi, Pohlavi> = { M: 'Z', Z: '', '': 'M' };
export const ZNACKA_POHLAVI: Record<Pohlavi, string> = { M: 'M', Z: 'Ž', '': '?' };
