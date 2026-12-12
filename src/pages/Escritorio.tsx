import { useTimeAtivo } from '../lib/timeAtivo';
import { useMemo, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useShallow } from 'zustand/react/shallow';
import { useDatabaseStore } from '../store/database';
import { useGameStore } from '../store/game';
import { useAvancoStore, avancarComProgresso } from '../store/avanco';
import { preverFasesFuturas } from '../engine/previsao';
import { Escudo } from '../components/Escudo';
import {
  FormGuide, RadarChart, LineChart,
  StatTile, TrendPill, LegendDots,
} from '../components/viz';
import { obterTitularesFallback, calcularTabela } from '../engine/simular';
import { standingsPorGrupo } from '../engine/grupos';
import { analisarAdversario } from '../engine/scout';
import {
  folhaSalarial, folhaBase, salarioTreinador, custoManutencaoEstadio, custoCategoriasBase,
  custoCentroTreinamento, cotaTVMensal, receitaProdutos, melhorDivisao,
  bilheteriaEstimadaJogo, instalacoesDe,
} from '../engine/economia';
import { CARACTERISTICA_INFO, receitaTotalMes, despesaTotalMes } from '../types/domain';
import type { Jogador, Liga, Partida, Time } from '../types/domain';
import { TimeLink } from '../components/TimeDetalhesModal';
import { ChaveFocada } from '../components/CompeticaoEstagios';
import { criarBonusParedao, nomeFaseMataMata } from '../engine/matamata';
import { somarRanking } from '../engine/ranking';
import { formatMoney } from '../lib/format';
import { fromISO, nomeMes, nomeFase, faseDoMes } from '../engine/datas';

/* ── Perfil tático de um clube (para radar de confronto) ── */
function medHab(js: Jogador[], pos: Jogador['posicao'][]): number {
  const f = js.filter((j) => pos.includes(j.posicao));
  if (!f.length) return 0;
  return Math.round(f.reduce((s, j) => s + j.habilidade, 0) / f.length);
}
function perfilTime(time: Time) {
  const xi = obterTitularesFallback(time);
  const base = xi.length ? xi : time.jogadores;
  const energia = base.length ? Math.round(base.reduce((s, j) => s + (j.energia ?? 100), 0) / base.length) : 0;
  return {
    Ataque: medHab(base, ['ATA']),
    Meio: medHab(base, ['MEI']),
    Defesa: medHab(base, ['ZAG', 'LAT']),
    Físico: energia,
    Química: Math.round(time.quimica ?? 50),
  };
}

/* ── Progressão de pontos do time na liga (linha) ── */
function progressaoPontos(partidas: Partida[], timeId: string) {
  const jogos = partidas
    .filter((p) => p.jogada && p.golsMandante != null && p.golsVisitante != null && (p.mandanteId === timeId || p.visitanteId === timeId))
    .sort((a, b) => (a.data ?? '') < (b.data ?? '') ? -1 : a.rodada - b.rodada);
  let acc = 0;
  const pts: number[] = [];
  const labels: string[] = [];
  for (const p of jogos) {
    const casa = p.mandanteId === timeId;
    const meu = casa ? p.golsMandante! : p.golsVisitante!;
    const adv = casa ? p.golsVisitante! : p.golsMandante!;
    acc += meu > adv ? 3 : meu === adv ? 1 : 0;
    pts.push(acc);
    labels.push(`R${p.rodada}`);
  }
  return { pts, labels };
}

function formatarDataCompacta(d: string | null | undefined): string {
  if (!d) return '—';
  const parts = d.split('-');
  return parts.length >= 3 ? `${parts[2]}/${parts[1]}` : d;
}

function obterInfoEstagio(p: Partida, todasPartidas: Partida[], ligas: Liga[]): string {
  if (p.amistoso) return 'Amistoso';
  const liga = ligas.find((l) => l.id === p.ligaId);
  if (!liga) return '—';
  const estagio = (liga.estagios ?? []).find((e) => e.id === p.estagioId);
  if (!estagio) return liga.nome;
  if (estagio.formato !== 'MataMata') {
    return `${liga.nome} · ${estagio.nome}`;
  }
  const daRodada = todasPartidas.filter(
    (x) => x.ligaId === p.ligaId && x.estagioId === p.estagioId && x.rodada === p.rodada && !x.bye
  );
  const faseMataMata = nomeFaseMataMata(daRodada.length * 2);
  return `${liga.nome} · ${estagio.nome} (${faseMataMata})`;
}

export function Escritorio() {
  const navigate = useNavigate();
  const modoEspectador = useGameStore((s) => s.modoEspectador);
  const { time, ehSelecao } = useTimeAtivo();

  if (modoEspectador) return <EspectadorDashboard />;
  if (!time) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: '2rem' }}>
        <p className="muted">Você está sem clube no momento (retornando da aposentadoria ou demitido).</p>
        <button className="primary" onClick={() => navigate('/interessados')}>Escolher novo clube</button>
      </div>
    );
  }
  return <EscritorioConteudo time={time} ehSelecao={ehSelecao} />;
}

/**
 * Conteúdo do Painel. Recebe o time JÁ RESOLVIDO (clube ou seleção materializada) — assim os
 * muitos hooks abaixo rodam sempre, sem early return no meio (Rules of Hooks).
 */
function EscritorioConteudo({ time, ehSelecao }: { time: Time; ehSelecao: boolean }) {
  const navigate = useNavigate();
  const { times, ligas, paises, selecoes } = useDatabaseStore(useShallow((s) => ({ times: s.times, ligas: s.ligas, paises: s.paises, selecoes: s.selecoes })));
  const game = useGameStore(useShallow((s) => ({
    dataAtual: s.dataAtual, ligaUsuarioId: s.ligaUsuarioId, mensagens: s.mensagens,
    modoEspectador: s.modoEspectador, partidas: s.partidas, pontosRanking: s.pontosRanking,
    temporadaAtual: s.temporadaAtual, timeUsuarioId: s.timeUsuarioId,
    taticasSalvas: s.taticasSalvas, taticasPorPartida: s.taticasPorPartida,
    taticasPorFase: s.taticasPorFase, setTaticaPartida: s.setTaticaPartida,
    setTaticaFase: s.setTaticaFase,
  })));


  const dataObj = fromISO(game.dataAtual);
  const fase = faseDoMes(dataObj.getMonth());

  const futuras = game.partidas
    .filter((p) => !p.jogada && !p.bye && p.data)
    .filter((p) => p.mandanteId === time.id || p.visitanteId === time.id)
    .sort((a, b) => (a.data! < b.data! ? -1 : 1));
  const proxima = futuras[0];
  // Inclui jogo atrasado (data <= hoje) como "jogar agora".
  const temJogoHoje = !!proxima?.data && proxima.data <= game.dataAtual;
  const seasonFinalizada = game.partidas.length > 0 && game.partidas.every((p) => p.jogada);

  // Busca o time pelo id em clubes E seleções — amistosos de seleção têm adversários em `selecoes`.
  const encontrarTime = (id: string) => times.find((t) => t.id === id) ?? selecoes.find((s) => s.id === id) ?? null;
  const mandanteProx = proxima ? encontrarTime(proxima.mandanteId) : null;
  const visitanteProx = proxima ? encontrarTime(proxima.visitanteId) : null;
  const ligaProx = proxima ? ligas.find((l) => l.id === proxima.ligaId) : null;

  const adversario = proxima ? (mandanteProx?.id === time.id ? visitanteProx : mandanteProx) : null;
  const scout = adversario ? analisarAdversario(adversario) : null;

  // Este card deve refletir sempre o ESTÁGIO ATUAL do próximo jogo (não a classificação geral):
  // mata-mata → chaveamento focado; grupos → o grupo do time do usuário; liga → tabela do estágio.
  const estagioProx = ligaProx?.estagios?.find((e) => e.id === proxima?.estagioId) ?? null;
  const ehMataMataProx = estagioProx?.formato === 'MataMata';
  const ehGruposProx = estagioProx?.formato === 'Grupos';
  const ehLigaStageProx = estagioProx?.formato === 'Liga';
  const stageMatchesProx = ligaProx && estagioProx
    ? game.partidas.filter((p) => p.ligaId === ligaProx.id && p.estagioId === estagioProx.id)
    : [];
  // Grupo do usuário (quando o estágio é de grupos).
  const grupoUsuario = ehGruposProx && stageMatchesProx.length > 0
    ? standingsPorGrupo(stageMatchesProx).find((g) => g.grupoTimes.includes(time.id)) ?? null
    : null;
  const grupoIndex = ehGruposProx && stageMatchesProx.length > 0
    ? standingsPorGrupo(stageMatchesProx).findIndex((g) => g.grupoTimes.includes(time.id))
    : -1;

  const ligaTabela: Liga | undefined =
    ligaProx ?? ligas.find((l) => l.id === game.ligaUsuarioId) ?? ligas.find((l) => l.timesIds.includes(time.id));

  const titulares = obterTitularesFallback(time);
  const forca = titulares.length ? Math.round(titulares.reduce((s, j) => s + j.habilidade, 0) / titulares.length) : 0;

  const partidasLigaTabela = ligaTabela ? game.partidas.filter((p) => p.ligaId === ligaTabela.id) : [];
  const tabela = ligaTabela ? calcularTabela(ligaTabela.timesIds, partidasLigaTabela) : [];
  const minhaPos = tabela.findIndex((l) => l.timeId === time.id) + 1;

  // Tabela do CARD: quando o estágio atual é uma fase de Liga (pontos corridos dentro de um torneio
  // multi-estágio), usa a tabela do ESTÁGIO em vez da liga inteira.
  const teamsStageProx = ehLigaStageProx
    ? Array.from(new Set(stageMatchesProx.flatMap((p) => [p.mandanteId, p.visitanteId])))
    : [];
  const tabelaCard = ehLigaStageProx && teamsStageProx.length > 0 ? calcularTabela(teamsStageProx, stageMatchesProx) : tabela;
  const partidasCard = ehLigaStageProx && teamsStageProx.length > 0 ? stageMatchesProx : partidasLigaTabela;

  const ranking = somarRanking(game.pontosRanking, [], { tipo: 'global' }, times, paises);
  const minhaRankPos = ranking.findIndex((r) => r.timeId === time.id) + 1;

  // Agenda / próximos jogos
  const avancoRodando = useAvancoStore((s) => s.rodando);
  const previsoes = useMemo(() => {
    if (!game.timeUsuarioId || avancoRodando) return [];
    return preverFasesFuturas(ligas, game.partidas, times, game.timeUsuarioId, game.dataAtual);
  }, [ligas, game.partidas, times, game.timeUsuarioId, game.dataAtual, avancoRodando]);

  const partidasUsuario = useMemo(() => {
    if (!game.timeUsuarioId) return [];
    return game.partidas.filter(
      (p) => p.data && !p.bye && (p.mandanteId === game.timeUsuarioId || p.visitanteId === game.timeUsuarioId)
    );
  }, [game.partidas, game.timeUsuarioId]);

  const linesAgenda = useMemo(() => {
    const jogos = partidasUsuario.map((p) => ({ tipo: 'jogo' as const, data: p.data!, p }));
    const prev = previsoes.map((pv) => ({ tipo: 'previsao' as const, data: pv.data, pv }));
    return [...jogos, ...prev].sort((a, b) => (a.data < b.data ? -1 : 1));
  }, [partidasUsuario, previsoes]);

  const podeSimularAte = (data: string) =>
    !!game.timeUsuarioId && data > game.dataAtual && !avancoRodando;

  const simularAteDia = (data: string) => {
    if (podeSimularAte(data)) avancarComProgresso(data, true);
  };

  const listRef = useRef<HTMLDivElement>(null);

  const nextMatchIdx = useMemo(() => {
    return linesAgenda.findIndex((linha) => {
      if (linha.tipo === 'previsao') return true;
      return !linha.p.jogada;
    });
  }, [linesAgenda]);

  useEffect(() => {
    const nextMatchEl = document.getElementById('next-match-row');
    if (nextMatchEl && listRef.current) {
      listRef.current.scrollTop = nextMatchEl.offsetTop - listRef.current.clientHeight / 2 + nextMatchEl.clientHeight / 2;
    }
  }, [linesAgenda, game.dataAtual]);

  const { pts, labels } = progressaoPontos(partidasLigaTabela, time.id);

  // Registro V-E-D
  let v = 0, e = 0, d = 0, gp = 0, gc = 0;
  for (const p of partidasLigaTabela) {
    if (!p.jogada || p.golsMandante == null || p.golsVisitante == null) continue;
    if (p.mandanteId !== time.id && p.visitanteId !== time.id) continue;
    const casa = p.mandanteId === time.id;
    const meu = casa ? p.golsMandante : p.golsVisitante;
    const adv = casa ? p.golsVisitante : p.golsMandante;
    gp += meu; gc += adv;
    if (meu > adv) v++; else if (meu === adv) e++; else d++;
  }

  // Elenco: valor total
  const elencoTodo = time.jogadores;
  const valorElenco = elencoTodo.reduce((s, j) => s + (j.valor ?? 0), 0);
  const folha = elencoTodo.reduce((s, j) => s + (j.salario ?? 0), 0);

  // Finanças do mês (snapshot)
  const fm = time.financasMes;
  const receita = fm ? receitaTotalMes(fm) : 0;
  const despesa = fm ? despesaTotalMes(fm) : 0;

  const fin = useMemo(() => {
    return fm ?? {
      bilheteria: 0, patrocinio: 0, cotaTV: 0, produtos: 0, premiacao: 0, transferenciasEntrada: 0,
      salarios: 0, salarioTreinador: 0, manutencaoEstadio: 0, categoriasBase: 0, centroTreinamento: 0, transferenciasSaida: 0,
    };
  }, [fm]);

  const receitaMes = useMemo(() => receitaTotalMes(fin), [fin]);
  const despesaMes = useMemo(() => despesaTotalMes(fin), [fin]);

  const baseJovens = useMemo(() => {
    return [...(time.base ?? [])]
      .sort((a, b) => b.habilidade - a.habilidade || (b.potencial ?? 0) - (a.potencial ?? 0))
      .slice(0, 5);
  }, [time.base]);

  const dadosFin = useMemo(() => {
    if (!time) return null;
    const inst = instalacoesDe(time);
    const divisao = melhorDivisao(time.id, ligas);
    const fixasReceita = {
      cotaTV: cotaTVMensal(divisao),
      produtos: receitaProdutos(time),
      patrocinio: time.patrocinio?.valorMensal ?? 0,
    };
    const fixasDespesa = {
      salarios: folhaSalarial(time) + folhaBase(time),
      treinador: salarioTreinador(time),
      estadio: custoManutencaoEstadio(time),
      base: custoCategoriasBase(inst.categoriasBase),
      ct: custoCentroTreinamento(inst.centroTreinamento),
    };
    const bilheteriaProj = bilheteriaEstimadaJogo(time, divisao) * 2;
    const totalReceitaProj = fixasReceita.cotaTV + fixasReceita.produtos + fixasReceita.patrocinio + bilheteriaProj;
    const totalDespesaProj = fixasDespesa.salarios + fixasDespesa.treinador + fixasDespesa.estadio + fixasDespesa.base + fixasDespesa.ct;
    const resultadoMensal = totalReceitaProj - totalDespesaProj;
    return { fixasReceita, fixasDespesa, bilheteriaProj, totalReceitaProj, totalDespesaProj, resultadoMensal };
  }, [time, ligas]);

  // Confronto radar
  const meuPerfil = perfilTime(time);
  const advPerfil = adversario ? perfilTime(adversario) : null;
  const radarAxes = ['Ataque', 'Meio', 'Defesa', 'Físico', 'Química'];

  return (
    <div>
      {/* ===== HERO ===== */}
      <div className="hero">
        <div className="hero-row">
          <div className="hero-badge">
            <Escudo src={time.escudo} nome={time.nome} size="xl" cor1={time.corPrimaria} cor2={time.corSecundaria} />
          </div>
          <div style={{ minWidth: 180, flex: 1 }}>
            <h1 className="hero-title">{time.nome}</h1>
            <p className="hero-sub muted">🏟️ {time.estadio} · {time.capacidade.toLocaleString('pt-BR')} lugares · {time.cidade}</p>
            <div className="hero-chips">
              <span className="hero-chip">📅 {dataObj.getDate()} {nomeMes(dataObj.getMonth())} {game.temporadaAtual}</span>
              <span className="hero-chip">{nomeFase(fase)}</span>
              {ligaTabela && <span className="hero-chip">🏆 {ligaTabela.nome}</span>}
              <span className="hero-chip">{v}V · {e}E · {d}D</span>
            </div>
          </div>
          <div className="hero-metrics">
            <div className="hero-metric">
              <div className="hm-val">{minhaRankPos > 0 ? `${minhaRankPos}º` : '—'}</div>
              <div className="hm-label">Ranking</div>
            </div>
          </div>
        </div>
      </div>

      {/* ===== KPIs ===== */}
      <div className="kpi-row">
        <StatTile
          icon="💰" label="Caixa" accent="var(--success)"
          value={formatMoney(time.saldo)}
          sub={`Folha mensal ${formatMoney(folha)}`}
          trend={fm ? <TrendPill value={receita - despesa} /> : undefined}
          onClick={() => navigate('/financas')}
        />
        <StatTile
          icon="📊" label="Posição na liga" accent="var(--primary)"
          value={minhaPos > 0 ? `${minhaPos}º` : '—'}
          sub={ligaTabela?.nome ?? 'Sem liga'}
          spark={pts.length > 1 ? pts : undefined}
          onClick={() => navigate('/tabela')}
        />
        <StatTile
          icon="🏅" label="Ranking global" accent="var(--info)"
          value={minhaRankPos > 0 ? `${minhaRankPos}º` : '—'}
          sub={`${ranking[minhaRankPos - 1]?.pontos ?? 0} pts de ranking`}
          onClick={() => navigate('/ranking')}
        />
        <StatTile
          icon="👥" label="Valor do elenco" accent="var(--accent)"
          value={formatMoney(valorElenco)}
          sub={`${elencoTodo.length} jogadores · força ${forca}`}
          onClick={() => navigate('/elenco')}
        />
      </div>

      <div className="dash-grid grid-2">
        {/* ===== COLUNA PRINCIPAL ===== */}
        <div>
          {/* Próxima partida */}
          <div className="panel-card">
            <div className="panel-head">
              <span className="ph-title"><span className="ph-ico">⚔️</span>{proxima ? `Próxima Partida${proxima.data ? ` · ${proxima.data}` : ''}` : 'Temporada'}</span>
              {seasonFinalizada ? (
                <button className="gold" onClick={() => navigate('/fim-temporada')}>🏆 Finalizar Temporada</button>
              ) : temJogoHoje ? (
                <button className="success" onClick={() => navigate('/partida')}>⚽ Jogar Partida</button>
              ) : null}
            </div>
            <div className="panel-body">
              {proxima && mandanteProx && visitanteProx ? (
                <>
                  <div className="match-preview" style={{ border: 'none', background: 'transparent', padding: 0, marginBottom: advPerfil ? '1rem' : 0 }}>
                    <ConfrontoTime time={mandanteProx} partidas={game.partidas} local="Casa" />
                    <div style={{ textAlign: 'center' }}>
                      <div className="match-vs">VS</div>
                      {temJogoHoje && <div className="tag" style={{ background: 'var(--accent)', color: '#fff', marginTop: 6 }}>HOJE</div>}
                      {ligaProx && <div className="muted" style={{ fontSize: '0.66rem', marginTop: 6 }}>{ligaProx.nome}</div>}
                    </div>
                    <ConfrontoTime time={visitanteProx} partidas={game.partidas} local="Fora" />
                  </div>

                  {advPerfil && (
                    <div className="grid-2" style={{ gap: '0.75rem', alignItems: 'center' }}>
                      <div style={{ display: 'grid', placeItems: 'center' }}>
                        <RadarChart
                          axes={radarAxes}
                          max={100}
                          series={[
                            { name: time.nome, color: 'var(--primary)', values: radarAxes.map((a) => meuPerfil[a as keyof typeof meuPerfil]) },
                            { name: adversario!.nome, color: 'var(--danger)', values: radarAxes.map((a) => advPerfil[a as keyof typeof advPerfil]) },
                          ]}
                          size={210}
                        />
                        <LegendDots items={[
                          { label: time.apelido || time.nome, color: 'var(--primary)' },
                          { label: adversario!.apelido || adversario!.nome, color: 'var(--danger)' },
                        ]} />
                      </div>
                      {scout && (
                        <div className="scout-card" style={{ marginTop: 0 }}>
                          <div className="scout-title">🔎 Olheiro · {adversario!.apelido || adversario!.nome}</div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                            <div className="scout-item">
                              <span className="scout-label">Estilo de jogo</span>
                              <strong>{scout.estilo.label}</strong>
                              <span className="muted" style={{ fontSize: '0.7rem' }}>{scout.estilo.descricao}</span>
                            </div>
                            <div className="scout-item">
                              <span className="scout-label">Energia física</span>
                              <strong style={{ color: scout.energiaMedia >= 75 ? 'var(--success-dark)' : scout.energiaMedia >= 50 ? 'var(--accent)' : 'var(--danger)' }}>
                                {scout.energiaMedia}% — {scout.energiaMedia >= 75 ? 'descansado' : scout.energiaMedia >= 50 ? 'desgaste moderado' : 'pernas pesadas'}
                              </strong>
                            </div>
                            {scout.estrela && (
                              <div className="scout-item">
                                <span className="scout-label">Jogador-estrela</span>
                                <strong>{scout.estrela.nome} <span className="muted">({scout.estrela.posicao})</span> · OVR {scout.estrela.habilidade}</strong>
                                {scout.estrela.caracteristica && <span className="muted" style={{ fontSize: '0.7rem' }}>{CARACTERISTICA_INFO[scout.estrela.caracteristica].icone} {scout.estrela.caracteristica}</span>}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <p className="muted" style={{ margin: 0 }}>
                  {seasonFinalizada ? 'Todas as partidas foram disputadas. Finalize a temporada.' : 'Nenhuma partida agendada para o seu time.'}
                </p>
              )}
            </div>
          </div>

          {/* Evolução na competição */}
          {pts.length > 1 && (
            <div className="panel-card">
              <div className="panel-head">
                <span className="ph-title"><span className="ph-ico">📈</span>Evolução na Competição</span>
                <span className="ph-sub">{gp} gols pró · {gc} contra · SG {gp - gc >= 0 ? '+' : ''}{gp - gc}</span>
              </div>
              <div className="panel-body">
                <LineChart
                  series={[{ name: 'Pontos', color: 'var(--primary)', values: pts }]}
                  labels={labels}
                  height={190}
                  yFormat={(vv) => `${Math.round(vv)}`}
                />
              </div>
            </div>
          )}

          {/* Mata-mata: chaveamento FOCADO no time (em vez da tabela geral) */}
          {ehMataMataProx && ligaProx && estagioProx && stageMatchesProx.length > 0 ? (
            <div className="panel-card">
              <div className="panel-head">
                <span className="ph-title"><span className="ph-ico">🗺️</span>Chaveamento · {ligaProx.nome}</span>
                <button className="ghost action-btn" onClick={() => navigate('/tabela')}>Chave completa →</button>
              </div>
              <div className="panel-body">
                <ChaveFocada
                  stageMatches={stageMatchesProx}
                  idaVolta={estagioProx.idaVolta}
                  timesPorId={new Map(times.map((t) => [t.id, t]))}
                  overallOf={(id) => times.find((t) => t.id === id)?.overall ?? 60}
                  bonusOf={criarBonusParedao(times)}
                  timeUsuarioId={time.id}
                />
              </div>
            </div>
          ) : ehGruposProx && grupoUsuario && estagioProx ? (
            <div className="panel-card">
              <div className="panel-head">
                <span className="ph-title"><span className="ph-ico">🔠</span>{ligaProx?.nome} · Grupo {String.fromCharCode(65 + grupoIndex)}</span>
                <button className="ghost action-btn" onClick={() => navigate('/tabela')}>Ver completa →</button>
              </div>
              <div className="panel-body tight">
                <GrupoEmbutido
                  standings={grupoUsuario.standings}
                  partidas={stageMatchesProx}
                  times={times}
                  selecoes={selecoes}
                  meuId={time.id}
                  classificam={estagioProx.classificamPorGrupo || estagioProx.classificamProximo || 0}
                />
              </div>
            </div>
          ) : ligaTabela && tabelaCard.length > 0 ? (
            <div className="panel-card">
              <div className="panel-head">
                <span className="ph-title"><span className="ph-ico">🏆</span>{ligaProx?.nome ?? ligaTabela.nome}{ehLigaStageProx && estagioProx ? ` · ${estagioProx.nome}` : ''}</span>
                <button className="ghost action-btn" onClick={() => navigate('/tabela')}>Ver completa →</button>
              </div>
              <div className="panel-body tight">
                <TabelaEmbutida liga={ligaTabela} tabela={tabelaCard} partidas={partidasCard} times={times} selecoes={selecoes} meuId={time.id} />
              </div>
            </div>
          ) : null}

          {/* === NOVOS CARDS PARA PREENCHER ESPAÇO === */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1rem' }}>
            {/* 1. Resumo Financeiro */}
            {!ehSelecao && (
            <div className="panel-card" style={{ margin: 0 }}>
              <div className="panel-head">
                <span className="ph-title"><span className="ph-ico">📊</span>Resumo Financeiro (Mês Corrente)</span>
                <button className="ghost action-btn" onClick={() => navigate('/financas')}>Ver completo →</button>
              </div>
              <div className="panel-body fin-resumo-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', padding: '1rem 1rem 0 1rem' }}>
                <div>
                  <h4 style={{ margin: '0 0 0.5rem 0', color: 'var(--success)', display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                    <span>Receitas</span>
                    <span>
                      {formatMoney(receitaMes)}
                      {dadosFin && (
                        <span style={{ color: 'var(--muted)', fontSize: '0.72rem', fontWeight: 'normal', marginLeft: '0.25rem' }}>
                          (~ {formatMoney(dadosFin.totalReceitaProj)})
                        </span>
                      )}
                    </span>
                  </h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.78rem' }}>
                    <div className="flex between">
                      <span className="muted">Bilheteria</span>
                      <span>
                        <strong>{formatMoney(fin.bilheteria)}</strong>
                        {dadosFin && <span className="muted" style={{ fontSize: '0.7rem', marginLeft: '0.2rem' }}>(~{formatMoney(dadosFin.bilheteriaProj)})</span>}
                      </span>
                    </div>
                    <div className="flex between">
                      <span className="muted">Patrocínio</span>
                      <span>
                        <strong>{formatMoney(fin.patrocinio)}</strong>
                        {dadosFin && <span className="muted" style={{ fontSize: '0.7rem', marginLeft: '0.2rem' }}>(~{formatMoney(dadosFin.fixasReceita.patrocinio)})</span>}
                      </span>
                    </div>
                    <div className="flex between">
                      <span className="muted">Cota de TV</span>
                      <span>
                        <strong>{formatMoney(fin.cotaTV)}</strong>
                        {dadosFin && <span className="muted" style={{ fontSize: '0.7rem', marginLeft: '0.2rem' }}>(~{formatMoney(dadosFin.fixasReceita.cotaTV)})</span>}
                      </span>
                    </div>
                    <div className="flex between">
                      <span className="muted">Produtos</span>
                      <span>
                        <strong>{formatMoney(fin.produtos)}</strong>
                        {dadosFin && <span className="muted" style={{ fontSize: '0.7rem', marginLeft: '0.2rem' }}>(~{formatMoney(dadosFin.fixasReceita.produtos)})</span>}
                      </span>
                    </div>
                    <div className="flex between">
                      <span className="muted">Premiação</span>
                      <strong>{formatMoney(fin.premiacao)}</strong>
                    </div>
                    <div className="flex between">
                      <span className="muted">Transf. (Entrada)</span>
                      <strong>{formatMoney(fin.transferenciasEntrada)}</strong>
                    </div>
                  </div>
                </div>
                <div>
                  <h4 style={{ margin: '0 0 0.5rem 0', color: 'var(--danger)', display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                    <span>Despesas</span>
                    <span>
                      {formatMoney(despesaMes)}
                      {dadosFin && (
                        <span style={{ color: 'var(--muted)', fontSize: '0.72rem', fontWeight: 'normal', marginLeft: '0.25rem' }}>
                          (~ {formatMoney(dadosFin.totalDespesaProj)})
                        </span>
                      )}
                    </span>
                  </h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.78rem' }}>
                    <div className="flex between">
                      <span className="muted">Salários</span>
                      <span>
                        <strong>{formatMoney(fin.salarios)}</strong>
                        {dadosFin && <span className="muted" style={{ fontSize: '0.7rem', marginLeft: '0.2rem' }}>(~{formatMoney(dadosFin.fixasDespesa.salarios)})</span>}
                      </span>
                    </div>
                    <div className="flex between">
                      <span className="muted">Comissão Técnica</span>
                      <span>
                        <strong>{formatMoney(fin.salarioTreinador)}</strong>
                        {dadosFin && <span className="muted" style={{ fontSize: '0.7rem', marginLeft: '0.2rem' }}>(~{formatMoney(dadosFin.fixasDespesa.treinador)})</span>}
                      </span>
                    </div>
                    <div className="flex between">
                      <span className="muted">Manut. Estádio</span>
                      <span>
                        <strong>{formatMoney(fin.manutencaoEstadio)}</strong>
                        {dadosFin && <span className="muted" style={{ fontSize: '0.7rem', marginLeft: '0.2rem' }}>(~{formatMoney(dadosFin.fixasDespesa.estadio)})</span>}
                      </span>
                    </div>
                    <div className="flex between">
                      <span className="muted">Instal. Base</span>
                      <span>
                        <strong>{formatMoney(fin.categoriasBase)}</strong>
                        {dadosFin && <span className="muted" style={{ fontSize: '0.7rem', marginLeft: '0.2rem' }}>(~{formatMoney(dadosFin.fixasDespesa.base)})</span>}
                      </span>
                    </div>
                    <div className="flex between">
                      <span className="muted">Instal. CT</span>
                      <span>
                        <strong>{formatMoney(fin.centroTreinamento)}</strong>
                        {dadosFin && <span className="muted" style={{ fontSize: '0.7rem', marginLeft: '0.2rem' }}>(~{formatMoney(dadosFin.fixasDespesa.ct)})</span>}
                      </span>
                    </div>
                    <div className="flex between">
                      <span className="muted">Transf. (Saída)</span>
                      <strong>{formatMoney(fin.transferenciasSaida)}</strong>
                    </div>
                  </div>
                </div>
              </div>
              <div style={{ borderTop: '1px solid var(--border-soft)', padding: '0.75rem 1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.82rem' }}>
                <span style={{ fontWeight: 700, color: 'var(--text-secondary)' }}>Balanço Líquido (Resultado)</span>
                <span>
                  <strong style={{ color: (receitaMes - despesaMes) >= 0 ? 'var(--success)' : 'var(--danger)' }}>
                    {(receitaMes - despesaMes) >= 0 ? '+' : ''}{formatMoney(receitaMes - despesaMes)}
                  </strong>
                  {dadosFin && (
                    <span style={{ color: 'var(--muted)', fontSize: '0.74rem', marginLeft: '0.35rem' }}>
                      (Proj:{' '}
                      <strong style={{ color: dadosFin.resultadoMensal >= 0 ? 'var(--success)' : 'var(--danger)' }}>
                        {dadosFin.resultadoMensal >= 0 ? '+' : ''}{formatMoney(dadosFin.resultadoMensal)}
                      </strong>
                      )
                    </span>
                  )}
                </span>
              </div>
            </div>
            )}

            {/* 2. Categorias de Base */}
            {!ehSelecao && (
            <div className="panel-card" style={{ margin: 0 }}>
              <div className="panel-head">
                <span className="ph-title"><span className="ph-ico">🌱</span>Categorias de Base (Destaques)</span>
                <button className="ghost action-btn" onClick={() => navigate('/elenco?aba=base')}>Ver completo →</button>
              </div>
              <div className="panel-body tight">
                {baseJovens.length === 0 ? (
                  <div style={{ padding: '1rem', textAlign: 'center', color: 'var(--muted)', fontSize: '0.8rem' }}>
                    Nenhum jogador nas categorias de base atualmente.
                  </div>
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                  <table className="data-table tabela-compacta" style={{ width: '100%', tableLayout: 'fixed' }}>
                    <thead>
                      <tr>
                        <th style={{ width: '40%' }}>Nome</th>
                        <th style={{ width: '15%', textAlign: 'center' }}>Pos</th>
                        <th style={{ width: '15%', textAlign: 'center' }}>Idade</th>
                        <th style={{ width: '15%', textAlign: 'center' }}>Força</th>
                        <th style={{ width: '15%', textAlign: 'center' }}>Pot</th>
                      </tr>
                    </thead>
                    <tbody>
                      {baseJovens.map((j) => (
                        <tr key={j.id}>
                          <td style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{j.nome}</td>
                          <td style={{ textAlign: 'center' }}><span className="pos-badge" style={{ fontSize: '0.65rem', padding: '0.1rem 0.25rem' }}>{j.posicao}</span></td>
                          <td style={{ textAlign: 'center' }}>{j.idade}a</td>
                          <td style={{ textAlign: 'center', fontWeight: 700, color: 'var(--accent)' }}>{j.habilidade}</td>
                          <td style={{ textAlign: 'center', fontWeight: 700, color: 'var(--success)' }}>{j.potencial ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  </div>
                )}
              </div>
            </div>
            )}

            {/* 3. Ranking Global */}
            <div className="panel-card" style={{ margin: 0 }}>
              <div className="panel-head">
                <span className="ph-title"><span className="ph-ico">🏆</span>Ranking Global de Clubes (Top 30)</span>
                <button className="ghost action-btn" onClick={() => navigate('/ranking')}>Ver completo →</button>
              </div>
              <div className="panel-body tight" style={{ overflowX: 'auto' }}>
                <table className="data-table tabela-compacta" style={{ width: '100%' }}>
                  <thead>
                    <tr>
                      <th style={{ width: 40, textAlign: 'center' }}>#</th>
                      <th>Clube</th>
                      <th style={{ width: 120, textAlign: 'right' }}>Pontos de Ranking</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ranking.slice(0, 30).map((r, idx) => {
                      const t = times.find((x) => x.id === r.timeId);
                      if (!t) return null;
                      const posNum = idx + 1;
                      const ehMeu = t.id === time.id;
                      return (
                        <tr key={t.id} style={ehMeu ? { background: 'var(--primary-glow)' } : {}}>
                          <td style={{ textAlign: 'center', fontWeight: 700 }}>{posNum}º</td>
                          <td>
                            <TimeLink timeId={t.id} style={{ gap: '0.45rem' }}>
                              <Escudo src={t.escudo} nome={t.nome} cor1={t.corPrimaria} cor2={t.corSecundaria} />
                              <span style={{ fontWeight: ehMeu ? 800 : 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.nome}</span>
                            </TimeLink>
                          </td>
                          <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--accent)' }}>
                            {r.pontos.toLocaleString('pt-BR')} pts
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>

        {/* ===== COLUNA LATERAL ===== */}
        <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
          <style>{`
            .agenda-list {
              display: flex;
              flex-direction: column;
              gap: 0.1rem;
            }
            .agenda-match-row-block {
              display: flex;
              flex-direction: column;
              padding: 0.55rem 0.75rem;
              border-bottom: 1px solid var(--border-soft);
              gap: 0.35rem;
              background: rgba(255, 255, 255, 0.01);
              transition: background 0.1s ease;
            }
            .agenda-match-row-block:hover {
              background: rgba(255, 255, 255, 0.03);
            }
            .agenda-match-row-block.hoje {
              background: rgba(220, 38, 38, 0.04);
              border-left: 3px solid var(--danger);
            }
            .agenda-row-meta {
              display: flex;
              align-items: center;
              gap: 0.4rem;
              font-size: 0.7rem;
              color: var(--muted);
            }
            .agenda-row-match {
              display: flex;
              align-items: center;
              gap: 0.5rem;
            }
            .agenda-match-team {
              display: flex;
              align-items: center;
              gap: 0.35rem;
              flex: 1;
              min-width: 0;
              font-size: 0.78rem;
            }
            .agenda-match-team.mandante {
              justify-content: flex-end;
            }
            .agenda-match-team.visitante {
              justify-content: flex-start;
            }
            .agenda-team-name {
              overflow: hidden;
              text-overflow: ellipsis;
              white-space: nowrap;
            }
            .agenda-match-center {
              display: flex;
              align-items: center;
              justify-content: center;
              width: 75px;
              flex-shrink: 0;
            }
            .agenda-tactic-select {
              font-size: 0.7rem;
              padding: 0.1rem 0.2rem;
              width: 100%;
            }
            .agenda-match-score {
              font-weight: 800;
              font-variant-numeric: tabular-nums;
              font-size: 0.82rem;
              color: var(--text-secondary);
              background: rgba(255, 255, 255, 0.04);
              padding: 0.15rem 0.4rem;
              border-radius: 4px;
            }
            .agenda-match-actions {
              display: flex;
              align-items: center;
              gap: 0.35rem;
              width: 105px;
              flex-shrink: 0;
              justify-content: flex-end;
            }
            .agenda-tatic-used {
              font-size: 0.65rem;
              color: var(--muted);
              background: var(--surface-3);
              border: 1px solid var(--border);
              padding: 0.1rem 0.3rem;
              border-radius: 3px;
              white-space: nowrap;
              max-width: 85px;
              overflow: hidden;
              text-overflow: ellipsis;
            }
            .agenda-match-date {
              font-weight: 700;
              color: var(--text-secondary);
              font-size: 0.76rem;
            }
            .agenda-match-comp {
              font-size: 0.72rem;
              color: var(--muted);
              overflow: hidden;
              text-overflow: ellipsis;
              white-space: nowrap;
              flex: 1;
            }
            .local-badge {
              font-size: 0.6rem;
              font-weight: 800;
              padding: 0.08rem 0.25rem;
              border-radius: 3px;
              line-height: 1;
              flex-shrink: 0;
            }
            .local-badge.casa {
              background: rgba(16, 185, 129, 0.15);
              color: var(--success);
              border: 1px solid rgba(16, 185, 129, 0.2);
            }
            .local-badge.fora {
              background: rgba(59, 130, 246, 0.15);
              color: var(--info);
              border: 1px solid rgba(59, 130, 246, 0.2);
            }
            .btn-simular-compact {
              padding: 0.2rem 0.35rem;
              background: var(--primary-glow);
              color: var(--primary);
              border: 1px solid rgba(0, 122, 204, 0.2);
              border-radius: 4px;
              cursor: pointer;
              font-size: 0.65rem;
              font-weight: bold;
              line-height: 1;
              display: inline-flex;
              align-items: center;
              justify-content: center;
              transition: all 0.1s ease;
              box-shadow: none;
            }
            .btn-simular-compact:hover {
              background: var(--primary);
              color: #fff;
              transform: scale(1.05);
            }
          `}</style>
          <div className="panel-card" style={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100%', margin: 0, minHeight: 0 }}>
            <div className="panel-head">
              <span className="ph-title"><span className="ph-ico">🗓️</span>Agenda de Jogos</span>
              <button className="ghost action-btn" onClick={() => navigate('/calendario?aba=jogos')}>Ver tudo →</button>
            </div>
            <div ref={listRef} className="panel-body tight agenda-list" style={{ flex: '1 1 0%', overflowY: 'auto' }}>
              {linesAgenda.length === 0 ? (
                <div style={{ padding: '3rem 1.5rem', textAlign: 'center', color: 'var(--muted)', fontSize: '0.82rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
                  <span style={{ fontSize: '1.8rem' }}>📭</span>
                  <span>Nenhum jogo agendado para esta temporada.</span>
                </div>
              ) : (
                linesAgenda.map((linha, li) => {
                  const ehProximo = li === nextMatchIdx;
                  if (linha.tipo === 'previsao') {
                    const pv = linha.pv;
                    const chaveFase = `${pv.ligaId}|${pv.faseNome}`;
                    return (
                      <div key={`prev-${li}`} className="agenda-match-row-block previsao" id={ehProximo ? 'next-match-row' : undefined}>
                        <div className="agenda-row-meta">
                          <span className="agenda-match-date">{formatarDataCompacta(pv.data)}</span>
                          <span className="local-badge" style={{ background: 'var(--surface-3)', color: 'var(--muted)', border: '1px solid var(--border)' }}>🔮</span>
                          <span className="agenda-match-comp" title={`${pv.ligaNome} · ${pv.faseNome}`}>{pv.ligaNome} · {pv.faseNome}</span>
                        </div>
                        <div className="agenda-row-match">
                          <div className="agenda-match-team mandante">
                            <span className="agenda-team-name">A definir</span>
                          </div>
                          <div className="agenda-match-center">
                            <select
                              value={game.taticasPorFase[chaveFase] ?? ''}
                              onChange={(e) => game.setTaticaFase(pv.ligaId, pv.faseNome, e.target.value || null)}
                              className="agenda-tactic-select"
                            >
                              <option value="">Tática</option>
                              {game.taticasSalvas.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
                            </select>
                          </div>
                          <div className="agenda-match-team visitante">
                            <span className="agenda-team-name">A definir</span>
                          </div>
                          <div className="agenda-match-actions">
                            {podeSimularAte(pv.data) && (
                              <button
                                className="btn-simular-compact"
                                onClick={() => simularAteDia(pv.data)}
                                title="Simular até este dia"
                              >
                                ▶▶
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  }

                  const p = linha.p;
                  const m = times.find((x) => x.id === p.mandanteId);
                  const v = times.find((x) => x.id === p.visitanteId);
                  if (!m || !v) return null;
                  const ehHoje = p.data === game.dataAtual;
                  const souMandante = game.timeUsuarioId === p.mandanteId;
                  const meu = souMandante ? p.golsMandante : p.golsVisitante;
                  const adv = souMandante ? p.golsVisitante : p.golsMandante;
                  const resultado =
                    p.jogada && meu != null && adv != null ? (meu > adv ? 'V' : meu < adv ? 'D' : 'E') : null;

                  const taticaId = game.taticasPorPartida[p.id];
                  const taticaUsada = taticaId ? game.taticasSalvas.find((t) => t.id === taticaId) : null;

                  return (
                    <div key={p.id} className={`agenda-match-row-block ${ehHoje ? 'hoje' : ''}`} id={ehProximo ? 'next-match-row' : undefined}>
                      <div className="agenda-row-meta">
                        <span className="agenda-match-date" style={ehHoje ? { fontWeight: 800, color: 'var(--danger)' } : {}}>
                          {formatarDataCompacta(p.data)}
                        </span>
                        <span className={`local-badge ${souMandante ? 'casa' : 'fora'}`}>
                          {souMandante ? 'C' : 'F'}
                        </span>
                        <span className="agenda-match-comp" title={obterInfoEstagio(p, game.partidas, ligas)}>
                          {obterInfoEstagio(p, game.partidas, ligas)}
                        </span>
                      </div>
                      <div className="agenda-row-match">
                        <div className="agenda-match-team mandante" style={{ fontWeight: souMandante ? 700 : 500 }}>
                          <span className="agenda-team-name">{m.nome}</span>
                          <Escudo src={m.escudo} nome={m.nome} size="sm" cor1={m.corPrimaria} cor2={m.corSecundaria} />
                        </div>
                        <div className="agenda-match-center">
                          {p.jogada ? (
                            <span className="agenda-match-score">
                              {p.golsMandante} - {p.golsVisitante}
                            </span>
                          ) : (
                            <select
                              value={game.taticasPorPartida[p.id] ?? ''}
                              onChange={(e) => game.setTaticaPartida(p.id, e.target.value || null)}
                              className="agenda-tactic-select"
                            >
                              <option value="">Tática</option>
                              {game.taticasSalvas.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
                            </select>
                          )}
                        </div>
                        <div className="agenda-match-team visitante" style={{ fontWeight: !souMandante ? 700 : 500 }}>
                          <Escudo src={v.escudo} nome={v.nome} size="sm" cor1={v.corPrimaria} cor2={v.corSecundaria} />
                          <span className="agenda-team-name">{v.nome}</span>
                        </div>
                        <div className="agenda-match-actions">
                          {p.jogada ? (
                            <>
                              {resultado && <span className={`result-badge ${resultado}`}>{resultado}</span>}
                              <span className="agenda-tatic-used" title={`Tática usada: ${taticaUsada?.nome || 'Prancheta'}`}>
                                📋 {taticaUsada?.nome || 'Prancheta'}
                              </span>
                            </>
                          ) : (
                            <>
                              {podeSimularAte(p.data!) && (
                                <button
                                  className="btn-simular-compact"
                                  onClick={() => simularAteDia(p.data!)}
                                  title="Simular até este dia"
                                >
                                  ▶▶
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function TabelaEmbutida({
  liga, tabela, partidas, times, selecoes = [], meuId,
}: {
  liga: Liga;
  tabela: ReturnType<typeof calcularTabela>;
  partidas: Partida[];
  times: Time[];
  selecoes?: Time[];
  meuId: string;
}) {
  const zonas = liga.zonasClassificacao ?? [];
  const corZona = (pos: number) => zonas.find((z) => pos >= z.posicaoInicio && pos <= z.posicaoFim)?.cor ?? 'transparent';
  // Recorta a tabela em torno do usuário se for grande
  const meuIdx = tabela.findIndex((l) => l.timeId === meuId);
  let vis = tabela;
  if (tabela.length > 8 && meuIdx > 4) {
    const start = Math.min(Math.max(0, meuIdx - 3), tabela.length - 8);
    vis = tabela.slice(start, start + 8);
  } else {
    vis = tabela.slice(0, 8);
  }
  const encontrarTime = (id: string) => times.find((x) => x.id === id) ?? selecoes.find((x) => x.id === id);
  return (
    <div style={{ overflowX: 'auto' }}>
      <table className="data-table tabela-compacta">
        <thead>
          <tr>
            <th style={{ width: 36 }}>#</th>
            <th>Clube</th>
            <th style={{ textAlign: 'center' }}>Pts</th>
            <th style={{ textAlign: 'center' }}>J</th>
            <th style={{ textAlign: 'center' }}>SG</th>
            <th>Forma</th>
          </tr>
        </thead>
        <tbody>
          {vis.map((linha) => {
            const t = encontrarTime(linha.timeId);
            if (!t) return null;
            const pos = tabela.findIndex((l) => l.timeId === linha.timeId) + 1;
            const meu = linha.timeId === meuId;
            return (
              <tr key={linha.timeId} style={meu ? { background: 'var(--primary-glow)' } : {}}>
                <td style={{ borderLeft: `4px solid ${corZona(pos)}`, paddingLeft: 8, fontWeight: 700 }}>{pos}</td>
                <td>
                  <TimeLink timeId={t.id} style={{ gap: '0.45rem' }}>
                    <Escudo src={t.escudo} nome={t.nome} cor1={t.corPrimaria} cor2={t.corSecundaria} />
                    <span style={{ fontWeight: meu ? 800 : 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.nome}</span>
                  </TimeLink>
                </td>
                <td style={{ textAlign: 'center' }}><strong style={{ color: 'var(--accent)' }}>{linha.pontos}</strong></td>
                <td style={{ textAlign: 'center' }}>{linha.jogos}</td>
                <td style={{ textAlign: 'center', fontWeight: 600 }}>{linha.saldo > 0 ? '+' : ''}{linha.saldo}</td>
                <td><FormGuide partidas={partidas} timeId={linha.timeId} n={5} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function GrupoEmbutido({
  standings, partidas, times, selecoes = [], meuId, classificam,
}: {
  standings: ReturnType<typeof calcularTabela>;
  partidas: Partida[];
  times: Time[];
  selecoes?: Time[];
  meuId: string;
  classificam: number;
}) {
  const encontrarTime = (id: string) => times.find((x) => x.id === id) ?? selecoes.find((x) => x.id === id);
  return (
    <div style={{ overflowX: 'auto' }}>
      <table className="data-table tabela-compacta">
        <thead>
          <tr>
            <th style={{ width: 36 }}>#</th>
            <th>Clube</th>
            <th style={{ textAlign: 'center' }}>Pts</th>
            <th style={{ textAlign: 'center' }}>J</th>
            <th style={{ textAlign: 'center' }}>SG</th>
            <th>Forma</th>
          </tr>
        </thead>
        <tbody>
          {standings.map((linha, i) => {
            const t = encontrarTime(linha.timeId);
            if (!t) return null;
            const pos = i + 1;
            const meu = linha.timeId === meuId;
            // Top N do grupo que se classificam → borda verde.
            const corBorda = classificam > 0 && pos <= classificam ? 'var(--primary)' : 'transparent';
            return (
              <tr key={linha.timeId} style={meu ? { background: 'var(--primary-glow)' } : {}}>
                <td style={{ borderLeft: `4px solid ${corBorda}`, paddingLeft: 8, fontWeight: 700 }}>{pos}</td>
                <td>
                  <TimeLink timeId={t.id} style={{ gap: '0.45rem' }}>
                    <Escudo src={t.escudo} nome={t.nome} cor1={t.corPrimaria} cor2={t.corSecundaria} />
                    <span style={{ fontWeight: meu ? 800 : 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.nome}</span>
                  </TimeLink>
                </td>
                <td style={{ textAlign: 'center' }}><strong style={{ color: 'var(--accent)' }}>{linha.pontos}</strong></td>
                <td style={{ textAlign: 'center' }}>{linha.jogos}</td>
                <td style={{ textAlign: 'center', fontWeight: 600 }}>{linha.saldo > 0 ? '+' : ''}{linha.saldo}</td>
                <td><FormGuide partidas={partidas} timeId={linha.timeId} n={5} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ConfrontoTime({
  time, partidas, local,
}: {
  time: { id: string; nome: string; apelido: string; escudo: string; overall: number; corPrimaria: string; corSecundaria: string };
  partidas: Partida[];
  local?: string;
}) {
  return (
    <div className="match-team-block">
      {local && <span className={`local-badge ${local === 'Casa' ? 'casa' : 'fora'}`}>{local}</span>}
      <Escudo src={time.escudo} nome={time.nome} size="lg" cor1={time.corPrimaria} cor2={time.corSecundaria} />
      <div style={{ fontWeight: 800, fontSize: '0.9rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%', textAlign: 'center' }}>
        {time.nome}
      </div>
      <div className="flex" style={{ justifyContent: 'center', gap: '0.35rem', alignItems: 'center' }}>
        <FormGuide partidas={partidas} timeId={time.id} n={5} />
      </div>
    </div>
  );
}

/* ============================================================
 * MODO ESPECTADOR
 * ============================================================ */
function EspectadorDashboard() {
  const navigate = useNavigate();
  const { times, ligas, paises } = useDatabaseStore(useShallow((s) => ({ times: s.times, ligas: s.ligas, paises: s.paises })));
  const game = useGameStore(useShallow((s) => ({
    dataAtual: s.dataAtual, ligaUsuarioId: s.ligaUsuarioId, mensagens: s.mensagens,
    modoEspectador: s.modoEspectador, partidas: s.partidas, pontosRanking: s.pontosRanking,
    temporadaAtual: s.temporadaAtual, timeUsuarioId: s.timeUsuarioId,
    voltarAtiva: s.voltarAtiva,
  })));
  const dataObj = fromISO(game.dataAtual);
  const fase = faseDoMes(dataObj.getMonth());

  const totalJogos = game.partidas.length;
  const jogados = game.partidas.filter((p) => p.jogada).length;
  const progresso = totalJogos ? Math.round((jogados / totalJogos) * 100) : 0;
  const ranking = somarRanking(game.pontosRanking, [], { tipo: 'global' }, times, paises);

  const artilheiros = times
    .flatMap((t) => t.jogadores.map((j) => ({ j, t })))
    .filter((x) => (x.j.gols ?? 0) > 0)
    .sort((a, b) => (b.j.gols ?? 0) - (a.j.gols ?? 0))
    .slice(0, 10);
  const maxGols = artilheiros[0]?.j.gols ?? 1;

  const recentes = game.partidas
    .filter((p) => p.jogada && p.data)
    .sort((a, b) => (a.data! < b.data! ? 1 : -1))
    .slice(0, 12);

  return (
    <div>
      <div className="hero" style={{ ['--team-1' as string]: '#1d4ed8', ['--team-2' as string]: '#0891b2' }}>
        <div className="hero-row">
          <div className="hero-badge"><span style={{ fontSize: '2.6rem' }}>📺</span></div>
          <div style={{ minWidth: 180, flex: 1 }}>
            <h1 className="hero-title">Central de Simulação Global</h1>
            <p className="hero-sub muted">Modo Espectador · acompanhe campeonatos e o ranking mundial</p>
            <div className="hero-chips">
              <span className="hero-chip">📅 {dataObj.getDate()} {nomeMes(dataObj.getMonth())} {game.temporadaAtual}</span>
              <span className="hero-chip">{nomeFase(fase)}</span>
              <span className="hero-chip">🏆 {ligas.length} ligas</span>
              <span className="hero-chip">🛡️ {times.length} clubes</span>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.65rem' }}>
            <div className="hero-metrics">
              <div className="hero-metric"><div className="hm-val">{progresso}%</div><div className="hm-label">Temporada</div></div>
              <div className="hero-metric"><div className="hm-val">{jogados}</div><div className="hm-label">Jogos</div></div>
            </div>
            <button
              className="btn-success-cheia"
              style={{
                padding: '0.4rem 0.9rem', fontSize: '0.8rem', fontWeight: 800, borderRadius: '6px',
                background: '#16a34a', color: '#fff', border: 'none', cursor: 'pointer',
                display: 'flex', alignItems: 'center', gap: '0.35rem', boxShadow: '0 2px 4px rgba(0,0,0,0.15)',
                transition: 'background 0.2s'
              }}
              onClick={() => {
                game.voltarAtiva();
                navigate('/interessados');
              }}
              title="Voltar à ativa como treinador de um clube"
            >
              💼 Voltar à ativa
            </button>
          </div>
        </div>
      </div>

      <div className="kpi-row">
        <StatTile icon="⚽" label="Progresso da temporada" accent="var(--primary)" value={`${progresso}%`} sub={`${jogados}/${totalJogos} jogos`} spark={[0, progresso / 4, progresso / 2, (progresso * 3) / 4, progresso]} />
        <StatTile icon="👑" label="Líder do ranking" accent="var(--accent)" value={<span style={{ fontSize: '1.05rem' }}>{times.find((t) => t.id === ranking[0]?.timeId)?.nome ?? '—'}</span>} sub={`${ranking[0]?.pontos ?? 0} pts`} />
        <StatTile icon="🎯" label="Artilheiro" accent="var(--danger)" value={<span style={{ fontSize: '1.05rem' }}>{artilheiros[0]?.j.nome ?? '—'}</span>} sub={artilheiros[0] ? `${artilheiros[0].j.gols} gols · ${artilheiros[0].t.apelido || artilheiros[0].t.nome}` : 'Sem gols ainda'} />
      </div>

      <div className="dash-grid grid-2">
        <div>
          <div className="panel-card">
            <div className="panel-head"><span className="ph-title"><span className="ph-ico">⚽</span>Artilheiros da Temporada</span></div>
            <div className="panel-body tight">
              {artilheiros.length === 0 ? (
                <p className="muted" style={{ padding: '0.5rem' }}>Nenhum gol marcado ainda. Simule a temporada.</p>
              ) : artilheiros.map(({ j, t }, i) => (
                <div key={j.id} className="mini-rank-row">
                  <span className="mini-rank-pos">{i + 1}</span>
                  <TimeLink timeId={t.id} style={{ minWidth: 0, gap: '0.5rem' }}>
                    <Escudo src={t.escudo} nome={t.nome} cor1={t.corPrimaria} cor2={t.corSecundaria} />
                  </TimeLink>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '0.82rem' }}>{j.nome}</div>
                    <div className="stat-bar-track" style={{ marginTop: 3 }}><div className="stat-bar-fill" style={{ width: `${((j.gols ?? 0) / maxGols) * 100}%`, background: 'var(--primary)' }} /></div>
                  </div>
                  <strong style={{ color: 'var(--primary)', fontSize: '1.05rem', minWidth: 34, textAlign: 'right' }}>{j.gols}</strong>
                </div>
              ))}
            </div>
          </div>

          <div className="panel-card">
            <div className="panel-head"><span className="ph-title"><span className="ph-ico">🗞️</span>Resultados Recentes</span></div>
            <div className="panel-body">
              {recentes.length === 0 ? (
                <p className="muted">Ainda não há resultados. Simule a temporada.</p>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: '0.5rem' }}>
                  {recentes.map((p) => {
                    const m = times.find((t) => t.id === p.mandanteId);
                    const vt = times.find((t) => t.id === p.visitanteId);
                    if (!m || !vt) return null;
                    const mWin = (p.golsMandante ?? 0) > (p.golsVisitante ?? 0);
                    const vWin = (p.golsVisitante ?? 0) > (p.golsMandante ?? 0);
                    return (
                      <div key={p.id} style={{ background: 'var(--surface-2)', border: '1px solid var(--border-soft)', borderRadius: 'var(--radius)', padding: '0.5rem 0.6rem' }}>
                        <div className="muted" style={{ fontSize: '0.64rem', marginBottom: '0.3rem' }}>{p.data}</div>
                        <div className="flex" style={{ justifyContent: 'space-between', gap: '0.4rem', fontSize: '0.8rem' }}>
                          <TimeLink timeId={m.id} style={{ minWidth: 0, gap: '0.35rem', fontWeight: mWin ? 800 : 500 }}>
                            <Escudo src={m.escudo} nome={m.nome} cor1={m.corPrimaria} cor2={m.corSecundaria} />
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.apelido || m.nome}</span>
                          </TimeLink>
                          <strong style={{ fontVariantNumeric: 'tabular-nums' }}>{p.golsMandante}-{p.golsVisitante}</strong>
                          <TimeLink timeId={vt.id} style={{ minWidth: 0, gap: '0.35rem', justifyContent: 'flex-end', fontWeight: vWin ? 800 : 500 }}>
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{vt.apelido || vt.nome}</span>
                            <Escudo src={vt.escudo} nome={vt.nome} cor1={vt.corPrimaria} cor2={vt.corSecundaria} />
                          </TimeLink>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        <div>
          <div className="panel-card">
            <div className="panel-head"><span className="ph-title"><span className="ph-ico">🏅</span>Top Ranking</span><button className="ghost action-btn" onClick={() => window.location.assign('/ranking')}>Ver →</button></div>
            <div className="panel-body tight">
              {ranking.slice(0, 10).map((r) => {
                const t = times.find((x) => x.id === r.timeId);
                if (!t) return null;
                return (
                  <div key={r.timeId} className="mini-rank-row">
                    <span className="mini-rank-pos">{r.posicao}</span>
                    <Escudo src={t.escudo} nome={t.nome} cor1={t.corPrimaria} cor2={t.corSecundaria} />
                    <span style={{ flex: 1, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.nome}</span>
                    <strong style={{ color: 'var(--info)' }}>{r.pontos}</strong>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="panel-card">
            <div className="panel-head"><span className="ph-title"><span className="ph-ico">📰</span>Feed de Eventos</span></div>
            <div className="panel-body tight">
              {game.mensagens.length === 0 ? (
                <p className="muted" style={{ padding: '0.5rem' }}>Nenhuma notícia no momento.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem', maxHeight: 420, overflowY: 'auto' }}>
                  {game.mensagens.slice(0, 30).map((m) => (
                    <div key={m.id} className="noticia" style={{ fontSize: '0.76rem', padding: '0.35rem 0.5rem' }}>{m.titulo}</div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
