import { useState, useEffect, useMemo, useRef } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useNavigate } from 'react-router-dom';
import { useGameStore } from '../store/game';
import { useDatabaseStore } from '../store/database';
import { Escudo } from '../components/Escudo';
import { OverallBadge, DivergingBars } from '../components/viz';
import { simularPartida, obterTitularesFallback, fatorEnergia, forcaSetores, type ForcaSetores } from '../engine/simular';
import { aplicarPosJogo } from '../engine/posJogo';
import { aplicarQuimicaPreJogo, mapaPaises } from '../engine/quimica';
import { ajustarEscalacaoElegivel } from '../engine/disciplina';
import { escalarIAParaPartida, agendaPorTime } from '../engine/escalacao';
import { prepararTimeUsuarioParaPartida } from '../engine/taticaPartida';
import { disputaPenaltis, foiPenaltis, pairKey, splitPairKey, criarBonusParedao } from '../engine/matamata';
import { forcaElenco } from '../engine/economia';
import { estiloDoTime, type EstiloTime } from '../engine/scout';
import { standingsPorGrupo } from '../engine/grupos';
import { taticaEfetiva, fatorIntensidadeEnergia, fatorFadiga2Tempo } from '../engine/tatica';
import { estrategiaEfetiva } from '../engine/sintonia';
import { MENTALIDADE_INFO, FOCO_INFO } from '../types/domain';
import { playWhistle, playSuccess } from '../lib/sound';
import type { Partida, Time, Jogador, Jogada } from '../types/domain';
import { efeitoJogadasPartida } from '../engine/jogadas';

const escolher = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
const clampN = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const rnd = (a: number, b: number) => a + Math.floor(Math.random() * (b - a + 1));

/** Descrição do gol conforme a característica do autor. */
function descricaoGol(j: Jogador, teamName: string): string {
  if (j.caracteristica === 'Homem-Gol')
    return `🎯 GOOOL! O Homem-Gol ${j.nome} não perdoa dentro da área e estufa a rede para o ${teamName}!`;
  if (j.caracteristica === 'Foguete')
    return `⚡ GOL do ${teamName}! ${j.nome} dispara em velocidade, deixa o marcador para trás e finaliza!`;
  return escolher([
    `⚽ GOL do ${teamName}! ${j.nome} finaliza com categoria!`,
    `⚽ GOOOL! ${j.nome} aparece na hora certa e marca para o ${teamName}!`,
    `⚽ GOL do ${teamName}! Que precisão na finalização de ${j.nome}!`,
  ]);
}

/** Lance de perigo conforme o estilo de jogo do time. */
function descricaoLance(time: Time, estilo: EstiloTime): string {
  const n = time.apelido || time.nome;
  switch (estilo.chave) {
    case 'lateral':
      return escolher([`Cruzamento preciso vindo da lateral do ${n}, mas a zaga afasta de cabeça!`, `${n} avança pela ponta e cruza rasteiro na área — passou perto!`]);
    case 'meio':
      return escolher([`${n} troca passes no meio e arrisca de fora — a bola tira tinta da trave!`, `Posse paciente do ${n} e enfiada de bola perigosíssima na área!`]);
    case 'ataque':
      return escolher([`Contra-ataque veloz do ${n} e finalização cruzada — por pouco!`, `Lançamento direto para o ataque do ${n}, que perigo na frente do gol!`]);
    case 'defesa':
      return escolher([`${n} rouba a bola e sai rápido em contra-ataque mortal!`, `${n} bem postado, fecha os espaços e sai jogando com tranquilidade.`]);
  }
}

/** Sequência de cobranças (feita/perdida) que totaliza `golsA × golsB`, distribuída uniformemente. */
function gerarSequenciaPenaltis(golsA: number, golsB: number): { a: boolean[]; b: boolean[] } {
  const R = Math.max(5, golsA, golsB);
  const dist = (makes: number) =>
    Array.from({ length: R }, (_, i) => Math.floor(((i + 1) * makes) / R) > Math.floor((i * makes) / R));
  return { a: dist(golsA), b: dist(golsB) };
}

type PenaltiInfo = { teamA: string; teamB: string; golsA: number; golsB: number; winner: string; seq: { a: boolean[]; b: boolean[] } };

type TimelineEvent = {
  minuto: number;
  tipo: 'gol' | 'cartao_amarelo' | 'cartao_vermelho' | 'comentario' | 'substituicao';
  timeId?: string;
  descricao: string;
};

type Substituicao = { sai: Jogador; entra: Jogador; motivo: 'cansaco' | 'tecnica' };

/** Estatísticas da partida (derivadas de forma determinística no momento da simulação). */
type MatchStats = {
  posseM: number; posseV: number;
  finM: number; finV: number;
  alvoM: number; alvoV: number;
  escM: number; escV: number;
  faltasM: number; faltasV: number;
  defesasM: number; defesasV: number;
};

/**
 * SUBSTITUIÇÕES AUTOMÁTICAS no intervalo (até 3 por time): sai quem menos rende no 2º tempo
 * (habilidade × energia após a fadiga do intervalo) e entra o melhor do banco descansado —
 * mesma posição preferida (goleiro só por goleiro). Só troca se a melhora for real.
 */
function decidirSubstituicoes(t: Time, fFadiga: number): Substituicao[] {
  const titulares = obterTitularesFallback(t);
  const titularesIds = new Set(titulares.map((j) => j.id));
  const reservas = t.jogadores.filter((j) => !titularesIds.has(j.id) && j.escalado === 'reserva');
  // Times da IA muitas vezes não têm banco marcado: usa os melhores fora do 11.
  const banco = reservas.length > 0 ? reservas : t.jogadores.filter((j) => !titularesIds.has(j.id));

  // Rendimento no 2º tempo: quem está EM CAMPO sofre a fadiga do intervalo; o banco entra inteiro.
  const valor2T = (j: Jogador, emCampo: boolean) => {
    const energia = emCampo ? (j.energia ?? 100) * fFadiga : (j.energia ?? 100);
    return j.habilidade * fatorEnergia(energia);
  };

  const subs: Substituicao[] = [];
  const usados = new Set<string>();
  const candidatosSai = [...titulares].sort((a, b) => valor2T(a, true) - valor2T(b, true));

  for (const sai of candidatosSai) {
    if (subs.length >= 3) break;
    const pool = banco.filter(
      (e) => !usados.has(e.id) && (sai.posicao === 'GOL' ? e.posicao === 'GOL' : e.posicao !== 'GOL'),
    );
    const mesmaPosicao = pool.filter((e) => e.posicao === sai.posicao);
    const melhor = (mesmaPosicao.length > 0 ? mesmaPosicao : pool)
      .sort((a, b) => valor2T(b, false) - valor2T(a, false))[0];
    if (!melhor) continue;

    const exausto = (sai.energia ?? 100) * fFadiga < 55;
    const melhoraReal = valor2T(melhor, false) > valor2T(sai, true) * 1.06;
    if (melhoraReal || (exausto && valor2T(melhor, false) > valor2T(sai, true))) {
      subs.push({ sai, entra: melhor, motivo: exausto ? 'cansaco' : 'tecnica' });
      usados.add(melhor.id);
    }
  }
  return subs;
}

/** Média geral (def+mid+atk) de um setor de força. */
const geralSetor = (s: ForcaSetores) => (s.def + s.mid + s.atk) / 3;

/**
 * Estatísticas plausíveis da partida a partir da força dos setores e do placar. Deterministicamente
 * geradas dentro da simulação (Math.random roda uma vez por montagem, como o resto do jogo).
 */
function gerarEstatisticas(mandante: Time, visitante: Time, gm: number, gv: number, vermM: number, vermV: number): MatchStats {
  const sM = forcaSetores(mandante, taticaEfetiva(mandante));
  const sV = forcaSetores(visitante, taticaEfetiva(visitante));

  let posseM = Math.round(50 + (sM.mid - sV.mid) * 0.85 + 2.5); // leve vantagem de mando
  posseM = clampN(posseM, 33, 67);
  const posseV = 100 - posseM;

  const finM = clampN(Math.round(4 + sM.atk / 9 + gm * 1.8 + rnd(-1, 3)), gm + 2, 26);
  const finV = clampN(Math.round(4 + sV.atk / 9 + gv * 1.8 + rnd(-1, 3)), gv + 2, 26);
  const alvoM = clampN(Math.round(finM * 0.42) + gm, gm, finM);
  const alvoV = clampN(Math.round(finV * 0.42) + gv, gv, finV);
  const escM = clampN(Math.round(finM * 0.45) + rnd(0, 3), 0, 15);
  const escV = clampN(Math.round(finV * 0.45) + rnd(0, 3), 0, 15);
  const faltasM = rnd(7, 14) + vermM;
  const faltasV = rnd(7, 14) + vermV;
  const defesasM = clampN(alvoV - gv, 0, 20);
  const defesasV = clampN(alvoM - gm, 0, 20);

  return { posseM, posseV, finM, finV, alvoM, alvoV, escM, escV, faltasM, faltasV, defesasM, defesasV };
}

/**
 * Curva de MOMENTUM minuto a minuto (índice 0..90). Valores em [-100, 100]: positivo = pressão do
 * mandante, negativo = pressão do visitante. Base inclinada para o time mais forte + passeio aleatório
 * com reversão à média + impulsos (que decaem) quando sai um gol.
 */
function gerarMomentum(
  golsMDet: { minuto: number }[],
  golsVDet: { minuto: number }[],
  bias: number,
): number[] {
  const N = 91;
  const impulsos = [
    ...golsMDet.map((g) => ({ min: g.minuto, mag: 60 })),
    ...golsVDet.map((g) => ({ min: g.minuto, mag: -60 })),
  ];
  const arr: number[] = new Array(N);
  let v = bias;
  for (let m = 0; m < N; m++) {
    v += (bias - v) * 0.09; // reversão à média (base = força)
    v += (Math.random() - 0.5) * 24; // oscilação natural do jogo
    let imp = 0;
    for (const g of impulsos) {
      const d = m - g.min;
      if (d >= 0 && d < 13) imp += g.mag * Math.exp(-d / 4.5);
    }
    arr[m] = clampN(v + imp, -100, 100);
  }
  return arr;
}

function obterEscalacaoAoVivo(
  time: Time,
  showcaseMatch: SimSingleMatch,
  minutoAtual: number,
  isMandante: boolean
) {
  const subs = isMandante ? showcaseMatch.subsM : showcaseMatch.subsV;
  const allPlayers = time.jogadores;
  const startersInitial = obterTitularesFallback(time);
  const startersInitialIds = new Set(startersInitial.map(j => j.id));
  
  const hasMarkedReserves = allPlayers.some(j => j.escalado === 'reserva');
  const reservesPool = hasMarkedReserves 
    ? allPlayers.filter(j => j.escalado === 'reserva') 
    : allPlayers.filter(j => !startersInitialIds.has(j.id));
  const reservesInitialIds = new Set(reservesPool.map(j => j.id));
  
  if (minutoAtual < 46) {
    const titulares = allPlayers.filter(j => startersInitialIds.has(j.id));
    const reservas = allPlayers.filter(j => reservesInitialIds.has(j.id) && !startersInitialIds.has(j.id));
    return { titulares, reservas };
  } else {
    const saiIds = new Set(subs.map(s => s.sai.id));
    const entraIds = new Set(subs.map(s => s.entra.id));
    
    const titulares = allPlayers.filter(j => 
      (startersInitialIds.has(j.id) && !saiIds.has(j.id)) || entraIds.has(j.id)
    );
    const reservas = allPlayers.filter(j => 
      (reservesInitialIds.has(j.id) && !entraIds.has(j.id)) || saiIds.has(j.id)
    );
    return { titulares, reservas };
  }
}

// ─────────────── Relatório do Analista ───────────────

type TipoNota = 'bom' | 'ruim' | 'neutro';
type NotaAnalise = { icone: string; titulo: string; tipo: TipoNota; texto: string };
type Relatorio = {
  resultado: 'vitoria' | 'empate' | 'derrota';
  veredito: string;
  nota: number;
  craque: { jogador: Jogador; motivo: string } | null;
  formacao: NotaAnalise;
  estrategia: NotaAnalise;
  notas: NotaAnalise[];
  comparativo: { label: string; left: number; right: number; suffix?: string }[];
  advNome: string;
  meuNome: string;
};

function gerarRelatorio(usm: SimSingleMatch, timeUsuarioId: string, playbook: Jogada[] = []): Relatorio {
  const ehMandante = usm.mandante.id === timeUsuarioId;
  const meu = ehMandante ? usm.mandante : usm.visitante;
  const adv = ehMandante ? usm.visitante : usm.mandante;
  const golsMeu = ehMandante ? usm.golsMandante : usm.golsVisitante;
  const golsSof = ehMandante ? usm.golsVisitante : usm.golsMandante;
  const st = usm.stats;
  const posse = ehMandante ? st.posseM : st.posseV;
  const fin = ehMandante ? st.finM : st.finV;
  const alvo = ehMandante ? st.alvoM : st.alvoV;
  const meusGolsDet = ehMandante ? usm.golsMDet : usm.golsVDet;
  const golsSofDet = ehMandante ? usm.golsVDet : usm.golsMDet;
  const meusCartoes = ehMandante ? usm.cartoesM : usm.cartoesV;
  const tat = taticaEfetiva(meu);
  const resultado: Relatorio['resultado'] = golsMeu > golsSof ? 'vitoria' : golsMeu < golsSof ? 'derrota' : 'empate';
  const favorito = meu.overall - adv.overall; // > 0 = eu era favorito
  const ment = tat.mentalidade;
  const agressivo = ment === 'ofensivo' || ment === 'pressao';
  const cauteloso = ment === 'retranca' || ment === 'defensivo';
  const mLabel = MENTALIDADE_INFO[ment].label;

  // Craque da partida: artilheiro do jogo; senão o titular de maior habilidade.
  let craque: Relatorio['craque'] = null;
  if (meusGolsDet.length) {
    const counts: Record<string, number> = {};
    meusGolsDet.forEach((g) => { counts[g.jogadorId] = (counts[g.jogadorId] || 0) + 1; });
    const best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    const j = meu.jogadores.find((x) => x.id === best[0]);
    if (j) craque = { jogador: j, motivo: `Autor de ${best[1]} gol${best[1] > 1 ? 's' : ''} na partida.` };
  }
  if (!craque) {
    const j = [...obterTitularesFallback(meu)].sort((a, b) => b.habilidade - a.habilidade)[0];
    if (j) craque = { jogador: j, motivo: 'Melhor desempenho técnico da equipe em campo.' };
  }

  const notas: NotaAnalise[] = [];

  // Ataque
  if (golsMeu >= 3) notas.push({ icone: '⚽', titulo: 'Ataque inspirado', tipo: 'bom', texto: `${golsMeu} gols marcados — o setor ofensivo funcionou muito bem.` });
  else if (fin >= 10 && golsMeu <= 1) notas.push({ icone: '🎯', titulo: 'Falta pontaria', tipo: 'ruim', texto: `${fin} finalizações e apenas ${golsMeu} gol — muito desperdício na frente do gol.` });
  else if (golsMeu === 0) notas.push({ icone: '🥶', titulo: 'Ataque apagado', tipo: 'ruim', texto: 'Não conseguiu balançar as redes. Precisa criar chances mais claras.' });
  else notas.push({ icone: '⚽', titulo: 'Ataque equilibrado', tipo: 'neutro', texto: `${golsMeu} gol${golsMeu > 1 ? 's' : ''} em ${fin} finalizações (${alvo} no alvo).` });

  // Defesa
  if (golsSof === 0) notas.push({ icone: '🛡️', titulo: 'Defesa sólida', tipo: 'bom', texto: 'Não sofreu gols — sistema defensivo bem postado e concentrado.' });
  else if (golsSof >= 3) notas.push({ icone: '🚨', titulo: 'Defesa vazada', tipo: 'ruim', texto: `Sofreu ${golsSof} gols. A linha defensiva foi exposta com frequência.` });
  else notas.push({ icone: '🛡️', titulo: 'Defesa razoável', tipo: 'neutro', texto: `Sofreu ${golsSof} gol${golsSof > 1 ? 's' : ''}; dá para ajustar a marcação.` });

  // Posse × resultado
  if (posse >= 58 && resultado !== 'vitoria') notas.push({ icone: '🔄', titulo: 'Posse estéril', tipo: 'ruim', texto: `Teve ${posse}% de posse mas não traduziu em resultado. Faltou objetividade.` });
  else if (posse <= 42 && resultado === 'vitoria') notas.push({ icone: '⚡', titulo: 'Eficiência letal', tipo: 'bom', texto: `Venceu com apenas ${posse}% de posse — mortal nos contra-ataques.` });
  else if (posse >= 58) notas.push({ icone: '🎛️', titulo: 'Controle de jogo', tipo: 'bom', texto: `Dominou a posse (${posse}%) e ditou o ritmo da partida.` });

  // Indisciplina
  const vermelhos = meusCartoes.filter((c) => c.tipo === 'vermelho').length;
  if (vermelhos > 0) notas.push({ icone: '🟥', titulo: 'Indisciplina', tipo: 'ruim', texto: `${vermelhos} expulsão(ões) — a equipe perdeu força e foi penalizada pela arbitragem.` });

  // 📖 Jogadas ensaiadas (playbook): quantas dispararam e o que renderam nesta partida.
  const efJogadas = efeitoJogadasPartida(meu, adv.tatica, playbook);
  for (const det of efJogadas.detalhes.slice(0, 3)) {
    const disparos = Math.round(det.ocorrencias * 10) / 10;
    if (det.impacto > 0.01) {
      notas.push({ icone: '📖', titulo: `Ensaiada: ${det.jogada.nome}`, tipo: 'bom',
        texto: `Disparou ~${disparos}× (nota ${det.nota}) e gerou chances claras — laboratório valendo pontos.` });
    } else if (det.impacto < -0.005) {
      notas.push({ icone: '📖', titulo: `Ensaiada: ${det.jogada.nome}`, tipo: 'ruim',
        texto: `Nota ${det.nota}: a jogada morre no gargalo e virou perda de bola perigosa ~${disparos}× — redesenhe ou troque o executor.` });
    } else {
      notas.push({ icone: '📖', titulo: `Ensaiada: ${det.jogada.nome}`, tipo: 'neutro',
        texto: `Disparou ~${disparos}× sem efeito claro (nota ${det.nota}). Dá para lapidar o passo mais fraco.` });
    }
  }

  // Física (intensidade × gols sofridos tardios)
  const golsSofTarde = golsSofDet.filter((g) => g.minuto >= 60).length;
  if (tat.intensidade === 'intensa' && golsSofTarde >= 2)
    notas.push({ icone: '🔋', titulo: 'Queda física', tipo: 'ruim', texto: 'A intensidade Intensa cobrou o preço: o time caiu de produção e sofreu no fim.' });
  else if (tat.intensidade === 'cadenciado' && resultado === 'derrota')
    notas.push({ icone: '🔋', titulo: 'Falta de pegada', tipo: 'neutro', texto: 'Ritmo Cadenciado poupou fôlego, mas faltou intensidade para pressionar o adversário.' });

  // Formação: quantos titulares jogam na formação preferida
  const tit = obterTitularesFallback(meu);
  const naPreferida = tit.filter((j) => j.formacaoPreferida === tat.formacao).length;
  let formacao: NotaAnalise;
  if (naPreferida >= 6) formacao = { icone: '📋', titulo: `Formação ${tat.formacao}`, tipo: 'bom', texto: `${naPreferida} titulares rendem na formação preferida — o time está confortável no ${tat.formacao}.` };
  else if (naPreferida <= 2) formacao = { icone: '📋', titulo: `Formação ${tat.formacao}`, tipo: 'ruim', texto: `Só ${naPreferida} titular${naPreferida === 1 ? '' : 'es'} rende${naPreferida === 1 ? '' : 'm'} bem no ${tat.formacao}. Considere um esquema mais adequado ao elenco.` };
  else formacao = { icone: '📋', titulo: `Formação ${tat.formacao}`, tipo: 'neutro', texto: `O ${tat.formacao} atendeu, mas há margem para encaixar melhor os jogadores.` };

  // Estratégia: mentalidade × resultado × favoritismo
  let estrategia: NotaAnalise;
  const focoLabel = FOCO_INFO[tat.focoAtaque].label.toLowerCase();
  if (resultado === 'vitoria') {
    if (agressivo) estrategia = { icone: '♟️', titulo: `Estratégia ${mLabel}`, tipo: 'bom', texto: `A postura ${mLabel} (ataque ${focoLabel}) sufocou o adversário e trouxe a vitória. Aposta premiada.` };
    else if (cauteloso && favorito < 0) estrategia = { icone: '♟️', titulo: `Estratégia ${mLabel}`, tipo: 'bom', texto: `Jogando de forma ${mLabel} contra um favorito, o time segurou o resultado com muita inteligência.` };
    else estrategia = { icone: '♟️', titulo: `Estratégia ${mLabel}`, tipo: 'bom', texto: `A abordagem ${mLabel} equilibrou o jogo e garantiu os 3 pontos.` };
  } else if (resultado === 'empate') {
    if (agressivo && golsSof >= 2) estrategia = { icone: '♟️', titulo: `Estratégia ${mLabel}`, tipo: 'neutro', texto: `A pegada ${mLabel} criou chances, mas deixou a defesa exposta — ficou no empate.` };
    else if (cauteloso && favorito > 3) estrategia = { icone: '♟️', titulo: `Estratégia ${mLabel}`, tipo: 'ruim', texto: `Sendo favorito, a postura ${mLabel} foi tímida demais e custou a vitória.` };
    else estrategia = { icone: '♟️', titulo: `Estratégia ${mLabel}`, tipo: 'neutro', texto: `A estratégia ${mLabel} garantiu um ponto; faltou um algo a mais para vencer.` };
  } else {
    if (agressivo && golsSof >= 2) estrategia = { icone: '♟️', titulo: `Estratégia ${mLabel}`, tipo: 'ruim', texto: `A postura ${mLabel} deixou muitos espaços e o adversário aproveitou. Reveja o equilíbrio defensivo.` };
    else if (cauteloso) estrategia = { icone: '♟️', titulo: `Estratégia ${mLabel}`, tipo: 'ruim', texto: `A postura ${mLabel} foi passiva demais e não incomodou o adversário. Ouse mais no ataque.` };
    else estrategia = { icone: '♟️', titulo: `Estratégia ${mLabel}`, tipo: 'ruim', texto: `A estratégia ${mLabel} não funcionou hoje; ajuste a abordagem para o próximo jogo.` };
  }

  // Nota de desempenho (1-10)
  let n = 5;
  n += resultado === 'vitoria' ? 2.6 : resultado === 'derrota' ? -2 : 0.3;
  n += Math.min(1.6, golsMeu * 0.55);
  n -= Math.min(2, golsSof * 0.55);
  if (favorito < -5 && resultado === 'vitoria') n += 1.2; // zebra a favor
  if (favorito > 8 && resultado === 'derrota') n -= 1; // tropeço contra time fraco
  const nota = clampN(Math.round(n * 10) / 10, 1, 10);

  const veredito =
    resultado === 'vitoria'
      ? (golsMeu - golsSof >= 3 ? 'Vitória convincente! 🎉' : 'Vitória importante! ✅')
      : resultado === 'empate'
        ? 'Empate — dá para crescer ➖'
        : (golsSof - golsMeu >= 3 ? 'Derrota dura. Hora de reagir ❌' : 'Derrota por detalhes ❌');

  const meuNome = meu.apelido || meu.nome;
  const advNome = adv.apelido || adv.nome;
  const comparativo = [
    { label: 'Posse de bola', left: ehMandante ? st.posseM : st.posseV, right: ehMandante ? st.posseV : st.posseM, suffix: '%' },
    { label: 'Finalizações', left: ehMandante ? st.finM : st.finV, right: ehMandante ? st.finV : st.finM },
    { label: 'No alvo', left: ehMandante ? st.alvoM : st.alvoV, right: ehMandante ? st.alvoV : st.alvoM },
    { label: 'Escanteios', left: ehMandante ? st.escM : st.escV, right: ehMandante ? st.escV : st.escM },
    { label: 'Faltas', left: ehMandante ? st.faltasM : st.faltasV, right: ehMandante ? st.faltasV : st.faltasM },
  ];

  return { resultado, veredito, nota, craque, formacao, estrategia, notas, comparativo, advNome, meuNome };
}

type SimSingleMatch = {
  partida: Partida;
  mandante: Time;
  visitante: Time;
  golsMandante: number;
  golsVisitante: number;
  golsMDet: { minuto: number; jogadorNome: string; jogadorId: string }[];
  golsVDet: { minuto: number; jogadorNome: string; jogadorId: string }[];
  cartoesM: { minuto: number; jogadorNome: string; jogadorId: string; tipo: 'amarelo' | 'vermelho' }[];
  cartoesV: { minuto: number; jogadorNome: string; jogadorId: string; tipo: 'amarelo' | 'vermelho' }[];
  events: TimelineEvent[];
  momentum: number[];
  stats: MatchStats;
  subsM: Substituicao[];
  subsV: Substituicao[];
};

// ─────────────── Gráfico de Momentum ───────────────

function MomentumChart({
  momentum,
  minuto,
  corM,
  corV,
  nomeM,
  nomeV,
}: {
  momentum: number[];
  minuto: number;
  corM: string;
  corV: string;
  nomeM: string;
  nomeV: string;
}) {
  const width = 640;
  const height = 150;
  const padL = 8, padR = 8, padT = 14, padB = 18;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const midY = padT + plotH / 2;
  const upTo = Math.min(90, Math.max(1, minuto));
  const xOf = (m: number) => padL + (m / 90) * plotW;
  const yOf = (val: number) => midY - (val / 100) * (plotH / 2);

  const pts: [number, number][] = [];
  for (let m = 0; m <= upTo; m++) pts.push([xOf(m), yOf(momentum[m] ?? 0)]);
  const line = pts.map(([x, y]) => `${x},${y}`).join(' ');
  const areaPos = `${pts[0][0]},${midY} ${line} ${pts[pts.length - 1][0]},${midY}`;
  const cur = momentum[upTo] ?? 0;

  return (
    <div className="mom-wrap">
      <div className="mom-head">
        <span className="mom-lbl" style={{ color: corM }}>▲ {nomeM}</span>
        <span className="mom-now">
          {cur > 8 ? `Pressão do ${nomeM}` : cur < -8 ? `Pressão do ${nomeV}` : 'Jogo equilibrado'}
        </span>
        <span className="mom-lbl" style={{ color: corV }}>▼ {nomeV}</span>
      </div>
      <svg width="100%" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" style={{ display: 'block' }}>
        <defs>
          <clipPath id="mom-top"><rect x={0} y={0} width={width} height={midY} /></clipPath>
          <clipPath id="mom-bot"><rect x={0} y={midY} width={width} height={height - midY} /></clipPath>
        </defs>
        {/* bandas de fundo */}
        <rect x={padL} y={padT} width={plotW} height={plotH / 2} fill={corM} opacity={0.04} />
        <rect x={padL} y={midY} width={plotW} height={plotH / 2} fill={corV} opacity={0.04} />
        {/* linha central */}
        <line x1={padL} x2={width - padR} y1={midY} y2={midY} stroke="var(--border)" strokeWidth={1.5} />
        {/* áreas coloridas por lado */}
        <polygon points={areaPos} fill={corM} opacity={0.55} clipPath="url(#mom-top)" />
        <polygon points={areaPos} fill={corV} opacity={0.55} clipPath="url(#mom-bot)" />
        {/* contorno */}
        <polyline points={line} fill="none" stroke="rgba(17,24,39,0.35)" strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
        {/* marcador atual */}
        <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r={4} fill={cur >= 0 ? corM : corV} stroke="#fff" strokeWidth={1.5} />
        {/* eixo de minutos */}
        {[0, 15, 30, 45, 60, 75, 90].map((mk) => (
          <g key={mk}>
            <line x1={xOf(mk)} x2={xOf(mk)} y1={padT} y2={height - padB} stroke="var(--border-soft)" strokeWidth={1} opacity={0.7} />
            <text x={xOf(mk)} y={height - 4} textAnchor="middle" fontSize={10} fill="var(--muted)">{mk}'</text>
          </g>
        ))}
      </svg>
    </div>
  );
}

// ─────────────── Linha de jogo (usada nos painéis de rodada/grupo/ao vivo) ───────────────

type LivePlacar = { m: number | null; v: number | null; live: boolean; encerrada: boolean };

function MatchRow({
  p,
  timesPorId,
  placar,
  timeUsuarioId,
}: {
  p: Partida;
  timesPorId: Map<string, Time>;
  placar: LivePlacar;
  timeUsuarioId: string | null;
}) {
  const tm = timesPorId.get(p.mandanteId);
  const tv = timesPorId.get(p.visitanteId);
  const meu = p.mandanteId === timeUsuarioId || p.visitanteId === timeUsuarioId;
  const scoreTxt = placar.m == null ? '–' : `${placar.m}`;
  const scoreTxt2 = placar.v == null ? '–' : `${placar.v}`;
  return (
    <div className={`mrow${meu ? ' meu' : ''}`}>
      <div className="mrow-team">
        {tm && <Escudo src={tm.escudo} nome={tm.nome} cor1={tm.corPrimaria} cor2={tm.corSecundaria} />}
        <span style={{ fontWeight: p.mandanteId === timeUsuarioId ? 800 : 500 }}>{tm?.apelido || tm?.nome || '—'}</span>
      </div>
      <div className={`mrow-score${placar.live ? ' live' : ''}`}>
        <span>{scoreTxt}</span><span className="mrow-x">×</span><span>{scoreTxt2}</span>
      </div>
      <div className="mrow-team right">
        <span style={{ fontWeight: p.visitanteId === timeUsuarioId ? 800 : 500 }}>{tv?.apelido || tv?.nome || '—'}</span>
        {tv && <Escudo src={tv.escudo} nome={tv.nome} cor1={tv.corPrimaria} cor2={tv.corSecundaria} />}
      </div>
    </div>
  );
}

export function PartidaAoVivo() {
  const navigate = useNavigate();
  const { dataAtual, partidas, timeUsuarioId, ligaUsuarioId, completarRodada, taticasSalvas, taticasPorPartida, playbook } = useGameStore(useShallow((s) => ({ dataAtual: s.dataAtual, partidas: s.partidas, timeUsuarioId: s.timeUsuarioId, ligaUsuarioId: s.ligaUsuarioId, completarRodada: s.completarRodada, taticasSalvas: s.taticasSalvas, taticasPorPartida: s.taticasPorPartida, playbook: s.playbook })));
  const { times, ligas, selecoes, agentesLivres } = useDatabaseStore(useShallow((s) => ({
    times: s.times,
    ligas: s.ligas,
    selecoes: s.selecoes,
    agentesLivres: s.agentesLivres,
  })));

  const [minuto, setMinuto] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [velocidade, setVelocidade] = useState(100); // ms por tick — padrão 5x
  const [penaltiRevelados, setPenaltiRevelados] = useState(0); // nº de cobranças já reveladas
  const [rodadaSel, setRodadaSel] = useState<number | null>(null); // rodada exibida no painel liga
  const [gruposAbertos, setGruposAbertos] = useState<Record<number, boolean>>({});

  const feedRef = useRef<HTMLDivElement>(null);

  const [mostrarModalPenaltis, setMostrarModalPenaltis] = useState(true);

  // 1. Pre-simulate all matches on mount
  const simData = useMemo(() => {
    const playerIndice = new Map<string, Jogador>();
    times.forEach((t) => t.jogadores.forEach((j) => playerIndice.set(j.id, j)));
    (agentesLivres ?? []).forEach((j) => playerIndice.set(j.id, j));

    const materializarSelecao = (sel: Time) => {
      const convocados = sel.convocados ?? [];
      const jogadores = convocados
        .map((id) => playerIndice.get(id))
        .filter((j): j is Jogador => j != null);
      const escalacao = sel.escalacaoSelecao ?? {};
      sel.jogadores = jogadores.map((j) => ({
        ...structuredClone(j),
        escalado: escalacao[j.id] ?? 'cortado',
      }));
    };

    const allTimesCloned = new Map<string, Time>();
    times.forEach((t) => allTimesCloned.set(t.id, structuredClone(t)));
    selecoes.forEach((s) => {
      const clonedSel = structuredClone(s);
      materializarSelecao(clonedSel);
      allTimesCloned.set(s.id, clonedSel);
    });

    // Partidas da rodada: as de HOJE + eventuais jogos ATRASADOS ainda não disputados (data <= hoje),
    // para que um jogo do usuário que ficou para trás (ou o backlog de um save preso) seja jogado.
    const rodadaPartidas = partidas.filter((p) => !p.jogada && p.data != null && p.data <= dataAtual);
    const ligasPorIdSim = new Map(ligas.map((l) => [l.id, l]));
    const agenda = agendaPorTime(partidas);

    const userMatch = rodadaPartidas.find(
      (p) => p.mandanteId === timeUsuarioId || p.visitanteId === timeUsuarioId
    );

    const simulatedMatches: SimSingleMatch[] = rodadaPartidas
      .map((p) => {
        const mandante = allTimesCloned.get(p.mandanteId);
        const visitante = allTimesCloned.get(p.visitanteId);
        if (!mandante || !visitante) return null;

        // 🤖 IA escala para este jogo (rotação por prioridade de competição e energia).
        if (mandante.id !== timeUsuarioId) escalarIAParaPartida(mandante, p, partidas, ligasPorIdSim, dataAtual, agenda);
        if (visitante.id !== timeUsuarioId) escalarIAParaPartida(visitante, p, partidas, ligasPorIdSim, dataAtual, agenda);

        // 👤 USUÁRIO: tática salva pré-selecionada para ESTA partida + filas de preferência.
        if (mandante.id === timeUsuarioId || visitante.id === timeUsuarioId) {
          const meu = mandante.id === timeUsuarioId ? mandante : visitante;
          prepararTimeUsuarioParaPartida(meu, p, taticasSalvas, taticasPorPartida, dataAtual);
        }

        // ⚖️ Suspensos nesta competição e lesionados ficam fora — entra o próximo da fila.
        ajustarEscalacaoElegivel(mandante, p.ligaId, dataAtual);
        ajustarEscalacaoElegivel(visitante, p.ligaId, dataAtual);

        const startersM = obterTitularesFallback(mandante);
        const startersV = obterTitularesFallback(visitante);
        const startersMIds = new Set(startersM.map((j) => j.id));
        const startersVIds = new Set(startersV.map((j) => j.id));

        // Química da partida = entrosamento do XI escalado (o motor lê time.quimica).
        aplicarQuimicaPreJogo(mandante, startersMIds, mapaPaises(useDatabaseStore.getState().paises));
        aplicarQuimicaPreJogo(visitante, startersVIds, mapaPaises(useDatabaseStore.getState().paises));

        // FADIGA EM TEMPO REAL: 1º tempo com energia atual; 2º tempo com energia reduzida conforme a
        // intensidade (Intensa começa forte mas murcha no fim, abrindo espaço para sofrer gols tarde).
        const r1 = simularPartida(p, mandante, visitante, 0.5, { playbook });

        const events: TimelineEvent[] = [];

        // 🔁 SUBSTITUIÇÕES no intervalo (até 3 por time): o 2º tempo é simulado com o novo XI.
        const fFadigaM = fatorFadiga2Tempo(taticaEfetiva(mandante).intensidade);
        const fFadigaV = fatorFadiga2Tempo(taticaEfetiva(visitante).intensidade);
        const subsM = decidirSubstituicoes(mandante, fFadigaM);
        const subsV = decidirSubstituicoes(visitante, fFadigaV);

        const registrarSubs = (subs: Substituicao[], time: Time) => {
          subs.forEach((s) => {
            events.push({
              minuto: 46,
              tipo: 'substituicao',
              timeId: time.id,
              descricao: `🔁 Substituição no intervalo (${time.apelido || time.nome}): SAI ${s.sai.nome} ${s.motivo === 'cansaco' ? `(sem fôlego, ⚡${s.sai.energia}%)` : '(opção técnica)'} · ENTRA ${s.entra.nome} (${s.entra.posicao}, ${s.entra.habilidade})`,
            });
          });
        };
        registrarSubs(subsM, mandante);
        registrarSubs(subsV, visitante);

        // Aplica fadiga do intervalo + troca o XI (sai → banco, entra → titular) para o 2º tempo.
        const fadigarComSubs = (t: Time, f: number, subs: Substituicao[]): Time => {
          const saiIds = new Set(subs.map((s) => s.sai.id));
          const entraIds = new Set(subs.map((s) => s.entra.id));
          return {
            ...t,
            escalacaoCampo: {}, // arranjo manual não vale mais após as trocas
            jogadores: t.jogadores.map((j) => ({
              ...j,
              // Quem JOGOU o 1º tempo chega cansado ao 2º; quem entra do banco vem inteiro.
              energia: entraIds.has(j.id)
                ? (j.energia ?? 100)
                : Math.max(10, Math.round((j.energia ?? 100) * f)),
              escalado: saiIds.has(j.id)
                ? ('reserva' as const)
                : entraIds.has(j.id)
                  ? ('titular' as const)
                  : j.escalado,
            })),
          };
        };
        const mandante2T = fadigarComSubs(mandante, fFadigaM, subsM);
        const visitante2T = fadigarComSubs(visitante, fFadigaV, subsV);
        const startersM2 = obterTitularesFallback(mandante2T);
        const startersV2 = obterTitularesFallback(visitante2T);

        const r2 = simularPartida(p, mandante2T, visitante2T, 0.5, { playbook });
        const gm = r1.golsMandante + r2.golsMandante;
        const gv = r1.golsVisitante + r2.golsVisitante;

        // Helper to distribute goals to players (com faixa de minutos do tempo correspondente).
        const atribuirGols = (
          starters: Jogador[],
          qtdGols: number,
          teamName: string,
          teamId: string,
          minMin: number,
          maxMin: number,
        ) => {
          if (starters.length === 0 || qtdGols <= 0) return [];
          const pesoPosicao = (pos: string) => {
            if (pos === 'ATA') return 5;
            if (pos === 'MEI') return 3;
            if (pos === 'LAT' || pos === 'ZAG') return 1;
            return 0;
          };

          const pool: Jogador[] = [];
          starters.forEach((j) => {
            const peso = pesoPosicao(j.posicao);
            for (let i = 0; i < peso; i++) pool.push(j);
          });

          const poolAlvo = pool.length > 0 ? pool : starters;
          const golsDet = [];
          for (let g = 0; g < qtdGols; g++) {
            const lucky = poolAlvo[Math.floor(Math.random() * poolAlvo.length)];

            // Apply state change to cloned team
            const targetTeam = mandante.id === teamId ? mandante : visitante;
            const pIdx = targetTeam.jogadores.findIndex((j) => j.id === lucky.id);
            if (pIdx !== -1) {
              const ply = targetTeam.jogadores[pIdx];
              ply.gols = (ply.gols ?? 0) + 1;
              ply.moral = Math.min(100, (ply.moral ?? 70) + 5);
            }

            const minutoGol = Math.min(90, Math.floor(Math.random() * (maxMin - minMin + 1)) + minMin);
            golsDet.push({ minuto: minutoGol, jogadorNome: lucky.nome, jogadorId: lucky.id });
            events.push({
              minuto: minutoGol,
              tipo: 'gol',
              timeId: teamId,
              descricao: descricaoGol(lucky, teamName),
            });
          }
          return golsDet;
        };

        // Gols do 2º tempo saem do XI PÓS-SUBSTITUIÇÕES (quem entrou pode marcar).
        const golsMDet = [
          ...atribuirGols(startersM, r1.golsMandante, mandante.nome, mandante.id, 1, 45),
          ...atribuirGols(startersM2, r2.golsMandante, mandante.nome, mandante.id, 47, 90),
        ];
        const golsVDet = [
          ...atribuirGols(startersV, r1.golsVisitante, visitante.nome, visitante.id, 1, 45),
          ...atribuirGols(startersV2, r2.golsVisitante, visitante.nome, visitante.id, 47, 90),
        ];

        // Cards generation
        const gerarCartoes = (starters: Jogador[], teamName: string, teamId: string) => {
          const cartoesDet: any[] = [];
          starters.forEach((j) => {
            if (Math.random() < 0.08) {
              const minYellow = Math.floor(Math.random() * 85) + 1;

              const targetTeam = mandante.id === teamId ? mandante : visitante;
              const pIdx = targetTeam.jogadores.findIndex((x) => x.id === j.id);
              if (pIdx !== -1) {
                targetTeam.jogadores[pIdx].cartoes = (targetTeam.jogadores[pIdx].cartoes ?? 0) + 1;
              }

              cartoesDet.push({
                minuto: minYellow,
                jogadorNome: j.nome,
                jogadorId: j.id,
                tipo: 'amarelo',
              });
              events.push({
                minuto: minYellow,
                tipo: 'cartao_amarelo',
                timeId: teamId,
                descricao: `🟨 Cartão Amarelo para ${j.nome} (${teamName}) por falta dura.`,
              });

              if (Math.random() < 0.05) {
                const minRed = Math.min(89, minYellow + Math.floor(Math.random() * (90 - minYellow)));

                if (pIdx !== -1) {
                  targetTeam.jogadores[pIdx].cartoes =
                    (targetTeam.jogadores[pIdx].cartoes ?? 0) + 1;
                }

                cartoesDet.push({
                  minuto: minRed,
                  jogadorNome: j.nome,
                  jogadorId: j.id,
                  tipo: 'vermelho',
                });
                events.push({
                  minuto: minRed,
                  tipo: 'cartao_vermelho',
                  timeId: teamId,
                  descricao: `🟥 Segundo Cartão Amarelo e Vermelho! ${j.nome} (${teamName}) é expulso!`,
                });
              }
            } else if (Math.random() < 0.01) {
              const minRed = Math.floor(Math.random() * 88) + 1;

              const targetTeam = mandante.id === teamId ? mandante : visitante;
              const pIdx = targetTeam.jogadores.findIndex((x) => x.id === j.id);
              if (pIdx !== -1) {
                targetTeam.jogadores[pIdx].cartoes = (targetTeam.jogadores[pIdx].cartoes ?? 2);
              }

              cartoesDet.push({
                minuto: minRed,
                jogadorNome: j.nome,
                jogadorId: j.id,
                tipo: 'vermelho',
              });
              events.push({
                minuto: minRed,
                tipo: 'cartao_vermelho',
                timeId: teamId,
                descricao: `🟥 Vermelho Direto! ${j.nome} (${teamName}) recebe vermelho direto por falta violenta!`,
              });
            }
          });
          return cartoesDet;
        };

        const cartoesM = gerarCartoes(startersM, mandante.nome, mandante.id);
        const cartoesV = gerarCartoes(startersV, visitante.nome, visitante.id);

        // Pós-jogo: energia/moral + traits + custo de energia da intensidade tática.
        aplicarPosJogo(mandante, startersMIds, gm, gv, fatorIntensidadeEnergia(taticaEfetiva(mandante).intensidade), { estrategiaCraque: estrategiaEfetiva(mandante.tatica) === 'jogar-pelo-craque' });
        aplicarPosJogo(visitante, startersVIds, gv, gm, fatorIntensidadeEnergia(taticaEfetiva(visitante).intensidade), { estrategiaCraque: estrategiaEfetiva(visitante.tatica) === 'jogar-pelo-craque' });

        // Ajuste das SUBSTITUIÇÕES: quem saiu jogou só ~1 tempo (devolve parte da energia);
        // quem entrou não descansou (desfaz a recuperação de banco) e gasta meio jogo.
        const ajustarEnergiaSubs = (t: Time, subs: Substituicao[]) => {
          for (const s of subs) {
            const sai = t.jogadores.find((j) => j.id === s.sai.id);
            if (sai) sai.energia = Math.min(100, (sai.energia ?? 100) + 4);
            const entra = t.jogadores.find((j) => j.id === s.entra.id);
            if (entra) {
              entra.energia = Math.max(15, (entra.energia ?? 100) - 23); // -18 (recup. de banco) -5 (meio jogo)
              entra.jogos = (entra.jogos ?? 0) + 1;
            }
          }
        };
        ajustarEnergiaSubs(mandante, subsM);
        ajustarEnergiaSubs(visitante, subsV);

        // Comentários CONTEXTUAIS (jogo do usuário): lances de perigo conforme o estilo de cada
        // time e defesas espetaculares de goleiros com a característica Paredão.
        if (p.id === userMatch?.id) {
          const estiloM = estiloDoTime(mandante);
          const estiloV = estiloDoTime(visitante);
          const goleiroParedao = (time: Time) => time.jogadores.find((j) => j.posicao === 'GOL' && j.caracteristica === 'Paredão');
          const golM = goleiroParedao(mandante);
          const golV = goleiroParedao(visitante);

          const gerarComentario = (): string => {
            const r = Math.random();
            if (golM && r < 0.18) return `🧤 MILAGRE! ${golM.nome}, o Paredão do ${mandante.apelido || mandante.nome}, faz uma defesa impossível embaixo das traves!`;
            if (golV && r < 0.36) return `🧤 MILAGRE! ${golV.nome}, o Paredão do ${visitante.apelido || visitante.nome}, espalma para escanteio em grande estilo!`;
            return Math.random() < 0.5 ? descricaoLance(mandante, estiloM) : descricaoLance(visitante, estiloV);
          };

          const qtdComents = Math.floor(Math.random() * 4) + 6; // 6 a 9
          const minsUsados = new Set(events.map((e) => e.minuto));
          for (let i = 0; i < qtdComents; i++) {
            let minCom = Math.floor(Math.random() * 88) + 1;
            while (minsUsados.has(minCom)) minCom = Math.floor(Math.random() * 88) + 1;
            minsUsados.add(minCom);
            events.push({ minuto: minCom, tipo: 'comentario', descricao: gerarComentario() });
          }
        }

        // Sort events chronologically
        events.sort((a, b) => a.minuto - b.minuto);

        // Estatísticas + curva de momentum (base = diferença de força + mando de campo).
        const vermM = cartoesM.filter((c) => c.tipo === 'vermelho').length;
        const vermV = cartoesV.filter((c) => c.tipo === 'vermelho').length;
        const stats = gerarEstatisticas(mandante, visitante, gm, gv, vermM, vermV);
        const sM = forcaSetores(mandante, taticaEfetiva(mandante));
        const sV = forcaSetores(visitante, taticaEfetiva(visitante));
        const bias = clampN((geralSetor(sM) - geralSetor(sV)) * 1.3 + 5, -34, 34);
        const momentum = gerarMomentum(golsMDet, golsVDet, bias);

        return {
          partida: p,
          mandante,
          visitante,
          golsMandante: gm,
          golsVisitante: gv,
          golsMDet,
          golsVDet,
          cartoesM,
          cartoesV,
          events,
          momentum,
          stats,
          subsM,
          subsV,
        };
      })
      .filter((m): m is SimSingleMatch => m !== null);

    // Disputa de pênaltis: se o jogo do usuário é um mata-mata cujo CONFRONTO (todas as pernas)
    // termina empatado no agregado, decide nos pênaltis — resultado determinístico (mesmo da engine).
    let penalti: PenaltiInfo | null = null;
    if (userMatch) {
      const usm = simulatedMatches.find((m) => m.partida.id === userMatch.id);
      const liga = ligas.find((l) => l.id === userMatch.ligaId);
      const estagio = liga?.estagios?.find((e) => e.id === userMatch.estagioId);
      if (usm && estagio?.formato === 'MataMata') {
        const a = userMatch.mandanteId;
        const b = userMatch.visitanteId;
        const tie = partidas
          .filter(
            (p) =>
              p.estagioId === estagio.id && !p.bye &&
              ((p.mandanteId === a && p.visitanteId === b) || (p.mandanteId === b && p.visitanteId === a)),
          )
          .map((p) =>
            p.id === userMatch.id
              ? { ...p, golsMandante: usm.golsMandante, golsVisitante: usm.golsVisitante, jogada: true }
              : p,
          );
        if (tie.length > 0 && tie.every((p) => p.jogada) && foiPenaltis(tie, a, b)) {
          const overallOf = (id: string) => {
            const t = times.find((x) => x.id === id);
            return t ? forcaElenco(t) : 60;
          };
          // IMPORTANTE: passar o par ORDENADO (igual à engine em decidirTie), senão o vencedor pode
          // divergir — `probA` depende da ordem dos argumentos. Depois mapeia os gols p/ mandante/visitante.
          const [sa] = splitPairKey(pairKey(a, b));
          const pen = disputaPenaltis(tie, sa, sa === a ? b : a, overallOf, criarBonusParedao(times));
          // pen.golsA é do `sa`; mapeia p/ mandante (a) / visitante (b).
          const golsMandante = a === sa ? pen.golsA : pen.golsB;
          const golsVisitante = a === sa ? pen.golsB : pen.golsA;
          penalti = { teamA: a, teamB: b, golsA: golsMandante, golsB: golsVisitante, winner: pen.winner, seq: gerarSequenciaPenaltis(golsMandante, golsVisitante) };
        }
      }
    }

    return {
      simulatedMatches,
      allTimesCloned,
      userMatch,
      penalti,
    };
  }, [dataAtual, partidas, times, ligas, timeUsuarioId, ligaUsuarioId, taticasSalvas, taticasPorPartida, playbook]);

  // Monitora conclusão dos pênaltis para fechar o modal automaticamente após 1 segundo
  useEffect(() => {
    const pen = simData.penalti;
    if (minuto < 90 || !pen) return;
    const total = pen.seq.a.length + pen.seq.b.length;
    if (penaltiRevelados >= total) {
      const t = setTimeout(() => {
        setMostrarModalPenaltis(false);
      }, 1000);
      return () => clearTimeout(t);
    }
  }, [minuto, simData.penalti, penaltiRevelados]);

  // Carrega e aplica os efeitos de glassmorphism, gradients e bg-animations
  useEffect(() => {
    const savedGlass = localStorage.getItem('glassmorphism') !== 'false';
    const root = document.documentElement;
    if (savedGlass) {
      root.classList.add('glassmorphism');
      root.classList.add('gradients-enabled');
      root.classList.add('bg-animations');
    } else {
      root.classList.remove('glassmorphism');
      root.classList.remove('gradients-enabled');
      root.classList.remove('bg-animations');
    }
  }, []);

  // Define cores seguras para orbs de gradientes baseado na identidade do clube do usuário
  const userTeam = useMemo(() => times.find((t) => t.id === timeUsuarioId), [times, timeUsuarioId]);
  useEffect(() => {
    if (!userTeam) return;
    const hexToRgb = (hex: string): [number, number, number] | null => {
      const m = hex.replace('#', '').match(/^([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i);
      if (!m) return null;
      return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
    };
    const luminance = (r: number, g: number, b: number) => r * 0.299 + g * 0.587 + b * 0.114;
    
    const rgb1 = hexToRgb(userTeam.corPrimaria);
    const rgb2 = hexToRgb(userTeam.corSecundaria);
    if (!rgb1 || !rgb2) return;
    
    const mainRgb = luminance(...rgb1) < 40 ? rgb2 : rgb1;
    const altRgb = luminance(...rgb1) < 40 ? rgb1 : rgb2;
    const compRgb: [number, number, number] = [
      Math.round(altRgb[0] * 0.5 + 139 * 0.5),
      Math.round(altRgb[1] * 0.5 + 92 * 0.5),
      Math.round(altRgb[2] * 0.5 + 246 * 0.5),
    ];
    
    const root = document.documentElement;
    root.style.setProperty('--orb-color-1', `${mainRgb[0]}, ${mainRgb[1]}, ${mainRgb[2]}`);
    root.style.setProperty('--orb-color-2', `${compRgb[0]}, ${compRgb[1]}, ${compRgb[2]}`);
    root.style.setProperty('--orb-color-3', `${altRgb[0]}, ${altRgb[1]}, ${altRgb[2]}`);
  }, [userTeam]);

  // 2. Timer Loop
  useEffect(() => {
    if (!isPlaying || minuto >= 90) return;

    const interval = setInterval(() => {
      setMinuto((m) => {
        const proximoMin = m + Math.floor(Math.random() * 2) + 1; // advance 1 or 2 mins
        if (proximoMin >= 90) {
          clearInterval(interval);
          setIsPlaying(false);
          return 90;
        }
        return proximoMin;
      });
    }, velocidade);

    return () => clearInterval(interval);
  }, [isPlaying, minuto, velocidade]);

  // 3. Eventos mais recentes ficam no topo — mantém a rolagem no início.
  useEffect(() => {
    if (feedRef.current) {
      feedRef.current.scrollTop = 0;
    }
  }, [minuto]);

  // 3b. Ao FIM (90'), revela as cobranças de pênaltis uma a uma (animação).
  useEffect(() => {
    const pen = simData.penalti;
    if (minuto < 90 || !pen) return;
    const total = pen.seq.a.length + pen.seq.b.length;
    if (penaltiRevelados >= total) return;
    const t = setTimeout(() => setPenaltiRevelados((n) => n + 1), 650);
    return () => clearTimeout(t);
  }, [minuto, simData.penalti, penaltiRevelados]);

  const timesPorId = useMemo(() => new Map(times.map((t) => [t.id, t])), [times]);

  // Handle redirects if user doesn't have a match
  if (simData.simulatedMatches.length === 0) {
    return (
      <div className="menu-screen">
        <h2>Nenhuma partida agendada para hoje ({dataAtual}).</h2>
        <button onClick={() => navigate('/escritorio')}>Voltar ao Escritório</button>
      </div>
    );
  }

  // Find user's simulated match details
  const userSimMatch = simData.simulatedMatches.find(
    (m) =>
      m.partida.mandanteId === timeUsuarioId || m.partida.visitanteId === timeUsuarioId
  );

  const divisionMatches = simData.simulatedMatches.filter(
    (m) => m.partida.ligaId === ligaUsuarioId
  );

  // If user team is not playing today, just use the first match of their division as showcase
  const showcaseMatch = userSimMatch || divisionMatches[0] || simData.simulatedMatches[0];

  // Efeitos Sonoros da Partida
  const prevPlaying = useRef(isPlaying);
  useEffect(() => {
    if (!prevPlaying.current && isPlaying && minuto === 0) {
      playWhistle();
    } else if (minuto >= 90 && prevPlaying.current && !isPlaying) {
      playWhistle();
    }
    prevPlaying.current = isPlaying;
  }, [isPlaying, minuto]);

  const prevGols = useRef(0);
  useEffect(() => {
    if (!userSimMatch) return;
    const golsAtualmente = userSimMatch.golsMDet.filter((g) => g.minuto <= minuto).length +
                          userSimMatch.golsVDet.filter((g) => g.minuto <= minuto).length;
    if (golsAtualmente > prevGols.current && minuto > 0) {
      playSuccess();
    }
    prevGols.current = golsAtualmente;
  }, [minuto, userSimMatch]);

  // Get current live score of a simulated match based on current minute
  const getLiveScore = (m: SimSingleMatch) => {
    const goalsMandante = m.golsMDet.filter((g) => g.minuto <= minuto).length;
    const goalsVisitante = m.golsVDet.filter((g) => g.minuto <= minuto).length;
    return { goalsMandante, goalsVisitante };
  };

  // Placar de qualquer partida do estágio: ao vivo (jogo de hoje sendo simulado), final (já jogada) ou pendente.
  const placarDe = (p: Partida): LivePlacar => {
    const sim = simData.simulatedMatches.find((m) => m.partida.id === p.id);
    if (sim) {
      const ls = getLiveScore(sim);
      return { m: ls.goalsMandante, v: ls.goalsVisitante, live: minuto < 90, encerrada: minuto >= 90 };
    }
    if (p.jogada && p.golsMandante != null && p.golsVisitante != null)
      return { m: p.golsMandante, v: p.golsVisitante, live: false, encerrada: true };
    return { m: null, v: null, live: false, encerrada: false };
  };

  // Compile showcase goals and events for feed (mais recentes no topo).
  const showcaseScore = getLiveScore(showcaseMatch);
  const showcaseEvents = showcaseMatch.events
    .filter((e) => e.minuto <= minuto)
    .slice()
    .reverse();

  // Check if home goals or away goals changed at current minute to show flashing effect
  const isGoalJustScored = (m: SimSingleMatch, isMandante: boolean) => {
    const goals = isMandante ? m.golsMDet : m.golsVDet;
    return goals.some((g) => g.minuto === minuto);
  };

  // Get scorer list for display
  const getScorersString = (m: SimSingleMatch, isMandante: boolean) => {
    const goals = isMandante ? m.golsMDet : m.golsVDet;
    const pastGoals = goals.filter((g) => g.minuto <= minuto);
    if (pastGoals.length === 0) return '';
    return pastGoals.map((g) => `${g.jogadorNome} (${g.minuto}')`).join(', ');
  };

  // Get cards list for display
  const getCardsString = (m: SimSingleMatch, isMandante: boolean) => {
    const cards = isMandante ? m.cartoesM : m.cartoesV;
    const pastCards = cards.filter((c) => c.minuto <= minuto);
    if (pastCards.length === 0) return '';
    return pastCards.map((c) => `${c.tipo === 'vermelho' ? '🟥' : '🟨'} ${c.jogadorNome} (${c.minuto}')`).join(', ');
  };

  const handleSkip = () => {
    setMinuto(90);
    setIsPlaying(false);
  };

  const handleEncerrar = () => {
    const partidasComPlacares = simData.simulatedMatches.map((m) => ({
      ...m.partida,
      golsMandante: m.golsMandante,
      golsVisitante: m.golsVisitante,
      jogada: true,
    }));

    const novasNoticias: string[] = [];
    if (userSimMatch) {
      const { golsMandante, golsVisitante, mandante, visitante } = userSimMatch;
      const ehMandante = mandante.id === timeUsuarioId;
      const meuGols = ehMandante ? golsMandante : golsVisitante;
      const advGols = ehMandante ? golsVisitante : golsMandante;
      const adv = ehMandante ? visitante : mandante;
      const resultado = meuGols > advGols ? '✅ Vitória' : meuGols < advGols ? '❌ Derrota' : '➖ Empate';
      const liga = ligas.find((l) => l.id === userSimMatch.partida.ligaId);
      novasNoticias.push(`${dataAtual} — ${resultado} ${meuGols}x${advGols} vs ${adv.nome} (${liga?.nome ?? '?'})`);
    } else {
      novasNoticias.push(`${dataAtual} — Rodada simulada no placar ao vivo.`);
    }

    const timesAtualizados = Array.from(simData.allTimesCloned.values());

    // Propaga fadiga/moral/gols/cartões de jogadores de seleção de volta para seus clubes
    timesAtualizados.forEach((timeClone) => {
      if (timeClone.selecaoPaisId) {
        timeClone.jogadores.forEach((selPlayer) => {
          for (const clubClone of timesAtualizados) {
            if (clubClone.selecaoPaisId) continue;
            const clubPlayer = clubClone.jogadores.find((j) => j.id === selPlayer.id);
            if (clubPlayer) {
              clubPlayer.energia = selPlayer.energia;
              clubPlayer.moral = selPlayer.moral;
              clubPlayer.gols = selPlayer.gols;
              clubPlayer.cartoes = selPlayer.cartoes;
              break;
            }
          }
        });
      }
    });

    completarRodada(partidasComPlacares, timesAtualizados, novasNoticias);
    navigate('/escritorio');
  };

  const currentLiga = ligas.find((l) => l.id === showcaseMatch.partida.ligaId);
  const currentEstagio = currentLiga?.estagios?.find((e) => e.id === showcaseMatch.partida.estagioId);
  const formatoPainel = currentEstagio?.formato ?? 'Liga';

  // Partidas do estágio atual (para o painel de rodadas / grupos).
  const stageMatches = partidas.filter(
    (p) =>
      p.ligaId === showcaseMatch.partida.ligaId &&
      (currentEstagio ? p.estagioId === currentEstagio.id : true) &&
      !p.bye,
  );
  const rodadaAtual = showcaseMatch.partida.rodada;

  // Relatório do analista (só ao fim e só para o jogo do usuário).
  const relatorio = minuto >= 90 && userSimMatch ? gerarRelatorio(userSimMatch, timeUsuarioId!, playbook) : null;

  const corM = showcaseMatch.mandante.corPrimaria || '#2563eb';
  const corV = showcaseMatch.visitante.corPrimaria || '#dc2626';

  const homeLineup = obterEscalacaoAoVivo(showcaseMatch.mandante, showcaseMatch, minuto, true);
  const awayLineup = obterEscalacaoAoVivo(showcaseMatch.visitante, showcaseMatch, minuto, false);

  const getScoreboardDisplay = () => {
    const ls = showcaseScore;
    const pen = simData.penalti;
    if (minuto >= 90 && pen) {
      return (
        <div className="pv-sb-center">
          <div className="pv-sb-scores">
            <div className="pv-bigscore">{ls.goalsMandante}</div>
            <div className="pv-sb-x" style={{ display: 'flex', flexDirection: 'column', gap: '2px', alignItems: 'center' }}>
              <span style={{ fontSize: '0.72rem', color: 'var(--accent)', fontWeight: 800 }}>({pen.golsA}x{pen.golsB} Pên)</span>
              <span>×</span>
            </div>
            <div className="pv-bigscore">{ls.goalsVisitante}</div>
          </div>
          <div className="pv-sb-status" style={{ color: 'var(--accent)', fontWeight: 800 }}>Fim de jogo (Pênaltis)</div>
        </div>
      );
    }
    return (
      <div className="pv-sb-center">
        <div className="pv-sb-scores">
          <div className={`pv-bigscore${isGoalJustScored(showcaseMatch, true) ? ' flash' : ''}`}>{ls.goalsMandante}</div>
          <div className="pv-sb-x">×</div>
          <div className={`pv-bigscore${isGoalJustScored(showcaseMatch, false) ? ' flash' : ''}`}>{ls.goalsVisitante}</div>
        </div>
        <div className="pv-sb-status">{minuto >= 90 ? 'Fim de jogo' : isPlaying ? `${minuto}' em andamento` : 'Pausado'}</div>
      </div>
    );
  };

  return (
    <div className="pv-root">
      <div className="bg-anim-layer"><div className="bg-orb" /></div>
      <style>{ESTILO}</style>

      {/* Header */}
      <div className="pv-header">
        <div className="pv-liga">
          <span className="pv-liga-ico">🏆</span>
          <div>
            <div className="pv-liga-nome">{currentLiga?.nome}</div>
            <div className="pv-liga-sub">
              {currentEstagio ? `${currentEstagio.nome} · ` : ''}Rodada {rodadaAtual} · {dataAtual}
            </div>
          </div>
        </div>

        <div className="pv-timer">
          {isPlaying && minuto < 90 && <span className="pv-timer-dot" />}
          <span>{minuto >= 90 ? 'ENCERRADO' : `${minuto}'`}</span>
        </div>

        <div className="pv-controls">
          {minuto < 90 ? (
            <>
              <button className="secondary" onClick={() => setIsPlaying(!isPlaying)} style={{ minWidth: 104 }}>
                {isPlaying ? '⏸ Pausar' : '▶ Retomar'}
              </button>
              <button className="secondary" onClick={handleSkip}>⏭️ Pular</button>
              <select value={velocidade} onChange={(e) => setVelocidade(+e.target.value)} style={{ width: 'auto' }}>
                <option value={600}>1x</option>
                <option value={300}>2x</option>
                <option value={100}>5x</option>
                <option value={50}>10x</option>
              </select>
            </>
          ) : (
            <button className="success" onClick={handleEncerrar} style={{ fontWeight: 800 }}>
              Encerrar Rodada ⚽
            </button>
          )}
        </div>
      </div>

      {/* Barra de progresso do tempo */}
      <div className="pv-progress">
        <div className="pv-progress-fill" style={{ width: `${(minuto / 90) * 100}%` }} />
      </div>

      {/* Grid principal de 3 colunas */}
      <div className="pv-grid-3cols">
        
        {/* COLUNA 1: MANDANTE (TIME DA CASA) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', minWidth: 0 }}>
          {/* Card Info Mandante */}
          <div className="pv-card">
            <div className="pv-card-head" style={{ borderLeft: `4px solid ${corM}` }}>
              🏰 {showcaseMatch.mandante.nome}
            </div>
            <div className="pv-card-body" style={{ padding: '0.85rem' }}>
              <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', marginBottom: '0.6rem' }}>
                <Escudo src={showcaseMatch.mandante.escudo} nome={showcaseMatch.mandante.nome} size="lg" cor1={showcaseMatch.mandante.corPrimaria} cor2={showcaseMatch.mandante.corSecundaria} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 800, fontSize: '0.92rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {showcaseMatch.mandante.nome}
                  </div>
                  <div style={{ fontSize: '0.68rem', color: 'var(--muted)', textTransform: 'uppercase', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={showcaseMatch.mandante.estadio}>
                    🏟️ {showcaseMatch.mandante.estadio || 'Estádio Municipal'}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', fontSize: '0.7rem' }}>
                <span style={{ background: 'var(--surface-3)', padding: '0.15rem 0.35rem', borderRadius: '4px', fontWeight: 700 }}>
                  ⚡ Força: {showcaseMatch.mandante.overall}
                </span>
                <span style={{ background: 'var(--surface-3)', padding: '0.15rem 0.35rem', borderRadius: '4px', fontWeight: 700 }}>
                  🧠 {taticaEfetiva(showcaseMatch.mandante).formacao}
                </span>
                {showcaseMatch.mandante.quimica != null && (
                  <span style={{ background: 'var(--surface-3)', padding: '0.15rem 0.35rem', borderRadius: '4px', fontWeight: 700 }}>
                    🧪 Química: {showcaseMatch.mandante.quimica}%
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Escalação Mandante */}
          <div className="pv-card" style={{ flex: 1, minHeight: 0 }}>
            <div className="pv-card-head">📋 Jogadores em Campo</div>
            <div className="pv-card-body tight" style={{ overflowY: 'auto', maxHeight: '520px', padding: 0 }}>
              <div style={{ background: 'var(--grad-surface)', padding: '0.4rem 0.75rem', fontWeight: 800, fontSize: '0.7rem', color: 'var(--text-secondary)', borderBottom: '1px solid var(--border-soft)' }}>
                TITULARES
              </div>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {homeLineup.titulares.map((j) => {
                  const gols = showcaseMatch.golsMDet.filter(g => g.jogadorId === j.id && g.minuto <= minuto).length;
                  const cartoes = showcaseMatch.cartoesM.filter(c => c.jogadorId === j.id && c.minuto <= minuto);
                  const temAmarelo = cartoes.some(c => c.tipo === 'amarelo');
                  const temVermelho = cartoes.some(c => c.tipo === 'vermelho');
                  const entrou = showcaseMatch.subsM.find(s => s.entra.id === j.id);
                  return (
                    <div key={j.id} className="live-player-row">
                      <span className="pos-badge" style={{ background: 'var(--surface-3)', borderRadius: '4px', fontWeight: 700 }}>{j.posicao}</span>
                      <span style={{ fontWeight: 600, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={j.nome}>
                        {j.nome} {entrou && <span style={{ color: 'var(--success)', fontSize: '0.68rem' }} title="Entrou no intervalo">🔁</span>}
                      </span>
                      <span style={{ fontWeight: 800, fontSize: '0.74rem', color: 'var(--accent)', marginRight: '0.2rem' }}>{j.habilidade}</span>
                      <span style={{ fontSize: '0.68rem', color: 'var(--muted)', width: '38px', textAlign: 'right' }}>⚡{j.energia}%</span>
                      <div style={{ display: 'flex', gap: '0.15rem', marginLeft: '0.25rem', width: '34px', justifyContent: 'flex-end' }}>
                        {gols > 0 && <span title={`${gols} gol(s)`}>⚽{gols > 1 ? gols : ''}</span>}
                        {temAmarelo && <span title="Cartão Amarelo">🟨</span>}
                        {temVermelho && <span title="Expulso">🟥</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
              
              <div style={{ background: 'var(--grad-surface)', padding: '0.4rem 0.75rem', fontWeight: 800, fontSize: '0.7rem', color: 'var(--text-secondary)', borderBottom: '1px solid var(--border-soft)', borderTop: '1px solid var(--border-soft)' }}>
                RESERVAS
              </div>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {homeLineup.reservas.map((j) => {
                  const sai = showcaseMatch.subsM.find(s => s.sai.id === j.id);
                  return (
                    <div key={j.id} className="live-player-row reserve" style={{ opacity: 0.65 }}>
                      <span className="pos-badge" style={{ background: 'var(--surface-3)', borderRadius: '4px', fontWeight: 700 }}>{j.posicao}</span>
                      <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={j.nome}>
                        {j.nome} {sai && <span style={{ color: 'var(--danger)', fontSize: '0.68rem' }} title="Saiu no intervalo">🔁</span>}
                      </span>
                      <span style={{ fontSize: '0.74rem', color: 'var(--muted)', marginRight: '0.2rem' }}>{j.habilidade}</span>
                      <span style={{ fontSize: '0.68rem', color: 'var(--muted)', width: '38px', textAlign: 'right' }}>⚡{j.energia}%</span>
                      <div style={{ width: '34px' }} />
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* COLUNA 2: MEIO (PLACAR, MOMENTUM, EVENTOS) */}
        <div className="pv-col-meio" style={{ display: 'flex', flexDirection: 'column', gap: '1rem', minWidth: 0 }}>
          {/* Placar */}
          <div className="pv-scoreboard">
            <div className="pv-sb-team">
              <Escudo src={showcaseMatch.mandante.escudo} nome={showcaseMatch.mandante.nome} size="xl" cor1={showcaseMatch.mandante.corPrimaria} cor2={showcaseMatch.mandante.corSecundaria} />
              <div className="pv-sb-name">{showcaseMatch.mandante.nome}</div>
              <div className="pv-sb-tags">
                <OverallBadge value={showcaseMatch.mandante.overall} size="sm" />
                <span className="pv-mando">MANDANTE</span>
              </div>
            </div>

            {getScoreboardDisplay()}

            <div className="pv-sb-team">
              <Escudo src={showcaseMatch.visitante.escudo} nome={showcaseMatch.visitante.nome} size="xl" cor1={showcaseMatch.visitante.corPrimaria} cor2={showcaseMatch.visitante.corSecundaria} />
              <div className="pv-sb-name">{showcaseMatch.visitante.nome}</div>
              <div className="pv-sb-tags">
                <OverallBadge value={showcaseMatch.visitante.overall} size="sm" />
                <span className="pv-mando visit">VISITANTE</span>
              </div>
            </div>
          </div>

          {/* Gols e cartões */}
          {(getScorersString(showcaseMatch, true) || getScorersString(showcaseMatch, false) || getCardsString(showcaseMatch, true) || getCardsString(showcaseMatch, false)) && (
            <div className="pv-detail-row">
              <div className="pv-detail-col">
                <div className="pv-scorers">{getScorersString(showcaseMatch, true)}</div>
                <div className="pv-cards">{getCardsString(showcaseMatch, true)}</div>
              </div>
              <span className="pv-detail-mid">⚽</span>
              <div className="pv-detail-col right">
                <div className="pv-scorers">{getScorersString(showcaseMatch, false)}</div>
                <div className="pv-cards">{getCardsString(showcaseMatch, false)}</div>
              </div>
            </div>
          )}

          {/* Gráfico de Momentum */}
          <div className="pv-card">
            <div className="pv-card-head">📈 Momentum da Partida</div>
            <div className="pv-card-body" style={{ padding: '0.85rem' }}>
              <MomentumChart
                momentum={showcaseMatch.momentum}
                minuto={minuto}
                corM={corM}
                corV={corV}
                nomeM={showcaseMatch.mandante.apelido || showcaseMatch.mandante.nome}
                nomeV={showcaseMatch.visitante.apelido || showcaseMatch.visitante.nome}
              />
            </div>
          </div>

          {/* Feed de transmissão */}
          <div className="pv-card pv-feed-card" style={{ height: '380px', display: 'flex', flexDirection: 'column' }}>
            <div className="pv-card-head">
              📻 Narração Ao Vivo
              <small className="muted" style={{ fontWeight: 400, marginLeft: '0.25rem' }}>· mais recentes no topo</small>
              {showcaseMatch.partida.id === userSimMatch?.partida.id && <span className="pv-tag-user">Seu Jogo</span>}
            </div>
            <div className="pv-feed" ref={feedRef} style={{ flex: 1, overflowY: 'auto' }}>
              {showcaseEvents.length === 0 ? (
                <div className="muted" style={{ textAlign: 'center', margin: '1.5rem 0', fontStyle: 'italic', fontSize: '0.8rem' }}>
                  Partida iniciada. Aguardando os primeiros lances...
                </div>
              ) : (
                showcaseEvents.map((ev, i) => (
                  <div key={i} className={`pv-event ${ev.tipo}`}>
                    <span className="pv-event-min">{ev.minuto}'</span>
                    <span>{ev.descricao}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* COLUNA 3: VISITANTE (TIME ADVERSÁRIO) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', minWidth: 0 }}>
          {/* Card Info Visitante */}
          <div className="pv-card">
            <div className="pv-card-head" style={{ borderLeft: `4px solid ${corV}` }}>
              🏰 {showcaseMatch.visitante.nome}
            </div>
            <div className="pv-card-body" style={{ padding: '0.85rem' }}>
              <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', marginBottom: '0.6rem' }}>
                <Escudo src={showcaseMatch.visitante.escudo} nome={showcaseMatch.visitante.nome} size="lg" cor1={showcaseMatch.visitante.corPrimaria} cor2={showcaseMatch.visitante.corSecundaria} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 800, fontSize: '0.92rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {showcaseMatch.visitante.nome}
                  </div>
                  <div style={{ fontSize: '0.68rem', color: 'var(--muted)', textTransform: 'uppercase', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={showcaseMatch.visitante.estadio}>
                    🏟️ {showcaseMatch.visitante.estadio || 'Estádio Municipal'}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', fontSize: '0.7rem' }}>
                <span style={{ background: 'var(--surface-3)', padding: '0.15rem 0.35rem', borderRadius: '4px', fontWeight: 700 }}>
                  ⚡ Força: {showcaseMatch.visitante.overall}
                </span>
                <span style={{ background: 'var(--surface-3)', padding: '0.15rem 0.35rem', borderRadius: '4px', fontWeight: 700 }}>
                  🧠 {taticaEfetiva(showcaseMatch.visitante).formacao}
                </span>
                {showcaseMatch.visitante.quimica != null && (
                  <span style={{ background: 'var(--surface-3)', padding: '0.15rem 0.35rem', borderRadius: '4px', fontWeight: 700 }}>
                    🧪 Química: {showcaseMatch.visitante.quimica}%
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Escalação Visitante */}
          <div className="pv-card" style={{ flex: 1, minHeight: 0 }}>
            <div className="pv-card-head">📋 Jogadores em Campo</div>
            <div className="pv-card-body tight" style={{ overflowY: 'auto', maxHeight: '520px', padding: 0 }}>
              <div style={{ background: 'var(--grad-surface)', padding: '0.4rem 0.75rem', fontWeight: 800, fontSize: '0.7rem', color: 'var(--text-secondary)', borderBottom: '1px solid var(--border-soft)' }}>
                TITULARES
              </div>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {awayLineup.titulares.map((j) => {
                  const gols = showcaseMatch.golsVDet.filter(g => g.jogadorId === j.id && g.minuto <= minuto).length;
                  const cartoes = showcaseMatch.cartoesV.filter(c => c.jogadorId === j.id && c.minuto <= minuto);
                  const temAmarelo = cartoes.some(c => c.tipo === 'amarelo');
                  const temVermelho = cartoes.some(c => c.tipo === 'vermelho');
                  const entrou = showcaseMatch.subsV.find(s => s.entra.id === j.id);
                  return (
                    <div key={j.id} className="live-player-row">
                      <span className="pos-badge" style={{ background: 'var(--surface-3)', borderRadius: '4px', fontWeight: 700 }}>{j.posicao}</span>
                      <span style={{ fontWeight: 600, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={j.nome}>
                        {j.nome} {entrou && <span style={{ color: 'var(--success)', fontSize: '0.68rem' }} title="Entrou no intervalo">🔁</span>}
                      </span>
                      <span style={{ fontWeight: 800, fontSize: '0.74rem', color: 'var(--accent)', marginRight: '0.2rem' }}>{j.habilidade}</span>
                      <span style={{ fontSize: '0.68rem', color: 'var(--muted)', width: '38px', textAlign: 'right' }}>⚡{j.energia}%</span>
                      <div style={{ display: 'flex', gap: '0.15rem', marginLeft: '0.25rem', width: '34px', justifyContent: 'flex-end' }}>
                        {gols > 0 && <span title={`${gols} gol(s)`}>⚽{gols > 1 ? gols : ''}</span>}
                        {temAmarelo && <span title="Cartão Amarelo">🟨</span>}
                        {temVermelho && <span title="Expulso">🟥</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
              
              <div style={{ background: 'var(--grad-surface)', padding: '0.4rem 0.75rem', fontWeight: 800, fontSize: '0.7rem', color: 'var(--text-secondary)', borderBottom: '1px solid var(--border-soft)', borderTop: '1px solid var(--border-soft)' }}>
                RESERVAS
              </div>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {awayLineup.reservas.map((j) => {
                  const sai = showcaseMatch.subsV.find(s => s.sai.id === j.id);
                  return (
                    <div key={j.id} className="live-player-row reserve" style={{ opacity: 0.65 }}>
                      <span className="pos-badge" style={{ background: 'var(--surface-3)', borderRadius: '4px', fontWeight: 700 }}>{j.posicao}</span>
                      <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={j.nome}>
                        {j.nome} {sai && <span style={{ color: 'var(--danger)', fontSize: '0.68rem' }} title="Saiu no intervalo">🔁</span>}
                      </span>
                      <span style={{ fontSize: '0.74rem', color: 'var(--muted)', marginRight: '0.2rem' }}>{j.habilidade}</span>
                      <span style={{ fontSize: '0.68rem', color: 'var(--muted)', width: '38px', textAlign: 'right' }}>⚡{j.energia}%</span>
                      <div style={{ width: '34px' }} />
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

      </div>

      {/* SEÇÃO INFERIOR: ESTATÍSTICAS E ANÁLISE PÓS-JOGO + OUTROS RESULTADOS DA RODADA */}
      <div className="pv-post-wrap" style={{ padding: '0 1.25rem 2.5rem 1.25rem', maxWidth: '1600px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1.25rem', width: '100%' }}>
        {minuto < 90 ? (
          <div>
            {formatoPainel === 'Grupos' ? (
              <PainelGrupos
                stageMatches={stageMatches}
                timesPorId={timesPorId}
                timeUsuarioId={timeUsuarioId}
                placarDe={placarDe}
                gruposAbertos={gruposAbertos}
                setGruposAbertos={setGruposAbertos}
              />
            ) : formatoPainel === 'Liga' ? (
              <PainelRodadas
                stageMatches={stageMatches}
                timesPorId={timesPorId}
                timeUsuarioId={timeUsuarioId}
                placarDe={placarDe}
                rodadaAtual={rodadaSel ?? rodadaAtual}
                setRodadaSel={setRodadaSel}
              />
            ) : (
              <div className="pv-card">
                <div className="pv-card-head">📡 Outros Jogos Ao Vivo</div>
                <div className="pv-card-body pv-live-list" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: '0.5rem', maxHeight: 'none' }}>
                  {divisionMatches.map((m) => (
                    <MatchRow key={m.partida.id} p={m.partida} timesPorId={timesPorId} placar={placarDe(m.partida)} timeUsuarioId={timeUsuarioId} />
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Estatísticas e Análises Finais */}
            <div className="pv-post-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(440px, 100%), 1fr))', gap: '1.25rem' }}>
              <div className="pv-card">
                <div className="pv-card-head">
                  📊 Estatísticas Finais da Partida
                  <span className="pv-stat-legend">
                    <span style={{ color: corM }}>●</span> {showcaseMatch.mandante.apelido || showcaseMatch.mandante.nome}
                    <span style={{ color: corV, marginLeft: 10 }}>●</span> {showcaseMatch.visitante.apelido || showcaseMatch.visitante.nome}
                  </span>
                </div>
                <div className="pv-card-body">
                  {(() => {
                    const st = showcaseMatch.stats;
                    return (
                      <DivergingBars
                        leftColor={corM}
                        rightColor={corV}
                        rows={[
                          { label: 'Posse de bola', left: st.posseM, right: st.posseV, suffix: '%' },
                          { label: 'Finalizações', left: st.finM, right: st.finV },
                          { label: 'Chutes no alvo', left: st.alvoM, right: st.alvoV },
                          { label: 'Escanteios', left: st.escM, right: st.escV },
                          { label: 'Defesas', left: st.defesasM, right: st.defesasV },
                          { label: 'Faltas', left: st.faltasM, right: st.faltasV },
                        ]}
                      />
                    );
                  })()}
                </div>
              </div>

              {relatorio && <RelatorioAnalista rel={relatorio} />}
            </div>

            {/* Resultado de Penaltis quando fechados */}
            {simData.penalti && !mostrarModalPenaltis && (() => {
              const pen = simData.penalti;
              const venc = pen.winner === showcaseMatch.mandante.id ? showcaseMatch.mandante : showcaseMatch.visitante;
              const linhas = [
                { t: showcaseMatch.mandante, seq: pen.seq.a },
                { t: showcaseMatch.visitante, seq: pen.seq.b },
              ];
              return (
                <div className="pv-card">
                  <div className="pv-card-head">🥅 Detalhe das Cobranças de Pênaltis</div>
                  <div className="pv-card-body">
                    {linhas.map(({ t, seq }) => {
                      const feitos = seq.filter((made) => made).length;
                      return (
                        <div key={t.id} className="penalti-row" style={{ padding: '0.4rem 0' }}>
                          <div className="penalti-team" style={{ width: '180px' }}>
                            <Escudo src={t.escudo} nome={t.nome} cor1={t.corPrimaria} cor2={t.corSecundaria} />
                            <span style={{ fontWeight: pen.winner === t.id ? 800 : 500 }}>{t.nome}</span>
                          </div>
                          <div className="penalti-kicks">
                            {seq.map((made, r) => (
                              <span key={r} className={`penalti-dot ${made ? 'goal' : 'miss'}`}>
                                {made ? '✅' : '❌'}
                              </span>
                            ))}
                          </div>
                          <div className="penalti-total">{feitos}</div>
                        </div>
                      );
                    })}
                    <div className="penalti-vencedor" style={{ color: 'var(--accent)', fontWeight: 800, textAlign: 'center', marginTop: '0.75rem' }}>
                      🏆 {venc.nome} venceu nos pênaltis ({pen.golsA}–{pen.golsB})!
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Painel da Rodada Encerrada */}
            <div>
              {formatoPainel === 'Grupos' ? (
                <PainelGrupos
                  stageMatches={stageMatches}
                  timesPorId={timesPorId}
                  timeUsuarioId={timeUsuarioId}
                  placarDe={placarDe}
                  gruposAbertos={gruposAbertos}
                  setGruposAbertos={setGruposAbertos}
                />
              ) : formatoPainel === 'Liga' ? (
                <PainelRodadas
                  stageMatches={stageMatches}
                  timesPorId={timesPorId}
                  timeUsuarioId={timeUsuarioId}
                  placarDe={placarDe}
                  rodadaAtual={rodadaSel ?? rodadaAtual}
                  setRodadaSel={setRodadaSel}
                />
              ) : (
                <div className="pv-card">
                  <div className="pv-card-head">📡 Resultados Finais da Rodada</div>
                  <div className="pv-card-body pv-live-list" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: '0.5rem', maxHeight: 'none' }}>
                    {divisionMatches.map((m) => (
                      <MatchRow key={m.partida.id} p={m.partida} timesPorId={timesPorId} placar={placarDe(m.partida)} timeUsuarioId={timeUsuarioId} />
                    ))}
                  </div>
                </div>
              )}
            </div>

            {minuto >= 90 && (
              <button className="success pv-encerrar" onClick={handleEncerrar} style={{ padding: '1rem', fontSize: '1.1rem', fontWeight: 800 }}>
                Encerrar Rodada e Retornar ao Escritório ⚽
              </button>
            )}
          </>
        )}
      </div>

      {/* MODAL DECISIVO DE PÊNALTIS (COM BACKDROP BLUR) */}
      {minuto >= 90 && simData.penalti && mostrarModalPenaltis && (() => {
        const pen = simData.penalti;
        const total = pen.seq.a.length + pen.seq.b.length;
        const fim = penaltiRevelados >= total;
        const venc = pen.winner === showcaseMatch.mandante.id ? showcaseMatch.mandante : showcaseMatch.visitante;
        const linhas = [
          { t: showcaseMatch.mandante, seq: pen.seq.a, off: 0 },
          { t: showcaseMatch.visitante, seq: pen.seq.b, off: 1 },
        ];
        return (
          <div
            className="modal-overlay"
            style={{
              position: 'fixed',
              top: 0, left: 0, right: 0, bottom: 0,
              background: 'rgba(0, 0, 0, 0.75)',
              backdropFilter: 'blur(8px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 100,
            }}
          >
            <div
              className="pv-card"
              style={{
                width: '90%',
                maxWidth: '560px',
                background: 'var(--surface)',
                border: '2px solid var(--accent)',
                boxShadow: 'var(--shadow-3)',
                animation: 'modal-pop 0.3s ease',
              }}
            >
              <div className="pv-card-head" style={{ fontSize: '1.05rem', padding: '1rem' }}>
                🥅 Disputa de Pênaltis Decisiva
              </div>
              <div className="pv-card-body" style={{ padding: '1.5rem' }}>
                {linhas.map(({ t, seq, off }) => {
                  const feitos = seq.filter((made, r) => r * 2 + off < penaltiRevelados && made).length;
                  return (
                    <div key={t.id} className="penalti-row" style={{ padding: '0.6rem 0' }}>
                      <div className="penalti-team" style={{ width: '180px' }}>
                        <Escudo src={t.escudo} nome={t.nome} cor1={t.corPrimaria} cor2={t.corSecundaria} />
                        <span style={{ fontWeight: fim && pen.winner === t.id ? 800 : 600 }}>{t.nome}</span>
                      </div>
                      <div className="penalti-kicks">
                        {seq.map((made, r) => {
                          const rev = r * 2 + off < penaltiRevelados;
                          return (
                            <span key={r} className={`penalti-dot ${rev ? (made ? 'goal' : 'miss') : 'pending'}`}>
                              {rev ? (made ? '✅' : '❌') : '•'}
                            </span>
                          );
                        })}
                      </div>
                      <div className="penalti-total" style={{ fontSize: '1.5rem' }}>{feitos}</div>
                    </div>
                  );
                })}
                {fim && (
                  <div className="penalti-vencedor" style={{ marginTop: '1.25rem', fontSize: '1.15rem' }}>
                    🏆 {venc.nome} venceu nos pênaltis ({pen.golsA}–{pen.golsB})!
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

// ─────────────── Relatório do Analista (componente) ───────────────

function RelatorioAnalista({ rel }: { rel: Relatorio }) {
  const corNota = rel.nota >= 7 ? 'var(--success)' : rel.nota >= 5 ? 'var(--accent)' : 'var(--danger)';
  const corRes = rel.resultado === 'vitoria' ? 'var(--success)' : rel.resultado === 'empate' ? 'var(--accent)' : 'var(--danger)';
  return (
    <div className="pv-card pv-report">
      <div className="pv-card-head">🎙️ Relatório do Analista</div>
      <div className="pv-card-body">
        <div className="pv-rep-top">
          <div className="pv-rep-verd" style={{ color: corRes }}>{rel.veredito}</div>
          <div className="pv-rep-nota">
            <div className="pv-rep-nota-val" style={{ color: corNota }}>{rel.nota.toFixed(1)}</div>
            <div className="pv-rep-nota-lbl">nota do time</div>
          </div>
        </div>

        {rel.craque && (
          <div className="pv-craque">
            <span className="pv-craque-ico">⭐</span>
            <div>
              <div className="pv-craque-nome">Craque da partida: <b>{rel.craque.jogador.nome}</b> <span className="muted">({rel.craque.jogador.posicao} · {rel.craque.jogador.habilidade})</span></div>
              <div className="pv-craque-motivo">{rel.craque.motivo}</div>
            </div>
          </div>
        )}

        {/* Comparativo */}
        <div className="pv-rep-sub">Comparativo — <b style={{ color: 'var(--primary)' }}>{rel.meuNome}</b> vs {rel.advNome}</div>
        <DivergingBars leftColor="var(--primary)" rightColor="var(--muted)" rows={rel.comparativo} />

        {/* Tática */}
        <div className="pv-rep-sub">Análise Tática</div>
        <div className="pv-notas">
          <NotaItem n={rel.formacao} />
          <NotaItem n={rel.estrategia} />
        </div>

        {/* Pontos de análise */}
        <div className="pv-rep-sub">Pontos da Partida</div>
        <div className="pv-notas">
          {rel.notas.map((n, i) => <NotaItem key={i} n={n} />)}
        </div>
      </div>
    </div>
  );
}

function NotaItem({ n }: { n: NotaAnalise }) {
  return (
    <div className={`pv-nota ${n.tipo}`}>
      <span className="pv-nota-ico">{n.icone}</span>
      <div>
        <div className="pv-nota-tit">{n.titulo}</div>
        <div className="pv-nota-txt">{n.texto}</div>
      </div>
    </div>
  );
}

// ─────────────── Painel de Rodadas (formato Liga) ───────────────

function PainelRodadas({
  stageMatches,
  timesPorId,
  timeUsuarioId,
  placarDe,
  rodadaAtual,
  setRodadaSel,
}: {
  stageMatches: Partida[];
  timesPorId: Map<string, Time>;
  timeUsuarioId: string | null;
  placarDe: (p: Partida) => LivePlacar;
  rodadaAtual: number;
  setRodadaSel: (r: number) => void;
}) {
  const rodadas = useMemo(() => Array.from(new Set(stageMatches.map((p) => p.rodada))).sort((a, b) => a - b), [stageMatches]);
  if (rodadas.length === 0) return null;
  const rSel = rodadas.includes(rodadaAtual) ? rodadaAtual : rodadas[0];
  const jogos = stageMatches.filter((p) => p.rodada === rSel).sort((a, b) => (a.data ?? '').localeCompare(b.data ?? ''));
  const idx = rodadas.indexOf(rSel);

  return (
    <div className="pv-card">
      <div className="pv-card-head">
        📅 Rodada {rSel}
        <span className="pv-round-nav">
          <button className="pv-round-btn" disabled={idx <= 0} onClick={() => setRodadaSel(rodadas[idx - 1])}>‹</button>
          <button className="pv-round-btn" disabled={idx >= rodadas.length - 1} onClick={() => setRodadaSel(rodadas[idx + 1])}>›</button>
        </span>
      </div>
      <div className="pv-round-chips">
        {rodadas.map((r) => (
          <button key={r} className={`pv-chip${r === rSel ? ' active' : ''}`} onClick={() => setRodadaSel(r)}>{r}</button>
        ))}
      </div>
      <div className="pv-card-body pv-live-list">
        {jogos.map((p) => (
          <MatchRow key={p.id} p={p} timesPorId={timesPorId} placar={placarDe(p)} timeUsuarioId={timeUsuarioId} />
        ))}
      </div>
    </div>
  );
}

// ─────────────── Painel de Grupos (formato Grupos) ───────────────

function PainelGrupos({
  stageMatches,
  timesPorId,
  timeUsuarioId,
  placarDe,
  gruposAbertos,
  setGruposAbertos,
}: {
  stageMatches: Partida[];
  timesPorId: Map<string, Time>;
  timeUsuarioId: string | null;
  placarDe: (p: Partida) => LivePlacar;
  gruposAbertos: Record<number, boolean>;
  setGruposAbertos: (v: Record<number, boolean>) => void;
}) {
  const grupos = useMemo(() => standingsPorGrupo(stageMatches), [stageMatches]);
  if (grupos.length === 0) return null;

  const grupoDoUsuario = grupos.findIndex((g) => g.grupoTimes.includes(timeUsuarioId ?? ''));

  return (
    <div className="pv-card">
      <div className="pv-card-head">🔠 Grupos</div>
      <div className="pv-card-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
        {grupos.map(({ grupoTimes, standings }, gi) => {
          const aberto = gruposAbertos[gi] ?? gi === grupoDoUsuario;
          const grupoMatches = stageMatches
            .filter((p) => grupoTimes.includes(p.mandanteId) && grupoTimes.includes(p.visitanteId));
          const rodadas = Array.from(new Set(grupoMatches.map((p) => p.rodada))).sort((a, b) => a - b);
          const temMeu = grupoTimes.includes(timeUsuarioId ?? '');
          return (
            <div key={gi} className={`pv-grupo${temMeu ? ' meu' : ''}`}>
              <button className="pv-grupo-head" onClick={() => setGruposAbertos({ ...gruposAbertos, [gi]: !aberto })}>
                <span className="pv-grupo-nome">Grupo {String.fromCharCode(65 + gi)}{temMeu && <span className="pv-grupo-flag">seu grupo</span>}</span>
                <span className="pv-grupo-toggle">{aberto ? '▲ ocultar' : '▼ partidas'}</span>
              </button>

              {/* Mini classificação */}
              <div style={{ overflowX: 'auto' }}>
              <table className="pv-grupo-table">
                <thead>
                  <tr><th>#</th><th>Clube</th><th>Pts</th><th>J</th><th>SG</th></tr>
                </thead>
                <tbody>
                  {standings.map((l, i) => {
                    const t = timesPorId.get(l.timeId);
                    if (!t) return null;
                    const meu = timeUsuarioId === l.timeId;
                    return (
                      <tr key={l.timeId} className={meu ? 'meu' : ''}>
                        <td>{i + 1}</td>
                        <td>
                          <span className="pv-gt">
                            <Escudo src={t.escudo} nome={t.nome} cor1={t.corPrimaria} cor2={t.corSecundaria} />
                            <span style={{ fontWeight: meu ? 800 : 500 }}>{t.apelido || t.nome}</span>
                          </span>
                        </td>
                        <td className="c"><b style={{ color: 'var(--accent)' }}>{l.pontos}</b></td>
                        <td className="c">{l.jogos}</td>
                        <td className="c">{l.saldo > 0 ? '+' : ''}{l.saldo}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              </div>

              {/* Partidas por rodada (expansível) */}
              {aberto && (
                <div className="pv-grupo-jogos">
                  {rodadas.map((r) => (
                    <div key={r} className="pv-grupo-rodada">
                      <div className="pv-grupo-rodada-lbl">Rodada {r}</div>
                      {grupoMatches.filter((p) => p.rodada === r).map((p) => (
                        <MatchRow key={p.id} p={p} timesPorId={timesPorId} placar={placarDe(p)} timeUsuarioId={timeUsuarioId} />
                      ))}
                    </div>
                  ))}
                  {rodadas.length === 0 && <div className="muted" style={{ fontSize: '0.75rem', padding: '0.3rem' }}>Sem partidas ainda.</div>}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─────────────── Estilos (tema claro) ───────────────

const ESTILO = `
.pv-root {
  min-height: 100vh;
  background: var(--bg);
  color: var(--text);
  display: flex;
  flex-direction: column;
  font-family: inherit;
  position: relative;
}

/* Glassmorphism & Gradients */
html.glassmorphism .pv-root {
  background: transparent;
}
html.gradients-enabled .pv-root {
  background: linear-gradient(135deg, #090a0f 0%, #0d1117 25%, #111827 50%, #0c1222 75%, #090a0f 100%);
  background-attachment: fixed;
}
html.glassmorphism .pv-card,
html.glassmorphism .pv-scoreboard,
html.glassmorphism .pv-detail-row {
  background: rgba(19, 21, 32, 0.55) !important;
  backdrop-filter: blur(8px) saturate(1.3) !important;
  -webkit-backdrop-filter: blur(8px) saturate(1.3) !important;
  border: 1px solid rgba(255, 255, 255, 0.07) !important;
  box-shadow: 0 4px 24px rgba(0, 0, 0, 0.2), inset 0 1px 0 rgba(255, 255, 255, 0.04) !important;
}
html.glassmorphism .live-player-row.reserve {
  background: rgba(19, 21, 32, 0.25) !important;
}
html.glassmorphism .pv-header {
  background: rgba(19, 21, 32, 0.6) !important;
  backdrop-filter: blur(14px) saturate(1.2) !important;
  -webkit-backdrop-filter: blur(14px) saturate(1.2) !important;
  border-bottom-color: rgba(255, 255, 255, 0.06) !important;
}
html.gradients-enabled .pv-card,
html.gradients-enabled .pv-scoreboard {
  border-image: linear-gradient(135deg, rgba(var(--orb-color-1), 0.25), rgba(var(--orb-color-2), 0.2), rgba(var(--orb-color-3), 0.15)) 1 !important;
}
html.gradients-enabled .pv-header {
  background: linear-gradient(90deg, var(--surface) 0%, rgba(var(--orb-color-1), 0.05) 50%, var(--surface) 100%) !important;
}
.pv-header {
  background: var(--surface);
  border-bottom: 1px solid var(--border);
  box-shadow: var(--shadow-1);
  padding: 0.85rem 1.5rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
  position: sticky;
  top: 0;
  z-index: 20;
}
.pv-liga { display: flex; align-items: center; gap: 0.6rem; }
.pv-liga-ico { font-size: 1.4rem; }
.pv-liga-nome { font-weight: 800; font-size: 1.02rem; }
.pv-liga-sub { font-size: 0.74rem; color: var(--muted); }
.pv-timer {
  display: inline-flex; align-items: center; gap: 0.5rem;
  background: var(--primary); color: #fff;
  border-radius: 999px; padding: 0.35rem 1.1rem;
  font-weight: 800; font-family: 'Rajdhani', monospace; font-size: 1.1rem;
  box-shadow: 0 4px 12px var(--primary-glow);
}
.pv-timer-dot { width: 8px; height: 8px; border-radius: 50%; background: #fff; animation: pv-pulse 1s infinite alternate; }
@keyframes pv-pulse { 0% { opacity: 0.3; } 100% { opacity: 1; } }
.pv-controls { display: flex; gap: 0.5rem; align-items: center; }

.pv-progress { height: 5px; background: var(--surface-3); }
.pv-progress-fill { height: 100%; background: linear-gradient(90deg, var(--primary), var(--success)); transition: width 0.3s linear; }

.pv-grid-3cols {
  flex: 1;
  display: grid;
  grid-template-columns: 310px 1fr 310px;
  gap: 1.25rem;
  padding: 1.25rem;
  max-width: 1600px;
  width: 100%;
  margin: 0 auto;
  align-items: start;
}
@media (max-width: 1200px) {
  .pv-grid-3cols {
    grid-template-columns: 1fr;
  }
}

.live-player-row {
  display: flex;
  align-items: center;
  padding: 0.42rem 0.75rem;
  border-bottom: 1px solid var(--border-soft);
  font-size: 0.78rem;
  gap: 0.35rem;
}
.live-player-row.reserve {
  background: var(--surface-2);
}
.live-player-row:hover {
  background: var(--surface-hover);
}
.live-player-row .pos-badge {
  font-size: 0.65rem;
  padding: 0.1rem 0;
  width: 32px;
  text-align: center;
}


/* Card genérico */
.pv-card { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-lg); box-shadow: var(--shadow-1); overflow: hidden; }
.pv-card-head {
  padding: 0.7rem 1rem; font-weight: 800; font-size: 0.9rem;
  border-bottom: 1px solid var(--border-soft); background: var(--grad-surface);
  display: flex; align-items: center; gap: 0.5rem;
}
.pv-card-body { padding: 1rem; }

/* Placar */
.pv-scoreboard {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-2);
  padding: 1.5rem 1rem;
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 1rem;
}
.pv-sb-team { display: flex; flex-direction: column; align-items: center; gap: 0.55rem; text-align: center; }
.pv-sb-name { font-size: 1.15rem; font-weight: 800; line-height: 1.15; }
.pv-sb-tags { display: flex; align-items: center; gap: 0.4rem; }
.pv-mando { font-size: 0.58rem; font-weight: 800; letter-spacing: 0.5px; color: var(--success-dark); background: rgba(22,163,74,0.12); padding: 0.15rem 0.4rem; border-radius: 999px; }
.pv-mando.visit { color: var(--muted); background: var(--surface-3); }
.pv-sb-center { display: flex; flex-direction: column; align-items: center; gap: 0.4rem; }
.pv-sb-scores { display: flex; align-items: center; gap: 0.75rem; }
.pv-bigscore {
  font-size: 3rem; font-weight: 900; font-family: 'Rajdhani', monospace;
  min-width: 68px; text-align: center;
  background: var(--surface-2); border: 1px solid var(--border);
  border-radius: var(--radius); padding: 0.25rem 0.75rem; color: var(--text);
}
.pv-bigscore.flash { color: var(--primary); border-color: var(--primary); animation: pv-flash 0.5s 2; }
@keyframes pv-flash { 0% { box-shadow: 0 0 0 3px var(--primary-glow); transform: scale(1.06); } 100% { box-shadow: none; transform: scale(1); } }
.pv-sb-x { font-size: 1.3rem; font-weight: 700; color: var(--muted); }
.pv-sb-status { font-size: 0.75rem; color: var(--muted); font-weight: 600; }

.pv-detail-row { display: flex; align-items: flex-start; gap: 0.75rem; background: var(--surface); border: 1px solid var(--border-soft); border-radius: var(--radius); padding: 0.6rem 0.9rem; }
.pv-detail-col { flex: 1; display: flex; flex-direction: column; gap: 0.2rem; min-width: 0; }
.pv-detail-col.right { text-align: right; }
.pv-detail-mid { color: var(--muted); }
.pv-scorers { font-size: 0.82rem; font-weight: 700; color: var(--success-dark); }
.pv-cards { font-size: 0.75rem; color: var(--muted); }

/* Momentum */
.pv-stat-legend { font-size: 0.7rem; font-weight: 500; color: var(--muted); margin-left: auto; }
.mom-wrap { display: flex; flex-direction: column; gap: 0.35rem; }
.mom-head { display: flex; align-items: center; justify-content: space-between; font-size: 0.72rem; font-weight: 800; }
.mom-now { color: var(--muted); font-weight: 700; text-transform: uppercase; letter-spacing: 0.4px; font-size: 0.66rem; }

/* Feed */
.pv-feed-card { display: flex; flex-direction: column; max-height: 460px; }
.pv-feed { padding: 0.75rem; overflow-y: auto; display: flex; flex-direction: column; gap: 0.45rem; }
.pv-event {
  padding: 0.55rem 0.7rem; border-radius: var(--radius-sm);
  background: var(--surface-2); border-left: 3px solid var(--border);
  display: flex; gap: 0.7rem; align-items: flex-start; font-size: 0.86rem;
  animation: pv-slide 0.2s ease-out;
}
@keyframes pv-slide { 0% { transform: translateY(8px); opacity: 0; } 100% { transform: translateY(0); opacity: 1; } }
.pv-event.gol { background: rgba(37,99,235,0.08); border-left-color: var(--primary); font-weight: 700; }
.pv-event.cartao_amarelo { background: rgba(217,119,6,0.09); border-left-color: var(--accent); }
.pv-event.cartao_vermelho { background: rgba(220,38,38,0.08); border-left-color: var(--danger); font-weight: 700; }
.pv-event.substituicao { background: rgba(22,163,74,0.08); border-left-color: var(--success); }
.pv-event.comentario { background: var(--surface-2); }
.pv-event-min { font-weight: 800; font-family: 'Rajdhani', monospace; color: var(--muted); min-width: 28px; }
.pv-tag-user { margin-left: auto; font-size: 0.62rem; font-weight: 800; color: #fff; background: var(--primary); padding: 0.15rem 0.5rem; border-radius: 999px; }

/* Relatório */
.pv-report { border: 1px solid var(--primary); }
.pv-report .pv-card-head { background: var(--grad-primary); color: #fff; }
.pv-rep-top { display: flex; align-items: center; justify-content: space-between; gap: 1rem; margin-bottom: 0.9rem; }
.pv-rep-verd { font-size: 1.25rem; font-weight: 900; }
.pv-rep-nota { text-align: center; }
.pv-rep-nota-val { font-size: 2.1rem; font-weight: 900; font-family: 'Rajdhani', monospace; line-height: 1; }
.pv-rep-nota-lbl { font-size: 0.62rem; text-transform: uppercase; letter-spacing: 0.5px; color: var(--muted); font-weight: 700; }
.pv-craque { display: flex; gap: 0.6rem; align-items: center; background: rgba(217,119,6,0.09); border: 1px solid rgba(217,119,6,0.25); border-radius: var(--radius); padding: 0.6rem 0.8rem; margin-bottom: 0.9rem; }
.pv-craque-ico { font-size: 1.4rem; }
.pv-craque-nome { font-size: 0.9rem; }
.pv-craque-motivo { font-size: 0.76rem; color: var(--muted); }
.pv-rep-sub { font-weight: 800; font-size: 0.82rem; margin: 1rem 0 0.5rem; color: var(--text-secondary); }
.pv-notas { display: flex; flex-direction: column; gap: 0.5rem; }
.pv-nota { display: flex; gap: 0.6rem; align-items: flex-start; padding: 0.55rem 0.7rem; border-radius: var(--radius-sm); border-left: 3px solid var(--border); background: var(--surface-2); }
.pv-nota.bom { border-left-color: var(--success); background: rgba(22,163,74,0.06); }
.pv-nota.ruim { border-left-color: var(--danger); background: rgba(220,38,38,0.06); }
.pv-nota.neutro { border-left-color: var(--accent); background: rgba(217,119,6,0.05); }
.pv-nota-ico { font-size: 1.1rem; }
.pv-nota-tit { font-weight: 800; font-size: 0.83rem; }
.pv-nota-txt { font-size: 0.78rem; color: var(--text-secondary); }

/* Match rows / painéis */
.pv-live-list { display: flex; flex-direction: column; gap: 0.35rem; max-height: 340px; overflow-y: auto; }
.mrow { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 0.4rem; padding: 0.35rem 0.5rem; border-radius: var(--radius-sm); background: var(--surface-2); font-size: 0.8rem; }
.mrow.meu { background: var(--primary-glow); }
.mrow-team { display: flex; align-items: center; gap: 0.35rem; min-width: 0; }
.mrow-team span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mrow-team.right { justify-content: flex-end; text-align: right; }
.mrow-score { display: flex; align-items: center; gap: 0.25rem; font-family: 'Rajdhani', monospace; font-weight: 800; font-size: 0.95rem; background: var(--surface); border: 1px solid var(--border); border-radius: 5px; padding: 0.1rem 0.4rem; }
.mrow-score.live { color: var(--primary); border-color: var(--primary); }
.mrow-x { color: var(--muted); font-weight: 500; }

.pv-round-nav { margin-left: auto; display: flex; gap: 0.25rem; }
.pv-round-btn { padding: 0.1rem 0.55rem; font-size: 1rem; line-height: 1; background: var(--surface-2); color: var(--text); border: 1px solid var(--border); border-radius: 6px; font-weight: 800; }
.pv-round-btn:disabled { opacity: 0.4; }
.pv-round-chips { display: flex; gap: 0.25rem; overflow-x: auto; padding: 0.5rem 0.75rem; border-bottom: 1px solid var(--border-soft); }
.pv-chip { flex-shrink: 0; min-width: 28px; padding: 0.2rem 0.4rem; font-size: 0.75rem; font-weight: 700; background: var(--surface-2); color: var(--muted); border: 1px solid var(--border); border-radius: 6px; }
.pv-chip.active { background: var(--primary); color: #fff; border-color: var(--primary); }

/* Grupos */
.pv-grupo { border: 1px solid var(--border); border-radius: var(--radius); overflow: hidden; }
.pv-grupo.meu { border-color: var(--primary); }
.pv-grupo-head { width: 100%; display: flex; align-items: center; justify-content: space-between; padding: 0.5rem 0.7rem; background: var(--surface-2); color: var(--text); border: none; border-radius: 0; font-weight: 800; font-size: 0.85rem; }
.pv-grupo-head:hover { background: var(--surface-hover); transform: none; box-shadow: none; }
.pv-grupo-nome { display: flex; align-items: center; gap: 0.4rem; }
.pv-grupo-flag { font-size: 0.58rem; font-weight: 800; color: #fff; background: var(--primary); padding: 0.1rem 0.4rem; border-radius: 999px; }
.pv-grupo-toggle { font-size: 0.68rem; color: var(--muted); font-weight: 700; }
.pv-grupo-table { width: 100%; font-size: 0.76rem; border-collapse: collapse; }
.pv-grupo-table th { text-align: center; font-size: 0.62rem; text-transform: uppercase; color: var(--muted); padding: 0.3rem 0.2rem; font-weight: 700; }
.pv-grupo-table th:nth-child(2) { text-align: left; }
.pv-grupo-table td { padding: 0.25rem 0.3rem; border-top: 1px solid var(--border-soft); }
.pv-grupo-table td.c { text-align: center; }
.pv-grupo-table tr.meu { background: var(--primary-glow); }
.pv-gt { display: flex; align-items: center; gap: 0.3rem; }
.pv-gt span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 120px; }
.pv-grupo-jogos { padding: 0.5rem; display: flex; flex-direction: column; gap: 0.5rem; background: var(--surface); border-top: 1px solid var(--border-soft); }
.pv-grupo-rodada { display: flex; flex-direction: column; gap: 0.3rem; }
.pv-grupo-rodada-lbl { font-size: 0.62rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.4px; color: var(--muted); }

.pv-encerrar { width: 100%; padding: 0.9rem; font-size: 1.05rem; font-weight: 800; }

/* Pênaltis */
.penalti-row { display: flex; align-items: center; gap: 0.75rem; padding: 0.4rem 0; }
.penalti-team { display: flex; align-items: center; gap: 0.5rem; width: 150px; flex-shrink: 0; }
.penalti-kicks { display: flex; gap: 0.3rem; flex: 1; flex-wrap: wrap; }
.penalti-dot { width: 26px; height: 26px; display: inline-flex; align-items: center; justify-content: center; border-radius: 6px; font-size: 0.9rem; background: var(--surface-2); border: 1px solid var(--border); }
.penalti-dot.goal { background: rgba(22,163,74,0.15); border-color: rgba(22,163,74,0.5); animation: penalti-pop 0.3s ease; }
.penalti-dot.miss { background: rgba(220,38,38,0.15); border-color: rgba(220,38,38,0.5); animation: penalti-pop 0.3s ease; }
.penalti-dot.pending { color: var(--muted); }
@keyframes penalti-pop { 0% { transform: scale(0.4); opacity: 0; } 60% { transform: scale(1.25); } 100% { transform: scale(1); opacity: 1; } }
.penalti-total { width: 32px; text-align: center; font-weight: 900; font-size: 1.3rem; font-family: 'Rajdhani', monospace; }
.penalti-vencedor { margin-top: 0.75rem; text-align: center; font-weight: 800; font-size: 1rem; color: var(--accent); animation: penalti-pop 0.4s ease; }
`;
