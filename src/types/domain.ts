export type Posicao = 'GOL' | 'ZAG' | 'LAT' | 'MEI' | 'ATA';

// ───────────────────────── Estrelato ─────────────────────────

/**
 * Status de ESTRELATO — jogadores únicos e transformadores:
 *  - 'estrela' (⭐ amarela): craque de elite, potencial até 95, ~50 ativos no mundo;
 *  - 'idolo' (★ vermelha): lenda geracional, potencial até 99, ~5 ativos no mundo.
 * Custam muito mais (valor e salário) e recebem boost geral em campo; jogadores comuns
 * têm potencial limitado a 90. A geração é auto-balanceada (engine/estrelato.ts).
 */
export const ESTRELATOS = ['estrela', 'idolo'] as const;
export type Estrelato = (typeof ESTRELATOS)[number];

export const ESTRELATO_INFO: Record<Estrelato, { icone: string; cor: string; label: string; descricao: string }> = {
  estrela: { icone: '★', cor: '#eab308', label: 'Estrela', descricao: 'Craque de elite — decide jogos e vale ouro no mercado.' },
  idolo: { icone: '★', cor: '#dc2626', label: 'Ídolo', descricao: 'Lenda geracional — transforma um clube inteiro; raridade mundial.' },
};

// ───────────────────────── Disciplina e lesões ─────────────────────────

export const TIPOS_LESAO = ['leve', 'media', 'grave'] as const;
export type TipoLesao = (typeof TIPOS_LESAO)[number];

/** Lesão em andamento: o jogador fica indisponível até a data de retorno. */
export type Lesao = {
  tipo: TipoLesao;
  /** Descrição curta (ex.: "estiramento na coxa"). */
  descricao: string;
  retornaEm: string; // ISO — volta a jogar NESTA data
};

/** Cartões acumulados numa COMPETIÇÃO (amarelos zeram a cada 3; suspensão em jogos). */
export type CartoesCompeticao = {
  amarelos: number;
  suspensoJogos: number;
};

/**
 * Características especiais (traits, estilo Brasfoot) que influenciam a simulação e a narrativa.
 * TODO jogador possui uma característica condizente com a sua função.
 */
export const CARACTERISTICAS = [
  'Foguete', 'Paredão', 'Motorzinho', 'Líder', 'Homem-Gol',
  'Reflexos', 'Saída de Bola', 'Muralha', 'Xerife', 'Cruzador',
  'Maestro', 'Cabeça de Área', 'Driblador', 'Matador', 'Oportunista',
] as const;
export type Caracteristica = (typeof CARACTERISTICAS)[number];

/** Metadados de cada característica: ícone, descrição e posições em que pode surgir. */
export const CARACTERISTICA_INFO: Record<Caracteristica, { icone: string; descricao: string; posicoes: Posicao[] }> = {
  'Foguete': { icone: '⚡', descricao: 'Velocidade: potencializa ataques pelas pontas.', posicoes: ['ATA', 'LAT', 'MEI'] },
  'Paredão': { icone: '🧤', descricao: 'Bônus em defesas difíceis e pênaltis.', posicoes: ['GOL'] },
  'Motorzinho': { icone: '🔋', descricao: 'Fôlego: gasta menos energia jogando.', posicoes: ['GOL', 'ZAG', 'LAT', 'MEI', 'ATA'] },
  'Líder': { icone: '🎖️', descricao: 'Capitão: segura a moral do time ao sofrer gol.', posicoes: ['GOL', 'ZAG', 'LAT', 'MEI', 'ATA'] },
  'Homem-Gol': { icone: '🎯', descricao: 'Faro de gol: mais precisão de finalização na área.', posicoes: ['ATA'] },
  'Reflexos': { icone: '🧠', descricao: 'Reação rápida: salva finalizações à queima-roupa.', posicoes: ['GOL'] },
  'Saída de Bola': { icone: '🦶', descricao: 'Constrói desde trás: melhora a posse do time.', posicoes: ['GOL', 'ZAG'] },
  'Muralha': { icone: '🧱', descricao: 'Defensor imbatível no jogo aéreo e nos duelos.', posicoes: ['ZAG'] },
  'Xerife': { icone: '👮', descricao: 'Comanda a defesa: organiza a linha e intimida.', posicoes: ['ZAG'] },
  'Cruzador': { icone: '🎪', descricao: 'Cruzamentos precisos: gera chances pelos lados.', posicoes: ['LAT'] },
  'Maestro': { icone: '🎼', descricao: 'Rege o meio-campo: domínio de posse e criação.', posicoes: ['MEI'] },
  'Cabeça de Área': { icone: '🛡️', descricao: 'Volante raçudo: destrói jogadas e protege a zaga.', posicoes: ['MEI'] },
  'Driblador': { icone: '🌀', descricao: 'Desequilibra no 1x1 e quebra linhas defensivas.', posicoes: ['MEI', 'ATA'] },
  'Matador': { icone: '🔥', descricao: 'Frieza na área: converte as chances que aparecem.', posicoes: ['ATA'] },
  'Oportunista': { icone: '🦊', descricao: 'Sempre no lugar certo: aproveita rebotes e falhas.', posicoes: ['ATA', 'MEI'] },
};

export const CONTINENTES = [
  'África',
  'América do Norte',
  'América do Sul',
  'Antártida',
  'Ásia',
  'Europa',
  'Oceania',
] as const;
export type Continente = (typeof CONTINENTES)[number];

// ───────────────────────── Táticas ─────────────────────────

export const MENTALIDADES = ['retranca', 'defensivo', 'equilibrado', 'ofensivo', 'pressao'] as const;
export type Mentalidade = (typeof MENTALIDADES)[number];

export const FOCOS_ATAQUE = ['laterais', 'centro', 'misto'] as const;
export type FocoAtaque = (typeof FOCOS_ATAQUE)[number];

export const INTENSIDADES = ['cadenciado', 'padrao', 'intensa'] as const;
export type Intensidade = (typeof INTENSIDADES)[number];

export const FORMACOES = [
  '4-4-2', '4-3-3', '3-5-2', '4-2-3-1', '5-3-2',
  '4-1-4-1', '3-4-3', '5-4-1', '4-3-1-2', '4-4-1-1',
] as const;
export type Formacao = (typeof FORMACOES)[number];

// ───────────────────────── Estratégias (micro) ─────────────────────────

export const ESTRATEGIAS = [
  'equilibrada', 'tiki-taka', 'contra-ataque', 'gegenpress', 'dominio-meio', 'bola-longa',
  'pontas', 'retranca-armada', 'posse-paciente', 'pressao-saida', 'verticalizacao',
  'bola-parada', 'jogar-pelo-craque',
] as const;
export type Estrategia = (typeof ESTRATEGIAS)[number];

export const ESTRATEGIA_INFO: Record<Estrategia, { label: string; icone: string; desc: string }> = {
  'equilibrada': { label: 'Equilibrada', icone: '⚖️', desc: 'Sem plano especial: joga o padrão. Segura, mas não explora fraquezas do rival.' },
  'tiki-taka': { label: 'Tiki-Taka', icone: '🔄', desc: 'Toque curto e posse asfixiante. Exige passe/visão altos; sofre contra pressão na saída.' },
  'contra-ataque': { label: 'Contra-Ataque Rápido', icone: '⚡', desc: 'Bloco baixo e transição letal. Pune linha alta e pressão total; precisa de velocistas.' },
  'gegenpress': { label: 'Pressão Total (Gegenpress)', icone: '🔥', desc: 'Sufoco no campo rival. Exige resistência do elenco; vulnerável ao contra-ataque.' },
  'dominio-meio': { label: 'Domínio do Meio', icone: '🎛️', desc: 'Superioridade numérica central. Controla o jogo; deixa as pontas expostas.' },
  'bola-longa': { label: 'Bola Longa Direta', icone: '🚀', desc: 'Lançamentos por cima da pressão. Fura linha alta; morre contra retranca fechada.' },
  'pontas': { label: 'Jogo pelas Pontas', icone: '🏃', desc: 'Amplitude máxima e cruzamentos. Quebra retrancas; exige laterais/pontas de qualidade.' },
  'retranca-armada': { label: 'Retranca Armada', icone: '🧱', desc: 'Bloco baixíssimo e alívio. Anula favoritos; rende pouco ataque próprio.' },
  'posse-paciente': { label: 'Posse Paciente', icone: '🧘', desc: 'Cadência e controle do relógio. Esfria o jogo; sofre contra pressão intensa.' },
  'pressao-saida': { label: 'Pressão na Saída', icone: '🪤', desc: 'Marca a construção do rival. Destrói tiki-taka/posse; gasta muita energia.' },
  'verticalizacao': { label: 'Verticalização', icone: '⬆️', desc: 'Passe vertical no primeiro toque. Pega defesas desorganizadas; erra muito contra bloco baixo.' },
  'bola-parada': { label: 'Bola Parada como Arma', icone: '🎯', desc: 'Faltas e escanteios ensaiados. Vale gols com cabeceadores/cobradores de elite.' },
  'jogar-pelo-craque': { label: 'Jogar pelo Craque', icone: '👑', desc: 'Tudo passa pelo HERÓI do time: o resto marca e municia. Devastador com o craque certo; anulável com marcação em cima.' },
};

/** Parâmetros finos da tática (0–100; 50 = neutro). */
export type SlidersTatica = {
  /** Linha defensiva: 0 = colada no gol · 100 = no meio-campo (exige zaga veloz). */
  linhaDefensiva: number;
  /** Largura: 0 = time compacto no centro · 100 = amplitude máxima. */
  largura: number;
  /** Agressividade na marcação: 0 = contenção limpa · 100 = chega junto (mais cartões). */
  agressividade: number;
  /** Velocidade de transição: 0 = sobe em bloco · 100 = ataque relâmpago (exige ritmo). */
  transicao: number;
  /** Liberdade criativa: 0 = plano rígido · 100 = improviso total (exige visão/drible). */
  criatividade: number;
  /** Tempo de posse: 0 = acelera sempre · 100 = segura e cozinha o jogo. */
  tempoPosse: number;
  /** Pressão pós-perda: 0 = recompõe · 100 = caça imediata (gasta energia). */
  pressaoPosPerda: number;
  /** Dependência do craque (só com herói definido): 0 = coletivo · 100 = tudo nele. */
  dependenciaCraque: number;
};

export const SLIDERS_PADRAO: SlidersTatica = {
  linhaDefensiva: 50, largura: 50, agressividade: 50, transicao: 50,
  criatividade: 50, tempoPosse: 50, pressaoPosPerda: 50, dependenciaCraque: 50,
};

export const SLIDER_INFO: Record<keyof SlidersTatica, { label: string; min: string; max: string }> = {
  linhaDefensiva: { label: 'Linha Defensiva', min: 'Recuada', max: 'Alta' },
  largura: { label: 'Largura do Time', min: 'Compacto', max: 'Amplo' },
  agressividade: { label: 'Agressividade na Marcação', min: 'Contenção', max: 'Chega junto' },
  transicao: { label: 'Velocidade de Transição', min: 'Em bloco', max: 'Relâmpago' },
  criatividade: { label: 'Liberdade Criativa', min: 'Plano rígido', max: 'Improviso' },
  tempoPosse: { label: 'Tempo de Posse', min: 'Acelera', max: 'Cozinha' },
  pressaoPosPerda: { label: 'Pressão Pós-Perda', min: 'Recompõe', max: 'Caça imediata' },
  dependenciaCraque: { label: 'Dependência do Craque', min: 'Coletivo', max: 'Tudo no herói' },
};

// ───────────────────────── Funções por posição (micro) ─────────────────────────

/** Especializadores extras de um slot (refinam a função). */
export type EspecializadoresSlot = {
  lado?: 'esquerda' | 'direita' | 'livre';
  /** Participa das bolas paradas ofensivas (cobrador/alvo). */
  bolaParada?: boolean;
  /** Licença para arriscar: chutes de fora, dribles, lançamentos difíceis. */
  arriscar?: 'baixa' | 'media' | 'alta';
  /** Comportamento sem bola. */
  semBola?: 'pressiona' | 'recompoe' | 'flutua';
};

/** Configuração COMPLETA de um slot: a função + especializadores. Pertence à POSIÇÃO, não ao jogador. */
export type FuncaoSlot = {
  funcao: string;
  especial?: EspecializadoresSlot;
};

export type FuncaoInfo = {
  id: string;
  label: string;
  desc: string;
  /** Atributos-chave que definem quem rende nesta função. */
  atributos: string[];
  /** Função de HERÓI: o time pode orbitar este slot ("Jogar pelo Craque"). */
  heroi?: boolean;
};

/** Catálogo de funções por posição (a 1ª de cada lista é o padrão — o que a IA usa). */
export const FUNCOES_POSICAO: Record<Posicao, FuncaoInfo[]> = {
  GOL: [
    { id: 'goleiro-classico', label: 'Goleiro Clássico', desc: 'Fica no gol, defende e repõe simples.', atributos: ['defesaGol', 'reacao', 'posicionamento'] },
    { id: 'goleiro-libero', label: 'Goleiro-Líbero', desc: 'Sai jogando e cobre a linha alta (exige saída de bola).', atributos: ['saidaGol', 'passe', 'compostura'] },
  ],
  ZAG: [
    { id: 'xerife', label: 'Xerife', desc: 'Comanda a linha: marcação pura e jogo aéreo.', atributos: ['desarme', 'posicionamento', 'forca'] },
    { id: 'construtor', label: 'Zagueiro Construtor', desc: 'Inicia as jogadas desde trás com passe longo.', atributos: ['passe', 'visao', 'compostura'] },
    { id: 'zagueiro-area', label: 'Zagueiro de Área', desc: 'Referência nas bolas paradas (dos dois lados).', atributos: ['cabeceio', 'forca', 'posicionamento'] },
    { id: 'libero', label: 'Líbero', desc: 'Sobra atrás da linha e sai conduzindo.', atributos: ['posicionamento', 'visao', 'passe'] },
  ],
  LAT: [
    { id: 'lateral-contido', label: 'Lateral Contido', desc: 'Prioriza defender; raramente ultrapassa o meio.', atributos: ['desarme', 'posicionamento', 'ritmo'] },
    { id: 'ala-ofensivo', label: 'Ala Ofensivo', desc: 'Corredor inteiro: apoia e cruza como ponta.', atributos: ['ritmo', 'cruzamento', 'resistencia'] },
    { id: 'ala-invertido', label: 'Ala Invertido', desc: 'Flutua para dentro e vira meia extra.', atributos: ['passe', 'visao', 'drible'] },
  ],
  MEI: [
    { id: 'volante-contencao', label: 'Volante de Contenção', desc: 'Escudo da zaga: destrói e entrega simples.', atributos: ['desarme', 'posicionamento', 'forca'] },
    { id: 'box-to-box', label: 'Box-to-Box', desc: 'Área a área: marca, carrega e chega para finalizar.', atributos: ['resistencia', 'ritmo', 'finalizacao'] },
    { id: 'regista', label: 'Regista', desc: 'Maestro recuado: dita o ritmo com passes longos.', atributos: ['passe', 'visao', 'compostura'] },
    { id: 'armador-classico', label: 'Armador Clássico', desc: 'Camisa 10 entre as linhas: o último passe.', atributos: ['visao', 'passe', 'drible'] },
    { id: 'meia-infiltracao', label: 'Meia de Infiltração', desc: 'Ataca o espaço sem bola e finaliza na área.', atributos: ['ritmo', 'finalizacao', 'posicionamento'] },
    { id: 'camisa-10-livre', label: 'Camisa 10 Livre', desc: 'HERÓI: liberdade total para decidir o jogo.', atributos: ['visao', 'drible', 'compostura'], heroi: true },
  ],
  ATA: [
    { id: 'centroavante-fixo', label: 'Centroavante Fixo', desc: 'Pivô de área: segura, cabeceia e finaliza.', atributos: ['finalizacao', 'forca', 'cabeceio'] },
    { id: 'falso-9', label: 'Falso 9', desc: 'Recua para armar e abre espaço às infiltrações.', atributos: ['visao', 'passe', 'drible'] },
    { id: 'ponta-driblador', label: 'Ponta Driblador', desc: 'Um contra um na linha: drible e cruzamento.', atributos: ['drible', 'ritmo', 'cruzamento'] },
    { id: 'ponta-invertido', label: 'Ponta Invertido', desc: 'Corta para dentro e finaliza no canto oposto.', atributos: ['finalizacao', 'drible', 'ritmo'] },
    { id: 'segundo-atacante', label: 'Segundo Atacante', desc: 'Flutua atrás do 9: liga o meio ao ataque.', atributos: ['visao', 'finalizacao', 'ritmo'] },
    { id: 'homem-referencia', label: 'Homem-Referência', desc: 'HERÓI: todas as bolas procuram este atacante.', atributos: ['finalizacao', 'compostura', 'posicionamento'], heroi: true },
  ],
};

/** Função padrão de uma posição (1ª do catálogo — o default coerente que a IA usa). */
export function funcaoPadrao(posicao: Posicao): string {
  return FUNCOES_POSICAO[posicao][0].id;
}

export function funcaoInfo(posicao: Posicao, funcaoId: string): FuncaoInfo {
  return FUNCOES_POSICAO[posicao].find((f) => f.id === funcaoId) ?? FUNCOES_POSICAO[posicao][0];
}

export type TaticaTime = {
  mentalidade: Mentalidade;
  focoAtaque: FocoAtaque;
  intensidade: Intensidade;
  formacao: Formacao;
  /** Estratégia coletiva (micro). Ausente = 'equilibrada' (default da IA). */
  estrategia?: Estrategia;
  /** Parâmetros finos (micro). Ausente = SLIDERS_PADRAO (neutros — default da IA). */
  sliders?: SlidersTatica;
  /**
   * Funções por SLOT da formação (slotId → função + especializadores). Pertence às POSIÇÕES:
   * trocar Time A ↔ Time B preserva tudo. Slot ausente = função padrão da posição.
   */
  funcoesPorSlot?: Record<string, FuncaoSlot>;
  /** Slot do JOGADOR HERÓI (o time pode orbitar em torno dele). Null = sem herói definido. */
  heroiSlotId?: string | null;
  /**
   * Jogadas do playbook ATIVAS por situação (até MAX_JOGADAS_POR_SITUACAO ids cada).
   * Faz parte da tática → entra nas Táticas Salvas e no dropdown da Agenda automaticamente.
   */
  jogadasAtivas?: Partial<Record<SituacaoJogada, string[]>>;
};

export const TATICA_PADRAO: TaticaTime = {
  mentalidade: 'equilibrado',
  focoAtaque: 'misto',
  intensidade: 'padrao',
  formacao: '4-4-2',
};

// ───────────────────────── Playbook (jogadas coreografadas) ─────────────────────────

/** Situações de jogo que DISPARAM jogadas do playbook durante a partida. */
export const SITUACOES_JOGADA = [
  'bloco-baixo', 'contra-ataque', 'saida-pressao', 'linha-fundo', 'bola-parada-of', 'abafa',
] as const;
export type SituacaoJogada = (typeof SITUACOES_JOGADA)[number];

export const SITUACAO_INFO: Record<SituacaoJogada, { label: string; icone: string; desc: string }> = {
  'bloco-baixo': { label: 'Ataque vs Bloco Baixo', icone: '🧱', desc: 'Bola trabalhada perto da área contra defesa retrancada — a jogada fura a muralha.' },
  'contra-ataque': { label: 'Contra-Ataque', icone: '⚡', desc: 'Roubou a bola e o rival está aberto — a jogada define a transição relâmpago.' },
  'saida-pressao': { label: 'Saída sob Pressão', icone: '🪤', desc: 'O rival pressiona a saída — a jogada escapa limpo da marcação alta.' },
  'linha-fundo': { label: 'Corredor / Linha de Fundo', icone: '🏃', desc: 'Chegou ao fundo pelo corredor — a jogada transforma amplitude em chance.' },
  'bola-parada-of': { label: 'Bola Parada Ofensiva', icone: '🎯', desc: 'Escanteio ou falta lateral — jogada ensaiada de laboratório.' },
  'abafa': { label: 'Abafa (atrás no placar)', icone: '🔥', desc: 'Reta final perdendo — a jogada organiza o desespero em chances reais.' },
};

/** Ações disponíveis num passo de jogada. */
export const ACOES_JOGADA = [
  'conduzir', 'infiltrar', 'passe-curto', 'passe-profundidade', 'tabela', 'cruzamento',
  'cutback', 'inversao', 'drible', 'finalizar-primeira', 'finalizar-colocado',
] as const;
export type AcaoJogada = (typeof ACOES_JOGADA)[number];

export const ACAO_INFO: Record<AcaoJogada, {
  label: string; icone: string; desc: string;
  /** Atributos-chave do EXECUTOR (avaliados pelo analista). */
  atributos: string[];
  /** Exige um destino (outro slot). */
  precisaDestino: boolean;
  /** Encerra a jogada com finalização. */
  finaliza?: boolean;
}> = {
  'conduzir': { label: 'Conduzir', icone: '🏃', desc: 'Carrega a bola em progressão.', atributos: ['drible', 'ritmo', 'compostura'], precisaDestino: false },
  'infiltrar': { label: 'Infiltrar (sem bola)', icone: '🎯', desc: 'Ataca o espaço nas costas da defesa.', atributos: ['ritmo', 'posicionamento'], precisaDestino: false },
  'passe-curto': { label: 'Passe curto', icone: '➡️', desc: 'Troca simples e segura.', atributos: ['passe', 'compostura'], precisaDestino: true },
  'passe-profundidade': { label: 'Passe em profundidade', icone: '↗️', desc: 'Enfia a bola no espaço para quem infiltrou.', atributos: ['visao', 'passe'], precisaDestino: true },
  'tabela': { label: 'Tabela (1-2)', icone: '🔁', desc: 'Toca e recebe de volta em movimento.', atributos: ['passe', 'reacao'], precisaDestino: true },
  'cruzamento': { label: 'Cruzamento', icone: '🎪', desc: 'Bola alçada na área.', atributos: ['cruzamento', 'passe'], precisaDestino: true },
  'cutback': { label: 'Cutback (passe atrás)', icone: '↩️', desc: 'Da linha de fundo, rola para trás na entrada da área.', atributos: ['drible', 'compostura'], precisaDestino: true },
  'inversao': { label: 'Inversão de jogo', icone: '↔️', desc: 'Lançamento trocando o lado do campo.', atributos: ['visao', 'passe'], precisaDestino: true },
  'drible': { label: 'Drible 1×1', icone: '🌀', desc: 'Encara e passa do marcador.', atributos: ['drible', 'ritmo'], precisaDestino: false },
  'finalizar-primeira': { label: 'Finalizar de primeira', icone: '💥', desc: 'Bateu de primeira, sem dominar.', atributos: ['finalizacao', 'reacao'], precisaDestino: false, finaliza: true },
  'finalizar-colocado': { label: 'Finalizar colocado', icone: '🎯', desc: 'Domina e escolhe o canto.', atributos: ['finalizacao', 'compostura'], precisaDestino: false, finaliza: true },
};

/** Um passo da coreografia: QUEM (slot da formação) faz O QUÊ (ação), para ONDE (slot destino). */
export type PassoJogada = {
  ator: string; // slotId — trocar Time A ↔ B reavalia com os novos ocupantes
  acao: AcaoJogada;
  destino?: string; // slotId (quando a ação exige)
};

/** Jogada coreografada do playbook (nomeada, salva no acervo do save). */
export type Jogada = {
  id: string;
  nome: string;
  situacao: SituacaoJogada;
  passos: PassoJogada[];
};

/** Máximo de jogadas ATIVAS por situação. */
export const MAX_JOGADAS_POR_SITUACAO = 2;

// ───────────────────────── Táticas salvas ─────────────────────────

/**
 * Snapshot NOMEADO de tudo da prancheta: tática completa + escalação + listas de preferência
 * por posição. Permite montar "Time A pressão", "Time B copa" etc. e alternar em um clique —
 * e pré-selecionar por partida na Agenda.
 */
export type TaticaSalva = {
  id: string;
  nome: string;
  tatica: TaticaTime;
  titulares: string[];
  reservas: string[];
  /** Fila de preferência por slot (1º = preferido; desfalque → próximo da lista). */
  ordemPosicao: Record<string, string[]>;
};

export const MENTALIDADE_INFO: Record<Mentalidade, { label: string; desc: string }> = {
  retranca: { label: 'Retranca', desc: 'Trava o jogo: poucos gols dos dois lados.' },
  defensivo: { label: 'Defensivo', desc: 'Cauteloso, prioriza não sofrer gols.' },
  equilibrado: { label: 'Equilibrado', desc: 'Equilíbrio entre ataque e defesa.' },
  ofensivo: { label: 'Ofensivo', desc: 'Busca o gol, mas se expõe mais.' },
  pressao: { label: 'Pressão Total', desc: 'Sufoca o adversário; jogo aberto e arriscado.' },
};

export const FOCO_INFO: Record<FocoAtaque, { label: string; desc: string }> = {
  laterais: { label: 'Pelas Laterais', desc: 'Laterais e pontas ganham peso no ataque.' },
  centro: { label: 'Pelo Centro', desc: 'Meias comandam a criação de jogadas.' },
  misto: { label: 'Misto', desc: 'Ataque equilibrado pelos lados e pelo meio.' },
};

export const INTENSIDADE_INFO: Record<Intensidade, { label: string; desc: string }> = {
  cadenciado: { label: 'Cadenciado', desc: 'Poupa fôlego; menos força, menos desgaste.' },
  padrao: { label: 'Padrão', desc: 'Ritmo normal de jogo.' },
  intensa: { label: 'Intensa', desc: 'Pressão alta: mais força, mas desgasta muito.' },
};

/** Papéis individuais por posição (diretriz secundária). O 1º de cada lista é o padrão. */
export const PAPEIS: Record<Posicao, { valor: string; label: string; desc: string }[]> = {
  GOL: [{ valor: 'goleiro', label: 'Goleiro', desc: 'Defende o gol.' }],
  ZAG: [
    { valor: 'classico', label: 'Zagueiro Clássico', desc: 'Foco 100% defensivo, bônus de roubada.' },
    { valor: 'saida', label: 'Zagueiro de Saída', desc: 'Ajuda na construção, sobe a linha.' },
  ],
  LAT: [
    { valor: 'classico', label: 'Lateral Clássico', desc: 'Prioriza marcar, raramente sobe.' },
    { valor: 'ala', label: 'Lateral Ala', desc: 'Apoia o ataque, mas deixa espaço atrás.' },
  ],
  MEI: [
    { valor: 'volante', label: 'Primeiro Volante', desc: 'Destrói jogadas, protege a zaga.' },
    { valor: 'armador', label: 'Armador Criativo', desc: 'Bônus na criação e distribuição.' },
  ],
  ATA: [
    { valor: 'pivo', label: 'Centroavante Pivô', desc: 'Segura a bola e finaliza cruzamentos.' },
    { valor: 'ponta', label: 'Ponta Veloz', desc: 'Drible individual e assistências.' },
  ],
};

/** Papel padrão de uma posição (1º da lista). */
export function papelPadrao(posicao: Posicao): string {
  return PAPEIS[posicao][0].valor;
}

export const TAMANHOS_LIGA = [
  'Mundial',
  'Intercontinental',
  'Continental',
  'Nacional',
  'Estadual',
] as const;
export type TamanhoLiga = (typeof TAMANHOS_LIGA)[number];

export type Pais = {
  id: string;
  nome: string;
  continente: Continente;
  /**
   * Representatividade futebolística do país (escala dos times, ~40–95). Governa a
   * DISTRIBUIÇÃO (média e teto suave) de habilidade/potencial dos jogadores gerados com
   * esta nacionalidade — essencial para países sem clubes/ligas, cuja seleção precisa de
   * jogadores coerentes com sua força. Não é trava rígida: fenômenos raros furam o teto.
   */
  overall?: number;
  /**
   * Cultura do país (ver data/culturas.ts): dita os NOMES dos jogadores gerados e a
   * FAMÍLIA CULTURAL (afinidade em campo). País fictício pode adotar qualquer cultura real.
   */
  culturaId?: string;
  /** URL da bandeira (equivalente ao escudo do time). */
  bandeiraUrl?: string;
};

export type Estado = {
  id: string;
  paisId: string;
  nome: string;
};

export type Jogador = {
  id: string;
  nome: string;
  posicao: Posicao;
  idade: number;
  habilidade: number;
  energia: number;
  moral: number;
  /** Salário MENSAL em dólares. */
  salario: number;
  contratoAte: number;
  /** Valor de mercado em dólares. */
  valor: number;
  gols: number;
  jogos: number;
  cartoes: number;
  escalado: 'titular' | 'reserva' | 'cortado';
  aVenda: boolean;
  /**
   * Nacionalidade (→ Pais.id). Dita o nome (via cultura do país), a elegibilidade para a
   * seleção e a coesão/colônia do XI. Ausente em saves antigos → tratado como a
   * nacionalidade do país do clube (migração v10).
   */
  nacionalidadeId?: string;
  /**
   * CONVOCADO (3º impedimento, ao lado de cartão e lesão): após um jogo pela SELEÇÃO, o
   * jogador fica bloqueado para o CLUBE até esta data (jogo + 7 dias — viagem e recuperação).
   * Pela seleção ele segue elegível. É a 3ª camada da penalidade de internacionalização:
   * clube de onze nacionalidades sangra desfalques o ano inteiro, cada seleção numa janela.
   */
  convocadoAte?: string;
  /** Característica especial (trait) — influencia simulação e narrativa. */
  caracteristica?: Caracteristica;
  /** Papel/diretriz individual (ver PAPEIS por posição). Vazio = papel padrão. */
  papel?: string;
  /** Teto de habilidade que o jogador pode alcançar com desenvolvimento (35–99). */
  potencial?: number;
  /** Formação preferida: jogando nela, o jogador ganha um bônus de overall na simulação. */
  formacaoPreferida?: Formacao;
  /**
   * Entrosamento do jogador com o CLUBE (0–100): sobe jogando, decai sem jogar. A química
   * do time numa partida é derivada do entrosamento dos 11 escalados (engine/quimica.ts).
   */
  entrosamento?: number;
  /** Partidas disputadas no MÊS corrente (zera na virada) — alimenta evolução e entrosamento. */
  jogosMes?: number;
  /** Lesão em andamento (indisponível até `retornaEm`). */
  lesao?: Lesao | null;
  /** Cartões por competição (ligaId → amarelos acumulados + jogos de suspensão a cumprir). */
  cartoesLiga?: Record<string, CartoesCompeticao>;
  /** Estrelato: 'estrela' (⭐) ou 'idolo' (★ vermelha) — jogadores únicos, caros e decisivos. */
  estrelato?: Estrelato;
  /**
   * Contrato de PROMOÇÃO DA BASE em vigor (2 anos, salário reduzido). Na renegociação (ou em
   * venda/listagem/dispensa) o jogador passa a exigir o salário JUSTO pelo overall+estrelato.
   */
  contratoBase?: boolean;
};

/** Instalações do clube (níveis 1–5). Melhoram desenvolvimento e geração de jovens. */
export type Instalacoes = {
  centroTreinamento: number;
  categoriasBase: number;
};

/**
 * Obra em andamento (conclui na data indicada).
 * Para instalações, `nivelDestino` é o novo nível (1–5);
 * para `estadio`, `nivelDestino` é a NOVA CAPACIDADE total do estádio.
 */
export type ObraInstalacao = {
  tipo: keyof Instalacoes | 'estadio';
  nivelDestino: number;
  concluiEm: string; // ISO
};

/** Contrato de patrocínio master (pago mensalmente, válido por 1 temporada). */
export type Patrocinio = {
  nome: string;
  valorMensal: number;
  expiraEm: number; // temporada
};

/** Proposta de patrocínio master (exibida no fim de temporada para o jogador escolher). */
export type PropostaPatrocinio = {
  id: string;
  nome: string;
  valorMensal: number;
  /** true = investidor bilionário (5x–10x o valor normal). */
  dourado: boolean;
};

/** Registro de um ano concluído na carreira do manager. */
export type AnoCarreira = {
  ano: number;
  timeId: string;
  timeNome: string;
  reputacaoFinal: number;
  deltaReputacao: number;
  titulos: string[];
  motivos: string[];
};

/** Acumulador financeiro do MÊS CORRENTE de um clube (zerado a cada virada de mês). */
export type FinancasMes = {
  bilheteria: number;
  patrocinio: number;
  cotaTV: number;
  produtos: number;
  premiacao: number;
  transferenciasEntrada: number;
  salarios: number;
  salarioTreinador: number;
  manutencaoEstadio: number;
  categoriasBase: number;
  centroTreinamento: number;
  transferenciasSaida: number;
};

export const FINANCAS_MES_ZERADO: FinancasMes = {
  bilheteria: 0, patrocinio: 0, cotaTV: 0, produtos: 0, premiacao: 0, transferenciasEntrada: 0,
  salarios: 0, salarioTreinador: 0, manutencaoEstadio: 0, categoriasBase: 0, centroTreinamento: 0, transferenciasSaida: 0,
};

export function receitaTotalMes(f: FinancasMes): number {
  return f.bilheteria + f.patrocinio + f.cotaTV + f.produtos + f.premiacao + f.transferenciasEntrada;
}
export function despesaTotalMes(f: FinancasMes): number {
  return f.salarios + f.salarioTreinador + f.manutencaoEstadio + f.categoriasBase + f.centroTreinamento + f.transferenciasSaida;
}

export type Time = {
  id: string;
  nome: string;
  apelido: string;
  cidade: string;
  paisId: string | null;
  estadoId: string | null;
  escudo: string;
  overall: number;
  corPrimaria: string;
  corSecundaria: string;
  estadio: string;
  capacidade: number;
  saldo: number;
  jogadores: Jogador[];
  /** Entrosamento coletivo (0–100). Sobe com escalação estável; cai com mudanças bruscas. */
  quimica?: number;
  /** Ids dos titulares da última partida — base para calcular a química. */
  escalacaoAnterior?: string[];
  /** Instruções de equipe (mentalidade, foco de ataque, intensidade, formação). */
  tatica?: TaticaTime;
  /** Mapa slot→jogadorId da formação no campo (para o drag-and-drop / arranjo visual). */
  escalacaoCampo?: Record<string, string>;
  /**
   * Fila de preferência por SLOT da formação (slotId → jogadorIds em ordem): o 1º é o
   * preferido; se estiver suspenso/lesionado/fora, entra o próximo. Blindagem para simular
   * a temporada inteira com táticas pré-selecionadas sem escalar jogador indisponível.
   */
  ordemPosicao?: Record<string, string[]>;
  /** Níveis das instalações do clube (CT e categorias de base). */
  instalacoes?: Instalacoes;
  /** Obras de instalação em andamento. */
  obras?: ObraInstalacao[];
  /** Jovens das categorias de base (ainda não profissionais). */
  base?: Jogador[];
  /** Contrato de patrocínio master vigente (null = sem patrocinador). */
  patrocinio?: Patrocinio | null;
  /** Acumulador financeiro do mês corrente. */
  financasMes?: FinancasMes;
  /** Resumo financeiro do mês anterior (para relatórios/painel). */
  financasMesAnterior?: FinancasMes;
  /**
   * Técnico milagroso NESTA temporada (só IA): o clube joga com um setup de micro competente
   * gerado pelo motor — zebras históricas. Re-sorteado a cada virada de temporada.
   */
  tecnicoMilagroso?: boolean;
  /**
   * Reputação do CLUBE (0–100): mede tradição, prestígio e poder de atração. Inicializa com
   * o `overall` e evolui MUITO lentamente ao longo de décadas — títulos, permanência na elite
   * e consolidação sobem; rebaixamento e temporadas ruins descem. Usada como gatekeeping no
   * mercado (jogadores de elite recusam clubes sem reputação), ancoragem de receitas e para
   * impedir que times pequenos dominem a elite em poucas temporadas.
   */
  reputacao?: number;
  /**
   * SELEÇÃO NACIONAL: o Time-sombra do país (a seleção É o país — criado automaticamente com
   * ele). Seleções vivem em `db.selecoes`, NUNCA em `db.times`: censo, salários, evolução,
   * mercado e todas as varreduras globais ficam seguras POR CONSTRUÇÃO (o elenco é emprestado
   * dos clubes por referência — se estivesse em `times`, cada convocado contaria duas vezes).
   */
  selecaoPaisId?: string;
  /**
   * Ids dos jogadores CONVOCADOS (só seleções). O elenco real é materializado na partida a
   * partir dos objetos dos clubes (mesma referência): energia/lesão/gols fluem sozinhos.
   */
  convocados?: string[];
  /**
   * ESCALAÇÃO PRÓPRIA da seleção (jogadorId → titular/reserva/cortado). Existe porque
   * `Jogador.escalado` mora DENTRO do objeto do jogador, que é COMPARTILHADO com o clube —
   * escalar alguém na seleção sobrescreveria a escalação do clube dele. Guardando aqui, a
   * seleção tem XI próprio e o clube fica intocado.
   */
  escalacaoSelecao?: Record<string, 'titular' | 'reserva' | 'cortado'>;
};

export type ZonaClassificacao = {
  id: string;
  nome: string;
  posicaoInicio: number;
  posicaoFim: number;
  ligaDestinoId: string | null;
  estagioDestinoId: string | null;
  mantemNaLiga: boolean;
  cor: string;
};

/** Premiação por posição final na competição (dinheiro em caixa + pontos de ranking). */
export type PremiacaoPosicao = {
  posicao: number;
  rotulo?: string;
  dinheiro: number;
  pontosRanking: number;
};

/**
 * Regra de classificação por ranking: preenche esta competição (ou um estágio dela)
 * com os times de uma faixa do ranking (rankInicio..rankFim), aplicando filtros.
 * O ranking usado é o da temporada anterior (fallback: overall) — ver engine/ranking.ts.
 */
/** Opções de "últimas N temporadas" para a janela rolante de ranking. */
export const JANELAS_TEMPORADAS = [1, 2, 3, 4, 5, 10] as const;

export type RegraRankingClassificacao = {
  id: string;
  rankInicio: number;
  rankFim: number;
  /**
   * Janela ROLANTE do ranking: usa as ÚLTIMAS N temporadas concluídas (padrão 1 = temporada
   * anterior). Funciona já na 1ª temporada do save (fallback overall). Se `temporadasRanking`
   * (anos específicos) estiver preenchido, ELE tem prioridade sobre a janela.
   */
  janelaTemporadas?: number;
  /**
   * Se true, ignora `rankFim` e classifica do `rankInicio` em diante ATÉ preencher todas as
   * vagas do estágio destino (descontando os times já adicionados manualmente, por zonas de
   * outras competições e por outras regras). Útil p/ "Série D": as vagas restantes do campeonato
   * são completadas pelo ranking. Processada por último, depois das vagas fixas.
   */
  ateLimite?: boolean;
  estagioDestinoId: string | null;
  cor: string;
  incluirCompeticoes: string[];
  excluirCompeticoes: string[];
  paises: string[];
  continentes: Continente[];
  estados: string[];
  temporadasRanking: number[];
};

/** Periodicidade de uma competição: a cada N temporadas (1 = todo ano, padrão). */
export const PERIODICIDADES = [1, 2, 3, 4, 5, 10] as const;
export const PERIODICIDADE_LABEL: Record<number, string> = {
  1: 'Todo ano (padrão)', 2: 'A cada 2 anos', 3: 'A cada 3 anos',
  4: 'A cada 4 anos', 5: 'A cada 5 anos', 10: 'A cada 10 anos',
};

export const FORMATOS_ESTAGIO = ['Grupos', 'MataMata', 'Liga'] as const;
export type FormatoEstagio = (typeof FORMATOS_ESTAGIO)[number];

export type Estagio = {
  id: string;
  nome: string;
  ordem: number;
  formato: FormatoEstagio;
  vagas: number;
  /**
   * Número DINÂMICO de times: quando true, o estágio não tem nº fixo de vagas — entram todos os
   * que se classificarem (ex.: copa de times sem divisão, cuja quantidade varia). `limiteVagas`
   * (0 = ilimitado; senão um teto ≥ 2) limita o total. Se vier menos que o mínimo p/ iniciar
   * (Liga/MataMata: 2; Grupos: 3; e sempre > classificamProximo), a edição é cancelada na temporada.
   * Fallback: estágio Grupos com menos de 3 times vira MataMata.
   */
  vagasDinamicas?: boolean;
  limiteVagas?: number;
  classificamProximo: number;
  idaVolta: boolean;
  ehFinal: boolean;
  qtdGrupos: number;
  classificamPorGrupo: number;
  qtdRodadas: number;
};

export type Liga = {
  id: string;
  nome: string;
  divisao: number;
  nivel: 1 | 2 | 3 | 4 | 5;
  tamanho: TamanhoLiga;
  continentes: Continente[];
  continente: Continente | null;
  paisId: string | null;
  estadoId: string | null;
  timesIds: string[];
  /** @deprecated A temporada agora é global do banco (Save.temporadaInicial). Mantido só p/ compat. */
  temporada?: number;
  /** 'liga' = mantém vagas ao virar a temporada; 'copa' = reseta participantes a cada temporada. */
  tipoCompeticao?: 'liga' | 'copa';
  /**
   * Periodicidade em anos (1 = todo ano, padrão). Se > 1, a competição só acontece nos anos-gatilho
   * `(ano - âncora) % N === 0` (a partir da 2ª temporada); nos demais anos fica DORMENTE.
   * Copas periódicas ACUMULAM os classificados a cada temporada e só resetam depois que a edição roda
   * (ideal p/ Mundial de Clubes de 4 em 4 anos: 4 campeões continentais acumulam + o resto por ranking).
   */
  periodicidadeAnos?: number;
  /**
   * Ano ABSOLUTO da 1ª edição — a âncora da periodicidade. Declarativo: "esta Copa começou em
   * 2026"; com o DB começando em 2028 e periodicidade 4, a próxima edição cai em 2030 (e o motor
   * completa pela zona/ranking o que não acumulou nos anos que o save não viveu — ver scheduler).
   * Ausente → âncora legada = temporadaInicial do save.
   */
  anoInicio?: number;
  /**
   * Força o campeonato a acontecer no período da TEMPORADA REGULAR (Mar–Nov, exceto Jul),
   * independentemente do nível. Ex.: uma copa estadual (nível 5) que serve para preencher a
   * temporada regular, em vez de cair só na pré-temporada.
   */
  temporadaRegular?: boolean;
  /**
   * Competição de SELEÇÕES: os participantes são seleções nacionais (db.selecoes), nunca
   * clubes — as listagens jamais misturam os dois. O prestígio (Copa do Mundo vs continental)
   * sai do `tamanho` que já existe: Mundial = Copa do Mundo (nivel 1 → julho/Data FIFA);
   * Continental = Euro/Copa América (temporada regular); Intercontinental → dezembro.
   */
  competicaoSelecoes?: boolean;
  zonasClassificacao: ZonaClassificacao[];
  estagios: Estagio[];
  premiacoes: PremiacaoPosicao[];
  regrasRanking: RegraRankingClassificacao[];
  /** Quais times entram em cada estágio (entrada escalonada de copas). Recalculado a cada temporada. */
  entradaEstagios?: { estagioId: string; timesIds: string[] }[];
  /**
   * Para qual EDIÇÃO o elenco acumulado (`entradaEstagios`) está sendo montado. Só faz sentido em
   * copa periódica (N > 1), que acumula classificados ao longo do ciclo: enquanto a próxima edição
   * for a mesma, o elenco é preservado e as zonas somam; quando a próxima edição MUDA (o ciclo
   * virou), o elenco é zerado — os classificados do ciclo anterior não valem para o novo.
   *
   * Antes o motor decidia isso por "a copa rodou na temporada que encerra?", lendo o array
   * `partidas` — que é SUBSTITUÍDO a cada virada de temporada. Perdida essa única janela (edição
   * cancelada, reparo de meio de temporada, save avançado por outro caminho), o elenco nunca mais
   * era limpo e cada novo ciclo se somava ao anterior (ex.: Copa das Confederações com 10 seleções,
   * vices de 2027 tomando a vaga dos classificados de 2031).
   */
  edicaoAlvo?: number;
};

/** Periodicidade efetiva de uma competição (≥ 1). */
export function periodicidadeDeLiga(liga: Pick<Liga, 'periodicidadeAnos'>): number {
  return Math.max(1, Math.round(liga.periodicidadeAnos ?? 1));
}

/**
 * A competição acontece nesta temporada? Periodicidade 1 → sempre. Periodicidade N > 1 → apenas
 * nos anos-gatilho `(ano - âncora) % N === 0`, a partir da 2ª temporada do save
 * (a 1ª nunca é gatilho porque ainda não há classificados acumulados).
 * Âncora = `anoInicio` (ano absoluto da 1ª edição) quando definido; senão `temporadaInicial`.
 */
export function ligaAconteceNaTemporada(
  liga: Pick<Liga, 'periodicidadeAnos' | 'anoInicio'>,
  ano: number,
  temporadaInicial: number,
): boolean {
  const n = periodicidadeDeLiga(liga);
  if (n <= 1) return true;
  const ancora = liga.anoInicio ?? temporadaInicial;
  if (liga.anoInicio != null && ano === liga.anoInicio) return true;
  return ano > temporadaInicial && (ano - ancora) % n === 0;
}

/**
 * Próxima EDIÇÃO da competição a partir de `temporada` (inclusive) — o "ciclo alvo" de uma copa
 * periódica. Periodicidade 1 → a própria temporada.
 *
 * É o carimbo (`Liga.edicaoAlvo`) que diz para qual edição o elenco acumulado está sendo montado:
 * enquanto ele não muda, as zonas somam classificados; quando muda, o elenco do ciclo anterior é
 * descartado. Ao contrário de `ligaAconteceNaTemporada`, aqui NÃO se aplica a trava
 * `ano > temporadaInicial` — precisamos do alvo mesmo na 1ª temporada do save, senão o elenco
 * seria zerado todo ano por falta de alvo.
 */
export function proximaEdicaoDaLiga(
  liga: Pick<Liga, 'periodicidadeAnos' | 'anoInicio'>,
  temporada: number,
  temporadaInicial: number,
): number {
  const n = periodicidadeDeLiga(liga);
  if (n <= 1) return temporada;
  const ancora = liga.anoInicio ?? temporadaInicial;
  if (temporada <= ancora) return ancora;
  // Resto sempre positivo (o `%` do JS devolve negativo para dividendo negativo).
  const resto = (((temporada - ancora) % n) + n) % n;
  return resto === 0 ? temporada : temporada + (n - resto);
}

/**
 * Quantos ANOS de acumulação a próxima edição de uma copa periódica realmente viveu no save
 * (≤ periodicidade): com `anoInicio` defasado, o save pode ter presenciado só parte do ciclo —
 * ex.: DB começa 2028, Copa 2026 de 4 em 4 → edição 2030 acumulou apenas 2028–2029 (2 de 4).
 * É essa conta que dispara o AUTO-COMPLETAR das zonas (scheduler/ranking).
 */
export function anosAcumulados(
  liga: Pick<Liga, 'periodicidadeAnos' | 'anoInicio'>,
  anoEdicao: number,
  temporadaInicial: number,
): number {
  const n = periodicidadeDeLiga(liga);
  if (n <= 1) return 1;
  const inicioCiclo = Math.max(anoEdicao - n, temporadaInicial);
  return Math.max(0, Math.min(n, anoEdicao - inicioCiclo));
}

/**
 * Quantas EDIÇÕES da competição de ORIGEM acontecem dentro de um ciclo da competição de
 * DESTINO — é o multiplicador correto das vagas de uma zona.
 *
 * Ex.: Mundial de 4 em 4 anos recebendo do continental ANUAL → 4 edições → 4 vagas acumuladas.
 * Mas se a origem também for QUADRIENAL (eliminatórias de 4 em 4), ela roda 1× por ciclo →
 * 1 vaga. Antes o multiplicador usava só a periodicidade do destino e uma eliminatória
 * quadrienal aparecia mandando 4× o número de vagas (64 em vez de 16).
 */
export function edicoesDaOrigemPorCiclo(
  origem: Pick<Liga, 'periodicidadeAnos'>,
  destino: Pick<Liga, 'periodicidadeAnos' | 'tipoCompeticao'>,
): number {
  if (destino.tipoCompeticao !== 'copa') return 1;
  const nDestino = periodicidadeDeLiga(destino);
  if (nDestino <= 1) return 1;
  const nOrigem = periodicidadeDeLiga(origem);
  return Math.max(1, Math.floor(nDestino / nOrigem));
}

/** Janela rolante (últimas N temporadas) de uma regra de ranking (≥ 1). */
export function janelaDaRegra(regra: Pick<RegraRankingClassificacao, 'janelaTemporadas'>): number {
  return Math.max(1, Math.round(regra.janelaTemporadas ?? 1));
}

export type Partida = {
  id: string;
  ligaId: string;
  rodada: number;
  data: string | null;
  mandanteId: string;
  visitanteId: string;
  golsMandante: number | null;
  golsVisitante: number | null;
  jogada: boolean;
  estagioId?: string | null;
  /** Marca um "passe livre" (bye) num mata-mata: o time avança sem jogar. */
  bye?: boolean;
  /**
   * AMISTOSO agendado pelo humano (`ligaId` sintético `'amistoso'` — não pertence a competição
   * nenhuma). Não pontua ranking, não entra em tabela nem em transição de estágio; serve para
   * treinar o entrosamento e testar o time. Vale para clube e para seleção.
   */
  amistoso?: boolean;
};

/** ligaId sintético dos amistosos (não corresponde a nenhuma Liga real). */
export const LIGA_AMISTOSO = 'amistoso';

/**
 * PISO ABSOLUTO de jogadores por país (11 titulares + 11 reservas + 4 de folga). É o
 * SAFETY GUARD da convocação: varrido antes de toda convocação (IA e humano), país abaixo
 * disso recebe jogadores "tapa-buraco" (overall 20–40) como agentes livres — assim nenhuma
 * seleção fica sem elenco, por pior que seja o país. Complementa (não substitui) a cota de
 * 44 da virada de temporada, que repõe população saudável com overall coerente ao país.
 */
export const MIN_JOGADORES_SELECAO = 26;
/** Teto de amistosos por temporada (clube ou seleção). */
export const MAX_AMISTOSOS_TEMPORADA = 12;

export const FASES_TEMPORADA = ['pre', 'regular', 'fifa', 'final'] as const;
export type FaseTemporada = (typeof FASES_TEMPORADA)[number];

export type PropostaRecebida = {
  id: string;
  jogadorId: string;
  timeCompradorId: string;
  valorOferta: number;
};

/** Pontos de ranking acumulados por time numa temporada (creditados ao fim de cada competição). */
export type PontuacaoRanking = {
  timeId: string;
  temporada: number;
  pontos: number;
};

/** Categorias de mensagem da Caixa de Entrada. */
export const TIPOS_MENSAGEM = ['jogo', 'transferencia', 'contrato', 'financas', 'base', 'diretoria', 'noticia'] as const;
export type TipoMensagem = (typeof TIPOS_MENSAGEM)[number];

export const TIPO_MENSAGEM_INFO: Record<TipoMensagem, { label: string; icone: string }> = {
  jogo: { label: 'Jogo', icone: '🏆' },
  transferencia: { label: 'Transferência', icone: '🔁' },
  contrato: { label: 'Contrato', icone: '📝' },
  financas: { label: 'Finanças', icone: '💰' },
  base: { label: 'Base', icone: '🌱' },
  diretoria: { label: 'Diretoria', icone: '🏛️' },
  noticia: { label: 'Notícias', icone: '📰' },
};

/** Mensagem da Caixa de Entrada (estilo FootSim). */
export type Mensagem = {
  id: string;
  data: string; // ISO
  temporada: number;
  tipo: TipoMensagem;
  titulo: string;
  corpo: string;
  lida: boolean;
};

/** Registro de uma transferência ocorrida (para auditoria do mercado por temporada). */
export type TransferenciaLog = {
  id: string;
  temporada: number;
  data: string;
  jogadorId: string;
  jogadorNome: string;
  posicao: Posicao;
  deTimeId: string | null;
  deTimeNome: string;
  paraTimeId: string;
  paraTimeNome: string;
  valor: number;
  tipo?: 'definitiva' | 'emprestimo';
};

export type HistoricoClassLinha = {
  timeId: string;
  posicao: number;
  pontos: number;
  jogos: number;
  vitorias: number;
  empates: number;
  derrotas: number;
  golsPro: number;
  golsContra: number;
  saldo: number;
};

/** Snapshot do desfecho de uma competição numa temporada (para o histórico). */
export type HistoricoTemporada = {
  temporada: number;
  ligaId: string;
  ligaNome: string;
  campeaoId: string | null;
  viceId: string | null;
  classificacao: HistoricoClassLinha[];
  zonas: ZonaClassificacao[];
  /** Edição cancelada na temporada (times insuficientes para iniciar). */
  cancelada?: boolean;
};

export type Save = {
  version: string;
  criadoEm: string;
  temporadaAtual: number;
  temporadaInicial?: number;
  rodadaAtual: number;
  timeUsuarioId: string | null;
  ligaUsuarioId: string | null;
  paises: Pais[];
  estados: Estado[];
  ligas: Liga[];
  times: Time[];
  partidas: Partida[];
  propostasRecebidas?: PropostaRecebida[];
  pontosRanking?: PontuacaoRanking[];
  transferencias?: TransferenciaLog[];
  historico?: HistoricoTemporada[];
};
