/* Valida que as PREVISÕES de fases futuras não caem no mesmo dia de um jogo real do time. */
import { preverFasesFuturas } from '../src/engine/previsao';
import type { Liga, Partida, Time, Estagio } from '../src/types/domain';

const t = (id: string, ov = 70): Time => ({ id, nome: id, apelido: id, cidade: '', paisId: null, estadoId: null, escudo: '', overall: ov, corPrimaria: '#000', corSecundaria: '#fff', estadio: '', capacidade: 0, saldo: 0, jogadores: [] } as Time);
const est = (o: Partial<Estagio> & { id: string; ordem: number; formato: Estagio['formato'] }): Estagio => ({
  nome: o.id, vagas: 4, classificamProximo: 1, idaVolta: false, ehFinal: false, qtdGrupos: 1, classificamPorGrupo: 0, qtdRodadas: 0, ...o,
});
const times = Array.from({ length: 8 }, (_, i) => t(`T${i + 1}`));
const MEU = 'T1';

const liga: Liga = {
  id: 'copa', nome: 'Copa Teste', divisao: 1, nivel: 5, tamanho: 'Estadual',
  continentes: [], continente: null, paisId: null, estadoId: null,
  timesIds: times.map((x) => x.id), tipoCompeticao: 'copa', zonasClassificacao: [], premiacoes: [], regrasRanking: [],
  estagios: [est({ id: 'grupos', ordem: 0, formato: 'Grupos', classificamProximo: 4 }), est({ id: 'mm', ordem: 1, formato: 'MataMata', vagas: 4, ehFinal: true })],
};

// Jogos do MEU no grupo, terminando em 2028-03-01.
const partidas: Partida[] = [
  { id: 'g1', ligaId: 'copa', estagioId: 'grupos', rodada: 1, mandanteId: 'T1', visitanteId: 'T2', data: '2028-02-20', jogada: false, bye: false, golsMandante: null, golsVisitante: null } as Partida,
  { id: 'g2', ligaId: 'copa', estagioId: 'grupos', rodada: 2, mandanteId: 'T3', visitanteId: 'T1', data: '2028-03-01', jogada: false, bye: false, golsMandante: null, golsVisitante: null } as Partida,
  // Jogos REAIS de OUTRA competição exatamente nos dias em que as previsões cairiam (03-13 e 03-25).
  { id: 'r1', ligaId: 'outra', estagioId: null, rodada: 1, mandanteId: 'T1', visitanteId: 'T5', data: '2028-03-13', jogada: false, bye: false, golsMandante: null, golsVisitante: null } as Partida,
  { id: 'r2', ligaId: 'outra', estagioId: null, rodada: 2, mandanteId: 'T6', visitanteId: 'T1', data: '2028-03-25', jogada: false, bye: false, golsMandante: null, golsVisitante: null } as Partida,
];

const prev = preverFasesFuturas([liga], partidas, times, MEU, '2028-02-15');
const ocupadas = new Set(partidas.filter((p) => p.mandanteId === MEU || p.visitanteId === MEU).map((p) => p.data));
console.log('Datas ocupadas por jogos reais do meu time:', [...ocupadas].sort());
console.log('Previsões geradas:');
let colisao = false;
for (const p of prev) {
  const bate = ocupadas.has(p.data);
  if (bate) colisao = true;
  console.log(`  ${p.data} · ${p.faseNome} · ${p.ligaNome} ${bate ? '❌ COLIDE' : '✅'}`);
}
// também não pode haver 2 previsões no mesmo dia
const datasPrev = prev.map((p) => p.data);
const dupPrev = datasPrev.length !== new Set(datasPrev).size;
console.log('\n' + (!colisao && !dupPrev ? '✅ OK — nenhuma previsão colide com jogo real nem entre si' : '❌ FALHOU'));
