/* Valida o engine de clubes interessados: reputação baixa → clubes fracos; reputação alta → fortes;
   preferência de nacionalidade; sempre 20; clubes muito acima do alvo são raros. */
import { calcularReputacao, gerarInteressados, overallAlvoDaReputacao } from '../src/engine/interesse';
import type { Time } from '../src/types/domain';

// 400 clubes com overall 40..95; país INDEPENDENTE do overall (metade BR, metade EN — cada bloco
// cobre toda a faixa de overall, senão o país ficaria correlacionado com o nível).
const times: Time[] = Array.from({ length: 400 }, (_, i) => ({
  id: `t${i}`, nome: `T${i}`, apelido: `T${i}`, cidade: '', paisId: i < 200 ? 'BR' : 'EN', estadoId: null,
  escudo: '', overall: 40 + (i % 56), corPrimaria: '#000', corSecundaria: '#fff', estadio: '', capacidade: 0, saldo: 0, jogadores: [],
} as Time));
const ov = (id: string) => times.find((t) => t.id === id)!.overall;
const media = (arr: string[]) => Math.round(arr.reduce((s, id) => s + ov(id), 0) / arr.length);

// Reputação base (início de carreira, sem clube).
const repInicial = calcularReputacao({ timeUsuarioId: null, ligaUsuarioId: null, partidas: [], titulosManager: [] }, [], times);
console.log(`Reputação inicial: ${repInicial} → overall-alvo ${overallAlvoDaReputacao(repInicial).toFixed(1)}`);

const fraca = gerarInteressados({ reputacao: repInicial, nacionalidade: null, atual: [], excluir: [] }, times);
console.log(`\nRep BAIXA (${repInicial}): ${fraca.length} clubes · overall médio ${media(fraca)} · máx ${Math.max(...fraca.map(ov))}`);

// Reputação alta (muitos títulos de nível alto).
const titulos = Array.from({ length: 6 }, (_, i) => ({ temporada: 2028, ligaId: `l${i}`, nivel: 1, nome: 'X', timeId: 'u' }));
const repAlta = calcularReputacao({ timeUsuarioId: 'u', ligaUsuarioId: null, partidas: [], titulosManager: titulos }, [], times);
const forte = gerarInteressados({ reputacao: repAlta, nacionalidade: null, atual: [], excluir: [] }, times);
console.log(`Rep ALTA (${repAlta}): ${forte.length} clubes · overall médio ${media(forte)} · máx ${Math.max(...forte.map(ov))}`);

// Preferência de nacionalidade (BR).
const comNac = gerarInteressados({ reputacao: repInicial, nacionalidade: 'BR', atual: [], excluir: [] }, times);
const pctBR = Math.round((comNac.filter((id) => times.find((t) => t.id === id)!.paisId === 'BR').length / comNac.length) * 100);
console.log(`\nPreferência BR: ${pctBR}% dos interessados são do BR (esperado > 50%)`);

// Rotatividade parcial: a maioria da lista permanece.
const proxMes = gerarInteressados({ reputacao: repInicial, nacionalidade: null, atual: fraca, excluir: [] }, times);
const mantidos = proxMes.filter((id) => fraca.includes(id)).length;
console.log(`\nRotatividade: ${mantidos}/20 mantidos do mês anterior (parcial, esperado ~14-17)`);

const ok = fraca.length === 20 && forte.length === 20 && media(fraca) < media(forte) && pctBR > 50 && mantidos >= 12 && mantidos < 20;
console.log('\n' + (ok ? '✅ OK' : '❌ FALHOU'));
