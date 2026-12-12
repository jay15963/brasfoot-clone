import type { Time, TaticaTime, Estrategia, Jogador } from '../types/domain';
import { TATICA_PADRAO } from '../types/domain';
import { montarEscalacaoCampo, FORMACAO_SLOTS } from './formacoes';
import { sintoniaJogadorSlot, slidersEfetivos, estrategiaEfetiva, obterHeroiSlotIdEfetivo } from './sintonia';
import { avaliarHarmonia, funcaoPadraoSlot } from './harmonia';
import { atributosDe } from './atributos';
import { boostEstrelato } from './estrelato';

/**
 * CAMADA MICRO do motor de simulação — o "game changer": com o micro certo, um elenco 70
 * joga como ~80+ e pode bater um 100 no default. Três camadas compostas:
 *  1. ENCAIXE jogador↔função (sintonia média do XI): verde rende, vermelho custa (±15%);
 *  2. CONTRA-JOGO estratégia vs estratégia (matriz de vantagens, ±12%);
 *  3. SLIDERS coerentes com o elenco somam; incoerentes viram risco explorável (±8%).
 * Mais o EFEITO HERÓI (macro automático p/ todos + micro amplificado só p/ o usuário) e o
 * TÉCNICO MILAGROSO (IA rara com micro competente, teto ~70% do humano).
 *
 * A IA comum joga com defaults NEUTROS (estratégia equilibrada, funções padrão, sliders 50)
 * → todos os fatores dela ficam ~1.0. Só o jogador humano acessa os extremos.
 */

export type EfeitoMicro = {
  /** Multiplicador da força geral do time (sintonia + contra-jogo + milagroso). */
  forca: number;
  /** Multiplicador extra do ataque (sliders/herói ofensivo). */
  atk: number;
  /** Solidez defensiva (divide o ataque adversário; >1 = defesa mais sólida). */
  def: number;
  /** Multiplicador do meio-campo (posse). */
  mid: number;
};

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// ───────────────────────── Contra-jogo (matriz de vantagens) ─────────────────────────

/**
 * Vantagem da MINHA estratégia contra a do adversário (fração da força; + = me favorece).
 * Pedra-papel-tesoura tático: contra-ataque pune pressão; pressão na saída destrói posse;
 * bola longa fura pressão alta mas morre na retranca; pontas quebram retranca; etc.
 */
const VANTAGENS: Partial<Record<Estrategia, Partial<Record<Estrategia, number>>>> = {
  'contra-ataque': { 'gegenpress': 0.11, 'pressao-saida': 0.07, 'tiki-taka': 0.05, 'verticalizacao': 0.04, 'retranca-armada': -0.08 },
  'gegenpress': { 'posse-paciente': 0.08, 'tiki-taka': 0.06, 'equilibrada': 0.03, 'contra-ataque': -0.08, 'bola-longa': -0.06 },
  'pressao-saida': { 'tiki-taka': 0.11, 'posse-paciente': 0.09, 'dominio-meio': 0.05, 'bola-longa': -0.08, 'contra-ataque': -0.05 },
  'tiki-taka': { 'equilibrada': 0.05, 'bola-longa': 0.05, 'retranca-armada': -0.05, 'pressao-saida': -0.06 },
  'posse-paciente': { 'equilibrada': 0.04, 'verticalizacao': 0.04, 'gegenpress': -0.05, 'pressao-saida': -0.06 },
  'dominio-meio': { 'verticalizacao': 0.06, 'equilibrada': 0.04, 'bola-longa': 0.04, 'pontas': -0.07 },
  'bola-longa': { 'gegenpress': 0.08, 'pressao-saida': 0.09, 'dominio-meio': 0.04, 'retranca-armada': -0.08, 'tiki-taka': -0.04 },
  'pontas': { 'retranca-armada': 0.08, 'dominio-meio': 0.07, 'equilibrada': 0.03, 'contra-ataque': -0.04 },
  'verticalizacao': { 'gegenpress': 0.06, 'pressao-saida': 0.06, 'retranca-armada': -0.07, 'dominio-meio': -0.05 },
  'retranca-armada': { 'tiki-taka': 0.06, 'verticalizacao': 0.06, 'contra-ataque': 0.07, 'pontas': -0.07, 'bola-parada': -0.05 },
  'bola-parada': { 'retranca-armada': 0.06, 'equilibrada': 0.02 },
  'jogar-pelo-craque': {},
  'equilibrada': {},
};

export function fatorContraJogo(minha: Estrategia, dele: Estrategia): number {
  // ×0.35: o contra-jogo escala a força-habilidade inteira, então a matriz é amortecida
  // (vantagem máxima ~±4% de força ≈ 60/40 entre iguais — pedra-papel-tesoura sem dominar).
  return 1 + (VANTAGENS[minha]?.[dele] ?? 0) * 0.35;
}

// ───────────────────────── Efeito completo ─────────────────────────

/** Média de um atributo entre jogadores filtrados do XI. */
function mediaAttr(xi: Jogador[], sel: (a: ReturnType<typeof atributosDe>) => number, filtro?: (j: Jogador) => boolean): number {
  const pool = filtro ? xi.filter(filtro) : xi;
  if (pool.length === 0) return 60;
  return pool.reduce((s, j) => s + sel(atributosDe(j)), 0) / pool.length;
}

/** Tipo de contribuição do herói conforme a característica dele. */
function setorDoHeroi(j: Jogador): 'atk' | 'mid' | 'def' {
  switch (j.caracteristica) {
    case 'Maestro': case 'Saída de Bola': return 'mid';
    case 'Paredão': case 'Reflexos': case 'Muralha': case 'Xerife': case 'Cabeça de Área': return 'def';
    default: return 'atk';
  }
}

/**
 * Calcula o efeito micro completo do time para UMA partida (leva a tática do adversário em
 * conta no contra-jogo e na anulação do herói). Determinístico dado o estado dos times.
 */
// PERF (dev): acumula tempos das sub-fases do micro em window.__perfSim.
const __marcaMicro = import.meta.env.DEV
  ? (k: string, t0: number) => {
      const g = (globalThis as Record<string, any>).__perfSim;
      if (g) g[k] = (g[k] ?? 0) + (performance.now() - t0);
    }
  : () => {};

export function efeitoMicroTime(time: Time, taticaAdversario: TaticaTime | undefined): EfeitoMicro {
  const t = { ...TATICA_PADRAO, ...(time.tatica ?? {}) };
  const tAdv = { ...TATICA_PADRAO, ...(taticaAdversario ?? {}) };
  const estrategia = estrategiaEfetiva(t);
  const estrategiaAdv = estrategiaEfetiva(tAdv);
  const sliders = slidersEfetivos(t);
  const slidersAdv = slidersEfetivos(tAdv);

  const slots = FORMACAO_SLOTS[t.formacao] ?? FORMACAO_SLOTS['4-4-2'];
  let __t0 = performance.now();
  const campo = montarEscalacaoCampo(time, t.formacao);
  __marcaMicro('micro:campo', __t0);
  __t0 = performance.now();
  const xi: Jogador[] = [];
  let somaSintonia = 0;
  let nSintonia = 0;
  campo.forEach((j, slotId) => {
    if (!j) return;
    xi.push(j);
    const slot = slots.find((s) => s.id === slotId);
    if (!slot) return;
    const funcaoId = t.funcoesPorSlot?.[slotId]?.funcao ?? funcaoPadraoSlot(slot, slots);
    somaSintonia += sintoniaJogadorSlot(j, slot.pos, funcaoId, t);
    nSintonia++;
  });
  __marcaMicro('micro:sintonia', __t0);

  // ── 1) Encaixe (sintonia média do XI). Com os defaults COERENTES por slot, a IA fica em
  //    ~0.70–0.73 → zona quase PLANA (fator ~1.0; sorte de elenco vale pouco). Acima de
  //    0.74 — só alcançável configurando funções/estratégia de verdade — cada ponto
  //    dispara (slope 2.6): um 70 verde-total joga como ~88–90. ──
  let sintoniaMedia = nSintonia > 0 ? somaSintonia / nSintonia : 0.7;
  // 🧙 Técnico milagroso: joga como um micro competente (~60–70% do humano perfeito).
  if (time.tecnicoMilagroso) sintoniaMedia = Math.max(sintoniaMedia, 0.79);
  const fatorSintonia = clamp(
    1 + (Math.min(sintoniaMedia, 0.74) - 0.7) * 0.5 + Math.max(0, sintoniaMedia - 0.74) * 2.3,
    0.85,
    1.36,
  );

  // ── 2) Contra-jogo. ──
  const contra = fatorContraJogo(estrategia, estrategiaAdv);

  // ── 2.5) HARMONIA COLETIVA: composição de funções furada custa força; fechada soma. ──
  __t0 = performance.now();
  const harmonia = avaliarHarmonia(t).fator;
  __marcaMicro('micro:harmonia', __t0);
  __t0 = performance.now();

  // ── 3) Sliders coerentes vs incoerentes (0 nos neutros 50 — IA não é afetada). ──
  let atk = 1;
  let def = 1;
  let mid = 1;

  const ritmoZaga = mediaAttr(xi, (a) => a.ritmo, (j) => j.posicao === 'ZAG');
  const ritmoFrente = mediaAttr(xi, (a) => a.ritmo, (j) => j.posicao === 'ATA' || j.posicao === 'LAT');
  const passeXI = mediaAttr(xi, (a) => a.passe);
  const resistenciaXI = mediaAttr(xi, (a) => a.resistencia);
  const criativosXI = mediaAttr(xi, (a) => (a.drible + a.visao) / 2);
  const cabeceioXI = mediaAttr(xi, (a) => a.cabeceio);

  const dv = (k: keyof typeof sliders) => (sliders[k] - 50) / 50; // −1..1 (0 = neutro)

  // Linha alta: ganha meio, mas expõe a defesa se a zaga é lenta (o rival explora).
  const linha = dv('linhaDefensiva');
  if (linha !== 0) {
    mid *= 1 + 0.04 * linha;
    const zagaLenta = clamp((70 - ritmoZaga) / 25, 0, 1);
    def *= 1 - Math.max(0, linha) * 0.09 * zagaLenta + Math.min(0, linha) * -0.02;
  }
  // Transição rápida: só rende com velocistas na frente.
  const trans = dv('transicao');
  if (trans > 0) atk *= 1 + 0.06 * trans * clamp((ritmoFrente - 58) / 25, -0.5, 1);
  // Posse/cadência: rende com bons passadores; sem eles, entrega o jogo.
  const posse = dv('tempoPosse');
  if (posse !== 0) mid *= 1 + 0.05 * posse * clamp((passeXI - 60) / 22, -1, 1);
  // Criatividade: improviso com craques; caos com jogadores limitados.
  const cria = dv('criatividade');
  if (cria > 0) atk *= 1 + 0.05 * cria * clamp((criativosXI - 62) / 22, -1, 1);
  // Pressão pós-perda: recupera bolas (meio) se o elenco tem fôlego.
  const pressao = dv('pressaoPosPerda');
  if (pressao > 0) mid *= 1 + 0.05 * pressao * clamp((resistenciaXI - 58) / 22, -1, 1);
  // Largura: sinergia com jogo pelas pontas; compacto favorece domínio central.
  const larg = dv('largura');
  if (larg > 0 && estrategia === 'pontas') atk *= 1 + 0.04 * larg;
  if (larg < 0 && estrategia === 'dominio-meio') mid *= 1 - 0.04 * larg;
  // Agressividade: um pouco mais de solidez (o custo são os cartões, aplicado na disciplina).
  const agress = dv('agressividade');
  if (agress > 0) def *= 1 + 0.03 * agress;
  // Bola parada como arma: vale ataque com cabeceadores de verdade.
  if (estrategia === 'bola-parada') atk *= 1 + 0.06 * clamp((cabeceioXI - 58) / 22, -0.6, 1);
  __marcaMicro('micro:sliders', __t0);

  // ── 4) EFEITO HERÓI ──
  // Macro (automático, IA inclusive): um jogador MUITO acima do resto puxa o time.
  let heroiForca = 1;
  if (xi.length >= 8) {
    const melhor = [...xi].sort((a, b) => b.habilidade - a.habilidade)[0];
    const mediaResto = (xi.reduce((s, j) => s + j.habilidade, 0) - melhor.habilidade) / (xi.length - 1);
    const gap = melhor.habilidade - mediaResto;
    const efeitoMacro = clamp((gap - 4) / 16, 0, 1); // gap 4 → 0 · gap 20 → 1
    if (efeitoMacro > 0) {
      let intensidadeHeroi = 0.22 * efeitoMacro * boostEstrelato(melhor.estrelato);

      // Micro (só quem configurou): "Jogar pelo Craque" + slider de dependência amplificam.
      const heroiSlotId = obterHeroiSlotIdEfetivo(t, FORMACAO_SLOTS[t.formacao] ?? FORMACAO_SLOTS['4-4-2']);
      const heroiConfig = heroiSlotId ? campo.get(heroiSlotId) : null;
      if (heroiConfig && heroiConfig.id === melhor.id && estrategia === 'jogar-pelo-craque') {
        const dependencia = sliders.dependenciaCraque / 100;
        intensidadeHeroi *= 1 + 1.1 * dependencia;
        // Herói cansado: o plano desmorona junto com ele.
        if ((melhor.energia ?? 100) < 50) intensidadeHeroi *= 0.4;
        // Marcação agressiva do rival em cima do craque anula parte do efeito.
        if (slidersAdv.agressividade > 70) intensidadeHeroi *= 0.55;
      }

      const setor = setorDoHeroi(melhor);
      if (setor === 'atk') atk *= 1 + intensidadeHeroi;
      else if (setor === 'mid') mid *= 1 + intensidadeHeroi;
      else def *= 1 + intensidadeHeroi;
      // Um craque de referência também eleva o patamar coletivo (o time joga "para cima").
      heroiForca = 1 + intensidadeHeroi * 0.4;
    }
  }

  return {
    forca: clamp(fatorSintonia * contra * harmonia * heroiForca, 0.8, 1.36),
    atk: clamp(atk, 0.85, 1.25),
    def: clamp(def, 0.85, 1.2),
    mid: clamp(mid, 0.88, 1.18),
  };
}

/**
 * Multiplicador de CONSUMO de energia da tática micro (além da intensidade): pressão
 * pós-perda alta e estratégias de sufoco gastam mais gás.
 */
export function fatorEnergiaMicro(tatica: TaticaTime | undefined): number {
  const t = tatica ?? TATICA_PADRAO;
  const sliders = slidersEfetivos(t);
  const estrategia = estrategiaEfetiva(t);
  let f = 1 + Math.max(0, (sliders.pressaoPosPerda - 50) / 250); // até +20%
  if (estrategia === 'gegenpress' || estrategia === 'pressao-saida') f *= 1.15;
  if (estrategia === 'retranca-armada' || estrategia === 'posse-paciente') f *= 0.92;
  return f;
}
