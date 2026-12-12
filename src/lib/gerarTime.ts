import type { Jogador, Pais, Posicao, Caracteristica, Time } from '../types/domain';
import { CARACTERISTICAS, CARACTERISTICA_INFO, MIN_JOGADORES_SELECAO } from '../types/domain';
import { uid } from './id';
import {
  valorJogador, salarioJogador, sortearPotencial, sortearFormacaoPreferida, sortearCaracteristicaPosicao,
} from './valores';
import { gerarNomeCultura, culturaDoPais } from '../data/culturas';
import { criarMundoPaises, sortearNacionalidade, modulacaoPais, type MundoPaises } from './nacionalidade';

/**
 * CONTEXTO GEOGRÁFICO da geração: o país do clube + os índices do mundo. Com ele, os
 * jogadores nascem com nacionalidade (espalhamento por receita — lib/nacionalidade.ts) e
 * nome coerente com a cultura do país. Sem ele (legado/testes), tudo sai neutro.
 */
export type GeoGeracao = {
  pais: Pais | null;
  mundo: MundoPaises;
};

/** Monta o contexto geográfico de um clube (mundo preparado 1× por lote pelo chamador). */
export function geoDoTime(paisId: string | null | undefined, mundo: MundoPaises): GeoGeracao {
  return { pais: paisId ? mundo.porId.get(paisId) ?? null : null, mundo };
}

export { criarMundoPaises };

/** Distribuição base de um elenco de 22 jogadores (11 titulares + 11 reservas). */
const POSICOES: Posicao[] = ['GOL', 'ZAG', 'ZAG', 'LAT', 'LAT', 'MEI', 'MEI', 'MEI', 'MEI', 'ATA', 'ATA'];

const rand = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;
const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

/** Nome coerente com a cultura do país (sem país → cultura padrão brasileira). */
export function gerarNomeJogador(pais?: Pais | null): string {
  return gerarNomeCultura(pais ? culturaDoPais(pais).id : undefined);
}

/** TODO jogador recebe uma característica condizente com a posição (estilo Brasfoot). */
export function sortearCaracteristica(posicao: Posicao): Caracteristica | undefined {
  const possiveis = CARACTERISTICAS.filter((c) => CARACTERISTICA_INFO[c].posicoes.includes(posicao));
  if (possiveis.length === 0) return undefined;
  return pick([...possiveis]);
}

/**
 * Habilidade-alvo do jogador de índice `i` (0..21) num elenco que orbita `overall`, com um
 * GRADIENTE ORGÂNICO e nítido entre titulares (≈ overall, com 1–2 craques acima) e reservas
 * (degrau claramente mais baixo, em cauda decrescente). Há ruído por jogador.
 */
function habilidadeAlvo(i: number, overall: number): number {
  let base: number;
  if (i === 0) base = overall + rand(3, 6);            // craque
  else if (i === 1) base = overall + rand(0, 4);       // segundo destaque
  else if (i <= 10) base = overall + rand(-3, 2);      // núcleo titular
  else {
    const r = i - 11;                                  // 0..10 — reservas/não-relacionados
    base = overall - 9 - r + rand(-2, 2);              // cauda decrescente (~overall-9 → ~overall-21)
  }
  return Math.max(35, Math.min(95, Math.round(base)));
}

/** Monta um jogador completo com a NACIONALIDADE já decidida (nome/característica pela cultura). */
function montarJogador(posicao: Posicao, hab: number, idade: number, ano: number, pais: Pais | null): Jogador {
  const culturaId = pais ? culturaDoPais(pais).id : undefined;
  const potencial = sortearPotencial(hab, idade);
  return {
    id: uid('jog'),
    nome: gerarNomeCultura(culturaId),
    posicao,
    idade,
    habilidade: hab,
    energia: 100,
    moral: rand(60, 85),
    salario: salarioJogador(hab, idade),
    contratoAte: ano + rand(1, 4),
    valor: valorJogador(hab, idade, potencial),
    gols: 0,
    jogos: 0,
    cartoes: 0,
    escalado: 'cortado',
    aVenda: false,
    caracteristica: sortearCaracteristicaPosicao(posicao, culturaId),
    formacaoPreferida: sortearFormacaoPreferida(),
    potencial,
    entrosamento: 50,
    nacionalidadeId: pais?.id,
  };
}

/**
 * Gera UM jogador com nacionalidade/nome/característica coerentes com o contexto geográfico.
 * `habilidade` já vem calculada pelo chamador (elenco orbita o clube; cota orbita o país).
 */
function gerarJogadorBase(
  posicao: Posicao,
  habilidade: number,
  idade: number,
  ano: number,
  geo?: GeoGeracao,
): Jogador {
  const paisJogador = geo ? sortearNacionalidade(geo.mundo, geo.pais, habilidade) : null;
  const hab = Math.max(35, Math.min(95, habilidade + modulacaoPais(paisJogador)));
  return montarJogador(posicao, hab, idade, ano, paisJogador);
}

/**
 * Gera um elenco ORGÂNICO de 22 jogadores: os 11 primeiros (titulares/relacionados) orbitam o
 * overall do clube; os 11 seguintes (reservas) ficam num patamar nitidamente mais baixo. A
 * simulação usa a habilidade INDIVIDUAL — então o time A joga (≈ overall) e o time B fica no banco.
 * Com `geo`, o elenco nasce com o ESPALHAMENTO de nacionalidades da receita do clube.
 */
export function gerarJogadores(overall: number, ano = new Date().getFullYear(), geo?: GeoGeracao): Jogador[] {
  const posicoes = POSICOES.concat(POSICOES.slice(0, 11));
  return posicoes.map((pos, i) => gerarJogadorBase(pos, habilidadeAlvo(i, overall), rand(18, 34), ano, geo));
}

/**
 * REGEN — substituto gerado no rollover para manter o tamanho dos elencos (fonte ÚNICA:
 * antes havia cópias em store/game.ts e pages/FimTemporada.tsx). Sorteia estrelato pelo
 * déficit mundial e nacionalidade pela receita do clube.
 */
export function gerarRegen(
  overallRef: number,
  novoAno: number,
  opts: { jovem?: boolean; geo?: GeoGeracao } = {},
): Jogador {
  const posChoices: Posicao[] = ['GOL', 'ZAG', 'LAT', 'MEI', 'ATA'];
  const posicao = posChoices[Math.floor(Math.random() * posChoices.length)];
  const hab = Math.max(35, Math.min(92, Math.round(overallRef + rand(-12, 8))));
  const idade = opts.jovem ? 17 : rand(17, 20);
  const jogador = gerarJogadorBase(posicao, hab, idade, novoAno, opts.geo);
  jogador.id = uid('regen');
  jogador.moral = 70;
  jogador.contratoAte = novoAno + rand(2, 4);
  jogador.entrosamento = 40; // recém-chegado ao elenco (regen)
  // 🏆 Estrelato NÃO nasce mais aqui: só de TÍTULO (engine/consagracao.ts, Fase 10).
  return jogador;
}

// ───────────────────────── Cota nacional (44 por país) ─────────────────────────

/**
 * Todo país precisa de ≥ 44 jogadores EM ATIVIDADE (clubes + base + agentes livres) — a
 * matéria-prima do sistema de seleções. Países sem clubes (ou com poucos) são completados
 * com AGENTES LIVRES da nacionalidade: convocáveis, contratáveis, e com o overall regido
 * pelo overall do PAÍS (aqui o clube não existe — o país manda sozinho).
 */
export const COTA_MINIMA_PAIS = 44;

/** Ciclo de posições da cota (por 11: 1 GOL · 2 ZAG · 2 LAT · 3 MEI · 3 ATA) — 44 gerados de uma vez saem balanceados. */
const CICLO_COTA: Posicao[] = ['GOL', 'ZAG', 'ZAG', 'LAT', 'LAT', 'MEI', 'MEI', 'MEI', 'ATA', 'ATA', 'ATA'];

/**
 * Jogador gerado pela COTA do país: idade e habilidade COERENTES entre si (nada de jovem
 * promessa — agente livre não tem CT nem minutos; promessa encalhada nunca amadureceria).
 */
export function gerarJogadorCota(pais: Pais, ano: number, indice: number): Jogador {
  const posicao = CICLO_COTA[indice % CICLO_COTA.length];
  const idade = rand(19, 31);
  const overallPais = pais.overall ?? 55;
  const hab = Math.max(35, Math.min(90, Math.round(overallPais + rand(-12, 5))));
  const j = montarJogador(posicao, hab, idade, ano, pais);
  j.entrosamento = ENTROSAMENTO_LIVRE;
  return j;
}

/** Entrosamento de agente livre (sem clube — começa do zero quando assinar). */
const ENTROSAMENTO_LIVRE = 30;

/**
 * TAPA-BURACO: jogador de piso para um país que não alcança o mínimo convocável. Overall
 * 20–40 de propósito — existe só para a seleção nunca ficar sem elenco; assim que o país
 * tiver jogadores de verdade, estes ficam no fim da fila da convocação (que ordena por nota)
 * e nunca roubam vaga de ninguém.
 */
export function gerarFillerNacional(pais: Pais, ano: number, indice: number): Jogador {
  const posicao = CICLO_COTA[indice % CICLO_COTA.length];
  const j = montarJogador(posicao, rand(20, 40), rand(18, 32), ano, pais);
  j.entrosamento = ENTROSAMENTO_LIVRE;
  return j;
}

/**
 * 🛟 SAFETY GUARD da convocação: garante que TODO país tenha ao menos
 * `MIN_JOGADORES_SELECAO` jogadores em atividade, completando o que falta com tapa-buracos
 * no pool de agentes livres. Roda ANTES de qualquer convocação (IA e humano) e depois de
 * regenerar jogadores no editor — é o que impede um país de 2 jogadores de quebrar a seleção.
 *
 * IDEMPOTENTE e barato: se ninguém está abaixo do piso, devolve o MESMO array (a store
 * detecta e não dispara re-render).
 */
export function garantirMinimoNacional(
  times: Time[],
  agentesLivres: Jogador[],
  paises: Pais[],
  ano: number,
): Jogador[] {
  const conta = contarPorPais(times, agentesLivres);
  const fillers: Jogador[] = [];
  for (const pais of paises) {
    const faltam = MIN_JOGADORES_SELECAO - (conta.get(pais.id) ?? 0);
    for (let i = 0; i < faltam; i++) fillers.push(gerarFillerNacional(pais, ano, i));
  }
  return fillers.length > 0 ? [...agentesLivres, ...fillers] : agentesLivres;
}

/** Conta jogadores EM ATIVIDADE por país (elencos + base + agentes livres; sem nacionalidade → país do clube). */
export function contarPorPais(times: Time[], agentesLivres: Jogador[]): Map<string, number> {
  const conta = new Map<string, number>();
  const soma = (paisId: string | undefined | null) => {
    if (!paisId) return;
    conta.set(paisId, (conta.get(paisId) ?? 0) + 1);
  };
  for (const t of times) {
    for (const j of t.jogadores) soma(j.nacionalidadeId ?? t.paisId);
    for (const j of t.base ?? []) soma(j.nacionalidadeId ?? t.paisId);
  }
  for (const j of agentesLivres) soma(j.nacionalidadeId);
  return conta;
}

/**
 * Processamento ANUAL do pool de agentes livres (fonte única — antes cada rollover tinha o
 * seu bloco copiado):
 *  1. envelhece 1 ano e aposenta 34+ (opcional — início de carreira não envelhece);
 *  2. EVOLUÇÃO LENTA: sem CT nem minutos, o jovem livre cresce pouco (+1 com ~25%/ano) e o
 *     veterano declina normalmente;
 *  3. junta quem acabou de ficar sem clube (novosLivres);
 *  4. 🌍 COTA: país abaixo de 44 em atividade recebe a diferença como agentes livres novos.
 */
export function processarAgentesLivresAnual(
  atuais: Jogador[],
  novosLivres: Jogador[],
  times: Time[],
  paises: Pais[],
  ano: number,
  opts: { envelhecer?: boolean } = {},
): Jogador[] {
  const envelhecer = opts.envelhecer ?? true;
  let pool = atuais.map((j) => ({ ...j }));
  if (envelhecer) {
    pool = pool.map((j) => ({ ...j, idade: j.idade + 1 })).filter((j) => j.idade <= 42);
    for (const j of pool) {
      const teto = j.potencial ?? j.habilidade;
      if (j.idade <= 27 && j.habilidade < teto && Math.random() < 0.25) j.habilidade += 1;
      else if (j.idade >= 31 && Math.random() < 0.5) j.habilidade = Math.max(30, j.habilidade - 1);
      j.valor = valorJogador(j.habilidade, j.idade, j.potencial, j.estrelato);
    }
  }
  pool.push(...novosLivres);

  const conta = contarPorPais(times, pool);
  for (const pais of paises) {
    const faltam = COTA_MINIMA_PAIS - (conta.get(pais.id) ?? 0);
    for (let i = 0; i < faltam; i++) pool.push(gerarJogadorCota(pais, ano, i));
  }
  return pool;
}

/**
 * Deriva campos do clube a partir do overall — clubes mais fortes têm
 * mais caixa, estádios maiores e infraestrutura melhor. Valores em US$.
 */
export function derivarCamposTime(
  overall: number,
  opts: { cidade?: string; nome?: string } = {},
): { saldo: number; capacidade: number; estadio: string; cidade: string } {
  const fator = Math.max(0, (overall - 40) / 55); // 0 (fraco) .. 1 (elite)
  const saldo = Math.round((1_500_000 + fator * fator * 220_000_000) / 100_000) * 100_000;
  const capacidade = Math.round((8_000 + fator * 72_000) / 1000) * 1000;
  const cidade = opts.cidade || '';
  const baseNome = (opts.nome || 'Clube').split(' ')[0];
  const estadio = cidade
    ? `Arena ${cidade}`
    : `Estádio ${baseNome}`;
  return { saldo, capacidade, estadio, cidade };
}
