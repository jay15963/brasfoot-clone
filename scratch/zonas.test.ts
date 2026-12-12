/**
 * Cobre a regra de "mover vs qualificar" contra a topologia REAL do DB padrão, e a troca da
 * fonte de ordenação (classificacaoFinal em vez de soma de pontos).
 */
import { describe, it, expect } from 'vitest';
import { zonaMoveTime, calcularMovimentacoes } from '../src/engine/zonas';
import type { Liga, Partida, Time, ZonaClassificacao, Estagio } from '../src/types/domain';

const liga = (over: Partial<Liga>): Liga => ({
  id: 'x', nome: 'x', divisao: 1, nivel: 1, tamanho: 'Nacional', continentes: [], continente: null,
  paisId: null, estadoId: null, timesIds: [], tipoCompeticao: 'liga', zonasClassificacao: [],
  estagios: [], premiacoes: [], regrasRanking: [], ...over,
} as unknown as Liga);

const zona = (over: Partial<ZonaClassificacao> = {}): ZonaClassificacao => ({
  id: 'z', nome: 'Zona', posicaoInicio: 1, posicaoFim: 2, ligaDestinoId: 'dest',
  estagioDestinoId: null, mantemNaLiga: false, cor: '#fff', ...over,
} as ZonaClassificacao);

describe('zonaMoveTime — casos reais do DB padrão', () => {
  const casos: [string, Liga, Liga, boolean][] = [
    // [descrição, origem, destino, deveMover]
    ['Série C (d3) → Série D (d4, copa) = rebaixamento real',
      liga({ divisao: 3, tipoCompeticao: 'liga' }), liga({ divisao: 4, tipoCompeticao: 'copa' }), true],
    ['Série B (d2) → Série A (d1, liga) = acesso',
      liga({ divisao: 2 }), liga({ divisao: 1, tipoCompeticao: 'liga' }), true],
    ['Série D (d4, copa) → Série C (d3, liga) = acesso saindo de divisão em formato de copa',
      liga({ divisao: 4, tipoCompeticao: 'copa' }), liga({ divisao: 3, tipoCompeticao: 'liga' }), true],
    ['Eurocopa (d1) → Copa das Confederações (d1) = QUALIFICAÇÃO',
      liga({ divisao: 1, tipoCompeticao: 'copa' }), liga({ divisao: 1, tipoCompeticao: 'copa' }), false],
    ['Libertadores (d1) → Mundial de Clubes (d1) = qualificação',
      liga({ divisao: 1, tipoCompeticao: 'copa' }), liga({ divisao: 1, tipoCompeticao: 'copa' }), false],
    ['Paulista A2 (d2) → Troféu do Interior (d1, copa) = qualificação',
      liga({ divisao: 2, tipoCompeticao: 'liga' }), liga({ divisao: 1, tipoCompeticao: 'copa' }), false],
    ['Championship (d2) → England Super Cup (d1, copa) = qualificação',
      liga({ divisao: 2, tipoCompeticao: 'liga' }), liga({ divisao: 1, tipoCompeticao: 'copa' }), false],
    ['Copa do Brasil (d1) → Super Copa (d1, copa) = qualificação',
      liga({ divisao: 1, tipoCompeticao: 'copa' }), liga({ divisao: 1, tipoCompeticao: 'copa' }), false],
  ];

  for (const [desc, origem, destino, esperado] of casos) {
    it(`${esperado ? 'MOVE' : 'fica'}: ${desc}`, () => {
      // mantemNaLiga=false é o estado das 38 zonas afetadas no DB do usuário.
      expect(zonaMoveTime(origem, zona({ mantemNaLiga: false }), destino)).toBe(esperado);
    });
  }

  it('sem destino explícito, continua respeitando mantemNaLiga (heurística por nível)', () => {
    const o = liga({ divisao: 1 });
    expect(zonaMoveTime(o, zona({ ligaDestinoId: null, mantemNaLiga: false }), null)).toBe(true);
    expect(zonaMoveTime(o, zona({ ligaDestinoId: null, mantemNaLiga: true }), null)).toBe(false);
  });
});

describe('calcularMovimentacoes — ordena por posição real, não por soma de pontos', () => {
  const est = (id: string, ordem: number, over: Partial<Estagio>): Estagio => ({
    id, nome: id, ordem, formato: 'Grupos', vagas: 4, classificamProximo: 0, idaVolta: false,
    ehFinal: false, qtdGrupos: 1, classificamPorGrupo: 2, qtdRodadas: 0, ...over,
  } as Estagio);

  /**
   * Reproduz a Eurocopa 2031: grupos + mata-mata. A `alemanha` soma MAIS pontos no agregado
   * (goleia na fase de grupos) mas cai antes; a `italia` soma menos e chega à final.
   */
  const GRUPOS = 'g';
  const MM = 'mm';
  const origem = liga({
    id: 'euro', nome: 'Eurocopa', divisao: 3, tipoCompeticao: 'liga',
    timesIds: ['noruega', 'italia', 'alemanha', 'turquia'],
    estagios: [
      est(GRUPOS, 0, { vagas: 4, formato: 'Grupos', classificamPorGrupo: 2 }),
      est(MM, 1, { vagas: 2, formato: 'MataMata', ehFinal: true, classificamPorGrupo: 0 }),
    ],
    zonasClassificacao: [zona({ nome: 'Rebaixamento', posicaoInicio: 1, posicaoFim: 2, ligaDestinoId: 'dest' })],
  });
  // Destino em divisão INFERIOR → move (para o teste exercitar o caminho completo).
  const destino = liga({ id: 'dest', nome: 'Destino', divisao: 4, tipoCompeticao: 'copa' });

  const p = (id: string, estagioId: string, m: string, v: string, gm: number, gv: number): Partida => ({
    id, ligaId: 'euro', rodada: 1, data: '2031-06-01', mandanteId: m, visitanteId: v,
    golsMandante: gm, golsVisitante: gv, jogada: true, estagioId,
  } as Partida);

  const partidas: Partida[] = [
    // Grupos: Alemanha goleia todo mundo (9 pts, saldo enorme); Noruega e Itália avançam atrás dela.
    p('g1', GRUPOS, 'alemanha', 'turquia', 5, 0),
    p('g2', GRUPOS, 'alemanha', 'noruega', 4, 0),
    p('g3', GRUPOS, 'alemanha', 'italia', 4, 0),
    p('g4', GRUPOS, 'noruega', 'turquia', 1, 0),
    p('g5', GRUPOS, 'italia', 'turquia', 1, 0),
    p('g6', GRUPOS, 'noruega', 'italia', 0, 0),
    // Mata-mata: só Noruega e Itália (a Alemanha, apesar dos pontos, não passou).
    p('m1', MM, 'noruega', 'italia', 1, 0),
  ];

  it('a soma de pontos coroaria a Alemanha — a classificação real coroa Noruega e Itália', () => {
    const movs = calcularMovimentacoes([origem, destino], partidas, [] as Time[]);
    expect(movs.map((m) => m.timeId)).toEqual(['noruega', 'italia']);
    expect(movs.every((m) => m.destinoLigaId === 'dest')).toBe(true);
  });

  it('zona de qualificação (destino de mesma divisão) não gera movimentação nenhuma', () => {
    const destMesmaDiv = liga({ id: 'dest', nome: 'Confed', divisao: 3, tipoCompeticao: 'copa' });
    const movs = calcularMovimentacoes([origem, destMesmaDiv], partidas, [] as Time[]);
    expect(movs).toEqual([]);
  });
});
