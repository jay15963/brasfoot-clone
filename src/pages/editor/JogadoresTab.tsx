import { useEffect, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useDatabaseStore } from '../../store/database';
import { OverallBadge } from '../../components/viz';
import { SearchableSelect } from '../../components/SearchableSelect';
import { Paginacao } from '../../components/Paginacao';
import { CARACTERISTICA_INFO, type Posicao } from '../../types/domain';
import { JogadorFormModal } from './JogadorFormModal';
import { EstrelatoBadge } from '../../components/StatusJogador';

type SortKey = 'nome' | 'overall' | 'idade' | 'posicao' | 'time';
type SortDir = 'asc' | 'desc';
const POSICOES: Posicao[] = ['GOL', 'ZAG', 'LAT', 'MEI', 'ATA'];

export function JogadoresTab() {
  const { times, paises, removerTodosJogadores, gerarJogadoresTimes } = useDatabaseStore(useShallow((s) => ({ times: s.times, paises: s.paises, removerTodosJogadores: s.removerTodosJogadores, gerarJogadoresTimes: s.gerarJogadoresTimes })));

  const [busca, setBusca] = useState('');
  const [filtroTime, setFiltroTime] = useState<string | null>(null);
  const [filtroPos, setFiltroPos] = useState<string | null>(null);
  const [filtroCarac, setFiltroCarac] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>('overall');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [page, setPage] = useState(0);

  const paisesPorId = useMemo(() => new Map(paises.map((p) => [p.id, p])), [paises]);

  const [modalTimeId, setModalTimeId] = useState<string | null>(null);
  const [modalJogadorId, setModalJogadorId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [progresso, setProgresso] = useState<{ feito: number; total: number } | null>(null);

  const todos = useMemo(
    () => times.flatMap((t) => t.jogadores.map((j) => ({ ...j, timeId: t.id, timeNome: t.nome, nacionalidadeId: j.nacionalidadeId ?? t.paisId }))),
    [times],
  );

  const filtrados = useMemo(() => {
    let arr = todos.filter((j) => {
      if (busca && !`${j.nome} ${j.timeNome}`.toLowerCase().includes(busca.toLowerCase())) return false;
      if (filtroTime && j.timeId !== filtroTime) return false;
      if (filtroPos && j.posicao !== filtroPos) return false;
      if (filtroCarac && (j.caracteristica ?? '') !== filtroCarac) return false;
      return true;
    });
    arr = [...arr].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'nome') cmp = a.nome.localeCompare(b.nome);
      else if (sortKey === 'overall') cmp = a.habilidade - b.habilidade;
      else if (sortKey === 'idade') cmp = a.idade - b.idade;
      else if (sortKey === 'posicao') cmp = a.posicao.localeCompare(b.posicao);
      else if (sortKey === 'time') cmp = a.timeNome.localeCompare(b.timeNome);
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return arr;
  }, [todos, busca, filtroTime, filtroPos, filtroCarac, sortKey, sortDir]);

  useEffect(() => setPage(0), [busca, filtroTime, filtroPos, filtroCarac, sortKey, sortDir]);
  const pagina = filtrados.slice(page * 100, page * 100 + 100);

  function toggleSort(k: SortKey) {
    if (sortKey === k) setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
    else { setSortKey(k); setSortDir(k === 'overall' || k === 'idade' ? 'desc' : 'asc'); }
  }
  const seta = (k: SortKey) => (sortKey === k ? (sortDir === 'asc' ? ' ▲' : ' ▼') : '');

  function abrir(timeId: string, jogadorId: string | null) {
    setModalTimeId(timeId);
    setModalJogadorId(jogadorId);
    setModalOpen(true);
  }

  // Geração em LOTE (com barra de progresso, sem travar o navegador).
  async function gerarTodos() {
    const idsVazios = times.filter((t) => t.jogadores.length === 0).map((t) => t.id);
    if (idsVazios.length === 0) { alert('Todos os times já têm elenco.'); return; }
    const LOTE = 20;
    setProgresso({ feito: 0, total: idsVazios.length });
    for (let i = 0; i < idsVazios.length; i += LOTE) {
      gerarJogadoresTimes(idsVazios.slice(i, i + LOTE));
      setProgresso({ feito: Math.min(idsVazios.length, i + LOTE), total: idsVazios.length });
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
    }
    setProgresso(null);
  }

  const pct = progresso ? Math.round((progresso.feito / progresso.total) * 100) : 0;

  return (
    <div>
      <div className="filter-bar">
        <div style={{ flex: 1 }}>
          <label>Buscar</label>
          <input placeholder="Nome do jogador ou time..." value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        <div>
          <label>Time</label>
          <SearchableSelect options={times.map((t) => ({ value: t.id, label: t.nome }))} value={filtroTime} onChange={setFiltroTime} placeholder="Todos" />
        </div>
        <div>
          <label>Posição</label>
          <SearchableSelect options={POSICOES.map((p) => ({ value: p, label: p }))} value={filtroPos} onChange={setFiltroPos} placeholder="Todas" />
        </div>
        <div>
          <label>Característica</label>
          <SearchableSelect
            options={Object.keys(CARACTERISTICA_INFO).map((c) => ({ value: c, label: c }))}
            value={filtroCarac}
            onChange={setFiltroCarac}
            placeholder="Todas"
          />
        </div>
        <button disabled={!!progresso} onClick={() => abrir(filtroTime ?? times[0]?.id ?? '', null)}>+ Novo Jogador</button>
      </div>

      <div className="flex wrap" style={{ gap: '0.5rem', marginBottom: '0.75rem', alignItems: 'center' }}>
        <strong className="muted" style={{ fontSize: '0.84rem' }}>{filtrados.length} jogador(es)</strong>
        <div className="flex wrap" style={{ gap: '0.4rem', marginLeft: 'auto' }}>
          <button className="secondary" disabled={!!progresso} onClick={gerarTodos}>⚙️ Gerar todos os jogadores</button>
          <button className="ghost text-danger" disabled={!!progresso} onClick={() => {
            if (confirm('Remover TODOS os jogadores de TODOS os times? Os times são mantidos.')) removerTodosJogadores();
          }}>🗑️ Remover todos os jogadores</button>
        </div>
      </div>

      {progresso && (
        <div style={{ marginBottom: '0.75rem' }}>
          <div className="flex between" style={{ fontSize: '0.78rem', marginBottom: '0.25rem' }}>
            <span className="muted">Gerando elencos… {progresso.feito}/{progresso.total} times</span>
            <strong>{pct}%</strong>
          </div>
          <div style={{ height: 10, background: 'var(--bg)', borderRadius: 5, overflow: 'hidden' }}>
            <div style={{ width: `${pct}%`, height: '100%', background: 'var(--primary)', transition: 'width 0.2s' }} />
          </div>
        </div>
      )}

      <div style={{ overflowX: 'auto' }}>
        <table className="data-table">
          <thead>
            <tr>
              <th className="sortable" onClick={() => toggleSort('posicao')}>Pos{seta('posicao')}</th>
              <th className="sortable" onClick={() => toggleSort('nome')}>Nome{seta('nome')}</th>
              <th className="sortable" onClick={() => toggleSort('overall')}>Overall{seta('overall')}</th>
              <th className="sortable" onClick={() => toggleSort('idade')}>Idade{seta('idade')}</th>
              <th>Característica</th>
              <th className="sortable" onClick={() => toggleSort('time')}>Time{seta('time')}</th>
            </tr>
          </thead>
          <tbody>
            {pagina.map((j) => {
              const nac = j.nacionalidadeId ? paisesPorId.get(j.nacionalidadeId) : null;
              return (
                <tr key={j.id} style={{ cursor: 'pointer' }} onClick={() => abrir(j.timeId, j.id)}>
                  <td><span className={`tag pos-${j.posicao}`}>{j.posicao}</span></td>
                  <td>
                    <div className="flex col" style={{ alignItems: 'flex-start', gap: '0.1rem' }}>
                      <div className="flex" style={{ gap: '0.2rem', alignItems: 'center' }}>
                        <strong>{j.nome}</strong><EstrelatoBadge j={j} />
                      </div>
                      {nac && (
                        <span className="flex" style={{ gap: '0.25rem', alignItems: 'center', fontSize: '0.72rem', color: 'var(--muted)' }}>
                          {nac.bandeiraUrl && (
                            <img
                              src={nac.bandeiraUrl}
                              alt=""
                              style={{ width: 16, height: 11, objectFit: 'cover', borderRadius: 1 }}
                              onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                            />
                          )}
                          {nac.nome}
                        </span>
                      )}
                    </div>
                  </td>
                  <td><OverallBadge value={j.habilidade} size="sm" /></td>
                  <td>{j.idade}</td>
                  <td>{j.caracteristica ? `${CARACTERISTICA_INFO[j.caracteristica].icone} ${j.caracteristica}` : <span className="muted">—</span>}</td>
                  <td>{j.timeNome}</td>
                </tr>
              );
            })}
            {filtrados.length === 0 && (
              <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--muted)', padding: '2rem' }}>Nenhum jogador encontrado.</td></tr>
            )}
          </tbody>
        </table>
        <Paginacao total={filtrados.length} page={page} pageSize={100} onPage={setPage} />
      </div>

      <JogadorFormModal open={modalOpen} onClose={() => setModalOpen(false)} timeId={modalTimeId} jogadorId={modalJogadorId} />
    </div>
  );
}
