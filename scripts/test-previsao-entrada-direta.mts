/* Valida que um time que ENTRA DIRETO num estágio posterior (ex.: cabeça de chave na fase final da
   Copa do Brasil, sem jogos na classificatória) AINDA recebe previsões da fase final. */
import { preverFasesFuturas } from '../src/engine/previsao';
import type { Liga, Partida, Time, Estagio } from '../src/types/domain';

const t = (id: string, ov = 70): Time => ({ id, nome: id, apelido: id, cidade: '', paisId: null, estadoId: null, escudo: '', overall: ov, corPrimaria: '#000', corSecundaria: '#fff', estadio: '', capacidade: 0, saldo: 0, jogadores: [] } as Time);
const est = (o: Partial<Estagio> & { id: string; ordem: number; formato: Estagio['formato'] }): Estagio => ({
  nome: o.id, vagas: 4, classificamProximo: 1, idaVolta: false, ehFinal: false, qtdGrupos: 1, classificamPorGrupo: 0, qtdRodadas: 0, ...o,
});
// FLA entra direto na fase final; os demais jogam a classificatória.
const times = ['FLA', 'C1', 'C2', 'C3', 'C4'].map((id) => t(id));

const liga: Liga = {
  id: 'copadobrasil', nome: 'Copa do Brasil', divisao: 1, nivel: 4, tamanho: 'Nacional',
  continentes: [], continente: null, paisId: 'BR', estadoId: null,
  timesIds: times.map((x) => x.id), tipoCompeticao: 'copa', zonasClassificacao: [], premiacoes: [], regrasRanking: [],
  estagios: [
    est({ id: 'classif', ordem: 0, formato: 'Liga', classificamProximo: 2 }),
    est({ id: 'final', ordem: 1, formato: 'MataMata', vagas: 4, ehFinal: true, classificamProximo: 1 }),
  ],
  // FLA é cabeça de chave: entra DIRETO na fase final (sem jogar a classificatória).
  entradaEstagios: [{ estagioId: 'final', timesIds: ['FLA'] }],
};

// Só a classificatória foi gerada; FLA NÃO tem jogos ainda.
const partidas: Partida[] = [
  { id: 'c1', ligaId: 'copadobrasil', estagioId: 'classif', rodada: 1, mandanteId: 'C1', visitanteId: 'C2', data: '2028-03-01', jogada: false, bye: false, golsMandante: null, golsVisitante: null } as Partida,
  { id: 'c2', ligaId: 'copadobrasil', estagioId: 'classif', rodada: 2, mandanteId: 'C3', visitanteId: 'C4', data: '2028-03-08', jogada: false, bye: false, golsMandante: null, golsVisitante: null } as Partida,
];

const prev = preverFasesFuturas([liga], partidas, times, 'FLA', '2028-02-20');
console.log('Previsões para FLA (entrada direta na fase final):');
prev.forEach((p) => console.log(`  ${p.data} · ${p.faseNome} · ${p.ligaNome}`));
const temFinal = prev.length > 0 && prev.every((p) => new Date(p.data + 'T12:00:00') >= new Date('2028-03-08T12:00:00'));
console.log('\n' + (prev.length >= 2 && temFinal ? '✅ OK — FLA recebe previsões da fase final (após a classificatória)' : '❌ FALHOU — sem previsões p/ entrada direta'));
