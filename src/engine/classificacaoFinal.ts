import type { Liga, Partida, Time } from '../types/domain';
import { calcularTabela } from './simular';
import { classificarMataMata, criarBonusParedao } from './matamata';
import { forcaElenco } from './economia';

export type ClassificacaoLinha = { timeId: string; posicao: number };

/**
 * Ordena TODOS os times de uma competição (1..N) considerando a estrutura de estágios.
 *
 * Regra: quanto mais fundo um time chega (estágio de maior ordem), melhor sua posição.
 * Dentro do mesmo estágio de eliminação, ordena pela classificação do estágio
 * (pontos/saldo via calcularTabela — em mata-mata o vencedor do confronto fica à frente).
 */
export function classificacaoFinal(
  liga: Liga,
  partidas: Partida[],
  times: Time[],
): ClassificacaoLinha[] {
  let partidasLiga = partidas.filter((p) => p.ligaId === liga.id && p.jogada);
  
  // ROBUSTEZ: Isolar as partidas da ÚLTIMA edição jogada, senão o sistema mistura
  // o histórico de múltiplos anos (ex: times sendo coroados campeões 2x, soma irreal de pontos).
  if (partidasLiga.length > 0) {
    const extractAno = (p: Partida) => p.data ? parseInt(p.data.split('-')[0]) : 0;
    const ultimoAno = Math.max(...partidasLiga.map(extractAno));
    partidasLiga = partidasLiga.filter(p => extractAno(p) === ultimoAno);
  }

  const estagios = [...(liga.estagios ?? [])].sort((a, b) => a.ordem - b.ordem);

  // Sem estágios configurados → tabela única da liga.
  if (estagios.length === 0) {
    const standings = calcularTabela(liga.timesIds, partidasLiga);
    return standings.map((s, i) => ({ timeId: s.timeId, posicao: i + 1 }));
  }

  // Estágio mais profundo em que cada time aparece.
  const deepestIdx = new Map<string, number>();
  const teamsInStage = new Map<string, Set<string>>();
  estagios.forEach((est, idx) => {
    const set = new Set<string>();
    partidasLiga
      .filter((p) => p.estagioId === est.id)
      .forEach((p) => {
        set.add(p.mandanteId);
        set.add(p.visitanteId);
        deepestIdx.set(p.mandanteId, Math.max(deepestIdx.get(p.mandanteId) ?? -1, idx));
        deepestIdx.set(p.visitanteId, Math.max(deepestIdx.get(p.visitanteId) ?? -1, idx));
      });
    teamsInStage.set(est.id, set);
  });

  const resultado: string[] = [];

  // Dos estágios mais profundos para os mais rasos.
  for (let idx = estagios.length - 1; idx >= 0; idx--) {
    const est = estagios[idx];
    const grupo = (Array.from(teamsInStage.get(est.id) ?? []) as string[]).filter(
      (tid) => (deepestIdx.get(tid) ?? -1) === idx,
    );
    if (grupo.length === 0) continue;

    const stageMatches = partidasLiga.filter((p) => p.estagioId === est.id);
    const teamsAll = Array.from(teamsInStage.get(est.id) ?? []);

    let ordemNoStage: Map<string, number>;
    if (est.formato === 'MataMata') {
      const overallOf = (id: string) => {
        const t = times.find((x) => x.id === id);
        return t ? forcaElenco(t) : 60;
      };
      const ord = classificarMataMata(stageMatches, teamsAll, overallOf, criarBonusParedao(times));
      ordemNoStage = new Map(ord.map((id, i) => [id, i]));
    } else {
      const standingFull = calcularTabela(teamsAll, stageMatches);
      ordemNoStage = new Map(standingFull.map((s, i) => [s.timeId, i]));
    }

    grupo.sort((a, b) => {
      const oa = ordemNoStage.get(a) ?? 999;
      const ob = ordemNoStage.get(b) ?? 999;
      if (oa !== ob) return oa - ob;
      const getStrength = (id: string) => {
        const t = times.find((x) => x.id === id);
        return t ? forcaElenco(t) : 60;
      };
      const ta = getStrength(a);
      const tb = getStrength(b);
      return tb - ta;
    });

    resultado.push(...grupo);
  }

  // ROBUSTEZ: se NENHUM time foi posicionado via estágios (ex.: partidas sem `estagioId` casando
  // com os estágios configurados), cai para a TABELA simples dos participantes — nunca ordena a
  // competição inteira por overall, o que classificaria o campeão errado (o de maior overall).
  if (resultado.length === 0 && partidasLiga.length > 0) {
    const participantes = [...new Set(partidasLiga.flatMap((p) => [p.mandanteId, p.visitanteId]))];
    const standings = calcularTabela(participantes, partidasLiga);
    return standings.map((s, i) => ({ timeId: s.timeId, posicao: i + 1 }));
  }

  // Times que nunca jogaram (sobrando na liga) → ao final, por overall.
  const jaIncluidos = new Set(resultado);
  const restantes = liga.timesIds
    .filter((tid) => !jaIncluidos.has(tid))
    .sort((a, b) => {
      const ta = times.find((t) => t.id === a)?.overall ?? 60;
      const tb = times.find((t) => t.id === b)?.overall ?? 60;
      return tb - ta;
    });
  resultado.push(...restantes);

  return resultado.map((timeId, i) => ({ timeId, posicao: i + 1 }));
}
