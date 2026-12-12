import type { Partida, Time } from '../types/domain';

/**
 * Lookup de bônus nos pênaltis por time: goleiro com a característica `Paredão` dá uma leve
 * vantagem na disputa. DEVE ser usado de forma idêntica na engine e na exibição (mesma `times`),
 * senão o vencedor diverge.
 */
export function criarBonusParedao(times: Time[]): (teamId: string) => number {
  const comParedao = new Set(
    times.filter((t) => t.jogadores.some((j) => j.posicao === 'GOL' && j.caracteristica === 'Paredão')).map((t) => t.id),
  );
  return (id: string) => (comParedao.has(id) ? 0.08 : 0);
}

const semBonus = () => 0;

// IMPORTANTE: os ids de time contêm '_' (ex.: "time_ab12"), então o separador da
// chave de par precisa ser um caractere que NÃO apareça nos ids.
const SEP = '|';
export const pairKey = (a: string, b: string) => [a, b].sort().join(SEP);
export const splitPairKey = (key: string): [string, string] => {
  const i = key.indexOf(SEP);
  return [key.slice(0, i), key.slice(i + 1)];
};

/** Agrupa as partidas de um estágio mata-mata por confronto. Ignora byes (passes livres). */
export function tiesDoEstagio(stageMatches: Partida[]): Map<string, Partida[]> {
  const m = new Map<string, Partida[]>();
  for (const p of stageMatches) {
    if (p.bye) continue;
    const k = pairKey(p.mandanteId, p.visitanteId);
    if (!m.has(k)) m.set(k, []);
    m.get(k)!.push(p);
  }
  return m;
}

/** Times que receberam bye numa rodada do estágio (avançam sem jogar). */
export function timesComBye(stageMatches: Partida[]): string[] {
  return stageMatches.filter((p) => p.bye).map((p) => p.mandanteId);
}

/** Hash estável de string → inteiro (para resultados de pênaltis determinísticos). */
function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Agregado de gols de um confronto. */
function agregado(matches: Partida[], teamA: string, teamB: string): [number, number] {
  let scoreA = 0;
  let scoreB = 0;
  for (const p of matches) {
    if (p.golsMandante == null || p.golsVisitante == null) continue;
    scoreA += p.mandanteId === teamA ? p.golsMandante : p.golsVisitante;
    scoreB += p.mandanteId === teamB ? p.golsMandante : p.golsVisitante;
  }
  return [scoreA, scoreB];
}

/**
 * Disputa de PÊNALTIS (resultado estável/determinístico para que motor e exibição
 * concordem). Leve vantagem do maior overall, mas com a imprevisibilidade típica.
 */
export function disputaPenaltis(
  matches: Partida[],
  teamA: string,
  teamB: string,
  _overallOf: (id: string) => number,
  bonusOf: (id: string) => number = semBonus,
): { winner: string; golsA: number; golsB: number } {
  const seed = hashStr(`${pairKey(teamA, teamB)}|${matches.map((m) => `${m.golsMandante}-${m.golsVisitante}@${m.rodada}`).join(',')}`);
  const rnd = (seed % 100000) / 100000; // [0,1)
  // probA: chance base de 50% + bônus de goleiro Paredão (na ordem dos argumentos).
  // REMOVIDO o `overallOf(teamA) - overallOf(teamB)` porque o overall muda com o tempo.
  // Se o overall mudar, o vencedor dos pênaltis inverte no futuro e corrompe o histórico.
  const probA = Math.max(0.2, Math.min(0.8, 0.5 + (bonusOf(teamA) - bonusOf(teamB))));
  const winner = rnd < probA ? teamA : teamB;
  const golsVenc = 3 + (seed % 4); // 3..6
  // IMPORTANTE: `>>>` (sem sinal). Com `>>` (com sinal), seed ≥ 2³¹ vira negativo e `% 2` dá -1,
  // fazendo golsPerd = golsVenc (empate — impossível numa disputa de pênaltis).
  const golsPerd = Math.max(0, golsVenc - 1 - ((seed >>> 4) % 2)); // sempre venc-1 ou venc-2
  const aVence = winner === teamA;
  return { winner, golsA: aVence ? golsVenc : golsPerd, golsB: aVence ? golsPerd : golsVenc };
}

/** Decide o vencedor de um confronto: agregado de gols; empate → pênaltis. */
export function decidirTie(
  matches: Partida[],
  teamA: string,
  teamB: string,
  overallOf: (id: string) => number,
  bonusOf: (id: string) => number = semBonus,
): string {
  const [scoreA, scoreB] = agregado(matches, teamA, teamB);
  if (scoreA !== scoreB) return scoreA > scoreB ? teamA : teamB;
  return disputaPenaltis(matches, teamA, teamB, overallOf, bonusOf).winner;
}

/** Verdadeiro se o confronto foi para os pênaltis (empate no agregado). */
export function foiPenaltis(matches: Partida[], teamA: string, teamB: string): boolean {
  const [a, b] = agregado(matches, teamA, teamB);
  return a === b;
}

/**
 * Estado de um estágio mata-mata multi-rodada: times ainda vivos (não eliminados),
 * o conjunto de eliminados e a maior rodada já agendada.
 */
export function estadoMataMata(
  stageMatches: Partida[],
  overallOf: (id: string) => number,
  bonusOf: (id: string) => number = semBonus,
): { alive: string[]; losers: Set<string>; maxRodada: number } {
  const ties = tiesDoEstagio(stageMatches);
  const all = new Set<string>();
  const losers = new Set<string>();
  let maxRodada = 0;
  stageMatches.forEach((p) => {
    all.add(p.mandanteId);
    all.add(p.visitanteId);
    if (p.rodada > maxRodada) maxRodada = p.rodada;
  });
  ties.forEach((matches, key) => {
    if (matches.some((p) => !p.jogada)) return; // confronto ainda não decidido
    const [a, b] = splitPairKey(key);
    const w = decidirTie(matches, a, b, overallOf, bonusOf);
    losers.add(w === a ? b : a);
  });
  const alive = [...all].filter((t) => !losers.has(t));
  return { alive, losers, maxRodada };
}

/**
 * Vencedores da ÚLTIMA rodada do estágio, NA ORDEM do chaveamento (a posição de cada confronto na
 * chave = ordem em que ele aparece nas partidas). Inclui byes (avançam). Isso preserva o BRACKET:
 * a próxima rodada é montada emparelhando vizinhos (vencedor do confronto 0 × vencedor do 1, etc.),
 * então o time percorre um caminho fixo e dá para prever o próximo adversário — em vez de re-sortear
 * os sobreviventes por overall a cada rodada.
 */
export function vencedoresEmOrdem(
  stageMatches: Partida[],
  idaVolta: boolean,
  overallOf: (id: string) => number,
  bonusOf: (id: string) => number = semBonus,
): string[] {
  const maxRodada = stageMatches.reduce((mx, p) => Math.max(mx, p.rodada), 0);
  // Uma "rodada do bracket" = ida (maxRodada-1) + volta (maxRodada) quando ida/volta; senão só maxRodada.
  const rodadasRound = new Set(idaVolta ? [maxRodada - 1, maxRodada] : [maxRodada]);
  const doRound = stageMatches.filter((p) => rodadasRound.has(p.rodada));
  const ordem: string[] = [];
  const grupos = new Map<string, Partida[]>();
  for (const p of doRound) {
    const k = p.bye ? `bye|${p.mandanteId}` : pairKey(p.mandanteId, p.visitanteId);
    if (!grupos.has(k)) { grupos.set(k, []); ordem.push(k); }
    grupos.get(k)!.push(p);
  }
  return ordem.map((k) => {
    const ms = grupos.get(k)!;
    if (ms[0].bye) return ms[0].mandanteId;
    const [a, b] = splitPairKey(k);
    return decidirTie(ms, a, b, overallOf, bonusOf);
  });
}

export type SlotChave = { teams: string[]; matches: Partida[]; bye: boolean };

/**
 * Estrutura do CHAVEAMENTO por rodada, NA ORDEM do bracket (posição do confronto = ordem de
 * aparição nas partidas). Cada slot é um confronto (2 times) ou um bye (1 time). Permite traçar o
 * caminho de um time pela chave (o vizinho do slot `k` é o slot `k ^ 1` — o adversário da próxima
 * rodada sai daí). Usado na visão focada do painel.
 */
export function slotsPorRodada(stageMatches: Partida[], idaVolta: boolean): { round: number; slots: SlotChave[] }[] {
  const roundOf = (rod: number) => (idaVolta ? Math.ceil(rod / 2) : rod);
  const rounds = new Map<number, { order: string[]; grupos: Map<string, Partida[]> }>();
  for (const p of stageMatches) {
    const r = roundOf(p.rodada);
    if (!rounds.has(r)) rounds.set(r, { order: [], grupos: new Map() });
    const R = rounds.get(r)!;
    const k = p.bye ? `bye|${p.mandanteId}` : pairKey(p.mandanteId, p.visitanteId);
    if (!R.grupos.has(k)) { R.grupos.set(k, []); R.order.push(k); }
    R.grupos.get(k)!.push(p);
  }
  return [...rounds.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([round, R]) => ({
      round,
      slots: R.order.map((k) => {
        const matches = R.grupos.get(k)!;
        const bye = !!matches[0].bye;
        return { teams: bye ? [matches[0].mandanteId] : splitPairKey(k), matches, bye };
      }),
    }));
}

/**
 * Classifica TODOS os times de um estágio mata-mata (melhor → pior) pela fase em que
 * foram eliminados: campeão > vice > semifinalistas > quartas > ...; desempate por overall.
 */
export function classificarMataMata(
  stageMatches: Partida[],
  teamsInStage: string[],
  overallOf: (id: string) => number,
  bonusOf: (id: string) => number = semBonus,
): string[] {
  const ties = tiesDoEstagio(stageMatches);
  const elimRodada = new Map<string, number>();
  ties.forEach((matches, key) => {
    if (matches.some((p) => !p.jogada)) return;
    const [a, b] = splitPairKey(key);
    const w = decidirTie(matches, a, b, overallOf, bonusOf);
    const loser = w === a ? b : a;
    const rod = Math.max(...matches.map((p) => p.rodada));
    // mantém a rodada mais alta em que o time foi eliminado
    elimRodada.set(loser, Math.max(elimRodada.get(loser) ?? 0, rod));
  });
  return [...teamsInStage].sort((x, y) => {
    const ex = elimRodada.has(x) ? elimRodada.get(x)! : Infinity; // campeão: nunca eliminado
    const ey = elimRodada.has(y) ? elimRodada.get(y)! : Infinity;
    if (ex !== ey) return ey - ex; // eliminado mais tarde fica à frente
    return overallOf(y) - overallOf(x);
  });
}

/** Nome da fase mata-mata em função do nº de times que entram nela. */
export function nomeFaseMataMata(numTimes: number): string {
  switch (numTimes) {
    case 2:
      return 'Final';
    case 4:
      return 'Semifinais';
    case 8:
      return 'Quartas de final';
    case 16:
      return 'Oitavas de final';
    case 32:
      return 'Fase de 16 avos';
    default:
      return `Fase de ${numTimes} times`;
  }
}
