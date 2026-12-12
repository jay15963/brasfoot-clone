/* Fix B: no 1º ano do save (sem jogos), os campeões continentais devem entrar no ESTÁGIO CORRETO do
 * Intercontinental via ZONAS, usando o fallback por overall — e não serem despejados na
 * classificatória. Cadeia: ligas domésticas → copas continentais → intercontinental. */
import type { Liga, Time, Estagio, ZonaClassificacao, Pais } from '../src/types/domain';
import { montarCompeticoes } from '../src/engine/scheduler';

const ANO = 2026;
const mkTime = (id: string, ov: number): Time => ({
  id, nome: id, apelido: id, cidade: '', paisId: id.startsWith('eu') ? 'p_eu' : id.startsWith('sa') ? 'p_sa' : 'p_na',
  estadoId: null, escudo: '', overall: ov, corPrimaria: '#000', corSecundaria: '#fff', estadio: '', capacidade: 0, saldo: 0, jogadores: [],
} as Time);

// Europa (overalls altos), América do Sul (médios), América do Norte (baixos).
const times: Time[] = [
  mkTime('eu_real', 90), mkTime('eu_city', 88), mkTime('eu_psg', 87), mkTime('eu_bayern', 85),
  mkTime('sa_boca', 80), mkTime('sa_river', 78),
  mkTime('na_lafc', 70), mkTime('na_seattle', 68),
];
const paises: Pais[] = [
  { id: 'p_eu', nome: 'Europa', continente: 'Europa' },
  { id: 'p_sa', nome: 'Brasil', continente: 'América do Sul' },
  { id: 'p_na', nome: 'EUA', continente: 'América do Norte' },
];

const est = (id: string, ordem: number, ehFinal = false): Estagio => ({
  id, nome: id, ordem, formato: 'MataMata', vagas: 4, classificamProximo: ehFinal ? 0 : 2,
  idaVolta: false, ehFinal, qtdGrupos: 1, classificamPorGrupo: 0, qtdRodadas: 0,
});
const zona = (id: string, ligaDestinoId: string, estagioDestinoId: string | null, ini: number, fim: number): ZonaClassificacao => ({
  id, nome: id, posicaoInicio: ini, posicaoFim: fim, ligaDestinoId, estagioDestinoId, mantemNaLiga: true, cor: '#0f0',
});
const baseLiga = (over: Partial<Liga>): Liga => ({
  id: '', nome: '', divisao: 1, nivel: 3, tamanho: 'Continental', continentes: [], continente: null, paisId: null, estadoId: null,
  timesIds: [], tipoCompeticao: 'copa', zonasClassificacao: [], estagios: [], premiacoes: [], regrasRanking: [], ...over,
});

// Ligas domésticas (mantêm seus times) — cada uma classifica seus melhores para uma copa continental.
const ligaEuropa = baseLiga({ id: 'l_eu', nome: 'Liga Europa', tipoCompeticao: 'liga', tamanho: 'Nacional',
  timeIds: undefined as never, timesIds: ['eu_real', 'eu_city', 'eu_psg', 'eu_bayern'],
  zonasClassificacao: [zona('z_eu', 'c_champions', null, 1, 4)] });
const ligaSul = baseLiga({ id: 'l_sa', nome: 'Liga Sul', tipoCompeticao: 'liga', tamanho: 'Nacional',
  timesIds: ['sa_boca', 'sa_river'], zonasClassificacao: [zona('z_sa', 'c_liberta', null, 1, 2)] });
const ligaNorte = baseLiga({ id: 'l_na', nome: 'Liga Norte', tipoCompeticao: 'liga', tamanho: 'Nacional',
  timesIds: ['na_lafc', 'na_seattle'], zonasClassificacao: [zona('z_na', 'c_concacaf', null, 1, 2)] });

// Copas continentais (copa; roster vem por ZONA das ligas domésticas). Cada uma manda seu CAMPEÃO
// para um estágio DIFERENTE do intercontinental.
const champions = baseLiga({ id: 'c_champions', nome: 'Champions', continente: 'Europa', estagios: [est('ch_e', 0, true)],
  zonasClassificacao: [zona('zc_ch', 'inter', 'i_final', 1, 1)] });
const liberta = baseLiga({ id: 'c_liberta', nome: 'Libertadores', continente: 'América do Sul', estagios: [est('li_e', 0, true)],
  zonasClassificacao: [zona('zc_li', 'inter', 'i_pre', 1, 1)] });
const concacaf = baseLiga({ id: 'c_concacaf', nome: 'Concacaf', continente: 'América do Norte', estagios: [est('co_e', 0, true)],
  zonasClassificacao: [zona('zc_co', 'inter', 'i_class', 1, 1)] });

// Intercontinental: classificatória → pré-final → final.
const inter = baseLiga({ id: 'inter', nome: 'Intercontinental', tamanho: 'Intercontinental',
  estagios: [est('i_class', 0), est('i_pre', 1), est('i_final', 2, true)] });

const ligas = [ligaEuropa, ligaSul, ligaNorte, champions, liberta, concacaf, inter];
const montadas = montarCompeticoes(ligas, [], [], ANO, times, paises, ANO);

const interOut = montadas.find((l) => l.id === 'inter')!;
const porEstagio = Object.fromEntries((interOut.entradaEstagios ?? []).map((e) => [e.estagioId, e.timesIds]));

console.log('Entrada do Intercontinental por estágio:');
console.log('  classificatória (i_class):', porEstagio['i_class'] ?? []);
console.log('  pré-final       (i_pre)  :', porEstagio['i_pre'] ?? []);
console.log('  final           (i_final):', porEstagio['i_final'] ?? []);

const ok =
  (porEstagio['i_final'] ?? []).includes('eu_real') &&
  (porEstagio['i_pre'] ?? []).includes('sa_boca') &&
  (porEstagio['i_class'] ?? []).includes('na_lafc') &&
  !(porEstagio['i_class'] ?? []).includes('eu_real'); // Real NÃO pode cair na classificatória

console.log('\n=== VEREDITO ===');
console.log(ok
  ? '✅ Campeões continentais entraram nos estágios CORRETOS por overall (Champions→final, Liberta→pré-final, Concacaf→classificatória).'
  : '❌ Classificação por zona ainda incorreta.');
