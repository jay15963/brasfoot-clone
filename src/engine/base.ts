import type { Time, Jogador, Pais, Posicao } from '../types/domain';
import { uid } from '../lib/id';
import { gerarNomeJogador } from '../lib/gerarTime';
import { culturaDoPais } from '../data/culturas';
import {
  valorJogador, salarioJogador, sortearFormacaoPreferida, sortearCaracteristicaPosicao,
} from '../lib/valores';
import { instalacoesDe } from './economia';
import { ENTROSAMENTO_PROMOVIDO } from './quimica';
import { salarioJusto, fatorDeclinioEstrelato } from './estrelato';
import { aplicarFiltroSaturacao } from './demografia';

/**
 * CATEGORIAS DE BASE: cada clube tem uma academia (nível 1–5) que revela jovens (15–18 anos)
 * com POTENCIAL. Eles se desenvolvem mês a mês (mais rápido em academias melhores) e podem
 * ser promovidos ao profissional — ou vendidos como promessas (estratégia de negócio).
 */

const rand = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;
const chance = (p: number) => Math.random() < p;
const POSICOES: Posicao[] = ['GOL', 'ZAG', 'ZAG', 'LAT', 'MEI', 'MEI', 'ATA'];

export const TAMANHO_MAX_BASE = 14;

/**
 * Gera um jovem revelado pela base (qualidade cresce com o nível da academia e o porte do
 * clube). A base SEMPRE revela jogador NACIONAL: nome pela cultura do país do clube e
 * nacionalidade do próprio país — o clube só se internacionaliza comprando.
 */
export function gerarJovemBase(nivelBase: number, overallClube: number, ano: number, pais?: Pais | null): Jogador {
  const posicao = POSICOES[Math.floor(Math.random() * POSICOES.length)];
  const idade = rand(15, 18);
  // Habilidade inicial modesta; potencial é o que interessa.
  const habilidade = Math.max(30, Math.min(72, Math.round(overallClube - 28 + nivelBase * 2 + rand(-4, 8))));
  // Academias melhores revelam potenciais mais altos; joias raras aparecem em qualquer nível.
  // Jogador COMUM tem teto 90 — os tetos 95/99 são exclusivos de Estrelas/Ídolos.
  const margem = rand(6, 18 + nivelBase * 5) + (chance(0.04 + nivelBase * 0.012) ? rand(8, 18) : 0);
  const potencialBruto = Math.min(90, habilidade + margem);
  // 🌍 Censo demográfico: poda o potencial se a prateleira global está saturada.
  const potencial = aplicarFiltroSaturacao(potencialBruto, habilidade);
  const culturaId = pais ? culturaDoPais(pais).id : undefined;
  const jovem: Jogador = {
    id: uid('jov'),
    nome: gerarNomeJogador(pais),
    nacionalidadeId: pais?.id,
    posicao,
    idade,
    habilidade,
    energia: 100,
    moral: rand(65, 85),
    salario: salarioJogador(Math.min(55, habilidade), idade) / 4 < 800 ? 800 : Math.round(salarioJogador(Math.min(55, habilidade), idade) / 4 / 100) * 100,
    contratoAte: ano + rand(2, 4),
    valor: valorJogador(habilidade, idade, potencial),
    gols: 0,
    jogos: 0,
    cartoes: 0,
    escalado: 'cortado',
    aVenda: false,
    caracteristica: sortearCaracteristicaPosicao(posicao, culturaId),
    formacaoPreferida: sortearFormacaoPreferida(),
    potencial,
  };
  // 🏆 Estrelato NÃO nasce mais aqui: só de TÍTULO (engine/consagracao.ts, Fase 10).
  return jovem;
}

/** Preenche a base inicial de um clube (4–8 jovens) se ela estiver vazia. */
export function seedBaseInicial(t: Time, ano: number, pais?: Pais | null): void {
  if (t.base && t.base.length > 0) return;
  const inst = instalacoesDe(t);
  const qtd = rand(4, 8);
  t.base = Array.from({ length: qtd }, () => gerarJovemBase(inst.categoriasBase, t.overall, ano, pais));
}

/**
 * DESENVOLVIMENTO MENSAL da base: cada jovem tem chance de ganhar +1 de habilidade rumo ao
 * potencial. Nível da academia manda muito; jovens longe do teto evoluem mais rápido.
 * Também há intake: chance mensal de a base revelar um novo jovem (se houver vaga).
 */
export function desenvolverBaseMensal(t: Time, ano: number, pais?: Pais | null): { novidades: string[] } {
  const novidades: string[] = [];
  const inst = instalacoesDe(t);
  const nivel = inst.categoriasBase;
  if (!t.base) t.base = [];

  for (const j of t.base) {
    const teto = j.potencial ?? j.habilidade;
    if (j.habilidade >= teto) continue;
    const gap = teto - j.habilidade;
    const p = Math.min(0.85, (0.16 + nivel * 0.09) * (gap > 10 ? 1.25 : 1));
    if (chance(p)) {
      j.habilidade += 1;
      j.valor = valorJogador(j.habilidade, j.idade, j.potencial, j.estrelato);
    }
  }

  // Intake: academias maiores revelam jovens com mais frequência.
  if (t.base.length < TAMANHO_MAX_BASE && chance(0.10 + nivel * 0.07)) {
    const novo = gerarJovemBase(nivel, t.overall, ano, pais);
    t.base.push(novo);
    if ((novo.potencial ?? 0) >= 82) {
      novidades.push(`💎 A base do ${t.nome} revelou ${novo.nome} (${novo.posicao}), uma joia de potencial raro!`);
    }
  }

  return { novidades };
}

/**
 * Promove um jovem da base ao elenco profissional com o CONTRATO DE PROMOÇÃO padrão:
 * 2 ANOS de duração com salário REDUZIDO (~40% do justo) — a janela de ouro do clube
 * pequeno, especialmente se a base revelar uma Estrela ou um Ídolo. Na renegociação
 * (fim dos 2 anos) ou em venda/listagem/dispensa, o jogador exige o salário justo.
 */
export function promoverDaBase(t: Time, jogadorId: string, ano: number): Jogador | null {
  const j = (t.base ?? []).find((x) => x.id === jogadorId);
  if (!j) return null;
  t.base = (t.base ?? []).filter((x) => x.id !== jogadorId);
  const justo = salarioJusto(j);
  const promovido: Jogador = {
    ...j,
    salario: Math.max(800, Math.round((justo * 0.4) / 100) * 100),
    contratoAte: ano + 2,
    contratoBase: true,
    valor: valorJogador(j.habilidade, j.idade, j.potencial, j.estrelato),
    escalado: 'cortado',
    entrosamento: ENTROSAMENTO_PROMOVIDO,
  };
  t.jogadores.push(promovido);
  return promovido;
}

/**
 * IA cuida da própria base (mensal): promove jovens prontos (perto do teto ou já no nível do
 * elenco) quando o elenco tem espaço, e dispensa jovens estagnados de 19+ anos sem futuro.
 */
export function gerirBaseIA(t: Time, ano: number): string[] {
  const noticias: string[] = [];
  if (!t.base || t.base.length === 0) return noticias;

  const mediaElenco = t.jogadores.length
    ? t.jogadores.reduce((a, j) => a + j.habilidade, 0) / t.jogadores.length
    : 55;

  for (const j of [...t.base]) {
    const teto = j.potencial ?? j.habilidade;
    // 🌟 Estrelato NUNCA é dispensado nem negociado na base pela IA: promove assim que
    // possível (contrato de 2 anos barato) e, se não puder manter depois, VENDE caro.
    if (j.estrelato) {
      if (j.idade >= 17 && t.jogadores.length < 30) {
        promoverDaBase(t, j.id, ano);
        noticias.push(`🌟 ${t.nome} promoveu ${j.nome} (${j.habilidade}), ${j.estrelato === 'idolo' ? 'um ÍDOLO em formação' : 'uma estrela em formação'}, direto da base!`);
      }
      continue;
    }
    const pronto = j.habilidade >= teto - 2 || j.habilidade >= mediaElenco - 2 || j.idade >= 19;
    if (pronto && j.habilidade >= mediaElenco - 8 && t.jogadores.length < 28) {
      promoverDaBase(t, j.id, ano);
      if (j.habilidade >= mediaElenco + 3) {
        noticias.push(`⭐ ${t.nome} promoveu a joia da base ${j.nome} (${j.habilidade}) ao profissional.`);
      }
    } else if (j.idade >= 20 || (j.idade >= 19 && j.habilidade < mediaElenco - 15)) {
      t.base = (t.base ?? []).filter((x) => x.id !== j.id); // dispensado
    }
  }
  return noticias;
}

/**
 * PROGRESSÃO ANUAL do elenco profissional (no rollover de temporada). A EVOLUÇÃO dos jovens
 * agora é MENSAL (desenvolverProfissionaisMensal — CT + minutos jogados); aqui fica só um
 * resíduo para muito jovens e o DECLÍNIO de veteranos. Retorna o delta aplicado.
 */
export function progredirJogadorAnual(j: Jogador, nivelCT: number): number {
  const teto = j.potencial ?? j.habilidade;
  let delta = 0;
  if (j.idade <= 21 && j.habilidade < teto) {
    delta = Math.min(teto - j.habilidade, chance(0.4) ? 1 : 0); // resíduo (o grosso é mensal)
  } else if (j.idade >= 33) {
    delta = -Math.max(1, Math.round(rand(2, 4) * fatorDeclinioEstrelato(j.estrelato)));
  } else if (j.idade >= 30) {
    delta = -(chance((0.6 - nivelCT * 0.05) * fatorDeclinioEstrelato(j.estrelato)) ? rand(1, 2) : 0);
  }
  // Ídolo consagrado pode passar de 99 — o teto é o POTENCIAL dele, não um número fixo.
  const tetoHab = Math.max(99, j.potencial ?? 99);
  j.habilidade = Math.max(30, Math.min(tetoHab, j.habilidade + delta));
  return delta;
}

/**
 * EVOLUÇÃO MENSAL dos profissionais: jogadores de até 27 anos abaixo do potencial evoluem
 * por TREINO (nível do CT) e principalmente por EXPERIÊNCIA REAL (jogos no mês — vale ~2–3×
 * o treino). Ex.: CT 3 + 4 jogos/mês → ~0.31/mês ≈ +3.7/ano; encostado em CT 1 → ~0.8/ano.
 * Também zera o contador `jogosMes` de TODOS (inclusive veteranos). Muta o time.
 */
export function desenvolverProfissionaisMensal(t: Time): { evoluidos: Jogador[] } {
  const nivelCT = instalacoesDe(t).centroTreinamento;
  const evoluidos: Jogador[] = [];
  for (const j of t.jogadores) {
    const jogosNoMes = j.jogosMes ?? 0;
    const teto = j.potencial ?? j.habilidade;
    if (j.idade <= 27 && j.habilidade < teto) {
      const p = Math.min(0.9, 0.04 + 0.03 * nivelCT + 0.045 * jogosNoMes);
      if (chance(p)) {
        j.habilidade += 1;
        j.valor = valorJogador(j.habilidade, j.idade, j.potencial, j.estrelato);
        evoluidos.push(j);
      }
    }
    j.jogosMes = 0;
  }
  return { evoluidos };
}
