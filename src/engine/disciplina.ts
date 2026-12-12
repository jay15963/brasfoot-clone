import type { Jogador, Time, Intensidade, TipoLesao, Lesao } from '../types/domain';
import { addDias } from './datas';

/**
 * DISCIPLINA E LESÕES:
 *  - amarelos acumulam POR COMPETIÇÃO: 3 na mesma → 1 jogo de suspensão (zera os 3);
 *  - vermelho → 1–3 jogos de suspensão naquela competição;
 *  - lesões têm gravidade (leve/média/grave) e data de retorno; curam com o passar dos dias;
 *  - jogador suspenso na competição ou lesionado é INELEGÍVEL — `ajustarEscalacaoElegivel`
 *    remonta o XI antes da partida (o próximo da fila entra no lugar).
 */

const rand = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;
const chance = (p: number) => Math.random() < p;

// ───────────────────────── Elegibilidade ─────────────────────────

export type Indisponibilidade = 'lesionado' | 'suspenso' | 'convocado' | null;

/**
 * Por que o jogador NÃO pode jogar esta partida (null = disponível).
 * `emSelecao`: numa partida de SELEÇÃO o bloqueio de convocação não se aplica (ele está
 * convocado justamente para ela) — só o CLUBE perde o jogador por 7 dias após o jogo.
 */
export function indisponibilidade(j: Jogador, ligaId: string | null, dataAtual: string, emSelecao = false): Indisponibilidade {
  if (j.lesao && j.lesao.retornaEm > dataAtual) return 'lesionado';
  if (ligaId && (j.cartoesLiga?.[ligaId]?.suspensoJogos ?? 0) > 0) return 'suspenso';
  if (!emSelecao && j.convocadoAte && j.convocadoAte > dataAtual) return 'convocado';
  return null;
}

/** Pendurado: 2 amarelos na competição (o próximo suspende). */
export function pendurado(j: Jogador, ligaId: string | null): boolean {
  if (!ligaId) return false;
  return (j.cartoesLiga?.[ligaId]?.amarelos ?? 0) >= 2;
}

/**
 * Garante que o XI escalado só tem jogadores ELEGÍVEIS para a partida desta competição.
 * Mantém os titulares atuais válidos, completa com os melhores disponíveis (garantindo 1
 * goleiro) e MATERIALIZA exatamente 11 `escalado='titular'`. Ex-titulares indisponíveis
 * viram 'reserva' (voltam naturalmente depois). Muta o time.
 * Retorna os desfalques (quem seria titular mas está fora).
 */
export function ajustarEscalacaoElegivel(
  time: Time,
  ligaId: string | null,
  dataAtual: string,
): { desfalques: { jogador: Jogador; motivo: Indisponibilidade }[] } {
  // Partida de SELEÇÃO: o impedimento 'convocado' não vale (o jogador está convocado p/ ELA).
  const emSelecao = !!time.selecaoPaisId;
  const elegivel = (j: Jogador) => indisponibilidade(j, ligaId, dataAtual, emSelecao) === null;
  const titularesAtuais = time.jogadores.filter((j) => j.escalado === 'titular');
  const desfalques = titularesAtuais
    .filter((j) => !elegivel(j))
    .map((jogador) => ({ jogador, motivo: indisponibilidade(jogador, ligaId, dataAtual, emSelecao) }));

  const elegiveis = time.jogadores.filter(elegivel);
  // Elenco depauperado (menos de 11 aptos): não mexe — o fallback joga com o que tem.
  if (elegiveis.length < 11) return { desfalques };
  // XI atual completo e 100% apto → nada a fazer.
  if (titularesAtuais.length === 11 && desfalques.length === 0) return { desfalques };

  // Monta o XI: titulares aptos primeiro, depois os melhores aptos restantes.
  const selecionados = new Set<string>(titularesAtuais.filter(elegivel).map((j) => j.id));
  const restantes = elegiveis
    .filter((j) => !selecionados.has(j.id))
    .sort((a, b) => b.habilidade - a.habilidade);

  // Goleiro garantido.
  const temGK = time.jogadores.some((j) => selecionados.has(j.id) && j.posicao === 'GOL');
  if (!temGK) {
    const gk = restantes.find((j) => j.posicao === 'GOL');
    if (gk) { selecionados.add(gk.id); restantes.splice(restantes.indexOf(gk), 1); }
  }
  for (const j of restantes) {
    if (selecionados.size >= 11) break;
    if (j.posicao === 'GOL' && time.jogadores.some((x) => selecionados.has(x.id) && x.posicao === 'GOL')) continue;
    selecionados.add(j.id);
  }
  // Ainda faltou (ex.: só goleiros sobrando)? Completa com qualquer apto.
  for (const j of restantes) {
    if (selecionados.size >= 11) break;
    selecionados.add(j.id);
  }

  // In-place (os fluxos de partida operam sobre clones): preserva os objetos dos jogadores
  // para os caches derivados (WeakMap) sobreviverem entre as partidas.
  for (const j of time.jogadores) {
    if (selecionados.has(j.id)) {
      if (j.escalado !== 'titular') j.escalado = 'titular';
    } else if (j.escalado === 'titular') {
      j.escalado = 'reserva';
    }
  }
  return { desfalques };
}

// ───────────────────────── Eventos pós-jogo ─────────────────────────

export type EventosDisciplina = {
  amarelos: Jogador[];
  vermelhos: { jogador: Jogador; jogosSuspensao: number }[];
  suspensosPorAmarelos: Jogador[];
  lesionados: { jogador: Jogador; lesao: Lesao }[];
};

/** Peso de cartão por posição (defensores/volantes tomam mais). */
function pesoCartao(j: Jogador): number {
  switch (j.posicao) {
    case 'ZAG': return 3;
    case 'LAT': return 2.2;
    case 'MEI': return 2.4;
    case 'ATA': return 1.2;
    case 'GOL': return 0.25;
  }
}

const DESCRICOES_LESAO: Record<TipoLesao, string[]> = {
  leve: ['pancada no tornozelo', 'fadiga muscular', 'contusão leve na coxa', 'entorse leve'],
  media: ['estiramento na coxa', 'lesão no músculo posterior', 'entorse no joelho', 'lesão na panturrilha'],
  grave: ['ruptura de ligamento', 'fratura por estresse', 'lesão grave no joelho', 'cirurgia no tornozelo'],
};

function sortearLesao(dataAtual: string): Lesao {
  const r = Math.random();
  const tipo: TipoLesao = r < 0.65 ? 'leve' : r < 0.92 ? 'media' : 'grave';
  const dias = tipo === 'leve' ? rand(3, 10) : tipo === 'media' ? rand(15, 40) : rand(60, 120);
  const descricao = DESCRICOES_LESAO[tipo][rand(0, DESCRICOES_LESAO[tipo].length - 1)];
  return { tipo, descricao, retornaEm: addDias(dataAtual, dias) };
}

function escolherPonderado(pool: { j: Jogador; w: number }[]): Jogador | null {
  const soma = pool.reduce((s, x) => s + x.w, 0);
  if (soma <= 0) return null;
  let r = Math.random() * soma;
  for (const x of pool) {
    r -= x.w;
    if (r <= 0) return x.j;
  }
  return pool[pool.length - 1]?.j ?? null;
}

/**
 * Sorteia e APLICA os eventos disciplinares/físicos da partida sobre os titulares:
 * amarelos (com suspensão automática no 3º da competição), vermelho (1–3 jogos) e lesões.
 * Também CUMPRE 1 jogo de suspensão de quem ficou de fora desta competição. Muta o time.
 */
export function processarDisciplinaPosJogo(
  time: Time,
  startersIds: Set<string>,
  ligaId: string,
  dataAtual: string,
  intensidade: Intensidade = 'padrao',
  // Slider de agressividade na marcação (0–100; 50 = neutro): chegar junto rende cartões.
  agressividade: number = 50,
): EventosDisciplina {
  const ev: EventosDisciplina = { amarelos: [], vermelhos: [], suspensosPorAmarelos: [], lesionados: [] };
  const titulares = time.jogadores.filter((j) => startersIds.has(j.id));
  if (titulares.length === 0) return ev;

  const fatorAgress = 0.85 + (Math.max(0, Math.min(100, agressividade)) / 100) * 0.3; // 0→0.85 · 50→1.0 · 100→1.15
  const fatorIntens = (intensidade === 'intensa' ? 1.25 : intensidade === 'cadenciado' ? 0.85 : 1) * fatorAgress;

  const cartoesDe = (j: Jogador) => {
    if (!j.cartoesLiga) j.cartoesLiga = {};
    if (!j.cartoesLiga[ligaId]) j.cartoesLiga[ligaId] = { amarelos: 0, suspensoJogos: 0 };
    return j.cartoesLiga[ligaId];
  };

  // 🟨 Amarelos: média ~2.2/jogo por time, modulada pela intensidade.
  const mediaAmarelos = 2.2 * fatorIntens;
  let nAmarelos = Math.floor(mediaAmarelos);
  if (chance(mediaAmarelos - nAmarelos)) nAmarelos++;
  const jaAmarelado = new Set<string>();
  for (let i = 0; i < nAmarelos; i++) {
    const pool = titulares.filter((j) => !jaAmarelado.has(j.id)).map((j) => ({ j, w: pesoCartao(j) }));
    const alvo = escolherPonderado(pool);
    if (!alvo) break;
    jaAmarelado.add(alvo.id);
    alvo.cartoes = (alvo.cartoes ?? 0) + 1;
    const c = cartoesDe(alvo);
    c.amarelos += 1;
    ev.amarelos.push(alvo);
    if (c.amarelos >= 3) {
      c.amarelos = 0;
      c.suspensoJogos += 1;
      ev.suspensosPorAmarelos.push(alvo);
    }
  }

  // 🟥 Vermelho: ~4% por time/jogo (um pouco mais em jogo intenso).
  if (chance(0.04 * fatorIntens)) {
    const pool = titulares.map((j) => ({ j, w: pesoCartao(j) }));
    const alvo = escolherPonderado(pool);
    if (alvo) {
      alvo.cartoes = (alvo.cartoes ?? 0) + 1;
      const c = cartoesDe(alvo);
      const r = Math.random();
      const jogos = r < 0.6 ? 1 : r < 0.9 ? 2 : 3;
      c.suspensoJogos += jogos;
      ev.vermelhos.push({ jogador: alvo, jogosSuspensao: jogos });
    }
  }

  // 🚑 Lesões: ~1.5% por titular, amplificada por cansaço e intensidade.
  for (const j of titulares) {
    const energia = j.energia ?? 100;
    const fatorEnergia = energia < 40 ? 3 : energia < 60 ? 1.8 : 1;
    const fatorIntensLesao = intensidade === 'intensa' ? 1.5 : intensidade === 'cadenciado' ? 0.8 : 1;
    if (chance(0.015 * fatorEnergia * fatorIntensLesao)) {
      const lesao = sortearLesao(dataAtual);
      j.lesao = lesao;
      ev.lesionados.push({ jogador: j, lesao });
    }
  }

  // ⏳ Cumprimento: suspensos NESTA competição que ficaram fora do jogo pagam 1 jogo.
  for (const j of time.jogadores) {
    if (startersIds.has(j.id)) continue;
    const c = j.cartoesLiga?.[ligaId];
    if (c && c.suspensoJogos > 0) c.suspensoJogos -= 1;
  }

  return ev;
}

/** Cura diária: remove lesões cujo retorno chegou. Muta o time. */
export function curarLesoes(time: Time, dataAtual: string): void {
  for (const j of time.jogadores) {
    if (j.lesao && j.lesao.retornaEm <= dataAtual) j.lesao = null;
  }
}

/** Virada de temporada: zera cartões de todas as competições e cura tudo. */
export function resetarDisciplinaTemporada(j: Jogador): void {
  j.cartoesLiga = {};
  j.lesao = null;
}
