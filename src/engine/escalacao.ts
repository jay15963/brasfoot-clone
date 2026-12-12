import type { Jogador, Time, Formacao, Posicao, Liga, Partida } from '../types/domain';
import { TATICA_PADRAO } from '../types/domain';
import { FORMACAO_SLOTS } from './formacoes';
import { indisponibilidade } from './disciplina';

export type ModoEscalacao = 'A' | 'B' | 'misto';

/**
 * Pontuação para auto-escalação: combina overall (habilidade), físico (energia), moral,
 * CARACTERÍSTICA e formação preferida (espelha o bônus real da simulação).
 *  • Motorzinho gasta menos energia → joga bem mesmo cansado (energia efetiva +12).
 *  • Líder segura a moral do grupo → leve prioridade no desempate.
 *  • No modo MISTO a energia pesa MUITO: um reserva descansado supera um craque exausto.
 */
export function scoreEscalacao(j: Jogador, modo: ModoEscalacao = 'A', formacao?: Formacao): number {
  const moral = j.moral ?? 70;
  const energiaEfetiva = j.caracteristica === 'Motorzinho'
    ? Math.min(100, (j.energia ?? 100) + 12)
    : (j.energia ?? 100);

  let energiaFactor: number;
  if (modo === 'misto') {
    energiaFactor = 0.3 + 0.7 * (energiaEfetiva / 100);
    if (energiaEfetiva < 60) energiaFactor *= 0.75; // cansado: sai para descansar
    if (energiaEfetiva < 35) energiaFactor *= 0.7;  // exausto: dificilmente joga
  } else {
    energiaFactor = 0.5 + 0.5 * (energiaEfetiva / 100);
    if (energiaEfetiva < 40) energiaFactor *= 0.6 + 0.4 * (energiaEfetiva / 40);
    if (energiaEfetiva < 20) energiaFactor *= 0.75;
  }

  const moralFactor = 0.85 + 0.15 * (moral / 100);
  const boostFormacao = formacao && j.formacaoPreferida === formacao ? 1.04 : 1;
  const boostLider = j.caracteristica === 'Líder' ? 1.015 : 1;
  return j.habilidade * energiaFactor * moralFactor * boostFormacao * boostLider;
}

/** Vagas por posição da formação (ex.: 4-3-3 → 1 GOL, 2 ZAG, 2 LAT, 3 MEI, 3 ATA). */
export function vagasDaFormacao(formacao: Formacao): Record<Posicao, number> {
  const contagem: Record<Posicao, number> = { GOL: 0, ZAG: 0, LAT: 0, MEI: 0, ATA: 0 };
  for (const slot of (FORMACAO_SLOTS[formacao] ?? FORMACAO_SLOTS['4-4-2'])) contagem[slot.pos]++;
  return contagem;
}

/**
 * Seleciona um XI respeitando a formação: preenche cada posição com os melhores pelo score;
 * ZAG↔LAT são intercambiáveis quando falta gente; completa com os melhores de linha restantes.
 */
export function selecionarXI(
  jogadores: Jogador[],
  formacao: Formacao,
  score: (j: Jogador) => number,
  excluirIds: Set<string> = new Set(),
): Set<string> {
  const vagas = vagasDaFormacao(formacao);
  const pool = jogadores.filter((j) => !excluirIds.has(j.id));
  const selecionados = new Set<string>();

  // Score calculado UMA vez por jogador e UM ÚNICO sort do pool: cada `melhores()` fazia o
  // próprio sort (7 por chamada) com o score reavaliado no comparador — e esta função roda
  // várias vezes por time por partida. Filtrar o pool JÁ ordenado preserva a ordem (estável).
  const scoreDe = new Map<string, number>();
  for (const j of pool) scoreDe.set(j.id, score(j));
  const ordenado = [...pool].sort((a, b) => scoreDe.get(b.id)! - scoreDe.get(a.id)!);

  const melhores = (filtro: (j: Jogador) => boolean) =>
    ordenado.filter((j) => !selecionados.has(j.id) && filtro(j));

  // 1) Posição exata, na quantidade da formação.
  (['GOL', 'ZAG', 'LAT', 'MEI', 'ATA'] as Posicao[]).forEach((pos) => {
    melhores((j) => j.posicao === pos).slice(0, vagas[pos]).forEach((j) => selecionados.add(j.id));
  });

  // 2) Defesa é intercambiável: se faltou ZAG ou LAT, completa com o outro tipo de defensor.
  const defesaAlvo = vagas.ZAG + vagas.LAT;
  const defesaAtual = pool.filter((j) => selecionados.has(j.id) && (j.posicao === 'ZAG' || j.posicao === 'LAT')).length;
  melhores((j) => j.posicao === 'ZAG' || j.posicao === 'LAT')
    .slice(0, Math.max(0, defesaAlvo - defesaAtual))
    .forEach((j) => selecionados.add(j.id));

  // 3) Completa até 11 com os melhores de linha; em último caso, qualquer um.
  melhores((j) => j.posicao !== 'GOL').forEach((j) => { if (selecionados.size < 11) selecionados.add(j.id); });
  melhores(() => true).forEach((j) => { if (selecionados.size < 11) selecionados.add(j.id); });

  return selecionados;
}

/**
 * Monta a escalação COMPLETA (11 titulares + até 7 reservas) para um modo:
 *  'A' = melhor time · 'B' = segundo time (exclui o A) · 'misto' = rotação por energia.
 * `apenas` restringe o pool (ex.: só elegíveis para a competição do jogo).
 */
export function montarEscalacao(
  jogadores: Jogador[],
  formacao: Formacao,
  modo: ModoEscalacao,
  apenas: (j: Jogador) => boolean = () => true,
): { titulares: Set<string>; reservas: Set<string> } {
  const pool = jogadores.filter(apenas);
  // Cache por jogador: scoreEscalacao é caro e era recomputado em cada comparação dos sorts.
  const cache = new Map<string, number>();
  const score = (j: Jogador) => {
    let s = cache.get(j.id);
    if (s === undefined) { s = scoreEscalacao(j, modo === 'B' ? 'A' : modo, formacao); cache.set(j.id, s); }
    return s;
  };

  let titulares: Set<string>;
  if (modo === 'B') {
    const timeA = selecionarXI(pool, formacao, score);
    titulares = selecionarXI(pool, formacao, score, timeA);
    // Elenco raso: se o "time B" não fechou 11, completa com os menos usados do A.
    if (titulares.size < 11) {
      const restantes = pool.filter((j) => !titulares.has(j.id)).sort((a, b) => score(a) - score(b));
      for (const j of restantes) { if (titulares.size >= 11) break; titulares.add(j.id); }
    }
  } else {
    titulares = selecionarXI(pool, formacao, score);
  }

  // Reservas: melhor goleiro restante + os melhores de linha (7 no total).
  const reservas = new Set<string>();
  const restantes = pool.filter((j) => !titulares.has(j.id)).sort((a, b) => score(b) - score(a));
  const gkReserva = restantes.find((j) => j.posicao === 'GOL');
  if (gkReserva) reservas.add(gkReserva.id);
  for (const j of restantes) {
    if (reservas.size >= 7) break;
    if (j.posicao === 'GOL' && gkReserva && j.id !== gkReserva.id) continue;
    reservas.add(j.id);
  }
  return { titulares, reservas };
}

// ───────────────────────── Rotação da IA ─────────────────────────

/**
 * Prioridade de uma competição para a IA: NÍVEL manda (1 = Mundial > 5 = Estadual);
 * empate de nível → COPA vale mais que liga.
 */
export function prioridadeCompeticao(liga: Liga | undefined): number {
  if (!liga) return 0;
  const base = (6 - liga.nivel) * 2; // nível 1 → 10 ... nível 5 → 2
  return base + ((liga.tipoCompeticao ?? 'liga') === 'copa' ? 1 : 0);
}

/**
 * Índice: partidas PENDENTES (não jogadas, com data) de cada time. Construído UMA vez por
 * passada de simulação e repassado a `escalarIAParaPartida` — sem ele, a decisão da IA
 * varria TODAS as partidas da temporada para CADA time de CADA jogo (O(jogos × partidas)).
 */
export function agendaPorTime(partidas: Partida[]): Map<string, Partida[]> {
  const m = new Map<string, Partida[]>();
  const add = (id: string, p: Partida) => {
    const arr = m.get(id);
    if (arr) arr.push(p);
    else m.set(id, [p]);
  };
  for (const p of partidas) {
    if (p.jogada || p.bye || !p.data) continue;
    add(p.mandanteId, p);
    if (p.visitanteId !== p.mandanteId) add(p.visitanteId, p);
  }
  return m;
}

/**
 * Decide o modo de escalação da IA para uma partida, olhando a importância DESTE jogo vs o
 * PRÓXIMO compromisso do time (até 5 dias à frente) e a energia do elenco titular:
 *  - o próximo jogo é MAIS importante → poupa aqui (Time B);
 *  - este é o mais importante (ou não há jogo logo depois) → força máxima (Time A);
 *  - titulares exauridos (média < 55) → rotação inteligente (Misto), mesmo em jogo grande.
 */
export function decidirModoIA(
  time: Time,
  partida: Partida,
  partidas: Partida[],
  ligasPorId: Map<string, Liga>,
  agenda?: Map<string, Partida[]>,
): ModoEscalacao {
  const prioridadeAtual = prioridadeCompeticao(ligasPorId.get(partida.ligaId));

  // Próximo compromisso do time em até 5 dias após esta partida.
  const dataJogo = partida.data ?? '';
  let prioridadeProxima = -1;
  const candidatas = agenda ? (agenda.get(time.id) ?? []) : partidas;
  for (const p of candidatas) {
    if (p.jogada || p.bye || !p.data || p.id === partida.id) continue;
    if (p.mandanteId !== time.id && p.visitanteId !== time.id) continue;
    if (p.data <= dataJogo) continue;
    const dist = diffDiasISO(dataJogo, p.data);
    if (dist > 5) continue;
    prioridadeProxima = Math.max(prioridadeProxima, prioridadeCompeticao(ligasPorId.get(p.ligaId)));
  }

  // Energia média do provável XI titular (time A).
  const formacao = time.tatica?.formacao ?? TATICA_PADRAO.formacao;
  const xiA = selecionarXI(time.jogadores, formacao, (j) => j.habilidade);
  const titulares = time.jogadores.filter((j) => xiA.has(j.id));
  const energiaMedia = titulares.length
    ? titulares.reduce((s, j) => s + (j.energia ?? 100), 0) / titulares.length
    : 100;

  if (prioridadeProxima > prioridadeAtual) {
    // Jogo maior logo em seguida: poupa (B); se nem o B aguenta, o misto equilibra.
    return energiaMedia < 40 ? 'misto' : 'B';
  }
  if (energiaMedia < 55) return 'misto';
  return 'A';
}

/**
 * ESCALAÇÃO DA IA para uma partida: decide o modo (A/B/misto) pela importância do jogo e
 * escala só ELEGÍVEIS (sem suspensos desta competição, sem lesionados). Muta `escalado`.
 */
export function escalarIAParaPartida(
  time: Time,
  partida: Partida,
  partidas: Partida[],
  ligasPorId: Map<string, Liga>,
  dataAtual: string,
  agenda?: Map<string, Partida[]>,
): void {
  const modo = decidirModoIA(time, partida, partidas, ligasPorId, agenda);
  const formacao = time.tatica?.formacao ?? TATICA_PADRAO.formacao;
  const elegivel = (j: Jogador) => indisponibilidade(j, partida.ligaId, dataAtual) === null;
  const { titulares, reservas } = montarEscalacao(time.jogadores, formacao, modo, elegivel);
  if (titulares.size < 11) return; // elenco depauperado — deixa o fallback resolver
  // Mutação in-place: os chamadores passam CLONES do run (que já são mutados pelo pós-jogo);
  // recriar os 25 objetos do elenco a cada partida só gerava pressão de GC.
  for (const j of time.jogadores) {
    j.escalado = titulares.has(j.id) ? 'titular' : reservas.has(j.id) ? 'reserva' : 'cortado';
  }
}

/** Dias inteiros entre duas datas ISO (b − a). */
function diffDiasISO(a: string, b: string): number {
  return Math.round((new Date(b + 'T12:00:00').getTime() - new Date(a + 'T12:00:00').getTime()) / 86_400_000);
}
