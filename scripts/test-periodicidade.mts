/* Valida a competição periódica (Mundial de Clubes 4 em 4 anos): dormência, acumulação,
   ano-gatilho, reset após rodar, e a janela rolante de ranking. */
import { montarCompeticoes, escalonarTemporada } from '../src/engine/scheduler';
import type { Liga, Time, Partida, Pais, PontuacaoRanking } from '../src/types/domain';

const TEMP_INI = 2026;
const CONT = ['ml', 'af', 'as', 'eu']; // 4 competições continentais (ligas anuais)

const paises: Pais[] = [{ id: 'br', nome: 'Brasil', continente: 'América do Sul' }];

// 4 times por continente (16 no total) + overall variado.
const times: Time[] = [];
for (const c of CONT) {
  for (let i = 0; i < 4; i++) {
    times.push({
      id: `${c}${i}`, nome: `${c.toUpperCase()} ${i}`, apelido: `${c}${i}`, cidade: '', paisId: 'br',
      estadoId: null, escudo: '', overall: 60 + i * 3, corPrimaria: '#000', corSecundaria: '#fff',
      estadio: '', capacidade: 20000, saldo: 0, jogadores: [],
    } as Time);
  }
}

const nova = (patch: Partial<Liga>): Liga => ({
  id: '', nome: '', divisao: 1, nivel: 3, tamanho: 'Continental', continentes: [], continente: null,
  paisId: null, estadoId: null, timesIds: [], tipoCompeticao: 'liga', periodicidadeAnos: 1,
  zonasClassificacao: [], estagios: [], premiacoes: [], regrasRanking: [], ...patch,
});

// Cada liga continental: 4 times, estágio liga, zona pos1 → Mundial (mantemNaLiga = qualificação).
const continentais: Liga[] = CONT.map((c) => nova({
  id: c, nome: `Continental ${c}`, timesIds: CONT.includes(c) ? times.filter((t) => t.id.startsWith(c)).map((t) => t.id) : [],
  estagios: [{ id: `${c}-e1`, nome: 'Liga', ordem: 0, formato: 'Liga', vagas: 4, classificamProximo: 0, idaVolta: false, ehFinal: true, qtdGrupos: 1, classificamPorGrupo: 0, qtdRodadas: 0 }],
  zonasClassificacao: [{ id: `${c}-z`, nome: 'Mundial', posicaoInicio: 1, posicaoFim: 1, ligaDestinoId: 'wc', estagioDestinoId: 'wc-e1', mantemNaLiga: true, cor: '#f00' }],
}));

// Mundial: copa PERIÓDICA de 4 em 4 anos, mata-mata de 4 vagas (para caber no teste).
const wc: Liga = nova({
  id: 'wc', nome: 'Mundial de Clubes', tamanho: 'Intercontinental', tipoCompeticao: 'copa', periodicidadeAnos: 4,
  estagios: [{ id: 'wc-e1', nome: 'Final', ordem: 0, formato: 'MataMata', vagas: 4, classificamProximo: 0, idaVolta: false, ehFinal: true, qtdGrupos: 1, classificamPorGrupo: 0, qtdRodadas: 0 }],
});

let ligas: Liga[] = [...continentais, wc];
const pontos: PontuacaoRanking[] = [];

/** Fabrica resultados de uma liga continental onde o time campeão vence todos. */
function resultadosContinental(liga: Liga, campeaoId: string, ano: number): Partida[] {
  const ps: Partida[] = [];
  const ids = liga.timesIds;
  let n = 0;
  for (const a of ids) for (const b of ids) {
    if (a === b) continue;
    const golsA = a === campeaoId ? 3 : b === campeaoId ? 0 : 1;
    const golsB = b === campeaoId ? 3 : a === campeaoId ? 0 : 1;
    ps.push({ id: `${liga.id}-${ano}-${n++}`, ligaId: liga.id, rodada: 1, data: `${ano}-05-01`, mandanteId: a, visitanteId: b, golsMandante: golsA, golsVisitante: golsB, jogada: true });
  }
  return ps;
}

console.log('Ano | WC roster | WC agendado? | cancelado? | dormente?');
let partidasTemporadaAnterior: Partida[] = [];

for (let ano = TEMP_INI; ano <= TEMP_INI + 9; ano++) {
  const ligasPop = montarCompeticoes(ligas, partidasTemporadaAnterior, pontos, ano, times, paises, TEMP_INI);
  const { partidas, canceladas } = escalonarTemporada(ligasPop, ano, TEMP_INI);

  const wcPop = ligasPop.find((l) => l.id === 'wc')!;
  const wcAgendado = partidas.some((p) => p.ligaId === 'wc');
  const wcCancelado = canceladas.includes('wc');
  const gatilho = ano > TEMP_INI && (ano - TEMP_INI) % 4 === 0;
  const dormente = !wcAgendado && !wcCancelado;
  console.log(`${ano} | ${String(wcPop.timesIds.length).padStart(2)} times   | ${wcAgendado ? 'SIM' : 'não'}         | ${wcCancelado ? 'SIM' : 'não'}       | ${dormente ? 'dormente' : '-'}${gatilho ? '   ⟵ ano-gatilho' : ''}`);

  // Monta as partidas da PRÓXIMA virada: campeão continental rotativo + marca o WC como disputado.
  const proximas: Partida[] = [];
  CONT.forEach((c, idx) => {
    const ligaC = ligasPop.find((l) => l.id === c)!;
    const campeao = ligaC.timesIds[(ano - TEMP_INI + idx) % ligaC.timesIds.length];
    proximas.push(...resultadosContinental(ligaC, campeao, ano));
  });
  if (wcAgendado) partidas.filter((p) => p.ligaId === 'wc').forEach((p) => proximas.push({ ...p, golsMandante: 1, golsVisitante: 0, jogada: true }));

  partidasTemporadaAnterior = proximas;
  ligas = ligasPop; // persiste o roster acumulado do WC
}

console.log('\nEsperado: WC dormente 2026–2029 (acumulando), AGENDADO em 2030 (ano-gatilho) e 2034, resetando após rodar.');
