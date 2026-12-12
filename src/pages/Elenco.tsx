import { useTimeAtivo } from '../lib/timeAtivo';
import { useDatabaseStore } from '../store/database';
import { useGameStore } from '../store/game';
import { useState, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { OverallBadge, StatBar, DonutPosicoes, ProgressRing, Histogram, StackedBar, MiniBars } from '../components/viz';
import { Modal } from '../components/Modal';
import { Escudo } from '../components/Escudo';
import {
  TATICA_PADRAO, PAPEIS, papelPadrao,
  CARACTERISTICA_INFO, type Jogador, type Posicao, type Time,
} from '../types/domain';
import { formatMoney } from '../lib/format';
import { instalacoesDe } from '../engine/economia';
import { StatusJogador, EstrelatoBadge, BilingueBadge } from '../components/StatusJogador';
import { Prancheta } from './Prancheta';

const POS_COR: Record<Posicao, string> = {
  GOL: '#d97706', ZAG: '#2563eb', LAT: '#0891b2', MEI: '#16a34a', ATA: '#dc2626',
};

export function Elenco() {
  const dataAtual = useGameStore((s) => s.dataAtual);
  const { time, ehSelecao } = useTimeAtivo();
  const ligas = useDatabaseStore((s) => s.ligas);
  const paises = useDatabaseStore((s) => s.paises);

  const paisesPorId = useMemo(() => new Map(paises.map((p) => [p.id, p])), [paises]);

  const setEscalacao = useDatabaseStore((s) => s.setEscalacaoJogador);
  const trocarEscalacao = useDatabaseStore((s) => s.trocarEscalacao);
  const desescalarTodos = useDatabaseStore((s) => s.desescalarTodos);
  const autoEscalarTime = useDatabaseStore((s) => s.autoEscalarTime);
  const autoEscalarSelecao = useDatabaseStore((s) => s.autoEscalarSelecao);
  // 🏳️ Seleção tem escalação PRÓPRIA (não pode gravar no `escalado` dos jogadores do clube).
  const autoEscalar = (id: string, modo: 'A' | 'B' | 'misto') =>
    ehSelecao ? autoEscalarSelecao(id, modo) : autoEscalarTime(id, modo);
  const setPapelJogador = useDatabaseStore((s) => s.setPapelJogador);

  const [searchParams, setSearchParams] = useSearchParams();
  const queryAba = searchParams.get('aba') as 'jogadores' | 'taticas' | 'jogadas' | 'base';
  const aba = queryAba && ['jogadores', 'taticas', 'jogadas', 'base'].includes(queryAba) ? queryAba : 'jogadores';
  const setAba = (novaAba: 'jogadores' | 'taticas' | 'jogadas' | 'base') => {
    setSearchParams((prev) => {
      const copy = new URLSearchParams(prev);
      copy.set('aba', novaAba);
      return copy;
    });
  };

  const [vista, setVista] = useState<'tabela' | 'cartoes'>('tabela');
  const [filtroPosicao, setFiltroPosicao] = useState<'TODOS' | 'GOL' | 'ZAG' | 'LAT' | 'MEI' | 'ATA'>('TODOS');
  const [swapId, setSwapId] = useState<string | null>(null);
  const [papelMenu, setPapelMenu] = useState<string | null>(null);

  // Locais null-safe: TODOS os hooks abaixo devem rodar mesmo sem time (Rules of Hooks).
  const jogadores = time?.jogadores ?? [];
  const tatica = time?.tatica ?? TATICA_PADRAO;

  const jogadoresFiltrados = useMemo(() => {
    let lista = [...jogadores];
    if (filtroPosicao !== 'TODOS') {
      lista = lista.filter((j) => {
        if (filtroPosicao === 'ZAG' || filtroPosicao === 'LAT') return j.posicao === 'ZAG' || j.posicao === 'LAT';
        return j.posicao === filtroPosicao;
      });
    }
    const posOrder = { GOL: 1, ZAG: 2, LAT: 3, MEI: 4, ATA: 5 };
    const escOrder = { titular: 1, reserva: 2, cortado: 3 };
    return lista.sort((a, b) => {
      const escA = a.escalado ?? 'cortado';
      const escB = b.escalado ?? 'cortado';
      if (escOrder[escA] !== escOrder[escB]) return escOrder[escA] - escOrder[escB];
      if (a.posicao !== b.posicao) return posOrder[a.posicao] - posOrder[b.posicao];
      return b.habilidade - a.habilidade;
    });
  }, [jogadores, filtroPosicao]);

  const titulares = useMemo(() => jogadores.filter((j) => j.escalado === 'titular'), [jogadores]);
  const reservas = useMemo(() => jogadores.filter((j) => j.escalado === 'reserva'), [jogadores]);

  const numGol = titulares.filter((j) => j.posicao === 'GOL').length;

  const forcaTime = useMemo(() => {
    if (titulares.length === 0) return 0;
    const soma = titulares.reduce((acc, j) => acc + j.habilidade * (0.7 + 0.3 * ((j.energia ?? 100) / 100)), 0);
    return Math.round(soma / titulares.length);
  }, [titulares]);
  const moralMedio = titulares.length ? Math.round(titulares.reduce((a, j) => a + (j.moral ?? 70), 0) / titulares.length) : 0;
  const energiaMedia = titulares.length ? Math.round(titulares.reduce((a, j) => a + (j.energia ?? 100), 0) / titulares.length) : 0;
  const quimica = Math.round(time?.quimica ?? 50);

  // ── Analytics do elenco ──
  const analytics = useMemo(() => {
    const js = jogadores;
    const faixas = ['≤20', '21-24', '25-28', '29-32', '33+'];
    const ageBins = faixas.map((f) => ({ label: f, value: 0 }));
    for (const j of js) {
      const i = j.idade <= 20 ? 0 : j.idade <= 24 ? 1 : j.idade <= 28 ? 2 : j.idade <= 32 ? 3 : 4;
      ageBins[i].value++;
    }
    const tier = (h: number) => (h >= 85 ? 0 : h >= 75 ? 1 : h >= 65 ? 2 : h >= 55 ? 3 : 4);
    const tiers = [0, 0, 0, 0, 0];
    for (const j of js) tiers[tier(j.habilidade)]++;
    const tierSegs = [
      { label: 'Elite 85+', value: tiers[0], color: '#15803d' },
      { label: 'Ouro 75+', value: tiers[1], color: '#16a34a' },
      { label: 'Prata 65+', value: tiers[2], color: '#4d7c0f' },
      { label: 'Bronze 55+', value: tiers[3], color: '#d97706' },
      { label: '<55', value: tiers[4], color: '#9ca3af' },
    ];
    const topValor = [...js].sort((a, b) => (b.valor ?? 0) - (a.valor ?? 0)).slice(0, 5)
      .map((j) => ({ label: j.nome.split(' ')[0], value: Math.round(((j.valor ?? 0) / 1_000_000) * 10) / 10, sub: 'M' }));
    const idadeMedia = js.length ? (js.reduce((s, j) => s + j.idade, 0) / js.length).toFixed(1) : '0';
    const valorTotal = js.reduce((s, j) => s + (j.valor ?? 0), 0);
    const folha = js.reduce((s, j) => s + (j.salario ?? 0), 0);
    return { ageBins, tierSegs, topValor, idadeMedia, valorTotal, folha };
  }, [jogadores]);

  function handleEscalarTitular(jId: string) {
    if (titulares.length >= 11) { alert('Você já tem 11 titulares escalados. Remova um antes de adicionar outro.'); return; }
    setEscalacao(currentTeamId, jId, 'titular');
  }
  function handleEscalarReserva(jId: string) {
    if (reservas.length >= 7) { alert('Você já atingiu o limite máximo de 7 reservas.'); return; }
    setEscalacao(currentTeamId, jId, 'reserva');
  }
  function handleCortar(jId: string) { setEscalacao(currentTeamId, jId, 'cortado'); }
  function handleSwapClick(jId: string) {
    if (swapId === null) setSwapId(jId);
    else if (swapId === jId) setSwapId(null);
    else { trocarEscalacao(currentTeamId, swapId, jId); setSwapId(null); }
  }

  // Early return DEPOIS de todos os hooks (Rules of Hooks).
  if (!time) return <div className="card">Nenhum time selecionado.</div>;

  const currentTeamId = time.id;
  const jogadorMenu = papelMenu ? time.jogadores.find((j) => j.id === papelMenu) : null;

  return (
    <div>
      <style>{ELENCO_CSS}</style>

      {/* ===== HERO do elenco ===== */}
      <div className="hero">
        <div className="hero-row">
          <div className="hero-badge">
            <Escudo src={time.escudo} nome={time.nome} size="xl" cor1={time.corPrimaria} cor2={time.corSecundaria} />
          </div>
          <div style={{ minWidth: 160, flex: 1 }}>
            <h1 className="hero-title">Elenco · {time.nome}</h1>
            <p className="hero-sub muted">Formação {tatica.formacao} · {time.jogadores.length} jogadores · idade média {analytics.idadeMedia}</p>
            <div className="hero-chips">
              <span className="hero-chip">💰 {formatMoney(analytics.valorTotal)} em valor</span>
              <span className="hero-chip">📄 {formatMoney(analytics.folha)}/mês em salários</span>
              <span className="hero-chip">{titulares.length}/11 titulares · {reservas.length}/7 reservas</span>
            </div>
          </div>
          <div className="hero-rings">
            <ProgressRing value={forcaTime} label="Força" color="#fff" size={72}><strong style={{ fontSize: '1.05rem', color: '#fff' }}>{forcaTime}</strong></ProgressRing>
            <ProgressRing value={moralMedio} label="Moral" color="#fff" size={72}><strong style={{ fontSize: '1.05rem', color: '#fff' }}>{moralMedio}</strong></ProgressRing>
            <ProgressRing value={energiaMedia} label="Energia" color="#fff" size={72}><strong style={{ fontSize: '1.05rem', color: '#fff' }}>{energiaMedia}</strong></ProgressRing>
            <ProgressRing value={quimica} label="Química" color="#fff" size={72}><strong style={{ fontSize: '1.05rem', color: '#fff' }}>{quimica}</strong></ProgressRing>
          </div>
        </div>
      </div>

      {/* ===== Tabs + auto-escalar ===== */}
      <div className="flex between wrap" style={{ marginBottom: '0.75rem', gap: '0.5rem' }}>
        <div className="subtabs" style={{ marginBottom: 0 }}>
          <button className={aba === 'jogadores' ? 'active' : ''} onClick={() => setAba('jogadores')}>👥 Jogadores</button>
          <button className={aba === 'taticas' ? 'active' : ''} onClick={() => setAba('taticas')}>♟️ Táticas</button>
          <button className={aba === 'jogadas' ? 'active' : ''} onClick={() => setAba('jogadas')}>📖 Jogadas</button>
          {!ehSelecao && (
            <button className={aba === 'base' ? 'active' : ''} onClick={() => setAba('base')}>🌱 Base ({(time.base ?? []).length})</button>
          )}
        </div>
        <div className="flex wrap" style={{ alignItems: 'center', gap: '0.3rem' }}>
          <span className="muted" style={{ fontSize: '0.68rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px' }}>🤖 Auto-escalar:</span>
          <button className="action-btn" onClick={() => autoEscalar(currentTeamId, 'A')} title="Escala o MELHOR time possível.">Time A</button>
          <button className="secondary action-btn" onClick={() => autoEscalar(currentTeamId, 'B')} title="Poupa os titulares: escala o SEGUNDO time.">Time B</button>
          <button className="secondary action-btn" onClick={() => autoEscalar(currentTeamId, 'misto')} title="Rotação inteligente por energia.">Misto</button>
          <button className="ghost action-btn" onClick={() => desescalarTodos(currentTeamId)}>🧹 Limpar</button>
        </div>
      </div>

      {aba === 'base' && !ehSelecao && <BaseTab time={time} />}

      {/* ===== ABA JOGADORES ===== */}
      {aba === 'jogadores' && (
        <>
          {/* Painéis de análise */}
          <div className="grid-auto" style={{ marginBottom: '1rem' }}>
            <div className="panel-card" style={{ margin: 0 }}>
              <div className="panel-head"><span className="ph-title"><span className="ph-ico">🧩</span>Composição por Posição</span></div>
              <div className="panel-body"><DonutPosicoes jogadores={time.jogadores} size={120} /></div>
            </div>
            <div className="panel-card" style={{ margin: 0 }}>
              <div className="panel-head"><span className="ph-title"><span className="ph-ico">🎂</span>Faixa Etária</span></div>
              <div className="panel-body">
                <Histogram bins={analytics.ageBins} color="var(--info)" height={80} />
                <div style={{ marginTop: '0.6rem' }}>
                  <div className="muted" style={{ fontSize: '0.64rem', textTransform: 'uppercase', letterSpacing: '0.5px', fontWeight: 800, marginBottom: '0.35rem' }}>Qualidade do plantel</div>
                  <StackedBar segments={analytics.tierSegs} height={12} showLegend />
                </div>
              </div>
            </div>
            <div className="panel-card" style={{ margin: 0 }}>
              <div className="panel-head"><span className="ph-title"><span className="ph-ico">💎</span>Mais Valiosos</span><span className="ph-sub">valor (mi US$)</span></div>
              <div className="panel-body"><MiniBars data={analytics.topValor} color="var(--accent)" /></div>
            </div>
          </div>

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div className="flex between wrap" style={{ borderBottom: '1px solid var(--border)', paddingBottom: '0.6rem', gap: '0.6rem' }}>
              <div className="flex" style={{ gap: '0.25rem', flexWrap: 'wrap' }}>
                {(['TODOS', 'GOL', 'ZAG', 'MEI', 'ATA'] as const).map((pos) => (
                  <button key={pos} className="tab-pills-btn" data-active={filtroPosicao === pos}
                    onClick={() => setFiltroPosicao(pos)}
                    style={{ background: filtroPosicao === pos ? '#111827' : 'var(--surface-2)', color: filtroPosicao === pos ? '#fff' : 'var(--text-secondary)', border: '1px solid var(--border)', borderRadius: 999, padding: '0.28rem 0.7rem', fontSize: '0.74rem', fontWeight: 700 }}>
                    {pos === 'ZAG' ? 'DEF' : pos}
                  </button>
                ))}
              </div>
              <div className="segmented">
                <button className={vista === 'tabela' ? 'active' : ''} onClick={() => setVista('tabela')}>☰ Tabela</button>
                <button className={vista === 'cartoes' ? 'active' : ''} onClick={() => setVista('cartoes')}>▦ Cartões</button>
              </div>
            </div>

            {swapId && (
              <div className="noticia" style={{ borderLeftColor: 'var(--info)', background: 'rgba(37,99,235,0.08)', margin: 0 }}>
                🔁 <strong>Modo substituição:</strong> selecione outro jogador para trocar de posição com{' '}
                <strong>{time.jogadores.find((j) => j.id === swapId)?.nome}</strong>, ou clique em "Cancelar".
              </div>
            )}

            {vista === 'tabela' ? (
              <div style={{ overflowX: 'auto' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Pos</th><th>Nome</th><th>Idade</th><th>Hab</th><th>Característica</th>
                      <th title="Formação preferida">Form.</th><th>Físico</th><th>Moral</th>
                      <th style={{ textAlign: 'right' }}>Valor</th><th style={{ textAlign: 'right' }}>Salário</th>
                      <th>J/G</th><th style={{ textAlign: 'right' }}>Escalar</th>
                    </tr>
                  </thead>
                  <tbody>
                    {jogadoresFiltrados.map((j) => {
                      const est = j.escalado ?? 'cortado';
                      const boost = j.formacaoPreferida && j.formacaoPreferida === tatica.formacao;
                      return (
                        <tr key={j.id} style={est === 'titular' ? { background: 'rgba(37,99,235,0.05)' } : est === 'reserva' ? { background: 'rgba(217,119,6,0.04)' } : {}}>
                          <td><span className={`tag pos-${j.posicao}`}>{j.posicao}</span></td>
                          <td>
                            <div className="flex col" style={{ alignItems: 'flex-start', gap: '0.1rem' }}>
                              <div className="flex" style={{ gap: '0.2rem', alignItems: 'center' }}>
                                <span className={`status-dot ${est}`} />
                                <strong style={{ color: est === 'cortado' ? 'var(--muted)' : 'var(--text)' }}>{j.nome}</strong>
                                <EstrelatoBadge j={j} /><BilingueBadge j={j} />
                                <StatusJogador j={j} ligas={ligas} dataAtual={dataAtual} />
                              </div>
                              {(() => {
                                const nacId = j.nacionalidadeId ?? time.paisId;
                                const nac = nacId ? paisesPorId.get(nacId) : null;
                                return nac ? (
                                  <span className="flex" style={{ gap: '0.25rem', alignItems: 'center', fontSize: '0.72rem', color: 'var(--muted)', marginLeft: '1.1rem' }}>
                                    {nac.bandeiraUrl && (
                                      <img
                                        src={nac.bandeiraUrl}
                                        alt=""
                                        style={{ width: 16, height: 11, objectFit: 'cover', borderRadius: 1 }}
                                        onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                                      />
                                    )}
                                    {nac.nome}
                                  </span>
                                ) : null;
                              })()}
                            </div>
                          </td>
                          <td>{j.idade}</td>
                          <td><OverallBadge value={j.habilidade} size="sm" /></td>
                          <td>{j.caracteristica ? <span className="trait-chip" title={CARACTERISTICA_INFO[j.caracteristica].descricao}>{CARACTERISTICA_INFO[j.caracteristica].icone} {j.caracteristica}</span> : <span className="muted">—</span>}</td>
                          <td>{j.formacaoPreferida ? <span className={boost ? 'formacao-boost' : 'muted'} title={boost ? 'Bônus de overall ativo!' : 'Formação preferida'}>{j.formacaoPreferida}{boost ? ' ▲' : ''}</span> : <span className="muted">—</span>}</td>
                          <td style={{ minWidth: 72 }}><StatBar value={j.energia} showValue suffix="%" /></td>
                          <td style={{ minWidth: 72 }}><StatBar value={j.moral} showValue suffix="%" /></td>
                          <td style={{ textAlign: 'right', fontWeight: 700 }}>{formatMoney(j.valor)}</td>
                          <td style={{ textAlign: 'right' }} className="muted">{formatMoney(j.salario)}</td>
                          <td><small className="muted">{j.jogos}j/{j.gols}g</small></td>
                          <td style={{ textAlign: 'right' }}>
                            <div className="action-group" style={{ justifyContent: 'flex-end' }}>
                              {swapId !== null ? (
                                swapId === j.id
                                  ? <button className="ghost action-btn" onClick={() => setSwapId(null)}>Cancelar</button>
                                  : <button className="action-btn" style={{ background: 'var(--info)' }} onClick={() => handleSwapClick(j.id)}>Substituir</button>
                              ) : (
                                <>
                                  {est !== 'titular' && <button className="action-btn" onClick={() => handleEscalarTitular(j.id)}>Titular</button>}
                                  {est !== 'reserva' && <button className="secondary action-btn" onClick={() => handleEscalarReserva(j.id)}>Reserva</button>}
                                  <button className="secondary action-btn" title="Trocar de lugar" onClick={() => handleSwapClick(j.id)}>Substituir</button>
                                  {est !== 'cortado' && <button className="ghost action-btn text-danger" onClick={() => handleCortar(j.id)}>Cortar</button>}
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="player-grid">
                {jogadoresFiltrados.map((j) => (
                  <PlayerCard
                    key={j.id} j={j} tatica={tatica} swapId={swapId}
                    onTitular={() => handleEscalarTitular(j.id)}
                    onReserva={() => handleEscalarReserva(j.id)}
                    onCortar={() => handleCortar(j.id)}
                    onSwap={() => handleSwapClick(j.id)}
                    onCancelSwap={() => setSwapId(null)}
                  />
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* ===== ABA PRANCHETA (3 colunas: coletivo · funções por posição · campo com sintonia) ===== */}
      {(aba === 'taticas' || aba === 'jogadas') && (
        <>
          {(titulares.length !== 11 || numGol !== 1) && (
            <div className="noticia" style={{ borderLeftColor: 'var(--danger)', background: 'rgba(231,76,60,0.08)' }}>
              <strong>⚠️ Ajustes necessários:</strong>
              <ul style={{ margin: '0.2rem 0 0 1rem', padding: 0, fontSize: '0.82rem' }}>
                {titulares.length !== 11 && <li>Seu time precisa de exatamente 11 titulares (escalados: {titulares.length}).</li>}
                {numGol !== 1 && <li>É obrigatório escalar exatamente 1 Goleiro (GOL) titular (escalados: {numGol}).</li>}
                {reservas.length > 7 && <li>Você pode ter no máximo 7 jogadores no banco (atual: {reservas.length}).</li>}
              </ul>
            </div>
          )}
          <Prancheta modoInicial={aba === 'jogadas' ? 'jogadas' : 'tatica'} onTrocarModo={(m) => setAba(m === 'jogadas' ? 'jogadas' : 'taticas')} />
        </>
      )}

      <Modal open={!!jogadorMenu} onClose={() => setPapelMenu(null)} title={jogadorMenu ? `${jogadorMenu.nome} · ${jogadorMenu.posicao}` : ''} size="sm">
        {jogadorMenu && (() => {
          const papelAtual = jogadorMenu.papel ?? papelPadrao(jogadorMenu.posicao);
          const opcoes = PAPEIS[jogadorMenu.posicao as Posicao];
          return (
            <div>
              {jogadorMenu.caracteristica && (
                <p className="muted" style={{ marginTop: 0, fontSize: '0.82rem' }}>
                  {CARACTERISTICA_INFO[jogadorMenu.caracteristica].icone} <strong>{jogadorMenu.caracteristica}</strong> — {CARACTERISTICA_INFO[jogadorMenu.caracteristica].descricao}
                </p>
              )}
              <label style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--muted)', fontWeight: 700 }}>Papel / Diretriz</label>
              <div className="flex col" style={{ gap: '0.4rem', alignItems: 'stretch', margin: '0.4rem 0 1rem' }}>
                {opcoes.map((p) => (
                  <button key={p.valor} className={papelAtual === p.valor ? '' : 'secondary'} style={{ textAlign: 'left' }}
                    onClick={() => { setPapelJogador(currentTeamId, jogadorMenu.id, p.valor); setPapelMenu(null); }}>
                    <strong>{p.label}</strong> <span style={{ opacity: 0.8, fontWeight: 400, fontSize: '0.78rem' }}>— {p.desc}</span>
                  </button>
                ))}
              </div>
              <div className="flex between">
                <button className="danger" onClick={() => { handleCortar(jogadorMenu.id); setPapelMenu(null); }}>↩️ Tirar da escalação</button>
                <button className="ghost" onClick={() => setPapelMenu(null)}>Fechar</button>
              </div>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
}

function PlayerCard({
  j, tatica, swapId, onTitular, onReserva, onCortar, onSwap, onCancelSwap,
}: {
  j: Jogador; tatica: Time['tatica']; swapId: string | null;
  onTitular: () => void; onReserva: () => void; onCortar: () => void; onSwap: () => void; onCancelSwap: () => void;
}) {
  const est = j.escalado ?? 'cortado';
  const boost = j.formacaoPreferida && tatica && j.formacaoPreferida === tatica.formacao;
  return (
    <div className="player-card" style={{ ['--pc' as string]: POS_COR[j.posicao] }}>
      <div className="pc-pos-strip" style={{ background: POS_COR[j.posicao] }} />
      <div className="pc-head">
        <OverallBadge value={j.habilidade} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="pc-name">{j.nome}</div>
          <div className="pc-meta">
            <span className={`status-dot ${est}`} /><span className={`tag pos-${j.posicao}`} style={{ fontSize: '0.58rem', padding: '0.02rem 0.3rem' }}>{j.posicao}</span> · {j.idade}a · {est}
          </div>
        </div>
      </div>
      <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap', marginTop: '0.5rem', minHeight: 22 }}>
        {j.caracteristica && <span className="trait-chip" title={CARACTERISTICA_INFO[j.caracteristica].descricao}>{CARACTERISTICA_INFO[j.caracteristica].icone} {j.caracteristica}</span>}
        {j.formacaoPreferida && <span className={boost ? 'formacao-boost' : 'trait-chip'}>{j.formacaoPreferida}{boost ? ' ▲' : ''}</span>}
      </div>
      <div style={{ marginTop: '0.5rem', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
        <StatBar label="Físico" value={j.energia} showValue suffix="%" />
        <StatBar label="Moral" value={j.moral} showValue suffix="%" color="var(--accent)" />
      </div>
      <div className="pc-stats">
        <div className="pc-stat"><div className="v">{formatMoney(j.valor)}</div><div className="l">Valor</div></div>
        <div className="pc-stat"><div className="v">{j.jogos}/{j.gols}</div><div className="l">J / G</div></div>
        <div className="pc-stat"><div className="v">{formatMoney(j.salario)}</div><div className="l">Salário</div></div>
      </div>
      <div className="flex" style={{ gap: '0.25rem', marginTop: '0.55rem' }}>
        {swapId !== null ? (
          swapId === j.id
            ? <button className="ghost action-btn" style={{ flex: 1 }} onClick={onCancelSwap}>Cancelar</button>
            : <button className="action-btn" style={{ flex: 1, background: 'var(--info)' }} onClick={onSwap}>Substituir</button>
        ) : (
          <>
            {est !== 'titular' && <button className="action-btn" style={{ flex: 1 }} onClick={onTitular}>Titular</button>}
            {est !== 'reserva' && <button className="secondary action-btn" style={{ flex: 1 }} onClick={onReserva}>Reserva</button>}
            {est !== 'cortado' && <button className="ghost action-btn text-danger" onClick={onCortar}>Cortar</button>}
          </>
        )}
      </div>
    </div>
  );
}

/** Aba das CATEGORIAS DE BASE. */
function BaseTab({ time }: { time: Time }) {
  const temporadaAtual = useGameStore((s) => s.temporadaAtual);
  const addMensagem = useGameStore((s) => s.addMensagem);
  const promoverJovem = useDatabaseStore((s) => s.promoverJovem);
  const dispensarJovem = useDatabaseStore((s) => s.dispensarJovem);
  const venderJovem = useDatabaseStore((s) => s.venderJovem);

  const jovens = [...(time.base ?? [])].sort((a, b) => (b.potencial ?? 0) - (a.potencial ?? 0));
  const nivel = instalacoesDe(time).categoriasBase;
  const promessas = jovens.filter((j) => (j.potencial ?? 0) >= 80).length;

  const handlePromover = (id: string) => {
    const j = jovens.find((x) => x.id === id);
    promoverJovem(time.id, id, temporadaAtual);
    if (j) addMensagem('base', `${j.nome} promovido ao profissional`, `${j.nome} (${j.posicao}, ${j.idade} anos, overall ${j.habilidade}) assinou o primeiro contrato profissional.`);
  };
  const handleVender = (id: string) => {
    const j = jovens.find((x) => x.id === id);
    if (!j) return;
    const valor = Math.round((j.valor ?? 0) * 0.85 / 10000) * 10000;
    if (!window.confirm(`Vender a promessa ${j.nome} por ${formatMoney(valor)}?`)) return;
    venderJovem(time.id, id, valor);
    addMensagem('transferencia', `${j.nome} vendido por ${formatMoney(valor)}`, `A promessa da base ${j.nome} (potencial ${j.potencial}) foi negociada por ${formatMoney(valor)}.`);
  };
  const handleDispensar = (id: string) => {
    const j = jovens.find((x) => x.id === id);
    if (!j) return;
    if (!window.confirm(`Dispensar ${j.nome} da base?`)) return;
    dispensarJovem(time.id, id);
  };

  return (
    <div className="card">
      <div className="flex between wrap" style={{ marginBottom: '0.75rem' }}>
        <div>
          <h2 style={{ margin: 0 }}>🌱 Categorias de Base <span className="ic-nivel tag">Nível {nivel}</span> {promessas > 0 && <span className="tag" style={{ background: 'var(--grad-gold)', color: '#fff' }}>💎 {promessas} promessa{promessas > 1 ? 's' : ''}</span>}</h2>
          <p className="muted" style={{ margin: '0.25rem 0 0', fontSize: '0.78rem' }}>
            Os jovens evoluem todo mês rumo ao <b>potencial</b> — academias melhores desenvolvem mais rápido (melhore em Finanças → Instalações).
          </p>
        </div>
      </div>
      {jovens.length === 0 ? (
        <p className="muted" style={{ margin: 0 }}>Nenhum jovem na base no momento — a academia revela novos talentos com o passar dos meses.</p>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Pos</th><th>Nome</th><th>Idade</th><th>Atual</th><th>Potencial</th>
                <th>Progresso</th><th>Característica</th><th style={{ textAlign: 'right' }}>Valor</th><th style={{ textAlign: 'right' }}>Ações</th>
              </tr>
            </thead>
            <tbody>
              {jovens.map((j) => {
                const pot = j.potencial ?? j.habilidade;
                const promessa = pot >= 80;
                const margem = pot - j.habilidade;
                return (
                  <tr key={j.id}>
                    <td><span className={`tag pos-${j.posicao}`}>{j.posicao}</span></td>
                    <td style={{ fontWeight: 700 }}>{promessa && <span title="Grande promessa">💎 </span>}{j.nome}<EstrelatoBadge j={j} /><BilingueBadge j={j} /></td>
                    <td>{j.idade}</td>
                    <td><OverallBadge value={j.habilidade} size="sm" /></td>
                    <td><OverallBadge value={pot} size="sm" /></td>
                    <td style={{ minWidth: 120 }}>
                      <StatBar value={j.habilidade} max={Math.max(1, pot)} showValue={false} color={promessa ? 'var(--success)' : undefined} />
                      <span className="muted" style={{ fontSize: '0.64rem' }}>+{margem} a desenvolver</span>
                    </td>
                    <td>{j.caracteristica ? <span className="trait-chip" title={CARACTERISTICA_INFO[j.caracteristica].descricao}>{CARACTERISTICA_INFO[j.caracteristica].icone} {j.caracteristica}</span> : '—'}</td>
                    <td style={{ textAlign: 'right', fontWeight: 700 }}>{formatMoney(j.valor)}</td>
                    <td style={{ textAlign: 'right' }}>
                      <div className="flex" style={{ gap: '0.25rem', justifyContent: 'flex-end' }}>
                        <button className="action-btn success" onClick={() => handlePromover(j.id)}>⬆ Promover</button>
                        <button className="secondary action-btn" onClick={() => handleVender(j.id)}>💰 Vender</button>
                        <button className="ghost action-btn text-danger" onClick={() => handleDispensar(j.id)}>Dispensar</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

const ELENCO_CSS = `
  .hero-rings { display: flex; gap: 0.6rem; margin-left: auto; flex-wrap: wrap; }
  .hero-rings .muted { color: rgba(255,255,255,0.8) !important; }
  .player-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 0.75rem; }
  .status-dot { display: inline-block; width: 7px; height: 7px; border-radius: 50%; margin-right: 5px; }
  .status-dot.titular { background-color: var(--primary); }
  .status-dot.reserva { background-color: var(--accent); }
  .status-dot.cortado { background-color: var(--muted); }
  .action-group { display: flex; gap: 0.2rem; }
  .tatica-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 0.75rem; }
  .tatica-grid label { display: block; font-size: 0.66rem; text-transform: uppercase; letter-spacing: 0.5px; color: var(--muted); font-weight: 700; margin-bottom: 0.2rem; }
  .tatica-grid small { display: block; margin-top: 0.25rem; font-size: 0.68rem; line-height: 1.2; }
  .squad-bench { background: var(--surface-2); border: 1px solid var(--border); border-radius: var(--radius); padding: 0.85rem; margin-top: 1rem; }
  .squad-bench h3 { margin: 0 0 0.6rem; font-size: 0.88rem; color: var(--accent-dark); }
  .squad-bench-list { display: flex; gap: 0.6rem; overflow-x: auto; padding-bottom: 0.4rem; }
  .bench-player-card { background: var(--surface); border: 1px solid var(--border); padding: 0.45rem 0.65rem; border-radius: 8px; font-size: 0.72rem; display: flex; flex-direction: column; gap: 0.15rem; min-width: 104px; flex-shrink: 0; cursor: pointer; border-top: 3px solid var(--accent); transition: border-color 0.2s, transform 0.15s; }
  .bench-player-card:hover { border-color: var(--primary); transform: translateY(-2px); }
  .campo-tatico { position: relative; width: 100%; aspect-ratio: 3/4; max-height: 620px; margin: 0 auto; background: repeating-linear-gradient(0deg, #1b6b3a 0 40px, #17843f 40px 80px); border-radius: 12px; overflow: hidden; box-shadow: inset 0 0 0 2px rgba(255,255,255,0.18), inset 0 0 40px rgba(0,0,0,0.35); }
  .campo-tatico .squad-pitch-circle { position:absolute; left:50%; top:50%; width:26%; aspect-ratio:1; transform:translate(-50%,-50%); border:2px solid rgba(255,255,255,0.25); border-radius:50%; }
  .campo-tatico .squad-pitch-area-top { position:absolute; left:30%; top:0; width:40%; height:12%; border:2px solid rgba(255,255,255,0.25); border-top:none; }
  .campo-tatico .squad-pitch-area-bottom { position:absolute; left:30%; bottom:0; width:40%; height:12%; border:2px solid rgba(255,255,255,0.25); border-bottom:none; }
  .campo-slot { position:absolute; transform:translate(-50%,-50%); width:62px; }
  .campo-card { display:flex; flex-direction:column; align-items:center; gap:1px; cursor:grab; user-select:none; background: rgba(8,12,20,0.82); border-radius:8px; padding:4px 2px; transition: box-shadow .15s, transform .1s; }
  .campo-card:hover { transform: scale(1.06); box-shadow: 0 4px 14px rgba(0,0,0,0.5); }
  .campo-card.sinergia { box-shadow: 0 0 0 2px var(--primary), 0 0 12px var(--primary); }
  .campo-card:active { cursor:grabbing; }
  .campo-badge { width:24px; height:24px; display:flex; align-items:center; justify-content:center; border:2px solid; border-radius:50%; font-size:0.56rem; font-weight:800; background: rgba(0,0,0,0.4); color:#fff; }
  .campo-nome { font-size:0.66rem; font-weight:700; color:#fff; max-width:60px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .campo-ovr { font-size:0.62rem; font-weight:800; color:#fde047; }
  .campo-en { font-size:0.56rem; color:#cde; }
  .campo-vazio { width:34px; height:34px; display:flex; align-items:center; justify-content:center; border:2px dashed; border-radius:50%; font-size:0.6rem; font-weight:700; color:rgba(255,255,255,0.7); }
  @media (max-width: 640px) { .hero-rings { margin-left: 0; width: 100%; justify-content: space-between; } }
`;
