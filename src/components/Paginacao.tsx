/** Controle de paginação reutilizável (← anterior / próxima → + "X–Y de N"). */
export function Paginacao({
  total,
  page,
  pageSize,
  onPage,
}: {
  total: number;
  page: number;
  pageSize: number;
  onPage: (p: number) => void;
}) {
  const totalPaginas = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return null;
  const ini = total === 0 ? 0 : page * pageSize + 1;
  const fim = Math.min(total, (page + 1) * pageSize);
  return (
    <div className="paginacao">
      <style>{`
        .paginacao { display: flex; justify-content: space-between; align-items: center; padding: 0.6rem 0.2rem; flex-wrap: wrap; gap: 0.5rem; font-size: 0.82rem; }
        .paginacao .pag-info { color: var(--muted); }
        .paginacao .pag-ctrl { display: flex; align-items: center; gap: 0.35rem; }
        .paginacao .pag-ctrl button { padding: 0.3rem 0.6rem; font-size: 0.78rem; }
        .paginacao .pag-atual { align-self: center; font-weight: 700; min-width: 56px; text-align: center; }
      `}</style>
      <span className="pag-info">{ini}–{fim} de {total}</span>
      <div className="pag-ctrl">
        <button className="ghost" disabled={page <= 0} onClick={() => onPage(page - 1)}>← Anterior</button>
        <span className="pag-atual">{page + 1} / {totalPaginas}</span>
        <button className="ghost" disabled={page >= totalPaginas - 1} onClick={() => onPage(page + 1)}>Próxima →</button>
      </div>
    </div>
  );
}
