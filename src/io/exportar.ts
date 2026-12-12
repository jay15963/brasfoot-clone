import { useDatabaseStore } from '../store/database';
import { useGameStore } from '../store/game';
import type { SaveData } from './schemas';

export const SAVE_VERSION = '2.0.0';

export function montarSave(): SaveData {
  const db = useDatabaseStore.getState();
  const g = useGameStore.getState();
  return {
    version: SAVE_VERSION,
    criadoEm: new Date().toISOString(),
    temporadaAtual: g.temporadaAtual,
    temporadaInicial: db.temporadaInicial,
    dataAtual: g.dataAtual,
    timeUsuarioId: g.timeUsuarioId,
    ligaUsuarioId: g.ligaUsuarioId,
    paises: db.paises,
    estados: db.estados,
    ligas: db.ligas,
    times: db.times,
    selecoes: db.selecoes,
    agentesLivres: db.agentesLivres,
    partidas: g.partidas,
    propostasRecebidas: g.propostasRecebidas,
    pontosRanking: g.pontosRanking,
    transferencias: g.transferencias,
    historico: g.historico,
  };
}

export function exportarSaveJSON(): void {
  const save = montarSave();
  const blob = new Blob([JSON.stringify(save, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `brasfoot-save-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
