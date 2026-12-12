import { useMemo, useState } from 'react';
import { useDatabaseStore } from '../store/database';
import { useGameStore } from '../store/game';
import {
  SITUACOES_JOGADA, SITUACAO_INFO, ACOES_JOGADA, ACAO_INFO, MAX_JOGADAS_POR_SITUACAO,
  TATICA_PADRAO, type Jogada, type PassoJogada, type SituacaoJogada, type AcaoJogada,
} from '../types/domain';
import { FORMACAO_SLOTS } from '../engine/formacoes';
import { montarEscalacaoCampo } from '../engine/formacoes';
import { avaliarJogada, ocorrenciasEsperadas } from '../engine/jogadas';

const COR_NOTA = (n: number) => (n >= 72 ? '#16a34a' : n >= 48 ? '#d97706' : '#dc2626');

/**
 * ABA "JOGADAS" da prancheta — o PLAYBOOK: editor de coreografias passo a passo (ator =
 * SLOT da formação, ação, destino), com analista em tempo real e campo desenhando as
 * setas numeradas. Jogadas ativadas por situação entram no motor (e nas Táticas Salvas).
 */
export function PranchetaJogadas() {
  const timeId = useGameStore((s) => s.timeUsuarioId);
  const playbook = useGameStore((s) => s.playbook);
  const salvarJogada = useGameStore((s) => s.salvarJogada);
  const excluirJogada = useGameStore((s) => s.excluirJogada);
  const time = useDatabaseStore((s) => s.times.find((t) => t.id === timeId));
  const setTatica = useDatabaseStore((s) => s.setTatica);

  const [editandoId, setEditandoId] = useState<string | null>(null);
  // Rascunho local da jogada em edição (só persiste ao Salvar).
  const [rascunho, setRascunho] = useState<Jogada | null>(null);

  const tatica = { ...TATICA_PADRAO, ...(time?.tatica ?? {}) };
  const slots = FORMACAO_SLOTS[tatica.formacao] ?? FORMACAO_SLOTS['4-4-2'];
  const campoMap = useMemo(
    () => (time ? montarEscalacaoCampo(time, tatica.formacao) : new Map()),
    [time, tatica.formacao, time?.jogadores, time?.escalacaoCampo],
  );

  if (!time) return <div className="card">Nenhum time selecionado.</div>;
  const tid = time.id;

  const nomeSlot = (slotId: string) => {
    const slot = slots.find((s) => s.id === slotId);
    const j = campoMap.get(slotId);
    if (!slot) return slotId;
    return `${slot.pos} · ${j ? j.nome.split(' ')[0] : 'vazio'}`;
  };

  const novaJogada = () => {
    const j: Jogada = {
      id: `jog-${Math.random().toString(36).substring(2, 9)}`,
      nome: 'Nova jogada',
      situacao: 'bloco-baixo',
      passos: [
        { ator: slots.find((s) => s.pos === 'ATA')?.id ?? slots[0].id, acao: 'infiltrar' },
        { ator: slots.find((s) => s.pos === 'MEI')?.id ?? slots[1].id, acao: 'passe-profundidade', destino: slots.find((s) => s.pos === 'ATA')?.id },
        { ator: slots.find((s) => s.pos === 'ATA')?.id ?? slots[0].id, acao: 'finalizar-primeira' },
      ],
    };
    setRascunho(j);
    setEditandoId(j.id);
  };
  const editar = (j: Jogada) => { setRascunho(structuredClone(j)); setEditandoId(j.id); };
  const setPasso = (i: number, patch: Partial<PassoJogada>) => {
    if (!rascunho) return;
    const passos = rascunho.passos.map((p, idx) => (idx === i ? { ...p, ...patch } : p));
    setRascunho({ ...rascunho, passos });
  };
  const addPasso = () => rascunho && setRascunho({
    ...rascunho,
    passos: [
      ...rascunho.passos,
      { ator: slots[0].id, acao: 'passe-curto' as AcaoJogada, destino: slots[1]?.id },
    ].slice(0, 6),
  });
  const removerPasso = (i: number) => rascunho && setRascunho({
    ...rascunho, passos: rascunho.passos.filter((_, idx) => idx !== i),
  });
  const moverPasso = (i: number, dir: -1 | 1) => {
    if (!rascunho) return;
    const alvo = i + dir;
    if (alvo < 0 || alvo >= rascunho.passos.length) return;
    const passos = [...rascunho.passos];
    [passos[i], passos[alvo]] = [passos[alvo], passos[i]];
    setRascunho({ ...rascunho, passos });
  };

  const ativas = tatica.jogadasAtivas ?? {};
  const estaAtiva = (j: Jogada) => (ativas[j.situacao] ?? []).includes(j.id);
  const toggleAtiva = (j: Jogada) => {
    const lista = ativas[j.situacao] ?? [];
    const nova = lista.includes(j.id)
      ? lista.filter((id) => id !== j.id)
      : [...lista, j.id].slice(-MAX_JOGADAS_POR_SITUACAO);
    setTatica(tid, { jogadasAtivas: { ...ativas, [j.situacao]: nova } });
  };

  const avaliacaoRascunho = rascunho ? avaliarJogada(rascunho, tatica, time) : null;

  return (
    <div className="pj">
      <style>{PJ_CSS}</style>
      <div className="pj-grid">
        {/* ═══ Coluna 1 — Acervo ═══ */}
        <div className="pj-col">
          <div className="card">
            <div className="flex between" style={{ marginBottom: '0.5rem' }}>
              <h3 className="pr-h" style={{ margin: 0 }}>📖 Playbook ({playbook.length})</h3>
              <button onClick={novaJogada}>+ Nova jogada</button>
            </div>
            <p className="muted" style={{ fontSize: '0.72rem', margin: '0 0 0.6rem' }}>
              Ative até {MAX_JOGADAS_POR_SITUACAO} jogadas por situação (⭐). As ativas fazem parte da
              tática — e das Táticas Salvas.
            </p>
            {SITUACOES_JOGADA.map((sit) => {
              const daSituacao = playbook.filter((j) => j.situacao === sit);
              if (daSituacao.length === 0) return null;
              return (
                <div key={sit} style={{ marginBottom: '0.6rem' }}>
                  <div className="pj-sit-head" title={SITUACAO_INFO[sit].desc}>
                    {SITUACAO_INFO[sit].icone} {SITUACAO_INFO[sit].label}
                    <span className="muted" style={{ fontWeight: 400 }}>
                      {' '}· ~{ocorrenciasEsperadas(sit, tatica, TATICA_PADRAO).toFixed(1)}×/jogo
                    </span>
                  </div>
                  {daSituacao.map((j) => {
                    const av = avaliarJogada(j, tatica, time);
                    return (
                      <div key={j.id} className={`pj-item${editandoId === j.id ? ' sel' : ''}`}>
                        <button
                          className={`pj-star${estaAtiva(j) ? ' on' : ''}`}
                          title={estaAtiva(j) ? 'Desativar' : `Ativar (máx. ${MAX_JOGADAS_POR_SITUACAO}/situação)`}
                          onClick={() => toggleAtiva(j)}
                        >⭐</button>
                        <span className="pj-item-nome" onClick={() => editar(j)}>{j.nome}</span>
                        <b style={{ color: COR_NOTA(av.nota) }}>{av.nota}</b>
                        <button className="ghost" title="Excluir" onClick={() => { if (confirm(`Excluir a jogada "${j.nome}"?`)) { excluirJogada(j.id); if (editandoId === j.id) { setEditandoId(null); setRascunho(null); } } }}>🗑️</button>
                      </div>
                    );
                  })}
                </div>
              );
            })}
            {playbook.length === 0 && <p className="muted" style={{ fontSize: '0.78rem' }}>Acervo vazio — crie sua primeira jogada ensaiada.</p>}
          </div>
        </div>

        {/* ═══ Coluna 2 — Editor ═══ */}
        <div className="pj-col">
          {!rascunho ? (
            <div className="card"><p className="muted" style={{ margin: 0 }}>Selecione uma jogada do acervo ou crie uma nova para editar a coreografia.</p></div>
          ) : (
            <div className="card">
              <h3 className="pr-h">✏️ Editor de Jogada</h3>
              <label>Nome</label>
              <input value={rascunho.nome} onChange={(e) => setRascunho({ ...rascunho, nome: e.target.value.slice(0, 40) })} />
              <label>Situação (quando dispara)</label>
              <select value={rascunho.situacao} onChange={(e) => setRascunho({ ...rascunho, situacao: e.target.value as SituacaoJogada })}>
                {SITUACOES_JOGADA.map((s) => <option key={s} value={s}>{SITUACAO_INFO[s].icone} {SITUACAO_INFO[s].label}</option>)}
              </select>
              <small className="muted">{SITUACAO_INFO[rascunho.situacao].desc}</small>

              <label style={{ marginTop: '0.7rem' }}>Passos ({rascunho.passos.length}/6)</label>
              {rascunho.passos.map((passo, i) => {
                const info = ACAO_INFO[passo.acao];
                const avPasso = avaliacaoRascunho?.passos[i];
                return (
                  <div key={i} className="pj-passo" style={{ borderLeftColor: COR_NOTA(avPasso?.nota ?? 0) }}>
                    <div className="pj-passo-head">
                      <span className="pj-passo-num">{i + 1}º</span>
                      <b style={{ color: COR_NOTA(avPasso?.nota ?? 0) }}>{avPasso?.nota ?? '—'}</b>
                      <span style={{ flex: 1 }} />
                      <button className="ghost" disabled={i === 0} onClick={() => moverPasso(i, -1)}>▲</button>
                      <button className="ghost" disabled={i === rascunho.passos.length - 1} onClick={() => moverPasso(i, 1)}>▼</button>
                      <button className="ghost text-danger" onClick={() => removerPasso(i)}>✕</button>
                    </div>
                    <div className="pj-passo-grid">
                      <select value={passo.ator} onChange={(e) => setPasso(i, { ator: e.target.value })} title="Quem executa (posição)">
                        {slots.map((s) => <option key={s.id} value={s.id}>{nomeSlot(s.id)}</option>)}
                      </select>
                      <select value={passo.acao} onChange={(e) => setPasso(i, { acao: e.target.value as AcaoJogada })} title="Ação">
                        {ACOES_JOGADA.map((a) => <option key={a} value={a}>{ACAO_INFO[a].icone} {ACAO_INFO[a].label}</option>)}
                      </select>
                      {info.precisaDestino ? (
                        <select value={passo.destino ?? ''} onChange={(e) => setPasso(i, { destino: e.target.value || undefined })} title="Para quem">
                          <option value="">— destino —</option>
                          {slots.filter((s) => s.id !== passo.ator).map((s) => <option key={s.id} value={s.id}>{nomeSlot(s.id)}</option>)}
                        </select>
                      ) : <span className="muted" style={{ fontSize: '0.68rem', alignSelf: 'center' }}>{info.desc}</span>}
                    </div>
                    {avPasso && <small className="muted" style={{ display: 'block', marginTop: 2 }}>{avPasso.parecer}</small>}
                  </div>
                );
              })}
              <div className="flex wrap" style={{ gap: '0.4rem', marginTop: '0.5rem' }}>
                <button className="secondary" onClick={addPasso} disabled={rascunho.passos.length >= 6}>+ Passo</button>
                <span style={{ flex: 1 }} />
                <button className="ghost" onClick={() => { setRascunho(null); setEditandoId(null); }}>Cancelar</button>
                <button onClick={() => { salvarJogada(rascunho); setEditandoId(null); setRascunho(null); }}>💾 Salvar jogada</button>
              </div>

              {avaliacaoRascunho && (
                <div className="noticia" style={{ margin: '0.7rem 0 0', borderLeftColor: COR_NOTA(avaliacaoRascunho.nota), fontSize: '0.78rem' }}>
                  <b>🎙️ Analista — nota {avaliacaoRascunho.nota}:</b> {avaliacaoRascunho.parecer}
                </div>
              )}
            </div>
          )}
        </div>

        {/* ═══ Coluna 3 — Campo com setas ═══ */}
        <div className="pj-col">
          <div className="card">
            <h3 className="pr-h">🏟️ Coreografia no Campo</h3>
            <div className="campo-tatico">
              <div className="squad-pitch-circle" />
              <div className="squad-pitch-area-top" />
              <div className="squad-pitch-area-bottom" />
              {/* Setas numeradas da jogada em edição */}
              {rascunho && (
                <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 2 }} viewBox="0 0 100 100" preserveAspectRatio="none">
                  <defs>
                    <marker id="pj-seta" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                      <path d="M0,0 L6,3 L0,6 Z" fill="#f59e0b" />
                    </marker>
                  </defs>
                  {rascunho.passos.map((passo, i) => {
                    const de = slots.find((s) => s.id === passo.ator);
                    const para = passo.destino ? slots.find((s) => s.id === passo.destino) : null;
                    if (!de) return null;
                    if (para) {
                      return (
                        <g key={i}>
                          <line x1={de.x} y1={de.y} x2={para.x} y2={para.y} stroke="#f59e0b" strokeWidth="0.7" strokeDasharray={passo.acao === 'infiltrar' ? '2 1.4' : undefined} markerEnd="url(#pj-seta)" opacity="0.9" />
                          <circle cx={(de.x + para.x) / 2} cy={(de.y + para.y) / 2} r="2.6" fill="#111827" />
                          <text x={(de.x + para.x) / 2} y={(de.y + para.y) / 2 + 1.1} textAnchor="middle" fontSize="3" fill="#fff" fontWeight="bold">{i + 1}</text>
                        </g>
                      );
                    }
                    // Ação sem destino: badge no próprio ator (deslocado p/ frente se finaliza).
                    const finaliza = ACAO_INFO[passo.acao].finaliza;
                    const dy = finaliza ? -8 : -5;
                    return (
                      <g key={i}>
                        {finaliza && <line x1={de.x} y1={de.y} x2={de.x} y2={Math.max(2, de.y + dy)} stroke="#dc2626" strokeWidth="0.8" markerEnd="url(#pj-seta)" />}
                        <circle cx={de.x + 4} cy={de.y - 4} r="2.6" fill={finaliza ? '#dc2626' : '#111827'} />
                        <text x={de.x + 4} y={de.y - 2.9} textAnchor="middle" fontSize="3" fill="#fff" fontWeight="bold">{i + 1}</text>
                      </g>
                    );
                  })}
                </svg>
              )}
              {slots.map((slot) => {
                const j = campoMap.get(slot.id) ?? null;
                const envolvido = rascunho?.passos.some((p) => p.ator === slot.id || p.destino === slot.id);
                return (
                  <div key={slot.id} className="campo-slot" style={{ left: `${slot.x}%`, top: `${slot.y}%` }}>
                    <div className="campo-card" style={{ opacity: rascunho && !envolvido ? 0.45 : 1, borderColor: envolvido ? '#f59e0b' : undefined }}>
                      <div className="campo-badge">{slot.pos}</div>
                      <div className="campo-nome">{j ? j.nome.split(' ')[0] : '—'}</div>
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="muted" style={{ fontSize: '0.7rem', margin: '0.5rem 0 0' }}>
              Setas cheias = bola · tracejadas = movimento sem bola · vermelho = finalização. Os
              atores são POSIÇÕES: trocar o elenco reavalia a jogada com os novos ocupantes.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

const PJ_CSS = `
.pj-grid { display: grid; grid-template-columns: minmax(240px, 0.9fr) minmax(300px, 1.1fr) minmax(280px, 1fr); gap: 0.85rem; align-items: start; }
@media (max-width: 1100px) { .pj-grid { grid-template-columns: 1fr; } }
.pj-col { display: flex; flex-direction: column; gap: 0.85rem; min-width: 0; }
.pj label { display: block; font-size: 0.64rem; text-transform: uppercase; letter-spacing: 0.5px; color: var(--muted); font-weight: 700; margin: 0.5rem 0 0.2rem; }
.pj select, .pj input { width: 100%; }
.pj-sit-head { font-size: 0.72rem; font-weight: 800; margin: 0.4rem 0 0.25rem; }
.pj-item { display: flex; align-items: center; gap: 0.4rem; border: 1px solid var(--border); border-radius: 8px; padding: 0.28rem 0.45rem; margin-bottom: 0.25rem; background: var(--surface-2); font-size: 0.78rem; }
.pj-item.sel { box-shadow: inset 3px 0 0 var(--primary); }
.pj-item-nome { flex: 1; font-weight: 700; cursor: pointer; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pj-item button { padding: 0 0.3rem; font-size: 0.72rem; }
.pj-star { background: none; border: none; cursor: pointer; opacity: 0.25; filter: grayscale(1); }
.pj-star.on { opacity: 1; filter: none; }
.pj-passo { border: 1px solid var(--border); border-left-width: 4px; border-radius: 8px; padding: 0.35rem 0.5rem; margin-bottom: 0.4rem; background: var(--surface-2); }
.pj-passo-head { display: flex; align-items: center; gap: 0.4rem; margin-bottom: 0.25rem; font-size: 0.76rem; }
.pj-passo-head button { padding: 0 0.3rem; font-size: 0.68rem; }
.pj-passo-num { font-weight: 900; color: var(--muted); }
.pj-passo-grid { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 0.3rem; }
.pj-passo-grid select { font-size: 0.7rem; padding: 0.2rem 0.25rem; }
`;
