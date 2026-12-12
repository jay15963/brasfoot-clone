import { get, set, del } from 'idb-keyval';
import type { PersistStorage, StorageValue } from 'zustand/middleware';

/**
 * Storage do zustand/persist que grava o OBJETO direto no IndexedDB (structured clone
 * nativo) em vez de `JSON.stringify` do estado inteiro — com bancos grandes (2000+ times)
 * a serialização em string congelava a thread principal a cada `set()`.
 *
 * A gravação é DEBOUNCED: mudanças em rajada (edição no editor, simulação de dias) geram
 * UMA escrita ao final, com flush garantido quando a aba é fechada/ocultada. Saves antigos
 * (string JSON) continuam legíveis na hidratação.
 */
const DEBOUNCE_MS = 800;

type Pendente = { value: StorageValue<unknown>; timer: ReturnType<typeof setTimeout> };
const pendentes = new Map<string, Pendente>();

/** Actions (funções) não são persistidas — structured clone rejeitaria; o JSON as omitia. */
function apenasDados(value: StorageValue<unknown>): StorageValue<unknown> {
  const state = value.state as Record<string, unknown>;
  const dados: Record<string, unknown> = {};
  for (const k of Object.keys(state)) {
    if (typeof state[k] !== 'function') dados[k] = state[k];
  }
  return { state: dados, version: value.version };
}

function gravar(name: string, value: StorageValue<unknown>): Promise<void> {
  return set(name, apenasDados(value));
}

function flushPendentes(): void {
  for (const [name, p] of pendentes) {
    clearTimeout(p.timer);
    void gravar(name, p.value);
  }
  pendentes.clear();
}

// Flush ao sair/ocultar a aba: escritas no IndexedDB iniciadas aqui completam mesmo
// com a página fechando (a conexão é mantida pelo navegador até a transação terminar).
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flushPendentes);
  window.addEventListener('beforeunload', flushPendentes);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushPendentes();
  });
}

/**
 * Chaves cuja 1ª LEITURA (hidratação) já resolveu. Gravações antes disso são DESCARTADAS:
 * um `set()` disparado antes de o save carregar persistiria o estado inicial VAZIO por cima
 * do save real do jogador. Depois da hidratação, o persist regrava no próximo `set()` normal.
 */
const leituraConcluida = new Set<string>();

export function criarIdbStorage<S>(): PersistStorage<S> {
  return {
    getItem: async (name) => {
      // A liberação de escrita SÓ acontece com leitura BEM-SUCEDIDA: se o IndexedDB falhar
      // (ex.: "Failed to read large IndexedDB value" do Chromium), gravar por cima
      // destruiria um save possivelmente íntegro — melhor rodar a sessão sem persistir.
      const raw = await get(name);
      const valor = raw == null
        ? null
        // Save legado: era gravado como string JSON (createJSONStorage).
        : typeof raw === 'string' ? (JSON.parse(raw) as StorageValue<S>) : (raw as StorageValue<S>);
      leituraConcluida.add(name);
      return valor;
    },
    setItem: (name, value) => {
      if (!leituraConcluida.has(name)) return; // nunca clobber o save antes da hidratação
      const prev = pendentes.get(name);
      if (prev) clearTimeout(prev.timer);
      const timer = setTimeout(() => {
        pendentes.delete(name);
        void gravar(name, value as StorageValue<unknown>);
      }, DEBOUNCE_MS);
      pendentes.set(name, { value: value as StorageValue<unknown>, timer });
    },
    removeItem: async (name) => {
      const prev = pendentes.get(name);
      if (prev) {
        clearTimeout(prev.timer);
        pendentes.delete(name);
      }
      await del(name);
    },
  };
}
