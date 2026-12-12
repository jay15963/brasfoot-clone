// Formatação de valores para a UI. Moeda do jogo: DÓLAR (US$).

/**
 * Formata um valor monetário em dólares de forma compacta.
 * Ex.: 1_200_000 -> "$1.2M" | 850_000 -> "$850K" | 4500 -> "$4,500"
 */
export function formatMoney(n: number | null | undefined): string {
  const v = n ?? 0;
  const neg = v < 0;
  const abs = Math.abs(v);
  let out: string;
  if (abs >= 1_000_000_000) {
    out = `${(abs / 1_000_000_000).toLocaleString('en-US', { maximumFractionDigits: 2 })}B`;
  } else if (abs >= 1_000_000) {
    out = `${(abs / 1_000_000).toLocaleString('en-US', { maximumFractionDigits: 1 })}M`;
  } else if (abs >= 10_000) {
    out = `${Math.round(abs / 1000).toLocaleString('en-US')}K`;
  } else {
    out = abs.toLocaleString('en-US');
  }
  return `${neg ? '-' : ''}$${out}`;
}

/** Valor completo, ex.: "$1,250,000". Útil em detalhes/negociação. */
export function formatMoneyFull(n: number | null | undefined): string {
  const v = n ?? 0;
  return `${v < 0 ? '-' : ''}$${Math.abs(v).toLocaleString('en-US')}`;
}

export function formatNum(n: number | null | undefined): string {
  return (n ?? 0).toLocaleString('pt-BR');
}

/** Data ISO → "sex., 27 de mar. de 2026" (estilo topbar). */
export function formatDataLonga(iso: string | null | undefined): string {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, (m ?? 1) - 1, d ?? 1);
  return dt.toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

/** Data ISO → "27/03/2026". */
export function formatData(iso: string | null | undefined): string {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}
