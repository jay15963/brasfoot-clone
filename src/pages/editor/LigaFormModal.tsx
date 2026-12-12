import { useState, useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useDatabaseStore } from '../../store/database';
import { Modal } from '../../components/Modal';
import { LigaDetalhesForm } from './LigaDetalhesForm';
import type { Liga } from '../../types/domain';

type Props = {
  open: boolean;
  onClose: () => void;
  onCreated?: (ligaId: string) => void;
};

const inicial: Partial<Liga> = {
  nome: 'Nova Liga',
  divisao: 1,
  nivel: 1,
  tamanho: 'Nacional',
  continentes: [],
  continente: null,
  paisId: null,
  estadoId: null,
  temporada: new Date().getFullYear(),
};

export function LigaFormModal({ open, onClose, onCreated }: Props) {
  const { addLiga } = useDatabaseStore(useShallow((s) => ({ addLiga: s.addLiga })));
  const [form, setForm] = useState<Partial<Liga>>(inicial);

  useEffect(() => {
    if (open) setForm(inicial);
  }, [open]);

  function criar() {
    if (!form.nome?.trim()) {
      alert('Nome obrigatório.');
      return;
    }
    const l = addLiga(form);
    onCreated?.(l.id);
    onClose();
  }

  return (
    <Modal open={open} onClose={onClose} title="Nova Competição" size="lg">
      <LigaDetalhesForm
        liga={form}
        onChange={(patch) => setForm((f) => ({ ...f, ...patch }))}
      />
      <div className="flex" style={{ justifyContent: 'flex-end', marginTop: '1.25rem' }}>
        <button className="ghost" onClick={onClose}>Cancelar</button>
        <button onClick={criar}>Criar Competição</button>
      </div>
    </Modal>
  );
}
