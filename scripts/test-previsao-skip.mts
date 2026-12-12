/* Valida o "pula-e-avança" do destaque por ranking: times já classificados por zona são pulados
   e o ranking estende para o próximo (ex.: #1-#9 com 2 já classificados → vai até #11). */
import { preverClassificacao } from '../src/engine/ranking';
import type { Liga, Time, Partida, Pais, PontuacaoRanking } from '../src/types/domain';

const paises: Pais[] = [{ id: 'eu', nome: 'Euro', continente: 'Europa' }];
const times: Time[] = [];
for (let i = 0; i < 15; i++) times.push({ id: `t${i}`, nome: `t${i}`, apelido: `t${i}`, cidade: '', paisId: 'eu', estadoId: null, escudo: '', overall: 80 - i, corPrimaria: '#000', corSecundaria: '#fff', estadio: '', capacidade: 0, saldo: 0, jogadores: [] } as Time);

const nova = (p: Partial<Liga>): Liga => ({ id: '', nome: '', divisao: 1, nivel: 3, tamanho: 'Continental', continentes: [], continente: null, paisId: null, estadoId: null, timesIds: [], tipoCompeticao: 'liga', periodicidadeAnos: 1, zonasClassificacao: [], estagios: [], premiacoes: [], regrasRanking: [], ...p });

// Champions: t2 (1º) e t4 (2º) classificam DIRETO ao Mundial via zona.
const champions = nova({ id: 'ch', nome: 'Champions', timesIds: ['t2','t4','t7','t9'],
  estagios: [{ id: 'ch-e', nome: 'L', ordem: 0, formato: 'Liga', vagas: 4, classificamProximo: 0, idaVolta: false, ehFinal: true, qtdGrupos: 1, classificamPorGrupo: 0, qtdRodadas: 0 }],
  zonasClassificacao: [{ id: 'chz', nome: 'Vaga direta', posicaoInicio: 1, posicaoFim: 2, ligaDestinoId: 'wc', estagioDestinoId: 'wc-e', mantemNaLiga: true, cor: '#e11' }] });

// Mundial ANUAL (N=1) com regra de ranking Europa #1-#9 (9 vagas fixas).
const wc = nova({ id: 'wc', nome: 'Mundial', tamanho: 'Intercontinental', tipoCompeticao: 'copa',
  estagios: [{ id: 'wc-e', nome: 'F', ordem: 0, formato: 'MataMata', vagas: 32, classificamProximo: 0, idaVolta: false, ehFinal: true, qtdGrupos: 1, classificamPorGrupo: 0, qtdRodadas: 0 }],
  regrasRanking: [{ id: 'r', rankInicio: 1, rankFim: 9, ateLimite: false, janelaTemporadas: 1, estagioDestinoId: 'wc-e', cor: '#39f', incluirCompeticoes: [], excluirCompeticoes: [], paises: [], continentes: ['Europa'], estados: [], temporadasRanking: [] }] });

const ligas = [champions, wc];
// Resultados da Champions: t2 vence tudo, t4 em 2º.
const partidas: Partida[] = [];
champions.timesIds.forEach((a, i) => champions.timesIds.forEach((b, j) => { if (i>=j) return;
  const r = a==='t2'?[3,0]: b==='t2'?[0,3]: a==='t4'?[2,0]: b==='t4'?[0,2]:[1,1];
  partidas.push({ id:`c${i}${j}`, ligaId:'ch', rodada:1, data:'2026-05-01', mandanteId:a, visitanteId:b, golsMandante:r[0], golsVisitante:r[1], jogada:true });
}));
// Ranking: pontos 2025 decrescentes por índice (t0 > t1 > ... > t14).
const pontos: PontuacaoRanking[] = times.map((t, i) => ({ timeId: t.id, temporada: 2025, pontos: 1000 - i*10 }));

const dest = preverClassificacao(wc, pontos, 2026, ligas, partidas, times, paises);
const zona = [...dest].filter(([,d]) => /Vaga direta/.test(d.rotulo)).map(([id]) => id);
const rank = [...dest].filter(([,d]) => /Ranking/.test(d.rotulo)).map(([id]) => id);
console.log('Zona (vaga direta):', zona.join(', '), `(${zona.length})`);
console.log('Ranking marcados:', rank.join(', '), `(${rank.length})`);
console.log('Total:', dest.size);
const okZona = zona.includes('t2') && zona.includes('t4') && zona.length===2;
const okSkip = !rank.includes('t2') && !rank.includes('t4') && rank.includes('t10') && rank.length===9;
console.log(`\n${okZona && okSkip ? '✅ OK' : '❌ FALHOU'}: zona={t2,t4}; ranking pula t2/t4 e estende até t10 (posição #11), 9 marcados.`);
if (!(okZona && okSkip)) process.exit(1);
