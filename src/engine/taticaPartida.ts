import type { Time, Partida, TaticaSalva, Jogador, Liga } from '../types/domain';
import { TATICA_PADRAO } from '../types/domain';
import { FORMACAO_SLOTS } from './formacoes';
import { indisponibilidade } from './disciplina';
import { nomeFaseMataMata } from './matamata';

/**
 * Nome da FASE de uma partida — TEM que bater com o rótulo usado nas previsões
 * (`preverFasesFuturas`): mata-mata usa nomeFaseMataMata(nº de times da rodada);
 * Liga/Grupos usam o nome do estágio.
 */
export function faseNomeDaPartida(p: Partida, todasPartidas: Partida[], ligas: Map<string, Liga>): string | null {
  const liga = ligas.get(p.ligaId);
  if (!liga) return null;
  const estagio = (liga.estagios ?? []).find((e) => e.id === p.estagioId);
  if (!estagio) return null;
  if (estagio.formato !== 'MataMata') return estagio.nome;
  const daRodada = todasPartidas.filter(
    (x) => x.ligaId === p.ligaId && x.estagioId === p.estagioId && x.rodada === p.rodada && !x.bye,
  );
  return nomeFaseMataMata(daRodada.length * 2);
}

/**
 * MIGRA táticas pré-selecionadas em PREVISÕES para as partidas reais recém-geradas: para
 * cada partida NOVA do usuário, se há tática configurada para `${ligaId}|${faseNome}`,
 * grava em `taticasPorPartida[p.id]`. Retorna o mapa atualizado (ou o original, sem cópia,
 * quando nada muda).
 */
export function migrarTaticasDePrevisao(
  novasPartidas: Partida[],
  todasPartidas: Partida[],
  ligas: Map<string, Liga>,
  timeUsuarioId: string | null,
  taticasPorFase: Record<string, string>,
  taticasPorPartida: Record<string, string>,
): Record<string, string> {
  if (!timeUsuarioId || Object.keys(taticasPorFase).length === 0) return taticasPorPartida;
  let out = taticasPorPartida;
  for (const p of novasPartidas) {
    if (p.bye || p.jogada) continue;
    if (p.mandanteId !== timeUsuarioId && p.visitanteId !== timeUsuarioId) continue;
    if (out[p.id]) continue; // já tem tática explícita
    const fase = faseNomeDaPartida(p, todasPartidas, ligas);
    if (!fase) continue;
    const taticaId = taticasPorFase[`${p.ligaId}|${fase}`];
    if (!taticaId) continue;
    if (out === taticasPorPartida) out = { ...taticasPorPartida };
    out[p.id] = taticaId;
  }
  return out;
}

/**
 * PREPARO DO TIME DO USUÁRIO para uma partida (auto-simulada ou ao vivo):
 *  1. se há TÁTICA SALVA pré-selecionada para a partida (Agenda), aplica TUDO dela
 *     (tática + escalação + filas de preferência); senão usa a prancheta atual;
 *  2. resolve as FILAS DE PREFERÊNCIA por slot: o 1º elegível da fila joga; suspenso/
 *     lesionado/fora do clube → o próximo — é isso que blinda a simulação de temporada
 *     inteira com táticas pré-selecionadas.
 * Muta o time (clone). A elegibilidade residual (slots sem fila) continua garantida pelo
 * `ajustarEscalacaoElegivel` chamado na sequência do fluxo de partida.
 */
export function prepararTimeUsuarioParaPartida(
  time: Time,
  partida: Partida,
  taticasSalvas: TaticaSalva[],
  taticasPorPartida: Record<string, string>,
  dataAtual: string,
): void {
  const taticaId = taticasPorPartida[partida.id];
  const salva = taticaId ? taticasSalvas.find((t) => t.id === taticaId) : undefined;

  if (salva) {
    time.tatica = { ...(time.tatica ?? TATICA_PADRAO), ...structuredClone(salva.tatica) };
    time.ordemPosicao = structuredClone(salva.ordemPosicao ?? {});
    time.escalacaoCampo = {};
    const titulares = new Set(salva.titulares);
    const reservas = new Set(salva.reservas);
    time.jogadores = time.jogadores.map((j) => ({
      ...j,
      escalado: titulares.has(j.id) ? ('titular' as const) : reservas.has(j.id) ? ('reserva' as const) : ('cortado' as const),
    }));
  }

  aplicarFilasPreferencia(time, partida.ligaId, dataAtual);

  if (time.selecaoPaisId) {
    const escalacaoSelecao: Record<string, 'titular' | 'reserva' | 'cortado'> = {};
    time.jogadores.forEach((j) => {
      escalacaoSelecao[j.id] = j.escalado;
    });
    time.escalacaoSelecao = escalacaoSelecao;
  }
}

/**
 * Resolve as filas de preferência por slot: para cada slot COM fila, escala o primeiro
 * jogador ELEGÍVEL e disponível; slots sem fila mantêm os titulares atuais. Atualiza
 * `escalado` e `escalacaoCampo`. Sem nenhuma fila configurada, não mexe em nada.
 */
export function aplicarFilasPreferencia(time: Time, ligaId: string | null, dataAtual: string): void {
  const ordem = time.ordemPosicao ?? {};
  const formacao = time.tatica?.formacao ?? TATICA_PADRAO.formacao;
  const slots = FORMACAO_SLOTS[formacao] ?? FORMACAO_SLOTS['4-4-2'];
  const temFila = slots.some((s) => (ordem[s.id]?.length ?? 0) > 0);
  if (!temFila) return;

  const porId = new Map(time.jogadores.map((j) => [j.id, j]));
  const elegivel = (j: Jogador) => indisponibilidade(j, ligaId, dataAtual) === null;

  const escolhidos = new Map<string, string>(); // slotId → jogadorId
  const usados = new Set<string>();

  // 1ª passada: slots COM fila escolhem o primeiro elegível livre.
  for (const slot of slots) {
    const fila = ordem[slot.id];
    if (!fila?.length) continue;
    for (const jid of fila) {
      const j = porId.get(jid);
      if (!j || usados.has(jid) || !elegivel(j)) continue;
      escolhidos.set(slot.id, jid);
      usados.add(jid);
      break;
    }
  }

  // 2ª passada: slots SEM fila (ou cuja fila esgotou) mantêm os titulares atuais elegíveis.
  const titularesAtuais = time.jogadores.filter((j) => j.escalado === 'titular' && !usados.has(j.id) && elegivel(j));
  for (const slot of slots) {
    if (escolhidos.has(slot.id)) continue;
    // Prefere um titular atual da MESMA posição do slot; senão qualquer titular restante.
    const idx = titularesAtuais.findIndex((j) => j.posicao === slot.pos);
    const j = idx >= 0 ? titularesAtuais.splice(idx, 1)[0] : titularesAtuais.shift();
    if (j) {
      escolhidos.set(slot.id, j.id);
      usados.add(j.id);
    }
  }

  // 3ª passada: completa vagas restantes com os melhores elegíveis do elenco (garante GK).
  const faltantes = slots.filter((s) => !escolhidos.has(s.id));
  if (faltantes.length > 0) {
    const pool = time.jogadores
      .filter((j) => !usados.has(j.id) && elegivel(j))
      .sort((a, b) => b.habilidade - a.habilidade);
    for (const slot of faltantes) {
      let j: Jogador | undefined;
      const idxPos = pool.findIndex((x) => x.posicao === slot.pos);
      if (idxPos >= 0) {
        j = pool.splice(idxPos, 1)[0];
      } else {
        const idxLinha = pool.findIndex((x) => x.posicao !== 'GOL');
        j = idxLinha >= 0 ? pool.splice(idxLinha, 1)[0] : pool.shift();
      }
      if (!j) break;
      escolhidos.set(slot.id, j.id);
      usados.add(j.id);
    }
  }

  // Aplica: os escolhidos viram titulares (com o slot fixado no campo); ex-titulares vão ao banco.
  time.escalacaoCampo = Object.fromEntries(escolhidos);
  time.jogadores = time.jogadores.map((j) => {
    if (usados.has(j.id)) return j.escalado === 'titular' ? j : { ...j, escalado: 'titular' as const };
    if (j.escalado === 'titular') return { ...j, escalado: 'reserva' as const };
    return j;
  });
}
