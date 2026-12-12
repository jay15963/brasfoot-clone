/* Valida a janela rolante "últimas N temporadas" da classificação por ranking. */
import { rankingParaClassificacao } from '../src/engine/ranking';
import type { Time, PontuacaoRanking } from '../src/types/domain';

const t = (id: string, ov = 60): Time => ({ id, nome: id, apelido: id, cidade: '', paisId: null, estadoId: null, escudo: '', overall: ov, corPrimaria: '#000', corSecundaria: '#fff', estadio: '', capacidade: 0, saldo: 0, jogadores: [] } as Time);
const times = [t('A'), t('B'), t('C')];
// A foi forte só em 2027; B constante; C forte em 2028+2029.
const pontos: PontuacaoRanking[] = [
  { timeId: 'A', temporada: 2027, pontos: 100 },
  { timeId: 'B', temporada: 2027, pontos: 30 }, { timeId: 'B', temporada: 2028, pontos: 30 }, { timeId: 'B', temporada: 2029, pontos: 30 },
  { timeId: 'C', temporada: 2028, pontos: 50 }, { timeId: 'C', temporada: 2029, pontos: 50 },
];
const top = (janela: number) => rankingParaClassificacao(pontos, 2030, times, undefined, janela).map(r => `${r.timeId}:${r.pontos}`).join(' ');
console.log('janela 1 (só 2029):', top(1), '→ esperado C:50 no topo');
console.log('janela 2 (2028+2029):', top(2), '→ esperado C:100 no topo');
console.log('janela 4 (2026-2029):', top(4), '→ esperado C:100, B:90, A:0 (A só pontuou em 2027... incluído)');
// anos específicos têm prioridade sobre a janela:
const abs = rankingParaClassificacao(pontos, 2030, times, [2027], 4).map(r => `${r.timeId}:${r.pontos}`).join(' ');
console.log('anos específicos [2027] (ignora janela):', abs, '→ esperado A:100 no topo');
