import { useEffect, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useDatabaseStore } from '../../store/database';
import { Paginacao } from '../../components/Paginacao';
import { SearchableSelect } from '../../components/SearchableSelect';
import { TAMANHOS_LIGA, CONTINENTES, type TamanhoLiga, type Continente } from '../../types/domain';
import { LigaFormModal } from './LigaFormModal';
import { LigaEditorModal } from './LigaEditorModal';
import { CategoriaTree } from './CategoriaTree';
import { VisaoToggle, type Visao } from './VisaoToggle';

type SortKey = 'nome' | 'nivel' | 'divisao' | 'tamanho' | 'times' | 'pais';
type SortDir = 'asc' | 'desc';

export function LigasTab() {
  const { ligas, paises, deleteLiga } = useDatabaseStore(useShallow((s) => ({ ligas: s.ligas, paises: s.paises, deleteLiga: s.deleteLiga })));
  const [busca, setBusca] = useState('');
  const [visao, setVisao] = useState<Visao>('padrao');
  const [filtroTamanho, setFiltroTamanho] = useState<TamanhoLiga | null>(null);
  const [filtroContinente, setFiltroContinente] = useState<Continente | null>(null);
  const [filtroPais, setFiltroPais] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>('nivel');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [novoModal, setNovoModal] = useState(false);
  const [editLigaId, setEditLigaId] = useState<string | null>(null);

  const paisesPorId = useMemo(() => new Map(paises.map((p) => [p.id, p])), [paises]);

  function toggleSort(k: SortKey) {
    if (sortKey === k) setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
    else { setSortKey(k); setSortDir('asc'); }
  }

  const filtradas = useMemo(() => {
    let arr = ligas.filter((l) => {
      if (busca && !l.nome.toLowerCase().includes(busca.toLowerCase())) return false;
      if (filtroTamanho && l.tamanho !== filtroTamanho) return false;
      if (filtroContinente) {
        const matches = l.continente === filtroContinente || (l.continentes ?? []).includes(filtroContinente);
        if (!matches) return false;
      }
      if (filtroPais && l.paisId !== filtroPais) return false;
      return true;
    });
    arr = [...arr].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'nome') cmp = a.nome.localeCompare(b.nome);
      else if (sortKey === 'nivel') cmp = a.nivel - b.nivel;
      else if (sortKey === 'divisao') cmp = a.divisao - b.divisao;
      else if (sortKey === 'tamanho') cmp = a.tamanho.localeCompare(b.tamanho);
      else if (sortKey === 'times') cmp = a.timesIds.length - b.timesIds.length;
      else if (sortKey === 'pais') cmp = (paisesPorId.get(a.paisId ?? '')?.nome ?? '').localeCompare(paisesPorId.get(b.paisId ?? '')?.nome ?? '');
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return arr;
  }, [ligas, busca, filtroTamanho, filtroContinente, filtroPais, sortKey, sortDir, paisesPorId]);

  const setaSort = (k: SortKey) => sortKey === k ? (sortDir === 'asc' ? ' ▲' : ' ▼') : '';

  const [page, setPage] = useState(0);
  useEffect(() => setPage(0), [busca, filtroTamanho, filtroContinente, filtroPais, sortKey, sortDir, visao]);
  const pagina = filtradas.slice(page * 100, page * 100 + 100);

  return (
    <div>
      <div className="filter-bar">
        <div style={{ flex: 1 }}>
          <label>Buscar</label>
          <input placeholder="Nome da competição..." value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        <div>
          <label>Tamanho</label>
          <SearchableSelect
            options={TAMANHOS_LIGA.map((t) => ({ value: t, label: t }))}
            value={filtroTamanho}
            onChange={(v) => setFiltroTamanho(v as TamanhoLiga | null)}
            placeholder="Todos"
          />
        </div>
        <div>
          <label>Continente</label>
          <SearchableSelect
            options={CONTINENTES.map((c) => ({ value: c, label: c }))}
            value={filtroContinente}
            onChange={(v) => setFiltroContinente(v as Continente | null)}
            placeholder="Todos"
          />
        </div>
        <div>
          <label>País</label>
          <SearchableSelect
            options={paises.map((p) => ({ value: p.id, label: p.nome }))}
            value={filtroPais}
            onChange={setFiltroPais}
            placeholder="Todos"
          />
        </div>
        <VisaoToggle visao={visao} onChange={setVisao} />
        <button onClick={() => setNovoModal(true)}>+ Nova Competição</button>
      </div>

      {visao === 'categoria' ? (
        <CategoriaTree modo="ligas" busca={busca} onAbrir={(id) => setEditLigaId(id)} />
      ) : (
      <div style={{ overflowX: 'auto' }}>
        <table className="data-table">
          <thead>
            <tr>
              <th className="sortable" onClick={() => toggleSort('nome')}>Nome{setaSort('nome')}</th>
              <th className="sortable" onClick={() => toggleSort('nivel')}>Nível{setaSort('nivel')}</th>
              <th className="sortable" onClick={() => toggleSort('divisao')}>Div.{setaSort('divisao')}</th>
              <th className="sortable" onClick={() => toggleSort('tamanho')}>Tamanho{setaSort('tamanho')}</th>
              <th>Escopo</th>
              <th className="sortable" onClick={() => toggleSort('pais')}>País{setaSort('pais')}</th>
              <th className="sortable" onClick={() => toggleSort('times')}>Times{setaSort('times')}</th>
              <th>Zonas</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {pagina.map((l) => {
              const pais = paisesPorId.get(l.paisId ?? '');
              let escopo = '';
              if (l.tamanho === 'Mundial') escopo = '🌍 Mundial';
              else if (l.tamanho === 'Intercontinental') escopo = (l.continentes ?? []).join(', ') || '—';
              else if (l.tamanho === 'Continental') escopo = l.continente ?? '—';
              else if (l.tamanho === 'Estadual') escopo = pais?.nome ?? '—';
              else escopo = pais?.nome ?? '—';
              return (
                <tr key={l.id} onClick={() => setEditLigaId(l.id)}>
                  <td><strong>{l.nome}</strong></td>
                  <td><span className="tag-zona" style={{ background: 'var(--primary-dark)' }}>N{l.nivel}</span></td>
                  <td>{l.divisao}</td>
                  <td>{l.tamanho}</td>
                  <td className="muted">{escopo}</td>
                  <td>{pais?.nome ?? '—'}</td>
                  <td>{(l.timesIds ?? []).length}</td>
                  <td>{(l.zonasClassificacao ?? []).length}</td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <button
                      className="danger"
                      style={{ padding: '0.25rem 0.5rem' }}
                      onClick={() => {
                        if (confirm(`Deletar ${l.nome}?`)) deleteLiga(l.id);
                      }}
                    >🗑️</button>
                  </td>
                </tr>
              );
            })}
            {filtradas.length === 0 && (
              <tr><td colSpan={9} style={{ textAlign: 'center', color: 'var(--muted)', padding: '2rem' }}>
                Nenhuma competição encontrada.
              </td></tr>
            )}
          </tbody>
        </table>
        <Paginacao total={filtradas.length} page={page} pageSize={100} onPage={setPage} />
      </div>
      )}

      <LigaFormModal
        open={novoModal}
        onClose={() => setNovoModal(false)}
        onCreated={(id) => setEditLigaId(id)}
      />
      <LigaEditorModal
        open={!!editLigaId}
        onClose={() => setEditLigaId(null)}
        ligaId={editLigaId}
      />
    </div>
  );
}
