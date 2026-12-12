/* Coerência do destaque: com 4 campeões já classificados (roster acumulado) + regra de ranking
   #1-#2, o destaque deve PULAR os campeões e marcar os 2 melhores NÃO-classificados por pontos
   (Cruzeiro > Vasco > River → Cruzeiro+Vasco, NUNCA River à frente de Cruzeiro). */
import { preverClassificacao } from '../src/engine/ranking';
import type { Liga, Time, Partida, Pais, PontuacaoRanking } from '../src/types/domain';

const paises: Pais[] = [{ id: 'br', nome: 'Brasil', continente: 'América do Sul' }];
const T = (id: string, ov = 75): Time => ({ id, nome: id, apelido: id, cidade: '', paisId: 'br', estadoId: null, escudo: '', overall: ov, corPrimaria: '#000', corSecundaria: '#fff', estadio: '', capacidade: 0, saldo: 0, jogadores: [] } as Time);
// 4 campeões (já no roster) + Cruzeiro/Vasco/River (candidatos ao ranking).
const nomes = ['Fla', 'Pal', 'Atl', 'Flu', 'Cruzeiro', 'Vasco', 'River'];
const times: Time[] = nomes.map((n) => T(n));

const nova = (p: Partial<Liga>): Liga => ({ id: '', nome: '', divisao: 1, nivel: 3, tamanho: 'Intercontinental', continentes: [], continente: null, paisId: null, estadoId: null, timesIds: [], tipoCompeticao: 'copa', periodicidadeAnos: 4, zonasClassificacao: [], estagios: [], premiacoes: [], regrasRanking: [], ...p });

const wc = nova({ id: 'wc', nome: 'Mundial',
  // roster ACUMULADO = os 4 campeões (como o motor deixaria após a correção do vice).
  timesIds: ['Fla', 'Pal', 'Atl', 'Flu'],
  estagios: [{ id: 'wc-e', nome: 'F', ordem: 0, formato: 'MataMata', vagas: 32, classificamProximo: 0, idaVolta: false, ehFinal: true, qtdGrupos: 1, classificamPorGrupo: 0, qtdRodadas: 0 }],
  entradaEstagios: [{ estagioId: 'wc-e', timesIds: ['Fla', 'Pal', 'Atl', 'Flu'] }],
  regrasRanking: [{ id: 'r', rankInicio: 1, rankFim: 2, ateLimite: false, janelaTemporadas: 1, estagioDestinoId: 'wc-e', cor: '#39f', incluirCompeticoes: [], excluirCompeticoes: [], paises: [], continentes: ['América do Sul'], estados: [], temporadasRanking: [] }] });

// Pontos (temporada 2029): campeões altíssimos; Cruzeiro > Vasco > River.
const pts: Record<string, number> = { Fla: 44971, Pal: 37750, Atl: 36355, Flu: 32456, Cruzeiro: 30241, Vasco: 28482, River: 28423 };
const pontos: PontuacaoRanking[] = Object.entries(pts).map(([timeId, p]) => ({ timeId, temporada: 2029, pontos: p }));

const partidas: Partida[] = [];
const dest = preverClassificacao(wc, pontos, 2029, [wc], partidas, times, paises);
const green = [...dest].filter(([, d]) => /Classificado/.test(d.rotulo)).map(([id]) => id).sort();
const rank = [...dest].filter(([, d]) => /Ranking/.test(d.rotulo)).map(([id]) => id);
console.log('✓ Classificado (verde):', green.join(', '), `(${green.length})`);
console.log('Ranking #1–#2 (azul):', rank.join(', '));
const okGreen = green.length === 4 && ['Atl','Fla','Flu','Pal'].every((x) => green.includes(x));
const okRank = rank.length === 2 && rank.includes('Cruzeiro') && rank.includes('Vasco') && !rank.includes('River');
console.log(`\n${okGreen && okRank ? '✅ OK' : '❌ FALHOU'}: 4 verdes (campeões) + ranking = Cruzeiro & Vasco (River fica de fora).`);
if (!(okGreen && okRank)) process.exit(1);
