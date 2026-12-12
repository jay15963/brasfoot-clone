import { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useShallow } from 'zustand/react/shallow';
import { useDatabaseStore } from '../store/database';
import { useGameStore } from '../store/game';
import { useAvancoStore, avancarComProgresso } from '../store/avanco';
import { Escudo } from '../components/Escudo';
import { SearchableSelect } from '../components/SearchableSelect';
import { nomeMes, fromISO, toISO, faseDoMes, nomeFase } from '../engine/datas';
import { preverFasesFuturas, type FasePrevista } from '../engine/previsao';
import type { Partida } from '../types/domain';
import { MAX_AMISTOSOS_TEMPORADA } from '../types/domain';

const DOW_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export function Calendario() {
  const { times, ligas, selecoes } = useDatabaseStore(useShallow((s) => ({ times: s.times, ligas: s.ligas, selecoes: s.selecoes })));
  const { partidas, timeUsuarioId, dataAtual, temporadaAtual, modoEspectador, agendarAmistoso, cancelarAmistoso } = useGameStore(useShallow((s) => ({ partidas: s.partidas, timeUsuarioId: s.timeUsuarioId, dataAtual: s.dataAtual, temporadaAtual: s.temporadaAtual, modoEspectador: s.modoEspectador, agendarAmistoso: s.agendarAmistoso, cancelarAmistoso: s.cancelarAmistoso })));
  const avancoRodando = useAvancoStore((s) => s.rodando);

  const hoje = fromISO(dataAtual);
  const [searchParams, setSearchParams] = useSearchParams();
  const queryAba = searchParams.get('aba') as 'calendario' | 'jogos';
  const abaAgenda = queryAba && ['calendario', 'jogos'].includes(queryAba) ? queryAba : 'calendario';
  const setAbaAgenda = (novaAba: 'calendario' | 'jogos') => {
    setSearchParams((prev) => {
      const copy = new URLSearchParams(prev);
      copy.set('aba', novaAba);
      return copy;
    });
  };
  const [ano, setAno] = useState(hoje.getFullYear());
  const [mes, setMes] = useState(hoje.getMonth());
  const [selectedDate, setSelectedDate] = useState(dataAtual);
  
  // Inclui seleções no índice (amistoso pode ser seleção × seleção — o adversário precisa resolver).
  const timesPorId = useMemo(() => new Map([...times, ...selecoes].map((t) => [t.id, t])), [times, selecoes]);
  const ligasPorId = useMemo(() => new Map(ligas.map((l) => [l.id, l])), [ligas]);

  // 🤝 Amistosos: o usuário comanda um time? Adversários = clubes (clube) ou seleções (seleção).
  const comandaSelecao = selecoes.some((s) => s.id === timeUsuarioId);
  const meuTime = timesPorId.get(timeUsuarioId ?? '');
  const anoSel = Number(selectedDate.slice(0, 4));
  const amistososNaTemporada = useMemo(
    () => partidas.filter(
      (p) => p.amistoso && !p.jogada && (p.mandanteId === timeUsuarioId || p.visitanteId === timeUsuarioId) &&
        p.data != null && p.data.slice(0, 4) === String(anoSel),
    ).length,
    [partidas, timeUsuarioId, anoSel],
  );
  const opcoesAdversario = useMemo(() => {
    const pool = comandaSelecao ? selecoes : times;
    return pool
      .filter((t) => t.id !== timeUsuarioId)
      .map((t) => ({ value: t.id, label: t.nome, hint: comandaSelecao ? 'Seleção' : (t.apelido || undefined) }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [comandaSelecao, selecoes, times, timeUsuarioId]);
  const [advAmistoso, setAdvAmistoso] = useState<string | null>(null);
  const [amistosoMsg, setAmistosoMsg] = useState<string | null>(null);
  const meuJogoNoDiaSel = partidas.some(
    (p) => !p.jogada && p.data === selectedDate && (p.mandanteId === timeUsuarioId || p.visitanteId === timeUsuarioId),
  );
  const diaLivreFuturo = !!timeUsuarioId && !modoEspectador && selectedDate > dataAtual && !meuJogoNoDiaSel;

  // Previsão de fases mata-mata futuras do meu time (placeholders no calendário e na lista de jogos).
  const previsoes = useMemo(
    // Durante a simulação (avanço de tempo) NÃO recalcula previsões — evita travar a cada quadro.
    () => (timeUsuarioId && !avancoRodando ? preverFasesFuturas(ligas, partidas, times, timeUsuarioId, dataAtual) : []),
    [ligas, partidas, times, timeUsuarioId, dataAtual, avancoRodando],
  );
  const previsoesPorData = useMemo(() => {
    const m = new Map<string, { faseNome: string; ligaNome: string; nivel: number }[]>();
    previsoes.forEach((f) => {
      if (!m.has(f.data)) m.set(f.data, []);
      m.get(f.data)!.push({ faseNome: f.faseNome, ligaNome: f.ligaNome, nivel: f.nivel });
    });
    return m;
  }, [previsoes]);

  // Sort leagues according to criteria
  const tamanhosOrdenados = ['Mundial', 'Intercontinental', 'Continental', 'Nacional', 'Estadual'];
  const ligasOrdenadas = useMemo(() => {
    return [...ligas].sort((a, b) => {
      const idxA = tamanhosOrdenados.indexOf(a.tamanho);
      const idxB = tamanhosOrdenados.indexOf(b.tamanho);
      if (idxA !== idxB) return idxA - idxB;

      if (a.nivel !== b.nivel) return a.nivel - b.nivel;
      if (a.divisao !== b.divisao) return a.divisao - b.divisao;
      return a.nome.localeCompare(b.nome);
    });
  }, [ligas]);

  // Selected view: 'meu-time' or ligaId
  const [selectedView, setSelectedView] = useState(() => {
    return timeUsuarioId ? 'meu-time' : (ligasOrdenadas[0]?.id ?? '');
  });
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const ligasFiltradas = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return ligasOrdenadas;
    return ligasOrdenadas.filter((l) => l.nome.toLowerCase().includes(q));
  }, [ligasOrdenadas, searchQuery]);

  // Update selectedView when timeUsuarioId changes
  useEffect(() => {
    if (timeUsuarioId) {
      setSelectedView('meu-time');
    } else if (ligasOrdenadas.length > 0) {
      setSelectedView(ligasOrdenadas[0].id);
    }
  }, [timeUsuarioId, ligasOrdenadas]);

  // Modo carreira: é possível "simular até" uma data FUTURA (via botão no Centro de Partidas).
  // O clique no dia apenas SELECIONA/visualiza — a simulação fica só no botão dedicado.
  const podeSimularAte = (data: string) =>
    !!timeUsuarioId && data > dataAtual && !avancoRodando;
  // Simula até a data (auto-simulando os jogos do usuário — sem parar para jogá-los ao vivo).
  const simularAteDia = (data: string) => {
    if (podeSimularAte(data)) avancarComProgresso(data, true);
  };

  // Get matching matches for the calendar grid filter
  const partidasFiltradas = useMemo(() => {
    if (selectedView === 'meu-time') {
      if (!timeUsuarioId) return [];
      return partidas.filter(
        (p) => p.data && (p.mandanteId === timeUsuarioId || p.visitanteId === timeUsuarioId)
      );
    } else {
      return partidas.filter((p) => p.data && p.ligaId === selectedView);
    }
  }, [partidas, selectedView, timeUsuarioId]);

  // Group matches by date
  const porData = useMemo(() => {
    const m = new Map<string, Partida[]>();
    for (const p of partidasFiltradas) {
      if (!p.data) continue;
      if (!m.has(p.data)) m.set(p.data, []);
      m.get(p.data)!.push(p);
    }
    return m;
  }, [partidasFiltradas]);

  // Ao trocar de visualização, seleciona automaticamente um dia útil (próximo jogo).
  useEffect(() => {
    const datasComJogo = [...porData.keys()].sort();
    if (datasComJogo.length === 0) return;
    if (porData.has(selectedDate)) return; // mantém escolha do usuário se já tem jogo
    const proxima = datasComJogo.find((d) => d >= dataAtual);
    setSelectedDate(proxima ?? datasComJogo[datasComJogo.length - 1]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedView, porData]);

  // Selected day matches list
  const partidasDoDiaSelecionado = useMemo(() => {
    return porData.get(selectedDate) ?? [];
  }, [porData, selectedDate]);

  const cells = useMemo(() => {
    const primeiroDia = new Date(ano, mes, 1);
    const ultimoDia = new Date(ano, mes + 1, 0);
    const offsetInicio = primeiroDia.getDay();
    const out: ({ dia: number; data: string } | null)[] = [];
    for (let i = 0; i < offsetInicio; i++) out.push(null);
    for (let d = 1; d <= ultimoDia.getDate(); d++) {
      out.push({ dia: d, data: toISO(new Date(ano, mes, d)) });
    }
    while (out.length % 7 !== 0) out.push(null);
    return out;
  }, [ano, mes]);

  function navegar(delta: number) {
    let m = mes + delta;
    let a = ano;
    while (m < 0) { m += 12; a -= 1; }
    while (m > 11) { m -= 12; a += 1; }
    setMes(m);
    setAno(a);
  }

  const fase = faseDoMes(mes);
  const selectedLiga = ligas.find(l => l.id === selectedView);

  // Resumo da agenda do usuário (para o hero e a faixa de próximos jogos).
  const jogosUsuario = timeUsuarioId
    ? partidas.filter((p) => p.data && !p.bye && (p.mandanteId === timeUsuarioId || p.visitanteId === timeUsuarioId))
    : [];
  let rv = 0, re = 0, rd = 0;
  for (const p of jogosUsuario) {
    if (!p.jogada || p.golsMandante == null || p.golsVisitante == null) continue;
    const casa = p.mandanteId === timeUsuarioId;
    const meu = casa ? p.golsMandante : p.golsVisitante;
    const adv = casa ? p.golsVisitante : p.golsMandante;
    if (meu > adv) rv++; else if (meu < adv) rd++; else re++;
  }
  const proximosJogos = jogosUsuario
    .filter((p) => !p.jogada && p.data! >= dataAtual)
    .sort((a, b) => (a.data! < b.data! ? -1 : 1))
    .slice(0, 6);
  const timeUsuario = timeUsuarioId ? timesPorId.get(timeUsuarioId) : null;

  return (
    <div>
      {/* ===== HERO ===== */}
      <div className="hero" style={{ ['--team-1' as string]: timeUsuario?.corPrimaria ?? '#1d4ed8', ['--team-2' as string]: timeUsuario?.corSecundaria ?? '#0891b2' }}>
        <div className="hero-row">
          <div className="hero-badge"><span style={{ fontSize: '2.4rem' }}>📅</span></div>
          <div style={{ minWidth: 180, flex: 1 }}>
            <h1 className="hero-title">Agenda & Calendário</h1>
            <p className="hero-sub muted">{nomeMes(hoje.getMonth())} de {hoje.getFullYear()} · {nomeFase(faseDoMes(hoje.getMonth()))}</p>
            <div className="hero-chips">
              {timeUsuario && <span className="hero-chip">🏟️ {jogosUsuario.length} jogos na temporada</span>}
              {timeUsuarioId && <span className="hero-chip">{rv}V · {re}E · {rd}D</span>}
              <span className="hero-chip">📆 {proximosJogos.length} próximos</span>
            </div>
          </div>
          <div className="subtabs" style={{ marginBottom: 0, background: 'rgba(255,255,255,0.14)', border: 'none' }}>
            <button className={abaAgenda === 'calendario' ? 'active' : ''} onClick={() => setAbaAgenda('calendario')}>📅 Calendário</button>
            <button className={abaAgenda === 'jogos' ? 'active' : ''} onClick={() => setAbaAgenda('jogos')}>📋 Jogos</button>
          </div>
        </div>
      </div>

      {/* Faixa de próximos jogos do usuário */}
      {timeUsuarioId && selectedView === 'meu-time' && proximosJogos.length > 0 && (
        <div className="panel-card">
          <div className="panel-head"><span className="ph-title"><span className="ph-ico">⏭️</span>Próximos Compromissos</span></div>
          <div className="panel-body" style={{ display: 'flex', gap: '0.6rem', overflowX: 'auto', paddingBottom: '0.5rem' }}>
            {proximosJogos.map((p) => {
              const liga = ligasPorId.get(p.ligaId);
              const casa = p.mandanteId === timeUsuarioId;
              const adv = timesPorId.get(casa ? p.visitanteId : p.mandanteId);
              if (!adv) return null;
              const ehHoje = p.data === dataAtual;
              return (
                <div key={p.id} style={{ minWidth: 150, flexShrink: 0, background: ehHoje ? 'var(--primary-glow)' : 'var(--surface-2)', border: `1px solid ${ehHoje ? 'var(--primary)' : 'var(--border-soft)'}`, borderRadius: 'var(--radius)', padding: '0.6rem 0.7rem' }}>
                  <div className="muted" style={{ fontSize: '0.64rem', fontWeight: 700 }}>{p.data?.split('-').reverse().slice(0, 2).join('/')}{ehHoje && ' · HOJE'}</div>
                  <div className="flex" style={{ gap: '0.4rem', alignItems: 'center', margin: '0.35rem 0' }}>
                    <span className={`local-badge ${casa ? 'casa' : 'fora'}`} style={{ fontSize: '0.58rem' }}>{casa ? 'CASA' : 'FORA'}</span>
                    <Escudo src={adv.escudo} nome={adv.nome} cor1={adv.corPrimaria} cor2={adv.corSecundaria} />
                  </div>
                  <div style={{ fontWeight: 800, fontSize: '0.82rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{adv.apelido || adv.nome}</div>
                  <div className="muted" style={{ fontSize: '0.62rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{liga?.nome}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ⚠️ Desfalques atuais do elenco (lesões e suspensões) */}
      {timeUsuario && selectedView === 'meu-time' && (() => {
        const desfalques = timeUsuario.jogadores
          .map((j) => {
            if (j.lesao && j.lesao.retornaEm > dataAtual) {
              return { j, texto: `🚑 lesionado (${j.lesao.descricao}) até ${j.lesao.retornaEm.split('-').reverse().join('/')}` };
            }
            const susp = Object.entries(j.cartoesLiga ?? {}).find(([, c]) => c.suspensoJogos > 0);
            if (susp) {
              const liga = ligasPorId.get(susp[0]);
              return { j, texto: `🟥 suspenso por ${susp[1].suspensoJogos} jogo(s) — ${liga?.nome ?? 'competição'}` };
            }
            return null;
          })
          .filter((x): x is { j: (typeof timeUsuario.jogadores)[number]; texto: string } => x !== null);
        if (desfalques.length === 0) return null;
        return (
          <div className="noticia" style={{ borderLeftColor: 'var(--warning, #d97706)', background: 'rgba(217,119,6,0.07)' }}>
            <strong>⚠️ Desfalques:</strong>{' '}
            {desfalques.map(({ j, texto }, i) => (
              <span key={j.id}>{i > 0 && ' · '}<strong>{j.nome}</strong> {texto}</span>
            ))}
          </div>
        );
      })()}

      {isDropdownOpen && (
        <div
          style={{ position: 'fixed', inset: 0, zIndex: 130, cursor: 'default' }}
          onClick={() => setIsDropdownOpen(false)}
        />
      )}

      {/* Select Filter Row */}
      <div className="card" style={{ position: 'relative', zIndex: 140 }}>
        <style>{`
          .dropdown-selector-container {
            position: relative;
            width: 100%;
            max-width: 450px;
          }
          .custom-trigger {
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
            font-size: 0.9rem;
          }
          .custom-trigger:hover {
            border-color: var(--primary);
            background: var(--surface-hover);
          }
          .custom-panel {
            position: absolute;
            top: 100%;
            left: 0;
            right: 0;
            z-index: 150;
            margin-top: 0.35rem;
            background: var(--surface);
            border: 1px solid var(--border);
            border-radius: var(--radius);
            box-shadow: var(--shadow-3);
            max-height: 350px;
            display: flex;
            flex-direction: column;
          }
          .custom-search-wrapper {
            padding: 0.6rem;
            border-bottom: 1px solid var(--border-soft);
            background: var(--surface-2);
          }
          .custom-search-input {
            width: 100%;
            padding: 0.5rem 0.75rem;
            background: var(--bg);
            border: 1px solid var(--border-soft);
            border-radius: 4px;
            color: var(--text);
            font-size: 0.85rem;
          }
          .custom-search-input:focus {
            border-color: var(--primary);
            outline: none;
          }
          .custom-options-list {
            overflow-y: auto;
            flex: 1;
            max-height: 280px;
          }
          .custom-option {
            padding: 0.6rem 1rem;
            cursor: pointer;
            font-size: 0.85rem;
            display: flex;
            justify-content: space-between;
            align-items: center;
            color: var(--text);
            transition: background 0.15s;
          }
          .custom-option:hover {
            background: rgba(37, 99, 235, 0.08);
            color: var(--primary);
          }
          .custom-option.selected {
            background: var(--primary);
            color: #fff;
            font-weight: 700;
          }
          .custom-option-meta {
            font-size: 0.72rem;
            color: var(--muted);
          }
          .custom-option.selected .custom-option-meta {
            color: rgba(255, 255, 255, 0.75);
          }
        `}</style>
        <div className="dropdown-selector-container">
          <label style={{ display: 'block', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--muted)', fontWeight: 700, marginBottom: '0.35rem', letterSpacing: '0.5px' }}>Selecionar Modo de Visualização</label>
          <button className="custom-trigger" onClick={() => setIsDropdownOpen(!isDropdownOpen)}>
            <span>
              {selectedView === 'meu-time'
                ? '👤 Meu Time (Carreira)'
                : selectedLiga
                ? `📊 ${selectedLiga.nome} (${selectedLiga.tamanho} · N${selectedLiga.nivel})`
                : 'Selecione uma opção...'}
            </span>
            <span>{isDropdownOpen ? '▲' : '▼'}</span>
          </button>

          {isDropdownOpen && (
            <div className="custom-panel">
              <div className="custom-search-wrapper">
                <input
                  type="text"
                  placeholder="Buscar campeonato..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="custom-search-input"
                  autoFocus
                />
              </div>
              <div className="custom-options-list">
                {timeUsuarioId && (
                  <div
                    className={`custom-option ${selectedView === 'meu-time' ? 'selected' : ''}`}
                    onClick={() => {
                      setSelectedView('meu-time');
                      setIsDropdownOpen(false);
                      setSearchQuery('');
                    }}
                  >
                    <span>👤 Meu Time (Carreira)</span>
                    <span className="custom-option-meta">Clube principal</span>
                  </div>
                )}
                {ligasFiltradas.map((l) => {
                  const isSel = l.id === selectedView;
                  return (
                    <div
                      key={l.id}
                      className={`custom-option ${isSel ? 'selected' : ''}`}
                      onClick={() => {
                        setSelectedView(l.id);
                        setIsDropdownOpen(false);
                        setSearchQuery('');
                      }}
                    >
                      <span>{l.nome}</span>
                      <span className="custom-option-meta">{l.tamanho} · N{l.nivel}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {abaAgenda === 'jogos' && (
        <JogosTab
          partidas={partidasFiltradas}
          previsoes={selectedView === 'meu-time' ? previsoes : []}
          timesPorId={timesPorId}
          ligasPorId={ligasPorId}
          timeUsuarioId={timeUsuarioId}
          dataAtual={dataAtual}
          simularAteDia={simularAteDia}
          podeSimularAte={podeSimularAte}
        />
      )}

      {abaAgenda === 'calendario' && (avancoRodando ? (
        <div className="card" style={{ textAlign: 'center', padding: '3rem 1rem' }}>
          <div style={{ fontSize: '2.2rem' }}>⏩</div>
          <h3 style={{ margin: '0.6rem 0 0.25rem' }}>Simulando o tempo…</h3>
          <p className="muted" style={{ margin: 0 }}>Acompanhe o progresso na barra acima — o calendário é atualizado ao terminar.</p>
        </div>
      ) : (<>
      {/* Main Grid */}
      <div className="calendario-layout-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 350px', gap: '1rem' }}>
        <style>{`
          .calendario-layout-grid {
            display: grid;
            grid-template-columns: 1fr 350px;
            gap: 1rem;
          }
          @media (max-width: 950px) {
            .calendario-layout-grid {
              grid-template-columns: 1fr !important;
            }
          }
          .cal-cell.selected-day {
            border: 2px solid var(--accent) !important;
            background: rgba(217, 119, 6, 0.08) !important;
          }
          .cal-cell.has-matches,
          .cal-cell.futuro {
            cursor: pointer;
          }
          .cal-cell.has-matches:hover,
          .cal-cell.futuro:hover {
            background: rgba(37, 99, 235, 0.06);
          }
          .match-list-scroll {
            max-height: 480px;
            overflow-y: auto;
            display: flex;
            flex-direction: column;
            gap: 0.5rem;
          }
          .match-list-item {
            background: var(--bg);
            border: 1px solid var(--border-soft);
            border-radius: var(--radius);
            padding: 0.75rem;
            display: flex;
            flex-direction: column;
            gap: 0.35rem;
          }
          .match-team-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            font-size: 0.85rem;
          }
          .match-score-badge {
            background: var(--surface-hover);
            border-radius: 4px;
            padding: 0.1rem 0.5rem;
            font-weight: 800;
            font-family: 'Rajdhani', sans-serif;
            font-size: 0.95rem;
          }
          .match-center {
            background: var(--surface);
            border: 1px solid var(--border);
            border-radius: var(--radius);
            overflow: hidden;
            display: flex;
            flex-direction: column;
            position: sticky;
            top: 1rem;
          }
          .match-center-head {
            display: flex;
            align-items: center;
            gap: 0.75rem;
            padding: 0.85rem 1rem;
            background: linear-gradient(120deg, color-mix(in srgb, var(--primary) 14%, var(--surface)), var(--surface));
            border-bottom: 1px solid var(--border);
          }
          .mc-date-badge {
            display: flex; flex-direction: column; align-items: center; justify-content: center;
            width: 48px; height: 48px; flex-shrink: 0;
            background: var(--bg); border: 1px solid var(--border); border-radius: var(--radius);
          }
          .mc-date-day { font-family: 'Rajdhani', sans-serif; font-weight: 800; font-size: 1.3rem; line-height: 1; color: var(--accent); }
          .mc-date-mon { font-size: 0.6rem; text-transform: uppercase; letter-spacing: 0.5px; color: var(--muted); }
          .mc-title { font-weight: 800; font-size: 0.95rem; }
          .mc-sub { font-size: 0.74rem; color: var(--muted); }
          .mc-match {
            background: var(--bg);
            border: 1px solid var(--border-soft);
            border-radius: var(--radius);
            padding: 0.6rem 0.7rem;
            display: flex; flex-direction: column; gap: 0.4rem;
          }
          .mc-match-head {
            display: flex; align-items: center; gap: 0.4rem;
            font-size: 0.68rem; color: var(--muted);
          }
          .mc-team { display: flex; align-items: center; gap: 0.45rem; font-size: 0.85rem; }
          .mc-score {
            font-family: 'Rajdhani', sans-serif; font-weight: 800; font-size: 1.05rem;
            min-width: 26px; text-align: center;
            background: var(--surface-2); border-radius: 4px; padding: 0.05rem 0.4rem;
          }
          .mc-empty { text-align: center; padding: 2.5rem 1rem; }
        `}</style>

        {/* Left Pane: Calendar Grid */}
        <div>
          <div className="card">
            <div className="flex between wrap" style={{ gap: '0.45rem' }}>
              <div>
                <h2 style={{ margin: 0 }}>{nomeMes(mes)} de {ano}</h2>
                <span className="tag" style={{ marginTop: 4 }}>{nomeFase(fase)}</span>
                {ano === temporadaAtual && (
                  <span className="tag" style={{ background: 'var(--primary-dark)', marginLeft: 6 }}>
                    Temporada atual
                  </span>
                )}
              </div>
              <div className="flex">
                <button className="secondary" onClick={() => navegar(-1)}>◀</button>
                <button className="secondary" onClick={() => { setAno(hoje.getFullYear()); setMes(hoje.getMonth()); setSelectedDate(dataAtual); }}>
                  Hoje
                </button>
                <button className="secondary" onClick={() => navegar(1)}>▶</button>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="cal-grid">
              {DOW_LABELS.map((d) => (
                <div key={d} className="cal-dow">{d}</div>
              ))}
              {cells.map((c, i) => {
                if (!c) return <div key={i} className="cal-cell empty" />;
                const ehHoje = c.data === dataAtual;
                const passou = c.data < dataAtual;
                const partidasDia = porData.get(c.data) ?? [];
                const hasMatches = partidasDia.length > 0;
                const isSelected = c.data === selectedDate;

                const futuroSelecionavel = podeSimularAte(c.data);
                return (
                  <div
                    key={i}
                    className={`cal-cell ${ehHoje ? 'hoje' : ''} ${passou ? 'passou' : ''} ${hasMatches ? 'has-matches' : ''} ${futuroSelecionavel ? 'futuro' : ''} ${isSelected ? 'selected-day' : ''}`}
                    onClick={() => setSelectedDate(c.data)}
                  >
                    <div className="cal-dia">{c.dia}</div>
                    
                    {selectedView === 'meu-time' ? (
                      <>
                      {partidasDia.map((p) => {
                        const liga = ligasPorId.get(p.ligaId);
                        const ehMandante = p.mandanteId === timeUsuarioId;
                        const adv = timesPorId.get(ehMandante ? p.visitanteId : p.mandanteId);
                        // Amistoso não tem liga real — antes sumia da grade (só aparecia no painel do dia).
                        if (!adv || (!liga && !p.amistoso)) return null;
                        const venceu =
                          p.jogada && p.golsMandante != null && p.golsVisitante != null
                            ? ehMandante
                              ? p.golsMandante > p.golsVisitante
                              : p.golsVisitante > p.golsMandante
                            : null;
                        const empatou =
                          p.jogada && p.golsMandante != null && p.golsVisitante != null && p.golsMandante === p.golsVisitante;
                        return (
                          <div key={p.id} className={`cal-card ${p.amistoso ? 'amistoso' : `nivel-${liga!.nivel}`}`} title={p.amistoso ? 'Amistoso' : liga!.nome}>
                            <Escudo src={adv.escudo} nome={adv.nome} cor1={adv.corPrimaria} cor2={adv.corSecundaria} />
                            <div className="cal-card-info">
                              <div className="cal-card-adv">{p.amistoso ? '🤝 ' : ''}{ehMandante ? 'vs' : '@'} {adv.apelido || adv.nome.slice(0, 6)}</div>
                              {p.jogada && p.golsMandante != null && p.golsVisitante != null && (
                                <div
                                  className="cal-card-placar"
                                  style={{
                                    color: empatou ? '#cbd5e1' : venceu ? 'var(--primary)' : 'var(--danger)',
                                    fontWeight: 700,
                                    fontSize: '0.78rem'
                                  }}
                                >
                                  {ehMandante
                                    ? `${p.golsMandante}-${p.golsVisitante}`
                                    : `${p.golsVisitante}-${p.golsMandante}`}
                                  {' '}{empatou ? '🟰' : venceu ? '✅' : '❌'}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                      {(previsoesPorData.get(c.data) ?? []).map((pv, k) => (
                        <div key={'pv' + k} className="cal-card cal-card-prev" title={`Previsão: ${pv.faseNome} · ${pv.ligaNome}`}>
                          <span className="cal-prev-ico">🔮</span>
                          <div className="cal-card-info">
                            <div className="cal-prev-fase">{pv.faseNome}</div>
                            <div className="cal-prev-liga">{pv.ligaNome}</div>
                          </div>
                        </div>
                      ))}
                      </>
                    ) : (
                      hasMatches && (
                        <div className="cal-card nivel-4" style={{ justifyContent: 'center', padding: '0.2rem 0' }}>
                          <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--primary)' }}>
                            ⚽ {partidasDia.length} jogo{partidasDia.length > 1 ? 's' : ''}
                          </span>
                        </div>
                      )
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Pane: Match Center Details */}
        <div>
          <div className="match-center">
            <div className="match-center-head">
              <div className="mc-date-badge">
                <span className="mc-date-day">{fromISO(selectedDate).getDate()}</span>
                <span className="mc-date-mon">{nomeMes(fromISO(selectedDate).getMonth()).slice(0, 3)}</span>
              </div>
              <div style={{ minWidth: 0 }}>
                <div className="mc-title">Centro de Partidas</div>
                <div className="mc-sub">
                  {fromISO(selectedDate).getFullYear()} ·{' '}
                  {partidasDoDiaSelecionado.length > 0
                    ? `${partidasDoDiaSelecionado.length} jogo${partidasDoDiaSelecionado.length > 1 ? 's' : ''}`
                    : 'sem jogos'}
                </div>
              </div>
              {podeSimularAte(selectedDate) && (
                <button
                  className="success"
                  style={{ marginLeft: 'auto', whiteSpace: 'nowrap', fontSize: '0.76rem', padding: '0.4rem 0.7rem' }}
                  onClick={() => simularAteDia(selectedDate)}
                  title="Avança o tempo até este dia, simulando automaticamente os seus jogos"
                >
                  ⏩ Simular até este dia
                </button>
              )}
            </div>

            <div className="match-list-scroll" style={{ padding: '0.85rem' }}>
              {partidasDoDiaSelecionado.map((p) => {
                const mandante = timesPorId.get(p.mandanteId);
                const visitante = timesPorId.get(p.visitanteId);
                const liga = ligasPorId.get(p.ligaId);
                // Amistoso não tem liga real: renderiza com selo próprio (nunca sumir do painel).
                if (!mandante || !visitante || (!liga && !p.amistoso)) return null;
                const mVenceu = p.jogada && p.golsMandante! > p.golsVisitante!;
                const vVenceu = p.jogada && p.golsVisitante! > p.golsMandante!;
                const podeCancelar = p.amistoso && !p.jogada && (p.mandanteId === timeUsuarioId || p.visitanteId === timeUsuarioId);

                return (
                  <div key={p.id} className="mc-match">
                    <div className="mc-match-head">
                      {p.amistoso ? (
                        <span className="tag" style={{ fontSize: '0.6rem', background: 'var(--surface-3)' }}>🤝 Amistoso</span>
                      ) : (
                        <span className={`tag nivel-${liga!.nivel}`} style={{ fontSize: '0.6rem' }}>N{liga!.nivel}</span>
                      )}
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.amistoso ? 'Amistoso' : liga!.nome}</span>
                      {podeCancelar && !p.jogada && (
                        <button
                          className="danger"
                          style={{ marginLeft: 'auto', fontSize: '0.62rem', padding: '0.15rem 0.4rem' }}
                          onClick={() => cancelarAmistoso(p.id)}
                          title="Cancelar amistoso"
                        >✕</button>
                      )}
                      {!p.amistoso && p.rodada ? <span style={{ marginLeft: 'auto', fontWeight: 700 }}>R{p.rodada}</span> : null}
                    </div>
                    <div className="mc-team" style={{ opacity: vVenceu ? 0.6 : 1 }}>
                      <Escudo src={mandante.escudo} nome={mandante.nome} size="sm" cor1={mandante.corPrimaria} cor2={mandante.corSecundaria} />
                      <span style={{ fontWeight: mVenceu ? 800 : 600, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{mandante.nome}</span>
                      <span className="mc-score">{p.jogada && p.golsMandante != null ? p.golsMandante : '–'}</span>
                    </div>
                    <div className="mc-team" style={{ opacity: mVenceu ? 0.6 : 1 }}>
                      <Escudo src={visitante.escudo} nome={visitante.nome} size="sm" cor1={visitante.corPrimaria} cor2={visitante.corSecundaria} />
                      <span style={{ fontWeight: vVenceu ? 800 : 600, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{visitante.nome}</span>
                      <span className="mc-score">{p.jogada && p.golsVisitante != null ? p.golsVisitante : '–'}</span>
                    </div>
                  </div>
                );
              })}

              {partidasDoDiaSelecionado.length === 0 && (
                <div className="mc-empty">
                  <div style={{ fontSize: '2.2rem', opacity: 0.4 }}>📅</div>
                  <p className="muted" style={{ margin: '0.5rem 0 0', fontSize: '0.82rem' }}>
                    Nenhum jogo neste dia.<br />Clique num dia destacado no calendário.
                  </p>
                </div>
              )}
            </div>

            {/* 🤝 Marcar amistoso — só em dia livre e futuro do time do usuário. */}
            {timeUsuarioId && !modoEspectador && (
              <div style={{ borderTop: '1px solid var(--border)', padding: '0.85rem' }}>
                <div className="flex between" style={{ alignItems: 'center', marginBottom: '0.5rem' }}>
                  <strong style={{ fontSize: '0.85rem' }}>🤝 Marcar amistoso</strong>
                  <span className="muted" style={{ fontSize: '0.75rem' }}>{amistososNaTemporada}/{MAX_AMISTOSOS_TEMPORADA} nesta temporada</span>
                </div>
                {!diaLivreFuturo ? (
                  <p className="muted" style={{ margin: 0, fontSize: '0.78rem' }}>
                    {selectedDate <= dataAtual
                      ? 'Escolha um dia futuro no calendário para marcar um amistoso.'
                      : 'Você já tem um jogo neste dia — escolha uma data livre.'}
                  </p>
                ) : (
                  <>
                    <SearchableSelect
                      options={opcoesAdversario}
                      value={advAmistoso}
                      onChange={(v) => { setAdvAmistoso(v); setAmistosoMsg(null); }}
                      placeholder={`Buscar ${comandaSelecao ? 'seleção' : 'clube'} adversário...`}
                    />
                    <div className="flex wrap" style={{ gap: '0.5rem', marginTop: '0.5rem', alignItems: 'center' }}>
                      <button
                        disabled={!advAmistoso}
                        onClick={() => {
                          if (!advAmistoso) return;
                          const r = agendarAmistoso(advAmistoso, selectedDate);
                          if (r.ok) { setAdvAmistoso(null); setAmistosoMsg(`✅ Amistoso marcado para ${fromISO(selectedDate).getDate()}/${fromISO(selectedDate).getMonth() + 1}.`); }
                          else setAmistosoMsg(`⚠️ ${r.motivo}`);
                        }}
                      >Confirmar amistoso · {fromISO(selectedDate).getDate()}/{fromISO(selectedDate).getMonth() + 1}</button>
                      {meuTime && <span className="muted" style={{ fontSize: '0.75rem' }}>vs {meuTime.nome}</span>}
                    </div>
                    {amistosoMsg && <p style={{ margin: '0.4rem 0 0', fontSize: '0.78rem' }}>{amistosoMsg}</p>}
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="card" style={{ marginTop: '1rem' }}>
        <h3 style={{ marginTop: 0 }}>Legenda — Nível da competição</h3>
        <div className="flex wrap">
          <span className="tag nivel-1">N1 Mundial</span>
          <span className="tag nivel-2">N2 Intercontinental</span>
          <span className="tag nivel-3">N3 Continental</span>
          <span className="tag nivel-4">N4 Nacional</span>
          <span className="tag nivel-5">N5 Estadual</span>
        </div>
      </div>
      </>))}
    </div>
  );
}

const DOW_LONGO = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

/** Aba "Jogos": tabela de partidas estilo FootSim (data, competição, confronto, local, resultado). */
function JogosTab({
  partidas,
  previsoes,
  timesPorId,
  ligasPorId,
  timeUsuarioId,
  dataAtual,
  simularAteDia,
  podeSimularAte,
}: {
  partidas: Partida[];
  previsoes: FasePrevista[];
  timesPorId: Map<string, ReturnType<typeof useDatabaseStore.getState>['times'][number]>;
  ligasPorId: Map<string, ReturnType<typeof useDatabaseStore.getState>['ligas'][number]>;
  timeUsuarioId: string | null;
  dataAtual: string;
  simularAteDia: (data: string) => void;
  podeSimularAte: (data: string) => boolean;
}) {
  // 🗂️ Tática salva pré-selecionada por partida futura (dropdown por jogo do usuário)
  // e por PREVISÃO (fase ainda não sorteada — migra para a partida real quando gerada).
  const taticasSalvas = useGameStore((s) => s.taticasSalvas);
  const taticasPorPartida = useGameStore((s) => s.taticasPorPartida);
  const setTaticaPartida = useGameStore((s) => s.setTaticaPartida);
  const taticasPorFase = useGameStore((s) => s.taticasPorFase);
  const setTaticaFase = useGameStore((s) => s.setTaticaFase);

  // Mescla jogos reais + previsões (fases futuras ainda não geradas), ordenados por data.
  const linhas = useMemo(() => {
    const jogos = partidas
      .filter((p) => p.data && !p.bye)
      .map((p) => ({ tipo: 'jogo' as const, data: p.data!, p }));
    const prev = previsoes.map((pv) => ({ tipo: 'previsao' as const, data: pv.data, pv }));
    return [...jogos, ...prev].sort((a, b) => (a.data < b.data ? -1 : 1));
  }, [partidas, previsoes]);
  const nJogos = linhas.filter((l) => l.tipo === 'jogo').length;

  return (
    <div className="card">
      <div className="flex between" style={{ marginBottom: '0.6rem' }}>
        <span className="muted" style={{ fontSize: '0.78rem' }}>
          {nJogos} jogos{previsoes.length > 0 ? ` · 🔮 ${previsoes.length} previsões` : ''}
        </span>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table className="data-table">
          <thead>
            <tr>
              <th>Data</th>
              <th>Dia da Semana</th>
              <th>Competição</th>
              <th>Clube Mandante</th>
              <th style={{ textAlign: 'center' }}>Placar</th>
              <th>Clube Visitante</th>
              {timeUsuarioId && <th>Local</th>}
              {timeUsuarioId && <th>Resultado</th>}
              {timeUsuarioId && <th title="Tática salva usada neste jogo ao simular (vazio = prancheta atual)">Tática</th>}
              {timeUsuarioId && <th style={{ width: 40 }}></th>}
            </tr>
          </thead>
          <tbody>
            {linhas.map((linha, li) => {
              if (linha.tipo === 'previsao') {
                const pv = linha.pv;
                const dprev = fromISO(pv.data);
                const chaveFase = `${pv.ligaId}|${pv.faseNome}`;
                return (
                  <tr key={`prev-${li}`} className="jogos-prev-row">
                    <td style={{ whiteSpace: 'nowrap', fontStyle: 'italic', color: 'var(--muted)' }}>
                      {pv.data.split('-').reverse().join('/')}
                    </td>
                    <td className="muted">{DOW_LONGO[dprev.getDay()]}</td>
                    <td style={{ fontWeight: 600 }}>{pv.ligaNome}</td>
                    <td colSpan={timeUsuarioId ? 5 : 3}>
                      <span className="jogos-prev-tag">🔮 {pv.faseNome} · confronto a definir (previsão)</span>
                    </td>
                    {timeUsuarioId && (
                      <td>
                        <select
                          value={taticasPorFase[chaveFase] ?? ''}
                          onChange={(e) => setTaticaFase(pv.ligaId, pv.faseNome, e.target.value || null)}
                          title="Tática usada quando esta fase virar jogo real (migra automaticamente). Vazio = prancheta atual."
                          style={{ fontSize: '0.72rem', padding: '0.15rem 0.3rem', maxWidth: 150 }}
                        >
                          <option value="">Prancheta atual</option>
                          {taticasSalvas.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
                        </select>
                      </td>
                    )}
                    {timeUsuarioId && (
                      <td style={{ textAlign: 'right' }}>
                        {podeSimularAte(pv.data) && (
                          <button 
                            className="btn" 
                            style={{ padding: '0.35rem', background: 'var(--primary-glow, rgba(59,130,246,0.15))', color: 'var(--primary, #3b82f6)', border: 'none', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                            title="Simular até este dia"
                            onClick={() => simularAteDia(pv.data)}
                          >
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" stroke="none">
                              <polygon points="13 19 22 12 13 5 13 19"></polygon>
                              <polygon points="2 19 11 12 2 5 2 19"></polygon>
                            </svg>
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              }
              const p = linha.p;
              const m = timesPorId.get(p.mandanteId);
              const v = timesPorId.get(p.visitanteId);
              const liga = ligasPorId.get(p.ligaId);
              if (!m || !v) return null;
              const d = p.data ? fromISO(p.data) : null;
              const ehHoje = p.data === dataAtual;
              const souMandante = timeUsuarioId === p.mandanteId;
              const meu = timeUsuarioId ? (souMandante ? p.golsMandante : p.golsVisitante) : null;
              const adv = timeUsuarioId ? (souMandante ? p.golsVisitante : p.golsMandante) : null;
              const resultado =
                p.jogada && meu != null && adv != null ? (meu > adv ? 'V' : meu < adv ? 'D' : 'E') : null;
              return (
                <tr key={p.id} style={ehHoje ? { background: 'rgba(220,38,38,0.05)' } : undefined}>
                  <td style={{ fontWeight: ehHoje ? 800 : 500, color: ehHoje ? 'var(--danger)' : undefined, whiteSpace: 'nowrap' }}>
                    {p.data?.split('-').reverse().join('/')}
                  </td>
                  <td className="muted">{d ? DOW_LONGO[d.getDay()] : '—'}</td>
                  <td style={{ fontWeight: 600 }}>{liga?.nome ?? '—'}</td>
                  <td>
                    <span className="flex" style={{ gap: '0.4rem' }}>
                      <Escudo src={m.escudo} nome={m.nome} cor1={m.corPrimaria} cor2={m.corSecundaria} />
                      <span style={{ fontWeight: p.mandanteId === timeUsuarioId ? 800 : 500 }}>{m.nome}</span>
                    </span>
                  </td>
                  <td style={{ textAlign: 'center' }}>
                    {p.jogada && p.golsMandante != null && p.golsVisitante != null ? (
                      <span className="placar-box">
                        <b className={p.golsMandante > p.golsVisitante ? 'w' : ''}>{p.golsMandante}</b>
                        <i>×</i>
                        <b className={p.golsVisitante > p.golsMandante ? 'w' : ''}>{p.golsVisitante}</b>
                      </span>
                    ) : (
                      <span className="placar-box vazio">{p.data && p.data > dataAtual ? p.data.split('-').reverse().slice(0, 2).join('/') : '–'}</span>
                    )}
                  </td>
                  <td>
                    <span className="flex" style={{ gap: '0.4rem' }}>
                      <Escudo src={v.escudo} nome={v.nome} cor1={v.corPrimaria} cor2={v.corSecundaria} />
                      <span style={{ fontWeight: p.visitanteId === timeUsuarioId ? 800 : 500 }}>{v.nome}</span>
                    </span>
                  </td>
                  {(() => {
                    const envolveUsuario = timeUsuarioId && (p.mandanteId === timeUsuarioId || p.visitanteId === timeUsuarioId);
                    return (
                      <>
                        {timeUsuarioId && (
                          <td>
                            {envolveUsuario ? (
                              <span className={`local-badge ${souMandante ? 'casa' : 'fora'}`}>{souMandante ? 'CASA' : 'FORA'}</span>
                            ) : (
                              <span className="muted">—</span>
                            )}
                          </td>
                        )}
                        {timeUsuarioId && (
                          <td>
                            {envolveUsuario && resultado ? (
                              <span className={`result-badge ${resultado}`}>{resultado}</span>
                            ) : (
                              <span className="muted">—</span>
                            )}
                          </td>
                        )}
                        {timeUsuarioId && (
                          <td>
                            {envolveUsuario && !p.jogada ? (
                              <select
                                value={taticasPorPartida[p.id] ?? ''}
                                onChange={(e) => setTaticaPartida(p.id, e.target.value || null)}
                                title="Tática salva usada neste jogo ao simular. Vazio = prancheta atual."
                                style={{ fontSize: '0.72rem', padding: '0.15rem 0.3rem', maxWidth: 150 }}
                              >
                                <option value="">Prancheta atual</option>
                                {taticasSalvas.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
                              </select>
                            ) : (
                              <span className="muted">—</span>
                            )}
                          </td>
                        )}
                        {timeUsuarioId && (
                          <td style={{ textAlign: 'right' }}>
                            {envolveUsuario && podeSimularAte(p.data!) && (
                              <button 
                                className="btn" 
                                style={{ padding: '0.35rem', background: 'var(--primary-glow, rgba(59,130,246,0.15))', color: 'var(--primary, #3b82f6)', border: 'none', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                                title="Simular até este dia"
                                onClick={() => simularAteDia(p.data!)}
                              >
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" stroke="none">
                                  <polygon points="13 19 22 12 13 5 13 19"></polygon>
                                  <polygon points="2 19 11 12 2 5 2 19"></polygon>
                                </svg>
                              </button>
                            )}
                          </td>
                        )}
                      </>
                    );
                  })()}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
