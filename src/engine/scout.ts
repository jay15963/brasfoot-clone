import type { Time, Jogador } from '../types/domain';
import { obterTitularesFallback } from './simular';

export type EstiloTime = {
  chave: 'lateral' | 'meio' | 'ataque' | 'defesa';
  label: string;
  descricao: string;
};

/** Média de habilidade de um grupo de jogadores (0 se vazio). */
const media = (js: Jogador[]) => (js.length ? js.reduce((s, j) => s + j.habilidade, 0) / js.length : 0);

/**
 * Deriva o ESTILO de jogo do time a partir do elenco titular — qual setor é mais forte
 * (laterais/pontas → cruzamentos; meio → posse; ataque → jogo direto; defesa → muralha).
 * Traits dão um empurrãozinho ao setor correspondente.
 */
export function estiloDoTime(time: Time): EstiloTime {
  const tit = obterTitularesFallback(time);
  const tem = (c: string) => tit.some((j) => j.caracteristica === c);

  const ata = media(tit.filter((j) => j.posicao === 'ATA')) + (tem('Homem-Gol') ? 4 : 0);
  const lat = media(tit.filter((j) => j.posicao === 'LAT')) + (tem('Foguete') ? 6 : 0);
  const mei = media(tit.filter((j) => j.posicao === 'MEI'));
  const def = media(tit.filter((j) => j.posicao === 'ZAG' || j.posicao === 'GOL')) + (tem('Paredão') ? 5 : 0);

  const setores: { chave: EstiloTime['chave']; v: number; label: string; descricao: string }[] = [
    { chave: 'lateral', v: lat, label: 'Cruzamentos pelas laterais', descricao: 'Abusa das pontas e cruzamentos na área.' },
    { chave: 'meio', v: mei, label: 'Posse e construção pelo meio', descricao: 'Controla o jogo com a bola no pé.' },
    { chave: 'ataque', v: ata, label: 'Jogo direto e objetivo', descricao: 'Busca o ataque com velocidade e finalização.' },
    { chave: 'defesa', v: def, label: 'Muralha defensiva', descricao: 'Fecha os espaços e aposta no contra-ataque.' },
  ];
  const top = setores.reduce((a, b) => (b.v > a.v ? b : a));
  return { chave: top.chave, label: top.label, descricao: top.descricao };
}

export type RelatorioOlheiro = {
  estilo: EstiloTime;
  energiaMedia: number;
  forca: number;
  estrela: Jogador | null;
};

/** Relatório pré-jogo do adversário: estilo, energia média dos titulares e jogador-estrela. */
export function analisarAdversario(time: Time): RelatorioOlheiro {
  const tit = obterTitularesFallback(time);
  const energiaMedia = Math.round(tit.length ? tit.reduce((s, j) => s + (j.energia ?? 100), 0) / tit.length : 100);
  const forca = Math.round(media(tit));
  // Estrela: maior habilidade; desempate por ter característica.
  const estrela = tit.length
    ? [...tit].sort((a, b) => b.habilidade - a.habilidade || (b.caracteristica ? 1 : 0) - (a.caracteristica ? 1 : 0))[0]
    : null;
  return { estilo: estiloDoTime(time), energiaMedia, forca, estrela };
}
