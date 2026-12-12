import type { Time, Liga, FinancasMes, Patrocinio, PropostaPatrocinio, TransferenciaLog } from '../types/domain';
import { FINANCAS_MES_ZERADO, receitaTotalMes, despesaTotalMes } from '../types/domain';
import { valorJogador } from '../lib/valores';
import { ENTROSAMENTO_CONTRATADO } from './quimica';
import { reputacaoDe } from './reputacaoClube';

/**
 * ECONOMIA DO JOGO (tudo em US$).
 *
 * Receitas: bilheteria (por jogo em casa), patrocínio master (mensal), cota de TV (mensal,
 * pela melhor divisão em que o clube joga), produtos/licenciamento (mensal), premiações
 * (creditadas pelo scheduler ao fim das competições) e vendas de jogadores.
 * Despesas: folha salarial (elenco + base), comissão técnica, manutenção do estádio,
 * custeio das categorias de base e do centro de treinamento, compras de jogadores.
 *
 * Os times da IA também são administrados: quando o caixa aperta, vendem jogadores
 * (inclusive promessas da base) — clubes mal geridos definham e podem despencar de divisão.
 */

const rand = (min: number, max: number) => min + Math.random() * (max - min);

export function financasVazias(): FinancasMes {
  return { ...FINANCAS_MES_ZERADO };
}

/**
 * FORÇA ATUAL do elenco: média dos 11 melhores por habilidade. É o que evolui com
 * contratações/crises/base — o `Time.overall` do banco de dados é ESTÁTICO (nunca muda).
 * A economia (patrocínio/produtos) e a IA usam a força; o overall é identidade do clube.
 */
export function forcaElenco(t: Time): number {
  if (t.jogadores.length === 0) return t.overall ?? 50;
  const top = [...t.jogadores].sort((a, b) => b.habilidade - a.habilidade).slice(0, 11);
  return Math.round(top.reduce((acc, j) => acc + j.habilidade, 0) / top.length);
}

/** Instalações efetivas (padrão nível 1). */
export function instalacoesDe(t: Time): { centroTreinamento: number; categoriasBase: number } {
  return { centroTreinamento: t.instalacoes?.centroTreinamento ?? 1, categoriasBase: t.instalacoes?.categoriasBase ?? 1 };
}

/**
 * Nível de infraestrutura GERADO NO INÍCIO DO SAVE, em função do overall do clube:
 * <60 → 1 · 60–69 → 2 · 70–79 → 3 · 80–89 → 4 · ≥90 → 5.
 */
export function nivelInfraPorOverall(overall: number): number {
  if (overall < 60) return 1;
  if (overall < 70) return 2;
  if (overall < 80) return 3;
  if (overall < 90) return 4;
  return 5;
}

/** Aplica os níveis iniciais de CT e categorias de base a todos os times (início de save). */
export function seedInstalacoesIniciais(times: Time[]): void {
  for (const t of times) {
    const nivel = nivelInfraPorOverall(t.overall ?? 50);
    t.instalacoes = { centroTreinamento: nivel, categoriasBase: nivel };
  }
}

/** Folha salarial mensal do elenco profissional. */
export function folhaSalarial(t: Time): number {
  return t.jogadores.reduce((acc, j) => acc + (j.salario ?? 0), 0);
}

/** Folha mensal da base (jovens ganham pouco). */
export function folhaBase(t: Time): number {
  return (t.base ?? []).reduce((acc, j) => acc + (j.salario ?? 0), 0);
}

/** Salário mensal da comissão técnica (proporcional ao porte do clube). */
export function salarioTreinador(t: Time): number {
  return Math.max(20_000, Math.round(folhaSalarial(t) * 0.06 / 1000) * 1000);
}

/** Custo mensal de manutenção do estádio. */
export function custoManutencaoEstadio(t: Time): number {
  return Math.round((t.capacidade ?? 20000) * 2.2 / 1000) * 1000;
}

/** Custeio mensal das categorias de base por nível (1–5). */
export function custoCategoriasBase(nivel: number): number {
  return [0, 10_000, 45_000, 140_000, 400_000, 1_000_000][Math.max(1, Math.min(5, nivel))];
}

/** Custeio mensal do centro de treinamento por nível (1–5). */
export function custoCentroTreinamento(nivel: number): number {
  return [0, 8_000, 40_000, 120_000, 350_000, 900_000][Math.max(1, Math.min(5, nivel))];
}

/** Custo e duração (dias) da obra para subir uma instalação ao nível indicado. */
export function custoUpgrade(nivelDestino: number): { custo: number; dias: number } {
  const tabela: Record<number, { custo: number; dias: number }> = {
    2: { custo: 1_000_000, dias: 30 },
    3: { custo: 3_500_000, dias: 45 },
    4: { custo: 9_000_000, dias: 60 },
    5: { custo: 22_000_000, dias: 90 },
  };
  return tabela[nivelDestino] ?? { custo: Infinity, dias: 0 };
}

/** Capacidade máxima de estádio permitida. */
export const CAPACIDADE_MAX_ESTADIO = 120_000;

/** Opções de expansão do estádio (assentos adicionais → custo/duração). */
export const EXPANSOES_ESTADIO = [
  { assentos: 5_000, custo: 2_500_000, dias: 75 },
  { assentos: 10_000, custo: 5_500_000, dias: 120 },
  { assentos: 20_000, custo: 12_000_000, dias: 180 },
] as const;

/**
 * Melhor divisão (menor número) de LIGA tipo 'liga' em que o time participa.
 * Usada para cota de TV e patrocínio. Sem liga → divisão 4 (valores mínimos).
 */
export function melhorDivisao(timeId: string, ligas: Liga[]): number {
  let melhor = 4;
  for (const l of ligas) {
    if ((l.tipoCompeticao ?? 'liga') !== 'liga') continue;
    if (!l.timesIds.includes(timeId)) continue;
    if (l.tamanho === 'Estadual') continue; // estaduais não definem cota nacional
    melhor = Math.min(melhor, Math.max(1, l.divisao));
  }
  return melhor;
}

/** Cota de TV MENSAL pela divisão. */
export function cotaTVMensal(divisao: number): number {
  return [0, 2_800_000, 1_000_000, 320_000, 110_000][Math.max(1, Math.min(4, divisao))];
}

/**
 * Receita mensal de produtos/licenciamento — ancorada na REPUTAÇÃO do clube (tradição/
 * torcida) com um componente menor da força atual do elenco. Gigantes vendem muita camisa
 * mesmo em fases ruins; pequenos precisam de décadas construindo marca para chegar ao topo.
 */
export function receitaProdutos(t: Time): number {
  const rep = reputacaoDe(t);
  const forca = forcaElenco(t);
  // Média ponderada: 70% reputação + 30% força atual (tradição pesa mais que o elenco momentâneo)
  const nota = rep * 0.7 + forca * 0.3;
  const fator = Math.max(0, (nota - 40) / 55); // 0..1
  const torcida = Math.max(0, (t.capacidade ?? 20000) / 80000); // proxy de torcida
  return Math.round((15_000 + Math.pow(fator, 3) * 2_600_000 + torcida * 250_000) / 1000) * 1000;
}

/** Público/renda estimados de UM jogo em casa (para projeções e orçamentos). */
export function bilheteriaEstimadaJogo(t: Time, divisao: number): number {
  const d = Math.max(1, Math.min(4, divisao));
  const ocupacao = [0, 0.62, 0.5, 0.4, 0.32][d];
  const ingresso = [0, 22, 14, 9, 6][d];
  return Math.round((t.capacidade ?? 20000) * ocupacao * ingresso / 1000) * 1000;
}

const PATROCINADORES = [
  'Banco Nacional', 'AeroFly', 'Motorama', 'Cervejaria Ouro', 'TecnoCell',
  'Petro Energia', 'SuperBet', 'Lácteos Vale', 'ConstruMax', 'RedeFarma',
  'Via Turbo', 'Grão de Ouro', 'EletroLar', 'NetPlay', 'Colossus Sports',
];

/** Nomes exclusivos para contratos dourados (investidores bilionários). */
const PATROCINADORES_DOURADOS = [
  'Royal Gold Holdings', 'Phoenix Capital', 'Atlas Investments',
  'Titan Group', 'Imperium Sports', 'Crown Ventures', 'Apex Global',
];

/**
 * Tabela de hierarquia de patrocínio: posição 1 (mais valiosa) a 13 (menos valiosa).
 * O campeonato de MAIOR hierarquia em que o time participa define a faixa de valores.
 *
 *  1. Mundial (nível 1, qualquer divisão)
 *  2. Intercontinental (nível 2, qualquer divisão)
 *  3. Continental (nível 3, qualquer divisão)
 *  4. Nacional nível 4, divisão 1
 *  5. Nacional nível 4, divisão 2
 *  6. Nacional nível 4, divisão 3
 *  7. Nacional nível 4, divisão 4
 *  8. Nacional nível 4, divisão 5
 *  9. Nacional nível 5 / Estadual divisão 1
 * 10. Estadual divisão 2
 * 11. Estadual divisão 3
 * 12. Estadual divisão 4
 * 13. Estadual divisão 5
 */
const HIERARQUIA_PATROCINIO: { posicao: number; min: number; max: number }[] = [
  /* 0 placeholder */ { posicao: 0, min: 1_000, max: 3_000 },
  /*  1 — Mundial         */ { posicao: 1,  min: 1_500_000, max: 3_000_000 },
  /*  2 — Intercontinental */ { posicao: 2,  min: 1_000_000, max: 2_000_000 },
  /*  3 — Continental      */ { posicao: 3,  min: 600_000,   max: 1_200_000 },
  /*  4 — Nacional D1      */ { posicao: 4,  min: 350_000,   max: 700_000 },
  /*  5 — Nacional D2      */ { posicao: 5,  min: 200_000,   max: 400_000 },
  /*  6 — Nacional D3      */ { posicao: 6,  min: 100_000,   max: 220_000 },
  /*  7 — Nacional D4      */ { posicao: 7,  min: 50_000,    max: 120_000 },
  /*  8 — Nacional D5      */ { posicao: 8,  min: 25_000,    max: 60_000 },
  /*  9 — Nac.N5/Est.D1    */ { posicao: 9,  min: 12_000,    max: 30_000 },
  /* 10 — Estadual D2      */ { posicao: 10, min: 7_000,     max: 18_000 },
  /* 11 — Estadual D3      */ { posicao: 11, min: 4_000,     max: 10_000 },
  /* 12 — Estadual D4      */ { posicao: 12, min: 2_000,     max: 5_000 },
  /* 13 — Estadual D5      */ { posicao: 13, min: 1_000,     max: 3_000 },
];

/**
 * Calcula a posição hierárquica de patrocínio (1–13) do time, com base no
 * campeonato de MAIOR hierarquia em que ele participa. Menor = melhor.
 */
export function melhorHierarquiaPatrocinio(timeId: string, ligas: Liga[]): number {
  let melhor = 13; // pior caso

  for (const l of ligas) {
    if (!l.timesIds.includes(timeId)) continue;

    let posicao: number;

    if (l.tamanho === 'Mundial' && l.nivel === 1) {
      posicao = 1;
    } else if (l.tamanho === 'Intercontinental' && l.nivel === 2) {
      posicao = 2;
    } else if (l.tamanho === 'Continental' && l.nivel === 3) {
      posicao = 3;
    } else if (l.tamanho === 'Nacional' && l.nivel === 4) {
      // Nacional nível 4: cada divisão é uma posição diferente (4–8)
      posicao = 3 + Math.max(1, Math.min(5, l.divisao)); // 4..8
    } else if (l.tamanho === 'Nacional' && l.nivel === 5) {
      posicao = 9;
    } else if (l.tamanho === 'Estadual') {
      // Estadual: divisão 1 = posição 9, divisão 2–5 = posições 10–13
      const d = Math.max(1, Math.min(5, l.divisao));
      posicao = d === 1 ? 9 : 8 + d; // 9, 10, 11, 12, 13
    } else {
      // Fallback para tipos não mapeados
      posicao = 13;
    }

    melhor = Math.min(melhor, posicao);
  }

  return melhor;
}

/**
 * Gera uma proposta de patrocínio usando a tabela hierárquica (para IA e fallback).
 * Contrato de 1 temporada.
 */
export function gerarPatrocinio(t: Time, ligas: Liga[], temporada: number): Patrocinio {
  const hierarquia = melhorHierarquiaPatrocinio(t.id, ligas);
  const faixa = HIERARQUIA_PATROCINIO[hierarquia] ?? HIERARQUIA_PATROCINIO[13];
  const rep = reputacaoDe(t);
  const fatorRep = 0.8 + (rep / 100) * 0.4; // Reputação modula de 0.8x a 1.2x o valor
  const valorMensal = Math.round(rand(faixa.min, faixa.max) * fatorRep / 1000) * 1000;
  return {
    nome: PATROCINADORES[Math.floor(Math.random() * PATROCINADORES.length)],
    valorMensal: Math.max(1_000, valorMensal),
    expiraEm: temporada + 1,
  };
}

/**
 * Gera até `quantidade` propostas de patrocínio para o time do jogador (fim de temporada).
 * Cada proposta tem valor distribuído na faixa hierárquica.
 * Chance de 15–30% de aparecer um contrato DOURADO (investidor bilionário, 5x–10x o valor).
 */
export function gerarPropostasPatrocinio(
  t: Time,
  ligas: Liga[],
  _temporada: number,
  quantidade: number = 5,
): PropostaPatrocinio[] {
  const hierarquia = melhorHierarquiaPatrocinio(t.id, ligas);
  const faixa = HIERARQUIA_PATROCINIO[hierarquia] ?? HIERARQUIA_PATROCINIO[13];
  const propostas: PropostaPatrocinio[] = [];
  // Chance de contrato dourado: 2%
  const chanceDourado = 0.02;

  for (let i = 0; i < quantidade; i++) {
    const ehDourado = Math.random() < chanceDourado;
    const rep = reputacaoDe(t);
    const fatorRep = 0.8 + (rep / 100) * 0.4; // Reputação modula de 0.8x a 1.2x o valor
    let valorMensal: number;

    if (ehDourado) {
      // Contrato dourado: 5x–10x o valor máximo da faixa, afetado pela reputação
      const multiplicador = 5 + Math.random() * 5; // 5x–10x
      valorMensal = Math.round((faixa.max * multiplicador * fatorRep) / 1000) * 1000;
    } else {
      // Contrato normal: valor distribuído na faixa, afetado pela reputação
      valorMensal = Math.round((rand(faixa.min, faixa.max) * fatorRep) / 1000) * 1000;
    }

    const nomePool = ehDourado ? PATROCINADORES_DOURADOS : PATROCINADORES;
    // Evita nomes repetidos
    let nome: string;
    do {
      nome = nomePool[Math.floor(Math.random() * nomePool.length)];
    } while (propostas.some((p) => p.nome === nome) && propostas.length < nomePool.length);

    propostas.push({
      id: `prop-${Math.random().toString(36).substring(2, 9)}`,
      nome,
      valorMensal: Math.max(1_000, valorMensal),
      dourado: ehDourado,
    });
  }

  // Ordena: dourados primeiro, depois por valor decrescente
  propostas.sort((a, b) => {
    if (a.dourado !== b.dourado) return a.dourado ? -1 : 1;
    return b.valorMensal - a.valorMensal;
  });

  return propostas;
}

/** Soma um lançamento no acumulador do mês do time (cria se não existir). */
export function lancar(t: Time, campo: keyof FinancasMes, valor: number) {
  if (!t.financasMes) t.financasMes = financasVazias();
  t.financasMes[campo] += valor;
}

/**
 * Bilheteria de um jogo em casa: público = capacidade × ocupação (forma, moral e divisão
 * pesam), renda = público × ingresso médio. Credita no saldo e no acumulador do mandante.
 */
export function processarBilheteria(mandante: Time, liga: Liga | undefined): number {
  const divisao = Math.max(1, Math.min(4, liga?.divisao ?? 3));
  const moralMedia = mandante.jogadores.length
    ? mandante.jogadores.reduce((a, j) => a + (j.moral ?? 70), 0) / mandante.jogadores.length
    : 70;
  const ocupacaoBase = [0, 0.62, 0.5, 0.4, 0.32][divisao];
  // 🌟 Ídolo no elenco enche o estádio (+10% de ocupação); estrela ajuda um pouco (+4%).
  const temIdolo = mandante.jogadores.some((j) => j.estrelato === 'idolo');
  const temEstrela = mandante.jogadores.some((j) => j.estrelato === 'estrela');
  const bonusEstrelato = temIdolo ? 0.1 : temEstrela ? 0.04 : 0;
  const ocupacao = Math.min(0.99, Math.max(0.12, ocupacaoBase + bonusEstrelato + (moralMedia - 70) / 250 + rand(-0.08, 0.12)));
  const publico = Math.round((mandante.capacidade ?? 20000) * ocupacao);
  const ingresso = [0, 22, 14, 9, 6][divisao] * rand(0.9, 1.15);
  const renda = Math.round(publico * ingresso / 1000) * 1000;
  mandante.saldo += renda;
  lancar(mandante, 'bilheteria', renda);
  return renda;
}

export type RelatorioMensal = {
  timeId: string;
  fechamento: FinancasMes;
  receita: number;
  despesa: number;
  resultado: number;
  saldoFinal: number;
};

/**
 * VIRADA DE MÊS: paga salários/custeios, credita TV, patrocínio e produtos, conclui obras
 * e fecha o acumulador (vira `financasMesAnterior`). Muta os times recebidos.
 */
export function processarViradaMes(
  times: Time[],
  ligas: Liga[],
  dataISO: string,
  temporada: number,
): RelatorioMensal[] {
  const relatorios: RelatorioMensal[] = [];

  for (const t of times) {
    if (!t.financasMes) t.financasMes = financasVazias();
    const inst = instalacoesDe(t);
    const divisao = melhorDivisao(t.id, ligas);

    // Receitas mensais
    const tv = cotaTVMensal(divisao);
    const produtos = receitaProdutos(t);
    const patroc = t.patrocinio && t.patrocinio.expiraEm >= temporada ? t.patrocinio.valorMensal : 0;
    t.saldo += tv + produtos + patroc;
    lancar(t, 'cotaTV', tv);
    lancar(t, 'produtos', produtos);
    if (patroc > 0) lancar(t, 'patrocinio', patroc);

    // Despesas mensais
    const salarios = folhaSalarial(t) + folhaBase(t);
    const treinador = salarioTreinador(t);
    const estadio = custoManutencaoEstadio(t);
    const base = custoCategoriasBase(inst.categoriasBase);
    const ct = custoCentroTreinamento(inst.centroTreinamento);
    t.saldo -= salarios + treinador + estadio + base + ct;
    lancar(t, 'salarios', salarios);
    lancar(t, 'salarioTreinador', treinador);
    lancar(t, 'manutencaoEstadio', estadio);
    lancar(t, 'categoriasBase', base);
    lancar(t, 'centroTreinamento', ct);

    // Conclui obras vencidas (instalações sobem de nível; estádio ganha capacidade)
    if (t.obras && t.obras.length > 0) {
      const pendentes = [];
      for (const obra of t.obras) {
        if (obra.concluiEm <= dataISO) {
          if (obra.tipo === 'estadio') t.capacidade = obra.nivelDestino;
          else t.instalacoes = { ...instalacoesDe(t), [obra.tipo]: obra.nivelDestino };
        } else pendentes.push(obra);
      }
      t.obras = pendentes;
    }

    // Fecha o mês
    const fechamento = t.financasMes;
    relatorios.push({
      timeId: t.id,
      fechamento,
      receita: receitaTotalMes(fechamento),
      despesa: despesaTotalMes(fechamento),
      resultado: receitaTotalMes(fechamento) - despesaTotalMes(fechamento),
      saldoFinal: t.saldo,
    });
    t.financasMesAnterior = fechamento;
    t.financasMes = financasVazias();
  }

  return relatorios;
}

/**
 * GESTÃO FINANCEIRA DA IA (mensal): clube no vermelho vende jogadores — primeiro reservas
 * valiosos, depois titulares e promessas da base — para um clube com caixa (ou "ao exterior"
 * quando ninguém paga). Clubes que não conseguem se salvar definham (elenco esvazia).
 * Devolve os logs de transferência gerados.
 */
export function gerirFinancasIA(
  times: Time[],
  temporada: number,
  data: string,
  excluirTimeId?: string | null,
): TransferenciaLog[] {
  const logs: TransferenciaLog[] = [];
  const compradores = () =>
    times.filter((t) => t.id !== excluirTimeId && t.saldo > 5_000_000 && t.jogadores.length < 30);

  for (const t of times) {
    if (t.id === excluirTimeId) continue;
    const folga = t.saldo;
    if (folga >= 0) continue;

    // Precisa levantar caixa: vende até sair do vermelho (máx. 3 vendas/mês).
    let vendas = 0;
    while (t.saldo < 0 && vendas < 3) {
      // Candidatos: profissionais fora dos 11 melhores primeiro; depois qualquer um; base valiosa também.
      // 🌟 Estrelas/Ídolos NUNCA saem direto da BASE por dívida — a IA promove e vende caro depois.
      const ordenados = [...t.jogadores].sort((a, b) => b.habilidade - a.habilidade);
      const reservas = ordenados.slice(11).sort((a, b) => (b.valor ?? 0) - (a.valor ?? 0));
      const baseValiosa = [...(t.base ?? [])].filter((j) => !j.estrelato).sort((a, b) => (b.valor ?? 0) - (a.valor ?? 0));
      const candidato =
        reservas[0] && (reservas[0].valor ?? 0) >= Math.min(-t.saldo, 200_000)
          ? { j: reservas[0], daBase: false }
          : baseValiosa[0] && (baseValiosa[0].valor ?? 0) > (reservas[0]?.valor ?? 0)
            ? { j: baseValiosa[0], daBase: true }
            : reservas[0]
              ? { j: reservas[0], daBase: false }
              : ordenados.length > 12
                ? { j: ordenados[ordenados.length - 1], daBase: false }
                : null;
      if (!candidato) break;

      const { j, daBase } = candidato;
      const valor = Math.max(20_000, valorJogador(j.habilidade, j.idade, j.potencial, j.estrelato));
      const ricos = compradores().filter((c) => c.id !== t.id && c.saldo >= valor);
      const comprador = ricos.length > 0 ? ricos[Math.floor(Math.random() * ricos.length)] : null;

      if (daBase) t.base = (t.base ?? []).filter((x) => x.id !== j.id);
      else t.jogadores = t.jogadores.filter((x) => x.id !== j.id);
      t.saldo += valor;
      lancar(t, 'transferenciasEntrada', valor);

      if (comprador) {
        comprador.saldo -= valor;
        lancar(comprador, 'transferenciasSaida', valor);
        comprador.jogadores.push({ ...j, escalado: 'cortado', aVenda: false, contratoAte: temporada + 1 + Math.floor(Math.random() * 3), entrosamento: ENTROSAMENTO_CONTRATADO });
      }

      logs.push({
        id: `tr-${Math.random().toString(36).substring(2, 9)}`,
        temporada,
        data,
        jogadorId: j.id,
        jogadorNome: j.nome,
        posicao: j.posicao,
        deTimeId: t.id,
        deTimeNome: t.nome,
        paraTimeId: comprador?.id ?? 'exterior',
        paraTimeNome: comprador?.nome ?? 'Clube do Exterior',
        valor,
        tipo: 'definitiva',
      });
      vendas++;
    }
  }

  return logs;
}

/**
 * Renova patrocínios na virada/início de temporada: contratos vencidos são renegociados
 * com base na hierarquia de campeonatos. O time do jogador é EXCLUÍDO — ele escolhe
 * manualmente na tela de fim de temporada.
 */
export function renovarPatrocinios(times: Time[], ligas: Liga[], temporada: number, excluirTimeId?: string | null): void {
  for (const t of times) {
    if (excluirTimeId && t.id === excluirTimeId) continue;
    if (!t.patrocinio || t.patrocinio.expiraEm < temporada) {
      t.patrocinio = gerarPatrocinio(t, ligas, temporada);
    }
  }
}

/** Orçamentos exibidos (derivados): transferências = fatia do caixa; salarial = teto sugerido. */
export function orcamentos(t: Time, ligas: Liga[]): { transferencias: number; salarialMensal: number } {
  const divisao = melhorDivisao(t.id, ligas);
  const receitaMensalEstavel =
    cotaTVMensal(divisao) + receitaProdutos(t) + (t.patrocinio?.valorMensal ?? 0) +
    bilheteriaEstimadaJogo(t, divisao) * 2; // ~2 jogos em casa/mês
  return {
    transferencias: Math.max(0, Math.round(t.saldo * 0.45 / 1000) * 1000),
    salarialMensal: Math.round(receitaMensalEstavel * 0.8 / 1000) * 1000,
  };
}
