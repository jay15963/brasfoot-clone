/* Regressão: com campeões repetindo o título (zona não cede ao vice), o Mundial chega à
   CAPACIDADE completando por RANKING — o vice-campeão da Libertadores NÃO entra por ser vice. */
import { montarCompeticoes, escalonarTemporada } from '../src/engine/scheduler';
import type { Liga, Time, Partida, Pais, PontuacaoRanking } from '../src/types/domain';

const TEMP_INI = 2026;
const paises: Pais[] = [{ id: 'sa', nome: 'Brasil', continente: 'América do Sul' }, { id: 'eu', nome: 'Espanha', continente: 'Europa' }];
const times: Time[] = [];
for (let i = 0; i < 8; i++) times.push({ id: `s${i}`, nome: `SA${i}`, apelido: `SA${i}`, cidade: '', paisId: 'sa', estadoId: null, escudo: '', overall: 85 - i, corPrimaria: '#000', corSecundaria: '#fff', estadio: '', capacidade: 0, saldo: 0, jogadores: [] } as Time);
for (let i = 0; i < 8; i++) times.push({ id: `e${i}`, nome: `EU${i}`, apelido: `EU${i}`, cidade: '', paisId: 'eu', estadoId: null, escudo: '', overall: 84 - i, corPrimaria: '#000', corSecundaria: '#fff', estadio: '', capacidade: 0, saldo: 0, jogadores: [] } as Time);

const nova = (p: Partial<Liga>): Liga => ({ id: '', nome: '', divisao: 1, nivel: 3, tamanho: 'Continental', continentes: [], continente: null, paisId: null, estadoId: null, timesIds: [], tipoCompeticao: 'liga', periodicidadeAnos: 1, zonasClassificacao: [], estagios: [], premiacoes: [], regrasRanking: [], ...p });
const cont = (id: string, pref: string): Liga => nova({ id, nome: id, timesIds: times.filter(t => t.id.startsWith(pref)).map(t => t.id),
  estagios: [{ id: `${id}-e`, nome: 'L', ordem: 0, formato: 'Liga', vagas: 8, classificamProximo: 0, idaVolta: false, ehFinal: true, qtdGrupos: 1, classificamPorGrupo: 0, qtdRodadas: 0 }],
  zonasClassificacao: [{ id: `${id}-z`, nome: 'Campeão', posicaoInicio: 1, posicaoFim: 1, ligaDestinoId: 'wc', estagioDestinoId: 'wc-e', mantemNaLiga: true, cor: '#e11' }] });
const lib = cont('lib', 's'), ucl = cont('ucl', 'e');
const wc = nova({ id: 'wc', nome: 'Mundial', tamanho: 'Intercontinental', tipoCompeticao: 'copa', periodicidadeAnos: 4,
  estagios: [{ id: 'wc-e', nome: 'Grupos', ordem: 0, formato: 'Grupos', vagas: 8, classificamProximo: 4, idaVolta: false, ehFinal: false, qtdGrupos: 2, classificamPorGrupo: 2, qtdRodadas: 0 }, { id: 'wc-f', nome: 'Final', ordem: 1, formato: 'MataMata', vagas: 4, classificamProximo: 0, idaVolta: false, ehFinal: true, qtdGrupos: 1, classificamPorGrupo: 0, qtdRodadas: 0 }] });

let ligas: Liga[] = [lib, ucl, wc];
// RANKING: times EU no topo (e0..e7 > s0..s7) → a completagem deve pegar EU, NUNCA o vice SA.
const pontos: PontuacaoRanking[] = [
  ...times.filter(t=>t.id.startsWith('e')).map((t,i) => ({ timeId: t.id, temporada: 2029, pontos: 9000 - i*10 })),
  ...times.filter(t=>t.id.startsWith('s')).map((t,i) => ({ timeId: t.id, temporada: 2029, pontos: 1000 - i*10 })),
];

// Libertadores: campeão s0 (4x). Champions: e0,e1,e2,e3 (distintos). s1 é o vice da Libertadores.
const campLib = (_ano: number) => 's0';
const campUcl = (ano: number) => `e${(ano - TEMP_INI) % 4}`;
function resultados(id: string, campeao: string, vice: string, ano: number, ids: string[]): Partida[] {
  const ps: Partida[] = []; let n = 0;
  const rank = (x: string) => x===campeao?3 : x===vice?2 : 1; // campeão>vice>resto
  for (const a of ids) for (const b of ids) { if (a === b) continue;
    const ra = rank(a), rb = rank(b);
    const ga = ra>rb?2:ra<rb?0:1, gb = rb>ra?2:rb<ra?0:1;
    ps.push({ id: `${id}-${ano}-${n++}`, ligaId: id, estagioId: `${id}-e`, rodada: 1, data: `${ano}-05-01`, mandanteId: a, visitanteId: b, golsMandante: ga, golsVisitante: gb, jogada: true });
  }
  return ps;
}

let partidasAnt: Partida[] = [];
let roster2030: string[] = [];
for (let ano = TEMP_INI; ano <= 2030; ano++) {
  const ligasPop = montarCompeticoes(ligas, partidasAnt, pontos, ano, times, paises, TEMP_INI);
  if (ano === 2030) roster2030 = [...ligasPop.find(l => l.id === 'wc')!.timesIds].sort();
  const prox: Partida[] = [
    ...resultados('lib', 's0', 's1', ano, times.filter(t=>t.id.startsWith('s')).map(t=>t.id)),
    ...resultados('ucl', campUcl(ano), 'e7', ano, times.filter(t=>t.id.startsWith('e')).map(t=>t.id)),
  ];
  const { partidas } = escalonarTemporada(ligasPop, ano, TEMP_INI);
  if (partidas.some(p => p.ligaId === 'wc')) partidas.filter(p => p.ligaId === 'wc').forEach(p => prox.push({ ...p, jogada: true }));
  partidasAnt = prox; ligas = ligasPop;
}
console.log(`Mundial 2030 (${roster2030.length}): [${roster2030.join(', ')}]`);
// Campeões: s0 (Lib 4x) + e0,e1,e2,e3 (UCL) = 5 distintos. Completa 3 por ranking = melhores EU não-classificados: e4,e5,e6.
const cheio = roster2030.length === 8;
const semVice = !roster2030.includes('s1'); // s1 = vice da Libertadores — NÃO pode entrar por cascata
const temCampeoes = ['s0','e0','e1','e2','e3'].every(x => roster2030.includes(x));
const fillPorRanking = ['e4','e5','e6'].every(x => roster2030.includes(x));
console.log(`cheio=${cheio} semVice(s1)=${semVice} campeões=${temCampeoes} fillRanking(e4,e5,e6)=${fillPorRanking}`);
console.log(`\n${cheio && semVice && temCampeoes && fillPorRanking ? '✅ OK' : '❌ FALHOU'}: 8 times, sem o vice s1, completado por ranking (EU).`);
if (!(cheio && semVice && temCampeoes && fillPorRanking)) process.exit(1);
