import { useDatabaseStore } from '../store/database';
import { Escudo } from './Escudo';


/** Tabela simples de times para seleção (clubes interessados): escudo, nome, país, overall. */
export function TabelaTimesSelecao({
  timeIds,
  selecionado,
  onSelect,
}: {
  timeIds: string[];
  selecionado: string | null;
  onSelect: (id: string) => void;
}) {
  const times = useDatabaseStore((s) => s.times);
  const paises = useDatabaseStore((s) => s.paises);
  const linhas = timeIds
    .map((id) => times.find((t) => t.id === id))
    .filter((t): t is NonNullable<typeof t> => !!t);

  return (
    <div className="tts-wrap">
      <table className="data-table tts">
        <thead>
          <tr>
            <th style={{ width: 30 }}>#</th>
            <th>Clube</th>
            <th>País</th>
          </tr>
        </thead>
        <tbody>
          {linhas.map((t, i) => {
            const pais = paises.find((p) => p.id === t.paisId);
            return (
              <tr key={t.id} className={selecionado === t.id ? 'sel' : ''} onClick={() => onSelect(t.id)} style={{ cursor: 'pointer' }}>
                <td style={{ fontWeight: 700, color: 'var(--muted)' }}>{i + 1}</td>
                <td>
                  <span className="flex" style={{ gap: '0.45rem', alignItems: 'center' }}>
                    <Escudo src={t.escudo} nome={t.nome} cor1={t.corPrimaria} cor2={t.corSecundaria} />
                    <span style={{ fontWeight: 600 }}>{t.nome}</span>
                  </span>
                </td>
                <td className="muted" style={{ fontSize: '0.8rem' }}>{pais?.nome ?? '—'}</td>
              </tr>
            );
          })}
          {linhas.length === 0 && (
            <tr><td colSpan={3} className="muted" style={{ textAlign: 'center', padding: '1.5rem' }}>Nenhum clube na lista.</td></tr>
          )}
        </tbody>
      </table>
      <style>{`
        .tts-wrap { max-height: 560px; overflow-y: auto; overflow-x: auto; border: 1px solid var(--border); border-radius: var(--radius); }
        table.tts { margin: 0; }
        table.tts tbody tr.sel { background: var(--primary-glow); box-shadow: inset 3px 0 0 var(--primary); }
        table.tts tbody tr:hover { background: var(--surface-hover); }
      `}</style>
    </div>
  );
}
