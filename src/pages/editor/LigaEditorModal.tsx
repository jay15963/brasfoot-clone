import { useState } from 'react';
import { useDatabaseStore } from '../../store/database';
import { Modal } from '../../components/Modal';
import { LigaDetalhesForm } from './LigaDetalhesForm';
import { LigaAdicionarTimes } from './LigaAdicionarTimes';
import { LigaClassificacao } from './LigaClassificacao';
import { LigaTimesAtuais } from './LigaTimesAtuais';
import { LigaEstagios } from './LigaEstagios';
import { LigaPremiacao } from './LigaPremiacao';

type Aba = 'detalhes' | 'estagios' | 'times-atuais' | 'adicionar' | 'classificacao' | 'premiacao';

type Props = {
  open: boolean;
  onClose: () => void;
  ligaId: string | null;
};

export function LigaEditorModal({ open, onClose, ligaId }: Props) {
  const liga = useDatabaseStore((s) => s.ligas.find((l) => l.id === ligaId));
  const updateLiga = useDatabaseStore((s) => s.updateLiga);
  const [aba, setAba] = useState<Aba>('detalhes');

  if (!liga) return null;
  const estagios = liga.estagios ?? [];
  const zonas = liga.zonasClassificacao ?? [];
  const times = liga.timesIds ?? [];

  return (
    <Modal open={open} onClose={onClose} title={`Editar: ${liga.nome}`} size="xl">
      <div className="subtabs">
        <button className={aba === 'detalhes' ? 'active' : ''} onClick={() => setAba('detalhes')}>
          📋 Detalhes
        </button>
        <button className={aba === 'estagios' ? 'active' : ''} onClick={() => setAba('estagios')}>
          🪜 Estágios ({estagios.length})
        </button>
        <button className={aba === 'times-atuais' ? 'active' : ''} onClick={() => setAba('times-atuais')}>
          ⚽ Times ({times.length})
        </button>
        <button className={aba === 'adicionar' ? 'active' : ''} onClick={() => setAba('adicionar')}>
          ➕ Adicionar Times
        </button>
        <button className={aba === 'classificacao' ? 'active' : ''} onClick={() => setAba('classificacao')}>
          🏆 Classificação ({zonas.length})
        </button>
        <button className={aba === 'premiacao' ? 'active' : ''} onClick={() => setAba('premiacao')}>
          🏅 Premiação ({(liga.premiacoes ?? []).filter((p) => p.dinheiro || p.pontosRanking).length})
        </button>
      </div>

      {aba === 'detalhes' && (
        <LigaDetalhesForm
          liga={liga}
          onChange={(patch) => updateLiga(liga.id, patch)}
        />
      )}
      {aba === 'estagios' && <LigaEstagios liga={liga} />}
      {aba === 'times-atuais' && <LigaTimesAtuais liga={liga} />}
      {aba === 'adicionar' && <LigaAdicionarTimes liga={liga} />}
      {aba === 'classificacao' && <LigaClassificacao liga={liga} />}
      {aba === 'premiacao' && <LigaPremiacao liga={liga} />}
    </Modal>
  );
}
