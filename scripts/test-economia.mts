/* Teste de balanceamento da economia (node): valores, ciclo mensal, base e IA financeira. */
import { gerarJogadores, derivarCamposTime } from '../src/lib/gerarTime';
import { valorJogador, salarioJogador } from '../src/lib/valores';
import {
  processarViradaMes, processarBilheteria, gerirFinancasIA, renovarPatrocinios,
  folhaSalarial, orcamentos,
} from '../src/engine/economia';
import { seedBaseInicial, desenvolverBaseMensal, gerirBaseIA } from '../src/engine/base';
import type { Time, Liga } from '../src/types/domain';

console.log('=== Curva de valores (US$) ===');
for (const hab of [50, 60, 70, 75, 80, 85, 90, 93, 95]) {
  console.log(`OVR ${hab}: valor=${(valorJogador(hab, 25) / 1e6).toFixed(1)}M salario=${(salarioJogador(hab, 25) / 1e3).toFixed(0)}K/mês`);
}

// Monta 20 clubes com overall variado numa liga divisão 1 e 20 na divisão 2
function mkTime(i: number, overall: number): Time {
  const d = derivarCamposTime(overall, { cidade: 'C' + i, nome: 'Time ' + i });
  return {
    id: 'time_' + i, nome: 'Time ' + i, apelido: 'T' + i, cidade: 'C' + i,
    paisId: null, estadoId: null, escudo: '', overall,
    corPrimaria: '#000', corSecundaria: '#fff', estadio: 'E', capacidade: d.capacidade,
    saldo: d.saldo, jogadores: gerarJogadores(overall, 2026),
    instalacoes: { centroTreinamento: 1 + (i % 3), categoriasBase: 1 + (i % 3) },
    base: [], patrocinio: null,
  };
}
const times: Time[] = [];
for (let i = 0; i < 20; i++) times.push(mkTime(i, 68 + Math.round(Math.random() * 18)));
for (let i = 20; i < 40; i++) times.push(mkTime(i, 55 + Math.round(Math.random() * 12)));

const liga1: Liga = {
  id: 'l1', nome: 'Série A', divisao: 1, nivel: 4, tamanho: 'Nacional', continentes: [], continente: null,
  paisId: null, estadoId: null, timesIds: times.slice(0, 20).map((t) => t.id),
  zonasClassificacao: [], estagios: [], premiacoes: [], regrasRanking: [], tipoCompeticao: 'liga',
};
const liga2: Liga = { ...liga1, id: 'l2', nome: 'Série B', divisao: 2, timesIds: times.slice(20).map((t) => t.id) };
const ligas = [liga1, liga2];

renovarPatrocinios(times, ligas, 2026);
times.forEach((t) => seedBaseInicial(t, 2026));

let vendasIA = 0;
for (let mes = 1; mes <= 24; mes++) {
  // ~2 jogos em casa por mês por time
  for (const t of times) {
    const liga = liga1.timesIds.includes(t.id) ? liga1 : liga2;
    processarBilheteria(t, liga);
    processarBilheteria(t, liga);
  }
  processarViradaMes(times, ligas, `2026-${String(((mes - 1) % 12) + 1).padStart(2, '0')}-01`, 2026);
  for (const t of times) {
    desenvolverBaseMensal(t, 2026);
    gerirBaseIA(t, 2026);
  }
  vendasIA += gerirFinancasIA(times, 2026, '2026-06-01').length;
}

const neg = times.filter((t) => t.saldo < 0);
const falidos = times.filter((t) => t.jogadores.length < 14);
const top = [...times].sort((a, b) => b.saldo - a.saldo)[0];
const bottom = [...times].sort((a, b) => a.saldo - b.saldo)[0];
console.log('\n=== Após 24 meses ===');
console.log(`No vermelho: ${neg.length}/40 | Elencos desidratados (<14): ${falidos.length} | Vendas da IA p/ sanear: ${vendasIA}`);
console.log(`Mais rico: ${top.nome} ${(top.saldo / 1e6).toFixed(1)}M (ovr ${top.overall}) | Mais pobre: ${bottom.nome} ${(bottom.saldo / 1e6).toFixed(1)}M (ovr ${bottom.overall})`);
const t0 = times[0];
console.log(`\nExemplo ${t0.nome} (ovr ${t0.overall}, div 1): folha=${(folhaSalarial(t0) / 1e6).toFixed(2)}M/mês, saldo=${(t0.saldo / 1e6).toFixed(1)}M`);
console.log('Fechamento mês anterior:', Object.fromEntries(Object.entries(t0.financasMesAnterior ?? {}).map(([k, v]) => [k, Math.round((v as number) / 1000) + 'K'])));
console.log('Orçamentos:', Object.fromEntries(Object.entries(orcamentos(t0, ligas)).map(([k, v]) => [k, Math.round((v as number) / 1e6 * 10) / 10 + 'M'])));

const basePot = times.flatMap((t) => t.base ?? []);
const promovidosJovens = times.flatMap((t) => t.jogadores).filter((j) => j.id.startsWith('jov'));
console.log(`\n=== Base ===\nJovens na base: ${basePot.length} | Promovidos ao profissional pela IA: ${promovidosJovens.length}`);
const joia = basePot.sort((a, b) => (b.potencial ?? 0) - (a.potencial ?? 0))[0];
if (joia) console.log(`Melhor joia: ${joia.nome} ${joia.posicao} ${joia.idade} anos, ${joia.habilidade}→${joia.potencial}, valor ${(joia.valor / 1e6).toFixed(1)}M`);
