/* Regressão: Mundial 4-em-4 NÃO deve super-acumular na 1ª edição. Antes do fix, 2030 vinha com
   37 (25 zonas: 20 reais + 5 campeões-projetados por overall do save-start + 12 ranking).
   Depois do fix: save-start vazio, acumula só campeões reais → 2030 e 2034 = 32. */
import { montarCompeticoes, escalonarTemporada } from '../src/engine/scheduler';
import type { Liga, Time, Partida, Pais, PontuacaoRanking } from '../src/types/domain';

const TEMP_INI = 2026;
const CONTS = ['ml', 'af', 'as', 'eu', 'na']; // 5 competições continentais
const paises: Pais[] = [{ id: 'p', nome: 'X', continente: 'Europa' }];

const times: Time[] = [];
for (const c of CONTS) for (let i = 0; i < 6; i++) {
  // time i=0 tem MAIOR overall (será o "campeão projetado"), mas nunca vence de verdade.
  times.push({ id: `${c}${i}`, nome: `${c}${i}`, apelido: `${c}${i}`, cidade: '', paisId: 'p', estadoId: null, escudo: '', overall: 90 - i * 3, corPrimaria: '#000', corSecundaria: '#fff', estadio: '', capacidade: 20000, saldo: 0, jogadores: [] } as Time);
}
// times de ranking (fora dos continentais) p/ preencher
for (let i = 0; i < 20; i++) times.push({ id: `rk${i}`, nome: `rk${i}`, apelido: `rk${i}`, cidade: '', paisId: 'p', estadoId: null, escudo: '', overall: 70 - i, corPrimaria: '#000', corSecundaria: '#fff', estadio: '', capacidade: 20000, saldo: 0, jogadores: [] } as Time);

const nova = (p: Partial<Liga>): Liga => ({ id: '', nome: '', divisao: 1, nivel: 3, tamanho: 'Continental', continentes: [], continente: null, paisId: null, estadoId: null, timesIds: [], tipoCompeticao: 'liga', periodicidadeAnos: 1, zonasClassificacao: [], estagios: [], premiacoes: [], regrasRanking: [], ...p });

const continentais: Liga[] = CONTS.map((c) => nova({
  id: c, nome: `Cont ${c}`, timesIds: times.filter((t) => t.id.startsWith(c) && !t.id.startsWith('rk')).map((t) => t.id),
  estagios: [{ id: `${c}-e`, nome: 'Liga', ordem: 0, formato: 'Liga', vagas: 6, classificamProximo: 0, idaVolta: false, ehFinal: true, qtdGrupos: 1, classificamPorGrupo: 0, qtdRodadas: 0 }],
  zonasClassificacao: [{ id: `${c}-z`, nome: 'Vaga', posicaoInicio: 1, posicaoFim: 1, ligaDestinoId: 'wc', estagioDestinoId: 'wc-e', mantemNaLiga: true, cor: '#e11' }],
}));

const wc: Liga = nova({
  id: 'wc', nome: 'Mundial', tamanho: 'Intercontinental', tipoCompeticao: 'copa', periodicidadeAnos: 4,
  estagios: [{ id: 'wc-e', nome: 'Final', ordem: 0, formato: 'MataMata', vagas: 32, classificamProximo: 0, idaVolta: false, ehFinal: true, qtdGrupos: 1, classificamPorGrupo: 0, qtdRodadas: 0 }],
  regrasRanking: [{ id: 'r', rankInicio: 1, rankFim: 12, ateLimite: false, janelaTemporadas: 1, estagioDestinoId: 'wc-e', cor: '#39f', incluirCompeticoes: [], excluirCompeticoes: [], paises: [], continentes: [], estados: [], temporadasRanking: [] }],
});

let ligas: Liga[] = [...continentais, wc];
const pontos: PontuacaoRanking[] = [];

/** Campeão real de um continental = time i=(1+rotacao) (NUNCA o i=0 projetado por overall). */
function resultados(liga: Liga, ano: number): Partida[] {
  const ids = liga.timesIds;
  const campeao = ids[1 + ((ano - TEMP_INI) % (ids.length - 1))]; // rotaciona entre i=1..5
  const ps: Partida[] = [];
  let n = 0;
  for (const a of ids) for (const b of ids) { if (a === b) continue;
    const ga = a === campeao ? 3 : b === campeao ? 0 : 1;
    const gb = b === campeao ? 3 : a === campeao ? 0 : 1;
    ps.push({ id: `${liga.id}-${ano}-${n++}`, ligaId: liga.id, rodada: 1, data: `${ano}-05-01`, mandanteId: a, visitanteId: b, golsMandante: ga, golsVisitante: gb, jogada: true });
  }
  return ps;
}

console.log('Ano  | WC roster | agendado? | edição');
let partidasAnt: Partida[] = [];
const edicoesRoster: { ano: number; n: number }[] = [];
for (let ano = TEMP_INI; ano <= TEMP_INI + 9; ano++) {
  const ligasPop = montarCompeticoes(ligas, partidasAnt, pontos, ano, times, paises, TEMP_INI);
  const { partidas } = escalonarTemporada(ligasPop, ano, TEMP_INI);
  const wcPop = ligasPop.find((l) => l.id === 'wc')!;
  const agendado = partidas.some((p) => p.ligaId === 'wc');
  const gatilho = ano > TEMP_INI && (ano - TEMP_INI) % 4 === 0;
  console.log(`${ano} |    ${String(wcPop.timesIds.length).padStart(2)}     | ${agendado ? 'SIM' : ' - '}       ${gatilho ? '⟵ EDIÇÃO (esperado 32)' : ''}`);
  if (agendado) edicoesRoster.push({ ano, n: wcPop.timesIds.length });

  const prox: Partida[] = [];
  continentais.forEach((c) => prox.push(...resultados(ligasPop.find((l) => l.id === c.id)!, ano)));
  if (agendado) partidas.filter((p) => p.ligaId === 'wc').forEach((p) => prox.push({ ...p, jogada: true }));
  partidasAnt = prox;
  ligas = ligasPop;
}
// Assert de regressão: toda edição (ano-gatilho, agendada) precisa ter EXATAMENTE 32 times.
const ruim = edicoesRoster.filter((e) => e.n !== 32);
if (ruim.length > 0) { console.error(`\n❌ BUG: edições com nº errado de times: ${ruim.map((e) => `${e.ano}=${e.n}`).join(', ')}`); process.exit(1); }
console.log(`\n✅ OK: ${edicoesRoster.length} edições, todas com 32 times (${edicoesRoster.map((e) => e.ano).join(', ')}).`);
