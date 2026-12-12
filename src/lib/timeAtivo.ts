import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useDatabaseStore } from '../store/database';
import { useGameStore } from '../store/game';
import type { Jogador, Time } from '../types/domain';

/**
 * TIME ATIVO — o time que o usuário comanda, seja CLUBE ou SELEÇÃO.
 *
 * Uma seleção é um time como qualquer outro: tem elenco, tática, prancheta, escalação. A
 * diferença é que ela não POSSUI jogadores — empresta dos clubes. Este resolvedor entrega
 * às telas um `Time` pronto para uso, com os convocados já materializados, de modo que
 * Elenco/Prancheta/Agenda funcionem sem saber que é uma seleção.
 *
 * ⚠️ POR QUE CÓPIAS RASAS (e não referências) AQUI:
 * `Jogador.escalado` mora DENTRO do objeto do jogador, e esse objeto é o MESMO do clube.
 * Se a tela escalasse direto, escalar na seleção mudaria a escalação do clube do jogador —
 * corrompendo os times da IA em silêncio. Então a UI recebe cópias rasas com o `escalado`
 * vindo de `selecao.escalacaoSelecao` (escalação própria da seleção).
 *
 * O MOTOR usa outro caminho (`engine/selecao.ts` → `aplicarElencoSelecao`), esse sim por
 * REFERÊNCIA real, para energia/lesão/gols fluírem de volta ao clube depois da partida.
 * São dois usos deliberadamente diferentes: a UI só lê e despacha actions; o motor muta.
 */
export type TimeAtivo = {
  /** O time comandado, pronto para as telas (seleção já vem com elenco materializado). */
  time: Time | undefined;
  /** É uma seleção nacional? Telas de contexto de clube (finanças, base) se escondem. */
  ehSelecao: boolean;
};

/** Índice id → jogador de todo o mundo (clubes + agentes livres), memoizado pelo banco. */
export function useIndiceJogadores(): Map<string, Jogador> {
  const { times, agentesLivres } = useDatabaseStore(
    useShallow((s) => ({ times: s.times, agentesLivres: s.agentesLivres })),
  );
  return useMemo(() => {
    const m = new Map<string, Jogador>();
    for (const t of times) for (const j of t.jogadores) m.set(j.id, j);
    for (const j of agentesLivres) m.set(j.id, j);
    return m;
  }, [times, agentesLivres]);
}

/**
 * Materializa o elenco de uma seleção para a UI: convocados → cópias rasas com a escalação
 * PRÓPRIA da seleção aplicada. Convocado que sumiu do mundo é filtrado.
 */
export function materializarElencoSelecaoUI(selecao: Time, indice: Map<string, Jogador>): Jogador[] {
  const escalacao = selecao.escalacaoSelecao ?? {};
  return (selecao.convocados ?? [])
    .map((id) => indice.get(id))
    .filter((j): j is Jogador => j != null)
    .map((j) => ({ ...j, escalado: escalacao[j.id] ?? 'cortado' }));
}

/**
 * Hook das telas: devolve o time comandado (clube ou seleção materializada) e se é seleção.
 * Use no lugar de `times.find((t) => t.id === timeUsuarioId)`.
 */
export function useTimeAtivo(): TimeAtivo {
  const timeUsuarioId = useGameStore((s) => s.timeUsuarioId);
  const { times, selecoes } = useDatabaseStore(
    useShallow((s) => ({ times: s.times, selecoes: s.selecoes })),
  );
  const indice = useIndiceJogadores();

  return useMemo(() => {
    if (!timeUsuarioId) return { time: undefined, ehSelecao: false };
    const clube = times.find((t) => t.id === timeUsuarioId);
    if (clube) return { time: clube, ehSelecao: false };
    const selecao = selecoes.find((s) => s.id === timeUsuarioId);
    if (!selecao) return { time: undefined, ehSelecao: false };
    return {
      time: { ...selecao, jogadores: materializarElencoSelecaoUI(selecao, indice) },
      ehSelecao: true,
    };
  }, [timeUsuarioId, times, selecoes, indice]);
}

/** O id comandado é de uma seleção? (versão leve, sem materializar o elenco). */
export function useComandaSelecao(): boolean {
  const timeUsuarioId = useGameStore((s) => s.timeUsuarioId);
  return useDatabaseStore((s) => s.selecoes.some((sel) => sel.id === timeUsuarioId));
}
