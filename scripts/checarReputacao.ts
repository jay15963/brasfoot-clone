/** Valida a nova reputação: títulos continentais/mundiais devem catapultar o técnico. */
import { reputacaoPorTitulo, avaliarDesempenhoTemporada } from '../src/engine/reputacao';
import { overallAlvoDaReputacao, gerarInteressados } from '../src/engine/interesse';
import type { Time } from '../src/types/domain';

let seq = 0;
function fakeTime(overall: number, pais = 'p1'): Time {
  return {
    id: `t${seq++}`, nome: `Time ${overall}`, apelido: '', cidade: '', paisId: pais, estadoId: null,
    escudo: '', overall, corPrimaria: '#000', corSecundaria: '#fff', estadio: '', capacidade: 20000,
    saldo: 0, jogadores: [],
  };
}

// Cenário: técnico chega a uma temporada com rep 48 (já campeão nacional antes) e vence
// Libertadores (nível 3) + Intercontinental (nível 2) + a liga nacional (nível 4).
console.log('=== Ganhos por título (rep atual → ganho) ===');
for (const rep of [20, 40, 60, 80, 95]) {
  console.log(`rep ${rep}: Mundial +${reputacaoPorTitulo(1, rep)} · Intercont +${reputacaoPorTitulo(2, rep)} · Continental +${reputacaoPorTitulo(3, rep)} · Nacional +${reputacaoPorTitulo(4, rep)} · Estadual +${reputacaoPorTitulo(5, rep)}`);
}

console.log('\n=== Temporada dos sonhos (Libertadores + Intercontinental + Nacional) a partir de rep 48 ===');
const desemp = avaliarDesempenhoTemporada('meu', [], [], [
  { nivel: 2, nome: 'Copa Intercontinental' },
  { nivel: 3, nome: 'Libertadores' },
  { nivel: 4, nome: 'Brasileirão' },
], 48);
console.log(`delta total: +${desemp.delta} → nova reputação ${48 + desemp.delta}`);
desemp.motivos.forEach((m) => console.log('  ' + m));

const repFinal = 48 + desemp.delta;
console.log(`\n=== Clubes interessados com rep ${repFinal} (alvo OVR ≈ ${Math.round(overallAlvoDaReputacao(repFinal))}) ===`);

// Mundo com clubes de vários níveis (5 de cada faixa).
const mundo: Time[] = [];
for (const ov of [95, 92, 90, 88, 85, 82, 78, 74, 70, 66, 60, 55]) {
  for (let i = 0; i < 5; i++) mundo.push(fakeTime(ov));
}
// Roda a geração 40× e conta quantas vezes clubes OVR ≥ 85 aparecem.
const contagem = new Map<number, number>();
for (let i = 0; i < 40; i++) {
  const lista = gerarInteressados({ reputacao: repFinal, nacionalidade: null, atual: [], excluir: [] }, mundo);
  for (const id of lista) {
    const ov = mundo.find((t) => t.id === id)!.overall;
    contagem.set(ov, (contagem.get(ov) ?? 0) + 1);
  }
}
const linhas = [...contagem.entries()].sort((a, b) => b[0] - a[0]).map(([ov, n]) => `OVR ${ov}: ${(n / 40).toFixed(1)}/lista`);
console.log(linhas.join(' · '));
const elite = [...contagem.entries()].filter(([ov]) => ov >= 85).reduce((s, [, n]) => s + n, 0) / 40;
console.log(`Clubes de elite (OVR ≥ 85) por lista: ${elite.toFixed(1)}  (meta: ≥ 3 — antes eram ~0)`);
