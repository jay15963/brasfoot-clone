import { useState, useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useDatabaseStore } from '../../store/database';
import { useGameStore } from '../../store/game';
import { Escudo } from '../../components/Escudo';
import { SearchableMultiSelect } from '../../components/SearchableSelect';
import { rankingParaClassificacao, filtrarCandidatosRegra } from '../../engine/ranking';
import { CONTINENTES, JANELAS_TEMPORADAS, type Liga, type Continente } from '../../types/domain';

type Modo = 'manual' | 'ranking' | 'massa';

export function LigaAdicionarTimes({ liga }: { liga: Liga }) {
  const [modo, setModo] = useState<Modo>('manual');

  return (
    <div>
      <div className="subtabs">
        <button className={modo === 'manual' ? 'active' : ''} onClick={() => setModo('manual')}>Manualmente</button>
        <button className={modo === 'ranking' ? 'active' : ''} onClick={() => setModo('ranking')}>Por Ranking</button>
        <button className={modo === 'massa' ? 'active' : ''} onClick={() => setModo('massa')}>Em Massa</button>
      </div>
      {modo === 'manual' && <ModoManual liga={liga} />}
      {modo === 'ranking' && <ModoRanking liga={liga} />}
      {modo === 'massa' && <ModoMassa liga={liga} />}
    </div>
  );
}

/** Máx. de linhas renderizadas nas listas do editor (a busca refina o restante). */
const MAX_LINHAS = 200;

function ModoManual({ liga }: { liga: Liga }) {
  const { times, selecoes, addTimeNaLiga } = useDatabaseStore(
    useShallow((s) => ({ times: s.times, selecoes: s.selecoes, addTimeNaLiga: s.addTimeNaLiga })),
  );
  const [busca, setBusca] = useState('');

  // 🏳️ Competição de SELEÇÕES lista APENAS seleções; de clubes, apenas clubes. Nunca mistura.
  const pool = liga.competicaoSelecoes ? selecoes : times;
  const disponiveis = useMemo(() => {
    const naLiga = new Set(liga.timesIds);
    const q = busca.toLowerCase();
    return pool
      .filter((t) => !naLiga.has(t.id))
      .filter((t) => !q || `${t.nome} ${t.apelido} ${t.cidade}`.toLowerCase().includes(q))
      .sort((a, b) => b.overall - a.overall);
  }, [pool, liga.timesIds, busca]);

  return (
    <div>
      <input
        placeholder="Buscar time por nome..."
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        style={{ marginBottom: '0.75rem' }}
      />
      <div style={{ maxHeight: 380, overflowY: 'auto', overflowX: 'auto' }}>
        <table className="data-table">
          <thead>
            <tr>
              <th>Escudo</th>
              <th>Nome</th>
              <th>Overall</th>
              <th>Cidade</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {disponiveis.slice(0, MAX_LINHAS).map((t) => (
              <tr key={t.id}>
                <td><Escudo src={t.escudo} nome={t.nome} /></td>
                <td><strong>{t.nome}</strong></td>
                <td><strong style={{ color: 'var(--accent)' }}>{t.overall}</strong></td>
                <td>{t.cidade}</td>
                <td>
                  <button style={{ padding: '0.25rem 0.6rem' }} onClick={() => addTimeNaLiga(liga.id, t.id)}>
                    + Adicionar
                  </button>
                </td>
              </tr>
            ))}
            {disponiveis.length > MAX_LINHAS && (
              <tr><td colSpan={5} style={{ textAlign: 'center', color: 'var(--muted)' }}>
                ... e mais {disponiveis.length - MAX_LINHAS} times (refine a busca)
              </td></tr>
            )}
            {disponiveis.length === 0 && (
              <tr><td colSpan={5} style={{ textAlign: 'center', color: 'var(--muted)', padding: '1.5rem' }}>
                Nenhum time disponível.
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ModoRanking({ liga }: { liga: Liga }) {
  const { times, selecoes, ligas, paises, estados, addTimesNaLiga, addRegraRanking, deleteRegraRanking } = useDatabaseStore(
    useShallow((s) => ({
      times: s.times, selecoes: s.selecoes, ligas: s.ligas, paises: s.paises, estados: s.estados,
      addTimesNaLiga: s.addTimesNaLiga, addRegraRanking: s.addRegraRanking, deleteRegraRanking: s.deleteRegraRanking,
    })),
  );
  // 🏳️ Competição de SELEÇÕES ranqueia seleções; de clubes, clubes. Nunca mistura.
  const pool = liga.competicaoSelecoes ? selecoes : times;
  const pontosRanking = useGameStore((s) => s.pontosRanking);
  const temporadaAtual = useGameStore((s) => s.temporadaAtual);
  const temporadaInicial = useDatabaseStore((s) => s.temporadaInicial);
  const temporadaBase = temporadaAtual || temporadaInicial;

  const estagiosOrd = useMemo(() => [...(liga.estagios ?? [])].sort((a, b) => a.ordem - b.ordem), [liga.estagios]);

  const [rankInicio, setRankInicio] = useState(1);
  const [rankFim, setRankFim] = useState(8);
  const [ateLimite, setAteLimite] = useState(false);
  const [estagioDestino, setEstagioDestino] = useState<string>('');
  const [incluirCompeticoes, setIncluirCompeticoes] = useState<string[]>([]);
  const [excluirCompeticoes, setExcluirCompeticoes] = useState<string[]>([]);
  const [filtroPaises, setFiltroPaises] = useState<string[]>([]);
  const [filtroContinentes, setFiltroContinentes] = useState<string[]>([]);
  const [filtroEstados, setFiltroEstados] = useState<string[]>([]);
  const [temporadasRanking, setTemporadasRanking] = useState<string[]>([]);
  const [janelaTemporadas, setJanelaTemporadas] = useState(1);
  const [corRegra, setCorRegra] = useState('#4a9eff');

  const ligasOptions = useMemo(
    () => ligas.filter((l) => l.id !== liga.id).map((l) => ({ value: l.id, label: l.nome, hint: `Div ${l.divisao}` })),
    [ligas, liga.id],
  );
  const paisesOptions = paises.map((p) => ({ value: p.id, label: p.nome, hint: p.continente }));
  const continentesOptions = CONTINENTES.map((c) => ({ value: c, label: c }));
  const estadosOptions = estados.map((e) => ({
    value: e.id,
    label: e.nome,
    hint: paises.find((p) => p.id === e.paisId)?.nome,
  }));
  const temporadasOptions = useMemo(() => {
    const anos = new Set<number>(pontosRanking.map((p) => p.temporada));
    anos.add(temporadaBase - 1);
    return [...anos].sort((a, b) => b - a).map((a) => ({ value: String(a), label: String(a) }));
  }, [pontosRanking, temporadaBase]);

  const regra = useMemo(() => ({
    incluirCompeticoes,
    excluirCompeticoes,
    paises: filtroPaises,
    continentes: filtroContinentes,
    estados: filtroEstados,
    temporadasRanking: temporadasRanking.map(Number),
  }), [incluirCompeticoes, excluirCompeticoes, filtroPaises, filtroContinentes, filtroEstados, temporadasRanking]);

  const ranking = useMemo(() => {
    const candidatos = filtrarCandidatosRegra(pool, ligas, paises, regra);
    return rankingParaClassificacao(pontosRanking, temporadaBase, candidatos, regra.temporadasRanking, janelaTemporadas);
  }, [pool, ligas, paises, pontosRanking, temporadaBase, janelaTemporadas, regra]);

  // Lookups O(1) nas linhas da tabela (antes: times.find e includes O(n) por linha).
  const timesPorId = useMemo(() => new Map(pool.map((t) => [t.id, t])), [pool]);
  const idsNaLiga = useMemo(() => new Set(liga.timesIds), [liga.timesIds]);

  // Vagas do estágio destino e quantas faltam preencher (p/ o modo "até o limite").
  // Estágio dinâmico: capacidade = limite (se houver) ou ILIMITADA (Infinity) → traz todos os candidatos.
  const estDestino = useMemo(
    () => (estagioDestino ? estagiosOrd.find((e) => e.id === estagioDestino) : estagiosOrd[0]),
    [estagioDestino, estagiosOrd],
  );
  const capacidadeDestino = useMemo(() => {
    if (estDestino?.vagasDinamicas) return (estDestino.limiteVagas ?? 0) > 0 ? estDestino.limiteVagas! : Infinity;
    return estDestino?.vagas ?? 0;
  }, [estDestino]);
  const vagasFaltando = capacidadeDestino === Infinity ? Infinity : Math.max(0, capacidadeDestino - liga.timesIds.length);

  const selecionados = useMemo(() => {
    const ini = Math.max(1, rankInicio) - 1;
    if (ateLimite) return ranking.slice(ini, vagasFaltando === Infinity ? undefined : ini + vagasFaltando);
    return ranking.slice(ini, rankFim);
  }, [ranking, rankInicio, rankFim, ateLimite, vagasFaltando]);

  const usandoFallback = !selecionados.some((r) => r.temPontos);

  function aplicar() {
    const ids = selecionados.map((r) => r.timeId).filter((id) => !idsNaLiga.has(id));
    if (ids.length === 0) {
      alert('Nenhum time novo para adicionar nessa faixa.');
      return;
    }
    if (confirm(`Adicionar ${ids.length} time(s) da faixa #${rankInicio}–#${rankFim} do ranking?`)) {
      addTimesNaLiga(liga.id, ids);
    }
  }

  function salvarRegra() {
    addRegraRanking(liga.id, {
      rankInicio,
      rankFim,
      ateLimite,
      estagioDestinoId: estagioDestino || (estagiosOrd[0]?.id ?? null),
      cor: corRegra,
      incluirCompeticoes,
      excluirCompeticoes,
      paises: filtroPaises,
      continentes: filtroContinentes as Continente[],
      estados: filtroEstados,
      temporadasRanking: temporadasRanking.map(Number),
      janelaTemporadas,
    });
    alert('Regra de ranking salva! A competição será repovoada automaticamente a cada temporada.');
  }

  const nomeEstagio = (id: string | null) =>
    id ? estagiosOrd.find((e) => e.id === id)?.nome ?? 'Estágio' : (estagiosOrd[0]?.nome ?? 'Fase inicial');

  return (
    <div>
      <div className="card" style={{ background: 'var(--surface-2)', borderLeft: '4px solid var(--info)', marginBottom: '1rem' }}>
        <p className="muted" style={{ margin: 0, fontSize: '0.82rem' }}>
          Classifica os times de uma <strong>faixa do ranking</strong> (temporada anterior). No início do save,
          sem ranking anterior, ordena por <strong>overall</strong>.
          {usandoFallback && <span style={{ color: 'var(--accent)' }}> ⚠️ Usando overall (sem ranking da temporada anterior).</span>}
        </p>
        {ateLimite && (
          <p className="muted" style={{ margin: '0.4rem 0 0', fontSize: '0.82rem', color: 'var(--info)' }}>
            {capacidadeDestino === Infinity ? (
              <>🎯 Modo <strong>até o limite</strong> (estágio dinâmico <strong>sem limite</strong>): a partir do #{rankInicio},
              adiciona <strong>todos</strong> os times que passam pelos filtros (atualmente <strong>{selecionados.length}</strong>).</>
            ) : (
              <>🎯 Modo <strong>até o limite</strong>: a partir do #{rankInicio}, preenche as <strong>{vagasFaltando}</strong> vaga(s)
              que faltam para completar as <strong>{capacidadeDestino}</strong> do estágio
              (descontando manuais, zonas de outras competições e regras já configuradas).</>
            )}
          </p>
        )}
      </div>

      <div className="form-grid" style={{ marginBottom: '0.75rem' }}>
        <div>
          <label>Do ranking #</label>
          <input type="number" min={1} value={rankInicio} onChange={(e) => setRankInicio(Math.max(1, +e.target.value))} />
        </div>
        <div>
          <label>Até #</label>
          <input
            type="number"
            min={1}
            value={rankFim}
            disabled={ateLimite}
            onChange={(e) => setRankFim(Math.max(1, +e.target.value))}
            title={ateLimite ? 'Ignorado: classificando até preencher as vagas.' : undefined}
          />
        </div>
        <div>
          <label className="chk" style={{ paddingTop: '1.4rem' }}>
            <input type="checkbox" checked={ateLimite} onChange={(e) => setAteLimite(e.target.checked)} />
            Até preencher as vagas do campeonato
          </label>
        </div>
        <div>
          <label>Ranking: últimas N temporadas</label>
          <select
            value={janelaTemporadas}
            disabled={temporadasRanking.length > 0}
            onChange={(e) => setJanelaTemporadas(+e.target.value)}
            title={temporadasRanking.length > 0 ? 'Ignorado: você escolheu temporadas específicas abaixo.' : undefined}
          >
            {JANELAS_TEMPORADAS.map((n) => (
              <option key={n} value={n}>{n === 1 ? 'Última temporada (padrão)' : `Últimas ${n} temporadas`}</option>
            ))}
          </select>
          <small className="muted" style={{ fontSize: '0.72rem' }}>Soma os pontos das últimas N temporadas (rolante). Ideal p/ copas de N em N anos.</small>
        </div>
        <div>
          <label>Ou temporadas específicas</label>
          <SearchableMultiSelect
            options={temporadasOptions}
            values={temporadasRanking}
            onChange={setTemporadasRanking}
            placeholder="Usar janela acima"
          />
          <small className="muted" style={{ fontSize: '0.72rem' }}>Se preenchido, tem prioridade sobre a janela.</small>
        </div>
        <div>
          <label>Entra no estágio</label>
          <select value={estagioDestino} onChange={(e) => setEstagioDestino(e.target.value)}>
            <option value="">{estagiosOrd[0] ? `${estagiosOrd[0].nome} (1ª fase)` : 'Fase inicial'}</option>
            {estagiosOrd.slice(1).map((est, i) => (
              <option key={est.id} value={est.id}>{est.nome} ({i + 2}ª fase)</option>
            ))}
          </select>
        </div>
        <div>
          <label>Cor do destaque</label>
          <input type="color" value={corRegra} onChange={(e) => setCorRegra(e.target.value)} />
        </div>
      </div>

      <div className="form-grid" style={{ marginBottom: '0.75rem' }}>
        <div>
          <label>Apenas times que jogam</label>
          <SearchableMultiSelect options={ligasOptions} values={incluirCompeticoes} onChange={setIncluirCompeticoes} placeholder="Qualquer competição" />
        </div>
        <div>
          <label>Excluir times que jogam</label>
          <SearchableMultiSelect options={ligasOptions} values={excluirCompeticoes} onChange={setExcluirCompeticoes} placeholder="Nenhuma exclusão" />
        </div>
        <div>
          <label>País</label>
          <SearchableMultiSelect options={paisesOptions} values={filtroPaises} onChange={setFiltroPaises} placeholder="Todos" />
        </div>
        <div>
          <label>Continente</label>
          <SearchableMultiSelect options={continentesOptions} values={filtroContinentes} onChange={setFiltroContinentes} placeholder="Todos" />
        </div>
        <div>
          <label>Estado</label>
          <SearchableMultiSelect options={estadosOptions} values={filtroEstados} onChange={setFiltroEstados} placeholder="Todos" />
        </div>
      </div>

      {(liga.regrasRanking ?? []).length > 0 && (
        <div className="card" style={{ background: 'var(--bg)', marginBottom: '0.75rem' }}>
          <div className="section-title" style={{ marginBottom: '0.5rem' }}>Regras de ranking salvas ({liga.regrasRanking.length})</div>
          <div className="flex col" style={{ gap: '0.4rem', alignItems: 'stretch' }}>
            {liga.regrasRanking.map((r) => (
              <div key={r.id} className="flex between wrap" style={{ alignItems: 'center', padding: '0.4rem 0.55rem', background: 'var(--surface-2)', borderRadius: 'var(--radius-sm)', borderLeft: `3px solid ${r.cor}` }}>
                <span style={{ fontSize: '0.82rem' }}>
                  <strong>{r.ateLimite ? `#${r.rankInicio}→ até preencher vagas` : `#${r.rankInicio}–#${r.rankFim}`}</strong> do ranking → <strong>{nomeEstagio(r.estagioDestinoId)}</strong>
                  <span className="muted"> · {r.temporadasRanking?.length ? `temporadas ${r.temporadasRanking.join(', ')}` : `últimas ${r.janelaTemporadas ?? 1} temp.`}</span>
                  {(r.incluirCompeticoes.length > 0 || r.excluirCompeticoes.length > 0 || r.paises.length > 0) && (
                    <span className="muted"> · filtros aplicados</span>
                  )}
                </span>
                <button className="ghost action-btn text-danger" onClick={() => deleteRegraRanking(liga.id, r.id)}>Remover</button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex between wrap" style={{ marginBottom: '0.5rem', gap: '0.5rem' }}>
        <strong>{selecionados.length} time(s) na faixa selecionada → {nomeEstagio(estagioDestino || null)}</strong>
        <div className="flex" style={{ gap: '0.4rem' }}>
          <button className="secondary" onClick={salvarRegra}>💾 Salvar regra</button>
          <button disabled={selecionados.length === 0} onClick={aplicar}>+ Aplicar agora</button>
        </div>
      </div>

      <div style={{ maxHeight: 320, overflowY: 'auto', overflowX: 'auto' }}>
        <table className="data-table">
          <thead>
            <tr>
              <th style={{ width: 44 }}>#</th>
              <th>Escudo</th>
              <th>Nome</th>
              <th>Pontos</th>
              <th>Overall</th>
            </tr>
          </thead>
          <tbody>
            {selecionados.slice(0, MAX_LINHAS).map((r) => {
              const t = timesPorId.get(r.timeId);
              if (!t) return null;
              const jaNaLiga = idsNaLiga.has(t.id);
              return (
                <tr key={t.id} style={jaNaLiga ? { opacity: 0.5 } : {}}>
                  <td style={{ fontWeight: 700 }}>{r.posicao}</td>
                  <td><Escudo src={t.escudo} nome={t.nome} cor1={t.corPrimaria} cor2={t.corSecundaria} /></td>
                  <td>{t.nome}{jaNaLiga && <span className="muted"> (já na liga)</span>}</td>
                  <td><strong style={{ color: 'var(--info)' }}>{r.pontos}</strong></td>
                  <td><strong style={{ color: 'var(--accent)' }}>{t.overall}</strong></td>
                </tr>
              );
            })}
            {selecionados.length > MAX_LINHAS && (
              <tr><td colSpan={5} style={{ textAlign: 'center', color: 'var(--muted)' }}>
                ... e mais {selecionados.length - MAX_LINHAS} times (todos serão aplicados)
              </td></tr>
            )}
            {selecionados.length === 0 && (
              <tr><td colSpan={5} style={{ textAlign: 'center', color: 'var(--muted)', padding: '1.5rem' }}>
                Nenhum time corresponde aos filtros/faixa.
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ModoMassa({ liga }: { liga: Liga }) {
  const { times, selecoes, ligas, addTimesNaLiga } = useDatabaseStore(
    useShallow((s) => ({ times: s.times, selecoes: s.selecoes, ligas: s.ligas, addTimesNaLiga: s.addTimesNaLiga })),
  );
  // 🏳️ Competição de SELEÇÕES adiciona seleções em massa; de clubes, clubes.
  const pool = liga.competicaoSelecoes ? selecoes : times;
  const [incluirDe, setIncluirDe] = useState<string[]>([]);
  const [excluirDe, setExcluirDe] = useState<string[]>([]);
  const [filtroPais, setFiltroPais] = useState<string[]>([]);
  const [filtroContinente, setFiltroContinente] = useState<string[]>([]);
  const [filtroEstado, setFiltroEstado] = useState<string[]>([]);
  const [quantidade, setQuantidade] = useState<number>(0); // 0 = todos

  const ligasOptions = useMemo(
    () => ligas.filter((l) => l.id !== liga.id).map((l) => ({ value: l.id, label: l.nome, hint: `Div ${l.divisao}` })),
    [ligas, liga.id],
  );

  const paises = useDatabaseStore((s) => s.paises);
  const estados = useDatabaseStore((s) => s.estados);
  const paisesOptions = paises.map((p) => ({ value: p.id, label: p.nome }));
  // Estados disponíveis: limita aos países selecionados (se houver) para facilitar a busca.
  const estadosOptions = useMemo(
    () => estados
      .filter((e) => filtroPais.length === 0 || filtroPais.includes(e.paisId))
      .map((e) => ({ value: e.id, label: e.nome, hint: paises.find((p) => p.id === e.paisId)?.nome })),
    [estados, paises, filtroPais],
  );

  const candidatos = useMemo(() => {
    const naLiga = new Set(liga.timesIds);
    let arr = pool.filter((t) => !naLiga.has(t.id));

    if (incluirDe.length > 0) {
      const idsPermitidos = new Set<string>();
      incluirDe.forEach((lid) => {
        const l = ligas.find((x) => x.id === lid);
        l?.timesIds.forEach((tid) => idsPermitidos.add(tid));
      });
      arr = arr.filter((t) => idsPermitidos.has(t.id));
    }

    if (excluirDe.length > 0) {
      const idsExcluidos = new Set<string>();
      excluirDe.forEach((lid) => {
        const l = ligas.find((x) => x.id === lid);
        l?.timesIds.forEach((tid) => idsExcluidos.add(tid));
      });
      arr = arr.filter((t) => !idsExcluidos.has(t.id));
    }

    if (filtroPais.length > 0) {
      arr = arr.filter((t) => t.paisId && filtroPais.includes(t.paisId));
    }

    // Continente: essencial para montar eliminatórias/continentais de seleção de uma vez.
    if (filtroContinente.length > 0) {
      const contDe = new Map(paises.map((p) => [p.id, p.continente as string]));
      arr = arr.filter((t) => t.paisId && filtroContinente.includes(contDe.get(t.paisId) ?? ''));
    }

    if (filtroEstado.length > 0) {
      arr = arr.filter((t) => t.estadoId && filtroEstado.includes(t.estadoId));
    }

    return arr.sort((a, b) => b.overall - a.overall);
  }, [pool, liga.timesIds, incluirDe, excluirDe, filtroPais, filtroContinente, filtroEstado, ligas, paises]);

  // Quantos serão de fato adicionados (os N de maior overall); 0 = todos.
  const aAdicionar = quantidade > 0 ? candidatos.slice(0, quantidade) : candidatos;

  return (
    <div>
      <div className="form-grid" style={{ marginBottom: '1rem' }}>
        <div>
          <label>Incluir times que estão em (campeonatos)</label>
          <SearchableMultiSelect
            options={ligasOptions}
            values={incluirDe}
            onChange={setIncluirDe}
            placeholder="Qualquer competição"
          />
        </div>
        <div>
          <label>Excluir times que estão em (campeonatos)</label>
          <SearchableMultiSelect
            options={ligasOptions}
            values={excluirDe}
            onChange={setExcluirDe}
            placeholder="Nenhuma exclusão"
          />
        </div>
        <div>
          <label>Filtrar por continente</label>
          <SearchableMultiSelect
            options={CONTINENTES.map((c) => ({ value: c, label: c }))}
            values={filtroContinente}
            onChange={setFiltroContinente}
            placeholder="Todos"
          />
        </div>
        <div>
          <label>Filtrar por país</label>
          <SearchableMultiSelect
            options={paisesOptions}
            values={filtroPais}
            onChange={setFiltroPais}
            placeholder="Todos"
          />
        </div>
        <div>
          <label>Filtrar por estado</label>
          <SearchableMultiSelect
            options={estadosOptions}
            values={filtroEstado}
            onChange={setFiltroEstado}
            placeholder="Todos"
          />
        </div>
        <div>
          <label>Quantidade a adicionar (0 = todos)</label>
          <input
            type="number"
            min={0}
            max={candidatos.length}
            value={quantidade}
            onChange={(e) => setQuantidade(Math.max(0, Math.min(candidatos.length, +e.target.value)))}
            placeholder="Todos"
          />
          <small className="muted" style={{ fontSize: '0.72rem' }}>Adiciona os N de maior overall.</small>
        </div>
      </div>

      <div className="flex between wrap" style={{ marginBottom: '0.5rem', gap: '0.4rem' }}>
        <strong>
          {candidatos.length} correspondem aos filtros
          {quantidade > 0 && <span className="muted"> · adicionando {aAdicionar.length}</span>}
        </strong>
        <button
          disabled={aAdicionar.length === 0}
          onClick={() => {
            if (confirm(`Adicionar ${aAdicionar.length} time(s) à liga ${liga.nome}?`)) {
              addTimesNaLiga(liga.id, aAdicionar.map((t) => t.id));
            }
          }}
        >
          + Adicionar {aAdicionar.length} time(s)
        </button>
      </div>

      <div style={{ maxHeight: 320, overflowY: 'auto', overflowX: 'auto' }}>
        <table className="data-table">
          <thead>
            <tr>
              <th>Escudo</th>
              <th>Nome</th>
              <th>Overall</th>
              <th>País</th>
            </tr>
          </thead>
          <tbody>
            {candidatos.slice(0, 200).map((t) => {
              const p = paises.find((x) => x.id === t.paisId);
              return (
                <tr key={t.id}>
                  <td><Escudo src={t.escudo} nome={t.nome} /></td>
                  <td>{t.nome}</td>
                  <td><strong style={{ color: 'var(--accent)' }}>{t.overall}</strong></td>
                  <td>{p?.nome ?? '—'}</td>
                </tr>
              );
            })}
            {candidatos.length > 200 && (
              <tr><td colSpan={4} style={{ textAlign: 'center', color: 'var(--muted)' }}>
                ... e mais {candidatos.length - 200} times
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
