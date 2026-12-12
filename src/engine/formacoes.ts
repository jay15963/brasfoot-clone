import type { Formacao, Posicao, Time, Jogador } from '../types/domain';
import { obterTitularesFallback } from './titulares';

/** Um slot da formação: posição esperada + coordenadas no campo (x,y em %; y=0 ataque, y=100 gol). */
export type Slot = { id: string; pos: Posicao; x: number; y: number };

const yATA = 16, yMEI = 42, yMEI2 = 56, yDEF = 72, yGOL = 92;

/** Layout de slots de cada formação (11 por formação). */
export const FORMACAO_SLOTS: Record<Formacao, Slot[]> = {
  '4-4-2': [
    { id: 'a1', pos: 'ATA', x: 36, y: yATA }, { id: 'a2', pos: 'ATA', x: 64, y: yATA },
    { id: 'm1', pos: 'MEI', x: 16, y: yMEI }, { id: 'm2', pos: 'MEI', x: 39, y: yMEI }, { id: 'm3', pos: 'MEI', x: 61, y: yMEI }, { id: 'm4', pos: 'MEI', x: 84, y: yMEI },
    { id: 'd1', pos: 'LAT', x: 14, y: yDEF }, { id: 'd2', pos: 'ZAG', x: 38, y: yDEF }, { id: 'd3', pos: 'ZAG', x: 62, y: yDEF }, { id: 'd4', pos: 'LAT', x: 86, y: yDEF },
    { id: 'g1', pos: 'GOL', x: 50, y: yGOL },
  ],
  '4-3-3': [
    { id: 'a1', pos: 'ATA', x: 22, y: yATA }, { id: 'a2', pos: 'ATA', x: 50, y: yATA }, { id: 'a3', pos: 'ATA', x: 78, y: yATA },
    { id: 'm1', pos: 'MEI', x: 28, y: yMEI }, { id: 'm2', pos: 'MEI', x: 50, y: yMEI }, { id: 'm3', pos: 'MEI', x: 72, y: yMEI },
    { id: 'd1', pos: 'LAT', x: 14, y: yDEF }, { id: 'd2', pos: 'ZAG', x: 38, y: yDEF }, { id: 'd3', pos: 'ZAG', x: 62, y: yDEF }, { id: 'd4', pos: 'LAT', x: 86, y: yDEF },
    { id: 'g1', pos: 'GOL', x: 50, y: yGOL },
  ],
  '3-5-2': [
    { id: 'a1', pos: 'ATA', x: 36, y: yATA }, { id: 'a2', pos: 'ATA', x: 64, y: yATA },
    { id: 'm1', pos: 'LAT', x: 10, y: yMEI }, { id: 'm2', pos: 'MEI', x: 31, y: yMEI }, { id: 'm3', pos: 'MEI', x: 50, y: yMEI }, { id: 'm4', pos: 'MEI', x: 69, y: yMEI }, { id: 'm5', pos: 'LAT', x: 90, y: yMEI },
    { id: 'd1', pos: 'ZAG', x: 30, y: yDEF }, { id: 'd2', pos: 'ZAG', x: 50, y: yDEF }, { id: 'd3', pos: 'ZAG', x: 70, y: yDEF },
    { id: 'g1', pos: 'GOL', x: 50, y: yGOL },
  ],
  '4-2-3-1': [
    { id: 'a1', pos: 'ATA', x: 50, y: yATA },
    { id: 'm1', pos: 'MEI', x: 25, y: yMEI }, { id: 'm2', pos: 'MEI', x: 50, y: yMEI }, { id: 'm3', pos: 'MEI', x: 75, y: yMEI },
    { id: 'v1', pos: 'MEI', x: 38, y: yMEI2 }, { id: 'v2', pos: 'MEI', x: 62, y: yMEI2 },
    { id: 'd1', pos: 'LAT', x: 14, y: yDEF }, { id: 'd2', pos: 'ZAG', x: 38, y: yDEF }, { id: 'd3', pos: 'ZAG', x: 62, y: yDEF }, { id: 'd4', pos: 'LAT', x: 86, y: yDEF },
    { id: 'g1', pos: 'GOL', x: 50, y: yGOL },
  ],
  '5-3-2': [
    { id: 'a1', pos: 'ATA', x: 36, y: yATA }, { id: 'a2', pos: 'ATA', x: 64, y: yATA },
    { id: 'm1', pos: 'MEI', x: 28, y: yMEI }, { id: 'm2', pos: 'MEI', x: 50, y: yMEI }, { id: 'm3', pos: 'MEI', x: 72, y: yMEI },
    { id: 'd1', pos: 'LAT', x: 10, y: yDEF }, { id: 'd2', pos: 'ZAG', x: 31, y: yDEF }, { id: 'd3', pos: 'ZAG', x: 50, y: yDEF }, { id: 'd4', pos: 'ZAG', x: 69, y: yDEF }, { id: 'd5', pos: 'LAT', x: 90, y: yDEF },
    { id: 'g1', pos: 'GOL', x: 50, y: yGOL },
  ],
  '4-1-4-1': [
    { id: 'a1', pos: 'ATA', x: 50, y: yATA },
    { id: 'm1', pos: 'MEI', x: 16, y: yMEI }, { id: 'm2', pos: 'MEI', x: 39, y: yMEI }, { id: 'm3', pos: 'MEI', x: 61, y: yMEI }, { id: 'm4', pos: 'MEI', x: 84, y: yMEI },
    { id: 'v1', pos: 'MEI', x: 50, y: yMEI2 },
    { id: 'd1', pos: 'LAT', x: 14, y: yDEF }, { id: 'd2', pos: 'ZAG', x: 38, y: yDEF }, { id: 'd3', pos: 'ZAG', x: 62, y: yDEF }, { id: 'd4', pos: 'LAT', x: 86, y: yDEF },
    { id: 'g1', pos: 'GOL', x: 50, y: yGOL },
  ],
  '3-4-3': [
    { id: 'a1', pos: 'ATA', x: 22, y: yATA }, { id: 'a2', pos: 'ATA', x: 50, y: yATA }, { id: 'a3', pos: 'ATA', x: 78, y: yATA },
    { id: 'm1', pos: 'LAT', x: 10, y: yMEI }, { id: 'm2', pos: 'MEI', x: 37, y: yMEI }, { id: 'm3', pos: 'MEI', x: 63, y: yMEI }, { id: 'm4', pos: 'LAT', x: 90, y: yMEI },
    { id: 'd1', pos: 'ZAG', x: 30, y: yDEF }, { id: 'd2', pos: 'ZAG', x: 50, y: yDEF }, { id: 'd3', pos: 'ZAG', x: 70, y: yDEF },
    { id: 'g1', pos: 'GOL', x: 50, y: yGOL },
  ],
  '5-4-1': [
    { id: 'a1', pos: 'ATA', x: 50, y: yATA },
    { id: 'm1', pos: 'MEI', x: 16, y: yMEI }, { id: 'm2', pos: 'MEI', x: 39, y: yMEI }, { id: 'm3', pos: 'MEI', x: 61, y: yMEI }, { id: 'm4', pos: 'MEI', x: 84, y: yMEI },
    { id: 'd1', pos: 'LAT', x: 10, y: yDEF }, { id: 'd2', pos: 'ZAG', x: 31, y: yDEF }, { id: 'd3', pos: 'ZAG', x: 50, y: yDEF }, { id: 'd4', pos: 'ZAG', x: 69, y: yDEF }, { id: 'd5', pos: 'LAT', x: 90, y: yDEF },
    { id: 'g1', pos: 'GOL', x: 50, y: yGOL },
  ],
  '4-3-1-2': [
    { id: 'a1', pos: 'ATA', x: 36, y: yATA }, { id: 'a2', pos: 'ATA', x: 64, y: yATA },
    { id: 'm4', pos: 'MEI', x: 50, y: 30 },
    { id: 'm1', pos: 'MEI', x: 28, y: yMEI2 }, { id: 'm2', pos: 'MEI', x: 50, y: yMEI2 }, { id: 'm3', pos: 'MEI', x: 72, y: yMEI2 },
    { id: 'd1', pos: 'LAT', x: 14, y: yDEF }, { id: 'd2', pos: 'ZAG', x: 38, y: yDEF }, { id: 'd3', pos: 'ZAG', x: 62, y: yDEF }, { id: 'd4', pos: 'LAT', x: 86, y: yDEF },
    { id: 'g1', pos: 'GOL', x: 50, y: yGOL },
  ],
  '4-4-1-1': [
    { id: 'a1', pos: 'ATA', x: 50, y: yATA },
    { id: 'a2', pos: 'ATA', x: 50, y: 29 },
    { id: 'm1', pos: 'MEI', x: 16, y: yMEI2 }, { id: 'm2', pos: 'MEI', x: 39, y: yMEI2 }, { id: 'm3', pos: 'MEI', x: 61, y: yMEI2 }, { id: 'm4', pos: 'MEI', x: 84, y: yMEI2 },
    { id: 'd1', pos: 'LAT', x: 14, y: yDEF }, { id: 'd2', pos: 'ZAG', x: 38, y: yDEF }, { id: 'd3', pos: 'ZAG', x: 62, y: yDEF }, { id: 'd4', pos: 'LAT', x: 86, y: yDEF },
    { id: 'g1', pos: 'GOL', x: 50, y: yGOL },
  ],
};

/** Compatibilidade posição×slot (para auto-encaixe: maior = melhor encaixe). */
function encaixe(jPos: Posicao, slotPos: Posicao): number {
  if (jPos === slotPos) return 3;
  const defensores = (p: Posicao) => p === 'ZAG' || p === 'LAT';
  if (defensores(jPos) && defensores(slotPos)) return 2; // ZAG↔LAT intercambiáveis
  if (jPos === 'GOL' || slotPos === 'GOL') return -10; // goleiro só no gol
  return 0;
}

/**
 * Mapeia os titulares aos slots da formação. Usa `escalacaoCampo` salvo quando válido; senão
 * auto-encaixa por posição (melhor jogador para cada slot). Retorna slot→jogador (ou null).
 */
export function montarEscalacaoCampo(time: Time, formacao: Formacao): Map<string, Jogador | null> {
  const slots = FORMACAO_SLOTS[formacao];
  // Usa os titulares EFETIVOS (os 11 que jogam): se não houver 11 escalados, cai no melhor 11.
  const titulares = obterTitularesFallback(time);
  const porId = new Map(titulares.map((j) => [j.id, j]));
  const usados = new Set<string>();
  const resultado = new Map<string, Jogador | null>();

  // 1) Aproveita o arranjo salvo (escalacaoCampo) para os slots desta formação.
  const salvo = time.escalacaoCampo ?? {};
  for (const slot of slots) {
    const jid = salvo[slot.id];
    if (jid && porId.has(jid) && !usados.has(jid)) {
      resultado.set(slot.id, porId.get(jid)!);
      usados.add(jid);
    } else {
      resultado.set(slot.id, null);
    }
  }

  // 2) Preenche os slots vazios com os titulares restantes, priorizando o melhor encaixe.
  const restantes = titulares.filter((j) => !usados.has(j.id));
  for (const slot of slots) {
    if (resultado.get(slot.id)) continue;
    let melhor: Jogador | null = null;
    let melhorScore = -Infinity;
    for (const j of restantes) {
      if (usados.has(j.id)) continue;
      const sc = encaixe(j.posicao, slot.pos) * 100 + j.habilidade;
      if (sc > melhorScore) { melhorScore = sc; melhor = j; }
    }
    if (melhor) { resultado.set(slot.id, melhor); usados.add(melhor.id); }
  }

  return resultado;
}
