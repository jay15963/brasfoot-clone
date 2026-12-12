import { useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useDatabaseStore } from '../store/database';
import { Escudo } from './Escudo';
import { CONTINENTES, type Time } from '../types/domain';

type Pasta = { key: string; nome: string; icone: string; filhos: Pasta[]; times: Time[] };

function totalDe(p: Pasta): number {
  return p.times.length + p.filhos.reduce((s, f) => s + totalDe(f), 0);
}

/**
 * Seletor de TIMES em árvore colapsável (Mundo → Continente → País → Estado), com busca. Ao clicar
 * num time chama `onSelect(timeId)`. Reaproveita o layout de pastas do editor, mas só para seleção.
 */
export function ArvoreTimes({
  selecionado,
  onSelect,
  paisPreferido,
}: {
  selecionado: string | null;
  onSelect: (id: string) => void;
  /** País da nacionalidade — sua pasta abre por padrão. */
  paisPreferido?: string | null;
}) {
  const { paises, estados, times } = useDatabaseStore(useShallow((s) => ({ paises: s.paises, estados: s.estados, times: s.times })));
  const [busca, setBusca] = useState('');
  const [expandido, setExpandido] = useState<Set<string>>(() => new Set(['mundo']));

  const buscaLower = busca.trim().toLowerCase();
  const casa = (t: Time) => !buscaLower || `${t.nome} ${t.apelido} ${t.cidade}`.toLowerCase().includes(buscaLower);

  const arvore = useMemo<Pasta>(() => {
    const estadosPorPais = new Map<string, typeof estados>();
    estados.forEach((e) => { (estadosPorPais.get(e.paisId) ?? estadosPorPais.set(e.paisId, []).get(e.paisId)!).push(e); });
    const paisesPorCont = new Map<string, typeof paises>();
    paises.forEach((p) => { (paisesPorCont.get(p.continente) ?? paisesPorCont.set(p.continente, []).get(p.continente)!).push(p); });

    const construirEstado = (id: string, nome: string): Pasta => ({
      key: `est-${id}`, nome, icone: '📂', filhos: [],
      times: times.filter((t) => t.estadoId === id && casa(t)).sort((a, b) => b.overall - a.overall),
    });
    const construirPais = (id: string, nome: string): Pasta => {
      const ests = (estadosPorPais.get(id) ?? []).slice().sort((a, b) => a.nome.localeCompare(b.nome));
      return {
        key: `pais-${id}`, nome, icone: '🏳️', filhos: ests.map((e) => construirEstado(e.id, e.nome)),
        times: times.filter((t) => t.paisId === id && !t.estadoId && casa(t)).sort((a, b) => b.overall - a.overall),
      };
    };
    const construirCont = (cont: string): Pasta => {
      const ps = (paisesPorCont.get(cont) ?? []).slice().sort((a, b) => a.nome.localeCompare(b.nome));
      return { key: `cont-${cont}`, nome: cont, icone: '🌎', filhos: ps.map((p) => construirPais(p.id, p.nome)), times: [] };
    };
    return {
      key: 'mundo', nome: 'Mundo', icone: '🌍', filhos: CONTINENTES.map(construirCont),
      times: times.filter((t) => !t.paisId && casa(t)).sort((a, b) => b.overall - a.overall),
    };
  }, [paises, estados, times, buscaLower]);

  const expandSet = useMemo(() => {
    if (buscaLower) {
      const set = new Set<string>();
      const marcar = (p: Pasta) => { if (totalDe(p) > 0) { set.add(p.key); p.filhos.forEach(marcar); } };
      marcar(arvore);
      return set;
    }
    const set = new Set(expandido);
    if (paisPreferido) { set.add('mundo'); set.add(`pais-${paisPreferido}`); const pais = paises.find((p) => p.id === paisPreferido); if (pais) set.add(`cont-${pais.continente}`); }
    return set;
  }, [buscaLower, expandido, arvore, paisPreferido, paises]);

  const toggle = (key: string) => setExpandido((prev) => { const n = new Set(prev); n.has(key) ? n.delete(key) : n.add(key); return n; });

  function renderPasta(p: Pasta, nivel: number): React.ReactNode {
    const total = totalDe(p);
    if (p.key.startsWith('cont-') && total === 0) return null;
    if (buscaLower && total === 0) return null;
    const aberto = expandSet.has(p.key);
    return (
      <div key={p.key}>
        <div className="cat-folder" style={{ paddingLeft: 8 + nivel * 16 }} onClick={() => toggle(p.key)}>
          <span className="cat-chevron">{aberto ? '▾' : '▸'}</span>
          <span>{p.icone}</span>
          <span className="cat-folder-nome">{p.nome}</span>
          <span className="cat-count">{total}</span>
        </div>
        {aberto && (
          <div>
            {p.filhos.map((f) => renderPasta(f, nivel + 1))}
            {p.times.map((t) => (
              <div
                key={t.id}
                className={`cat-row${selecionado === t.id ? ' sel' : ''}`}
                style={{ paddingLeft: 8 + (nivel + 1) * 16 }}
                onClick={() => onSelect(t.id)}
              >
                <Escudo src={t.escudo} nome={t.nome} cor1={t.corPrimaria} cor2={t.corSecundaria} />
                <span className="cat-row-nome">{t.nome}</span>
                <span className="cat-row-sub">{t.cidade || t.apelido}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      <input
        placeholder="🔎 Buscar clube por nome..."
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        style={{ width: '100%', marginBottom: '0.6rem' }}
      />
      <div className="cat-tree" style={{ maxHeight: 560, overflowY: 'auto' }}>
        {renderPasta(arvore, 0)}
      </div>
      <style>{`
        .cat-tree { border: 1px solid var(--border); border-radius: var(--radius-sm); overflow: hidden; background: var(--surface); }
        .cat-tree .cat-folder {
          display: flex; align-items: center; gap: 0.45rem; padding: 0.4rem 0.6rem;
          cursor: pointer; user-select: none; font-size: 0.84rem; font-weight: 600;
          background: var(--surface-2); border-bottom: 1px solid var(--border-soft); color: var(--text);
        }
        .cat-tree .cat-folder:hover { background: var(--surface-hover); }
        .cat-tree .cat-chevron { width: 12px; color: var(--muted); font-size: 0.72rem; }
        .cat-tree .cat-count { margin-left: auto; font-size: 0.68rem; background: var(--surface-3); padding: 0.05rem 0.4rem; border-radius: 4px; color: var(--muted); font-weight: 700; }
        .cat-tree .cat-row { display: flex; align-items: center; gap: 0.55rem; padding: 0.32rem 0.6rem; cursor: pointer; font-size: 0.8rem; border-bottom: 1px solid var(--border-soft); }
        .cat-tree .cat-row:hover { background: var(--surface-hover); }
        .cat-tree .cat-row-nome { font-weight: 600; color: var(--text); min-width: 120px; }
        .cat-tree .cat-row-sub { color: var(--muted); font-size: 0.74rem; margin-left: auto; }
        .cat-tree .cat-row .overall-badge { margin-left: 0.4rem; }
        .cat-tree .cat-row.sel { background: var(--primary-glow); box-shadow: inset 3px 0 0 var(--primary); }
      `}</style>
    </div>
  );
}
