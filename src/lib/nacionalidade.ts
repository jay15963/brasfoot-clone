import type { Continente, Pais } from '../types/domain';
import { culturaDoPais } from '../data/culturas';

/**
 * ESPALHAMENTO DE NACIONALIDADES — receitas de SEMEADURA do banco de dados.
 *
 * Contexto do mundo: quanto melhor um clube, mais internacionalizado o elenco; a ORIGEM do
 * clube dita de onde vem o estrangeiro. Isto NÃO é preferência de contratação da IA — é só
 * a fotografia inicial do mundo; a erosão pelo mercado ao longo das temporadas é desejada
 * (a penalidade de coesão recria a preferência sozinha, pela economia).
 *
 * A regra árabe é CULTURAL, não continental: Arábia Saudita e Japão são ambos Ásia e se
 * comportam de forma oposta — por isso a receita checa a FAMÍLIA cultural do país do clube
 * antes de cair no padrão do continente.
 */

export type MundoPaises = {
  porId: Map<string, Pais>;
  porContinente: Map<Continente, Pais[]>;
  todos: Pais[];
};

/** Prepara os índices de países (1× por lote de geração — não por jogador). */
export function criarMundoPaises(paises: Pais[]): MundoPaises {
  const porId = new Map<string, Pais>();
  const porContinente = new Map<Continente, Pais[]>();
  for (const p of paises) {
    porId.set(p.id, p);
    const arr = porContinente.get(p.continente) ?? [];
    arr.push(p);
    porContinente.set(p.continente, arr);
  }
  return { porId, porContinente, todos: paises };
}

// ───────────────────────── Receitas ─────────────────────────

type PoolDestino = 'continente' | 'europa' | 'america-do-sul' | 'mundo';

/** Fração-base de estrangeiros no elenco, pela origem do clube. */
const ABERTURA_BASE: Record<Continente, number> = {
  'Europa': 0.42,
  'América do Sul': 0.22,
  'América do Norte': 0.22,
  'Ásia': 0.15,
  'África': 0.15,
  'Oceania': 0.15,
  'Antártida': 0.3,
};

/** De onde vem o estrangeiro, pela origem do clube (pesos somam ~1). */
const DESTINOS: Record<Continente, [PoolDestino, number][]> = {
  'Europa': [['continente', 0.55], ['america-do-sul', 0.2], ['mundo', 0.25]],
  'América do Sul': [['continente', 0.75], ['europa', 0.15], ['mundo', 0.1]],
  'América do Norte': [['continente', 0.55], ['america-do-sul', 0.28], ['europa', 0.05], ['mundo', 0.12]],
  'Ásia': [['continente', 0.45], ['america-do-sul', 0.38], ['europa', 0.05], ['mundo', 0.12]],
  'África': [['continente', 0.7], ['europa', 0.1], ['america-do-sul', 0.08], ['mundo', 0.12]],
  'Oceania': [['continente', 0.6], ['america-do-sul', 0.12], ['europa', 0.1], ['mundo', 0.18]],
  'Antártida': [['mundo', 1]],
};

/** Receita da família Oriente Médio (cultural, não continental): importa Europa E América do Sul. */
const ABERTURA_ORIENTE_MEDIO = 0.3;
const DESTINOS_ORIENTE_MEDIO: [PoolDestino, number][] = [
  ['europa', 0.35], ['america-do-sul', 0.35], ['continente', 0.18], ['mundo', 0.12],
];

/** O clube segue a receita do Oriente Médio? (família cultural do país, não o continente). */
function ehOrienteMedio(paisClube: Pais): boolean {
  return culturaDoPais(paisClube).familiaId === 'oriente-medio';
}

/**
 * Chance de UM jogador gerado para este clube ser estrangeiro (0..~0.6):
 * base da origem × fator do overall do clube (elite abre, pequeno fecha).
 */
export function chanceEstrangeiro(paisClube: Pais | null | undefined, overallClube: number): number {
  if (!paisClube) return 0;
  const base = ehOrienteMedio(paisClube)
    ? ABERTURA_ORIENTE_MEDIO
    : ABERTURA_BASE[paisClube.continente] ?? 0.15;
  const fator = 0.35 + Math.max(0, Math.min(1, (overallClube - 50) / 35)) * 0.95; // 0.35..1.3
  return Math.min(0.65, base * fator);
}

// ───────────────────────── Sorteio ─────────────────────────

/** Sorteio ponderado pelo overall² do país (países fortes exportam mais jogadores). */
function sortearDoPool(pool: Pais[], excluirId?: string): Pais | null {
  let total = 0;
  const pesos: number[] = [];
  for (const p of pool) {
    const w = p.id === excluirId ? 0 : Math.pow(p.overall ?? 55, 2);
    pesos.push(w);
    total += w;
  }
  if (total <= 0) return null;
  let r = Math.random() * total;
  for (let i = 0; i < pool.length; i++) {
    r -= pesos[i];
    if (r <= 0) return pool[i];
  }
  return pool[pool.length - 1] ?? null;
}

function resolverPool(destino: PoolDestino, paisClube: Pais, mundo: MundoPaises): Pais[] {
  switch (destino) {
    case 'continente': return mundo.porContinente.get(paisClube.continente) ?? [];
    case 'europa': return mundo.porContinente.get('Europa') ?? [];
    case 'america-do-sul': return mundo.porContinente.get('América do Sul') ?? [];
    case 'mundo': return mundo.todos;
  }
}

/**
 * Sorteia a NACIONALIDADE de um jogador gerado para um clube: nacional na maioria, e quando
 * estrangeiro, vindo do pool que a receita da origem manda. Retorna o próprio país do clube
 * quando o sorteio dá nacional (e null apenas sem dados de país).
 */
export function sortearNacionalidade(
  mundo: MundoPaises,
  paisClube: Pais | null | undefined,
  overallClube: number,
): Pais | null {
  if (!paisClube) return null;
  if (Math.random() >= chanceEstrangeiro(paisClube, overallClube)) return paisClube;

  const destinos = ehOrienteMedio(paisClube) ? DESTINOS_ORIENTE_MEDIO : (DESTINOS[paisClube.continente] ?? DESTINOS['Ásia']);
  let r = Math.random();
  let destino: PoolDestino = 'mundo';
  for (const [d, w] of destinos) {
    r -= w;
    if (r <= 0) { destino = d; break; }
  }
  const pool = resolverPool(destino, paisClube, mundo);
  // Excluir o próprio país (estrangeiro de verdade); pool vazio → fica nacional.
  return sortearDoPool(pool, paisClube.id) ?? paisClube;
}

/**
 * Modulação LEVE da habilidade pelo overall do país do jogador (±2): a régua do elenco
 * continua sendo o overall do CLUBE — o país só tempera. (Na geração por cota de país,
 * Fase 4, o overall do país manda sozinho.)
 */
export function modulacaoPais(pais: Pais | null | undefined): number {
  if (!pais || pais.overall == null) return 0;
  return Math.max(-2, Math.min(2, Math.round((pais.overall - 62) * 0.08)));
}
