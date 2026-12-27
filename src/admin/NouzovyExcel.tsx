import { nazevSouboru } from '../core/export';
import { nouzovyExcel } from '../core/nouzovyExcel';
import { obchod } from '../data/obchod';
import { vytvorXlsx } from '../data/xlsx';
import { stahni } from '../data/zaloha';
import { Ikona } from '../ui/spolecne';
import { oznam } from './akce';

/** Sešit se vzorci, ve kterém jde soutěž dohrát bez aplikace. Je i v Plánu před startem. */
export function NouzovyExcel() {
  return (
    <div class="radek" style="margin-top:10px">
      <button
        class="tl"
        data-testid="nouzovy-excel"
        onClick={() => {
          const s = obchod.soutez!;
          try {
            stahni(nazevSouboru(s, 'NOUZOVY-EXCEL', Date.now(), 'xlsx'), vytvorXlsx(nouzovyExcel(s)), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
            oznam('Nouzový Excel je stažený.', 'ok');
          } catch (e) {
            console.error(e);
            oznam(e instanceof Error ? e.message : 'Nouzový Excel se nepodařilo vytvořit.', 'chyba');
          }
        }}
      >
        <Ikona nazev="stahnout" /> Nouzový Excel
      </button>
      <span class="pozn" style="flex:1;min-width:220px">Pro případ, že by aplikace přestala fungovat: sešit se vzorci pro celý turnaj a s dosavadními výsledky. Stáhněte ho před startem a po každém kole. Jména účastníků v něm nejsou.</span>
    </div>
  );
}
