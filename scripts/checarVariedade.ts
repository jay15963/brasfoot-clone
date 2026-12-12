/** Checa a distribuição de funções naturais por posição (meta: nenhuma > ~40%). */
import { gerarJogadores } from '../src/lib/gerarTime';
import { funcaoNaturalDe } from '../src/engine/atributos';
import type { Posicao } from '../src/types/domain';

const contagem: Record<Posicao, Record<string, number>> = { GOL: {}, ZAG: {}, LAT: {}, MEI: {}, ATA: {} };
const totais: Record<Posicao, number> = { GOL: 0, ZAG: 0, LAT: 0, MEI: 0, ATA: 0 };

for (let t = 0; t < 100; t++) {
  for (const j of gerarJogadores(60 + (t % 30), 2026)) {
    const f = funcaoNaturalDe(j);
    contagem[j.posicao][f] = (contagem[j.posicao][f] ?? 0) + 1;
    totais[j.posicao]++;
  }
}

for (const pos of Object.keys(contagem) as Posicao[]) {
  const linhas = Object.entries(contagem[pos])
    .sort((a, b) => b[1] - a[1])
    .map(([f, n]) => `${f} ${((n / totais[pos]) * 100).toFixed(0)}%`);
  console.log(`${pos} (${totais[pos]}): ${linhas.join(' · ')}`);
}
