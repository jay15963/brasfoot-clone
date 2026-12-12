import type { Liga, Partida, Time } from '../types/domain';
import { estadoMataMata, nomeFaseMataMata, criarBonusParedao } from './matamata';
import { forcaElenco } from './economia';
import { calcularDataProximaRodada } from './scheduler';
import { fromISO } from './datas';

export type FasePrevista = {
  ligaId: string;
  ligaNome: string;
  faseNome: string;
  data: string; // ISO — a MESMA data que o scheduler escolherá ao gerar a fase
  nivel: number;
};

/**
 * Prevê as fases mata-mata FUTURAS (ainda não geradas) que o time `timeId` disputaria
 * se continuar avançando — para exibir placeholders no calendário (ex.: "Oitavas de final").
 *
 * As datas são EXATAS: usam o MESMO algoritmo do scheduler real (`calcularDataProximaRodada`
 * replica `processarTransicaoEstagios` — mesmo gap entre rodadas, mesma ocupação de agenda,
 * mesmos meses permitidos e transbordo de dezembro), então a previsão bate com a data real
 * quando a fase é sorteada. Se o time já foi eliminado, não gera previsões da competição.
 */
export function preverFasesFuturas(
  ligas: Liga[],
  partidas: Partida[],
  times: Time[],
  timeId: string,
  dataAtual: string,
): FasePrevista[] {
  const out: FasePrevista[] = [];
  const overallOf = (id: string) => {
    const t = times.find((x) => x.id === id);
    return t ? forcaElenco(t) : 60;
  };
  const anoTemporada = fromISO(dataAtual).getFullYear();

  // Reservas de datas das previsões já feitas (encadeia fases sem colidir entre si).
  const ocupacaoPrev = new Map<string, Set<string>>();
  const reservar = (tids: string[], d: string) => {
    for (const tid of tids) {
      if (!ocupacaoPrev.has(tid)) ocupacaoPrev.set(tid, new Set());
      ocupacaoPrev.get(tid)!.add(d);
    }
  };
  /** Times prováveis de uma rodada futura: o usuário + um subconjunto dos vivos. */
  const timesProvaveis = (vivos: string[], n: number): string[] => {
    const semUsuario = vivos.filter((t) => t !== timeId);
    return [timeId, ...semUsuario].slice(0, Math.max(2, n));
  };

  for (const liga of ligas) {
    if (!liga.timesIds.includes(timeId)) continue;
    const estagios = [...(liga.estagios ?? [])].sort((a, b) => a.ordem - b.ordem);
    if (estagios.length === 0) continue;
    const partidasLiga = partidas.filter((p) => p.ligaId === liga.id);
    const minhas = partidasLiga.filter((p) => !p.bye && (p.mandanteId === timeId || p.visitanteId === timeId));

    // Estágio ATUAL do time = o de maior ordem em que ele TEM jogo.
    let estIdx = -1;
    estagios.forEach((e, i) => { if (minhas.some((p) => p.estagioId === e.id)) estIdx = i; });

    // Sem jogos ainda? O time pode ENTRAR DIRETO num estágio posterior (ex.: cabeça de chave que já
    // se classifica direto para a FASE FINAL da Copa do Brasil). Descobre o estágio de entrada via
    // `entradaEstagios` e prevê a partir dele — senão a competição inteira ficaria sem previsão.
    let entrouSemJogos = false;
    if (estIdx === -1) {
      const entradaIdxs = (liga.entradaEstagios ?? [])
        .filter((e) => e.timesIds.includes(timeId))
        .map((e) => estagios.findIndex((s) => s.id === e.estagioId))
        .filter((idx) => idx >= 0);
      if (entradaIdxs.length === 0) continue; // não entra em estágio algum → sem previsão
      estIdx = Math.min(...entradaIdxs);
      entrouSemJogos = true;
    }

    // Data base: com jogos → última partida do time; entrada direta → FIM do estágio anterior
    // (a classificatória), para a fase de entrada ser prevista DEPOIS dela; senão, hoje.
    let dataBase: string;
    if (!entrouSemJogos) {
      dataBase = minhas.map((p) => p.data).filter((d): d is string => !!d).sort().pop() || dataAtual;
    } else {
      const anteriores = partidasLiga
        .filter((p) => p.data && estagios.slice(0, estIdx).some((s) => s.id === p.estagioId))
        .map((p) => p.data!)
        .sort();
      dataBase = anteriores.length ? anteriores[anteriores.length - 1] : dataAtual;
    }
    // NUNCA ancorar previsões no passado: a última partida pode ter sido semanas atrás — sem
    // este clamp as datas previstas nasciam vencidas/antes dos jogos reais e "acumulavam".
    if (dataBase < dataAtual) dataBase = dataAtual;

    // ── Estágio ATUAL em andamento (só quando o time JÁ tem jogos): rodadas restantes do mata-mata. ──
    if (!entrouSemJogos) {
      const estAtual = estagios[estIdx];
      if (estAtual.formato === 'MataMata') {
        const stageMatches = partidasLiga.filter((p) => p.estagioId === estAtual.id);
        const { alive, losers, maxRodada } = estadoMataMata(stageMatches, overallOf, criarBonusParedao(times));
        if (losers.has(timeId)) continue; // eliminado → sem previsões desta competição

        // ⚠️ Só prever rodadas AINDA NÃO GERADAS: quando a transição já sorteou a próxima
        // rodada (jogos reais no MESMO estágio), o `alive` não diminui (confrontos pendentes
        // não eliminam ninguém) e o código antigo previa a MESMA fase que já existia como
        // jogo real — duplicando no header. O ponto de partida correto é "quem avança da
        // última rodada JÁ GERADA".
        const rodadasUltimoRound = estAtual.idaVolta ? [maxRodada - 1, maxRodada] : [maxRodada];
        const timesUltimoRound = new Set<string>();
        stageMatches.forEach((p) => {
          if (!rodadasUltimoRound.includes(p.rodada)) return;
          timesUltimoRound.add(p.mandanteId);
          if (!p.bye) timesUltimoRound.add(p.visitanteId);
        });
        const alvo = estAtual.ehFinal ? 1 : Math.max(1, estAtual.classificamProximo || 1);
        let entrants = Math.min(Math.floor(timesUltimoRound.size / 2), Math.floor(alive.length / 2));

        // Encadeia a partir da última data do ESTÁGIO INTEIRO (rodadas geradas incluídas),
        // nunca só dos jogos do usuário — senão a previsão nascia antes dos jogos reais.
        const datasEstagio = stageMatches.map((p) => p.data).filter((d): d is string => !!d).sort();
        if (datasEstagio.length) dataBase = datasEstagio[datasEstagio.length - 1];
        if (dataBase < dataAtual) dataBase = dataAtual; // nunca ancorar no passado

        let vivos = alive;
        while (entrants >= 2 && entrants > alvo) {
          const provaveis = timesProvaveis(vivos, entrants);
          dataBase = calcularDataProximaRodada(liga, partidas, provaveis, dataBase, anoTemporada, ocupacaoPrev);
          reservar(provaveis, dataBase);
          out.push({ ligaId: liga.id, ligaNome: `${estAtual.nome} · ${liga.nome}`, faseNome: nomeFaseMataMata(entrants), data: dataBase, nivel: liga.nivel });
          vivos = provaveis;
          entrants = Math.floor(entrants / 2);
        }
      }
    }

    // ── Estágios FUTUROS (ainda não gerados). Inclui o PRÓPRIO estágio de entrada quando o time entra
    //    direto (entrouSemJogos) — antes esses estágios não geravam previsão nenhuma. ──
    const inicioFuturo = entrouSemJogos ? estIdx : estIdx + 1;
    for (let i = inicioFuturo; i < estagios.length; i++) {
      const est = estagios[i];
      // Estágio que JÁ tem partidas reais geradas não precisa de previsão — os jogos reais
      // (do time, se ele estiver neles) já aparecem no header/agenda.
      if (partidasLiga.some((p) => p.estagioId === est.id)) continue;
      if (est.formato === 'MataMata') {
        const alvo = est.ehFinal ? 1 : Math.max(1, est.classificamProximo || 1);
        let entrants = est.vagas || 2;
        while (entrants >= 2 && entrants > alvo) {
          const provaveis = timesProvaveis([], Math.min(entrants, 8));
          dataBase = calcularDataProximaRodada(liga, partidas, provaveis, dataBase, anoTemporada, ocupacaoPrev);
          reservar(provaveis, dataBase);
          out.push({ ligaId: liga.id, ligaNome: `${est.nome} · ${liga.nome}`, faseNome: nomeFaseMataMata(entrants), data: dataBase, nivel: liga.nivel });
          entrants = Math.floor(entrants / 2);
        }
      } else {
        dataBase = calcularDataProximaRodada(liga, partidas, [timeId], dataBase, anoTemporada, ocupacaoPrev);
        reservar([timeId], dataBase);
        out.push({ ligaId: liga.id, ligaNome: liga.nome, faseNome: est.nome, data: dataBase, nivel: liga.nivel });
      }
    }
  }

  // Cintos de segurança: nada no passado e nunca DUAS previsões da mesma fase (dedupe).
  const vistos = new Set<string>();
  return out.filter((pv) => {
    if (pv.data < dataAtual) return false;
    const k = `${pv.ligaId}|${pv.faseNome}`;
    if (vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
}
