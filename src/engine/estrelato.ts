import type { Time, Jogador, Estrelato } from '../types/domain';
import { valorJogador, salarioJogador } from '../lib/valores';

/**
 * ESTRELATO AUTO-BALANCEADO. Alvos mundiais: ~5 Ídolos e ~50 Estrelas ATIVOS (elencos +
 * bases). A geração é dinâmica: cada ponto de geração (jovens da base, regens) consulta o
 * DÉFICIT atual vs o alvo e sorteia com chance proporcional — déficit zero → chance ~zero.
 * Assim a média se mantém em qualquer tamanho de banco e ao longo das décadas.
 */

export const ALVO_ESTRELAS = 50;
export const ALVO_IDOLOS = 5;

const rand = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;

/** Contagem viva (atualizada nos ticks mensais/viradas). Default: sem déficit (não gera). */
let contagem = { estrelas: ALVO_ESTRELAS, idolos: ALVO_IDOLOS };

/** Conta estrelas/ídolos ativos (elenco + base) e atualiza o contexto de geração. */
export function atualizarContagemEstrelato(times: Time[]): { estrelas: number; idolos: number } {
  let estrelas = 0;
  let idolos = 0;
  for (const t of times) {
    for (const j of t.jogadores) {
      if (j.estrelato === 'estrela') estrelas++;
      else if (j.estrelato === 'idolo') idolos++;
    }
    for (const j of t.base ?? []) {
      if (j.estrelato === 'estrela') estrelas++;
      else if (j.estrelato === 'idolo') idolos++;
    }
  }
  contagem = { estrelas, idolos };
  return contagem;
}

/**
 * VAGAS abertas de estrelato no mundo (o déficit contra os alvos ~50/5). É a fila que a
 * CONSAGRAÇÃO consome: quem ganha título entra nela, e sem vaga ninguém é coroado.
 */
export function deficitEstrelato(): { estrelas: number; idolos: number } {
  return {
    estrelas: Math.max(0, ALVO_ESTRELAS - contagem.estrelas),
    idolos: Math.max(0, ALVO_IDOLOS - contagem.idolos),
  };
}

/**
 * ⛔ APOSENTADA (Fase 10): estrelas e ídolos NÃO nascem mais de dado aleatório na base/regen.
 * O estrelato agora só surge de TÍTULO (engine/consagracao.ts) — assim o overall vira um
 * currículo e a coroação acontece diante do mundo, não num moleque anônimo de uma base.
 * Mantida devolvendo `undefined` para não quebrar chamadores antigos.
 */
export function sortearEstrelatoGeracao(): Estrelato | undefined {
  return undefined;
}

/**
 * Aplica o estrelato a um jogador: potencial elevado à banda do status (estrela 88–95,
 * ídolo 94–99) e reprecificação de valor. Salário NÃO muda aqui (contratos vigentes são
 * respeitados — a exigência vem na renegociação). Muta o jogador.
 */
export function aplicarEstrelato(j: Jogador, estrelato: Estrelato): void {
  j.estrelato = estrelato;
  // BANDA DE COROAÇÃO (estrela 88–95 · ídolo 94–99): virar ídolo NÃO dá potencial 150 de
  // presente — `tetoPotencial` do ídolo é aberto (200) só para os boosts de Copa do Mundo
  // empurrarem além de 99 ao longo da carreira. A coroação em si entrega a banda normal.
  const bandaMin = estrelato === 'idolo' ? 94 : 88;
  const bandaMax = estrelato === 'idolo' ? 99 : 95;
  j.potencial = Math.max(j.potencial ?? j.habilidade, rand(bandaMin, bandaMax));
  j.valor = valorJogador(j.habilidade, j.idade, j.potencial, estrelato);
}

/**
 * REBALANCEAMENTO RETROATIVO (início de save / migração): marca os melhores jogadores do
 * mundo como Ídolos/Estrelas até os alvos. Critério: habilidade + potencial + juventude.
 * Também reprecifica quem foi marcado.
 */
export function rebalancearEstrelatoInicial(times: Time[]): void {
  const todos: Jogador[] = [];
  for (const t of times) todos.push(...t.jogadores);

  const atuais = atualizarContagemEstrelato(times);
  const nota = (j: Jogador) => j.habilidade + (j.potencial ?? j.habilidade) * 0.5 - Math.max(0, j.idade - 27) * 2;
  const candidatos = todos
    .filter((j) => !j.estrelato && j.idade <= 32)
    .sort((a, b) => nota(b) - nota(a));

  let i = 0;
  for (let n = atuais.idolos; n < ALVO_IDOLOS && i < candidatos.length; n++, i++) {
    aplicarEstrelato(candidatos[i], 'idolo');
    candidatos[i].salario = salarioJusto(candidatos[i]); // contratos do início do save já refletem o status
  }
  for (let n = atuais.estrelas; n < ALVO_ESTRELAS && i < candidatos.length; n++, i++) {
    aplicarEstrelato(candidatos[i], 'estrela');
    candidatos[i].salario = salarioJusto(candidatos[i]);
  }
  atualizarContagemEstrelato(times);
}

/** Salário JUSTO exigido pelo jogador (overall + estrelato) na renegociação/mercado. */
export function salarioJusto(j: Jogador): number {
  return salarioJogador(j.habilidade, j.idade, j.estrelato);
}

/** Fator de contribuição em campo do estrelato (estrela +12% · ídolo +25%). */
export function boostEstrelato(estrelato?: Estrelato): number {
  return estrelato === 'idolo' ? 1.25 : estrelato === 'estrela' ? 1.12 : 1;
}

/** Redutor do DECLÍNIO anual por idade (lendas duram mais no topo). */
export function fatorDeclinioEstrelato(estrelato?: Estrelato): number {
  return estrelato === 'idolo' ? 0.25 : estrelato === 'estrela' ? 0.6 : 1;
}
