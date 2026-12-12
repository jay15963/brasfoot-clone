import type { Estrelato, Jogador, Liga, Pais, Time } from '../types/domain';
import { aplicarEstrelato, deficitEstrelato } from './estrelato';
import { valorJogador } from '../lib/valores';

/**
 * 🏆 CONSAGRAÇÃO — a Copa do Mundo forja as lendas do save.
 *
 * É o payoff de todo o sistema de nacionalidade: sem isto, nacionalidade seria só um imposto
 * na montagem do elenco. Com isto, o overall vira um CURRÍCULO — potencial comum trava em 90,
 * então acima de 90 significa "este homem ganhou alguma coisa", e acima de 99, "ganhou Copas".
 *
 * Três regras que sustentam o equilíbrio:
 *
 * 1. ESTRELAS E ÍDOLOS NÃO NASCEM MAIS DE DADO. A geração aleatória (base/regen) foi removida:
 *    o estrelato agora só surge de TÍTULO. A coroação entra na FILA DO DÉFICIT que já existia
 *    (~50 estrelas / ~5 ídolos ativos) — a escassez fica intocada, mas o ídolo passa a ser
 *    coroado diante do mundo em vez de sorteado num moleque anônimo de uma base qualquer.
 *
 * 2. SEM VAGA ABERTA, NINGUÉM É COROADO. Nem toda Copa gera uma lenda — e é justamente isso
 *    que faz a Copa que gera valer alguma coisa. Nos anos sem Copa a fila represa, e o ano de
 *    Copa explode em consagrações: um pulso de 4 anos que sai de graça.
 *
 * 3. O BOOST SEGUE O JOGADOR, NÃO O ELENCO. Ponderado por minutos e gols na campanha (o
 *    terceiro goleiro não leva o mesmo que o artilheiro) e com peso extra para a juventude —
 *    o boost num veterano de 33 em declínio não faz nada; no garoto de 21 é o estalo de
 *    carreira. É o Mbappé em 2018.
 */

// ───────────────────────── Prestígio da competição ─────────────────────────

/**
 * Degraus de prestígio. O peso NÃO é hardcodado por continente: sai da média de
 * `Pais.overall` dos participantes, então num mundo fictício onde a África é a potência o
 * sistema acompanha sozinho.
 */
export type Prestigio = {
  /** Fator do boost de overall/potencial (1 = Copa do Mundo). */
  fator: number;
  /** Pode coroar ÍDOLO? (só Copa, continental de seleção do 1º/2º continente e Champions do 1º). */
  formaIdolo: boolean;
  /** Pode coroar ESTRELA? */
  formaEstrela: boolean;
  /** Chance-base de coroação (modulada pelo déficit). */
  chance: number;
  rotulo: string;
};

const SEM_PRESTIGIO: Prestigio = { fator: 0, formaIdolo: false, formaEstrela: false, chance: 0, rotulo: '' };

/** Média de overall dos PAÍSES envolvidos numa competição (participantes ou seus clubes). */
function forcaMediaDaCompeticao(liga: Liga, times: Time[], paisPorId: Map<string, Pais>): number {
  const participantes = times.filter((t) => liga.timesIds.includes(t.id));
  if (participantes.length === 0) return 0;
  let soma = 0;
  let n = 0;
  for (const t of participantes) {
    const pais = t.paisId ? paisPorId.get(t.paisId) : undefined;
    if (pais?.overall != null) { soma += pais.overall; n++; }
  }
  return n > 0 ? soma / n : 0;
}

/**
 * Posição da competição no ranking CONTINENTAL de força (1 = continente mais forte). Derivada
 * da média de overall dos países de cada continente — hoje isso devolve Europa e América do
 * Sul no topo e Oceania no fundo, sem uma linha de hardcode.
 */
function rankingDoContinente(liga: Liga, paises: Pais[]): number {
  if (!liga.continente) return 99;
  const porContinente = new Map<string, { soma: number; n: number }>();
  for (const p of paises) {
    const acc = porContinente.get(p.continente) ?? { soma: 0, n: 0 };
    acc.soma += p.overall ?? 55;
    acc.n++;
    porContinente.set(p.continente, acc);
  }
  const ordenado = [...porContinente.entries()]
    .map(([cont, a]) => ({ cont, media: a.soma / Math.max(1, a.n) }))
    .sort((a, b) => b.media - a.media);
  const idx = ordenado.findIndex((c) => c.cont === liga.continente);
  return idx < 0 ? 99 : idx + 1;
}

/**
 * A ESCADA da consagração:
 *   Copa do Mundo (seleções, Mundial) ............ ídolo + estrela · frequência máxima
 *   Continental de seleção, 1º e 2º continentes .. ídolo + estrela · menos que a Copa
 *   Continental de seleção, demais ............... só estrela · baixa (o último, mais baixa ainda)
 *   Continental de CLUBES, 1º continente ......... ídolo + estrela · menos que seleções
 *   Continental de CLUBES, 2º continente ......... só estrela · menos ainda
 */
export function prestigioDaCompeticao(liga: Liga, times: Time[], paises: Pais[]): Prestigio {
  const paisPorId = new Map(paises.map((p) => [p.id, p]));
  const forca = forcaMediaDaCompeticao(liga, times, paisPorId);
  // Piso baixo de propósito: continentes fracos (Oceania) DEVEM formar estrelas — só que com a
  // menor frequência de todas (ver `chance` por ranking abaixo). O que impede um torneio
  // irrelevante de forjar ídolo é a ESCADA (só Mundial e top-2 continentes coroam ídolo),
  // não este piso — que existe só contra competições absurdamente fracas.
  if (forca < 32) return SEM_PRESTIGIO;

  if (liga.competicaoSelecoes) {
    if (liga.tamanho === 'Mundial') {
      return { fator: 1, formaIdolo: true, formaEstrela: true, chance: 0.9, rotulo: 'Copa do Mundo' };
    }
    if (liga.tamanho === 'Continental') {
      const rank = rankingDoContinente(liga, paises);
      if (rank <= 2) {
        return { fator: 0.55, formaIdolo: true, formaEstrela: true, chance: 0.5, rotulo: 'continental de seleções' };
      }
      // Continentes menores: só estrela, e o mais fraco de todos com frequência mínima.
      const chance = rank >= 5 ? 0.12 : 0.22;
      return { fator: 0.3, formaIdolo: false, formaEstrela: true, chance, rotulo: 'continental de seleções' };
    }
    if (liga.tamanho === 'Intercontinental') {
      return { fator: 0.4, formaIdolo: false, formaEstrela: true, chance: 0.3, rotulo: 'intercontinental de seleções' };
    }
    return SEM_PRESTIGIO;
  }

  // CLUBES: o molho que amarra a temporada do jogador ao estrelato — sem isto, a consagração
  // seria um evento de 4 em 4 anos que acontece longe de você.
  if (liga.tamanho === 'Continental') {
    const rank = rankingDoContinente(liga, paises);
    if (rank === 1) {
      return { fator: 0.35, formaIdolo: true, formaEstrela: true, chance: 0.35, rotulo: 'continental de clubes' };
    }
    if (rank === 2) {
      return { fator: 0.25, formaIdolo: false, formaEstrela: true, chance: 0.25, rotulo: 'continental de clubes' };
    }
  }
  return SEM_PRESTIGIO;
}

// ───────────────────────── Boost por campanha ─────────────────────────

/** Peso da campanha conforme até onde o time chegou (1º, 2º, semifinal). */
function pesoDaPosicao(posicao: number): number {
  if (posicao === 1) return 1;
  if (posicao === 2) return 0.55;
  if (posicao <= 4) return 0.3;
  return 0;
}

/**
 * Quanto ESTE jogador foi decisivo na campanha (0..1): minutos (jogos) mandam, gols temperam.
 * O terceiro goleiro que passou a Copa no banco não leva o mesmo que o artilheiro.
 */
function protagonismo(j: Jogador, jogosDoTime: number): number {
  const jogos = Math.min(j.jogos ?? 0, Math.max(1, jogosDoTime));
  const participacao = jogos / Math.max(1, jogosDoTime);
  const gols = Math.min(1, (j.gols ?? 0) / 5);
  return Math.max(0, Math.min(1, participacao * 0.75 + gols * 0.25));
}

/** Jovem aproveita muito mais a consagração (é o estalo de carreira). */
function fatorJuventude(idade: number): number {
  if (idade <= 21) return 1.3;
  if (idade <= 25) return 1.1;
  if (idade <= 29) return 0.85;
  if (idade <= 32) return 0.55;
  return 0.3;
}

export type Consagracao = {
  jogador: Jogador;
  ganhoOverall: number;
  ganhoPotencial: number;
  virou?: Estrelato;
};

/**
 * Aplica a consagração ao elenco de um time que fez campanha. Muta os jogadores (overall,
 * potencial, valor) e devolve o que aconteceu, para virar notícia.
 *
 * `deficitDisponivel` vem do controle mundial de estrelato: sem vaga, ninguém é coroado.
 */
export function consagrarElenco(
  time: Time,
  posicao: number,
  prestigio: Prestigio,
  jogosDoTime: number,
  vagas: { estrelas: number; idolos: number },
): { consagracoes: Consagracao[]; usadas: { estrelas: number; idolos: number } } {
  const consagracoes: Consagracao[] = [];
  const usadas = { estrelas: 0, idolos: 0 };
  const peso = pesoDaPosicao(posicao) * prestigio.fator;
  if (peso <= 0) return { consagracoes, usadas };

  // Ordena por protagonismo: quem decidiu tem prioridade na fila da coroação.
  const ordenados = [...time.jogadores].sort(
    (a, b) => protagonismo(b, jogosDoTime) - protagonismo(a, jogosDoTime),
  );

  for (const j of ordenados) {
    const prot = protagonismo(j, jogosDoTime);
    if (prot <= 0.05) continue; // não jogou: não consagra
    const escala = peso * prot * fatorJuventude(j.idade);
    const ganhoOverall = Math.round(escala * 4);   // título de Copa, decisivo e jovem → ~+5
    const ganhoPotencial = Math.round(escala * 5);
    if (ganhoOverall <= 0 && ganhoPotencial <= 0) continue;

    const antesPot = j.potencial ?? j.habilidade;
    // Só ÍDOLO passa de 99 — comum trava em 90 e estrela em 95 (tetoPotencial).
    const tetoDuro = j.estrelato === 'idolo' ? 200 : j.estrelato === 'estrela' ? 95 : 90;
    j.potencial = Math.min(tetoDuro, antesPot + ganhoPotencial);
    j.habilidade = Math.min(j.potencial, j.habilidade + ganhoOverall);

    // 🌟 COROAÇÃO: só campeão, só dentro do DÉFICIT mundial (a escassez é intocada).
    let virou: Estrelato | undefined;
    if (posicao === 1 && !j.estrelato && prot > 0.5) {
      if (prestigio.formaIdolo && vagas.idolos - usadas.idolos > 0 && Math.random() < prestigio.chance * 0.35) {
        aplicarEstrelato(j, 'idolo');
        usadas.idolos++;
        virou = 'idolo';
      } else if (prestigio.formaEstrela && vagas.estrelas - usadas.estrelas > 0 && Math.random() < prestigio.chance) {
        aplicarEstrelato(j, 'estrela');
        usadas.estrelas++;
        virou = 'estrela';
      }
    }

    j.valor = valorJogador(j.habilidade, j.idade, j.potencial, j.estrelato);
    consagracoes.push({ jogador: j, ganhoOverall, ganhoPotencial, virou });
  }
  return { consagracoes, usadas };
}

/**
 * Consagra os finalistas/semifinalistas de uma competição concluída. Chamado quando a
 * competição fecha (engine/scheduler.ts → creditarCompeticoesConcluidas).
 */
export function consagrarCompeticao(
  liga: Liga,
  classFinal: { timeId: string; posicao: number }[],
  timesPorId: Map<string, Time>,
  paises: Pais[],
  todosOsTimes: Time[],
  jogosDoTime: number,
): string[] {
  const prestigio = prestigioDaCompeticao(liga, todosOsTimes, paises);
  if (prestigio.fator <= 0) return [];

  const vagas = deficitEstrelato();
  const noticias: string[] = [];

  // Só os 4 primeiros fazem campanha consagradora (título, vice, semifinalistas).
  for (const linha of classFinal.slice(0, 4)) {
    const time = timesPorId.get(linha.timeId);
    if (!time) continue;
    const { consagracoes, usadas } = consagrarElenco(time, linha.posicao, prestigio, jogosDoTime, vagas);
    vagas.estrelas -= usadas.estrelas;
    vagas.idolos -= usadas.idolos;

    for (const c of consagracoes) {
      if (c.virou === 'idolo') {
        noticias.push(`👑 ${c.jogador.nome} entra para a história: campeão de ${liga.nome}, virou ÍDOLO mundial!`);
      } else if (c.virou === 'estrela') {
        noticias.push(`⭐ ${c.jogador.nome} vira ESTRELA após o título de ${liga.nome}!`);
      }
    }
    // Destaque de campanha (sem coroação) só para o campeão, e só o mais decisivo.
    if (linha.posicao === 1 && consagracoes.length > 0 && !consagracoes.some((c) => c.virou)) {
      const melhor = consagracoes[0];
      if (melhor.ganhoOverall >= 2) {
        noticias.push(`🏅 ${melhor.jogador.nome} se consagrou em ${liga.nome} (+${melhor.ganhoOverall} de overall).`);
      }
    }
  }
  return noticias;
}
