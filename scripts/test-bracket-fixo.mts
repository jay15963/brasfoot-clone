/* Verifica que o mata-mata é um CHAVEAMENTO FIXO e semeado: com "seed melhor sempre vence", os dois
 * melhores seeds só se cruzam na FINAL, e cada vencedor segue um caminho previsível (vizinhos). */
import type { Liga, Time, Partida, Estagio } from '../src/types/domain';
import { gerarConfrontosMataMata, processarTransicaoEstagios } from '../src/engine/scheduler';

const mkTime = (i: number, ov: number): Time => ({
  id: `s${i}`, nome: `Seed ${i}`, apelido: `S${i}`, cidade: '', paisId: null, estadoId: null, escudo: '',
  overall: ov, corPrimaria: '#000', corSecundaria: '#fff', estadio: '', capacidade: 0, saldo: 0, jogadores: [],
} as Time);

function rodarBracket(nTimes: number, idaVolta: boolean) {
  // Seeds por overall decrescente: s0=melhor.
  const times: Time[] = Array.from({ length: nTimes }, (_, i) => mkTime(i, 100 - i));
  const overallOf = (id: string) => times.find((t) => t.id === id)?.overall ?? 0;

  const estagio: Estagio = {
    id: 'mm', nome: 'Mata-mata', ordem: 0, formato: 'MataMata', vagas: nTimes, classificamProximo: 0,
    idaVolta, ehFinal: true, qtdGrupos: 1, classificamPorGrupo: 0, qtdRodadas: 0,
  };
  const liga: Liga = {
    id: 'L', nome: 'Copa', divisao: 1, nivel: 2, tamanho: 'Continental', continentes: [], continente: null,
    paisId: null, estadoId: null, timesIds: times.map((t) => t.id), tipoCompeticao: 'copa',
    zonasClassificacao: [], estagios: [estagio], premiacoes: [], regrasRanking: [],
  };

  // Round 1 (seeds já ordenados por força).
  let partidas: Partida[] = gerarConfrontosMataMata('L', 'mm', times.map((t) => t.id), 1, idaVolta, false);

  // Simula: seed melhor (overall maior) SEMPRE vence (2x0 na perna).
  const simular = () => {
    partidas = partidas.map((p) => {
      if (p.jogada || p.bye) return p;
      const mMelhor = overallOf(p.mandanteId) > overallOf(p.visitanteId);
      return { ...p, golsMandante: mMelhor ? 2 : 0, golsVisitante: mMelhor ? 0 : 2, jogada: true };
    });
  };

  // Loop até restar 1 (a transição gera a próxima rodada emparelhando vizinhos do bracket).
  const nomesFinal: string[] = [];
  for (let guard = 0; guard < 30; guard++) {
    simular();
    const antes = partidas.length;
    partidas = processarTransicaoEstagios(partidas, [liga], times, `2026-06-${String((guard % 27) + 1).padStart(2, '0')}`).partidasAtualizadas;
    if (partidas.length === antes) break; // nenhuma rodada nova → acabou
  }

  // Rodada com o MAIOR número: é a final. Identifica os finalistas.
  const maxRod = partidas.reduce((mx, p) => Math.max(mx, p.rodada), 0);
  const finalMatches = partidas.filter((p) => !p.bye && p.rodada >= (idaVolta ? maxRod - 1 : maxRod));
  const finalistas = [...new Set(finalMatches.flatMap((p) => [p.mandanteId, p.visitanteId]))].sort();
  nomesFinal.push(...finalistas);
  return { finalistas, total: partidas.length };
}

for (const idaVolta of [false, true]) {
  for (const n of [8, 16]) {
    const r = rodarBracket(n, idaVolta);
    const ok = r.finalistas.length === 2 && r.finalistas.includes('s0') && r.finalistas.includes('s1');
    console.log(`${n} times ${idaVolta ? '(ida/volta)' : '(jogo único)'} → final: ${r.finalistas.join(' × ')}  ${ok ? '✅ (seeds 0 e 1 só se cruzam na final)' : '❌ seeding quebrado'}`);
  }
}
