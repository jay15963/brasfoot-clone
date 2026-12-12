import type { Liga, Partida, Time, HistoricoTemporada } from '../types/domain';
import { calcularTabela, obterCampeaoEVice } from './simular';
import { classificacaoFinal } from './classificacaoFinal';

/** Cria os snapshots de desfecho de cada competição ao encerrar a temporada. */
export function arquivarTemporada(
  ligas: Liga[],
  partidas: Partida[],
  times: Time[],
  temporada: number,
): HistoricoTemporada[] {
  return ligas
    .map((liga): HistoricoTemporada | null => {
      const partidasLiga = partidas.filter((p) => p.ligaId === liga.id);
      if (partidasLiga.length === 0) return null;
      const tabelaGeral = calcularTabela(liga.timesIds, partidasLiga);
      if (tabelaGeral.length === 0) return null;
      
      const cf = classificacaoFinal(liga, partidasLiga, times);
      const statsMap = new Map(tabelaGeral.map((s) => [s.timeId, s]));
      const { campeaoId, viceId } = obterCampeaoEVice(liga, partidas, times);
      return {
        temporada,
        ligaId: liga.id,
        ligaNome: liga.nome,
        campeaoId,
        viceId,
        classificacao: cf.map((c) => {
          const s = statsMap.get(c.timeId)!;
          return {
            timeId: c.timeId,
            posicao: c.posicao,
            pontos: s.pontos,
            jogos: s.jogos,
            vitorias: s.vitorias,
            empates: s.empates,
            derrotas: s.derrotas,
            golsPro: s.golsPro,
            golsContra: s.golsContra,
            saldo: s.saldo,
          };
        }),
        zonas: liga.zonasClassificacao ?? [],
      };
    })
    .filter((h): h is HistoricoTemporada => h !== null);
}
