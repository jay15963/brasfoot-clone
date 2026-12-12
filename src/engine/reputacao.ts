import type { Liga, HistoricoTemporada } from '../types/domain';
import { ligaPrincipalDoTime } from './interesse';

export type DesempenhoReputacao = {
  delta: number;
  motivos: string[];
};

/** Pontos-BASE de reputação por conquistar um título, conforme o NÍVEL da competição. */
const REP_TITULO_BASE: Record<number, number> = { 1: 22, 2: 16, 3: 11, 4: 6, 5: 2 };

export const NIVEL_ROTULO: Record<number, string> = {
  1: 'Mundial', 2: 'Intercontinental', 3: 'Continental', 4: 'Nacional', 5: 'Estadual',
};
export const NIVEL_ICONE: Record<number, string> = {
  1: '🌍', 2: '🌐', 3: '✈️', 4: '🏆', 5: '🎖️',
};

/**
 * Ganho de reputação ao conquistar um título, com RETORNOS DECRESCENTES: subir a partir de
 * uma reputação baixa é fácil; perto do topo, só títulos de ELITE (continentais/mundiais)
 * movem a agulha. É isto que faz vencer a Libertadores + o Mundial catapultar o técnico.
 */
export function reputacaoPorTitulo(nivel: number, reputacaoAtual: number): number {
  const base = REP_TITULO_BASE[Math.min(5, Math.max(1, nivel))] ?? 5;
  const fator = Math.max(0.4, 1 - reputacaoAtual / 150);
  return Math.max(1, Math.round(base * fator));
}

/**
 * Avalia o desempenho do treinador na temporada que se encerra. Reputação é dirigida por
 * DUAS forças:
 *  1. TÍTULOS conquistados na temporada (qualquer competição — liga, copa, continental,
 *     mundial), com peso pelo nível e retornos decrescentes. É o grande motor.
 *  2. DESEMPENHO DE POSIÇÃO na liga principal: rebaixamento derruba, acesso e vaga
 *     continental somam, meio de tabela é neutro, e uma temporada sem NADA erode um pouco
 *     (a reputação não fica congelada em quem parou de vencer).
 */
export function avaliarDesempenhoTemporada(
  timeUsuarioId: string | null,
  ligas: Liga[],
  historicoNovo: HistoricoTemporada[],
  /** Títulos conquistados NESTA temporada (nível + nome). */
  titulosTemporada: { nivel: number; nome: string }[],
  reputacaoAtual: number,
): DesempenhoReputacao {
  if (!timeUsuarioId) return { delta: 0, motivos: [] };

  let delta = 0;
  const motivos: string[] = [];
  let repRolling = reputacaoAtual;

  // ── 1) TÍTULOS (maiores primeiro — o 1º de uma seca rende mais que o 2º da mesma temporada). ──
  const ordenados = [...titulosTemporada].sort((a, b) => a.nivel - b.nivel);
  for (const t of ordenados) {
    const g = reputacaoPorTitulo(t.nivel, repRolling);
    delta += g;
    repRolling = Math.min(100, repRolling + g);
    motivos.push(`${NIVEL_ICONE[t.nivel] ?? '🏆'} Campeão ${NIVEL_ROTULO[t.nivel] ?? ''}: ${t.nome} (+${g})`);
  }

  // ── 2) POSIÇÃO na liga principal (só quando NÃO foi campeão — título já contou acima). ──
  const ligaPrinc = ligaPrincipalDoTime(ligas, timeUsuarioId);
  const hist = ligaPrinc ? historicoNovo.find((h) => h.ligaId === ligaPrinc.id) : null;
  const classif = hist?.classificacao.find((c) => c.timeId === timeUsuarioId);
  if (ligaPrinc && hist && classif && classif.jogos > 0 && classif.posicao !== 1) {
    const pos = classif.posicao;
    const total = hist.classificacao.length;
    const zona = hist.zonas.find((z) => pos >= z.posicaoInicio && pos <= z.posicaoFim);
    const destino = zona?.ligaDestinoId ? ligas.find((l) => l.id === zona.ligaDestinoId) : null;

    if (destino && destino.nivel > ligaPrinc.nivel) {
      delta -= 12; motivos.push(`📉 Rebaixado na ${ligaPrinc.nome} (-12)`);
    } else if (destino && destino.nivel < ligaPrinc.nivel) {
      delta += 7; motivos.push(`📈 Acesso conquistado na ${ligaPrinc.nome} (+7)`);
    } else if (zona && /libertad|sul-?americ|champions|continental|pré-?liberta|conmebol/i.test(zona.nome)) {
      delta += 3; motivos.push(`✈️ Vaga continental via ${ligaPrinc.nome} (+3)`);
    } else if (pos <= Math.ceil(total / 3)) {
      delta += 2; motivos.push(`👍 Boa campanha na ${ligaPrinc.nome} (${pos}º) (+2)`);
    } else if (pos > Math.ceil((total * 2) / 3)) {
      delta -= 3; motivos.push(`👎 Campanha fraca na ${ligaPrinc.nome} (${pos}º) (-3)`);
    }
  }

  // ── 3) Erosão suave: temporada sem título e sem nenhum ganho → a reputação escorrega 1. ──
  if (titulosTemporada.length === 0 && delta <= 0) {
    delta -= 1;
    motivos.push('⏳ Temporada em branco (-1)');
  }

  return { delta, motivos };
}
