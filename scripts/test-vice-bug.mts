/* Regressão: numa copa ACUMULATIVA, a zona "campeão" (pos 1-1) NÃO deve ceder a vaga ao VICE
   quando o campeão já está classificado (repetiu o título ou já acumulado). Também valida a
   robustez de classificacaoFinal (campeão = mais pontos, não maior overall). */
import { montarCompeticoes, escalonarTemporada } from '../src/engine/scheduler';
import type { Liga, Time, Partida, Pais, PontuacaoRanking } from '../src/types/domain';

const TEMP_INI = 2026;
const paises: Pais[] = [{ id: 'sa', nome: 'Brasil', continente: 'América do Sul' }];
const times: Time[] = [];
// s0 tem o MAIOR overall (85) mas NÃO vence todo ano — testa que o campeão é por PONTOS.
for (let i = 0; i < 8; i++) times.push({ id: `s${i}`, nome: `SA${i}`, apelido: `SA${i}`, cidade: '', paisId: 'sa', estadoId: null, escudo: '', overall: 85 - i, corPrimaria: '#000', corSecundaria: '#fff', estadio: '', capacidade: 20000, saldo: 0, jogadores: [] } as Time);

const nova = (p: Partial<Liga>): Liga => ({ id: '', nome: '', divisao: 1, nivel: 3, tamanho: 'Continental', continentes: [], continente: null, paisId: null, estadoId: null, timesIds: [], tipoCompeticao: 'liga', periodicidadeAnos: 1, zonasClassificacao: [], estagios: [], premiacoes: [], regrasRanking: [], ...p });

const mkLib = (): Liga => nova({ id: 'lib', nome: 'Libertadores', timesIds: times.map((t) => t.id),
  estagios: [{ id: 'lib-e', nome: 'L', ordem: 0, formato: 'Liga', vagas: 8, classificamProximo: 0, idaVolta: false, ehFinal: true, qtdGrupos: 1, classificamPorGrupo: 0, qtdRodadas: 0 }],
  zonasClassificacao: [{ id: 'z', nome: 'Campeão', posicaoInicio: 1, posicaoFim: 1, ligaDestinoId: 'wc', estagioDestinoId: 'wc-e', mantemNaLiga: true, cor: '#e11' }] });
const wc: Liga = nova({ id: 'wc', nome: 'Mundial', tamanho: 'Intercontinental', tipoCompeticao: 'copa', periodicidadeAnos: 4,
  estagios: [{ id: 'wc-e', nome: 'F', ordem: 0, formato: 'MataMata', vagas: 3, classificamProximo: 0, idaVolta: false, ehFinal: true, qtdGrupos: 1, classificamPorGrupo: 0, qtdRodadas: 0 }] });

let ligas: Liga[] = [mkLib(), wc];
const pontos: PontuacaoRanking[] = [];

// Campeões: 2026=s0, 2027=s0 (REPETE), 2028=s1, 2029=s2 → Mundial 2030 deveria ter {s0,s1,s2}.
const campeaoDoAno = (ano: number): string => ({ 2026: 's0', 2027: 's0', 2028: 's1', 2029: 's2' } as Record<number, string>)[ano] ?? 's3';
function resultados(ano: number): Partida[] {
  const campeao = campeaoDoAno(ano);
  const ps: Partida[] = []; let n = 0;
  for (const a of times.map((t) => t.id)) for (const b of times.map((t) => t.id)) { if (a === b) continue;
    const ga = a === campeao ? 3 : b === campeao ? 0 : 1, gb = b === campeao ? 3 : a === campeao ? 0 : 1;
    ps.push({ id: `l${ano}-${n++}`, ligaId: 'lib', estagioId: 'lib-e', rodada: 1, data: `${ano}-05-01`, mandanteId: a, visitanteId: b, golsMandante: ga, golsVisitante: gb, jogada: true });
  }
  return ps;
}

let partidasAnt: Partida[] = [];
let roster2030: string[] = [];
for (let ano = TEMP_INI; ano <= 2030; ano++) {
  const ligasPop = montarCompeticoes(ligas, partidasAnt, pontos, ano, times, paises, TEMP_INI);
  const saNoWc = ligasPop.find((l) => l.id === 'wc')!.timesIds.filter((id) => id.startsWith('s')).sort();
  console.log(`${ano}: WC = [${saNoWc.join(', ')}]`);
  if (ano === 2030) roster2030 = saNoWc;
  const prox = resultados(ano);
  const { partidas } = escalonarTemporada(ligasPop, ano, TEMP_INI);
  if (partidas.some((p) => p.ligaId === 'wc')) partidas.filter((p) => p.ligaId === 'wc').forEach((p) => prox.push({ ...p, jogada: true }));
  partidasAnt = prox;
  ligas = ligasPop;
}
const esperado = ['s0', 's1', 's2'].join(',');
const obtido = roster2030.join(',');
if (obtido !== esperado) { console.error(`\n❌ FALHOU: esperado [${esperado}], obtido [${obtido}]`); process.exit(1); }
console.log(`\n✅ OK: Mundial 2030 = [${obtido}] (campeão repetido não cedeu vaga ao vice; campeão por pontos).`);
