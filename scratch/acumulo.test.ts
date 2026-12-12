/**
 * Regressão do padrão OPOSTO ao da Copa das Confederações: continentais ANUAIS alimentando um
 * mundial QUADRIENAL. Aqui acumular é o comportamento correto — cada edição anual da origem
 * ganha uma vaga, e o mundial de 2030 deve levar os 4 campeões de 2026..2029.
 *
 * O carimbo `edicaoAlvo` não pode quebrar isso: dentro do ciclo o alvo não muda, então o elenco
 * é preservado; só quando o ciclo vira é que ele é descartado.
 */
import { describe, it, expect } from 'vitest';
import { montarCompeticoes } from '../src/engine/scheduler';
import type { Liga, Partida, Time, Estagio } from '../src/types/domain';

const TEMP_INICIAL = 2026;
const MUNDIAL = 'mundial';
const MUNDIAL_G = 'mundial-g';
const CONT = 'continental';

const est = (id: string, ordem: number, over: Partial<Estagio>): Estagio => ({
  id, nome: id, ordem, formato: 'Grupos', vagas: 4, classificamProximo: 0,
  idaVolta: false, ehFinal: true, qtdGrupos: 1, classificamPorGrupo: 2, qtdRodadas: 0,
  ...over,
} as Estagio);

/** Campeões continentais, um por ano — cada edição manda o seu para o mundial de 2030. */
const CAMPEAO_DO_ANO: Record<number, string[]> = {
  2026: ['a', 'b', 'c', 'd'],
  2027: ['b', 'a', 'c', 'd'],
  2028: ['c', 'a', 'b', 'd'],
  2029: ['d', 'a', 'b', 'c'],
};

const times: Time[] = ['a', 'b', 'c', 'd', 'e', 'f'].map((id, i) => ({ id, nome: id, overall: 90 - i } as Time));

function montarLigas(): Liga[] {
  const base = {
    divisao: 1, nivel: 1, continentes: [], continente: null, paisId: null, estadoId: null,
    timesIds: [], tipoCompeticao: 'copa' as const, competicaoSelecoes: true,
    zonasClassificacao: [], premiacoes: [], regrasRanking: [],
  };
  const mundial = {
    ...base, id: MUNDIAL, nome: 'Copa do Mundo', tamanho: 'Mundial',
    periodicidadeAnos: 4, anoInicio: 2030,
    estagios: [est(MUNDIAL_G, 0, { vagas: 4 })],
  };
  const continental = {
    ...base, id: CONT, nome: 'Continental Anual', tamanho: 'Continental',
    periodicidadeAnos: 1, // ANUAL — roda todo ano
    estagios: [est(`${CONT}-g`, 0, { vagas: 4 })],
    zonasClassificacao: [{
      id: 'z1', nome: 'Vaga no Mundial', posicaoInicio: 1, posicaoFim: 1,
      ligaDestinoId: MUNDIAL, estagioDestinoId: MUNDIAL_G, mantemNaLiga: false, cor: '#fff',
    }],
  };
  return [mundial, continental] as unknown as Liga[];
}

function partidasDoAno(ano: number): Partida[] {
  const ordem = CAMPEAO_DO_ANO[ano];
  if (!ordem) return [];
  const out: Partida[] = [];
  for (let i = 0; i < ordem.length; i++) {
    for (let j = i + 1; j < ordem.length; j++) {
      out.push({
        id: `${ano}-${i}-${j}`, ligaId: CONT, rodada: 1, data: `${ano}-06-01`,
        mandanteId: ordem[i], visitanteId: ordem[j], golsMandante: 1, golsVisitante: 0,
        jogada: true, estagioId: `${CONT}-g`,
      } as Partida);
    }
  }
  return out;
}

function simularAte(ate: number): Liga {
  let ligas = montarLigas();
  for (let ano = TEMP_INICIAL; ano <= ate; ano++) {
    ligas = montarCompeticoes(ligas, partidasDoAno(ano - 1), [], ano, [], [], TEMP_INICIAL, times, []);
  }
  return ligas.find((l) => l.id === MUNDIAL)!;
}

describe('Mundial quadrienal alimentado por continental anual', () => {
  it('ACUMULA os 4 campeões continentais do ciclo (2026..2029) para a edição de 2030', () => {
    const mundial = simularAte(2030);
    expect(mundial.edicaoAlvo).toBe(2030);
    expect([...mundial.timesIds].sort()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('descarta o elenco quando o ciclo vira (2031 já mira 2034)', () => {
    const mundial = simularAte(2031);
    expect(mundial.edicaoAlvo).toBe(2034);
    // O campeão de 2030 é a única entrada nova do novo ciclo; os de 2026..2029 saíram.
    expect(mundial.timesIds.length).toBeLessThanOrEqual(1);
  });
});
