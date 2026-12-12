import { useState, useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useDatabaseStore } from '../../store/database';
import { Escudo } from '../../components/Escudo';
import type { Liga } from '../../types/domain';

export function LigaTimesAtuais({ liga }: { liga: Liga }) {
  const { times, selecoes, paises, removerTimeDaLiga } = useDatabaseStore(
    useShallow((s) => ({
      times: s.times,
      selecoes: s.selecoes,
      paises: s.paises,
      removerTimeDaLiga: s.removerTimeDaLiga,
    }))
  );
  const [busca, setBusca] = useState('');

  const pool = liga.competicaoSelecoes ? selecoes : times;

  const timesNaLiga = useMemo(() => {
    return pool
      .filter((t) => liga.timesIds.includes(t.id))
      .filter((t) => !busca || `${t.nome} ${t.apelido}`.toLowerCase().includes(busca.toLowerCase()))
      .sort((a, b) => b.overall - a.overall);
  }, [pool, liga.timesIds, busca]);

  return (
    <div>
      <div className="flex between" style={{ marginBottom: '0.75rem' }}>
        <input
          placeholder="Buscar..."
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          style={{ maxWidth: 320 }}
        />
        <span className="muted">{liga.timesIds.length} {liga.competicaoSelecoes ? 'seleções' : 'times'} na liga</span>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table className="data-table">
          <thead>
            <tr>
              <th>Escudo</th>
              <th>Nome</th>
              <th>Overall</th>
              <th>País</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {timesNaLiga.map((t) => {
              const p = paises.find((x) => x.id === t.paisId);
              return (
                <tr key={t.id}>
                  <td><Escudo src={t.escudo} nome={t.nome} /></td>
                  <td><strong>{t.nome}</strong></td>
                  <td><strong style={{ color: 'var(--accent)' }}>{t.overall}</strong></td>
                  <td>{p?.nome ?? '—'}</td>
                  <td>
                    <button
                      className="danger"
                      style={{ padding: '0.25rem 0.5rem' }}
                      onClick={() => removerTimeDaLiga(liga.id, t.id)}
                    >Remover</button>
                  </td>
                </tr>
              );
            })}
            {timesNaLiga.length === 0 && (
              <tr><td colSpan={5} style={{ textAlign: 'center', color: 'var(--muted)', padding: '1.5rem' }}>
                Nenhuma {liga.competicaoSelecoes ? 'seleção' : 'liga'} na liga.
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
