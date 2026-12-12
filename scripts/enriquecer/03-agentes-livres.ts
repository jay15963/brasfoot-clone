/**
 * Etapa 3 — pool de agentes livres das principais nacionalidades.
 *
 * O banco vem com 382 agentes livres e ZERO de Brasil, Inglaterra, França, Espanha, Itália,
 * Alemanha, Argentina e Portugal. A causa está em `processarAgentesLivresAnual`: a cota só gera
 * agente livre para país com menos de 44 jogadores em atividade, e o Brasil tem 12.225 em clubes
 * — nunca dispara. Sobram só seleções pequenas (Uganda, Líbia, Omã...), inúteis como reforço.
 *
 * A cota é um PISO (`faltam = 44 - conta`, negativo não gera nada), então estes 100 por país não
 * são removidos na virada de temporada. Eles só envelhecem e saem do pool aos 42 anos.
 *
 * Faixa de habilidade 58–72, concentrada em 62–68. Referência de calibragem:
 *   Santo André (pior da Série A) melhor jogador = 55
 *   Brusque .................................... 63
 *   agentes livres que já existiam (teto) ...... 65
 * Assim quem começa em clube pequeno acha reforço de verdade sem gastar, e nenhum clube de elite
 * (85+) se beneficia.
 */
import type { Jogador, Pais, Posicao } from '../../src/types/domain';
import { CARACTERISTICAS, CARACTERISTICA_INFO, FORMACOES } from '../../src/types/domain';
import { valorJogador, salarioJogador } from '../../src/lib/valores';
import { culturaDoPais } from '../../src/data/culturas';
import type { DB, Indice } from './lib';

const NACIONALIDADES = [
  'Brasil', 'Argentina', 'Inglaterra', 'França',
  'Espanha', 'Itália', 'Alemanha', 'Portugal',
];
const POR_PAIS = 100;

/** 1 GOL · 2 ZAG · 2 LAT · 3 MEI · 3 ATA por 11 — mesmo ciclo que a cota do jogo usa. */
const CICLO: Posicao[] = ['GOL', 'ZAG', 'ZAG', 'LAT', 'LAT', 'MEI', 'MEI', 'MEI', 'ATA', 'ATA', 'ATA'];

/** PRNG determinístico: rodar o pipeline duas vezes gera exatamente o mesmo pool. */
function prng(semente: number): () => number {
  let s = semente >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Habilidade em 58–72 com o miolo pesado em 62–68 (média de dois sorteios: distribuição
 * triangular). Evita um pool chapado onde todo mundo tem a mesma nota.
 */
function habilidadeDe(r: () => number): number {
  const t = (r() + r()) / 2;
  return Math.round(58 + t * 14);
}

export function gerarAgentesLivres(db: DB, idx: Indice): { criados: Jogador[]; porPais: Map<string, number> } {
  const criados: Jogador[] = [];
  const porPais = new Map<string, number>();
  const ano = db.temporadaAtual ?? 2026;

  NACIONALIDADES.forEach((nomePais, iPais) => {
    const pais: Pais = idx.pais(nomePais);
    const cultura = culturaDoPais(pais);
    const r = prng(0x5eed + iPais * 7919);

    for (let i = 0; i < POR_PAIS; i++) {
      const posicao = CICLO[i % CICLO.length];
      const hab = habilidadeDe(r);
      // Idade coerente com a habilidade: agente livre não é promessa encalhada (sem CT nem
      // minutos ele nunca amadureceria), então nada de jovem de 19 anos com potencial alto.
      const idade = 21 + Math.floor(r() * 11); // 21..31
      const potencial = idade <= 24 ? Math.min(78, hab + 3) : hab;

      const opts = CARACTERISTICAS.filter((c) => CARACTERISTICA_INFO[c].posicoes.includes(posicao));
      const primeiro = cultura.primeiros[Math.floor(r() * cultura.primeiros.length)];
      const sobrenome = cultura.sobrenomes[Math.floor(r() * cultura.sobrenomes.length)];

      criados.push({
        id: `jog_al_${iPais}_${i}_${(hab * 31 + idade).toString(36)}`,
        nome: `${primeiro} ${sobrenome}`,
        posicao,
        idade,
        habilidade: hab,
        energia: 100,
        moral: 60 + Math.floor(r() * 26),
        salario: salarioJogador(hab, idade),
        contratoAte: 2099, // marcador de "sem clube", igual aos agentes livres que já existem
        valor: valorJogador(hab, idade, potencial),
        gols: 0,
        jogos: 0,
        cartoes: 0,
        escalado: 'cortado',
        aVenda: false,
        caracteristica: opts[Math.floor(r() * opts.length)],
        formacaoPreferida: FORMACOES[Math.floor(r() * FORMACOES.length)],
        potencial,
        entrosamento: 30, // ENTROSAMENTO_LIVRE — começa do zero ao assinar
        nacionalidadeId: pais.id,
      } as Jogador);
    }
    porPais.set(nomePais, POR_PAIS);
  });

  return { criados, porPais };
}
