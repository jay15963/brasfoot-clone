import { useState, useRef, useEffect } from 'react';

export type Option = { value: string; label: string; hint?: string };

type SingleProps = {
  options: Option[];
  value: string | null;
  onChange: (value: string | null) => void;
  placeholder?: string;
  onCreateNew?: (query: string) => void;
  disabled?: boolean;
};

export function SearchableSelect({
  options,
  value,
  onChange,
  placeholder = 'Selecionar...',
  onCreateNew,
  disabled,
}: SingleProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    }
    window.addEventListener('mousedown', onClick);
    return () => window.removeEventListener('mousedown', onClick);
  }, []);

  const selected = options.find((o) => o.value === value);
  const filtered = options.filter((o) =>
    o.label.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <div className="ss-wrap" ref={wrapRef}>
      <button
        type="button"
        className="ss-trigger"
        onClick={() => !disabled && setOpen((o) => !o)}
        disabled={disabled}
      >
        <span style={{ color: selected ? 'var(--text)' : 'var(--muted)' }}>
          {selected ? selected.label : placeholder}
        </span>
        <span style={{ color: 'var(--muted)' }}>▾</span>
      </button>
      {open && (
        <div className="ss-panel">
          <input
            autoFocus
            placeholder="Buscar..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="ss-search"
          />
          <div className="ss-list">
            {value && (
              <div className="ss-opt ss-clear" onClick={() => { onChange(null); setOpen(false); }}>
                ✕ Limpar seleção
              </div>
            )}
            {filtered.map((o) => (
              <div
                key={o.value}
                className={`ss-opt ${o.value === value ? 'active' : ''}`}
                onClick={() => { onChange(o.value); setOpen(false); setQuery(''); }}
              >
                <div>{o.label}</div>
                {o.hint && <small style={{ color: 'var(--muted)' }}>{o.hint}</small>}
              </div>
            ))}
            {filtered.length === 0 && onCreateNew && query.trim() && (
              <div
                className="ss-opt ss-create"
                onClick={() => { onCreateNew(query.trim()); setQuery(''); setOpen(false); }}
              >
                + Registrar "{query}"
              </div>
            )}
            {filtered.length === 0 && !onCreateNew && (
              <div className="ss-opt" style={{ color: 'var(--muted)', cursor: 'default' }}>
                Nenhum resultado
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

type MultiProps = {
  options: Option[];
  values: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
  onCreateNew?: (query: string) => void;
};

export function SearchableMultiSelect({
  options,
  values,
  onChange,
  placeholder = 'Selecionar...',
  onCreateNew,
}: MultiProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    }
    window.addEventListener('mousedown', onClick);
    return () => window.removeEventListener('mousedown', onClick);
  }, []);

  const filtered = options.filter((o) =>
    o.label.toLowerCase().includes(query.toLowerCase()),
  );

  function toggle(val: string) {
    if (values.includes(val)) onChange(values.filter((v) => v !== val));
    else onChange([...values, val]);
  }

  return (
    <div className="ss-wrap" ref={wrapRef}>
      <button type="button" className="ss-trigger" onClick={() => setOpen((o) => !o)}>
        <span style={{ color: values.length ? 'var(--text)' : 'var(--muted)' }}>
          {values.length === 0
            ? placeholder
            : values.length <= 2
              ? values.map((v) => options.find((o) => o.value === v)?.label).filter(Boolean).join(', ')
              : `${values.length} selecionados`}
        </span>
        <span style={{ color: 'var(--muted)' }}>▾</span>
      </button>
      {open && (
        <div className="ss-panel">
          <input
            autoFocus
            placeholder="Buscar..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="ss-search"
          />
          <div className="ss-list">
            {filtered.map((o) => (
              <div
                key={o.value}
                className={`ss-opt ${values.includes(o.value) ? 'active' : ''}`}
                onClick={() => toggle(o.value)}
              >
                <input type="checkbox" readOnly checked={values.includes(o.value)} style={{ width: 'auto', marginRight: 8 }} />
                {o.label}
                {o.hint && <small style={{ color: 'var(--muted)', marginLeft: 6 }}>{o.hint}</small>}
              </div>
            ))}
            {filtered.length === 0 && onCreateNew && query.trim() && (
              <div
                className="ss-opt ss-create"
                onClick={() => { onCreateNew(query.trim()); setQuery(''); }}
              >
                + Registrar "{query}"
              </div>
            )}
            {filtered.length === 0 && !onCreateNew && (
              <div className="ss-opt" style={{ color: 'var(--muted)', cursor: 'default' }}>
                Nenhum resultado
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
