import type { Partida } from '../types/domain';
import { calcularTabela, type LinhaTabela } from './simular';

/** Detecta os grupos (componentes conexos pelas partidas) de um estágio de grupos. */
export function detectarGrupos(stageMatches: Partida[]): string[][] {
  const adj = new Map<string, Set<string>>();
  stageMatches.forEach((p) => {
    if (!adj.has(p.mandanteId)) adj.set(p.mandanteId, new Set());
    if (!adj.has(p.visitanteId)) adj.set(p.visitanteId, new Set());
    adj.get(p.mandanteId)!.add(p.visitanteId);
    adj.get(p.visitanteId)!.add(p.mandanteId);
  });
  const visited = new Set<string>();
  const grupos: string[][] = [];
  for (const tId of adj.keys()) {
    if (visited.has(tId)) continue;
    const comp: string[] = [];
    const queue = [tId];
    visited.add(tId);
    while (queue.length > 0) {
      const u = queue.shift()!;
      comp.push(u);
      for (const v of adj.get(u) || []) {
        if (!visited.has(v)) {
          visited.add(v);
          queue.push(v);
        }
      }
    }
    grupos.push(comp);
  }
  return grupos;
}

/** Mesmo critério de desempate de `calcularTabela`, para comparar times de grupos diferentes. */
function comparaLinhas(a: LinhaTabela, b: LinhaTabela): number {
  if (b.pontos !== a.pontos) return b.pontos - a.pontos;
  if (b.vitorias !== a.vitorias) return b.vitorias - a.vitorias;
  if (b.saldo !== a.saldo) return b.saldo - a.saldo;
  return b.golsPro - a.golsPro;
}

/** Standings de cada grupo (mesma ordem de `detectarGrupos`). */
export function standingsPorGrupo(stageMatches: Partida[]): { grupoTimes: string[]; standings: LinhaTabela[] }[] {
  return detectarGrupos(stageMatches).map((grupoTimes) => {
    const grupoMatches = stageMatches.filter(
      (p) => grupoTimes.includes(p.mandanteId) && grupoTimes.includes(p.visitanteId),
    );
    return { grupoTimes, standings: calcularTabela(grupoTimes, grupoMatches) };
  });
}

/**
 * Times que avançam de um estágio de grupos. Dois regimes:
 *  • POR GRUPO (`classificamPorGrupo > 0`, ex.: nº par de grupos): os N melhores de CADA grupo.
 *  • GERAL/MISTO (`classificamPorGrupo = 0`, grupo único ou nº ímpar): distribui `classificamProximo`
 *    vagas garantindo `floor(N/G)` por grupo (ex.: os campeões de cada grupo) e preenchendo as
 *    vagas restantes com os MELHORES colocados seguintes comparados entre grupos
 *    (ex.: "melhor segundo colocado"). Para grupo único, vira simplesmente o top N do estágio.
 * Retorna os ids ORDENADOS (garantidos primeiro, depois os melhores remanescentes).
 */
export function classificadosDeGrupos(
  stageMatches: Partida[],
  classificamPorGrupo: number,
  classificamProximo: number,
): string[] {
  const grupos = standingsPorGrupo(stageMatches);
  if (grupos.length === 0) return [];

  if (classificamPorGrupo > 0) {
    return grupos.flatMap(({ standings }) => standings.slice(0, classificamPorGrupo).map((l) => l.timeId));
  }

  const totalTimes = grupos.reduce((s, g) => s + g.standings.length, 0);
  const N = classificamProximo > 0 ? Math.min(classificamProximo, totalTimes) : totalTimes;
  const G = grupos.length;
  const base = Math.floor(N / G); // vagas garantidas por grupo
  const restantes = N - base * G; // vagas extras p/ os melhores colocados seguintes

  const out: string[] = [];
  grupos.forEach(({ standings }) => out.push(...standings.slice(0, base).map((l) => l.timeId)));

  if (restantes > 0) {
    // Pega o (base+1)º colocado de cada grupo e classifica entre si; os `restantes` melhores entram.
    const candidatos = grupos.map((g) => g.standings[base]).filter((l): l is LinhaTabela => !!l);
    candidatos.sort(comparaLinhas);
    out.push(...candidatos.slice(0, restantes).map((l) => l.timeId));
  }

  return out;
}

export function ordenarPorCampanhaDeGrupos(timesIds: string[], stageMatches: Partida[]): string[] {
  const grupos = standingsPorGrupo(stageMatches);
  const infoMap = new Map<string, { posicao: number; linha: LinhaTabela }>();

  grupos.forEach(({ standings }) => {
    standings.forEach((linha, idx) => {
      infoMap.set(linha.timeId, { posicao: idx, linha });
    });
  });

  return [...timesIds].sort((aId, bId) => {
    const a = infoMap.get(aId);
    const b = infoMap.get(bId);
    if (!a && !b) return 0;
    if (!a) return 1;
    if (!b) return -1;

    // 1. Posição no grupo (menor índice = melhor colocado)
    if (a.posicao !== b.posicao) return a.posicao - b.posicao;

    // 2. Pontos (maior = melhor)
    if (b.linha.pontos !== a.linha.pontos) return b.linha.pontos - a.linha.pontos;

    // 3. Vitórias (maior = melhor)
    if (b.linha.vitorias !== a.linha.vitorias) return b.linha.vitorias - a.linha.vitorias;

    // 4. Saldo de gols (maior = melhor)
    if (b.linha.saldo !== a.linha.saldo) return b.linha.saldo - a.linha.saldo;

    // 5. Gols pró (maior = melhor)
    if (b.linha.golsPro !== a.linha.golsPro) return b.linha.golsPro - a.linha.golsPro;

    return 0;
  });
}
