/**
 * CALIBRAÇÃO EM MASSA do motor 2.0 (rode com: npx tsx scripts/calibrar.ts)
 *
 * Metas (PLANO_IMPLEMENTACAO.md §10.2):
 *  - 70 MICRO-PERFEITO vs 100 default → ~35–45% de vitórias;
 *  - 70 default vs 100 default → ~5%;
 *  - gols/jogo estável (~2.4–2.8);
 *  - efeito herói mensurável (time 60 + craque 80 > time 60 puro).
 */
import type { Time, Estrategia, SlidersTatica, FuncaoSlot, Jogada } from '../src/types/domain';
import { TATICA_PADRAO, ESTRATEGIAS, SLIDERS_PADRAO, FORMACOES, funcaoPadrao, FUNCOES_POSICAO } from '../src/types/domain';
import { avaliarJogada } from '../src/engine/jogadas';
import { aplicarPosJogo } from '../src/engine/posJogo';
import { taxaRecuperacaoDiaria } from '../src/engine/energia';
import { gerarJogadores, derivarCamposTime } from '../src/lib/gerarTime';
import { simularPartida } from '../src/engine/simular';
import { montarEscalacao } from '../src/engine/escalacao';
import { FORMACAO_SLOTS, montarEscalacaoCampo } from '../src/engine/formacoes';
import { sintoniaJogadorSlot } from '../src/engine/sintonia';
import { efeitoMicroTime } from '../src/engine/micro';

let seq = 0;

function fazerTime(overall: number, nome: string): Time {
  const campos = derivarCamposTime(overall, { nome, cidade: nome });
  const time: Time = {
    id: `cal-${nome}-${seq++}`,
    nome, apelido: nome, cidade: nome,
    paisId: null, estadoId: null, escudo: '',
    overall,
    corPrimaria: '#000', corSecundaria: '#fff',
    estadio: 'x', capacidade: campos.capacidade, saldo: campos.saldo,
    jogadores: gerarJogadores(overall, 2026),
    quimica: 70,
    tatica: { ...TATICA_PADRAO },
    // Infra representativa (regra do save: 70–79 → CT3) — afeta a recuperação diária.
    instalacoes: { centroTreinamento: 3, categoriasBase: 3 },
  };
  // Neutraliza variáveis fora do teste: todos entrosados, descansados e com moral estável.
  time.jogadores = time.jogadores.map((j) => ({ ...j, entrosamento: 70, energia: 100, moral: 75 }));
  const { titulares, reservas } = montarEscalacao(time.jogadores, time.tatica!.formacao, 'A');
  time.jogadores = time.jogadores.map((j) => ({
    ...j,
    escalado: titulares.has(j.id) ? 'titular' : reservas.has(j.id) ? 'reserva' : 'cortado',
  }));
  return time;
}

/** MICRO PERFEITO: brute force de formação/estratégia/funções/sliders maximizando o efeito micro. */
function otimizarMicro(time: Time): void {
  const advTatica = { ...TATICA_PADRAO }; // adversário em defaults
  let melhor = { forca: -Infinity, tatica: time.tatica! };

  for (const formacao of FORMACOES) {
    const t = { ...time, tatica: { ...time.tatica!, formacao } } as Time;
    // Reescala o melhor XI para a formação.
    const { titulares, reservas } = montarEscalacao(t.jogadores, formacao, 'A');
    t.jogadores = t.jogadores.map((j) => ({
      ...j,
      escalado: titulares.has(j.id) ? 'titular' : reservas.has(j.id) ? 'reserva' : 'cortado',
    }));
    // Funções: por slot, a de maior sintonia para o jogador que joga ali.
    const campo = montarEscalacaoCampo(t, formacao);
    const slots = FORMACAO_SLOTS[formacao];
    const funcoes: Record<string, FuncaoSlot> = {};
    let heroiSlotId: string | null = null;
    let melhorHab = -1;
    for (const slot of slots) {
      const j = campo.get(slot.id);
      if (!j) { funcoes[slot.id] = { funcao: funcaoPadrao(slot.pos) }; continue; }
      let melhorF = funcaoPadrao(slot.pos);
      let melhorS = -1;
      for (const f of FUNCOES_POSICAO[slot.pos]) {
        const s = sintoniaJogadorSlot(j, slot.pos, f.id, { ...t.tatica!, formacao });
        if (s > melhorS) { melhorS = s; melhorF = f.id; }
      }
      funcoes[slot.id] = { funcao: melhorF };
      if (j.habilidade > melhorHab) { melhorHab = j.habilidade; heroiSlotId = slot.id; }
    }

    for (const estrategia of ESTRATEGIAS) {
      // Sliders: greedy por eixo (testa 25/50/75 em cada um).
      const sliders: SlidersTatica = { ...SLIDERS_PADRAO };
      const tt = { ...t, tatica: { ...t.tatica!, formacao, estrategia: estrategia as Estrategia, sliders, funcoesPorSlot: funcoes, heroiSlotId } } as Time;
      for (const k of Object.keys(SLIDERS_PADRAO) as (keyof SlidersTatica)[]) {
        let melhorV = 50;
        let melhorForca = -Infinity;
        for (const v of [15, 50, 85]) {
          sliders[k] = v;
          const ef = efeitoMicroTime(tt, advTatica);
          const score = ef.forca * ef.atk * ef.mid * ef.def;
          if (score > melhorForca) { melhorForca = score; melhorV = v; }
        }
        sliders[k] = melhorV;
      }
      const ef = efeitoMicroTime(tt, advTatica);
      const score = ef.forca * ef.atk * ef.mid * ef.def;
      if (score > melhor.forca) {
        melhor = { forca: score, tatica: JSON.parse(JSON.stringify(tt.tatica)) };
        time.jogadores = tt.jogadores;
      }
    }
  }
  time.tatica = melhor.tatica;
}

function duelo(a: Time, b: Time, n: number, playbook: Jogada[] = []): { vA: number; e: number; vB: number; golsJogo: number } {
  let vA = 0, e = 0, vB = 0, gols = 0;
  for (let i = 0; i < n; i++) {
    const casaA = i % 2 === 0;
    const m = casaA ? a : b;
    const v = casaA ? b : a;
    const r = simularPartida({ id: 'x', ligaId: 'x', rodada: 1, data: null, mandanteId: m.id, visitanteId: v.id, golsMandante: null, golsVisitante: null, jogada: false }, m, v, 1, { playbook });
    gols += r.golsMandante + r.golsVisitante;
    const gA = casaA ? r.golsMandante : r.golsVisitante;
    const gB = casaA ? r.golsVisitante : r.golsMandante;
    if (gA > gB) vA++; else if (gA < gB) vB++; else e++;
  }
  return { vA, e, vB, golsJogo: gols / n };
}

const N = 2000;
const pct = (x: number) => `${((x / N) * 100).toFixed(1)}%`;

// ── 1) 70 default vs 100 default ──
{
  const fraco = fazerTime(70, 'Fraco70');
  const forte = fazerTime(100, 'Forte100');
  const efDefault = efeitoMicroTime(fraco, forte.tatica);
  console.log(`\n[diag] efeito micro de um time DEFAULT: forca ${efDefault.forca.toFixed(3)} (deve ficar ~1.0)`);
  const r = duelo(fraco, forte, N);
  console.log(`70 DEFAULT vs 100 default: V ${pct(r.vA)} · E ${pct(r.e)} · D ${pct(r.vB)} · gols/jogo ${r.golsJogo.toFixed(2)}  (meta V ~5%)`);
}

// ── 2) 70 MICRO-PERFEITO vs 100 default ──
{
  const fraco = fazerTime(70, 'Micro70');
  otimizarMicro(fraco);
  const forte = fazerTime(100, 'Forte100b');
  const ef = efeitoMicroTime(fraco, forte.tatica);
  console.log(`   efeito micro do 70 otimizado: forca ${ef.forca.toFixed(3)} atk ${ef.atk.toFixed(3)} def ${ef.def.toFixed(3)} mid ${ef.mid.toFixed(3)} · estrategia ${fraco.tatica?.estrategia} · formacao ${fraco.tatica?.formacao}`);
  const r = duelo(fraco, forte, N);
  console.log(`70 MICRO-PERFEITO vs 100 default: V ${pct(r.vA)} · E ${pct(r.e)} · D ${pct(r.vB)} · gols/jogo ${r.golsJogo.toFixed(2)}  (meta V ~35–45%)`);
}

// ── 3) Pares equilibrados (sanidade de gols/jogo) ──
{
  const a = fazerTime(75, 'A75');
  const b = fazerTime(75, 'B75');
  const r = duelo(a, b, N);
  console.log(`75 vs 75 default: V ${pct(r.vA)} · E ${pct(r.e)} · D ${pct(r.vB)} · gols/jogo ${r.golsJogo.toFixed(2)}  (meta gols 2.4–2.8)`);
}

// ── 4) Efeito herói macro: time 60 com craque 82 vs time 62 puro ──
{
  const comHeroi = fazerTime(60, 'Heroi60');
  const idx = comHeroi.jogadores.findIndex((j) => j.escalado === 'titular' && j.posicao === 'ATA');
  if (idx >= 0) {
    comHeroi.jogadores[idx] = { ...comHeroi.jogadores[idx], habilidade: 82, caracteristica: 'Matador' };
  }
  const puro = fazerTime(63, 'Puro63');
  const r = duelo(comHeroi, puro, N);
  console.log(`60+craque82 vs 63 puro: V ${pct(r.vA)} · E ${pct(r.e)} · D ${pct(r.vB)}  (herói deve pesar: V > D)`);
}

// ── 5) Contra-jogo: 78 contra-ataque vs 78 gegenpress (e o inverso) ──
{
  const ca = fazerTime(78, 'CA78');
  ca.tatica = { ...ca.tatica!, estrategia: 'contra-ataque' };
  const gp = fazerTime(78, 'GP78');
  gp.tatica = { ...gp.tatica!, estrategia: 'gegenpress' };
  const r = duelo(ca, gp, N);
  console.log(`78 contra-ataque vs 78 gegenpress: V ${pct(r.vA)} · E ${pct(r.e)} · D ${pct(r.vB)}  (contra-ataque deve levar vantagem)`);
}

// ── 6) FADIGA: titular jogando 2×/semana por 4 semanas SEM rotação ──
{
  const time = fazerTime(75, 'Fadiga75');
  const titulares = new Set(time.jogadores.filter((j) => j.escalado === 'titular').map((j) => j.id));
  const taxa = taxaRecuperacaoDiaria(time);
  // 8 jogos em 28 dias (dias 1,4,8,11,15,18,22,25), recuperação diária entre eles.
  const diasDeJogo = new Set([1, 4, 8, 11, 15, 18, 22, 25]);
  for (let dia = 1; dia <= 28; dia++) {
    if (diasDeJogo.has(dia)) aplicarPosJogo(time, titulares, 1, 1);
    for (const j of time.jogadores) j.energia = Math.min(100, j.energia + taxa);
  }
  const energias = time.jogadores.filter((j) => titulares.has(j.id) && j.posicao !== 'GOL').map((j) => Math.round(j.energia));
  const media = Math.round(energias.reduce((a, b) => a + b, 0) / energias.length);
  console.log(`FADIGA 8 jogos/28 dias sem rotação: energia média dos titulares de linha ${media}% (min ${Math.min(...energias)}%)  (meta ~50–60%)`);
}

// ── 7) PLAYBOOK: 75 com 2 jogadas boas ativas vs 75 sem playbook ──
{
  const comPb = fazerTime(75, 'PB75');
  const slots = { ata: 'a1', mei: 'm2', ata2: 'a2' };
  const jogadas: Jogada[] = [
    { id: 'pb1', nome: 'Corta-bloco', situacao: 'bloco-baixo', passos: [
      { ator: slots.ata, acao: 'infiltrar' },
      { ator: slots.mei, acao: 'passe-profundidade', destino: slots.ata },
      { ator: slots.ata, acao: 'cutback', destino: slots.ata2 },
      { ator: slots.ata2, acao: 'finalizar-primeira' },
    ]},
    { id: 'pb2', nome: 'Bote-relâmpago', situacao: 'contra-ataque', passos: [
      { ator: slots.mei, acao: 'conduzir' },
      { ator: slots.mei, acao: 'passe-profundidade', destino: slots.ata },
      { ator: slots.ata, acao: 'finalizar-colocado' },
    ]},
  ];
  comPb.tatica = { ...comPb.tatica!, jogadasAtivas: { 'bloco-baixo': ['pb1'], 'contra-ataque': ['pb2'] } };
  const notas = jogadas.map((j) => avaliarJogada(j, comPb.tatica, comPb).nota);
  const semPb = fazerTime(75, 'Sem75');
  semPb.tatica = { ...semPb.tatica!, mentalidade: 'defensivo' }; // rival fechado ativa o anti-bloco
  const r = duelo(comPb, semPb, N, jogadas);
  console.log(`75 c/ playbook (notas ${notas.join('/')}) vs 75 fechado: V ${pct(r.vA)} · E ${pct(r.e)} · D ${pct(r.vB)}  (playbook deve pesar alguns pontos %)`);
}

// ── 7.5) COMPOSTO: 70 micro-otimizado + playbook bom vs 100 default (o teto real do usuário) ──
{
  const total = fazerTime(70, 'Total70');
  otimizarMicro(total);
  const slotAta = FORMACAO_SLOTS[total.tatica!.formacao].find((s) => s.pos === 'ATA')?.id ?? 'a1';
  const slotMei = FORMACAO_SLOTS[total.tatica!.formacao].filter((s) => s.pos === 'MEI').pop()?.id ?? 'm2';
  const jogadas: Jogada[] = [
    { id: 'tc1', nome: 'Corta-bloco', situacao: 'bloco-baixo', passos: [
      { ator: slotAta, acao: 'infiltrar' },
      { ator: slotMei, acao: 'passe-profundidade', destino: slotAta },
      { ator: slotAta, acao: 'finalizar-colocado' },
    ]},
    { id: 'tc2', nome: 'Bote', situacao: 'contra-ataque', passos: [
      { ator: slotMei, acao: 'passe-profundidade', destino: slotAta },
      { ator: slotAta, acao: 'finalizar-primeira' },
    ]},
  ];
  total.tatica = { ...total.tatica!, jogadasAtivas: { 'bloco-baixo': ['tc1'], 'contra-ataque': ['tc2'] } };
  const forte = fazerTime(100, 'Forte100c');
  const r = duelo(total, forte, N, jogadas);
  console.log(`70 TOTAL (micro+playbook) vs 100 default: V ${pct(r.vA)} · E ${pct(r.e)} · D ${pct(r.vB)}  (meta ~40–50%)`);
}

// ── 8) HARMONIA: 75 com composição furada (5 registas, sem largura) vs 75 default ──
{
  const furado = fazerTime(75, 'Furado75');
  const funcoes: Record<string, FuncaoSlot> = {};
  for (const s of FORMACAO_SLOTS[furado.tatica!.formacao]) {
    if (s.pos === 'MEI') funcoes[s.id] = { funcao: 'regista' };
    if (s.pos === 'LAT') funcoes[s.id] = { funcao: 'lateral-contido' };
    if (s.pos === 'ATA') funcoes[s.id] = { funcao: 'falso-9' };
  }
  furado.tatica = { ...furado.tatica!, funcoesPorSlot: funcoes };
  const ok = fazerTime(75, 'Ok75');
  const r = duelo(furado, ok, N);
  console.log(`75 composição FURADA vs 75 default harmônico: V ${pct(r.vA)} · E ${pct(r.e)} · D ${pct(r.vB)}  (furada deve perder mais)`);
}
