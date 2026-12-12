import { create } from 'zustand';

/** Estado global do modal de detalhes do time — qualquer tela pode abri-lo ao clicar num clube. */
type TimeModalState = {
  timeId: string | null;
  abrirTime: (id: string) => void;
  fecharTime: () => void;
};

export const useTimeModal = create<TimeModalState>((set) => ({
  timeId: null,
  abrirTime: (id) => set({ timeId: id }),
  fecharTime: () => set({ timeId: null }),
}));
