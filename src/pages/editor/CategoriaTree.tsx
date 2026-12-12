import { useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useDatabaseStore } from '../../store/database';
import { Escudo } from '../../components/Escudo';
import { OverallBadge } from '../../components/viz';
import { formatMoney } from '../../lib/format';
import { Modal } from '../../components/Modal';
import { CONTINENTES, type Time, type Liga, type Pais } from '../../types/domain';
import { culturaDe } from '../../data/culturas';

type Modo = 'times' | 'ligas' | 'paises';

type Pasta = {
  key: string;
  tipo: 'mundo' | 'continente' | 'pais' | 'estado';
  nome: string;
  icone: string;
  removivel: boolean; // país/estado criados pelo usuário
  refId?: string; // id do país/estado para exclusão
  filhos: Pasta[];
  itens: (Time | Liga | Pais)[];
};

/** Total de itens (recursivo) de uma pasta. */
function totalDe(p: Pasta): number {
  return p.itens.length + p.filhos.reduce((s, f) => s + totalDe(f), 0);
}

/**
 * Visualização por CATEGORIA (pastas colapsáveis): Mundo → Continente → País → Estado.
 * - Competições entram na pasta conforme o `tamanho` (Mundial/Intercontinental→Mundo,
 *   Continental→continente, Nacional→país, Estadual→estado se houver, senão país).
 * - Times entram na pasta do país (sem estado) ou do estado; nunca no continente.
 * Exclusão de pasta (só país/estado): "apenas a pasta" (move o conteúdo para o pai) ou
 * "pasta + conteúdo" (apaga os times/ligas). A pasta Mundo nunca é excluída.
 */
export function CategoriaTree({
  modo,
  busca,
  onAbrir,
}: {
  modo: Modo;
  busca: string;
  onAbrir: (id: string) => void;
}) {
  const { paises, estados, times, ligas, agentesLivres, deletePais, deleteEstado, deleteTime, deleteLiga } = useDatabaseStore(useShallow((s) => ({ paises: s.paises, estados: s.estados, times: s.times, ligas: s.ligas, agentesLivres: s.agentesLivres, deletePais: s.deletePais, deleteEstado: s.deleteEstado, deleteTime: s.deleteTime, deleteLiga: s.deleteLiga })));
  const [expandido, setExpandido] = useState<Set<string>>(() => new Set(['mundo']));
  const [pastaExcluir, setPastaExcluir] = useState<{ tipo: 'pais' | 'estado'; id: string; nome: string; nItens: number } | null>(null);

  const stats = useMemo(() => {
    if (modo !== 'paises') return new Map<string, { estados: number; times: number; ligas: number; jogadores: number }>();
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
  }, [modo, paises, estados, times, ligas, agentesLivres]);

  const toggle = (key: string) =>
    setExpandido((prev) => {
      const n = new Set(prev);
      n.has(key) ? n.delete(key) : n.add(key);
      return n;
    });

  const buscaLower = busca.trim().toLowerCase();
  const casaTime = (t: Time) => !buscaLower || `${t.nome} ${t.apelido} ${t.cidade}`.toLowerCase().includes(buscaLower);
  const casaLiga = (l: Liga) => !buscaLower || l.nome.toLowerCase().includes(buscaLower);

  const arvore = useMemo<Pasta>(() => {
    const estadosPorPais = new Map<string, typeof estados>();
    estados.forEach((e) => {
      if (!estadosPorPais.has(e.paisId)) estadosPorPais.set(e.paisId, []);
      estadosPorPais.get(e.paisId)!.push(e);
    });
    const paisesPorCont = new Map<string, typeof paises>();
    paises.forEach((p) => {
      if (!paisesPorCont.has(p.continente)) paisesPorCont.set(p.continente, []);
      paisesPorCont.get(p.continente)!.push(p);
    });

    const construirEstado = (estadoId: string, nome: string): Pasta => {
      const itens =
        modo === 'times'
          ? times.filter((t) => t.estadoId === estadoId && casaTime(t))
          : ligas.filter((l) => l.tamanho === 'Estadual' && l.estadoId === estadoId && casaLiga(l));
      return { key: `est-${estadoId}`, tipo: 'estado', nome, icone: '📂', removivel: true, refId: estadoId, filhos: [], itens };
    };

    const construirPais = (paisId: string, nome: string): Pasta => {
      const ests = (estadosPorPais.get(paisId) ?? []).slice().sort((a, b) => a.nome.localeCompare(b.nome));
      const filhos = ests.map((e) => construirEstado(e.id, e.nome));
      const estadoIds = new Set(ests.map((e) => e.id));
      const itens =
        modo === 'times'
          ? times.filter((t) => t.paisId === paisId && !t.estadoId && casaTime(t))
          : ligas.filter(
              (l) =>
                l.paisId === paisId &&
                casaLiga(l) &&
                (l.tamanho === 'Nacional' ||
                  // estadual sem estado válido aparece no nível do país
                  (l.tamanho === 'Estadual' && (!l.estadoId || !estadoIds.has(l.estadoId)))),
            );
      return { key: `pais-${paisId}`, tipo: 'pais', nome, icone: '🏳️', removivel: true, refId: paisId, filhos, itens };
    };

    const construirContinente = (cont: string): Pasta => {
      const ps = (paisesPorCont.get(cont) ?? []).slice().sort((a, b) => {
        if (modo === 'paises') {
          return (b.overall ?? 0) - (a.overall ?? 0);
        }
        return a.nome.localeCompare(b.nome);
      });
      if (modo === 'paises') {
        const itens = ps.filter(p => !buscaLower || p.nome.toLowerCase().includes(buscaLower));
        return { key: `cont-${cont}`, tipo: 'continente', nome: cont, icone: '🌎', removivel: false, filhos: [], itens };
      }
      const filhos = ps.map((p) => construirPais(p.id, p.nome));
      const itens =
        modo === 'times'
          ? [] // não existe time de continente
          : ligas.filter((l) => l.tamanho === 'Continental' && l.continente === cont && casaLiga(l));
      return { key: `cont-${cont}`, tipo: 'continente', nome: cont, icone: '🌎', removivel: false, filhos, itens };
    };

    const continentes = CONTINENTES.map((c) => construirContinente(c));
    // Itens diretos do Mundo: ligas mundiais/intercontinentais; times sem país.
    const itensMundo =
      modo === 'times'
        ? times.filter((t) => !t.paisId && casaTime(t))
        : modo === 'ligas'
        ? ligas.filter((l) => (l.tamanho === 'Mundial' || l.tamanho === 'Intercontinental') && casaLiga(l))
        : [];

    return { key: 'mundo', tipo: 'mundo', nome: 'Mundo', icone: '🌍', removivel: false, filhos: continentes, itens: itensMundo };
  }, [modo, paises, estados, times, ligas, buscaLower]);

  // Quando há busca, expande automaticamente tudo que tem resultado.
  const expandSet = useMemo(() => {
    if (!buscaLower) return expandido;
    const set = new Set<string>();
    const marcar = (p: Pasta) => {
      if (totalDe(p) > 0) {
        set.add(p.key);
        p.filhos.forEach(marcar);
      }
    };
    marcar(arvore);
    return set;
  }, [buscaLower, expandido, arvore]);

  function pedirExcluir(p: Pasta) {
    if (!p.removivel || !p.refId) return;
    setPastaExcluir({ tipo: p.tipo === 'pais' ? 'pais' : 'estado', id: p.refId, nome: p.nome, nItens: totalDe(p) });
  }

  function confirmarExcluir(cascade: boolean) {
    if (!pastaExcluir) return;
    if (pastaExcluir.tipo === 'pais') deletePais(pastaExcluir.id, cascade);
    else deleteEstado(pastaExcluir.id, cascade);
    setPastaExcluir(null);
  }

  // ─── render recursivo ───
  function renderPasta(p: Pasta, nivel: number): React.ReactNode {
    const total = totalDe(p);
    // Esconde continentes vazios; com busca, esconde qualquer pasta sem resultado.
    if (p.tipo === 'continente' && total === 0) return null;
    if (buscaLower && total === 0) return null;

    const aberto = expandSet.has(p.key);
    return (
      <div key={p.key}>
        <div
          className="cat-folder"
          style={{ paddingLeft: 8 + nivel * 16 }}
          onClick={() => toggle(p.key)}
        >
          <span className="cat-chevron">{aberto ? '▾' : '▸'}</span>
          <span>{p.icone}</span>
          <span className="cat-folder-nome">{p.nome}</span>
          <span className="cat-count">{total}</span>
          {p.removivel && (
            <button
              className="danger cat-del"
              title="Excluir pasta"
              onClick={(e) => {
                e.stopPropagation();
                pedirExcluir(p);
              }}
            >🗑️</button>
          )}
        </div>
        {aberto && (
          <div>
            {p.filhos.map((f) => renderPasta(f, nivel + 1))}
            {p.itens.map((it) =>
              modo === 'times'
                ? renderTime(it as Time, nivel + 1)
                : modo === 'ligas'
                ? renderLiga(it as Liga, nivel + 1)
                : renderPais(it as Pais, nivel + 1),
            )}
          </div>
        )}
      </div>
    );
  }

  function renderTime(t: Time, nivel: number) {
    return (
      <div key={t.id} className="cat-row" style={{ paddingLeft: 8 + nivel * 16 }} onClick={() => onAbrir(t.id)}>
        <Escudo src={t.escudo} nome={t.nome} cor1={t.corPrimaria} cor2={t.corSecundaria} />
        <span className="cat-row-nome">{t.nome}</span>
        <span className="cat-row-sub">{t.apelido}</span>
        <OverallBadge value={t.overall} size="sm" />
        <span className="cat-row-sub">{t.cidade || '—'}</span>
        <span className="cat-row-sub">{t.jogadores.length} jog.</span>
        <span className="cat-row-saldo">{formatMoney(t.saldo)}</span>
        <button
          className="danger cat-del"
          onClick={(e) => { e.stopPropagation(); if (confirm(`Deletar ${t.nome}?`)) deleteTime(t.id); }}
        >🗑️</button>
      </div>
    );
  }

  function renderLiga(l: Liga, nivel: number) {
    return (
      <div key={l.id} className="cat-row" style={{ paddingLeft: 8 + nivel * 16 }} onClick={() => onAbrir(l.id)}>
        <span className="tag-zona" style={{ background: 'var(--primary-dark)' }}>N{l.nivel}</span>
        <span className="cat-row-nome">{l.nome}</span>
        <span className="cat-row-sub">{l.tamanho}</span>
        <span className="cat-row-sub">Div {l.divisao}</span>
        <span className="cat-row-sub">{(l.timesIds ?? []).length} times</span>
        <span className="cat-row-sub">{(l.zonasClassificacao ?? []).length} zonas</span>
        <button
          className="danger cat-del"
          onClick={(e) => { e.stopPropagation(); if (confirm(`Deletar ${l.nome}?`)) deleteLiga(l.id); }}
        >🗑️</button>
      </div>
    );
  }

  function renderPais(p: Pais, nivel: number) {
    const s = stats.get(p.id) ?? { estados: 0, times: 0, ligas: 0, jogadores: 0 };
    return (
      <div key={p.id} className="cat-row" style={{ paddingLeft: 8 + nivel * 16 }} onClick={() => onAbrir(p.id)}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', flexShrink: 0 }}>
          {p.bandeiraUrl && (
            <img
              src={p.bandeiraUrl}
              alt=""
              style={{ width: 22, height: 15, objectFit: 'cover', borderRadius: 2, flexShrink: 0 }}
              onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
            />
          )}
        </span>
        <span className="cat-row-nome" style={{ marginLeft: p.bandeiraUrl ? 0 : '1.6rem' }}><strong>{p.nome}</strong></span>
        <span className="cat-row-sub">{culturaDe(p.culturaId).nome}</span>
        <OverallBadge value={p.overall ?? 0} size="sm" />
        <span className="cat-row-sub">{s.estados} est.</span>
        <span className="cat-row-sub">{s.times} times</span>
        <span className="cat-row-sub">{s.ligas} ligas</span>
        <span className="cat-row-sub">{s.jogadores} jog.</span>
        <button
          className="danger cat-del"
          onClick={(e) => {
            e.stopPropagation();
            const msg = s.times + s.ligas > 0
              ? `Deletar ${p.nome}? ${s.times} time(s) e ${s.ligas} liga(s) ficarão sem país.`
              : `Deletar ${p.nome}?`;
            if (confirm(msg)) deletePais(p.id);
          }}
        >🗑️</button>
      </div>
    );
  }

  return (
    <div className="cat-tree">
      <style>{`
        .cat-tree { border: 1px solid var(--border); border-radius: var(--radius-sm); overflow: hidden; }
        .cat-folder {
          display: flex; align-items: center; gap: 0.45rem; padding: 0.4rem 0.6rem;
          cursor: pointer; user-select: none; font-size: 0.84rem; font-weight: 600;
          background: var(--bg-2); border-bottom: 1px solid var(--border);
        }
        .cat-folder:hover { background: rgba(255,255,255,0.04); }
        .cat-chevron { width: 12px; color: var(--muted); font-size: 0.72rem; }
        .cat-folder-nome { color: var(--text); }
        .cat-count {
          margin-left: auto; font-size: 0.68rem; background: var(--surface-3);
          padding: 0.05rem 0.4rem; border-radius: 4px; color: var(--muted); font-weight: 700;
        }
        .cat-del {
          padding: 0.1rem 0.4rem !important; font-size: 0.72rem; line-height: 1;
        }
        .cat-folder .cat-del { margin-left: 0.4rem; }
        .cat-row {
          display: flex; align-items: center; gap: 0.55rem; padding: 0.3rem 0.6rem;
          cursor: pointer; font-size: 0.8rem; border-bottom: 1px solid var(--border-soft);
        }
        .cat-row:hover { background: rgba(255,255,255,0.03); }
        .cat-row-nome { font-weight: 600; color: var(--text); min-width: 140px; }
        .cat-row-sub { color: var(--muted); font-size: 0.74rem; }
        .cat-row-saldo { margin-left: auto; color: var(--text-secondary); font-size: 0.74rem; }
        .cat-row .cat-del { margin-left: 0.4rem; }
        .cat-row-nome + .cat-row-saldo, .cat-row .cat-del:last-child { margin-left: auto; }
      `}</style>

      {renderPasta(arvore, 0)}

      <Modal open={!!pastaExcluir} onClose={() => setPastaExcluir(null)} title={`Excluir pasta: ${pastaExcluir?.nome ?? ''}`} size="sm">
        <p className="muted" style={{ fontSize: '0.84rem', marginTop: 0 }}>
          Esta pasta ({pastaExcluir?.tipo === 'pais' ? 'país' : 'estado'}) contém <strong>{pastaExcluir?.nItens ?? 0}</strong> item(ns).
          Como deseja excluí-la?
        </p>
        <div className="flex column" style={{ gap: '0.5rem', alignItems: 'stretch' }}>
          <button className="secondary" onClick={() => confirmarExcluir(false)}>
            📂 Apenas a pasta — mover o conteúdo para {pastaExcluir?.tipo === 'pais' ? 'a pasta Mundo' : 'a pasta do país'}
          </button>
          <button className="danger" onClick={() => confirmarExcluir(true)}>
            🗑️ Pasta e todo o conteúdo — apagar também os times e competições dentro dela
          </button>
          <button className="ghost" onClick={() => setPastaExcluir(null)}>Cancelar</button>
        </div>
      </Modal>
    </div>
  );
}
