import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { criarIdbStorage } from './storage';
import type {
  Partida, PropostaRecebida, Time, Jogador, Liga, PontuacaoRanking, TransferenciaLog,
  HistoricoTemporada, Mensagem, TipoMensagem, TaticaSalva, Jogada, AnoCarreira,
} from '../types/domain';
import { LIGA_AMISTOSO, MAX_AMISTOSOS_TEMPORADA, ligaAconteceNaTemporada, periodicidadeDeLiga } from '../types/domain';
import { useDatabaseStore } from './database';
import {
  escalonarTemporada,
  processarTransicaoEstagios,
  montarCompeticoes,
  creditarCompeticoesConcluidas,
  repararPartidasForaDoAno,
  capacidadeDeEntrada,
} from '../engine/scheduler';
import { calcularMovimentacoes, aplicarMovimentacoes } from '../engine/zonas';
import { simularPartida, obterTitularesFallback, obterCampeaoEVice } from '../engine/simular';
import { gerarInteressados, detectarNovosTitulos, ligaPrincipalDoTime, type TituloManager } from '../engine/interesse';
import { aplicarPosJogo } from '../engine/posJogo';
import { aplicarQuimicaPreJogo, registrarEntrosamentoPosJogo, decairEntrosamentoMensal, mapaPaises } from '../engine/quimica';
import { criarMundoSelecao, garantirConvocacao, aplicarElencoSelecao, aplicarQuimicaSelecao, marcarConvocadosPosJogo, type MundoSelecao } from '../engine/selecao';
import { montarEscalacao } from '../engine/escalacao';
import { indisponibilidade } from '../engine/disciplina';
import { taticaEfetiva, fatorIntensidadeEnergia } from '../engine/tatica';
import { arquivarTemporada } from '../engine/historico';
import { executarMercadoIA } from '../engine/mercadoIA';
import {
  processarViradaMes, processarBilheteria, gerirFinancasIA, renovarPatrocinios,
  seedInstalacoesIniciais,
} from '../engine/economia';
import { recuperarEnergiaDiaria, diasEntre } from '../engine/energia';
import {
  ajustarEscalacaoElegivel, processarDisciplinaPosJogo, curarLesoes, resetarDisciplinaTemporada,
  type EventosDisciplina,
} from '../engine/disciplina';
import { formatDataLonga } from '../lib/format';
import { escalarIAParaPartida, agendaPorTime } from '../engine/escalacao';
import { prepararTimeUsuarioParaPartida, migrarTaticasDePrevisao } from '../engine/taticaPartida';
import { fatorEnergiaMicro } from '../engine/micro';
import { slidersEfetivos, estrategiaEfetiva } from '../engine/sintonia';
import {
  desenvolverBaseMensal, gerirBaseIA, seedBaseInicial, progredirJogadorAnual,
  desenvolverProfissionaisMensal,
} from '../engine/base';
import {
  gerirMercadoIAMensal, aplicarBalancoTemporada, sortearTecnicosMilagrosos, contratarAgentesLivresIA,
} from '../engine/ia';
import {
  atualizarContagemEstrelato, rebalancearEstrelatoInicial, salarioJusto,
} from '../engine/estrelato';
import { seedReputacaoClubes, atualizarReputacaoClubes } from '../engine/reputacaoClube';
import { atualizarCenso } from '../engine/demografia';
import { addDias, toISO } from '../engine/datas';
import { formatMoney } from '../lib/format';
import { valorJogador } from '../lib/valores';
import { gerarRegen, criarMundoPaises, geoDoTime, processarAgentesLivresAnual } from '../lib/gerarTime';

/** Soma incrementos de pontos de ranking de uma temporada ao histórico. */
function aplicarCreditosRanking(
  pontosRanking: PontuacaoRanking[],
  temporada: number,
  creditos: { timeId: string; pontos: number }[],
): PontuacaoRanking[] {
  if (creditos.length === 0) return pontosRanking;
  const mapa = new Map(pontosRanking.map((p) => [`${p.timeId}-${p.temporada}`, { ...p }]));
  for (const c of creditos) {
    const k = `${c.timeId}-${temporada}`;
    const ex = mapa.get(k);
    if (ex) ex.pontos += c.pontos;
    else mapa.set(k, { timeId: c.timeId, temporada, pontos: c.pontos });
  }
  return [...mapa.values()];
}

// ───────────────────────── Caixa de Entrada ─────────────────────────

let seqMsg = 0;
function novaMensagem(data: string, temporada: number, tipo: TipoMensagem, titulo: string, corpo: string): Mensagem {
  return {
    id: `msg-${Date.now().toString(36)}-${(seqMsg++).toString(36)}-${Math.random().toString(36).substring(2, 6)}`,
    data,
    temporada,
    tipo,
    titulo,
    corpo,
    lida: false,
  };
}

/** Classifica strings legadas do engine (transições, premiações...) numa categoria do inbox. */
function classificarNoticia(texto: string): TipoMensagem {
  const t = texto.toLowerCase();
  if (texto.includes('✅') || texto.includes('❌') || texto.includes('➖') || t.includes('rodada')) return 'jogo';
  if (t.includes('contrata') || t.includes('vendido') || t.includes('proposta') || t.includes('transfer') || t.includes('emprest')) return 'transferencia';
  if (texto.includes('💰') || t.includes('premia') || t.includes('salário') || t.includes('caixa')) return 'financas';
  if (texto.includes('💎') || texto.includes('🌱') || t.includes('base')) return 'base';
  if (t.includes('temporada') || t.includes('diretoria')) return 'diretoria';
  return 'noticia';
}

function stringsParaMensagens(strs: string[], data: string, temporada: number): Mensagem[] {
  return strs.map((s) => {
    const [tituloRaw, ...resto] = s.split(' — ');
    const titulo = (resto.length > 0 ? resto.join(' — ') : tituloRaw).slice(0, 120);
    return novaMensagem(data, temporada, classificarNoticia(s), titulo, s);
  });
}

function mesclarMensagens(atual: Mensagem[], novas: Mensagem[]): Mensagem[] {
  if (novas.length === 0) return atual;
  return [...novas, ...atual].slice(0, 400);
}

/** Notícias de disciplina/lesão do time do USUÁRIO após uma partida. */
function noticiasDisciplina(ev: EventosDisciplina, ligaNome: string): string[] {
  const out: string[] = [];
  for (const v of ev.vermelhos) {
    out.push(`🟥 ${v.jogador.nome} foi expulso e cumprirá ${v.jogosSuspensao} jogo(s) de suspensão (${ligaNome}).`);
  }
  for (const s of ev.suspensosPorAmarelos) {
    out.push(`🟨 ${s.nome} levou o 3º amarelo na ${ligaNome} e está suspenso do próximo jogo da competição.`);
  }
  for (const l of ev.lesionados) {
    out.push(`🚑 ${l.jogador.nome} se lesionou (${l.lesao.descricao}) — retorno previsto: ${formatDataLonga(l.lesao.retornaEm)}.`);
  }
  return out;
}

// ───────────────────────── Virada de mês (economia) ─────────────────────────

const mesDe = (iso: string) => iso.slice(0, 7); // 'YYYY-MM'

/** Datas (dia 1) de cada mês cruzado ao ir de `de` para `ate` (exclui o mês de `de`). */
function primeirosDiasCruzados(de: string, ate: string): string[] {
  if (mesDe(de) >= mesDe(ate)) return [];
  const out: string[] = [];
  let [y, m] = de.split('-').map(Number);
  const [ya, ma] = ate.split('-').map(Number);
  while (y < ya || (y === ya && m < ma)) {
    m++;
    if (m > 12) { m = 1; y++; }
    out.push(`${y}-${String(m).padStart(2, '0')}-01`);
  }
  return out;
}

/**
 * Processa UMA virada de mês sobre os times (mutáveis): fecha o mês financeiro de todos os
 * clubes, desenvolve as categorias de base, deixa a IA administrar base e finanças.
 * Retorna as mensagens geradas (relatório do usuário, avisos da diretoria, notícias).
 */
function processarMesGlobal(
  times: Time[],
  ligas: Liga[],
  dataISO: string,
  temporada: number,
  timeUsuarioId: string | null,
): { mensagens: Mensagem[]; logs: TransferenciaLog[] } {
  const mensagens: Mensagem[] = [];
  let __tm = performance.now();
  // 🌟 Atualiza a contagem mundial de Estrelas/Ídolos (contexto do sorteio auto-balanceado).
  atualizarContagemEstrelato(times);
  // 🌍 Atualiza o censo demográfico de potenciais (controle de inflação de overalls).
  atualizarCenso(times);
  const relatorios = processarViradaMes(times, ligas, dataISO, temporada);
  __marca('mes:virada', __tm);

  __tm = performance.now();
  // Desenvolvimento da base + gestão da IA (🌍 a base revela sempre jogador NACIONAL)
  const paisPorId = new Map(useDatabaseStore.getState().paises.map((p) => [p.id, p]));
  const noticiasBase: string[] = [];
  for (const t of times) {
    const { novidades } = desenvolverBaseMensal(t, temporada, t.paisId ? paisPorId.get(t.paisId) : null);
    noticiasBase.push(...novidades);
    if (t.id !== timeUsuarioId) noticiasBase.push(...gerirBaseIA(t, temporada));
  }
  __marca('mes:base', __tm);

  __tm = performance.now();
  // 📈 Evolução MENSAL dos profissionais (CT + jogos no mês) e decaimento de entrosamento
  // de quem passou o mês inteiro sem jogar. Zera os contadores `jogosMes`.
  for (const t of times) {
    decairEntrosamentoMensal(t);
    const { evoluidos } = desenvolverProfissionaisMensal(t);
    if (t.id === timeUsuarioId && evoluidos.length > 0) {
      const destaque = [...evoluidos].sort((a, b) => b.habilidade - a.habilidade)[0];
      mensagens.push(novaMensagem(dataISO, temporada, 'base', 'Relatório de treinamento',
        `${evoluidos.length} jogador(es) do elenco evoluíram neste mês — destaque para ${destaque.nome} (${destaque.habilidade}). Minutos em campo aceleram o desenvolvimento.`));
    }
  }
  __marca('mes:evolucao', __tm);
  __tm = performance.now();
  const logsDivida = gerirFinancasIA(times, temporada, dataISO, timeUsuarioId);
  __marca('mes:financas', __tm);

  // 🤖 IA viva: lista jogadores no mercado, compra gradualmente, reforça elencos ricos e
  // investe em instalações/estádio. (O Time.overall do banco é ESTÁTICO — o que evolui é a
  // FORÇA do elenco, computada em forcaElenco() e usada pela economia/IA.)
  __tm = performance.now();
  const ia = gerirMercadoIAMensal(times, temporada, dataISO, timeUsuarioId);
  __marca('mes:mercadoIA', __tm);
  const logs = [...logsDivida, ...ia.logs];
  for (const n of ia.noticias) {
    mensagens.push(novaMensagem(dataISO, temporada, 'transferencia', n.replace(/^[^\w]*\s*/, '').slice(0, 110), n));
  }

  // 🖊️ Agentes livres (raridade): a IA contrata quem ficou sem clube, sem taxa e a salário justo.
  const poolLivres = useDatabaseStore.getState().agentesLivres ?? [];
  if (poolLivres.length > 0) {
    const livres = contratarAgentesLivresIA(times, poolLivres, temporada, timeUsuarioId);
    useDatabaseStore.setState({ agentesLivres: livres.restantes });
    for (const n of livres.noticias) {
      mensagens.push(novaMensagem(dataISO, temporada, 'transferencia', n.replace(/^[^\w]*\s*/, '').slice(0, 110), n));
    }
  }

  // Relatório financeiro mensal do clube do usuário
  if (timeUsuarioId) {
    const rel = relatorios.find((r) => r.timeId === timeUsuarioId);
    if (rel) {
      mensagens.push(novaMensagem(dataISO, temporada, 'financas', 'Relatório financeiro mensal',
        `Receita: ${formatMoney(rel.receita)} | Despesas: ${formatMoney(rel.despesa)} | Resultado: ${formatMoney(rel.resultado)} | Saldo: ${formatMoney(rel.saldoFinal)}`));
      if (rel.saldoFinal < 0) {
        mensagens.push(novaMensagem(dataISO, temporada, 'diretoria', 'A diretoria está preocupada com as finanças',
          `O clube está no vermelho (${formatMoney(rel.saldoFinal)}). Venda jogadores, negocie promessas da base ou corte a folha salarial para evitar um colapso financeiro.`));
      }
    }
  }

  // Notícias de base relevantes e vendas graúdas por DÍVIDA (as de ambição já viram notícia acima)
  for (const n of noticiasBase.slice(0, 6)) {
    mensagens.push(novaMensagem(dataISO, temporada, 'base', n.replace(/^[^\w]*\s*/, '').slice(0, 110), n));
  }
  for (const log of logsDivida) {
    if (log.valor >= 8_000_000) {
      mensagens.push(novaMensagem(dataISO, temporada, 'transferencia',
        `${log.deTimeNome} vendeu ${log.jogadorNome} por ${formatMoney(log.valor)}`,
        `${log.jogadorNome} (${log.posicao}) foi vendido do ${log.deTimeNome} para o ${log.paraTimeNome} por ${formatMoney(log.valor)} para equilibrar as contas.`));
    }
  }

  return { mensagens, logs };
}

type GameState = {
  temporadaAtual: number;
  dataAtual: string;
  timeUsuarioId: string | null;
  ligaUsuarioId: string | null;
  partidas: Partida[];
  /** Caixa de Entrada (substitui o antigo feed de notícias). */
  mensagens: Mensagem[];
  propostasRecebidas: PropostaRecebida[];
  modoEspectador: boolean;
  pontosRanking: PontuacaoRanking[];
  competicoesPremiadas: string[];
  transferencias: TransferenciaLog[];
  historico: HistoricoTemporada[];
  /** Edições de competições canceladas por falta de times (ligaId + temporada). */
  temporadasCanceladas: { ligaId: string; temporada: number }[];
  /** Nacionalidade do treinador (paisId) — enviesa os clubes interessados. */
  nacionalidade: string | null;
  /** Nacionalidade a aplicar só na próxima virada de temporada (naturalização). */
  nacionalidadePendente: string | null;
  /** Lista de clubes interessados no treinador (timeIds) — 20, atualizada todo mês. */
  clubesInteressados: string[];
  /** Títulos conquistados pelo treinador (segue o treinador entre clubes). */
  titulosManager: TituloManager[];
  /** Reputação do treinador (0-100). */
  reputacaoManager: number;
  /** Histórico da carreira do treinador. */
  historicoCarreira: AnoCarreira[];
  /** Táticas SALVAS do treinador (snapshots completos da prancheta, nomeados). */
  taticasSalvas: TaticaSalva[];
  /** Tática salva pré-selecionada por partida futura (partidaId → taticaSalvaId). */
  taticasPorPartida: Record<string, string>;
  /**
   * Tática pré-selecionada para PREVISÕES (fases ainda não sorteadas): chave
   * `${ligaId}|${faseNome}` → taticaSalvaId. Quando o scheduler gera as partidas reais da
   * fase, a escolha MIGRA automaticamente para `taticasPorPartida`.
   */
  taticasPorFase: Record<string, string>;
  /** PLAYBOOK do treinador: acervo de jogadas coreografadas nomeadas (segue entre temporadas). */
  playbook: Jogada[];

  registrarTransferencia: (t: Omit<TransferenciaLog, 'id' | 'temporada' | 'data'>) => void;
  resetarHistorico: () => void;
  registrarAnoCarreira: (ano: AnoCarreira) => void;
  iniciarCarreira: (timeId: string, ligaId: string, nacionalidade?: string | null) => void;
  /** Recalcula reputação + rotaciona a lista de clubes interessados (chamado ao abrir a tela). */
  atualizarInteressados: () => void;
  /** Regenera a lista de clubes interessados (Cheat / Recarga total). */
  regenerarInteressados: (completo?: boolean) => void;
  /** Assume um novo clube DURANTE a carreira (herda a temporada em andamento; antigo vira IA). */
  assumirClube: (timeId: string) => void;
  /** Assume uma SELEÇÃO nacional (larga o clube — nunca os dois ao mesmo tempo). */
  assumirSelecao: (selecaoId: string) => void;
  /** Aposenta o treinador e entra no modo espectador. */
  aposentarTecnico: () => void;
  /** Retorna da aposentadoria (volta à ativa) e vai para a tela de interessados. */
  voltarAtiva: () => void;
  /** Define a nacionalidade do treinador (agora ou pendente para a próxima temporada). */
  setNacionalidade: (paisId: string | null, aplicarAgora: boolean) => void;
  iniciarModoEspectador: () => void;
  simularTemporadaCompleta: () => void;
  /** Simulação INCREMENTAL (barra de progresso): inicia e devolve o total de jogos da temporada. */
  simularTemporadaIniciar: () => number;
  /** Processa a próxima data com jogos; devolve o progresso e se terminou. */
  simularTemporadaPasso: () => { done: boolean; jogados: number; total: number };
  /** Grava o resultado acumulado da simulação no banco e no game store. */
  simularTemporadaFinalizar: () => void;
  avancarTemporadaEspectador: () => void;
  setPartidas: (p: Partida[]) => void;
  /** Agenda um amistoso do time do usuário (clube ou seleção) contra `adversarioId` na `data`. */
  agendarAmistoso: (adversarioId: string, data: string) => { ok: boolean; motivo?: string };
  /** Cancela um amistoso ainda não jogado. */
  cancelarAmistoso: (partidaId: string) => void;
  avancarDia: (autoUsuario?: boolean) => void;
  /**
   * API INCREMENTAL de avanço de dias (modo carreira): clona o banco UMA vez (iniciar),
   * simula dia a dia sobre o clone (passo) e grava tudo num único commit (finalizar).
   * É o que evita o out-of-memory de clonar/persistir o banco inteiro a cada dia.
   */
  avancarDiasIniciar: () => void;
  avancarDiasPasso: (autoUsuario?: boolean) => { dataAtual: string; meuJogoHoje: boolean; fimDeTemporada: boolean } | null;
  avancarDiasFinalizar: () => void;
  avancarSemana: () => void;
  avancarAteProximaPartida: () => void;
  /** Avança até o próximo evento do usuário (jogo ou virada de mês), máx. 30 dias. */
  continuar: () => void;
  addNoticia: (msg: string) => void;
  addMensagem: (tipo: TipoMensagem, titulo: string, corpo: string) => void;
  marcarLida: (id: string) => void;
  marcarTodasLidas: () => void;
  addProposta: (p: PropostaRecebida) => void;
  removerProposta: (id: string) => void;
  /** Salva a prancheta ATUAL do clube do usuário como tática nomeada (sobrescreve se o nome já existe). */
  salvarTaticaAtual: (nome: string) => void;
  /** Aplica uma tática salva ao clube do usuário (tática + escalação + listas de preferência). */
  aplicarTaticaSalva: (taticaId: string) => void;
  excluirTaticaSalva: (taticaId: string) => void;
  /** Pré-seleciona (ou limpa, com null) a tática salva de uma partida futura na Agenda. */
  setTaticaPartida: (partidaId: string, taticaId: string | null) => void;
  /** Pré-seleciona a tática de uma PREVISÃO (fase ainda não sorteada) na Agenda. */
  setTaticaFase: (ligaId: string, faseNome: string, taticaId: string | null) => void;
  /** Cria/atualiza uma jogada do playbook (upsert por id). */
  salvarJogada: (jogada: Jogada) => void;
  /** Remove a jogada do acervo e desativa em todas as táticas (time atual + táticas salvas). */
  excluirJogada: (jogadaId: string) => void;
  reset: () => void;
  completarRodada: (partidasJogadas: Partida[], timesAtualizados: Time[], novasNoticias: string[]) => void;
  avancarTemporada: (partidasNovas: Partida[], novoAno: number, noticiasAdicionais?: string[]) => void;
  ajustarReputacao: (delta: number) => void;
  /** Adiciona títulos à estante do treinador sem duplicar (rede de segurança do fim de temporada). */
  creditarTitulos: (titulos: TituloManager[]) => void;
};

const anoBase = new Date().getFullYear();

const inicial = {
  temporadaAtual: anoBase,
  dataAtual: toISO(new Date(anoBase, 0, 1)),
  timeUsuarioId: null,
  ligaUsuarioId: null,
  partidas: [] as Partida[],
  mensagens: [] as Mensagem[],
  propostasRecebidas: [] as PropostaRecebida[],
  modoEspectador: false,
  pontosRanking: [] as PontuacaoRanking[],
  competicoesPremiadas: [] as string[],
  transferencias: [] as TransferenciaLog[],
  historico: [] as HistoricoTemporada[],
  temporadasCanceladas: [] as { ligaId: string; temporada: number }[],
  nacionalidade: null as string | null,
  nacionalidadePendente: null as string | null,
  clubesInteressados: [] as string[],
  titulosManager: [] as TituloManager[],
  reputacaoManager: 22,
  historicoCarreira: [] as AnoCarreira[],
  taticasSalvas: [] as TaticaSalva[],
  taticasPorPartida: {} as Record<string, string>,
  taticasPorFase: {} as Record<string, string>,
  playbook: [] as Jogada[],
};

/**
 * RUN do modo carreira: clona o banco UMA ÚNICA VEZ e simula N dias mutando o clone —
 * o commit (banco + game store + IndexedDB) acontece UMA vez ao final/parada. Antes,
 * cada dia clonava o banco inteiro e persistia tudo, o que estourava a memória (OOM)
 * ao passar semanas pelo calendário com bancos grandes.
 */
type CarreiraRun = {
  temporadaAtual: number;
  timeUsuarioId: string | null;
  ligaUsuarioId: string | null;
  nacionalidade: string | null;
  taticasSalvas: TaticaSalva[];
  taticasPorFase: Record<string, string>;
  playbook: Jogada[];
  dataAtual: string;
  dbTimes: Time[];
  /** Seleções clonadas do run (elenco por referência aos CLONES de dbTimes; commit zera jogadores). */
  dbSelecoes: Time[];
  mundoSelecao: MundoSelecao | null;
  timesPorId: Map<string, Time>;
  dbLigas: Liga[];
  ligasPorId: Map<string, Liga>;
  partidas: Partida[];
  propostas: PropostaRecebida[];
  mensagensNovas: Mensagem[];
  pontosRanking: PontuacaoRanking[];
  competicoesPremiadas: string[];
  temporadasCanceladas: { ligaId: string; temporada: number }[];
  transferencias: TransferenciaLog[];
  titulosManager: TituloManager[];
  reputacaoManager: number;
  historicoCarreira: AnoCarreira[];
  clubesInteressados: string[];
  taticasPorPartida: Record<string, string>;
  /** Chegou em 31/Dez da temporada — o tempo NÃO cruza para janeiro (é a próxima temporada). */
  fimDeTemporada: boolean;
  /** 1ª passada de transições já varreu TODAS as ligas (as seguintes só olham as tocadas). */
  varreuTodasLigas: boolean;
};

/** Último dia do ANO-CALENDÁRIO da temporada — o tempo nunca deve passar disto. */
function ultimoDiaDoAno(ano: number): string {
  return `${ano}-12-31`;
}

function criarCarreiraRun(state: GameState): CarreiraRun {
  const db = useDatabaseStore.getState();
  const dbTimes = structuredClone(db.times);
  const dbSelecoes = structuredClone(db.selecoes).map((sel) => ({ ...sel, jogadores: [] as Jogador[] }));
  const dbLigas = structuredClone(db.ligas);
  return {
    temporadaAtual: state.temporadaAtual,
    timeUsuarioId: state.timeUsuarioId,
    ligaUsuarioId: state.ligaUsuarioId,
    nacionalidade: state.nacionalidade,
    taticasSalvas: state.taticasSalvas,
    taticasPorFase: state.taticasPorFase,
    playbook: state.playbook,
    dataAtual: state.dataAtual,
    dbTimes,
    dbSelecoes,
    mundoSelecao: null,
    timesPorId: new Map([...dbTimes, ...dbSelecoes].map((t) => [t.id, t])),
    dbLigas,
    ligasPorId: new Map(dbLigas.map((l) => [l.id, l])),
    partidas: state.partidas,
    propostas: [...state.propostasRecebidas],
    mensagensNovas: [],
    pontosRanking: state.pontosRanking,
    competicoesPremiadas: state.competicoesPremiadas,
    temporadasCanceladas: state.temporadasCanceladas,
    transferencias: state.transferencias,
    titulosManager: state.titulosManager,
    reputacaoManager: state.reputacaoManager,
    historicoCarreira: state.historicoCarreira,
    clubesInteressados: state.clubesInteressados,
    taticasPorPartida: state.taticasPorPartida,
    fimDeTemporada: false,
    varreuTodasLigas: false,
  };
}

// ───────────────────────── Seleções no run ─────────────────────────

/** Índices do mundo de seleções do run (lazy — só constrói se houver partida de seleção). */
type RunComSelecoes = { dbTimes: Time[]; dbSelecoes: Time[]; mundoSelecao: MundoSelecao | null; timeUsuarioId: string | null };

function mundoSelecaoDoRun(run: RunComSelecoes): MundoSelecao {
  if (!run.mundoSelecao) {
    // 🛟 Piso convocável ANTES de indexar: país abaixo do mínimo ganha tapa-buracos (persistidos
    // em db.agentesLivres — o commit do run não toca nesse array, então eles sobrevivem).
    // Lazy: só paga o custo quando uma seleção realmente entra em campo neste run.
    useDatabaseStore.getState().garantirElencosMinimosSelecoes();
    run.mundoSelecao = criarMundoSelecao(run.dbTimes, useDatabaseStore.getState().agentesLivres ?? []);
  }
  return run.mundoSelecao;
}

/** Prepara os lados que forem SELEÇÃO: convocação válida + elenco materializado por referência. */
function prepararSelecoesNaPartida(m: Time, v: Time, run: RunComSelecoes, data: string): void {
  if (!m.selecaoPaisId && !v.selecaoPaisId) return;
  const mundo = mundoSelecaoDoRun(run);
  for (const t of [m, v]) {
    if (!t.selecaoPaisId) continue;
    // 👤 Seleção do USUÁRIO: a convocação é DELE — só a IA completa se a lista ficou inválida (<11 vivos).
    if (t.id === run.timeUsuarioId) {
      const validos = (t.convocados ?? []).filter((id) => mundo.indice.has(id));
      if (validos.length >= 11) {
        aplicarElencoSelecao(t, mundo.indice);
        continue;
      }
    }
    garantirConvocacao(t, mundo, data);
    aplicarElencoSelecao(t, mundo.indice);
  }
}

/** XI da partida: a seleção escala com montarEscalacao PURA (nunca muta `escalado` — o campo pertence ao CLUBE do jogador). */
function titularesDaPartida(t: Time, ligaId: string, data: string): Jogador[] {
  if (!t.selecaoPaisId) return obterTitularesFallback(t);
  const elegivel = (j: Jogador) => indisponibilidade(j, ligaId, data, true) === null;
  // 👤 Escalação PRÓPRIA da seleção (definida pelo humano na prancheta/elenco): respeitada
  // quando tem 11 titulares elegíveis. Senão, monta o melhor XI automaticamente.
  const escalacao = t.escalacaoSelecao;
  if (escalacao) {
    const doUsuario = t.jogadores.filter((j) => escalacao[j.id] === 'titular' && elegivel(j));
    if (doUsuario.length === 11) return doUsuario;
  }
  const { titulares } = montarEscalacao(t.jogadores, taticaEfetiva(t).formacao, 'A', elegivel);
  return t.jogadores.filter((j) => titulares.has(j.id));
}

/** Alvo do desgaste pós-jogo: na seleção, agentes livres ficam de fora (não têm ciclo diário de recuperação). */
function alvoPosJogo(t: Time, run: RunComSelecoes): { jogadores: Jogador[] } {
  if (!t.selecaoPaisId) return t;
  const mundo = mundoSelecaoDoRun(run);
  return { jogadores: t.jogadores.filter((j) => mundo.clubeDe.get(j.id)) };
}

/** O time do usuário tem jogo pendente com data <= hoje (no estado do RUN)? */
function meuJogoHojeNoRun(run: CarreiraRun): boolean {
  const uid = run.timeUsuarioId;
  if (!uid) return false;
  return run.partidas.some(
    // Amistoso NÃO abre a tela ao vivo (não tem liga/tabela): auto-simula no loop do dia.
    (p) => !p.jogada && !p.bye && !p.amistoso && p.data != null && p.data <= run.dataAtual &&
      (p.mandanteId === uid || p.visitanteId === uid),
  );
}

/** Grava o resultado acumulado do run no banco e no game store (UM commit para N dias). */
function commitCarreiraRun(
  run: CarreiraRun,
  set: (partial: Partial<GameState> | ((s: GameState) => Partial<GameState>)) => void,
): void {
  useDatabaseStore.setState({ times: run.dbTimes, ligas: run.dbLigas, selecoes: run.dbSelecoes.map((sel) => ({ ...sel, jogadores: [] })) });
  set((s) => ({
    dataAtual: run.dataAtual,
    partidas: run.partidas,
    propostasRecebidas: run.propostas,
    pontosRanking: run.pontosRanking,
    competicoesPremiadas: run.competicoesPremiadas,
    temporadasCanceladas: run.temporadasCanceladas,
    transferencias: run.transferencias,
    titulosManager: run.titulosManager,
    reputacaoManager: run.reputacaoManager,
    historicoCarreira: run.historicoCarreira,
    clubesInteressados: run.clubesInteressados,
    taticasPorPartida: run.taticasPorPartida,
    mensagens: mesclarMensagens(s.mensagens, run.mensagensNovas),
  }));
}

/** Simula UM dia do modo carreira sobre o run (muta o run; nada é persistido aqui). */
function simularDiaRun(run: CarreiraRun, autoUsuario = false): void {
  const novasNoticias: string[] = [];
  const timesAtualizados = run.timesPorId;
  const ligasPorId = run.ligasPorId;
  // Índice de agenda por time da passada atual (reconstruído após cada transição de estágio).
  let agendaAtual = agendaPorTime(run.partidas);

  const atribuirGols = (starters: any[], qtdGols: number) => {
    if (starters.length === 0 || qtdGols <= 0) return;
    const pesoPosicao = (pos: string) => {
      if (pos === 'ATA') return 5;
      if (pos === 'MEI') return 3;
      if (pos === 'LAT' || pos === 'ZAG') return 1;
      return 0; // GOL normalmente não faz gol
    };
    const pool: any[] = [];
    starters.forEach((j) => {
      const peso = pesoPosicao(j.posicao);
      for (let i = 0; i < peso; i++) pool.push(j);
    });
    const poolAlvo = pool.length > 0 ? pool : starters;
    for (let g = 0; g < qtdGols; g++) {
      const lucky = poolAlvo[Math.floor(Math.random() * poolAlvo.length)];
      lucky.gols = (lucky.gols ?? 0) + 1;
      lucky.moral = Math.min(100, (lucky.moral ?? 70) + 5);
    }
  };

  // Simula UMA partida (muta os times clonados). Devolve a partida marcada como jogada.
  const jogarPartida = (p: Partida): Partida => {
    const m = timesAtualizados.get(p.mandanteId);
    const v = timesAtualizados.get(p.visitanteId);
    if (!m || !v) return p;

    // 🏳️ Lados que são SELEÇÃO: convocação válida + elenco emprestado dos clubes (referência).
    prepararSelecoesNaPartida(m, v, run, run.dataAtual);

    // 🤖 IA escala para ESTE jogo: Time A em decisões grandes, B/Misto para poupar energia
    // conforme a prioridade da competição (nível; copa > liga) e o próximo compromisso.
    if (m.id !== run.timeUsuarioId && !m.selecaoPaisId) escalarIAParaPartida(m, p, run.partidas, ligasPorId, run.dataAtual, agendaAtual);
    if (v.id !== run.timeUsuarioId && !v.selecaoPaisId) escalarIAParaPartida(v, p, run.partidas, ligasPorId, run.dataAtual, agendaAtual);

    // 👤 USUÁRIO (jogo auto-simulado): aplica a tática salva pré-selecionada na Agenda (se
    // houver) e resolve as filas de preferência por posição (desfalque → próximo da fila).
    if (m.id === run.timeUsuarioId || v.id === run.timeUsuarioId) {
      const meu = m.id === run.timeUsuarioId ? m : v;
      prepararTimeUsuarioParaPartida(meu, p, run.taticasSalvas, run.taticasPorPartida, run.dataAtual);
    }

    // ⚖️ Elegibilidade: suspensos nesta competição e lesionados saem do XI (entra o próximo).
    // Seleção não passa por ajustarEscalacaoElegivel (mutaria o `escalado` dos objetos do clube).
    const desfM = m.selecaoPaisId ? { desfalques: [] } : ajustarEscalacaoElegivel(m, p.ligaId, run.dataAtual);
    const desfV = v.selecaoPaisId ? { desfalques: [] } : ajustarEscalacaoElegivel(v, p.ligaId, run.dataAtual);

    const startersM = titularesDaPartida(m, p.ligaId, run.dataAtual);
    const startersV = titularesDaPartida(v, p.ligaId, run.dataAtual);
    const startersMIds = new Set(startersM.map((j) => j.id));
    const startersVIds = new Set(startersV.map((j) => j.id));

    // Química = entrosamento do XI escalado (calculada ANTES — o motor lê time.quimica).
    if (m.selecaoPaisId) aplicarQuimicaSelecao(m, startersMIds, mundoSelecaoDoRun(run).clubeDe);
    else aplicarQuimicaPreJogo(m, startersMIds, mapaPaises(useDatabaseStore.getState().paises));
    if (v.selecaoPaisId) aplicarQuimicaSelecao(v, startersVIds, mundoSelecaoDoRun(run).clubeDe);
    else aplicarQuimicaPreJogo(v, startersVIds, mapaPaises(useDatabaseStore.getState().paises));

    // 🟨🟥🚑 Disciplina/lesões sorteadas ANTES do placar: expulsão custa força no resultado.
    const evM = processarDisciplinaPosJogo(m, startersMIds, p.ligaId, run.dataAtual, taticaEfetiva(m).intensidade, slidersEfetivos(m.tatica).agressividade);
    const evV = processarDisciplinaPosJogo(v, startersVIds, p.ligaId, run.dataAtual, taticaEfetiva(v).intensidade, slidersEfetivos(v.tatica).agressividade);

    const r = simularPartida(p, m, v, 1, {
      vermelhosMandante: evM.vermelhos.length,
      vermelhosVisitante: evV.vermelhos.length,
      playbook: run.playbook,
      titularesMandante: startersM,
      titularesVisitante: startersV,
    });
    if (!m.selecaoPaisId) processarBilheteria(m, ligasPorId.get(p.ligaId));

    atribuirGols(startersM, r.golsMandante);
    atribuirGols(startersV, r.golsVisitante);

    aplicarPosJogo(alvoPosJogo(m, run), startersMIds, r.golsMandante, r.golsVisitante, fatorIntensidadeEnergia(taticaEfetiva(m).intensidade) * fatorEnergiaMicro(m.tatica), { estrategiaCraque: estrategiaEfetiva(m.tatica) === 'jogar-pelo-craque' });
    aplicarPosJogo(alvoPosJogo(v, run), startersVIds, r.golsVisitante, r.golsMandante, fatorIntensidadeEnergia(taticaEfetiva(v).intensidade) * fatorEnergiaMicro(v.tatica), { estrategiaCraque: estrategiaEfetiva(v.tatica) === 'jogar-pelo-craque' });

    if (!m.selecaoPaisId) registrarEntrosamentoPosJogo(m, startersMIds);
    if (!v.selecaoPaisId) registrarEntrosamentoPosJogo(v, startersVIds);
    // ✈️ Jogo de seleção: todo o elenco convocado fica 7 dias indisponível para o CLUBE.
    if (m.selecaoPaisId) marcarConvocadosPosJogo(m, run.dataAtual);
    if (v.selecaoPaisId) marcarConvocadosPosJogo(v, run.dataAtual);

    if (run.timeUsuarioId === m.id || run.timeUsuarioId === v.id) {
      const ligaNome = ligasPorId.get(p.ligaId)?.nome ?? 'competição';
      const meuEv = run.timeUsuarioId === m.id ? evM : evV;
      const meusDesf = run.timeUsuarioId === m.id ? desfM : desfV;
      novasNoticias.push(...noticiasDisciplina(meuEv, ligaNome));
      for (const d of meusDesf.desfalques) {
        novasNoticias.push(`⚠️ ${d.jogador.nome} ${d.motivo === 'suspenso' ? 'estava suspenso' : 'está lesionado'} e ficou fora do jogo — o próximo da fila foi escalado.`);
      }
    }

    if (p.mandanteId === run.timeUsuarioId || p.visitanteId === run.timeUsuarioId) {
      const ehMandante = p.mandanteId === run.timeUsuarioId;
      const meuGols = ehMandante ? r.golsMandante : r.golsVisitante;
      const advGols = ehMandante ? r.golsVisitante : r.golsMandante;
      const adv = ehMandante ? v : m;
      const resultado = meuGols > advGols ? '✅ Vitória' : meuGols < advGols ? '❌ Derrota' : '➖ Empate';
      const liga = ligasPorId.get(p.ligaId);
      novasNoticias.push(
        `${run.dataAtual} — ${resultado} ${meuGols}x${advGols} vs ${adv.nome} (${liga?.nome ?? '?'})`,
      );
    }
    return { ...p, golsMandante: r.golsMandante, golsVisitante: r.golsVisitante, jogada: true };
  };

  // ── DRENAGEM: joga TODA partida pendente com data <= hoje (não só a de hoje), repetindo as
  // transições de estágio a cada passada. Isso garante que rodadas de mata-mata que a transição
  // agenda para a MESMA data (comprimidas no fim do ano) ou datas que ficaram no passado sejam
  // jogadas AGORA — sem elas, a temporada nunca fechava (`avancarDia` só olhava data === hoje e o
  // dia avançava por cima, deixando a partida órfã para sempre). Espelha a robustez do espectador.
  let partidas = run.partidas;
  const idsAntesDoDia = new Set(partidas.map((p) => p.id));
  const dbTimes = run.dbTimes;

  // As partidas DO USUÁRIO normalmente NÃO são auto-simuladas aqui — ele as joga ao vivo
  // (PartidaAoVivo). Uma partida do usuário pendente com data <= hoje trava a drenagem por design:
  // a UI (topbar/painel) detecta `data <= hoje` e leva o técnico para o jogo. EXCEÇÃO: quando
  // `autoUsuario` (ex.: "Simular até este dia" no calendário), os jogos do usuário também são
  // simulados automaticamente, sem ele precisar entrar na partida.
  const ehDoUsuario = (p: Partida) =>
    run.timeUsuarioId != null && (p.mandanteId === run.timeUsuarioId || p.visitanteId === run.timeUsuarioId);

  let passadas = 0;
  const MAX_PASSADAS = 80; // trava de segurança (mata-matas encadeados no fim do ano)
  while (passadas++ < MAX_PASSADAS) {
    // Varredura indexada: só copia o array (que pode ter dezenas de milhares de partidas)
    // quando há de fato jogo devido — antes, o .map recriava tudo a cada passada.
    let copia: Partida[] | null = null;
    const ligasTocadas = new Set<string>();
    for (let i = 0; i < partidas.length; i++) {
      const p = partidas[i];
      if (p.jogada || p.bye || !p.data || p.data > run.dataAtual || (!autoUsuario && ehDoUsuario(p))) continue;
      if (!copia) copia = partidas.slice();
      copia[i] = jogarPartida(p);
      ligasTocadas.add(p.ligaId);
    }
    if (copia) partidas = copia;
    run.partidas = partidas; // escalação da IA olha o calendário atualizado
    if (!copia) break;

    // Transições de estágio + créditos após cada passada de drenagem. Depois da 1ª varredura
    // completa do run, só as ligas com jogo nesta passada são re-examinadas.
    const tocadas = run.varreuTodasLigas ? ligasTocadas : undefined;
    run.varreuTodasLigas = true;
    const transitionResult = processarTransicaoEstagios(partidas, run.dbLigas, dbTimes, run.dataAtual, tocadas);
    partidas = transitionResult.partidasAtualizadas;
    run.partidas = partidas;
    agendaAtual = agendaPorTime(partidas); // transições podem ter agendado novas partidas
    if (transitionResult.novasNoticias.length > 0) novasNoticias.unshift(...transitionResult.novasNoticias);
    run.temporadasCanceladas = mesclarCanceladas(run.temporadasCanceladas, transitionResult.canceladas, run.temporadaAtual);

    const creditos = creditarCompeticoesConcluidas(partidas, run.dbLigas, dbTimes, {
      temporada: run.temporadaAtual,
      competicoesPremiadas: run.competicoesPremiadas,
      paises: useDatabaseStore.getState().paises,
      selecoes: run.dbSelecoes,
    }, tocadas);
    if (creditos.competicoesPremiadasNovas.length > 0) {
      run.pontosRanking = aplicarCreditosRanking(run.pontosRanking, run.temporadaAtual, creditos.creditosRanking);
      run.competicoesPremiadas = [...run.competicoesPremiadas, ...creditos.competicoesPremiadasNovas];
      novasNoticias.unshift(...creditos.novasNoticias);
    }
  }

  // 🗂️ Fases previstas que viraram jogos reais herdam a tática pré-selecionada na Agenda.
  const novasGeradas = partidas.filter((p) => !idsAntesDoDia.has(p.id));
  if (novasGeradas.length > 0) {
    run.taticasPorPartida = migrarTaticasDePrevisao(
      novasGeradas, partidas, ligasPorId, run.timeUsuarioId, run.taticasPorFase, run.taticasPorPartida,
    );
  }

  // Gerar propostas de compra da IA para jogadores do usuário marcados à venda
  const novasMensagensDiretas: Mensagem[] = [];
  const meuTime = run.timeUsuarioId ? timesAtualizados.get(run.timeUsuarioId) : undefined;

  if (meuTime) {
    const outrosTimes = dbTimes.filter((t) => t.id !== run.timeUsuarioId);
    if (outrosTimes.length > 0) {
      const candidatos: { j: any; daBase: boolean }[] = [
        ...meuTime.jogadores.filter((j: any) => j.aVenda).map((j: any) => ({ j, daBase: false })),
        // Promessas da base atraem olheiros mesmo sem estar à venda.
        ...(meuTime.base ?? [])
          .filter((j: any) => (j.potencial ?? 0) >= 78 && Math.random() < 0.25)
          .map((j: any) => ({ j, daBase: true })),
      ];
      candidatos.forEach(({ j, daBase }) => {
        const chanceDiaria = daBase ? 0.05 : 0.1;
        if (Math.random() < chanceDiaria) {
          const jaTemProp = run.propostas.some((p) => p.jogadorId === j.id);
          if (!jaTemProp) {
            const comprador = outrosTimes[Math.floor(Math.random() * outrosTimes.length)];
            const percent = 0.8 + Math.random() * 0.35; // 80% a 115% do valor base
            const valorOferta = Math.round((j.valor * percent) / 10000) * 10000;
            if (comprador.saldo < valorOferta) return;
            run.propostas.push({
              id: `prop-${Math.random().toString(36).substring(2, 9)}`,
              jogadorId: j.id,
              timeCompradorId: comprador.id,
              valorOferta,
            });
            novasMensagensDiretas.push(novaMensagem(run.dataAtual, run.temporadaAtual, 'transferencia',
              `${comprador.nome} fez proposta por ${j.nome}`,
              `O ${comprador.nome} enviou uma proposta de ${formatMoney(valorOferta)} por ${j.nome}${daBase ? ' (promessa da base)' : ''}. Responda no Mercado.`));
          }
        }
      });
    }
  }

  // 🛑 FRONTEIRA DO ANO: se JÁ estamos em 31/Dez, os jogos do dia já foram drenados acima —
  // o tempo NÃO cruza para 1/Jan (isso pertence à PRÓXIMA temporada). Sinaliza fim de
  // temporada e mantém a data em 31/Dez; o técnico finaliza a temporada pela UI.
  const fimAno = ultimoDiaDoAno(run.temporadaAtual);
  if (run.dataAtual >= fimAno) {
    run.fimDeTemporada = true;
    run.dataAtual = fimAno;
    run.mensagensNovas = [
      ...novasMensagensDiretas,
      ...stringsParaMensagens(novasNoticias, run.dataAtual, run.temporadaAtual),
      ...run.mensagensNovas,
    ].slice(0, 400);
    run.partidas = partidas;
    return;
  }

  // 📅 VIRADA DE MÊS: economia, base e gestão da IA.
  const novaData = addDias(run.dataAtual, 1);
  let mensagensMes: Mensagem[] = [];
  let houveMes = false;
  if (mesDe(novaData) !== mesDe(run.dataAtual)) {
    houveMes = true;
    const resultado = processarMesGlobal(dbTimes, run.dbLigas, novaData, run.temporadaAtual, run.timeUsuarioId);
    mensagensMes = resultado.mensagens;
    if (resultado.logs.length > 0) {
      // registra as vendas da IA no histórico de transferências
      run.transferencias = [...resultado.logs, ...run.transferencias].slice(0, 2000);
    }
  }

  // 😴 RECUPERAÇÃO DIÁRIA de energia + cura de lesões vencidas: todo clube, todo dia
  // (independe de o time ter jogado). O consumo acontece só nas partidas.
  for (const t of dbTimes) {
    recuperarEnergiaDiaria(t, 1);
    curarLesoes(t, novaData);
  }

  // 🎯 CLUBES INTERESSADOS: na virada de mês, credita títulos recém-conquistados pelo treinador,
  // recalcula a reputação e ROTACIONA parcialmente a lista de 20 clubes interessados.
  if (houveMes && run.timeUsuarioId) {
    const novos = detectarNovosTitulos(
      run.timeUsuarioId, run.temporadaAtual, run.dbLigas, partidas, run.titulosManager,
      (liga) => obterCampeaoEVice(liga, partidas, dbTimes).campeaoId,
    );
    if (novos.length > 0) {
      run.titulosManager = [...run.titulosManager, ...novos];
      for (const tit of novos) {
        novasMensagensDiretas.push(novaMensagem(novaData, run.temporadaAtual, 'diretoria',
          `🏆 TÍTULO! Campeão: ${tit.nome}`,
          `Troféu na estante! Quanto mais alto o nível da competição, mais a conquista vai impulsionar sua reputação — e atrair clubes maiores — na avaliação de fim de temporada.`));
      }
    }
    const rep = run.reputacaoManager;
    run.clubesInteressados = gerarInteressados(
      { reputacao: rep, nacionalidade: run.nacionalidade, atual: run.clubesInteressados, excluir: [run.timeUsuarioId] },
      dbTimes,
    );
  }

  run.mensagensNovas = [
    ...novasMensagensDiretas,
    ...mensagensMes,
    ...stringsParaMensagens(novasNoticias, run.dataAtual, run.temporadaAtual),
    ...run.mensagensNovas,
  ].slice(0, 400);
  run.partidas = partidas;
  run.dataAtual = novaData;
}

/** Run em andamento das ações incrementais de avanço (um por vez). */
let carreiraRunAtual: CarreiraRun | null = null;

/** Mescla novas competições canceladas (ligaIds) na lista, sem duplicar (por ligaId+temporada). */
function mesclarCanceladas(
  atual: { ligaId: string; temporada: number }[],
  novas: string[],
  temporada: number,
): { ligaId: string; temporada: number }[] {
  if (novas.length === 0) return atual;
  const chave = new Set(atual.map((c) => `${c.ligaId}-${c.temporada}`));
  const out = [...atual];
  for (const ligaId of novas) {
    const k = `${ligaId}-${temporada}`;
    if (!chave.has(k)) { chave.add(k); out.push({ ligaId, temporada }); }
  }
  return out;
}

// ───────── Simulação INCREMENTAL de temporada (modo espectador, sem travar o navegador) ─────────

type SimRun = {
  temporadaAtual: number;
  timeUsuarioId: string | null;
  currentPartidas: Partida[];
  currentData: string;
  novasMensagens: Mensagem[];
  currentNoticias: string[];
  pontosRanking: PontuacaoRanking[];
  competicoesPremiadas: string[];
  canceladasAcum: { ligaId: string; temporada: number }[];
  transferencias: TransferenciaLog[];
  dbTimes: Time[];
  dbSelecoes: Time[];
  mundoSelecao: MundoSelecao | null;
  dbLigas: Liga[];
  ligasPorId: Map<string, Liga>;
  /** 1ª passada de transições já varreu TODAS as ligas (as seguintes só olham as tocadas). */
  varreuTodasLigas: boolean;
};

/** Estado transitório de UMA simulação de temporada em andamento (um por vez). */
let simRunAtual: SimRun | null = null;

function criarSimRun(state: GameState): SimRun {
  const db = useDatabaseStore.getState();
  const dbTimes = structuredClone(db.times);
  const dbSelecoes = structuredClone(db.selecoes).map((sel) => ({ ...sel, jogadores: [] as Jogador[] }));
  const dbLigas = structuredClone(db.ligas);
  return {
    temporadaAtual: state.temporadaAtual,
    timeUsuarioId: state.timeUsuarioId,
    currentPartidas: [...state.partidas],
    currentData: state.dataAtual,
    novasMensagens: [],
    currentNoticias: [],
    pontosRanking: state.pontosRanking,
    competicoesPremiadas: state.competicoesPremiadas,
    canceladasAcum: state.temporadasCanceladas,
    transferencias: state.transferencias,
    dbTimes,
    dbSelecoes,
    mundoSelecao: null,
    dbLigas,
    ligasPorId: new Map(dbLigas.map((l) => [l.id, l])),
    varreuTodasLigas: false,
  };
}

/**
 * Processa a PRÓXIMA data com jogos (viradas de mês cruzadas + partidas do dia + transições +
 * créditos). Muta o `run`. Retorna true se ainda há jogos a disputar; false = temporada concluída.
 */
// PERF (dev): acumuladores de tempo por fase da simulação — lidos via window.__perfSim.
const __perfSim: Record<string, number> = {};
if (import.meta.env.DEV) (globalThis as Record<string, unknown>).__perfSim = __perfSim;
const __marca = import.meta.env.DEV
  ? (fase: string, t0: number) => { __perfSim[fase] = (__perfSim[fase] ?? 0) + (performance.now() - t0); }
  : () => {};

function simPassoData(run: SimRun): boolean {
  let proxData: string | null = null;
  for (const p of run.currentPartidas) {
    if (p.jogada || !p.data) continue;
    if (proxData === null || p.data < proxData) proxData = p.data;
  }
  if (proxData === null) return false;

  let __t = performance.now();
  // Viradas de mês cruzadas → economia/base de TODOS os clubes.
  for (const primeiroDia of primeirosDiasCruzados(run.currentData, proxData)) {
    const resultado = processarMesGlobal(run.dbTimes, run.dbLigas, primeiroDia, run.temporadaAtual, run.timeUsuarioId);
    run.novasMensagens.push(...resultado.mensagens);
    if (resultado.logs.length > 0) run.transferencias = [...resultado.logs, ...run.transferencias].slice(0, 2000);
  }
  __marca('mesGlobal', __t);
  __t = performance.now();
  // 😴 Recuperação diária dos dias que passam até a próxima data com jogos (inclusive o dia do jogo).
  const diasRecuperacao = diasEntre(run.currentData, proxData) + 1;
  for (const t of run.dbTimes) {
    recuperarEnergiaDiaria(t, diasRecuperacao);
    curarLesoes(t, proxData);
  }
  __marca('energiaLesoes', __t);
  run.currentData = proxData;

  __t = performance.now();
  const timesAtualizados = new Map<string, Time>([...run.dbTimes, ...run.dbSelecoes].map((t) => [t.id, t]));
  // Índice de agenda por time — uma construção para todos os jogos desta data.
  const agenda = agendaPorTime(run.currentPartidas);
  __marca('indices', __t);
  const ligasTocadas = new Set<string>();
  const novasPartidas = run.currentPartidas.map((p) => {
    if (p.jogada || p.data !== run.currentData) return p;
    const m = timesAtualizados.get(p.mandanteId);
    const v = timesAtualizados.get(p.visitanteId);
    if (!m || !v) return p;
    if (p.bye) return p;
    ligasTocadas.add(p.ligaId);

    let __tp = performance.now();
    // 🤖 IA escala para este jogo (rotação por prioridade de competição e energia).
    prepararSelecoesNaPartida(m, v, run, run.currentData);
    if (m.id !== run.timeUsuarioId && !m.selecaoPaisId) escalarIAParaPartida(m, p, run.currentPartidas, run.ligasPorId, run.currentData, agenda);
    if (v.id !== run.timeUsuarioId && !v.selecaoPaisId) escalarIAParaPartida(v, p, run.currentPartidas, run.ligasPorId, run.currentData, agenda);
    __marca('escalacaoIA', __tp);

    __tp = performance.now();
    if (!m.selecaoPaisId) ajustarEscalacaoElegivel(m, p.ligaId, run.currentData);
    if (!v.selecaoPaisId) ajustarEscalacaoElegivel(v, p.ligaId, run.currentData);

    const startersM = titularesDaPartida(m, p.ligaId, run.currentData);
    const startersV = titularesDaPartida(v, p.ligaId, run.currentData);
    const startersMIds = new Set(startersM.map((j) => j.id));
    const startersVIds = new Set(startersV.map((j) => j.id));

    if (m.selecaoPaisId) aplicarQuimicaSelecao(m, startersMIds, mundoSelecaoDoRun(run).clubeDe);
    else aplicarQuimicaPreJogo(m, startersMIds, mapaPaises(useDatabaseStore.getState().paises));
    if (v.selecaoPaisId) aplicarQuimicaSelecao(v, startersVIds, mundoSelecaoDoRun(run).clubeDe);
    else aplicarQuimicaPreJogo(v, startersVIds, mapaPaises(useDatabaseStore.getState().paises));
    __marca('elegibilidadeQuimica', __tp);

    __tp = performance.now();
    // Disciplina antes do placar (expulsão pesa no resultado).
    const evM = processarDisciplinaPosJogo(m, startersMIds, p.ligaId, run.currentData, taticaEfetiva(m).intensidade, slidersEfetivos(m.tatica).agressividade);
    const evV = processarDisciplinaPosJogo(v, startersVIds, p.ligaId, run.currentData, taticaEfetiva(v).intensidade, slidersEfetivos(v.tatica).agressividade);
    __marca('disciplina', __tp);

    __tp = performance.now();
    const r = simularPartida(p, m, v, 1, {
      vermelhosMandante: evM.vermelhos.length,
      vermelhosVisitante: evV.vermelhos.length,
      titularesMandante: startersM,
      titularesVisitante: startersV,
    });
    __marca('simularPartida', __tp);
    __tp = performance.now();
    if (!m.selecaoPaisId) processarBilheteria(m, run.ligasPorId.get(p.ligaId));

    const atribuirGols = (starters: any[], qtdGols: number) => {
      if (starters.length === 0 || qtdGols <= 0) return;
      const pesoPosicao = (pos: string) => (pos === 'ATA' ? 5 : pos === 'MEI' ? 3 : pos === 'LAT' || pos === 'ZAG' ? 1 : 0);
      const pool: any[] = [];
      starters.forEach((j) => { const peso = pesoPosicao(j.posicao); for (let i = 0; i < peso; i++) pool.push(j); });
      const poolAlvo = pool.length > 0 ? pool : starters;
      for (let g = 0; g < qtdGols; g++) {
        const lucky = poolAlvo[Math.floor(Math.random() * poolAlvo.length)];
        lucky.gols = (lucky.gols ?? 0) + 1;
        lucky.moral = Math.min(100, (lucky.moral ?? 70) + 5);
      }
    };
    atribuirGols(startersM, r.golsMandante);
    atribuirGols(startersV, r.golsVisitante);

    aplicarPosJogo(alvoPosJogo(m, run), startersMIds, r.golsMandante, r.golsVisitante, fatorIntensidadeEnergia(taticaEfetiva(m).intensidade) * fatorEnergiaMicro(m.tatica), { estrategiaCraque: estrategiaEfetiva(m.tatica) === 'jogar-pelo-craque' });
    aplicarPosJogo(alvoPosJogo(v, run), startersVIds, r.golsVisitante, r.golsMandante, fatorIntensidadeEnergia(taticaEfetiva(v).intensidade) * fatorEnergiaMicro(v.tatica), { estrategiaCraque: estrategiaEfetiva(v.tatica) === 'jogar-pelo-craque' });

    if (!m.selecaoPaisId) registrarEntrosamentoPosJogo(m, startersMIds);
    if (!v.selecaoPaisId) registrarEntrosamentoPosJogo(v, startersVIds);
    // ✈️ Jogo de seleção: todo o elenco convocado fica 7 dias indisponível para o CLUBE.
    if (m.selecaoPaisId) marcarConvocadosPosJogo(m, run.currentData);
    if (v.selecaoPaisId) marcarConvocadosPosJogo(v, run.currentData);
    __marca('posJogo', __tp);

    return { ...p, golsMandante: r.golsMandante, golsVisitante: r.golsVisitante, jogada: true };
  });

  run.currentPartidas = novasPartidas;

  __t = performance.now();
  // Depois da 1ª varredura completa, só as ligas com jogo nesta data são re-examinadas.
  const tocadas = run.varreuTodasLigas ? ligasTocadas : undefined;
  run.varreuTodasLigas = true;
  const transitionResult = processarTransicaoEstagios(run.currentPartidas, run.dbLigas, run.dbTimes, run.currentData, tocadas);
  run.currentPartidas = transitionResult.partidasAtualizadas;
  if (transitionResult.novasNoticias.length > 0) run.currentNoticias.unshift(...transitionResult.novasNoticias);
  run.canceladasAcum = mesclarCanceladas(run.canceladasAcum, transitionResult.canceladas, run.temporadaAtual);

  const creditos = creditarCompeticoesConcluidas(run.currentPartidas, run.dbLigas, run.dbTimes, {
    temporada: run.temporadaAtual,
    competicoesPremiadas: run.competicoesPremiadas,
    paises: useDatabaseStore.getState().paises,
    selecoes: run.dbSelecoes,
  }, tocadas);
  if (creditos.competicoesPremiadasNovas.length > 0) {
    run.pontosRanking = aplicarCreditosRanking(run.pontosRanking, run.temporadaAtual, creditos.creditosRanking);
    run.competicoesPremiadas = [...run.competicoesPremiadas, ...creditos.competicoesPremiadasNovas];
    run.currentNoticias.unshift(...creditos.novasNoticias);
  }
  __marca('transicoesCreditos', __t);

  run.currentData = addDias(run.currentData, 1);
  return true;
}

/** Grava o resultado da simulação de volta no banco e no game store. */
function commitSimRun(run: SimRun, set: (partial: Partial<GameState> | ((s: GameState) => Partial<GameState>)) => void): void {
  useDatabaseStore.setState({ times: run.dbTimes, ligas: run.dbLigas, selecoes: run.dbSelecoes.map((sel) => ({ ...sel, jogadores: [] })) });
  set((s) => ({
    partidas: run.currentPartidas,
    dataAtual: run.currentData,
    mensagens: mesclarMensagens(s.mensagens, [
      ...run.novasMensagens,
      ...stringsParaMensagens(run.currentNoticias.slice(0, 60), run.currentData, run.temporadaAtual),
    ]),
    propostasRecebidas: [],
    pontosRanking: run.pontosRanking,
    competicoesPremiadas: run.competicoesPremiadas,
    transferencias: run.transferencias,
    temporadasCanceladas: run.canceladasAcum,
  }));
}

export const useGameStore = create<GameState>()(
  persist(
    (set, get) => ({
      ...inicial,
      iniciarCarreira: (timeId, ligaId, nacionalidade = null) => {
        const db = useDatabaseStore.getState();
        const ano = db.temporadaInicial;
        const ligasPop = montarCompeticoes(db.ligas, [], [], ano, db.times, db.paises, ano, db.selecoes, []);
        const mercado = executarMercadoIA(db.times, ano, toISO(new Date(ano, 0, 1)), timeId);
        // Economia: infraestrutura inicial por overall + patrocínios + base inicial de todos os clubes.
        seedInstalacoesIniciais(mercado.times);
        renovarPatrocinios(mercado.times, ligasPop, ano);
        const paisPorIdSeed = new Map(db.paises.map((p) => [p.id, p]));
        mercado.times.forEach((t) => seedBaseInicial(t, ano, t.paisId ? paisPorIdSeed.get(t.paisId) : null));
        // 🌍 Cota inicial: todo país nasce com ≥ 44 jogadores em atividade (sem envelhecer o pool).
        useDatabaseStore.setState({
          agentesLivres: processarAgentesLivresAnual(db.agentesLivres ?? [], [], mercado.times, db.paises, ano, { envelhecer: false }),
        });
        // 🌟 Mundo nasce com ~5 Ídolos e ~50 Estrelas (os melhores jogadores do banco).
        rebalancearEstrelatoInicial(mercado.times);
        // 🏛️ Inicializa reputação dos clubes (= overall) e censo demográfico de potenciais.
        seedReputacaoClubes(mercado.times);
        atualizarCenso(mercado.times);
        const noticiasMilagre = sortearTecnicosMilagrosos(mercado.times, timeId);
        db.setAll({ times: mercado.times, ligas: ligasPop, paises: db.paises, estados: db.estados });
        const { partidas, canceladas } = escalonarTemporada(ligasPop, ano, ano);
        // Lista inicial de clubes interessados (reputação base — só clubes fracos no começo).
        const repInicial = 22;
        const interessados = gerarInteressados({ reputacao: repInicial, nacionalidade, atual: [], excluir: [timeId] }, mercado.times);
        set({
          ...inicial,
          temporadaAtual: ano,
          dataAtual: toISO(new Date(ano, 0, 1)),
          transferencias: mercado.logs,
          timeUsuarioId: timeId,
          ligaUsuarioId: ligaId,
          partidas,
          nacionalidade,
          clubesInteressados: interessados,
          temporadasCanceladas: canceladas.map((id) => ({ ligaId: id, temporada: ano })),
          mensagens: [
            novaMensagem(toISO(new Date(ano, 0, 1)), ano, 'diretoria',
              `Bem-vindo! Temporada ${ano} iniciada`,
              'A diretoria deseja boa sorte no comando. Gerencie o elenco, as finanças e as categorias de base — e traga títulos!'),
            ...stringsParaMensagens(noticiasMilagre.slice(0, 5), toISO(new Date(ano, 0, 1)), ano),
          ],
        });
      },
      atualizarInteressados: () => {
        const s = get();
        if (!s.timeUsuarioId) return;
        const db = useDatabaseStore.getState();
        const interessados = gerarInteressados(
          { reputacao: s.reputacaoManager, nacionalidade: s.nacionalidade, atual: s.clubesInteressados, excluir: [s.timeUsuarioId] },
          db.times,
        );
        set({ clubesInteressados: interessados });
      },
      regenerarInteressados: (completo = true) => {
        const s = get();
        if (!s.timeUsuarioId) return;
        const db = useDatabaseStore.getState();
        const interessados = gerarInteressados(
          { reputacao: s.reputacaoManager, nacionalidade: s.nacionalidade, atual: completo ? [] : s.clubesInteressados, excluir: [s.timeUsuarioId] },
          db.times,
        );
        set({ clubesInteressados: interessados });
      },
      assumirClube: (timeId) => {
        const s = get();
        const db = useDatabaseStore.getState();
        const time = db.times.find((t) => t.id === timeId);
        if (!time) return;
        const novaLigaId = ligaPrincipalDoTime(db.ligas, timeId)?.id ?? s.ligaUsuarioId;
        // Troca de comando SEM resetar a temporada: herda classificação, jogos e finanças do clube.
        const interessados = gerarInteressados(
          { reputacao: s.reputacaoManager, nacionalidade: s.nacionalidade, atual: s.clubesInteressados, excluir: [timeId] },
          db.times,
        );
        set({
          timeUsuarioId: timeId,
          ligaUsuarioId: novaLigaId,
          clubesInteressados: interessados,
          mensagens: mesclarMensagens(s.mensagens, [novaMensagem(s.dataAtual, s.temporadaAtual, 'diretoria',
            `Novo comando: ${time.nome}`,
            `Você assumiu o comando do ${time.nome} no meio da temporada. Herdou a campanha em andamento — boa sorte!`)]),
        });
      },
      assumirSelecao: (selecaoId) => {
        const s = get();
        const db = useDatabaseStore.getState();
        const sel = db.selecoes.find((x) => x.id === selecaoId);
        if (!sel) return;
        // 🏳️ NUNCA clube e seleção ao mesmo tempo: assumir a seleção larga o clube (vira IA).
        const interessados = gerarInteressados(
          { reputacao: s.reputacaoManager, nacionalidade: s.nacionalidade, atual: s.clubesInteressados, excluir: [selecaoId] },
          db.times,
        );
        set({
          timeUsuarioId: selecaoId,
          ligaUsuarioId: null,
          clubesInteressados: interessados,
          mensagens: mesclarMensagens(s.mensagens, [novaMensagem(s.dataAtual, s.temporadaAtual, 'diretoria',
            `Novo comando: Seleção ${sel.nome}`,
            `A federação confiou a você a Seleção de ${sel.nome}. Convoque os 23 na página Seleção — e lembre: técnico de seleção não comanda clube.`)]),
        });
      },
      ajustarReputacao: (delta) => {
        set((s) => ({
          reputacaoManager: Math.max(5, Math.min(100, s.reputacaoManager + delta)),
        }));
      },
      creditarTitulos: (titulos) => {
        set((s) => {
          const ja = new Set(s.titulosManager.map((t) => `${t.temporada}|${t.ligaId}`));
          const novos = titulos.filter((t) => !ja.has(`${t.temporada}|${t.ligaId}`));
          return novos.length ? { titulosManager: [...s.titulosManager, ...novos] } : {};
        });
      },
      registrarAnoCarreira: (ano) => {
        set((s) => ({
          historicoCarreira: [ano, ...s.historicoCarreira],
        }));
      },
      setNacionalidade: (paisId, aplicarAgora) => {
        if (aplicarAgora) {
          set({ nacionalidade: paisId, nacionalidadePendente: null });
          get().atualizarInteressados();
        } else {
          set({ nacionalidadePendente: paisId });
        }
      },
      registrarTransferencia: (t) =>
        set((s) => ({
          transferencias: [
            {
              ...t,
              id: `tr-${Math.random().toString(36).substring(2, 9)}`,
              temporada: s.temporadaAtual,
              data: s.dataAtual,
            },
            ...s.transferencias,
          ].slice(0, 2000),
        })),
      resetarHistorico: () => {
        const db = useDatabaseStore.getState();
        db.resetarProgresso();
        set({ ...inicial, temporadaAtual: db.temporadaInicial, dataAtual: toISO(new Date(db.temporadaInicial, 0, 1)) });
      },
      setPartidas: (p) => set({ partidas: p }),
      agendarAmistoso: (adversarioId, data) => {
        const s = get();
        const uid = s.timeUsuarioId;
        if (!uid || s.modoEspectador) return { ok: false, motivo: 'Você precisa comandar um time.' };
        if (adversarioId === uid) return { ok: false, motivo: 'Escolha um adversário diferente.' };
        if (data <= s.dataAtual) return { ok: false, motivo: 'A data precisa ser no futuro.' };
        const anoData = Number(data.slice(0, 4));
        // Teto por temporada: conta amistosos do usuário no ano-calendário da data escolhida.
        const jaMarcados = s.partidas.filter(
          (p) => p.amistoso && !p.jogada && (p.mandanteId === uid || p.visitanteId === uid) &&
            p.data != null && p.data.slice(0, 4) === String(anoData),
        ).length;
        if (jaMarcados >= MAX_AMISTOSOS_TEMPORADA) {
          return { ok: false, motivo: `Limite de ${MAX_AMISTOSOS_TEMPORADA} amistosos por temporada atingido.` };
        }
        // Só em data LIVRE do usuário (nenhum jogo já marcado nesse dia).
        const ocupado = s.partidas.some(
          (p) => !p.jogada && p.data === data && (p.mandanteId === uid || p.visitanteId === uid),
        );
        if (ocupado) return { ok: false, motivo: 'Você já tem um jogo nesse dia.' };
        const amistoso: Partida = {
          id: `amis-${anoData}-${Math.random().toString(36).slice(2, 9)}`,
          ligaId: LIGA_AMISTOSO,
          rodada: 0,
          data,
          mandanteId: uid,
          visitanteId: adversarioId,
          golsMandante: null,
          golsVisitante: null,
          jogada: false,
          amistoso: true,
        };
        set({ partidas: [...s.partidas, amistoso] });
        return { ok: true };
      },
      cancelarAmistoso: (partidaId) =>
        set((s) => ({ partidas: s.partidas.filter((p) => !(p.id === partidaId && p.amistoso && !p.jogada)) })),
      avancarDia: (autoUsuario = false) => {
        const run = criarCarreiraRun(get());
        simularDiaRun(run, autoUsuario);
        commitCarreiraRun(run, set);
      },
      avancarDiasIniciar: () => {
        carreiraRunAtual = criarCarreiraRun(get());
      },
      avancarDiasPasso: (autoUsuario = false) => {
        const run = carreiraRunAtual;
        if (!run) return null;
        simularDiaRun(run, autoUsuario);
        return { dataAtual: run.dataAtual, meuJogoHoje: meuJogoHojeNoRun(run), fimDeTemporada: run.fimDeTemporada };
      },
      avancarDiasFinalizar: () => {
        if (carreiraRunAtual) {
          commitCarreiraRun(carreiraRunAtual, set);
          carreiraRunAtual = null;
        }
      },
      avancarSemana: () => {
        const run = criarCarreiraRun(get());
        for (let i = 0; i < 7 && !run.fimDeTemporada; i++) simularDiaRun(run);
        commitCarreiraRun(run, set);
      },
      avancarAteProximaPartida: () => {
        const state = get();
        if (!state.timeUsuarioId) return;
        const futuras = state.partidas
          .filter((p) => !p.jogada && p.data && p.data > state.dataAtual)
          .filter((p) => p.mandanteId === state.timeUsuarioId || p.visitanteId === state.timeUsuarioId)
          .sort((a, b) => (a.data! < b.data! ? -1 : 1));
        const alvo = futuras[0]?.data;
        if (!alvo) return;
        const run = criarCarreiraRun(state);
        let count = 0;
        while (run.dataAtual < alvo && !run.fimDeTemporada && count < 366) {
          simularDiaRun(run);
          count++;
        }
        commitCarreiraRun(run, set);
      },
      continuar: () => {
        // Avança o tempo e PARA em dias de jogo do usuário (o jogo do dia ainda não simulado).
        const s0 = get();
        if (!s0.timeUsuarioId) { get().avancarDia(); return; }
        const ehMeuJogoHojeStore = s0.partidas.some(
          (p) => !p.jogada && !p.bye && p.data != null && p.data <= s0.dataAtual &&
            (p.mandanteId === s0.timeUsuarioId || p.visitanteId === s0.timeUsuarioId),
        );
        if (ehMeuJogoHojeStore) {
          // Joga o dia do jogo (simula) e para no dia seguinte.
          get().avancarDia();
          return;
        }
        const run = criarCarreiraRun(s0);
        let passos = 0;
        while (passos < 40) {
          simularDiaRun(run);
          passos++;
          if (meuJogoHojeNoRun(run) || run.fimDeTemporada) break;
        }
        commitCarreiraRun(run, set);
      },
      addNoticia: (msg) =>
        set((s) => ({
          mensagens: mesclarMensagens(s.mensagens, stringsParaMensagens([msg], s.dataAtual, s.temporadaAtual)),
        })),
      addMensagem: (tipo, titulo, corpo) =>
        set((s) => ({
          mensagens: mesclarMensagens(s.mensagens, [novaMensagem(s.dataAtual, s.temporadaAtual, tipo, titulo, corpo)]),
        })),
      marcarLida: (id) =>
        set((s) => ({ mensagens: s.mensagens.map((m) => (m.id === id ? { ...m, lida: true } : m)) })),
      marcarTodasLidas: () =>
        set((s) => ({ mensagens: s.mensagens.map((m) => (m.lida ? m : { ...m, lida: true })) })),
      salvarTaticaAtual: (nome) => {
        const s = get();
        if (!s.timeUsuarioId || !nome.trim()) return;
        const db = useDatabaseStore.getState();
        let time = db.times.find((t) => t.id === s.timeUsuarioId);
        let ehSelecao = false;
        if (!time) {
          time = db.selecoes.find((t) => t.id === s.timeUsuarioId);
          if (time) {
            ehSelecao = true;
          }
        }
        if (!time) return;

        const titulares = ehSelecao
          ? Object.entries(time.escalacaoSelecao ?? {}).filter(([, est]) => est === 'titular').map(([id]) => id)
          : time.jogadores.filter((j) => j.escalado === 'titular').map((j) => j.id);

        const reservas = ehSelecao
          ? Object.entries(time.escalacaoSelecao ?? {}).filter(([, est]) => est === 'reserva').map(([id]) => id)
          : time.jogadores.filter((j) => j.escalado === 'reserva').map((j) => j.id);

        const snapshot: TaticaSalva = {
          id: `tat-${Math.random().toString(36).substring(2, 9)}`,
          nome: nome.trim().slice(0, 40),
          tatica: structuredClone(time.tatica ?? {}) as TaticaSalva['tatica'],
          titulares,
          reservas,
          ordemPosicao: structuredClone(time.ordemPosicao ?? {}),
        };
        set((st) => {
          const semDuplicata = st.taticasSalvas.filter((t) => t.nome !== snapshot.nome);
          return { taticasSalvas: [...semDuplicata, snapshot].slice(-20) };
        });
      },
      aplicarTaticaSalva: (taticaId) => {
        const s = get();
        const salva = s.taticasSalvas.find((t) => t.id === taticaId);
        if (!salva || !s.timeUsuarioId) return;
        const db = useDatabaseStore.getState();
        let time = db.times.find((t) => t.id === s.timeUsuarioId);
        let ehSelecao = false;
        if (!time) {
          time = db.selecoes.find((t) => t.id === s.timeUsuarioId);
          if (time) {
            ehSelecao = true;
          }
        }
        if (!time) return;
        const titulares = new Set(salva.titulares);
        const reservas = new Set(salva.reservas);

        if (ehSelecao) {
          const escalacaoSelecao: Record<string, 'titular' | 'reserva' | 'cortado'> = {};
          (time.convocados ?? []).forEach((jid) => {
            escalacaoSelecao[jid] = titulares.has(jid)
              ? 'titular'
              : reservas.has(jid)
              ? 'reserva'
              : 'cortado';
          });
          useDatabaseStore.setState({
            selecoes: db.selecoes.map((sel) =>
              sel.id !== s.timeUsuarioId
                ? sel
                : {
                    ...sel,
                    tatica: { ...(sel.tatica ?? {}), ...structuredClone(salva.tatica) },
                    ordemPosicao: structuredClone(salva.ordemPosicao ?? {}),
                    escalacaoCampo: {},
                    escalacaoSelecao,
                  }
            ),
          });
        } else {
          useDatabaseStore.setState({
            times: db.times.map((t) =>
              t.id !== s.timeUsuarioId
                ? t
                : {
                    ...t,
                    tatica: { ...(t.tatica ?? {}), ...structuredClone(salva.tatica) },
                    ordemPosicao: structuredClone(salva.ordemPosicao ?? {}),
                    escalacaoCampo: {},
                    jogadores: t.jogadores.map((j) => ({
                      ...j,
                      escalado: titulares.has(j.id) ? ('titular' as const) : reservas.has(j.id) ? ('reserva' as const) : ('cortado' as const),
                    })),
                  },
            ),
          });
        }
      },
      excluirTaticaSalva: (taticaId) =>
        set((s) => ({
          taticasSalvas: s.taticasSalvas.filter((t) => t.id !== taticaId),
          taticasPorPartida: Object.fromEntries(
            Object.entries(s.taticasPorPartida).filter(([, tid]) => tid !== taticaId),
          ),
        })),
      setTaticaPartida: (partidaId, taticaId) =>
        set((s) => {
          const novo = { ...s.taticasPorPartida };
          if (taticaId) novo[partidaId] = taticaId;
          else delete novo[partidaId];
          return { taticasPorPartida: novo };
        }),
      setTaticaFase: (ligaId, faseNome, taticaId) =>
        set((s) => {
          const novo = { ...s.taticasPorFase };
          const chave = `${ligaId}|${faseNome}`;
          if (taticaId) novo[chave] = taticaId;
          else delete novo[chave];
          return { taticasPorFase: novo };
        }),
      salvarJogada: (jogada) =>
        set((s) => ({
          playbook: [...s.playbook.filter((j) => j.id !== jogada.id), jogada].slice(-40),
        })),
      excluirJogada: (jogadaId) => {
        const s = get();
        // Desativa a jogada na tática do clube/seleção atual do usuário.
        if (s.timeUsuarioId) {
          const db = useDatabaseStore.getState();
          let time = db.times.find((t) => t.id === s.timeUsuarioId);
          let ehSelecao = false;
          if (!time) {
            time = db.selecoes.find((sel) => sel.id === s.timeUsuarioId);
            if (time) ehSelecao = true;
          }
          const ativas = time?.tatica?.jogadasAtivas;
          if (ativas && Object.values(ativas).some((ids) => ids?.includes(jogadaId))) {
            const limpo = Object.fromEntries(
              Object.entries(ativas).map(([sit, ids]) => [sit, (ids ?? []).filter((id) => id !== jogadaId)]),
            );
            if (ehSelecao) {
              useDatabaseStore.setState({
                selecoes: db.selecoes.map((sel) =>
                  sel.id === s.timeUsuarioId ? { ...sel, tatica: { ...sel.tatica!, jogadasAtivas: limpo } } : sel,
                ),
              });
            } else {
              useDatabaseStore.setState({
                times: db.times.map((t) =>
                  t.id === s.timeUsuarioId ? { ...t, tatica: { ...t.tatica!, jogadasAtivas: limpo } } : t,
                ),
              });
            }
          }
        }
        set((st) => ({
          playbook: st.playbook.filter((j) => j.id !== jogadaId),
          // Limpa também as ativações dentro das táticas salvas (snapshots).
          taticasSalvas: st.taticasSalvas.map((t) => {
            const ativas = t.tatica.jogadasAtivas;
            if (!ativas || !Object.values(ativas).some((ids) => ids?.includes(jogadaId))) return t;
            return {
              ...t,
              tatica: {
                ...t.tatica,
                jogadasAtivas: Object.fromEntries(
                  Object.entries(ativas).map(([sit, ids]) => [sit, (ids ?? []).filter((id) => id !== jogadaId)]),
                ),
              },
            };
          }),
        }));
      },
      addProposta: (p) =>
        set((s) => ({ propostasRecebidas: [...s.propostasRecebidas, p] })),
      removerProposta: (id) =>
        set((s) => ({
          propostasRecebidas: s.propostasRecebidas.filter((x) => x.id !== id),
        })),
      reset: () => set({ ...inicial }),
      completarRodada: (partidasJogadas, timesAtualizados, novasNoticias) => {
        const state = get();
        const db = useDatabaseStore.getState();
        const ligasPorId = new Map(db.ligas.map((l) => [l.id, l]));
        const novasPropostas = [...state.propostasRecebidas];
        const mensagensDiretas: Mensagem[] = [];
        const meuTime = timesAtualizados.find((t) => t.id === state.timeUsuarioId);

        // 💵 Bilheteria dos mandantes desta rodada
        const timesPorId = new Map(timesAtualizados.map((t) => [t.id, t]));
        for (const p of partidasJogadas) {
          if (p.bye) continue;
          const mandante = timesPorId.get(p.mandanteId);
          if (mandante) processarBilheteria(mandante, ligasPorId.get(p.ligaId));
        }

        if (meuTime) {
          const outrosTimes = timesAtualizados.filter((t) => t.id !== state.timeUsuarioId);
          if (outrosTimes.length > 0) {
            meuTime.jogadores.forEach((j) => {
              if (j.aVenda) {
                if (Math.random() < 0.1) {
                  const jaTemProp = novasPropostas.some((p) => p.jogadorId === j.id);
                  if (!jaTemProp) {
                    const comprador = outrosTimes[Math.floor(Math.random() * outrosTimes.length)];
                    const percent = 0.8 + Math.random() * 0.35;
                    const valorOferta = Math.round((j.valor * percent) / 10000) * 10000;
                    const novaProp: PropostaRecebida = {
                      id: `prop-${Math.random().toString(36).substring(2, 9)}`,
                      jogadorId: j.id,
                      timeCompradorId: comprador.id,
                      valorOferta,
                    };
                    novasPropostas.push(novaProp);
                    mensagensDiretas.push(novaMensagem(state.dataAtual, state.temporadaAtual, 'transferencia',
                      `${comprador.nome} fez proposta por ${j.nome}`,
                      `O ${comprador.nome} enviou uma proposta de ${formatMoney(valorOferta)} por ${j.nome}. Responda no Mercado.`));
                  }
                }
              }
            });
          }
        }

        const partidasMap = new Map(partidasJogadas.map((p) => [p.id, p]));
        const partidasAtualizadas = state.partidas.map((p) => partidasMap.get(p.id) || p);

        // 😴 Recuperação diária (avançamos 1 dia ao completar a rodada).
        for (const t of timesAtualizados) recuperarEnergiaDiaria(t, 1);

        // Entrosamento + disciplina: credita convívio/jogo e sorteia cartões/lesões da rodada.
        const noticiasDisciplinaRodada: string[] = [];
        const timesPorIdQ = new Map(timesAtualizados.map((t) => [t.id, t]));
        for (const p of partidasJogadas) {
          if (p.bye) continue;
          for (const tid of [p.mandanteId, p.visitanteId]) {
            const t = timesPorIdQ.get(tid);
            if (!t) continue;
            const ids = new Set(obterTitularesFallback(t).map((j) => j.id));
            registrarEntrosamentoPosJogo(t, ids);
            aplicarQuimicaPreJogo(t, ids, mapaPaises(useDatabaseStore.getState().paises)); // atualiza o valor exibido de química do time
            const ev = processarDisciplinaPosJogo(t, ids, p.ligaId, state.dataAtual, taticaEfetiva(t).intensidade);
            if (tid === state.timeUsuarioId) {
              const ligaNome = ligasPorId.get(p.ligaId)?.nome ?? 'competição';
              noticiasDisciplinaRodada.push(...noticiasDisciplina(ev, ligaNome));
            }
          }
        }

        const idsAntesTransicao = new Set(partidasAtualizadas.map((p) => p.id));
        const transitionResult = processarTransicaoEstagios(
          partidasAtualizadas,
          db.ligas,
          timesAtualizados,
          state.dataAtual
        );
        const finalPartidas = transitionResult.partidasAtualizadas;

        // 🗂️ Fases previstas que viraram jogos reais herdam a tática pré-selecionada na Agenda.
        const taticasPorPartidaMigradas = migrarTaticasDePrevisao(
          finalPartidas.filter((p) => !idsAntesTransicao.has(p.id)),
          finalPartidas, ligasPorId, state.timeUsuarioId, state.taticasPorFase, state.taticasPorPartida,
        );

        // Crédito de premiações das competições concluídas.
        const creditos = creditarCompeticoesConcluidas(finalPartidas, db.ligas, timesAtualizados, {
          temporada: state.temporadaAtual,
          competicoesPremiadas: state.competicoesPremiadas,
          paises: db.paises,
          selecoes: db.selecoes,
        });
        let pontosRanking = state.pontosRanking;
        let competicoesPremiadas = state.competicoesPremiadas;
        const noticiasPremio: string[] = [];
        if (creditos.competicoesPremiadasNovas.length > 0) {
          pontosRanking = aplicarCreditosRanking(pontosRanking, state.temporadaAtual, creditos.creditosRanking);
          competicoesPremiadas = [...competicoesPremiadas, ...creditos.competicoesPremiadasNovas];
          noticiasPremio.push(...creditos.novasNoticias);
        }

        // 🛑 FRONTEIRA DO ANO: jogar a partida em 31/Dez NÃO empurra o tempo para 1/Jan (isso é
        // a próxima temporada). A data trava em 31/Dez e a UI oferece "Terminar Temporada".
        const fimAno = `${state.temporadaAtual}-12-31`;
        const cruzariaAno = state.dataAtual >= fimAno;
        const dataAvancada = cruzariaAno ? fimAno : addDias(state.dataAtual, 1);

        // 📅 Virada de mês (avançamos 1 dia ao completar a rodada) — não ocorre no travamento de 31/Dez.
        let mensagensMes: Mensagem[] = [];
        let transferencias = state.transferencias;
        if (!cruzariaAno && mesDe(dataAvancada) !== mesDe(state.dataAtual)) {
          const resultado = processarMesGlobal(timesAtualizados, db.ligas, dataAvancada, state.temporadaAtual, state.timeUsuarioId);
          mensagensMes = resultado.mensagens;
          if (resultado.logs.length > 0) transferencias = [...resultado.logs, ...transferencias].slice(0, 2000);
        }

        const novosTimes = timesAtualizados.filter((t) => !t.selecaoPaisId);
        const novasSelecoes = timesAtualizados.filter((t) => t.selecaoPaisId).map((sel) => ({
          ...sel,
          jogadores: []
        }));

        useDatabaseStore.setState({
          times: novosTimes,
          selecoes: db.selecoes.map((s) => {
            const nova = novasSelecoes.find((ns) => ns.id === s.id);
            return nova ? { ...s, ...nova } : s;
          }),
        });

        const finalNoticias = [
          ...noticiasPremio,
          ...transitionResult.novasNoticias,
          ...noticiasDisciplinaRodada,
          ...novasNoticias,
        ];

        set({
          partidas: finalPartidas,
          propostasRecebidas: novasPropostas,
          pontosRanking,
          competicoesPremiadas,
          transferencias,
          taticasPorPartida: taticasPorPartidaMigradas,
          temporadasCanceladas: mesclarCanceladas(state.temporadasCanceladas, transitionResult.canceladas, state.temporadaAtual),
          mensagens: mesclarMensagens(state.mensagens, [
            ...mensagensDiretas,
            ...mensagensMes,
            ...stringsParaMensagens(finalNoticias, state.dataAtual, state.temporadaAtual),
          ]),
          dataAtual: dataAvancada,
        });
      },
      avancarTemporada: (partidasNovas, novoAno, noticiasAdicionais = []) => {
        set((s) => {
          // Naturalização: a nacionalidade pendente só passa a valer agora, na virada de temporada.
          const naturalizou = !!s.nacionalidadePendente && s.nacionalidadePendente !== s.nacionalidade;
          const nac = s.nacionalidadePendente ?? s.nacionalidade;
          return {
            temporadaAtual: novoAno,
            dataAtual: `${novoAno}-01-01`,
            partidas: partidasNovas,
            propostasRecebidas: [],
            taticasPorPartida: {}, // partidas da temporada anterior não existem mais
            taticasPorFase: {},
            nacionalidade: nac,
            nacionalidadePendente: null,
            mensagens: mesclarMensagens(s.mensagens, [
              novaMensagem(`${novoAno}-01-01`, novoAno, 'diretoria', `Nova temporada de ${novoAno} começou!`, 'Boa sorte na nova temporada!'),
              ...(naturalizou ? [novaMensagem(`${novoAno}-01-01`, novoAno, 'diretoria', 'Naturalização concluída', 'Sua nova nacionalidade passou a valer nesta temporada e agora influencia os clubes interessados.')] : []),
              ...stringsParaMensagens(noticiasAdicionais, `${novoAno}-01-01`, novoAno),
            ]),
          };
        });
      },
      aposentarTecnico: () => {
        const s = get();
        set({
          timeUsuarioId: null,
          ligaUsuarioId: null,
          modoEspectador: true,
          mensagens: mesclarMensagens(s.mensagens, [
            novaMensagem(s.dataAtual, s.temporadaAtual, 'noticia', 'Aposentadoria declarada', 'Você se aposentou do comando técnico e agora está no Modo Espectador.'),
          ]),
        });
      },
      voltarAtiva: () => {
        const s = get();
        const db = useDatabaseStore.getState();
        const interessados = gerarInteressados(
          {
            reputacao: s.reputacaoManager,
            nacionalidade: s.nacionalidade,
            atual: [],
            excluir: [],
          },
          db.times,
        );
        set({
          modoEspectador: false,
          clubesInteressados: interessados,
        });
      },
      iniciarModoEspectador: () => {
        const db = useDatabaseStore.getState();
        const ano = db.temporadaInicial;
        const ligasPop = montarCompeticoes(db.ligas, [], [], ano, db.times, db.paises, ano, db.selecoes, []);
        const mercado = executarMercadoIA(db.times, ano, toISO(new Date(ano, 0, 1)), null);
        seedInstalacoesIniciais(mercado.times);
        renovarPatrocinios(mercado.times, ligasPop, ano);
        const paisPorIdSeed = new Map(db.paises.map((p) => [p.id, p]));
        mercado.times.forEach((t) => seedBaseInicial(t, ano, t.paisId ? paisPorIdSeed.get(t.paisId) : null));
        // 🌍 Cota inicial: todo país nasce com ≥ 44 jogadores em atividade (sem envelhecer o pool).
        useDatabaseStore.setState({
          agentesLivres: processarAgentesLivresAnual(db.agentesLivres ?? [], [], mercado.times, db.paises, ano, { envelhecer: false }),
        });
        rebalancearEstrelatoInicial(mercado.times);
        // 🏛️ Inicializa reputação dos clubes e censo demográfico.
        seedReputacaoClubes(mercado.times);
        atualizarCenso(mercado.times);
        sortearTecnicosMilagrosos(mercado.times, null);
        db.setAll({ times: mercado.times, ligas: ligasPop, paises: db.paises, estados: db.estados });
        const { partidas, canceladas } = escalonarTemporada(ligasPop, ano, ano);
        set({
          ...inicial,
          temporadaAtual: ano,
          dataAtual: toISO(new Date(ano, 0, 1)),
          transferencias: mercado.logs,
          timeUsuarioId: null,
          ligaUsuarioId: null,
          partidas,
          temporadasCanceladas: canceladas.map((id) => ({ ligaId: id, temporada: ano })),
          modoEspectador: true,
          mensagens: [novaMensagem(toISO(new Date(ano, 0, 1)), ano, 'noticia', `Modo Espectador iniciado`, `Simulação da Temporada ${ano}.`)],
        });
      },
      // Simula a temporada inteira de uma vez (síncrono) — mantido p/ compat; a UI usa a versão
      // INCREMENTAL (iniciar/passo/finalizar) para exibir barra de progresso sem travar.
      simularTemporadaCompleta: () => {
        const run = criarSimRun(get());
        let guard = 0;
        while (guard++ < 20000 && simPassoData(run)) { /* processa até acabar */ }
        commitSimRun(run, set);
      },
      simularTemporadaIniciar: () => {
        simRunAtual = criarSimRun(get());
        return simRunAtual.currentPartidas.filter((p) => !p.bye).length;
      },
      simularTemporadaPasso: () => {
        const run = simRunAtual;
        if (!run) return { done: true, jogados: 0, total: 0 };
        const cont = simPassoData(run);
        let jogados = 0, total = 0;
        for (const p of run.currentPartidas) {
          if (p.bye) continue;
          total++;
          if (p.jogada) jogados++;
        }
        return { done: !cont, jogados, total };
      },
      simularTemporadaFinalizar: () => {
        if (simRunAtual) { commitSimRun(simRunAtual, set); simRunAtual = null; }
      },
      avancarTemporadaEspectador: () => {
        const state = get();
        const db = useDatabaseStore.getState();
        const novoAno = state.temporadaAtual + 1;

        // Arquiva o desfecho da temporada que encerra (antes de trocar rosters).
        const novoHistorico = arquivarTemporada(db.ligas, state.partidas, db.times, state.temporadaAtual);

        const retiredIds = new Set<string>();
        db.times.forEach((t) => {
          t.jogadores.forEach((j) => {
            const isGK = j.posicao === 'GOL';
            const limitAge = isGK ? 36 : 34;
            if (j.idade >= limitAge) {
              let chance = 0.15;
              if (j.idade === limitAge + 1) chance = 0.35;
              else if (j.idade === limitAge + 2) chance = 0.60;
              else if (j.idade >= limitAge + 3) chance = 0.90;

              if (Math.random() < chance) {
                retiredIds.add(j.id);
              }
            }
          });
        });

        // 🖊️ Agentes livres da virada: estrelas/ídolos com contrato expirado que o clube não
        // bancou nem conseguiu vender (raridade extrema, por design).
        const novosLivres: Jogador[] = [];

        const mundoPaises = criarMundoPaises(db.paises);
        const timesAtualizados = db.times.map((t) => {
          const teamCloned = structuredClone(t);
          const geo = geoDoTime(t.paisId, mundoPaises);
          const nivelCT = teamCloned.instalacoes?.centroTreinamento ?? 1;

          teamCloned.jogadores = teamCloned.jogadores.filter((j) => !retiredIds.has(j.id));

          // Estrelato com contrato expirado que o clube NÃO banca → agente livre.
          teamCloned.jogadores = teamCloned.jogadores.filter((j) => {
            if (!j.estrelato || j.contratoAte !== state.temporadaAtual) return true;
            if (teamCloned.saldo > salarioJusto(j) * 12) return true;
            novosLivres.push({ ...j, escalado: 'cortado', aVenda: false, contratoBase: false, salario: salarioJusto(j) });
            return false;
          });

          teamCloned.jogadores = teamCloned.jogadores.map((j) => {
            let contratoAte = j.contratoAte;
            let salario = j.salario;
            let contratoBase = j.contratoBase;
            if (j.contratoAte === state.temporadaAtual) {
              contratoAte = novoAno + Math.floor(Math.random() * 3) + 1;
              // Renegociação: fim de contrato (inclusive o de promoção da base) → salário justo.
              salario = salarioJusto(j);
              contratoBase = false;
            }
            const envelhecido: Jogador = {
              ...j,
              idade: j.idade + 1,
              jogos: 0,
              jogosMes: 0,
              gols: 0,
              cartoes: 0,
              energia: 100,
              moral: 75,
              contratoAte,
              salario,
              contratoBase,
            };
            resetarDisciplinaTemporada(envelhecido);
            // 📈 Progressão/declínio anual (CT acelera o desenvolvimento dos jovens).
            progredirJogadorAnual(envelhecido, nivelCT);
            envelhecido.valor = valorJogador(envelhecido.habilidade, envelhecido.idade, envelhecido.potencial, envelhecido.estrelato);
            return envelhecido;
          });

          // 🌱 Base: envelhece 1 ano; jovens 20+ saem (a IA promove/dispensa mensalmente).
          teamCloned.base = (teamCloned.base ?? [])
            .map((j) => ({ ...j, idade: j.idade + 1 }))
            .filter((j) => j.idade < 20);

          const originalCount = t.jogadores.length;
          const countDiff = originalCount - teamCloned.jogadores.length;

          for (let i = 0; i < countDiff; i++) {
            teamCloned.jogadores.push(gerarRegen(teamCloned.overall, novoAno, { geo }));
          }

          while (teamCloned.jogadores.length < 16) {
            teamCloned.jogadores.push(gerarRegen(teamCloned.overall - 6, novoAno, { jovem: true, geo }));
          }

          return teamCloned;
        });

        // Promoções/rebaixamentos via engine/zonas — mesma fonte usada pelo fim de temporada do
        // modo carreira. Vagas de QUALIFICAÇÃO para copa não entram aqui (quem popula a copa é o
        // montarCompeticoes, lendo a mesma classificacaoFinal).
        const movimentos = calcularMovimentacoes(db.ligas, state.partidas, db.times);
        const novasLigasTimes = aplicarMovimentacoes(db.ligas, movimentos);

        const ligasAtualizadas = db.ligas.map((l) => ({
          ...l,
          timesIds: novasLigasTimes.get(l.id) || l.timesIds,
        }));

        // 💸 Balanço da temporada: clubes de folha alta que fracassaram perdem uma fatia do
        // caixa e podem perder o craque — motor da rotação da elite entre as décadas.
        const balanco = aplicarBalancoTemporada(timesAtualizados, db.ligas, state.partidas, state.temporadaAtual, null);

        // 🏛️ Atualiza reputação dos CLUBES (evolução lenta ao longo de décadas).
        atualizarReputacaoClubes(timesAtualizados, db.ligas, state.partidas, novoHistorico, state.temporadaAtual);

        // Janela de transferências da IA (compras/empréstimos entre clubes).
        const mercado = executarMercadoIA(timesAtualizados, novoAno, `${novoAno}-01-01`, null);
        const timesFinal = mercado.times;

        // 🧙 Técnicos milagrosos da nova temporada (re-sorteio anual).
        const noticiasMilagre = sortearTecnicosMilagrosos(timesFinal, state.timeUsuarioId);

        // Monta participantes (reseta copas, aplica zonas + regras de ranking) com o ranking que encerra.
        const ligasPop = montarCompeticoes(ligasAtualizadas, state.partidas, state.pontosRanking, novoAno, timesFinal, db.paises, db.temporadaInicial, db.selecoes, state.historico);

        // 💼 Economia: renova patrocínios para a nova temporada (divisões novas).
        renovarPatrocinios(timesFinal, ligasPop, novoAno);

        db.setAll({
          times: timesFinal,
          ligas: ligasPop,
          paises: db.paises,
          estados: db.estados,
        });

        // 🖊️ Pool de agentes livres: envelhece/aposenta/evolui devagar, entra quem ficou sem
        // clube e 🌍 repõe a COTA de 44 por país (lib/gerarTime.ts — fonte única).
        useDatabaseStore.setState({
          agentesLivres: processarAgentesLivresAnual(db.agentesLivres ?? [], novosLivres, timesFinal, db.paises, novoAno),
        });

        const { partidas: partidasNovas, canceladas } = escalonarTemporada(ligasPop, novoAno, db.temporadaInicial);

        // Arquiva como "Cancelada" no histórico as edições que não puderam iniciar na temporada
        // que encerra (registradas em temporadasCanceladas) — para aparecerem no histórico.
        const cancelEntries: HistoricoTemporada[] = state.temporadasCanceladas
          .filter((c) => c.temporada === state.temporadaAtual)
          .map((c) => {
            const lg = db.ligas.find((l) => l.id === c.ligaId);
            return {
              temporada: c.temporada,
              ligaId: c.ligaId,
              ligaNome: lg?.nome ?? '—',
              campeaoId: null,
              viceId: null,
              classificacao: [],
              zonas: [],
              cancelada: true,
            };
          });

        set({
          temporadaAtual: novoAno,
          dataAtual: `${novoAno}-01-01`,
          partidas: partidasNovas,
          propostasRecebidas: [],
          historico: [...state.historico, ...novoHistorico, ...cancelEntries],
          temporadasCanceladas: [
            ...state.temporadasCanceladas.filter((c) => c.temporada !== state.temporadaAtual),
            ...canceladas.map((id) => ({ ligaId: id, temporada: novoAno })),
          ],
          transferencias: [...balanco.logs, ...mercado.logs, ...state.transferencias].slice(0, 2000),
          mensagens: mesclarMensagens(state.mensagens, [
            novaMensagem(`${novoAno}-01-01`, novoAno, 'diretoria', `Nova temporada de ${novoAno} começou!`,
              `Janela de transferências: ${mercado.logs.length} movimentações no mercado.` +
              (canceladas.length ? ` ${canceladas.length} competição(ões) cancelada(s) por falta de times.` : '')),
            ...stringsParaMensagens(balanco.noticias.slice(0, 10), `${novoAno}-01-01`, novoAno),
            ...stringsParaMensagens(noticiasMilagre.slice(0, 5), `${novoAno}-01-01`, novoAno),
          ]),
        });
      },
    }),
    {
      name: 'brasfoot-game',
      storage: criarIdbStorage(),
      version: 8, // v8: táticas salvas + tática por partida (defaults preenchidos pelo spread de `inicial`)
      migrate: (persisted: unknown) => {
        const s = (persisted ?? {}) as Partial<GameState> & { noticias?: string[] };
        // v6: o feed de notícias virou a Caixa de Entrada (mensagens categorizadas).
        const mensagens: Mensagem[] =
          s.mensagens ??
          (s.noticias ?? []).map((n, i) => ({
            id: `msg-legado-${i}`,
            data: s.dataAtual ?? toISO(new Date(s.temporadaAtual ?? anoBase, 0, 1)),
            temporada: s.temporadaAtual ?? anoBase,
            tipo: classificarNoticia(n),
            titulo: n.slice(0, 120),
            corpo: n,
            lida: true,
          }));
        const temporadaAtual = s.temporadaAtual ?? anoBase;
        const dataAtual = s.dataAtual ?? toISO(new Date(temporadaAtual, 0, 1));
        // v7: repara saves travados por partidas agendadas no ano seguinte (bug antigo do calendário),
        // puxando-as de volta para dezembro do ano da temporada para a temporada conseguir fechar.
        const partidas = repararPartidasForaDoAno(
          (s.partidas ?? []).map((p) => ({ ...p, data: p.data ?? null })),
          temporadaAtual,
          dataAtual,
        );
        return {
          ...inicial,
          ...s,
          mensagens,
          dataAtual,
          partidas,
          modoEspectador: s.modoEspectador ?? false,
          pontosRanking: s.pontosRanking ?? [],
          competicoesPremiadas: s.competicoesPremiadas ?? [],
          transferencias: s.transferencias ?? [],
          historico: s.historico ?? [],
          temporadasCanceladas: s.temporadasCanceladas ?? [],
        } as GameState;
      },
      onRehydrateStorage: () => (state, error) => {
        if (error) console.error('[brasfoot-game] Falha ao hidratar o game:', error);
        if (state) {
          setTimeout(() => {
            repararCompeticoesVazias();
          }, 100);
        }
      },
    },
  ),
);

// ───────────────────────── Helpers de rollover ─────────────────────────

// (gerarRegen agora vive em lib/gerarTime.ts — fonte única, com nacionalidade pela receita do clube.)

export function repararCompeticoesVazias() {
  const db = useDatabaseStore.getState();
  const game = useGameStore.getState();
  if (!db.hidratado) return;

  const temporada = game.temporadaAtual;
  const temporadaInicial = db.temporadaInicial;

  let ligasParaUsar = db.ligas;

  // Limpeza retroativa de copas dormentes que foram erradamente populadas no ano inicial devido ao bug de fallback
  if (temporada === temporadaInicial) {
    let mudou = false;
    ligasParaUsar = db.ligas.map((l) => {
      const ehGatilho = ligaAconteceNaTemporada(l, temporada, temporadaInicial);
      const isCopa = l.tipoCompeticao === 'copa';
      const acumula = isCopa && periodicidadeDeLiga(l) > 1;
      if (isCopa && acumula && !ehGatilho && (l.timesIds ?? []).length > 0) {
        console.log(`[reparar] Esvaziando copa dormente ${l.nome} no ano inicial...`);
        mudou = true;
        return { ...l, timesIds: [] };
      }
      return l;
    });
    if (mudou) {
      useDatabaseStore.setState({ ligas: ligasParaUsar });
    }
  }

  const copasParaReparar: Liga[] = [];

  ligasParaUsar.forEach((l) => {
    const ehGatilho = ligaAconteceNaTemporada(l, temporada, temporadaInicial);
    if (!ehGatilho || l.tipoCompeticao !== 'copa') return;

    const semPartidas = !game.partidas.some((p) => p.ligaId === l.id && p.rodada > 0);

    // Caso 1: Copa ativa mas sem partidas agendadas
    if (semPartidas) {
      copasParaReparar.push(l);
      return;
    }

    // Caso 2: Copa ativa com partidas agendadas, mas sobrecarregada/corrompida (ex: 100 times).
    // O teto é a capacidade de ENTRADA (quantos times distintos a copa comporta), não a soma das
    // vagas de todos os estágios — essa soma conta duas vezes quem avança de fase e deixava passar
    // elencos inflados (ex.: Confederações com 10 seleções sob um "teto" de 8+4=12).
    const capMax = capacidadeDeEntrada(l);
    const timesAtuais = (l.timesIds ?? []).length;

    if (timesAtuais > capMax && capMax > 0) {
      const nenhumaJogada = !game.partidas.some((p) => p.ligaId === l.id && p.jogada);
      if (nenhumaJogada) {
        console.log(`[reparar] Copa ${l.nome} está corrompida com ${timesAtuais} times (máx ${capMax}). Resetando...`);
        copasParaReparar.push(l);
      }
    }
  });

  if (copasParaReparar.length === 0) return;

  console.log(`[reparar] Reparando ${copasParaReparar.length} competições...`);

  // Remove as partidas não jogadas das competições a serem reparadas
  const idsParaRemover = new Set(copasParaReparar.map((c) => c.id));
  const partidasLimpas = game.partidas.filter((p) => !idsParaRemover.has(p.ligaId) || p.jogada);

  const ligasPop = montarCompeticoes(
    ligasParaUsar,
    partidasLimpas,
    game.pontosRanking,
    temporada,
    db.times,
    db.paises,
    temporadaInicial,
    db.selecoes,
    game.historico,
  );

  const ligasReparadas = ligasPop.filter((l) => copasParaReparar.some((cv) => cv.id === l.id));
  const { partidas: partidasNovas } = escalonarTemporada(ligasReparadas, temporada, temporadaInicial);

  useDatabaseStore.setState({
    ligas: ligasParaUsar.map((l) => {
      const rep = ligasReparadas.find((r) => r.id === l.id);
      return rep ? { ...l, timesIds: rep.timesIds } : l;
    }),
  });

  useGameStore.setState({
    partidas: [...partidasLimpas, ...partidasNovas],
  });
}

