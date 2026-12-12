import type { Jogador, Posicao, Time } from '../types/domain';
import { addDias } from './datas';

/**
 * SELEÇÕES — materialização do elenco por REFERÊNCIA.
 *
 * A seleção é o país (Time-sombra em db.selecoes, criado junto do país). Ela não POSSUI
 * jogadores: EMPRESTA dos clubes. `convocados` guarda só os ids; na hora de jogar,
 * `aplicarElencoSelecao` monta `jogadores` com os OBJETOS REAIS dos clubes — a mesma
 * referência, nunca uma cópia. Três consequências caem de graça, e as três são desejadas:
 *  • a energia gasta pela seleção volta CANSADA para o clube;
 *  • a lesão sofrida na seleção é a lesão que o clube perde;
 *  • gols/jogos contam na carreira do jogador sem duplicar nada.
 *
 * ⚠️ É EXATAMENTE por isso que seleções vivem FORA de db.times: qualquer varredura global
 * (censo, estrelato, salários, evolução) contaria o convocado duas vezes. A separação por
 * construção é a blindagem — este módulo é o ÚNICO lugar que cruza os dois mundos.
 */

/** O Time é uma seleção nacional? */
export function ehSelecao(t: Pick<Time, 'selecaoPaisId'>): boolean {
  return !!t.selecaoPaisId;
}

/**
 * Índice id→Jogador de todos os jogadores EM ATIVIDADE (elencos + agentes livres — agente
 * livre é convocável). Construa 1× por lote (convocação/rodada de seleções), não por seleção.
 */
export function indexarJogadores(times: Time[], agentesLivres: Jogador[]): Map<string, Jogador> {
  const indice = new Map<string, Jogador>();
  for (const t of times) {
    for (const j of t.jogadores) indice.set(j.id, j);
  }
  for (const j of agentesLivres) indice.set(j.id, j);
  return indice;
}

/**
 * Resolve os convocados para os objetos reais (mesma referência). Convocado que sumiu do
 * mundo (dispensado/aposentado entre a lista e o jogo) é filtrado — a seleção joga com quem
 * existe.
 */
export function montarElencoSelecao(selecao: Time, indice: Map<string, Jogador>): Jogador[] {
  return (selecao.convocados ?? [])
    .map((id) => indice.get(id))
    .filter((j): j is Jogador => j != null);
}

/**
 * Materializa o elenco NO Time-sombra (muta `selecao.jogadores` com as referências) e
 * devolve o elenco. Chamar antes de simular partida de seleção; o motor lê `time.jogadores`
 * normalmente e nunca precisa saber que é uma seleção.
 */
export function aplicarElencoSelecao(selecao: Time, indice: Map<string, Jogador>): Jogador[] {
  const elenco = montarElencoSelecao(selecao, indice);
  selecao.jogadores = elenco;
  return elenco;
}

// ───────────────────────── Convocação (IA) ─────────────────────────

/** Cota da lista de 23 por posição (1 GK titular + 2; defesa/meio/ataque proporcionais ao jogo). */
export const COTA_CONVOCACAO: Record<Posicao, number> = { GOL: 3, ZAG: 4, LAT: 3, MEI: 8, ATA: 5 };
export const TAMANHO_CONVOCACAO = 23;

export type MundoSelecao = {
  /** Elegíveis por país (nacionalidade; sem nacionalidade → país do clube). */
  porPais: Map<string, Jogador[]>;
  /** id do jogador → id do CLUBE (null = agente livre). Alimenta a colônia de clube. */
  clubeDe: Map<string, string | null>;
  /** Índice global id → jogador (materialização). */
  indice: Map<string, Jogador>;
};

/**
 * Prepara os índices do mundo para convocações/partidas de seleção — 1× por lote (os 52k
 * jogadores são varridos UMA vez, nunca por seleção). Agentes livres são convocáveis.
 */
export function criarMundoSelecao(times: Time[], agentesLivres: Jogador[]): MundoSelecao {
  const porPais = new Map<string, Jogador[]>();
  const clubeDe = new Map<string, string | null>();
  const indice = new Map<string, Jogador>();
  const add = (j: Jogador, paisId: string | null | undefined, clubeId: string | null) => {
    indice.set(j.id, j);
    clubeDe.set(j.id, clubeId);
    if (!paisId) return;
    const arr = porPais.get(paisId) ?? [];
    arr.push(j);
    porPais.set(paisId, arr);
  };
  for (const t of times) {
    for (const j of t.jogadores) add(j, j.nacionalidadeId ?? t.paisId, t.id);
  }
  for (const j of agentesLivres) add(j, j.nacionalidadeId, null);
  return { porPais, clubeDe, indice };
}

/** Nota de convocação: habilidade manda, moral tempera, quem já está na lista tem estabilidade. */
function notaConvocacao(j: Jogador, jaConvocado: boolean): number {
  return j.habilidade + ((j.moral ?? 70) - 70) * 0.05 + (jaConvocado ? 2 : 0);
}

/**
 * CONVOCA os 23 do país: os melhores por posição dentro da cota, pulando lesionados
 * (substituição automática — o próximo da fila entra na véspera, sem tela de reconvocação).
 * A lista atual dá bônus de estabilidade (não é reescrita a cada jogo por ±0.1 de nota).
 */
export function convocarSelecao(
  selecao: Time,
  mundo: MundoSelecao,
  dataAtual: string,
): string[] {
  const paisId = selecao.selecaoPaisId;
  if (!paisId) return [];
  const atuais = new Set(selecao.convocados ?? []);
  const elegiveis = (mundo.porPais.get(paisId) ?? []).filter(
    (j) => !(j.lesao && j.lesao.retornaEm > dataAtual),
  );
  const ordenados = [...elegiveis].sort(
    (a, b) => notaConvocacao(b, atuais.has(b.id)) - notaConvocacao(a, atuais.has(a.id)),
  );
  const lista: string[] = [];
  const porPosicao: Record<Posicao, number> = { GOL: 0, ZAG: 0, LAT: 0, MEI: 0, ATA: 0 };
  for (const j of ordenados) {
    if (lista.length >= TAMANHO_CONVOCACAO) break;
    if (porPosicao[j.posicao] >= COTA_CONVOCACAO[j.posicao]) continue;
    porPosicao[j.posicao]++;
    lista.push(j.id);
  }
  // País raso numa posição: completa com os melhores restantes (a seleção joga com o que tem).
  for (const j of ordenados) {
    if (lista.length >= TAMANHO_CONVOCACAO) break;
    if (!lista.includes(j.id)) lista.push(j.id);
  }
  selecao.convocados = lista;
  return lista;
}

/**
 * Garante uma convocação VÁLIDA antes de jogar: sem lista → convoca; lista com lesionado/
 * desaparecido → reconvoca (mantendo os saudáveis pela estabilidade da nota). Idempotente.
 */
export function garantirConvocacao(selecao: Time, mundo: MundoSelecao, dataAtual: string): string[] {
  const atuais = selecao.convocados ?? [];
  const validos = atuais.filter((id) => {
    const j = mundo.indice.get(id);
    return j && !(j.lesao && j.lesao.retornaEm > dataAtual);
  });
  if (validos.length >= TAMANHO_CONVOCACAO && validos.length === atuais.length) return atuais;
  return convocarSelecao(selecao, mundo, dataAtual);
}

// ───────────────────────── Química da seleção (colônia de CLUBE) ─────────────────────────

/**
 * A MESMA lógica de colônia da nacionalidade, com a chave trocada: no clube, agrupa por
 * país; na seleção (todos compatriotas — coesão de nacionalidade é 1 por definição), agrupa
 * por CLUBE DE ORIGEM. Quatro do mesmo clube chegam se entendendo; onze de onze clubes são
 * talento máximo jogando como estranhos — exatamente o fenômeno real das seleções.
 * Cria a decisão da convocação: os 5 melhores de 5 clubes, ou os 4 do Barcelona? (Espanha 2010.)
 */
export function coesaoPorClube(xi: Jogador[], clubeDe: Map<string, string | null>): number {
  if (xi.length === 0) return 0;
  const nClube = new Map<string, number>();
  for (const j of xi) {
    const c = clubeDe.get(j.id);
    if (c) nClube.set(c, (nClube.get(c) ?? 0) + 1);
  }
  let soma = 0;
  for (const j of xi) {
    const c = clubeDe.get(j.id);
    const companheiros = c ? (nClube.get(c) ?? 1) - 1 : 0;
    soma += Math.min(1, 0.4 * companheiros);
  }
  return soma / xi.length;
}

/**
 * Química da SELEÇÃO antes da partida: parte da régua de recém-chegado (30, a mesma de
 * ENTROSAMENTO_CONTRATADO) e sobe com a colônia de clube do XI — nunca com o entrosamento
 * de clube dos jogadores (que pertence ao CLUBE e não é tocado por jogos de seleção).
 */
export function aplicarQuimicaSelecao(
  selecao: Time,
  titularesIds: Set<string>,
  clubeDe: Map<string, string | null>,
): number {
  const xi = selecao.jogadores.filter((j) => titularesIds.has(j.id));
  const q = Math.round(30 + 65 * coesaoPorClube(xi, clubeDe));
  selecao.quimica = q;
  return q;
}

// ───────────────────────── Pós-jogo da seleção ─────────────────────────

/**
 * Marca o bloqueio de CLUBE pós-jogo de seleção: todo o elenco materializado fica
 * `convocadoAte` = jogo + 7 dias (viagem e recuperação). Pela seleção seguem elegíveis.
 */
export function marcarConvocadosPosJogo(selecao: Time, dataPartida: string): void {
  const ate = addDias(dataPartida, 7);
  for (const j of selecao.jogadores) {
    if (!j.convocadoAte || j.convocadoAte < ate) j.convocadoAte = ate;
  }
}
