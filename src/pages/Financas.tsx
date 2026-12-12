import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useGameStore } from '../store/game';
import { useDatabaseStore } from '../store/database';
import { formatMoney, formatData } from '../lib/format';
import { OverallBadge, StatTile, ProgressRing, StackedBar, MiniBars, BarChart, TrendPill } from '../components/viz';
import { Escudo } from '../components/Escudo';
import {
  folhaSalarial, folhaBase, salarioTreinador, custoManutencaoEstadio, custoCategoriasBase,
  custoCentroTreinamento, custoUpgrade, cotaTVMensal, receitaProdutos, melhorDivisao,
  orcamentos, instalacoesDe, financasVazias, EXPANSOES_ESTADIO, CAPACIDADE_MAX_ESTADIO,
  bilheteriaEstimadaJogo,
} from '../engine/economia';
import { receitaTotalMes, despesaTotalMes } from '../types/domain';

const COR_RECEITA = ['#16a34a', '#2563eb', '#0891b2', '#d97706', '#7c3aed', '#db2777'];
const COR_DESPESA = ['#dc2626', '#b45309', '#0891b2', '#16a34a', '#2563eb', '#7c3aed'];

export function Financas() {
  const timeUsuarioId = useGameStore((s) => s.timeUsuarioId);
  const dataAtual = useGameStore((s) => s.dataAtual);
  const addMensagem = useGameStore((s) => s.addMensagem);
  const times = useDatabaseStore((s) => s.times);
  const ligas = useDatabaseStore((s) => s.ligas);
  const solicitarUpgrade = useDatabaseStore((s) => s.solicitarUpgrade);
  const solicitarDowngrade = useDatabaseStore((s) => s.solicitarDowngrade);
  const expandirEstadio = useDatabaseStore((s) => s.expandirEstadio);

  const [searchParams, setSearchParams] = useSearchParams();
  const queryAba = searchParams.get('aba') as 'geral' | 'folha';
  const aba = queryAba && ['geral', 'folha'].includes(queryAba) ? queryAba : 'geral';
  const setAba = (novaAba: 'geral' | 'folha') => {
    setSearchParams((prev) => {
      const copy = new URLSearchParams(prev);
      copy.set('aba', novaAba);
      return copy;
    });
  };

  const time = times.find((t) => t.id === timeUsuarioId);

  const dados = useMemo(() => {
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
    const resultadoMensal =
      fixasReceita.cotaTV + fixasReceita.produtos + fixasReceita.patrocinio + bilheteriaProj
      - fixasDespesa.salarios - fixasDespesa.treinador - fixasDespesa.estadio - fixasDespesa.base - fixasDespesa.ct;
    return { inst, divisao, fixasReceita, fixasDespesa, resultadoMensal, orc: orcamentos(time, ligas) };
  }, [time, ligas]);

  if (!time || !dados) {
    return <div className="card"><p className="muted">Inicie uma carreira para gerenciar as finanças do clube.</p></div>;
  }

  const fin = time.financasMes ?? financasVazias();
  const receitaMes = receitaTotalMes(fin);
  const despesaMes = despesaTotalMes(fin);

  const handleUpgrade = (tipo: 'centroTreinamento' | 'categoriasBase') => {
    const nivelDestino = dados.inst[tipo] + 1;
    const { custo, dias } = custoUpgrade(nivelDestino);
    const nome = tipo === 'centroTreinamento' ? 'Centro de Treinamento' : 'Categorias de Base';
    const ok = solicitarUpgrade(time.id, tipo, dataAtual);
    if (ok) {
      addMensagem('diretoria', `Obra iniciada: ${nome} nível ${nivelDestino}`,
        `A diretoria aprovou a expansão (${formatMoney(custo)}). Conclusão prevista em ${dias} dias.`);
    }
  };

  const handleDowngrade = (tipo: 'centroTreinamento' | 'categoriasBase') => {
    const nome = tipo === 'centroTreinamento' ? 'Centro de Treinamento' : 'Categorias de Base';
    const nivelAtual = dados.inst[tipo];
    const ok = solicitarDowngrade(time.id, tipo);
    if (ok) {
      addMensagem('diretoria', `${nome} rebaixado para nível ${nivelAtual - 1}`,
        `O custeio mensal foi reduzido. Nenhum custo adicional foi cobrado.`);
    }
  };

  const projBilheteria = bilheteriaEstimadaJogo(time, dados.divisao) * 2;

  const receitaLinhas: { rotulo: string; valor: number; proj: number | null }[] = [
    { rotulo: 'Bilheteria', valor: fin.bilheteria, proj: projBilheteria },
    { rotulo: 'Patrocinadores', valor: fin.patrocinio, proj: dados.fixasReceita.patrocinio },
    { rotulo: 'Cota de TV', valor: fin.cotaTV, proj: dados.fixasReceita.cotaTV },
    { rotulo: 'Produtos', valor: fin.produtos, proj: dados.fixasReceita.produtos },
    { rotulo: 'Premiação', valor: fin.premiacao, proj: null },
    { rotulo: 'Transferências (Entrada)', valor: fin.transferenciasEntrada, proj: null },
  ];
  const despesaLinhas: { rotulo: string; valor: number; proj: number | null }[] = [
    { rotulo: 'Salários', valor: fin.salarios, proj: dados.fixasDespesa.salarios },
    { rotulo: 'Salário do Treinador', valor: fin.salarioTreinador, proj: dados.fixasDespesa.treinador },
    { rotulo: 'Manutenção do Estádio', valor: fin.manutencaoEstadio, proj: dados.fixasDespesa.estadio },
    { rotulo: 'Categorias de Base', valor: fin.categoriasBase, proj: dados.fixasDespesa.base },
    { rotulo: 'Centro de Treinamento', valor: fin.centroTreinamento, proj: dados.fixasDespesa.ct },
    { rotulo: 'Transferências (Saída)', valor: fin.transferenciasSaida, proj: null },
  ];
  const projReceitaTotal = receitaLinhas.reduce((a, l) => a + (l.proj ?? 0), 0);
  const projDespesaTotal = despesaLinhas.reduce((a, l) => a + (l.proj ?? 0), 0);
  const anterior = time.financasMesAnterior;

  const folhaOrdenada = [...time.jogadores].sort((a, b) => b.salario - a.salario);

  // Composição (projeção) para gráficos
  const receitaSegs = receitaLinhas.filter((l) => (l.proj ?? 0) > 0).map((l, i) => ({ label: l.rotulo, value: Math.round(l.proj ?? 0), color: COR_RECEITA[i % COR_RECEITA.length] }));
  const despesaSegs = despesaLinhas.filter((l) => (l.proj ?? 0) > 0).map((l, i) => ({ label: l.rotulo, value: Math.round(l.proj ?? 0), color: COR_DESPESA[i % COR_DESPESA.length] }));
  const receitaBars = receitaSegs.map((s) => ({ label: s.label, value: Math.round(s.value / 1000), sub: 'k' }));
  const despesaBars = despesaSegs.map((s) => ({ label: s.label, value: Math.round(s.value / 1000), sub: 'k' }));

  const margem = projReceitaTotal > 0 ? Math.round((dados.resultadoMensal / projReceitaTotal) * 100) : 0;
  const resAnterior = anterior ? receitaTotalMes(anterior) - despesaTotalMes(anterior) : null;

  return (
    <div>
      {/* ===== HERO ===== */}
      <div className="hero">
        <div className="hero-row">
          <div className="hero-badge"><Escudo src={time.escudo} nome={time.nome} size="xl" cor1={time.corPrimaria} cor2={time.corSecundaria} /></div>
          <div style={{ minWidth: 180, flex: 1 }}>
            <h1 className="hero-title">Finanças · {time.nome}</h1>
            <p className="hero-sub muted">Divisão {dados.divisao} · saúde financeira do clube</p>
            <div className="hero-chips">
              <span className="hero-chip">🏟️ {time.capacidade.toLocaleString('pt-BR')} lugares</span>
              <span className="hero-chip">🎽 Folha {formatMoney(dados.fixasDespesa.salarios)}/mês</span>
              <span className="hero-chip">{time.patrocinio ? `🤝 ${time.patrocinio.nome}` : '🤝 Sem patrocinador'}</span>
            </div>
          </div>
          <div className="hero-metrics">
            <div className="hero-metric"><div className="hm-val" style={{ color: time.saldo >= 0 ? '#86efac' : '#fca5a5' }}>{formatMoney(time.saldo)}</div><div className="hm-label">Caixa</div></div>
            <div className="hero-metric"><div className="hm-val" style={{ color: dados.resultadoMensal >= 0 ? '#86efac' : '#fca5a5' }}>{dados.resultadoMensal >= 0 ? '+' : ''}{formatMoney(dados.resultadoMensal)}</div><div className="hm-label">Result./mês</div></div>
          </div>
        </div>
      </div>

      <div className="flex between wrap" style={{ marginBottom: '1rem' }}>
        <div className="subtabs" style={{ marginBottom: 0 }}>
          <button className={aba === 'geral' ? 'active' : ''} onClick={() => setAba('geral')}>📊 Visão Geral</button>
          <button className={aba === 'folha' ? 'active' : ''} onClick={() => setAba('folha')}>🎽 Folha Salarial</button>
        </div>
      </div>

      {/* KPIs */}
      <div className="kpi-row">
        <StatTile icon="🏦" label="Saldo em caixa" accent={time.saldo >= 0 ? 'var(--success)' : 'var(--danger)'} value={formatMoney(time.saldo)} sub="Disponível agora" />
        <StatTile icon="🔁" label="Orç. Transferências" accent="var(--primary)" value={formatMoney(dados.orc.transferencias)} sub="Para contratações" />
        <StatTile icon="💵" label="Orç. Salarial" accent="var(--info)" value={<>{formatMoney(dados.orc.salarialMensal)}<span style={{ fontSize: '0.7rem', color: 'var(--muted)' }}>/mês</span></>} sub={`Folha atual: ${formatMoney(dados.fixasDespesa.salarios)}`} />
        <StatTile icon="📈" label="Resultado mensal" accent={dados.resultadoMensal >= 0 ? 'var(--success)' : 'var(--danger)'}
          value={<>{dados.resultadoMensal >= 0 ? '+' : ''}{formatMoney(dados.resultadoMensal)}</>}
          sub={`Margem ${margem}%`}
          trend={resAnterior != null ? <TrendPill value={dados.resultadoMensal - resAnterior} /> : undefined}
        />
      </div>

      {aba === 'geral' && (
        <>
          {/* Fluxo projetado com gráficos */}
          <div className="grid-2">
            <div className="panel-card" style={{ margin: 0 }}>
              <div className="panel-head"><span className="ph-title"><span className="ph-ico">📥</span>Receitas (projeção/mês)</span><strong style={{ color: 'var(--success-dark)' }}>{formatMoney(projReceitaTotal)}</strong></div>
              <div className="panel-body">
                <StackedBar segments={receitaSegs} height={14} showLegend />
                <div style={{ marginTop: '0.9rem' }}><MiniBars data={receitaBars} color="var(--success)" /></div>
              </div>
            </div>
            <div className="panel-card" style={{ margin: 0 }}>
              <div className="panel-head"><span className="ph-title"><span className="ph-ico">📤</span>Despesas (projeção/mês)</span><strong style={{ color: 'var(--danger)' }}>{formatMoney(projDespesaTotal)}</strong></div>
              <div className="panel-body">
                <StackedBar segments={despesaSegs} height={14} showLegend />
                <div style={{ marginTop: '0.9rem' }}><MiniBars data={despesaBars} color="var(--danger)" /></div>
              </div>
            </div>
          </div>

          {/* Balanço visual + mês anterior */}
          <div className="grid-2">
            <div className="panel-card" style={{ margin: 0 }}>
              <div className="panel-head"><span className="ph-title"><span className="ph-ico">⚖️</span>Balanço Projetado</span></div>
              <div className="panel-body">
                <BarChart
                  data={[
                    { label: 'Receita', value: projReceitaTotal, color: 'var(--success)' },
                    { label: 'Despesa', value: projDespesaTotal, color: 'var(--danger)' },
                    { label: 'Resultado', value: Math.max(0, dados.resultadoMensal), color: 'var(--primary)' },
                  ]}
                  height={140}
                  formatValue={(v) => formatMoney(v)}
                />
              </div>
            </div>
            <div className="panel-card" style={{ margin: 0 }}>
              <div className="panel-head"><span className="ph-title"><span className="ph-ico">🗓️</span>Mês Corrente vs Anterior</span></div>
              <div className="panel-body">
                {anterior ? (
                  <>
                    <BarChart
                      data={[
                        { label: 'Rec. ant.', value: receitaTotalMes(anterior), color: '#86efac' },
                        { label: 'Rec. atual', value: receitaMes, color: 'var(--success)' },
                        { label: 'Desp. ant.', value: despesaTotalMes(anterior), color: '#fca5a5' },
                        { label: 'Desp. atual', value: despesaMes, color: 'var(--danger)' },
                      ]}
                      height={140}
                      formatValue={(v) => formatMoney(v)}
                    />
                    <div style={{ marginTop: '0.5rem', textAlign: 'center', fontWeight: 800, color: (resAnterior ?? 0) >= 0 ? 'var(--success-dark)' : 'var(--danger)' }}>
                      Fechamento anterior: {formatMoney(resAnterior ?? 0)}
                    </div>
                  </>
                ) : (
                  <p className="muted" style={{ margin: 0 }}>O primeiro fechamento mensal ainda não ocorreu. Avance o tempo para acumular o mês corrente ({formatMoney(receitaMes)} rec. · {formatMoney(despesaMes)} desp.).</p>
                )}
              </div>
            </div>
          </div>

          {/* Detalhamento (tabelas) */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))', gap: '0.75rem' }}>
            <div className="card" style={{ marginBottom: 0 }}>
              <h2>Detalhe de Receita</h2>
              <div style={{ overflowX: 'auto' }}>
              <table className="fin-table">
                <thead><tr><th></th><th style={{ textAlign: 'right' }}>Mês corrente</th><th style={{ textAlign: 'right' }}>Projeção/mês</th></tr></thead>
                <tbody>
                  {receitaLinhas.map((l) => (
                    <tr key={l.rotulo}><td className="muted">{l.rotulo}</td><td style={{ textAlign: 'right' }}>{formatMoney(l.valor)}</td><td style={{ textAlign: 'right' }} className="muted">{l.proj != null ? `≈ ${formatMoney(l.proj)}` : '—'}</td></tr>
                  ))}
                  <tr className="fin-total"><td>Receita Total</td><td className="text-success" style={{ textAlign: 'right' }}>{formatMoney(receitaMes)}</td><td style={{ textAlign: 'right' }} className="muted">≈ {formatMoney(projReceitaTotal)}</td></tr>
                </tbody>
              </table>
              </div>
            </div>
            <div className="card" style={{ marginBottom: 0 }}>
              <h2>Detalhe de Despesas</h2>
              <div style={{ overflowX: 'auto' }}>
              <table className="fin-table">
                <thead><tr><th></th><th style={{ textAlign: 'right' }}>Mês corrente</th><th style={{ textAlign: 'right' }}>Projeção/mês</th></tr></thead>
                <tbody>
                  {despesaLinhas.map((l) => (
                    <tr key={l.rotulo}><td className="muted">{l.rotulo}</td><td style={{ textAlign: 'right' }}>{formatMoney(l.valor)}</td><td style={{ textAlign: 'right' }} className="muted">{l.proj != null ? `≈ ${formatMoney(l.proj)}` : '—'}</td></tr>
                  ))}
                  <tr className="fin-total"><td>Despesas Totais</td><td className="text-danger" style={{ textAlign: 'right' }}>{formatMoney(despesaMes)}</td><td style={{ textAlign: 'right' }} className="muted">≈ {formatMoney(projDespesaTotal)}</td></tr>
                </tbody>
              </table>
              </div>
            </div>
          </div>

          <p className="muted" style={{ fontSize: '0.74rem', margin: '0.6rem 0 1rem' }}>
            💡 Salários, TV, patrocínio e custeios são <b>lançados na virada de cada mês</b> (a coluna "Mês corrente" acumula até lá). Bilheteria entra a cada jogo em casa.
          </p>

          {/* Instalações */}
          <div className="section-title">Instalações & Estrutura</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
            {(['centroTreinamento', 'categoriasBase'] as const).map((tipo) => {
              const nivel = dados.inst[tipo];
              const nome = tipo === 'centroTreinamento' ? 'Centro de Treinamento' : 'Categorias de Base';
              const beneficio = tipo === 'centroTreinamento'
                ? 'Acelera o desenvolvimento dos jovens profissionais.'
                : 'Revela jovens melhores e desenvolve a base mais rápido.';
              const obra = (time.obras ?? []).find((o) => o.tipo === tipo);
              const prox = custoUpgrade(nivel + 1);
              const custeio = tipo === 'centroTreinamento' ? custoCentroTreinamento(nivel) : custoCategoriasBase(nivel);
              return (
                <div className="instalacao-card" key={tipo}>
                  <div className="flex" style={{ gap: '0.85rem', alignItems: 'center' }}>
                    <ProgressRing value={nivel} max={5} size={64} stroke={7} color={tipo === 'centroTreinamento' ? 'var(--primary)' : 'var(--success)'}>
                      <strong style={{ fontSize: '1rem' }}>{nivel}<span className="muted" style={{ fontSize: '0.6rem' }}>/5</span></strong>
                    </ProgressRing>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="ic-titulo" style={{ marginBottom: 3 }}><span>{tipo === 'centroTreinamento' ? '🏋️' : '🌱'} {nome}</span></div>
                      <div className="muted" style={{ fontSize: '0.72rem', lineHeight: 1.3 }}>{beneficio}</div>
                    </div>
                  </div>
                  <div className="ic-sub" style={{ marginTop: '0.6rem' }}>
                    Custeio: {formatMoney(custeio)}/mês
                    {obra ? (
                      <><br /><b className="text-warning">🏗️ Obra p/ nível {obra.nivelDestino} — conclui em {formatData(obra.concluiEm)}</b></>
                    ) : nivel < 5 ? (
                      <><br />Atualizar p/ nível {nivel + 1}: {formatMoney(prox.custo)} · {prox.dias} dias</>
                    ) : (<><br /><b className="text-success">Nível máximo alcançado.</b></>)}
                  </div>
                  {!obra && (
                    <div className="flex" style={{ gap: '0.35rem', marginTop: '0.5rem' }}>
                      {nivel > 1 && (
                        <button className="ghost" style={{ flex: 1 }} onClick={() => handleDowngrade(tipo)}>
                          ⬇ Diminuir Nível
                        </button>
                      )}
                      {nivel < 5 && (
                        <button className="secondary" style={{ flex: 1 }} disabled={time.saldo < prox.custo} onClick={() => handleUpgrade(tipo)}>
                          {time.saldo < prox.custo ? 'Saldo insuficiente' : '⬆ Solicitar Atualização'}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            {/* Estádio */}
            <div className="instalacao-card">
              <div className="ic-titulo" style={{ flexWrap: 'wrap', gap: '0.35rem' }}><span>🏟️ {time.estadio}</span><span className="ic-nivel">{time.capacidade.toLocaleString('pt-BR')} lugares</span></div>
              {(() => {
                const obraEstadio = (time.obras ?? []).find((o) => o.tipo === 'estadio');
                const pctCap = Math.round((time.capacidade / CAPACIDADE_MAX_ESTADIO) * 100);
                return (
                  <>
                    <div className="stat-bar" style={{ margin: '0.5rem 0' }}>
                      <div className="stat-bar-head"><span>Capacidade</span><b>{pctCap}% do máximo</b></div>
                      <div className="stat-bar-track"><div className="stat-bar-fill" style={{ width: `${pctCap}%`, background: 'var(--accent)' }} /></div>
                    </div>
                    <div className="ic-sub">
                      Manutenção: {formatMoney(dados.fixasDespesa.estadio)}/mês · Bilheteria estim.: {formatMoney(projBilheteria)}/mês.
                      {obraEstadio && (<><br /><b className="text-warning">🏗️ Ampliação p/ {obraEstadio.nivelDestino.toLocaleString('pt-BR')} lugares — conclui em {formatData(obraEstadio.concluiEm)}</b></>)}
                    </div>
                    {!obraEstadio && time.capacidade < CAPACIDADE_MAX_ESTADIO && (
                      <div className="flex col" style={{ gap: '0.35rem', marginTop: '0.5rem' }}>
                        {EXPANSOES_ESTADIO.map((op) => {
                          const capNova = Math.min(CAPACIDADE_MAX_ESTADIO, time.capacidade + op.assentos);
                          if (capNova <= time.capacidade) return null;
                          return (
                            <button key={op.assentos} className="secondary" disabled={time.saldo < op.custo}
                              onClick={() => {
                                const ok = expandirEstadio(time.id, op.assentos, op.custo, op.dias, dataAtual);
                                if (ok) addMensagem('diretoria', `Obra iniciada: +${op.assentos.toLocaleString('pt-BR')} lugares no estádio`, `Ampliação para ${capNova.toLocaleString('pt-BR')} lugares (${formatMoney(op.custo)}). Conclusão prevista em ${op.dias} dias.`);
                              }}>
                              +{op.assentos.toLocaleString('pt-BR')} lugares · {formatMoney(op.custo)} · {op.dias} dias
                            </button>
                          );
                        })}
                      </div>
                    )}
                    {time.capacidade >= CAPACIDADE_MAX_ESTADIO && (<div className="ic-sub"><b className="text-success">Capacidade máxima alcançada.</b></div>)}
                  </>
                );
              })()}
            </div>
          </div>

          {/* Patrocinador */}
          <div className="section-title">Patrocinador Master</div>
          <div className="card">
            {time.patrocinio ? (
              <div className="flex between wrap" style={{ alignItems: 'center' }}>
                <div className="flex" style={{ gap: '0.75rem', alignItems: 'center' }}>
                  <span style={{ fontSize: '2rem' }}>🤝</span>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '1rem' }}>{time.patrocinio.nome}</div>
                    <div className="muted" style={{ fontSize: '0.76rem' }}>Contrato até o fim da temporada {time.patrocinio.expiraEm}</div>
                  </div>
                </div>
                <div style={{ fontWeight: 900, fontSize: '1.2rem', color: 'var(--success-dark)' }}>{formatMoney(time.patrocinio.valorMensal)}<span className="muted" style={{ fontSize: '0.7rem', fontWeight: 600 }}>/mês</span></div>
              </div>
            ) : (
              <div className="flex between wrap">
                <div><div style={{ fontWeight: 700 }}>Sem patrocinador</div><div className="text-warning" style={{ fontSize: '0.76rem' }}>Um novo contrato master será negociado no início da próxima temporada.</div></div>
                <div style={{ fontWeight: 800 }}>$0/mês</div>
              </div>
            )}
          </div>
        </>
      )}

      {aba === 'folha' && (() => {
        const topSal = folhaOrdenada.slice(0, 10).map((j) => ({ label: j.nome.split(' ')[0], value: Math.round(j.salario / 1000), sub: 'k' }));
        const folhaTotal = Math.max(1, folhaSalarial(time));
        return (
          <>
            <div className="panel-card">
              <div className="panel-head"><span className="ph-title"><span className="ph-ico">🎽</span>Folha Salarial — {formatMoney(dados.fixasDespesa.salarios)}/mês</span><span className="ph-sub">Top 10 salários (mil US$)</span></div>
              <div className="panel-body"><MiniBars data={topSal} color="var(--accent)" /></div>
            </div>
            <div className="card">
              <div style={{ overflowX: 'auto' }}>
                <table className="data-table">
                  <thead>
                    <tr><th>Jogador</th><th>Pos</th><th style={{ textAlign: 'center' }}>Overall</th><th>Idade</th><th>Contrato até</th><th style={{ textAlign: 'right' }}>Valor</th><th style={{ textAlign: 'right' }}>Salário/mês</th><th style={{ textAlign: 'right' }}>% da folha</th></tr>
                  </thead>
                  <tbody>
                    {folhaOrdenada.map((j) => {
                      const pct = (j.salario / folhaTotal) * 100;
                      return (
                        <tr key={j.id}>
                          <td style={{ fontWeight: 600 }}>{j.nome}</td>
                          <td><span className={`tag pos-${j.posicao}`}>{j.posicao}</span></td>
                          <td style={{ textAlign: 'center' }}><OverallBadge value={j.habilidade} size="sm" /></td>
                          <td>{j.idade}</td>
                          <td>{j.contratoAte}</td>
                          <td style={{ textAlign: 'right' }}>{formatMoney(j.valor)}</td>
                          <td style={{ textAlign: 'right', fontWeight: 700 }}>{formatMoney(j.salario)}</td>
                          <td style={{ textAlign: 'right' }}>
                            <div className="flex" style={{ gap: '0.4rem', alignItems: 'center', justifyContent: 'flex-end' }}>
                              <div className="stat-bar-track" style={{ width: 50 }}><div className="stat-bar-fill" style={{ width: `${Math.min(100, pct)}%`, background: 'var(--accent)' }} /></div>
                              <span className="muted" style={{ minWidth: 34 }}>{pct.toFixed(1)}%</span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {(time.base ?? []).length > 0 && (
                      <tr><td colSpan={6} className="muted">🌱 Jovens da base ({(time.base ?? []).length})</td><td style={{ textAlign: 'right', fontWeight: 700 }}>{formatMoney(folhaBase(time))}</td><td /></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        );
      })()}
    </div>
  );
}
