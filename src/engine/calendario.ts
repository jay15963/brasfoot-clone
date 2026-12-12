import type { Partida } from '../types/domain';
import { uid } from '../lib/id';

export function gerarCalendarioRoundRobin(
  ligaId: string,
  timesIds: string[],
): Partida[] {
  const ids = [...timesIds];
  if (ids.length % 2 === 1) ids.push('BYE');

  const n = ids.length;
  const rodadasIda: Partida[] = [];
  const equipes = [...ids];

  for (let r = 0; r < n - 1; r++) {
    for (let i = 0; i < n / 2; i++) {
      const mandante = equipes[i];
      const visitante = equipes[n - 1 - i];
      if (mandante !== 'BYE' && visitante !== 'BYE') {
        rodadasIda.push({
          id: uid('par'),
          ligaId,
          rodada: r + 1,
          data: null,
          mandanteId: r % 2 === 0 ? mandante : visitante,
          visitanteId: r % 2 === 0 ? visitante : mandante,
          golsMandante: null,
          golsVisitante: null,
          jogada: false,
        });
      }
    }
    const fixo = equipes[0];
    const rotacao = equipes.slice(1);
    rotacao.unshift(rotacao.pop()!);
    equipes.splice(0, equipes.length, fixo, ...rotacao);
  }

  const rodadasVolta: Partida[] = rodadasIda.map((p) => ({
    ...p,
    id: uid('par'),
    rodada: p.rodada + (n - 1),
    mandanteId: p.visitanteId,
    visitanteId: p.mandanteId,
  }));

  return [...rodadasIda, ...rodadasVolta];
}
