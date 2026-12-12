import { z } from 'zod';
import {
  CONTINENTES, TAMANHOS_LIGA, FORMATOS_ESTAGIO, CARACTERISTICAS, type Caracteristica,
  MENTALIDADES, FOCOS_ATAQUE, INTENSIDADES, FORMACOES, ESTRATEGIAS,
} from '../types/domain';

export const ContinenteSchema = z.enum(CONTINENTES);
export const TamanhoLigaSchema = z.enum(TAMANHOS_LIGA);

export const PaisSchema = z.object({
  id: z.string(),
  nome: z.string().min(1),
  continente: ContinenteSchema,
  overall: z.number().min(1).max(100).optional(),
  culturaId: z.string().optional(),
  bandeiraUrl: z.string().optional(),
});

export const EstadoSchema = z.object({
  id: z.string(),
  paisId: z.string(),
  nome: z.string().min(1),
});

export const JogadorSchema = z.object({
  id: z.string(),
  nome: z.string(),
  posicao: z.enum(['GOL', 'ZAG', 'LAT', 'MEI', 'ATA']),
  idade: z.number().int().min(15).max(50),
  habilidade: z.number().min(1).max(200),
  energia: z.number().min(0).max(100),
  moral: z.number().min(0).max(100),
  salario: z.number().min(0),
  contratoAte: z.number().int(),
  valor: z.number().min(0),
  gols: z.number().int().min(0),
  jogos: z.number().int().min(0),
  cartoes: z.number().int().min(0),
  escalado: z.enum(['titular', 'reserva', 'cortado']).default('cortado'),
  aVenda: z.boolean().default(false),
  // Mantém só valores válidos (compat: strings desconhecidas → sem característica). `.optional()`
  // por último p/ a chave continuar OPCIONAL (compatível com Jogador.caracteristica?).
  caracteristica: z
    .string()
    .transform((v) => ((CARACTERISTICAS as readonly string[]).includes(v) ? (v as Caracteristica) : undefined))
    .optional(),
  papel: z.string().optional(),
  potencial: z.number().min(1).max(200).optional(),
  formacaoPreferida: z.enum(FORMACOES).optional(),
  entrosamento: z.number().min(0).max(100).optional(),
  jogosMes: z.number().int().min(0).optional(),
  lesao: z
    .object({ tipo: z.enum(['leve', 'media', 'grave']), descricao: z.string(), retornaEm: z.string() })
    .nullable()
    .optional(),
  cartoesLiga: z
    .record(z.string(), z.object({ amarelos: z.number().int().min(0), suspensoJogos: z.number().int().min(0) }))
    .optional(),
  estrelato: z.enum(['estrela', 'idolo']).optional(),
  contratoBase: z.boolean().optional(),
  nacionalidadeId: z.string().optional(),
  convocadoAte: z.string().optional(),
});

export const InstalacoesSchema = z.object({
  centroTreinamento: z.number().int().min(1).max(5),
  categoriasBase: z.number().int().min(1).max(5),
});

export const ObraInstalacaoSchema = z.object({
  tipo: z.enum(['centroTreinamento', 'categoriasBase', 'estadio']),
  // Instalações: nível 2–5. Estádio: nova capacidade total.
  nivelDestino: z.number().int().min(2),
  concluiEm: z.string(),
});

export const PatrocinioSchema = z.object({
  nome: z.string().catch('Patrocinador'),
  valorMensal: z.number().catch(0),
  expiraEm: z.number().int().catch(0),
});

export const FinancasMesSchema = z.object({
  bilheteria: z.number().default(0),
  patrocinio: z.number().default(0),
  cotaTV: z.number().default(0),
  produtos: z.number().default(0),
  premiacao: z.number().default(0),
  transferenciasEntrada: z.number().default(0),
  salarios: z.number().default(0),
  salarioTreinador: z.number().default(0),
  manutencaoEstadio: z.number().default(0),
  categoriasBase: z.number().default(0),
  centroTreinamento: z.number().default(0),
  transferenciasSaida: z.number().default(0),
});

export const SlidersTaticaSchema = z.object({
  linhaDefensiva: z.number().min(0).max(100).default(50),
  largura: z.number().min(0).max(100).default(50),
  agressividade: z.number().min(0).max(100).default(50),
  transicao: z.number().min(0).max(100).default(50),
  criatividade: z.number().min(0).max(100).default(50),
  tempoPosse: z.number().min(0).max(100).default(50),
  pressaoPosPerda: z.number().min(0).max(100).default(50),
  dependenciaCraque: z.number().min(0).max(100).default(50),
});

export const FuncaoSlotSchema = z.object({
  funcao: z.string(),
  especial: z
    .object({
      lado: z.enum(['esquerda', 'direita', 'livre']).optional(),
      bolaParada: z.boolean().optional(),
      arriscar: z.enum(['baixa', 'media', 'alta']).optional(),
      semBola: z.enum(['pressiona', 'recompoe', 'flutua']).optional(),
    })
    .optional(),
});

export const TaticaTimeSchema = z.object({
  mentalidade: z.enum(MENTALIDADES),
  focoAtaque: z.enum(FOCOS_ATAQUE),
  intensidade: z.enum(INTENSIDADES),
  formacao: z.enum(FORMACOES),
  estrategia: z.enum(ESTRATEGIAS).optional(),
  sliders: SlidersTaticaSchema.optional(),
  funcoesPorSlot: z.record(z.string(), FuncaoSlotSchema).optional(),
  heroiSlotId: z.string().nullable().optional(),
  jogadasAtivas: z.record(z.string(), z.array(z.string())).optional(),
});

export const TimeSchema = z.object({
  id: z.string(),
  nome: z.string().min(1),
  apelido: z.string(),
  cidade: z.string(),
  paisId: z.string().nullable(),
  estadoId: z.string().nullable(),
  escudo: z.string(),
  overall: z.number().min(1).max(100),
  corPrimaria: z.string(),
  corSecundaria: z.string(),
  estadio: z.string(),
  capacidade: z.number().int().min(0),
  saldo: z.number(),
  jogadores: z.array(JogadorSchema),
  quimica: z.number().optional(),
  escalacaoAnterior: z.array(z.string()).optional(),
  tatica: TaticaTimeSchema.optional(),
  escalacaoCampo: z.record(z.string(), z.string()).optional(),
  ordemPosicao: z.record(z.string(), z.array(z.string())).optional(),
  instalacoes: InstalacoesSchema.optional(),
  obras: z.array(ObraInstalacaoSchema).optional(),
  base: z.array(JogadorSchema).optional(),
  patrocinio: PatrocinioSchema.nullable().optional(),
  financasMes: FinancasMesSchema.optional(),
  financasMesAnterior: FinancasMesSchema.optional(),
  tecnicoMilagroso: z.boolean().optional(),
  selecaoPaisId: z.string().optional(),
  convocados: z.array(z.string()).optional(),
  escalacaoSelecao: z.record(z.string(), z.enum(['titular', 'reserva', 'cortado'])).optional(),
});

export const ZonaClassificacaoSchema = z.object({
  id: z.string(),
  nome: z.string(),
  posicaoInicio: z.number().int().min(1),
  posicaoFim: z.number().int().min(1),
  ligaDestinoId: z.string().nullable(),
  estagioDestinoId: z.string().nullable(),
  mantemNaLiga: z.boolean(),
  cor: z.string(),
});

export const EstagioSchema = z.object({
  id: z.string(),
  nome: z.string(),
  ordem: z.number().int().min(0),
  formato: z.enum(FORMATOS_ESTAGIO),
  vagas: z.number().int().min(0),
  classificamProximo: z.number().int().min(0),
  idaVolta: z.boolean(),
  ehFinal: z.boolean(),
  qtdGrupos: z.number().int().min(0),
  classificamPorGrupo: z.number().int().min(0),
  qtdRodadas: z.number().int().min(0),
  vagasDinamicas: z.boolean().optional(),
  limiteVagas: z.number().int().min(0).optional(),
});

export const PremiacaoPosicaoSchema = z.object({
  posicao: z.number().int().min(1),
  rotulo: z.string().optional(),
  dinheiro: z.number(),
  pontosRanking: z.number(),
});

export const RegraRankingClassificacaoSchema = z.object({
  id: z.string(),
  rankInicio: z.number().int().min(1),
  rankFim: z.number().int().min(1),
  estagioDestinoId: z.string().nullable(),
  cor: z.string().default('#4a9eff'),
  ateLimite: z.boolean().optional(),
  janelaTemporadas: z.number().int().min(1).optional(),
  incluirCompeticoes: z.array(z.string()).default([]),
  excluirCompeticoes: z.array(z.string()).default([]),
  paises: z.array(z.string()).default([]),
  continentes: z.array(ContinenteSchema).default([]),
  estados: z.array(z.string()).default([]),
  temporadasRanking: z.array(z.number().int()).default([]),
});

export const LigaSchema = z.object({
  id: z.string(),
  nome: z.string(),
  divisao: z.number().int(),
  nivel: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
  tamanho: TamanhoLigaSchema,
  continentes: z.array(ContinenteSchema),
  continente: ContinenteSchema.nullable(),
  paisId: z.string().nullable(),
  estadoId: z.string().nullable(),
  timesIds: z.array(z.string()),
  temporada: z.number().int().optional(),
  tipoCompeticao: z.enum(['liga', 'copa']).optional(),
  periodicidadeAnos: z.number().int().min(1).optional(),
  anoInicio: z.number().int().optional(),
  competicaoSelecoes: z.boolean().optional(),
  zonasClassificacao: z.array(ZonaClassificacaoSchema),
  estagios: z.array(EstagioSchema),
  premiacoes: z.array(PremiacaoPosicaoSchema).default([]),
  regrasRanking: z.array(RegraRankingClassificacaoSchema).default([]),
  temporadaRegular: z.boolean().optional(),
  entradaEstagios: z
    .array(z.object({ estagioId: z.string(), timesIds: z.array(z.string()) }))
    .optional(),
  edicaoAlvo: z.number().int().optional(),
  // Compat com saves antigos (convertidos na importação/migração):
  premioCampeao: z.number().nullable().optional(),
  premioVice: z.number().nullable().optional(),
});

export const PartidaSchema = z.object({
  id: z.string(),
  ligaId: z.string(),
  rodada: z.number().int(),
  data: z.string().nullable(),
  mandanteId: z.string(),
  visitanteId: z.string(),
  golsMandante: z.number().int().nullable(),
  golsVisitante: z.number().int().nullable(),
  jogada: z.boolean(),
  estagioId: z.string().nullable().optional(),
  bye: z.boolean().optional(),
  amistoso: z.boolean().optional(),
});

export const PropostaRecebidaSchema = z.object({
  id: z.string(),
  jogadorId: z.string(),
  timeCompradorId: z.string(),
  valorOferta: z.number(),
});

export const PontuacaoRankingSchema = z.object({
  timeId: z.string(),
  temporada: z.number().int(),
  pontos: z.number(),
});

export const TransferenciaLogSchema = z.object({
  id: z.string(),
  temporada: z.number().int(),
  data: z.string(),
  jogadorId: z.string(),
  jogadorNome: z.string(),
  posicao: z.enum(['GOL', 'ZAG', 'LAT', 'MEI', 'ATA']),
  deTimeId: z.string().nullable(),
  deTimeNome: z.string(),
  paraTimeId: z.string(),
  paraTimeNome: z.string(),
  valor: z.number(),
  tipo: z.enum(['definitiva', 'emprestimo']).optional(),
});

export const HistoricoClassLinhaSchema = z.object({
  timeId: z.string(),
  posicao: z.number().int(),
  pontos: z.number(),
  jogos: z.number(),
  vitorias: z.number(),
  empates: z.number(),
  derrotas: z.number(),
  golsPro: z.number(),
  golsContra: z.number(),
  saldo: z.number(),
});

export const HistoricoTemporadaSchema = z.object({
  temporada: z.number().int(),
  ligaId: z.string(),
  ligaNome: z.string(),
  campeaoId: z.string().nullable(),
  viceId: z.string().nullable(),
  classificacao: z.array(HistoricoClassLinhaSchema),
  zonas: z.array(ZonaClassificacaoSchema).default([]),
});

export const SaveSchema = z.object({
  version: z.string(),
  criadoEm: z.string(),
  temporadaAtual: z.number().int(),
  temporadaInicial: z.number().int().optional(),
  dataAtual: z.string(),
  timeUsuarioId: z.string().nullable(),
  ligaUsuarioId: z.string().nullable(),
  paises: z.array(PaisSchema),
  estados: z.array(EstadoSchema),
  ligas: z.array(LigaSchema),
  times: z.array(TimeSchema),
  selecoes: z.array(TimeSchema).default([]),
  agentesLivres: z.array(JogadorSchema).default([]),
  partidas: z.array(PartidaSchema),
  propostasRecebidas: z.array(PropostaRecebidaSchema).default([]),
  pontosRanking: z.array(PontuacaoRankingSchema).default([]),
  transferencias: z.array(TransferenciaLogSchema).default([]),
  historico: z.array(HistoricoTemporadaSchema).default([]),
});

export type SaveData = z.infer<typeof SaveSchema>;
