import type { Liga, Estagio } from '../types/domain';
import { periodicidadeDeLiga, edicoesDaOrigemPorCiclo } from '../types/domain';

export type DetalheOcupacao = {
  ocupado: number;
  vagas: number;
  manuais: number;
  doEstagioAnterior: number;
  deOutrasCompeticoes: number;
  porRanking: number;
  /** Periodicidade (anos) considerada — > 1 significa que as vagas por zona acumulam N edições. */
  periodicidade: number;
};

export function detalharOcupacao(
  liga: Liga,
  estagio: Estagio,
  todasLigas: Liga[],
): DetalheOcupacao {
  const ord = [...(liga.estagios ?? [])].sort((a, b) => a.ordem - b.ordem);
  const idx = ord.findIndex((e) => e.id === estagio.id);
  const ehCopa = liga.tipoCompeticao === 'copa';
  const stage1Id = ord[0]?.id;
  // Copa periódica (N > 1): as zonas continentais ACUMULAM 1 classificado por ano ao longo das N
  // temporadas até a competição acontecer → cada vaga por zona conta N vezes na ocupação.
  const periodicidade = periodicidadeDeLiga(liga);

  let manuais = 0;
  let doEstagioAnterior = 0;
  if (idx <= 0) {
    // 1º estágio: copas RESETAM os participantes a cada temporada (os times atuais não são
    // "manuais", são os classificados da temporada passada) → não contam como ocupação.
    manuais = ehCopa ? 0 : liga.timesIds.length;
  } else {
    doEstagioAnterior = ord[idx - 1].classificamProximo;
  }

  // Vagas vindas de zonas de OUTRAS competições que apontam para este estágio.
  // Só contam quando o destino é uma COPA (qualificação que ADICIONA times). Zona liga→liga é sempre
  // promoção/rebaixamento (MOVE no rollover, um time não joga em 2 ligas) — não soma vagas, senão a
  // divisão de baixo apareceria inflada (ex.: League Two 29/24).
  let deOutrasCompeticoes = 0;
  for (const outra of todasLigas) {
    if (outra.id === liga.id) continue;
    for (const z of (outra.zonasClassificacao ?? [])) {
      const destEst = z.estagioDestinoId ?? stage1Id;
      if (z.ligaDestinoId !== liga.id || destEst !== estagio.id) continue;
      if (!ehCopa) continue;
      // Multiplicador POR ORIGEM: uma eliminatória quadrienal roda 1× no ciclo do Mundial
      // quadrienal (manda 16), enquanto um continental ANUAL roda 4× (manda 4×16).
      deOutrasCompeticoes += Math.max(0, z.posicaoFim - z.posicaoInicio + 1) * edicoesDaOrigemPorCiclo(outra, liga);
    }
  }

  // Vagas vindas das regras de RANKING desta liga que apontam para este estágio.
  let porRanking = 0;
  let temAteLimite = false;
  for (const r of liga.regrasRanking ?? []) {
    const destEst = r.estagioDestinoId ?? stage1Id;
    if (destEst !== estagio.id) continue;
    if (r.ateLimite) temAteLimite = true; // preenche o restante até a capacidade
    else porRanking += Math.max(0, r.rankFim - r.rankInicio + 1);
  }

  // Regra "até o limite": completa exatamente as vagas que sobram para o estágio ficar cheio.
  if (temAteLimite) {
    const fixos = manuais + doEstagioAnterior + deOutrasCompeticoes + porRanking;
    porRanking += Math.max(0, estagio.vagas - fixos);
  }

  return {
    manuais,
    doEstagioAnterior,
    deOutrasCompeticoes,
    porRanking,
    ocupado: manuais + doEstagioAnterior + deOutrasCompeticoes + porRanking,
    vagas: estagio.vagas,
    periodicidade,
  };
}
