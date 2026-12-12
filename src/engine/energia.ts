import type { Time } from '../types/domain';
import { instalacoesDe } from './economia';

/**
 * ENERGIA — modelo "consome por partida, recupera por dia":
 *  - o desgaste acontece SOMENTE ao disputar uma partida (posJogo.ts);
 *  - a recuperação acontece a CADA DIA que passa, para todos os jogadores de todos os
 *    clubes — inclusive nos dias sem jogo (antes, reservas só recuperavam quando o time
 *    jogava, e ninguém recuperava em dia de folga).
 *
 * Taxa de recuperação: +3.5/dia base, +0.5 por nível do Centro de Treinamento
 * (CT 1 → +4/dia · CT 5 → +6/dia). Com desgaste de 26–34 por jogo: 1 jogo/semana é
 * sustentável (recupera ~28–42); 2 jogos/semana geram déficit de ~20–25/semana e
 * derrubam o titular para ~50–60% em 3–4 semanas — rotação vira necessidade real.
 */
export function taxaRecuperacaoDiaria(time: Time): number {
  return 3.8 + 0.5 * instalacoesDe(time).centroTreinamento;
}

/** Aplica `nDias` de recuperação de energia a todos os jogadores do time. Muta o time. */
export function recuperarEnergiaDiaria(time: Time, nDias: number): void {
  if (nDias <= 0) return;
  const taxa = taxaRecuperacaoDiaria(time);
  const ganho = taxa * nDias;
  for (const j of time.jogadores) {
    const atual = j.energia ?? 100;
    if (atual >= 100) continue;
    j.energia = Math.min(100, Math.round(atual + ganho));
  }
}

/** Nº de dias inteiros entre duas datas ISO (b − a, mínimo 0). */
export function diasEntre(a: string, b: string): number {
  const ta = new Date(a + 'T12:00:00').getTime();
  const tb = new Date(b + 'T12:00:00').getTime();
  return Math.max(0, Math.round((tb - ta) / 86_400_000));
}
