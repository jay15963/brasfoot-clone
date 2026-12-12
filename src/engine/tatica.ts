import type { Mentalidade, Intensidade, TaticaTime, Time } from '../types/domain';
import { TATICA_PADRAO } from '../types/domain';

/** Ritmo do jogo (multiplica o TOTAL de gols esperados) por mentalidade. */
const RITMO: Record<Mentalidade, number> = {
  retranca: 0.78, defensivo: 0.9, equilibrado: 1.0, ofensivo: 1.12, pressao: 1.25,
};

/** Postura: `atk` multiplica o ataque próprio; `def` multiplica o quanto o time SE EXPÕE (sofre). */
const POSTURA: Record<Mentalidade, { atk: number; def: number }> = {
  retranca: { atk: 0.82, def: 0.8 },
  defensivo: { atk: 0.92, def: 0.9 },
  equilibrado: { atk: 1.0, def: 1.0 },
  ofensivo: { atk: 1.12, def: 1.12 },
  pressao: { atk: 1.25, def: 1.22 },
};

/** Intensidade: `forca` no jogo; `energia` é o multiplicador de CONSUMO de energia pós-jogo. */
const INTENS: Record<Intensidade, { forca: number; energia: number }> = {
  cadenciado: { forca: 0.97, energia: 0.7 },
  padrao: { forca: 1.0, energia: 1.0 },
  intensa: { forca: 1.06, energia: 1.6 },
};

/** Energia restante no 2º tempo conforme a intensidade (Intensa murcha mais). */
const FADIGA_2T: Record<Intensidade, number> = { cadenciado: 0.97, padrao: 0.92, intensa: 0.82 };
export const fatorFadiga2Tempo = (i: Intensidade) => FADIGA_2T[i];

export const ritmoMentalidade = (m: Mentalidade) => RITMO[m];
export const posturaMentalidade = (m: Mentalidade) => POSTURA[m];
export const fatorIntensidadeForca = (i: Intensidade) => INTENS[i].forca;
export const fatorIntensidadeEnergia = (i: Intensidade) => INTENS[i].energia;

/** Tática efetiva de um time (a configurada ou o padrão equilibrado — usado pela IA). */
export function taticaEfetiva(t: Time): TaticaTime {
  return t.tatica ?? TATICA_PADRAO;
}

/** Combinação do ritmo dos dois times (média) — define o quão aberto/fechado é o jogo. */
export function ritmoCombinado(a: TaticaTime, b: TaticaTime): number {
  return (RITMO[a.mentalidade] + RITMO[b.mentalidade]) / 2;
}

/** Número de zagueiros centrais da formação (3 numa linha de 3/5, senão 2). */
export function zagueirosDaFormacao(f: TaticaTime['formacao']): number {
  return f === '3-5-2' || f === '5-3-2' || f === '3-4-3' || f === '5-4-1' ? 3 : 2;
}
