import type { Time, TaticaTime, Jogada, PassoJogada, Jogador, SituacaoJogada } from '../types/domain';
import { ACAO_INFO, TATICA_PADRAO, SITUACOES_JOGADA } from '../types/domain';
import { FORMACAO_SLOTS } from './formacoes';
import { montarEscalacaoCampo } from './formacoes';
import { atributosDe, type Atributos } from './atributos';
import { slidersEfetivos, estrategiaEfetiva } from './sintonia';

/**
 * PLAYBOOK — jogadas coreografadas passo a passo. O ANALISTA avalia cada passo pelos
 * atributos de quem ocupa o slot HOJE (trocar Time A ↔ B reavalia tudo); na partida, cada
 * situação elegível "roda" as jogadas ativas: nota alta vira chance clara extra, nota
 * baixa vira perda de bola perigosa (chance do rival). IA não tem playbook (defaults);
 * técnico milagroso ganha um bônus genérico equivalente a 1–2 jogadas decentes.
 */

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// ───────────────────────── Analista (avaliação) ─────────────────────────

export type AvaliacaoPasso = {
  passo: PassoJogada;
  executor: Jogador | null;
  destino: Jogador | null;
  /** Nota ABSOLUTA 0–100 (elenco fraco tem teto menor — é o realismo do playbook). */
  nota: number;
  parecer: string;
};

export type AvaliacaoJogada = {
  jogada: Jogada;
  passos: AvaliacaoPasso[];
  /** Nota da jogada (média puxada pelo passo mais fraco — a corrente arrebenta no elo). */
  nota: number;
  /** Problemas estruturais (sem finalização, ator vazio, destino ausente...). */
  problemas: string[];
  /** Parecer resumido do analista, com o gargalo e a sugestão. */
  parecer: string;
};

/** Nota absoluta de um executor numa ação (média dos atributos-chave mapeada p/ 0–100). */
function notaExecutor(j: Jogador, acao: PassoJogada['acao']): number {
  const attrs = atributosDe(j);
  const chaves = ACAO_INFO[acao].atributos as (keyof Atributos)[];
  const media = chaves.reduce((s, k) => s + (attrs[k] ?? 50), 0) / Math.max(1, chaves.length);
  return clamp(Math.round((media - 30) * (100 / 55)), 5, 99);
}

/** Avalia UMA jogada contra a escalação atual (campo → ocupantes dos slots). */
export function avaliarJogada(
  jogada: Jogada,
  tatica: TaticaTime | undefined,
  time: Time,
): AvaliacaoJogada {
  const t = { ...TATICA_PADRAO, ...(tatica ?? {}) };
  const campo = montarEscalacaoCampo(time, t.formacao);
  const slots = FORMACAO_SLOTS[t.formacao] ?? [];
  const problemas: string[] = [];

  if (jogada.passos.length < 2) problemas.push('Jogada curta demais: monte ao menos 2 passos.');
  const ultimo = jogada.passos[jogada.passos.length - 1];
  if (ultimo && !ACAO_INFO[ultimo.acao].finaliza) {
    problemas.push('A jogada não termina em finalização — acrescente o arremate.');
  }

  const passos: AvaliacaoPasso[] = jogada.passos.map((passo, i) => {
    const info = ACAO_INFO[passo.acao];
    const slotExiste = slots.some((s) => s.id === passo.ator);
    const executor = slotExiste ? campo.get(passo.ator) ?? null : null;
    const destino = passo.destino ? campo.get(passo.destino) ?? null : null;

    if (!slotExiste) problemas.push(`Passo ${i + 1}: a posição escolhida não existe na formação ${t.formacao}.`);
    if (info.precisaDestino && !passo.destino) problemas.push(`Passo ${i + 1} (${info.label}): defina o destinatário.`);

    if (!executor) {
      return { passo, executor: null, destino, nota: 0, parecer: 'Sem jogador neste slot.' };
    }
    const nota = notaExecutor(executor, passo.acao);
    const chaves = info.atributos.join(' + ');
    const parecer = nota >= 72
      ? `${executor.nome.split(' ')[0]} executa com sobra (${chaves}).`
      : nota >= 48
        ? `${executor.nome.split(' ')[0]} dá conta, sem brilho (${chaves}).`
        : `${executor.nome.split(' ')[0]} NÃO tem ${chaves} para isso — a jogada morre aqui.`;
    return { passo, executor, destino, nota, parecer };
  });

  const notas = passos.map((p) => p.nota);
  const media = notas.length ? notas.reduce((a, b) => a + b, 0) / notas.length : 0;
  const minimo = notas.length ? Math.min(...notas) : 0;
  let nota = Math.round(0.55 * media + 0.45 * minimo);
  if (problemas.length > 0) nota = Math.round(nota * 0.6);
  nota = clamp(nota, 0, 99);

  const gargalo = passos.reduce<AvaliacaoPasso | null>(
    (pior, p) => (pior === null || p.nota < pior.nota ? p : pior), null);
  const parecer = problemas.length > 0
    ? `⚠️ ${problemas[0]}`
    : nota >= 72
      ? `✅ Jogada de laboratório: vai render chances claras (nota ${nota}).`
      : nota >= 48
        ? `🟡 Funciona às vezes. Gargalo: passo ${gargalo ? passos.indexOf(gargalo) + 1 : '?'} — ${gargalo?.parecer ?? ''} Troque o executor ou a ação.`
        : `🔴 Não vai funcionar: ${gargalo?.parecer ?? 'elenco sem os atributos.'} Redesenhe ou mude quem executa.`;

  return { jogada, passos, nota, problemas, parecer };
}

// ───────────────────────── Efeito na partida ─────────────────────────

export type EfeitoJogadas = {
  /** Gols esperados EXTRAS a favor (jogadas boas convertem situações em chances). */
  expGolsPro: number;
  /** Gols esperados extras CONTRA (jogadas ruins = perdas de bola perigosas). */
  expGolsContra: number;
  /** Resumo por jogada ativa (para relatório/narração). */
  detalhes: { jogada: Jogada; nota: number; ocorrencias: number; impacto: number }[];
};

/** Ocorrências esperadas de cada situação num jogo, dadas as táticas dos DOIS lados. */
export function ocorrenciasEsperadas(
  situacao: SituacaoJogada,
  minha: TaticaTime,
  doRival: TaticaTime,
): number {
  const estRival = estrategiaEfetiva(doRival);
  const estMinha = estrategiaEfetiva(minha);
  const sliders = slidersEfetivos(minha);
  switch (situacao) {
    case 'bloco-baixo': {
      const retrancado = doRival.mentalidade === 'retranca' || doRival.mentalidade === 'defensivo' || estRival === 'retranca-armada';
      return retrancado ? 3 : 1;
    }
    case 'contra-ataque': {
      const transicao = estMinha === 'contra-ataque' || sliders.transicao > 65;
      const rivalExposto = estRival === 'gegenpress' || (doRival.sliders?.linhaDefensiva ?? 50) > 65;
      return (transicao ? 2 : 0.8) + (rivalExposto ? 1 : 0);
    }
    case 'saida-pressao': {
      const pressionado = estRival === 'gegenpress' || estRival === 'pressao-saida';
      return pressionado ? 2.5 : 0.5;
    }
    case 'linha-fundo': {
      const amplo = estMinha === 'pontas' || sliders.largura > 65;
      return amplo ? 2.5 : 1;
    }
    case 'bola-parada-of':
      return estMinha === 'bola-parada' ? 3 : 1.8;
    case 'abafa':
      return 0.6; // sem placar na simulação agregada — peso reduzido
  }
}

/**
 * Efeito das jogadas ATIVAS do time numa partida contra a tática do rival.
 * Nota ≥ ~55 rende expG a favor; nota baixa devolve expG ao rival (perda perigosa).
 */
export function efeitoJogadasPartida(time: Time, taticaRival: TaticaTime | undefined, playbook: Jogada[]): EfeitoJogadas {
  const t = { ...TATICA_PADRAO, ...(time.tatica ?? {}) };
  const rival = { ...TATICA_PADRAO, ...(taticaRival ?? {}) };
  const out: EfeitoJogadas = { expGolsPro: 0, expGolsContra: 0, detalhes: [] };

  const ativas = t.jogadasAtivas ?? {};
  const temAtivas = SITUACOES_JOGADA.some((s) => (ativas[s]?.length ?? 0) > 0);

  // 🧙 Técnico milagroso sem playbook próprio: bônus genérico (1–2 jogadas decentes).
  if (!temAtivas) {
    if (time.tecnicoMilagroso) out.expGolsPro = 0.08;
    return out;
  }

  for (const situacao of SITUACOES_JOGADA) {
    const ids = ativas[situacao] ?? [];
    if (ids.length === 0) continue;
    const occ = ocorrenciasEsperadas(situacao, t, rival);
    for (const id of ids) {
      const jogada = playbook.find((j) => j.id === id);
      if (!jogada) continue;
      const { nota, problemas } = avaliarJogada(jogada, t, time);
      // Cada ocorrência da situação "roda" a jogada: acima de 55 soma; muito abaixo, vaza.
      const delta = ((nota - 55) / 100) * 0.055 * occ;
      let impacto = 0;
      if (delta > 0) {
        impacto = delta;
        out.expGolsPro += delta;
      } else if (nota < 45 || problemas.length > 0) {
        impacto = delta * 0.6; // perda de bola perigosa (mais branda que o ganho simétrico)
        out.expGolsContra += -delta * 0.6;
      }
      out.detalhes.push({ jogada, nota, ocorrencias: occ, impacto });
    }
  }

  out.expGolsPro = clamp(out.expGolsPro, 0, 0.35);
  out.expGolsContra = clamp(out.expGolsContra, 0, 0.2);
  return out;
}
