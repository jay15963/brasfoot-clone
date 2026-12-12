/**
 * Etapa 1 — arruma as divisões brasileiras.
 *
 * Sobem para a Série A: Botafogo (RJ, ov 85) e São Paulo (SP, ov 83).
 * Descem para a Série B: Santo André (SP, ov 50) e Brusque (SC, ov 56).
 *
 * Mexe APENAS em `timesIds` da Série A e da Série B. Nenhuma outra liga, zona, estágio ou
 * calendário é tocado.
 */
import type { DB, Indice } from './lib';

const SOBEM = [
  { nome: 'Botafogo', estado: 'Rio de Janeiro' },
  { nome: 'São Paulo', estado: 'São Paulo' },
];
const DESCEM = [
  { nome: 'Santo André', estado: 'São Paulo' },
  { nome: 'Brusque', estado: 'Santa Catarina' },
];

export function trocarDivisoesBrasil(db: DB, idx: Indice): { sobem: string[]; descem: string[] } {
  const serieA = idx.liga('Brasileirão Série A', 'Brasil');
  const serieB = idx.liga('Brasileirão Série B', 'Brasil');
  const antesA = serieA.timesIds.length;
  const antesB = serieB.timesIds.length;

  // Resolve DENTRO da liga de origem — nunca por nome solto (há Santos-AP, Vasco-AC, Juventus-SC...).
  const subindo = SOBEM.map((t) => idx.time('Brasileirão Série B', t.nome, 'Brasil', t.estado));
  const descendo = DESCEM.map((t) => idx.time('Brasileirão Série A', t.nome, 'Brasil', t.estado));
  const idsSubindo = new Set(subindo.map((t) => t.id));
  const idsDescendo = new Set(descendo.map((t) => t.id));

  serieA.timesIds = [...serieA.timesIds.filter((id) => !idsDescendo.has(id)), ...idsSubindo];
  serieB.timesIds = [...serieB.timesIds.filter((id) => !idsSubindo.has(id)), ...idsDescendo];

  // Invariantes: tamanho preservado, ninguém em duas divisões, sem duplicata.
  if (serieA.timesIds.length !== antesA) throw new Error(`Série A: ${antesA} → ${serieA.timesIds.length}`);
  if (serieB.timesIds.length !== antesB) throw new Error(`Série B: ${antesB} → ${serieB.timesIds.length}`);
  const both = serieA.timesIds.filter((id) => serieB.timesIds.includes(id));
  if (both.length) throw new Error(`${both.length} time(s) nas duas divisões`);
  for (const l of [serieA, serieB]) {
    if (new Set(l.timesIds).size !== l.timesIds.length) throw new Error(`${l.nome} tem time duplicado`);
  }

  const fmt = (t: { nome: string; overall: number }) => `${t.nome} (ov ${t.overall})`;
  return { sobem: subindo.map(fmt), descem: descendo.map(fmt) };
}
