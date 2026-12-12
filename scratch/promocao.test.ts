/**
 * Anti-regressão do caso mais comum do jogo: pirâmide de divisões com acesso e rebaixamento.
 * Se esta suíte passar, a mudança em zonas.ts não quebrou a mecânica normal de liga.
 */
import { describe, it, expect } from 'vitest';
import { calcularMovimentacoes, aplicarMovimentacoes } from '../src/engine/zonas';
import type { Liga, Partida, Time, ZonaClassificacao } from '../src/types/domain';

const PAIS = 'br';

const liga = (over: Partial<Liga>): Liga => ({
  id: 'x', nome: 'x', divisao: 1, nivel: 1, tamanho: 'Nacional', continentes: [], continente: null,
  paisId: PAIS, estadoId: null, timesIds: [], tipoCompeticao: 'liga', zonasClassificacao: [],
  estagios: [], premiacoes: [], regrasRanking: [], ...over,
} as unknown as Liga);

const zona = (over: Partial<ZonaClassificacao>): ZonaClassificacao => ({
  id: 'z', nome: 'Zona', posicaoInicio: 1, posicaoFim: 2, ligaDestinoId: null,
  estagioDestinoId: null, mantemNaLiga: false, cor: '#fff', ...over,
} as ZonaClassificacao);

/** Round-robin onde quem vem antes na lista vence quem vem depois → tabela = a própria lista. */
function roundRobin(ligaId: string, ordem: string[], ano = 2031): Partida[] {
  const out: Partida[] = [];
  for (let i = 0; i < ordem.length; i++) {
    for (let j = i + 1; j < ordem.length; j++) {
      out.push({
        id: `${ligaId}-${i}-${j}`, ligaId, rodada: 1, data: `${ano}-06-01`,
        mandanteId: ordem[i], visitanteId: ordem[j], golsMandante: 1, golsVisitante: 0,
        jogada: true, estagioId: null,
      } as Partida);
    }
  }
  return out;
}

const A = ['a1', 'a2', 'a3', 'a4'];
const B = ['b1', 'b2', 'b3', 'b4'];
const times: Time[] = [...A, ...B].map((id) => ({ id, nome: id, overall: 70 } as Time));

describe('pirâmide Série A / Série B', () => {
  const serieA = liga({
    id: 'serieA', nome: 'Série A', divisao: 1, nivel: 1, timesIds: [...A],
    zonasClassificacao: [zona({ id: 'zr', nome: 'Rebaixamento', posicaoInicio: 3, posicaoFim: 4, ligaDestinoId: 'serieB' })],
  });
  const serieB = liga({
    id: 'serieB', nome: 'Série B', divisao: 2, nivel: 2, timesIds: [...B],
    zonasClassificacao: [zona({ id: 'zp', nome: 'Promoção', posicaoInicio: 1, posicaoFim: 2, ligaDestinoId: 'serieA' })],
  });

  const ligas = [serieA, serieB];
  const partidas = [...roundRobin('serieA', A), ...roundRobin('serieB', B)];

  it('rebaixa os 2 últimos da A e promove os 2 primeiros da B', () => {
    const movs = calcularMovimentacoes(ligas, partidas, times);
    const desce = movs.filter((m) => m.origemLigaId === 'serieA').map((m) => m.timeId);
    const sobe = movs.filter((m) => m.origemLigaId === 'serieB').map((m) => m.timeId);
    expect(desce).toEqual(['a3', 'a4']);
    expect(sobe).toEqual(['b1', 'b2']);
    expect(movs.find((m) => m.timeId === 'b1')?.promocao).toBe(true);
    expect(movs.find((m) => m.timeId === 'a3')?.promocao).toBe(false);
  });

  it('os rosters trocam de verdade, sem duplicar nem perder time', () => {
    const movs = calcularMovimentacoes(ligas, partidas, times);
    const rosters = aplicarMovimentacoes(ligas, movs);

    expect([...rosters.get('serieA')!].sort()).toEqual(['a1', 'a2', 'b1', 'b2']);
    expect([...rosters.get('serieB')!].sort()).toEqual(['a3', 'a4', 'b3', 'b4']);

    // Invariante: ninguém some, ninguém aparece em duas divisões.
    const todos = [...rosters.get('serieA')!, ...rosters.get('serieB')!];
    expect(todos).toHaveLength(8);
    expect(new Set(todos).size).toBe(8);
  });

  it('rebaixamento SEM destino explícito continua achando a divisão de baixo pelo nível', () => {
    const semDestino = [
      { ...serieA, zonasClassificacao: [zona({ id: 'zr', nome: 'Rebaixamento', posicaoInicio: 4, posicaoFim: 4, ligaDestinoId: null })] },
      serieB,
    ];
    const movs = calcularMovimentacoes(semDestino, partidas, times);
    expect(movs.filter((m) => m.origemLigaId === 'serieA')).toEqual([
      { timeId: 'a4', origemLigaId: 'serieA', destinoLigaId: 'serieB', promocao: false },
    ]);
  });

  it('zona com mantemNaLiga=true e sem destino não move ninguém', () => {
    const soVaga = [
      { ...serieA, zonasClassificacao: [zona({ id: 'zl', nome: 'Libertadores', posicaoInicio: 1, posicaoFim: 2, ligaDestinoId: null, mantemNaLiga: true })] },
      serieB,
    ];
    const movs = calcularMovimentacoes(soVaga, partidas, times);
    expect(movs.filter((m) => m.origemLigaId === 'serieA')).toEqual([]);
  });

  it('competição sem partidas jogadas não gera movimentação (temporada não disputada)', () => {
    const movs = calcularMovimentacoes(ligas, [], times);
    expect(movs).toEqual([]);
  });
});
