import type { FaseTemporada } from '../types/domain';

export function toISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dia = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dia}`;
}

export function fromISO(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDias(s: string, n: number): string {
  const d = fromISO(s);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

export function diasEntre(a: string, b: string): number {
  return Math.round((fromISO(b).getTime() - fromISO(a).getTime()) / 86_400_000);
}

// ⚠️ Código morto REMOVIDO (17/07/2026): `obterFase(liga)` e `janelaFase(fase)` decidiam o
// período por `tamanho` mas NUNCA eram chamadas — a fonte de verdade do agendamento é
// `mesesPermitidos(nivel)` em engine/scheduler.ts (nivel 1 → Jul/Data FIFA · 2 → Dez ·
// 3-4 → Mar–Nov · 5 → Jan-Fev). Manter as duas "verdades" já custou um bug (Mundial em Dez).

export function nomeMes(m: number): string {
  return ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'][m];
}

export function nomeFase(f: FaseTemporada): string {
  return { pre: 'Pré-temporada', regular: 'Temporada Regular', fifa: 'Data FIFA', final: 'Final de Temporada' }[f];
}

export function faseDoMes(mes: number): FaseTemporada {
  if (mes <= 1) return 'pre';
  if (mes === 6) return 'fifa';
  if (mes <= 10) return 'regular';
  return 'final';
}
