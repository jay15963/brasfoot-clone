export type Visao = 'padrao' | 'categoria';

/** Alternador entre a visualização padrão (tabela) e por categoria (pastas). */
export function VisaoToggle({ visao, onChange }: { visao: Visao; onChange: (v: Visao) => void }) {
  return (
    <div>
      <label>Visualização</label>
      <div className="visao-toggle">
        <style>{`
          .visao-toggle { display: inline-flex; border: 1px solid var(--border); border-radius: var(--radius-sm); overflow: hidden; }
          .visao-toggle button {
            background: transparent; color: var(--text-secondary); border: none; box-shadow: none;
            padding: 0.45rem 0.7rem; font-size: 0.78rem; font-weight: 600; border-radius: 0;
          }
          .visao-toggle button:hover:not(.active) { background: rgba(255,255,255,0.04); color: var(--text); transform: none; box-shadow: none; }
          .visao-toggle button.active { background: var(--primary-dark); color: #fff; }
        `}</style>
        <button className={visao === 'padrao' ? 'active' : ''} onClick={() => onChange('padrao')}>☰ Padrão</button>
        <button className={visao === 'categoria' ? 'active' : ''} onClick={() => onChange('categoria')}>🗂️ Categoria</button>
      </div>
    </div>
  );
}
