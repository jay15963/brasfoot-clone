import type { ReactNode } from 'react';
import type { Jogador, Partida } from '../types/domain';

/* Paleta categórica reutilizável para gráficos multi-série. */
export const VIZ_PALETTE = ['#2563eb', '#16a34a', '#d97706', '#dc2626', '#0891b2', '#7c3aed', '#db2777', '#65a30d'];

/* ===== Overall badge (estilo FIFA) ===== */
export function tierOverall(v: number): string {
  if (v >= 85) return 'ovr-elite';
  if (v >= 75) return 'ovr-gold';
  if (v >= 65) return 'ovr-silver';
  if (v >= 55) return 'ovr-bronze';
  return 'ovr-low';
}

export function OverallBadge({
  value,
  size = 'md',
}: {
  value: number;
  size?: 'sm' | 'md' | 'lg';
}) {
  const cls = size === 'sm' ? 'overall-badge sm' : size === 'lg' ? 'overall-badge lg' : 'overall-badge';
  return <span className={`${cls} ${tierOverall(value)}`}>{Math.round(value)}</span>;
}

/* ===== Stat bar ===== */
export function corStat(value: number): string {
  if (value >= 75) return 'var(--primary)';
  if (value >= 50) return 'var(--accent)';
  if (value >= 30) return '#f59e0b';
  return 'var(--danger)';
}

export function StatBar({
  label,
  value,
  max = 100,
  color,
  suffix = '',
  showValue = true,
}: {
  label?: string;
  value: number;
  max?: number;
  color?: string;
  suffix?: string;
  showValue?: boolean;
}) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  const c = color ?? corStat((value / max) * 100);
  return (
    <div className="stat-bar">
      {(label || showValue) && (
        <div className="stat-bar-head">
          <span>{label}</span>
          {showValue && <b>{Math.round(value)}{suffix}</b>}
        </div>
      )}
      <div className="stat-bar-track">
        <div className="stat-bar-fill" style={{ width: `${pct}%`, background: c }} />
      </div>
    </div>
  );
}

/* ===== Form guide (últimos N jogos) ===== */
type Resultado = 'V' | 'E' | 'D';

export function ultimosResultados(
  partidas: Partida[],
  timeId: string,
  n = 5,
): Resultado[] {
  const jogadas = partidas
    .filter(
      (p) =>
        p.jogada &&
        p.golsMandante != null &&
        p.golsVisitante != null &&
        (p.mandanteId === timeId || p.visitanteId === timeId),
    )
    .sort((a, b) => {
      const da = a.data ?? '';
      const dbb = b.data ?? '';
      if (da !== dbb) return da < dbb ? -1 : 1;
      return a.rodada - b.rodada;
    });

  const todos: Resultado[] = jogadas.map((p) => {
    const ehMandante = p.mandanteId === timeId;
    const meus = ehMandante ? p.golsMandante! : p.golsVisitante!;
    const adv = ehMandante ? p.golsVisitante! : p.golsMandante!;
    if (meus > adv) return 'V';
    if (meus < adv) return 'D';
    return 'E';
  });
  return todos.slice(-n);
}

export function FormGuide({
  partidas,
  timeId,
  n = 5,
}: {
  partidas: Partida[];
  timeId: string;
  n?: number;
}) {
  const res = ultimosResultados(partidas, timeId, n);
  if (res.length === 0) {
    return (
      <span className="form-guide">
        <span className="form-pill empty">–</span>
      </span>
    );
  }
  return (
    <span className="form-guide">
      {res.map((r, i) => (
        <span key={i} className={`form-pill ${r}`} title={r === 'V' ? 'Vitória' : r === 'E' ? 'Empate' : 'Derrota'}>
          {r}
        </span>
      ))}
    </span>
  );
}

/* ===== Donut de composição do elenco por posição ===== */
const POS_INFO: { key: Jogador['posicao']; label: string; cor: string }[] = [
  { key: 'GOL', label: 'GOL', cor: '#f5c542' },
  { key: 'ZAG', label: 'ZAG', cor: '#3b82f6' },
  { key: 'LAT', label: 'LAT', cor: '#06b6d4' },
  { key: 'MEI', label: 'MEI', cor: '#18c964' },
  { key: 'ATA', label: 'ATA', cor: '#f04444' },
];

export function DonutPosicoes({
  jogadores,
  size = 120,
}: {
  jogadores: Jogador[];
  size?: number;
}) {
  const total = jogadores.length || 1;
  const counts = POS_INFO.map((p) => ({
    ...p,
    n: jogadores.filter((j) => j.posicao === p.key).length,
  }));

  const r = size / 2 - 10;
  const c = 2 * Math.PI * r;
  let acc = 0;
  const cx = size / 2;
  const cy = size / 2;

  return (
    <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap' }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="var(--bg-2)" strokeWidth={14} />
        {counts.map((seg) => {
          if (seg.n === 0) return null;
          const frac = seg.n / total;
          const dash = frac * c;
          const el = (
            <circle
              key={seg.key}
              cx={cx}
              cy={cy}
              r={r}
              fill="none"
              stroke={seg.cor}
              strokeWidth={14}
              strokeDasharray={`${dash} ${c - dash}`}
              strokeDashoffset={-acc}
            />
          );
          acc += dash;
          return el;
        })}
      </svg>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
        {counts.map((seg) => (
          <div key={seg.key} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.78rem' }}>
            <span style={{ width: 10, height: 10, borderRadius: 3, background: seg.cor, display: 'inline-block' }} />
            <span className="muted" style={{ minWidth: 34 }}>{seg.label}</span>
            <strong>{seg.n}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ===== Sparkline (linha de tendência) ===== */
export function Sparkline({
  values,
  color = 'var(--primary)',
  width = 200,
  height = 48,
  fill = true,
}: {
  values: number[];
  color?: string;
  width?: number;
  height?: number;
  fill?: boolean;
}) {
  if (values.length === 0) return <svg width={width} height={height} />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const pad = 4;
  const stepX = values.length > 1 ? (width - pad * 2) / (values.length - 1) : 0;
  const pts = values.map((v, i) => {
    const x = pad + i * stepX;
    const y = pad + (height - pad * 2) * (1 - (v - min) / range);
    return [x, y] as const;
  });
  const line = pts.map(([x, y]) => `${x},${y}`).join(' ');
  const area = `${pad},${height - pad} ${line} ${width - pad},${height - pad}`;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
      {fill && <polygon points={area} fill={color} opacity={0.12} />}
      <polyline points={line} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      {pts.length > 0 && (
        <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r={2.6} fill={color} />
      )}
    </svg>
  );
}

/* ===== Gauge radial (semicírculo) ===== */
export function Gauge({
  value,
  max = 100,
  size = 120,
  color,
  label,
  suffix = '',
}: {
  value: number;
  max?: number;
  size?: number;
  color?: string;
  label?: string;
  suffix?: string;
}) {
  const pct = Math.max(0, Math.min(1, value / max));
  const c = color ?? corStat(pct * 100);
  const r = size / 2 - 10;
  const cx = size / 2;
  const cy = size / 2;
  const circ = Math.PI * r; // semicírculo
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <svg width={size} height={size / 2 + 8} viewBox={`0 0 ${size} ${size / 2 + 8}`}>
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke="var(--bg-2)"
          strokeWidth={10}
          strokeLinecap="round"
        />
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke={c}
          strokeWidth={10}
          strokeLinecap="round"
          strokeDasharray={`${pct * circ} ${circ}`}
          style={{ transition: 'stroke-dasharray 0.5s ease' }}
        />
        <text x={cx} y={cy - 4} textAnchor="middle" fontSize={size * 0.2} fontWeight={800} fill="var(--text)" fontFamily="Rajdhani, sans-serif">
          {Math.round(value)}{suffix}
        </text>
      </svg>
      {label && <span className="muted" style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}>{label}</span>}
    </div>
  );
}

/* ===== Mini barras horizontais ===== */
export function MiniBars({
  data,
  color = 'var(--primary)',
}: {
  data: { label: string; value: number; sub?: string }[];
  color?: string;
}) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      {data.map((d, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', marginBottom: 3 }}>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.label}</span>
              <strong style={{ color }}>{d.value}{d.sub ? <span className="muted" style={{ fontWeight: 400 }}> {d.sub}</span> : null}</strong>
            </div>
            <div className="stat-bar-track">
              <div className="stat-bar-fill" style={{ width: `${(d.value / max) * 100}%`, background: color }} />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ============================================================
 * BIBLIOTECA PRO — gráficos e indicadores para o modo carreira
 * ============================================================ */

function fmtShort(n: number): string {
  const a = Math.abs(n);
  if (a >= 1_000_000) return `${(n / 1_000_000).toFixed(a >= 10_000_000 ? 0 : 1)}M`;
  if (a >= 1_000) return `${(n / 1_000).toFixed(a >= 10_000 ? 0 : 1)}k`;
  return `${Math.round(n)}`;
}

/* ===== TrendPill — variação com seta e cor ===== */
export function TrendPill({
  value,
  suffix = '',
  invert = false,
  neutralZero = true,
}: {
  value: number;
  suffix?: string;
  invert?: boolean;
  neutralZero?: boolean;
}) {
  const up = value > 0;
  const zero = value === 0;
  const good = invert ? value < 0 : value > 0;
  const color = zero && neutralZero ? 'var(--muted)' : good ? 'var(--success-dark)' : 'var(--danger)';
  const arrow = zero ? '→' : up ? '▲' : '▼';
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color, fontWeight: 800, fontSize: '0.72rem', fontVariantNumeric: 'tabular-nums' }}>
      <span style={{ fontSize: '0.62rem' }}>{arrow}</span>
      {value > 0 ? '+' : ''}{fmtShort(value)}{suffix}
    </span>
  );
}

/* ===== StatTile — KPI premium com ícone, valor, tendência e mini-gráfico ===== */
export function StatTile({
  icon,
  label,
  value,
  sub,
  accent = 'var(--primary)',
  trend,
  spark,
  onClick,
}: {
  icon?: ReactNode;
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  accent?: string;
  trend?: ReactNode;
  spark?: number[];
  onClick?: () => void;
}) {
  return (
    <div className={`stat-tile${onClick ? ' clickable' : ''}`} onClick={onClick} style={{ ['--tile-accent' as string]: accent }}>
      <div className="stat-tile-top">
        <span className="stat-tile-label">{icon && <span className="stat-tile-ico">{icon}</span>}{label}</span>
        {trend}
      </div>
      <div className="stat-tile-value" style={{ color: accent }}>{value}</div>
      <div className="stat-tile-foot">
        {sub && <span className="stat-tile-sub">{sub}</span>}
        {spark && spark.length > 1 && <Sparkline values={spark} color={accent} width={72} height={24} />}
      </div>
    </div>
  );
}

/* ===== LegendDots ===== */
export function LegendDots({ items }: { items: { label: string; color: string; value?: ReactNode }[] }) {
  return (
    <div className="viz-legend">
      {items.map((it, i) => (
        <span key={i} className="viz-legend-item">
          <span className="viz-legend-dot" style={{ background: it.color }} />
          {it.label}
          {it.value != null && <strong style={{ marginLeft: 3 }}>{it.value}</strong>}
        </span>
      ))}
    </div>
  );
}

/* ===== BarChart — barras verticais com eixo e valores ===== */
export function BarChart({
  data,
  height = 160,
  color = 'var(--primary)',
  suffix = '',
  showValues = true,
  formatValue,
  target,
}: {
  data: { label: string; value: number; color?: string }[];
  height?: number;
  color?: string;
  suffix?: string;
  showValues?: boolean;
  formatValue?: (v: number) => string;
  target?: { value: number; label?: string };
}) {
  const max = Math.max(1, ...data.map((d) => d.value), target?.value ?? 0);
  const fmt = formatValue ?? ((v: number) => `${fmtShort(v)}${suffix}`);
  return (
    <div className="barchart">
      <div className="barchart-plot" style={{ height }}>
        {target && (
          <div className="barchart-target" style={{ bottom: `${(target.value / max) * 100}%` }}>
            <span>{target.label ?? fmt(target.value)}</span>
          </div>
        )}
        {data.map((d, i) => {
          const h = (d.value / max) * 100;
          return (
            <div key={i} className="barchart-col" title={`${d.label}: ${fmt(d.value)}`}>
              {showValues && <span className="barchart-val">{fmt(d.value)}</span>}
              <div className="barchart-bar-wrap">
                <div className="barchart-bar" style={{ height: `${h}%`, background: d.color ?? color }} />
              </div>
              <span className="barchart-label">{d.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ===== LineChart — série(s) com grade, eixo e área ===== */
export function LineChart({
  series,
  labels,
  height = 200,
  width = 560,
  area = true,
  yFormat,
  showDots = true,
  zeroLine = false,
}: {
  series: { name: string; color: string; values: number[] }[];
  labels?: string[];
  height?: number;
  width?: number;
  area?: boolean;
  yFormat?: (v: number) => string;
  showDots?: boolean;
  zeroLine?: boolean;
}) {
  const all = series.flatMap((s) => s.values);
  if (all.length === 0) return <svg width="100%" viewBox={`0 0 ${width} ${height}`} />;
  let min = Math.min(...all);
  let max = Math.max(...all);
  if (zeroLine) { min = Math.min(min, 0); max = Math.max(max, 0); }
  if (min === max) { max += 1; min -= 1; }
  const padL = 44, padR = 12, padT = 12, padB = 24;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const n = Math.max(1, Math.max(...series.map((s) => s.values.length)) - 1);
  const xOf = (i: number) => padL + (i / n) * plotW;
  const yOf = (v: number) => padT + plotH * (1 - (v - min) / (max - min));
  const fmt = yFormat ?? ((v: number) => fmtShort(v));
  const ticks = 4;
  const gridVals = Array.from({ length: ticks + 1 }, (_, i) => min + ((max - min) * i) / ticks);
  return (
    <svg width="100%" viewBox={`0 0 ${width} ${height}`} className="linechart" preserveAspectRatio="xMidYMid meet">
      {gridVals.map((gv, i) => (
        <g key={i}>
          <line x1={padL} x2={width - padR} y1={yOf(gv)} y2={yOf(gv)} stroke="var(--border)" strokeWidth={1} strokeDasharray={gv === 0 && zeroLine ? '0' : '3 3'} opacity={gv === 0 && zeroLine ? 0.9 : 0.5} />
          <text x={padL - 6} y={yOf(gv) + 3} textAnchor="end" fontSize={10} fill="var(--muted)">{fmt(gv)}</text>
        </g>
      ))}
      {labels && labels.map((lb, i) => {
        const step = Math.ceil(labels.length / 8);
        if (i % step !== 0 && i !== labels.length - 1) return null;
        return <text key={i} x={xOf(i)} y={height - 6} textAnchor="middle" fontSize={10} fill="var(--muted)">{lb}</text>;
      })}
      {series.map((s, si) => {
        const pts = s.values.map((v, i) => [xOf(i), yOf(v)] as const);
        const line = pts.map(([x, y]) => `${x},${y}`).join(' ');
        const areaPts = `${xOf(0)},${yOf(min)} ${line} ${xOf(s.values.length - 1)},${yOf(min)}`;
        return (
          <g key={si}>
            {area && <polygon points={areaPts} fill={s.color} opacity={0.1} />}
            <polyline points={line} fill="none" stroke={s.color} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round" />
            {showDots && pts.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={2.6} fill={s.color} />)}
          </g>
        );
      })}
    </svg>
  );
}

/* ===== RadarChart — atributos em polígono ===== */
export function RadarChart({
  axes,
  series,
  size = 220,
  max = 100,
}: {
  axes: string[];
  series: { name: string; color: string; values: number[] }[];
  size?: number;
  max?: number;
}) {
  const cx = size / 2, cy = size / 2, r = size / 2 - 26;
  const N = axes.length;
  const angleOf = (i: number) => (Math.PI * 2 * i) / N - Math.PI / 2;
  const pointAt = (i: number, val: number) => {
    const rr = (val / max) * r;
    return [cx + rr * Math.cos(angleOf(i)), cy + rr * Math.sin(angleOf(i))] as const;
  };
  const rings = [0.25, 0.5, 0.75, 1];
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="radarchart" style={{ maxWidth: '100%', height: 'auto' }}>
      {rings.map((f, i) => (
        <polygon key={i} points={axes.map((_, a) => { const [x, y] = pointAt(a, max * f); return `${x},${y}`; }).join(' ')} fill="none" stroke="var(--border)" strokeWidth={1} opacity={0.6} />
      ))}
      {axes.map((_, a) => { const [x, y] = pointAt(a, max); return <line key={a} x1={cx} y1={cy} x2={x} y2={y} stroke="var(--border)" strokeWidth={1} opacity={0.5} />; })}
      {series.map((s, si) => (
        <polygon key={si} points={s.values.map((v, a) => { const [x, y] = pointAt(a, v); return `${x},${y}`; }).join(' ')} fill={s.color} fillOpacity={0.18} stroke={s.color} strokeWidth={2} strokeLinejoin="round" />
      ))}
      {axes.map((lb, a) => {
        const [x, y] = pointAt(a, max * 1.16);
        return <text key={a} x={x} y={y} textAnchor="middle" dominantBaseline="middle" fontSize={9.5} fontWeight={700} fill="var(--muted)">{lb}</text>;
      })}
    </svg>
  );
}

/* ===== ProgressRing — anel circular com conteúdo central ===== */
export function ProgressRing({
  value,
  max = 100,
  size = 96,
  stroke = 9,
  color,
  children,
  label,
}: {
  value: number;
  max?: number;
  size?: number;
  stroke?: number;
  color?: string;
  children?: ReactNode;
  label?: string;
}) {
  const pct = Math.max(0, Math.min(1, value / max));
  const c = color ?? corStat(pct * 100);
  const r = size / 2 - stroke / 2 - 1;
  const circ = 2 * Math.PI * r;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
      <div className="progress-ring-box" style={{ position: 'relative', width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: 'rotate(-90deg)' }}>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={stroke} />
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={c} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${pct * circ} ${circ}`} style={{ transition: 'stroke-dasharray 0.5s ease' }} />
        </svg>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', lineHeight: 1 }}>
          {children ?? <strong style={{ fontSize: size * 0.26, fontWeight: 800 }}>{Math.round(value)}</strong>}
        </div>
      </div>
      {label && <span className="muted" style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.5px', fontWeight: 700 }}>{label}</span>}
    </div>
  );
}

/* ===== DivergingBars — comparação lado a lado (ex.: casa vs fora) ===== */
export function DivergingBars({
  rows,
  leftColor = 'var(--primary)',
  rightColor = 'var(--danger)',
}: {
  rows: { label: string; left: number; right: number; suffix?: string }[];
  leftColor?: string;
  rightColor?: string;
}) {
  return (
    <div className="diverge">
      {rows.map((r, i) => {
        const total = r.left + r.right || 1;
        const lp = (r.left / total) * 100;
        const leftBig = r.left >= r.right;
        return (
          <div key={i} className="diverge-row">
            <span className="diverge-val" style={{ color: leftColor, fontWeight: leftBig ? 800 : 600 }}>{r.left}{r.suffix ?? ''}</span>
            <div className="diverge-track">
              <div className="diverge-fill-l" style={{ width: `${lp}%`, background: leftColor }} />
              <div className="diverge-fill-r" style={{ width: `${100 - lp}%`, background: rightColor }} />
            </div>
            <span className="diverge-val right" style={{ color: rightColor, fontWeight: leftBig ? 600 : 800 }}>{r.right}{r.suffix ?? ''}</span>
            <span className="diverge-label">{r.label}</span>
          </div>
        );
      })}
    </div>
  );
}

/* ===== StackedBar — barra horizontal empilhada com legenda ===== */
export function StackedBar({
  segments,
  height = 14,
  showLegend = true,
}: {
  segments: { label: string; value: number; color: string }[];
  height?: number;
  showLegend?: boolean;
}) {
  const total = segments.reduce((s, x) => s + x.value, 0) || 1;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div className="stackedbar" style={{ height }}>
        {segments.map((s, i) => s.value > 0 && (
          <div key={i} className="stackedbar-seg" style={{ width: `${(s.value / total) * 100}%`, background: s.color }} title={`${s.label}: ${s.value}`} />
        ))}
      </div>
      {showLegend && <LegendDots items={segments.map((s) => ({ label: s.label, color: s.color, value: s.value }))} />}
    </div>
  );
}

/* ===== Histograma (barras verticais compactas, ex.: idade do elenco) ===== */
export function Histogram({
  bins,
  color = 'var(--primary)',
  height = 90,
  highlight,
}: {
  bins: { label: string; value: number }[];
  color?: string;
  height?: number;
  highlight?: (label: string) => boolean;
}) {
  const max = Math.max(1, ...bins.map((b) => b.value));
  return (
    <div className="histogram" style={{ height: height + 20 }}>
      {bins.map((b, i) => (
        <div key={i} className="histogram-col" title={`${b.label}: ${b.value}`}>
          <span className="histogram-val">{b.value || ''}</span>
          <div className="histogram-bar-wrap" style={{ height }}>
            <div className="histogram-bar" style={{ height: `${(b.value / max) * 100}%`, background: highlight?.(b.label) ? 'var(--accent)' : color }} />
          </div>
          <span className="histogram-label">{b.label}</span>
        </div>
      ))}
    </div>
  );
}
