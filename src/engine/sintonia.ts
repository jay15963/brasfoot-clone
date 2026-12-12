import type { Jogador, TaticaTime, Posicao, SlidersTatica } from '../types/domain';
import { funcaoInfo, SLIDERS_PADRAO, TATICA_PADRAO } from '../types/domain';
import { atributosDe, notaAtributosFuncao, estrategiaPreferidaDe, funcaoNaturalDe } from './atributos';
import { FORMACAO_SLOTS, type Slot } from './formacoes';
import { avaliarHarmonia, funcaoPadraoSlot, type Harmonia } from './harmonia';

/**
 * SINTONIA jogador ↔ função/estratégia/formação: o coração do feedback verde/amarelo/vermelho
 * da prancheta e do multiplicador de encaixe do motor (Fase 9). 0..1 (1 = encaixe perfeito).
 */

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export type CorSintonia = 'verde' | 'amarelo' | 'vermelho';

export function corSintonia(s: number): CorSintonia {
  return s >= 0.72 ? 'verde' : s >= 0.48 ? 'amarelo' : 'vermelho';
}

/** Sliders efetivos (ausente = neutro). */
export function slidersEfetivos(t: TaticaTime | undefined): SlidersTatica {
  return { ...SLIDERS_PADRAO, ...(t?.sliders ?? {}) };
}

/** Estratégia efetiva (ausente = equilibrada — o default coerente da IA). */
export function estrategiaEfetiva(t: TaticaTime | undefined) {
  return t?.estrategia ?? 'equilibrada';
}

/**
 * CACHE da sintonia por jogador: os insumos (atributos derivados, função natural, preferências)
 * só mudam quando a habilidade/posição/característica mudam, mas o motor recalculava a sintonia
 * do XI inteiro em TODA partida — em bancos grandes isso era ~30% do tempo da temporada.
 * Chave: slot + função + estratégia + formação (o que varia por tática).
 */
const cacheSintonia = new WeakMap<Jogador, { hab: number; pos: Posicao; car: string | undefined; m: Map<string, number> }>();

/**
 * Sintonia de UM jogador num SLOT com a função configurada, sob a tática vigente.
 * Compõe: aptidão de atributos para a função + posição compatível com o slot +
 * função natural + estratégia preferida + formação preferida.
 */
export function sintoniaJogadorSlot(
  j: Jogador,
  slotPos: Posicao,
  funcaoId: string,
  tatica: TaticaTime,
): number {
  const chave = `${slotPos}|${funcaoId}|${estrategiaEfetiva(tatica)}|${tatica.formacao}`;
  let c = cacheSintonia.get(j);
  if (!c || c.hab !== j.habilidade || c.pos !== j.posicao || c.car !== j.caracteristica) {
    c = { hab: j.habilidade, pos: j.posicao, car: j.caracteristica, m: new Map() };
    cacheSintonia.set(j, c);
  }
  const memo = c.m.get(chave);
  if (memo !== undefined) return memo;

  const info = funcaoInfo(slotPos, funcaoId);

  // 1) Aptidão de atributos (0..1): compara a nota nos atributos-chave com a banda
  //    esperada (habilidade −18 .. habilidade +12) — quem tem os atributos certos sobe.
  const nota = notaAtributosFuncao(j, info.atributos);
  const aptidao = clamp01((nota - (j.habilidade - 18)) / 30);

  let s = 0.15 + 0.6 * aptidao;

  // 2) Posição do jogador vs posição do slot.
  if (j.posicao !== slotPos) {
    const defensores = (p: Posicao) => p === 'ZAG' || p === 'LAT';
    s -= defensores(j.posicao) && defensores(slotPos) ? 0.1 : 0.3;
  }

  // 3) Preferências (derivadas do DNA do jogador).
  if (funcaoNaturalDe(j) === funcaoId) s += 0.15;
  if (estrategiaPreferidaDe(j) === estrategiaEfetiva(tatica)) s += 0.1;
  if (j.formacaoPreferida === tatica.formacao) s += 0.06;

  const resultado = clamp01(s);
  c.m.set(chave, resultado);
  return resultado;
}

export type AvaliacaoSlot = {
  slot: Slot;
  jogador: Jogador | null;
  funcaoId: string;
  sintonia: number;
  cor: CorSintonia;
};

export type AvaliacaoEquipe = {
  slots: AvaliacaoSlot[];
  /** Nota geral do sistema (0–100): média das sintonias do XI. */
  nota: number;
  /** Alertas de incoerência (sliders/estratégia vs elenco + composição de funções). */
  alertas: string[];
  harmonia: Harmonia;
};

/** Resolve o heroiSlotId efetivo: heroiSlotId explícito (se não for 'none') ou fallback do primeiro slot com função de herói. */
export function obterHeroiSlotIdEfetivo(t: TaticaTime, slots: Slot[]): string | null {
  if (t.heroiSlotId) {
    return t.heroiSlotId === 'none' ? null : t.heroiSlotId;
  }
  // Fallback: primeiro slot com função de herói
  for (const slot of slots) {
    const fId = t.funcoesPorSlot?.[slot.id]?.funcao ?? funcaoPadraoSlot(slot, slots);
    const info = funcaoInfo(slot.pos, fId);
    if (info?.heroi) return slot.id;
  }
  return null;
}

/**
 * Avalia o TIME inteiro: sintonia de cada slot (jogador × função × estratégia) + alertas de
 * incoerência entre sliders/estratégia e o elenco escalado. Usada pela prancheta (cores) e
 * pelo motor (multiplicador de encaixe, Fase 9).
 */
export function avaliarEquipe(
  tatica: TaticaTime | undefined,
  escalacaoCampo: Map<string, Jogador | null>,
): AvaliacaoEquipe {
  const t = tatica ?? TATICA_PADRAO;
  const slots = FORMACAO_SLOTS[t.formacao] ?? FORMACAO_SLOTS['4-4-2'];
  const sliders = slidersEfetivos(t);
  const estrategia = estrategiaEfetiva(t);

  const avaliacoes: AvaliacaoSlot[] = slots.map((slot) => {
    const jogador = escalacaoCampo.get(slot.id) ?? null;
    const funcaoId = t.funcoesPorSlot?.[slot.id]?.funcao ?? funcaoPadraoSlot(slot, slots);
    const sintonia = jogador ? sintoniaJogadorSlot(jogador, slot.pos, funcaoId, t) : 0;
    return { slot, jogador, funcaoId, sintonia, cor: corSintonia(sintonia) };
  });

  const comJogador = avaliacoes.filter((a) => a.jogador);
  const nota = comJogador.length
    ? Math.round((comJogador.reduce((s, a) => s + a.sintonia, 0) / comJogador.length) * 100)
    : 0;

  // ── Alertas de coerência (o que o adversário vai explorar) ──
  const alertas: string[] = [];
  const xi = comJogador.map((a) => a.jogador!) as Jogador[];
  const media = (sel: (a: ReturnType<typeof atributosDe>) => number, filtro?: (j: Jogador) => boolean) => {
    const pool = filtro ? xi.filter(filtro) : xi;
    if (pool.length === 0) return 0;
    return pool.reduce((s, j) => s + sel(atributosDe(j)), 0) / pool.length;
  };

  const ritmoZaga = media((a) => a.ritmo, (j) => j.posicao === 'ZAG');
  if (sliders.linhaDefensiva > 70 && ritmoZaga < 62) {
    alertas.push('Linha alta com zaga lenta: bolas nas costas viram chances claras contra.');
  }
  const ritmoAtaque = media((a) => a.ritmo, (j) => j.posicao === 'ATA' || j.posicao === 'LAT');
  if (sliders.transicao > 70 && ritmoAtaque < 64) {
    alertas.push('Transição relâmpago sem velocistas: os contra-ataques morrem no caminho.');
  }
  const resistenciaXI = media((a) => a.resistencia);
  if ((estrategia === 'gegenpress' || sliders.pressaoPosPerda > 75) && resistenciaXI < 62) {
    alertas.push('Pressão intensa com elenco sem fôlego: o time apaga no 2º tempo.');
  }
  const passeXI = media((a) => a.passe);
  if ((estrategia === 'tiki-taka' || estrategia === 'posse-paciente') && passeXI < 64) {
    alertas.push('Posse/toque curto sem passadores: erros na saída viram gols contra.');
  }
  const cruzXI = media((a) => a.cruzamento, (j) => j.posicao === 'LAT' || j.posicao === 'ATA');
  if (estrategia === 'pontas' && cruzXI < 62) {
    alertas.push('Jogo pelas pontas sem cruzadores: a amplitude não vira chance.');
  }
  const cabeceioXI = media((a) => a.cabeceio);
  if (estrategia === 'bola-parada' && cabeceioXI < 60) {
    alertas.push('Bola parada como arma sem cabeceadores: os ensaios não assustam.');
  }
  if (sliders.agressividade > 75) {
    alertas.push('Marcação muito agressiva: espere mais cartões e suspensões.');
  }

  // Harmonia COLETIVA da composição de funções (largura, contenção, criação, referência...).
  const harmonia = avaliarHarmonia(t);
  alertas.push(...harmonia.alertas);

  // Herói.
  if (estrategia === 'jogar-pelo-craque') {
    const heroiSlotId = obterHeroiSlotIdEfetivo(t, slots);
    const heroiSlot = heroiSlotId ? avaliacoes.find((a) => a.slot.id === heroiSlotId) : undefined;
    if (!heroiSlot?.jogador) {
      alertas.push('"Jogar pelo Craque" sem herói definido: escolha o slot do craque no campo.');
    } else {
      const heroi = heroiSlot.jogador;
      const mediaXI = xi.reduce((s, j) => s + j.habilidade, 0) / Math.max(1, xi.length);
      if (heroi.habilidade < mediaXI + 4) {
        alertas.push(`${heroi.nome} não destoa do elenco: o efeito herói será fraco (ideal: bem acima da média do XI).`);
      }
      if ((heroi.energia ?? 100) < 55) {
        alertas.push(`${heroi.nome} está cansado: o time inteiro depende de um craque sem gás.`);
      }
    }
  }

  return { slots: avaliacoes, nota, alertas, harmonia };
}
