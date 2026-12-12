import { useMemo, useState, useEffect, useRef } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useGameStore } from '../store/game';
import { useDatabaseStore } from '../store/database';
import { useAvancoStore, avancarComProgresso } from '../store/avanco';
import { preverFasesFuturas } from '../engine/previsao';
import { Escudo } from './Escudo';
import { TimeDetalhesModal } from './TimeDetalhesModal';
import { formatMoney, formatDataLonga } from '../lib/format';
import {
  BarraInferior,
  Folha,
  Icone,
  Veu,
  type AcaoCentral,
  type DestinoInferior,
} from './MobileNav';
import { useGaveta, useTelaEstreita } from '../lib/mobileHooks';
import { useInstalacaoPWA } from '../lib/pwa';
import {
  playClick, playSuccess,
  getSoundsEnabled, setSoundsEnabled,
  getGlobalVolume, setGlobalVolume
} from '../lib/sound';



const TITULOS: Record<string, string> = {
  '/': 'Início',
  '/escritorio': 'Painel',
  '/selecao': 'Convocação',
  '/carreira': 'Carreira',
  '/inbox': 'Caixa de Entrada',
  '/elenco': 'Elenco',
  '/transferencias': 'Mercado',
  '/financas': 'Finanças',
  '/tabela': 'Competições',
  '/ranking': 'Ranking',
  '/interessados': 'Propostas',
  '/iniciar-carreira': 'Iniciar Carreira',
  '/calendario': 'Agenda',
  '/historico': 'Histórico',
  '/editor': 'Editor DB',
  '/selecionar-time': 'Selecionar Clube',
  '/tutorial': 'Tutorial',
};

const DICAS = [
  'Use Continuar para avançar o tempo — o jogo para em dias de jogo e mensagens importantes na caixa de entrada.',
  'Confira Finanças com frequência — salários e instalações pesam mais do que parece.',
  'Jovens da base evoluem todo mês; academias melhores revelam e desenvolvem joias mais rápido.',
  'Jogador atuando na formação preferida ganha um bônus de overall na partida.',
  'Vender promessas da base é uma estratégia de negócio — olheiros pagam caro por potencial.',
  'Sorteios de copas mudam a agenda — fique de olho na Agenda para não ser pego de surpresa.',
  'O treino e a rotação do elenco mantêm a energia alta — time cansado rende menos.',
  'Clubes da IA também administram as finanças: quem quebra vende os craques e despenca.',
];

export function Layout() {
  const timeUsuarioId = useGameStore((s) => s.timeUsuarioId);
  const modoEspectador = useGameStore((s) => s.modoEspectador);
  // 🏳️ Comanda uma SELEÇÃO? (nunca clube e seleção ao mesmo tempo — o menu troca de cara)
  const comandaSelecao = useDatabaseStore((s) => s.selecoes.some((sel) => sel.id === timeUsuarioId));
  const avancarTemporadaEspectador = useGameStore((s) => s.avancarTemporadaEspectador);
  const simularTemporadaIniciar = useGameStore((s) => s.simularTemporadaIniciar);
  const simularTemporadaPasso = useGameStore((s) => s.simularTemporadaPasso);
  const simularTemporadaFinalizar = useGameStore((s) => s.simularTemporadaFinalizar);
  const partidas = useGameStore((s) => s.partidas);
  const dataAtual = useGameStore((s) => s.dataAtual);
  const temporadaAtual = useGameStore((s) => s.temporadaAtual);
  const mensagens = useGameStore((s) => s.mensagens);
  const propostasRecebidas = useGameStore((s) => s.propostasRecebidas);

  const times = useDatabaseStore((s) => s.times);
  const ligas = useDatabaseStore((s) => s.ligas);
  const selecoes = useDatabaseStore((s) => s.selecoes);
  // Cabeçalho serve clube E seleção (nome, cores, escudo/bandeira).
  const time = times.find((t) => t.id === timeUsuarioId) ?? selecoes.find((s) => s.id === timeUsuarioId);
  const estreita = useTelaEstreita();
  const {
    aberta: gavetaAberta,
    abrir: abrirGaveta,
    fechar: fecharGaveta,
    onTouchStart: gavetaTouchStart,
    onTouchEnd: gavetaTouchEnd,
  } = useGaveta();
  const pwa = useInstalacaoPWA();
  const [simFolhaAberta, setSimFolhaAberta] = useState(false);
  const mainScrollRef = useRef<HTMLDivElement>(null);
  const [simulando, setSimulando] = useState(false);
  const [simProgresso, setSimProgresso] = useState<{ feito: number; total: number } | null>(null);
  // Multi-season simulation (spectator mode)
  const [temporadaAlvo, setTemporadaAlvo] = useState<string>('');
  const [multiSimProg, setMultiSimProg] = useState<{ temporadaAtual: number; temporadaAlvo: number; feito: number; total: number } | null>(null);
  const [multiSimCancelado, setMultiSimCancelado] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const [animations, setAnimations] = useState<boolean>(() => {
    const saved = localStorage.getItem('animations');
    return saved !== 'false';
  });

  useEffect(() => {
    if (!animations) {
      document.documentElement.classList.add('animations-disabled');
    } else {
      document.documentElement.classList.remove('animations-disabled');
    }
    localStorage.setItem('animations', String(animations));
  }, [animations]);

  const [glassmorphism, setGlassmorphism] = useState<boolean>(() => {
    const saved = localStorage.getItem('glassmorphism');
    return saved !== 'false'; // Default to true
  });

  useEffect(() => {
    if (glassmorphism) {
      document.documentElement.classList.add('glassmorphism');
      document.documentElement.classList.add('gradients-enabled');
      document.documentElement.classList.add('bg-animations');
    } else {
      document.documentElement.classList.remove('glassmorphism');
      document.documentElement.classList.remove('gradients-enabled');
      document.documentElement.classList.remove('bg-animations');
    }
    localStorage.setItem('glassmorphism', String(glassmorphism));
  }, [glassmorphism]);

  const [sounds, setSounds] = useState<boolean>(() => getSoundsEnabled());
  const [volume, setVolume] = useState<number>(() => getGlobalVolume());

  useEffect(() => {
    setSoundsEnabled(sounds);
  }, [sounds]);

  useEffect(() => {
    setGlobalVolume(volume);
  }, [volume]);

  const prevLocationKey = useRef(location.pathname + location.search);
  useEffect(() => {
    const currentKey = location.pathname + location.search;
    if (prevLocationKey.current !== currentKey) {
      playClick();
    }
    prevLocationKey.current = currentKey;
    // Fecha a gaveta automaticamente ao navegar e volta ao topo no celular.
    fecharGaveta();
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTop = 0;
    }
  }, [location.pathname, location.search, fecharGaveta]);

  const getLinkClass = (to: string, isFile = true) => {
    const [path, search] = to.split('?');
    const pathMatches = location.pathname === path;
    const baseClass = isFile ? 'tree-node tree-file' : 'tree-node';
    if (!pathMatches) return baseClass;

    const searchParams = new URLSearchParams(location.search);
    const currentAba = searchParams.get('aba');
    const targetParams = new URLSearchParams(search);
    const targetAba = targetParams.get('aba');

    let isMainActive = false;
    if (!targetAba) {
      isMainActive = !currentAba;
    } else {
      if (currentAba === targetAba) {
        isMainActive = true;
      } else if (!currentAba) {
        if (path === '/elenco' && targetAba === 'jogadores') isMainActive = true;
        else if (path === '/transferencias' && targetAba === 'comprar') isMainActive = true;
        else if (path === '/financas' && targetAba === 'geral') isMainActive = true;
        else if (path === '/calendario' && targetAba === 'calendario') isMainActive = true;
        else if (path === '/carreira' && targetAba === 'geral') isMainActive = true;
      }
    }

    if (isMainActive) {
      return `${baseClass} active`;
    } else {
      return `${baseClass} active-context`;
    }
  };

  // Simulação de passagem de tempo do modo carreira (barra de progresso + botão parar).
  const avancoProgresso = useAvancoStore((s) => s.progresso);
  const avancoRodando = useAvancoStore((s) => s.rodando);
  const pararAvanco = useAvancoStore((s) => s.parar);

  const prevAvancoRodando = useRef(avancoRodando);
  useEffect(() => {
    if (prevAvancoRodando.current && !avancoRodando) {
      playSuccess();
    }
    prevAvancoRodando.current = avancoRodando;
  }, [avancoRodando]);

  const naoLidas = useMemo(() => mensagens.filter((m) => !m.lida).length, [mensagens]);

  const teamVars = time
    ? ({ '--team-1': time.corPrimaria, '--team-2': time.corSecundaria } as React.CSSProperties)
    : undefined;

  // Compute orb colors from team primary/secondary (pick a visible color, avoid very dark ones)
  const orbColors = useMemo(() => {
    if (!time) return null;
    // Parse hex to RGB
    const hexToRgb = (hex: string): [number, number, number] | null => {
      const m = hex.replace('#', '').match(/^([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i);
      if (!m) return null;
      return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
    };
    // Perceived luminance (0-255 range)
    const luminance = (r: number, g: number, b: number) => r * 0.299 + g * 0.587 + b * 0.114;
    const rgb1 = hexToRgb(time.corPrimaria);
    const rgb2 = hexToRgb(time.corSecundaria);
    if (!rgb1 || !rgb2) return null;
    // Use primary color unless it's too dark (lum < 40), then use secondary
    const mainRgb = luminance(...rgb1) < 40 ? rgb2 : rgb1;
    const altRgb = luminance(...rgb1) < 40 ? rgb1 : rgb2;
    // Complementary orb: mix the alt color toward a brighter purple/teal
    const compRgb: [number, number, number] = [
      Math.round(altRgb[0] * 0.5 + 139 * 0.5),
      Math.round(altRgb[1] * 0.5 + 92 * 0.5),
      Math.round(altRgb[2] * 0.5 + 246 * 0.5),
    ];
    return {
      orb1: `${mainRgb[0]}, ${mainRgb[1]}, ${mainRgb[2]}`,
      orb2: `${compRgb[0]}, ${compRgb[1]}, ${compRgb[2]}`,
      orb3: `${altRgb[0]}, ${altRgb[1]}, ${altRgb[2]}`,
    };
  }, [time]);

  // Set orb CSS variables on the root element
  useEffect(() => {
    const root = document.documentElement;
    if (orbColors) {
      root.style.setProperty('--orb-color-1', orbColors.orb1);
      root.style.setProperty('--orb-color-2', orbColors.orb2);
      root.style.setProperty('--orb-color-3', orbColors.orb3);
    } else {
      root.style.removeProperty('--orb-color-1');
      root.style.removeProperty('--orb-color-2');
      root.style.removeProperty('--orb-color-3');
    }
  }, [orbColors]);

  // Próximo jogo do usuário — inclui jogos ATRASADOS (data <= hoje) que não foram jogados ao vivo,
  // para o técnico sempre conseguir entrar na partida e a temporada nunca ficar presa num jogo do usuário.
  const proximoJogo = useMemo(() => {
    if (!timeUsuarioId) return null;
    return (
      partidas
        .filter((p) => !p.jogada && !p.bye && p.data)
        .filter((p) => p.mandanteId === timeUsuarioId || p.visitanteId === timeUsuarioId)
        .sort((a, b) => (a.data! < b.data! ? -1 : 1))[0] ?? null
    );
  }, [partidas, timeUsuarioId, dataAtual]);

  // "Jogar agora" quando o jogo é hoje OU ficou atrasado (data <= hoje).
  const jogoHoje = !!proximoJogo?.data && proximoJogo.data <= dataAtual;

  // Temporada pronta para finalizar: OU todos os jogos foram disputados, OU o tempo chegou no
  // ÚLTIMO DIA DO ANO (31/Dez) e não há mais jogo do usuário pendente hoje — o tempo nunca
  // cruza para janeiro (isso é a próxima temporada). Evita ficar preso após um jogo de 31/Dez.
  const chegouFimDoAno = !!dataAtual && dataAtual >= `${temporadaAtual}-12-31`;
  const seasonFinalizada = partidas.length > 0 && (partidas.every((p) => p.jogada) || (chegouFimDoAno && !jogoHoje));

  // Partida ATUAL + próximos 3 compromissos (faixa do header): jogos reais + PREVISÕES de fases
  // futuras ainda não geradas (mata-mata) — assim, quando não há jogo agendado mas o time avançaria,
  // o header ainda mostra o que vem por aí.
  const compromissos = useMemo(() => {
    if (!timeUsuarioId) return [] as Array<
      | { tipo: 'jogo'; data: string; partida: typeof partidas[number]; adv: typeof times[number] | null; liga: typeof ligas[number] | null; casa: boolean }
      | { tipo: 'previsao'; data: string; faseNome: string; ligaNome: string }
    >;
    const jogos = partidas
      .filter((p) => !p.jogada && !p.bye && p.data && (p.mandanteId === timeUsuarioId || p.visitanteId === timeUsuarioId))
      .map((p) => {
        const casa = p.mandanteId === timeUsuarioId;
        const advId = casa ? p.visitanteId : p.mandanteId;
        // Busca em clubes E seleções para suportar amistosos de seleção
        const adv = times.find((t) => t.id === advId) ?? selecoes.find((s) => s.id === advId) ?? null;
        const liga = ligas.find((l) => l.id === p.ligaId) ?? null;
        return { tipo: 'jogo' as const, data: p.data!, partida: p, adv, liga, casa };
      });
    const prev = preverFasesFuturas(ligas, partidas, times, timeUsuarioId, dataAtual)
      .map((pv) => ({ tipo: 'previsao' as const, data: pv.data, faseNome: pv.faseNome, ligaNome: pv.ligaNome }));
    return [...jogos, ...prev].sort((a, b) => (a.data < b.data ? -1 : 1)).slice(0, 4);
  }, [partidas, timeUsuarioId, times, selecoes, ligas, dataAtual]);

  // Registro da temporada (V-E-D) e confiança derivada
  const registro = useMemo(() => {
    if (!timeUsuarioId) return { v: 0, e: 0, d: 0 };
    let v = 0, e = 0, d = 0;
    for (const p of partidas) {
      if (!p.jogada || p.bye || p.golsMandante == null || p.golsVisitante == null) continue;
      const meu = p.mandanteId === timeUsuarioId ? p.golsMandante : p.visitanteId === timeUsuarioId ? p.golsVisitante : null;
      if (meu === null) continue;
      const adv = p.mandanteId === timeUsuarioId ? p.golsVisitante : p.golsMandante;
      if (meu > adv) v++;
      else if (meu < adv) d++;
      else e++;
    }
    return { v, e, d };
  }, [partidas, timeUsuarioId]);

  const confDiretoria = useMemo(() => {
    const base = 55 + registro.v * 4 + registro.e - registro.d * 4 + ((time?.saldo ?? 0) > 0 ? 8 : -12);
    return Math.max(5, Math.min(98, base));
  }, [registro, time?.saldo]);
  const confTorcida = useMemo(() => {
    const base = 52 + registro.v * 5 - registro.d * 5;
    return Math.max(5, Math.min(98, base));
  }, [registro]);

  // Simula a temporada em blocos (~25ms/quadro), cedendo ao navegador entre eles para não travar
  // mesmo com bases grandes (centenas de clubes) — com barra de progresso.
  const handleSimular = async () => {
    setSimulando(true);
    const total = simularTemporadaIniciar();
    setSimProgresso({ feito: 0, total });
    try {
      let r = { done: total === 0, jogados: 0, total };
      while (!r.done) {
        const t0 = performance.now();
        do { r = simularTemporadaPasso(); } while (!r.done && performance.now() - t0 < 25);
        setSimProgresso({ feito: r.jogados, total: r.total });
        await new Promise((res) => setTimeout(res, 0)); // rAF não dispara em aba oculta
      }
      simularTemporadaFinalizar();
    } finally {
      setSimProgresso(null);
      setSimulando(false);
    }
  };

  /**
   * Simula MÚLTIPLAS temporadas automaticamente (modo espectador).
   * Loop: simular jogos da temporada → avançar temporada → repetir até a temporada alvo.
   */
  const handleSimularAteTemporada = async () => {
    const alvo = parseInt(temporadaAlvo, 10);
    if (isNaN(alvo) || alvo <= temporadaAtual) return;

    setSimulando(true);
    setMultiSimCancelado(false);
    const totalTemporadas = alvo - temporadaAtual;
    setMultiSimProg({ temporadaAtual, temporadaAlvo: alvo, feito: 0, total: totalTemporadas });

    try {
      let temporadasFeitas = 0;

      while (temporadasFeitas < totalTemporadas) {
        // Checa cancelamento (via ref indireta pelo state)
        if ((document.getElementById('__multi-sim-cancel') as HTMLInputElement)?.value === '1') break;

        const state = useGameStore.getState();
        const allPlayed = state.partidas.length > 0 && state.partidas.every((p) => p.jogada);

        if (!allPlayed) {
          // Simula os jogos da temporada atual (incremental com barra de progresso)
          const total = simularTemporadaIniciar();
          setSimProgresso({ feito: 0, total });
          let r = { done: total === 0, jogados: 0, total };
          while (!r.done) {
            if ((document.getElementById('__multi-sim-cancel') as HTMLInputElement)?.value === '1') {
              simularTemporadaFinalizar();
              setSimProgresso(null);
              setMultiSimProg(null);
              setSimulando(false);
              return;
            }
            const t0 = performance.now();
            do { r = simularTemporadaPasso(); } while (!r.done && performance.now() - t0 < 25);
            setSimProgresso({ feito: r.jogados, total: r.total });
            await new Promise((res) => setTimeout(res, 0)); // rAF não dispara em aba oculta
          }
          simularTemporadaFinalizar();
          setSimProgresso(null);
        }

        // Avança para a próxima temporada
        avancarTemporadaEspectador();
        temporadasFeitas++;
        const novaTemporada = useGameStore.getState().temporadaAtual;
        setMultiSimProg({ temporadaAtual: novaTemporada, temporadaAlvo: alvo, feito: temporadasFeitas, total: totalTemporadas });

        // Yield para o navegador atualizar a UI
        await new Promise((res) => setTimeout(res, 0)); // rAF não dispara em aba oculta
      }
    } finally {
      setSimProgresso(null);
      setMultiSimProg(null);
      setSimulando(false);
    }
  };

  const handleContinuar = () => {
    if (seasonFinalizada) navigate('/fim-temporada');
    else if (jogoHoje) navigate('/partida');
    else if (!avancoRodando) avancarComProgresso(null);
  };

  const showNav = !!(timeUsuarioId || modoEspectador);

  const titulo = TITULOS[location.pathname] ?? 'Pro Manager';
  const dica = DICAS[(new Date(dataAtual + 'T12:00:00').getDate() + temporadaAtual) % DICAS.length];
  const dataCurta = dataAtual ? dataAtual.split('-').reverse().slice(0, 2).join('/') : '—';

  const propostasCount = useMemo(() => {
    if (!time || modoEspectador) return 0;
    const ids = new Set([
      ...time.jogadores.map((j) => j.id),
      ...(time.base ?? []).map((j) => j.id),
    ]);
    return propostasRecebidas.filter((p) => ids.has(p.jogadorId)).length;
  }, [propostasRecebidas, time, modoEspectador]);

  // Fração de progresso unificada para a linha do topo e o anel do botão central.
  const fracaoProgresso = useMemo(() => {
    if (avancoProgresso && avancoProgresso.total > 0) {
      return Math.min(1, avancoProgresso.feito / avancoProgresso.total);
    }
    if (multiSimProg && multiSimProg.total > 0) {
      return Math.min(1, multiSimProg.feito / multiSimProg.total);
    }
    if (simProgresso && simProgresso.total > 0) {
      return Math.min(1, simProgresso.feito / simProgresso.total);
    }
    return null;
  }, [avancoProgresso, simProgresso, multiSimProg]);

  // Destinos e subdestinos da barra inferior mobile (máx. 6 destinos + botão central Próximo Jogo).
  const currentAba = new URLSearchParams(location.search).get('aba');
  const currentTipo = new URLSearchParams(location.search).get('tipo');
  const path = location.pathname;

  const destinosMobile = useMemo<DestinoInferior[]>(() => {
    if (!showNav) return [];

    if (modoEspectador) {
      return [
        {
          chave: 'inicio',
          rotulo: 'Painel',
          icone: 'inicio',
          ativo: path === '/escritorio',
          aoTocar: () => navigate('/escritorio'),
        },
        {
          chave: 'ligas',
          rotulo: 'Ligas',
          icone: 'ligas',
          ativo: path === '/tabela',
          aoTocar: () => navigate('/tabela'),
        },
        {
          chave: 'agenda',
          rotulo: 'Agenda',
          icone: 'calendario',
          ativo: path === '/calendario',
          aoTocar: () => navigate('/calendario?aba=calendario'),
          subdestinos: [
            {
              chave: 'calendario',
              rotulo: 'Calendário',
              ativo: path === '/calendario' && (!currentAba || currentAba === 'calendario'),
              aoTocar: () => navigate('/calendario?aba=calendario'),
            },
            {
              chave: 'jogos',
              rotulo: 'Jogos',
              ativo: path === '/calendario' && currentAba === 'jogos',
              aoTocar: () => navigate('/calendario?aba=jogos'),
            },
          ],
        },
        {
          chave: 'ranking',
          rotulo: 'Ranking',
          icone: 'ranking',
          ativo: path === '/ranking' || path === '/historico',
          aoTocar: () => navigate('/ranking'),
          subdestinos: [
            {
              chave: 'clubes',
              rotulo: 'Clubes',
              ativo: path === '/ranking' && currentTipo !== 'selecoes',
              aoTocar: () => navigate('/ranking?tipo=clubes'),
            },
            {
              chave: 'selecoes',
              rotulo: 'Seleções',
              ativo: path === '/ranking' && currentTipo === 'selecoes',
              aoTocar: () => navigate('/ranking?tipo=selecoes'),
            },
            {
              chave: 'historico',
              rotulo: 'Histórico',
              ativo: path === '/historico',
              aoTocar: () => navigate('/historico'),
            },
          ],
        },
      ];
    }

    const elencoSubs = comandaSelecao
      ? [
          {
            chave: 'selecao',
            rotulo: 'Convocar',
            ativo: path === '/selecao',
            aoTocar: () => navigate('/selecao'),
          },
          {
            chave: 'jogadores',
            rotulo: 'Jogadores',
            ativo: path === '/elenco' && (!currentAba || currentAba === 'jogadores'),
            aoTocar: () => navigate('/elenco?aba=jogadores'),
          },
          {
            chave: 'taticas',
            rotulo: 'Táticas',
            ativo: path === '/elenco' && currentAba === 'taticas',
            aoTocar: () => navigate('/elenco?aba=taticas'),
          },
          {
            chave: 'jogadas',
            rotulo: 'Jogadas',
            ativo: path === '/elenco' && currentAba === 'jogadas',
            aoTocar: () => navigate('/elenco?aba=jogadas'),
          },
        ]
      : [
          {
            chave: 'jogadores',
            rotulo: 'Jogadores',
            ativo: path === '/elenco' && (!currentAba || currentAba === 'jogadores'),
            aoTocar: () => navigate('/elenco?aba=jogadores'),
          },
          {
            chave: 'taticas',
            rotulo: 'Táticas',
            ativo: path === '/elenco' && currentAba === 'taticas',
            aoTocar: () => navigate('/elenco?aba=taticas'),
          },
          {
            chave: 'jogadas',
            rotulo: 'Jogadas',
            ativo: path === '/elenco' && currentAba === 'jogadas',
            aoTocar: () => navigate('/elenco?aba=jogadas'),
          },
          {
            chave: 'base',
            rotulo: 'Base',
            ativo: path === '/elenco' && currentAba === 'base',
            aoTocar: () => navigate('/elenco?aba=base'),
          },
        ];

    const clubeSubs = comandaSelecao
      ? [
          {
            chave: 'carreira',
            rotulo: 'Perfil',
            ativo: path === '/carreira' && (!currentAba || currentAba === 'geral'),
            aoTocar: () => navigate('/carreira?aba=geral'),
          },
          {
            chave: 'trofeus',
            rotulo: 'Troféus',
            ativo: path === '/carreira' && currentAba === 'trofeus',
            aoTocar: () => navigate('/carreira?aba=trofeus'),
          },
          {
            chave: 'interessados',
            rotulo: 'Ofertas',
            ativo: path === '/interessados',
            aoTocar: () => navigate('/interessados'),
          },
        ]
      : [
          {
            chave: 'financas',
            rotulo: 'Finanças',
            ativo: path === '/financas' && (!currentAba || currentAba === 'geral'),
            aoTocar: () => navigate('/financas?aba=geral'),
          },
          {
            chave: 'folha',
            rotulo: 'Folha',
            ativo: path === '/financas' && currentAba === 'folha',
            aoTocar: () => navigate('/financas?aba=folha'),
          },
          {
            chave: 'carreira',
            rotulo: 'Carreira',
            ativo: path === '/carreira',
            aoTocar: () => navigate('/carreira?aba=geral'),
          },
          {
            chave: 'interessados',
            rotulo: 'Ofertas',
            ativo: path === '/interessados',
            aoTocar: () => navigate('/interessados'),
          },
        ];

    return [
      {
        chave: 'inicio',
        rotulo: 'Painel',
        icone: 'inicio',
        ativo: path === '/escritorio',
        aoTocar: () => navigate('/escritorio'),
      },
      {
        chave: 'elenco',
        rotulo: 'Elenco',
        icone: 'elenco',
        ativo: path === '/elenco' || path === '/selecao',
        aoTocar: () => navigate(comandaSelecao ? '/selecao' : '/elenco?aba=jogadores'),
        subdestinos: elencoSubs,
      },
      {
        chave: 'mercado',
        rotulo: 'Mercado',
        icone: 'mercado',
        ativo: path === '/transferencias',
        selo: propostasCount,
        aoTocar: () => navigate('/transferencias?aba=comprar'),
        subdestinos: [
          {
            chave: 'comprar',
            rotulo: 'Comprar',
            ativo: path === '/transferencias' && (!currentAba || currentAba === 'comprar'),
            aoTocar: () => navigate('/transferencias?aba=comprar'),
          },
          {
            chave: 'agentes',
            rotulo: 'Livres',
            ativo: path === '/transferencias' && currentAba === 'agentes',
            aoTocar: () => navigate('/transferencias?aba=agentes'),
          },
          {
            chave: 'vender',
            rotulo: 'Vender',
            ativo: path === '/transferencias' && currentAba === 'vender',
            aoTocar: () => navigate('/transferencias?aba=vender'),
          },
          {
            chave: 'propostas',
            rotulo: 'Propostas',
            ativo: path === '/transferencias' && currentAba === 'propostas',
            selo: propostasCount,
            aoTocar: () => navigate('/transferencias?aba=propostas'),
          },
          {
            chave: 'movimentacoes',
            rotulo: 'Mov.',
            ativo: path === '/transferencias' && currentAba === 'movimentacoes',
            aoTocar: () => navigate('/transferencias?aba=movimentacoes'),
          },
        ],
      },
      {
        chave: 'ligas',
        rotulo: 'Ligas',
        icone: 'ligas',
        ativo: path === '/tabela' || path === '/calendario' || path === '/ranking' || path === '/historico',
        aoTocar: () => navigate('/tabela'),
        subdestinos: [
          {
            chave: 'tabela',
            rotulo: 'Tabelas',
            ativo: path === '/tabela',
            aoTocar: () => navigate('/tabela'),
          },
          {
            chave: 'calendario',
            rotulo: 'Agenda',
            ativo: path === '/calendario' && (!currentAba || currentAba === 'calendario'),
            aoTocar: () => navigate('/calendario?aba=calendario'),
          },
          {
            chave: 'jogos',
            rotulo: 'Jogos',
            ativo: path === '/calendario' && currentAba === 'jogos',
            aoTocar: () => navigate('/calendario?aba=jogos'),
          },
          {
            chave: 'ranking',
            rotulo: 'Ranking',
            ativo: path === '/ranking',
            aoTocar: () => navigate('/ranking'),
          },
          {
            chave: 'historico',
            rotulo: 'Histórico',
            ativo: path === '/historico',
            aoTocar: () => navigate('/historico'),
          },
        ],
      },
      {
        chave: 'clube',
        rotulo: 'Clube',
        icone: 'clube',
        ativo: path === '/financas' || path === '/carreira' || path === '/interessados',
        aoTocar: () => navigate(comandaSelecao ? '/carreira?aba=geral' : '/financas?aba=geral'),
        subdestinos: clubeSubs,
      },
      {
        chave: 'inbox',
        rotulo: 'Inbox',
        icone: 'inbox',
        ativo: path === '/inbox',
        selo: naoLidas,
        aoTocar: () => navigate('/inbox'),
      },
    ];
  }, [showNav, modoEspectador, comandaSelecao, path, currentAba, currentTipo, naoLidas, propostasCount, navigate]);

  const acaoCentralMobile = useMemo<AcaoCentral | undefined>(() => {
    if (!showNav) return undefined;

    if (modoEspectador) {
      if (simulando) {
        return {
          rotulo: fracaoProgresso !== null ? `${Math.round(fracaoProgresso * 100)}%` : 'Simulando',
          icone: 'carregando',
          nomeAcessivel: 'Simulação em andamento',
          variante: 'ocupado',
          progresso: fracaoProgresso ?? 0.25,
          aoTocar: () => setSimFolhaAberta(true),
        };
      }
      if (seasonFinalizada) {
        return {
          rotulo: 'Próx. Ano',
          icone: 'ligas',
          nomeAcessivel: 'Avançar para a próxima temporada',
          variante: 'fim',
          progresso: null,
          aoTocar: () => avancarTemporadaEspectador(),
        };
      }
      return {
        rotulo: 'Simular',
        icone: 'proximo',
        nomeAcessivel: 'Opções de simulação',
        variante: 'padrao',
        progresso: null,
        aoTocar: () => setSimFolhaAberta(true),
      };
    }

    if (avancoRodando) {
      return {
        rotulo: fracaoProgresso !== null ? `${Math.round(fracaoProgresso * 100)}%` : 'Parar',
        icone: 'parar',
        nomeAcessivel: 'Parar avanço de dias',
        titulo: 'Toque para interromper o avanço',
        variante: 'ocupado',
        progresso: fracaoProgresso ?? 0.15,
        girar: false,
        aoTocar: () => pararAvanco(),
      };
    }
    if (seasonFinalizada) {
      return {
        rotulo: 'Fim Temp.',
        icone: 'ligas',
        nomeAcessivel: 'Terminar Temporada',
        variante: 'fim',
        progresso: null,
        aoTocar: () => navigate('/fim-temporada'),
      };
    }
    if (jogoHoje) {
      return {
        rotulo: 'Jogar!',
        icone: 'jogar',
        nomeAcessivel: 'Ir para a Partida',
        variante: 'jogo',
        progresso: null,
        aoTocar: () => navigate('/partida'),
      };
    }
    return {
      rotulo: 'Próx. Jogo',
      icone: 'proximo',
      nomeAcessivel: 'Avançar até o próximo jogo',
      desabilitado: partidas.length === 0,
      variante: 'padrao',
      progresso: null,
      aoTocar: () => {
        if (!avancoRodando) void avancarComProgresso(null);
      },
    };
  }, [
    showNav,
    modoEspectador,
    simulando,
    seasonFinalizada,
    jogoHoje,
    avancoRodando,
    fracaoProgresso,
    partidas.length,
    avancarTemporadaEspectador,
    pararAvanco,
    navigate,
  ]);

  const proxCompromisso = compromissos[0] ?? null;

  return (
    <div className={estreita ? 'app movel' : 'app'} style={teamVars}>
      {/* Background animation layer (orbs) */}
      <div className="bg-anim-layer"><div className="bg-orb" /></div>

      {/* Overlay (mobile drawer backdrop) */}
      {estreita && <Veu visivel={gavetaAberta} aoTocar={fecharGaveta} />}

      {/* Sidebar Navigation (desktop fixo; mobile gaveta deslizante com swipe) */}
      <aside
        id="gaveta-menu"
        className={`sidebar${estreita ? ' gaveta' : ''}${estreita && gavetaAberta ? ' aberta' : ''}`}
        aria-label={estreita ? 'Menu principal' : undefined}
        onTouchStart={estreita ? gavetaTouchStart : undefined}
        onTouchEnd={estreita ? gavetaTouchEnd : undefined}
      >
        {/* Coluna 2: Explorer de Tópicos */}
        <div className="sidebar-explorer">
          {/* Logo / clube */}
          <div className="sidebar-logo">
            {time ? (
              <>
                <Escudo src={time.escudo} nome={time.nome} cor1={time.corPrimaria} cor2={time.corSecundaria} />
                <span className="logo-text">{time.nome}</span>
              </>
            ) : (
              <>
                <span className="logo-icon">⚽</span>
                <span className="logo-text">PRO MANAGER</span>
              </>
            )}
            {estreita && (
              <button
                type="button"
                className="botao-icone gaveta-fechar"
                onClick={fecharGaveta}
                aria-label="Fechar menu"
              >
                <Icone nome="fechar" tamanho={18} />
              </button>
            )}
          </div>

          <div className="explorer-tree">
            {/* Se o jogo não iniciou, mostrar apenas Início/Tutorial/Editor */}
            {!showNav ? (
              <>
                <NavLink to="/" end className={getLinkClass('/', false)}>
                  🏠 Início
                </NavLink>
                <NavLink to="/tutorial" className={getLinkClass('/tutorial', false)}>
                  📖 Tutorial
                </NavLink>
                <NavLink to="/editor" className={getLinkClass('/editor', false)}>
                  🛠️ Editor DB
                </NavLink>
                <div 
                  className="tree-node theme-switch" 
                  onClick={() => setAnimations((a) => !a)} 
                  style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
                >
                  <span>✨ Animações</span>
                  <span className="theme-toggle-label" style={{ fontSize: '0.72rem', opacity: 0.7, fontWeight: 700 }}>
                    {animations ? 'ATIVAS' : 'INATIVAS'}
                  </span>
                </div>
                <div 
                  className="tree-node" 
                  onClick={() => setSounds((s) => !s)} 
                  style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: 'none', paddingTop: 0 }}
                >
                  <span>🔊 Sons</span>
                  <span className="theme-toggle-label" style={{ fontSize: '0.72rem', opacity: 0.7, fontWeight: 700 }}>
                    {sounds ? 'ATIVOS' : 'INATIVOS'}
                  </span>
                </div>
                {sounds && (
                  <div className="tree-node" style={{ borderTop: 'none', paddingTop: 0, display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: '0.2rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.65rem', opacity: 0.7, fontWeight: 700 }}>
                      <span>🎚️ Volume</span>
                      <span>{Math.round(volume * 100)}%</span>
                    </div>
                    <input 
                      type="range" 
                      min="0" 
                      max="1" 
                      step="0.01" 
                      value={volume} 
                      onChange={(e) => setVolume(parseFloat(e.target.value))}
                      style={{ width: '100%', accentColor: 'var(--primary)', height: '4px', cursor: 'pointer', border: 'none' }}
                    />
                  </div>
                )}
                <div 
                  className="tree-node" 
                  onClick={() => setGlassmorphism((g) => !g)} 
                  style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: 'none', paddingTop: 0 }}
                >
                  <span>🔮 Glassmorphism</span>
                  <span className="theme-toggle-label" style={{ fontSize: '0.72rem', opacity: 0.7, fontWeight: 700 }}>
                    {glassmorphism ? 'ATIVO' : 'INATIVO'}
                  </span>
                </div>
                {pwa.disponivel && (
                  <div
                    className="tree-node pwa-install-node"
                    onClick={() => { void pwa.instalar(); fecharGaveta(); }}
                    style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--primary)', fontWeight: 700 }}
                  >
                    <span>📲 Instalar App</span>
                    <span className="theme-toggle-label">PWA</span>
                  </div>
                )}
              </>
            ) : (
              <>
                {/* 🏢 MEU CLUBE / 🏳️ MINHA SELEÇÃO */}
                <div className="tree-folder">{comandaSelecao ? '🏳️ Minha Seleção' : '🏢 Meu Clube'}</div>
                {comandaSelecao && (
                  <NavLink to="/selecao" className={getLinkClass('/selecao')}>
                    🎽 Convocação
                  </NavLink>
                )}
                <NavLink to="/escritorio" className={getLinkClass('/escritorio')}>
                  📊 Painel
                </NavLink>
                {!modoEspectador && (
                  <>
                    <NavLink to="/inbox" className={getLinkClass('/inbox')}>
                      ✉️ Inbox
                      {naoLidas > 0 && <span className="nav-badge">{naoLidas > 99 ? '99+' : naoLidas}</span>}
                    </NavLink>
                    <NavLink to="/elenco?aba=jogadores" className={getLinkClass('/elenco?aba=jogadores')}>
                      📋 Jogadores
                    </NavLink>
                    <NavLink to="/elenco?aba=taticas" className={getLinkClass('/elenco?aba=taticas')}>
                      ♟️ Táticas
                    </NavLink>
                    <NavLink to="/elenco?aba=jogadas" className={getLinkClass('/elenco?aba=jogadas')}>
                      📖 Jogadas
                    </NavLink>
                    {!comandaSelecao && (
                      <>
                        <NavLink to="/elenco?aba=base" className={getLinkClass('/elenco?aba=base')}>
                          🌱 Base
                        </NavLink>
                        <NavLink to="/financas?aba=geral" className={getLinkClass('/financas?aba=geral')}>
                          📊 Finanças
                        </NavLink>
                        <NavLink to="/financas?aba=folha" className={getLinkClass('/financas?aba=folha')}>
                          🎽 Folha Salarial
                        </NavLink>
                      </>
                    )}
                  </>
                )}

                {/* 🔄 MERCADO */}
                {!modoEspectador && (
                  <>
                    <div className="tree-folder">🔄 Mercado</div>
                    <NavLink to="/transferencias?aba=comprar" className={getLinkClass('/transferencias?aba=comprar')}>
                      🔍 Comprar
                    </NavLink>
                    <NavLink to="/transferencias?aba=agentes" className={getLinkClass('/transferencias?aba=agentes')}>
                      🖊️ Livres
                    </NavLink>
                    <NavLink to="/transferencias?aba=vender" className={getLinkClass('/transferencias?aba=vender')}>
                      💰 Vender
                    </NavLink>
                    <NavLink to="/transferencias?aba=propostas" className={getLinkClass('/transferencias?aba=propostas')}>
                      📩 Propostas
                    </NavLink>
                    <NavLink to="/transferencias?aba=movimentacoes" className={getLinkClass('/transferencias?aba=movimentacoes')}>
                      🔄 Movimentações
                    </NavLink>
                  </>
                )}

                {/* 🌎 MUNDO */}
                <div className="tree-folder">🌎 Mundo</div>
                <NavLink to="/tabela" className={getLinkClass('/tabela')}>
                  🏆 Competições
                </NavLink>
                <NavLink to="/calendario?aba=calendario" className={getLinkClass('/calendario?aba=calendario')}>
                  📅 Calendário
                </NavLink>
                <NavLink to="/calendario?aba=jogos" className={getLinkClass('/calendario?aba=jogos')}>
                  📋 Jogos
                </NavLink>
                <NavLink to="/ranking" className={getLinkClass('/ranking')}>
                  🏅 Ranking
                </NavLink>
                <NavLink to="/historico" className={getLinkClass('/historico')}>
                  📚 Histórico
                </NavLink>

                {/* 👔 CARREIRA */}
                <div className="tree-folder">👔 Carreira</div>
                <NavLink to="/carreira?aba=geral" className={getLinkClass('/carreira?aba=geral')}>
                  👤 Perfil
                </NavLink>
                <NavLink to="/carreira?aba=historico" className={getLinkClass('/carreira?aba=historico')}>
                  🕑 Linha do Tempo
                </NavLink>
                <NavLink to="/carreira?aba=trofeus" className={getLinkClass('/carreira?aba=trofeus')}>
                  🏆 Troféus
                </NavLink>
                {!modoEspectador && (
                  <NavLink to="/interessados" className={getLinkClass('/interessados')}>
                    📨 Propostas Clubes
                  </NavLink>
                )}

                {/* ⚙️ SISTEMA */}
                <div className="tree-folder">⚙️ Sistema</div>
                <NavLink to="/" end className={getLinkClass('/')}>
                  🏠 Menu Inicial
                </NavLink>
                <NavLink to="/tutorial" className={getLinkClass('/tutorial')}>
                  📖 Tutorial
                </NavLink>
                <NavLink to="/editor" className={getLinkClass('/editor')}>
                  🛠️ Editor DB
                </NavLink>
                <div 
                  className="tree-node tree-file theme-switch" 
                  onClick={() => setAnimations((a) => !a)} 
                  style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
                >
                  <span>✨ Animações</span>
                  <span className="theme-toggle-label" style={{ fontSize: '0.72rem', opacity: 0.7, fontWeight: 700 }}>
                    {animations ? 'ATIVAS' : 'INATIVAS'}
                  </span>
                </div>
                <div 
                  className="tree-node tree-file" 
                  onClick={() => setSounds((s) => !s)} 
                  style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: 'none', paddingTop: 0 }}
                >
                  <span>🔊 Sons</span>
                  <span className="theme-toggle-label" style={{ fontSize: '0.72rem', opacity: 0.7, fontWeight: 700 }}>
                    {sounds ? 'ATIVOS' : 'INATIVOS'}
                  </span>
                </div>
                {sounds && (
                  <div className="tree-node tree-file" style={{ borderTop: 'none', paddingTop: 0, display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: '0.2rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.65rem', opacity: 0.7, fontWeight: 700 }}>
                      <span>🎚️ Volume</span>
                      <span>{Math.round(volume * 100)}%</span>
                    </div>
                    <input 
                      type="range" 
                      min="0" 
                      max="1" 
                      step="0.01" 
                      value={volume} 
                      onChange={(e) => setVolume(parseFloat(e.target.value))}
                      style={{ width: '100%', accentColor: 'var(--primary)', height: '4px', cursor: 'pointer', border: 'none' }}
                    />
                  </div>
                )}
                <div 
                  className="tree-node tree-file" 
                  onClick={() => setGlassmorphism((g) => !g)} 
                  style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: 'none', paddingTop: 0 }}
                >
                  <span>🔮 Glassmorphism</span>
                  <span className="theme-toggle-label" style={{ fontSize: '0.72rem', opacity: 0.7, fontWeight: 700 }}>
                    {glassmorphism ? 'ATIVO' : 'INATIVO'}
                  </span>
                </div>
                {pwa.disponivel && (
                  <div
                    className="tree-node tree-file pwa-install-node"
                    onClick={() => { void pwa.instalar(); fecharGaveta(); }}
                    style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--primary)', fontWeight: 700 }}
                  >
                    <span>📲 Instalar App</span>
                    <span className="theme-toggle-label">PWA</span>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Card do treinador/clube (carreira) */}
          {time && (
            <div className="manager-card">
              <div className="mc-head">
                <Escudo src={time.escudo} nome={time.nome} cor1={time.corPrimaria} cor2={time.corSecundaria} />
                <div>
                  <div className="mc-nome">{time.nome}</div>
                  <div className="mc-sub">{formatMoney(time.saldo)}</div>
                </div>
              </div>
              <div className="mc-stats">
                <div className="mc-stat">
                  <div className="label">🏆 Temp.</div>
                  <div className="value">{registro.v}-{registro.e}-{registro.d}</div>
                </div>
                <div className="mc-stat">
                  <div className="label">📅 Ano</div>
                  <div className="value">{temporadaAtual}</div>
                </div>
              </div>
              <div className="conf-row">
                <div className="conf-label"><span>Diretoria</span><b>{confDiretoria}%</b></div>
                <div className="conf-track"><div className="conf-fill" style={{ width: `${confDiretoria}%` }} /></div>
              </div>
              <div className="conf-row">
                <div className="conf-label"><span>Torcida</span><b>{confTorcida}%</b></div>
                <div className="conf-track"><div className="conf-fill" style={{ width: `${confTorcida}%`, background: '#38bdf8' }} /></div>
              </div>
            </div>
          )}

          {/* Spectator Info */}
          {modoEspectador && !time && (
            <div className="sidebar-club">
              <div className="sidebar-club-inner">
                <span style={{ fontSize: '1.25rem' }}>📺</span>
                <div>
                  <div className="sc-name">ESPECTADOR</div>
                  <div className="sc-balance">Modo Simulação</div>
                </div>
              </div>
            </div>
          )}

          {/* Sem Clube Info */}
          {!modoEspectador && !time && (
            <div className="sidebar-club">
              <div className="sidebar-club-inner">
                <span style={{ fontSize: '1.25rem' }}>💼</span>
                <div>
                  <div className="sc-name">SEM CLUBE</div>
                  <div className="sc-balance">Escolha Proposta</div>
                </div>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <div className="main-content">
        {/* Mobile Compact Header (abaixo de 1024px) */}
        {estreita && (
          <header className="barra-topo">
            <button
              type="button"
              className="botao-icone"
              onClick={abrirGaveta}
              aria-label="Abrir menu"
              aria-expanded={gavetaAberta}
              aria-controls="gaveta-menu"
            >
              <Icone nome="menu" tamanho={20} />
            </button>
            <div className="barra-topo-identidade">
              {time ? (
                <Escudo src={time.escudo} nome={time.nome} cor1={time.corPrimaria} cor2={time.corSecundaria} />
              ) : (
                <span className="barra-topo-emoji" aria-hidden="true">⚽</span>
              )}
              <div className="barra-topo-titulo">
                <h1>{titulo}</h1>
                <span>
                  {time
                    ? `${time.apelido || time.nome} · ${dataCurta} · ${formatMoney(time.saldo)}`
                    : modoEspectador
                      ? `Espectador · ${dataCurta} · T${temporadaAtual}`
                      : 'Pro Manager'}
                </span>
              </div>
            </div>
            {showNav && !modoEspectador && proxCompromisso?.tipo === 'jogo' && proxCompromisso.adv && (
              <button
                type="button"
                className={`barra-topo-prox${jogoHoje ? ' hoje' : ''}`}
                onClick={() => navigate(jogoHoje ? '/partida' : '/calendario?aba=jogos')}
                title={`Próximo: ${proxCompromisso.casa ? 'vs' : '@'} ${proxCompromisso.adv.nome}`}
              >
                <span className={`tb-fx-loc ${proxCompromisso.casa ? 'casa' : 'fora'}`}>
                  {proxCompromisso.casa ? 'C' : 'F'}
                </span>
                <Escudo
                  src={proxCompromisso.adv.escudo}
                  nome={proxCompromisso.adv.nome}
                  cor1={proxCompromisso.adv.corPrimaria}
                  cor2={proxCompromisso.adv.corSecundaria}
                />
                <span className="barra-topo-prox-txt">
                  {jogoHoje ? 'HOJE' : proxCompromisso.data.split('-').reverse().slice(0, 2).join('/')}
                </span>
              </button>
            )}
            {!showNav && path !== '/' && (
              <button
                type="button"
                className="botao-icone"
                onClick={() => navigate(-1)}
                aria-label="Voltar"
              >
                <Icone nome="voltar" tamanho={20} />
              </button>
            )}
            {fracaoProgresso !== null && (
              <div className="barra-topo-progresso" aria-hidden="true">
                <i style={{ transform: `scaleX(${fracaoProgresso})` }} />
              </div>
            )}
          </header>
        )}

        {/* Topbar estilo FootSim (somente desktop >= 1024px) */}
        {!estreita && showNav && (
          <div className="topbar-fs">
            <span className="tb-title">{titulo}</span>
            {!modoEspectador && compromissos.length > 0 ? (
              <div className="tb-fixtures" style={{ flex: '0 1 auto', minWidth: 0, maxWidth: '520px' }} title="Próximos compromissos">
                {compromissos.map((c, i) => {
                  if (c.tipo === 'previsao') {
                    return (
                      <span
                        key={`prev-${i}`}
                        className="tb-fixture prev"
                        title={`Previsão: ${c.faseNome} · ${c.ligaNome} (${formatDataLonga(c.data)})`}
                      >
                        <span className="tb-fx-when">{c.data.split('-').reverse().slice(0, 2).join('/')}</span>
                        <span className="tb-fx-loc prev">🔮</span>
                        <span className="tb-fx-body">
                          <span className="tb-fx-adv">{c.faseNome}</span>
                          <span className="tb-fx-liga">{c.ligaNome}</span>
                        </span>
                      </span>
                    );
                  }
                  const { partida: p, adv, liga, casa } = c;
                  if (!adv) return null;
                  const ehHoje = !!p.data && p.data <= dataAtual;
                  const quando = i === 0
                    ? (ehHoje ? 'AGORA' : 'PRÓXIMO')
                    : (p.data ? p.data.split('-').reverse().slice(0, 2).join('/') : '');
                  return (
                    <span
                      key={p.id}
                      className={`tb-fixture${i === 0 ? ' atual' : ''}`}
                      title={`${casa ? 'Casa vs' : 'Fora @'} ${adv.nome} — ${liga?.nome ?? ''}${p.data ? ` (${formatDataLonga(p.data)})` : ''}`}
                    >
                      <span className="tb-fx-when">{quando}</span>
                      <span className={`tb-fx-loc ${casa ? 'casa' : 'fora'}`}>{casa ? 'C' : 'F'}</span>
                      <Escudo src={adv.escudo} nome={adv.nome} cor1={adv.corPrimaria} cor2={adv.corSecundaria} />
                      <span className="tb-fx-body">
                        <span className="tb-fx-adv">{adv.apelido || adv.nome}</span>
                        <span className="tb-fx-liga">{liga?.nome ?? ''}</span>
                      </span>
                    </span>
                  );
                })}
              </div>
            ) : null}

            <span className="tb-spacer" />

            {!modoEspectador && (
              <div
                className="tb-search-container"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  width: '260px',
                  flexShrink: 0,
                  position: 'relative',
                  margin: '0 0.5rem',
                }}
              >
                <span
                  style={{
                    position: 'absolute',
                    left: '0.65rem',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    opacity: 0.5,
                    fontSize: '0.8rem',
                  }}
                >
                  🔍
                </span>
                <input
                  type="text"
                  placeholder="Buscar clubes, competições, jogadores..."
                  disabled
                  style={{
                    width: '100%',
                    padding: '0.35rem 0.5rem 0.35rem 1.7rem',
                    fontSize: '0.78rem',
                    background: 'var(--surface-2)',
                    border: '1px solid var(--border)',
                    borderRadius: '20px',
                    color: 'var(--text-secondary)',
                    outline: 'none',
                    cursor: 'not-allowed',
                  }}
                />
              </div>
            )}
            {!modoEspectador && (
              <>
                <span className="tb-sep" />
                <span className={`tb-item tb-money ${((time?.saldo ?? 0) < 0) ? 'neg' : ''}`}>
                  <span className="tb-ico">🏦</span>
                  {formatMoney(time?.saldo)}
                </span>
              </>
            )}
            <span className="tb-sep" />
            <span className="tb-item">
              <span className="tb-ico">📅</span>
              {formatDataLonga(dataAtual)}
            </span>
            {!modoEspectador && (
              <>
                <button
                  className={`tb-continue ${seasonFinalizada ? 'fim' : jogoHoje ? 'jogo' : ''}`}
                  onClick={handleContinuar}
                  disabled={partidas.length === 0 || avancoRodando}
                >
                  {seasonFinalizada ? '🏆 Terminar Temporada' : jogoHoje ? '▶ Ir para a Partida' : avancoRodando ? 'Avançando…' : 'Continuar'}
                </button>
              </>
            )}
            {modoEspectador && (
              <>
                <span className="tb-item">
                  <span className="tb-ico">⚽</span>
                  {partidas.filter((p) => p.jogada).length}/{partidas.length} jogos
                </span>
                <span className="tb-sep" />
                <span className="tb-item" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <input
                    type="number"
                    placeholder={`${temporadaAtual + 1}`}
                    value={temporadaAlvo}
                    onChange={(e) => setTemporadaAlvo(e.target.value)}
                    disabled={simulando}
                    min={temporadaAtual + 1}
                    style={{
                      width: '80px',
                      padding: '0.25rem 0.4rem',
                      fontSize: '0.8rem',
                      background: 'var(--surface-2)',
                      border: '1px solid var(--border)',
                      borderRadius: '6px',
                      color: 'var(--text)',
                      textAlign: 'center',
                    }}
                  />
                  <button
                    className="tb-continue"
                    onClick={handleSimularAteTemporada}
                    disabled={simulando || !temporadaAlvo || parseInt(temporadaAlvo, 10) <= temporadaAtual}
                    style={{ fontSize: '0.78rem', padding: '0.35rem 0.6rem', whiteSpace: 'nowrap' }}
                  >
                    🎯 Simular até
                  </button>
                </span>
                <span className="tb-sep" />
                {seasonFinalizada ? (
                  <button className="tb-continue jogo" onClick={avancarTemporadaEspectador} disabled={simulando}>
                    🏆 Próxima Temporada
                  </button>
                ) : (
                  <button className="tb-continue" onClick={handleSimular} disabled={simulando}>
                    {simulando ? 'Simulando…' : '⚡ Simular Temporada'}
                  </button>
                )}
              </>
            )}
          </div>
        )}

        {/* Hidden input for multi-sim cancellation signal */}
        <input type="hidden" id="__multi-sim-cancel" value={multiSimCancelado ? '1' : '0'} />

        {/* Barra de progresso da simulação MULTI-TEMPORADA (modo espectador) */}
        {multiSimProg && (
          <div className="sim-progress-bar" style={{ borderLeft: '4px solid var(--accent)' }}>
            <div className="sim-progress-head">
              <span>🎯 Simulando temporadas {multiSimProg.temporadaAtual - multiSimProg.feito + 1} → {multiSimProg.temporadaAlvo} (temporada {multiSimProg.temporadaAtual})</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <strong>{multiSimProg.feito}/{multiSimProg.total} temporadas</strong>
                <button className="tb-parar" onClick={() => setMultiSimCancelado(true)}>⏹ Parar</button>
              </span>
            </div>
            <div className="sim-progress-track">
              <div
                className="sim-progress-fill"
                style={{ width: `${multiSimProg.total > 0 ? Math.round((multiSimProg.feito / multiSimProg.total) * 100) : 100}%`, background: 'var(--accent)' }}
              />
            </div>
          </div>
        )}

        {/* Barra de progresso da simulação (modo espectador, bases grandes) */}
        {simProgresso && (
          <div className="sim-progress-bar">
            <div className="sim-progress-head">
              <span>⚡ Simulando temporada {temporadaAtual}…</span>
              <strong>{simProgresso.feito}/{simProgresso.total} jogos</strong>
            </div>
            <div className="sim-progress-track">
              <div
                className="sim-progress-fill"
                style={{ width: `${simProgresso.total > 0 ? Math.round((simProgresso.feito / simProgresso.total) * 100) : 100}%` }}
              />
            </div>
          </div>
        )}

        {/* Barra de progresso do avanço de tempo (modo carreira) — não trava a tela + botão parar */}
        {avancoProgresso && (
          <div className="sim-progress-bar">
            <div className="sim-progress-head">
              <span>⏩ Avançando o tempo…</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <strong>{avancoProgresso.feito}/{avancoProgresso.total} dias</strong>
                <button className="tb-parar" onClick={pararAvanco}>⏹ Parar</button>
              </span>
            </div>
            <div className="sim-progress-track">
              <div
                className="sim-progress-fill"
                style={{ width: `${avancoProgresso.total > 0 ? Math.round((avancoProgresso.feito / avancoProgresso.total) * 100) : 100}%` }}
              />
            </div>
          </div>
        )}

        <main className="container" key={location.pathname} ref={mainScrollRef}>
          <Outlet />
        </main>
      </div>

      {/* Barra inferior mobile (até 6 destinos + botão central Próximo Jogo) */}
      {estreita && showNav && (
        <BarraInferior
          rotulo="Navegação principal"
          destinos={destinosMobile}
          central={acaoCentralMobile}
        />
      )}

      {/* Folha de simulação do modo espectador (mobile) */}
      {estreita && modoEspectador && simFolhaAberta && (
        <Folha titulo={`Simulação · Temporada ${temporadaAtual}`} aoFechar={() => setSimFolhaAberta(false)}>
          {(fechar) => (
            <div className="sim-folha-acoes">
              <div className="sim-folha-info">
                <span>📅 {formatDataLonga(dataAtual)}</span>
                <span>⚽ {partidas.filter((p) => p.jogada).length}/{partidas.length} jogos</span>
              </div>
              {seasonFinalizada ? (
                <button
                  className="success"
                  disabled={simulando}
                  onClick={() => { avancarTemporadaEspectador(); fechar(); }}
                >
                  🏆 Próxima Temporada
                </button>
              ) : (
                <button
                  disabled={simulando}
                  onClick={() => { fechar(); void handleSimular(); }}
                >
                  {simulando ? 'Simulando…' : '⚡ Simular Temporada Atual'}
                </button>
              )}
              <div className="sim-folha-multi">
                <label>Simular automaticamente até o ano:</label>
                <div className="flex" style={{ gap: '0.5rem' }}>
                  <input
                    type="number"
                    placeholder={`${temporadaAtual + 1}`}
                    value={temporadaAlvo}
                    onChange={(e) => setTemporadaAlvo(e.target.value)}
                    disabled={simulando}
                    min={temporadaAtual + 1}
                  />
                  <button
                    onClick={() => { fechar(); void handleSimularAteTemporada(); }}
                    disabled={simulando || !temporadaAlvo || parseInt(temporadaAlvo, 10) <= temporadaAtual}
                    style={{ whiteSpace: 'nowrap' }}
                  >
                    🎯 Simular
                  </button>
                </div>
              </div>
              {multiSimProg && (
                <button className="danger" onClick={() => { setMultiSimCancelado(true); fechar(); }}>
                  ⏹ Parar Simulação
                </button>
              )}
            </div>
          )}
        </Folha>
      )}

      {/* Bottom bar com dica (somente desktop >= 1024px) */}
      {!estreita && (
        <div className="bottombar">
          {time ? (
            <div className="bb-coach-info">
              <span>👤 {time.nome}</span>
              <span>·</span>
              <span>🏦 {formatMoney(time.saldo)}</span>
              <span>·</span>
              <span>📈 Rep: {useGameStore.getState().reputacaoManager}</span>
            </div>
          ) : (
            <div className="bb-coach-info">
              <span>👤 Espectador</span>
            </div>
          )}
          <span className="bb-ico">ⓘ Dica:</span>
          <span className="bb-tip">{dica}</span>
          <span className="bb-brand">Pro Manager ⚽</span>
        </div>
      )}

      {/* Modal global de detalhes do time (abre ao clicar num clube em qualquer tela) */}
      <TimeDetalhesModal />
    </div>
  );
}
