/* Valida que o agendamento NUNCA coloca 2 jogos do mesmo time no mesmo dia (bug do empilhamento
   na pré-temporada) e que as rodadas ficam espaçadas mesmo em período curto (Jan-Fev). */
import { atribuirDatasAsPartidas } from '../src/engine/scheduler';
import type { Partida } from '../src/types/domain';

/** Round-robin returno (circle method) → lista de rodadas, cada uma com pares [casa, fora]. */
function returno(teams: string[]): [string, string][][] {
  const arr = [...teams];
  if (arr.length % 2 !== 0) arr.push('BYE');
  const n = arr.length;
  const ida: [string, string][][] = [];
  for (let r = 0; r < n - 1; r++) {
    const pares: [string, string][] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = arr[i], b = arr[n - 1 - i];
      if (a !== 'BYE' && b !== 'BYE') pares.push(r % 2 === 0 ? [a, b] : [b, a]);
    }
    ida.push(pares);
    arr.splice(1, 0, arr.pop()!);
  }
  // returno = ida com mando invertido
  const volta = ida.map((rd) => rd.map(([a, b]) => [b, a] as [string, string]));
  return [...ida, ...volta];
}

function montarPartidas(teams: string[], ligaId: string): Partida[] {
  const rodadas = returno(teams);
  const partidas: Partida[] = [];
  let k = 0;
  rodadas.forEach((pares, ri) => {
    pares.forEach(([a, b]) => {
      partidas.push({
        id: `${ligaId}_${k++}`, ligaId, estagioId: 'est', rodada: ri + 1,
        mandanteId: a, visitanteId: b, data: null, jogada: false, bye: false,
        golsMandante: null, golsVisitante: null,
      } as Partida);
    });
  });
  return partidas;
}

function checar(nome: string, partidas: Partida[]) {
  const porTimeData = new Map<string, Map<string, number>>();
  let semData = 0;
  let foraDoAno = 0;
  for (const p of partidas) {
    if (p.bye) continue;
    if (!p.data) { semData++; continue; }
    if (new Date(p.data + 'T12:00:00').getFullYear() !== 2029) foraDoAno++;
    for (const t of [p.mandanteId, p.visitanteId]) {
      if (!porTimeData.has(t)) porTimeData.set(t, new Map());
      const m = porTimeData.get(t)!;
      m.set(p.data, (m.get(p.data) ?? 0) + 1);
    }
  }
  let duplas = 0;
  let maxNoDia = 0;
  for (const [, m] of porTimeData) {
    for (const [, c] of m) {
      if (c > 1) duplas++;
      maxNoDia = Math.max(maxNoDia, c);
    }
  }
  const datas = partidas.filter((p) => p.data).map((p) => p.data!).sort();
  console.log(`\n=== ${nome} ===`);
  console.log(`partidas: ${partidas.length} · sem data: ${semData} · fora de 2029: ${foraDoAno}`);
  console.log(`intervalo de datas: ${datas[0]} → ${datas[datas.length - 1]}`);
  console.log(`MÁX jogos de um time num único dia: ${maxNoDia} ${maxNoDia <= 1 ? '✅' : '❌ EMPILHOU'}`);
  console.log(`dias com time jogando 2x+: ${duplas} ${duplas === 0 ? '✅' : '❌'}`);
  return duplas === 0 && maxNoDia <= 1;
}

const meses = { janFev: new Set([0, 1]) };
const times20 = Array.from({ length: 20 }, (_, i) => `T${i + 1}`);

// 1) Estadual N5 (Jan-Fev): 20 times, returno = 38 rodadas em ~59 dias.
const oc1 = new Map<string, Set<string>>();
const p1 = montarPartidas(times20, 'cat');
atribuirDatasAsPartidas(p1, '2029-01-01', oc1, 2, meses.janFev, { anoTemporada: 2029 });
const ok1 = checar('Estadual 20 times (38 rodadas) em Jan-Fev', p1);

// 2) Mesmo estadual, mas T1 já está OCUPADO em vários dias de Jan (outra competição/Recopa).
const oc2 = new Map<string, Set<string>>();
oc2.set('T1', new Set(['2029-01-01', '2029-01-04', '2029-01-07', '2029-01-10', '2029-01-13', '2029-01-16']));
const p2 = montarPartidas(times20, 'cat2');
atribuirDatasAsPartidas(p2, '2029-01-01', oc2, 2, meses.janFev, { anoTemporada: 2029 });
const ok2 = checar('Estadual + T1 ocupado (Recopa) em Jan', p2);

// 3) Caso extremo: 30 times (58 rodadas) numa janela Jan-Fev — força o transbordo dentro do ano.
const times30 = Array.from({ length: 30 }, (_, i) => `X${i + 1}`);
const oc3 = new Map<string, Set<string>>();
const p3 = montarPartidas(times30, 'big');
atribuirDatasAsPartidas(p3, '2029-01-01', oc3, 2, meses.janFev, { anoTemporada: 2029 });
const ok3 = checar('Extremo 30 times (58 rodadas) em Jan-Fev', p3);

// 4) Estadual N5 de 2 ESTÁGIOS (grupo de 12 → mata-mata top 4): o estágio 1 (grupo) deve usar quase
//    toda a pré-temporada (Jan-Fev), NÃO só janeiro. Roda o escalonarTemporada real.
import { escalonarTemporada } from '../src/engine/scheduler';
import type { Liga, Estagio } from '../src/types/domain';

const est = (over: Partial<Estagio> & { id: string; ordem: number; formato: Estagio['formato'] }): Estagio => ({
  nome: over.id, vagas: 12, classificamProximo: 4, idaVolta: false, ehFinal: false,
  qtdGrupos: 1, classificamPorGrupo: 0, qtdRodadas: 0, ...over,
});
const liga2: Liga = {
  id: 'catarinense', nome: 'Campeonato Catarinense', divisao: 1, nivel: 5, tamanho: 'Estadual',
  continentes: [], continente: null, paisId: 'BR', estadoId: 'SC',
  timesIds: Array.from({ length: 12 }, (_, i) => `C${i + 1}`),
  tipoCompeticao: 'copa', zonasClassificacao: [], premiacoes: [], regrasRanking: [],
  estagios: [
    est({ id: 'grupos', ordem: 0, formato: 'Grupos', classificamProximo: 4 }),
    est({ id: 'mm', ordem: 1, formato: 'MataMata', vagas: 4, ehFinal: true, classificamProximo: 1 }),
  ],
};
const { partidas: pcat } = escalonarTemporada([liga2], 2028, 2028);
const grupoPart = pcat.filter((p) => p.estagioId === 'grupos' && !p.bye);
checar('Estadual 2 estágios — estágio GRUPOS (escalonarTemporada real)', grupoPart.map(p => ({ ...p })) as any);
const datasGrupo = grupoPart.map((p) => p.data!).filter(Boolean).sort();
const ultimoMesGrupo = new Date(datasGrupo[datasGrupo.length - 1] + 'T12:00:00').getMonth();
const usouFev = ultimoMesGrupo >= 1; // 0=Jan 1=Fev
console.log(`  → estágio 1 termina em ${datasGrupo[datasGrupo.length - 1]} (mês ${ultimoMesGrupo}) ${usouFev ? '✅ usa Fev' : '❌ preso em Jan'}`);

console.log('\n' + (ok1 && ok2 && ok3 && usouFev ? '✅ TODOS OK' : '❌ FALHOU'));
