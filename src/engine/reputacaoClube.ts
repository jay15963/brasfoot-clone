import type { Time, Liga, Partida, HistoricoTemporada } from '../types/domain';
import { calcularTabela } from './simular';
import { melhorDivisao } from './economia';

/**
 * REPUTAÇÃO DE CLUBES (0–100): mede tradição e prestígio ao longo das DÉCADAS.
 *
 * Diferente da reputação do MANAGER (que é pessoal), esta pertence ao CLUBE e evolui
 * MUITO lentamente — é o que impede times pequenos de dominarem a elite em 10 temporadas.
 *
 * Forças que SOBEM a reputação (lentas):
 *  • Permanecer numa divisão de elite (+0.5–1.5/ano por consolidação)
 *  • Títulos nacionais/continentais/mundiais (+1–4 pontos, com retornos decrescentes)
 *  • Acesso a uma divisão superior (+0.5)
 *
 * Forças que DESCEM a reputação (moderadas):
 *  • Rebaixamento (-2–4 pontos)
 *  • Ficar em divisão baixa: erosão lenta (-0.3–0.8/ano)
 *
 * O sistema é projetado para que um clube PEQUENO (reputação ~45) leve ~50–80 temporadas
 * de bons resultados consistentes para alcançar o patamar de elite (reputação ~85+).
 */

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Reputação efetiva de um time (fallback = overall). */
export function reputacaoDe(t: Time): number {
  return t.reputacao ?? t.overall ?? 50;
}

/** Inicializa a reputação de todos os clubes com base no overall (início de save). */
export function seedReputacaoClubes(times: Time[]): void {
  for (const t of times) {
    if (t.reputacao == null) {
      t.reputacao = t.overall ?? 50;
    }
  }
}

/**
 * ATUALIZAÇÃO ANUAL da reputação de cada clube (chamada no rollover de temporada).
 * Avalia a temporada encerrada e aplica deltas MUITO pequenos.
 * O time do usuário também é atualizado (reputação do CLUBE, não do manager).
 */
export function atualizarReputacaoClubes(
  times: Time[],
  ligas: Liga[],
  partidas: Partida[],
  historico: HistoricoTemporada[],
  temporada: number,
): void {

  for (const t of times) {
    const rep = reputacaoDe(t);
    let delta = 0;

    // ── 1) CONSOLIDAÇÃO POR DIVISÃO: ficar na elite sobe lentamente; ficar em divisão
    //       baixa erode. A velocidade é ASSIMPTÓTICA — perto do topo, quase para.
    const divisao = melhorDivisao(t.id, ligas);
    if (divisao === 1) {
      // Elite: sobe devagar, com retornos decrescentes (rep alta → quase não sobe)
      delta += Math.max(0.1, 1.5 * Math.max(0.05, 1 - rep / 100));
    } else if (divisao === 2) {
      // Segunda divisão: leve consolidação se a rep é baixa, leve erosão se é alta
      delta += rep < 65 ? 0.4 : rep > 75 ? -0.3 : 0;
    } else if (divisao === 3) {
      delta += rep < 50 ? 0.2 : rep > 60 ? -0.5 : -0.15;
    } else {
      // Divisões baixas / sem liga nacional: erosão
      delta -= Math.min(0.8, Math.max(0.15, (rep - 40) * 0.015));
    }

    // ── 2) TÍTULOS conquistados na temporada (histórico registrado).
    for (const h of historico) {
      if (h.temporada !== temporada) continue;
      if (h.cancelada) continue;
      if (h.campeaoId !== t.id) continue;
      const liga = ligas.find((l) => l.id === h.ligaId);
      if (!liga) continue;
      // Pontos pelo nível da competição, com retorno decrescente no topo
      const base = liga.nivel === 1 ? 4 : liga.nivel === 2 ? 3 : liga.nivel === 3 ? 2.5 : liga.nivel === 4 ? 1.5 : 0.5;
      const fator = Math.max(0.25, 1 - rep / 120); // rep alta → título rende menos
      delta += base * fator;
    }

    // ── 3) ACESSO / REBAIXAMENTO (verificado nas zonas de classificação).
    for (const liga of ligas) {
      if ((liga.tipoCompeticao ?? 'liga') !== 'liga') continue;
      if (!liga.timesIds.includes(t.id)) continue;
      if (liga.tamanho === 'Estadual') continue;

      const partidasLiga = partidas.filter((p) => p.ligaId === liga.id && p.jogada);
      if (partidasLiga.length === 0) continue;
      const tabela = calcularTabela(liga.timesIds, partidasLiga);
      const posTime = tabela.findIndex((l) => l.timeId === t.id) + 1;
      if (posTime === 0) continue;

      for (const zona of liga.zonasClassificacao) {
        if (posTime < zona.posicaoInicio || posTime > zona.posicaoFim) continue;
        const destino = zona.ligaDestinoId ? ligas.find((l) => l.id === zona.ligaDestinoId) : null;
        if (!destino) continue;
        if (destino.divisao < liga.divisao) {
          // Acesso
          delta += 0.5;
        } else if (destino.divisao > liga.divisao) {
          // Rebaixamento — dói mais para quem tem reputação alta
          const perda = rep > 80 ? 4 : rep > 65 ? 3 : 2;
          delta -= perda;
        }
      }
    }

    // ── 4) GRAVIDADE SUAVE: reputação tende a voltar ao overall original ao longo de
    //       MUITAS temporadas se o clube não fizer nada notável (evita drift infinito).
    const gravidade = ((t.overall ?? 50) - rep) * 0.008; // ~0.8% por ano
    delta += gravidade;

    // Aplica delta limitado (máximo ±5 por temporada — nenhuma temporada sozinha transforma)
    t.reputacao = clamp(rep + clamp(delta, -5, 5), 20, 100);
  }
}
