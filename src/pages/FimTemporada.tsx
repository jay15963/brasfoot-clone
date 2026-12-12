import { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '../store/game';
import { useDatabaseStore } from '../store/database';
import { Escudo } from '../components/Escudo';
import { calcularTabela, obterCampeaoEVice } from '../engine/simular';
import { escalonarTemporada, montarCompeticoes } from '../engine/scheduler';
import { arquivarTemporada } from '../engine/historico';
import { calcularMovimentacoes, aplicarMovimentacoes } from '../engine/zonas';
import { classificacaoFinal } from '../engine/classificacaoFinal';
import { avaliarDesempenhoTemporada } from '../engine/reputacao';
import { detectarNovosTitulos } from '../engine/interesse';
import { executarMercadoIA } from '../engine/mercadoIA';
import { renovarPatrocinios, gerarPropostasPatrocinio } from '../engine/economia';
import { aplicarBalancoTemporada, sortearTecnicosMilagrosos } from '../engine/ia';
import { atualizarReputacaoClubes } from '../engine/reputacaoClube';
import { progredirJogadorAnual } from '../engine/base';
import { resetarDisciplinaTemporada } from '../engine/disciplina';
import { salarioJusto } from '../engine/estrelato';
import { valorJogador } from '../lib/valores';
import { gerarRegen, criarMundoPaises, geoDoTime, processarAgentesLivresAnual } from '../lib/gerarTime';
import { OverallBadge } from '../components/viz';
import { formatMoney } from '../lib/format';
import type { Jogador, PropostaPatrocinio } from '../types/domain';

type RetirementInfo = {
  jogadorId: string;
  jogadorNome: string;
  posicao: string;
  idade: number;
  habilidade: number;
  timeId: string;
  timeNome: string;
  isUserTeam: boolean;
};

type RenewalStatus = {
  jogadorId: string;
  nome: string;
  posicao: string;
  habilidade: number;
  idade: number;
  salarioAtual: number;
  valor: number;
  luvas: number;
  novoSalario: number;
  status: 'pendente' | 'renovado_1' | 'renovado_3' | 'dispensado';
};

export function FimTemporada() {
  const navigate = useNavigate();
  const game = useGameStore(useShallow((s) => ({
    ajustarReputacao: s.ajustarReputacao, avancarTemporada: s.avancarTemporada, creditarTitulos: s.creditarTitulos,
    ligaUsuarioId: s.ligaUsuarioId, partidas: s.partidas, pontosRanking: s.pontosRanking,
    registrarAnoCarreira: s.registrarAnoCarreira, reputacaoManager: s.reputacaoManager,
    temporadaAtual: s.temporadaAtual, temporadasCanceladas: s.temporadasCanceladas,
    timeUsuarioId: s.timeUsuarioId, titulosManager: s.titulosManager,
    historico: s.historico,
  })));
  const db = useDatabaseStore(useShallow((s) => ({
    agentesLivres: s.agentesLivres, estados: s.estados, ligas: s.ligas, paises: s.paises,
    selecoes: s.selecoes, setAll: s.setAll, temporadaInicial: s.temporadaInicial, times: s.times,
  })));

  const [step, setStep] = useState(1);
  const [selectedLigaId, setSelectedLigaId] = useState<string>('');
  const [propostasPatrocinio, setPropostasPatrocinio] = useState<PropostaPatrocinio[]>([]);
  const [patrocinioSelecionado, setPatrocinioSelecionado] = useState<string | null>(null);

  const userTime = useMemo(() => {
    return db.times.find((t) => t.id === game.timeUsuarioId);
  }, [db.times, game.timeUsuarioId]);

  const userLiga = useMemo(() => {
    return db.ligas.find((l) => l.id === game.ligaUsuarioId);
  }, [db.ligas, game.ligaUsuarioId]);

  // Set default selected league
  useEffect(() => {
    if (game.ligaUsuarioId && !selectedLigaId) {
      setSelectedLigaId(game.ligaUsuarioId);
    } else if (db.ligas.length > 0 && !selectedLigaId) {
      setSelectedLigaId(db.ligas[0].id);
    }
  }, [db.ligas, game.ligaUsuarioId, selectedLigaId]);

  // Classificação exibida em cada competição. A ORDEM sai de `classificacaoFinal` (posição real,
  // respeitando estágios) e as COLUNAS de `calcularTabela` — mesmo casamento que o histórico faz.
  // Ordenar a tela por soma de pontos deixava a linha 2 mostrando um time que não era o vice e
  // não pegava a vaga, que é exatamente a confusão que as cores de zona ao lado provocavam.
  const standingsByLiga = useMemo(() => {
    const map = new Map<string, any[]>();
    db.ligas.forEach((liga) => {
      const ligaPartidas = game.partidas.filter((p) => p.ligaId === liga.id);
      const stats = new Map(calcularTabela(liga.timesIds, ligaPartidas).map((s) => [s.timeId, s]));
      const ordenado = classificacaoFinal(liga, ligaPartidas, db.times)
        .map((c) => stats.get(c.timeId))
        .filter(Boolean);
      map.set(liga.id, ordenado);
    });
    return map;
  }, [db.ligas, game.partidas, db.times]);

  // Top scorers for user's division
  const topScorers = useMemo(() => {
    if (!userLiga) return [];
    const leagueTeams = db.times.filter((t) => userLiga.timesIds.includes(t.id));
    const players = leagueTeams.flatMap((t) =>
      t.jogadores.map((j) => ({
        ...j,
        timeNome: t.nome,
        timeEscudo: t.escudo,
      }))
    );
    return players.sort((a, b) => b.gols - a.gols).slice(0, 5);
  }, [db.times, userLiga]);

  // Calculate Retirements once on mount
  const retirements = useMemo(() => {
    const list: RetirementInfo[] = [];
    db.times.forEach((t) => {
      const isUserTeam = t.id === game.timeUsuarioId;
      t.jogadores.forEach((j) => {
        const limitAge = 36;

        if (j.idade >= limitAge) {
          let chance = 0.10;
          if (j.idade === 37) chance = 0.20;
          else if (j.idade === 38) chance = 0.35;
          else if (j.idade === 39) chance = 0.50;
          else if (j.idade === 40) chance = 0.70;
          else if (j.idade === 41) chance = 0.85;
          else if (j.idade >= 42) chance = 1.00;

          if (Math.random() < chance) {
            list.push({
              jogadorId: j.id,
              jogadorNome: j.nome,
              posicao: j.posicao,
              idade: j.idade,
              habilidade: j.habilidade,
              timeId: t.id,
              timeNome: t.nome,
              isUserTeam,
            });
          }
        }
      });
    });
    return list;
  }, [db.times, game.timeUsuarioId]);

  // Players of the user team whose contracts are expiring in current year
  const [renewals, setRenewals] = useState<RenewalStatus[]>([]);

  useEffect(() => {
    if (userTime) {
      const expiring = userTime.jogadores
        .filter((j) => j.contratoAte === game.temporadaAtual)
        .map((j) => {
          const luvas = Math.max(10000, Math.round(j.valor * 0.15));
          // Renegociação: o jogador exige pelo menos o salário JUSTO pelo overall + estrelato
          // (o contrato barato de promoção da base termina aqui).
          const novoSalario = Math.max(Math.round(j.salario * 1.1), salarioJusto(j));

          return {
            jogadorId: j.id,
            nome: j.nome,
            posicao: j.posicao,
            habilidade: j.habilidade,
            idade: j.idade,
            salarioAtual: j.salario,
            valor: j.valor,
            luvas,
            novoSalario,
            status: 'pendente' as const,
          };
        });
      setRenewals(expiring);
    }
  }, [userTime, game.temporadaAtual]);

  // Gera propostas de patrocínio ao montar a tela
  useEffect(() => {
    if (userTime && db.ligas.length > 0 && propostasPatrocinio.length === 0) {
      const propostas = gerarPropostasPatrocinio(userTime, db.ligas, game.temporadaAtual);
      setPropostasPatrocinio(propostas);
    }
  }, [userTime, db.ligas, game.temporadaAtual, propostasPatrocinio.length]);

  // User's balance calculated locally in real-time
  const localBalance = useMemo(() => {
    if (!userTime) return 0;
    let balance = userTime.saldo;
    renewals.forEach((r) => {
      if (r.status === 'renovado_1' || r.status === 'renovado_3') {
        balance -= r.luvas;
      }
    });
    return balance;
  }, [userTime, renewals]);

  const handleRenewalAction = (id: string, action: 'renovado_1' | 'renovado_3' | 'dispensado') => {
    const item = renewals.find((r) => r.jogadorId === id);
    if (!item) return;

    if (action !== 'dispensado') {
      const costDiff = item.luvas - (item.status === 'renovado_1' || item.status === 'renovado_3' ? item.luvas : 0);
      if (localBalance - costDiff < 0) {
        alert('Saldo insuficiente para pagar a taxa de assinatura deste contrato!');
        return;
      }
    }

    setRenewals((prev) =>
      prev.map((r) => (r.jogadorId === id ? { ...r, status: action } : r))
    );
  };

  const ehSelecao = useMemo(() => {
    return db.selecoes.some((sel) => sel.id === game.timeUsuarioId);
  }, [db.selecoes, game.timeUsuarioId]);

  const [iniciadoAuto, setIniciadoAuto] = useState(false);

  const handleProximaTemporadaAuto = () => {
    const novoAno = game.temporadaAtual + 1;

    // Arquiva o desfecho da temporada que encerra (antes de trocar rosters).
    const novoHistorico = arquivarTemporada(db.ligas, game.partidas, db.times, game.temporadaAtual);

    const novasNoticiasDePremios: string[] = [];
    db.ligas.forEach((liga) => {
      const { campeaoId } = obterCampeaoEVice(liga, game.partidas, db.times);
      const timeCamp = campeaoId ? db.times.find((t) => t.id === campeaoId) : null;
      if (timeCamp) {
        novasNoticiasDePremios.push(`🏆 O ${timeCamp.nome} faturou o título da liga ${liga.nome}!`);
      }
    });

    if (game.timeUsuarioId) {
      const faltantes = detectarNovosTitulos(
        game.timeUsuarioId, game.temporadaAtual, db.ligas, game.partidas, game.titulosManager,
        (liga) => obterCampeaoEVice(liga, game.partidas, db.times).campeaoId,
      );
      if (faltantes.length > 0) game.creditarTitulos(faltantes);
    }

    const titulosAno = game.titulosManager.filter((t) => t.temporada === game.temporadaAtual);
    const desempenho = avaliarDesempenhoTemporada(
      game.timeUsuarioId, db.ligas, novoHistorico,
      titulosAno.map((t) => ({ nivel: t.nivel, nome: t.nome })),
      game.reputacaoManager,
    );
    if (desempenho.delta !== 0) {
      game.ajustarReputacao(desempenho.delta);
      const m = desempenho.delta > 0 ? 'ganhou' : 'perdeu';
      const pts = Math.abs(desempenho.delta);
      novasNoticiasDePremios.push(
        `📈 Avaliação da Temporada: Você ${m} ${pts} ponto(s) de Reputação! Motivos: ${desempenho.motivos.join(', ')}`
      );
    }

    if (game.timeUsuarioId) {
      const timeManager = db.times.find(t => t.id === game.timeUsuarioId) ?? db.selecoes.find(s => s.id === game.timeUsuarioId);
      game.registrarAnoCarreira({
        ano: game.temporadaAtual,
        timeId: game.timeUsuarioId,
        timeNome: timeManager?.nome ?? 'Seleção Desconhecida',
        reputacaoFinal: Math.max(5, Math.min(100, game.reputacaoManager + desempenho.delta)),
        deltaReputacao: desempenho.delta,
        titulos: titulosAno.map((t) => t.nome),
        motivos: desempenho.motivos
      });
    }

    const novosLivres: Jogador[] = [];
    const mundoPaises = criarMundoPaises(db.paises);
    const timesAtualizados = db.times.map((t) => {
      const teamCloned = structuredClone(t);

      teamCloned.jogadores = teamCloned.jogadores.filter((j) => {
        const isRetiring = retirements.some((ret) => ret.jogadorId === j.id);
        if (isRetiring) return false;

        if (j.contratoAte === game.temporadaAtual) {
          if (j.estrelato && teamCloned.saldo < salarioJusto(j) * 12) {
            novosLivres.push({ ...j, escalado: 'cortado', aVenda: false, contratoBase: false, salario: salarioJusto(j) });
            return false;
          }
          if (!j.estrelato && Math.random() < 0.05) {
            return false;
          }
        }
        return true;
      });

      teamCloned.jogadores = teamCloned.jogadores.map((j) => {
        let contratoAte = j.contratoAte;
        let salario = j.salario;
        if (j.contratoAte === game.temporadaAtual) {
          contratoAte = novoAno + Math.floor(Math.random() * 3) + 1;
          salario = salarioJusto(j);
        }
        const envelhecido: Jogador = {
          ...j,
          idade: j.idade + 1,
          jogos: 0,
          jogosMes: 0,
          gols: 0,
          cartoes: 0,
          energia: 100,
          moral: 75,
          contratoAte,
          salario,
        };
        if (j.contratoAte === game.temporadaAtual) envelhecido.contratoBase = false;
        resetarDisciplinaTemporada(envelhecido);
        progredirJogadorAnual(envelhecido, teamCloned.instalacoes?.centroTreinamento ?? 1);
        envelhecido.valor = valorJogador(envelhecido.habilidade, envelhecido.idade, envelhecido.potencial, envelhecido.estrelato);
        return envelhecido;
      });

      teamCloned.base = (teamCloned.base ?? [])
        .map((j) => ({ ...j, idade: j.idade + 1 }))
        .filter((j) => j.idade < 20);

      const originalCount = t.jogadores.length;
      const countDiff = originalCount - teamCloned.jogadores.length;
      const geo = geoDoTime(teamCloned.paisId, mundoPaises);
      for (let i = 0; i < countDiff; i++) {
        teamCloned.jogadores.push(gerarRegen(teamCloned.overall, novoAno, { geo }));
      }
      while (teamCloned.jogadores.length < 16) {
        teamCloned.jogadores.push(gerarRegen(teamCloned.overall - 6, novoAno, { jovem: true, geo }));
      }
      return teamCloned;
    });

    const movimentos = calcularMovimentacoes(db.ligas, game.partidas, db.times);
    const novasLigasTimes = aplicarMovimentacoes(db.ligas, movimentos);
    const ligasAtualizadas = db.ligas.map((l) => ({
      ...l,
      timesIds: novasLigasTimes.get(l.id) || l.timesIds,
    }));

    const balanco = aplicarBalancoTemporada(timesAtualizados, db.ligas, game.partidas, game.temporadaAtual, null);
    atualizarReputacaoClubes(timesAtualizados, db.ligas, game.partidas, novoHistorico, game.temporadaAtual);
    const mercado = executarMercadoIA(timesAtualizados, novoAno, `${novoAno}-01-01`, null);
    const timesFinal = mercado.times;

    const ligasPop = montarCompeticoes(ligasAtualizadas, game.partidas, game.pontosRanking, novoAno, timesFinal, db.paises, db.temporadaInicial, db.selecoes, game.historico);
    renovarPatrocinios(timesFinal, ligasPop, novoAno, null);
    const noticiasMilagre = sortearTecnicosMilagrosos(timesFinal, null);

    useDatabaseStore.setState({
      agentesLivres: processarAgentesLivresAnual(db.agentesLivres ?? [], novosLivres, timesFinal, db.paises, novoAno),
    });

    db.setAll({
      times: timesFinal,
      ligas: ligasPop,
      paises: db.paises,
      estados: db.estados,
    });

    const { partidas: partidasNovas, canceladas } = escalonarTemporada(ligasPop, novoAno, db.temporadaInicial);

    game.avancarTemporada(partidasNovas, novoAno, [
      `🔄 Janela de transferências: ${mercado.logs.length} movimentações no mercado.`,
      ...(canceladas.length ? [`🚫 ${canceladas.length} competição(ões) cancelada(s) por falta de times.`] : []),
      ...balanco.noticias.slice(0, 10),
      ...noticiasMilagre.slice(0, 5),
      ...novasNoticiasDePremios,
    ]);

    const cancelEntries = game.temporadasCanceladas
      .filter((c) => c.temporada === game.temporadaAtual)
      .map((c) => {
        const lg = db.ligas.find((l) => l.id === c.ligaId);
        return {
          temporada: c.temporada, ligaId: c.ligaId, ligaNome: lg?.nome ?? '—',
          campeaoId: null, viceId: null, classificacao: [], zonas: [], cancelada: true,
        };
      });

    useGameStore.setState((s) => ({
      historico: [...s.historico, ...novoHistorico, ...cancelEntries],
      transferencias: [...balanco.logs, ...mercado.logs, ...s.transferencias].slice(0, 2000),
      temporadasCanceladas: [
        ...s.temporadasCanceladas.filter((c) => c.temporada !== game.temporadaAtual),
        ...canceladas.map((id) => ({ ligaId: id, temporada: novoAno })),
      ],
    }));

    navigate('/escritorio');
  };

  useEffect(() => {
    if (ehSelecao && !iniciadoAuto) {
      setIniciadoAuto(true);
      handleProximaTemporadaAuto();
    }
  }, [ehSelecao, iniciadoAuto]);

  const selectedLiga = db.ligas.find((l) => l.id === selectedLigaId);
  const selectedStandings = selectedLiga ? standingsByLiga.get(selectedLigaId) : [];

  const handleProximaTemporada = () => {
    const temPendentes = renewals.some((r) => r.status === 'pendente');
    if (temPendentes) {
      alert('Por favor, defina o destino de todos os jogadores com contrato expirando antes de prosseguir!');
      return;
    }
    if (!patrocinioSelecionado) {
      alert('Por favor, selecione uma proposta de patrocínio antes de prosseguir!');
      return;
    }

    const novoAno = game.temporadaAtual + 1;
    const renewalMap = new Map(renewals.map((r) => [r.jogadorId, r]));

    // Aplica o patrocínio escolhido pelo jogador
    const propostaEscolhida = propostasPatrocinio.find((p) => p.id === patrocinioSelecionado);
    if (propostaEscolhida) {
      const timeUsuario = db.times.find((t) => t.id === game.timeUsuarioId);
      if (timeUsuario) {
        timeUsuario.patrocinio = {
          nome: propostaEscolhida.nome,
          valorMensal: propostaEscolhida.valorMensal,
          expiraEm: novoAno + 1,
        };
      }
    }

    // Arquiva o desfecho da temporada que encerra (antes de trocar rosters).
    const novoHistorico = arquivarTemporada(db.ligas, game.partidas, db.times, game.temporadaAtual);

    // Premiações (dinheiro + ranking) já creditadas na conclusão de cada competição.
    // Aqui mantemos apenas o anúncio dos campeões.
    const novasNoticiasDePremios: string[] = [];
    db.ligas.forEach((liga) => {
      const { campeaoId } = obterCampeaoEVice(liga, game.partidas, db.times);
      const timeCamp = campeaoId ? db.times.find((t) => t.id === campeaoId) : null;
      if (timeCamp) {
        novasNoticiasDePremios.push(`🏆 O ${timeCamp.nome} faturou o título da liga ${liga.nome}!`);
      }
    });

    // 🏆 REDE DE SEGURANÇA: garante que TODOS os títulos da temporada estão na estante antes
    // de avaliar (caso o último tenha sido decidido sem cruzar uma virada de mês).
    if (game.timeUsuarioId) {
      const faltantes = detectarNovosTitulos(
        game.timeUsuarioId, game.temporadaAtual, db.ligas, game.partidas, game.titulosManager,
        (liga) => obterCampeaoEVice(liga, game.partidas, db.times).campeaoId,
      );
      if (faltantes.length > 0) game.creditarTitulos(faltantes);
    }

    // Avalia o desempenho do treinador (TÍTULOS de todas as competições + posição) e ajusta a reputação.
    const titulosAno = game.titulosManager.filter((t) => t.temporada === game.temporadaAtual);
    const desempenho = avaliarDesempenhoTemporada(
      game.timeUsuarioId, db.ligas, novoHistorico,
      titulosAno.map((t) => ({ nivel: t.nivel, nome: t.nome })),
      game.reputacaoManager,
    );
    if (desempenho.delta !== 0) {
      game.ajustarReputacao(desempenho.delta);
      const m = desempenho.delta > 0 ? 'ganhou' : 'perdeu';
      const pts = Math.abs(desempenho.delta);
      novasNoticiasDePremios.push(
        `📈 Avaliação da Temporada: Você ${m} ${pts} ponto(s) de Reputação! Motivos: ${desempenho.motivos.join(', ')}`
      );
    }

    // Salva o currículo do ano
    if (game.timeUsuarioId) {
      const timeManager = db.times.find(t => t.id === game.timeUsuarioId);
      game.registrarAnoCarreira({
        ano: game.temporadaAtual,
        timeId: game.timeUsuarioId,
        timeNome: timeManager?.nome ?? 'Clube Desconhecido',
        reputacaoFinal: Math.max(5, Math.min(100, game.reputacaoManager + desempenho.delta)),
        deltaReputacao: desempenho.delta,
        titulos: titulosAno.map((t) => t.nome),
        motivos: desempenho.motivos
      });
    }

    // 🖊️ Agentes livres da virada (estrelato sem renovação — raridade extrema).
    const novosLivres: Jogador[] = [];

    // Clone and process all times (age, retirement, regens, releases)
    const mundoPaises = criarMundoPaises(db.paises);
    const timesAtualizados = db.times.map((t) => {
      const isUserTeam = t.id === game.timeUsuarioId;
      const teamCloned = structuredClone(t);

      if (isUserTeam) {
        let totalLuvasPaid = 0;
        renewals.forEach((r) => {
          if (r.status === 'renovado_1' || r.status === 'renovado_3') {
            totalLuvasPaid += r.luvas;
          }
        });
        teamCloned.saldo -= totalLuvasPaid;
      }

      // Filter out retired players and released players
      teamCloned.jogadores = teamCloned.jogadores.filter((j) => {
        const isRetiring = retirements.some((ret) => ret.jogadorId === j.id);
        if (isRetiring) return false;

        if (isUserTeam) {
          const ren = renewalMap.get(j.id);
          if (ren && ren.status === 'dispensado') return false;
        }

        if (!isUserTeam && j.contratoAte === game.temporadaAtual) {
          // Estrelato que o clube não banca e não conseguiu vender → agente livre (raridade).
          if (j.estrelato && teamCloned.saldo < salarioJusto(j) * 12) {
            novosLivres.push({ ...j, escalado: 'cortado', aVenda: false, contratoBase: false, salario: salarioJusto(j) });
            return false;
          }
          if (!j.estrelato && Math.random() < 0.05) {
            return false;
          }
        }

        return true;
      });

      // Update remaining players
      teamCloned.jogadores = teamCloned.jogadores.map((j) => {
        let contratoAte = j.contratoAte;
        let salario = j.salario;

        if (isUserTeam) {
          const ren = renewalMap.get(j.id);
          if (ren) {
            if (ren.status === 'renovado_1') {
              contratoAte = novoAno + 1;
              salario = ren.novoSalario;
            } else if (ren.status === 'renovado_3') {
              contratoAte = novoAno + 3;
              salario = ren.novoSalario;
            }
          }
        } else if (j.contratoAte === game.temporadaAtual) {
          contratoAte = novoAno + Math.floor(Math.random() * 3) + 1;
          // Renegociação da IA: fim de contrato (inclusive o de base) → salário justo.
          salario = salarioJusto(j);
        }

        const envelhecido: Jogador = {
          ...j,
          idade: j.idade + 1,
          jogos: 0,
          jogosMes: 0,
          gols: 0,
          cartoes: 0,
          energia: 100,
          moral: 75,
          contratoAte,
          salario,
        };
        if (j.contratoAte === game.temporadaAtual) envelhecido.contratoBase = false;
        resetarDisciplinaTemporada(envelhecido);
        // 📈 Progressão/declínio anual (o Centro de Treinamento acelera os jovens).
        progredirJogadorAnual(envelhecido, teamCloned.instalacoes?.centroTreinamento ?? 1);
        envelhecido.valor = valorJogador(envelhecido.habilidade, envelhecido.idade, envelhecido.potencial, envelhecido.estrelato);
        return envelhecido;
      });

      // 🌱 Base: envelhece 1 ano; jovens de 20+ saem (a IA promove/dispensa mensalmente).
      teamCloned.base = (teamCloned.base ?? [])
        .map((j) => ({ ...j, idade: j.idade + 1 }))
        .filter((j) => j.idade < 20);

      // Generate Regens for retired / released players
      const originalCount = t.jogadores.length;
      const countDiff = originalCount - teamCloned.jogadores.length;

      // 🌍 Regens da fonte única (lib/gerarTime.ts): nacionalidade pela receita do clube.
      const geo = geoDoTime(teamCloned.paisId, mundoPaises);

      for (let i = 0; i < countDiff; i++) {
        teamCloned.jogadores.push(gerarRegen(teamCloned.overall, novoAno, { geo }));
      }

      // Squad size safety: Fill team to at least 16 players
      while (teamCloned.jogadores.length < 16) {
        teamCloned.jogadores.push(gerarRegen(teamCloned.overall - 6, novoAno, { jovem: true, geo }));
      }

      return teamCloned;
    });

    // 4. League Swaps — promoções/rebaixamentos via engine/zonas (fonte única, compartilhada com o
    // modo espectador). Vagas de QUALIFICAÇÃO para copa não entram aqui: quem popula a copa é o
    // montarCompeticoes, lendo a mesma classificacaoFinal.
    const movimentos = calcularMovimentacoes(db.ligas, game.partidas, db.times);
    const novasLigasTimes = aplicarMovimentacoes(db.ligas, movimentos);

    const ligasAtualizadas = db.ligas.map((l) => ({
      ...l,
      timesIds: novasLigasTimes.get(l.id) || l.timesIds,
    }));

    // A liga do usuário só muda numa movimentação REAL de divisão. Antes uma vaga de qualificação
    // contava como rebaixamento e mudava a "casa" do clube para dentro da copa.
    const movimentoDoUsuario = movimentos.find((m) => m.timeId === game.timeUsuarioId);
    const novoLigaUsuarioId = movimentoDoUsuario ? movimentoDoUsuario.destinoLigaId : game.ligaUsuarioId;

    // 💸 Balanço da temporada: clubes ricos que fracassaram perdem caixa e podem perder o
    // craque (rotação da elite). O clube do usuário é isento da penalidade institucional.
    const balanco = aplicarBalancoTemporada(timesAtualizados, db.ligas, game.partidas, game.temporadaAtual, game.timeUsuarioId);

    // 🏛️ Atualiza reputação dos CLUBES (todos, inclusive o do usuário).
    atualizarReputacaoClubes(timesAtualizados, db.ligas, game.partidas, novoHistorico, game.temporadaAtual);

    // Janela de transferências da IA (não mexe no clube do usuário).
    const mercado = executarMercadoIA(timesAtualizados, novoAno, `${novoAno}-01-01`, game.timeUsuarioId);
    const timesFinal = mercado.times;

    // Monta participantes (reseta copas, aplica zonas + regras de ranking) com o ranking encerrado.
    const ligasPop = montarCompeticoes(ligasAtualizadas, game.partidas, game.pontosRanking, novoAno, timesFinal, db.paises, db.temporadaInicial, db.selecoes, game.historico);

    // 💼 Economia: renova os patrocínios da IA para a nova temporada (o time do jogador já escolheu).
    renovarPatrocinios(timesFinal, ligasPop, novoAno, game.timeUsuarioId);

    // 🧙 Técnicos milagrosos da nova temporada (re-sorteio anual; nunca o clube do usuário).
    const noticiasMilagre = sortearTecnicosMilagrosos(timesFinal, game.timeUsuarioId);

    // 🖊️ Pool de agentes livres: envelhece/aposenta/evolui devagar, entra quem ficou sem
    // clube e 🌍 repõe a COTA de 44 por país (lib/gerarTime.ts — fonte única).
    useDatabaseStore.setState({
      agentesLivres: processarAgentesLivresAnual(db.agentesLivres ?? [], novosLivres, timesFinal, db.paises, novoAno),
    });

    // 5. Save database store
    db.setAll({
      times: timesFinal,
      ligas: ligasPop,
      paises: db.paises,
      estados: db.estados,
    });

    // 6. Schedule next season matches
    const { partidas: partidasNovas, canceladas } = escalonarTemporada(ligasPop, novoAno, db.temporadaInicial);

    // 7. Update game store state
    game.avancarTemporada(partidasNovas, novoAno, [
      `🔄 Janela de transferências: ${mercado.logs.length} movimentações no mercado.`,
      ...(canceladas.length ? [`🚫 ${canceladas.length} competição(ões) cancelada(s) por falta de times.`] : []),
      ...balanco.noticias.slice(0, 10),
      ...noticiasMilagre.slice(0, 5),
      ...novasNoticiasDePremios,
    ]);

    // Arquiva as edições canceladas da temporada que encerra + registra as da nova temporada.
    const cancelEntries = game.temporadasCanceladas
      .filter((c) => c.temporada === game.temporadaAtual)
      .map((c) => {
        const lg = db.ligas.find((l) => l.id === c.ligaId);
        return {
          temporada: c.temporada, ligaId: c.ligaId, ligaNome: lg?.nome ?? '—',
          campeaoId: null, viceId: null, classificacao: [], zonas: [], cancelada: true,
        };
      });

    useGameStore.setState((s) => ({
      historico: [...s.historico, ...novoHistorico, ...cancelEntries],
      transferencias: [...balanco.logs, ...mercado.logs, ...s.transferencias].slice(0, 2000),
      temporadasCanceladas: [
        ...s.temporadasCanceladas.filter((c) => c.temporada !== game.temporadaAtual),
        ...canceladas.map((id) => ({ ligaId: id, temporada: novoAno })),
      ],
    }));
    if (novoLigaUsuarioId !== game.ligaUsuarioId) {
      useGameStore.setState({ ligaUsuarioId: novoLigaUsuarioId });
    }

    navigate('/escritorio');
  };

  const getChampion = (ligaId: string) => {
    const liga = db.ligas.find(l => l.id === ligaId);
    if (!liga) return null;
    const { campeaoId } = obterCampeaoEVice(liga, game.partidas, db.times);
    return db.times.find((t) => t.id === campeaoId);
  };

  if (ehSelecao) {
    return (
      <div className="fullscreen-container flex center" style={{ height: '100vh', justifyContent: 'center', alignItems: 'center', flexDirection: 'column', gap: '1.25rem', background: '#0a0d16' }}>
        <div style={{ fontSize: '3.5rem', animation: 'spin 2.2s linear infinite' }}>⚽</div>
        <h2 style={{ fontSize: '1.8rem', fontWeight: 800, margin: 0, color: 'var(--accent)' }}>Processando Virada de Temporada...</h2>
        <p className="muted" style={{ maxWidth: '500px', textAlign: 'center', margin: 0, lineHeight: 1.5 }}>
          Preparando calendários, envelhecendo jogadores e atualizando ligas para o ano {game.temporadaAtual + 1}.
        </p>
        <style>{`
          @keyframes spin {
            from { transform: rotate(0deg); }
            to { transform: rotate(360deg); }
          }
          .flex.center {
            display: flex;
            justify-content: center;
            align-items: center;
          }
        `}</style>
      </div>
    );
  }

  return (
    <div className="fullscreen-container">
      <style>{`
        .fullscreen-container {
          /* Cerimônia de fim de temporada usa paleta ESCURA própria — redefine as vars do tema. */
          --bg: #0f1320;
          --bg-2: #12151d;
          --surface: #161a26;
          --surface-2: #1c2130;
          --surface-3: #232a3c;
          --surface-hover: #262e42;
          --border: #2a3040;
          --border-soft: #232a3a;
          --text: #e8eaf0;
          --text-secondary: #c3c9d6;
          --muted: #8b93a3;
          background: linear-gradient(145deg, #0b0d12 0%, #171b24 100%);
          min-height: 100vh;
          color: var(--text);
          display: flex;
          flex-direction: column;
          font-family: inherit;
        }

        .header {
          background: var(--bg-2);
          border-bottom: 2px solid var(--primary);
          padding: 1.25rem 2rem;
          display: flex;
          justify-content: space-between;
          align-items: center;
          box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
        }

        .header h1 {
          margin: 0;
          font-size: 1.5rem;
          color: var(--accent);
          display: flex;
          align-items: center;
          gap: 0.5rem;
        }

        .wizard-steps {
          display: flex;
          gap: 1.5rem;
        }

        .wizard-step {
          font-size: 0.95rem;
          font-weight: 600;
          color: var(--muted);
          cursor: not-allowed;
          padding-bottom: 0.25rem;
          border-bottom: 2px solid transparent;
        }

        .wizard-step.active {
          color: var(--primary);
          border-bottom-color: var(--primary);
        }

        .wizard-step.passed {
          color: var(--text);
          cursor: pointer;
        }

        .content-body {
          flex: 1;
          max-width: 1100px;
          width: 100%;
          margin: 0 auto;
          padding: 2rem 1.5rem;
          overflow-y: auto;
        }

        .champ-card {
          background: linear-gradient(135deg, rgba(217, 119, 6, 0.08) 0%, rgba(28, 28, 40, 0.8) 100%);
          border: 2px solid var(--accent);
          border-radius: var(--radius);
          padding: 2rem;
          text-align: center;
          margin-bottom: 1.5rem;
          box-shadow: 0 8px 20px rgba(217, 119, 6, 0.15);
          position: relative;
          overflow: hidden;
        }

        .champ-card::before {
          content: '🏆';
          position: absolute;
          font-size: 10rem;
          opacity: 0.05;
          right: -20px;
          bottom: -20px;
          transform: rotate(25deg);
        }

        .champ-title {
          font-size: 2.2rem;
          font-weight: 900;
          color: var(--accent);
          margin: 0.5rem 0;
          text-transform: uppercase;
          text-shadow: 0 0 10px rgba(250, 204, 21, 0.3);
        }

        .artilheiro-row {
          display: flex;
          align-items: center;
          gap: 1rem;
          background: var(--surface-2);
          padding: 0.75rem 1rem;
          border-radius: 8px;
          margin-bottom: 0.5rem;
        }

        .artilheiro-num {
          font-size: 1.5rem;
          font-weight: 900;
          color: var(--accent);
          width: 30px;
        }

        .button-bar {
          display: flex;
          justify-content: space-between;
          margin-top: 1.5rem;
          border-top: 1px solid var(--border);
          padding-top: 1.5rem;
        }

        .alert-box {
          background: rgba(239, 68, 68, 0.1);
          border: 1px solid var(--danger);
          border-radius: 8px;
          padding: 1rem;
          color: #fca5a5;
          margin-bottom: 1.5rem;
          display: flex;
          align-items: center;
          gap: 0.75rem;
        }

        .status-badge {
          display: inline-block;
          padding: 0.25rem 0.5rem;
          border-radius: 4px;
          font-size: 0.75rem;
          font-weight: 700;
        }

        .status-badge.expirando { background: rgba(217, 119, 6, 0.15); color: var(--accent); }
        .status-badge.renovado { background: rgba(37, 99, 235, 0.15); color: var(--primary); }
        .status-badge.dispensado { background: rgba(231, 76, 60, 0.15); color: var(--danger); }
      `}</style>

      {/* Header & Steps */}
      <div className="header">
        <h1>
          <span>🏆</span> Fim da Temporada {game.temporadaAtual}
        </h1>
        <div className="wizard-steps">
          <span className={`wizard-step ${step === 1 ? 'active' : 'passed'}`} onClick={() => setStep(1)}>
            1. Resultados
          </span>
          <span className={`wizard-step ${step === 2 ? 'active' : step > 2 ? 'passed' : ''}`} onClick={() => step > 1 ? setStep(2) : null}>
            2. Aposentadorias
          </span>
          <span className={`wizard-step ${step === 3 ? 'active' : step > 3 ? 'passed' : ''}`} onClick={() => step > 2 ? setStep(3) : null}>
            3. Contratos
          </span>
          <span className={`wizard-step ${step === 4 ? 'active' : step > 4 ? 'passed' : ''}`} onClick={() => step > 3 ? setStep(4) : null}>
            4. Patrocínio
          </span>
          <span className={`wizard-step ${step === 5 ? 'active' : ''}`}>
            5. Próxima Temporada
          </span>
        </div>
      </div>

      {/* Content */}
      <div className="content-body">
        {/* STEP 1: Outcomes */}
        {step === 1 && (
          <div>
            <div style={{ marginBottom: '1rem', display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <label style={{ margin: 0, fontSize: '1rem', color: 'var(--text)' }}>Visualizar Campeonato:</label>
              <select
                value={selectedLigaId}
                onChange={(e) => setSelectedLigaId(e.target.value)}
                style={{ width: 'auto', background: 'var(--surface-2)', border: '1px solid var(--border)' }}
              >
                {db.ligas.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.nome}
                  </option>
                ))}
              </select>
            </div>

            {selectedLiga && (
              <div>
                {/* Crown Champion */}
                {getChampion(selectedLiga.id) && (
                  <div className="champ-card">
                    <Escudo src={getChampion(selectedLiga.id)?.escudo} nome={getChampion(selectedLiga.id)?.nome || ''} size="xl" />
                    <div style={{ fontSize: '1.1rem', fontWeight: 600, color: 'var(--text)', marginTop: '0.75rem' }}>
                      CAMPEÃO DA TEMPORADA
                    </div>
                    <div className="champ-title">{getChampion(selectedLiga.id)?.nome}</div>
                    <div className="muted">Parabéns ao clube e toda torcida pela conquista histórica!</div>
                    {(() => {
                      const p1 = (selectedLiga.premiacoes ?? []).find((p) => p.posicao === 1);
                      if (!p1 || (!p1.dinheiro && !p1.pontosRanking)) return null;
                      return (
                        <div style={{ marginTop: '0.75rem', fontWeight: 'bold', color: 'var(--accent)' }}>
                          💰 Premiação do Campeão: {formatMoney(p1.dinheiro)}
                          {p1.pontosRanking ? ` · 🏅 ${p1.pontosRanking} pts ranking` : ''}
                        </div>
                      );
                    })()}
                  </div>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 340px', gap: '1.5rem' }} className="grid-responsive">
                  {/* Standings */}
                  <div className="card" style={{ margin: 0 }}>
                    <h3>Classificação Final</h3>
                    <div style={{ overflowX: 'auto' }}>
                    <table className="tabela-compacta" style={{ marginTop: '0.5rem' }}>
                      <thead>
                        <tr>
                          <th style={{ width: '50px' }}>Pos</th>
                          <th>Time</th>
                          <th style={{ textAlign: 'center' }}>Pts</th>
                          <th style={{ textAlign: 'center' }}>J</th>
                          <th style={{ textAlign: 'center' }}>V</th>
                          <th style={{ textAlign: 'center' }}>SG</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedStandings?.map((line, idx) => {
                          const tm = db.times.find((t) => t.id === line.timeId);
                          const isUser = line.timeId === game.timeUsuarioId;
                          
                          let zoneColor = 'transparent';
                          const pos = idx + 1;
                          const zone = selectedLiga.zonasClassificacao.find(z => pos >= z.posicaoInicio && pos <= z.posicaoFim);
                          if (zone) zoneColor = zone.cor;

                          return (
                            <tr key={line.timeId} style={{ fontWeight: isUser ? 'bold' : 'normal' }}>
                              <td style={{ borderLeft: `4px solid ${zoneColor}`, paddingLeft: '8px' }}>{idx + 1}</td>
                              <td>
                                <div className="flex" style={{ gap: '0.4rem' }}>
                                  <Escudo src={tm?.escudo} nome={tm?.nome || ''} size="sm" />
                                  <span>{tm?.nome}</span>
                                </div>
                              </td>
                              <td style={{ textAlign: 'center', fontWeight: 'bold', color: 'var(--accent)' }}>{line.pontos}</td>
                              <td style={{ textAlign: 'center' }}>{line.jogos}</td>
                              <td style={{ textAlign: 'center' }}>{line.vitorias}</td>
                              <td style={{ textAlign: 'center' }}>{line.saldo > 0 ? `+${line.saldo}` : line.saldo}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    </div>
                  </div>

                  {/* Top Scorers */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                    {selectedLigaId === game.ligaUsuarioId && topScorers.length > 0 && (
                      <div className="card" style={{ margin: 0 }}>
                        <h3>Top 5 Artilheiros</h3>
                        <div style={{ marginTop: '0.75rem' }}>
                          {topScorers.map((p, idx) => (
                            <div className="artilheiro-row" key={p.id}>
                              <div className="artilheiro-num">{idx + 1}º</div>
                              <div style={{ flex: 1 }}>
                                <div style={{ fontWeight: 'bold', fontSize: '0.9rem' }}>{p.nome}</div>
                                <div className="muted" style={{ fontSize: '0.75rem', display: 'flex', gap: '0.2rem', alignItems: 'center' }}>
                                  <Escudo src={p.timeEscudo} nome={p.timeNome} size="sm" />
                                  {p.timeNome}
                                </div>
                              </div>
                              <div style={{ fontWeight: 'bold', color: 'var(--primary)', fontSize: '1.1rem' }}>
                                {p.gols} <span style={{ fontSize: '0.75rem', fontWeight: 400, color: 'var(--muted)' }}>gols</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Promotion/Relegation Zone alerts */}
                    <div className="card" style={{ margin: 0 }}>
                      <h3>Zonas de Classificação</h3>
                      <div style={{ marginTop: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        {selectedLiga.zonasClassificacao.map((z) => (
                          <div
                            key={z.id}
                            style={{
                              padding: '0.6rem 0.8rem',
                              borderRadius: '6px',
                              background: 'rgba(255, 255, 255, 0.02)',
                              borderLeft: `4px solid ${z.cor}`,
                              fontSize: '0.85rem',
                            }}
                          >
                            <strong style={{ color: z.cor }}>{z.nome}</strong>: Posições {z.posicaoInicio}º ao {z.posicaoFim}º
                            <div className="muted" style={{ fontSize: '0.75rem', marginTop: '0.15rem' }}>
                              {z.mantemNaLiga ? 'Permanece na liga' : 'Transfere de liga'}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Prizes card */}
                    <div className="card" style={{ margin: 0 }}>
                      <h3>Premiações por Posição</h3>
                      <div style={{ marginTop: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.4rem', fontSize: '0.82rem' }}>
                        {(selectedLiga.premiacoes ?? []).length === 0 ? (
                          <span className="muted">Nenhuma premiação configurada.</span>
                        ) : (
                          [...(selectedLiga.premiacoes ?? [])]
                            .sort((a, b) => a.posicao - b.posicao)
                            .slice(0, 6)
                            .map((p) => (
                              <div key={p.posicao} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-soft)', paddingBottom: '0.3rem' }}>
                                <span className="muted">{p.rotulo || `${p.posicao}º`}</span>
                                <strong style={{ color: 'var(--accent)' }}>
                                  {formatMoney(p.dinheiro)}
                                  {p.pontosRanking ? <span style={{ color: 'var(--info)', marginLeft: 6 }}>🏅{p.pontosRanking}</span> : null}
                                </strong>
                              </div>
                            ))
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="button-bar" style={{ justifyContent: 'flex-end' }}>
              <button onClick={() => setStep(2)}>Avançar: Aposentadorias ⏩</button>
            </div>
          </div>
        )}

        {/* STEP 2: Retirements */}
        {step === 2 && (
          <div>
            <h2>Jogador Aposentados</h2>
            <p className="muted" style={{ marginTop: 0, marginBottom: '1.5rem' }}>
              Os seguintes jogadores decidiram encerrar suas carreiras profissionais nesta virada de ano.
            </p>

            {retirements.filter((r) => r.isUserTeam).length > 0 && (
              <div className="alert-box">
                <span style={{ fontSize: '1.5rem' }}>⚠️</span>
                <div>
                  <strong>Atenção!</strong> {retirements.filter((r) => r.isUserTeam).length} jogador(es) do seu time estão se aposentando:
                  <div style={{ marginTop: '0.5rem', fontWeight: 600 }}>
                    {retirements
                      .filter((r) => r.isUserTeam)
                      .map((r) => `${r.jogadorNome} (${r.posicao}, hab ${r.habilidade})`)
                      .join(', ')}
                  </div>
                </div>
              </div>
            )}

            <div className="card">
              <h3>Todas as Aposentadorias</h3>
              <div style={{ maxHeight: '350px', overflowY: 'auto', overflowX: 'auto', marginTop: '0.5rem' }}>
                {retirements.length === 0 ? (
                  <p className="muted">Nenhum jogador se aposentou nesta temporada.</p>
                ) : (
                  <table style={{ width: '100%' }}>
                    <thead>
                      <tr>
                        <th>Jogador</th>
                        <th>Posição</th>
                        <th style={{ textAlign: 'center' }}>Idade</th>
                        <th style={{ textAlign: 'center' }}>Habilidade</th>
                        <th>Clube</th>
                      </tr>
                    </thead>
                    <tbody>
                      {retirements.map((r, idx) => (
                        <tr key={idx} style={{ background: r.isUserTeam ? 'rgba(250, 204, 21, 0.04)' : 'transparent' }}>
                          <td style={{ fontWeight: r.isUserTeam ? 'bold' : 'normal' }}>
                            {r.jogadorNome} {r.isUserTeam && <span className="tag" style={{ background: 'var(--accent)', color: '#000', fontSize: '0.65rem' }}>Seu Time</span>}
                          </td>
                          <td>
                            <span className={`tag pos-${r.posicao}`}>{r.posicao}</span>
                          </td>
                          <td style={{ textAlign: 'center' }}>{r.idade} anos</td>
                          <td style={{ textAlign: 'center' }}><OverallBadge value={r.habilidade} size="sm" /></td>
                          <td>{r.timeNome}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>

            <div className="button-bar">
              <button className="secondary" onClick={() => setStep(1)}>⏪ Voltar</button>
              <button onClick={() => setStep(3)}>Avançar: Contratos ⏩</button>
            </div>
          </div>
        )}

        {/* STEP 3: Contract Renewals */}
        {step === 3 && (
          <div>
            <h2>Renovação de Contratos</h2>
            <p className="muted" style={{ marginTop: 0 }}>
              Defina o futuro dos jogadores cujo vínculo com seu clube expira ao fim desta temporada.
            </p>

            <div className="card" style={{ background: 'var(--bg-2)', marginBottom: '1.25rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
              <div>
                <span className="muted">Saldo Atual do Clube:</span>
                <div style={{ fontSize: '1.5rem', fontWeight: 900, color: 'var(--primary)' }}>
                  {formatMoney(userTime?.saldo)}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <span className="muted">Saldo após Luvas e Custos:</span>
                <div
                  style={{
                    fontSize: '1.5rem',
                    fontWeight: 900,
                    color: localBalance >= 0 ? 'var(--accent)' : 'var(--danger)',
                  }}
                >
                  {formatMoney(localBalance)}
                </div>
              </div>
            </div>

            <div className="card">
              <h3>Jogadores com Contrato Expirando</h3>
              <div style={{ marginTop: '0.75rem', overflowX: 'auto' }}>
                {renewals.length === 0 ? (
                  <p style={{ textAlign: 'center', padding: '1.5rem' }} className="muted">
                    🎉 Nenhum contrato expirando neste ano! Todos os seus jogadores possuem vínculo ativo.
                  </p>
                ) : (
                  <table>
                    <thead>
                      <tr>
                        <th>Jogador</th>
                        <th>Pos</th>
                        <th style={{ textAlign: 'center' }}>Hab</th>
                        <th style={{ textAlign: 'center' }}>Idade</th>
                        <th style={{ textAlign: 'right' }}>Luvas (Taxa)</th>
                        <th style={{ textAlign: 'right' }}>Novo Salário</th>
                        <th style={{ width: '130px', textAlign: 'center' }}>Status</th>
                        <th style={{ width: '280px', textAlign: 'right' }}>Ação</th>
                      </tr>
                    </thead>
                    <tbody>
                      {renewals.map((r) => (
                        <tr key={r.jogadorId}>
                          <td style={{ fontWeight: 'bold' }}>{r.nome}</td>
                          <td>
                            <span className={`tag pos-${r.posicao}`}>{r.posicao}</span>
                          </td>
                          <td style={{ textAlign: 'center' }}><OverallBadge value={r.habilidade} size="sm" /></td>
                          <td style={{ textAlign: 'center' }}>{r.idade}</td>
                          <td style={{ textAlign: 'right', color: 'var(--accent)' }}>{formatMoney(r.luvas)}</td>
                          <td style={{ textAlign: 'right' }}>{formatMoney(r.novoSalario)}/mês</td>
                          <td style={{ textAlign: 'center' }}>
                            <span
                              className={`status-badge ${
                                r.status === 'pendente'
                                  ? 'expirando'
                                  : r.status === 'dispensado'
                                  ? 'dispensado'
                                  : 'renovado'
                              }`}
                            >
                              {r.status === 'pendente'
                                ? 'Pendente'
                                : r.status === 'dispensado'
                                ? 'Dispensado'
                                : r.status === 'renovado_1'
                                ? 'Renovado (1a)'
                                : 'Renovado (3a)'}
                            </span>
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <div className="flex" style={{ justifyContent: 'flex-end', gap: '0.25rem' }}>
                              <button
                                className={r.status === 'renovado_1' ? 'primary' : 'secondary'}
                                onClick={() => handleRenewalAction(r.jogadorId, 'renovado_1')}
                                style={{ fontSize: '0.75rem', padding: '0.3rem 0.5rem' }}
                              >
                                +1 Ano
                              </button>
                              <button
                                className={r.status === 'renovado_3' ? 'primary' : 'secondary'}
                                onClick={() => handleRenewalAction(r.jogadorId, 'renovado_3')}
                                style={{ fontSize: '0.75rem', padding: '0.3rem 0.5rem' }}
                              >
                                +3 Anos
                              </button>
                              <button
                                className={r.status === 'dispensado' ? 'danger' : 'ghost'}
                                onClick={() => handleRenewalAction(r.jogadorId, 'dispensado')}
                                style={{ fontSize: '0.75rem', padding: '0.3rem 0.5rem' }}
                              >
                                Dispensar
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>

            <div className="button-bar">
              <button className="secondary" onClick={() => setStep(2)}>⏪ Voltar</button>
              <button onClick={() => setStep(4)} disabled={renewals.some(r => r.status === 'pendente')}>
                Avançar: Patrocínio ⏩
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: Patrocínio Master */}
        {step === 4 && (
          <div>
            <h2>🤝 Patrocínio Master</h2>
            <p className="muted" style={{ marginTop: 0, marginBottom: '1.5rem' }}>
              Escolha a proposta de patrocínio para a próxima temporada. O valor será creditado mensalmente.
            </p>

            <style>{`
              .sponsor-grid {
                display: grid;
                grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
                gap: 1rem;
                margin-bottom: 1.5rem;
              }
              .sponsor-card {
                background: var(--surface-2);
                border: 2px solid var(--border);
                border-radius: 12px;
                padding: 1.25rem;
                cursor: pointer;
                transition: all 0.2s ease;
                position: relative;
                overflow: hidden;
              }
              .sponsor-card:hover {
                border-color: var(--primary);
                transform: translateY(-2px);
                box-shadow: 0 6px 16px rgba(0,0,0,0.3);
              }
              .sponsor-card.selected {
                border-color: var(--primary);
                background: rgba(37, 99, 235, 0.08);
                box-shadow: 0 0 0 1px var(--primary), 0 6px 20px rgba(37, 99, 235, 0.2);
              }
              .sponsor-card.golden {
                border-color: #d4a017;
                background: linear-gradient(135deg, rgba(212, 160, 23, 0.06) 0%, rgba(28, 28, 40, 0.95) 100%);
              }
              .sponsor-card.golden:hover {
                border-color: #f0c040;
                box-shadow: 0 6px 24px rgba(212, 160, 23, 0.3);
              }
              .sponsor-card.golden.selected {
                border-color: #f0c040;
                background: linear-gradient(135deg, rgba(212, 160, 23, 0.12) 0%, rgba(28, 28, 40, 0.95) 100%);
                box-shadow: 0 0 0 1px #f0c040, 0 6px 24px rgba(212, 160, 23, 0.35);
              }
              .sponsor-card.golden::before {
                content: '';
                position: absolute;
                top: -50%;
                left: -50%;
                width: 200%;
                height: 200%;
                background: linear-gradient(45deg, transparent 40%, rgba(255, 215, 0, 0.04) 50%, transparent 60%);
                animation: shimmer 3s infinite;
              }
              @keyframes shimmer {
                0% { transform: translateX(-100%) rotate(0deg); }
                100% { transform: translateX(100%) rotate(0deg); }
              }
              .sponsor-nome {
                font-weight: 800;
                font-size: 1.05rem;
                margin-bottom: 0.25rem;
              }
              .sponsor-valor {
                font-weight: 900;
                font-size: 1.4rem;
                margin-top: 0.5rem;
              }
              .golden-badge {
                display: inline-flex;
                align-items: center;
                gap: 0.3rem;
                background: linear-gradient(135deg, #d4a017, #f0c040);
                color: #000;
                padding: 0.2rem 0.6rem;
                border-radius: 20px;
                font-size: 0.7rem;
                font-weight: 800;
                text-transform: uppercase;
                letter-spacing: 0.5px;
              }
              .sponsor-check {
                position: absolute;
                top: 0.75rem;
                right: 0.75rem;
                width: 24px;
                height: 24px;
                border-radius: 50%;
                border: 2px solid var(--border);
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 0.8rem;
                transition: all 0.2s;
              }
              .sponsor-card.selected .sponsor-check {
                background: var(--primary);
                border-color: var(--primary);
                color: #fff;
              }
              .sponsor-card.golden.selected .sponsor-check {
                background: #d4a017;
                border-color: #d4a017;
              }
            `}</style>

            <div className="sponsor-grid">
              {propostasPatrocinio.map((p) => (
                <div
                  key={p.id}
                  className={`sponsor-card ${p.dourado ? 'golden' : ''} ${patrocinioSelecionado === p.id ? 'selected' : ''}`}
                  onClick={() => setPatrocinioSelecionado(p.id)}
                >
                  <div className="sponsor-check">
                    {patrocinioSelecionado === p.id ? '✓' : ''}
                  </div>
                  <div style={{ position: 'relative', zIndex: 1 }}>
                    {p.dourado && (
                      <div style={{ marginBottom: '0.5rem' }}>
                        <span className="golden-badge">👑 Investidor Bilionário</span>
                      </div>
                    )}
                    <div className="sponsor-nome" style={{ color: p.dourado ? '#f0c040' : 'var(--text)' }}>
                      {p.nome}
                    </div>
                    <div className="muted" style={{ fontSize: '0.76rem' }}>
                      Contrato de 1 temporada · crédito mensal
                    </div>
                    <div className="sponsor-valor" style={{ color: p.dourado ? '#f0c040' : 'var(--success)' }}>
                      {formatMoney(p.valorMensal)}
                      <span className="muted" style={{ fontSize: '0.7rem', fontWeight: 600 }}>/mês</span>
                    </div>
                    <div className="muted" style={{ fontSize: '0.72rem', marginTop: '0.25rem' }}>
                      ≈ {formatMoney(p.valorMensal * 12)}/ano
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {propostasPatrocinio.some((p) => p.dourado) && (
              <div style={{
                background: 'rgba(212, 160, 23, 0.06)',
                border: '1px solid rgba(212, 160, 23, 0.2)',
                borderRadius: '8px',
                padding: '0.75rem 1rem',
                fontSize: '0.8rem',
                color: '#f0c040',
                marginBottom: '1rem',
              }}>
                👑 <strong>Contrato Dourado!</strong> Um investidor bilionário está interessado em patrocínar seu clube. Valores muito acima do mercado!
              </div>
            )}

            <div className="button-bar">
              <button className="secondary" onClick={() => setStep(3)}>⏪ Voltar</button>
              <button onClick={() => setStep(5)} disabled={!patrocinioSelecionado}>
                Avançar: Finalização ⏩
              </button>
            </div>
          </div>
        )}

        {/* STEP 5: Setup next season */}
        {step === 5 && (
          <div>
            <h2>Preparar Próxima Temporada</h2>
            <p className="muted" style={{ marginTop: 0, marginBottom: '1.5rem' }}>
              Tudo pronto! Revise os detalhes finais antes de iniciar o ano de {game.temporadaAtual + 1}.
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }} className="grid-responsive">
              <div className="card" style={{ margin: 0 }}>
                <h3>Resumo de Elenco & Finanças</h3>
                <div style={{ marginTop: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <div className="flex between" style={{ borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>
                    <span className="muted">Novo Saldo do Clube:</span>
                    <strong style={{ color: 'var(--accent)' }}>{formatMoney(localBalance)}</strong>
                  </div>
                  <div className="flex between" style={{ borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>
                    <span className="muted">Vínculos Estendidos:</span>
                    <strong>{renewals.filter(r => r.status === 'renovado_1' || r.status === 'renovado_3').length} jogador(es)</strong>
                  </div>
                  <div className="flex between" style={{ borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>
                    <span className="muted">Jogadores Dispensados:</span>
                    <strong style={{ color: 'var(--danger)' }}>{renewals.filter(r => r.status === 'dispensado').length} jogador(es)</strong>
                  </div>
                  <div className="flex between">
                    <span className="muted">Jogadores Aposentados:</span>
                    <strong style={{ color: 'var(--danger)' }}>{retirements.filter(r => r.isUserTeam).length} jogador(es)</strong>
                  </div>
                </div>
              </div>

              <div className="card" style={{ margin: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center', textAlign: 'center', padding: '2rem' }}>
                <div style={{ fontSize: '3rem', margin: 0 }}>⚽</div>
                <h3 style={{ margin: '0.5rem 0' }}>Temporada {game.temporadaAtual + 1}</h3>
                <p className="muted" style={{ fontSize: '0.85rem' }}>
                  Todos os jogadores ativos envelhecerão 1 ano, as estatísticas de jogos e gols serão zeradas, e o mercado de transferências será reaberto.
                </p>

                {userTime && userTime.jogadores.length - retirements.filter(r => r.isUserTeam).length - renewals.filter(r => r.status === 'dispensado').length < 16 && (
                  <div className="muted" style={{ fontSize: '0.75rem', color: 'var(--accent)', marginTop: '1rem', fontStyle: 'italic' }}>
                    💡 Dica: Seu elenco ficará com menos de 16 atletas. O clube promoverá jovens das categorias de base automaticamente para preenchimento.
                  </div>
                )}
              </div>
            </div>

            <div style={{ marginTop: '2.5rem', textAlign: 'center' }}>
              <button
                className="encerrar-rodada-btn"
                onClick={handleProximaTemporada}
                style={{ maxWidth: '450px', margin: '0 auto' }}
              >
                Iniciar Temporada {game.temporadaAtual + 1} ⚽
              </button>
            </div>

            <div className="button-bar">
              <button className="secondary" onClick={() => setStep(4)}>⏪ Voltar</button>
              <div />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
