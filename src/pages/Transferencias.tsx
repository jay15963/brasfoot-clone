import { useTimeAtivo } from '../lib/timeAtivo';
import { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useShallow } from 'zustand/react/shallow';
import { useDatabaseStore } from '../store/database';
import { useGameStore } from '../store/game';
import { Modal } from '../components/Modal';
import { Paginacao } from '../components/Paginacao';
import { OverallBadge, StatTile } from '../components/viz';
import { Escudo } from '../components/Escudo';
import { formatMoney, formatMoneyFull } from '../lib/format';
import { salarioJusto } from '../engine/estrelato';
import { EstrelatoBadge, BilingueBadge } from '../components/StatusJogador';
import type { Jogador } from '../types/domain';

type Tab = 'comprar' | 'vender' | 'propostas' | 'movimentacoes' | 'agentes';

export function Transferencias() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryTab = searchParams.get('aba') as Tab;
  const tab = queryTab && ['comprar', 'vender', 'propostas', 'movimentacoes', 'agentes'].includes(queryTab) ? queryTab : 'comprar';
  const setTab = (novaTab: Tab) => {
    setSearchParams((prev) => {
      const copy = new URLSearchParams(prev);
      copy.set('aba', novaTab);
      return copy;
    });
  };

  const { times, paises, setJogadorAVenda, executarTransferencia, promoverJovem, agentesLivres, contratarAgenteLivre } = useDatabaseStore(useShallow((s) => ({ times: s.times, paises: s.paises, setJogadorAVenda: s.setJogadorAVenda, executarTransferencia: s.executarTransferencia, promoverJovem: s.promoverJovem, agentesLivres: s.agentesLivres, contratarAgenteLivre: s.contratarAgenteLivre })));
  const { timeUsuarioId, propostasRecebidas, removerProposta, addNoticia, registrarTransferencia, transferencias, temporadaAtual } = useGameStore(useShallow((s) => ({ timeUsuarioId: s.timeUsuarioId, propostasRecebidas: s.propostasRecebidas, removerProposta: s.removerProposta, addNoticia: s.addNoticia, registrarTransferencia: s.registrarTransferencia, transferencias: s.transferencias, temporadaAtual: s.temporadaAtual })));

  const { time: timeUsuario, ehSelecao } = useTimeAtivo();
  // 🏳️ Seleção NÃO contrata: o mercado fica visível (scouting/observação), mas as ações travam —
  // o elenco de uma seleção vem da convocação, não do mercado.
  const bloqueioSelecao = ehSelecao ? 'Seleções não fazem contratações — o elenco vem da convocação.' : null;
  const timesById = useMemo(() => new Map(times.map((t) => [t.id, t])), [times]);
  const paisesPorId = useMemo(() => new Map(paises.map((p) => [p.id, p])), [paises]);

  // Estados de Filtros para Compra
  const [filtroPosicao, setFiltroPosicao] = useState<'TODOS' | 'GOL' | 'ZAG' | 'LAT' | 'MEI' | 'ATA'>('TODOS');
  const [filtroIdade, setFiltroIdade] = useState<'TODOS' | 'JOVEM' | 'EXPERIENTE' | 'VETERANO'>('TODOS');
  const [minSkill, setMinSkill] = useState<number>(35);
  const [maxSkill, setMaxSkill] = useState<number>(150);
  const [apenasAVenda, setApenasAVenda] = useState<boolean>(true);
  const [buscaNome, setBuscaNome] = useState<string>('');
  const [filtroTemporadaMov, setFiltroTemporadaMov] = useState<number | 'todas'>(temporadaAtual);
  const [buscaMov, setBuscaMov] = useState('');

  // Estados de Filtros para Agentes Livres
  const [filtroALPosicao, setFiltroALPosicao] = useState<'TODOS' | 'GOL' | 'ZAG' | 'LAT' | 'MEI' | 'ATA'>('TODOS');
  const [filtroALIdade, setFiltroALIdade] = useState<'TODOS' | 'JOVEM' | 'EXPERIENTE' | 'VETERANO'>('TODOS');
  const [filtroALNacionalidade, setFiltroALNacionalidade] = useState<string>('TODOS');
  const [minALSkill, setMinALSkill] = useState<number>(35);
  const [maxALSkill, setMaxALSkill] = useState<number>(150);
  const [buscaALNome, setBuscaALNome] = useState<string>('');

  // Estados de Negociação (Compra)
  const [jogadorNegociando, setJogadorNegociando] = useState<(Jogador & { timeId: string; timeNome: string }) | null>(null);
  const [ofertaValor, setOfertaValor] = useState<number>(0);
  const [ofertaSalario, setOfertaSalario] = useState<number>(0);
  const [ofertaContrato, setOfertaContrato] = useState<number>(3);
  const [negocioFeedback, setNegocioFeedback] = useState<{ tipo: 'sucesso' | 'erro'; texto: string } | null>(null);

  // Planificar todos os jogadores de outros times
  const outrosJogadores = useMemo(() => {
    const lista: (Jogador & { timeId: string; timeNome: string })[] = [];
    times.forEach((t) => {
      if (t.id === timeUsuarioId) return;
      t.jogadores.forEach((j) => {
        lista.push({
          ...j,
          timeId: t.id,
          timeNome: t.nome,
          nacionalidadeId: (j.nacionalidadeId ?? t.paisId) || undefined,
        });
      });
    });
    return lista;
  }, [times, timeUsuarioId]);

  // Filtrar outros jogadores
  const outrosJogadoresFiltrados = useMemo(() => {
    return outrosJogadores
      .filter((j) => {
        // Posição
        if (filtroPosicao !== 'TODOS') {
          if (filtroPosicao === 'ZAG' || filtroPosicao === 'LAT') {
            if (j.posicao !== 'ZAG' && j.posicao !== 'LAT') return false;
          } else if (j.posicao !== filtroPosicao) return false;
        }

        // Idade
        if (filtroIdade === 'JOVEM' && j.idade >= 23) return false;
        if (filtroIdade === 'EXPERIENTE' && (j.idade < 23 || j.idade > 29)) return false;
        if (filtroIdade === 'VETERANO' && j.idade < 30) return false;

        // Habilidade
        if (j.habilidade < minSkill || j.habilidade > maxSkill) return false;

        // Lista de Transferência
        if (apenasAVenda && !j.aVenda) return false;

        // Nome ou Time
        if (buscaNome.trim() !== '') {
          const query = buscaNome.toLowerCase();
          const matchesNome = j.nome.toLowerCase().includes(query);
          const matchesTime = j.timeNome.toLowerCase().includes(query);
          if (!matchesNome && !matchesTime) return false;
        }

        return true;
      })
      .sort((a, b) => b.habilidade - a.habilidade);
  }, [outrosJogadores, filtroPosicao, filtroIdade, minSkill, maxSkill, apenasAVenda, buscaNome]);

  // Paginação 100/100 da lista de compra (evita renderizar milhares de jogadores de uma vez).
  const [pageComprar, setPageComprar] = useState(0);
  useEffect(() => setPageComprar(0), [filtroPosicao, filtroIdade, minSkill, maxSkill, apenasAVenda, buscaNome]);
  const jogadoresPagina = outrosJogadoresFiltrados.slice(pageComprar * 100, pageComprar * 100 + 100);

  // Filtrar agentes livres
  const agentesLivresFiltrados = useMemo(() => {
    return agentesLivres
      .filter((j) => {
        if (filtroALPosicao !== 'TODOS') {
          if (filtroALPosicao === 'ZAG' || filtroALPosicao === 'LAT') {
            if (j.posicao !== 'ZAG' && j.posicao !== 'LAT') return false;
          } else if (j.posicao !== filtroALPosicao) return false;
        }
        if (filtroALIdade === 'JOVEM' && j.idade >= 23) return false;
        if (filtroALIdade === 'EXPERIENTE' && (j.idade < 23 || j.idade > 29)) return false;
        if (filtroALIdade === 'VETERANO' && j.idade < 30) return false;
        if (j.habilidade < minALSkill || j.habilidade > maxALSkill) return false;
        if (filtroALNacionalidade !== 'TODOS' && j.nacionalidadeId !== filtroALNacionalidade) return false;
        if (buscaALNome.trim() !== '') {
          const query = buscaALNome.toLowerCase();
          const nac = j.nacionalidadeId ? paisesPorId.get(j.nacionalidadeId) : null;
          const matchesNome = j.nome.toLowerCase().includes(query);
          const matchesNac = nac ? nac.nome.toLowerCase().includes(query) : false;
          if (!matchesNome && !matchesNac) return false;
        }
        return true;
      })
      .sort((a, b) => b.habilidade - a.habilidade);
  }, [agentesLivres, filtroALPosicao, filtroALIdade, filtroALNacionalidade, minALSkill, maxALSkill, buscaALNome, paisesPorId]);

  const [pageAL, setPageAL] = useState(0);
  useEffect(() => setPageAL(0), [filtroALPosicao, filtroALIdade, filtroALNacionalidade, minALSkill, maxALSkill, buscaALNome]);
  const agentesLivresPagina = agentesLivresFiltrados.slice(pageAL * 50, pageAL * 50 + 50);

  // Lógica para Abrir Modal de Compra
  function abrirNegociacao(j: Jogador & { timeId: string; timeNome: string }) {
    setJogadorNegociando(j);
    setOfertaValor(j.valor);
    setOfertaSalario(Math.round(j.salario * 1.2 / 500) * 500); // 20% acima e arredondado
    setOfertaContrato(3);
    setNegocioFeedback(null);
  }

  // Avaliação da Proposta (Compra)
  function handleEnviarProposta() {
    if (!jogadorNegociando) return;

    if (ofertaValor > activeTeam.saldo) {
      setNegocioFeedback({ tipo: 'erro', texto: '❌ Proposta Recusada: Seu time não tem saldo suficiente para esta transferência.' });
      return;
    }

    // 1. Decisão do Clube Vendedor
    const valorMinimoClube = jogadorNegociando.aVenda
      ? jogadorNegociando.valor * 0.95 // Aceitam até 5% de desconto se listado
      : jogadorNegociando.valor * 1.45; // Exigem prêmio de 45% se não listado

    if (ofertaValor < valorMinimoClube) {
      const contraProposta = Math.round(valorMinimoClube / 10000) * 10000;
      setNegocioFeedback({
        tipo: 'erro',
        texto: `❌ Proposta Recusada pelo ${jogadorNegociando.timeNome}. Eles exigem pelo menos ${formatMoneyFull(contraProposta)} pelo passe do jogador.`,
      });
      return;
    }

    // 2. Decisão do Jogador (Salário)
    const salarioMinimoJogador = jogadorNegociando.salario * 1.15; // Exige pelo menos 15% de aumento
    if (ofertaSalario < salarioMinimoJogador) {
      setNegocioFeedback({
        tipo: 'erro',
        texto: `❌ Proposta Recusada por ${jogadorNegociando.nome}. Ele exige um salário mensal de no mínimo ${formatMoneyFull(Math.round(salarioMinimoJogador / 100) * 100)} para assinar.`,
      });
      return;
    }

    // Proposta Aceita por Ambos!
    executarTransferencia(
      jogadorNegociando.id,
      jogadorNegociando.timeId,
      activeTeam.id,
      ofertaValor,
      ofertaSalario,
      ofertaContrato,
    );

    addNoticia(`🚨 CONTRATAÇÃO: ${jogadorNegociando.nome} foi contratado pelo ${activeTeam.nome} vindo do ${jogadorNegociando.timeNome} por ${formatMoneyFull(ofertaValor)}.`);
    registrarTransferencia({
      jogadorId: jogadorNegociando.id,
      jogadorNome: jogadorNegociando.nome,
      posicao: jogadorNegociando.posicao,
      deTimeId: jogadorNegociando.timeId,
      deTimeNome: jogadorNegociando.timeNome,
      paraTimeId: activeTeam.id,
      paraTimeNome: activeTeam.nome,
      valor: ofertaValor,
    });

    setNegocioFeedback({
      tipo: 'sucesso',
      texto: `🎉 Contratação Concluída! ${jogadorNegociando.nome} assinou contrato de ${ofertaContrato} anos com o ${activeTeam.nome}.`,
    });
  }

  // Aceitar Proposta de Venda (Recebida da IA) — vale para jogadores do elenco E promessas da base.
  function handleAceitarVenda(propId: string, jogadorId: string, compradorId: string, valor: number) {
    const daBase = !activeTeam.jogadores.some((j) => j.id === jogadorId) &&
      (activeTeam.base ?? []).some((j) => j.id === jogadorId);
    const jogador = activeTeam.jogadores.find((j) => j.id === jogadorId) ??
      (activeTeam.base ?? []).find((j) => j.id === jogadorId);
    const comprador = times.find((t) => t.id === compradorId);
    if (!jogador || !comprador) return;

    if (comprador.saldo < valor) {
      alert('Esta proposta não pôde ser completada pois o clube comprador ficou sem fundos.');
      removerProposta(propId);
      return;
    }

    // Promessa da base: sobe ao profissional e é transferida em seguida.
    if (daBase) promoverJovem(activeTeam.id, jogadorId, temporadaAtual);
    executarTransferencia(jogadorId, activeTeam.id, compradorId, valor, Math.round(jogador.salario * 1.1), 3);
    registrarTransferencia({
      jogadorId: jogador.id,
      jogadorNome: jogador.nome,
      posicao: jogador.posicao,
      deTimeId: activeTeam.id,
      deTimeNome: activeTeam.nome,
      paraTimeId: comprador.id,
      paraTimeNome: comprador.nome,
      valor,
    });
    removerProposta(propId);
    addNoticia(`🚨 VENDA: ${jogador.nome} foi vendido ao ${comprador.nome} por ${formatMoneyFull(valor)}.`);
    alert(`Jogador ${jogador.nome} vendido com sucesso!`);
  }

  // Recusar Proposta de Venda
  function handleRecusarVenda(propId: string, jogadorNome: string) {
    removerProposta(propId);
    addNoticia(`Você recusou uma proposta por ${jogadorNome}.`);
  }

  // Filtrar propostas válidas (jogadores do elenco OU promessas da base; comprador precisa existir)
  const propostasValidas = useMemo(() => {
    const elenco = timeUsuario?.jogadores ?? [];
    const base = timeUsuario?.base ?? [];
    return propostasRecebidas.map((prop) => {
      const doElenco = elenco.find((j) => j.id === prop.jogadorId);
      const daBase = base.find((j) => j.id === prop.jogadorId);
      const comprador = times.find((t) => t.id === prop.timeCompradorId);
      return { prop, jogador: doElenco ?? daBase, daBase: !doElenco && !!daBase, comprador };
    }).filter((item) => item.jogador && item.comprador);
  }, [propostasRecebidas, timeUsuario, times]);

  // Early return DEPOIS de todos os hooks (Rules of Hooks — store rehidrata async).
  if (!timeUsuario) return <div className="card">Nenhum time selecionado para a carreira.</div>;
  const activeTeam = timeUsuario;

  return (
    <div>
      <style>{`
        .mercado-grid {
          display: grid;
          grid-template-columns: 1fr;
          gap: 0.85rem;
        }
        .filter-section {
          background: var(--surface);
          border: 1px solid var(--border);
          border-radius: var(--radius);
          padding: 1rem;
          margin-bottom: 1rem;
        }
        .proposta-modal-detalhes {
          background: var(--bg);
          padding: 1rem;
          border-radius: var(--radius);
          border: 1px solid var(--border);
          margin-bottom: 1rem;
        }
        .info-valor {
          font-size: 1.15rem;
          font-weight: bold;
          color: var(--accent);
        }
        .slider-group {
          margin-bottom: 1rem;
        }
        .slider-group label {
          display: flex;
          justify-content: space-between;
          margin-bottom: 0.2rem;
        }
        .slider-group input[type="range"] {
          width: 100%;
          height: 6px;
          border-radius: 3px;
          outline: none;
          accent-color: var(--primary);
        }
        .feedback-box {
          padding: 0.7rem;
          border-radius: var(--radius-sm);
          font-size: 0.84rem;
          margin-top: 1rem;
          line-height: 1.4;
        }
        .feedback-box.sucesso {
          background: rgba(37, 99, 235, 0.08);
          border: 1px solid var(--primary);
          color: var(--text);
        }
        .feedback-box.erro {
          background: rgba(231, 76, 60, 0.08);
          border: 1px solid var(--danger);
          color: var(--text);
        }
        .tab-badge {
          background: var(--primary-dark);
          color: white;
          padding: 0.08rem 0.35rem;
          border-radius: 8px;
          font-size: 0.72rem;
          margin-left: 0.35rem;
        }
        .tag-venda {
          background: var(--primary);
          color: #fff;
          font-weight: bold;
          font-size: 0.68rem;
          padding: 0.08rem 0.35rem;
          border-radius: 3px;
        }
      `}</style>

      {/* ===== HERO ===== */}
      <div className="hero" style={{ ['--team-1' as string]: activeTeam.corPrimaria, ['--team-2' as string]: activeTeam.corSecundaria }}>
        <div className="hero-row">
          <div className="hero-badge"><span style={{ fontSize: '2.4rem' }}>🔁</span></div>
          <div style={{ minWidth: 180, flex: 1 }}>
            <h1 className="hero-title">Mercado de Transferências</h1>
            <p className="hero-sub muted">Compre reforços para o {activeTeam.nome} ou negocie seus ativos</p>
            <div className="hero-chips">
              <span className="hero-chip">🏷️ {activeTeam.jogadores.filter((j) => j.aVenda).length} à venda</span>
              <span className="hero-chip">✉️ {propostasValidas.length} proposta{propostasValidas.length !== 1 ? 's' : ''}</span>
              <span className="hero-chip">🔄 {transferencias.length} movimentações</span>
            </div>
          </div>
          <div className="hero-metrics">
            <div className="hero-metric"><div className="hm-val" style={{ color: '#86efac' }}>{formatMoney(activeTeam.saldo)}</div><div className="hm-label">Caixa</div></div>
          </div>
        </div>
      </div>

      <div className="kpi-row">
        <StatTile icon="🏦" label="Saldo disponível" accent="var(--success)" value={formatMoney(activeTeam.saldo)} sub="Para contratações" onClick={() => setTab('comprar')} />
        <StatTile icon="🏷️" label="Listados para venda" accent="var(--primary)" value={activeTeam.jogadores.filter((j) => j.aVenda).length} sub="No seu elenco" onClick={() => setTab('vender')} />
        <StatTile icon="✉️" label="Propostas recebidas" accent="var(--accent)" value={propostasValidas.length} sub="Aguardando resposta" onClick={() => setTab('propostas')} />
        <StatTile icon="🔄" label="Movimentações" accent="var(--info)" value={transferencias.length} sub="Registradas na carreira" onClick={() => setTab('movimentacoes')} />
      </div>

      {/* Tabs */}
      <div className="tabs">
        <button className={tab === 'comprar' ? 'active' : ''} onClick={() => setTab('comprar')}>
          🔍 Comprar Jogadores
        </button>
        <button className={tab === 'agentes' ? 'active' : ''} onClick={() => setTab('agentes')}>
          🖊️ Agentes Livres
          {agentesLivres.length > 0 && (
            <span className="tab-badge" style={{ background: '#d97706' }}>{agentesLivres.length}</span>
          )}
        </button>
        <button className={tab === 'vender' ? 'active' : ''} onClick={() => setTab('vender')}>
          💰 Vender Jogadores
          <span className="tab-badge" style={{ background: 'var(--border)' }}>
            {activeTeam.jogadores.filter((j) => j.aVenda).length}
          </span>
        </button>
        <button className={tab === 'propostas' ? 'active' : ''} onClick={() => setTab('propostas')}>
          ✉️ Propostas Recebidas
          {propostasValidas.length > 0 && (
            <span className="tab-badge">{propostasValidas.length}</span>
          )}
        </button>
        <button className={tab === 'movimentacoes' ? 'active' : ''} onClick={() => setTab('movimentacoes')}>
          🔄 Movimentações
          {transferencias.length > 0 && (
            <span className="tab-badge" style={{ background: 'var(--border)' }}>{transferencias.length}</span>
          )}
        </button>
      </div>

      {/* Tab: Free Agents */}
      {tab === 'agentes' && (
        <div>
          <div className="filter-section">
            <div className="form-grid" style={{ marginBottom: '0.85rem' }}>
              <div>
                <label>Posição</label>
                <select value={filtroALPosicao} onChange={(e) => setFiltroALPosicao(e.target.value as any)}>
                  <option value="TODOS">TODOS</option>
                  <option value="GOL">Goleiros (GOL)</option>
                  <option value="ZAG">Defesas (ZAG/DEF)</option>
                  <option value="MEI">Meios (MEI)</option>
                  <option value="ATA">Atacantes (ATA)</option>
                </select>
              </div>

              <div>
                <label>Idade</label>
                <select value={filtroALIdade} onChange={(e) => setFiltroALIdade(e.target.value as any)}>
                  <option value="TODOS">TODOS</option>
                  <option value="JOVEM">Jovens (&lt; 23 anos)</option>
                  <option value="EXPERIENTE">Experientes (23 a 29 anos)</option>
                  <option value="VETERANO">Veteranos (30+ anos)</option>
                </select>
              </div>

              <div>
                <label>Nacionalidade</label>
                <select value={filtroALNacionalidade} onChange={(e) => setFiltroALNacionalidade(e.target.value)}>
                  <option value="TODOS">TODOS</option>
                  {paises
                    .slice()
                    .sort((a, b) => a.nome.localeCompare(b.nome))
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nome}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label>Força Mínima ({minALSkill})</label>
                <input
                  type="range"
                  min={35}
                  max={150}
                  value={minALSkill}
                  onChange={(e) => setMinALSkill(+e.target.value)}
                  style={{ accentColor: 'var(--primary)' }}
                />
              </div>

              <div>
                <label>Força Máxima ({maxALSkill})</label>
                <input
                  type="range"
                  min={35}
                  max={150}
                  value={maxALSkill}
                  onChange={(e) => setMaxALSkill(+e.target.value)}
                  style={{ accentColor: 'var(--primary)' }}
                />
              </div>
            </div>

            <div style={{ flex: 1, minWidth: '220px' }}>
              <input
                type="text"
                placeholder="🔍 Buscar por nome do jogador ou nacionalidade..."
                value={buscaALNome}
                onChange={(e) => setBuscaALNome(e.target.value)}
              />
            </div>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>🖊️ Agentes Livres ({agentesLivresFiltrados.length})</h3>
            <p className="muted" style={{ fontSize: '0.75rem', margin: '-0.3rem 0 0.8rem' }}>
              Sem clube e sem taxa de transferência — mas exigem o salário justo pelo nível (e pelo estrelato).
            </p>
            <div style={{ overflowX: 'auto' }}>
              <table>
                <thead>
                  <tr>
                    <th>Pos</th>
                    <th>Nome</th>
                    <th>Idade</th>
                    <th>Força</th>
                    <th style={{ textAlign: 'right' }}>Salário Exigido</th>
                    <th style={{ textAlign: 'right' }}>Ação</th>
                  </tr>
                </thead>
                <tbody>
                  {agentesLivresFiltrados.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="muted" style={{ textAlign: 'center', padding: '2rem' }}>
                        Nenhum agente livre encontrado com os filtros selecionados.
                      </td>
                    </tr>
                  ) : (
                    agentesLivresPagina.map((j) => {
                      const salarioExigido = salarioJusto(j);
                      const nac = j.nacionalidadeId ? paisesPorId.get(j.nacionalidadeId) : null;
                      return (
                        <tr key={j.id}>
                          <td><span className={`tag pos-${j.posicao}`}>{j.posicao}</span></td>
                          <td>
                            <div className="flex col" style={{ alignItems: 'flex-start', gap: '0.1rem' }}>
                              <div className="flex" style={{ gap: '0.2rem', alignItems: 'center' }}>
                                <strong>{j.nome}</strong><EstrelatoBadge j={j} /><BilingueBadge j={j} />
                              </div>
                              {nac && (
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
                              )}
                            </div>
                          </td>
                          <td>{j.idade}</td>
                          <td><OverallBadge value={j.habilidade} size="sm" /></td>
                          <td style={{ textAlign: 'right', fontWeight: 700 }}>{formatMoney(salarioExigido)}/mês</td>
                          <td style={{ textAlign: 'right' }}>
                            <button
                              className="action-btn"
                              onClick={() => {
                                contratarAgenteLivre(activeTeam.id, j.id, temporadaAtual);
                                registrarTransferencia({
                                  jogadorId: j.id, jogadorNome: j.nome, posicao: j.posicao,
                                  deTimeId: null, deTimeNome: 'Agente Livre',
                                  paraTimeId: activeTeam.id, paraTimeNome: activeTeam.nome,
                                  valor: 0, tipo: 'definitiva',
                                });
                                addNoticia(`🖊️ ${j.nome} assinou com o ${activeTeam.nome} como agente livre (${formatMoney(salarioExigido)}/mês).`);
                              }}
                              disabled={!!bloqueioSelecao}
                              title={bloqueioSelecao ?? undefined}
                            >Contratar</button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
              <Paginacao total={agentesLivresFiltrados.length} page={pageAL} pageSize={50} onPage={setPageAL} />
            </div>
          </div>
        </div>
      )}

      {/* Tab: Buy Players */}
      {tab === 'comprar' && (
        <div>
          {/* Filter Bar */}
          <div className="filter-section">
            <div className="form-grid" style={{ marginBottom: '0.85rem' }}>
              <div>
                <label>Posição</label>
                <select value={filtroPosicao} onChange={(e) => setFiltroPosicao(e.target.value as any)}>
                  <option value="TODOS">TODOS</option>
                  <option value="GOL">Goleiros (GOL)</option>
                  <option value="ZAG">Defesas (ZAG/DEF)</option>
                  <option value="MEI">Meios (MEI)</option>
                  <option value="ATA">Atacantes (ATA)</option>
                </select>
              </div>

              <div>
                <label>Idade</label>
                <select value={filtroIdade} onChange={(e) => setFiltroIdade(e.target.value as any)}>
                  <option value="TODOS">TODOS</option>
                  <option value="JOVEM">Jovens (&lt; 23 anos)</option>
                  <option value="EXPERIENTE">Experientes (23 a 29 anos)</option>
                  <option value="VETERANO">Veteranos (30+ anos)</option>
                </select>
              </div>

              <div>
                <label>Força Mínima ({minSkill})</label>
                <input
                  type="range"
                  min={35}
                  max={150}
                  value={minSkill}
                  onChange={(e) => setMinSkill(+e.target.value)}
                  style={{ accentColor: 'var(--primary)' }}
                />
              </div>

              <div>
                <label>Força Máxima ({maxSkill})</label>
                <input
                  type="range"
                  min={35}
                  max={150}
                  value={maxSkill}
                  onChange={(e) => setMaxSkill(+e.target.value)}
                  style={{ accentColor: 'var(--primary)' }}
                />
              </div>
            </div>

            <div className="flex between wrap" style={{ gap: '0.85rem' }}>
              <div style={{ flex: 1, minWidth: '220px' }}>
                <input
                  type="text"
                  placeholder="🔍 Buscar por nome do jogador ou do time..."
                  value={buscaNome}
                  onChange={(e) => setBuscaNome(e.target.value)}
                />
              </div>
              <div className="chk">
                <input
                  type="checkbox"
                  id="apenasAVenda"
                  checked={apenasAVenda}
                  onChange={(e) => setApenasAVenda(e.target.checked)}
                />
                <label htmlFor="apenasAVenda" style={{ margin: 0, cursor: 'pointer' }}>
                  Exibir apenas quem está na lista de transferência (À Venda)
                </label>
              </div>
            </div>
          </div>

          {/* Listing */}
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Resultados da Busca ({outrosJogadoresFiltrados.length})</h3>
            <div style={{ overflowX: 'auto' }}>
              <table>
                <thead>
                  <tr>
                    <th>Pos</th>
                    <th>Nome</th>
                    <th>Idade</th>
                    <th>Força</th>
                    <th>Time Atual</th>
                    <th>Valor do Passe</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Negociar</th>
                  </tr>
                </thead>
                <tbody>
                  {outrosJogadoresFiltrados.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="muted" style={{ textAlign: 'center', padding: '2rem' }}>
                        Nenhum jogador encontrado com os filtros selecionados.
                      </td>
                    </tr>
                  ) : (
                    jogadoresPagina.map((j) => {
                      const nac = j.nacionalidadeId ? paisesPorId.get(j.nacionalidadeId) : null;
                      return (
                        <tr key={j.id}>
                          <td><span className={`tag pos-${j.posicao}`}>{j.posicao}</span></td>
                          <td>
                            <div className="flex col" style={{ alignItems: 'flex-start', gap: '0.1rem' }}>
                              <div className="flex" style={{ gap: '0.2rem', alignItems: 'center' }}>
                                <strong>{j.nome}</strong><EstrelatoBadge j={j} /><BilingueBadge j={j} />
                              </div>
                              {nac && (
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
                              )}
                            </div>
                          </td>
                          <td>{j.idade} anos</td>
                          <td><OverallBadge value={j.habilidade} size="sm" /></td>
                        <td>
                          <div className="flex" style={{ gap: '0.4rem', alignItems: 'center' }}>
                            {(() => { const tt = timesById.get(j.timeId); return tt ? <Escudo src={tt.escudo} nome={tt.nome} cor1={tt.corPrimaria} cor2={tt.corSecundaria} /> : null; })()}
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{j.timeNome}</span>
                          </div>
                        </td>
                        <td><strong style={{ color: 'var(--accent)' }}>{formatMoney(j.valor)}</strong></td>
                        <td>
                          {j.aVenda ? (
                            <span className="tag-venda">À VENDA</span>
                          ) : (
                            <span className="muted" style={{ fontSize: '0.72rem' }}>Fixo</span>
                          )}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <button className="action-btn" disabled={!!bloqueioSelecao} title={bloqueioSelecao ?? undefined} onClick={() => abrirNegociacao(j)}>
                            Proposta
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
                </tbody>
              </table>
              <Paginacao total={outrosJogadoresFiltrados.length} page={pageComprar} pageSize={100} onPage={setPageComprar} />
            </div>
          </div>
        </div>
      )}

      {/* Tab: Sell Players */}
      {tab === 'vender' && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Elenco do {activeTeam.nome}</h3>
          <p className="muted" style={{ marginTop: '-0.5rem', marginBottom: '1rem' }}>
            Marque os jogadores que deseja listar no mercado. Eles podem receber propostas da IA ao avançar o calendário.
          </p>
          <div style={{ overflowX: 'auto' }}>
            <table>
              <thead>
                <tr>
                  <th>Pos</th>
                  <th>Nome</th>
                  <th>Idade</th>
                  <th>Força</th>
                  <th>Físico / Moral</th>
                  <th>Valor Base</th>
                  <th style={{ textAlign: 'right' }}>Ação de Mercado</th>
                </tr>
              </thead>
              <tbody>
                {activeTeam.jogadores.map((j) => (
                  <tr key={j.id}>
                    <td><span className={`tag pos-${j.posicao}`}>{j.posicao}</span></td>
                    <td><strong>{j.nome}</strong><EstrelatoBadge j={j} /><BilingueBadge j={j} /></td>
                    <td>{j.idade} anos</td>
                    <td><OverallBadge value={j.habilidade} size="sm" /></td>
                    <td><small className="muted">{j.energia}% F / {j.moral}% M</small></td>
                    <td><strong style={{ color: 'var(--accent)' }}>{formatMoney(j.valor)}</strong></td>
                    <td style={{ textAlign: 'right' }}>
                      {j.aVenda ? (
                        <button
                          className="ghost action-btn text-danger"
                          onClick={() => setJogadorAVenda(activeTeam.id, j.id, false)}
                        >
                          Retirar de Venda
                        </button>
                      ) : (
                        <button
                          className="secondary action-btn"
                          onClick={() => setJogadorAVenda(activeTeam.id, j.id, true)}
                        >
                          Listar para Venda
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab: Received Proposals */}
      {tab === 'propostas' && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Ofertas Recebidas do Mercado ({propostasValidas.length})</h3>
          {propostasValidas.length === 0 ? (
            <p className="muted" style={{ padding: '1rem 0' }}>Nenhuma proposta de compra ativa no momento. Tente listar mais jogadores para venda e avançar os dias no Escritório.</p>
          ) : (
            <div className="mercado-grid" style={{ marginTop: '0.85rem' }}>
              {propostasValidas.map(({ prop, jogador, daBase, comprador }) => {
                if (!jogador || !comprador) return null;
                return (
                  <div
                    key={prop.id}
                    className="card flex between wrap"
                    style={{
                      background: 'var(--surface-2)',
                      borderLeft: '3px solid var(--accent)',
                      marginBottom: '0.5rem',
                      alignItems: 'center',
                    }}
                  >
                    <div>
                      <div className="flex">
                        <span className={`tag pos-${jogador.posicao}`}>{jogador.posicao}</span>
                        <strong>{jogador.nome}</strong>
                        {daBase && <span className="tag" style={{ background: '#dcfce7', color: '#15803d' }}>🌱 PROMESSA DA BASE</span>}
                        <span className="muted" style={{ marginLeft: 6 }}>({jogador.habilidade} for / {jogador.idade} anos)</span>
                      </div>
                      <p style={{ margin: '0.35rem 0 0', fontSize: '0.85rem' }}>
                        O time <strong>{comprador.nome}</strong> está interessado e oferece:
                      </p>
                    </div>

                    <div className="flex wrap" style={{ gap: '1.25rem', alignItems: 'center' }}>
                      <div style={{ textAlign: 'right' }}>
                        <span className="muted" style={{ fontSize: '0.75rem' }}>Oferta: </span>
                        <div style={{ color: 'var(--accent)', fontWeight: 'bold', fontSize: '1.1rem' }}>
                          {formatMoney(prop.valorOferta)}
                        </div>
                        <small className="muted">Valor base: {formatMoney(jogador.valor)}</small>
                      </div>

                      <div className="flex" style={{ gap: '0.4rem' }}>
                        <button
                          className="action-btn"
                          onClick={() => handleAceitarVenda(prop.id, jogador.id, comprador.id, prop.valorOferta)}
                        >
                          Aceitar
                        </button>
                        <button
                          className="ghost action-btn text-danger"
                          onClick={() => handleRecusarVenda(prop.id, jogador.nome)}
                        >
                          Recusar
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab: Season Transfers Log */}
      {tab === 'movimentacoes' && (
        <div>
          <div className="filter-section flex between wrap" style={{ gap: '0.85rem', alignItems: 'end' }}>
            <div style={{ minWidth: 160 }}>
              <label>Temporada</label>
              <select
                value={String(filtroTemporadaMov)}
                onChange={(e) => setFiltroTemporadaMov(e.target.value === 'todas' ? 'todas' : +e.target.value)}
              >
                <option value="todas">Todas</option>
                {[...new Set([temporadaAtual, ...transferencias.map((t) => t.temporada)])]
                  .sort((a, b) => b - a)
                  .map((ano) => (
                    <option key={ano} value={ano}>{ano}</option>
                  ))}
              </select>
            </div>
            <div style={{ flex: 1, minWidth: 220 }}>
              <label>Buscar</label>
              <input
                type="text"
                placeholder="🔍 Jogador ou clube..."
                value={buscaMov}
                onChange={(e) => setBuscaMov(e.target.value)}
              />
            </div>
          </div>

          <div className="card">
            {(() => {
              const q = buscaMov.toLowerCase().trim();
              const lista = transferencias
                .filter((t) => filtroTemporadaMov === 'todas' || t.temporada === filtroTemporadaMov)
                .filter((t) =>
                  !q ||
                  t.jogadorNome.toLowerCase().includes(q) ||
                  t.deTimeNome.toLowerCase().includes(q) ||
                  t.paraTimeNome.toLowerCase().includes(q),
                );
              return (
                <>
                  <h3 style={{ marginTop: 0 }}>Movimentações de Mercado ({lista.length})</h3>
                  {lista.length === 0 ? (
                    <p className="muted" style={{ padding: '1rem 0' }}>
                      Nenhuma transferência registrada {filtroTemporadaMov === 'todas' ? '' : `na temporada ${filtroTemporadaMov}`}.
                      Compre/venda jogadores no mercado para registrar movimentações.
                    </p>
                  ) : (
                    <div style={{ overflowX: 'auto' }}>
                      <table>
                        <thead>
                          <tr>
                            <th>Data</th>
                            <th>Pos</th>
                            <th>Jogador</th>
                            <th>De</th>
                            <th>Para</th>
                            <th style={{ textAlign: 'right' }}>Valor</th>
                          </tr>
                        </thead>
                        <tbody>
                          {lista.map((t) => (
                            <tr key={t.id}>
                              <td className="muted" style={{ fontSize: '0.78rem', whiteSpace: 'nowrap' }}>{t.data}</td>
                              <td><span className={`tag pos-${t.posicao}`}>{t.posicao}</span></td>
                              <td>
                                <strong>{t.jogadorNome}</strong>
                                {t.tipo === 'emprestimo' && (
                                  <span className="tag" style={{ marginLeft: 6, background: 'var(--info)', color: '#fff' }}>empréstimo</span>
                                )}
                              </td>
                              <td>{t.deTimeId ? t.deTimeNome : <span className="muted">Agente livre</span>}</td>
                              <td><strong style={{ color: 'var(--primary)' }}>{t.paraTimeNome}</strong></td>
                              <td style={{ textAlign: 'right', color: 'var(--accent)', fontWeight: 700 }}>
                                {t.tipo === 'emprestimo' ? '—' : formatMoney(t.valor)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* Negotiation Modal */}
      <Modal
        open={jogadorNegociando !== null}
        onClose={() => setJogadorNegociando(null)}
        title="Enviar Proposta de Transferência"
        size="md"
      >
        {jogadorNegociando && (
          <div>
            <div className="proposta-modal-detalhes">
              <div className="flex between wrap" style={{ marginBottom: '0.4rem' }}>
                <span style={{ fontSize: '1.05rem', fontWeight: 600 }}>
                  <span className={`tag pos-${jogadorNegociando.posicao}`} style={{ marginRight: 6 }}>
                    {jogadorNegociando.posicao}
                  </span>
                  {jogadorNegociando.nome}
                </span>
                <span className="muted">Clube: <strong>{jogadorNegociando.timeNome}</strong></span>
              </div>
              <div className="form-grid" style={{ fontSize: '0.84rem', color: 'var(--muted)', marginTop: '0.6rem' }}>
                <div className="flex" style={{ gap: '0.4rem' }}>Força: <OverallBadge value={jogadorNegociando.habilidade} size="sm" /></div>
                <div>Idade: <strong style={{ color: 'var(--text)' }}>{jogadorNegociando.idade} anos</strong></div>
                <div>Salário Atual: <strong style={{ color: 'var(--text)' }}>{formatMoneyFull(jogadorNegociando.salario)}/mês</strong></div>
                <div>Status: <strong style={jogadorNegociando.aVenda ? { color: 'var(--primary)' } : {}}>{jogadorNegociando.aVenda ? 'Listado para Venda' : 'Não listado (exige ágio)'}</strong></div>
              </div>
              <div style={{ borderTop: '1px solid var(--border)', marginTop: '0.6rem', paddingTop: '0.6rem' }} className="flex between">
                <span className="muted">Valor estimado de mercado:</span>
                <span className="info-valor">{formatMoneyFull(jogadorNegociando.valor)}</span>
              </div>
            </div>

            {/* Proposal Inputs */}
            <div className="slider-group">
              <label>
                <span>Valor do Passe Oferecido</span>
                <strong style={{ color: 'var(--accent)' }}>{formatMoneyFull(ofertaValor)}</strong>
              </label>
              <input
                type="range"
                min={Math.round(jogadorNegociando.valor * 0.5 / 10000) * 10000}
                max={Math.round(jogadorNegociando.valor * 2.5 / 10000) * 10000}
                step={10000}
                value={ofertaValor}
                onChange={(e) => setOfertaValor(+e.target.value)}
              />
              <div className="flex between" style={{ fontSize: '0.72rem', color: 'var(--muted)', marginTop: '0.2rem' }}>
                <span>Mínimo (50%)</span>
                <span>Médio (100%)</span>
                <span>Máximo (250%)</span>
              </div>
            </div>

            <div className="slider-group">
              <label>
                <span>Salário Mensal Oferecido</span>
                <strong style={{ color: 'var(--primary)' }}>{formatMoneyFull(ofertaSalario)}</strong>
              </label>
              <input
                type="range"
                min={Math.round(jogadorNegociando.salario * 0.5 / 500) * 500}
                max={Math.round(jogadorNegociando.salario * 3.5 / 500) * 500}
                step={500}
                value={ofertaSalario}
                onChange={(e) => setOfertaSalario(+e.target.value)}
              />
              <div className="flex between" style={{ fontSize: '0.72rem', color: 'var(--muted)', marginTop: '0.2rem' }}>
                <span>50%</span>
                <span>120% (Padrão)</span>
                <span>350%</span>
              </div>
            </div>

            <div className="slider-group" style={{ marginBottom: '1rem' }}>
              <label>Duração do Contrato</label>
              <div className="flex wrap" style={{ gap: '0.6rem', marginTop: '0.2rem' }}>
                {[1, 2, 3, 4, 5].map((anos) => (
                  <label key={anos} className="chk" style={{ margin: 0, cursor: 'pointer' }}>
                    <input
                      type="radio"
                      name="contratoAnos"
                      checked={ofertaContrato === anos}
                      onChange={() => setOfertaContrato(anos)}
                    />
                    <span>{anos} {anos === 1 ? 'ano' : 'anos'}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Actions */}
            <div className="flex between wrap" style={{ borderTop: '1px solid var(--border)', paddingTop: '0.85rem', gap: '0.5rem' }}>
              <div>
                <span className="muted" style={{ fontSize: '0.78rem' }}>Saldo do time: </span>
                <span style={ofertaValor > activeTeam.saldo ? { color: 'var(--danger)', fontWeight: 'bold' } : { fontWeight: 'bold' }}>
                  {formatMoney(activeTeam.saldo)}
                </span>
              </div>
              <div className="flex" style={{ gap: '0.4rem' }}>
                <button className="secondary" onClick={() => setJogadorNegociando(null)}>
                  Fechar
                </button>
                {!negocioFeedback || negocioFeedback.tipo === 'erro' ? (
                  <button onClick={handleEnviarProposta}>
                    Enviar Proposta
                  </button>
                ) : null}
              </div>
            </div>

            {/* Feedback */}
            {negocioFeedback && (
              <div className={`feedback-box ${negocioFeedback.tipo}`}>
                {negocioFeedback.texto}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
