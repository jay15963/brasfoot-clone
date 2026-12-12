import { useMemo, useState } from 'react';
import type { Liga, Partida, Time } from '../types/domain';
import { calcularTabela } from '../engine/simular';
import { standingsPorGrupo, classificadosDeGrupos } from '../engine/grupos';
import { tiesDoEstagio, decidirTie, nomeFaseMataMata, splitPairKey, disputaPenaltis, criarBonusParedao, slotsPorRodada, type SlotChave } from '../engine/matamata';
import { forcaElenco } from '../engine/economia';
import { Escudo } from './Escudo';
import { TimeLink } from './TimeDetalhesModal';
import { FormGuide } from './viz';

type Props = {
  liga: Liga;
  partidas: Partida[];
  times: Time[];
  timeUsuarioId: string | null;
};

/** Renderiza uma competição por estágios: liga (tabela), grupos (várias tabelas) e mata-mata (chave). */
export function CompeticaoEstagios({ liga, partidas, times, timeUsuarioId }: Props) {
  const estagios = useMemo(() => [...(liga.estagios ?? [])].sort((a, b) => a.ordem - b.ordem), [liga.estagios]);
  const partidasLiga = useMemo(() => partidas.filter((p) => p.ligaId === liga.id), [partidas, liga.id]);
  const timesPorId = useMemo(() => new Map(times.map((t) => [t.id, t])), [times]);
  const overallOf = (id: string) => {
    const t = timesPorId.get(id);
    return t ? forcaElenco(t) : 60;
  };
  const bonusOf = useMemo(() => criarBonusParedao(times), [times]);

  if (estagios.length === 0) {
    return (
      <>
        <style>{CE_STYLE}</style>
        <div className="ce-liga-wrap">
          <div className="ce-liga-table">
            <TabelaSimples liga={liga} partidas={partidasLiga} times={times} timeUsuarioId={timeUsuarioId} comZonas />
          </div>
          <RodadasPanel matches={partidasLiga} times={times} timeUsuarioId={timeUsuarioId} />
        </div>
      </>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <style>{CE_STYLE}</style>
      {estagios.map((est, idx) => {
        const stageMatches = partidasLiga.filter((p) => p.estagioId === est.id);
        const ehUltimo = idx === estagios.length - 1;
        if (stageMatches.length === 0) {
          return (
            <div key={est.id}>
              <div className="section-title">{est.nome}</div>
              <p className="muted">Estágio ainda não iniciado.</p>
            </div>
          );
        }
        return (
          <div key={est.id}>
            <div className="flex between wrap" style={{ alignItems: 'center', marginBottom: '0.5rem' }}>
              <div className="section-title" style={{ margin: 0 }}>{est.nome}</div>
              <span className="tag">{est.formato}{est.idaVolta ? ' · ida/volta' : ''}</span>
            </div>
            {est.formato === 'MataMata' ? (
              <ChaveMataMata stageMatches={stageMatches} timesPorId={timesPorId} overallOf={overallOf} bonusOf={bonusOf} timeUsuarioId={timeUsuarioId} />
            ) : est.formato === 'Grupos' ? (
              <Grupos
                stageMatches={stageMatches}
                times={times}
                timeUsuarioId={timeUsuarioId}
                classificamPorGrupo={est.classificamPorGrupo}
                classificamProximo={est.classificamProximo}
              />
            ) : (
              <div className="ce-liga-wrap">
                <div className="ce-liga-table">
                  <TabelaEstagioLiga
                    stageMatches={stageMatches}
                    times={times}
                    timeUsuarioId={timeUsuarioId}
                    // Zonas de classificação só na tabela quando o campeonato é de ESTÁGIO ÚNICO; com
                    // mais de um estágio elas vão para a Classificação Geral.
                    zonas={estagios.length === 1 ? liga.zonasClassificacao ?? [] : []}
                    // Estágio Liga não-final: destaca em verde os top N que avançam ao próximo estágio.
                    classificam={!ehUltimo ? (est.classificamProximo || 0) : 0}
                  />
                </div>
                <RodadasPanel matches={stageMatches} times={times} timeUsuarioId={timeUsuarioId} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ─────────────── Liga / pontos corridos ───────────────

function LinhaTabelaTable({
  standings,
  times,
  timeUsuarioId,
  zonas,
  partidas,
  classificam = 0,
}: {
  standings: ReturnType<typeof calcularTabela>;
  times: Time[];
  timeUsuarioId: string | null;
  zonas: Liga['zonasClassificacao'];
  partidas: Partida[];
  classificam?: number;
}) {
  // Top `classificam` avançam ao próximo estágio (verde); senão, cor da zona de classificação.
  const corBorda = (pos: number) =>
    classificam > 0 && pos <= classificam
      ? 'var(--primary)'
      : zonas.find((z) => pos >= z.posicaoInicio && pos <= z.posicaoFim)?.cor ?? 'transparent';
  return (
    <div className="tabela-liga-wrap" style={{ overflowX: 'auto' }}>
      <table className="tabela-liga">
        <thead>
          <tr>
            <th className="col-pos" style={{ width: 38 }}>#</th>
            <th className="col-clube">Clube</th>
            <th className="col-num" style={{ textAlign: 'center' }}>Pts</th>
            <th className="col-num" style={{ textAlign: 'center' }}>J</th>
            <th className="col-num" style={{ textAlign: 'center' }}>V</th>
            <th className="col-num" style={{ textAlign: 'center' }}>E</th>
            <th className="col-num" style={{ textAlign: 'center' }}>D</th>
            <th className="col-num" style={{ textAlign: 'center' }}>GP</th>
            <th className="col-num" style={{ textAlign: 'center' }}>GC</th>
            <th className="col-num" style={{ textAlign: 'center' }}>SG</th>
            <th className="col-forma">Forma</th>
          </tr>
        </thead>
        <tbody>
          {standings.map((linha, i) => {
            const t = times.find((x) => x.id === linha.timeId);
            if (!t) return null;
            const meu = timeUsuarioId === linha.timeId;
            const pos = i + 1;
            return (
              <tr key={linha.timeId} style={meu ? { background: 'rgba(37,99,235,0.12)' } : {}}>
                <td className="col-pos" style={{ borderLeft: `4px solid ${corBorda(pos)}`, paddingLeft: 10, fontWeight: 700 }}>{pos}</td>
                <td className="col-clube">
                  <div className="flex" style={{ gap: '0.45rem', alignItems: 'center', minWidth: 0 }}>
                    <TimeLink timeId={t.id}>
                      <Escudo src={t.escudo} nome={t.nome} cor1={t.corPrimaria} cor2={t.corSecundaria} />
                      <span className="clube-nome" style={{ fontWeight: meu ? 800 : 600 }}>{t.nome}</span>
                    </TimeLink>
                  </div>
                </td>
                <td className="col-num" style={{ textAlign: 'center' }}><strong style={{ color: 'var(--accent)' }}>{linha.pontos}</strong></td>
                <td className="col-num" style={{ textAlign: 'center' }}>{linha.jogos}</td>
                <td className="col-num" style={{ textAlign: 'center' }}>{linha.vitorias}</td>
                <td className="col-num" style={{ textAlign: 'center' }}>{linha.empates}</td>
                <td className="col-num" style={{ textAlign: 'center' }}>{linha.derrotas}</td>
                <td className="col-num" style={{ textAlign: 'center' }}>{linha.golsPro}</td>
                <td className="col-num" style={{ textAlign: 'center' }}>{linha.golsContra}</td>
                <td className="col-num" style={{ textAlign: 'center', fontWeight: 600 }}>{linha.saldo > 0 ? '+' : ''}{linha.saldo}</td>
                <td className="col-forma"><FormGuide partidas={partidas} timeId={linha.timeId} n={5} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function TabelaSimples({
  liga,
  partidas,
  times,
  timeUsuarioId,
  comZonas,
}: {
  liga: Liga;
  partidas: Partida[];
  times: Time[];
  timeUsuarioId: string | null;
  comZonas?: boolean;
}) {
  const standings = calcularTabela(liga.timesIds, partidas);
  return (
    <LinhaTabelaTable
      standings={standings}
      times={times}
      timeUsuarioId={timeUsuarioId}
      zonas={comZonas ? liga.zonasClassificacao ?? [] : []}
      partidas={partidas}
    />
  );
}

function TabelaEstagioLiga({
  stageMatches,
  times,
  timeUsuarioId,
  zonas,
  classificam = 0,
}: {
  stageMatches: Partida[];
  times: Time[];
  timeUsuarioId: string | null;
  zonas: Liga['zonasClassificacao'];
  classificam?: number;
}) {
  const teamsInStage = Array.from(new Set(stageMatches.flatMap((p) => [p.mandanteId, p.visitanteId])));
  const standings = calcularTabela(teamsInStage, stageMatches);
  return (
    <LinhaTabelaTable standings={standings} times={times} timeUsuarioId={timeUsuarioId} zonas={zonas} partidas={stageMatches} classificam={classificam} />
  );
}

// ─────────────── Grupos ───────────────

function Grupos({
  stageMatches,
  times,
  timeUsuarioId,
  classificamPorGrupo,
  classificamProximo,
}: {
  stageMatches: Partida[];
  times: Time[];
  timeUsuarioId: string | null;
  classificamPorGrupo: number;
  classificamProximo: number;
}) {
  // Calcula o standings de cada grupo UMA vez (reusado no display e no destaque, p/ evitar
  // divergência de ordenação quando há empates — ex.: estágio ainda sem jogos).
  const gruposComStandings = useMemo(() => standingsPorGrupo(stageMatches), [stageMatches]);

  // Times que avançam — usa o MESMO helper da engine (campeões de grupo + melhores 2ºs colocados
  // no regime geral; top N por grupo no regime par). Garante destaque idêntico ao mata-mata gerado.
  const classificados = useMemo(
    () => new Set(classificadosDeGrupos(stageMatches, classificamPorGrupo, classificamProximo)),
    [stageMatches, classificamPorGrupo, classificamProximo],
  );
  const [abertos, setAbertos] = useState<Record<number, boolean>>({});
  // 4 grupos por fileira (ou menos, se houver menos grupos) — melhor alinhamento visual.
  const cols = Math.min(4, Math.max(1, gruposComStandings.length));

  return (
    <div className="ce-grupos-grid" style={{ ['--ce-cols' as string]: cols }}>
      {gruposComStandings.map(({ grupoTimes, standings }, gi) => {
        const aberto = abertos[gi] ?? false;
        const temMeu = grupoTimes.includes(timeUsuarioId ?? '');
        const grupoMatches = stageMatches
          .filter((p) => grupoTimes.includes(p.mandanteId) && grupoTimes.includes(p.visitanteId));
        const rodadas = Array.from(new Set(grupoMatches.map((p) => p.rodada))).sort((a, b) => a - b);
        return (
          <div key={gi} className={`panel${temMeu ? ' ce-grupo-meu' : ''}`}>
            <div className="flex between" style={{ alignItems: 'center', marginBottom: '0.5rem', gap: '0.4rem' }}>
              <div className="section-title" style={{ margin: 0 }}>
                Grupo {String.fromCharCode(65 + gi)}
                {temMeu && <span className="ce-grupo-flag">seu grupo</span>}
              </div>
            </div>
            <div style={{ overflowX: 'auto' }}>
            <table className="tabela-compacta">
              <thead>
                <tr>
                  <th style={{ width: 26 }}>#</th>
                  <th>Clube</th>
                  <th style={{ textAlign: 'center' }}>Pts</th>
                  <th style={{ textAlign: 'center' }}>J</th>
                  <th style={{ textAlign: 'center' }}>SG</th>
                </tr>
              </thead>
              <tbody>
                {standings.map((l, i) => {
                  const t = times.find((x) => x.id === l.timeId);
                  if (!t) return null;
                  const meu = timeUsuarioId === l.timeId;
                  const classifica = classificados.has(l.timeId);
                  return (
                    <tr key={l.timeId} style={meu ? { background: 'rgba(37,99,235,0.12)' } : {}}>
                      <td style={{ fontWeight: 700, borderLeft: `4px solid ${classifica ? 'var(--primary)' : 'transparent'}`, paddingLeft: 8 }}>{i + 1}</td>
                      <td>
                        <TimeLink timeId={t.id} style={{ gap: '0.4rem' }}>
                          <Escudo src={t.escudo} nome={t.nome} cor1={t.corPrimaria} cor2={t.corSecundaria} />
                          <span style={{ fontWeight: meu ? 800 : 600, fontSize: '0.82rem' }}>{t.apelido || t.nome}</span>
                        </TimeLink>
                      </td>
                      <td style={{ textAlign: 'center' }}><strong style={{ color: 'var(--accent)' }}>{l.pontos}</strong></td>
                      <td style={{ textAlign: 'center' }}>{l.jogos}</td>
                      <td style={{ textAlign: 'center' }}>{l.saldo > 0 ? '+' : ''}{l.saldo}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
            <button className="ce-expand" onClick={() => setAbertos({ ...abertos, [gi]: !aberto })}>
              {aberto ? '▲ ocultar partidas' : '▼ ver partidas e rodadas'}
            </button>
            {aberto && (
              // Grupo pequeno (≤4 times e ≤6 rodadas): lista completa. Caso contrário, pagina por
              // rodada (chips + scroll), igual ao formato de liga, para não gerar uma lista gigante.
              grupoTimes.length > 4 || rodadas.length > 6 ? (
                <div className="ce-grupo-paginado">
                  <RodadasPanel matches={grupoMatches} times={times} timeUsuarioId={timeUsuarioId} bare />
                </div>
              ) : (
                <div className="ce-grupo-jogos">
                  {rodadas.length === 0 && <div className="muted" style={{ fontSize: '0.75rem' }}>Sem partidas ainda.</div>}
                  {rodadas.map((r) => (
                    <div key={r} className="ce-rod-bloco">
                      <div className="ce-rod-lbl">Rodada {r}</div>
                      {grupoMatches.filter((p) => p.rodada === r).map((p) => (
                        <MatchLine key={p.id} p={p} times={times} timeUsuarioId={timeUsuarioId} />
                      ))}
                    </div>
                  ))}
                </div>
              )
            )}
          </div>
        );
      })}
    </div>
  );
}

// ─────────────── Partidas por rodada (liga e grupos) ───────────────

/** Uma linha de partida com escudos e placar (final, ou "×" se ainda não jogada). */
function MatchLine({ p, times, timeUsuarioId }: { p: Partida; times: Time[]; timeUsuarioId: string | null }) {
  const tm = times.find((t) => t.id === p.mandanteId);
  const tv = times.find((t) => t.id === p.visitanteId);
  const meu = p.mandanteId === timeUsuarioId || p.visitanteId === timeUsuarioId;
  const jogada = p.jogada && p.golsMandante != null && p.golsVisitante != null;
  return (
    <div className={`ce-match${meu ? ' meu' : ''}`}>
      <div className="ce-match-team">
        {tm && <Escudo src={tm.escudo} nome={tm.nome} cor1={tm.corPrimaria} cor2={tm.corSecundaria} />}
        <span style={{ fontWeight: p.mandanteId === timeUsuarioId ? 800 : 500 }}>{tm?.apelido || tm?.nome || '—'}</span>
      </div>
      <div className={`ce-match-score${jogada ? ' done' : ''}`}>
        {p.bye ? 'bye' : jogada ? `${p.golsMandante} × ${p.golsVisitante}` : '×'}
      </div>
      <div className="ce-match-team right">
        <span style={{ fontWeight: p.visitanteId === timeUsuarioId ? 800 : 500 }}>{tv?.apelido || tv?.nome || '—'}</span>
        {tv && <Escudo src={tv.escudo} nome={tv.nome} cor1={tv.corPrimaria} cor2={tv.corSecundaria} />}
      </div>
    </div>
  );
}

/**
 * Painel de rodadas de uma competição em formato de liga (ou grupo grande): chips paginados de
 * rodada + jogos da rodada com scroll. `bare` remove o cartão externo (para embutir num grupo).
 */
function RodadasPanel({ matches, times, timeUsuarioId, bare }: { matches: Partida[]; times: Time[]; timeUsuarioId: string | null; bare?: boolean }) {
  const rodadas = useMemo(
    () => Array.from(new Set(matches.filter((p) => !p.bye).map((p) => p.rodada))).sort((a, b) => a - b),
    [matches],
  );
  // Rodada padrão: a 1ª com jogo por disputar; se todas jogadas, a última.
  const rodadaAtual = useMemo(() => {
    const pendente = matches.filter((p) => !p.bye && !p.jogada).sort((a, b) => a.rodada - b.rodada)[0];
    return pendente ? pendente.rodada : rodadas[rodadas.length - 1] ?? 1;
  }, [matches, rodadas]);
  const [sel, setSel] = useState<number | null>(null);

  if (rodadas.length === 0) return null;
  const rSel = sel != null && rodadas.includes(sel) ? sel : rodadaAtual;
  const idx = rodadas.indexOf(rSel);
  const jogos = matches
    .filter((p) => !p.bye && p.rodada === rSel)
    .sort((a, b) => (a.data ?? '').localeCompare(b.data ?? ''));

  return (
    <div className={bare ? 'ce-rodadas bare' : 'ce-rodadas panel'}>
      <div className="ce-rod-head">
        <span className="section-title" style={{ margin: 0 }}>📅 Rodada {rSel}</span>
        <span className="ce-rod-nav">
          <button disabled={idx <= 0} onClick={() => setSel(rodadas[idx - 1])}>‹</button>
          <button disabled={idx >= rodadas.length - 1} onClick={() => setSel(rodadas[idx + 1])}>›</button>
        </span>
      </div>
      <div className="ce-rod-chips">
        {rodadas.map((r) => (
          <button key={r} className={`ce-chip${r === rSel ? ' active' : ''}`} onClick={() => setSel(r)}>{r}</button>
        ))}
      </div>
      <div className="ce-rod-list">
        {jogos.map((p) => (
          <MatchLine key={p.id} p={p} times={times} timeUsuarioId={timeUsuarioId} />
        ))}
      </div>
    </div>
  );
}

const CE_STYLE = `
.ce-liga-wrap { display: grid; grid-template-columns: minmax(0, 2.2fr) minmax(270px, 1fr); gap: 1rem; align-items: start; }
@media (max-width: 900px) { .ce-liga-wrap { grid-template-columns: 1fr; } }
.ce-liga-table { min-width: 0; overflow-x: auto; }
.ce-rodadas { padding: 0.75rem; }
.ce-rodadas.bare { padding: 0; border: none; background: transparent; box-shadow: none; }
.ce-rod-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 0.5rem; }
.ce-rod-nav { display: flex; gap: 0.25rem; }
.ce-rod-nav button { padding: 0.05rem 0.5rem; font-size: 1rem; line-height: 1; font-weight: 800; background: var(--surface-2); color: var(--text); border: 1px solid var(--border); border-radius: 6px; }
.ce-rod-nav button:disabled { opacity: 0.4; }
.ce-rod-chips { display: flex; flex-wrap: wrap; gap: 0.25rem; margin-bottom: 0.6rem; max-height: 92px; overflow-y: auto; }
.ce-chip { min-width: 26px; padding: 0.15rem 0.4rem; font-size: 0.72rem; font-weight: 700; background: var(--surface-2); color: var(--muted); border: 1px solid var(--border); border-radius: 6px; }
.ce-chip.active { background: var(--primary); color: #fff; border-color: var(--primary); }
.ce-rod-list { display: flex; flex-direction: column; gap: 0.35rem; max-height: 420px; overflow-y: auto; }
.ce-match { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 0.4rem; padding: 0.35rem 0.5rem; border-radius: var(--radius-sm); background: var(--surface-2); font-size: 0.8rem; }
.ce-match.meu { background: var(--primary-glow); }
.ce-match-team { display: flex; align-items: center; gap: 0.35rem; min-width: 0; }
.ce-match-team span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ce-match-team.right { justify-content: flex-end; text-align: right; }
.ce-match-score { font-family: 'Rajdhani', monospace; font-weight: 800; font-size: 0.9rem; color: var(--muted); background: var(--surface); border: 1px solid var(--border); border-radius: 5px; padding: 0.05rem 0.45rem; white-space: nowrap; }
.ce-match-score.done { color: var(--text); }
.ce-grupos-grid { display: grid; grid-template-columns: repeat(var(--ce-cols, 4), minmax(0, 1fr)); gap: 1rem; }
@media (max-width: 1100px) { .ce-grupos-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 640px) { .ce-grupos-grid { grid-template-columns: 1fr; } }
.ce-grupo-meu { box-shadow: inset 0 0 0 1px var(--primary); }
.ce-grupo-flag { margin-left: 0.4rem; font-size: 0.56rem; font-weight: 800; color: #fff; background: var(--primary); padding: 0.1rem 0.4rem; border-radius: 999px; vertical-align: middle; }
.ce-expand { width: 100%; margin-top: 0.5rem; padding: 0.4rem; font-size: 0.74rem; font-weight: 700; background: var(--surface-2); color: var(--text-secondary); border: 1px solid var(--border); border-radius: var(--radius-sm); }
.ce-expand:hover { background: var(--surface-hover); transform: none; box-shadow: none; }
.ce-grupo-jogos { margin-top: 0.5rem; display: flex; flex-direction: column; gap: 0.5rem; }
.ce-rod-bloco { display: flex; flex-direction: column; gap: 0.3rem; }
.ce-rod-lbl { font-size: 0.6rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.4px; color: var(--muted); }
`;

// ─────────────── Mata-mata FOCADO no time do usuário (painel) ───────────────

/**
 * Visão FOCADA do chaveamento para o painel: em vez da chave inteira (que fica enorme), mostra o
 * caminho do time do usuário — o confronto atual dele em destaque e, ao lado, de onde sai o próximo
 * adversário (o confronto vizinho do bracket). Um trilho de fases mostra em que ponto da chave ele está.
 */
export function ChaveFocada({
  stageMatches,
  idaVolta,
  timesPorId,
  overallOf,
  bonusOf,
  timeUsuarioId,
}: {
  stageMatches: Partida[];
  idaVolta: boolean;
  timesPorId: Map<string, Time>;
  overallOf: (id: string) => number;
  bonusOf: (id: string) => number;
  timeUsuarioId: string | null;
}) {
  const rounds = useMemo(() => slotsPorRodada(stageMatches, idaVolta), [stageMatches, idaVolta]);

  if (!timeUsuarioId || rounds.length === 0) return null;

  // Caminho do usuário: o slot dele em cada rodada onde aparece.
  const path = rounds
    .map((r) => ({ ...r, idx: r.slots.findIndex((s) => s.teams.includes(timeUsuarioId)) }))
    .filter((r) => r.idx >= 0);
  if (path.length === 0) return null;

  const atual = path.find((e) => e.slots[e.idx].matches.some((m) => !m.jogada)) ?? path[path.length - 1];
  const slotUser = atual.slots[atual.idx];
  const sibling = atual.slots[atual.idx ^ 1];
  const timesNaRodada = atual.slots.reduce((s, x) => s + x.teams.length, 0);
  const faseAtual = nomeFaseMataMata(timesNaRodada);

  // Trilho de fases: nome de cada rodada existente + as futuras projetadas até a final.
  const fases: { nome: string; estado: 'passada' | 'atual' | 'futura' }[] = [];
  rounds.forEach((r) => {
    const n = r.slots.reduce((s, x) => s + x.teams.length, 0);
    const idxUser = r.slots.findIndex((s) => s.teams.includes(timeUsuarioId));
    const passou = idxUser >= 0 && r.slots[idxUser].matches.every((m) => m.jogada) && r.round < atual.round;
    fases.push({ nome: nomeFaseMataMata(n), estado: r.round === atual.round ? 'atual' : passou ? 'passada' : idxUser < 0 ? 'futura' : 'passada' });
  });
  // Fases futuras (chave ainda não gerada): metade dos times a cada passo até 2 (final).
  let restam = Math.max(2, Math.ceil(timesNaRodada / 2));
  while (restam >= 2) {
    fases.push({ nome: nomeFaseMataMata(restam), estado: 'futura' });
    if (restam === 2) break;
    restam = Math.max(2, Math.ceil(restam / 2));
  }

  const SlotCard = ({ slot, destaque, rotulo }: { slot: SlotChave | undefined; destaque?: boolean; rotulo?: string }) => {
    if (!slot) return null;
    if (slot.bye) {
      const t = timesPorId.get(slot.teams[0]);
      return (
        <div className="cf-slot">
          {rotulo && <div className="cf-slot-lbl">{rotulo}</div>}
          <div className="cf-row"><SlotTeam id={slot.teams[0]} t={t} agg={null} winner meu={slot.teams[0] === timeUsuarioId} /></div>
          <div className="muted" style={{ fontSize: '0.62rem', textAlign: 'center' }}>bye — passou ✅</div>
        </div>
      );
    }
    const [a, b] = slot.teams;
    const decidido = slot.matches.every((m) => m.jogada);
    const winner = decidido ? decidirTie(slot.matches, a, b, overallOf, bonusOf) : null;
    const aggA = slot.matches.reduce((s, m) => s + (m.mandanteId === a ? m.golsMandante ?? 0 : m.golsVisitante ?? 0), 0);
    const aggB = slot.matches.reduce((s, m) => s + (m.mandanteId === b ? m.golsMandante ?? 0 : m.golsVisitante ?? 0), 0);
    return (
      <div className={`cf-slot${destaque ? ' destaque' : ''}`}>
        {rotulo && <div className="cf-slot-lbl">{rotulo}</div>}
        <SlotTeam id={a} t={timesPorId.get(a)} agg={decidido ? aggA : null} winner={winner === a} meu={a === timeUsuarioId} dim={decidido && winner !== a} />
        <SlotTeam id={b} t={timesPorId.get(b)} agg={decidido ? aggB : null} winner={winner === b} meu={b === timeUsuarioId} dim={decidido && winner !== b} />
        {slot.matches.length > 1 && (
          <div className="muted" style={{ fontSize: '0.6rem', textAlign: 'center' }}>{slot.matches.map((m) => (m.jogada ? `${m.golsMandante}-${m.golsVisitante}` : '–')).join(' / ')}</div>
        )}
      </div>
    );
  };

  const ehFinal = timesNaRodada <= 2;

  return (
    <div className="chave-focada">
      <div className="cf-trilho">
        {fases.map((f, i) => (
          <span key={i} className={`cf-fase ${f.estado}`}>{f.estado === 'passada' ? '✓ ' : ''}{f.nome}</span>
        ))}
      </div>
      <div className="cf-grid">
        <SlotCard slot={slotUser} destaque rotulo={`Sua chave · ${faseAtual}`} />
        {!ehFinal && sibling && (
          <>
            <div className="cf-vs">→</div>
            <SlotCard slot={sibling} rotulo="Próximo adversário (vencedor)" />
          </>
        )}
        {ehFinal && <div className="cf-final-tag">🏆 Final</div>}
      </div>
      <style>{`
        .chave-focada { display: flex; flex-direction: column; gap: 0.7rem; }
        .cf-trilho { display: flex; flex-wrap: wrap; gap: 0.3rem; }
        .cf-fase { font-size: 0.62rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.4px; padding: 0.16rem 0.5rem; border-radius: 999px; background: var(--surface-3); color: var(--muted); }
        .cf-fase.passada { background: #dcfce7; color: #15803d; }
        .cf-fase.atual { background: var(--primary); color: #fff; }
        .cf-grid { display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap; }
        .cf-slot { flex: 1; min-width: 190px; background: var(--surface-2); border: 1px solid var(--border-soft); border-radius: var(--radius); padding: 0.4rem; }
        .cf-slot.destaque { border-color: var(--primary); box-shadow: 0 0 0 1px var(--primary-glow); background: var(--surface); }
        .cf-slot-lbl { font-size: 0.6rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.4px; color: var(--muted); margin-bottom: 0.3rem; }
        .cf-row { display: flex; }
        .cf-vs { font-weight: 900; color: var(--muted); font-size: 1.1rem; }
        .cf-final-tag { font-weight: 900; color: var(--accent); }
      `}</style>
    </div>
  );
}

function SlotTeam({ id, t, agg, winner, meu, dim }: { id: string; t: Time | undefined; agg: number | null; winner?: boolean; meu?: boolean; dim?: boolean }) {
  return (
    <div className="flex" style={{ gap: '0.4rem', alignItems: 'center', padding: '0.28rem 0.35rem', borderRadius: 5, opacity: dim ? 0.5 : 1, background: meu ? 'var(--primary-glow)' : 'transparent', fontWeight: winner ? 800 : meu ? 700 : 500 }}>
      <TimeLink timeId={id} style={{ flex: 1, minWidth: 0, gap: '0.4rem' }}>
        {t && <Escudo src={t.escudo} nome={t.nome} cor1={t.corPrimaria} cor2={t.corSecundaria} />}
        <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '0.82rem' }}>{t?.apelido || t?.nome || '—'}</span>
      </TimeLink>
      {agg != null && <strong style={{ fontFamily: 'Rajdhani, sans-serif' }}>{agg}</strong>}
      {winner && <span title="Classificado">✅</span>}
    </div>
  );
}

// ─────────────── Mata-mata (chave) ───────────────

function ChaveMataMata({
  stageMatches,
  timesPorId,
  overallOf,
  bonusOf,
  timeUsuarioId,
}: {
  stageMatches: Partida[];
  timesPorId: Map<string, Time>;
  overallOf: (id: string) => number;
  bonusOf: (id: string) => number;
  timeUsuarioId: string | null;
}) {
  // Agrupa confrontos por rodada inicial → cada grupo é uma "fase". Inclui byes da fase.
  const rounds = useMemo(() => {
    const ties = tiesDoEstagio(stageMatches);
    const byRound = new Map<number, { ties: { key: string; matches: Partida[] }[]; byes: string[] }>();
    const ensure = (r: number) => {
      if (!byRound.has(r)) byRound.set(r, { ties: [], byes: [] });
      return byRound.get(r)!;
    };
    ties.forEach((matches, key) => {
      const r = Math.min(...matches.map((m) => m.rodada));
      ensure(r).ties.push({ key, matches });
    });
    stageMatches.filter((m) => m.bye).forEach((m) => ensure(m.rodada).byes.push(m.mandanteId));
    return [...byRound.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v);
  }, [stageMatches]);

  if (rounds.length === 0) return <p className="muted">Chave ainda não gerada.</p>;

  return (
    <div style={{ display: 'flex', gap: '1rem', overflowX: 'auto', paddingBottom: '0.5rem' }}>
      {rounds.map(({ ties, byes }, ri) => {
        const numTimes = ties.length * 2 + byes.length;
        return (
          <div key={ri} style={{ minWidth: 205, display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <div className="tag" style={{ alignSelf: 'flex-start' }}>{nomeFaseMataMata(numTimes)}</div>
            {byes.map((id) => {
              const t = timesPorId.get(id);
              return (
                <div key={'bye-' + id} style={{ background: 'var(--bg)', border: '1px dashed var(--border)', borderRadius: 'var(--radius)', padding: '0.4rem 0.55rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  {t && <Escudo src={t.escudo} nome={t.nome} cor1={t.corPrimaria} cor2={t.corSecundaria} />}
                  <span style={{ flex: 1, fontSize: '0.82rem', fontWeight: 700 }}>{t?.apelido || t?.nome || '—'}</span>
                  <span className="muted" style={{ fontSize: '0.68rem' }}>bye (passou) ✅</span>
                </div>
              );
            })}
            {ties.map(({ key, matches }) => {
              const [a, b] = splitPairKey(key);
              const decidido = matches.every((m) => m.jogada);
              const winner = decidido ? decidirTie(matches, a, b, overallOf, bonusOf) : null;
              const ta = timesPorId.get(a);
              const tb = timesPorId.get(b);
              const aggA = matches.reduce((s, m) => s + (m.mandanteId === a ? m.golsMandante ?? 0 : m.golsVisitante ?? 0), 0);
              const aggB = matches.reduce((s, m) => s + (m.mandanteId === b ? m.golsMandante ?? 0 : m.golsVisitante ?? 0), 0);
              const Row = (id: string, t: Time | undefined, agg: number) => (
                <div
                  className="flex"
                  style={{
                    gap: '0.4rem',
                    alignItems: 'center',
                    padding: '0.35rem 0.5rem',
                    opacity: decidido && winner !== id ? 0.5 : 1,
                    fontWeight: winner === id ? 800 : timeUsuarioId === id ? 700 : 500,
                    background: timeUsuarioId === id ? 'rgba(37,99,235,0.1)' : 'transparent',
                    borderRadius: 4,
                  }}
                >
                  <TimeLink timeId={id} style={{ flex: 1, minWidth: 0, gap: '0.4rem' }}>
                    {t && <Escudo src={t.escudo} nome={t.nome} cor1={t.corPrimaria} cor2={t.corSecundaria} />}
                    <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '0.82rem' }}>
                      {t?.apelido || t?.nome || '—'}
                    </span>
                  </TimeLink>
                  {decidido && <strong style={{ fontFamily: 'Rajdhani, sans-serif' }}>{agg}</strong>}
                  {winner === id && <span title="Classificado">✅</span>}
                </div>
              );
              return (
                <div key={key} style={{ background: 'var(--bg)', border: '1px solid var(--border-soft)', borderRadius: 'var(--radius)', padding: '0.25rem' }}>
                  {Row(a, ta, aggA)}
                  {Row(b, tb, aggB)}
                  {matches.length > 1 && (
                    <div className="muted" style={{ fontSize: '0.64rem', textAlign: 'center', padding: '0.15rem 0' }}>
                      {matches.map((m) => (m.jogada ? `${m.golsMandante}-${m.golsVisitante}` : '–')).join(' / ')}
                    </div>
                  )}
                  {decidido && aggA === aggB && (() => {
                    const pen = disputaPenaltis(matches, a, b, overallOf, bonusOf);
                    return (
                      <div className="muted" style={{ fontSize: '0.64rem', textAlign: 'center', padding: '0.1rem 0', color: 'var(--accent)' }}>
                        🥅 pênaltis {pen.golsA}-{pen.golsB}
                      </div>
                    );
                  })()}
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
