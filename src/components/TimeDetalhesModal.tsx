import { useMemo, useState, useEffect, useRef } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useDatabaseStore } from '../store/database';
import { useGameStore } from '../store/game';
import { useTimeModal } from '../store/timeModal';
import { Modal } from './Modal';
import { Escudo } from './Escudo';
import { OverallBadge, StatBar, Gauge, DonutPosicoes, FormGuide } from './viz';
import { obterTitularesFallback } from '../engine/simular';
import { formatMoney } from '../lib/format';
import { EstrelatoBadge, BilingueBadge } from './StatusJogador';
import { playClick } from '../lib/sound';
import type { Jogador } from '../types/domain';

type Aba = 'visao' | 'elenco' | 'historico';

const POS_ORDER: Record<string, number> = { GOL: 1, ZAG: 2, LAT: 3, MEI: 4, ATA: 5 };

export function TimeDetalhesModal() {
  const timeId = useTimeModal((s) => s.timeId);
  const fechar = useTimeModal((s) => s.fecharTime);
  const { times, selecoes, ligas, paises, estados } = useDatabaseStore(useShallow((s) => ({ times: s.times, selecoes: s.selecoes, ligas: s.ligas, paises: s.paises, estados: s.estados })));
  const historico = useGameStore((s) => s.historico);
  const pontosRanking = useGameStore((s) => s.pontosRanking);
  const partidas = useGameStore((s) => s.partidas);
  const timeUsuarioId = useGameStore((s) => s.timeUsuarioId);
  const [aba, setAba] = useState<Aba>('visao');

  const prevAba = useRef(aba);
  useEffect(() => {
    if (prevAba.current !== aba) {
      playClick();
    }
    prevAba.current = aba;
  }, [aba]);

  const paisesPorId = useMemo(() => new Map(paises.map((p) => [p.id, p])), [paises]);

  const time = useMemo(() => times.find((t) => t.id === timeId) ?? selecoes.find((t) => t.id === timeId) ?? null, [times, selecoes, timeId]);

  const jogadoresPorId = useMemo(() => {
    const m = new Map<string, Jogador>();
    times.forEach((t) => t.jogadores.forEach((j) => m.set(j.id, j)));
    const agentes = useDatabaseStore.getState().agentesLivres || [];
    agentes.forEach((j) => m.set(j.id, j));
    return m;
  }, [times]);

  const jogadoresDaSelecao = useMemo(() => {
    if (!time || !time.selecaoPaisId) return [];
    return (time.convocados ?? [])
      .map((id) => jogadoresPorId.get(id))
      .filter((j): j is Jogador => !!j);
  }, [time, jogadoresPorId]);

  const jogadoresPool = useMemo(() => {
    if (!time) return [];
    return time.selecaoPaisId ? jogadoresDaSelecao : time.jogadores;
  }, [time, jogadoresDaSelecao]);

  const dados = useMemo(() => {
    if (!time) return null;
    const pais = paises.find((p) => p.id === time.paisId);
    const estado = estados.find((e) => e.id === time.estadoId);

    const competicoesAtuais = ligas
      .filter((l) => l.timesIds.includes(time.id))
      .sort((a, b) => a.nivel - b.nivel);

    // Títulos e vices a partir do histórico.
    const titulosPorLiga = new Map<string, number[]>();
    const vicesPorLiga = new Map<string, number[]>();
    historico.forEach((h) => {
      if (h.campeaoId === time.id) {
        if (!titulosPorLiga.has(h.ligaNome)) titulosPorLiga.set(h.ligaNome, []);
        titulosPorLiga.get(h.ligaNome)!.push(h.temporada);
      }
      if (h.viceId === time.id) {
        if (!vicesPorLiga.has(h.ligaNome)) vicesPorLiga.set(h.ligaNome, []);
        vicesPorLiga.get(h.ligaNome)!.push(h.temporada);
      }
    });
    const totalTitulos = [...titulosPorLiga.values()].reduce((s, a) => s + a.length, 0);

    // Histórico por temporada (posição em cada competição que disputou).
    const linhasHistorico: {
      temporada: number;
      ligaNome: string;
      posicao: number | null;
      total: number;
      campeao: boolean;
      vice: boolean;
    }[] = [];
    historico.forEach((h) => {
      const linha = h.classificacao.find((c) => c.timeId === time.id);
      const ehCamp = h.campeaoId === time.id;
      const ehVice = h.viceId === time.id;
      if (linha || ehCamp || ehVice) {
        linhasHistorico.push({
          temporada: h.temporada,
          ligaNome: h.ligaNome,
          posicao: linha?.posicao ?? (ehCamp ? 1 : ehVice ? 2 : null),
          total: h.classificacao.length,
          campeao: ehCamp,
          vice: ehVice,
        });
      }
    });
    linhasHistorico.sort((a, b) => (b.temporada - a.temporada) || (POS_ORDER[a.ligaNome] ?? 0));

    const pontosRankingTotal = pontosRanking
      .filter((p) => p.timeId === time.id)
      .reduce((s, p) => s + p.pontos, 0);

    // Força/moral/energia dos melhores 11.
    const titulares = obterTitularesFallback({ ...time, jogadores: jogadoresPool });
    const med = (fn: (j: Jogador) => number) =>
      titulares.length ? Math.round(titulares.reduce((s, j) => s + fn(j), 0) / titulares.length) : 0;
    const forca = med((j) => j.habilidade);
    const moral = med((j) => j.moral ?? 70);
    const energia = med((j) => j.energia ?? 100);

    const elencoOrd = [...jogadoresPool].sort(
      (a, b) =>
        (POS_ORDER[a.posicao] - POS_ORDER[b.posicao]) || b.habilidade - a.habilidade,
    );
    const artilheiro = [...jogadoresPool].sort((a, b) => (b.gols ?? 0) - (a.gols ?? 0))[0];
    const valorElenco = jogadoresPool.reduce((s, j) => s + (j.valor ?? 0), 0);

    return {
      pais, estado, competicoesAtuais, titulosPorLiga, vicesPorLiga, totalTitulos,
      linhasHistorico, pontosRankingTotal, forca, moral, energia, elencoOrd, artilheiro, valorElenco,
    };
  }, [time, ligas, paises, estados, historico, pontosRanking, jogadoresPool]);

  if (!time || !dados) {
    return <Modal open={!!timeId} onClose={fechar}><p className="muted">Time não encontrado.</p></Modal>;
  }

  const meu = time.id === timeUsuarioId;

  return (
    <Modal open={!!timeId} onClose={fechar} size="xl">
      <style>{`
        .tdm-head { display:flex; gap:1rem; align-items:center; flex-wrap:wrap; padding:1rem; border-radius:var(--radius);
          background: linear-gradient(120deg, color-mix(in srgb, ${time.corPrimaria} 38%, #0b0d12) 0%, color-mix(in srgb, ${time.corPrimaria} 10%, #0b0d12) 50%, #171b24 100%);
          border:1px solid var(--border); margin-bottom:1rem; position:relative; overflow:hidden; }
        .tdm-kpis { display:grid; grid-template-columns:repeat(auto-fit,minmax(120px,1fr)); gap:0.6rem; margin-bottom:1rem; }
        .tdm-kpi { background:var(--bg); border:1px solid var(--border-soft); border-radius:var(--radius); padding:0.65rem 0.8rem; text-align:center; }
        .tdm-kpi .v { font-family:'Rajdhani',sans-serif; font-weight:800; font-size:1.3rem; line-height:1; }
        .tdm-kpi .l { font-size:0.64rem; text-transform:uppercase; letter-spacing:0.5px; color:var(--muted); margin-top:0.25rem; }
        .tdm-cols { display:grid; grid-template-columns:1fr 1fr; gap:1rem; }
        @media (max-width:760px){ .tdm-cols{ grid-template-columns:1fr; } }
      `}</style>

      {/* Cabeçalho */}
      <div className="tdm-head">
        <Escudo src={time.escudo} nome={time.nome} size="xl" cor1={time.corPrimaria} cor2={time.corSecundaria} />
        <div style={{ flex: 1, minWidth: 180 }}>
          <div className="flex" style={{ gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <h2 style={{ margin: 0 }}>{time.nome}</h2>
            {meu && <span className="tag" style={{ background: 'var(--primary)', color: '#04210f' }}>{time.selecaoPaisId ? 'SUA SELEÇÃO' : 'SEU CLUBE'}</span>}
          </div>
          <p className="muted" style={{ margin: '0.2rem 0 0', fontSize: '0.85rem' }}>
            {time.apelido && <strong>{time.apelido}</strong>} {time.cidade && `· ${time.cidade}`}
            {dados.estado && ` · ${dados.estado.nome}`}{dados.pais && ` · ${dados.pais.nome}`}
          </p>
          <div className="flex wrap" style={{ gap: '0.4rem', marginTop: '0.45rem', alignItems: 'center' }}>
            <span className="chip">🏟️ {time.estadio} · {time.capacidade.toLocaleString('pt-BR')}</span>
            {!time.selecaoPaisId && <span className="chip">💰 {formatMoney(time.saldo)}</span>}
            {dados.totalTitulos > 0 && <span className="chip">🏆 {dados.totalTitulos} título{dados.totalTitulos > 1 ? 's' : ''}</span>}
            <span className="flex" style={{ gap: '0.3rem', alignItems: 'center' }}>
              <span className="muted" style={{ fontSize: '0.7rem' }}>Forma:</span>
              <FormGuide partidas={partidas} timeId={time.id} n={6} />
            </span>
          </div>
        </div>
      </div>

      {/* KPIs */}
      <div className="tdm-kpis">
        <div className="tdm-kpi"><div className="v" style={{ color: 'var(--primary)' }}>{dados.forca}</div><div className="l">Força 11</div></div>
        <div className="tdm-kpi"><div className="v">{jogadoresPool.length}</div><div className="l">{time.selecaoPaisId ? 'Convocados' : 'Elenco'}</div></div>
        <div className="tdm-kpi"><div className="v" style={{ color: 'var(--info)' }}>{dados.pontosRankingTotal}</div><div className="l">Pts Ranking</div></div>
        <div className="tdm-kpi"><div className="v" style={{ color: 'var(--accent)' }}>{dados.totalTitulos}</div><div className="l">Títulos</div></div>
        <div className="tdm-kpi"><div className="v" style={{ fontSize: '1rem' }}>{formatMoney(dados.valorElenco)}</div><div className="l">Valor elenco</div></div>
      </div>

      {/* Abas */}
      <div className="tabs">
        <button className={aba === 'visao' ? 'active' : ''} onClick={() => setAba('visao')}>📋 Visão Geral</button>
        <button className={aba === 'elenco' ? 'active' : ''} onClick={() => setAba('elenco')}>👥 {time.selecaoPaisId ? 'Convocados' : 'Elenco'} ({jogadoresPool.length})</button>
        <button className={aba === 'historico' ? 'active' : ''} onClick={() => setAba('historico')}>📚 Histórico ({dados.linhasHistorico.length})</button>
      </div>

      {aba === 'visao' && (
        <div className="tdm-cols">
          <div className="flex col" style={{ gap: '1rem', alignItems: 'stretch' }}>
            <div className="panel">
              <div className="section-title">⚽ Competições nesta temporada</div>
              {dados.competicoesAtuais.length === 0 ? (
                <p className="muted" style={{ margin: 0 }}>Não está disputando nenhuma competição.</p>
              ) : (
                <div className="flex col" style={{ gap: '0.4rem', alignItems: 'stretch' }}>
                  {dados.competicoesAtuais.map((l) => (
                    <div key={l.id} className="flex between" style={{ alignItems: 'center', padding: '0.4rem 0.5rem', background: 'var(--bg)', borderRadius: 'var(--radius-sm)' }}>
                      <span className="flex" style={{ gap: '0.4rem', alignItems: 'center' }}>
                        <span className={`tag nivel-${l.nivel}`}>N{l.nivel}</span>
                        <strong style={{ fontSize: '0.85rem' }}>{l.nome}</strong>
                      </span>
                      <span className="tag">{l.tipoCompeticao === 'copa' ? '🥇 Copa' : '🏆 Liga'}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="panel">
              <div className="section-title">🏆 Galeria de títulos</div>
              {dados.titulosPorLiga.size === 0 ? (
                <p className="muted" style={{ margin: 0 }}>Nenhum título conquistado ainda.</p>
              ) : (
                <div className="flex col" style={{ gap: '0.4rem', alignItems: 'stretch' }}>
                  {[...dados.titulosPorLiga.entries()].sort((a, b) => b[1].length - a[1].length).map(([nome, anos]) => (
                    <div key={nome} className="flex between" style={{ alignItems: 'center', padding: '0.35rem 0.5rem', background: 'var(--bg)', borderRadius: 'var(--radius-sm)', borderLeft: '3px solid var(--accent)' }}>
                      <span style={{ fontSize: '0.83rem' }}>🏆 <strong>{nome}</strong> <span className="muted">({anos.sort((a, b) => b - a).join(', ')})</span></span>
                      <strong style={{ color: 'var(--accent)' }}>{anos.length}×</strong>
                    </div>
                  ))}
                  {dados.vicesPorLiga.size > 0 && (
                    <div className="muted" style={{ fontSize: '0.76rem', marginTop: '0.2rem' }}>
                      🥈 Vices: {[...dados.vicesPorLiga.entries()].map(([n, a]) => `${n} (${a.length})`).join(' · ')}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="panel">
            <div className="section-title">📈 Estado do elenco (melhores 11)</div>
            <div className="flex" style={{ gap: '0.5rem', justifyContent: 'space-around', marginBottom: '0.75rem', flexWrap: 'wrap' }}>
              <Gauge value={dados.forca} label="Força" color="var(--primary)" size={104} />
              <Gauge value={dados.moral} label="Moral" suffix="%" color="var(--accent)" size={104} />
              <Gauge value={dados.energia} label="Energia" suffix="%" color="var(--info)" size={104} />
            </div>
            <div style={{ borderTop: '1px solid var(--border)', paddingTop: '0.6rem' }}>
              <DonutPosicoes jogadores={jogadoresPool} size={96} />
            </div>
            {dados.artilheiro && (dados.artilheiro.gols ?? 0) > 0 && (
              <div className="flex between" style={{ marginTop: '0.6rem', fontSize: '0.82rem', borderTop: '1px solid var(--border-soft)', paddingTop: '0.5rem' }}>
                <span className="muted">⚽ Artilheiro</span>
                <strong>{dados.artilheiro.nome} ({dados.artilheiro.gols}g)</strong>
              </div>
            )}
          </div>
        </div>
      )}

      {aba === 'elenco' && (
        <div style={{ overflowX: 'auto', maxHeight: '52vh' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Pos</th><th>Nome</th><th style={{ textAlign: 'center' }}>OVR</th><th style={{ textAlign: 'center' }}>Idade</th>
                <th style={{ minWidth: 70 }}>Físico</th><th style={{ minWidth: 70 }}>Moral</th>
                <th style={{ textAlign: 'center' }}>J/G</th><th style={{ textAlign: 'right' }}>Valor</th><th style={{ textAlign: 'center' }}>Contrato</th>
              </tr>
            </thead>
            <tbody>
              {dados.elencoOrd.map((j) => (
                <tr key={j.id}>
                  <td><span className={`tag pos-${j.posicao}`}>{j.posicao}</span></td>
                   <td>
                    <div className="flex col" style={{ alignItems: 'flex-start', gap: '0.1rem' }}>
                      <div className="flex" style={{ gap: '0.2rem', alignItems: 'center' }}>
                        <strong>{j.nome}</strong><EstrelatoBadge j={j} /><BilingueBadge j={j} />
                        {j.escalado === 'titular' && <span className="muted" style={{ fontSize: '0.66rem' }}> · titular</span>}
                      </div>
                      {(() => {
                        const nacId = j.nacionalidadeId ?? time.paisId;
                        const nac = nacId ? paisesPorId.get(nacId) : null;
                        return nac ? (
                          <span className="flex" style={{ gap: '0.25rem', alignItems: 'center', fontSize: '0.72rem', color: 'var(--muted)' }}>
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
                  <td style={{ textAlign: 'center' }}><OverallBadge value={j.habilidade} size="sm" /></td>
                  <td style={{ textAlign: 'center' }}>{j.idade}</td>
                  <td><StatBar value={j.energia} showValue suffix="%" /></td>
                  <td><StatBar value={j.moral} showValue suffix="%" /></td>
                  <td style={{ textAlign: 'center' }} className="muted">{j.jogos ?? 0}/{j.gols ?? 0}</td>
                  <td style={{ textAlign: 'right', color: 'var(--accent)' }}>{formatMoney(j.valor)}</td>
                  <td style={{ textAlign: 'center' }} className="muted">{j.contratoAte}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {aba === 'historico' && (
        dados.linhasHistorico.length === 0 ? (
          <p className="muted" style={{ textAlign: 'center', padding: '2rem' }}>
            Nenhuma temporada concluída ainda. O histórico aparece após virar a temporada.
          </p>
        ) : (
          <div style={{ overflowX: 'auto', maxHeight: '52vh' }}>
            <table className="data-table">
              <thead>
                <tr><th>Temporada</th><th>Competição</th><th style={{ textAlign: 'center' }}>Posição</th><th></th></tr>
              </thead>
              <tbody>
                {dados.linhasHistorico.map((h, i) => (
                  <tr key={i}>
                    <td style={{ fontWeight: 700 }}>{h.temporada}</td>
                    <td>{h.ligaNome}</td>
                    <td style={{ textAlign: 'center', fontWeight: 700 }}>
                      {h.posicao ? `${h.posicao}º${h.total ? ` / ${h.total}` : ''}` : '—'}
                    </td>
                    <td>
                      {h.campeao && <span className="tag" style={{ background: 'var(--accent)', color: '#2a1d00' }}>🏆 Campeão</span>}
                      {h.vice && <span className="tag">🥈 Vice</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
    </Modal>
  );
}

/** Wrapper clicável que abre o modal de detalhes do time. Use em volta de nome/escudo. */
export function TimeLink({
  timeId,
  children,
  style,
}: {
  timeId: string;
  children: React.ReactNode;
  style?: React.CSSProperties;
}) {
  const abrir = useTimeModal((s) => s.abrirTime);
  return (
    <span
      onClick={(e) => { e.stopPropagation(); abrir(timeId); }}
      style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.5rem', ...style }}
      title="Ver detalhes do clube"
      className="time-link"
    >
      {children}
    </span>
  );
}
