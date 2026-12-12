import { classificarMataMata, disputaPenaltis } from './src/engine/matamata';

const matches = [
  { mandanteId: 'inglaterra', visitanteId: 'holanda', golsMandante: 2, golsVisitante: 2, rodada: 1, jogada: true }
];

function scanPenalties() {
  let flips = 0;
  for (let seedGols = 0; seedGols < 100; seedGols++) {
    const fakeMatches = [
      { mandanteId: 'inglaterra', visitanteId: 'holanda', golsMandante: seedGols, golsVisitante: seedGols, rodada: 1, jogada: true }
    ];
    let w1 = disputaPenaltis(fakeMatches as any, 'inglaterra', 'holanda', (id) => 80);
    let w2 = disputaPenaltis(fakeMatches as any, 'inglaterra', 'holanda', (id) => id === 'inglaterra' ? 88 : 80);
    if (w1.winner !== w2.winner) {
      console.log(`Flip encontrado! Gols=${seedGols}. Empate 80x80 -> ${w1.winner}. Com Inglaterra 88 -> ${w2.winner}`);
      flips++;
    }
  }
  console.log(`Total de flips em 100 sementes: ${flips}`);
}
scanPenalties();
