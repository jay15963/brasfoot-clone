import type { Time, Liga, Partida, TransferenciaLog, Jogador } from '../types/domain';
import { calcularTabela } from './simular';
import {
  folhaSalarial, instalacoesDe, custoUpgrade, lancar, EXPANSOES_ESTADIO, CAPACIDADE_MAX_ESTADIO,
  forcaElenco,
} from './economia';
import { salarioJogador } from '../lib/valores';
import { ENTROSAMENTO_CONTRATADO } from './quimica';
import { salarioJusto } from './estrelato';
import { addDias } from './datas';
import { formatMoney } from '../lib/format';
import { reputacaoDe } from './reputacaoClube';

/**
 * Verifica se um jogador ACEITARIA jogar por um clube, com base na reputação.
 * Jogadores de elite (hab ≥ 82 ou estrelas/ídolos) recusam clubes sem prestígio.
 * Retorna true se o jogador aceita.
 */
function jogadorAceitaClube(j: Jogador, comprador: Time): boolean {
  const repClube = reputacaoDe(comprador);
  // Estrelas/Ídolos exigem reputação mínima alta (75+)
  if (j.estrelato === 'idolo' && repClube < 80) return false;
  if (j.estrelato === 'estrela' && repClube < 72) return false;
  // Jogadores de elite (hab ≥ 82) têm uma exigência proporcional à habilidade
  if (j.habilidade >= 82) {
    const repMinima = Math.min(85, 50 + (j.habilidade - 70) * 1.5);
    return repClube >= repMinima;
  }
  return true;
}

/**
 * IA "VIVA" dos clubes: além de sanear dívidas (economia.ts), os clubes controlados pela IA
 *  • LISTAM jogadores excedentes no mercado (ficam visíveis e compráveis por semanas/meses);
 *  • COMPRAM gradualmente os listados de outros clubes (as listagens duram — o usuário tem tempo);
 *  • têm AMBIÇÃO: clube rico contrata reforços que elevam o nível do elenco (dinheiro vira time);
 *  • INVESTEM em CT, categorias de base e estádio quando o caixa sobra;
 *  • sofrem o BALANÇO DE TEMPORADA: elenco caro que fracassa perde uma fatia do caixa e pode
 *    perder um craque — é isso que gira a elite ao longo das décadas.
 */

const chance = (p: number) => Math.random() < p;

/** Média de habilidade dos 11 melhores (para decidir se um reforço melhora o time). */
function mediaTitular(t: Time): number {
  return forcaElenco(t);
}

function logTransfer(
  temporada: number, data: string, j: Jogador, de: Time, para: Time | null, valor: number,
): TransferenciaLog {
  return {
    id: `tr-${Math.random().toString(36).substring(2, 9)}`,
    temporada,
    data,
    jogadorId: j.id,
    jogadorNome: j.nome,
    posicao: j.posicao,
    deTimeId: de.id,
    deTimeNome: de.nome,
    paraTimeId: para?.id ?? 'exterior',
    paraTimeNome: para?.nome ?? 'Clube do Exterior',
    valor,
    tipo: 'definitiva',
  };
}

/** Move o jogador entre clubes com pagamento e lançamentos financeiros. */
function executarCompra(j: Jogador, vendedor: Time, comprador: Time, valor: number, temporada: number): void {
  vendedor.jogadores = vendedor.jogadores.filter((x) => x.id !== j.id);
  vendedor.saldo += valor;
  lancar(vendedor, 'transferenciasEntrada', valor);
  comprador.saldo -= valor;
  lancar(comprador, 'transferenciasSaida', valor);
  comprador.jogadores.push({
    ...j,
    escalado: 'cortado',
    aVenda: false,
    // Ao trocar de clube o jogador exige o salário JUSTO (inclui multiplicador de estrelato)
    // — o contrato barato de promoção da base não acompanha a transferência.
    salario: Math.max(j.salario, salarioJogador(j.habilidade, j.idade, j.estrelato)),
    contratoAte: temporada + 2 + Math.floor(Math.random() * 3),
    contratoBase: false,
    entrosamento: ENTROSAMENTO_CONTRATADO,
  });
}

/**
 * GESTÃO MENSAL DE MERCADO DA IA. Muta os times. O clube do usuário nunca é alterado
 * (nem vende, nem tem jogador comprado sem consentimento — propostas cuidam disso).
 */
export function gerirMercadoIAMensal(
  times: Time[],
  temporada: number,
  data: string,
  excluirTimeId?: string | null,
): { logs: TransferenciaLog[]; noticias: string[] } {
  const logs: TransferenciaLog[] = [];
  const noticias: string[] = [];
  const clubesIA = times.filter((t) => t.id !== excluirTimeId);

  // ── ÍNDICES DO MÊS (bancos grandes): sem eles, as seções de ambição/herói reconstruíam a
  // lista de TODOS os jogadores para CADA clube rico e a média titular era recalculada
  // (sort do elenco) milhares de vezes — O(clubes × jogadores) por mês.
  //  • pool global ordenado por habilidade (1×; os scans quebram cedo pelo corte de habilidade);
  //  • cache da média titular por clube, invalidado quando o elenco muda numa compra;
  //  • `vendidos`: quem foi comprado nesta passada sai do mercado até o próximo mês.
  const mediaCache = new Map<string, number>();
  const mediaDe = (t: Time): number => {
    let m = mediaCache.get(t.id);
    if (m === undefined) { m = mediaTitular(t); mediaCache.set(t.id, m); }
    return m;
  };
  const vendidos = new Set<string>();
  const registrarVenda = (j: Jogador, vendedor: Time, comprador: Time) => {
    vendidos.add(j.id);
    mediaCache.delete(vendedor.id);
    mediaCache.delete(comprador.id);
  };
  const pool = clubesIA
    .flatMap((v) => v.jogadores.map((j) => ({ j, vendedor: v })))
    .sort((a, b) => b.j.habilidade - a.j.habilidade);

  // ── 0.5) ESTRELATO COM CONTRATO NO FIM: na renegociação o craque exige o salário JUSTO
  //       (multiplicado pelo estrelato). Clube que NÃO banca lista o jogador ANTES de o
  //       contrato acabar — vende caro em vez de perdê-lo de graça como agente livre.
  for (const t of clubesIA) {
    for (const j of t.jogadores) {
      if (!j.estrelato || j.aVenda) continue;
      if (j.contratoAte > temporada) continue; // contrato ainda não está no último ano
      const justo = salarioJusto(j);
      const banca = t.saldo > justo * 24; // ~2 anos de salário em caixa
      if (!banca) {
        j.aVenda = true;
        noticias.push(`💼 ${t.nome} coloca ${j.nome} (${j.habilidade}) no mercado: não consegue pagar o salário exigido na renovação.`);
      }
    }
  }

  // ── 1) LISTAR EXCEDENTES: reservas fora do top-18 entram na lista de transferência e FICAM
  //       listados (compras são graduais — o usuário tem semanas para ver e cobrir a oferta).
  for (const t of clubesIA) {
    const listados = t.jogadores.filter((j) => j.aVenda).length;
    if (t.jogadores.length <= 20 || listados >= 4) continue;
    if (!chance(0.5)) continue; // nem todo clube mexe no mercado todo mês
    const ordenados = [...t.jogadores].sort((a, b) => b.habilidade - a.habilidade);
    const excedentes = ordenados.slice(18).filter((j) => !j.aVenda && (j.valor ?? 0) >= 50_000);
    excedentes
      .sort((a, b) => (b.valor ?? 0) - (a.valor ?? 0))
      .slice(0, 2)
      .forEach((j) => { j.aVenda = true; });
  }

  // ── 2) COMPRAR LISTADOS (gradual): cada listado tem ~20%/mês de chance de ser comprado
  //       por um clube da IA que melhora com ele e tem caixa. Listagens duram meses.
  const listadosGlobais = clubesIA.flatMap((t) =>
    t.jogadores.filter((j) => j.aVenda).map((j) => ({ j, vendedor: t })),
  );
  for (const { j, vendedor } of listadosGlobais) {
    if (!chance(0.2)) continue;
    if (vendedor.jogadores.length <= 16) continue;
    const valor = Math.max(30_000, Math.round((j.valor ?? 0) / 10_000) * 10_000);
    const compradores = clubesIA.filter(
      (c) =>
        c.id !== vendedor.id &&
        c.saldo > valor * 1.6 &&
        c.jogadores.length < 28 &&
        j.habilidade >= mediaDe(c) - 4, // só compra quem agrega
    );
    if (compradores.length === 0) continue;
    const comprador = compradores[Math.floor(Math.random() * compradores.length)];
    executarCompra(j, vendedor, comprador, valor, temporada);
    registrarVenda(j, vendedor, comprador);
    logs.push(logTransfer(temporada, data, j, vendedor, comprador, valor));
  }

  // ── 2.5) PROFUNDIDADE DE ELENCO: para ROTACIONAR (Time A/B/misto) a IA precisa de elenco.
  //       Clube raso (menos de 22 jogadores ou sem 2 goleiros) compra peças de reposição
  //       baratas no mercado — não estrelas, soldados para aguentar o calendário.
  for (const comprador of clubesIA) {
    const raso = comprador.jogadores.length < 22 ||
      comprador.jogadores.filter((j) => j.posicao === 'GOL').length < 2;
    if (!raso || comprador.saldo < 300_000 || !chance(0.5)) continue;

    const precisaGK = comprador.jogadores.filter((j) => j.posicao === 'GOL').length < 2;
    const media = mediaDe(comprador);
    const alvos = listadosGlobais
      .filter(({ j, vendedor }) =>
        vendedor.id !== comprador.id &&
        vendedor.jogadores.length > 18 &&
        !vendidos.has(j.id) && // ainda não foi vendido nesta passada
        j.aVenda &&
        (!precisaGK || j.posicao === 'GOL') &&
        j.habilidade >= media - 14 && j.habilidade <= media + 2)
      .map((a) => ({ ...a, preco: Math.max(30_000, Math.round((a.j.valor ?? 0) / 10_000) * 10_000) }))
      .filter((a) => a.preco <= comprador.saldo * 0.12)
      .sort((a, b) => b.j.habilidade / Math.max(1, b.preco) - a.j.habilidade / Math.max(1, a.preco));
    const alvo = alvos[0];
    if (!alvo || !alvo.j.aVenda) continue;
    executarCompra(alvo.j, alvo.vendedor, comprador, alvo.preco, temporada);
    registrarVenda(alvo.j, alvo.vendedor, comprador);
    logs.push(logTransfer(temporada, data, alvo.j, alvo.vendedor, comprador, alvo.preco));
  }

  // ── 3) AMBIÇÃO: clube com caixa sobrando CONTRATA REFORÇO que eleva o nível do time
  //       (paga ágio se o alvo não estiver listado). Dinheiro parado vira elenco.
  for (const comprador of clubesIA) {
    const folha = Math.max(1, folhaSalarial(comprador));
    const rico = comprador.saldo > 20_000_000 && comprador.saldo > folha * 8;
    if (!rico || comprador.jogadores.length >= 27 || !chance(0.45)) continue;

    const minhaMedia = mediaDe(comprador);
    const tetoGasto = comprador.saldo * 0.45;
    // Alvos: jogadores de outros clubes da IA que elevam o XI (quanto melhor, mais caro).
    // Varre o pool GLOBAL (ordenado por habilidade desc) e pega o 1º que passa nos filtros —
    // equivale ao "melhor habilidade entre os filtrados" sem reconstruir a lista por clube.
    let alvo: { j: Jogador; vendedor: Time; preco: number } | null = null;
    for (const cand of pool) {
      const { j, vendedor } = cand;
      if (j.habilidade < minhaMedia + 1) break; // pool ordenado — ninguém abaixo serve
      if (vendidos.has(j.id) || vendedor.id === comprador.id) continue;
      if (vendedor.jogadores.length <= 16 || j.idade > 31) continue;
      // 🏛️ Gatekeeping de reputação: jogador de elite recusa clube sem prestígio.
      if (!jogadorAceitaClube(j, comprador)) continue;
      const preco = Math.round(((j.valor ?? 0) * (j.aVenda ? 1.0 : 1.35)) / 10_000) * 10_000;
      if (preco <= 0 || preco > tetoGasto) continue;
      // vendedor só topa vender não-listado se o comprador for mais rico (poder de mercado)
      if (!j.aVenda && comprador.saldo <= vendedor.saldo * 1.15) continue;
      alvo = { j, vendedor, preco };
      break;
    }
    if (!alvo) continue;
    executarCompra(alvo.j, alvo.vendedor, comprador, alvo.preco, temporada);
    registrarVenda(alvo.j, alvo.vendedor, comprador);
    logs.push(logTransfer(temporada, data, alvo.j, alvo.vendedor, comprador, alvo.preco));
    if (alvo.preco >= 15_000_000) {
      noticias.push(
        `💥 REFORÇO DE PESO: ${comprador.nome} contrata ${alvo.j.nome} (${alvo.j.posicao}, ${alvo.j.habilidade}) junto ao ${alvo.vendedor.nome} por ${formatMoney(alvo.preco)}!`,
      );
    }
  }

  // ── 3.5) CONTRATAÇÃO-HERÓI: clube com caixa forte e SEM um craque de referência busca um
  //       jogador bem acima do nível do elenco (≥ +8 sobre a média do XI) — o motor recompensa
  //       o "jogador herói" mesmo no macro, então é um investimento racional. É o movimento
  //       clássico do clube pequeno que faturou premiação: transformar dinheiro num camisa 10.
  for (const comprador of clubesIA) {
    const folha = Math.max(1, folhaSalarial(comprador));
    const podeInvestir = comprador.saldo > 12_000_000 && comprador.saldo > folha * 6;
    if (!podeInvestir || comprador.jogadores.length < 15 || !chance(0.12)) continue;

    const minhaMedia = mediaDe(comprador);
    const melhorAtual = Math.max(0, ...comprador.jogadores.map((j) => j.habilidade));
    if (melhorAtual >= minhaMedia + 6) continue; // já tem um destaque — não precisa de herói

    const tetoGasto = comprador.saldo * 0.6;
    // Preferência: ídolos > estrelas > demais; dentro do tier, maior habilidade. Como o peso
    // do estrelato (200/100) domina qualquer diferença de habilidade (≤ 99), varrer o pool
    // ordenado por TIER equivale ao sort original (peso + habilidade) — sem lista por clube.
    let alvo: { j: Jogador; vendedor: Time; preco: number } | null = null;
    for (const tier of ['idolo', 'estrela', undefined] as const) {
      for (const cand of pool) {
        const { j, vendedor } = cand;
        if (j.habilidade < minhaMedia + 8) break; // pool ordenado — fim do tier útil
        if ((j.estrelato ?? undefined) !== tier) continue;
        if (vendidos.has(j.id) || vendedor.id === comprador.id) continue;
        if (vendedor.jogadores.length <= 16 || j.idade > 30) continue;
        // 🏛️ Gatekeeping de reputação: herói de elite recusa clube sem prestígio.
        if (!jogadorAceitaClube(j, comprador)) continue;
        const preco = Math.round(((j.valor ?? 0) * (j.aVenda ? 1.1 : 1.5)) / 10_000) * 10_000;
        if (preco <= 0 || preco > tetoGasto) continue;
        // vendedor segura o próprio herói: só vende se o comprador tiver poder de mercado
        if (!(j.aVenda || j.habilidade < mediaDe(vendedor) + 6 || comprador.saldo > vendedor.saldo * 1.3)) continue;
        alvo = { j, vendedor, preco };
        break;
      }
      if (alvo) break;
    }
    if (!alvo) continue;
    executarCompra(alvo.j, alvo.vendedor, comprador, alvo.preco, temporada);
    registrarVenda(alvo.j, alvo.vendedor, comprador);
    logs.push(logTransfer(temporada, data, alvo.j, alvo.vendedor, comprador, alvo.preco));
    noticias.push(
      `🌟 CONTRATAÇÃO-REFERÊNCIA: ${comprador.nome} monta o time em torno de ${alvo.j.nome} (${alvo.j.posicao}, ${alvo.j.habilidade}) — ${formatMoney(alvo.preco)} pagos ao ${alvo.vendedor.nome}.`,
    );
  }

  // ── 4) INVESTIMENTO EM ESTRUTURA: em PARALELO com as contratações — sobra de caixa vira
  //       CT/base melhores e estádio maior, com agressividade proporcional à folga.
  for (const t of clubesIA) {
    const inst = instalacoesDe(t);
    const emObra = (tipo: string) => (t.obras ?? []).some((o) => o.tipo === tipo);

    for (const tipo of ['categoriasBase', 'centroTreinamento'] as const) {
      const nivel = inst[tipo];
      if (nivel >= 5 || emObra(tipo)) continue;
      const { custo, dias } = custoUpgrade(nivel + 1);
      if (t.saldo < custo * 2.5) continue;
      // Quanto maior a folga de caixa, maior a chance de tocar a obra já.
      const folga = Math.min(3, t.saldo / (custo * 4));
      if (chance(0.18 + 0.1 * folga)) {
        t.saldo -= custo;
        t.obras = [...(t.obras ?? []), { tipo, nivelDestino: nivel + 1, concluiEm: addDias(data, dias) }];
      }
    }

    if (!emObra('estadio') && (t.capacidade ?? 20000) < 70_000 && t.saldo > 55_000_000 && chance(0.14)) {
      const op = EXPANSOES_ESTADIO[1]; // +10.000 lugares
      const novaCapacidade = Math.min(CAPACIDADE_MAX_ESTADIO, (t.capacidade ?? 20000) + op.assentos);
      t.saldo -= op.custo;
      t.obras = [...(t.obras ?? []), { tipo: 'estadio', nivelDestino: novaCapacidade, concluiEm: addDias(data, op.dias) }];
    }
  }

  return { logs, noticias };
}

/**
 * IA contrata AGENTES LIVRES (sem taxa de transferência, salário justo). Muta `times` e
 * retorna a lista de agentes que CONTINUAM livres + notícias das contratações.
 */
export function contratarAgentesLivresIA(
  times: Time[],
  agentesLivres: Jogador[],
  temporada: number,
  excluirTimeId?: string | null,
): { restantes: Jogador[]; noticias: string[] } {
  const noticias: string[] = [];
  const restantes: Jogador[] = [];
  const clubesIA = times.filter((t) => t.id !== excluirTimeId);

  for (const j of agentesLivres) {
    const justo = salarioJusto(j);
    const interessados = clubesIA.filter(
      (t) =>
        t.jogadores.length < 28 &&
        t.saldo > justo * 24 &&
        j.habilidade >= mediaTitular(t) - 3 &&
        // 🏛️ Gatekeeping: agentes livres de elite também recusam clubes sem prestígio.
        jogadorAceitaClube(j, t),
    );
    if (interessados.length === 0 || !chance(0.35)) {
      restantes.push(j);
      continue;
    }
    // Quem paga mais leva (maior caixa = mais competitivo por agentes livres).
    const destino = interessados.sort((a, b) => b.saldo - a.saldo)[0];
    destino.jogadores.push({
      ...j,
      escalado: 'cortado',
      aVenda: false,
      salario: justo,
      contratoAte: temporada + 2 + Math.floor(Math.random() * 2),
      contratoBase: false,
      entrosamento: ENTROSAMENTO_CONTRATADO,
    });
    noticias.push(`🖊️ ${destino.nome} contrata o agente livre ${j.nome} (${j.posicao}, ${j.habilidade})${j.estrelato ? ' — um golpe de mercado!' : '.'}`);
  }
  return { restantes, noticias };
}

// ───────────────────────── Técnico milagroso ─────────────────────────

/**
 * Sorteia os TÉCNICOS MILAGROSOS da temporada: pequena chance de um clube da IA jogar o ano
 * com um treinador que usa microgerenciamento competente (efeito aplicado no motor). Chance
 * INVERSA ao overall — zebras históricas nascem em clubes pequenos:
 * overall ≤ 60 → ~9% · 70 → ~5.7% · 80 → ~3.5% · 85+ → ~1%.
 * Muta `t.tecnicoMilagroso`. Retorna notícias dos agraciados.
 */
export function sortearTecnicosMilagrosos(times: Time[], excluirTimeId?: string | null): string[] {
  const noticias: string[] = [];
  for (const t of times) {
    if (t.id === excluirTimeId) { t.tecnicoMilagroso = false; continue; }
    const p = Math.max(0.01, Math.min(0.09, 0.09 - Math.max(0, (t.overall ?? 60) - 55) * 0.0022));
    t.tecnicoMilagroso = chance(p);
    if (t.tecnicoMilagroso) {
      noticias.push(`🧙 TEMPORADA MÁGICA? ${t.nome} anuncia um técnico visionário — a imprensa promete um time muito acima do padrão da casa.`);
    }
  }
  return noticias;
}

/**
 * BALANÇO DE FIM DE TEMPORADA (rotação da elite): em cada liga, a EXPECTATIVA de cada clube
 * é o seu ranking de folha salarial (quem paga a 2ª maior folha deve brigar lá em cima).
 * Terminar MUITO abaixo da expectativa (⅓ da tabela ou mais) gera crise institucional:
 * o clube perde 10–25% do caixa e o craque pode forçar a saída para um rival bem-sucedido.
 * Times ricos mal geridos murcham; bem geridos emergem — a elite gira entre as décadas.
 * O clube do usuário está isento (as consequências dele já vêm de premiação/receita).
 */
export function aplicarBalancoTemporada(
  times: Time[],
  ligas: Liga[],
  partidas: Partida[],
  temporada: number,
  excluirTimeId?: string | null,
): { logs: TransferenciaLog[]; noticias: string[] } {
  const logs: TransferenciaLog[] = [];
  const noticias: string[] = [];
  const porId = new Map(times.map((t) => [t.id, t]));

  for (const liga of ligas) {
    if ((liga.tipoCompeticao ?? 'liga') !== 'liga') continue;
    if (liga.timesIds.length < 6) continue;
    const partidasLiga = partidas.filter((p) => p.ligaId === liga.id && p.jogada);
    if (partidasLiga.length === 0) continue;

    const tabela = calcularTabela(liga.timesIds, partidasLiga);
    const n = tabela.length;
    const tolerancia = Math.max(3, Math.round(n / 3)); // decepção = terminar ⅓ da tabela abaixo do esperado

    // Expectativa = ranking de folha salarial na liga (quem gasta mais tem mais obrigação).
    const folhas = liga.timesIds
      .map((id) => ({ id, folha: porId.has(id) ? folhaSalarial(porId.get(id)!) : 0 }))
      .sort((a, b) => b.folha - a.folha);
    const rankFolha = new Map(folhas.map((x, i) => [x.id, i + 1]));

    tabela.forEach((linha, idx) => {
      const pos = idx + 1;
      const t = porId.get(linha.timeId);
      if (!t || t.id === excluirTimeId) return;
      const expectativa = rankFolha.get(t.id) ?? n;
      // Só folhas do top ⅓ têm "obrigação" — e a crise exige fracasso claro.
      if (expectativa > Math.max(3, Math.ceil(n / 3))) return;
      const decepcao = pos - expectativa;
      if (decepcao < tolerancia) return;

      // 💸 Crise institucional: fatia do caixa evapora (demissões, multas, renegociações).
      // Amortecida pela reputação: clubes tradicionais sofrem menos por uma temporada ruim.
      const repFator = Math.max(0.3, 1 - (reputacaoDe(t) - 60) / 80); // rep 80→ 0.75×, rep 95→ 0.56×
      const pct = Math.min(0.15, (0.05 + 0.015 * (decepcao - tolerancia + 1)) * repFator);
      const perda = Math.max(0, Math.round((t.saldo * pct) / 10_000) * 10_000);
      if (perda > 0) {
        t.saldo -= perda;
        noticias.push(
          `💸 CRISE no ${t.nome}: com a ${expectativa}ª maior folha da ${liga.nome}, terminou apenas em ${pos}º — a má temporada custou ${formatMoney(perda)} em demissões, multas e renegociações.`,
        );
      }

      // ⭐ Debandada: o craque pode forçar saída, mas SÓ para um clube de REPUTAÇÃO MAIOR.
      // Chance reduzida (20% em vez de 35%) e restrita a rebaixamentos ou crises graves.
      if (chance(0.20) && t.jogadores.length > 16 && decepcao >= tolerancia + 3) {
        const craque = [...t.jogadores].sort((a, b) => b.habilidade - a.habilidade)[0];
        const repCriseClube = reputacaoDe(t);
        const destinos = tabela
          .slice(0, 4)
          .map((l) => porId.get(l.timeId))
          .filter((d): d is Time => !!d && d.id !== t.id && d.id !== excluirTimeId && d.saldo > (craque.valor ?? 0)
            // Craque só vai para clube de reputação MAIOR (não pula para qualquer time)
            && reputacaoDe(d) > repCriseClube);
        const destino = destinos[Math.floor(Math.random() * Math.max(1, destinos.length))] ?? null;
        const valor = Math.round(((craque.valor ?? 0) * 0.9) / 10_000) * 10_000;
        if (destino && valor > 0) {
          executarCompra(craque, t, destino, valor, temporada);
          logs.push(logTransfer(temporada, `${temporada}-12-28`, craque, t, destino, valor));
          noticias.push(`⭐ DEBANDADA: ${craque.nome} força a saída do ${t.nome} em crise e assina com o ${destino.nome} por ${formatMoney(valor)}.`);
        }
      }
    });
  }

  return { logs, noticias };
}
