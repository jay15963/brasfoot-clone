import { useMemo, useState } from 'react';
import { useGameStore } from '../store/game';
import { useDatabaseStore } from '../store/database';
import { TIPOS_MENSAGEM, TIPO_MENSAGEM_INFO, type TipoMensagem } from '../types/domain';
import { formatData } from '../lib/format';

const TIPO_COR: Record<TipoMensagem, string> = {
  jogo: '#16a34a', transferencia: '#2563eb', contrato: '#7c3aed',
  financas: '#d97706', base: '#0891b2', diretoria: '#dc2626', noticia: '#6b7280',
};

/** Caixa de Entrada estilo FootSim: lista filtrável à esquerda, leitura à direita. */
export function CaixaEntrada() {
  const mensagens = useGameStore((s) => s.mensagens);
  const marcarLida = useGameStore((s) => s.marcarLida);
  const marcarTodasLidas = useGameStore((s) => s.marcarTodasLidas);
  const timeUsuarioId = useGameStore((s) => s.timeUsuarioId);
  const time = useDatabaseStore((s) => s.times.find((t) => t.id === timeUsuarioId));

  const [filtro, setFiltro] = useState<TipoMensagem | 'todas'>('todas');
  const [selecionadaId, setSelecionadaId] = useState<string | null>(null);

  const filtradas = useMemo(
    () => (filtro === 'todas' ? mensagens : mensagens.filter((m) => m.tipo === filtro)),
    [mensagens, filtro],
  );
  const naoLidas = mensagens.filter((m) => !m.lida).length;
  const selecionada = filtradas.find((m) => m.id === selecionadaId) ?? filtradas[0] ?? null;

  const contagens = useMemo(() => {
    const c: Record<string, { total: number; naoLidas: number }> = {};
    for (const t of TIPOS_MENSAGEM) c[t] = { total: 0, naoLidas: 0 };
    for (const m of mensagens) { c[m.tipo].total++; if (!m.lida) c[m.tipo].naoLidas++; }
    return c;
  }, [mensagens]);

  const abrir = (id: string) => { setSelecionadaId(id); marcarLida(id); };

  return (
    <div>
      {/* ===== HERO ===== */}
      <div className="hero" style={{ ['--team-1' as string]: time?.corPrimaria ?? '#1d4ed8', ['--team-2' as string]: time?.corSecundaria ?? '#0891b2' }}>
        <div className="hero-row">
          <div className="hero-badge"><span style={{ fontSize: '2.6rem' }}>✉️</span></div>
          <div style={{ minWidth: 180, flex: 1 }}>
            <h1 className="hero-title">Caixa de Entrada</h1>
            <p className="hero-sub muted">Notícias, transferências, finanças e comunicados da diretoria</p>
            <div className="hero-chips">
              <span className="hero-chip">📬 {mensagens.length} mensagens</span>
              {naoLidas > 0 && <span className="hero-chip" style={{ background: 'rgba(220,38,38,0.28)' }}>🔴 {naoLidas} não lida{naoLidas > 1 ? 's' : ''}</span>}
            </div>
          </div>
          <div className="hero-metrics">
            <button className="secondary" onClick={marcarTodasLidas} disabled={naoLidas === 0} style={{ alignSelf: 'center' }}>✓ Marcar todas lidas</button>
          </div>
        </div>
      </div>

      <div className="tab-pills">
        <button className={filtro === 'todas' ? 'active' : ''} onClick={() => setFiltro('todas')}>
          Todas {mensagens.length > 0 && <span className="pill-count">{mensagens.length}</span>}
        </button>
        {TIPOS_MENSAGEM.map((t) => (
          <button key={t} className={filtro === t ? 'active' : ''} onClick={() => setFiltro(t)}>
            {TIPO_MENSAGEM_INFO[t].icone} {TIPO_MENSAGEM_INFO[t].label}
            {contagens[t].naoLidas > 0 && <span className="pill-count danger">{contagens[t].naoLidas}</span>}
          </button>
        ))}
      </div>

      {filtradas.length === 0 ? (
        <div className="card"><p className="muted" style={{ margin: 0 }}>Nenhuma mensagem por aqui. Avance o tempo com "Continuar".</p></div>
      ) : (
        <div className="inbox-layout">
          <div className="inbox-list">
            {filtradas.map((m) => (
              <div key={m.id} className={`inbox-item ${m.lida ? '' : 'nao-lida'} ${selecionada?.id === m.id ? 'ativa' : ''}`} onClick={() => abrir(m.id)}>
                <span className="ii-dot" style={{ background: m.lida ? 'transparent' : TIPO_COR[m.tipo] }} />
                <span className="ii-ico" style={{ opacity: 1, color: TIPO_COR[m.tipo] }}>{TIPO_MENSAGEM_INFO[m.tipo].icone}</span>
                <div className="ii-body">
                  <div className="ii-titulo">{m.titulo}</div>
                  <div className="ii-corpo">{m.corpo}</div>
                </div>
                <span className="ii-data">{formatData(m.data)}</span>
              </div>
            ))}
          </div>
          <div className="inbox-detail">
            {selecionada ? (
              <>
                <div className="flex" style={{ gap: '0.6rem', alignItems: 'center', marginBottom: '0.5rem' }}>
                  <span style={{ width: 40, height: 40, borderRadius: 10, display: 'grid', placeItems: 'center', background: `${TIPO_COR[selecionada.tipo]}18`, fontSize: '1.3rem' }}>{TIPO_MENSAGEM_INFO[selecionada.tipo].icone}</span>
                  <h2 style={{ margin: 0 }}>{selecionada.titulo}</h2>
                </div>
                <div className="id-meta">
                  <span className="tag" style={{ background: TIPO_COR[selecionada.tipo], color: '#fff' }}>{TIPO_MENSAGEM_INFO[selecionada.tipo].label.toUpperCase()}</span>
                  <span className="muted">{formatData(selecionada.data)} · Temporada {selecionada.temporada}</span>
                </div>
                <div className="id-corpo">{selecionada.corpo}</div>
              </>
            ) : (
              <p className="muted">Selecione uma mensagem.</p>
            )}
          </div>
        </div>
      )}

      <style>{`
        .pill-count { display: inline-flex; align-items: center; justify-content: center; min-width: 16px; height: 16px; padding: 0 4px; margin-left: 4px; border-radius: 999px; font-size: 0.6rem; font-weight: 800; background: var(--surface-3); color: var(--text-secondary); }
        .tab-pills button.active .pill-count { background: rgba(255,255,255,0.25); color: #fff; }
        .pill-count.danger { background: var(--danger); color: #fff; }
      `}</style>
    </div>
  );
}
