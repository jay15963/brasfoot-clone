import type { Jogador, Posicao, Caracteristica, Estrategia } from '../types/domain';
import { ESTRATEGIAS, FUNCOES_POSICAO } from '../types/domain';

/**
 * ATRIBUTOS DETALHADOS (1–99) — a matéria-prima do microgerenciamento: são eles que dizem
 * em qual FUNÇÃO cada jogador rende, que ESTRATÉGIA o favorece e onde o encaixe é
 * verde/amarelo/vermelho na prancheta.
 *
 * São DERIVADOS deterministicamente de (id, posição, habilidade, característica, estrelato):
 * mesma entrada → mesmos atributos, sempre. Nada é gravado no save (zero migração), e os
 * atributos acompanham a evolução da habilidade automaticamente.
 */

export type Atributos = {
  ritmo: number;         // velocidade + arranque
  finalizacao: number;   // chute a gol
  passe: number;         // curto e longo
  cruzamento: number;    // bola alçada da linha
  drible: number;        // 1 contra 1
  visao: number;         // leitura ofensiva / último passe
  desarme: number;       // roubada de bola
  posicionamento: number;// leitura defensiva / colocação
  cabeceio: number;      // jogo aéreo
  forca: number;         // físico / corpo a corpo
  resistencia: number;   // fôlego para 90min intensos
  reacao: number;        // reflexo / primeira resposta
  compostura: number;    // frieza sob pressão
  defesaGol: number;     // (GK) defesas
  saidaGol: number;      // (GK) jogo com os pés / saída
  reposicao: number;     // (GK) arremesso / reposição rápida
};

export const ATRIBUTOS_LABEL: Record<keyof Atributos, string> = {
  ritmo: 'Ritmo', finalizacao: 'Finalização', passe: 'Passe', cruzamento: 'Cruzamento',
  drible: 'Drible', visao: 'Visão', desarme: 'Desarme', posicionamento: 'Posicionamento',
  cabeceio: 'Cabeceio', forca: 'Força', resistencia: 'Resistência', reacao: 'Reação',
  compostura: 'Compostura', defesaGol: 'Defesa (GL)', saidaGol: 'Saída (GL)', reposicao: 'Reposição (GL)',
};

/** Hash determinístico de string → uint32 (FNV-1a). */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Ruído determinístico em [-1, 1] para (id, chave). */
function ruido(id: string, chave: string): number {
  return ((hash(`${id}|${chave}`) % 2001) - 1000) / 1000;
}

/** Perfil por posição: desvio BASE de cada atributo em relação à habilidade. */
const PERFIL_POSICAO: Record<Posicao, Partial<Record<keyof Atributos, number>>> = {
  GOL: { defesaGol: +4, reacao: +3, posicionamento: +1, saidaGol: -4, reposicao: -1, passe: -8, ritmo: -14, finalizacao: -30, drible: -22, cruzamento: -28, cabeceio: -8, desarme: -18, visao: -8, forca: 0, resistencia: -4, compostura: 0 },
  ZAG: { desarme: +4, posicionamento: +4, cabeceio: +4, forca: +3, compostura: 0, passe: -4, visao: -6, ritmo: -4, finalizacao: -16, drible: -14, cruzamento: -16, resistencia: 0, reacao: 0, defesaGol: -40, saidaGol: -40, reposicao: -40 },
  LAT: { ritmo: +4, cruzamento: +4, resistencia: +4, desarme: +1, posicionamento: 0, passe: -1, drible: -2, visao: -4, finalizacao: -10, cabeceio: -8, forca: -2, compostura: -1, reacao: 0, defesaGol: -40, saidaGol: -40, reposicao: -40 },
  MEI: { passe: +4, visao: +4, compostura: +2, drible: +1, resistencia: +2, desarme: -2, posicionamento: -1, finalizacao: -4, cruzamento: -4, ritmo: -2, cabeceio: -8, forca: -3, reacao: 0, defesaGol: -40, saidaGol: -40, reposicao: -40 },
  ATA: { finalizacao: +5, ritmo: +3, drible: +2, compostura: +2, cabeceio: 0, visao: -2, passe: -4, forca: 0, posicionamento: -1, cruzamento: -6, desarme: -14, resistencia: -2, reacao: +1, defesaGol: -40, saidaGol: -40, reposicao: -40 },
};

/** Amplificação por CARACTERÍSTICA: o trait puxa os atributos coerentes para cima. */
const BOOST_CARACTERISTICA: Partial<Record<Caracteristica, Partial<Record<keyof Atributos, number>>>> = {
  'Foguete': { ritmo: +8, resistencia: +3 },
  'Paredão': { defesaGol: +8, reacao: +5, compostura: +4 },
  'Motorzinho': { resistencia: +10 },
  'Líder': { compostura: +7, posicionamento: +3 },
  'Homem-Gol': { finalizacao: +8, posicionamento: +4 },
  'Reflexos': { reacao: +9, defesaGol: +5 },
  'Saída de Bola': { saidaGol: +9, passe: +6, compostura: +3 },
  'Muralha': { cabeceio: +7, forca: +6, desarme: +4 },
  'Xerife': { posicionamento: +7, desarme: +5, compostura: +3 },
  'Cruzador': { cruzamento: +9, passe: +3 },
  'Maestro': { visao: +8, passe: +7, compostura: +3 },
  'Cabeça de Área': { desarme: +8, forca: +5, posicionamento: +4 },
  'Driblador': { drible: +9, ritmo: +4 },
  'Matador': { finalizacao: +9, compostura: +5 },
  'Oportunista': { posicionamento: +7, reacao: +5, finalizacao: +3 },
};

const CHAVES: (keyof Atributos)[] = [
  'ritmo', 'finalizacao', 'passe', 'cruzamento', 'drible', 'visao', 'desarme',
  'posicionamento', 'cabeceio', 'forca', 'resistencia', 'reacao', 'compostura',
  'defesaGol', 'saidaGol', 'reposicao',
];

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// ───────────────────────── Arquétipos (variedade individual) ─────────────────────────

/**
 * ARQUÉTIPO do jogador dentro da posição: um deslocamento FORTE de perfil que diferencia
 * jogadores da mesma posição (sem ele, todo ZAG "nascia" Xerife, todo LAT Ala etc.).
 * Sorteado deterministicamente pelo id, com viés da característica.
 */
export type Arquetipo = { id: string; deslocamentos: Partial<Record<keyof Atributos, number>> };

const ARQUETIPOS_POSICAO: Record<Posicao, Arquetipo[]> = {
  GOL: [
    { id: 'gol-classico', deslocamentos: { defesaGol: +4, reacao: +3, saidaGol: -3 } },
    { id: 'gol-moderno', deslocamentos: { saidaGol: +9, passe: +7, compostura: +3, defesaGol: -2 } },
    { id: 'gol-reflexo', deslocamentos: { reacao: +8, defesaGol: +3, posicionamento: -3 } },
  ],
  ZAG: [
    { id: 'zag-marcador', deslocamentos: { desarme: +6, posicionamento: +4, passe: -5, visao: -4 } },
    { id: 'zag-construtor', deslocamentos: { passe: +8, visao: +7, compostura: +3, desarme: -4, cabeceio: -3 } },
    { id: 'zag-aereo', deslocamentos: { cabeceio: +8, forca: +7, ritmo: -5, drible: -3 } },
    { id: 'zag-libero', deslocamentos: { posicionamento: +6, visao: +5, ritmo: +4, forca: -4 } },
  ],
  LAT: [
    { id: 'lat-defensivo', deslocamentos: { desarme: +9, posicionamento: +8, cruzamento: -9, resistencia: -4, drible: -4 } },
    { id: 'lat-apoiador', deslocamentos: { ritmo: +6, cruzamento: +8, resistencia: +4, desarme: -4 } },
    { id: 'lat-invertido', deslocamentos: { passe: +9, visao: +8, drible: +5, cruzamento: -8, resistencia: -4 } },
  ],
  MEI: [
    { id: 'mei-contencao', deslocamentos: { desarme: +8, forca: +6, posicionamento: +4, drible: -6, finalizacao: -5 } },
    { id: 'mei-box', deslocamentos: { resistencia: +8, ritmo: +6, finalizacao: +4, visao: -4 } },
    { id: 'mei-regista', deslocamentos: { passe: +8, visao: +7, compostura: +4, ritmo: -5, desarme: -4 } },
    { id: 'mei-armador', deslocamentos: { visao: +8, drible: +6, passe: +5, desarme: -7, forca: -4 } },
    { id: 'mei-infiltrador', deslocamentos: { finalizacao: +7, ritmo: +6, posicionamento: +5, passe: -4 } },
  ],
  ATA: [
    { id: 'ata-area', deslocamentos: { finalizacao: +7, cabeceio: +8, forca: +6, drible: -5, ritmo: -3 } },
    { id: 'ata-falso9', deslocamentos: { visao: +8, passe: +7, drible: +4, cabeceio: -6, forca: -3 } },
    { id: 'ata-ponta', deslocamentos: { drible: +8, ritmo: +8, cruzamento: +5, cabeceio: -6, forca: -5 } },
    { id: 'ata-segundo', deslocamentos: { visao: +5, finalizacao: +5, ritmo: +4, posicionamento: +3 } },
    { id: 'ata-movel', deslocamentos: { ritmo: +7, posicionamento: +6, reacao: +4, forca: -5, cabeceio: -4 } },
  ],
};

/** Arquétipos sugeridos pela característica (viés de 65% no sorteio). */
const ARQUETIPO_POR_TRAIT: Partial<Record<Caracteristica, string[]>> = {
  'Matador': ['ata-area', 'ata-movel'],
  'Homem-Gol': ['ata-area', 'ata-segundo'],
  'Oportunista': ['ata-movel', 'ata-segundo', 'mei-infiltrador'],
  'Driblador': ['ata-ponta', 'mei-armador'],
  'Foguete': ['ata-ponta', 'lat-apoiador', 'ata-movel'],
  'Maestro': ['mei-regista', 'mei-armador'],
  'Cabeça de Área': ['mei-contencao'],
  'Motorzinho': ['mei-box', 'lat-apoiador', 'lat-defensivo'],
  'Cruzador': ['lat-apoiador'],
  'Muralha': ['zag-aereo', 'zag-marcador'],
  'Xerife': ['zag-marcador', 'zag-libero'],
  'Saída de Bola': ['zag-construtor', 'gol-moderno'],
  'Paredão': ['gol-classico', 'gol-reflexo'],
  'Reflexos': ['gol-reflexo'],
  'Líder': ['zag-libero', 'mei-contencao', 'ata-segundo'],
};

/** Arquétipo derivado (determinístico) do jogador. */
export function arquetipoDe(j: Jogador): Arquetipo {
  const lista = ARQUETIPOS_POSICAO[j.posicao];
  const h = hash(`${j.id}|arquetipo`);
  const sugeridos = (j.caracteristica && ARQUETIPO_POR_TRAIT[j.caracteristica])?.filter((id) =>
    lista.some((a) => a.id === id));
  // 50% de chance de seguir o viés do trait; senão sorteio uniforme na posição.
  if (sugeridos && sugeridos.length > 0 && h % 100 < 50) {
    const id = sugeridos[(h >>> 8) % sugeridos.length];
    const achado = lista.find((a) => a.id === id);
    if (achado) return achado;
  }
  return lista[(h >>> 4) % lista.length];
}

/**
 * CACHE dos atributos derivados: a derivação faz 17 hashes de string por chamada e o motor a
 * consulta ~centenas de vezes por partida (sintonia/micro/harmonia) — sem cache, uma temporada
 * gasta a maior parte do tempo AQUI. Chaveado pelo objeto do jogador (WeakMap: morre com o
 * clone do run) e invalidado quando os insumos da derivação mudam (habilidade/estrelato/
 * posição/característica). O objeto retornado é compartilhado — os consumidores só leem.
 */
type CacheDerivados = {
  hab: number;
  estrelato: string | undefined;
  posicao: Posicao;
  caracteristica: string | undefined;
  attrs: Atributos;
  funcaoNatural?: string;
  estrategiaPreferida?: Estrategia;
};
const cacheDerivados = new WeakMap<Jogador, CacheDerivados>();

function derivadosDe(j: Jogador): CacheDerivados {
  const c = cacheDerivados.get(j);
  if (
    c && c.hab === j.habilidade && c.estrelato === j.estrelato &&
    c.posicao === j.posicao && c.caracteristica === j.caracteristica
  ) return c;

  const perfil = PERFIL_POSICAO[j.posicao];
  const boost = (j.caracteristica && BOOST_CARACTERISTICA[j.caracteristica]) || {};
  const arque = arquetipoDe(j).deslocamentos;
  const pisoEstrelato = j.estrelato === 'idolo' ? 10 : j.estrelato === 'estrela' ? 5 : 0;
  const out = {} as Atributos;
  for (const k of CHAVES) {
    const base = j.habilidade + (perfil[k] ?? 0) + (boost[k] ?? 0) * 1.3 + (arque[k] ?? 0) + ruido(j.id, k) * 10;
    // Estrelato eleva o piso dos atributos que o trait/posição favorecem (nunca rebaixa).
    const comPiso = (boost[k] ?? 0) > 0 || (perfil[k] ?? 0) > 0 ? base + pisoEstrelato : base;
    out[k] = clamp(Math.round(comPiso), 1, 99);
  }
  const novo: CacheDerivados = {
    hab: j.habilidade,
    estrelato: j.estrelato,
    posicao: j.posicao,
    caracteristica: j.caracteristica,
    attrs: out,
  };
  cacheDerivados.set(j, novo);
  return novo;
}

/** Deriva os atributos detalhados do jogador (determinístico — pode ser chamado à vontade). */
export function atributosDe(j: Jogador): Atributos {
  return derivadosDe(j).attrs;
}

/** Média dos atributos-chave de uma FUNÇÃO para este jogador. */
export function notaAtributosFuncao(j: Jogador, atributosChave: string[]): number {
  const attrs = atributosDe(j);
  if (atributosChave.length === 0) return j.habilidade;
  const soma = atributosChave.reduce((s, k) => s + (attrs[k as keyof Atributos] ?? j.habilidade), 0);
  return soma / atributosChave.length;
}

// ───────────────────────── Preferências derivadas ─────────────────────────

/** Estratégias com afinidade natural por característica (viés do sorteio determinístico). */
const ESTRATEGIA_POR_TRAIT: Partial<Record<Caracteristica, Estrategia[]>> = {
  'Foguete': ['contra-ataque', 'verticalizacao', 'pontas'],
  'Maestro': ['tiki-taka', 'posse-paciente', 'dominio-meio'],
  'Driblador': ['pontas', 'jogar-pelo-craque', 'verticalizacao'],
  'Matador': ['contra-ataque', 'jogar-pelo-craque', 'verticalizacao'],
  'Homem-Gol': ['pontas', 'bola-parada', 'jogar-pelo-craque'],
  'Cabeça de Área': ['retranca-armada', 'pressao-saida', 'gegenpress'],
  'Muralha': ['retranca-armada', 'bola-parada', 'bola-longa'],
  'Xerife': ['retranca-armada', 'dominio-meio', 'bola-longa'],
  'Cruzador': ['pontas', 'bola-parada', 'contra-ataque'],
  'Saída de Bola': ['tiki-taka', 'posse-paciente', 'dominio-meio'],
  'Motorzinho': ['gegenpress', 'pressao-saida', 'dominio-meio'],
  'Oportunista': ['bola-parada', 'contra-ataque', 'pontas'],
  'Líder': ['posse-paciente', 'dominio-meio', 'equilibrada'],
  'Paredão': ['retranca-armada', 'contra-ataque', 'bola-longa'],
  'Reflexos': ['gegenpress', 'contra-ataque', 'equilibrada'],
};

/** Estratégia em que o jogador rende mais (derivada, determinística — cacheada). */
export function estrategiaPreferidaDe(j: Jogador): Estrategia {
  const c = derivadosDe(j);
  if (c.estrategiaPreferida) return c.estrategiaPreferida;
  const pool = (j.caracteristica && ESTRATEGIA_POR_TRAIT[j.caracteristica]) || [...ESTRATEGIAS];
  c.estrategiaPreferida = pool[hash(`${j.id}|estrategia`) % pool.length];
  return c.estrategiaPreferida;
}

/** Função NATURAL do jogador na própria posição (derivada por afinidade de atributos — cacheada). */
export function funcaoNaturalDe(j: Jogador): string {
  const c = derivadosDe(j);
  if (c.funcaoNatural) return c.funcaoNatural;
  const funcoes = FUNCOES_POSICAO[j.posicao];
  let melhor = funcoes[0].id;
  let melhorNota = -Infinity;
  for (const f of funcoes) {
    // leve ruído determinístico para variar entre jogadores parecidos
    const nota = notaAtributosFuncao(j, f.atributos) + ruido(j.id, `fn-${f.id}`) * 2;
    if (nota > melhorNota) { melhorNota = nota; melhor = f.id; }
  }
  c.funcaoNatural = melhor;
  return melhor;
}
