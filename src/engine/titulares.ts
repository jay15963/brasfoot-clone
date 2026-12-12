import type { Time, Jogador } from '../types/domain';

/**
 * Os 11 que JOGAM: a escalação marcada (`escalado === 'titular'`) quando está completa;
 * senão, fallback pelo melhor 11 (goleiro + melhores de linha). Fonte única usada pelo
 * motor, pela montagem do campo e pelos fluxos de partida.
 */
export function obterTitularesFallback(t: Time): Jogador[] {
  if (t.jogadores.length === 0) return [];
  const escalados = t.jogadores.filter((j) => j.escalado === 'titular');
  if (escalados.length === 11) return escalados;

  const goleiros = t.jogadores
    .filter((j) => j.posicao === 'GOL')
    .sort((a, b) => b.habilidade - a.habilidade);
  const goleiroTitular = goleiros[0];

  const selecionadosIds = new Set<string>();
  if (goleiroTitular) selecionadosIds.add(goleiroTitular.id);

  const deLinha = t.jogadores
    .filter((j) => j.posicao !== 'GOL')
    .sort((a, b) => b.habilidade - a.habilidade);

  for (const j of deLinha) {
    if (selecionadosIds.size >= 11) break;
    selecionadosIds.add(j.id);
  }

  if (selecionadosIds.size < 11) {
    const resto = [...t.jogadores].sort((a, b) => b.habilidade - a.habilidade);
    for (const j of resto) {
      if (selecionadosIds.size >= 11) break;
      selecionadosIds.add(j.id);
    }
  }

  return t.jogadores.filter((j) => selecionadosIds.has(j.id));
}
