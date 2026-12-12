import type { Liga, Partida, Estagio, Time, Pais, PontuacaoRanking, FormatoEstagio, HistoricoTemporada } from '../types/domain';
import { ligaAconteceNaTemporada, janelaDaRegra, periodicidadeDeLiga, anosAcumulados, proximaEdicaoDaLiga } from '../types/domain';
import { gerarCalendarioRoundRobin } from './calendario';
import { toISO, addDias, fromISO } from './datas';
import { calcularTabela } from './simular';
import { classificadosDeGrupos, ordenarPorCampanhaDeGrupos } from './grupos';
import { classificacaoFinal } from './classificacaoFinal';
import { creditarPremiacoes, filtrarCandidatosRegra, rankingParaClassificacao } from './ranking';
import { estadoMataMata, nomeFaseMataMata, criarBonusParedao, vencedoresEmOrdem } from './matamata';
import { lancar } from './economia';
import { consagrarCompeticao } from './consagracao';

export function diaIdealPorNivel(nivel: number): number {
  // 0=Dom 1=Seg 2=Ter 3=Qua 4=Qui 5=Sex 6=Sáb
  return ([6, 3, 6, 0, 3] as const)[nivel - 1] ?? 6;
}

/**
 * Meses (0=Jan … 11=Dez) em que cada nível PODE jogar, conforme o período da temporada:
 *  • Pré-temporada (Jan–Fev) → nível 5 (apenas);
 *  • Temporada regular (Mar–Nov, PAUSANDO em Jul) → níveis 4 e 3;
 *  • Data FIFA (Jul) → nível 1 (Mundial joga durante a parada internacional);
 *  • Fim de temporada (Dez) → nível 2.
 */
function mesesPermitidos(nivel: number): Set<number> {
  switch (nivel) {
    case 5: return new Set([0, 1]);                    // pré-temporada (Jan, Fev)
    case 4:
    case 3: return new Set([2, 3, 4, 5, 7, 8, 9, 10]); // regular Mar–Nov, exceto Jul
    case 2: return new Set([11]);                       // fim (Dez)
    case 1: return new Set([6]);                        // data FIFA (Jul)
    default: return new Set([2, 3, 4, 5, 7, 8, 9, 10]);
  }
}

/** Mês de início da competição conforme o nível (1º mês permitido do período). */
function mesInicioPorNivel(nivel: number): number {
  return ({ 1: 6, 2: 11, 3: 2, 4: 2, 5: 0 } as Record<number, number>)[nivel] ?? 2;
}

const MESES_REGULAR = new Set([2, 3, 4, 5, 7, 8, 9, 10]); // Mar–Nov exceto Jul

/** Meses permitidos da liga: força temporada regular se `temporadaRegular`, senão pelo nível. */
function mesesDaLiga(liga: Liga): Set<number> {
  return liga.temporadaRegular ? MESES_REGULAR : mesesPermitidos(liga.nivel);
}

/** Mês de início da liga: Mar se temporada regular forçada, senão pelo nível. */
function mesInicioDaLiga(liga: Liga): number {
  return liga.temporadaRegular ? 2 : mesInicioPorNivel(liga.nivel);
}

/**
 * DEZEMBRO como transbordo só faz sentido para competições cuja janela alcança NOVEMBRO
 * (temporada regular, níveis 3/4): o estágio final que não coube escorrega para Dez em vez
 * de vazar para o ano seguinte. Para uma competição de JULHO (nível 1 — Data FIFA) ou de
 * pré-temporada, dezembro é semanticamente errado: o Mundial de Clubes caía inteiro em Dez
 * porque `permitirDezembro` era INCONDICIONAL e ampliava a própria janela de slots. Sem ele,
 * o transbordo genérico (qualquer mês, dentro do ano) anda para o mês VIZINHO do período.
 */
function transbordoDezembro(liga: Liga): boolean {
  return mesesDaLiga(liga).has(10); // janela alcança Nov → Dez é a extensão natural
}

// ─── Times dinâmicos: limite, formato efetivo (fallback) e mínimo para iniciar ───

/** Aplica o teto de `limiteVagas` quando o estágio é dinâmico (0 = ilimitado). */
function caparPorLimite(estagio: Estagio, timesIds: string[], ehCopa = false): string[] {
  if (estagio.vagasDinamicas) {
    return (estagio.limiteVagas ?? 0) > 0 ? timesIds.slice(0, estagio.limiteVagas) : timesIds;
  }
  // Copas: respeitam o TETO de vagas fixas (zonas + ranking nunca colocam mais que `vagas` no
  // estágio). Ligas mantêm todos os seus times (o roster é gerido por promoção/rebaixamento).
  if (ehCopa && estagio.vagas > 0) return timesIds.slice(0, estagio.vagas);
  return timesIds;
}

/** Formato efetivo: estágio Grupos com menos de 3 times cai para MataMata (não dá grupo com 2). */
function formatoEfetivo(estagio: Estagio, n: number): FormatoEstagio {
  if (estagio.formato === 'Grupos' && n < 3) return 'MataMata';
  return estagio.formato;
}

/** Mínimo de times para o estágio poder iniciar (Liga/MataMata≥2, Grupos≥3, e sempre > classificam). */
function minTimesEstagio(estagio: Estagio, n: number): number {
  const base = formatoEfetivo(estagio, n) === 'Grupos' ? 3 : 2;
  return estagio.ehFinal ? base : Math.max(base, (estagio.classificamProximo || 0) + 1);
}

/** Pode iniciar? (não existe estágio/campeonato com 1 time). */
function podeIniciarEstagio(estagio: Estagio, n: number): boolean {
  return n >= 2 && n >= minTimesEstagio(estagio, n);
}

/**
 * Sorteio em POTES: ordena por seed (ordem de entrada, já por força/ranking), divide em
 * potes de `qtdGrupos` times e distribui 1 de cada pote por grupo — embaralhando dentro do
 * pote para VARIAR os grupos a cada temporada, mantendo o equilíbrio de seeds.
 */
export function dividirEmGrupos(timesIds: string[], qtdGrupos: number): string[][] {
  if (qtdGrupos <= 1) return [timesIds];
  const grupos: string[][] = Array.from({ length: qtdGrupos }, () => []);
  const seeded = [...timesIds];
  for (let pot = 0; pot * qtdGrupos < seeded.length; pot++) {
    const fatia = seeded.slice(pot * qtdGrupos, (pot + 1) * qtdGrupos);
    for (let i = fatia.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [fatia[i], fatia[j]] = [fatia[j], fatia[i]];
    }
    fatia.forEach((id, gi) => grupos[gi].push(id));
  }
  return grupos;
}

/** Próxima potência de 2 >= n. */
function proximaPot2(n: number): number {
  let p = 1;
  while (p < n) p *= 2;
  return p;
}

/**
 * Ordem de SLOTS do chaveamento (índices de seed) para N = potência de 2. Slots adjacentes são
 * confrontos: o campeão-seed (0) fica no topo, o vice (1) na metade de baixo, e assim por diante —
 * de modo que os melhores seeds só se cruzem nas fases finais (seeding clássico de bracket).
 * Ex.: N=8 → [0,7,3,4,1,6,2,5] → confrontos (0×7)(3×4)(1×6)(2×5).
 */
function ordemBracket(N: number): number[] {
  let arr = [0];
  while (arr.length < N) {
    const len = arr.length;
    const next: number[] = [];
    for (const x of arr) { next.push(x); next.push(len * 2 - 1 - x); }
    arr = next;
  }
  return arr;
}

function mkTie(ligaId: string, estagioId: string, mandante: string, visitante: string, rodada: number): Partida {
  return {
    id: `par-${Math.random().toString(36).substring(2, 9)}`,
    ligaId, estagioId, rodada, data: null,
    mandanteId: mandante, visitanteId: visitante,
    golsMandante: null, golsVisitante: null, jogada: false,
  };
}
function mkBye(ligaId: string, estagioId: string, timeId: string, rodada: number): Partida {
  return {
    id: `bye-${Math.random().toString(36).substring(2, 9)}`,
    ligaId, estagioId, rodada, data: null,
    mandanteId: timeId, visitanteId: timeId,
    golsMandante: 0, golsVisitante: 0, jogada: true, bye: true,
  };
}

/**
 * 1ª RODADA de um mata-mata: monta um CHAVEAMENTO FIXO e semeado (bracket). Os times já vêm
 * ordenados por seed (classificação de grupos/liga ou força). Preenche a chave até a próxima
 * potência de 2 com "fantasmas" — os seeds do topo que caem contra fantasma recebem BYE. As
 * partidas são emitidas NA ORDEM DOS SLOTS do bracket, de modo que as rodadas seguintes possam
 * emparelhar vizinhos e o time percorra um caminho previsível até a final.
 */
export function gerarConfrontosMataMata(
  ligaId: string,
  estagioId: string,
  timesIds: string[],
  rodadaInicial: number,
  idaVolta: boolean,
  // Quando a chave NÃO vem de uma classificação significativa (torneio só de mata-mata), embaralha
  // os seeds antes de semear o bracket — sorteio de chave. A estrutura do bracket permanece FIXA.
  sortearPotes: boolean = false,
): Partida[] {
  const partidas: Partida[] = [];
  const n = timesIds.length;
  if (n < 2) return partidas;

  const seeds = [...timesIds];
  if (sortearPotes) {
    for (let i = seeds.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [seeds[i], seeds[j]] = [seeds[j], seeds[i]];
    }
  }

  const N = proximaPot2(n);
  const slots = ordemBracket(N);
  // Emparelha slots adjacentes na ordem do bracket. Índice de seed >= n é "fantasma" → o time real
  // do confronto recebe bye.
  for (let i = 0; i < N; i += 2) {
    const si = slots[i];
    const sj = slots[i + 1];
    const a = si < n ? seeds[si] : null; // seed menor = mais forte → mandante da ida
    const b = sj < n ? seeds[sj] : null;
    if (a && b) {
      partidas.push(mkTie(ligaId, estagioId, a, b, rodadaInicial));
      if (idaVolta) partidas.push(mkTie(ligaId, estagioId, b, a, rodadaInicial + 1));
    } else if (a || b) {
      partidas.push(mkBye(ligaId, estagioId, (a ?? b)!, rodadaInicial));
    }
  }
  return partidas;
}

/**
 * PRÓXIMA RODADA do mesmo estágio mata-mata: recebe os vencedores JÁ NA ORDEM DO CHAVEAMENTO e
 * emparelha vizinhos (vencedor 0 × vencedor 1, 2 × 3, …) — preserva o bracket, sem re-sortear por
 * overall. Se sobrar ímpar (não deve ocorrer após a 1ª rodada), o último recebe bye.
 */
export function gerarProximaRodadaBracket(
  ligaId: string,
  estagioId: string,
  vencedoresOrdenados: string[],
  rodadaInicial: number,
  idaVolta: boolean,
): Partida[] {
  const partidas: Partida[] = [];
  const w = vencedoresOrdenados;
  let i = 0;
  for (; i + 1 < w.length; i += 2) {
    partidas.push(mkTie(ligaId, estagioId, w[i], w[i + 1], rodadaInicial));
    if (idaVolta) partidas.push(mkTie(ligaId, estagioId, w[i + 1], w[i], rodadaInicial + 1));
  }
  if (i < w.length) partidas.push(mkBye(ligaId, estagioId, w[i], rodadaInicial));
  return partidas;
}

export function gerarCalendarioEstagioLiga(
  ligaId: string,
  estagioId: string,
  timesIds: string[],
  idaVolta: boolean,
  qtdRodadasLimite?: number,
): Partida[] {
  let matches = gerarCalendarioRoundRobin(ligaId, timesIds);

  // Set the estagioId on matches
  matches = matches.map((p) => ({ ...p, estagioId }));

  const numTeams = timesIds.length % 2 === 0 ? timesIds.length : timesIds.length + 1;
  const rodadasIda = numTeams - 1;

  if (!idaVolta) {
    matches = matches.filter((p) => p.rodada <= rodadasIda);
  }

  if (qtdRodadasLimite && qtdRodadasLimite > 0) {
    matches = matches.filter((p) => p.rodada <= qtdRodadasLimite);
  }

  return matches;
}

export function gerarPartidasDoEstagio(
  ligaId: string,
  estagio: Estagio,
  timesIds: string[],
  rodadaInicial: number = 1,
  // Repassado ao mata-mata: sorteio em potes na 1ª rodada quando a chave não vem de liga/grupos.
  sortearPotes: boolean = false,
): Partida[] {
  if (timesIds.length < 2) return [];

  if (estagio.formato === 'Liga') {
    const partidas = gerarCalendarioEstagioLiga(
      ligaId,
      estagio.id,
      timesIds,
      estagio.idaVolta,
      estagio.qtdRodadas,
    );
    return partidas.map((p) => ({ ...p, rodada: p.rodada + rodadaInicial - 1 }));
  }

  // Fallback dinâmico: Grupos com menos de 3 times não forma grupo → vira mata-mata.
  if (estagio.formato === 'Grupos' && timesIds.length < 3) {
    return gerarConfrontosMataMata(ligaId, estagio.id, timesIds, rodadaInicial, estagio.idaVolta, sortearPotes);
  }

  if (estagio.formato === 'Grupos') {
    const grupos = dividirEmGrupos(timesIds, estagio.qtdGrupos);
    const todasPartidas: Partida[] = [];

    grupos.forEach((grupoTimes) => {
      if (grupoTimes.length >= 2) {
        const gpPartidas = gerarCalendarioEstagioLiga(
          ligaId,
          estagio.id,
          grupoTimes,
          estagio.idaVolta,
          0,
        );
        todasPartidas.push(...gpPartidas);
      }
    });

    return todasPartidas.map((p) => ({ ...p, rodada: p.rodada + rodadaInicial - 1 }));
  }

  if (estagio.formato === 'MataMata') {
    return gerarConfrontosMataMata(
      ligaId,
      estagio.id,
      timesIds,
      rodadaInicial,
      estagio.idaVolta,
      sortearPotes,
    );
  }

  return [];
}

/** Folga ideal (dias de descanso) entre dois jogos de um mesmo time. */
const DESCANSO_IDEAL = 2;
/**
 * Cadência-alvo entre rodadas (inclui ida/volta de mata-mata, que são tratadas como
 * 2 partidas distintas): rodadas ficam ~1 semana umas das outras, espalhando os jogos
 * pela temporada. A folga só cai abaixo disso quando o time tem agenda muito cheia.
 */
const GAP_RODADA = 7;

/**
 * Atribui datas às partidas, SEMPRE dentro do ano/período da competição — nunca transborda para
 * o ano seguinte. Monta a lista de dias PERMITIDOS (mesesValidos) de `dataInicio` até o último
 * dia do maior mês permitido do ano e distribui as rodadas por essa janela com um passo-alvo de
 * ~1 semana (`GAP_RODADA`), COMPRIMINDO o passo quando o período é curto demais para caber todas
 * as rodadas. Cada rodada cai no 1º dia livre a partir do seu alvo (respeitando `descansoIdeal`
 * dias de folga por time; relaxa 2 → 1 → 0 se o calendário estiver cheio). A ocupação é
 * compartilhada entre competições, evitando que um mesmo time jogue duas vezes no mesmo dia.
 */
export function atribuirDatasAsPartidas(
  partidas: Partida[],
  dataInicioStr: string,
  ocupacaoGlobal: Map<string, Set<string>>,
  descansoIdeal: number = DESCANSO_IDEAL,
  // Meses permitidos (período da temporada). Datas fora desses meses são puladas — ex.: uma liga
  // nível 4 não agenda em Jul (data FIFA) nem em Dez (fim).
  mesesValidos?: Set<number>,
  // Opções de janela:
  //  • `anoTemporada`   — fixa o ano-calendário da temporada; a janela NUNCA cruza para o ano
  //                       seguinte, mesmo que `dataInicio` tenha estourado (transição perto de 31/Dez);
  //  • `permitirDezembro` — libera Dez como TRANSBORDO (estágios finais/playoffs que não cabem nos
  //                       meses regulares ficam em Dez, dentro do ano, em vez de escorregar p/ o ano seguinte);
  //  • `dataFimMax`     — encurta o fim da janela para RESERVAR o final da temporada aos estágios
  //                       seguintes (best-effort: ignorado se o estágio não couber na janela reduzida).
  opts?: { anoTemporada?: number; permitirDezembro?: boolean; dataFimMax?: string },
): void {
  const roundMap = new Map<number, Partida[]>();
  partidas.forEach((p) => {
    if (p.bye) return; // byes não ocupam data
    const list = roundMap.get(p.rodada) || [];
    list.push(p);
    roundMap.set(p.rodada, list);
  });

  const sortedRounds = Array.from(roundMap.keys()).sort((a, b) => a - b);
  if (sortedRounds.length === 0) return;

  const marcar = (timeId: string, dStr: string) => {
    if (!ocupacaoGlobal.has(timeId)) ocupacaoGlobal.set(timeId, new Set());
    ocupacaoGlobal.get(timeId)!.add(dStr);
  };

  // Dia dentro de um mês permitido pelo período da temporada? (Dez é liberado como transbordo
  // quando `permitirDezembro`, para os estágios finais que não cabem nos meses regulares.)
  const diaPermitido = (dStr: string): boolean => {
    if (!mesesValidos) return true;
    const mes = fromISO(dStr).getMonth();
    return mesesValidos.has(mes) || (opts?.permitirDezembro === true && mes === 11);
  };

  // Há jogo do time a no máximo `folga` dias de `dStr`? (folga=0 → só mesmo dia)
  const conflitaComFolga = (timeId: string, dStr: string, folga: number): boolean => {
    const set = ocupacaoGlobal.get(timeId);
    if (!set) return false;
    for (let off = -folga; off <= folga; off++) {
      if (set.has(addDias(dStr, off))) return true;
    }
    return false;
  };

  // Janela SEMPRE dentro do ano-calendário da temporada (NUNCA cruza p/ o ano seguinte). O ano é
  // fixado por `anoTemporada` quando informado — assim, mesmo que `dataInicio` tenha estourado o ano
  // (transição de estágio perto de 31/Dez), a janela é grampeada de volta ao ano da temporada.
  const ano = opts?.anoTemporada ?? fromISO(dataInicioStr).getFullYear();
  const fimAno = toISO(new Date(ano, 11, 31)); // 31/Dez do ano da temporada
  const inicio = dataInicioStr > fimAno ? fimAno : dataInicioStr; // início nunca passa de 31/Dez

  // Fim "duro": último dia do maior mês permitido, ou 31/Dez se Dez estiver liberado (transbordo).
  const ultimoMes = mesesValidos && mesesValidos.size > 0 ? Math.max(...mesesValidos) : 11;
  const fimPreferido = opts?.permitirDezembro ? fimAno : toISO(new Date(ano, ultimoMes + 1, 0));
  const fimDuro = fimPreferido > fimAno ? fimAno : fimPreferido;

  const construirSlots = (fim: string): string[] => {
    const out: string[] = [];
    for (let d = inicio; d <= fim; d = addDias(d, 1)) if (diaPermitido(d)) out.push(d);
    return out;
  };

  // Reserva de cauda (best-effort): usa `dataFimMax` só se o estágio ainda couber na janela reduzida
  // — assim reservamos o fim da temporada aos estágios seguintes SEM nunca comprimir demais o atual.
  let slots: string[] = [];
  if (opts?.dataFimMax && opts.dataFimMax >= inicio && opts.dataFimMax < fimDuro) {
    const reduzido = construirSlots(opts.dataFimMax);
    if (reduzido.length >= sortedRounds.length) slots = reduzido;
  }
  if (slots.length === 0) slots = construirSlots(fimDuro);
  if (slots.length === 0) slots.push(inicio); // período já passou → agenda no início (sem ir p/ o ano seguinte)
  const lastIdx = slots.length - 1;
  const fimJanela = slots[lastIdx] ?? fimDuro; // último dia da janela permitida (respeita dataFimMax)

  // Passo-alvo (em dias permitidos) entre rodadas: ~1 semana, COMPRIMIDO se o período for curto
  // demais p/ caber todas as rodadas — assim as rodadas se espalham pela janela.
  const passo = sortedRounds.length <= 1
    ? 0
    : Math.min(GAP_RODADA, Math.floor(lastIdx / (sortedRounds.length - 1)));

  // Acha a 1ª data >= `fromDay` (dia a dia, DENTRO DO ANO) em que NENHUM time da rodada tem jogo
  // colado. Relaxa o descanso 2→1→0 dentro do período permitido; se o período se esgotar, TRANSBORDA
  // para os dias seguintes do ano (qualquer mês) — mas SEMPRE evitando colocar 2 jogos do mesmo time
  // no mesmo dia. É isto que elimina o empilhamento de várias rodadas num único dia.
  const acharDia = (fromDay: string, teams: string[]): string => {
    for (let folga = descansoIdeal; folga >= 0; folga--) {
      for (let d = fromDay; d <= fimJanela; d = addDias(d, 1)) {
        if (!diaPermitido(d)) continue;
        if (!teams.some((t) => conflitaComFolga(t, d, folga))) return d;
      }
    }
    // Transbordo dentro do ano (aceita qualquer mês), ainda sem permitir mesmo-dia (folga 0).
    for (let d = fromDay > fimJanela ? fromDay : addDias(fimJanela, 1); d <= fimAno; d = addDias(d, 1)) {
      if (!teams.some((t) => conflitaComFolga(t, d, 0))) return d;
    }
    return fromDay > fimAno ? fimAno : fromDay; // sem espaço no ano (extremo)
  };

  let prevDay = '';
  sortedRounds.forEach((roundNum, i) => {
    const roundPartidas = roundMap.get(roundNum)!;
    const teams = roundPartidas.flatMap((p) => [p.mandanteId, p.visitanteId]);
    // Alvo distribuído pela janela; a busca sempre começa DEPOIS da rodada anterior (datas crescentes).
    let fromDay = slots[Math.max(0, Math.min(lastIdx, i * passo))] ?? inicio;
    if (prevDay && fromDay <= prevDay) fromDay = addDias(prevDay, 1);

    const escolhida = acharDia(fromDay, teams);
    roundPartidas.forEach((p) => {
      p.data = escolhida;
      marcar(p.mandanteId, escolhida);
      marcar(p.visitanteId, escolhida);
    });
    prevDay = escolhida;
  });
}

/**
 * PREVISÃO EXATA da data da próxima rodada de um estágio: replica byte a byte o agendamento
 * real de `processarTransicaoEstagios` (mesmo GAP_RODADA, mesma ocupação global, mesmos meses
 * permitidos, mesmo transbordo de dezembro) usando uma rodada SINTÉTICA com os times
 * envolvidos. Como todas as partidas de uma rodada recebem a MESMA data, o resultado é a
 * data real que o scheduler escolherá quando a fase for gerada.
 */
export function calcularDataProximaRodada(
  liga: Liga,
  todasPartidas: Partida[],
  timesDaRodada: string[],
  ultimaDataEstagio: string,
  anoTemporada: number,
  // Datas extras já "reservadas" por previsões anteriores (para encadear fases futuras).
  ocupacaoExtra?: Map<string, Set<string>>,
): string {
  const ids = timesDaRodada.length >= 2 ? timesDaRodada : [...timesDaRodada, 'previsao-x'];
  const fake: Partida[] = [];
  for (let i = 0; i + 1 < ids.length; i += 2) {
    fake.push({
      id: `prev-${i}`, ligaId: liga.id, rodada: 1, data: null,
      mandanteId: ids[i], visitanteId: ids[i + 1],
      golsMandante: null, golsVisitante: null, jogada: false,
    });
  }
  if (ids.length % 2 === 1) {
    fake.push({
      id: 'prev-impar', ligaId: liga.id, rodada: 1, data: null,
      mandanteId: ids[ids.length - 1], visitanteId: ids[0],
      golsMandante: null, golsVisitante: null, jogada: false,
    });
  }

  // Ocupação global real (idêntica à usada na transição) + reservas de previsões anteriores.
  const ocupacao = new Map<string, Set<string>>();
  const marcar = (tid: string, d: string) => {
    if (!ocupacao.has(tid)) ocupacao.set(tid, new Set());
    ocupacao.get(tid)!.add(d);
  };
  todasPartidas.forEach((p) => {
    if (!p.data) return;
    marcar(p.mandanteId, p.data);
    marcar(p.visitanteId, p.data);
  });
  ocupacaoExtra?.forEach((datas, tid) => datas.forEach((d) => marcar(tid, d)));

  atribuirDatasAsPartidas(fake, addDias(ultimaDataEstagio, GAP_RODADA), ocupacao, DESCANSO_IDEAL, mesesDaLiga(liga), {
    anoTemporada,
    permitirDezembro: transbordoDezembro(liga),
  });
  return fake[0]?.data ?? addDias(ultimaDataEstagio, GAP_RODADA);
}

/**
 * REPARO de saves travados: reancora para dezembro do ano da temporada as partidas NÃO jogadas que
 * ficaram agendadas para um ano POSTERIOR (bug antigo do agendamento, que empurrava estágios finais
 * para o ano seguinte e deixava a temporada sem como fechar). As datas partem do dia seguinte à data
 * atual (nunca no passado, para o motor conseguir simulá-las), espalhando 1 por dia até 31/Dez.
 */
export function repararPartidasForaDoAno(
  partidas: Partida[],
  anoTemporada: number,
  dataAtual: string,
): Partida[] {
  const fimAno = `${anoTemporada}-12-31`;
  const forasIdx: number[] = [];
  partidas.forEach((p, i) => {
    if (!p.jogada && !p.bye && p.data && fromISO(p.data).getFullYear() > anoTemporada) forasIdx.push(i);
  });
  if (forasIdx.length === 0) return partidas;

  // Preserva a ordem relativa (data, rodada) para não inverter ida/volta nem fases de mata-mata.
  forasIdx.sort((a, b) => {
    const pa = partidas[a], pb = partidas[b];
    return pa.data! < pb.data! ? -1 : pa.data! > pb.data! ? 1 : pa.rodada - pb.rodada;
  });

  const out = partidas.slice();
  let ancora = addDias(dataAtual, 1);
  if (ancora > fimAno) ancora = fimAno;
  for (const i of forasIdx) {
    out[i] = { ...out[i], data: ancora };
    ancora = ancora < fimAno ? addDias(ancora, 1) : fimAno;
  }
  return out;
}

/** Estimativa de quantos times avançam de um estágio (para dimensionar as fases seguintes). */
function timesQueAvancam(est: Estagio, nEntrando: number): number {
  if (est.formato === 'Grupos') {
    const porGrupo = est.classificamPorGrupo > 0
      ? est.classificamPorGrupo * Math.max(1, est.qtdGrupos)
      : (est.classificamProximo || Math.ceil(nEntrando / 2));
    return Math.max(1, Math.min(nEntrando, porGrupo));
  }
  if (est.formato === 'Liga') return Math.max(1, Math.min(nEntrando, est.classificamProximo || 1));
  // MataMata: saída p/ o próximo estágio (campeão, ou classificamProximo).
  return Math.max(1, est.classificamProximo || 1);
}

/**
 * Quantos times DISTINTOS uma copa comporta numa edição — o teto do `timesIds`.
 *
 * Não é a soma das vagas de todos os estágios: a maior parte das vagas de um estágio é ocupada por
 * quem AVANÇOU do anterior, não por gente nova. Só conta como entrada nova o que sobra
 * (`vagas − quem avança do estágio anterior`). Ex.: Copa das Confederações = Grupos(8) +
 * MataMata(4, todos vindos dos grupos) → 8, e não 12 — era essa soma inflada que fazia o reparo
 * de meio de temporada aceitar em silêncio uma copa com 10 seleções.
 */
export function capacidadeDeEntrada(liga: Liga): number {
  const estagios = [...(liga.estagios ?? [])].sort((a, b) => a.ordem - b.ordem);
  if (estagios.length === 0) return 0;
  let total = 0;
  let avancamDoAnterior = 0;
  for (const est of estagios) {
    if (est.vagasDinamicas || est.vagas <= 0) return 0; // indeterminado → sem teto confiável
    total += Math.max(0, est.vagas - avancamDoAnterior);
    avancamDoAnterior = timesQueAvancam(est, est.vagas);
  }
  return total;
}

/** Estimativa do nº de RODADAS que um estágio ocupa (para reservar dias proporcionalmente na janela). */
function estimarRodadasEstagio(est: Estagio, nTimes: number): number {
  const iv = est.idaVolta ? 2 : 1;
  if (est.formato === 'MataMata') return Math.max(1, Math.ceil(Math.log2(Math.max(2, nTimes)))) * iv;
  if (est.formato === 'Grupos') {
    const g = Math.max(1, est.qtdGrupos || 1);
    const porGrupo = Math.max(2, Math.ceil(nTimes / g));
    return Math.max(1, porGrupo - 1) * iv;
  }
  return Math.max(1, nTimes - 1) * iv; // Liga
}

/** Prioridade de agendamento: copas antes de ligas; depois por nível (menor = mais importante). */
export function prioridadeAgendamento(l: Liga): number {
  const tipo = l.tipoCompeticao === 'copa' ? 0 : 1;
  return tipo * 10 + (l.nivel ?? 5);
}

export function escalonarTemporada(
  ligas: Liga[],
  ano: number,
  temporadaInicial: number,
): { partidas: Partida[]; canceladas: string[] } {
  const ligasOrdenadas = [...ligas].sort((a, b) => prioridadeAgendamento(a) - prioridadeAgendamento(b));
  const todasPartidas: Partida[] = [];
  const canceladas: string[] = [];
  const ocupacao = new Map<string, Set<string>>();

  ligasOrdenadas.forEach((liga) => {
    // Competição PERIÓDICA fora do ano-gatilho: fica DORMENTE — não é agendada nem cancelada
    // (só acumula classificados via montarCompeticoes até o ano em que realmente acontece).
    if (!ligaAconteceNaTemporada(liga, ano, temporadaInicial)) return;

    const timesIds = liga.timesIds ?? [];

    let estagio1 =
      liga.estagios && liga.estagios.length > 0
        ? [...liga.estagios].sort((a, b) => a.ordem - b.ordem)[0]
        : null;

    if (!estagio1) {
      estagio1 = {
        id: `est-default-${liga.id}`,
        nome: 'Campeonato',
        ordem: 0,
        formato: 'Liga',
        vagas: timesIds.length,
        classificamProximo: 0,
        idaVolta: true,
        ehFinal: true,
        qtdGrupos: 1,
        classificamPorGrupo: 0,
        qtdRodadas: 0,
      };
    }

    // Entrada escalonada: o 1º estágio usa apenas os times atribuídos a ele (copas com
    // entrada por fase); na ausência de atribuição, usa todos os times da liga.
    const stage1Teams = caparPorLimite(
      estagio1,
      liga.entradaEstagios?.find((e) => e.estagioId === estagio1!.id)?.timesIds ?? timesIds,
      liga.tipoCompeticao === 'copa',
    );

    // Mínimo de times para iniciar — senão a EDIÇÃO da competição é cancelada nesta temporada.
    if (!podeIniciarEstagio(estagio1, stage1Teams.length)) {
      // Competições legítimas que simplesmente não têm participantes ainda não "cancelam"
      // (ex.: copa que só será preenchida em temporadas futuras): só conta como cancelada se
      // havia ao menos 1 time tentando entrar.
      if (stage1Teams.length >= 1) canceladas.push(liga.id);
      return;
    }

    // 1º estágio mata-mata (torneio só de mata-mata ou fase inicial): sorteia em potes, pois a
    // chave não vem de uma classificação de liga/grupos.
    const gpPartidas = gerarPartidasDoEstagio(
      liga.id,
      estagio1,
      stage1Teams,
      1,
      estagio1.formato === 'MataMata',
    );
    if (gpPartidas.length === 0) return;

    const dataInicio = toISO(new Date(ano, mesInicioDaLiga(liga), 1));

    // Reserva o FINAL da janela para os estágios SEGUINTES — de forma PROPORCIONAL ao nº de rodadas
    // que eles ocupam (não um bloco fixo). Assim uma fase de grupos longa (ex.: 12 jogos) usa quase
    // toda a pré-temporada e o mata-mata curto (ex.: 2 jogos) pega só as últimas semanas — em vez de
    // dividir "Jan p/ estágio 1, Fev p/ estágio 2" (o que comprimia demais o estágio 1).
    const estagiosOrd = [...(liga.estagios ?? [])].sort((a, b) => a.ordem - b.ordem);
    const idxAtual = Math.max(0, estagiosOrd.findIndex((e) => e.id === estagio1!.id));
    const rodadas1 = Math.max(1, new Set(gpPartidas.filter((p) => !p.bye).map((p) => p.rodada)).size);
    let nAvanca = timesQueAvancam(estagio1!, stage1Teams.length);
    let rodadasPosteriores = 0;
    for (let k = idxAtual + 1; k < estagiosOrd.length; k++) {
      rodadasPosteriores += estimarRodadasEstagio(estagiosOrd[k], nAvanca);
      nAvanca = timesQueAvancam(estagiosOrd[k], nAvanca);
    }

    let dataFimMax: string | undefined;
    if (rodadasPosteriores > 0) {
      const meses = mesesDaLiga(liga);
      const ultimoMes = meses.size > 0 ? Math.max(...meses) : 11;
      const fimJanela = toISO(new Date(ano, ultimoMes + 1, 0));
      const spanDias = Math.max(1, Math.round((fromISO(fimJanela).getTime() - fromISO(dataInicio).getTime()) / 86_400_000));
      const rTotal = rodadas1 + rodadasPosteriores;
      const reservaProporcional = Math.round((spanDias * rodadasPosteriores) / rTotal);
      const reservaMinima = rodadasPosteriores * 4; // ~4 dias por rodada posterior, no mínimo
      // Nunca reserva mais do que METADE da janela — o 1º estágio sempre fica com o grosso do período.
      const diasReserva = Math.min(Math.floor(spanDias / 2), Math.max(reservaProporcional, reservaMinima));
      dataFimMax = addDias(fimJanela, -Math.max(0, diasReserva));
    }
    atribuirDatasAsPartidas(gpPartidas, dataInicio, ocupacao, DESCANSO_IDEAL, mesesDaLiga(liga), {
      anoTemporada: ano,
      dataFimMax,
    });

    todasPartidas.push(...gpPartidas);
  });

  return { partidas: todasPartidas, canceladas };
}

/**
 * Monta os participantes das competições para a temporada:
 *  - Ligas normais mantêm seus times; **copas** (tipoCompeticao='copa') são resetadas.
 *  - Regras de ranking preenchem por faixa do ranking da temporada anterior (fallback overall),
 *    cada regra entrando no estágio configurado (entrada escalonada).
 *  - Zonas de outras competições que apontam para esta (ligaDestinoId) também classificam times,
 *    no estágio destino da zona.
 * Devolve as ligas com `timesIds` e `entradaEstagios` recalculados. Competições sem regras,
 * sem zonas de entrada e que não sejam copa permanecem inalteradas.
 */
export function montarCompeticoes(
  ligas: Liga[],
  partidas: Partida[],
  pontos: PontuacaoRanking[],
  temporada: number,
  times: Time[],
  paises: Pais[],
  temporadaInicial: number,
  selecoesMundo: Time[] = [],
  historico?: HistoricoTemporada[],
): Liga[] {
  // Índices únicos (o overall era buscado com times.find DENTRO de comparadores de sort —
  // O(times) por comparação; com 2000 times a virada de temporada custava dezenas de milhões
  // de varreduras). Partidas agrupadas por liga e o set de ligas que jogaram, uma vez só.
  const overallPorId = new Map([...times, ...selecoesMundo].map((t) => [t.id, t.overall ?? 60]));
  // Pool de candidatos por liga: seleções para competições de seleções; clubes para o resto.
  const poolDe = (liga: Liga) => (liga.competicaoSelecoes ? selecoesMundo : times);
  const overallDe = (id: string) => overallPorId.get(id) ?? 60;
  const partidasPorLiga = agruparPorLiga(partidas);
  const ligasComJogo = new Set<string>();
  for (const p of partidas) if (p.jogada) ligasComJogo.add(p.ligaId);
  // Ano-gatilho de cada competição (periodicidade). Regras de ranking só classificam no ano em
  // que a competição acontece; zonas continentais acumulam todo ano (ver abaixo).
  const ehGatilhoDe = (liga: Liga) => ligaAconteceNaTemporada(liga, temporada, temporadaInicial);

  // Pass 1 — roster PROJETADO de cada liga (times atuais + regras de ranking), sem zonas.
  // Necessário para que vagas do tipo "campeão de X" leiam o elenco já povoado de X.
  const rosterProj = new Map<string, string[]>();
  const capacidadeDestino = (liga: Liga, estId: string | null): number => {
    const est = [...(liga.estagios ?? [])].sort((a, b) => a.ordem - b.ordem);
    const alvo = estId ? est.find((e) => e.id === estId) : est[0];
    // Estágio dinâmico: capacidade = limite (se houver) ou ilimitada (traz todos os candidatos).
    if (alvo?.vagasDinamicas) return (alvo.limiteVagas ?? 0) > 0 ? alvo.limiteVagas! : Infinity;
    return alvo?.vagas ?? 0;
  };
  for (const liga of ligas) {
    const ids = new Set<string>();
    const isCopa = liga.tipoCompeticao === 'copa';
    const acumula = isCopa && periodicidadeDeLiga(liga) > 1;
    // Ligas mantêm o roster; copas periódicas (mid-ciclo) mantêm os já ACUMULADOS.
    if (!isCopa) liga.timesIds.forEach((t) => ids.add(t));
    else if (acumula) liga.timesIds.forEach((t) => ids.add(t));
    // Regras de ranking só entram no ANO-GATILHO da competição — 
    // MAS se estamos no ano de início do save, precisamos projetar as regras de ranking 
    // de TODAS as ligas para servir de fallback de zonas de classificação!
    if (ehGatilhoDe(liga) || temporada === temporadaInicial) {
      for (const regra of liga.regrasRanking ?? []) {
        const cand = filtrarCandidatosRegra(poolDe(liga), ligas, paises, regra);
        const rk = rankingParaClassificacao(pontos, temporada, cand, regra.temporadasRanking, janelaDaRegra(regra));
        const ini = Math.max(1, regra.rankInicio) - 1;
        // ateLimite: projeta até a capacidade do estágio (estimativa p/ vagas "campeão de X").
        const fim = regra.ateLimite ? ini + capacidadeDestino(liga, regra.estagioDestinoId) : regra.rankFim;
        rk.slice(ini, fim).forEach((r) => ids.add(r.timeId));
      }
    }
    rosterProj.set(liga.id, [...ids]);
  }

  // Pass 1b — propaga entradas por ZONA (qualificação) para o roster projetado. Sem isso, uma copa
  // continental preenchida por ZONAS de ligas domésticas fica com roster projetado VAZIO no 1º ano
  // do save (nenhum jogo disputado) — e o "campeão do continental" que a zona do INTERCONTINENTAL
  // tenta ler some, jogando os grandes (Real/PSG/City) na fase de segurança/classificatória por
  // overall. Iteramos para atravessar a cadeia doméstico → continental → intercontinental, sempre
  // por OVERALL (fallback do início de save). Espelha o filtro do mapa: só ADICIONA quando o destino
  // é copa ou a zona é continental (mantemNaLiga); zonas de promoção/rebaixamento (liga, !mantemNaLiga)
  // NÃO entram aqui (senão inchariam as ligas no início).
  const projPorOverall = (id: string) => [...(rosterProj.get(id) ?? [])].sort((a, b) => overallDe(b) - overallDe(a));
  for (let passe = 0; passe < 4; passe++) {
    let mudou = false;
    for (const dest of ligas) {
      const destEhCopa = dest.tipoCompeticao === 'copa';
      const set = new Set(rosterProj.get(dest.id) ?? []);
      const antes = set.size;
      for (const src of ligas) {
        if (src.id === dest.id) continue;
        for (const zona of src.zonasClassificacao ?? []) {
          if (zona.ligaDestinoId !== dest.id) continue;
          // Só COPAS recebem times por zona no início do save. Uma zona liga→liga é sempre
          // promoção/rebaixamento (um time não pode jogar em DUAS ligas ao mesmo tempo) — ela só
          // MOVE os times no rollover, nunca os DUPLICA na divisão de destino.
          if (!destEhCopa) continue;
          const ordem = projPorOverall(src.id);
          const ini = Math.max(1, zona.posicaoInicio) - 1;
          for (let i = ini; i < zona.posicaoFim && i < ordem.length; i++) set.add(ordem[i]);
        }
      }
      if (set.size !== antes) { rosterProj.set(dest.id, [...set]); mudou = true; }
    }
    if (!mudou) break;
  }

  // Ordenação de cada liga-fonte (para resolver vagas tipo "campeão de X"):
  //  - se houve jogos na temporada que encerra, usa a CLASSIFICAÇÃO sobre os times que
  //    REALMENTE jogaram (não o roster novo pós-promoção/rebaixamento — senão o
  //    calcularTabela ignoraria jogos contra rebaixados e daria campeão errado);
  //  - senão (início do save), ordena o roster projetado por OVERALL.
  const ordemFonte = new Map<string, string[]>();
  for (const liga of ligas) {
    const ps = (partidasPorLiga.get(liga.id) ?? []).filter((p) => p.jogada);
    if (ps.length > 0) {
      const participantes = [...new Set(ps.flatMap((p) => [p.mandanteId, p.visitanteId]))];
      const cf = classificacaoFinal({ ...liga, timesIds: participantes }, ps, times);
      ordemFonte.set(liga.id, cf.map((c) => c.timeId));
    } else {
      let recuperado = false;
      if (historico) {
        const histLiga = historico.filter((h) => h.ligaId === liga.id).sort((a, b) => b.temporada - a.temporada)[0];
        if (histLiga && histLiga.classificacao && histLiga.classificacao.length > 0) {
          ordemFonte.set(liga.id, histLiga.classificacao.map((c) => c.timeId));
          recuperado = true;
        }
      }
      if (!recuperado) {
        ordemFonte.set(liga.id, [...(rosterProj.get(liga.id) ?? [])].sort((a, b) => overallDe(b) - overallDe(a)));
      }
    }
  }

  return ligas.map((liga) => {
    const estagiosOrd = [...(liga.estagios ?? [])].sort((a, b) => a.ordem - b.ordem);
    const stage1Id = estagiosOrd[0]?.id ?? `est-default-${liga.id}`;
    const isCopa = liga.tipoCompeticao === 'copa';
    const regras = liga.regrasRanking ?? [];

    // ── Competição PERIÓDICA (N > 1): acumula classificados a cada temporada e só reseta depois
    // que a edição roda. Regras de ranking só entram no ano-gatilho; zonas acumulam todo ano.
    const ehGatilho = ehGatilhoDe(liga);
    const acumula = isCopa && periodicidadeDeLiga(liga) > 1;
    // Para qual edição estamos acumulando agora. Enquanto o alvo NÃO muda, o elenco é preservado
    // e as zonas somam; quando o ciclo vira, o elenco do ciclo anterior é descartado.
    //
    // Isto substitui o antigo `rodouTemporadaAnterior = ligasComJogo.has(liga.id)`, que lia o array
    // `partidas` — substituído inteiro a cada virada de temporada. Com aquele critério, "esta copa
    // já rodou?" só era respondível na ÚNICA virada logo após a edição; perdida essa janela, o
    // elenco jamais era limpo e cada ciclo se somava ao anterior. Como `edicaoAlvo` é persistido na
    // liga, o reset é auto-corretivo: saves já corrompidos (alvo ausente ou de um ciclo velho) se
    // limpam sozinhos na próxima virada.
    const edicaoAlvo = proximaEdicaoDaLiga(liga, temporada, temporadaInicial);
    const resetPeriodica = temporada <= temporadaInicial || liga.edicaoAlvo !== edicaoAlvo;

    const fonteOrdenada = (src: Liga): string[] => ordemFonte.get(src.id) ?? [];

    // Vagas que apontam para esta competição: zonas de outras ligas + regras de ranking próprias.
    // `noSubstituir`: a vaga adiciona EXATAMENTE os times das posições [ini,fim] — se já estiverem
    // classificados, o slot NÃO é substituído pelo próximo (evita o vice entrar no lugar do campeão
    // numa copa acumulativa, onde o campeão pode já estar no roster de uma edição anterior).
    type Vaga = { estId: string | null; fonte: string[]; ini: number; fim: number; noSubstituir?: boolean };
    const vagas: Vaga[] = [];
    // Regras "até o limite" (preenchem o restante do estágio) — processadas por último.
    type VagaLimite = { estId: string | null; fonte: string[]; ini: number };
    const vagasAteLimite: VagaLimite[] = [];
    // Uma zona ADICIONA times ao destino (qualificação) quando o destino é uma COPA
    // (copas resetam e são repreenchidas por classificados a cada temporada) OU quando
    // mantemNaLiga=true (vaga continental). Zona para uma LIGA com mantemNaLiga=false é
    // promoção/rebaixamento: NÃO adiciona aqui (só MOVE times no fim da temporada/rollover),
    // senão os promovidos/rebaixados inchariam as ligas no início (ex.: Série A com 24).
    const destEhCopa = isCopa;
    // Copa periódica ACUMULA campeões ao longo dos anos. Ela só pode acumular campeões REAIS
    // (de competições que efetivamente jogaram a temporada que encerra) — nunca o "campeão
    // projetado por overall" que o fallback usaria no início do save (senão o 1º ciclo somaria
    // 1 time fantasma por continental, inflando a 1ª edição).
    const srcJogou = (src: Liga) => ligasComJogo.has(src.id);
    for (const src of ligas) {
      for (const zona of src.zonasClassificacao ?? []) {
        if (zona.ligaDestinoId !== liga.id) continue;
        // Só COPAS recebem times por zona. Zona liga→liga = promoção/rebaixamento (um time nunca
        // joga em 2 ligas ao mesmo tempo): só MOVE no rollover, nunca DUPLICA aqui.
        if (!destEhCopa) continue;
        // Só usa o fallback (fonteOrdenada) se a competição de destino estiver de fato ativada (ehGatilho) 
        // nesta temporada, e for a primeira temporada do save. Se a de destino for dormente, 
        // ela NÃO deve receber times por fallback (pois os campeonatos de origem jogarão nos anos seguintes 
        // acumulando os campeões reais).
        const usarFallback = temporada === temporadaInicial && ehGatilho;
        const fonte = (acumula && !srcJogou(src) && !usarFallback) ? [] : fonteOrdenada(src);
        // Numa copa ACUMULATIVA a zona classifica o time da posição (o campeão daquela edição):
        // se ele já entrou (repetiu o título / já acumulado), NÃO cede a vaga ao vice.
        vagas.push({ estId: zona.estagioDestinoId, fonte, ini: zona.posicaoInicio, fim: zona.posicaoFim, noSubstituir: acumula });
      }
    }
    // Regras de ranking desta competição só classificam no ANO-GATILHO (na temporada em que a
    // competição periódica realmente acontece). Para N = 1 (padrão), ehGatilho é sempre true.
    if (ehGatilho) {
      for (const regra of regras) {
        const candidatos = filtrarCandidatosRegra(poolDe(liga), ligas, paises, regra);
        const ranking = rankingParaClassificacao(pontos, temporada, candidatos, regra.temporadasRanking, janelaDaRegra(regra));
        if (regra.ateLimite) {
          vagasAteLimite.push({ estId: regra.estagioDestinoId, fonte: ranking.map((r) => r.timeId), ini: regra.rankInicio });
        } else {
          vagas.push({ estId: regra.estagioDestinoId, fonte: ranking.map((r) => r.timeId), ini: regra.rankInicio, fim: regra.rankFim });
        }
      }
    }

    if (!isCopa && vagas.length === 0 && vagasAteLimite.length === 0) return liga;

    // Teto de cada estágio. Numa COPA, nenhum estágio pode receber mais times do que tem vagas —
    // antes o excesso era aceito aqui e só cortado lá na frente por `caparPorLimite`, com um
    // `slice(0, vagas)` na ORDEM DO ARRAY: os acumulados vinham primeiro e os classificados
    // legítimos eram descartados em silêncio. Agora o excesso é impossível por construção.
    const tetoEstagio = new Map<string, number>();
    for (const est of estagiosOrd) {
      const teto = est.vagasDinamicas
        ? ((est.limiteVagas ?? 0) > 0 ? est.limiteVagas! : Infinity)
        : (est.vagas > 0 ? est.vagas : Infinity);
      tetoEstagio.set(est.id, teto);
    }

    const entrada = new Map<string, Set<string>>();
    const jaAdicionados = new Set<string>();
    const addUnico = (estId: string | null, timeId: string): boolean => {
      if (jaAdicionados.has(timeId)) return false; // evita duplicatas no campeonato
      const id = estId ?? stage1Id;
      // Ligas mantêm todos os seus times (o roster é gerido por promoção/rebaixamento) — o teto
      // vale só para copas, onde as vagas são o formato da competição.
      if (isCopa && (entrada.get(id)?.size ?? 0) >= (tetoEstagio.get(id) ?? Infinity)) return false;
      jaAdicionados.add(timeId);
      if (!entrada.has(id)) entrada.set(id, new Set());
      entrada.get(id)!.add(timeId);
      return true;
    };

    // Ligas mantêm seus times no 1º estágio; copas começam zeradas — EXCETO a copa periódica
    // fora de reset, que MANTÉM os classificados já acumulados nas temporadas anteriores.
    if (!isCopa) {
      liga.timesIds.forEach((t) => addUnico(stage1Id, t));
    } else if (acumula && !resetPeriodica) {
      const entradaPrev = liga.entradaEstagios ?? [];
      if (entradaPrev.length > 0) {
        for (const e of entradaPrev) for (const tid of e.timesIds) addUnico(e.estagioId, tid);
      } else {
        liga.timesIds.forEach((t) => addUnico(stage1Id, t));
      }
    }

    // Preenche cada vaga. Por padrão CASCATEIA: pula times já adicionados e pega o próximo da
    // fonte para completar a quantidade (ex.: campeão do BR que também é campeão da Copa do BR →
    // a 2ª vaga recebe o próximo melhor). Com `noSubstituir` (zona de copa acumulativa), adiciona
    // apenas os times das posições EXATAS, sem ceder a vaga do campeão já classificado ao vice.
    for (const vaga of vagas) {
      const iniIdx = Math.max(1, vaga.ini) - 1;
      if (vaga.noSubstituir) {
        for (let i = iniIdx; i < vaga.fim && i < vaga.fonte.length; i++) {
          addUnico(vaga.estId, vaga.fonte[i]);
        }
      } else {
        const count = Math.max(0, vaga.fim - vaga.ini + 1);
        let added = 0;
        for (let i = iniIdx; i < vaga.fonte.length && added < count; i++) {
          if (addUnico(vaga.estId, vaga.fonte[i])) added++;
        }
      }
    }

    // 🌍 AUTO-COMPLETAR das zonas (copa periódica com início defasado): se o save não viveu o
    // ciclo inteiro (anoInicio anterior ao começo do save), cada zona deixou de acumular
    // (N − anosVividos) classificados — edições que aconteceram "fora do save". Completa AGORA
    // puxando o ranking do ESCOPO da competição de ORIGEM da zona (estado > país > continente),
    // preservando a representatividade: 2 campeões africanos reais + 2 pelo ranking AFRICANO —
    // nunca europeus pelo ranking global (isso ficaria para a rede de segurança genérica abaixo).
    if (acumula && ehGatilho) {
      const anosPerdidos = periodicidadeDeLiga(liga) - anosAcumulados(liga, temporada, temporadaInicial);
      if (anosPerdidos > 0) {
        for (const src of ligas) {
          for (const zona of src.zonasClassificacao ?? []) {
            if (zona.ligaDestinoId !== liga.id) continue;
            const anoEdicao = temporada;
            const nDest = periodicidadeDeLiga(liga);
            const inicioCiclo = Math.max(anoEdicao - nDest, temporadaInicial);
            
            let edicoesPerdidas = 0;
            // Conta exatamente quantas edições da competição de origem ocorreriam nos anos perdidos
            for (let ano = anoEdicao - nDest; ano < inicioCiclo; ano++) {
              if (ligaAconteceNaTemporada(src, ano, 0)) {
                edicoesPerdidas++;
              }
            }

            let faltam = Math.max(0, zona.posicaoFim - zona.posicaoInicio + 1) * edicoesPerdidas;
            if (faltam <= 0) continue;
            const candidatos = filtrarCandidatosRegra(poolDe(liga), ligas, paises, {
              incluirCompeticoes: [], excluirCompeticoes: [],
              paises: src.paisId ? [src.paisId] : [],
              continentes: !src.paisId && src.continente ? [src.continente] : [],
              estados: src.estadoId ? [src.estadoId] : [],
            });
            const rk = rankingParaClassificacao(pontos, temporada, candidatos, undefined, 1);
            for (const r of rk) {
              if (faltam <= 0) break;
              if (addUnico(zona.estagioDestinoId, r.timeId)) faltam--;
            }
          }
        }
      }
    }

    // Por último: regras "até o limite" preenchem o que falta para o estágio bater a capacidade
    // (vagas), já descontando tudo que entrou antes (manuais + zonas + regras fixas).
    for (const vaga of vagasAteLimite) {
      const id = vaga.estId ?? stage1Id;
      const capacidade = capacidadeDestino(liga, vaga.estId);
      let faltam = Math.max(0, capacidade - (entrada.get(id)?.size ?? 0));
      for (let i = Math.max(1, vaga.ini) - 1; i < vaga.fonte.length && faltam > 0; i++) {
        if (addUnico(vaga.estId, vaga.fonte[i])) faltam--;
      }
    }

    // SEGURANÇA — completar até a capacidade: numa COPA cuja fase de entrada ficou ABAIXO das
    // vagas fixas (ex.: campeões continentais repetiram o título e a zona não cedeu vaga ao vice),
    // completa os slots que faltam com os melhores times NÃO classificados por ranking — para o
    // formato (grupos/mata-mata) ficar íntegro (8 grupos de 4 etc.), sem recorrer a vice-campeões.
    // Só no ANO em que a copa acontece e só quando há regras de classificação apontando p/ ela.
    if (isCopa && ehGatilho && (vagas.length > 0 || vagasAteLimite.length > 0)) {
      const est1 = estagiosOrd[0];
      if (est1 && !est1.vagasDinamicas && est1.vagas > 0) {
        let faltam = est1.vagas - (entrada.get(stage1Id)?.size ?? 0);
        if (faltam > 0) {
          const base = poolDe(liga);
          const escopo = liga.tamanho === 'Continental' && liga.continente
            ? base.filter((t) => t.paisId && paises.find((p) => p.id === t.paisId)?.continente === liga.continente)
            : base;
          const pool = rankingParaClassificacao(pontos, temporada, escopo, undefined, 1);
          for (const r of pool) {
            if (faltam <= 0) break;
            if (addUnico(stage1Id, r.timeId)) faltam--;
          }
        }
      }
    }

    const todos = new Set<string>();
    entrada.forEach((set) => set.forEach((id) => todos.add(id)));
    const entradaEstagios = [...entrada.entries()].map(([estagioId, set]) => ({
      estagioId,
      timesIds: [...set],
    }));

    // Carimba o ciclo a que este elenco pertence — é o que permite descartá-lo quando o ciclo virar.
    return { ...liga, timesIds: [...todos], entradaEstagios, edicaoAlvo };
  });
}

/**
 * Credita premiações (dinheiro no saldo + pontos de ranking) das competições que
 * já estão totalmente concluídas e ainda não foram premiadas nesta temporada.
 * Muta o saldo dos `times`; devolve os incrementos de ranking e as chaves premiadas.
 */
export function creditarCompeticoesConcluidas(
  partidas: Partida[],
  ligas: Liga[],
  times: Time[],
  ctx: { temporada: number; competicoesPremiadas: string[]; paises?: Pais[]; selecoes?: Time[] },
  // Só re-examina estas ligas (ver processarTransicaoEstagios). `undefined` = todas.
  ligasTocadas?: ReadonlySet<string>,
): {
  creditosRanking: { timeId: string; pontos: number }[];
  competicoesPremiadasNovas: string[];
  novasNoticias: string[];
} {
  const creditosRanking: { timeId: string; pontos: number }[] = [];
  const competicoesPremiadasNovas: string[] = [];
  const novasNoticias: string[] = [];
  const jaPremiada = new Set(ctx.competicoesPremiadas);

  // Índices únicos por chamada — esta função roda a cada passada de drenagem do dia, e o
  // filter/find por liga dentro do loop custava O(ligas × partidas) com bancos grandes.
  const timesPorId = new Map(times.map((t) => [t.id, t]));
  const partidasPorLiga = agruparPorLiga(partidas);

  for (const liga of ligas) {
    if (ligasTocadas && !ligasTocadas.has(liga.id)) continue;
    const chave = `${liga.id}-${ctx.temporada}`;
    if (jaPremiada.has(chave)) continue;

    const matchesLiga = partidasPorLiga.get(liga.id);
    if (!matchesLiga || matchesLiga.length === 0) continue;
    if (!matchesLiga.every((p) => p.jogada)) continue; // ainda não concluída

    const classFinal = classificacaoFinal(liga, partidas, times);
    if (classFinal.length === 0) continue;

    const { dinheiro, pontos } = creditarPremiacoes(liga, classFinal);
    dinheiro.forEach((val, timeId) => {
      const t = timesPorId.get(timeId);
      if (t) {
        t.saldo += val;
        lancar(t, 'premiacao', val); // registra no fechamento financeiro do mês
      }
    });
    pontos.forEach((val, timeId) => creditosRanking.push({ timeId, pontos: val }));

    competicoesPremiadasNovas.push(chave);
    const campeao = timesPorId.get(classFinal[0].timeId);
    if (campeao) novasNoticias.push(`🏆 ${campeao.nome} é campeão de ${liga.nome}!`);

    // 🏆 CONSAGRAÇÃO (Fase 10): título/final/semi rendem overall+potencial aos DECISIVOS, e a
    // Copa do Mundo coroa Estrelas/Ídolos — sempre dentro do déficit mundial (sem vaga, ninguém
    // é coroado). Seleções vivem fora de `times`, então entram pelo índice quando informadas.
    if (ctx.paises && ctx.paises.length > 0) {
      const elencosPorId = liga.competicaoSelecoes
        ? new Map((ctx.selecoes ?? []).map((sel) => [sel.id, sel]))
        : timesPorId;
      const universo = liga.competicaoSelecoes ? (ctx.selecoes ?? []) : times;
      const jogosDoTime = Math.max(1, matchesLiga.filter(
        (p) => p.mandanteId === classFinal[0].timeId || p.visitanteId === classFinal[0].timeId,
      ).length);
      novasNoticias.push(
        ...consagrarCompeticao(liga, classFinal, elencosPorId, ctx.paises, universo, jogosDoTime),
      );
    }
  }

  return { creditosRanking, competicoesPremiadasNovas, novasNoticias };
}

/** Agrupa as partidas por liga numa única passada (índice dos loops de transição/prêmio). */
function agruparPorLiga(partidas: Partida[]): Map<string, Partida[]> {
  const m = new Map<string, Partida[]>();
  for (const p of partidas) {
    const arr = m.get(p.ligaId);
    if (arr) arr.push(p);
    else m.set(p.ligaId, [p]);
  }
  return m;
}

export function processarTransicaoEstagios(
  partidas: Partida[],
  ligas: Liga[],
  times: Time[],
  dataAtual: string,
  // Só re-examina estas ligas (as que tiveram jogo agora): uma liga sem partida nova não pode
  // ter concluído um estágio. `undefined` = examina todas (1ª passada de um run/save carregado).
  ligasTocadas?: ReadonlySet<string>,
): { partidasAtualizadas: Partida[]; novasNoticias: string[]; canceladas: string[] } {
  const partidasResultado = [...partidas];
  const novasNoticias: string[] = [];
  const canceladas: string[] = [];

  // Índices únicos por chamada: esta função roda a cada passada de drenagem de TODO dia
  // simulado — refazer filter/find/varredura de elencos por liga era O(ligas × partidas × times).
  const timesPorId = new Map(times.map((t) => [t.id, t]));
  const overallOf = (id: string) => timesPorId.get(id)?.overall ?? 60;
  // LAZY: só varre os 2000+ elencos atrás de goleiros Paredão se algum mata-mata for decidido
  // nesta chamada (na maioria dos dias, nenhum é) — antes custava uma varredura completa por data.
  let bonusParedaoMemo: ((teamId: string) => number) | null = null;
  const bonusParedao = (teamId: string) => (bonusParedaoMemo ??= criarBonusParedao(times))(teamId);
  const partidasPorLiga = agruparPorLiga(partidasResultado);

  ligas.forEach((liga) => {
    if (ligasTocadas && !ligasTocadas.has(liga.id)) return;
    if (!liga.estagios || liga.estagios.length === 0) return;

    const estagios = [...liga.estagios].sort((a, b) => a.ordem - b.ordem);
    const matchesLiga = partidasPorLiga.get(liga.id) ?? [];
    if (matchesLiga.length === 0) return;

    // Find the last stage index that has matches scheduled
    let lastScheduledStageIdx = -1;
    for (let i = 0; i < estagios.length; i++) {
      const stage = estagios[i];
      if (matchesLiga.some((p) => p.estagioId === stage.id)) {
        lastScheduledStageIdx = i;
      }
    }

    if (lastScheduledStageIdx === -1) return;

    const activeStage = estagios[lastScheduledStageIdx];
    const stageMatches = matchesLiga.filter((p) => p.estagioId === activeStage.id);

    if (stageMatches.length === 0) return;

    const stageCompleted = stageMatches.every((p) => p.jogada);
    if (!stageCompleted) return;

    // Agenda novas partidas logo após a última data do estágio atual, sem conflitos.
    const agendarEPush = (novas: Partida[]) => {
      const datas = stageMatches.map((p) => p.data).filter((d): d is string => d !== null);
      const ultimaDataStr = datas.sort().pop() || dataAtual;
      const dataInicio = addDias(ultimaDataStr, GAP_RODADA);
      const ocupacao = new Map<string, Set<string>>();
      partidasResultado.forEach((p) => {
        if (!p.data) return;
        if (!ocupacao.has(p.mandanteId)) ocupacao.set(p.mandanteId, new Set());
        ocupacao.get(p.mandanteId)!.add(p.data);
        if (!ocupacao.has(p.visitanteId)) ocupacao.set(p.visitanteId, new Set());
        ocupacao.get(p.visitanteId)!.add(p.data);
      });
      // Estágios seguintes ficam SEMPRE no mesmo ano-calendário da temporada (derivado de `dataAtual`);
      // Dez só é transbordo para competições cuja janela alcança Nov (transbordoDezembro) — uma
      // competição de JULHO que não coube estica para Ago, nunca pula para Dez.
      atribuirDatasAsPartidas(novas, dataInicio, ocupacao, DESCANSO_IDEAL, mesesDaLiga(liga), {
        anoTemporada: fromISO(dataAtual).getFullYear(),
        permitirDezembro: transbordoDezembro(liga),
      });
      partidasResultado.push(...novas);
    };

    let qualifiedTeams: string[] = [];

    if (activeStage.formato === 'MataMata') {
      // Mata-mata multi-rodada: continua gerando rodadas dentro DO MESMO estágio até restar o número
      // alvo de times (1 se for final). CHAVEAMENTO FIXO: emparelha os vencedores NA ORDEM do bracket
      // (vizinhos), preservando o caminho — nunca re-sorteia os sobreviventes por overall.
      const { alive, maxRodada } = estadoMataMata(stageMatches, overallOf, bonusParedao);
      const target = activeStage.ehFinal ? 1 : Math.max(1, activeStage.classificamProximo || 1);

      if (alive.length > target && alive.length >= 2) {
        const vencedores = vencedoresEmOrdem(stageMatches, activeStage.idaVolta, overallOf, bonusParedao);
        const proxRodada = gerarProximaRodadaBracket(
          liga.id,
          activeStage.id,
          vencedores,
          maxRodada + 1,
          activeStage.idaVolta,
        );
        agendarEPush(proxRodada);
        novasNoticias.push(`📢 ${liga.nome} — ${nomeFaseMataMata(alive.length)} (${activeStage.nome})`);
        return; // aguarda a fase recém-criada ser jogada
      }
      qualifiedTeams = alive; // reduziu ao alvo → pode alimentar o próximo estágio
    } else if (activeStage.formato === 'Liga') {
      const teamsInStage = Array.from(new Set(stageMatches.flatMap((p) => [p.mandanteId, p.visitanteId])));
      const standings = calcularTabela(teamsInStage, stageMatches);
      const corte = activeStage.classificamProximo > 0 ? activeStage.classificamProximo : standings.length;
      qualifiedTeams = standings.slice(0, corte).map((s) => s.timeId);
    } else if (activeStage.formato === 'Grupos') {
      // Campeões de cada grupo + melhores colocados seguintes (regime geral/ímpar) ou top N por
      // grupo (regime par). Mesmo helper usado na exibição da tabela.
      const classificados = classificadosDeGrupos(stageMatches, activeStage.classificamPorGrupo, activeStage.classificamProximo);
      qualifiedTeams.push(...ordenarPorCampanhaDeGrupos(classificados, stageMatches));
    }

    // Avança para o próximo estágio (se houver) com os classificados + entrada escalonada.
    const nextStageIdx = lastScheduledStageIdx + 1;
    if (nextStageIdx < estagios.length) {
      const nextStage = estagios[nextStageIdx];
      if (matchesLiga.some((p) => p.estagioId === nextStage.id)) return; // já agendado
      const extra = liga.entradaEstagios?.find((e) => e.estagioId === nextStage.id)?.timesIds ?? [];
      const entrantsNext = caparPorLimite(nextStage, [...new Set([...qualifiedTeams, ...extra])], liga.tipoCompeticao === 'copa');
      if (podeIniciarEstagio(nextStage, entrantsNext.length)) {
        const maxRodada = matchesLiga.reduce((max, p) => (p.rodada > max ? p.rodada : max), 0);
        // Sorteio em potes só quando o estágio anterior NÃO classifica por tabela (era mata-mata).
        // Vindo de liga/grupos, mantém o emparelhamento por classificação (1º × último etc.).
        const sortearPotes = activeStage.formato === 'MataMata';
        const nextPartidas = gerarPartidasDoEstagio(liga.id, nextStage, entrantsNext, maxRodada + 1, sortearPotes);
        if (nextPartidas.length > 0) {
          agendarEPush(nextPartidas);
          novasNoticias.push(`📢 ${liga.nome} — Iniciado o estágio: ${nextStage.nome}!`);
        }
      } else if (entrantsNext.length >= 1) {
        // Times insuficientes para o próximo estágio → edição cancelada nesta temporada.
        canceladas.push(liga.id);
        novasNoticias.push(`🚫 ${liga.nome} — ${nextStage.nome} cancelado: times insuficientes.`);
      }
    }
  });

  return { partidasAtualizadas: partidasResultado, novasNoticias, canceladas };
}
