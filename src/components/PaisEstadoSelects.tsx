import { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useDatabaseStore } from '../store/database';
import { CONTINENTES, type Continente } from '../types/domain';
import { SearchableSelect } from './SearchableSelect';
import { Modal } from './Modal';

export function PaisSelect({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (id: string | null) => void;
}) {
  const { paises, addPais } = useDatabaseStore(useShallow((s) => ({ paises: s.paises, addPais: s.addPais })));
  const [criar, setCriar] = useState<string | null>(null);
  const [continente, setContinente] = useState<Continente>('América do Sul');

  return (
    <>
      <SearchableSelect
        options={paises.map((p) => ({ value: p.id, label: p.nome, hint: p.continente }))}
        value={value}
        onChange={onChange}
        placeholder="Selecionar país..."
        onCreateNew={(q) => setCriar(q)}
      />
      <Modal open={!!criar} onClose={() => setCriar(null)} title="Registrar Novo País" size="sm">
        <label>Nome</label>
        <input value={criar ?? ''} onChange={(e) => setCriar(e.target.value)} />
        <label style={{ marginTop: '0.75rem' }}>Continente</label>
        <select value={continente} onChange={(e) => setContinente(e.target.value as Continente)}>
          {CONTINENTES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <div className="flex" style={{ justifyContent: 'flex-end', marginTop: '1rem' }}>
          <button className="ghost" onClick={() => setCriar(null)}>Cancelar</button>
          <button onClick={() => {
            if (!criar?.trim()) return;
            const p = addPais(criar.trim(), continente);
            onChange(p.id);
            setCriar(null);
          }}>Registrar</button>
        </div>
      </Modal>
    </>
  );
}

export function EstadoSelect({
  paisId,
  value,
  onChange,
}: {
  paisId: string | null;
  value: string | null;
  onChange: (id: string | null) => void;
}) {
  const { estados, addEstado } = useDatabaseStore(useShallow((s) => ({ estados: s.estados, addEstado: s.addEstado })));
  const [criar, setCriar] = useState<string | null>(null);

  if (!paisId) {
    return <SearchableSelect options={[]} value={null} onChange={() => {}} placeholder="Selecione um país primeiro" disabled />;
  }
  const estadosDoPais = estados.filter((e) => e.paisId === paisId);

  return (
    <>
      <SearchableSelect
        options={estadosDoPais.map((e) => ({ value: e.id, label: e.nome }))}
        value={value}
        onChange={onChange}
        placeholder="Selecionar estado..."
        onCreateNew={(q) => setCriar(q)}
      />
      <Modal open={!!criar} onClose={() => setCriar(null)} title="Registrar Novo Estado" size="sm">
        <label>Nome</label>
        <input value={criar ?? ''} onChange={(e) => setCriar(e.target.value)} />
        <div className="flex" style={{ justifyContent: 'flex-end', marginTop: '1rem' }}>
          <button className="ghost" onClick={() => setCriar(null)}>Cancelar</button>
          <button onClick={() => {
            if (!criar?.trim()) return;
            const est = addEstado(paisId, criar.trim());
            onChange(est.id);
            setCriar(null);
          }}>Registrar</button>
        </div>
      </Modal>
    </>
  );
}
