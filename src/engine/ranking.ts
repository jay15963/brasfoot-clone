import type {
  Liga,
  Partida,
  Time,
  Pais,
  PontuacaoRanking,
  PremiacaoPosicao,
} from '../types/domain';
import { periodicidadeDeLiga, janelaDaRegra, ligaAconteceNaTemporada, edicoesDaOrigemPorCiclo } from '../types/domain';
import { calcularTabela } from './simular';
import { classificacaoFinal } from './classificacaoFinal';

export type RankingLinha = {
  timeId: string;
  pontos: number;
  posicao: number;
  temPontos: boolean;
};

export type EscopoRanking =
  | { tipo: 'global' }
  | { tipo: 'pais'; valor: string }
  | { tipo: 'continente'; valor: string }
  | { tipo: 'estado'; valor: string };

// ───────────────────────── soma de pontos ─────────────────────────

/** Soma os pontos de ranking por time, considerando apenas as temporadas indicadas (vazio = todas). */
export function somarPontos(
  pontos: PontuacaoRanking[],
  temporadas: number[],
): Map<string, number> {
  const usar = temporadas.length > 0 ? new Set(temporadas) : null;
  const mapa = new Map<string, number>();
  for (const p of pontos) {
    if (usar && !usar.has(p.temporada)) continue;
    mapa.set(p.timeId, (mapa.get(p.timeId) ?? 0) + p.pontos);
  }
  return mapa;
}

/**
 * Ordena os candidatos por pontos (desc), com desempate por overall.
 * Fallback: se NINGUÉM tem pontos (início do save), ordena puramente por overall.
 */
export function ordenarPorRanking(
  candidatos: Time[],
  pontosPorTime: Map<string, number>,
): RankingLinha[] {
  const algumComPontos = candidatos.some((t) => (pontosPorTime.get(t.id) ?? 0) > 0);
  const ordenado = [...candidatos].sort((a, b) => {
    const pa = pontosPorTime.get(a.id) ?? 0;
    const pb = pontosPorTime.get(b.id) ?? 0;
    if (pb !== pa) return pb - pa;
    return (b.overall ?? 60) - (a.overall ?? 60);
  });
  return ordenado.map((t, i) => ({
    timeId: t.id,
    pontos: pontosPorTime.get(t.id) ?? 0,
    posicao: i + 1,
    temPontos: algumComPontos,
  }));
}

function continenteDoTime(t: Time, paises: Pais[]): string | null {
  if (!t.paisId) return null;
  return paises.find((p) => p.id === t.paisId)?.continente ?? null;
}

function aplicarEscopo(times: Time[], escopo: EscopoRanking, paises: Pais[]): Time[] {
  switch (escopo.tipo) {
    case 'pais':
      return times.filter((t) => t.paisId === escopo.valor);
    case 'estado':
      return times.filter((t) => t.estadoId === escopo.valor);
    case 'continente':
      return times.filter((t) => continenteDoTime(t, paises) === escopo.valor);
    default:
      return times;
  }
}

/** Ranking global exibido na tela (escopo + temporadas selecionadas). */
export function somarRanking(
  pontos: PontuacaoRanking[],
  temporadas: number[],
  escopo: EscopoRanking,
  times: Time[],
  paises: Pais[],
): RankingLinha[] {
  const candidatos = aplicarEscopo(times, escopo, paises);
  const pontosPorTime = somarPontos(pontos, temporadas);
  return ordenarPorRanking(candidatos, pontosPorTime);
}

/**
 * Ranking usado para classificar PARA uma competição.
 *  • Se `temporadasManuais` (anos específicos) vier preenchido, ELE tem prioridade.
 *  • Senão, usa a JANELA ROLANTE: as últimas `janela` temporadas concluídas
 *    (padrão 1 = só a temporada anterior). Ex.: janela 4 → [atual-1 … atual-4].
 * Se nenhuma dessas temporadas tiver dados (início do save), cai no fallback por overall.
 */
export function rankingParaClassificacao(
  pontos: PontuacaoRanking[],
  temporadaAtual: number,
  candidatos: Time[],
  temporadasManuais?: number[],
  janela: number = 1,
): RankingLinha[] {
  let temporadas: number[];
  if (temporadasManuais && temporadasManuais.length > 0) {
    temporadas = temporadasManuais;
  } else {
    const n = Math.max(1, Math.round(janela));
    temporadas = Array.from({ length: n }, (_, i) => temporadaAtual - 1 - i);
  }
  const pontosPorTime = somarPontos(pontos, temporadas);
  return ordenarPorRanking(candidatos, pontosPorTime);
}

// ───────────────────────── premiação por posição ─────────────────────────

export function nPosicoesCompeticao(liga: Liga): number {
  if (liga.timesIds.length > 0) return liga.timesIds.length;
  const est = [...(liga.estagios ?? [])].sort((a, b) => a.ordem - b.ordem)[0];
  return est?.vagas ?? 0;
}

function rotuloMataMata(pos: number): string {
  if (pos === 1) return 'Campeão';
  if (pos === 2) return 'Vice-campeão';
  // Menor potência de 2 >= pos define a fase em que o time foi eliminado.
  let m = 2;
  while (m < pos) m *= 2;
  switch (m) {
    case 4:
      return 'Semifinalista';
    case 8:
      return 'Quartas de final';
    case 16:
      return 'Oitavas de final';
    default:
      return `${m / 2} avos de final`;
  }
}

/** Rótulos "inteligentes" por posição, coerentes com o formato do estágio final. */
export function gerarRotulosPosicao(liga: Liga): { posicao: number; rotulo: string }[] {
  const n = nPosicoesCompeticao(liga);
  const estagios = [...(liga.estagios ?? [])].sort((a, b) => a.ordem - b.ordem);
  const finalStage = estagios[estagios.length - 1];
  const ehMataMata = finalStage?.formato === 'MataMata';

  return Array.from({ length: n }, (_, i) => {
    const posicao = i + 1;
    return {
      posicao,
      rotulo: ehMataMata ? rotuloMataMata(posicao) : `${posicao}º Lugar`,
    };
  });
}

/**
 * Gera uma curva de premiação decrescente coerente a partir do 1º lugar.
 * O 1º lugar mantém os valores base; as demais posições caem gradualmente.
 */
export function gerarCurvaPremiacao(
  base: { dinheiro: number; pontosRanking: number },
  liga: Liga,
): PremiacaoPosicao[] {
  const rotulos = gerarRotulosPosicao(liga);
  const n = rotulos.length;
  if (n === 0) return [];

  return rotulos.map(({ posicao, rotulo }) => {
    if (posicao === 1) {
      return { posicao, rotulo, dinheiro: base.dinheiro, pontosRanking: base.pontosRanking };
    }
    const fator = Math.pow((n - posicao + 1) / n, 1.6);
    const dinheiro = Math.round((base.dinheiro * fator) / 10000) * 10000;
    const pontosRanking = Math.round(base.pontosRanking * fator);
    return { posicao, rotulo, dinheiro, pontosRanking };
  });
}

/** Crédito de dinheiro + pontos de ranking a partir da classificação final da competição. */
export function creditarPremiacoes(
  liga: Liga,
  classFinal: { timeId: string; posicao: number }[],
): { dinheiro: Map<string, number>; pontos: Map<string, number> } {
  const dinheiro = new Map<string, number>();
  const pontos = new Map<string, number>();
  const porPosicao = new Map((liga.premiacoes ?? []).map((pr) => [pr.posicao, pr]));

  for (const linha of classFinal) {
    const pr = porPosicao.get(linha.posicao);
    if (!pr) continue;
    if (pr.dinheiro) dinheiro.set(linha.timeId, (dinheiro.get(linha.timeId) ?? 0) + pr.dinheiro);
    if (pr.pontosRanking)
      pontos.set(linha.timeId, (pontos.get(linha.timeId) ?? 0) + pr.pontosRanking);
  }
  return { dinheiro, pontos };
}

// ───────────────────────── previsão de classificação ─────────────────────────

/** Aplica os filtros de uma regra de ranking sobre o conjunto de times candidatos. */
export function filtrarCandidatosRegra(
  times: Time[],
  ligas: Liga[],
  paises: Pais[],
  regra: {
    incluirCompeticoes: string[];
    excluirCompeticoes: string[];
    paises: string[];
    continentes: string[];
    estados: string[];
  },
): Time[] {
  let arr = [...times];

  if (regra.incluirCompeticoes.length > 0) {
    const ids = new Set<string>();
    regra.incluirCompeticoes.forEach((lid) =>
      ligas.find((l) => l.id === lid)?.timesIds.forEach((tid) => ids.add(tid)),
    );
    arr = arr.filter((t) => ids.has(t.id));
  }
  if (regra.excluirCompeticoes.length > 0) {
    const ids = new Set<string>();
    regra.excluirCompeticoes.forEach((lid) =>
      ligas.find((l) => l.id === lid)?.timesIds.forEach((tid) => ids.add(tid)),
    );
    arr = arr.filter((t) => !ids.has(t.id));
  }
  if (regra.paises.length > 0) arr = arr.filter((t) => t.paisId && regra.paises.includes(t.paisId));
  if (regra.estados.length > 0)
    arr = arr.filter((t) => t.estadoId && regra.estados.includes(t.estadoId));
  if (regra.continentes.length > 0)
    arr = arr.filter((t) => {
      const c = continenteDoTime(t, paises);
      return c && regra.continentes.includes(c);
    });

  return arr;
}

export type DestaqueClassificacao = { cor: string; rotulo: string };

/**
 * Previsão (ao vivo) de quem se classificará para `ligaAlvo` na PRÓXIMA edição — espelha o que
 * o motor fará no rollover (`montarCompeticoes` para `temporadaAtual + 1`).
 *
 * Cobre:
 *  (1) zonas de classificação de outras ligas que apontam para esta competição
 *      (projeta a posição a partir da tabela ATUAL da temporada em andamento). Para uma copa
 *      PERIÓDICA (N > 1), cada zona acumula 1 classificado por ano ao longo das N temporadas;
 *  (2) regras de ranking da própria competição, usando a MESMA base do motor: os anos absolutos
 *      da regra (`temporadasRanking`) ou a janela rolante "últimas N temporadas" (`janelaTemporadas`).
 *      O modo "até o limite" desconta as vagas já ocupadas por zonas (× periodicidade) e por
 *      regras fixas, para não super-destacar.
 *
 * Retorna um mapa timeId → { cor, rótulo } com a COR de cada zona/regra; quando um
 * time cabe em mais de uma vaga, prevalece a 1ª.
 */
export function preverClassificacao(
  ligaAlvo: Liga,
  pontos: PontuacaoRanking[],
  temporadaAtual: number,
  ligas: Liga[],
  partidas: Partida[],
  times: Time[],
  paises: Pais[],
  temporadaInicial: number = temporadaAtual,
): Map<string, DestaqueClassificacao> {
  const classificados = new Map<string, DestaqueClassificacao>();
  const marcar = (timeId: string, cor: string, rotulo: string) => {
    if (!classificados.has(timeId)) classificados.set(timeId, { cor, rotulo });
  };

  const estagiosOrd = [...(ligaAlvo.estagios ?? [])].sort((a, b) => a.ordem - b.ordem);
  const stage1Id = estagiosOrd[0]?.id ?? null;
  // Copa periódica: as zonas continentais acumulam 1 classificado por ano até a edição acontecer.
  // Multiplicador de acumulação: quantas EDIÇÕES da origem cabem num ciclo do destino.
  const multDe = (origem: Liga) => edicoesDaOrigemPorCiclo(origem, ligaAlvo);
  const acumulaPorCiclo = ligaAlvo.tipoCompeticao === 'copa' && periodicidadeDeLiga(ligaAlvo) > 1;
  const multZona = acumulaPorCiclo ? periodicidadeDeLiga(ligaAlvo) : 1;
  // Base do ranking = a do próximo rollover (temporada + 1), como o motor faz.
  const anoRankingBase = temporadaAtual + 1;

  // (0) Copa PERIÓDICA em ACUMULAÇÃO: durante os anos que antecedem a edição, o roster
  // (ligaAlvo.timesIds) contém os CAMPEÕES já classificados que se acumulam para a próxima edição
  // — marca-os como "✓ Classificado" para aparecerem no destaque (ex.: os 4 campeões do ciclo).
  //
  // MAS no ANO EM QUE A EDIÇÃO ACONTECE, o roster salta para o time COMPLETO da edição atual
  // (campeões + ranking + completagem) e, como a copa RESETA depois, esses times NÃO estão
  // garantidos na próxima edição — então NÃO os marca (diferente de uma liga, que mantém seus times).
  const emAcumulacao = multZona > 1 && !ligaAconteceNaTemporada(ligaAlvo, temporadaAtual, temporadaInicial);
  if (emAcumulacao) {
    for (const tid of ligaAlvo.timesIds ?? []) marcar(tid, '#16a34a', '✓ Classificado');
  }

  // (1) Zonas de outras competições → esta.
  for (const liga of ligas) {
    for (const zona of liga.zonasClassificacao ?? []) {
      if (zona.ligaDestinoId !== ligaAlvo.id) continue;
      if (ligaAlvo.tipoCompeticao !== 'copa') continue; // zona liga→liga é promoção/rebaixamento, não vaga
      const partidasLiga = partidas.filter((p) => p.ligaId === liga.id);
      const standings = calcularTabela(liga.timesIds, partidasLiga);
      const ini = Math.max(1, zona.posicaoInicio) - 1;
      const fim = zona.posicaoFim;
      const rotulo = multZona > 1 ? `${zona.nome || 'Zona'} (acumula)` : (zona.nome || 'Zona');
      standings.slice(ini, fim).forEach((s) => marcar(s.timeId, zona.cor, rotulo));
    }
  }

  const capacidadeEstagio = (estId: string | null): number => {
    const alvo = estId ? estagiosOrd.find((e) => e.id === estId) : estagiosOrd[0];
    if (alvo?.vagasDinamicas) return (alvo.limiteVagas ?? 0) > 0 ? alvo.limiteVagas! : Infinity;
    return alvo?.vagas ?? 0;
  };
  // Vagas de um estágio já reservadas por zonas (× periodicidade) e por regras de ranking fixas.
  const reservadoNoEstagio = (estId: string | null): number => {
    const target = estId ?? stage1Id;
    let usado = 0;
    for (const liga of ligas) {
      for (const zona of liga.zonasClassificacao ?? []) {
        if (zona.ligaDestinoId !== ligaAlvo.id) continue;
        if ((zona.estagioDestinoId ?? stage1Id) !== target) continue;
        if (ligaAlvo.tipoCompeticao !== 'copa') continue;
        usado += Math.max(0, zona.posicaoFim - zona.posicaoInicio + 1) * multDe(liga);
      }
    }
    for (const r of ligaAlvo.regrasRanking ?? []) {
      if (r.ateLimite || (r.estagioDestinoId ?? stage1Id) !== target) continue;
      usado += Math.max(0, r.rankFim - r.rankInicio + 1);
    }
    return usado;
  };

  // (2) Regras de ranking desta competição — mesma base que o motor usa no rollover.
  for (const regra of ligaAlvo.regrasRanking ?? []) {
    const candidatos = filtrarCandidatosRegra(times, ligas, paises, regra);
    const ranking = rankingParaClassificacao(pontos, anoRankingBase, candidatos, regra.temporadasRanking, janelaDaRegra(regra));
    const ini = Math.max(1, regra.rankInicio) - 1;
    // "Até o limite" preenche o que falta da capacidade (descontando zonas + regras fixas); senão a faixa.
    const cap = capacidadeEstagio(regra.estagioDestinoId);
    const restante = cap === Infinity ? ranking.length : Math.max(0, cap - reservadoNoEstagio(regra.estagioDestinoId));
    const rotulo = regra.ateLimite ? `Ranking #${regra.rankInicio}→` : `Ranking #${regra.rankInicio}–#${regra.rankFim}`;
    // Quantos NOVOS times esta regra classifica.
    const quantos = regra.ateLimite ? restante : Math.max(0, regra.rankFim - regra.rankInicio + 1);
    // PULA-E-AVANÇA (igual ao motor): times já classificados (zona, roster acumulado ou regra
    // anterior) são pulados e a vaga passa para o PRÓXIMO do ranking — ex.: se as posições #1–#9
    // têm 2 campeões já classificados, o destaque estende até #11.
    let marcados = 0;
    for (let i = ini; i < ranking.length && marcados < quantos; i++) {
      const id = ranking[i].timeId;
      if (classificados.has(id)) continue; // já classificado → pula e avança
      marcar(id, regra.cor || '#4a9eff', rotulo);
      marcados++;
    }
  }

  return classificados;
}

// Reexport p/ conveniência de quem credita premiações pós-competição.
export { classificacaoFinal };
