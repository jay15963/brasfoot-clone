import { useMemo, useState } from 'react';
import { useGameStore } from '../store/game';
import { useDatabaseStore } from '../store/database';
import { Escudo } from '../components/Escudo';
import { TimeLink } from '../components/TimeDetalhesModal';
import { StatTile } from '../components/viz';

/** Histórico de temporadas: campeões e vices de cada competição, temporada a temporada. */
export function Historico() {
  const historico = useGameStore((s) => s.historico);
  const timeUsuarioId = useGameStore((s) => s.timeUsuarioId);
  const times = useDatabaseStore((s) => s.times);
  const ligas = useDatabaseStore((s) => s.ligas);

  const [ligaFiltro, setLigaFiltro] = useState<string>('todas');

  const timePorId = useMemo(() => new Map(times.map((t) => [t.id, t])), [times]);
  const timeUsuario = timeUsuarioId ? timePorId.get(timeUsuarioId) : null;

  const titulosUsuario = useMemo(
    () => historico.filter((h) => h.campeaoId && h.campeaoId === timeUsuarioId).sort((a, b) => b.temporada - a.temporada),
    [historico, timeUsuarioId],
  );
  const vicesUsuario = useMemo(
    () => historico.filter((h) => h.viceId && h.viceId === timeUsuarioId).length,
    [historico, timeUsuarioId],
  );

  const filtrado = useMemo(() => {
    const arr = ligaFiltro === 'todas' ? historico : historico.filter((h) => h.ligaId === ligaFiltro);
    return [...arr].sort((a, b) => b.temporada - a.temporada || a.ligaNome.localeCompare(b.ligaNome));
  }, [historico, ligaFiltro]);

  const ligasNoHistorico = useMemo(() => {
    const ids = new Set(historico.map((h) => h.ligaId));
    return ligas.filter((l) => ids.has(l.id));
  }, [historico, ligas]);

  // Agrupa por temporada para uma linha do tempo.
  const porTemporada = useMemo(() => {
    const m = new Map<number, typeof filtrado>();
    for (const h of filtrado) {
      if (!m.has(h.temporada)) m.set(h.temporada, []);
      m.get(h.temporada)!.push(h);
    }
    return [...m.entries()].sort((a, b) => b[0] - a[0]);
  }, [filtrado]);

  const TimeCelula = ({ id }: { id: string | null }) => {
    const t = id ? timePorId.get(id) : null;
    if (!t) return <span className="muted">—</span>;
    return (
      <span className="flex" style={{ gap: '0.45rem' }}>
        <Escudo src={t.escudo} nome={t.nome} cor1={t.corPrimaria} cor2={t.corSecundaria} />
        <TimeLink timeId={t.id}><b>{t.nome}</b></TimeLink>
      </span>
    );
  };

  return (
    <div>
      {/* ===== HERO ===== */}
      <div className="hero" style={{ ['--team-1' as string]: timeUsuario?.corPrimaria ?? '#7c3aed', ['--team-2' as string]: '#d97706' }}>
        <div className="hero-row">
          <div className="hero-badge"><span style={{ fontSize: '2.6rem' }}>🏆</span></div>
          <div style={{ minWidth: 180, flex: 1 }}>
            <h1 className="hero-title">Sala de Troféus</h1>
            <p className="hero-sub muted">{timeUsuario ? `A história de ${timeUsuario.nome} e das competições do mundo` : 'A história das competições do mundo'}</p>
            <div className="hero-chips">
              <span className="hero-chip">📅 {new Set(historico.map((h) => h.temporada)).size} temporadas</span>
              <span className="hero-chip">🏆 {ligasNoHistorico.length} competições</span>
            </div>
          </div>
          {timeUsuarioId && (
            <div className="hero-metrics">
              <div className="hero-metric"><div className="hm-val">{titulosUsuario.length}</div><div className="hm-label">Títulos</div></div>
              <div className="hero-metric"><div className="hm-val">{vicesUsuario}</div><div className="hm-label">Vices</div></div>
            </div>
          )}
        </div>
      </div>

      {timeUsuarioId && (
        <div className="kpi-row">
          <StatTile icon="🏆" label="Títulos do seu clube" accent="var(--accent)" value={titulosUsuario.length}
            sub={titulosUsuario.length > 0 ? titulosUsuario.slice(0, 2).map((h) => `${h.ligaNome} ${h.temporada}`).join(' · ') : 'Ainda sem títulos'} />
          <StatTile icon="🥈" label="Vice-campeonatos" accent="var(--muted)" value={vicesUsuario} sub="Segundos lugares" />
          <StatTile icon="📅" label="Temporadas arquivadas" accent="var(--primary)" value={new Set(historico.map((h) => h.temporada)).size} sub={`${ligasNoHistorico.length} competições`} />
        </div>
      )}

      {/* Vitrine de troféus do usuário */}
      {titulosUsuario.length > 0 && (
        <div className="panel-card">
          <div className="panel-head"><span className="ph-title"><span className="ph-ico">🏅</span>Estante de Troféus</span><span className="ph-sub">{titulosUsuario.length} conquista{titulosUsuario.length > 1 ? 's' : ''}</span></div>
          <div className="panel-body">
            <div className="trophy-cabinet">
              {titulosUsuario.map((h, i) => (
                <div key={`${h.ligaId}-${h.temporada}-${i}`} className="trophy-card">
                  <div className="trophy-ico">🏆</div>
                  <div className="trophy-comp">{h.ligaNome}</div>
                  <div className="trophy-season">{h.temporada}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="filter-bar">
        <div>
          <label>Competição</label>
          <select value={ligaFiltro} onChange={(e) => setLigaFiltro(e.target.value)}>
            <option value="todas">Todas</option>
            {ligasNoHistorico.map((l) => (<option key={l.id} value={l.id}>{l.nome}</option>))}
          </select>
        </div>
      </div>

      {filtrado.length === 0 ? (
        <div className="card"><p className="muted" style={{ margin: 0 }}>Ainda não há temporadas arquivadas. Complete uma temporada para escrever a história.</p></div>
      ) : (
        <div className="timeline-seasons">
          {porTemporada.map(([temporada, itens]) => (
            <div key={temporada} className="season-block">
              <div className="season-badge">{temporada}</div>
              <div className="season-cards">
                {itens.map((h, i) => {
                  const campeao = h.campeaoId ? timePorId.get(h.campeaoId) : null;
                  const meu = h.campeaoId === timeUsuarioId;
                  return (
                    <div key={`${h.ligaId}-${i}`} className="season-card" style={meu ? { borderColor: 'var(--accent)', boxShadow: '0 0 0 1px var(--accent)' } : undefined}>
                      <div className="sc-comp">{h.ligaNome}</div>
                      {h.cancelada ? (
                        <span className="tag" style={{ background: '#fee2e2', color: '#b91c1c' }}>🚫 CANCELADA</span>
                      ) : (
                        <>
                          <div className="sc-champ">
                            <span className="medal gold" style={{ width: 22, height: 22, fontSize: '0.62rem' }}>1</span>
                            {campeao ? (
                              <TimeLink timeId={campeao.id} style={{ gap: '0.4rem' }}>
                                <Escudo src={campeao.escudo} nome={campeao.nome} cor1={campeao.corPrimaria} cor2={campeao.corSecundaria} />
                                <b>{campeao.nome}</b>
                              </TimeLink>
                            ) : <span className="muted">—</span>}
                          </div>
                          <div className="sc-runner">
                            <span className="medal silver" style={{ width: 18, height: 18, fontSize: '0.55rem' }}>2</span>
                            <TimeCelula id={h.viceId} />
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      <style>{`
        .trophy-cabinet { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 0.75rem; }
        .trophy-card { background: linear-gradient(160deg, #fffbeb, #fef3c7); border: 1px solid #fcd34d; border-radius: var(--radius); padding: 0.85rem; text-align: center; box-shadow: var(--shadow-1); }
        .trophy-ico { font-size: 2rem; filter: drop-shadow(0 2px 3px rgba(180,120,0,0.3)); }
        .trophy-comp { font-weight: 800; font-size: 0.82rem; color: #92400e; margin-top: 0.3rem; line-height: 1.15; }
        .trophy-season { font-size: 0.72rem; color: #b45309; font-weight: 700; }
        .timeline-seasons { display: flex; flex-direction: column; gap: 0.85rem; }
        .season-block { display: grid; grid-template-columns: 64px 1fr; gap: 0.85rem; align-items: start; }
        .season-badge { background: var(--grad-primary); color: #fff; font-weight: 900; font-size: 1rem; border-radius: var(--radius); padding: 0.6rem 0; text-align: center; position: sticky; top: 60px; box-shadow: var(--shadow-1); }
        .season-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 0.6rem; }
        .season-card { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 0.75rem; box-shadow: var(--shadow-1); }
        .sc-comp { font-weight: 800; font-size: 0.8rem; margin-bottom: 0.5rem; padding-bottom: 0.4rem; border-bottom: 1px solid var(--border-soft); }
        .sc-champ { display: flex; align-items: center; gap: 0.4rem; font-size: 0.85rem; margin-bottom: 0.35rem; }
        .sc-runner { display: flex; align-items: center; gap: 0.4rem; font-size: 0.78rem; color: var(--text-secondary); }
        .sc-runner .escudo { width: 22px; height: 22px; }
        @media (max-width: 560px) { .season-block { grid-template-columns: 1fr; } .season-badge { position: static; } }
      `}</style>
    </div>
  );
}
