import type { Time, Liga, Partida } from '../types/domain';

/** Título conquistado pelo TREINADOR (segue o treinador, não o clube). */
export type TituloManager = { temporada: number; ligaId: string; nivel: number; nome: string; timeId: string };

export const REPUTACAO_INICIAL = 22;

/** Overall-alvo dos clubes interessados dado a reputação (rep 22 → ~56 · rep 70 → ~82 · rep 100 → ~99). */
export function overallAlvoDaReputacao(reputacao: number): number {
  return 44 + reputacao * 0.55;
}

/** Liga PRINCIPAL de um time: a liga (não-copa) de menor nível em que ele joga; fallback: qualquer. */
export function ligaPrincipalDoTime(ligas: Liga[], timeId: string): Liga | null {
  const doTime = ligas.filter((l) => (l.timesIds ?? []).includes(timeId));
  return (
    [...doTime].filter((l) => (l.tipoCompeticao ?? 'liga') !== 'copa').sort((a, b) => a.nivel - b.nivel)[0] ??
    doTime[0] ??
    null
  );
}

/**
 * 🏳️ SELEÇÕES interessadas no treinador — travadas pela REPUTAÇÃO: uma federação só procura
 * técnico com currículo à altura do país (overall da seleção ≤ alvo da reputação + folga).
 * A seleção da NACIONALIDADE do treinador abre a porta mais cedo (convite do país onde ele
 * trabalha/nasceu é o mais intuitivo). Nunca clube e seleção ao mesmo tempo — quem assume,
 * larga o clube. Retorna até 4 ids (sombra `sel-*`).
 */
export function gerarSelecoesInteressadas(
  opts: { reputacao: number; nacionalidade: string | null; timeAtualId: string | null },
  selecoes: Time[],
): string[] {
  const alvo = overallAlvoDaReputacao(opts.reputacao);
  const daNacionalidade = opts.nacionalidade
    ? selecoes.find((s) => s.selecaoPaisId === opts.nacionalidade)
    : null;
  const interessadas = selecoes
    .filter((s) => s.id !== opts.timeAtualId)
    .filter((s) => s.overall <= alvo + 2)
    .sort((a, b) => b.overall - a.overall)
    .slice(0, 4)
    .map((s) => s.id);
  // A pátria chama com régua mais frouxa (+10 de folga), mas nunca sem currículo nenhum.
  if (
    daNacionalidade && daNacionalidade.id !== opts.timeAtualId &&
    daNacionalidade.overall <= alvo + 10 && opts.reputacao >= 35 &&
    !interessadas.includes(daNacionalidade.id)
  ) {
    interessadas.unshift(daNacionalidade.id);
  }
  return interessadas.slice(0, 4);
}

/**
 * Gera a lista de 20 clubes INTERESSADOS no treinador. Amostra ponderada em torno do overall-alvo
 * (derivado da reputação), com clubes ACIMA do alvo cada vez mais RAROS (escala assimétrica) e uma
 * cauda inferior que às vezes traz um clube "injusto" bem abaixo. Preferência para clubes da
 * NACIONALIDADE do treinador. Rotatividade PARCIAL: mantém a maioria da lista atual e troca alguns.
 */
export function gerarInteressados(
  opts: {
    reputacao: number;
    nacionalidade: string | null;
    atual: string[]; // lista do mês anterior (para rotatividade parcial)
    excluir: string[]; // clube atual + clubes que não podem entrar
    total?: number;
  },
  times: Time[],
): string[] {
  const total = opts.total ?? 20;
  const alvo = overallAlvoDaReputacao(opts.reputacao);
  const excl = new Set(opts.excluir);
  const overallDe = (id: string) => times.find((t) => t.id === id)?.overall ?? 60;

  const peso = (t: Time): number => {
    const d = t.overall - alvo;
    const spread = 12;
    let w = Math.exp(-(d * d) / (2 * spread * spread));
    // Acima do alvo → mais raro, mas alcançável: um técnico de elite VÊ clubes-dos-sonhos
    // (antes a penalidade era tão dura que só apareciam times abaixo do desempenho).
    if (d > 0) w *= Math.max(0.14, 1 - d / 24);
    // Cauda inferior: mantém uma pequena chance de um clube "injusto" bem abaixo.
    w = Math.max(w, 0.02 * Math.exp(-Math.max(0, -d - 18) / 10));
    // Preferência de nacionalidade.
    if (opts.nacionalidade && t.paisId === opts.nacionalidade) w *= 2.6;
    return w;
  };

  // Rotatividade parcial: mantém os atuais válidos, remove 3–6 aleatórios.
  const validosAtuais = opts.atual.filter((id) => !excl.has(id) && times.some((t) => t.id === id));
  const nTrocar = Math.min(validosAtuais.length, 3 + Math.floor(Math.random() * 4));
  const mantidos = [...validosAtuais];
  for (let i = 0; i < nTrocar && mantidos.length > 0; i++) {
    mantidos.splice(Math.floor(Math.random() * mantidos.length), 1);
  }

  const escolhidos = new Set<string>(mantidos);

  // 1. Determina a meta de times da nacionalidade do treinador (75% da lista)
  if (opts.nacionalidade) {
    const timesNacionaisDisponiveis = times.filter(t => t.paisId === opts.nacionalidade && !excl.has(t.id));
    const targetNacionaisCount = Math.min(timesNacionaisDisponiveis.length, Math.floor(total * 0.75));
    
    const countNacionaisEscolhidos = [...escolhidos].filter(id => {
      const t = times.find(x => x.id === id);
      return t && t.paisId === opts.nacionalidade;
    }).length;
    
    const faltaNacionais = Math.max(0, targetNacionaisCount - countNacionaisEscolhidos);
    if (faltaNacionais > 0) {
      // Cria a bag apenas com times nacionais ainda não escolhidos
      const bagNacionais = timesNacionaisDisponiveis
        .filter(t => !escolhidos.has(t.id))
        .map(t => ({ id: t.id, w: peso(t) }));
      
      // Seleciona a quantidade necessária de times nacionais
      let selecionadosNacionais = 0;
      while (selecionadosNacionais < faltaNacionais && bagNacionais.length > 0 && escolhidos.size < total) {
        const soma = bagNacionais.reduce((s, b) => s + b.w, 0);
        if (soma <= 0) break;
        let r = Math.random() * soma;
        let pick = 0;
        for (let i = 0; i < bagNacionais.length; i++) {
          r -= bagNacionais[i].w;
          if (r <= 0) { pick = i; break; }
        }
        escolhidos.add(bagNacionais[pick].id);
        bagNacionais.splice(pick, 1);
        selecionadosNacionais++;
      }
    }
  }

  // 2. Preenche as vagas restantes do pool geral (nacionais ou estrangeiros)
  const bagGeral = times
    .filter((t) => !excl.has(t.id) && !escolhidos.has(t.id))
    .map((t) => ({ id: t.id, w: peso(t) }));

  while (escolhidos.size < total && bagGeral.length > 0) {
    const soma = bagGeral.reduce((s, b) => s + b.w, 0);
    if (soma <= 0) break;
    let r = Math.random() * soma;
    let pick = 0;
    for (let i = 0; i < bagGeral.length; i++) {
      r -= bagGeral[i].w;
      if (r <= 0) { pick = i; break; }
    }
    escolhidos.add(bagGeral[pick].id);
    bagGeral.splice(pick, 1);
  }

  return [...escolhidos].sort((a, b) => overallDe(b) - overallDe(a));
}

/**
 * Detecta TÍTULOS recém-conquistados pelo time do usuário em competições que TERMINARAM (todas as
 * partidas jogadas), para creditar à reputação do treinador. Retorna só os NOVOS (ainda não em
 * `jaRegistrados`). Requer um resolvedor de campeão por liga (evita dependência circular).
 */
export function detectarNovosTitulos(
  timeUsuarioId: string | null,
  temporada: number,
  ligas: Liga[],
  partidas: Partida[],
  jaRegistrados: TituloManager[],
  campeaoDaLiga: (liga: Liga) => string | null,
): TituloManager[] {
  if (!timeUsuarioId) return [];
  const jaSet = new Set(jaRegistrados.map((t) => `${t.temporada}|${t.ligaId}`));
  const novos: TituloManager[] = [];
  // Agrupa uma vez (roda todo mês; o filter por liga era O(ligas × partidas)).
  const porLiga = new Map<string, Partida[]>();
  for (const p of partidas) {
    const arr = porLiga.get(p.ligaId);
    if (arr) arr.push(p);
    else porLiga.set(p.ligaId, [p]);
  }
  for (const liga of ligas) {
    const chave = `${temporada}|${liga.id}`;
    if (jaSet.has(chave)) continue;
    const ps = porLiga.get(liga.id) ?? [];
    if (ps.length === 0 || !ps.every((p) => p.jogada || p.bye)) continue; // ainda não terminou
    const campeao = campeaoDaLiga(liga);
    if (campeao && campeao === timeUsuarioId) {
      novos.push({ temporada, ligaId: liga.id, nivel: liga.nivel, nome: liga.nome, timeId: timeUsuarioId });
    }
  }
  return novos;
}
