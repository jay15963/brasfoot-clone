import { create } from 'zustand';
import { useGameStore } from './game';
import { addDias } from '../engine/datas';

type AvancoState = {
  rodando: boolean;
  progresso: { feito: number; total: number } | null;
  pararFlag: boolean;
  parar: () => void;
};

/**
 * Estado transiente (NÃO persistido) da simulação de passagem de tempo no modo carreira — usado pela
 * barra de progresso do header e pelo botão de parar. Fica fora do store persistido do jogo para não
 * gravar progresso no IndexedDB a cada quadro.
 */
export const useAvancoStore = create<AvancoState>((set) => ({
  rodando: false,
  progresso: null,
  pararFlag: false,
  parar: () => set({ pararFlag: true }),
}));

/** Nº de dias (inteiro) entre duas datas ISO. */
function diffDias(de: string, ate: string): number {
  const a = new Date(de + 'T12:00:00').getTime();
  const b = new Date(ate + 'T12:00:00').getTime();
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

/**
 * Avança o tempo do modo carreira de forma NÃO-BLOQUEANTE (cede ao navegador a cada ~25ms,
 * com barra de progresso). Usa a API INCREMENTAL do game store (`avancarDiasIniciar/Passo/
 * Finalizar`): o banco é clonado UMA vez, os dias são simulados sobre o clone e o commit
 * (incluindo a escrita no IndexedDB) acontece UMA única vez ao final/parada — antes, cada
 * dia clonava e persistia o banco inteiro, estourando a memória em bancos grandes.
 *
 * Para: no próximo jogo do usuário, ao chegar na data-alvo, quando o técnico clica em
 * Parar, ou numa trava de segurança.
 *
 * @param alvoData data-alvo (clique num dia do calendário) ou null para "Continuar" (vai até o próximo
 *   jogo do usuário, com teto de 60 dias caso não haja jogo agendado).
 * @param autoUsuario quando true (ex.: "Simular até este dia" no calendário), NÃO para nos jogos do
 *   usuário — eles são simulados automaticamente. Quando false (Continuar), para no jogo do usuário
 *   para ele jogar ao vivo.
 */
export async function avancarComProgresso(alvoData: string | null, autoUsuario = false): Promise<void> {
  const g = useGameStore.getState;
  if (useAvancoStore.getState().rodando) return;

  const uid = g().timeUsuarioId;
  if (!uid) { g().avancarDia(); return; }
  const inicio = g().dataAtual;

  const meuJogoHojeStore = g().partidas.some(
    (p) => !p.jogada && !p.bye && p.data != null && p.data <= inicio &&
      (p.mandanteId === uid || p.visitanteId === uid),
  );
  // No modo Continuar (não-auto), se já é dia de jogo do usuário a UI leva para a partida ao vivo.
  if (!autoUsuario && meuJogoHojeStore) return;

  // Data-alvo: a informada (clique no calendário) ou o próximo jogo do usuário (Continuar).
  let alvo = alvoData;
  if (!alvo) {
    const prox = g().partidas
      .filter((p) => !p.jogada && !p.bye && p.data && (p.mandanteId === uid || p.visitanteId === uid))
      .sort((a, b) => (a.data! < b.data! ? -1 : 1))[0];
    alvo = prox?.data ?? addDias(inicio, 60);
  }
  // 🛑 O tempo NUNCA cruza 31/Dez da temporada: o alvo é limitado ao fim do ano. Ao chegar lá,
  // o avanço para e a UI oferece "Terminar Temporada" (a próxima temporada começa em 1/Jan).
  const fimAno = `${g().temporadaAtual}-12-31`;
  if (alvo > fimAno) alvo = fimAno;
  // Quando o alvo É o fim do ano, o loop NÃO para só por "chegou na data": precisa de um passo
  // extra em 31/Dez para DRENAR os jogos do dia (ex.: um jogo no último dia) — a parada vem do
  // flag `fimDeTemporada`, setado exatamente quando 31/Dez é processado.
  const alvoEhFimAno = alvo === fimAno;
  if (alvo <= inicio) return; // dia atual/passado — nada a avançar

  const total = diffDias(inicio, alvo);
  useAvancoStore.setState({ rodando: true, pararFlag: false, progresso: { feito: 0, total } });
  g().avancarDiasIniciar();
  try {
    let feito = 0;
    let guard = 0;
    let parar = false;
    while (!parar && guard < 4000) {
      const t0 = performance.now();
      do {
        const r = g().avancarDiasPasso(autoUsuario);
        feito++;
        guard++;
        if (!r) { parar = true; break; }
        // Para no fim do ano (Terminar Temporada), na data-alvo, no jogo do usuário ou no Parar.
        // Se o alvo é o fim do ano, ignora "chegou na data" e espera o passo que drena 31/Dez.
        if (r.fimDeTemporada || (!alvoEhFimAno && r.dataAtual >= alvo!) || (!autoUsuario && r.meuJogoHoje) || useAvancoStore.getState().pararFlag) {
          parar = true;
          break;
        }
      } while (performance.now() - t0 < 25 && guard < 4000);
      useAvancoStore.setState({ progresso: { feito: Math.min(feito, total), total } });
      // setTimeout (e NÃO requestAnimationFrame): rAF não dispara em aba oculta/minimizada,
      // o que congelava o avanço para sempre se o usuário trocasse de janela.
      await new Promise((res) => setTimeout(res, 0));
    }
  } finally {
    // Commit ÚNICO: grava o resultado de todos os dias simulados (mesmo em caso de Parar).
    g().avancarDiasFinalizar();
    useAvancoStore.setState({ rodando: false, pararFlag: false, progresso: null });
  }
}
