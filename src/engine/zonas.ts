import type { Liga, Partida, Time, ZonaClassificacao } from '../types/domain';
import { classificacaoFinal } from './classificacaoFinal';

/**
 * Movimentação de roster decidida por uma zona na virada de temporada.
 * `promocao` só distingue o rótulo (notícia/UI); o efeito no roster é o mesmo.
 */
export type MovimentoZona = {
  timeId: string;
  origemLigaId: string;
  destinoLigaId: string;
  promocao: boolean;
};

const contem = (nome: string, termos: string[]) => {
  const n = nome.toLowerCase();
  return termos.some((t) => n.includes(t));
};

const ehNomeDeRebaixamento = (nome: string) => contem(nome, ['rebaix', 'queda', 'descen']);
const ehNomeDePromocao = (nome: string) => contem(nome, ['prom', 'acess', 'subir']);

/**
 * A zona MOVE o time de competição (promoção/rebaixamento) ou apenas o QUALIFICA para uma copa?
 *
 * MOVER significa "o destino passa a ser a casa do time": ele SAI da origem. Qualificar significa
 * "o time disputa também aquela copa", continuando onde está.
 *
 * A regra antiga era `destino não-copa || !zona.mantemNaLiga` — e o segundo termo tratava como
 * REBAIXAMENTO toda zona para copa com a caixa desmarcada. Era isso que tirava a Noruega e a
 * Alemanha da Eurocopa e as "rebaixava" para a Copa das Confederações (38 zonas do DB padrão caíam
 * nisso: Libertadores → Mundial, Champions → Intercontinental, Copa do Brasil → Super Copa...).
 *
 * Não basta "destino é copa → nunca move": há divisão em formato de copa (Brasileirão Série D,
 * `tipoCompeticao: 'copa'`, divisão 4) que É destino real de rebaixamento. O que separa os dois
 * casos em 100% do DB padrão é a DIVISÃO: só se desce para uma divisão inferior.
 *   Série C (d3) → Série D (d4)              → move  (rebaixamento)
 *   Paulista A2 (d2) → Troféu do Interior(d1) → fica  (qualificação)
 *   Eurocopa (d1) → Confederações (d1)        → fica  (qualificação)
 */
export function zonaMoveTime(origem: Liga, zona: ZonaClassificacao, destino: Liga | null): boolean {
  // Destino explícito: uma LIGA sempre move (ninguém joga duas ligas ao mesmo tempo); uma COPA só
  // move quando é uma divisão INFERIOR à da origem — aí ela é uma divisão, não um torneio extra.
  if (destino) {
    if (destino.tipoCompeticao !== 'copa') return true;
    return destino.divisao > origem.divisao;
  }
  // Sem destino explícito, a zona só pode ser promoção/rebaixamento inferido pelo nível.
  return !zona.mantemNaLiga;
}

/** Destino efetivo da zona: o explícito ou, na falta dele, a divisão vizinha do mesmo país. */
function resolverDestino(ligas: Liga[], origem: Liga, zona: ZonaClassificacao): string | null {
  if (zona.ligaDestinoId) return zona.ligaDestinoId;
  const nivelAlvo = ehNomeDeRebaixamento(zona.nome) ? origem.nivel + 1 : origem.nivel - 1;
  return ligas.find((l) => l.paisId === origem.paisId && l.nivel === nivelAlvo)?.id ?? null;
}

/**
 * Todas as movimentações de roster da virada de temporada (promoções e rebaixamentos).
 *
 * A ordem das posições vem de `classificacaoFinal` — a MESMA que o `montarCompeticoes` usa para
 * preencher as vagas. Antes esta etapa usava `calcularTabela`, uma soma de pontos sobre TODAS as
 * partidas da competição com os estágios misturados: numa competição com classificatória + grupos
 * + mata-mata isso não é a classificação, é um agregado sem sentido (na Eurocopa 2031 a Alemanha
 * somava 13 pontos e aparecia em 2º, enquanto a vice de verdade, a Itália, tinha 11).
 * Em liga simples sem estágios as duas funções coincidem, então nada muda em Série A/B e afins.
 */
export function calcularMovimentacoes(
  ligas: Liga[],
  partidas: Partida[],
  times: Time[],
): MovimentoZona[] {
  const porId = new Map(ligas.map((l) => [l.id, l]));
  const movimentos: MovimentoZona[] = [];

  for (const origem of ligas) {
    const zonas = origem.zonasClassificacao ?? [];
    if (zonas.length === 0) continue;

    const partidasLiga = partidas.filter((p) => p.ligaId === origem.id);
    if (partidasLiga.length === 0) continue;
    const ordem = classificacaoFinal(origem, partidasLiga, times).map((c) => c.timeId);

    for (const zona of zonas) {
      const destinoId = resolverDestino(ligas, origem, zona);
      if (!destinoId) continue;
      const destino = porId.get(destinoId) ?? null;
      if (!zonaMoveTime(origem, zona, destino)) continue;

      const promocao = ehNomeDePromocao(zona.nome);
      const ini = Math.max(1, zona.posicaoInicio) - 1;
      for (let i = ini; i < zona.posicaoFim && i < ordem.length; i++) {
        movimentos.push({ timeId: ordem[i], origemLigaId: origem.id, destinoLigaId: destinoId, promocao });
      }
    }
  }

  return movimentos;
}

/** Aplica as movimentações sobre os rosters, devolvendo o novo `timesIds` de cada liga. */
export function aplicarMovimentacoes(ligas: Liga[], movimentos: MovimentoZona[]): Map<string, string[]> {
  const rosters = new Map(ligas.map((l) => [l.id, [...l.timesIds]]));
  // Remove da origem antes de inserir no destino — um time pode ser movido por só uma zona, mas
  // fazer nas duas passadas evita que uma remoção posterior desfaça uma inserção anterior.
  for (const m of movimentos) {
    const atual = rosters.get(m.origemLigaId);
    if (atual) rosters.set(m.origemLigaId, atual.filter((id) => id !== m.timeId));
  }
  for (const m of movimentos) {
    const lista = rosters.get(m.destinoLigaId);
    if (lista && !lista.includes(m.timeId)) lista.push(m.timeId);
  }
  return rosters;
}
