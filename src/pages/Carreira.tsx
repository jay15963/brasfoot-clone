import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '../store/game';
import { useDatabaseStore } from '../store/database';
import { Escudo } from '../components/Escudo';
import { StatTile, LineChart, ProgressRing } from '../components/viz';
import { REPUTACAO_INICIAL, overallAlvoDaReputacao } from '../engine/interesse';

/** Faixa de status do treinador pela reputação. */
function statusDaReputacao(rep: number): { label: string; icone: string; cor: string } {
  if (rep >= 80) return { label: 'Lenda Viva', icone: '🌟', cor: '#d97706' };
  if (rep >= 60) return { label: 'Treinador de Elite', icone: '👔', cor: '#2563eb' };
  if (rep >= 40) return { label: 'Profissional Respeitado', icone: '📈', cor: '#16a34a' };
  return { label: 'Iniciante Promissor', icone: '🌱', cor: '#64748b' };
}

const NIVEL_TITULO: Record<number, { label: string; icone: string; cor: string }> = {
  1: { label: 'Mundial', icone: '🌍', cor: '#d97706' },
  2: { label: 'Intercontinental', icone: '✈️', cor: '#7c3aed' },
  3: { label: 'Continental', icone: '✈️', cor: '#2563eb' },
  4: { label: 'Nacional', icone: '🏆', cor: '#16a34a' },
  5: { label: 'Estadual', icone: '🎖️', cor: '#64748b' },
};

/**
 * CARREIRA DO TÉCNICO — reputação, evolução temporada a temporada, linha do tempo com a
 * avaliação da diretoria e a galeria de títulos. Segue o design system do jogo (hero com
 * as cores do clube + stat-tiles + panel-cards + data-table).
 */
export function Carreira() {
  const {
    reputacaoManager, titulosManager, historicoCarreira, timeUsuarioId,
    nacionalidade, temporadaAtual, modoEspectador, aposentarTecnico,
  } = useGameStore(useShallow((s) => ({
    reputacaoManager: s.reputacaoManager,
    titulosManager: s.titulosManager,
    historicoCarreira: s.historicoCarreira,
    timeUsuarioId: s.timeUsuarioId,
    nacionalidade: s.nacionalidade,
    temporadaAtual: s.temporadaAtual,
    modoEspectador: s.modoEspectador,
    aposentarTecnico: s.aposentarTecnico,
  })));
  const db = useDatabaseStore(useShallow((s) => ({ times: s.times, paises: s.paises })));
  
  const [searchParams, setSearchParams] = useSearchParams();
  const queryTab = searchParams.get('aba') as 'geral' | 'historico' | 'trofeus';
  const tab = queryTab && ['geral', 'historico', 'trofeus'].includes(queryTab) ? queryTab : 'geral';
  const setTab = (novaTab: 'geral' | 'historico' | 'trofeus') => {
    setSearchParams((prev) => {
      const copy = new URLSearchParams(prev);
      copy.set('aba', novaTab);
      return copy;
    });
  };

  const timeAtual = timeUsuarioId ? db.times.find((t) => t.id === timeUsuarioId) : null;
  const pais = db.paises.find((p) => p.id === nacionalidade);
  const status = statusDaReputacao(reputacaoManager);

  // Evolução da reputação: início de carreira + fechamento de cada temporada + hoje.
  const evolucao = useMemo(() => {
    const dados = [...historicoCarreira].sort((a, b) => a.ano - b.ano);
    const labels: string[] = [];
    const valores: number[] = [];
    if (dados.length > 0) {
      labels.push(String(dados[0].ano - 1));
      valores.push(REPUTACAO_INICIAL);
      dados.forEach((d) => { labels.push(String(d.ano)); valores.push(d.reputacaoFinal); });
    }
    // Ponto "hoje" (temporada em andamento).
    if (labels[labels.length - 1] !== String(temporadaAtual)) {
      labels.push(String(temporadaAtual));
      valores.push(reputacaoManager);
    } else {
      valores[valores.length - 1] = reputacaoManager;
    }
    return { labels, valores };
  }, [historicoCarreira, reputacaoManager, temporadaAtual]);

  const clubesComandados = useMemo(
    () => new Set(historicoCarreira.map((h) => h.timeNome)).size + (timeAtual && !historicoCarreira.some((h) => h.timeNome === timeAtual.nome) ? 1 : 0),
    [historicoCarreira, timeAtual],
  );
  const titulosMundiais = titulosManager.filter((t) => t.nivel === 1).length;
  const titulosContinentais = titulosManager.filter((t) => t.nivel === 2 || t.nivel === 3).length;
  const titulosNacionais = titulosManager.filter((t) => t.nivel === 4).length;
  const titulosEstaduais = titulosManager.filter((t) => t.nivel >= 5).length;

  // 🏅 PALMARÉS: quantas vezes o técnico venceu CADA competição (ranking "quem ganhou mais").
  const palmares = useMemo(() => {
    const m = new Map<string, { nome: string; nivel: number; anos: number[] }>();
    for (const t of titulosManager) {
      const e = m.get(t.ligaId);
      if (e) { e.anos.push(t.temporada); e.nivel = Math.min(e.nivel, t.nivel); }
      else m.set(t.ligaId, { nome: t.nome, nivel: t.nivel, anos: [t.temporada] });
    }
    return [...m.values()]
      .map((e) => ({ ...e, anos: [...e.anos].sort((a, b) => a - b) }))
      .sort((a, b) => b.anos.length - a.anos.length || a.nivel - b.nivel || a.nome.localeCompare(b.nome));
  }, [titulosManager]);
  const maxVitorias = palmares[0]?.anos.length ?? 1;

  if (!timeUsuarioId && !modoEspectador) {
    return <div className="card"><p className="muted" style={{ margin: 0 }}>Disponível apenas no modo carreira.</p></div>;
  }

  return (
    <div>
      {/* ===== HERO (padrão do jogo, com as cores do clube) ===== */}
      <div className="hero" style={{ ['--team-1' as string]: timeAtual?.corPrimaria ?? '#1d4ed8', ['--team-2' as string]: timeAtual?.corSecundaria ?? '#0891b2' }}>
        <div className="hero-row">
          <div className="hero-badge"><span style={{ fontSize: '2.4rem' }}>💼</span></div>
          <div style={{ minWidth: 180, flex: 1 }}>
            <h1 className="hero-title">Carreira do Técnico</h1>
            <p className="hero-sub muted">
              {status.icone} {status.label} · {pais ? pais.nome : 'sem nacionalidade definida'}
              {timeAtual ? <> · no comando do <b>{timeAtual.nome}</b></> : null}
            </p>
            <div className="hero-chips">
              <span className="hero-chip">⭐ Reputação {reputacaoManager}/100</span>
              <span className="hero-chip">🏆 {titulosManager.length} título{titulosManager.length === 1 ? '' : 's'}</span>
              <span className="hero-chip">🏟️ {clubesComandados} clube{clubesComandados === 1 ? '' : 's'} comandado{clubesComandados === 1 ? '' : 's'}</span>
              <span className="hero-chip">📅 {historicoCarreira.length} temporada{historicoCarreira.length === 1 ? '' : 's'} concluída{historicoCarreira.length === 1 ? '' : 's'}</span>
            </div>
          </div>
          {timeAtual && !modoEspectador && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.5rem' }}>
              <Escudo src={timeAtual.escudo} nome={timeAtual.nome} cor1={timeAtual.corPrimaria} cor2={timeAtual.corSecundaria} size="xl" />
              <button
                className="btn-danger-cheia"
                style={{
                  padding: '0.35rem 0.75rem', fontSize: '0.74rem', fontWeight: 800, borderRadius: '6px',
                  background: '#dc2626', color: '#fff', border: 'none', cursor: 'pointer',
                  display: 'flex', alignItems: 'center', gap: '0.3rem', transition: 'background 0.2s',
                  boxShadow: '0 2px 4px rgba(0,0,0,0.15)'
                }}
                onClick={() => {
                  if (confirm('Tem certeza de que deseja se aposentar? Seu clube atual passará a ser comandado pela IA, você entrará no Modo Espectador e poderá voltar à ativa a qualquer momento.')) {
                    aposentarTecnico();
                  }
                }}
                title="Deixar o clube atual e entrar no Modo Espectador"
              >
                🧓 Aposentar-se
              </button>
            </div>
          )}
          <div className="subtabs" style={{ marginBottom: 0, background: 'rgba(255,255,255,0.14)', border: 'none' }}>
            <button className={tab === 'geral' ? 'active' : ''} onClick={() => setTab('geral')}>📊 Visão Geral</button>
            <button className={tab === 'historico' ? 'active' : ''} onClick={() => setTab('historico')}>🕑 Linha do Tempo</button>
            <button className={tab === 'trofeus' ? 'active' : ''} onClick={() => setTab('trofeus')}>🏆 Troféus</button>
          </div>
        </div>
      </div>

      {/* ===== VISÃO GERAL ===== */}
      {tab === 'geral' && (
        <>
          <div className="grid-auto" style={{ marginBottom: '1rem' }}>
            <StatTile icon="⭐" label="Reputação" value={`${reputacaoManager}/100`} accent={status.cor}
              sub={`${status.icone} ${status.label}`} spark={evolucao.valores.length > 1 ? evolucao.valores : undefined} />
            <StatTile icon="🎯" label="Clubes de olho em você" value={`OVR ≈ ${Math.round(overallAlvoDaReputacao(reputacaoManager))}`}
              sub="nível-alvo dos interessados" accent="var(--info)" />
            <StatTile icon="🏆" label="Títulos" value={titulosManager.length}
              sub={`${titulosMundiais} mundial · ${titulosContinentais} continental · ${titulosNacionais} nacional`} accent="#d97706" />
            <StatTile icon="🏟️" label="Trajetória" value={clubesComandados}
              sub={`clube${clubesComandados === 1 ? '' : 's'} em ${historicoCarreira.length} temporada${historicoCarreira.length === 1 ? '' : 's'}`} accent="#16a34a" />
          </div>

          <div className="carreira-grid">
            <div className="panel-card" style={{ margin: 0 }}>
              <div className="panel-head">
                <span className="ph-title"><span className="ph-ico">📈</span>Evolução da Reputação</span>
                <span className="ph-sub">fechamento de cada temporada</span>
              </div>
              <div className="panel-body">
                {evolucao.valores.length > 1 ? (
                  <LineChart
                    series={[{ name: 'Reputação', color: 'var(--primary)', values: evolucao.valores }]}
                    labels={evolucao.labels}
                    height={230}
                    yFormat={(v) => String(Math.round(v))}
                  />
                ) : (
                  <p className="muted" style={{ margin: 0, padding: '2rem 0', textAlign: 'center' }}>
                    Complete a primeira temporada para o gráfico da sua trajetória começar a ser traçado.
                  </p>
                )}
              </div>
            </div>

            <div className="panel-card" style={{ margin: 0 }}>
              <div className="panel-head"><span className="ph-title"><span className="ph-ico">⭐</span>Prestígio</span></div>
              <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
                <ProgressRing value={reputacaoManager} max={100} size={120} color={status.cor} label="reputação" />
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontWeight: 800, color: status.cor }}>{status.icone} {status.label}</div>
                  <small className="muted">
                    {reputacaoManager >= 80
                      ? 'Os gigantes do mundo disputam seu trabalho.'
                      : reputacaoManager >= 60
                        ? 'Clubes grandes já monitoram cada resultado seu.'
                        : reputacaoManager >= 40
                          ? 'Bons resultados abrem portas — continue entregando.'
                          : 'Prove seu valor: títulos e campanhas acima do esperado sobem sua reputação.'}
                  </small>
                </div>
                <div className="carreira-titulos-mini">
                  <span title="Mundiais">🌍 {titulosMundiais}</span>
                  <span title="Continentais">✈️ {titulosContinentais}</span>
                  <span title="Nacionais">🏆 {titulosNacionais}</span>
                  <span title="Estaduais">🎖️ {titulosEstaduais}</span>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ===== LINHA DO TEMPO ===== */}
      {tab === 'historico' && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>🕑 Linha do Tempo da Carreira</h2>
          {historicoCarreira.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>
              Nenhuma temporada concluída ainda — sua jornada é registrada aqui a cada virada de ano.
            </p>
          ) : (
            <div className="carreira-timeline">
              {[...historicoCarreira].sort((a, b) => b.ano - a.ano).map((h, i) => {
                const timeH = db.times.find((t) => t.id === h.timeId);
                const subiu = h.deltaReputacao > 0;
                const desceu = h.deltaReputacao < 0;
                return (
                  <div key={i} className="ct-linha">
                    <div className="ct-ano">
                      <span className="ct-ano-num">{h.ano}</span>
                      <span className={`ct-ano-delta ${subiu ? 'up' : desceu ? 'down' : ''}`}>
                        {subiu ? `▲ +${h.deltaReputacao}` : desceu ? `▼ ${h.deltaReputacao}` : '—'}
                      </span>
                    </div>
                    <div className="ct-corpo">
                      <div className="ct-cab">
                        {timeH && <Escudo src={timeH.escudo} nome={timeH.nome} cor1={timeH.corPrimaria} cor2={timeH.corSecundaria} />}
                        <b>{h.timeNome}</b>
                        <span className="ct-rep" title="Reputação ao fim da temporada">⭐ {h.reputacaoFinal}</span>
                      </div>
                      {h.titulos.length > 0 && (
                        <div className="flex wrap" style={{ gap: '0.3rem', margin: '0.1rem 0 0.35rem' }}>
                          {h.titulos.map((t, j) => (
                            <span key={j} className="tag" style={{ background: 'var(--grad-gold, #d97706)', color: '#fff' }}>🏆 {t}</span>
                          ))}
                        </div>
                      )}
                      <div className="flex wrap" style={{ gap: '0.3rem' }}>
                        {h.motivos.length === 0 && <span className="muted" style={{ fontSize: '0.78rem' }}>Temporada sem alterações de reputação.</span>}
                        {h.motivos.map((m, j) => {
                          const positivo = m.includes('+');
                          const negativo = m.includes('-');
                          return (
                            <span key={j} className="carreira-motivo" style={{
                              borderColor: positivo ? 'rgba(22,163,74,0.4)' : negativo ? 'rgba(220,38,38,0.4)' : 'var(--border)',
                              background: positivo ? 'rgba(22,163,74,0.07)' : negativo ? 'rgba(220,38,38,0.06)' : 'var(--surface-2)',
                              color: positivo ? '#15803d' : negativo ? '#b91c1c' : 'var(--text-secondary)',
                            }}>{m}</span>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ===== TROFÉUS ===== */}
      {tab === 'trofeus' && (
        titulosManager.length === 0 ? (
          <div className="card">
            <h2 style={{ marginTop: 0 }}>🏆 Sala de Troféus</h2>
            <p className="muted" style={{ margin: 0 }}>
              Galeria vazia — vença competições para construir seu legado. Títulos de nível mais alto
              (nacionais, continentais e, sobretudo, mundiais) catapultam sua reputação e atraem
              clubes gigantes.
            </p>
          </div>
        ) : (
          <>
            {/* 🏅 PALMARÉS — quantas vezes você venceu cada competição (quem ganhou mais). */}
            <div className="panel-card">
              <div className="panel-head">
                <span className="ph-title"><span className="ph-ico">🏅</span>Palmarés — Maiores Conquistas</span>
                <span className="ph-sub">{palmares.length} competiç{palmares.length === 1 ? 'ão' : 'ões'} · {titulosManager.length} título{titulosManager.length === 1 ? '' : 's'}</span>
              </div>
              <div className="panel-body">
                <div className="palmares">
                  {palmares.map((p, i) => {
                    const nivel = NIVEL_TITULO[Math.min(5, Math.max(1, p.nivel))];
                    return (
                      <div key={i} className="palm-row">
                        <span className="palm-rank">{i + 1}º</span>
                        <span className="palm-ico" title={nivel.label}>{nivel.icone}</span>
                        <span className="palm-nome">
                          {p.nome}
                          <small className="muted"> · {nivel.label} · {p.anos.join(', ')}</small>
                        </span>
                        <span className="palm-bar-wrap">
                          <span className="palm-bar" style={{ width: `${(p.anos.length / maxVitorias) * 100}%`, background: nivel.cor }} />
                        </span>
                        <span className="palm-count" style={{ color: nivel.cor }}>{p.anos.length}×</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Galeria cronológica de cada conquista */}
            <div className="panel-card">
              <div className="panel-head"><span className="ph-title"><span className="ph-ico">🏆</span>Estante de Troféus</span><span className="ph-sub">todas as conquistas</span></div>
              <div className="panel-body">
                <div className="carreira-trofeus">
                  {[...titulosManager].sort((a, b) => b.temporada - a.temporada || a.nivel - b.nivel).map((t, i) => {
                    const nivel = NIVEL_TITULO[Math.min(5, Math.max(1, t.nivel))];
                    const timeDoTitulo = db.times.find((x) => x.id === t.timeId);
                    return (
                      <div key={i} className="carreira-trofeu" style={{ ['--trofeu-cor' as string]: nivel.cor }}>
                        <div className="ct-icone">{nivel.icone}</div>
                        <div className="ct-nome">{t.nome}</div>
                        <div className="ct-meta">
                          <span className="tag" style={{ background: nivel.cor, color: '#fff' }}>{nivel.label}</span>
                          <span className="muted">{t.temporada}</span>
                        </div>
                        {timeDoTitulo && (
                          <div className="ct-clube">
                            <Escudo src={timeDoTitulo.escudo} nome={timeDoTitulo.nome} cor1={timeDoTitulo.corPrimaria} cor2={timeDoTitulo.corSecundaria} />
                            <span>{timeDoTitulo.apelido || timeDoTitulo.nome}</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </>
        )
      )}

      <style>{`
        .carreira-grid { display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(260px, 1fr); gap: 1rem; align-items: start; }
        @media (max-width: 900px) { .carreira-grid { grid-template-columns: 1fr; } }
        .carreira-titulos-mini { display: flex; gap: 0.8rem; font-size: 0.86rem; font-weight: 800; background: var(--surface-2); border: 1px solid var(--border-soft); border-radius: 999px; padding: 0.3rem 0.8rem; }
        .carreira-motivo { font-size: 0.72rem; font-weight: 600; border: 1px solid; border-radius: 6px; padding: 0.12rem 0.4rem; }
        .carreira-trofeus { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 0.85rem; }
        .carreira-trofeu {
          border: 1px solid var(--border); border-top: 4px solid var(--trofeu-cor); border-radius: var(--radius);
          background: var(--surface); box-shadow: var(--shadow-1); padding: 1rem 0.9rem; text-align: center;
          display: flex; flex-direction: column; gap: 0.45rem; align-items: center; transition: transform 0.15s, box-shadow 0.15s;
        }
        .carreira-trofeu:hover { transform: translateY(-2px); box-shadow: var(--shadow-2); }
        .ct-icone { font-size: 2.4rem; line-height: 1; }
        .ct-nome { font-weight: 800; font-size: 0.92rem; line-height: 1.2; }
        .ct-meta { display: flex; gap: 0.4rem; align-items: center; font-size: 0.74rem; }
        .ct-clube { display: flex; gap: 0.35rem; align-items: center; font-size: 0.74rem; color: var(--muted); font-weight: 600; }
        .palmares { display: flex; flex-direction: column; }
        .palm-row { display: grid; grid-template-columns: 2rem 1.6rem minmax(0, 1fr) 120px 2.6rem; gap: 0.6rem; align-items: center; padding: 0.5rem 0.2rem; border-bottom: 1px solid var(--border-soft); }
        .palm-row:last-child { border-bottom: none; }
        .palm-rank { font-weight: 900; color: var(--muted); text-align: center; }
        .palm-ico { font-size: 1.2rem; text-align: center; }
        .palm-nome { font-weight: 700; font-size: 0.86rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .palm-nome small { font-weight: 400; }
        .palm-bar-wrap { height: 10px; background: var(--surface-2); border-radius: 999px; overflow: hidden; }
        .palm-bar { display: block; height: 100%; border-radius: 999px; transition: width 0.4s ease; min-width: 6px; }
        .palm-count { font-weight: 900; font-size: 1rem; text-align: right; }
        @media (max-width: 640px) { .palm-row { grid-template-columns: 1.6rem 1.4rem minmax(0,1fr) 2.4rem; } .palm-bar-wrap { display: none; } }
        .carreira-timeline { display: flex; flex-direction: column; gap: 0.6rem; }
        .ct-linha { display: grid; grid-template-columns: 74px minmax(0, 1fr); gap: 0.75rem; align-items: stretch; }
        .ct-ano { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.2rem; background: var(--surface-2); border: 1px solid var(--border-soft); border-radius: var(--radius); padding: 0.4rem; }
        .ct-ano-num { font-weight: 900; font-size: 1.05rem; }
        .ct-ano-delta { font-size: 0.66rem; font-weight: 800; color: var(--muted); }
        .ct-ano-delta.up { color: #16a34a; }
        .ct-ano-delta.down { color: #dc2626; }
        .ct-corpo { border: 1px solid var(--border); border-radius: var(--radius); background: var(--surface); padding: 0.6rem 0.75rem; box-shadow: var(--shadow-1); }
        .ct-cab { display: flex; align-items: center; gap: 0.45rem; margin-bottom: 0.3rem; }
        .ct-cab .escudo { width: 22px; height: 22px; }
        .ct-rep { margin-left: auto; font-weight: 800; font-size: 0.82rem; color: var(--text-secondary); }
      `}</style>
    </div>
  );
}
