import { useState, useMemo, useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useDatabaseStore } from '../store/database';
import { useGameStore } from '../store/game';
import { Escudo } from '../components/Escudo';
import { Modal } from '../components/Modal';
import { CompeticaoEstagios } from '../components/CompeticaoEstagios';
import { ClassificacaoGeralModal } from '../components/ClassificacaoGeralModal';
import type { HistoricoTemporada } from '../types/domain';

export function Tabela() {
  const { times, selecoes, ligas } = useDatabaseStore(useShallow((s) => ({ times: s.times, selecoes: s.selecoes, ligas: s.ligas })));
  const { ligaUsuarioId, partidas, timeUsuarioId } = useGameStore(useShallow((s) => ({ ligaUsuarioId: s.ligaUsuarioId, partidas: s.partidas, timeUsuarioId: s.timeUsuarioId })));
  const [showHist, setShowHist] = useState(false);
  const [showGeral, setShowGeral] = useState(false);
  const [showTitulos, setShowTitulos] = useState(false);

  const tamanhosOrdenados = ['Mundial', 'Intercontinental', 'Continental', 'Nacional', 'Estadual'];
  const ligasOrdenadas = useMemo(() => {
    return [...ligas].sort((a, b) => {
      // 1. Categoria (tamanho)
      const idxA = tamanhosOrdenados.indexOf(a.tamanho);
      const idxB = tamanhosOrdenados.indexOf(b.tamanho);
      if (idxA !== idxB) return idxA - idxB;

      // 2. Nível
      if (a.nivel !== b.nivel) return a.nivel - b.nivel;

      // 3. Divisão
      if (a.divisao !== b.divisao) return a.divisao - b.divisao;

      // 4. Ordem alfabética
      return a.nome.localeCompare(b.nome);
    });
  }, [ligas]);

  const [selectedLigaId, setSelectedLigaId] = useState(() => {
    return ligaUsuarioId || (ligasOrdenadas[0]?.id ?? '');
  });
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (ligaUsuarioId) {
      setSelectedLigaId(ligaUsuarioId);
    }
  }, [ligaUsuarioId]);

  const ligasFiltradas = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return ligasOrdenadas;
    return ligasOrdenadas.filter((l) => l.nome.toLowerCase().includes(q));
  }, [ligasOrdenadas, searchQuery]);

  const liga = ligas.find((l) => l.id === selectedLigaId) || ligasOrdenadas[0];

  // Hook antes do return antecipado: senão a ordem dos hooks muda quando as ligas terminam de carregar.
  const poolTimes = useMemo(() => {
    return liga?.competicaoSelecoes ? selecoes : times;
  }, [liga, times, selecoes]);

  if (!liga) return <div className="card">Nenhuma liga encontrada.</div>;

  const zonas = liga.zonasClassificacao ?? [];

  const nivelGrad: Record<number, string> = {
    1: 'linear-gradient(115deg,#b45309,#78350f)', 2: 'linear-gradient(115deg,#b91c1c,#7f1d1d)',
    3: 'linear-gradient(115deg,#15803d,#14532d)', 4: 'linear-gradient(115deg,#1d4ed8,#1e3a8a)',
    5: 'linear-gradient(115deg,#4b5563,#1f2937)',
  };

  return (
    <div>
      {/* ===== HERO da competição ===== */}
      <div className="hero" style={{ background: nivelGrad[liga.nivel] ?? undefined }}>
        <div className="hero-row">
          <div className="hero-badge"><span style={{ fontSize: '2.4rem' }}>🏆</span></div>
          <div style={{ minWidth: 180, flex: 1 }}>
            <h1 className="hero-title">{liga.nome}</h1>
            <p className="hero-sub muted">Central de competições · acompanhe tabelas, chaves e classificação</p>
            <div className="hero-chips">
              <span className="hero-chip">N{liga.nivel}</span>
              <span className="hero-chip">{liga.tamanho}</span>
              <span className="hero-chip">{(liga.tipoCompeticao ?? 'liga') === 'copa' ? 'Copa' : 'Liga'}</span>
              <span className="hero-chip">{liga.divisao}ª Divisão</span>
              <span className="hero-chip">🛡️ {liga.timesIds.length} clubes</span>
            </div>
          </div>
          <div className="flex wrap" style={{ gap: '0.4rem' }}>
            <button className="secondary" onClick={() => setShowGeral(true)}>📋 Classificação Geral</button>
            <button className="secondary" onClick={() => setShowHist(true)}>📚 Histórico</button>
            <button className="secondary" onClick={() => setShowTitulos(true)}>🏆 Títulos</button>
          </div>
        </div>
      </div>

      {isOpen && (
        <div
          style={{ position: 'fixed', inset: 0, zIndex: 130, cursor: 'default' }}
          onClick={() => setIsOpen(false)}
        />
      )}

      <div className="custom-dropdown-container">
        <style>{`
          .custom-dropdown-container {
            position: relative;
            width: 100%;
            max-width: 450px;
            margin-bottom: 1.25rem;
            z-index: 140;
          }
          .dropdown-trigger {
            width: 100%;
            padding: 0.65rem 1rem;
            background: var(--surface);
            border: 1px solid var(--border);
            border-radius: var(--radius);
            color: var(--text);
            font-weight: 700;
            text-align: left;
            display: flex;
            justify-content: space-between;
            align-items: center;
            cursor: pointer;
            transition: border-color 0.2s;
            font-size: 0.9rem;
          }
          .dropdown-trigger:hover {
            border-color: var(--primary);
            background: var(--surface-hover);
          }
          .dropdown-panel {
            position: absolute;
            top: 100%;
            left: 0;
            right: 0;
            z-index: 150;
            margin-top: 0.35rem;
            background: var(--surface);
            border: 1px solid var(--border);
            border-radius: var(--radius);
            box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5);
            max-height: 350px;
            display: flex;
            flex-direction: column;
            animation: fadeInDropdown 0.15s ease-out;
          }
          @keyframes fadeInDropdown {
            from { opacity: 0; transform: translateY(-5px); }
            to { opacity: 1; transform: translateY(0); }
          }
          .dropdown-search-wrapper {
            padding: 0.6rem;
            border-bottom: 1px solid var(--border-soft);
            background: var(--surface-2);
          }
          .dropdown-search-input {
            width: 100%;
            padding: 0.5rem 0.75rem;
            background: var(--bg);
            border: 1px solid var(--border-soft);
            border-radius: 4px;
            color: var(--text);
            font-size: 0.85rem;
          }
          .dropdown-search-input:focus {
            border-color: var(--primary);
            outline: none;
          }
          .dropdown-options-list {
            overflow-y: auto;
            flex: 1;
            max-height: 280px;
          }
          .dropdown-option {
            padding: 0.6rem 1rem;
            cursor: pointer;
            font-size: 0.85rem;
            display: flex;
            justify-content: space-between;
            align-items: center;
            color: var(--text);
            transition: background 0.15s;
          }
          .dropdown-option:hover {
            background: rgba(37, 99, 235, 0.08);
            color: var(--primary);
          }
          .dropdown-option.selected {
            background: var(--primary);
            color: #fff;
            font-weight: 700;
          }
          .dropdown-option-meta {
            font-size: 0.72rem;
            color: var(--muted);
          }
          .dropdown-option.selected .dropdown-option-meta {
            color: rgba(255, 255, 255, 0.75);
          }
        `}</style>
        
        <label style={{ display: 'block', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--muted)', fontWeight: 700, marginBottom: '0.35rem', letterSpacing: '0.5px' }}>Selecionar Campeonato</label>
        <button className="dropdown-trigger" onClick={() => setIsOpen(!isOpen)}>
          <span>{liga ? `${liga.nome} (${liga.tamanho} · N${liga.nivel} · Div ${liga.divisao})` : 'Selecione uma liga...'}</span>
          <span>{isOpen ? '▲' : '▼'}</span>
        </button>

        {isOpen && (
          <div className="dropdown-panel">
            <div className="dropdown-search-wrapper">
              <input
                type="text"
                placeholder="Buscar campeonato por nome..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="dropdown-search-input"
                autoFocus
              />
            </div>
            <div className="dropdown-options-list">
              {ligasFiltradas.map((l) => {
                const isSel = l.id === selectedLigaId;
                return (
                  <div
                    key={l.id}
                    className={`dropdown-option ${isSel ? 'selected' : ''}`}
                    onClick={() => {
                      setSelectedLigaId(l.id);
                      setIsOpen(false);
                      setSearchQuery('');
                    }}
                  >
                    <span>{l.nome}</span>
                    <span className="dropdown-option-meta">
                      {l.tamanho} · N{l.nivel} · Div {l.divisao}
                    </span>
                  </div>
                );
              })}
              {ligasFiltradas.length === 0 && (
                <div style={{ padding: '1rem', textAlign: 'center', color: 'var(--muted)', fontSize: '0.82rem' }}>
                  Nenhum campeonato encontrado
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Tabelas / chaves da competição */}
      <div className="card">
        <CompeticaoEstagios liga={liga} partidas={partidas} times={poolTimes} timeUsuarioId={timeUsuarioId} />
      </div>

      {zonas.length > 0 && (
        <div className="card">
          <div className="section-title">Zonas de Classificação</div>
          <div className="flex wrap" style={{ gap: '0.5rem' }}>
            {zonas.map((z) => (
              <span key={z.id} className="chip" style={{ boxShadow: `inset 0 0 0 1px ${z.cor}` }}>
                <span style={{ width: 10, height: 10, borderRadius: 3, background: z.cor, display: 'inline-block' }} />
                {z.nome} ({z.posicaoInicio}º–{z.posicaoFim}º)
              </span>
            ))}
          </div>
        </div>
      )}

      <HistoricoCampeonatoModal
        open={showHist}
        onClose={() => setShowHist(false)}
        ligaId={liga.id}
        ligaNome={liga.nome}
      />

      <ClassificacaoGeralModal
        open={showGeral}
        onClose={() => setShowGeral(false)}
        liga={liga}
        partidas={partidas}
        times={poolTimes}
        timeUsuarioId={timeUsuarioId}
      />

      <TitulosModal
        open={showTitulos}
        onClose={() => setShowTitulos(false)}
        ligaId={liga.id}
        ligaNome={liga.nome}
      />
    </div>
  );
}

/** Galeria de títulos da competição: campeões, nº de conquistas e anos (expansível por time). */
function TitulosModal({
  open,
  onClose,
  ligaId,
  ligaNome,
}: {
  open: boolean;
  onClose: () => void;
  ligaId: string;
  ligaNome: string;
}) {
  const liga = useDatabaseStore((s) => s.ligas.find((l) => l.id === ligaId));
  const times = useDatabaseStore((s) => s.times);
  const selecoes = useDatabaseStore((s) => s.selecoes);
  const poolTimes = useMemo(() => {
    return liga?.competicaoSelecoes ? selecoes : times;
  }, [liga, times, selecoes]);
  const historico = useGameStore((s) => s.historico);
  const [expandido, setExpandido] = useState<string | null>(null);

  const campeoes = useMemo(() => {
    const mapa = new Map<string, number[]>();
    historico
      .filter((h) => h.ligaId === ligaId && !h.cancelada && h.campeaoId)
      .forEach((h) => {
        const arr = mapa.get(h.campeaoId!) ?? [];
        arr.push(h.temporada);
        mapa.set(h.campeaoId!, arr);
      });
    return [...mapa.entries()]
      .map(([timeId, anos]) => ({ timeId, anos: anos.sort((a, b) => a - b), total: anos.length }))
      .sort((a, b) => b.total - a.total || (a.anos[0] ?? 0) - (b.anos[0] ?? 0));
  }, [historico, ligaId]);

  return (
    <Modal open={open} onClose={onClose} title={`🏆 Títulos — ${ligaNome}`} size="lg">
      {campeoes.length === 0 ? (
        <p className="muted" style={{ textAlign: 'center', padding: '2rem' }}>
          Nenhum campeão registrado ainda. Os títulos são gravados ao virar a temporada.
        </p>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: 40 }}>#</th>
                <th>Clube</th>
                <th style={{ textAlign: 'center' }}>Títulos</th>
                <th>Anos</th>
              </tr>
            </thead>
            <tbody>
              {campeoes.map((c, i) => {
                const t = poolTimes.find((x) => x.id === c.timeId);
                const aberto = expandido === c.timeId;
                return (
                  <tr
                    key={c.timeId}
                    style={{ cursor: 'pointer' }}
                    onClick={() => setExpandido(aberto ? null : c.timeId)}
                  >
                    <td style={{ fontWeight: 800 }}>{i + 1}</td>
                    <td>
                      <div className="flex" style={{ gap: '0.45rem', alignItems: 'center' }}>
                        {t && <Escudo src={t.escudo} nome={t.nome} cor1={t.corPrimaria} cor2={t.corSecundaria} />}
                        <strong>{t?.nome ?? c.timeId}</strong>
                        <span className="muted" style={{ fontSize: '0.72rem' }}>{aberto ? '▲' : '▼'}</span>
                      </div>
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <span className="titulo-count">🏆 {c.total}</span>
                    </td>
                    <td>
                      {aberto ? (
                        <div className="flex wrap" style={{ gap: '0.3rem' }}>
                          {c.anos.map((ano) => (
                            <span key={ano} className="tag" style={{ background: 'var(--grad-gold)', color: '#422006', fontWeight: 800 }}>{ano}</span>
                          ))}
                        </div>
                      ) : (
                        <span className="muted" style={{ fontSize: '0.8rem' }}>
                          {c.anos.length <= 4 ? c.anos.join(', ') : `${c.anos.slice(0, 3).join(', ')} +${c.anos.length - 3}`}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}

function HistoricoCampeonatoModal({
  open,
  onClose,
  ligaId,
  ligaNome,
}: {
  open: boolean;
  onClose: () => void;
  ligaId: string;
  ligaNome: string;
}) {
  const liga = useDatabaseStore((s) => s.ligas.find((l) => l.id === ligaId));
  const times = useDatabaseStore((s) => s.times);
  const selecoes = useDatabaseStore((s) => s.selecoes);
  const poolTimes = useMemo(() => {
    return liga?.competicaoSelecoes ? selecoes : times;
  }, [liga, times, selecoes]);
  const historico = useGameStore((s) => s.historico);
  const [selecionada, setSelecionada] = useState<HistoricoTemporada | null>(null);

  const temporadas = useMemo(
    () => historico.filter((h) => h.ligaId === ligaId).sort((a, b) => b.temporada - a.temporada),
    [historico, ligaId],
  );

  const nomeTime = (id: string | null) => (id ? poolTimes.find((t) => t.id === id)?.nome ?? '—' : '—');

  return (
    <Modal open={open} onClose={onClose} title={`Histórico — ${ligaNome}`} size="xl">
      {!selecionada ? (
        temporadas.length === 0 ? (
          <p className="muted" style={{ textAlign: 'center', padding: '2rem' }}>
            Nenhuma temporada concluída ainda. O histórico é registrado ao virar a temporada.
          </p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Temporada</th>
                  <th>🏆 Campeão</th>
                  <th>🥈 Vice</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {temporadas.map((h) => {
                  const camp = h.campeaoId ? poolTimes.find((t) => t.id === h.campeaoId) : null;
                  const vice = h.viceId ? poolTimes.find((t) => t.id === h.viceId) : null;
                  if (h.cancelada) {
                    return (
                      <tr key={h.temporada} style={{ opacity: 0.7 }}>
                        <td style={{ fontWeight: 800 }}>{h.temporada}</td>
                        <td colSpan={3}>
                          <span className="tag" style={{ background: 'var(--danger)', color: '#fff' }}>🚫 Cancelada</span>
                          <span className="muted" style={{ marginLeft: '0.5rem', fontSize: '0.82rem' }}>Times insuficientes para iniciar.</span>
                        </td>
                      </tr>
                    );
                  }
                  return (
                    <tr key={h.temporada} style={{ cursor: 'pointer' }} onClick={() => setSelecionada(h)}>
                      <td style={{ fontWeight: 800 }}>{h.temporada}</td>
                      <td>
                        <div className="flex" style={{ gap: '0.4rem', alignItems: 'center' }}>
                          {camp && <Escudo src={camp.escudo} nome={camp.nome} cor1={camp.corPrimaria} cor2={camp.corSecundaria} />}
                          <strong>{nomeTime(h.campeaoId)}</strong>
                        </div>
                      </td>
                      <td>
                        <div className="flex" style={{ gap: '0.4rem', alignItems: 'center' }}>
                          {vice && <Escudo src={vice.escudo} nome={vice.nome} cor1={vice.corPrimaria} cor2={vice.corSecundaria} />}
                          {nomeTime(h.viceId)}
                        </div>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button className="ghost action-btn">Ver tabela →</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      ) : (
        <div>
          <div className="flex between wrap" style={{ marginBottom: '0.75rem' }}>
            <button className="ghost" onClick={() => setSelecionada(null)}>← Voltar</button>
            <strong style={{ fontSize: '1.05rem' }}>Temporada {selecionada.temporada}</strong>
          </div>
          {(selecionada.zonas ?? []).length > 0 && (
            <div className="flex wrap" style={{ gap: '0.4rem', marginBottom: '0.6rem' }}>
              {selecionada.zonas.map((z) => (
                <span key={z.id} className="chip" style={{ boxShadow: `inset 0 0 0 1px ${z.cor}` }}>
                  <span style={{ width: 9, height: 9, borderRadius: 3, background: z.cor, display: 'inline-block' }} />
                  {z.nome}
                </span>
              ))}
            </div>
          )}
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ width: 40 }}>#</th>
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
                {selecionada.classificacao.map((linha) => {
                  const t = poolTimes.find((x) => x.id === linha.timeId);
                  const z = (selecionada.zonas ?? []).find(
                    (zz) => linha.posicao >= zz.posicaoInicio && linha.posicao <= zz.posicaoFim,
                  );
                  return (
                    <tr key={linha.timeId}>
                      <td style={{ borderLeft: `4px solid ${z?.cor ?? 'transparent'}`, paddingLeft: 10, fontWeight: 700 }}>
                        {linha.posicao}
                      </td>
                      <td>
                        <div className="flex" style={{ gap: '0.45rem', alignItems: 'center' }}>
                          {t && <Escudo src={t.escudo} nome={t.nome} cor1={t.corPrimaria} cor2={t.corSecundaria} />}
                          <span style={{ fontWeight: 600 }}>{t?.nome ?? linha.timeId}</span>
                        </div>
                      </td>
                      <td style={{ textAlign: 'center' }}><strong style={{ color: 'var(--accent)' }}>{linha.pontos}</strong></td>
                      <td style={{ textAlign: 'center' }}>{linha.jogos}</td>
                      <td style={{ textAlign: 'center' }}>{linha.vitorias}</td>
                      <td style={{ textAlign: 'center' }}>{linha.empates}</td>
                      <td style={{ textAlign: 'center' }}>{linha.derrotas}</td>
                      <td style={{ textAlign: 'center', fontWeight: 600 }}>{linha.saldo > 0 ? '+' : ''}{linha.saldo}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Modal>
  );
}
