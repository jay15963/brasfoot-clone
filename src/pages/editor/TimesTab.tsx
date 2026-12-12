import { useEffect, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useDatabaseStore } from '../../store/database';
import { Paginacao } from '../../components/Paginacao';
import { Escudo } from '../../components/Escudo';
import { OverallBadge } from '../../components/viz';
import { formatMoney } from '../../lib/format';
import { SearchableSelect } from '../../components/SearchableSelect';
import { TimeFormModal } from './TimeFormModal';
import { CategoriaTree } from './CategoriaTree';
import { VisaoToggle, type Visao } from './VisaoToggle';

type SortKey = 'nome' | 'overall' | 'pais' | 'estado' | 'jogadores';
type SortDir = 'asc' | 'desc';

export function TimesTab() {
  const { times, paises, estados, deleteTime } = useDatabaseStore(useShallow((s) => ({ times: s.times, paises: s.paises, estados: s.estados, deleteTime: s.deleteTime })));
  const [busca, setBusca] = useState('');
  const [visao, setVisao] = useState<Visao>('padrao');
  const [filtroPais, setFiltroPais] = useState<string | null>(null);
  const [filtroEstado, setFiltroEstado] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>('overall');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [modalTimeId, setModalTimeId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const paisesPorId = useMemo(() => new Map(paises.map((p) => [p.id, p])), [paises]);
  const estadosPorId = useMemo(() => new Map(estados.map((e) => [e.id, e])), [estados]);

  function toggleSort(k: SortKey) {
    if (sortKey === k) setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
    else { setSortKey(k); setSortDir(k === 'nome' ? 'asc' : 'desc'); }
  }

  const filtrados = useMemo(() => {
    let arr = times.filter((t) => {
      if (busca && !`${t.nome} ${t.apelido} ${t.cidade}`.toLowerCase().includes(busca.toLowerCase())) return false;
      if (filtroPais && t.paisId !== filtroPais) return false;
      if (filtroEstado && t.estadoId !== filtroEstado) return false;
      return true;
    });
    arr = [...arr].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'nome') cmp = a.nome.localeCompare(b.nome);
      else if (sortKey === 'overall') cmp = a.overall - b.overall;
      else if (sortKey === 'jogadores') cmp = a.jogadores.length - b.jogadores.length;
      else if (sortKey === 'pais') cmp = (paisesPorId.get(a.paisId ?? '')?.nome ?? '').localeCompare(paisesPorId.get(b.paisId ?? '')?.nome ?? '');
      else if (sortKey === 'estado') cmp = (estadosPorId.get(a.estadoId ?? '')?.nome ?? '').localeCompare(estadosPorId.get(b.estadoId ?? '')?.nome ?? '');
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return arr;
  }, [times, busca, filtroPais, filtroEstado, sortKey, sortDir, paisesPorId, estadosPorId]);

  const setaSort = (k: SortKey) => sortKey === k ? (sortDir === 'asc' ? ' ▲' : ' ▼') : '';

  const estadosDisponiveis = filtroPais ? estados.filter((e) => e.paisId === filtroPais) : estados;

  const [page, setPage] = useState(0);
  useEffect(() => setPage(0), [busca, filtroPais, filtroEstado, sortKey, sortDir, visao]);
  const pagina = filtrados.slice(page * 100, page * 100 + 100);

  return (
    <div>
      <div className="filter-bar">
        <div style={{ flex: 1 }}>
          <label>Buscar</label>
          <input placeholder="Nome, apelido ou cidade..." value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        <div>
          <label>País</label>
          <SearchableSelect
            options={paises.map((p) => ({ value: p.id, label: p.nome, hint: p.continente }))}
            value={filtroPais}
            onChange={(v) => { setFiltroPais(v); setFiltroEstado(null); }}
            placeholder="Todos"
          />
        </div>
        <div>
          <label>Estado</label>
          <SearchableSelect
            options={estadosDisponiveis.map((e) => ({ value: e.id, label: e.nome }))}
            value={filtroEstado}
            onChange={setFiltroEstado}
            placeholder="Todos"
          />
        </div>
        <VisaoToggle visao={visao} onChange={setVisao} />
        <button onClick={() => { setModalTimeId(null); setModalOpen(true); }}>+ Novo Time</button>
      </div>

      {visao === 'categoria' ? (
        <CategoriaTree modo="times" busca={busca} onAbrir={(id) => { setModalTimeId(id); setModalOpen(true); }} />
      ) : (
      <div style={{ overflowX: 'auto' }}>
        <table className="data-table">
          <thead>
            <tr>
              <th>Escudo</th>
              <th className="sortable" onClick={() => toggleSort('nome')}>Nome{setaSort('nome')}</th>
              <th>Apelido</th>
              <th className="sortable" onClick={() => toggleSort('overall')}>Overall{setaSort('overall')}</th>
              <th className="sortable" onClick={() => toggleSort('pais')}>País{setaSort('pais')}</th>
              <th className="sortable" onClick={() => toggleSort('estado')}>Estado{setaSort('estado')}</th>
              <th>Cidade</th>
              <th className="sortable" onClick={() => toggleSort('jogadores')}>Jogadores{setaSort('jogadores')}</th>
              <th>Saldo</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {pagina.map((t) => (
              <tr key={t.id} onClick={() => { setModalTimeId(t.id); setModalOpen(true); }}>
                <td><Escudo src={t.escudo} nome={t.nome} cor1={t.corPrimaria} cor2={t.corSecundaria} /></td>
                <td><strong>{t.nome}</strong></td>
                <td>{t.apelido}</td>
                <td><OverallBadge value={t.overall} size="sm" /></td>
                <td>{paisesPorId.get(t.paisId ?? '')?.nome ?? '—'}</td>
                <td>{estadosPorId.get(t.estadoId ?? '')?.nome ?? '—'}</td>
                <td>{t.cidade || '—'}</td>
                <td>{t.jogadores.length}</td>
                <td>{formatMoney(t.saldo)}</td>
                <td onClick={(e) => e.stopPropagation()}>
                  <button
                    className="danger"
                    style={{ padding: '0.25rem 0.5rem' }}
                    onClick={() => {
                      if (confirm(`Deletar ${t.nome}?`)) deleteTime(t.id);
                    }}
                  >🗑️</button>
                </td>
              </tr>
            ))}
            {filtrados.length === 0 && (
              <tr><td colSpan={10} style={{ textAlign: 'center', color: 'var(--muted)', padding: '2rem' }}>Nenhum time encontrado.</td></tr>
            )}
          </tbody>
        </table>
        <Paginacao total={filtrados.length} page={page} pageSize={100} onPage={setPage} />
      </div>
      )}

      <TimeFormModal open={modalOpen} onClose={() => setModalOpen(false)} timeId={modalTimeId} />
    </div>
  );
}
