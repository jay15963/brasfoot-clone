import { useMemo } from 'react';
import type { Liga, Partida, Time } from '../types/domain';
import { Modal } from './Modal';
import { Escudo } from './Escudo';
import { TimeLink } from './TimeDetalhesModal';
import { calcularTabela } from '../engine/simular';
import { classificacaoFinal } from '../engine/classificacaoFinal';
import { gerarRotulosPosicao } from '../engine/ranking';
import { useGameStore } from '../store/game';

/**
 * Classificação GERAL da temporada atual: usa a classificação final (consciente de
 * mata-mata) e os rótulos inteligentes por posição (Campeão, Vice, Semifinalista,
 * Quartas… em torneios com final mata-mata; "Nº Lugar" em ligas). Útil para ver as
 * zonas de classificação quando o campeonato é em grupos / grupos+mata-mata.
 */
export function ClassificacaoGeralModal({
  open,
  onClose,
  liga,
  partidas,
  times,
  timeUsuarioId,
}: {
  open: boolean;
  onClose: () => void;
  liga: Liga;
  partidas: Partida[];
  times: Time[];
  timeUsuarioId: string | null;
}) {
  const historico = useGameStore((s) => s.historico);

  const dados = useMemo(() => {
    const partidasLiga = partidas.filter((p) => p.ligaId === liga.id);
    let ordem = classificacaoFinal(liga, partidas, times); // [{timeId, posicao}]

    if (partidasLiga.length === 0) {
      const histLiga = historico.filter((h) => h.ligaId === liga.id).sort((a, b) => b.temporada - a.temporada)[0];
      if (histLiga && histLiga.classificacao && histLiga.classificacao.length > 0) {
        ordem = histLiga.classificacao.map((c) => ({ timeId: c.timeId, posicao: c.posicao }));
      }
    }

    const rotulos = new Map(gerarRotulosPosicao(liga).map((r) => [r.posicao, r.rotulo]));
    const stats = new Map(calcularTabela(liga.timesIds, partidasLiga).map((s) => [s.timeId, s]));
    const zonas = liga.zonasClassificacao ?? [];
    const corZona = (pos: number) => zonas.find((z) => pos >= z.posicaoInicio && pos <= z.posicaoFim)?.cor ?? 'transparent';
    return { ordem, rotulos, stats, zonas, corZona };
  }, [liga, partidas, times, historico]);

  return (
    <Modal open={open} onClose={onClose} title={`Classificação Geral — ${liga.nome}`} size="xl">
      {dados.ordem.length === 0 ? (
        <p className="muted" style={{ textAlign: 'center', padding: '2rem' }}>Sem partidas disputadas ainda.</p>
      ) : (
        <>
          {dados.zonas.length > 0 && (
            <div className="flex wrap" style={{ gap: '0.4rem', marginBottom: '0.75rem' }}>
              {dados.zonas.map((z) => (
                <span key={z.id} className="chip" style={{ boxShadow: `inset 0 0 0 1px ${z.cor}` }}>
                  <span style={{ width: 9, height: 9, borderRadius: 3, background: z.cor, display: 'inline-block' }} />
                  {z.nome} ({z.posicaoInicio}º–{z.posicaoFim}º)
                </span>
              ))}
            </div>
          )}
          <div style={{ overflowX: 'auto', maxHeight: '60vh' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ width: 40 }}>#</th>
                  <th>Posição</th>
                  <th>Clube</th>
                  <th style={{ textAlign: 'center' }}>Pts</th>
                  <th style={{ textAlign: 'center' }}>J</th>
                  <th style={{ textAlign: 'center' }}>V</th>
                  <th style={{ textAlign: 'center' }}>E</th>
                  <th style={{ textAlign: 'center' }}>D</th>
                  <th style={{ textAlign: 'center' }}>SG</th>
                </tr>
              </thead>
              <tbody>
                {dados.ordem.map((linha) => {
                  const t = times.find((x) => x.id === linha.timeId);
                  if (!t) return null;
                  const meu = timeUsuarioId === linha.timeId;
                  const st = dados.stats.get(linha.timeId);
                  return (
                    <tr key={linha.timeId} style={meu ? { background: 'rgba(37,99,235,0.12)' } : {}}>
                      <td style={{ borderLeft: `4px solid ${dados.corZona(linha.posicao)}`, paddingLeft: 10, fontWeight: 700 }}>
                        {linha.posicao}
                      </td>
                      <td><span className="muted" style={{ fontSize: '0.78rem' }}>{dados.rotulos.get(linha.posicao) ?? `${linha.posicao}º`}</span></td>
                      <td>
                        <div className="flex" style={{ gap: '0.45rem', alignItems: 'center' }}>
                          <TimeLink timeId={t.id}>
                            <Escudo src={t.escudo} nome={t.nome} cor1={t.corPrimaria} cor2={t.corSecundaria} />
                            <span style={{ fontWeight: meu ? 800 : 600 }}>{t.nome}</span>
                          </TimeLink>
                        </div>
                      </td>
                      <td style={{ textAlign: 'center' }}><strong style={{ color: 'var(--accent)' }}>{st?.pontos ?? 0}</strong></td>
                      <td style={{ textAlign: 'center' }}>{st?.jogos ?? 0}</td>
                      <td style={{ textAlign: 'center' }}>{st?.vitorias ?? 0}</td>
                      <td style={{ textAlign: 'center' }}>{st?.empates ?? 0}</td>
                      <td style={{ textAlign: 'center' }}>{st?.derrotas ?? 0}</td>
                      <td style={{ textAlign: 'center', fontWeight: 600 }}>{(st?.saldo ?? 0) > 0 ? '+' : ''}{st?.saldo ?? 0}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Modal>
  );
}
