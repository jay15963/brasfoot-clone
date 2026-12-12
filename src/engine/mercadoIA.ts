import type { Time, TransferenciaLog, Posicao } from '../types/domain';
import { ENTROSAMENTO_CONTRATADO } from './quimica';

const randInt = (n: number) => Math.floor(Math.random() * n);

/** Agrupa posições por setor para avaliar "encaixe" do reforço. */
function setor(pos: Posicao): 'GOL' | 'DEF' | 'MEI' | 'ATA' {
  if (pos === 'GOL') return 'GOL';
  if (pos === 'ZAG' || pos === 'LAT') return 'DEF';
  if (pos === 'MEI') return 'MEI';
  return 'ATA';
}

function mediaSetor(t: Time, pos: Posicao): number {
  const s = setor(pos);
  const arr = t.jogadores.filter((j) => setor(j.posicao) === s);
  if (arr.length === 0) return 0;
  return arr.reduce((acc, j) => acc + j.habilidade, 0) / arr.length;
}

/**
 * Simula uma janela de transferências entre os clubes controlados pela IA.
 * Move jogadores entre clubes (compras definitivas e empréstimos de jovens),
 * atualiza saldos/contratos e devolve os times modificados + o log das movimentações.
 * O time do usuário (`excluirTimeId`) não é mexido pela IA.
 */
export function executarMercadoIA(
  timesIn: Time[],
  temporada: number,
  data: string,
  excluirTimeId?: string | null,
): { times: Time[]; logs: TransferenciaLog[] } {
  const times = timesIn.map((t) => ({ ...t, jogadores: t.jogadores.map((j) => ({ ...j })) }));
  const logs: TransferenciaLog[] = [];
  const elegiveis = times.filter((t) => t.id !== excluirTimeId);
  if (elegiveis.length < 2) return { times, logs };

  const alvo = Math.round(elegiveis.length * 1.5); // ~1,5 movimentações por clube
  let feitas = 0;
  let tentativas = 0;

  while (feitas < alvo && tentativas < alvo * 10) {
    tentativas++;
    const seller = elegiveis[randInt(elegiveis.length)];
    if (seller.jogadores.length <= 16) continue; // elenco curto: não vende

    // Escolhe um jogador do banco em diante (não vende os melhores).
    const ordenados = [...seller.jogadores].sort((a, b) => b.habilidade - a.habilidade);
    const idx = Math.min(ordenados.length - 1, 11 + randInt(Math.max(1, ordenados.length - 11)));
    const jogador = ordenados[idx];
    if (!jogador) continue;

    const buyer = elegiveis[randInt(elegiveis.length)];
    if (buyer.id === seller.id) continue;

    const emprestimo = jogador.idade <= 20 && jogador.habilidade < 66 && Math.random() < 0.45;
    const valor = emprestimo ? 0 : Math.max(50_000, Math.round(jogador.valor / 10_000) * 10_000);
    if (!emprestimo && buyer.saldo < valor) continue;

    // Compra definitiva só se o jogador melhora (ou ao menos reforça) o setor do comprador.
    if (!emprestimo && jogador.habilidade < mediaSetor(buyer, jogador.posicao) - 3) continue;

    seller.jogadores = seller.jogadores.filter((j) => j.id !== jogador.id);
    seller.saldo += valor;
    buyer.saldo -= valor;
    buyer.jogadores.push({
      ...jogador,
      escalado: 'cortado',
      aVenda: false,
      salario: Math.round((jogador.salario * 1.1) / 100) * 100,
      contratoAte: temporada + 1 + randInt(3),
      entrosamento: ENTROSAMENTO_CONTRATADO,
    });

    logs.push({
      id: `tr-${Math.random().toString(36).substring(2, 9)}`,
      temporada,
      data,
      jogadorId: jogador.id,
      jogadorNome: jogador.nome,
      posicao: jogador.posicao,
      deTimeId: seller.id,
      deTimeNome: seller.nome,
      paraTimeId: buyer.id,
      paraTimeNome: buyer.nome,
      valor,
      tipo: emprestimo ? 'emprestimo' : 'definitiva',
    });
    feitas++;
  }

  return { times, logs };
}
