/* Reproduz o bug de temporada travada: um mata-mata (ida/volta) que NÃO cabe na sua janela de
 * calendário faz rodadas serem agendadas para datas lotadas/comprimidas no fim do período. A regra
 * ANTIGA do modo carreira (joga só `data === hoje`) pula essas partidas → temporada nunca fecha. A
 * regra NOVA (drena `data <= hoje`, repetindo transições) joga todas → temporada fecha. */
import type { Liga, Time, Partida, Estagio } from '../src/types/domain';
import { escalonarTemporada, processarTransicaoEstagios } from '../src/engine/scheduler';
import { addDias } from '../src/engine/datas';

const ANO = 2026;

function mkTime(i: number): Time {
  return {
    id: `time_${i}`, nome: `Clube ${i}`, apelido: `C${i}`, cidade: 'X', paisId: null, estadoId: null,
    escudo: '', overall: 60 + (i % 20), corPrimaria: '#000', corSecundaria: '#fff', estadio: '', capacidade: 0,
    saldo: 0, jogadores: [],
  } as Time;
}
const NUM_TIMES = 128; // 7 rodadas de mata-mata → as últimas rodadas se acumulam em 31/Dez
const times: Time[] = Array.from({ length: NUM_TIMES }, (_, i) => mkTime(i));

// Copa nível 2 (janela = SÓ dezembro, 31 dias) com um único estágio MataMata ida/volta fundo o
// bastante para que 2+ rodadas finais sejam comprimidas em 31/Dez → força o transbordo/skip.
const estagio: Estagio = {
  id: 'est_mm', nome: 'Mata-mata', ordem: 0, formato: 'MataMata', vagas: NUM_TIMES,
  classificamProximo: 0, idaVolta: true, ehFinal: true, qtdGrupos: 1, classificamPorGrupo: 0, qtdRodadas: 0,
};
const liga: Liga = {
  id: 'liga_cup', nome: 'Copa Teste', divisao: 1, nivel: 2, tamanho: 'Intercontinental',
  continentes: [], continente: null, paisId: null, estadoId: null,
  timesIds: times.map((t) => t.id), tipoCompeticao: 'copa',
  zonasClassificacao: [], estagios: [estagio], premiacoes: [], regrasRanking: [],
};

function simMatch(p: Partida): Partida {
  // Placar aleatório mas com desempate garantido no agregado seria ideal; deixamos aleatório —
  // o motor resolve empate de confronto nos pênaltis de qualquer forma.
  const gm = Math.floor(Math.random() * 4);
  const gv = Math.floor(Math.random() * 4);
  return { ...p, golsMandante: gm, golsVisitante: gv, jogada: true };
}

function rodarTemporada(modo: 'antigo' | 'drenagem') {
  const { partidas: iniciais } = escalonarTemporada([liga], ANO, ANO);
  let partidas = iniciais;
  let cursor = `${ANO}-01-01`;
  let dias = 0;
  const MAX_DIAS = 800; // ~2 anos de segurança
  while (dias++ < MAX_DIAS) {
    if (partidas.every((p) => p.jogada)) break;
    if (modo === 'drenagem') {
      let passada = 0;
      while (passada++ < 80) {
        let jogou = false;
        partidas = partidas.map((p) => {
          if (p.jogada || p.bye || !p.data || p.data > cursor) return p;
          jogou = true; return simMatch(p);
        });
        if (!jogou) break;
        partidas = processarTransicaoEstagios(partidas, [liga], times, cursor).partidasAtualizadas;
      }
    } else {
      partidas = partidas.map((p) => {
        if (p.jogada || p.bye || p.data !== cursor) return p;
        return simMatch(p);
      });
      partidas = processarTransicaoEstagios(partidas, [liga], times, cursor).partidasAtualizadas;
    }
    cursor = addDias(cursor, 1);
  }
  const restantes = partidas.filter((p) => !p.jogada && !p.bye);
  const foraDoAno = partidas.filter((p) => !p.jogada && !p.bye && p.data && Number(p.data.slice(0, 4)) > ANO).length;
  return {
    fechou: restantes.length === 0,
    restantes: restantes.length,
    foraDoAno,
    dias,
    cursorFinal: cursor,
    datasRestantes: [...new Set(restantes.map((p) => p.data))].sort(),
  };
}

console.log('=== Regra ANTIGA (joga só data === hoje) ===');
const antigo = rodarTemporada('antigo');
console.log(JSON.stringify(antigo, null, 2));

console.log('\n=== Regra NOVA (drena data <= hoje) ===');
const novo = rodarTemporada('drenagem');
console.log(JSON.stringify(novo, null, 2));

console.log('\n=== VEREDITO ===');
console.log(`Antiga fechou a temporada? ${antigo.fechou ? '✅ sim' : `❌ NÃO (restaram ${antigo.restantes} partidas — TRAVOU)`}`);
console.log(`Nova   fechou a temporada? ${novo.fechou ? '✅ sim' : `❌ NÃO (restaram ${novo.restantes})`}`);
if (!antigo.fechou && novo.fechou) console.log('🎯 Correção confirmada: a regra antiga travava; a nova drena e fecha.');
else if (antigo.fechou && novo.fechou) console.log('ℹ️ Ambas fecharam neste cenário (aumente a pressão de calendário para reproduzir o trava).');
