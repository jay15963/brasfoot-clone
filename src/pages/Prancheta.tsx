import { useTimeAtivo } from '../lib/timeAtivo';
import { useMemo, useState } from 'react';
import { useDatabaseStore } from '../store/database';
import { useGameStore } from '../store/game';
import {
  FORMACOES, INTENSIDADES, INTENSIDADE_INFO, MENTALIDADES, MENTALIDADE_INFO,
  FOCOS_ATAQUE, FOCO_INFO, ESTRATEGIAS, ESTRATEGIA_INFO, SLIDER_INFO, SLIDERS_PADRAO,
  FUNCOES_POSICAO, funcaoInfo, TATICA_PADRAO, CARACTERISTICA_INFO,
  type Jogador, type SlidersTatica, type FuncaoSlot, type Estrategia, type Formacao,
} from '../types/domain';
import { funcaoPadraoSlot } from '../engine/harmonia';
import { FORMACAO_SLOTS, montarEscalacaoCampo } from '../engine/formacoes';
import { avaliarEquipe, corSintonia, sintoniaJogadorSlot, obterHeroiSlotIdEfetivo } from '../engine/sintonia';
import { atributosDe, ATRIBUTOS_LABEL, funcaoNaturalDe, estrategiaPreferidaDe, type Atributos } from '../engine/atributos';
import { indisponibilidade } from '../engine/disciplina';
import { EstrelatoBadge } from '../components/StatusJogador';
import { Modal } from '../components/Modal';
import { PranchetaJogadas } from './PranchetaJogadas';

const COR_SINTONIA: Record<string, string> = { verde: '#16a34a', amarelo: '#d97706', vermelho: '#dc2626' };

/**
 * PRANCHETA TÁTICA (3 colunas):
 *  esquerda = coletivo (formação, intensidade, estratégia, sliders, táticas salvas);
 *  meio     = funções por POSIÇÃO (slot) + especializadores + herói;
 *  direita  = campo com feedback verde/amarelo/vermelho + nota do sistema + alertas +
 *             listas de preferência por posição (clique numa posição do campo).
 */
export function Prancheta({
  modoInicial,
  onTrocarModo,
}: {
  modoInicial?: 'tatica' | 'jogadas';
  onTrocarModo?: (modo: 'tatica' | 'jogadas') => void;
} = {}) {
  const dataAtual = useGameStore((s) => s.dataAtual);
  const taticasSalvas = useGameStore((s) => s.taticasSalvas);
  const salvarTaticaAtual = useGameStore((s) => s.salvarTaticaAtual);
  const aplicarTaticaSalva = useGameStore((s) => s.aplicarTaticaSalva);
  const excluirTaticaSalva = useGameStore((s) => s.excluirTaticaSalva);

  const { time } = useTimeAtivo();
  const setTatica = useDatabaseStore((s) => s.setTatica);
  const setOrdemPosicao = useDatabaseStore((s) => s.setOrdemPosicao);
  const setEscalacao = useDatabaseStore((s) => s.setEscalacaoJogador);
  const setEscalacaoCampo = useDatabaseStore((s) => s.setEscalacaoCampo);

  const [slotAberto, setSlotAberto] = useState<string | null>(null);
  const [nomeTatica, setNomeTatica] = useState('');
  const [taticaSel, setTaticaSel] = useState('');
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [bancoSelId, setBancoSelId] = useState<string | null>(null);
  const [subAbaLocal, setSubAbaLocal] = useState<'tatica' | 'jogadas'>(modoInicial ?? 'tatica');
  const subAba = modoInicial ?? subAbaLocal;
  const setSubAba = (m: 'tatica' | 'jogadas') => {
    setSubAbaLocal(m);
    onTrocarModo?.(m);
  };

  const tatica = { ...TATICA_PADRAO, ...(time?.tatica ?? {}) };
  const sliders: SlidersTatica = { ...SLIDERS_PADRAO, ...(tatica.sliders ?? {}) };
  const slots = FORMACAO_SLOTS[tatica.formacao] ?? FORMACAO_SLOTS['4-4-2'];

  const campoMap = useMemo(
    () => (time ? montarEscalacaoCampo(time, tatica.formacao) : new Map<string, Jogador | null>()),
    [time, tatica.formacao, time?.jogadores, time?.escalacaoCampo],
  );
  const avaliacao = useMemo(() => avaliarEquipe(time?.tatica, campoMap), [time?.tatica, campoMap]);

  if (!time) return <div className="card">Nenhum time selecionado.</div>;
  const tid = time.id;

  const reservas = time.jogadores.filter((j) => j.escalado === 'reserva');

  // ── helpers ──
  const setSlider = (k: keyof SlidersTatica, v: number) =>
    setTatica(tid, { sliders: { ...sliders, [k]: v } });
  const setFuncao = (slotId: string, patch: Partial<FuncaoSlot>) => {
    const atual = tatica.funcoesPorSlot ?? {};
    const slotObj = slots.find((s) => s.id === slotId);
    const base: FuncaoSlot = atual[slotId] ?? { funcao: slotObj ? funcaoPadraoSlot(slotObj, slots) : 'volante-contencao' };
    const cfg: FuncaoSlot = { ...base, ...patch };
    setTatica(tid, { funcoesPorSlot: { ...atual, [slotId]: cfg } });
  };
  const funcaoDoSlot = (slotId: string, _pos: (typeof slots)[number]['pos']) => {
    const cfg = tatica.funcoesPorSlot?.[slotId]?.funcao;
    if (cfg) return cfg;
    const slotObj = slots.find((s) => s.id === slotId);
    return slotObj ? funcaoPadraoSlot(slotObj, slots) : 'volante-contencao';
  };

  const campoIds: Record<string, string> = {};
  campoMap.forEach((j, sid) => { if (j) campoIds[sid] = j.id; });

  function lerDados(e: React.DragEvent): { jid: string; origem: string } | null {
    try { return JSON.parse(e.dataTransfer.getData('text/plain')); } catch { return null; }
  }
  function aplicarTrocaSlot(slotDestino: string, jid: string, origem: string) {
    const novo = { ...campoIds };
    const ocupanteDestino = novo[slotDestino];
    if (origem === 'banco') {
      if (jid === ocupanteDestino) return;
      if (ocupanteDestino) setEscalacao(tid, ocupanteDestino, 'reserva');
      setEscalacao(tid, jid, 'titular');
      novo[slotDestino] = jid;
    } else {
      if (origem === slotDestino) return;
      novo[slotDestino] = jid;
      if (ocupanteDestino) novo[origem] = ocupanteDestino; else delete novo[origem];
    }
    setEscalacaoCampo(tid, novo);
  }
  function onDropSlot(slotDestino: string, e: React.DragEvent) {
    e.preventDefault();
    const dados = lerDados(e);
    if (!dados) return;
    aplicarTrocaSlot(slotDestino, dados.jid, dados.origem);
  }
  function onTapSlot(slotId: string) {
    if (bancoSelId) {
      aplicarTrocaSlot(slotId, bancoSelId, 'banco');
      setBancoSelId(null);
    } else {
      setSlotAberto(slotId);
    }
  }

  // ── listas de preferência do slot aberto ──
  const slotSel = slotAberto ? slots.find((s) => s.id === slotAberto) ?? null : null;
  const filaSlot: string[] = slotSel ? (time.ordemPosicao?.[slotSel.id] ?? []) : [];
  const filaJogadores = filaSlot
    .map((id) => time.jogadores.find((j) => j.id === id))
    .filter((j): j is Jogador => !!j);
  const foraDaFila = slotSel
    ? time.jogadores
        .filter((j) => !filaSlot.includes(j.id))
        .sort((a, b) => sintoniaJogadorSlot(b, slotSel.pos, funcaoDoSlot(slotSel.id, slotSel.pos), tatica) -
          sintoniaJogadorSlot(a, slotSel.pos, funcaoDoSlot(slotSel.id, slotSel.pos), tatica))
    : [];

  const moveFila = (from: number, to: number) => {
    if (!slotSel || to < 0 || to >= filaSlot.length) return;
    const nova = [...filaSlot];
    const [item] = nova.splice(from, 1);
    nova.splice(to, 0, item);
    setOrdemPosicao(tid, slotSel.id, nova);
  };

  const heroiSlotIdEfetivo = obterHeroiSlotIdEfetivo(tatica, slots);
  const heroiJogador = heroiSlotIdEfetivo ? campoMap.get(heroiSlotIdEfetivo) ?? null : null;

  return (
    <div className="prancheta">
      <style>{PRANCHETA_CSS}</style>

      {/* Sub-abas: tática coletiva/funções × playbook de jogadas coreografadas */}
      <div className="segmented" style={{ marginBottom: '0.85rem', width: 'fit-content' }}>
        <button className={subAba === 'tatica' ? 'active' : ''} onClick={() => setSubAba('tatica')}>♟️ Tática</button>
        <button className={subAba === 'jogadas' ? 'active' : ''} onClick={() => setSubAba('jogadas')}>📖 Jogadas</button>
      </div>

      {subAba === 'jogadas' && <PranchetaJogadas />}

      <div className="pr-grid" style={subAba === 'jogadas' ? { display: 'none' } : undefined}>
        {/* ═══════════ COLUNA ESQUERDA — Coletivo ═══════════ */}
        <div className="pr-col">
          <div className="card">
            <h3 className="pr-h">⚙️ Sistema de Jogo</h3>
            <label>Formação Tática</label>
            <select value={tatica.formacao} onChange={(e) => setTatica(tid, { formacao: e.target.value as Formacao })}>
              {FORMACOES.map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
            <label>Intensidade</label>
            <select value={tatica.intensidade} onChange={(e) => setTatica(tid, { intensidade: e.target.value as typeof tatica.intensidade })}>
              {INTENSIDADES.map((i) => <option key={i} value={i}>{INTENSIDADE_INFO[i].label}</option>)}
            </select>
            <small className="muted">{INTENSIDADE_INFO[tatica.intensidade].desc}</small>
            <div className="pr-row2">
              <div>
                <label>Mentalidade</label>
                <select value={tatica.mentalidade} onChange={(e) => setTatica(tid, { mentalidade: e.target.value as typeof tatica.mentalidade })}>
                  {MENTALIDADES.map((m) => <option key={m} value={m}>{MENTALIDADE_INFO[m].label}</option>)}
                </select>
              </div>
              <div>
                <label>Foco de Ataque</label>
                <select value={tatica.focoAtaque} onChange={(e) => setTatica(tid, { focoAtaque: e.target.value as typeof tatica.focoAtaque })}>
                  {FOCOS_ATAQUE.map((f) => <option key={f} value={f}>{FOCO_INFO[f].label}</option>)}
                </select>
              </div>
            </div>
          </div>

          <div className="card">
            <h3 className="pr-h">🧠 Estratégia</h3>
            <select value={tatica.estrategia ?? 'equilibrada'} onChange={(e) => setTatica(tid, { estrategia: e.target.value as Estrategia })}>
              {ESTRATEGIAS.map((es) => <option key={es} value={es}>{ESTRATEGIA_INFO[es].icone} {ESTRATEGIA_INFO[es].label}</option>)}
            </select>
            <small className="muted" style={{ display: 'block', marginTop: '0.35rem' }}>
              {ESTRATEGIA_INFO[tatica.estrategia ?? 'equilibrada'].desc}
            </small>
            {(tatica.estrategia === 'jogar-pelo-craque') && (
              <div className="noticia" style={{ margin: '0.5rem 0 0', borderLeftColor: '#d97706', background: 'rgba(217,119,6,0.08)', fontSize: '0.75rem' }}>
                👑 Herói atual: <strong>{heroiJogador ? heroiJogador.nome : 'NENHUM — clique na coroa de um slot na coluna do meio'}</strong>
              </div>
            )}
          </div>

          <div className="card">
            <h3 className="pr-h">🎚️ Parâmetros Finos</h3>
            {(Object.keys(SLIDER_INFO) as (keyof SlidersTatica)[]).map((k) => {
              const desabilitado = k === 'dependenciaCraque' && !tatica.heroiSlotId;
              return (
                <div key={k} className="pr-slider" style={desabilitado ? { opacity: 0.45 } : undefined}>
                  <div className="pr-slider-head">
                    <span>{SLIDER_INFO[k].label}</span>
                    <b>{sliders[k]}</b>
                  </div>
                  <input
                    type="range" min={0} max={100} value={sliders[k]} disabled={desabilitado}
                    onChange={(e) => setSlider(k, +e.target.value)}
                  />
                  <div className="pr-slider-ends"><span>{SLIDER_INFO[k].min}</span><span>{SLIDER_INFO[k].max}</span></div>
                </div>
              );
            })}
          </div>

          <div className="card">
            <h3 className="pr-h">💾 Táticas Salvas</h3>
            <div className="flex" style={{ gap: '0.35rem' }}>
              <input placeholder="Nome (ex.: Time A pressão)" value={nomeTatica} onChange={(e) => setNomeTatica(e.target.value)} style={{ flex: 1 }} />
              <button disabled={!nomeTatica.trim()} onClick={() => { salvarTaticaAtual(nomeTatica); setNomeTatica(''); }}>Salvar</button>
            </div>
            <small className="muted">Salva TUDO: tática, funções, sliders, escalação e filas de preferência.</small>
            {taticasSalvas.length > 0 && (
              <div className="flex wrap" style={{ gap: '0.35rem', marginTop: '0.5rem' }}>
                <select value={taticaSel} onChange={(e) => setTaticaSel(e.target.value)} style={{ flex: '1 1 140px' }}>
                  <option value="">— Escolher tática —</option>
                  {taticasSalvas.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
                </select>
                <button disabled={!taticaSel} onClick={() => aplicarTaticaSalva(taticaSel)} title="Aplica tudo desta tática">Aplicar</button>
                <button className="danger" disabled={!taticaSel} onClick={() => { excluirTaticaSalva(taticaSel); setTaticaSel(''); }}>🗑️</button>
              </div>
            )}
          </div>
        </div>

        {/* ═══════════ COLUNA DO MEIO — Funções por posição ═══════════ */}
        <div className="pr-col">
          <div className="card">
            <h3 className="pr-h">🎯 Funções por Posição <small className="muted" style={{ fontWeight: 400 }}>(pertencem ao SLOT, não ao jogador)</small></h3>
            <div className="pr-slots">
              {slots.map((slot) => {
                const j = campoMap.get(slot.id) ?? null;
                const av = avaliacao.slots.find((a) => a.slot.id === slot.id);
                const cfg = tatica.funcoesPorSlot?.[slot.id];
                const fId = funcaoDoSlot(slot.id, slot.pos);
                const info = funcaoInfo(slot.pos, fId);
                const ehHeroi = heroiSlotIdEfetivo === slot.id;
                return (
                  <div key={slot.id} className="pr-slot" style={{ borderLeftColor: av ? COR_SINTONIA[av.cor] : 'var(--border)' }}>
                    <div className="pr-slot-head">
                      <span className={`tag pos-${slot.pos}`}>{slot.pos}</span>
                      <strong className="pr-slot-nome">
                        {j ? j.nome : <span className="muted">— vazio —</span>}
                        {j && <EstrelatoBadge j={j} />}
                      </strong>
                      {j && <span className="pr-sint" style={{ color: COR_SINTONIA[av?.cor ?? 'amarelo'] }}>{Math.round((av?.sintonia ?? 0) * 100)}%</span>}
                      <button
                        className={`pr-heroi${ehHeroi ? ' on' : ''}`}
                        title={ehHeroi ? 'Remover herói' : 'Definir este slot como o HERÓI do time'}
                        onClick={() => setTatica(tid, { heroiSlotId: ehHeroi ? 'none' : slot.id })}
                      >👑</button>
                    </div>
                    <select value={fId} onChange={(e) => setFuncao(slot.id, { funcao: e.target.value })}>
                      {FUNCOES_POSICAO[slot.pos].map((f) => (
                        <option key={f.id} value={f.id}>{f.label}{f.heroi ? ' 👑' : ''}</option>
                      ))}
                    </select>
                    <small className="muted">{info.desc}</small>
                    {/* 🧬 Raio-X do jogador: característica + atributos (chave da função em destaque) */}
                    {j && (() => {
                      const attrs = atributosDe(j);
                      const chaves = info.atributos as (keyof Atributos)[];
                      const visiveis = (Object.keys(ATRIBUTOS_LABEL) as (keyof Atributos)[])
                        .filter((k) => (j.posicao === 'GOL' ? true : !['defesaGol', 'saidaGol', 'reposicao'].includes(k)));
                      const corVal = (v: number) => (v >= 75 ? '#16a34a' : v >= 58 ? '#d97706' : '#dc2626');
                      return (
                        <div style={{ marginTop: '0.35rem' }}>
                          {j.caracteristica && (
                            <span className="pr-trait" title={CARACTERISTICA_INFO[j.caracteristica].descricao}>
                              {CARACTERISTICA_INFO[j.caracteristica].icone} {j.caracteristica}
                            </span>
                          )}
                          <div className="pr-attrs-mini">
                            {visiveis.map((k) => (
                              <span key={k} className={`pr-attr-mini${chaves.includes(k) ? ' chave' : ''}`}
                                title={chaves.includes(k) ? `${ATRIBUTOS_LABEL[k]} — atributo-CHAVE da função ${info.label}` : ATRIBUTOS_LABEL[k]}>
                                <span>{ATRIBUTOS_LABEL[k].replace(' (GL)', '')}</span>
                                <b style={{ color: corVal(attrs[k]) }}>{attrs[k]}</b>
                              </span>
                            ))}
                          </div>
                        </div>
                      );
                    })()}
                    <div className="pr-espec">
                      <select value={cfg?.especial?.lado ?? 'livre'} onChange={(e) => setFuncao(slot.id, { especial: { ...(cfg?.especial ?? {}), lado: e.target.value as 'esquerda' | 'direita' | 'livre' } })} title="Lado preferencial">
                        <option value="livre">Lado: livre</option>
                        <option value="esquerda">Lado: esquerda</option>
                        <option value="direita">Lado: direita</option>
                      </select>
                      <select value={cfg?.especial?.arriscar ?? 'media'} onChange={(e) => setFuncao(slot.id, { especial: { ...(cfg?.especial ?? {}), arriscar: e.target.value as 'baixa' | 'media' | 'alta' } })} title="Licença para arriscar">
                        <option value="baixa">Risco: baixo</option>
                        <option value="media">Risco: médio</option>
                        <option value="alta">Risco: alto</option>
                      </select>
                      <select value={cfg?.especial?.semBola ?? 'recompoe'} onChange={(e) => setFuncao(slot.id, { especial: { ...(cfg?.especial ?? {}), semBola: e.target.value as 'pressiona' | 'recompoe' | 'flutua' } })} title="Comportamento sem bola">
                        <option value="pressiona">S/ bola: pressiona</option>
                        <option value="recompoe">S/ bola: recompõe</option>
                        <option value="flutua">S/ bola: flutua</option>
                      </select>
                      <label className="pr-chk" title="Participa das bolas paradas ofensivas">
                        <input type="checkbox" checked={cfg?.especial?.bolaParada ?? false}
                          onChange={(e) => setFuncao(slot.id, { especial: { ...(cfg?.especial ?? {}), bolaParada: e.target.checked } })} />
                        Bola parada
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="card">
            <h3 className="pr-h">🪑 Banco ({reservas.length}/7)</h3>
            {bancoSelId && (
              <div className="noticia" style={{ margin: '0 0 0.45rem', fontSize: '0.72rem', borderLeftColor: 'var(--info)' }}>
                🔁 Toque em uma posição no campo para colocar <strong>{reservas.find((r) => r.id === bancoSelId)?.nome}</strong>, ou toque novamente para cancelar.
              </div>
            )}
            {reservas.length === 0
              ? <small className="muted">Sem reservas — use os botões Time A/B/Misto na aba Jogadores.</small>
              : (
                <div className="pr-banco">
                  {reservas.map((j) => (
                    <div key={j.id} className={`pr-banco-item${bancoSelId === j.id ? ' sel' : ''}`} draggable
                      onDragStart={(e) => e.dataTransfer.setData('text/plain', JSON.stringify({ jid: j.id, origem: 'banco' }))}
                      onClick={() => setBancoSelId((prev) => (prev === j.id ? null : j.id))}
                      title="Arraste ou toque para escalar numa posição do campo">
                      <span className={`tag pos-${j.posicao}`}>{j.posicao}</span> {j.nome.split(' ')[0]} <b>{j.habilidade}</b> <span className="muted">⚡{j.energia}%</span>
                    </div>
                  ))}
                </div>
              )}
          </div>
        </div>

        {/* ═══════════ COLUNA DIREITA — Campo + feedback ═══════════ */}
        <div className="pr-col pr-col-campo">
          <div className="card">
            <div className="flex between" style={{ alignItems: 'baseline' }}>
              <h3 className="pr-h" style={{ margin: 0 }}>🏟️ Sintonia do Sistema</h3>
              <span className="flex" style={{ gap: '0.7rem', alignItems: 'baseline' }}>
                <span title="Harmonia da COMPOSIÇÃO de funções (largura, contenção, criação, referência...)" style={{ fontSize: '0.78rem', fontWeight: 800, color: avaliacao.harmonia.nota >= 72 ? '#16a34a' : avaliacao.harmonia.nota >= 48 ? '#d97706' : '#dc2626' }}>
                  🧩 Harmonia {avaliacao.harmonia.nota}
                </span>
                <span className="pr-nota" style={{ color: avaliacao.nota >= 72 ? '#16a34a' : avaliacao.nota >= 48 ? '#d97706' : '#dc2626' }}>
                  {avaliacao.nota}<small>/100</small>
                </span>
              </span>
            </div>
            <p className="muted" style={{ fontSize: '0.72rem', margin: '0.25rem 0 0.5rem' }}>
              🟢 encaixe perfeito · 🟡 serve · 🔴 fora da função. Clique numa posição para a FILA DE PREFERÊNCIA.
            </p>
            <div className="campo-tatico" onDragOver={(e) => e.preventDefault()}>
              <div className="squad-pitch-circle" />
              <div className="squad-pitch-area-top" />
              <div className="squad-pitch-area-bottom" />
              {slots.map((slot) => {
                const j = campoMap.get(slot.id) ?? null;
                const av = avaliacao.slots.find((a) => a.slot.id === slot.id);
                const cor = COR_SINTONIA[av?.cor ?? 'amarelo'];
                const ehHeroi = heroiSlotIdEfetivo === slot.id;
                const indisp = j ? indisponibilidade(j, null, dataAtual) : null;
                return (
                  <div key={slot.id} className="campo-slot" style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
                    onDragOver={(e) => e.preventDefault()} onDrop={(e) => onDropSlot(slot.id, e)}>
                    {j ? (
                      <div className={`campo-card pr-campo${ehHeroi ? ' pr-heroi-glow' : ''}${bancoSelId ? ' pr-alvo' : ''}`} draggable
                        style={{ borderColor: cor, boxShadow: `0 0 0 2px ${cor}55` }}
                        onDragStart={(e) => e.dataTransfer.setData('text/plain', JSON.stringify({ jid: j.id, origem: slot.id }))}
                        onClick={() => onTapSlot(slot.id)}
                        title={`${j.nome} · sintonia ${Math.round((av?.sintonia ?? 0) * 100)}% — clique para a fila de preferência`}>
                        <div className="campo-badge" style={{ borderColor: cor }}>{ehHeroi ? '👑' : slot.pos}</div>
                        <div className="campo-nome">{j.nome.split(' ')[0]}{indisp ? (indisp === 'lesionado' ? ' 🚑' : ' 🟥') : ''}</div>
                        <div className="campo-ovr" style={{ color: cor, fontWeight: 800 }}>{Math.round((av?.sintonia ?? 0) * 100)}%</div>
                        <div className="campo-en">⚡{j.energia}%</div>
                      </div>
                    ) : (
                      <div className="campo-vazio" style={{ borderColor: cor }} onClick={() => onTapSlot(slot.id)}>{slot.pos}</div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {avaliacao.alertas.length > 0 && (
            <div className="card">
              <h3 className="pr-h">⚠️ O que o adversário vai explorar</h3>
              <ul className="pr-alertas">
                {avaliacao.alertas.map((a, i) => <li key={i}>{a}</li>)}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* ═══════════ Painel: fila de preferência do slot ═══════════ */}
      <Modal open={!!slotSel} onClose={() => setSlotAberto(null)}
        title={slotSel ? `Fila de preferência — ${slotSel.pos} (${funcaoInfo(slotSel.pos, funcaoDoSlot(slotSel.id, slotSel.pos)).label})` : ''} size="md">
        {slotSel && (
          <div>
            <p className="muted" style={{ marginTop: 0, fontSize: '0.78rem' }}>
              O <strong>1º da fila</strong> é o preferido desta posição. Suspenso/lesionado/fora do clube → entra o
              próximo. Fila vazia → escalação automática. Arraste para reordenar.
            </p>
            {filaJogadores.length === 0 && <p className="muted">Fila vazia — adicione jogadores abaixo.</p>}
            <div className="pr-fila">
              {filaJogadores.map((j, idx) => {
                const sint = sintoniaJogadorSlot(j, slotSel.pos, funcaoDoSlot(slotSel.id, slotSel.pos), tatica);
                const indisp = indisponibilidade(j, null, dataAtual);
                return (
                  <div key={j.id} className="pr-fila-item" draggable
                    onDragStart={() => setDragIdx(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => { if (dragIdx !== null && dragIdx !== idx) moveFila(dragIdx, idx); setDragIdx(null); }}>
                    <span className="pr-fila-num">{idx + 1}º</span>
                    <span className={`tag pos-${j.posicao}`}>{j.posicao}</span>
                    <strong style={{ flex: 1 }}>{j.nome}<EstrelatoBadge j={j} />{indisp ? (indisp === 'lesionado' ? ' 🚑' : ' 🟥') : ''}</strong>
                    <span style={{ color: COR_SINTONIA[corSintonia(sint)], fontWeight: 700 }}>{Math.round(sint * 100)}%</span>
                    <span className="muted">⚡{j.energia}%</span>
                    <button className="ghost" title="Subir" disabled={idx === 0} onClick={() => moveFila(idx, idx - 1)}>▲</button>
                    <button className="ghost" title="Descer" disabled={idx === filaJogadores.length - 1} onClick={() => moveFila(idx, idx + 1)}>▼</button>
                    <button className="ghost text-danger" title="Remover da fila"
                      onClick={() => setOrdemPosicao(tid, slotSel.id, filaSlot.filter((id) => id !== j.id))}>✕</button>
                  </div>
                );
              })}
            </div>
            <label style={{ marginTop: '0.6rem', display: 'block' }}>Adicionar à fila (ordenado por sintonia)</label>
            <select value="" onChange={(e) => { if (e.target.value) setOrdemPosicao(tid, slotSel.id, [...filaSlot, e.target.value]); }}>
              <option value="">— escolher jogador —</option>
              {foraDaFila.map((j) => {
                const sint = sintoniaJogadorSlot(j, slotSel.pos, funcaoDoSlot(slotSel.id, slotSel.pos), tatica);
                return <option key={j.id} value={j.id}>{j.posicao} · {j.nome} ({j.habilidade}) — sintonia {Math.round(sint * 100)}%</option>;
              })}
            </select>

            {/* Raio-X do titular atual do slot */}
            {(() => {
              const j = campoMap.get(slotSel.id);
              if (!j) return null;
              const attrs = atributosDe(j);
              const chaves = funcaoInfo(slotSel.pos, funcaoDoSlot(slotSel.id, slotSel.pos)).atributos as (keyof Atributos)[];
              return (
                <div style={{ marginTop: '0.8rem' }}>
                  <label>Raio-X de {j.nome.split(' ')[0]} (atributos-chave da função em destaque)</label>
                  <div className="pr-attrs">
                    {(Object.keys(ATRIBUTOS_LABEL) as (keyof Atributos)[])
                      .filter((k) => j.posicao === 'GOL' || !['defesaGol', 'saidaGol', 'reposicao'].includes(k))
                      .map((k) => (
                        <div key={k} className={`pr-attr${chaves.includes(k) ? ' chave' : ''}`}>
                          <span>{ATRIBUTOS_LABEL[k]}</span><b>{attrs[k]}</b>
                        </div>
                      ))}
                  </div>
                  <small className="muted">
                    Função natural: <strong>{funcaoInfo(j.posicao, funcaoNaturalDe(j)).label}</strong> ·
                    Estratégia preferida: <strong>{ESTRATEGIA_INFO[estrategiaPreferidaDe(j)].label}</strong>
                  </small>
                </div>
              );
            })()}
          </div>
        )}
      </Modal>
    </div>
  );
}

const PRANCHETA_CSS = `
.pr-grid { display: grid; grid-template-columns: minmax(230px, 0.9fr) minmax(300px, 1.15fr) minmax(280px, 1fr); gap: 0.85rem; align-items: start; }
@media (max-width: 1100px) { .pr-grid { grid-template-columns: 1fr; } }
.pr-col { display: flex; flex-direction: column; gap: 0.85rem; min-width: 0; }
.pr-h { margin: 0 0 0.55rem; font-size: 0.95rem; }
.prancheta label { display: block; font-size: 0.64rem; text-transform: uppercase; letter-spacing: 0.5px; color: var(--muted); font-weight: 700; margin: 0.5rem 0 0.2rem; }
.prancheta select, .prancheta input[type="text"], .prancheta input:not([type]) { width: 100%; }
.pr-row2 { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; }
.pr-slider { margin-bottom: 0.45rem; }
.pr-slider input[type=range] { width: 100%; }
.pr-slider-head { display: flex; justify-content: space-between; font-size: 0.72rem; font-weight: 700; }
.pr-slider-ends { display: flex; justify-content: space-between; font-size: 0.6rem; color: var(--muted); margin-top: -2px; }
.pr-slots { display: flex; flex-direction: column; gap: 0.5rem; }
.pr-slot { border: 1px solid var(--border); border-left-width: 4px; border-radius: 8px; padding: 0.45rem 0.55rem; background: var(--surface-2); }
.pr-slot-head { display: flex; align-items: center; gap: 0.4rem; margin-bottom: 0.25rem; }
.pr-slot-nome { flex: 1; font-size: 0.8rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pr-sint { font-size: 0.74rem; font-weight: 800; }
.pr-heroi { background: none; border: 1px solid var(--border); border-radius: 6px; padding: 0 0.3rem; cursor: pointer; opacity: 0.35; font-size: 0.85rem; }
.pr-heroi.on { opacity: 1; border-color: #d97706; background: rgba(217,119,6,0.12); }
.pr-trait { display: inline-block; font-size: 0.62rem; font-weight: 800; border: 1px solid var(--border); border-radius: 999px; padding: 0.08rem 0.45rem; background: var(--surface); margin-bottom: 0.25rem; }
.pr-attrs-mini { display: grid; grid-template-columns: repeat(3, 1fr); gap: 2px; }
.pr-attr-mini { display: flex; justify-content: space-between; align-items: center; gap: 3px; font-size: 0.58rem; padding: 0.06rem 0.3rem; border-radius: 4px; background: var(--surface); border: 1px solid var(--border-soft); color: var(--muted); overflow: hidden; white-space: nowrap; }
.pr-attr-mini b { font-size: 0.62rem; }
.pr-attr-mini.chave { border-color: var(--primary); background: rgba(37,99,235,0.07); color: var(--text); font-weight: 700; }
.pr-espec { display: grid; grid-template-columns: 1fr 1fr; gap: 0.3rem; margin-top: 0.35rem; }
.pr-espec select { font-size: 0.68rem; padding: 0.2rem 0.3rem; }
.pr-chk { display: flex !important; align-items: center; gap: 0.3rem; font-size: 0.66rem !important; text-transform: none !important; margin: 0 !important; }
.pr-banco { display: flex; flex-wrap: wrap; gap: 0.35rem; }
.pr-banco-item { border: 1px solid var(--border); border-radius: 6px; padding: 0.25rem 0.45rem; font-size: 0.72rem; background: var(--surface-2); cursor: grab; }
.pr-banco-item.sel { border-color: var(--primary); background: var(--primary-glow); box-shadow: 0 0 0 1px var(--primary); }
.pr-alvo { animation: pr-pulse 0.85s ease-in-out infinite alternate; }
@keyframes pr-pulse { from { transform: scale(1); } to { transform: scale(1.06); } }
.pr-nota { font-size: 1.6rem; font-weight: 900; }
.pr-nota small { font-size: 0.8rem; color: var(--muted); font-weight: 600; }
.pr-alertas { margin: 0; padding-left: 1.1rem; font-size: 0.78rem; display: flex; flex-direction: column; gap: 0.3rem; }
.pr-campo { cursor: pointer; }
.pr-heroi-glow { outline: 2px solid #d97706; outline-offset: 2px; }
.pr-fila { display: flex; flex-direction: column; gap: 0.3rem; }
.pr-fila-item { display: flex; flex-wrap: wrap; align-items: center; gap: 0.35rem; border: 1px solid var(--border); border-radius: 8px; padding: 0.3rem 0.45rem; background: var(--surface-2); font-size: 0.76rem; cursor: grab; }
.pr-fila-item button { padding: 0 0.35rem; font-size: 0.7rem; }
.pr-fila-num { font-weight: 900; color: var(--muted); width: 1.6rem; }
.pr-attrs { display: grid; grid-template-columns: repeat(auto-fill, minmax(110px, 1fr)); gap: 0.25rem; margin: 0.3rem 0; }
.pr-attr { display: flex; justify-content: space-between; font-size: 0.68rem; padding: 0.15rem 0.4rem; border-radius: 6px; background: var(--surface-2); border: 1px solid var(--border); }
.pr-attr.chave { border-color: #16a34a; background: rgba(22,163,74,0.08); font-weight: 700; }
`;
