/* Teste da IA viva: listagens no mercado, ambição, investimento, balanço e rotação da elite. */
import { gerarJogadores, derivarCamposTime } from '../src/lib/gerarTime';
import {
  processarViradaMes, processarBilheteria, gerirFinancasIA, renovarPatrocinios,
} from '../src/engine/economia';
import { seedBaseInicial, desenvolverBaseMensal, gerirBaseIA } from '../src/engine/base';
import { forcaElenco } from '../src/engine/economia';
import { gerirMercadoIAMensal, aplicarBalancoTemporada } from '../src/engine/ia';
import type { Time, Liga, Partida } from '../src/types/domain';

function mkTime(i: number, overall: number): Time {
  const d = derivarCamposTime(overall, { cidade: 'C' + i, nome: 'Time ' + i });
  return {
    id: 'time_' + i, nome: 'Time ' + i, apelido: 'T' + i, cidade: 'C' + i,
    paisId: null, estadoId: null, escudo: '', overall,
    corPrimaria: '#000', corSecundaria: '#fff', estadio: 'E', capacidade: d.capacidade,
    saldo: d.saldo, jogadores: gerarJogadores(overall, 2026),
    instalacoes: { centroTreinamento: 1 + (i % 3), categoriasBase: 1 + (i % 3) },
    base: [], patrocinio: null, obras: [],
  };
}
const times: Time[] = [];
for (let i = 0; i < 20; i++) times.push(mkTime(i, 68 + Math.round(Math.random() * 18)));

const liga1: Liga = {
  id: 'l1', nome: 'Série A', divisao: 1, nivel: 4, tamanho: 'Nacional', continentes: [], continente: null,
  paisId: null, estadoId: null, timesIds: times.map((t) => t.id),
  zonasClassificacao: [], estagios: [], premiacoes: [], regrasRanking: [], tipoCompeticao: 'liga',
};
const ligas = [liga1];

renovarPatrocinios(times, ligas, 2026);
times.forEach((t) => seedBaseInicial(t, 2026));

/** Round-robin com resultados enviesados pelo overall (para o balanço ter tabela real). */
function gerarPartidasTemporada(ano: number): Partida[] {
  const out: Partida[] = [];
  for (let a = 0; a < times.length; a++) {
    for (let b = 0; b < times.length; b++) {
      if (a === b) continue;
      const ta = times[a], tb = times[b];
      const diff = (ta.overall - tb.overall) / 10 + 0.3; // mando leve
      const ga = Math.max(0, Math.round(1.3 + diff / 2 + (Math.random() * 2 - 1)));
      const gb = Math.max(0, Math.round(1.1 - diff / 2 + (Math.random() * 2 - 1)));
      out.push({
        id: `p${ano}-${a}-${b}`, ligaId: 'l1', rodada: 1, data: `${ano}-06-01`,
        mandanteId: ta.id, visitanteId: tb.id, golsMandante: ga, golsVisitante: gb, jogada: true,
      });
    }
  }
  return out;
}

let totalAmbicao = 0, totalListadosVendidos = 0, crises = 0, debandadas = 0;
const lideres: string[] = [];

for (let temporada = 2026; temporada <= 2033; temporada++) {
  let listadosMedio = 0;
  for (let mes = 1; mes <= 12; mes++) {
    for (const t of times) { processarBilheteria(t, liga1); processarBilheteria(t, liga1); }
    processarViradaMes(times, ligas, `${temporada}-${String(mes).padStart(2, '0')}-01`, temporada);
    for (const t of times) { desenvolverBaseMensal(t, temporada); gerirBaseIA(t, temporada); }
    gerirFinancasIA(times, temporada, `${temporada}-06-01`);
    const ia = gerirMercadoIAMensal(times, temporada, `${temporada}-${String(mes).padStart(2, '0')}-02`);
    totalAmbicao += ia.noticias.length;
    totalListadosVendidos += ia.logs.length;
    for (const t of times) t.overall = forcaElenco(t); // (no teste usamos overall como proxy da força)
    listadosMedio += times.reduce((acc, t) => acc + t.jogadores.filter((j) => j.aVenda).length, 0) / 12;
  }

  const partidas = gerarPartidasTemporada(temporada);
  const balanco = aplicarBalancoTemporada(times, ligas, partidas, temporada);
  crises += balanco.noticias.filter((n) => n.includes('CRISE')).length;
  debandadas += balanco.noticias.filter((n) => n.includes('DEBANDADA')).length;

  renovarPatrocinios(times, ligas, temporada + 1);
  const lider = [...times].sort((a, b) => b.overall - a.overall)[0];
  lideres.push(`${temporada}: ${lider.nome} (ovr ${lider.overall}, ${(lider.saldo / 1e6).toFixed(0)}M)`);
  console.log(`Temporada ${temporada} — listados no mercado (média/mês): ${listadosMedio.toFixed(0)} | líder de overall: ${lider.nome} (${lider.overall})`);
}

const ordenado = [...times].sort((a, b) => b.overall - a.overall);
console.log('\n=== Após 8 temporadas ===');
console.log(`Transferências IA↔IA (listados+ambição): ${totalListadosVendidos} | Reforços de peso (>=15M): ${totalAmbicao}`);
console.log(`Crises institucionais: ${crises} | Debandadas de craque: ${debandadas}`);
console.log(`Spread de overall: ${ordenado[0].overall} (topo) … ${ordenado[ordenado.length - 1].overall} (fundo)`);
console.log('Líderes por temporada:\n  ' + lideres.join('\n  '));
console.log(`Saldos: max ${(Math.max(...times.map(t => t.saldo)) / 1e6).toFixed(0)}M · min ${(Math.min(...times.map(t => t.saldo)) / 1e6).toFixed(0)}M`);
console.log(`Instalações nível 5: ${times.filter(t => (t.instalacoes?.centroTreinamento ?? 1) === 5 || (t.instalacoes?.categoriasBase ?? 1) === 5).length} clubes`);

// ── Sanidade do BALANÇO: força o clube de MAIOR folha a perder tudo → crise deve disparar.
{
  const alvo = [...times].sort((a, b) => {
    const folha = (t: Time) => t.jogadores.reduce((acc, j) => acc + j.salario, 0);
    return folha(b) - folha(a);
  })[0];
  const saldoAntes = alvo.saldo = 100_000_000;
  const partidas: Partida[] = [];
  times.forEach((t, i) => {
    if (t.id === alvo.id) return;
    partidas.push({ id: 'fx' + i, ligaId: 'l1', rodada: 1, data: '2034-06-01', mandanteId: alvo.id, visitanteId: t.id, golsMandante: 0, golsVisitante: 3, jogada: true });
    partidas.push({ id: 'fy' + i, ligaId: 'l1', rodada: 2, data: '2034-06-02', mandanteId: t.id, visitanteId: alvo.id, golsMandante: 2, golsVisitante: 0, jogada: true });
  });
  const res = aplicarBalancoTemporada(times, ligas, partidas, 2034);
  console.log('\n=== Sanidade do balanço (maior folha em último) ===');
  console.log('Notícias:', res.noticias.length ? res.noticias.map(n => n.slice(0, 110)) : 'NENHUMA (BUG!)');
  console.log(`Saldo do ${alvo.nome}: ${(saldoAntes / 1e6).toFixed(0)}M → ${(alvo.saldo / 1e6).toFixed(0)}M`);
}
