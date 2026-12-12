/* Reproduz o bug: zona de rebaixamento (liga → liga) com mantemNaLiga=true (o PADRÃO do editor)
   DUPLICA os times da divisão de cima na de baixo ao montar as competições. Um time não pode estar
   em duas ligas ao mesmo tempo. */
import { montarCompeticoes } from '../src/engine/scheduler';
import type { Liga, Time, Estagio } from '../src/types/domain';

const t = (id: string, ov = 60): Time => ({ id, nome: id, apelido: id, cidade: '', paisId: 'ENG', estadoId: null, escudo: '', overall: ov, corPrimaria: '#000', corSecundaria: '#fff', estadio: '', capacidade: 0, saldo: 0, jogadores: [] } as Time);
const est = (id: string, vagas: number): Estagio => ({ id, nome: 'Liga', ordem: 0, formato: 'Liga', vagas, classificamProximo: 0, idaVolta: true, ehFinal: true, qtdGrupos: 1, classificamPorGrupo: 0, qtdRodadas: 0 });

const L1_ids = Array.from({ length: 24 }, (_, i) => `L1_${i + 1}`);
const L2_ids = Array.from({ length: 24 }, (_, i) => `L2_${i + 1}`);
const times = [...L1_ids, ...L2_ids].map((id) => t(id));

const baseLiga = (id: string, nome: string, ids: string[], vagas: number): Liga => ({
  id, nome, divisao: 1, nivel: 4, tamanho: 'Nacional', continentes: [], continente: null,
  paisId: 'ENG', estadoId: null, timesIds: ids, tipoCompeticao: 'liga', zonasClassificacao: [],
  premiacoes: [], regrasRanking: [], estagios: [est(`${id}_e`, vagas)],
});

const leagueOne = baseLiga('league_one', 'League One', L1_ids, 24);
const leagueTwo = baseLiga('league_two', 'League Two', L2_ids, 24);
// Zona de REBAIXAMENTO da League One → League Two, com o PADRÃO mantemNaLiga=true (como o editor cria).
leagueOne.zonasClassificacao = [
  { id: 'z_reb', nome: 'Rebaixamento', posicaoInicio: 20, posicaoFim: 24, ligaDestinoId: 'league_two', estagioDestinoId: null, mantemNaLiga: true, cor: '#ef4444' },
];

const res = montarCompeticoes([leagueOne, leagueTwo], [], [], 2028, times, [{ id: 'ENG', nome: 'Inglaterra', continente: 'Europa' } as any], 2028);
const l2 = res.find((l) => l.id === 'league_two')!;
const extrasDaL1 = l2.timesIds.filter((id) => L1_ids.includes(id));
console.log(`League Two: ${l2.timesIds.length} times (esperado 24)`);
console.log(`Times da League One infiltrados na League Two: ${extrasDaL1.length} →`, extrasDaL1);
console.log('\n' + (l2.timesIds.length === 24 && extrasDaL1.length === 0 ? '✅ OK — sem duplicação entre divisões' : '❌ BUG — divisões duplicando times'));
