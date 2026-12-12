/* Verifica a lógica da visão FOCADA: o slot vizinho (idx ^ 1) do confronto do usuário prevê
 * corretamente de onde sai o adversário da próxima rodada (chaveamento fixo). */
import type { Time, Partida } from '../src/types/domain';
import { gerarConfrontosMataMata, processarTransicaoEstagios } from '../src/engine/scheduler';
import { slotsPorRodada } from '../src/engine/matamata';

const times: Time[] = Array.from({ length: 8 }, (_, i) => ({
  id: `s${i}`, nome: `Seed ${i}`, apelido: `S${i}`, cidade: '', paisId: null, estadoId: null, escudo: '',
  overall: 100 - i, corPrimaria: '#000', corSecundaria: '#fff', estadio: '', capacidade: 0, saldo: 0, jogadores: [],
} as Time));
const overallOf = (id: string) => times.find((t) => t.id === id)?.overall ?? 0;

const liga: any = {
  id: 'L', nome: 'Copa', divisao: 1, nivel: 2, tamanho: 'Continental', continentes: [], continente: null,
  paisId: null, estadoId: null, timesIds: times.map((t) => t.id), tipoCompeticao: 'copa',
  zonasClassificacao: [], premiacoes: [], regrasRanking: [],
  estagios: [{ id: 'mm', nome: 'MM', ordem: 0, formato: 'MataMata', vagas: 8, classificamProximo: 0, idaVolta: false, ehFinal: true, qtdGrupos: 1, classificamPorGrupo: 0, qtdRodadas: 0 }],
};

let partidas: Partida[] = gerarConfrontosMataMata('L', 'mm', times.map((t) => t.id), 1, false, false);

const USER = 's3';
// Slots da rodada 1 e vizinho do usuário → adversário previsto.
const r1 = slotsPorRodada(partidas, false)[0];
const idxUser = r1.slots.findIndex((s) => s.teams.includes(USER));
const sibling = r1.slots[idxUser ^ 1];
const previstoDaSibling = sibling.teams; // um destes será o próximo adversário

// Simula rodada 1 (seed melhor vence) e gera a rodada 2.
partidas = partidas.map((p) => (p.jogada || p.bye ? p : { ...p, golsMandante: overallOf(p.mandanteId) > overallOf(p.visitanteId) ? 2 : 0, golsVisitante: overallOf(p.mandanteId) > overallOf(p.visitanteId) ? 0 : 2, jogada: true }));
partidas = processarTransicaoEstagios(partidas, [liga], times, '2026-06-10').partidasAtualizadas;

// Adversário REAL do usuário na rodada 2.
const r2 = slotsPorRodada(partidas, false).find((r) => r.round === 2)!;
const slotUserR2 = r2.slots.find((s) => s.teams.includes(USER))!;
const advReal = slotUserR2.teams.find((t) => t !== USER)!;

console.log(`Usuário: ${USER}`);
console.log(`Confronto vizinho na R1 (fonte do próximo adversário): ${sibling.teams.join(' × ')}`);
console.log(`Adversário REAL na R2: ${advReal}`);
const ok = previstoDaSibling.includes(advReal);
console.log(ok
  ? `✅ O adversário real (${advReal}) saiu do confronto vizinho previsto — visão focada correta.`
  : `❌ Adversário real ${advReal} não estava no confronto vizinho ${previstoDaSibling.join('/')}.`);
