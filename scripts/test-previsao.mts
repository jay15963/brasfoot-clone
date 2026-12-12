/* Valida preverClassificacao p/ o Mundial periódico: zona acumula, ranking preenche o resto. */
import { preverClassificacao } from '../src/engine/ranking';
import type { Liga, Time, Partida, Pais, PontuacaoRanking } from '../src/types/domain';

const paises: Pais[] = [{ id: 'sa', nome: 'Brasil', continente: 'América do Sul' }];
const times: Time[] = [];
for (let i = 0; i < 40; i++) times.push({ id: `t${i}`, nome: `T${i}`, apelido: `T${i}`, cidade: '', paisId: 'sa', estadoId: null, escudo: '', overall: 90 - i, corPrimaria: '#000', corSecundaria: '#fff', estadio: '', capacidade: 0, saldo: 0, jogadores: [] } as Time);

const nova = (p: Partial<Liga>): Liga => ({ id: '', nome: '', divisao: 1, nivel: 3, tamanho: 'Continental', continentes: [], continente: null, paisId: null, estadoId: null, timesIds: [], tipoCompeticao: 'liga', periodicidadeAnos: 1, zonasClassificacao: [], estagios: [], premiacoes: [], regrasRanking: [], ...p });

// Liga continental com 8 times; t5 vence todos (será o campeão projetado).
const lib = nova({ id: 'lib', nome: 'Libertadores', timesIds: times.slice(0, 8).map(t => t.id),
  estagios: [{ id: 'lib-e', nome: 'Liga', ordem: 0, formato: 'Liga', vagas: 8, classificamProximo: 0, idaVolta: false, ehFinal: true, qtdGrupos: 1, classificamPorGrupo: 0, qtdRodadas: 0 }],
  zonasClassificacao: [{ id: 'z', nome: 'Mundial', posicaoInicio: 1, posicaoFim: 1, ligaDestinoId: 'wc', estagioDestinoId: 'wc-e', mantemNaLiga: true, cor: '#e11' }] });

const wc = nova({ id: 'wc', nome: 'Mundial de Clubes', tamanho: 'Intercontinental', tipoCompeticao: 'copa', periodicidadeAnos: 4,
  estagios: [{ id: 'wc-e', nome: 'Final', ordem: 0, formato: 'MataMata', vagas: 32, classificamProximo: 0, idaVolta: false, ehFinal: true, qtdGrupos: 1, classificamPorGrupo: 0, qtdRodadas: 0 }],
  regrasRanking: [{ id: 'r', rankInicio: 1, rankFim: 8, ateLimite: true, janelaTemporadas: 2, estagioDestinoId: 'wc-e', cor: '#39f', incluirCompeticoes: [], excluirCompeticoes: [], paises: [], continentes: [], estados: [], temporadasRanking: [] }] });

const ligas = [lib, wc];

// Partidas: t5 vence todos os outros da Libertadores → campeão projetado da zona.
const partidas: Partida[] = [];
lib.timesIds.forEach((a, i) => lib.timesIds.forEach((b, j) => { if (i>=j) return;
  const t5win = a === 't5' ? [3,0] : b === 't5' ? [0,3] : [1,1];
  partidas.push({ id: `p${i}${j}`, ligaId: 'lib', rodada: 1, data: '2026-05-01', mandanteId: a, visitanteId: b, golsMandante: t5win[0], golsVisitante: t5win[1], jogada: true });
}));

// Ranking: pontos da temporada anterior (2025) — t0..t34 com pontos decrescentes.
const pontos: PontuacaoRanking[] = times.slice(0, 35).map((t, i) => ({ timeId: t.id, temporada: 2025, pontos: 1000 - i * 10 }));

const dest = preverClassificacao(wc, pontos, 2026, ligas, partidas, times, paises);
const porRotulo = new Map<string, string[]>();
dest.forEach((d, id) => { const k = d.rotulo; if (!porRotulo.has(k)) porRotulo.set(k, []); porRotulo.get(k)!.push(id); });

console.log('=== Previsão de classificados p/ o Mundial (32 vagas, N=4) ===');
console.log(`Total destacados: ${dest.size}`);
for (const [rotulo, ids] of porRotulo) console.log(`  "${rotulo}": ${ids.length} time(s)${ids.length<=3?` → ${ids.join(', ')}`:''}`);
console.log(`\nEsperado: zona "Mundial (acumula)" = 1 (t5) · ranking = 28 (32 - 4 reservados p/ a zona×4) · total ≈ 29`);
