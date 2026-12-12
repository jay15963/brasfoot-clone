/* Inspeciona o destaque (preverClassificacao) ao longo da acumulação de uma copa periódica,
   para ver se times já no roster ficam marcados incorretamente após virar a temporada. */
import { montarCompeticoes, escalonarTemporada } from '../src/engine/scheduler';
import { preverClassificacao } from '../src/engine/ranking';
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
  estagios: [{ id: 'wc-e', nome: 'Grupos', ordem: 0, formato: 'Grupos', vagas: 8, classificamProximo: 4, idaVolta: false, ehFinal: false, qtdGrupos: 2, classificamPorGrupo: 2, qtdRodadas: 0 }, { id: 'wc-f', nome: 'Final', ordem: 1, formato: 'MataMata', vagas: 4, classificamProximo: 0, idaVolta: false, ehFinal: true, qtdGrupos: 1, classificamPorGrupo: 0, qtdRodadas: 0 }],
  regrasRanking: [{ id: 'r', rankInicio: 1, rankFim: 2, ateLimite: false, janelaTemporadas: 1, estagioDestinoId: 'wc-e', cor: '#39f', incluirCompeticoes: [], excluirCompeticoes: [], paises: [], continentes: [], estados: [], temporadasRanking: [] }] });

let ligas: Liga[] = [lib, ucl, wc];
const pontos: PontuacaoRanking[] = times.map((t, i) => ({ timeId: t.id, temporada: 2029, pontos: 5000 - i * 30 }));

// Campeões DISTINTOS por ano p/ acumular corretamente.
const campLib = (ano: number) => `s${(ano - TEMP_INI) % 4}`;
const campUcl = (ano: number) => `e${(ano - TEMP_INI) % 4}`;
function resultados(id: string, campeao: string, ano: number, ids: string[]): Partida[] {
  const ps: Partida[] = []; let n = 0;
  for (const a of ids) for (const b of ids) { if (a === b) continue;
    const ga = a === campeao ? 3 : b === campeao ? 0 : 1, gb = b === campeao ? 3 : a === campeao ? 0 : 1;
    ps.push({ id: `${id}-${ano}-${n++}`, ligaId: id, estagioId: `${id}-e`, rodada: 1, data: `${ano}-05-01`, mandanteId: a, visitanteId: b, golsMandante: ga, golsVisitante: gb, jogada: true });
  }
  return ps;
}

let partidasAnt: Partida[] = [];
for (let ano = TEMP_INI; ano <= TEMP_INI + 8; ano++) {
  const ligasPop = montarCompeticoes(ligas, partidasAnt, pontos, ano, times, paises, TEMP_INI);
  const wcPop = ligasPop.find(l => l.id === 'wc')!;
  const { partidas } = escalonarTemporada(ligasPop, ano, TEMP_INI);
  const agendado = partidas.some(p => p.ligaId === 'wc');
  // Destaque previsto (como a tela de Ranking faz): usa o estado APÓS a virada (ligasPop).
  const dest = preverClassificacao(wcPop, pontos, ano, ligasPop, partidasAnt, times, paises, TEMP_INI);
  const green = [...dest].filter(([, d]) => /Classificado/.test(d.rotulo)).map(([id]) => id).sort();
  const rank = [...dest].filter(([, d]) => /Ranking/.test(d.rotulo)).map(([id]) => id).sort();
  const zona = [...dest].filter(([, d]) => /Campeão/.test(d.rotulo)).map(([id]) => id).sort();
  console.log(`${ano}${agendado ? ' [EDIÇÃO]' : ''}: roster WC=[${[...wcPop.timesIds].sort().join(',')}] | verde=[${green.join(',')}] zona=[${zona.join(',')}] ranking=[${rank.join(',')}]`);
  const prox: Partida[] = [...resultados('lib', campLib(ano), ano, times.filter(t=>t.id.startsWith('s')).map(t=>t.id)), ...resultados('ucl', campUcl(ano), ano, times.filter(t=>t.id.startsWith('e')).map(t=>t.id))];
  if (agendado) partidas.filter(p => p.ligaId === 'wc').forEach(p => prox.push({ ...p, jogada: true }));
  partidasAnt = prox; ligas = ligasPop;
}

// ── Regressão: no ANO DA EDIÇÃO (gatilho) o verde NÃO pode marcar o roster (copa reseta);
// nos anos de acumulação, o verde = campeões acumulados.
{
  let pa: Partida[] = []; let lg: Liga[] = [cont('lib','s'), cont('ucl','e'), wc];
  let falhou = false;
  for (let ano = TEMP_INI; ano <= 2030; ano++) {
    const lp = montarCompeticoes(lg, pa, pontos, ano, times, paises, TEMP_INI);
    const wcp = lp.find(l=>l.id==='wc')!;
    const { partidas } = escalonarTemporada(lp, ano, TEMP_INI);
    const agendado = partidas.some(p=>p.ligaId==='wc');
    const d = preverClassificacao(wcp, pontos, ano, lp, pa, times, paises, TEMP_INI);
    const verde = [...d].filter(([,x])=>/Classificado/.test(x.rotulo)).length;
    if (ano === 2030 && verde !== 0) { console.error(`❌ 2030 (edição): verde=${verde} (deveria ser 0)`); falhou = true; }
    if (ano > TEMP_INI && !agendado && verde !== wcp.timesIds.length) { console.error(`❌ ${ano} (acumulação): verde=${verde} ≠ roster ${wcp.timesIds.length}`); falhou = true; }
    const prox: Partida[] = [...resultados('lib', campLib(ano), ano, times.filter(t=>t.id.startsWith('s')).map(t=>t.id)), ...resultados('ucl', campUcl(ano), ano, times.filter(t=>t.id.startsWith('e')).map(t=>t.id))];
    if (agendado) partidas.filter(p=>p.ligaId==='wc').forEach(p=>prox.push({...p,jogada:true}));
    pa = prox; lg = lp;
  }
  console.log(falhou ? '\n❌ FALHOU' : '\n✅ OK: verde só na acumulação; no ano da edição não marca o roster.');
  if (falhou) process.exit(1);
}
