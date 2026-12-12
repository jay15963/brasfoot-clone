import { useEffect, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useDatabaseStore } from '../../store/database';
import { Modal } from '../../components/Modal';
import { Paginacao } from '../../components/Paginacao';
import { SearchableSelect } from '../../components/SearchableSelect';
import { CONTINENTES, type Continente, type Jogador } from '../../types/domain';
import { CULTURAS, FAMILIAS_CULTURAIS, culturaDe, sugerirCultura } from '../../data/culturas';
import { CategoriaTree } from './CategoriaTree';
import { VisaoToggle, type Visao } from './VisaoToggle';
import { OverallBadge } from '../../components/viz';
import { EstrelatoBadge } from '../../components/StatusJogador';

type SortKey = 'nome' | 'continente' | 'overall' | 'cultura' | 'estados' | 'times' | 'ligas' | 'jogadores';
type SortDir = 'asc' | 'desc';

/** Opções do dropdown de cultura (com a família no rótulo, para a busca achar pelos dois). */
const OPCOES_CULTURA = CULTURAS.map((c) => {
  const familia = FAMILIAS_CULTURAIS.find((f) => f.id === c.familiaId)?.nome ?? c.familiaId;
  return { value: c.id, label: `${c.nome} · ${familia}` };
});

export function PaisesTab() {
  const { paises, estados, times, ligas, agentesLivres, addPais, updatePais, deletePais } = useDatabaseStore(useShallow((s) => ({ paises: s.paises, estados: s.estados, times: s.times, ligas: s.ligas, agentesLivres: s.agentesLivres, addPais: s.addPais, updatePais: s.updatePais, deletePais: s.deletePais })));
  const [busca, setBusca] = useState('');
  const [visao, setVisao] = useState<Visao>('padrao');
  const [filtroContinente, setFiltroContinente] = useState<Continente | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>('overall');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [novo, setNovo] = useState(false);
  const [novoNome, setNovoNome] = useState('');
  const [novoCont, setNovoCont] = useState<Continente>('América do Sul');
  const [novoOverall, setNovoOverall] = useState(60);
  const [novaCultura, setNovaCultura] = useState<string | null>(null);
  const [novaBandeira, setNovaBandeira] = useState('');
  const [editarPaisId, setEditarPaisId] = useState<string | null>(null);

  const stats = useMemo(() => {
    const m = new Map<string, { estados: number; times: number; ligas: number; jogadores: number }>();
    paises.forEach((p) => m.set(p.id, { estados: 0, times: 0, ligas: 0, jogadores: 0 }));
    estados.forEach((e) => { const s = m.get(e.paisId); if (s) s.estados++; });
    times.forEach((t) => {
      if (t.paisId) {
        const s = m.get(t.paisId);
        if (s) s.times++;
      }
      t.jogadores.forEach((j) => {
        const nacId = j.nacionalidadeId ?? t.paisId;
        if (nacId) {
          const s = m.get(nacId);
          if (s) s.jogadores++;
        }
      });
    });
    agentesLivres.forEach((j) => {
      if (j.nacionalidadeId) {
        const s = m.get(j.nacionalidadeId);
        if (s) s.jogadores++;
      }
    });
    ligas.forEach((l) => { if (l.paisId) { const s = m.get(l.paisId); if (s) s.ligas++; } });
    return m;
  }, [paises, estados, times, ligas, agentesLivres]);

  function toggleSort(k: SortKey) {
    if (sortKey === k) setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
    else { setSortKey(k); setSortDir(k === 'nome' || k === 'continente' || k === 'cultura' ? 'asc' : 'desc'); }
  }

  const filtrados = useMemo(() => {
    let arr = paises.filter((p) => {
      if (busca && !p.nome.toLowerCase().includes(busca.toLowerCase())) return false;
      if (filtroContinente && p.continente !== filtroContinente) return false;
      return true;
    });
    arr = [...arr].sort((a, b) => {
      const sa = stats.get(a.id) ?? { estados: 0, times: 0, ligas: 0, jogadores: 0 };
      const sb = stats.get(b.id) ?? { estados: 0, times: 0, ligas: 0, jogadores: 0 };
      let cmp = 0;
      if (sortKey === 'nome') cmp = a.nome.localeCompare(b.nome);
      else if (sortKey === 'continente') cmp = a.continente.localeCompare(b.continente);
      else if (sortKey === 'overall') cmp = (a.overall ?? 0) - (b.overall ?? 0);
      else if (sortKey === 'cultura') cmp = culturaDe(a.culturaId).nome.localeCompare(culturaDe(b.culturaId).nome);
      else if (sortKey === 'estados') cmp = sa.estados - sb.estados;
      else if (sortKey === 'times') cmp = sa.times - sb.times;
      else if (sortKey === 'ligas') cmp = sa.ligas - sb.ligas;
      else if (sortKey === 'jogadores') cmp = sa.jogadores - sb.jogadores;
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return arr;
  }, [paises, busca, filtroContinente, sortKey, sortDir, stats]);

  const setaSort = (k: SortKey) => sortKey === k ? (sortDir === 'asc' ? ' ▲' : ' ▼') : '';

  const [page, setPage] = useState(0);
  useEffect(() => setPage(0), [busca, filtroContinente, sortKey, sortDir, visao]);
  const pagina = filtrados.slice(page * 100, page * 100 + 100);

  function criar() {
    if (!novoNome.trim()) return;
    addPais(novoNome.trim(), novoCont, {
      overall: novoOverall,
      culturaId: novaCultura ?? undefined, // ausente → addPais sugere pelo nome/continente
      bandeiraUrl: novaBandeira.trim() || undefined,
    });
    setNovoNome('');
    setNovaCultura(null);
    setNovaBandeira('');
    setNovoOverall(60);
    setNovo(false);
  }

  // Sugestão viva de cultura enquanto digita o nome (só informativa; o usuário pode trocar).
  const culturaSugerida = novoNome.trim() ? sugerirCultura(novoNome, novoCont) : null;

  return (
    <div>
      <div className="filter-bar">
        <div style={{ flex: 1 }}>
          <label>Buscar</label>
          <input placeholder="Nome do país..." value={busca} onChange={(e) => setBusca(e.target.value)} />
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
        <VisaoToggle visao={visao} onChange={setVisao} />
        <button onClick={() => setNovo(true)}>+ Novo País</button>
      </div>

      {visao === 'categoria' ? (
        <CategoriaTree modo="paises" busca={busca} onAbrir={(id) => setEditarPaisId(id)} />
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th className="sortable" onClick={() => toggleSort('nome')}>Nome{setaSort('nome')}</th>
                <th className="sortable" onClick={() => toggleSort('continente')}>Continente{setaSort('continente')}</th>
                <th className="sortable" onClick={() => toggleSort('overall')}>Overall{setaSort('overall')}</th>
                <th className="sortable" onClick={() => toggleSort('cultura')}>Cultura{setaSort('cultura')}</th>
                <th className="sortable" onClick={() => toggleSort('estados')}>Estados{setaSort('estados')}</th>
                <th className="sortable" onClick={() => toggleSort('times')}>Times{setaSort('times')}</th>
                <th className="sortable" onClick={() => toggleSort('ligas')}>Ligas{setaSort('ligas')}</th>
                <th className="sortable" onClick={() => toggleSort('jogadores')}>Jogadores{setaSort('jogadores')}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {pagina.map((p) => {
                const s = stats.get(p.id) ?? { estados: 0, times: 0, ligas: 0, jogadores: 0 };
                return (
                  <tr key={p.id} style={{ cursor: 'pointer' }} onClick={() => setEditarPaisId(p.id)}>
                    <td>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                        {p.bandeiraUrl && (
                          <img
                            src={p.bandeiraUrl}
                            alt=""
                            style={{ width: 22, height: 15, objectFit: 'cover', borderRadius: 2, flexShrink: 0 }}
                            onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                          />
                        )}
                        <strong>{p.nome}</strong>
                      </span>
                    </td>
                    <td>{p.continente}</td>
                    <td>{p.overall ?? '—'}</td>
                    <td>{culturaDe(p.culturaId).nome}</td>
                    <td>{s.estados}</td>
                    <td>{s.times}</td>
                    <td>{s.ligas}</td>
                    <td>{s.jogadores}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <button
                        className="danger"
                        style={{ padding: '0.25rem 0.5rem' }}
                        onClick={() => {
                          const msg = s.times + s.ligas > 0
                            ? `Deletar ${p.nome}? ${s.times} time(s) e ${s.ligas} liga(s) ficarão sem país.`
                            : `Deletar ${p.nome}?`;
                          if (confirm(msg)) deletePais(p.id);
                        }}
                      >🗑️</button>
                    </td>
                  </tr>
                );
              })}
              {filtrados.length === 0 && (
                <tr><td colSpan={8} style={{ textAlign: 'center', color: 'var(--muted)', padding: '2rem' }}>
                  Nenhum país encontrado.
                </td></tr>
              )}
            </tbody>
          </table>
          <Paginacao total={filtrados.length} page={page} pageSize={100} onPage={setPage} />
        </div>
      )}

      <Modal open={novo} onClose={() => setNovo(false)} title="Novo País" size="md">
        <div className="form-grid">
          <div>
            <label>Nome</label>
            <input value={novoNome} onChange={(e) => setNovoNome(e.target.value)} autoFocus />
          </div>
          <div>
            <label>Continente</label>
            <select value={novoCont} onChange={(e) => setNovoCont(e.target.value as Continente)}>
              {CONTINENTES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label>Overall (representatividade)</label>
            <input
              type="number" min={1} max={100} value={novoOverall}
              onChange={(e) => setNovoOverall(Math.max(1, Math.min(100, Number(e.target.value) || 0)))}
            />
          </div>
          <div>
            <label>Cultura (nomes dos jogadores)</label>
            <SearchableSelect
              options={OPCOES_CULTURA}
              value={novaCultura}
              onChange={(v) => setNovaCultura(v)}
              placeholder={culturaSugerida ? `Automática: ${culturaDe(culturaSugerida).nome}` : 'Automática pelo nome/continente'}
            />
          </div>
        </div>
        <label style={{ marginTop: '0.75rem' }}>URL da bandeira (opcional)</label>
        <input
          placeholder="https://..."
          value={novaBandeira}
          onChange={(e) => setNovaBandeira(e.target.value)}
        />
        <div className="flex" style={{ justifyContent: 'flex-end', marginTop: '1rem' }}>
          <button className="ghost" onClick={() => setNovo(false)}>Cancelar</button>
          <button onClick={criar}>Registrar</button>
        </div>
      </Modal>

      <PaisEditarModal
        paisId={editarPaisId}
        onClose={() => setEditarPaisId(null)}
        onUpdate={updatePais}
      />
    </div>
  );
}

function PaisEditarModal({
  paisId,
  onClose,
  onUpdate,
}: {
  paisId: string | null;
  onClose: () => void;
  onUpdate: (id: string, patch: Partial<{ nome: string; continente: Continente; overall: number; culturaId: string; bandeiraUrl: string }>) => void;
}) {
  const { paises, estados, times, agentesLivres, addEstado, deleteEstado } = useDatabaseStore(useShallow((s) => ({ paises: s.paises, estados: s.estados, times: s.times, agentesLivres: s.agentesLivres, addEstado: s.addEstado, deleteEstado: s.deleteEstado })));
  const [subAba, setSubAba] = useState<'info' | 'jogadores'>('info');
  const [novoEstado, setNovoEstado] = useState('');
  const [filtroPos, setFiltroPos] = useState<'TODOS' | 'GOL' | 'ZAG' | 'LAT' | 'MEI' | 'ATA'>('TODOS');

  useEffect(() => {
    setSubAba('info');
    setFiltroPos('TODOS');
  }, [paisId]);

  const pais = paisId ? paises.find((p) => p.id === paisId) : null;

  const jogadoresNacionais = useMemo(() => {
    if (!pais) return [];
    const list: (Jogador & { timeNome: string })[] = [];
    times.forEach((t) => {
      t.jogadores.forEach((j) => {
        const nacId = j.nacionalidadeId ?? t.paisId;
        if (nacId === pais.id) {
          list.push({ ...j, timeNome: t.nome });
        }
      });
    });
    agentesLivres.forEach((j) => {
      if (j.nacionalidadeId === pais.id) {
        list.push({ ...j, timeNome: 'Agente Livre' });
      }
    });
    return list;
  }, [pais, times, agentesLivres]);

  const jogadoresFiltrados = useMemo(() => {
    let filtered = [...jogadoresNacionais];
    if (filtroPos !== 'TODOS') {
      filtered = filtered.filter((j) => {
        if (filtroPos === 'ZAG' || filtroPos === 'LAT') return j.posicao === 'ZAG' || j.posicao === 'LAT';
        return j.posicao === filtroPos;
      });
    }
    return filtered.sort((a, b) => b.habilidade - a.habilidade);
  }, [jogadoresNacionais, filtroPos]);

  if (!pais) return null;
  const estadosDoPais = estados.filter((e) => e.paisId === pais.id).sort((a, b) => a.nome.localeCompare(b.nome));

  return (
    <Modal open={!!paisId} onClose={onClose} title={`Editar: ${pais.nome}`} size={subAba === 'jogadores' ? 'lg' : 'md'}>
      <div className="subtabs" style={{ marginBottom: '1rem' }}>
        <button className={subAba === 'info' ? 'active' : ''} onClick={() => setSubAba('info')}>ℹ️ Informações & Estados</button>
        <button className={subAba === 'jogadores' ? 'active' : ''} onClick={() => setSubAba('jogadores')}>👥 Jogadores ({jogadoresNacionais.length})</button>
      </div>

      {subAba === 'info' ? (
        <>
          <div className="form-grid">
            <div>
              <label>Nome</label>
              <input value={pais.nome} onChange={(e) => onUpdate(pais.id, { nome: e.target.value })} />
            </div>
            <div>
              <label>Continente</label>
              <select value={pais.continente} onChange={(e) => onUpdate(pais.id, { continente: e.target.value as Continente })}>
                {CONTINENTES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label>Overall (representatividade)</label>
              <input
                type="number" min={1} max={100} value={pais.overall ?? 60}
                onChange={(e) => onUpdate(pais.id, { overall: Math.max(1, Math.min(100, Number(e.target.value) || 0)) })}
              />
            </div>
            <div>
              <label>Cultura (nomes dos jogadores)</label>
              <SearchableSelect
                options={OPCOES_CULTURA}
                value={pais.culturaId ?? null}
                onChange={(v) => { if (v) onUpdate(pais.id, { culturaId: v }); }}
                placeholder="Selecionar cultura..."
              />
            </div>
          </div>
          <label style={{ marginTop: '0.75rem' }}>URL da bandeira (opcional)</label>
          <div className="flex" style={{ alignItems: 'center', gap: '0.5rem', marginBottom: '1.5rem' }}>
            <input
              placeholder="https://..."
              value={pais.bandeiraUrl ?? ''}
              onChange={(e) => onUpdate(pais.id, { bandeiraUrl: e.target.value })}
              style={{ flex: 1 }}
            />
            {pais.bandeiraUrl && (
              <img
                src={pais.bandeiraUrl}
                alt="bandeira"
                style={{ width: 33, height: 22, objectFit: 'cover', borderRadius: 3, flexShrink: 0 }}
                onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
              />
            )}
          </div>

          <h3>Estados ({estadosDoPais.length})</h3>
          <div className="flex" style={{ marginBottom: '0.5rem' }}>
            <input
              placeholder="Nome do novo estado..."
              value={novoEstado}
              onChange={(e) => setNovoEstado(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && novoEstado.trim()) {
                  addEstado(pais.id, novoEstado.trim());
                  setNovoEstado('');
                }
              }}
            />
            <button onClick={() => {
              if (!novoEstado.trim()) return;
              addEstado(pais.id, novoEstado.trim());
              setNovoEstado('');
            }}>+ Adicionar</button>
          </div>

          <table className="data-table">
            <thead><tr><th>Nome</th><th></th></tr></thead>
            <tbody>
              {estadosDoPais.map((e) => (
                <tr key={e.id}>
                  <td>{e.nome}</td>
                  <td>
                    <button
                      className="danger"
                      style={{ padding: '0.2rem 0.5rem' }}
                      onClick={() => {
                        if (confirm(`Deletar estado ${e.nome}?`)) deleteEstado(e.id);
                      }}
                    >🗑️</button>
                  </td>
                </tr>
              ))}
              {estadosDoPais.length === 0 && (
                <tr><td colSpan={2} style={{ textAlign: 'center', color: 'var(--muted)', padding: '1rem' }}>
                  Nenhum estado registrado.
                </td></tr>
              )}
            </tbody>
          </table>
        </>
      ) : (
        <>
          <div className="flex" style={{ marginBottom: '1rem', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <label style={{ margin: 0, fontWeight: 700, fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Filtro de Posição:</label>
            <select value={filtroPos} onChange={(e) => setFiltroPos(e.target.value as any)} style={{ width: 'auto', padding: '0.3rem 0.6rem', fontSize: '0.8rem' }}>
              <option value="TODOS">Todas as Posições</option>
              <option value="GOL">Goleiro (GOL)</option>
              <option value="ZAG">Zagueiro (ZAG)</option>
              <option value="LAT">Lateral (LAT)</option>
              <option value="MEI">Meia (MEI)</option>
              <option value="ATA">Atacante (ATA)</option>
            </select>
          </div>

          <div style={{ overflowY: 'auto', overflowX: 'auto', maxHeight: '420px', border: '1px solid var(--border)', borderRadius: 'var(--radius)' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Pos</th>
                  <th>Nome</th>
                  <th style={{ textAlign: 'center' }}>OVR</th>
                  <th>Idade</th>
                  <th>Time Atual</th>
                </tr>
              </thead>
              <tbody>
                {jogadoresFiltrados.map((j) => (
                  <tr key={j.id}>
                    <td><span className={`tag pos-${j.posicao}`}>{j.posicao}</span></td>
                    <td><strong>{j.nome}</strong><EstrelatoBadge j={j} /></td>
                    <td style={{ textAlign: 'center' }}><OverallBadge value={j.habilidade} size="sm" /></td>
                    <td>{j.idade} anos</td>
                    <td className="muted">{j.timeNome}</td>
                  </tr>
                ))}
                {jogadoresFiltrados.length === 0 && (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', color: 'var(--muted)', padding: '2.5rem' }}>
                      Nenhum jogador desta nacionalidade encontrado para o filtro selecionado.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Modal>
  );
}
