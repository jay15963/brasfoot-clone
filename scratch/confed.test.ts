/**
 * Reproduz o bug da Copa das Confederações usando a configuração REAL do DB do usuário:
 * 6 zonas continentais somando 8 vagas, todas quadrienais (2027/2031), alimentando uma
 * Confederações quadrienal (2028/2032).
 *
 * Antes da correção o elenco acumulava entre ciclos e a edição de 2032 saía com 10 seleções
 * (os classificados de 2027 UNIDOS aos de 2031), com os legítimos cortados no sorteio.
 */
import { describe, it, expect } from 'vitest';
import { montarCompeticoes } from '../src/engine/scheduler';
import type { Liga, Partida, Time, Estagio } from '../src/types/domain';

const TEMP_INICIAL = 2026;

const est = (id: string, ordem: number, over: Partial<Estagio>): Estagio => ({
  id, nome: id, ordem, formato: 'Grupos', vagas: 8, classificamProximo: 0,
  idaVolta: false, ehFinal: false, qtdGrupos: 2, classificamPorGrupo: 2, qtdRodadas: 0,
  ...over,
} as Estagio);

const ligaBase = (id: string, nome: string): Liga => ({
  id, nome, divisao: 1, nivel: 1, tamanho: 'Continental', continentes: [], continente: null,
  paisId: null, estadoId: null, timesIds: [], tipoCompeticao: 'copa', periodicidadeAnos: 4,
  anoInicio: 2027, competicaoSelecoes: true, zonasClassificacao: [], estagios: [],
  premiacoes: [], regrasRanking: [],
} as unknown as Liga);

const CONFED_ID = 'confed';
const GRUPOS_ID = 'confed-grupos';

/** As 6 confederações do DB real: Euro e Copa América com 2 vagas, as outras 4 com 1. */
const FONTES = [
  { id: 'euro', nome: 'Eurocopa', vagas: 2, times: ['fra', 'eng', 'fin', 'por'] },
  { id: 'sula', nome: 'Copa América', vagas: 2, times: ['arg', 'col', 'bra', 'uru'] },
  { id: 'ouro', nome: 'Copa Ouro', vagas: 1, times: ['can', 'mex'] },
  { id: 'afri', nome: 'Copa das Nações', vagas: 1, times: ['mar', 'sen'] },
  { id: 'asia', nome: 'Copa da Ásia', vagas: 1, times: ['kor', 'jpn'] },
  { id: 'ocea', nome: 'Copa da Oceania', vagas: 1, times: ['nzl', 'fij'] },
];

function montarLigas(): Liga[] {
  const confed: Liga = {
    ...ligaBase(CONFED_ID, 'Copa das Confederações'),
    tamanho: 'Intercontinental',
    anoInicio: 2028,
    estagios: [
      est(GRUPOS_ID, 0, { vagas: 8, qtdGrupos: 2, classificamPorGrupo: 2 }),
      est('confed-mm', 1, { formato: 'MataMata', vagas: 4, ehFinal: true, qtdGrupos: 1, classificamPorGrupo: 0 }),
    ],
  };
  const fontes = FONTES.map((f) => ({
    ...ligaBase(f.id, f.nome),
    estagios: [est(`${f.id}-g`, 0, { vagas: f.times.length })],
    zonasClassificacao: [{
      id: `z-${f.id}`, nome: 'Copa das Confederações', posicaoInicio: 1, posicaoFim: f.vagas,
      ligaDestinoId: CONFED_ID, estagioDestinoId: GRUPOS_ID, mantemNaLiga: false, cor: '#fae505',
    }],
  })) as Liga[];
  return [confed, ...fontes];
}

const TODOS = [...new Set(FONTES.flatMap((f) => f.times))];
const times: Time[] = TODOS.map((id, i) => ({ id, nome: id, overall: 90 - i } as Time));

/**
 * Fabrica as partidas de uma edição continental já disputada, com o campeão e o vice
 * definidos pelo chamador (é a ordem que a zona vai ler).
 */
function partidasDaEdicao(ano: number, resultados: Record<string, string[]>): Partida[] {
  const out: Partida[] = [];
  for (const [ligaId, ordem] of Object.entries(resultados)) {
    // Round-robin onde quem está antes na `ordem` vence quem está depois → a tabela final
    // reproduz exatamente a classificação desejada.
    for (let i = 0; i < ordem.length; i++) {
      for (let j = i + 1; j < ordem.length; j++) {
        out.push({
          id: `${ligaId}-${ano}-${i}-${j}`, ligaId, rodada: 1, data: `${ano}-06-01`,
          mandanteId: ordem[i], visitanteId: ordem[j], golsMandante: 1, golsVisitante: 0,
          jogada: true, estagioId: `${ligaId}-g`,
        } as Partida);
      }
    }
  }
  return out;
}

const EDICAO_2027 = {
  euro: ['fra', 'fin', 'eng', 'por'],   // França campeã, FINLÂNDIA vice
  sula: ['arg', 'bra', 'col', 'uru'],   // Argentina campeã, BRASIL vice
  ouro: ['can', 'mex'], afri: ['mar', 'sen'], asia: ['kor', 'jpn'], ocea: ['nzl', 'fij'],
};
const EDICAO_2031 = {
  euro: ['fra', 'eng', 'fin', 'por'],   // França campeã, INGLATERRA vice
  sula: ['arg', 'col', 'bra', 'uru'],   // Argentina campeã, COLÔMBIA vice
  ouro: ['can', 'mex'], afri: ['mar', 'sen'], asia: ['kor', 'jpn'], ocea: ['nzl', 'fij'],
};

/** Roda as viradas de temporada de 2026 até `ate`, devolvendo a Confederações resultante. */
function simularAte(ate: number): Liga {
  let ligas = montarLigas();
  for (let ano = TEMP_INICIAL; ano <= ate; ano++) {
    // `partidas` = o que foi jogado na temporada que ENCERRA (o motor recebe só isso; o array
    // é substituído a cada virada, exatamente como `avancarTemporada` faz).
    const anterior = ano - 1;
    let partidas: Partida[] = [];
    if (anterior === 2027) partidas = partidasDaEdicao(2027, EDICAO_2027);
    if (anterior === 2031) partidas = partidasDaEdicao(2031, EDICAO_2031);
    ligas = montarCompeticoes(ligas, partidas, [], ano, [], [], TEMP_INICIAL, times, []);
  }
  return ligas.find((l) => l.id === CONFED_ID)!;
}

describe('Copa das Confederações — acumulação entre ciclos', () => {
  it('a edição de 2028 leva exatamente os 8 classificados de 2027', () => {
    const confed = simularAte(2028);
    expect([...confed.timesIds].sort()).toEqual(
      ['fra', 'fin', 'arg', 'bra', 'can', 'mar', 'kor', 'nzl'].sort(),
    );
  });

  it('a edição de 2032 leva só os classificados de 2031 — sem resíduo de 2027', () => {
    const confed = simularAte(2032);
    expect(confed.timesIds).toHaveLength(8);
    // Os vices de 2031 ENTRAM...
    expect(confed.timesIds).toContain('eng');
    expect(confed.timesIds).toContain('col');
    // ...e os vices de 2027 (o bug: Brasil e Finlândia de penetra) NÃO.
    expect(confed.timesIds).not.toContain('bra');
    expect(confed.timesIds).not.toContain('fin');
  });

  it('nunca ultrapassa as vagas do estágio de entrada', () => {
    for (let ano = 2027; ano <= 2036; ano++) {
      const confed = simularAte(ano);
      const grupos = confed.entradaEstagios?.find((e) => e.estagioId === GRUPOS_ID);
      expect(grupos?.timesIds.length ?? 0).toBeLessThanOrEqual(8);
    }
  });

  it('save já corrompido (10 seleções, sem carimbo) se limpa na virada seguinte', () => {
    const ligas = montarLigas();
    const confed = ligas.find((l) => l.id === CONFED_ID)!;
    // Estado exato do save do usuário: 10 seleções acumuladas e nenhum `edicaoAlvo`.
    confed.timesIds = ['fra', 'arg', 'bra', 'eng', 'mar', 'kor', 'col', 'can', 'fin', 'nzl'];
    confed.entradaEstagios = [{ estagioId: GRUPOS_ID, timesIds: [...confed.timesIds] }];

    // Virada para 2032 com os resultados de 2031 em mãos, como acontece de verdade.
    const saida = montarCompeticoes(
      ligas, partidasDaEdicao(2031, EDICAO_2031), [], 2032, [], [], TEMP_INICIAL, times, [],
    );
    const limpa = saida.find((l) => l.id === CONFED_ID)!;
    expect(limpa.edicaoAlvo).toBe(2032);
    expect(limpa.timesIds).toHaveLength(8);
    expect([...limpa.timesIds].sort()).toEqual(
      ['fra', 'eng', 'arg', 'col', 'can', 'mar', 'kor', 'nzl'].sort(),
    );
  });
});
