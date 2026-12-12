import { useEffect, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useNavigate } from 'react-router-dom';
import { useDatabaseStore } from '../store/database';
import { useGameStore } from '../store/game';
import { SearchableSelect } from '../components/SearchableSelect';
import { TabelaTimesSelecao } from '../components/TabelaTimesSelecao';
import { TimeSelecaoCard } from '../components/TimeSelecaoCard';
import { IscStyles } from './IniciarCarreira';
import { overallAlvoDaReputacao, gerarSelecoesInteressadas } from '../engine/interesse';

export function ClubesInteressados() {
  const navigate = useNavigate();
  const { times, ligas, paises, selecoes } = useDatabaseStore(useShallow((s) => ({ times: s.times, ligas: s.ligas, paises: s.paises, selecoes: s.selecoes })));
  const {
    timeUsuarioId, titulosManager, clubesInteressados,
    nacionalidade, nacionalidadePendente, assumirClube, assumirSelecao, setNacionalidade, atualizarInteressados, regenerarInteressados, modoEspectador,
  } = useGameStore(useShallow((s) => ({
    timeUsuarioId: s.timeUsuarioId,
    titulosManager: s.titulosManager,
    clubesInteressados: s.clubesInteressados,
    nacionalidade: s.nacionalidade,
    nacionalidadePendente: s.nacionalidadePendente,
    assumirClube: s.assumirClube,
    assumirSelecao: s.assumirSelecao,
    setNacionalidade: s.setNacionalidade,
    atualizarInteressados: s.atualizarInteressados,
    regenerarInteressados: s.regenerarInteressados,
    modoEspectador: s.modoEspectador,
  })));

  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [cheatAberto, setCheatAberto] = useState(false);
  const [cheatValue, setCheatValue] = useState<string | null>(null);

  // Se a lista estiver vazia (save antigo antes do sistema, ou store recém-hidratado), gera. Depende
  // de timeUsuarioId para rodar quando o IndexedDB termina de hidratar (reload cai aqui null → id).
  useEffect(() => {
    if (timeUsuarioId && clubesInteressados.length === 0) atualizarInteressados();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeUsuarioId]);

  const reputacao = useGameStore((s) => s.reputacaoManager);
  const time = times.find((t) => t.id === timeUsuarioId);
  // 🏳️ Federações interessadas (derivado — recalcula com a reputação; sem persistência).
  const selecoesInteressadas = useMemo(
    () => gerarSelecoesInteressadas({ reputacao, nacionalidade, timeAtualId: timeUsuarioId }, selecoes)
      .map((id) => selecoes.find((s) => s.id === id))
      .filter((s): s is NonNullable<typeof s> => !!s),
    [reputacao, nacionalidade, timeUsuarioId, selecoes],
  );
  const opcoesPaises = useMemo(
    () => paises.map((p) => ({ value: p.id, label: p.nome, hint: p.continente })).sort((a, b) => a.label.localeCompare(b.label)),
    [paises],
  );
  const opcoesTimes = useMemo(
    () => times.map((t) => ({ value: t.id, label: t.nome, hint: paises.find((p) => p.id === t.paisId)?.nome ?? '' })).sort((a, b) => a.label.localeCompare(b.label)),
    [times, paises],
  );
  const nacNome = (id: string | null) => (id ? paises.find((p) => p.id === id)?.nome ?? '—' : 'Sem preferência');

  if (modoEspectador) {
    return <div className="card"><p className="muted">Disponível apenas no modo carreira.</p></div>;
  }

  const assumir = (id: string) => {
    if (id === timeUsuarioId) return;
    const nome = times.find((t) => t.id === id)?.nome ?? 'clube';
    const msg = timeUsuarioId
      ? `Assumir o comando do ${nome}? Você herda a temporada em andamento e seu clube atual passa a ser controlado pela IA.`
      : `Assumir o comando do ${nome}? Você herdará a campanha em andamento e voltará à ativa.`;
    if (!confirm(msg)) return;
    assumirClube(id);
    setSelecionado(null);
    navigate('/escritorio');
  };

  return (
    <div>
      {/* Hero com a cor do time */}
      <div className="hero" style={{ ['--team-1' as string]: time?.corPrimaria ?? '#1d4ed8', ['--team-2' as string]: time?.corSecundaria ?? '#0891b2' }}>
        <div className="hero-row">
          <div className="hero-badge"><span style={{ fontSize: '2.4rem' }}>📨</span></div>
          <div style={{ minWidth: 180, flex: 1 }}>
            <h1 className="hero-title">Clubes Interessados</h1>
            <p className="hero-sub muted">Clubes de olho no seu trabalho — a lista se renova a cada mês conforme seu desempenho</p>
            <div className="hero-chips">
              <span className="hero-chip">⭐ Reputação {reputacao}/100</span>
              <span className="hero-chip">🎯 Nível-alvo dos clubes ≈ OVR {Math.round(overallAlvoDaReputacao(reputacao))}</span>
              <span className="hero-chip">🏆 {titulosManager.length} título(s)</span>
            </div>
          </div>
        </div>
      </div>

      {/* Nacionalidade */}
      <div className="card">
        <div className="flex between wrap" style={{ gap: '1rem', alignItems: 'flex-end' }}>
          <div style={{ flex: 1, minWidth: 240 }}>
            <label style={{ display: 'block', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--muted)', fontWeight: 700, marginBottom: '0.35rem', letterSpacing: '0.5px' }}>
              🌍 Nacionalidade — atual: <b style={{ color: 'var(--text)' }}>{nacNome(nacionalidade)}</b>
              {nacionalidadePendente && nacionalidadePendente !== nacionalidade && (
                <span style={{ color: 'var(--accent-dark)' }}> · naturalizando para {nacNome(nacionalidadePendente)} (vale na próxima temporada)</span>
              )}
            </label>
            <div style={{ maxWidth: 420 }}>
              <SearchableSelect
                options={opcoesPaises}
                value={nacionalidadePendente ?? nacionalidade}
                onChange={(v) => setNacionalidade(v, false)}
                placeholder="Sem preferência de nacionalidade"
              />
            </div>
          </div>
          <div className="flex wrap" style={{ gap: '0.5rem' }}>
            <button className="secondary" onClick={() => { regenerarInteressados(true); setSelecionado(null); }} title="Gerar novamente a lista de clubes interessados">
              🔄 Cheat: gerar propostas
            </button>
            <button className={`secondary${cheatAberto ? ' active' : ''}`} onClick={() => setCheatAberto((v) => !v)} title="Assumir qualquer clube do mundo">
              🃏 Cheat: qualquer clube
            </button>
          </div>
        </div>

        {cheatAberto && (
          <div style={{ marginTop: '0.75rem', padding: '0.75rem', background: 'var(--surface-2)', border: '1px dashed var(--accent)', borderRadius: 'var(--radius)' }}>
            <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, marginBottom: '0.35rem' }}>Buscar e assumir qualquer clube (ignora o sistema de interesse)</label>
            <div style={{ maxWidth: 460 }}>
              <SearchableSelect
                options={opcoesTimes}
                value={cheatValue}
                onChange={(v) => { setCheatValue(v); setSelecionado(v); }}
                placeholder="Pesquisar clube por nome..."
              />
            </div>
          </div>
        )}
      </div>

      {/* 🏳️ Seleções interessadas — travadas pela reputação; nunca clube e seleção ao mesmo tempo. */}
      {selecoesInteressadas.length > 0 && (
        <div className="card">
          <div className="section-title" style={{ margin: '0 0 0.5rem' }}>🏳️ Federações de olho em você</div>
          <p className="muted" style={{ margin: '0 0 0.75rem', fontSize: '0.82rem' }}>
            Assumir uma seleção significa <strong>largar o clube</strong> — técnico de seleção não comanda clube.
          </p>
          <div className="flex wrap" style={{ gap: '0.6rem' }}>
            {selecoesInteressadas.map((sel) => (
              <div key={sel.id} className="flex wrap" style={{ gap: '0.5rem', alignItems: 'center', padding: '0.5rem 0.65rem', background: 'var(--surface-2)', borderRadius: 'var(--radius)', border: sel.id === timeUsuarioId ? '1px solid var(--accent)' : '1px solid transparent', maxWidth: '100%' }}>
                {sel.escudo?.startsWith('http')
                  ? <img src={sel.escudo} alt="" style={{ width: 26, height: 18, objectFit: 'cover', borderRadius: 2 }} />
                  : <span style={{ fontSize: '1.1rem' }}>🏳️</span>}
                <div>
                  <div style={{ fontWeight: 700, lineHeight: 1.1 }}>{sel.nome}</div>
                  <small className="muted">Seleção · OVR {sel.overall}</small>
                </div>
                <button
                  className="secondary"
                  disabled={sel.id === timeUsuarioId}
                  onClick={() => {
                    if (sel.id === timeUsuarioId) return;
                    if (!confirm(`Assumir a Seleção de ${sel.nome}? Você deixará o comando do clube atual (a IA assume) — técnico de seleção não comanda clube.`)) return;
                    assumirSelecao(sel.id);
                    navigate('/selecao');
                  }}
                >{sel.id === timeUsuarioId ? '✔ Comando atual' : '🏳️ Assumir seleção'}</button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="isc-grid">
        <div>
          <div className="section-title" style={{ margin: '0 0 0.5rem' }}>📨 {clubesInteressados.length} clubes interessados em você</div>
          <TabelaTimesSelecao timeIds={clubesInteressados} selecionado={selecionado} onSelect={(id) => { setSelecionado(id); setCheatValue(null); }} />
        </div>
        <div>
          <TimeSelecaoCard
            timeId={selecionado}
            ligas={ligas}
            onAssumir={assumir}
            assumirLabel={selecionado === timeUsuarioId ? '✔ Clube atual' : '✅ Assumir este clube'}
            assumirDisabled={selecionado === timeUsuarioId}
          />
        </div>
      </div>
      <IscStyles />
    </div>
  );
}
