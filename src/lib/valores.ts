import type { Formacao, Posicao, Caracteristica, Estrelato } from '../types/domain';
import { FORMACOES, CARACTERISTICAS, CARACTERISTICA_INFO } from '../types/domain';
import { aplicarFiltroSaturacao } from '../engine/demografia';
import { VIES_CULTURAL, VIES_CULTURAL_CHANCE } from '../data/culturas';

/**
 * ESTRELATO — multiplicadores de mercado. Estrelas e Ídolos são raros e transformadores,
 * então custam MUITO mais para comprar e manter: só clube rico banca no mercado aberto.
 */
export function fatorValorEstrelato(estrelato?: Estrelato): number {
  return estrelato === 'idolo' ? 2.5 : estrelato === 'estrela' ? 1.5 : 1;
}
export function fatorSalarioEstrelato(estrelato?: Estrelato): number {
  return estrelato === 'idolo' ? 2.2 : estrelato === 'estrela' ? 1.4 : 1;
}

/**
 * Teto de potencial por estrelato: comum ≤ 90 · estrela ≤ 95 · ídolo SEM TETO ARTIFICIAL.
 * O limite do ídolo é BIOLÓGICO: um jogador disputa no máximo 3–4 Copas na vida (≈22, 26, 30,
 * 34) e depois se aposenta, então ~150 é a assíntota de uma carreira impossível — não um
 * `Math.min`. Quem passa de 99 ganhou Copas do Mundo, e isso tem que aparecer no número.
 */
export function tetoPotencial(estrelato?: Estrelato): number {
  return estrelato === 'idolo' ? 200 : estrelato === 'estrela' ? 95 : 90;
}

/**
 * Curvas de VALOR e SALÁRIO dos jogadores, em DÓLARES.
 *
 * A curva de valor é exponencial na habilidade — a elite custa caro:
 *   50 → ~$60K | 60 → ~$380K | 70 → ~$2.4M | 75 → ~$6M | 80 → ~$15M
 *   85 → ~$39M | 90 → ~$98M  | 93 → ~$170M | 95 → ~$250M
 * Idade modula (pico 22–27; veteranos despencam) e potencial alto valoriza jovens.
 */

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * 💰 TETOS ECONÔMICOS — obrigatórios desde que o ídolo passou de 99 (Fase 10). A curva de
 * valor é exponencial: overall 99 ≈ US$ 313M, 105 ≈ US$ 795M, 120 ≈ US$ 8,1 BI e 150 ≈
 * US$ 849 BILHÕES. Sem teto, uma lenda quebraria o mercado inteiro.
 *
 * O teto de US$ 500M é atingido em ~102 de overall; daí para cima o valor CONGELA.
 * Consequência aceita conscientemente: um 102 e um 150 custam o mesmo, então o clube mais
 * rico sempre leva a lenda — é o Real Madrid comprando o galáctico.
 */
export const TETO_VALOR = 500_000_000;
/** Salário-teto (~US$ 7M/mês): o valor da curva no MESMO overall em que o valor trava. */
export const TETO_SALARIO = 7_000_000;
/** Trava a base antes dos multiplicadores, para o clamp final não depender de idade/estrelato. */
const TETO_VALOR_BRUTO = TETO_VALOR;

/** Multiplicador de valor pela idade (pico 22–27). */
export function fatorIdade(idade: number): number {
  if (idade <= 17) return 0.75;
  if (idade <= 19) return 0.9;
  if (idade <= 21) return 1.0;
  if (idade <= 27) return 1.05;
  if (idade <= 29) return 0.9;
  if (idade <= 31) return 0.7;
  if (idade <= 33) return 0.45;
  if (idade <= 35) return 0.25;
  return 0.12;
}

/** Valor de mercado (US$) a partir de habilidade, idade, potencial e estrelato. */
export function valorJogador(habilidade: number, idade: number, potencial?: number, estrelato?: Estrelato): number {
  const base = Math.min(TETO_VALOR_BRUTO, 60_000 * Math.exp((habilidade - 50) * 0.155));
  // Jovens com potencial acima da habilidade atual valem mais (promessas).
  const gapPot = Math.max(0, (potencial ?? habilidade) - habilidade);
  const bonusPromessa = idade <= 23 ? 1 + Math.min(1.5, gapPot * 0.06) : 1;
  const v = Math.min(TETO_VALOR, base * fatorIdade(idade) * bonusPromessa * fatorValorEstrelato(estrelato));
  // Arredonda para um número "de mercado".
  if (v >= 10_000_000) return Math.round(v / 500_000) * 500_000;
  if (v >= 1_000_000) return Math.round(v / 100_000) * 100_000;
  if (v >= 100_000) return Math.round(v / 10_000) * 10_000;
  return Math.max(5_000, Math.round(v / 1_000) * 1_000);
}

/**
 * Salário MENSAL (US$) por habilidade/idade:
 *   60 → ~$28K | 70 → ~$97K | 80 → ~$340K | 85 → ~$635K | 90 → ~$1.19M
 */
export function salarioJogador(habilidade: number, idade: number, estrelato?: Estrelato): number {
  const base = 8_000 * Math.exp((habilidade - 50) * 0.115);
  // Teto proporcional ao de valor: os dois disparam no MESMO overall (~102).
  // Veteranos de contrato longo seguram salário alto mesmo caindo de produção.
  const fator = idade >= 33 ? 0.85 : 1;
  const s = Math.min(TETO_SALARIO, base * fator * fatorSalarioEstrelato(estrelato));
  if (s >= 100_000) return Math.round(s / 5_000) * 5_000;
  if (s >= 10_000) return Math.round(s / 1_000) * 1_000;
  return Math.max(800, Math.round(s / 100) * 100);
}

/**
 * Potencial sorteado para um jogador conforme idade (jovem = mais margem de crescimento).
 * O TETO depende do estrelato: jogador comum não passa de 90 — só Estrelas (95) e Ídolos
 * (99) alcançam o topo, garantindo que craques de elite sejam raros e únicos.
 */
export function sortearPotencial(habilidade: number, idade: number, estrelato?: Estrelato): number {
  const rand = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;
  let margem: number;
  if (idade <= 18) margem = rand(6, 24);
  else if (idade <= 21) margem = rand(3, 16);
  else if (idade <= 24) margem = rand(1, 8);
  else if (idade <= 28) margem = rand(0, 3);
  else margem = 0;
  const teto = Math.max(habilidade, tetoPotencial(estrelato));
  const potencialBruto = clamp(Math.round(habilidade + margem), habilidade, teto);
  
  // Se for estrela/ídolo, não passa pelo filtro comum de saturação
  if (estrelato) return potencialBruto;
  
  return aplicarFiltroSaturacao(potencialBruto, habilidade);
}

/** Sorteia a formação preferida de um jogador. */
export function sortearFormacaoPreferida(): Formacao {
  return FORMACOES[Math.floor(Math.random() * FORMACOES.length)];
}

/**
 * Sorteia uma característica VÁLIDA para a posição — todo jogador tem uma (estilo Brasfoot).
 * Com `culturaId`, ~40% dos sorteios saem do pool de VIÉS da cultura (interseção com a
 * posição): o país ganha tendência de estilo sem virar estereótipo.
 */
export function sortearCaracteristicaPosicao(posicao: Posicao, culturaId?: string | null): Caracteristica {
  const daPosicao = CARACTERISTICAS.filter((c) => CARACTERISTICA_INFO[c].posicoes.includes(posicao));
  if (culturaId && Math.random() < VIES_CULTURAL_CHANCE) {
    const vies = (VIES_CULTURAL[culturaId] ?? []).filter((c) => daPosicao.includes(c));
    if (vies.length > 0) return vies[Math.floor(Math.random() * vies.length)];
  }
  return daPosicao[Math.floor(Math.random() * daPosicao.length)];
}
