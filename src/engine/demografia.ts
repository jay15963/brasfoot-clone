import type { Time } from '../types/domain';

/**
 * CENSO DEMOGRÁFICO DE TALENTOS — controle global de inflação de overalls.
 *
 * Similar ao sistema de Estrelato (estrelato.ts), mas para JOGADORES COMUNS: mantém o
 * número de jogadores em cada PRATELEIRA de potencial proporcional ao tamanho do save.
 * Sem este sistema, bases nível 5 geram constantemente jovens com potencial 85–90, e
 * ao longo de 10–20 temporadas o banco de dados fica inflacionado — todo mundo é craque.
 *
 * PRATELEIRAS (potencial, NÃO estrelato — estrelas/ídolos têm seu próprio controle):
 *   Elite  (85–90): ~1.5 por clube  → num save de 80 clubes, ~120 jogadores de elite
 *   Ótimos (80–84): ~4 por clube    → ~320 ótimos
 *   Bons   (75–79): ~8 por clube    → ~640 bons
 *   Abaixo (<75):   ILIMITADO       → não há restrição
 *
 * Quando a prateleira-alvo está SATURADA, o potencial do jogador é podado para a
 * próxima prateleira com vagas. Há 2% de chance de furar a fila (fenômenos).
 */

/** Multiplicadores de vagas por clube para cada prateleira. */
const PRATELEIRAS = [
  { nome: 'Elite',  min: 85, max: 90, vagasPorClube: 1.5 },
  { nome: 'Ótimos', min: 80, max: 84, vagasPorClube: 4 },
  { nome: 'Bons',   min: 75, max: 79, vagasPorClube: 8 },
] as const;

/** Chance de ignorar a saturação (fenômenos imprevisíveis). */
const CHANCE_FURAR_FILA = 0.02;

/** Estado vivo do censo (atualizado nos ticks mensais/viradas). */
let censoAtual: { elite: number; otimos: number; bons: number; totalClubes: number } = {
  elite: 0, otimos: 0, bons: 0, totalClubes: 1,
};

/** Conta todos os jogadores (elenco + base) por prateleira de potencial. */
export function atualizarCenso(times: Time[]): typeof censoAtual {
  let elite = 0;
  let otimos = 0;
  let bons = 0;

  for (const t of times) {
    for (const j of t.jogadores) {
      if (j.estrelato) continue; // estrelas/ídolos já têm seu próprio controle
      const pot = j.potencial ?? j.habilidade;
      if (pot >= 85) elite++;
      else if (pot >= 80) otimos++;
      else if (pot >= 75) bons++;
    }
    for (const j of t.base ?? []) {
      if (j.estrelato) continue;
      const pot = j.potencial ?? j.habilidade;
      if (pot >= 85) elite++;
      else if (pot >= 80) otimos++;
      else if (pot >= 75) bons++;
    }
  }

  censoAtual = { elite, otimos, bons, totalClubes: Math.max(1, times.length) };
  return censoAtual;
}

/** Retorna os alvos máximos por prateleira (escalam com o tamanho do save). */
export function alvos(): { elite: number; otimos: number; bons: number } {
  const n = censoAtual.totalClubes;
  return {
    elite: Math.round(n * PRATELEIRAS[0].vagasPorClube),
    otimos: Math.round(n * PRATELEIRAS[1].vagasPorClube),
    bons: Math.round(n * PRATELEIRAS[2].vagasPorClube),
  };
}

/**
 * FILTRO DE SATURAÇÃO: recebe o potencial "bruto" de um jogador recém-gerado e aplica
 * a poda se a prateleira correspondente está cheia. Retorna o potencial ajustado.
 *
 * Chamado por `gerarJovemBase` (base.ts) e `sortearPotencial` via wrapper (gerarTime.ts).
 * Jogadores com estrelato IGNORAM este filtro (têm sistema próprio).
 */
export function aplicarFiltroSaturacao(potencialBruto: number, habilidadeAtual: number): number {
  // Jogadores abaixo de 75 → sem restrição
  if (potencialBruto < 75) return potencialBruto;

  const alvo = alvos();

  // Fenômenos: 2% de chance de ignorar a saturação
  if (Math.random() < CHANCE_FURAR_FILA) return potencialBruto;

  // Verifica a prateleira do potencial bruto e poda se necessário
  if (potencialBruto >= 85) {
    if (censoAtual.elite < alvo.elite) {
      censoAtual.elite++;
      return potencialBruto;
    }
    // Prateleira Elite cheia → tenta Ótimos
    if (censoAtual.otimos < alvo.otimos) {
      censoAtual.otimos++;
      return Math.max(habilidadeAtual, Math.min(84, potencialBruto));
    }
    // Ótimos também cheia → tenta Bons
    if (censoAtual.bons < alvo.bons) {
      censoAtual.bons++;
      return Math.max(habilidadeAtual, Math.min(79, potencialBruto));
    }
    // Tudo cheio → poda para < 75
    return Math.max(habilidadeAtual, Math.min(74, potencialBruto));
  }

  if (potencialBruto >= 80) {
    if (censoAtual.otimos < alvo.otimos) {
      censoAtual.otimos++;
      return potencialBruto;
    }
    // Ótimos cheia → tenta Bons
    if (censoAtual.bons < alvo.bons) {
      censoAtual.bons++;
      return Math.max(habilidadeAtual, Math.min(79, potencialBruto));
    }
    // Tudo cheio → poda para < 75
    return Math.max(habilidadeAtual, Math.min(74, potencialBruto));
  }

  // Potencial 75–79
  if (censoAtual.bons < alvo.bons) {
    censoAtual.bons++;
    return potencialBruto;
  }
  // Bons cheia → poda para < 75
  return Math.max(habilidadeAtual, Math.min(74, potencialBruto));
}

/** Retorna o estado atual do censo (para debug/UI). */
export function estadoCenso() {
  return { ...censoAtual, alvos: alvos() };
}
