import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { criarIdbStorage } from './storage';
import { useGameStore } from './game';
import type {
  Time, Jogador, Liga, Pais, Estado, Continente, ZonaClassificacao, Estagio,
  PremiacaoPosicao, RegraRankingClassificacao, TaticaTime, Formacao,
} from '../types/domain';
import { TATICA_PADRAO } from '../types/domain';
import { uid } from '../lib/id';
import { seedDatabase } from '../data/seed';
import { sugerirCultura } from '../data/culturas';
import { gerarEscudoSVG } from '../lib/escudo';
import { gerarJogadores, derivarCamposTime, criarMundoPaises, geoDoTime, garantirMinimoNacional } from '../lib/gerarTime';
import {
  valorJogador, salarioJogador, sortearPotencial, sortearFormacaoPreferida, sortearCaracteristicaPosicao,
} from '../lib/valores';
import {
  custoUpgrade, instalacoesDe, lancar, CAPACIDADE_MAX_ESTADIO, gerarPatrocinio, nivelInfraPorOverall,
} from '../engine/economia';
import { rebalancearEstrelatoInicial } from '../engine/estrelato';
import { promoverDaBase } from '../engine/base';
import { ENTROSAMENTO_CONTRATADO } from '../engine/quimica';
import { montarEscalacao, type ModoEscalacao } from '../engine/escalacao';
import { addDias } from '../engine/datas';
import { criarMundoSelecao, garantirConvocacao } from '../engine/selecao';

type DBState = {
  times: Time[];
  ligas: Liga[];
  paises: Pais[];
  estados: Estado[];
  temporadaInicial: number;
  hidratado: boolean;
  inicializado?: boolean;
  /**
   * AGENTES LIVRES: jogadores sem clube (contrato expirou sem renovação/venda — raridade,
   * por design: a IA vende estrelas/ídolos antes do fim do contrato). Contratação sem taxa,
   * mas exigem salário justo pelo overall + estrelato.
   */
  agentesLivres: Jogador[];
  /**
   * SELEÇÕES NACIONAIS (Time-sombra de cada país) — array SEPARADO de `times` de propósito:
   * o elenco da seleção é emprestado dos clubes POR REFERÊNCIA, então se as seleções vivessem
   * em `times`, toda varredura global (censo demográfico, contagem de estrelato, folha
   * salarial, evolução mensal, mercado da IA) contaria cada convocado DUAS vezes e o save se
   * corromperia em silêncio. Fora do array, a segurança é POR CONSTRUÇÃO — e as listagens de
   * clubes (editor, ranking, transferências) nunca misturam seleção no meio.
   */
  selecoes: Time[];

  setAll: (data: { times: Time[]; ligas: Liga[]; paises: Pais[]; estados: Estado[]; selecoes?: Time[] }) => void;
  setAgentesLivres: (lista: Jogador[]) => void;
  /** Define a lista de convocados de uma seleção (ids de jogadores — a convocação humana). */
  setConvocados: (selecaoId: string, jogadorIds: string[]) => void;
  /**
   * 🛟 Garante o piso de jogadores convocáveis de TODO país (tapa-buracos 20–40 no pool de
   * agentes livres). Roda antes de cada convocação (IA e humano) e após regenerar o DB.
   * No-op se ninguém está abaixo do piso.
   */
  garantirElencosMinimosSelecoes: () => void;
  /** Contrata um agente livre (sem taxa): salário justo, contrato de 2–3 anos. */
  contratarAgenteLivre: (timeId: string, jogadorId: string, ano: number) => void;
  resetSeed: () => Promise<void>;
  deletarTudo: () => void;
  resetarProgresso: () => void;
  setTemporadaInicial: (ano: number) => void;
  setLigasTimes: (ligasTimes: { id: string; timesIds: string[] }[]) => void;

  // Times
  addTime: (t?: Partial<Time>) => Time;
  updateTime: (id: string, patch: Partial<Time>) => void;
  deleteTime: (id: string) => void;
  preencherTimeAuto: (id: string) => void;

  // Jogadores
  addJogador: (timeId: string, j?: Partial<Jogador>) => Jogador | null;
  updateJogador: (timeId: string, jogadorId: string, patch: Partial<Jogador>) => void;
  deleteJogador: (timeId: string, jogadorId: string) => void;
  /** Remove TODOS os jogadores de TODOS os times (mantém os times). */
  removerTodosJogadores: () => void;
  /** Gera um elenco para os times indicados que estiverem sem jogadores (geração em lote p/ a barra de progresso). */
  gerarJogadoresTimes: (timeIds: string[]) => void;
  setEscalacaoJogador: (timeId: string, jogadorId: string, status: 'titular' | 'reserva' | 'cortado') => void;
  trocarEscalacao: (timeId: string, jogadorId1: string, jogadorId2: string) => void;
  desescalarTodos: (timeId: string) => void;
  /**
   * Escala automaticamente conforme o modo:
   *  'A' = melhor time possível · 'B' = segundo time (poupa os titulares do A) ·
   *  'misto' = rotação inteligente (energia pesa muito: joga quem está descansado).
   */
  autoEscalarTime: (timeId: string, modo?: ModoEscalacao) => void;
  /** Auto-escala uma SELEÇÃO (monta o XI a partir dos convocados, em escalação própria). */
  autoEscalarSelecao: (selecaoId: string, modo?: ModoEscalacao) => void;
  setJogadorAVenda: (timeId: string, jogadorId: string, aVenda: boolean) => void;
  /** Atualiza (merge) as instruções de equipe do time. */
  setTatica: (timeId: string, patch: Partial<TaticaTime>) => void;
  /** Define o papel/diretriz individual de um jogador. */
  setPapelJogador: (timeId: string, jogadorId: string, papel: string) => void;
  /** Define o mapa slot→jogadorId da formação no campo (drag-and-drop). */
  setEscalacaoCampo: (timeId: string, escalacaoCampo: Record<string, string>) => void;
  /** Define a fila de preferência de um SLOT (1º = preferido; desfalque → próximo). */
  setOrdemPosicao: (timeId: string, slotId: string, jogadorIds: string[]) => void;

  // Instalações e categorias de base
  /** Inicia a obra de upgrade de uma instalação (debita o custo; conclui na data). */
  solicitarUpgrade: (timeId: string, tipo: 'centroTreinamento' | 'categoriasBase', dataAtual: string) => boolean;
  /** Diminui o nível de uma instalação em 1, sem custo algum (efeito imediato). */
  solicitarDowngrade: (timeId: string, tipo: 'centroTreinamento' | 'categoriasBase') => boolean;
  /** Inicia a obra de expansão do estádio (+assentos; debita o custo; conclui na data). */
  expandirEstadio: (timeId: string, assentos: number, custo: number, dias: number, dataAtual: string) => boolean;
  /** Promove um jovem da base ao elenco profissional. */
  promoverJovem: (timeId: string, jogadorId: string, ano: number) => void;
  /** Dispensa um jovem da base. */
  dispensarJovem: (timeId: string, jogadorId: string) => void;
  /** Vende um jovem da base (credita o valor e remove o jovem). */
  venderJovem: (timeId: string, jogadorId: string, valor: number) => void;

  executarTransferencia: (
    jogadorId: string,
    deTimeId: string,
    paraTimeId: string,
    valor: number,
    novoSalario: number,
    contratoAnos: number,
  ) => void;

  // Ligas
  addLiga: (l?: Partial<Liga>) => Liga;
  updateLiga: (id: string, patch: Partial<Liga>) => void;
  deleteLiga: (id: string) => void;
  addTimeNaLiga: (ligaId: string, timeId: string) => void;
  addTimesNaLiga: (ligaId: string, timesIds: string[]) => void;
  removerTimeDaLiga: (ligaId: string, timeId: string) => void;

  // Zonas de classificação
  addZona: (ligaId: string, z?: Partial<ZonaClassificacao>) => void;
  updateZona: (ligaId: string, zonaId: string, patch: Partial<ZonaClassificacao>) => void;
  deleteZona: (ligaId: string, zonaId: string) => void;

  // Premiação por posição
  setPremiacoes: (ligaId: string, premiacoes: PremiacaoPosicao[]) => void;

  // Regras de classificação por ranking
  addRegraRanking: (ligaId: string, r?: Partial<RegraRankingClassificacao>) => void;
  updateRegraRanking: (ligaId: string, regraId: string, patch: Partial<RegraRankingClassificacao>) => void;
  deleteRegraRanking: (ligaId: string, regraId: string) => void;

  // Estágios
  addEstagio: (ligaId: string, e?: Partial<Estagio>) => void;
  updateEstagio: (ligaId: string, estagioId: string, patch: Partial<Estagio>) => void;
  deleteEstagio: (ligaId: string, estagioId: string) => void;
  reordenarEstagio: (ligaId: string, estagioId: string, direcao: -1 | 1) => void;

  // Países/Estados
  addPais: (nome: string, continente: Continente, extras?: Partial<Pick<Pais, 'overall' | 'culturaId' | 'bandeiraUrl'>>) => Pais;
  updatePais: (id: string, patch: Partial<Pais>) => void;
  /** cascade=false (padrão): orfana times/ligas (caem na pasta Mundo). cascade=true: apaga também os times e ligas do país. */
  deletePais: (id: string, cascade?: boolean) => void;
  addEstado: (paisId: string, nome: string) => Estado;
  /** cascade=false (padrão): times/ligas do estado sobem p/ a pasta do país. cascade=true: apaga também esses times e ligas. */
  deleteEstado: (id: string, cascade?: boolean) => void;
};

/**
 * v10: 🌍 NACIONALIDADE — países ganham cultura (sugerida pelo nome, fallback pelo
 * continente) e overall (média dos overalls dos times do país; sem times → 55).
 * Jogadores sem nacionalidade herdam o país do clube (os NOMES não mudam aqui — o
 * Default DB será regenerado; isto só garante consistência de dados em saves antigos).
 * IDEMPOTENTE (`??` em tudo): roda na migração v10 E defensivamente na hidratação.
 */
function migrarNacionalidadeV10(paisesIn: Pais[], timesIn: Time[]): { paises: Pais[]; times: Time[] } {
  const mediaOverallPorPais = new Map<string, { soma: number; n: number }>();
  for (const t of timesIn) {
    if (!t.paisId) continue;
    const acc = mediaOverallPorPais.get(t.paisId) ?? { soma: 0, n: 0 };
    acc.soma += t.overall ?? 60;
    acc.n++;
    mediaOverallPorPais.set(t.paisId, acc);
  }
  const paises = paisesIn.map((p) => {
    if (p.culturaId && p.overall != null) return p;
    const media = mediaOverallPorPais.get(p.id);
    return {
      ...p,
      culturaId: p.culturaId ?? sugerirCultura(p.nome ?? '', p.continente ?? 'Europa'),
      overall: p.overall ?? (media ? Math.round(media.soma / media.n) : 55),
    };
  });
  const times = timesIn.map((t) => {
    const falta = t.jogadores.some((j) => !j.nacionalidadeId) || (t.base ?? []).some((j) => !j.nacionalidadeId);
    if (!falta) return t;
    return {
      ...t,
      jogadores: t.jogadores.map((j) => ({ ...j, nacionalidadeId: j.nacionalidadeId ?? t.paisId ?? undefined })),
      base: (t.base ?? []).map((j) => ({ ...j, nacionalidadeId: j.nacionalidadeId ?? t.paisId ?? undefined })),
    };
  });
  return { paises, times };
}

/**
 * Time-sombra da SELEÇÃO de um país: a seleção É o país. O id é determinístico
 * (`sel-<paisId>`) para sobreviver a re-sincronizações sem quebrar ligas/partidas.
 * O elenco fica VAZIO — os jogadores são emprestados dos clubes por referência na partida.
 */
export function idSelecao(paisId: string): string {
  return `sel-${paisId}`;
}

function novaSelecao(pais: Pais): Time {
  return {
    id: idSelecao(pais.id),
    nome: pais.nome,
    apelido: '',
    cidade: '',
    paisId: pais.id,
    estadoId: null,
    escudo: pais.bandeiraUrl ?? gerarEscudoSVG(pais.nome, '#1d4ed8', '#facc15', idSelecao(pais.id)),
    overall: pais.overall ?? 55,
    corPrimaria: '#1d4ed8',
    corSecundaria: '#facc15',
    estadio: `Estádio Nacional`,
    capacidade: 60_000,
    saldo: 0,
    jogadores: [],
    selecaoPaisId: pais.id,
    convocados: [],
  };
}

/**
 * Garante 1 seleção por país (cria a que falta, remove a órfã, sincroniza nome/overall/
 * bandeira com o país) SEM perder convocados/tática das sombras existentes. Idempotente —
 * roda na migração v11, na hidratação (backfill) e no CRUD de países.
 */
export function sincronizarSelecoes(paises: Pais[], selecoesAtuais: Time[]): Time[] {
  // Cria um mapeamento das seleções atuais por país correspondente
  const porPais = new Map<string, Time>();

  // 1. Mapeia as seleções atuais por selecaoPaisId ou paisId (retrocompatibilidade)
  selecoesAtuais.forEach((s) => {
    const pId = s.selecaoPaisId || s.paisId;
    if (pId) {
      porPais.set(pId, s);
    }
  });

  // 2. Se houver seleções não mapeadas (ex: id sem país associado), tenta mapear por nome/id
  selecoesAtuais.forEach((s) => {
    const pIdMapped = s.selecaoPaisId || s.paisId;
    if (pIdMapped && porPais.has(pIdMapped)) return; // já mapeado

    const correspondente = paises.find(
      (p) =>
        s.id === `sel-${p.id}` ||
        s.id === `Seleção ${p.nome}` ||
        s.id === p.nome ||
        s.nome === p.nome ||
        s.nome === `Seleção ${p.nome}`
    );
    if (correspondente) {
      porPais.set(correspondente.id, s);
    }
  });

  // 3. Reconstrói a lista garantindo uma seleção para cada país
  return paises.map((p) => {
    const atual = porPais.get(p.id);
    if (!atual) return novaSelecao(p);
    return {
      ...atual,
      nome: p.nome,
      apelido: '',
      overall: p.overall ?? atual.overall,
      escudo: p.bandeiraUrl ?? atual.escudo,
      paisId: p.id,
      selecaoPaisId: p.id,
    };
  });
}

/**
 * Aplica um patch ao TIME ou à SELEÇÃO com o id dado (as coleções são disjuntas). É o que
 * faz tática, prancheta e escalação funcionarem igual para clube e seleção nas telas.
 */
function patchTimeOuSelecao(
  s: { times: Time[]; selecoes: Time[] },
  timeId: string,
  fn: (t: Time) => Time,
): Partial<DBState> {
  if (s.selecoes.some((sel) => sel.id === timeId)) {
    return { selecoes: s.selecoes.map((sel) => (sel.id === timeId ? fn(sel) : sel)) };
  }
  return { times: s.times.map((t) => (t.id === timeId ? fn(t) : t)) };
}

/**
 * Escalação de uma SELEÇÃO: grava em `escalacaoSelecao` (mapa próprio) em vez de tocar o
 * `escalado` dos jogadores — que são os MESMOS objetos dos clubes e seriam corrompidos.
 */
function patchEscalacaoSelecao(
  sel: Time,
  fn: (atual: Record<string, 'titular' | 'reserva' | 'cortado'>) => Record<string, 'titular' | 'reserva' | 'cortado'>,
): Time {
  return { ...sel, escalacaoSelecao: fn(sel.escalacaoSelecao ?? {}) };
}

/** É uma seleção? (usado pelas actions para escolher o caminho da escalação). */
function ehSelecaoId(s: { selecoes: Time[] }, timeId: string): boolean {
  return s.selecoes.some((sel) => sel.id === timeId);
}

const novoTime = (patch: Partial<Time> = {}): Time => {
  const t: Time = {
    id: uid('time'),
    nome: 'Novo Time',
    apelido: 'NOV',
    cidade: '',
    paisId: null,
    estadoId: null,
    escudo: '',
    overall: 60,
    corPrimaria: '#22c55e',
    corSecundaria: '#ffffff',
    estadio: 'Estádio',
    capacidade: 20000,
    saldo: 1_000_000,
    jogadores: [],
    instalacoes: { centroTreinamento: 1, categoriasBase: 1 },
    base: [],
    patrocinio: null,
    ...patch,
  };
  // Gera escudo automático a partir das cores quando nenhum foi informado.
  if (!t.escudo) {
    t.escudo = gerarEscudoSVG(t.nome, t.corPrimaria, t.corSecundaria, t.id);
  }
  return t;
};

const novoJogador = (patch: Partial<Jogador> = {}): Jogador => ({
  id: uid('jog'),
  nome: 'Novo Jogador',
  posicao: 'MEI',
  idade: 22,
  habilidade: 60,
  energia: 100,
  moral: 70,
  salario: 10_000,
  contratoAte: new Date().getFullYear() + 2,
  valor: 500_000,
  gols: 0,
  jogos: 0,
  cartoes: 0,
  escalado: 'cortado',
  aVenda: false,
  ...patch,
});

const novaLiga = (patch: Partial<Liga> = {}): Liga => ({
  id: uid('liga'),
  nome: 'Nova Liga',
  divisao: 1,
  nivel: 1,
  tamanho: 'Nacional',
  continentes: [],
  continente: null,
  paisId: null,
  estadoId: null,
  timesIds: [],
  tipoCompeticao: 'liga',
  periodicidadeAnos: 1,
  zonasClassificacao: [],
  estagios: [],
  premiacoes: [],
  regrasRanking: [],
  ...patch,
});

const novaRegraRanking = (patch: Partial<RegraRankingClassificacao> = {}): RegraRankingClassificacao => ({
  id: uid('regra'),
  rankInicio: 1,
  rankFim: 8,
  ateLimite: false,
  janelaTemporadas: 1,
  estagioDestinoId: null,
  cor: '#4a9eff',
  incluirCompeticoes: [],
  excluirCompeticoes: [],
  paises: [],
  continentes: [],
  estados: [],
  temporadasRanking: [],
  ...patch,
});

const novoEstagio = (ordem: number, patch: Partial<Estagio> = {}): Estagio => ({
  id: uid('est'),
  nome: `Estágio ${ordem + 1}`,
  ordem,
  formato: 'Liga',
  vagas: 20,
  classificamProximo: 0,
  idaVolta: true,
  ehFinal: true,
  qtdGrupos: 1,
  classificamPorGrupo: 0,
  qtdRodadas: 0,
  ...patch,
});

const novaZona = (patch: Partial<ZonaClassificacao> = {}): ZonaClassificacao => ({
  id: uid('zona'),
  nome: 'Nova Zona',
  posicaoInicio: 1,
  posicaoFim: 4,
  ligaDestinoId: null,
  estagioDestinoId: null,
  mantemNaLiga: true,
  cor: '#22c55e',
  ...patch,
});

export type { ModoEscalacao } from '../engine/escalacao';

export const useDatabaseStore = create<DBState>()(
  persist(
    (set, get) => ({
      times: [],
      ligas: [],
      paises: [],
      estados: [],
      temporadaInicial: new Date().getFullYear(),
      hidratado: false,
      agentesLivres: [],
      selecoes: [],

      setAll: ({ times, ligas, paises, estados, selecoes }) =>
        set((s) => ({ times, ligas, paises, estados, selecoes: selecoes ?? s.selecoes })),
      setAgentesLivres: (lista) => set({ agentesLivres: lista }),
      setConvocados: (selecaoId, jogadorIds) =>
        set((s) => ({
          selecoes: s.selecoes.map((sel) => (sel.id === selecaoId ? { ...sel, convocados: jogadorIds } : sel)),
        })),
      garantirElencosMinimosSelecoes: () =>
        set((s) => {
          // 1. Garante o piso de jogadores convocáveis (agentes-livres tapa-buracos).
          const pool = garantirMinimoNacional(s.times, s.agentesLivres, s.paises, s.temporadaInicial);
          const agentesLivres = pool === s.agentesLivres ? s.agentesLivres : pool;

          // 2. Convoca automaticamente toda seleção de IA que ainda não tem uma lista válida
          //    (ex.: novo jogo iniciado, banco reiniciado, temporada nova). A convocação do
          //    USUÁRIO é preservada — ele define a lista na tela de Seleção.
          const mundo = criarMundoSelecao(s.times, agentesLivres);
          // Lê data e seleção do usuário do game store (import diferido para evitar ciclo)
          let dataAtual: string = s.temporadaInicial + '-01-01';
          let timeUsuarioId: string | null = null;
          try {
            const gs = useGameStore.getState();
            dataAtual = gs.dataAtual ?? dataAtual;
            timeUsuarioId = gs.timeUsuarioId ?? null;
          } catch { /* game store pode não estar inicializado ainda */ }
          const selecoesCopy = s.selecoes.map((sel) => {
            // Seleção do usuário: não mexe na convocação humana
            if (timeUsuarioId && sel.id === timeUsuarioId) return sel;
            const validos = (sel.convocados ?? []).filter((id) => mundo.indice.has(id));
            if (validos.length >= 11) return sel;
            // Clona para não mutar o store diretamente dentro do setter
            const clone = { ...sel };
            garantirConvocacao(clone, mundo, dataAtual);
            return clone;
          });
          const selecoesMudaram = selecoesCopy.some((s2, i) => s2 !== s.selecoes[i]);
          return {
            ...(agentesLivres !== s.agentesLivres ? { agentesLivres } : {}),
            ...(selecoesMudaram ? { selecoes: selecoesCopy } : {}),
          };
        }),

      contratarAgenteLivre: (timeId, jogadorId, ano) =>
        set((s) => {
          const j = s.agentesLivres.find((x) => x.id === jogadorId);
          if (!j) return {};
          const contratado: Jogador = {
            ...j,
            salario: salarioJogador(j.habilidade, j.idade, j.estrelato),
            contratoAte: ano + 2,
            contratoBase: false,
            escalado: 'cortado',
            aVenda: false,
            entrosamento: ENTROSAMENTO_CONTRATADO,
          };
          return {
            agentesLivres: s.agentesLivres.filter((x) => x.id !== jogadorId),
            times: s.times.map((t) => (t.id === timeId ? { ...t, jogadores: [...t.jogadores, contratado] } : t)),
          };
        }),
      resetSeed: async () => {
        const seed = await seedDatabase();
        set({
          times: seed.times,
          ligas: seed.ligas,
          paises: seed.paises,
          estados: seed.estados,
          // 🌍 Toda seleção nasce junto do país (Time-sombra) — preservando convocados de sombras já existentes.
          selecoes: sincronizarSelecoes(seed.paises, get().selecoes),
          inicializado: true,
        });
      },
      deletarTudo: () =>
        set({
          times: [],
          ligas: [],
          paises: [],
          estados: [],
          agentesLivres: [],
          selecoes: [],
          inicializado: true,
        }),
      // Reseta o "histórico" do banco: dinheiro (saldo por overall), estatísticas dos
      // jogadores e participantes das copas — SEM apagar times, ligas, jogadores ou países.
      resetarProgresso: () =>
        set((s) => ({
          times: s.times.map((t) => ({
            ...t,
            saldo: derivarCamposTime(t.overall, { cidade: t.cidade, nome: t.nome }).saldo,
            jogadores: t.jogadores.map((j) => ({
              ...j,
              gols: 0,
              jogos: 0,
              cartoes: 0,
              energia: 100,
              moral: 75,
              aVenda: false,
              escalado: 'cortado',
            })),
          })),
          // `edicaoAlvo` sai junto com o elenco acumulado: sem isso, uma copa periódica reiniciada
          // continuaria carimbada com o ciclo antigo e o motor não a trataria como zerada.
          ligas: s.ligas.map((l) =>
            l.tipoCompeticao === 'copa'
              ? { ...l, timesIds: [], entradaEstagios: undefined, edicaoAlvo: undefined }
              : { ...l, entradaEstagios: undefined, edicaoAlvo: undefined },
          ),
        })),
      setTemporadaInicial: (ano) => set({ temporadaInicial: ano }),
      setLigasTimes: (ligasTimes) =>
        set((s) => {
          const mapa = new Map(ligasTimes.map((x) => [x.id, x.timesIds]));
          return { ligas: s.ligas.map((l) => (mapa.has(l.id) ? { ...l, timesIds: mapa.get(l.id)! } : l)) };
        }),

      addTime: (t = {}) => {
        const time = novoTime(t);
        set((s) => ({ times: [...s.times, time] }));
        return time;
      },
      updateTime: (id, patch) =>
        set((s) => ({
          times: s.times.map((t) => (t.id === id ? { ...t, ...patch } : t)),
        })),
      deleteTime: (id) =>
        set((s) => ({
          times: s.times.filter((t) => t.id !== id),
          ligas: s.ligas.map((l) => ({
            ...l,
            timesIds: l.timesIds.filter((tid) => tid !== id),
          })),
        })),
      preencherTimeAuto: (id) =>
        set((s) => {
          const estados = s.estados;
          const mundo = criarMundoPaises(s.paises);
          return {
            times: s.times.map((t) => {
              if (t.id !== id) return t;
              const estado = estados.find((e) => e.id === t.estadoId);
              const cidade = t.cidade || estado?.nome || '';
              const derivado = derivarCamposTime(t.overall, { cidade, nome: t.nome });
              const ano = s.temporadaInicial;
              return {
                ...t,
                cidade: derivado.cidade,
                estadio: t.estadio && t.estadio !== 'Estádio' ? t.estadio : derivado.estadio,
                capacidade: derivado.capacidade,
                saldo: derivado.saldo,
                escudo: t.escudo || gerarEscudoSVG(t.nome, t.corPrimaria, t.corSecundaria, t.id),
                jogadores: t.jogadores.length > 0 ? t.jogadores : gerarJogadores(t.overall, ano, geoDoTime(t.paisId, mundo)),
              };
            }),
          };
        }),

      addJogador: (timeId, j = {}) => {
        const time = get().times.find((t) => t.id === timeId);
        if (!time) return null;
        const jogador = novoJogador(j);
        set((s) => ({
          times: s.times.map((t) =>
            t.id === timeId ? { ...t, jogadores: [...t.jogadores, jogador] } : t,
          ),
        }));
        return jogador;
      },
      updateJogador: (timeId, jogadorId, patch) =>
        set((s) => ({
          times: s.times.map((t) =>
            t.id !== timeId
              ? t
              : {
                  ...t,
                  jogadores: t.jogadores.map((j) =>
                    j.id === jogadorId ? { ...j, ...patch } : j,
                  ),
                },
          ),
        })),
      deleteJogador: (timeId, jogadorId) =>
        set((s) => ({
          times: s.times.map((t) =>
            t.id !== timeId
              ? t
              : { ...t, jogadores: t.jogadores.filter((j) => j.id !== jogadorId) },
          ),
        })),
      setTatica: (timeId, patch) =>
        set((s) => patchTimeOuSelecao(s, timeId, (t) => ({ ...t, tatica: { ...TATICA_PADRAO, ...t.tatica, ...patch } }))),
      setPapelJogador: (timeId, jogadorId, papel) =>
        set((s) => {
          // Papel mora no JOGADOR (do clube) — a seleção não altera isso (corromperia o clube).
          if (ehSelecaoId(s, timeId)) return {};
          return {
            times: s.times.map((t) =>
              t.id !== timeId
                ? t
                : { ...t, jogadores: t.jogadores.map((j) => (j.id === jogadorId ? { ...j, papel } : j)) },
            ),
          };
        }),
      setEscalacaoCampo: (timeId, escalacaoCampo) =>
        set((s) => patchTimeOuSelecao(s, timeId, (t) => ({ ...t, escalacaoCampo }))),

      setOrdemPosicao: (timeId, slotId, jogadorIds) =>
        set((s) => patchTimeOuSelecao(s, timeId, (t) => ({
          ...t,
          ordemPosicao: { ...(t.ordemPosicao ?? {}), [slotId]: jogadorIds },
        }))),

      solicitarUpgrade: (timeId, tipo, dataAtual) => {
        const time = get().times.find((t) => t.id === timeId);
        if (!time) return false;
        const inst = instalacoesDe(time);
        const nivelDestino = inst[tipo] + 1;
        if (nivelDestino > 5) return false;
        if ((time.obras ?? []).some((o) => o.tipo === tipo)) return false;
        const { custo, dias } = custoUpgrade(nivelDestino);
        if (time.saldo < custo) return false;
        set((s) => ({
          times: s.times.map((t) =>
            t.id !== timeId
              ? t
              : {
                  ...t,
                  saldo: t.saldo - custo,
                  obras: [...(t.obras ?? []), { tipo, nivelDestino, concluiEm: addDias(dataAtual, dias) }],
                },
          ),
        }));
        return true;
      },

      solicitarDowngrade: (timeId, tipo) => {
        const time = get().times.find((t) => t.id === timeId);
        if (!time) return false;
        const inst = instalacoesDe(time);
        const nivelAtual = inst[tipo];
        if (nivelAtual <= 1) return false;
        // Não pode diminuir se há obra em andamento para esse tipo
        if ((time.obras ?? []).some((o) => o.tipo === tipo)) return false;
        set((s) => ({
          times: s.times.map((t) =>
            t.id !== timeId
              ? t
              : {
                  ...t,
                  instalacoes: { ...instalacoesDe(t), [tipo]: nivelAtual - 1 },
                },
          ),
        }));
        return true;
      },

      expandirEstadio: (timeId, assentos, custo, dias, dataAtual) => {
        const time = get().times.find((t) => t.id === timeId);
        if (!time) return false;
        if ((time.obras ?? []).some((o) => o.tipo === 'estadio')) return false;
        if (time.saldo < custo) return false;
        const novaCapacidade = Math.min(CAPACIDADE_MAX_ESTADIO, (time.capacidade ?? 20000) + assentos);
        if (novaCapacidade <= (time.capacidade ?? 20000)) return false;
        set((s) => ({
          times: s.times.map((t) =>
            t.id !== timeId
              ? t
              : {
                  ...t,
                  saldo: t.saldo - custo,
                  obras: [...(t.obras ?? []), { tipo: 'estadio' as const, nivelDestino: novaCapacidade, concluiEm: addDias(dataAtual, dias) }],
                },
          ),
        }));
        return true;
      },

      promoverJovem: (timeId, jogadorId, ano) =>
        set((s) => ({
          times: s.times.map((t) => {
            if (t.id !== timeId) return t;
            const clone = { ...t, jogadores: [...t.jogadores], base: [...(t.base ?? [])] };
            promoverDaBase(clone, jogadorId, ano);
            return clone;
          }),
        })),

      dispensarJovem: (timeId, jogadorId) =>
        set((s) => ({
          times: s.times.map((t) =>
            t.id !== timeId ? t : { ...t, base: (t.base ?? []).filter((j) => j.id !== jogadorId) },
          ),
        })),

      venderJovem: (timeId, jogadorId, valor) =>
        set((s) => ({
          times: s.times.map((t) => {
            if (t.id !== timeId) return t;
            const clone = {
              ...t,
              saldo: t.saldo + valor,
              base: (t.base ?? []).filter((j) => j.id !== jogadorId),
            };
            lancar(clone, 'transferenciasEntrada', valor);
            return clone;
          }),
        })),
      removerTodosJogadores: () =>
        set((s) => ({ times: s.times.map((t) => ({ ...t, jogadores: [] })) })),
      gerarJogadoresTimes: (timeIds) => {
        set((s) => {
          const alvo = new Set(timeIds);
          const ano = s.temporadaInicial;
          // 🌍 Espalhamento de nacionalidades pela receita do clube (mundo preparado 1× p/ o lote).
          const mundo = criarMundoPaises(s.paises);
          return {
            times: s.times.map((t) =>
              alvo.has(t.id) && t.jogadores.length === 0
                ? { ...t, jogadores: gerarJogadores(t.overall, ano, geoDoTime(t.paisId, mundo)) }
                : t,
            ),
          };
        });
        // 🛟 Piso convocável: países que ficaram abaixo do mínimo ganham tapa-buracos. Roda a
        // cada lote (idempotente) — é o que impede "país com 2 jogadores" depois de regerar o DB.
        get().garantirElencosMinimosSelecoes();
      },

      setEscalacaoJogador: (timeId, jogadorId, status) =>
        set((s) => {
          // 🏳️ Seleção: escalação PRÓPRIA (o `escalado` do jogador pertence ao clube dele).
          if (ehSelecaoId(s, timeId)) {
            return patchTimeOuSelecao(s, timeId, (sel) =>
              patchEscalacaoSelecao(sel, (atual) => ({ ...atual, [jogadorId]: status })));
          }
          return {
            times: s.times.map((t) =>
              t.id !== timeId
                ? t
                : {
                    ...t,
                    jogadores: t.jogadores.map((j) =>
                      j.id === jogadorId ? { ...j, escalado: status } : j,
                    ),
                  },
            ),
          };
        }),

      trocarEscalacao: (timeId, jId1, jId2) =>
        set((s) => {
          if (ehSelecaoId(s, timeId)) {
            return patchTimeOuSelecao(s, timeId, (sel) =>
              patchEscalacaoSelecao(sel, (atual) => ({
                ...atual,
                [jId1]: atual[jId2] ?? 'cortado',
                [jId2]: atual[jId1] ?? 'cortado',
              })));
          }
          return {
            times: s.times.map((t) => {
              if (t.id !== timeId) return t;
              const e1 = t.jogadores.find((j) => j.id === jId1)?.escalado ?? 'cortado';
              const e2 = t.jogadores.find((j) => j.id === jId2)?.escalado ?? 'cortado';
              return {
                ...t,
                jogadores: t.jogadores.map((j) =>
                  j.id === jId1 ? { ...j, escalado: e2 } : j.id === jId2 ? { ...j, escalado: e1 } : j,
                ),
              };
            }),
          };
        }),

      desescalarTodos: (timeId) =>
        set((s) => {
          if (ehSelecaoId(s, timeId)) {
            return patchTimeOuSelecao(s, timeId, (sel) => ({ ...sel, escalacaoSelecao: {} }));
          }
          return {
            times: s.times.map((t) =>
              t.id !== timeId
                ? t
                : {
                    ...t,
                    jogadores: t.jogadores.map((j) => ({ ...j, escalado: 'cortado' })),
                  },
            ),
          };
        }),

      autoEscalarTime: (timeId, modo = 'A') =>
        set((s) => ({
          times: s.times.map((t) => {
            if (t.id !== timeId) return t;

            const formacao: Formacao = t.tatica?.formacao ?? TATICA_PADRAO.formacao;
            // Time A = melhor XI. Time B = melhor XI EXCLUINDO o Time A (poupa os titulares).
            // Misto = energia pesa muito no score (rotação inteligente).
            const { titulares, reservas } = montarEscalacao(t.jogadores, formacao, modo);

            const jogadoresAtualizados = t.jogadores.map((j) => ({
              ...j,
              escalado: titulares.has(j.id)
                ? ('titular' as const)
                : reservas.has(j.id)
                  ? ('reserva' as const)
                  : ('cortado' as const),
            }));

            // Limpa o arranjo manual do campo para o novo XI se auto-encaixar por posição.
            return { ...t, jogadores: jogadoresAtualizados, escalacaoCampo: {} };
          }),
        })),

      autoEscalarSelecao: (selecaoId, modo = 'A') =>
        set((s) => {
          const sel = s.selecoes.find((x) => x.id === selecaoId);
          if (!sel) return {};
          // Elenco da seleção = convocados (objetos dos clubes/agentes livres).
          const indice = new Map<string, Jogador>();
          for (const t of s.times) for (const j of t.jogadores) indice.set(j.id, j);
          for (const j of s.agentesLivres) indice.set(j.id, j);
          const elenco = (sel.convocados ?? [])
            .map((id) => indice.get(id))
            .filter((j): j is Jogador => j != null);
          if (elenco.length === 0) return {};
          const formacao: Formacao = sel.tatica?.formacao ?? TATICA_PADRAO.formacao;
          const { titulares, reservas } = montarEscalacao(elenco, formacao, modo);
          const escalacaoSelecao: Record<string, 'titular' | 'reserva' | 'cortado'> = {};
          for (const j of elenco) {
            escalacaoSelecao[j.id] = titulares.has(j.id) ? 'titular' : reservas.has(j.id) ? 'reserva' : 'cortado';
          }
          return {
            selecoes: s.selecoes.map((x) =>
              x.id === selecaoId ? { ...x, escalacaoSelecao, escalacaoCampo: {} } : x,
            ),
          };
        }),

      setJogadorAVenda: (timeId, jogadorId, aVenda) =>
        set((s) => ({
          times: s.times.map((t) =>
            t.id !== timeId
              ? t
              : {
                  ...t,
                  jogadores: t.jogadores.map((j) =>
                    j.id === jogadorId ? { ...j, aVenda } : j,
                  ),
                },
          ),
        })),

      executarTransferencia: (jogadorId, deTimeId, paraTimeId, valor, novoSalario, contratoAnos) =>
        set((s) => {
          let deTime = s.times.find((t) => t.id === deTimeId);
          let jogador = deTime?.jogadores.find((j) => j.id === jogadorId);

          // Buscar varredura se deTimeId estiver incorreto
          if (!jogador) {
            for (const t of s.times) {
              const found = t.jogadores.find((j) => j.id === jogadorId);
              if (found) {
                jogador = found;
                deTimeId = t.id;
                deTime = t;
                break;
              }
            }
          }

          if (!jogador || !deTimeId) return {};

          const jogadorAtualizado = {
            ...jogador,
            salario: novoSalario,
            contratoAte: new Date().getFullYear() + contratoAnos,
            escalado: 'cortado' as const,
            aVenda: false,
            entrosamento: ENTROSAMENTO_CONTRATADO,
          };

          const novosTimes = s.times.map((t) => {
            if (t.id === deTimeId) {
              const clone = {
                ...t,
                saldo: t.saldo + valor,
                jogadores: t.jogadores.filter((j) => j.id !== jogadorId),
              };
              if (valor > 0) lancar(clone, 'transferenciasEntrada', valor);
              return clone;
            }
            if (t.id === paraTimeId) {
              const clone = {
                ...t,
                saldo: t.saldo - valor,
                jogadores: [...t.jogadores, jogadorAtualizado],
              };
              if (valor > 0) lancar(clone, 'transferenciasSaida', valor);
              return clone;
            }
            return t;
          });

          return { times: novosTimes };
        }),

      addLiga: (l = {}) => {
        const liga = novaLiga(l);
        set((s) => ({ ligas: [...s.ligas, liga] }));
        return liga;
      },
      updateLiga: (id, patch) =>
        set((s) => ({
          ligas: s.ligas.map((l) => (l.id === id ? { ...l, ...patch } : l)),
        })),
      deleteLiga: (id) =>
        set((s) => ({ ligas: s.ligas.filter((l) => l.id !== id) })),
      addTimeNaLiga: (ligaId, timeId) =>
        set((s) => ({
          ligas: s.ligas.map((l) =>
            l.id === ligaId && !l.timesIds.includes(timeId)
              ? { ...l, timesIds: [...l.timesIds, timeId] }
              : l,
          ),
        })),
      addTimesNaLiga: (ligaId, timesIds) =>
        set((s) => ({
          ligas: s.ligas.map((l) => {
            if (l.id !== ligaId) return l;
            const novos = timesIds.filter((id) => !l.timesIds.includes(id));
            return { ...l, timesIds: [...l.timesIds, ...novos] };
          }),
        })),
      removerTimeDaLiga: (ligaId, timeId) =>
        set((s) => ({
          ligas: s.ligas.map((l) =>
            l.id === ligaId
              ? { ...l, timesIds: l.timesIds.filter((id) => id !== timeId) }
              : l,
          ),
        })),

      addZona: (ligaId, z = {}) =>
        set((s) => ({
          ligas: s.ligas.map((l) =>
            l.id === ligaId
              ? { ...l, zonasClassificacao: [...l.zonasClassificacao, novaZona(z)] }
              : l,
          ),
        })),
      updateZona: (ligaId, zonaId, patch) =>
        set((s) => ({
          ligas: s.ligas.map((l) =>
            l.id !== ligaId
              ? l
              : {
                  ...l,
                  zonasClassificacao: l.zonasClassificacao.map((z) =>
                    z.id === zonaId ? { ...z, ...patch } : z,
                  ),
                },
          ),
        })),
      deleteZona: (ligaId, zonaId) =>
        set((s) => ({
          ligas: s.ligas.map((l) =>
            l.id !== ligaId
              ? l
              : {
                  ...l,
                  zonasClassificacao: l.zonasClassificacao.filter((z) => z.id !== zonaId),
                },
          ),
        })),

      setPremiacoes: (ligaId, premiacoes) =>
        set((s) => ({
          ligas: s.ligas.map((l) => (l.id === ligaId ? { ...l, premiacoes } : l)),
        })),

      addRegraRanking: (ligaId, r = {}) =>
        set((s) => ({
          ligas: s.ligas.map((l) =>
            l.id === ligaId
              ? { ...l, regrasRanking: [...(l.regrasRanking ?? []), novaRegraRanking(r)] }
              : l,
          ),
        })),
      updateRegraRanking: (ligaId, regraId, patch) =>
        set((s) => ({
          ligas: s.ligas.map((l) =>
            l.id !== ligaId
              ? l
              : {
                  ...l,
                  regrasRanking: (l.regrasRanking ?? []).map((r) =>
                    r.id === regraId ? { ...r, ...patch } : r,
                  ),
                },
          ),
        })),
      deleteRegraRanking: (ligaId, regraId) =>
        set((s) => ({
          ligas: s.ligas.map((l) =>
            l.id !== ligaId
              ? l
              : { ...l, regrasRanking: (l.regrasRanking ?? []).filter((r) => r.id !== regraId) },
          ),
        })),

      addEstagio: (ligaId, e = {}) =>
        set((s) => ({
          ligas: s.ligas.map((l) => {
            if (l.id !== ligaId) return l;
            const ordem = l.estagios.length;
            const finais = l.estagios.map((x) => ({ ...x, ehFinal: false }));
            return { ...l, estagios: [...finais, novoEstagio(ordem, { ehFinal: true, ...e })] };
          }),
        })),
      updateEstagio: (ligaId, estagioId, patch) =>
        set((s) => ({
          ligas: s.ligas.map((l) =>
            l.id !== ligaId
              ? l
              : {
                  ...l,
                  estagios: l.estagios.map((e) =>
                    e.id === estagioId ? { ...e, ...patch } : e,
                  ),
                },
          ),
        })),
      deleteEstagio: (ligaId, estagioId) =>
        set((s) => ({
          ligas: s.ligas.map((l) => {
            if (l.id !== ligaId) return l;
            const filtrados = l.estagios
              .filter((e) => e.id !== estagioId)
              .sort((a, b) => a.ordem - b.ordem)
              .map((e, i, arr) => ({ ...e, ordem: i, ehFinal: i === arr.length - 1 }));
            return {
              ...l,
              estagios: filtrados,
              zonasClassificacao: l.zonasClassificacao.map((z) =>
                z.estagioDestinoId === estagioId ? { ...z, estagioDestinoId: null } : z,
              ),
            };
          }),
        })),
      reordenarEstagio: (ligaId, estagioId, direcao) =>
        set((s) => ({
          ligas: s.ligas.map((l) => {
            if (l.id !== ligaId) return l;
            const ordenados = [...l.estagios].sort((a, b) => a.ordem - b.ordem);
            const idx = ordenados.findIndex((e) => e.id === estagioId);
            if (idx < 0) return l;
            const novoIdx = idx + direcao;
            if (novoIdx < 0 || novoIdx >= ordenados.length) return l;
            [ordenados[idx], ordenados[novoIdx]] = [ordenados[novoIdx], ordenados[idx]];
            const reord = ordenados.map((e, i, arr) => ({
              ...e,
              ordem: i,
              ehFinal: i === arr.length - 1,
            }));
            return { ...l, estagios: reord };
          }),
        })),

      addPais: (nome, continente, extras) => {
        const existente = get().paises.find((p) => p.nome.toLowerCase() === nome.toLowerCase());
        if (existente) return existente;
        const pais: Pais = {
          id: uid('pais'),
          nome,
          continente,
          overall: extras?.overall ?? 60,
          culturaId: extras?.culturaId ?? sugerirCultura(nome, continente),
          bandeiraUrl: extras?.bandeiraUrl,
        };
        // 🌍 A seleção nasce junto do país (Time-sombra em db.selecoes, nunca em db.times).
        set((s) => ({ paises: [...s.paises, pais], selecoes: [...s.selecoes, novaSelecao(pais)] }));
        return pais;
      },
      updatePais: (id, patch) =>
        set((s) => {
          const paises = s.paises.map((p) => (p.id === id ? { ...p, ...patch } : p));
          // Mantém a sombra em sincronia (nome/overall/bandeira acompanham o país).
          return { paises, selecoes: sincronizarSelecoes(paises, s.selecoes) };
        }),
      deletePais: (id, cascade = false) =>
        set((s) => ({
          paises: s.paises.filter((p) => p.id !== id),
          selecoes: s.selecoes.filter((sel) => sel.selecaoPaisId !== id),
          estados: s.estados.filter((e) => e.paisId !== id),
          // cascade: apaga os times/ligas do país; senão, orfana (caem na pasta Mundo).
          times: cascade
            ? s.times.filter((t) => t.paisId !== id)
            : s.times.map((t) => (t.paisId === id ? { ...t, paisId: null, estadoId: null } : t)),
          ligas: cascade
            ? s.ligas.filter((l) => l.paisId !== id)
            : s.ligas.map((l) => (l.paisId === id ? { ...l, paisId: null, estadoId: null } : l)),
        })),
      addEstado: (paisId, nome) => {
        const existente = get().estados.find(
          (e) => e.paisId === paisId && e.nome.toLowerCase() === nome.toLowerCase(),
        );
        if (existente) return existente;
        const estado: Estado = { id: uid('est'), paisId, nome };
        set((s) => ({ estados: [...s.estados, estado] }));
        return estado;
      },
      deleteEstado: (id, cascade = false) =>
        set((s) => ({
          estados: s.estados.filter((e) => e.id !== id),
          // cascade: apaga times/ligas do estado; senão, sobem p/ a pasta do país (estadoId→null).
          times: cascade
            ? s.times.filter((t) => t.estadoId !== id)
            : s.times.map((t) => (t.estadoId === id ? { ...t, estadoId: null } : t)),
          ligas: cascade
            ? s.ligas.filter((l) => l.estadoId !== id)
            : s.ligas.map((l) => (l.estadoId === id ? { ...l, estadoId: null } : l)),
        })),
    }),
    {
      name: 'brasfoot-db',
      storage: criarIdbStorage(),
      version: 11,
      migrate: (persisted: unknown, from) => {
        const s = (persisted ?? {}) as Partial<DBState> & Record<string, any>;
        const ligas = (s.ligas ?? []).map((l: any) => {
          // Converte prêmios antigos (campeão/vice) em premiação por posição.
          let premiacoes: PremiacaoPosicao[] = l.premiacoes ?? [];
          if ((!premiacoes || premiacoes.length === 0) && (l.premioCampeao || l.premioVice)) {
            premiacoes = [];
            if (l.premioCampeao)
              premiacoes.push({ posicao: 1, rotulo: '1º Lugar', dinheiro: l.premioCampeao, pontosRanking: 0 });
            if (l.premioVice)
              premiacoes.push({ posicao: 2, rotulo: '2º Lugar', dinheiro: l.premioVice, pontosRanking: 0 });
          }
          const { premioCampeao: _pc, premioVice: _pv, ...rest } = l;
          return {
            ...rest,
            estagios: l.estagios ?? [],
            zonasClassificacao: (l.zonasClassificacao ?? []).map((z: any) => ({
              ...z,
              estagioDestinoId: z.estagioDestinoId ?? null,
            })),
            continentes: l.continentes ?? [],
            continente: l.continente ?? null,
            paisId: l.paisId ?? null,
            estadoId: l.estadoId ?? null,
            nivel: l.nivel ?? 1,
            tamanho: l.tamanho ?? 'Nacional',
            premiacoes,
            // v8: periodicidade (padrão 1 = todo ano) e janela de ranking (padrão 1 = temp. anterior).
            periodicidadeAnos: l.periodicidadeAnos ?? 1,
            regrasRanking: (l.regrasRanking ?? []).map((r: any) => ({ ...r, janelaTemporadas: r.janelaTemporadas ?? 1 })),
          };
        });
        // v6/v7: economia em DÓLAR — SEMPRE reprecifica valores/salários pela curva atual
        // (função pura de habilidade/idade/potencial), garante potencial, característica
        // (todo jogador tem uma) e formação preferida; cria instalações/base/patrocínio.
        const migrarJogadorEconomia = (j: any, quimicaTime?: number) => {
          const potencial = j.potencial ?? sortearPotencial(j.habilidade ?? 60, j.idade ?? 25);
          return {
            ...j,
            potencial,
            caracteristica: j.caracteristica ?? sortearCaracteristicaPosicao(j.posicao ?? 'MEI'),
            formacaoPreferida: j.formacaoPreferida ?? sortearFormacaoPreferida(),
            valor: valorJogador(j.habilidade ?? 60, j.idade ?? 25, potencial, j.estrelato),
            salario: salarioJogador(j.habilidade ?? 60, j.idade ?? 25),
            // v9: entrosamento semeado da química do time do save antigo.
            entrosamento: j.entrosamento ?? Math.round(quimicaTime ?? 50),
          };
        };
        // Saves anteriores à v6 tinham caixa na escala antiga → re-deriva o saldo do overall.
        const rederivarSaldo = from < 6;
        const anoPatrocinio = s.temporadaInicial ?? new Date().getFullYear();
        const times = (s.times ?? []).map((t: any) => {
          // v9: infraestrutura inicial pelo overall quando o save ainda está no default (1/1).
          const infraDefault = t.instalacoes == null ||
            (t.instalacoes.centroTreinamento === 1 && t.instalacoes.categoriasBase === 1 && (t.obras ?? []).length === 0);
          const nivelInfra = nivelInfraPorOverall(t.overall ?? 60);
          const migrado = {
            ...t,
            overall: t.overall ?? 60,
            paisId: t.paisId ?? null,
            estadoId: t.estadoId ?? null,
            saldo: rederivarSaldo || t.instalacoes == null
              ? derivarCamposTime(t.overall ?? 60, { cidade: t.cidade, nome: t.nome }).saldo
              : t.saldo,
            jogadores: (t.jogadores ?? []).map((j: any) => migrarJogadorEconomia(j, t.quimica)),
            instalacoes: infraDefault
              ? { centroTreinamento: nivelInfra, categoriasBase: nivelInfra }
              : t.instalacoes,
            obras: t.obras ?? [],
            base: (t.base ?? []).map((j: any) => migrarJogadorEconomia(j, t.quimica)),
          };
          // Save em andamento sem patrocinador → fecha um contrato master imediatamente.
          migrado.patrocinio = t.patrocinio ?? gerarPatrocinio(migrado, ligas as any, anoPatrocinio);
          return migrado;
        });
        // v9: 🌟 marca retroativamente os melhores jogadores do mundo como Estrelas/Ídolos
        // (até os alvos de ~50/5) e reprecifica — saves antigos ganham craques únicos.
        if (from < 9) rebalancearEstrelatoInicial(times as any);
        // v10: 🌍 NACIONALIDADE (ver migrarNacionalidadeV10 — também roda defensivamente
        // na hidratação, para saves que passaram pela migração sem o bloco).
        const v10 = migrarNacionalidadeV10(s.paises ?? [], times as any[]);
        return {
          ...s,
          times: v10.times,
          ligas,
          paises: v10.paises,
          estados: s.estados ?? [],
          temporadaInicial: s.temporadaInicial ?? new Date().getFullYear(),
          agentesLivres: s.agentesLivres ?? [],
          // v11: 🏳️ toda seleção nasce junto do país (Time-sombra em db.selecoes).
          selecoes: sincronizarSelecoes(v10.paises as Pais[], (s.selecoes as Time[]) ?? []),
        } as DBState;
      },
      onRehydrateStorage: () => (state, error) => {
        // Erros de hidratação eram engolidos silenciosamente (store ficava vazio sem aviso).
        if (error) console.error('[brasfoot-db] Falha ao hidratar o banco:', error);
        if (state) {
          state.hidratado = true;
          if (state.times.length === 0 && state.ligas.length === 0 && !state.inicializado) {
            state.resetSeed();
          } else {
            // 🌟 Retroativo defensivo: banco populado sem NENHUMA estrela/ídolo marcado
            // (save criado fora da migração v9) ganha os ~50/5 pelo rebalanceamento.
            const temElencos = state.times.some((t) => t.jogadores.length > 0);
            const temEstrelato = state.times.some((t) =>
              t.jogadores.some((j) => j.estrelato) || (t.base ?? []).some((j) => j.estrelato));
            if (temElencos && !temEstrelato) {
              const times = state.times.map((t) => ({ ...t, jogadores: t.jogadores.map((j) => ({ ...j })) }));
              rebalancearEstrelatoInicial(times);
              useDatabaseStore.setState({ times });
            }
            // 🌍 v10 defensivo: país sem cultura/overall (ou jogador sem nacionalidade) —
            // p. ex. save que subiu para a v10 sem passar pelo bloco — ganha o backfill aqui.
            const atual = useDatabaseStore.getState();
            const faltaPais = atual.paises.some((p) => !p.culturaId || p.overall == null);
            const faltaNac = atual.times.some((t) => t.paisId && t.jogadores.some((j) => !j.nacionalidadeId));
            if (faltaPais || faltaNac) {
              const v10 = migrarNacionalidadeV10(atual.paises, atual.times);
              useDatabaseStore.setState({ paises: v10.paises, times: v10.times });
            }
            // 🏳️ v11 defensivo: país sem Time-sombra de seleção ganha o dele aqui (ou se nomes contêm 'Seleção ').
            const limparT = (t: any) => {
              if (t.nome?.toLowerCase().startsWith('seleção ')) t.nome = t.nome.substring(8).trim();
              if (t.apelido?.toLowerCase().startsWith('seleção ')) t.apelido = t.apelido.substring(8).trim();
            };
            state.times.forEach(limparT);
            state.selecoes.forEach(limparT);

            const atualSel = useDatabaseStore.getState();
            const comSombra = new Set(atualSel.selecoes.map((sel) => sel.selecaoPaisId));
            if (
              atualSel.paises.some((p) => !comSombra.has(p.id)) ||
              atualSel.selecoes.length !== atualSel.paises.length
            ) {
              useDatabaseStore.setState({ selecoes: sincronizarSelecoes(atualSel.paises, atualSel.selecoes) });
            }
          }
        }
      },
    },
  ),
);
