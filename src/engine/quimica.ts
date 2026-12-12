import type { Jogador, Pais, Time } from '../types/domain';
import { culturaDoPais } from '../data/culturas';
import { estrategiaEfetiva } from './sintonia';

export const QUIMICA_INICIAL = 50;

/** Entrosamento de quem chega ao clube (transferência) — precisa se integrar jogando. */
export const ENTROSAMENTO_CONTRATADO = 30;
/** Entrosamento de quem sobe da base (já conhece o clube). */
export const ENTROSAMENTO_PROMOVIDO = 40;
/** Entrosamento semeado na criação do save. */
export const ENTROSAMENTO_INICIAL = 50;

/** Teto do crescimento PASSIVO (banco/treino). Só JOGANDO se passa disso. */
const TETO_BANCO = 70;
const PISO = 20;

/**
 * QUÍMICA v3 — ENTROSAMENTO limitado pela COESÃO:
 *
 *  • ENTROSAMENTO (por jogador, 0–100): "há quanto tempo jogam juntos". Sobe jogando,
 *    satura — e tudo bem que sature.
 *  • COESÃO (estrutural, 0–1): "o quão bem eles CONSEGUEM se entender" — derivada das
 *    NACIONALIDADES do XI (colônia/cultura/família) e NUNCA satura. É o TETO da química:
 *    XI 100% nacional alcança 100; XI de onze nacionalidades trava em ~70 para sempre.
 *
 * Sem o teto, a química saturava em 100 para TODOS os times em ~4 meses e o fator virava
 * a constante 1.08 — deixava de diferenciar qualquer coisa (bug diagnosticado 16/07/2026).
 *
 * COLÔNIA: a penalidade mede ISOLAMENTO, não contagem de estrangeiros. Um brasileiro
 * sozinho num clube ucraniano sofre; quatro juntos formam colônia e quase não sofrem.
 * Pesos por companheiro de XI: mesmo país 0.4 · mesma cultura 0.25 · mesma família 0.08
 * (conexão satura em 1 → 3 compatriotas já bastam).
 *
 * IMUNIDADE (rampa 80→85): o grande profissional supera a barreira da língua. Aos 80 a
 * imunidade começa; aos 85 é total (85 é a linha "Elite" do censo — mesma régua).
 *
 * "JOGAR PELO CRAQUE": o plano não exige que os onze se entendam — exige que dez achem
 * um. Reduz a penalidade de coesão pela metade (o custo é energia — posJogo.ts).
 */

const PESO_PAIS = 0.4;
const PESO_CULTURA = 0.25;
const PESO_FAMILIA = 0.08;

/** Cache do índice de países por referência do array (estável entre edições do banco). */
let cachePaises: { ref: Pais[]; mapa: Map<string, Pais> } | null = null;
export function mapaPaises(paises: Pais[]): Map<string, Pais> {
  if (!cachePaises || cachePaises.ref !== paises) {
    cachePaises = { ref: paises, mapa: new Map(paises.map((p) => [p.id, p])) };
  }
  return cachePaises.mapa;
}

/** Rampa de imunidade por overall: 0 até 79 · total aos 85 (o 85+ não sente a barreira). */
export function imunidadeInternacional(habilidade: number): number {
  return Math.max(0, Math.min(1, (habilidade - 80) / 5));
}

/**
 * COESÃO do XI (0–1): média da conexão efetiva dos 11. O(n) — agrupa por país/cultura/
 * família uma vez e deriva a conexão de cada jogador dos agregados.
 * Jogador sem nacionalidade (save antigo) assume o país do clube — compat: XI antigo
 * inteiro "nacional" mantém coesão 1 e nada muda até o banco ser regenerado.
 */
export function coesaoDoXI(
  xi: Jogador[],
  paisPorId: Map<string, Pais>,
  paisClubeId?: string | null,
): number {
  if (xi.length === 0) return 1;
  const nPais = new Map<string, number>();
  const nCultura = new Map<string, number>();
  const nFamilia = new Map<string, number>();
  const chaves = xi.map((j) => {
    const paisId = j.nacionalidadeId ?? paisClubeId ?? '(sem)';
    const pais = paisPorId.get(paisId);
    // País desconhecido (deletado/sem dados): cultura e família viram o próprio id —
    // conta colônia de compatriotas, mas não cria afinidade falsa com outras culturas.
    const cultura = pais ? culturaDoPais(pais) : null;
    const c = { paisId, culturaId: cultura?.id ?? `?${paisId}`, familiaId: cultura?.familiaId ?? `?${paisId}` };
    nPais.set(c.paisId, (nPais.get(c.paisId) ?? 0) + 1);
    nCultura.set(c.culturaId, (nCultura.get(c.culturaId) ?? 0) + 1);
    nFamilia.set(c.familiaId, (nFamilia.get(c.familiaId) ?? 0) + 1);
    return c;
  });
  let soma = 0;
  for (let i = 0; i < xi.length; i++) {
    const c = chaves[i];
    const compatriotas = (nPais.get(c.paisId) ?? 1) - 1;
    const daCultura = (nCultura.get(c.culturaId) ?? 1) - 1 - compatriotas;
    const daFamilia = (nFamilia.get(c.familiaId) ?? 1) - 1 - compatriotas - daCultura;
    const conexao = Math.min(1, PESO_PAIS * compatriotas + PESO_CULTURA * daCultura + PESO_FAMILIA * Math.max(0, daFamilia));
    const imunidade = imunidadeInternacional(xi[i].habilidade);
    soma += conexao + (1 - conexao) * imunidade;
  }
  return soma / xi.length;
}

/** Teto de química imposto pela coesão: XI sem conexão trava em 70; XI coeso alcança 100. */
export function tetoQuimica(coesao: number): number {
  return Math.round(70 + 30 * Math.max(0, Math.min(1, coesao)));
}

/** Química (0–100) do XI: média de entrosamento + bônus por % do XI "casado" (≥60), LIMITADA pelo teto de coesão. */
export function quimicaDoXI(
  time: Time,
  titularesIds: string[] | Set<string>,
  paisPorId?: Map<string, Pais>,
): number {
  const ids = titularesIds instanceof Set ? titularesIds : new Set(titularesIds);
  const xi = time.jogadores.filter((j) => ids.has(j.id));
  if (xi.length === 0) return time.quimica ?? QUIMICA_INICIAL;
  const media = xi.reduce((s, j) => s + (j.entrosamento ?? ENTROSAMENTO_INICIAL), 0) / xi.length;
  const casados = xi.filter((j) => (j.entrosamento ?? ENTROSAMENTO_INICIAL) >= 60).length / xi.length;
  const bruta = Math.max(0, Math.min(100, Math.round(media + 10 * casados)));
  if (!paisPorId) return bruta; // sem contexto de países (legado/testes) → sem teto
  let coesao = coesaoDoXI(xi, paisPorId, time.paisId);
  // "Jogar pelo Craque": dez marcam e municiam um — a barreira da língua pesa menos.
  if (estrategiaEfetiva(time.tatica) === 'jogar-pelo-craque') coesao = coesao + (1 - coesao) * 0.5;
  return Math.min(bruta, tetoQuimica(coesao));
}

/**
 * Aplica a química do XI ao time ANTES da partida (o motor lê `time.quimica`).
 * Retorna o valor aplicado.
 */
export function aplicarQuimicaPreJogo(
  time: Time,
  titularesIds: string[] | Set<string>,
  paisPorId?: Map<string, Pais>,
): number {
  const q = quimicaDoXI(time, titularesIds, paisPorId);
  time.quimica = q;
  return q;
}

/**
 * Atualiza o entrosamento após a partida: titulares +3; demais do elenco +1 (convívio/treino,
 * até o teto de banco). Muta `time.jogadores` (objetos internos).
 */
export function registrarEntrosamentoPosJogo(time: Time, titularesIds: Set<string>): void {
  for (const j of time.jogadores) {
    const atual = j.entrosamento ?? ENTROSAMENTO_INICIAL;
    if (titularesIds.has(j.id)) {
      j.entrosamento = Math.min(100, atual + 3);
    } else if (atual < TETO_BANCO) {
      j.entrosamento = Math.min(TETO_BANCO, atual + 1);
    }
  }
}

/**
 * Decaimento MENSAL de entrosamento para quem não jogou nenhuma partida no mês (−2, piso 20).
 * Chamado no tick mensal (junto do desenvolvimento) — usa `jogosMes` antes de ser zerado.
 */
export function decairEntrosamentoMensal(time: Time): void {
  for (const j of time.jogadores) {
    if ((j.jogosMes ?? 0) > 0) continue;
    const atual = j.entrosamento ?? ENTROSAMENTO_INICIAL;
    j.entrosamento = Math.max(PISO, atual - 2);
  }
}

/**
 * Fator multiplicador da força coletiva conforme a química (0–100 → 0.88–1.08).
 * Faixa ALARGADA (era 0.92–1.08 com todo mundo grudado em 1.08): com o teto de coesão,
 * um XI internacional saturado (química ~70) rende 1.02 contra 1.08 do XI nacional
 * casado — ~6% de força, a diferença estrutural que a internacionalização custa.
 */
export function fatorQuimica(quimica: number | undefined): number {
  const q = quimica ?? QUIMICA_INICIAL;
  return 0.88 + 0.2 * (q / 100);
}
