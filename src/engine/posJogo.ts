import type { Time } from '../types/domain';

/**
 * Atualiza energia e moral dos jogadores após a partida, aplicando traits:
 *  - **Motorzinho**: gasta cerca de metade da energia;
 *  - **Goleiro**: consome ~30% do desgaste de um jogador de linha (corre muito menos);
 *  - **Líder** (no elenco): reduz pela metade a queda de moral do time ao perder/sofrer gol.
 * Muta `time.jogadores`. Centraliza a lógica usada na simulação rápida e na partida ao vivo.
 *
 * IMPORTANTE: a RECUPERAÇÃO de energia é DIÁRIA (engine/energia.ts) — aqui só existe o
 * consumo de quem jogou. Reservas não ganham energia "por partida do time".
 */
export function aplicarPosJogo(
  time: { jogadores: Time['jogadores'] },
  startersIds: Set<string>,
  golsFeitos: number,
  golsSofridos: number,
  // Multiplicador de CONSUMO de energia (intensidade tática: Intensa gasta mais, Cadenciado menos).
  fatorEnergia: number = 1,
  opts?: {
    /**
     * "Jogar pelo Craque" ativo: os DEZ coadjuvantes correm para municiar e cobrir o que o
     * herói não marca — gastam ~30% a mais de energia. O herói (o melhor do XI, mesmo
     * critério do efeito no motor — engine/micro.ts) é poupado: o time corre POR ele.
     */
    estrategiaCraque?: boolean;
  },
): void {
  const venceu = golsFeitos > golsSofridos;
  const perdeu = golsFeitos < golsSofridos;
  const temLider = time.jogadores.some((j) => j.caracteristica === 'Líder');
  const fatorMoral = temLider ? 0.5 : 1;
  let heroiId: string | null = null;
  if (opts?.estrategiaCraque) {
    let melhor: Time['jogadores'][number] | null = null;
    for (const j of time.jogadores) {
      if (startersIds.has(j.id) && (!melhor || j.habilidade > melhor.habilidade)) melhor = j;
    }
    heroiId = melhor?.id ?? null;
  }

  // Mutação IN-PLACE: os fluxos de partida operam sobre CLONES do banco (runs/partida ao vivo).
  // Recriar os objetos dos jogadores a cada jogo destruía os caches derivados (atributos/
  // sintonia, WeakMap por objeto) e gerava pressão de GC em temporadas longas.
  for (const j of time.jogadores) {
    const ehTitular = startersIds.has(j.id);
    if (ehTitular) {
      j.jogos = (j.jogos ?? 0) + 1;
      j.jogosMes = (j.jogosMes ?? 0) + 1;
      // Desgaste de um jogo inteiro: 20–28 pontos (com recuperação diária de ~4.3–6.3,
      // 1 jogo/semana é sustentável; 2 jogos/semana derrubam o titular p/ ~50–60% no mês).
      let perdaBase = (20 + Math.floor(Math.random() * 9)) * fatorEnergia;
      if (j.posicao === 'GOL') perdaBase *= 0.3;
      if (j.caracteristica === 'Motorzinho') perdaBase *= 0.5;
      // "Jogar pelo Craque": os coadjuvantes pagam a conta do plano em fôlego.
      if (heroiId && j.id !== heroiId) perdaBase *= 1.3;
      const perda = Math.max(2, Math.round(perdaBase));
      j.energia = Math.max(15, (j.energia ?? 100) - perda);
      let moral = j.moral ?? 70;
      if (venceu) moral = Math.min(100, moral + Math.floor(Math.random() * 4) + 6);
      else if (perdeu) moral = Math.max(10, moral - Math.round((Math.floor(Math.random() * 4) + 6) * fatorMoral));
      else moral = Math.max(10, Math.min(100, moral + (Math.random() > 0.5 ? 1 : -1)));
      j.moral = moral;
    } else {
      // Reserva: só a moral acompanha o resultado — a energia se recupera com o passar dos DIAS.
      let moral = j.moral ?? 70;
      if (venceu) moral = Math.min(100, moral + 2);
      else if (perdeu) moral = Math.max(10, moral - Math.round(2 * fatorMoral));
      j.moral = moral;
    }
  }
}
