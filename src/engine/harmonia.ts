import type { TaticaTime, Posicao } from '../types/domain';
import { TATICA_PADRAO } from '../types/domain';
import { FORMACAO_SLOTS, type Slot } from './formacoes';

/**
 * HARMONIA COLETIVA — o conjunto das 11 funções importa: funções repetidas não são erradas
 * por si (dois Xerifes é normal; dois pontas invertidos é um esquema real), mas a
 * COMPOSIÇÃO precisa fechar: alguém dá largura, alguém protege o meio, alguém cria, alguém
 * é referência na área, os lados não se atropelam, e dois "heróis" não disputam a mesma
 * bola. Composições furadas geram alertas nomeados na prancheta e custo real no motor.
 */

/**
 * Função PADRÃO de um SLOT (não da posição): defaults COERENTES por desenho da formação —
 * volante no central mais recuado, armador no central mais adiantado, box-to-box nos
 * abertos, alas dando largura, centroavante + segundo atacante nas duplas. É o que a IA
 * usa (composição harmônica por construção) e o ponto de partida do usuário.
 */
export function funcaoPadraoSlot(slot: Slot, slots: Slot[]): string {
  switch (slot.pos) {
    case 'GOL': return 'goleiro-classico';
    case 'ZAG': return 'xerife';
    case 'LAT': return 'ala-ofensivo';
    case 'MEI': {
      const centrais = slots
        .filter((s) => s.pos === 'MEI' && Math.abs(s.x - 50) <= 15)
        .sort((a, b) => b.y - a.y); // mais recuado primeiro
      if (centrais.length > 0 && slot.id === centrais[0].id) return 'volante-contencao';
      if (centrais.length > 1 && slot.id === centrais[centrais.length - 1].id) return 'armador-classico';
      if (Math.abs(slot.x - 50) <= 15) return 'volante-contencao';
      return 'box-to-box';
    }
    case 'ATA': {
      const atas = slots.filter((s) => s.pos === 'ATA');
      if (atas.length === 1) return 'centroavante-fixo';
      if (atas.length === 2) {
        const ordenados = [...atas].sort((a, b) => a.y - b.y || Math.abs(a.x - 50) - Math.abs(b.x - 50));
        return slot.id === ordenados[0].id ? 'centroavante-fixo' : 'segundo-atacante';
      }
      if (slot.x < 40) return 'ponta-driblador';
      if (slot.x > 60) return 'ponta-invertido';
      return 'centroavante-fixo';
    }
  }
}

export type Harmonia = {
  /** Nota 0–100 da composição (72 = neutra/sem problemas). */
  nota: number;
  /** Multiplicador de força no motor (~0.92–1.02). */
  fator: number;
  alertas: string[];
};

/** Ids de função efetivos de cada slot da formação (configurado ou padrão do slot). */
export function funcoesEfetivas(tatica: TaticaTime | undefined): { slot: Slot; funcaoId: string }[] {
  const t = { ...TATICA_PADRAO, ...(tatica ?? {}) };
  const slots = FORMACAO_SLOTS[t.formacao] ?? FORMACAO_SLOTS['4-4-2'];
  return slots.map((slot) => ({
    slot,
    funcaoId: t.funcoesPorSlot?.[slot.id]?.funcao ?? funcaoPadraoSlot(slot, slots),
  }));
}

/** Avalia a HARMONIA do conjunto de funções sob a tática vigente. */
export function avaliarHarmonia(tatica: TaticaTime | undefined): Harmonia {
  const t = { ...TATICA_PADRAO, ...(tatica ?? {}) };
  const efetivas = funcoesEfetivas(tatica);
  const conta = (ids: string[]) => efetivas.filter((e) => ids.includes(e.funcaoId)).length;
  const alertas: string[] = [];
  let ajuste = 0;

  // 1) LARGURA: alguém precisa esticar o campo (ala ofensivo/pontas de linha).
  const largura = conta(['ala-ofensivo', 'ponta-driblador']);
  if (largura === 0 && t.estrategia !== 'dominio-meio') {
    const grave = t.estrategia === 'pontas';
    ajuste -= grave ? 0.05 : 0.03;
    alertas.push(grave
      ? 'Jogo pelas pontas SEM ninguém dando largura: a estratégia não tem executores.'
      : 'Ninguém dá largura: laterais contidos + pontas invertidos deixam o time espremido no meio.');
  }

  // 2) CONTENÇÃO: o meio precisa de escudo.
  const contencao = conta(['volante-contencao']) + 0.5 * conta(['box-to-box']);
  if (contencao < 1) {
    ajuste -= 0.04;
    alertas.push('Meio-campo sem escudo: nenhum volante de contenção — contra-ataques passam limpos.');
  }

  // 3) CRIAÇÃO: alguém precisa pensar o jogo.
  const criacao = conta(['regista', 'armador-classico', 'camisa-10-livre', 'falso-9']) + 0.5 * conta(['ala-invertido']);
  if (criacao === 0) {
    ajuste -= 0.04;
    alertas.push('Time sem criação: nenhum armador/regista — a bola não chega limpa no ataque.');
  }

  // 4) REFERÊNCIA DE ÁREA: cruzamentos e bolas paradas precisam de alvo.
  const referencia = conta(['centroavante-fixo', 'homem-referencia']);
  if (referencia === 0 && (t.estrategia === 'pontas' || t.estrategia === 'bola-parada')) {
    ajuste -= 0.03;
    alertas.push('Cruzamentos sem alvo: nenhum centroavante de área para atacar as bolas alçadas.');
  }

  // 5) DOIS FALSOS 9: ninguém ocupa a área.
  if (conta(['falso-9']) >= 2) {
    ajuste -= 0.02;
    alertas.push('Dois falsos 9: os dois flutuam e a área fica vazia na hora de definir.');
  }

  // 6) HERÓIS EM EXCESSO: duas funções de herói disputam a mesma bola.
  const herois = conta(['homem-referencia', 'camisa-10-livre']);
  if (herois > 1) {
    ajuste -= 0.03;
    alertas.push('Dois "donos do time" (Homem-Referência + Camisa 10 Livre): eles disputam a mesma bola.');
  }

  // 7) LADOS: dois pontas/alas fixados no MESMO lado se atropelam.
  const porLado = new Map<string, number>();
  for (const e of efetivas) {
    const lado = t.funcoesPorSlot?.[e.slot.id]?.especial?.lado;
    if (!lado || lado === 'livre') continue;
    if (!['ala-ofensivo', 'ala-invertido', 'ponta-driblador', 'ponta-invertido'].includes(e.funcaoId)) continue;
    porLado.set(lado, (porLado.get(lado) ?? 0) + 1);
  }
  for (const [lado, n] of porLado) {
    if (n >= 2) {
      ajuste -= 0.02;
      alertas.push(`Dois homens de lado fixados na ${lado === 'esquerda' ? 'esquerda' : 'direita'}: eles se atropelam no corredor.`);
    }
  }

  // 8) GOLEIRO-LÍBERO desperdiçado com bloco baixíssimo.
  const temGkLibero = efetivas.some((e) => e.funcaoId === 'goleiro-libero');
  const linha = t.sliders?.linhaDefensiva ?? 50;
  if (temGkLibero && linha < 35) {
    ajuste -= 0.01;
    alertas.push('Goleiro-líbero com linha recuada: a função não tem espaço para valer a pena.');
  }

  // Composição fechada sem nenhum furo rende um pequeno bônus de conjunto.
  if (alertas.length === 0) ajuste += 0.02;

  const fator = Math.max(0.92, Math.min(1.02, 1 + ajuste));
  const nota = Math.max(10, Math.min(95, Math.round(72 + ajuste * 350)));
  return { nota, fator, alertas };
}

/** Posição de um slot (auxiliar para consumidores). */
export function posDoSlot(slotId: string, formacao: TaticaTime['formacao']): Posicao | null {
  return (FORMACAO_SLOTS[formacao] ?? []).find((s) => s.id === slotId)?.pos ?? null;
}
