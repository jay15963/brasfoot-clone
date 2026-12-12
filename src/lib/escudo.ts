// Gerador de escudos (crests) em SVG a partir das cores do clube.
// Determinístico: o mesmo (nome) gera sempre o mesmo desenho.

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function iniciais(nome: string): string {
  const limpo = nome.trim();
  if (!limpo) return '?';
  const partes = limpo.split(/\s+/).filter(Boolean);
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return (partes[0][0] + partes[1][0]).toUpperCase();
}

// Clareia/escurece uma cor hex
function ajustar(hex: string, fator: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const num = parseInt(m[1], 16);
  let r = (num >> 16) & 0xff;
  let g = (num >> 8) & 0xff;
  let b = num & 0xff;
  if (fator >= 0) {
    r = Math.round(r + (255 - r) * fator);
    g = Math.round(g + (255 - g) * fator);
    b = Math.round(b + (255 - b) * fator);
  } else {
    const f = 1 + fator;
    r = Math.round(r * f);
    g = Math.round(g * f);
    b = Math.round(b * f);
  }
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

function luminancia(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 0.5;
  const num = parseInt(m[1], 16);
  const r = ((num >> 16) & 0xff) / 255;
  const g = ((num >> 8) & 0xff) / 255;
  const b = (num & 0xff) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function corTexto(fundo: string): string {
  return luminancia(fundo) > 0.6 ? '#0b1220' : '#ffffff';
}

/**
 * Gera um escudo SVG (data-URL) variado com base nas cores do clube.
 * Formas: escudo, círculo, losango. Padrões: sólido, faixa vertical,
 * listras diagonais, metade/metade.
 */
export function gerarEscudoSVG(
  nome: string,
  cor1 = '#22c55e',
  cor2 = '#ffffff',
  seed?: string,
): string {
  const h = hashString((seed ?? nome) || 'time');
  const forma = h % 3; // 0 escudo, 1 círculo, 2 losango
  const padrao = (h >> 3) % 5; // 0 sólido, 1 faixa, 2 listras, 3 metades, 4 chevron
  const base = cor1;
  const sec = cor2 && cor2.toLowerCase() !== cor1.toLowerCase() ? cor2 : ajustar(cor1, 0.35);
  const borda = ajustar(base, -0.45);
  const txt = corTexto(base);
  const ini = iniciais(nome);
  const clipId = `c${(h % 100000).toString(36)}`;

  // Forma de recorte
  let shapePath = '';
  if (forma === 0) {
    // escudo
    shapePath = 'M32 3 L58 12 L58 34 Q58 54 32 62 Q6 54 6 34 L6 12 Z';
  } else if (forma === 1) {
    shapePath = 'M32 3 A29 29 0 1 1 31.99 3 Z';
  } else {
    shapePath = 'M32 2 L62 32 L32 62 L2 32 Z';
  }

  // Conteúdo interno (padrões), recortado pela forma
  let padraoSvg = `<rect x="0" y="0" width="64" height="64" fill="${base}"/>`;
  if (padrao === 1) {
    // faixa vertical central
    padraoSvg += `<rect x="24" y="0" width="16" height="64" fill="${sec}"/>`;
  } else if (padrao === 2) {
    // listras diagonais
    padraoSvg += `<g fill="${sec}" opacity="0.92">`;
    for (let i = -2; i < 8; i++) {
      padraoSvg += `<rect x="${i * 16}" y="-10" width="8" height="90" transform="rotate(20 32 32)"/>`;
    }
    padraoSvg += `</g>`;
  } else if (padrao === 3) {
    // metade/metade na diagonal
    padraoSvg += `<path d="M0 0 L64 0 L0 64 Z" fill="${sec}"/>`;
  } else if (padrao === 4) {
    // chevron
    padraoSvg += `<path d="M0 20 L32 44 L64 20 L64 40 L32 64 L0 40 Z" fill="${sec}" opacity="0.9"/>`;
  }

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">` +
    `<defs><clipPath id="${clipId}"><path d="${shapePath}"/></clipPath>` +
    `<linearGradient id="g${clipId}" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0" stop-color="#ffffff" stop-opacity="0.18"/>` +
    `<stop offset="1" stop-color="#000000" stop-opacity="0.22"/></linearGradient></defs>` +
    `<g clip-path="url(#${clipId})">${padraoSvg}` +
    `<rect x="0" y="0" width="64" height="64" fill="url(#g${clipId})"/></g>` +
    `<path d="${shapePath}" fill="none" stroke="${borda}" stroke-width="3"/>` +
    `<text x="32" y="40" font-size="22" font-family="Arial, sans-serif" font-weight="800" ` +
    `fill="${txt}" text-anchor="middle" style="paint-order:stroke" stroke="${ajustar(borda, -0.2)}" stroke-width="0.6">${ini}</text>` +
    `</svg>`;

  return `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`;
}
