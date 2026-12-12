import type { Time, Partida, Jogador, Liga, TaticaTime, Jogada } from '../types/domain';
import { efeitoJogadasPartida } from './jogadas';
import { classificarMataMata, criarBonusParedao } from './matamata';
import { fatorQuimica } from './quimica';
import { boostEstrelato } from './estrelato';
import { forcaElenco } from './economia';
import { obterTitularesFallback } from './titulares';
import { efeitoMicroTime } from './micro';
import { taticaEfetiva, ritmoCombinado, posturaMentalidade, fatorIntensidadeForca } from './tatica';

// Movido para engine/titulares.ts (quebra o ciclo simular → micro → formacoes → simular);
// reexportado aqui para compatibilidade com os consumidores existentes.
export { obterTitularesFallback } from './titulares';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * Fator de ENERGIA no peso do jogador: penalidade PROGRESSIVA desde os 99% — cada ponto
 * de energia perdido custa rendimento, e a queda ACELERA conforme o cansaço aumenta
 * (expoente 1.25). Ex.: 100%→1.00 · 90%→0.97 · 80%→0.94 · 70%→0.91 · 50%→0.84 · 30%→0.75.
 */
export function fatorEnergia(energia: number): number {
  const e = Math.max(0, Math.min(100, energia)) / 100;
  return 0.68 + 0.32 * Math.pow(e, 1.25);
}

/**
 * Peso de um jogador: habilidade ajustada por energia (progressiva, ±32%) e moral (±5%).
 * Jogando na FORMAÇÃO PREFERIDA, ganha um boost de overall (~+4%, ≈ +3 pontos num 75).
 * ESTRELATO dá um boost geral (estrela +12%, ídolo +25%) — craques decidem jogos.
 */
function pesoJogador(j: Jogador, formacao?: TaticaTime['formacao']): number {
  const boostFormacao = formacao && j.formacaoPreferida === formacao ? 1.04 : 1;
  return j.habilidade * fatorEnergia(j.energia ?? 100) * (0.92 + 0.13 * ((j.moral ?? 70) / 100)) * boostFormacao * boostEstrelato(j.estrelato);
}

export type ForcaSetores = { def: number; mid: number; atk: number };

/**
 * Força por SETOR (defesa/meio/ataque) na escala ~habilidade, considerando posição, PAPEL
 * individual e FOCO de ataque. É a base do "duelo de setores" da simulação.
 */
export function forcaSetores(t: Time, tat: TaticaTime, titulares?: Jogador[]): ForcaSetores {
  // `titulares` opcional: quem já calculou o XI (simularPartida, fluxos de jogo) repassa
  // para não refazer filter+sort do elenco — era recalculado 3-4× por time por partida.
  const tit = titulares ?? obterTitularesFallback(t);
  if (tit.length === 0) return { def: 40, mid: 40, atk: 40 };

  // Média ponderada por uma fração de contribuição (0..1) de cada jogador ao setor.
  const setor = (frac: (j: Jogador) => number): number => {
    let sum = 0;
    let w = 0;
    for (const j of tit) {
      const f = frac(j);
      if (f > 0) { sum += pesoJogador(j, tat.formacao) * f; w += f; }
    }
    return w > 0 ? sum / w : 40;
  };

  const fracDef = (j: Jogador) =>
    j.posicao === 'GOL' ? 1 :
    j.posicao === 'ZAG' ? (j.papel === 'saida' ? 0.85 : 1) :
    j.posicao === 'LAT' ? (j.papel === 'ala' ? 0.55 : 0.85) :
    j.posicao === 'MEI' ? (j.papel === 'volante' ? 0.45 : 0.1) : 0;
  const fracMid = (j: Jogador) =>
    j.posicao === 'MEI' ? (j.papel === 'volante' ? 0.5 : j.papel === 'armador' ? 0.6 : 0.8) :
    j.posicao === 'ZAG' ? (j.papel === 'saida' ? 0.15 : 0) :
    j.posicao === 'LAT' ? 0.2 :
    j.posicao === 'ATA' ? (j.papel === 'ponta' ? 0.25 : 0) : 0;
  const fracAtk = (j: Jogador) =>
    j.posicao === 'ATA' ? (j.papel === 'ponta' ? 0.75 : 1) :
    j.posicao === 'MEI' ? (j.papel === 'armador' ? 0.4 : 0.2) :
    j.posicao === 'LAT' ? (j.papel === 'ala' ? 0.45 : 0.15) : 0;

  let def = setor(fracDef);
  let mid = setor(fracMid);
  let atk = setor(fracAtk);

  // Foco de ataque: laterais valoriza o ataque pelos lados; centro valoriza o meio.
  if (tat.focoAtaque === 'laterais') { atk *= 1.05; mid *= 0.98; }
  else if (tat.focoAtaque === 'centro') { mid *= 1.05; }

  return { def, mid, atk };
}

/**
 * Bônus de ataque/defesa/meio (fração) das características dos titulares — estilo Brasfoot:
 * atacantes de área e velocistas potencializam o ataque; muralhas/goleiros seguram a defesa;
 * maestros e volantes controlam o meio. Limitados para não desequilibrar.
 */
function modificadoresTraits(t: Time, titulares?: Jogador[]): { ataque: number; defesa: number; meio: number } {
  let ataque = 0;
  let defesa = 0;
  let meio = 0;
  for (const j of titulares ?? obterTitularesFallback(t)) {
    switch (j.caracteristica) {
      case 'Homem-Gol': ataque += 0.05; break;
      case 'Matador': ataque += 0.05; break;
      case 'Foguete': ataque += 0.03; break;
      case 'Driblador': ataque += 0.03; break;
      case 'Oportunista': ataque += 0.025; break;
      case 'Cruzador': ataque += 0.025; break;
      case 'Paredão': defesa += 0.06; break;
      case 'Reflexos': defesa += 0.05; break;
      case 'Muralha': defesa += 0.04; break;
      case 'Xerife': defesa += 0.035; break;
      case 'Cabeça de Área': defesa += 0.025; meio += 0.02; break;
      case 'Maestro': meio += 0.05; break;
      case 'Saída de Bola': meio += 0.03; break;
    }
  }
  return { ataque: Math.min(0.15, ataque), defesa: Math.min(0.12, defesa), meio: Math.min(0.1, meio) };
}

/**
 * Sinergia do foco de ataque do time ATACANTE contra a defesa do adversário. Foco bem-sucedido
 * (setor escolhido forte) rende bônus; setor fraco/cansado rende penalidade. Ataque pelos lados
 * quebra retranca mais facilmente.
 */
function sinergiaFoco(sAtt: ForcaSetores, tAtt: TaticaTime, sDef: ForcaSetores, tDef: TaticaTime): number {
  let s = 1;
  if (tAtt.focoAtaque === 'laterais') s *= 1 + clamp((sAtt.atk - sDef.def) / 200, -0.05, 0.08);
  else if (tAtt.focoAtaque === 'centro') s *= 1 + clamp((sAtt.mid - sDef.mid) / 200, -0.06, 0.08);
  const atacanteAgressivo = tAtt.mentalidade === 'ofensivo' || tAtt.mentalidade === 'pressao';
  const defesaFechada = tDef.mentalidade === 'retranca' || tDef.mentalidade === 'defensivo';
  if (atacanteAgressivo && defesaFechada && tAtt.focoAtaque === 'laterais') s *= 1.05; // quebra-retranca
  return s;
}

function poisson(media: number): number {
  const L = Math.exp(-media);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= Math.random();
  } while (p > L);
  return k - 1;
}

export function simularPartida(
  _partida: Partida,
  mandante: Time,
  visitante: Time,
  // Escala do total de gols (1 = jogo inteiro; 0.5 = um tempo) — usado na fadiga em tempo real.
  escala: number = 1,
  // Handicap disciplinar (expulsões nesta partida — sorteadas ANTES do placar): cada
  // vermelho custa ~7% da força do time no agregado do jogo. `playbook` = acervo de jogadas
  // do save (só afeta quem tem jogadas ATIVAS na tática — na prática, o usuário).
  opts?: {
    vermelhosMandante?: number; vermelhosVisitante?: number; playbook?: Jogada[];
    // XI já calculado pelos fluxos de jogo (evita refazer filter+sort do elenco aqui).
    titularesMandante?: Jogador[]; titularesVisitante?: Jogador[];
  },
): { golsMandante: number; golsVisitante: number } {
  const tM = taticaEfetiva(mandante);
  const tV = taticaEfetiva(visitante);
  const titM = opts?.titularesMandante ?? obterTitularesFallback(mandante);
  const titV = opts?.titularesVisitante ?? obterTitularesFallback(visitante);
  const sM = forcaSetores(mandante, tM, titM);
  const sV = forcaSetores(visitante, tV, titV);

  // 🎛️ CAMADA MICRO: encaixe jogador↔função, contra-jogo de estratégias, sliders coerentes,
  // efeito herói e técnico milagroso. IA em defaults fica ~1.0 em tudo — o micro é a
  // vantagem de quem configura a prancheta (teto composto ~+25–30% de força efetiva).
  const microM = efeitoMicroTime(mandante, visitante.tatica);
  const microV = efeitoMicroTime(visitante, mandante.tatica);
  const handicapM = 1 - 0.07 * (opts?.vermelhosMandante ?? 0);
  const handicapV = 1 - 0.07 * (opts?.vermelhosVisitante ?? 0);

  // Força geral (base do modelo de share). O fator MICRO escala a força-habilidade em si
  // ("um 70 bem gerido joga como um 85"): entra ANTES da linha de base, não no resíduo.
  const geral = (s: ForcaSetores) => (s.def + s.mid + s.atk) / 3;
  const vantagemCasa = 2.5;
  const fm = Math.max(5, (geral(sM) * microM.forca - 40 + vantagemCasa) * fatorQuimica(mandante.quimica) * fatorIntensidadeForca(tM.intensidade) * handicapM);
  const fv = Math.max(5, (geral(sV) * microV.forca - 40) * fatorQuimica(visitante.quimica) * fatorIntensidadeForca(tV.intensidade) * handicapV);
  const k = 2.6;
  const shareM = Math.pow(fm, k) / (Math.pow(fm, k) + Math.pow(fv, k));

  const modM = modificadoresTraits(mandante, titM);
  const modV = modificadoresTraits(visitante, titV);

  // DUELO DE MEIO-CAMPO → posse de bola → mais chances para quem domina o meio.
  // Traits de controle (Maestro, Saída de Bola, Cabeça de Área) pesam aqui; o micro
  // (registas, domínio do meio, pressão pós-perda coerente) multiplica.
  const mM = Math.pow(Math.max(1, sM.mid * (1 + modM.meio) * microM.mid), 1.3);
  const mV = Math.pow(Math.max(1, sV.mid * (1 + modV.meio) * microV.mid), 1.3);
  const possM = mM / (mM + mV);
  const possMult = (p: number) => 0.62 + 0.76 * p; // posse 0.5 → 1.0 ; 0.7 → 1.15 ; 0.2 → 0.77

  const ritmo = ritmoCombinado(tM, tV);
  const posM = posturaMentalidade(tM.mentalidade);
  const posV = posturaMentalidade(tV.mentalidade);
  const sinM = sinergiaFoco(sM, tM, sV, tV);
  const sinV = sinergiaFoco(sV, tV, sM, tM);

  // 📖 PLAYBOOK: jogadas ensaiadas ativas convertem situações do jogo em chances extras;
  // jogadas mal avaliadas viram perdas de bola perigosas (chance do rival).
  const jogM = efeitoJogadasPartida(mandante, visitante.tatica, opts?.playbook ?? []);
  const jogV = efeitoJogadasPartida(visitante, mandante.tatica, opts?.playbook ?? []);

  const totalGols = 2.6 * ritmo * escala;
  const expGM = shareM * totalGols * 1.08 * posM.atk * posV.def * possMult(possM)
    * (1 + modM.ataque) * (1 - modV.defesa) * sinM * (microM.atk / microV.def)
    + (jogM.expGolsPro + jogV.expGolsContra) * escala;
  const expGV = (1 - shareM) * totalGols * 0.95 * posV.atk * posM.def * possMult(1 - possM)
    * (1 + modV.ataque) * (1 - modM.defesa) * sinV * (microV.atk / microM.def)
    + (jogV.expGolsPro + jogM.expGolsContra) * escala;
  return {
    golsMandante: Math.min(7, poisson(Math.max(0.05, expGM))),
    golsVisitante: Math.min(7, poisson(Math.max(0.05, expGV))),
  };
}

export type LinhaTabela = {
  timeId: string;
  jogos: number;
  vitorias: number;
  empates: number;
  derrotas: number;
  golsPro: number;
  golsContra: number;
  saldo: number;
  pontos: number;
};

export function calcularTabela(timesIds: string[], partidas: Partida[]): LinhaTabela[] {
  const mapa = new Map<string, LinhaTabela>(
    timesIds.map((id) => [
      id,
      { timeId: id, jogos: 0, vitorias: 0, empates: 0, derrotas: 0, golsPro: 0, golsContra: 0, saldo: 0, pontos: 0 },
    ]),
  );

  for (const p of partidas) {
    if (p.bye || !p.jogada || p.golsMandante == null || p.golsVisitante == null) continue;
    const m = mapa.get(p.mandanteId);
    const v = mapa.get(p.visitanteId);
    if (!m || !v) continue;
    m.jogos++; v.jogos++;
    m.golsPro += p.golsMandante; m.golsContra += p.golsVisitante;
    v.golsPro += p.golsVisitante; v.golsContra += p.golsMandante;
    if (p.golsMandante > p.golsVisitante) {
      m.vitorias++; m.pontos += 3; v.derrotas++;
    } else if (p.golsMandante < p.golsVisitante) {
      v.vitorias++; v.pontos += 3; m.derrotas++;
    } else {
      m.empates++; v.empates++; m.pontos++; v.pontos++;
    }
  }

  for (const linha of mapa.values()) linha.saldo = linha.golsPro - linha.golsContra;

  return [...mapa.values()].sort((a, b) => {
    if (b.pontos !== a.pontos) return b.pontos - a.pontos;
    if (b.vitorias !== a.vitorias) return b.vitorias - a.vitorias;
    if (b.saldo !== a.saldo) return b.saldo - a.saldo;
    return b.golsPro - a.golsPro;
  });
}

export function obterCampeaoEVice(
  liga: Liga,
  partidas: Partida[],
  times: Time[],
): { campeaoId: string | null; viceId: string | null } {
  const partidasLiga = partidas.filter((p) => p.ligaId === liga.id);
  if (partidasLiga.length === 0) return { campeaoId: null, viceId: null };

  if (!liga.estagios || liga.estagios.length === 0) {
    const standings = calcularTabela(liga.timesIds, partidasLiga);
    return { campeaoId: standings[0]?.timeId ?? null, viceId: standings[1]?.timeId ?? null };
  }

  const estagios = [...liga.estagios].sort((a, b) => a.ordem - b.ordem);
  const finalStage = estagios[estagios.length - 1];
  const finalMatches = partidasLiga.filter((p) => p.estagioId === finalStage.id);

  if (finalMatches.length === 0) {
    const standings = calcularTabela(liga.timesIds, partidasLiga);
    return { campeaoId: standings[0]?.timeId ?? null, viceId: standings[1]?.timeId ?? null };
  }

  if (finalStage.formato === 'MataMata') {
    const teamsInStage = Array.from(new Set(finalMatches.flatMap((p) => [p.mandanteId, p.visitanteId])));
    const overallOf = (id: string) => {
      const t = times.find((x) => x.id === id);
      return t ? forcaElenco(t) : 60;
    };
    const ordem = classificarMataMata(finalMatches, teamsInStage, overallOf, criarBonusParedao(times));
    return { campeaoId: ordem[0] ?? null, viceId: ordem[1] ?? null };
  }

  // Default fallback for Liga or Grupos final stage
  const teamsInStage = Array.from(
    new Set(finalMatches.flatMap((p) => [p.mandanteId, p.visitanteId])),
  );
  const standings = calcularTabela(teamsInStage, finalMatches);
  return { campeaoId: standings[0]?.timeId ?? null, viceId: standings[1]?.timeId ?? null };
}
