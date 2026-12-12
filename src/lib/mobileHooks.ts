import { useCallback, useEffect, useRef, useState, type TouchEvent } from 'react';

/** Corte único entre casca mobile (topo compacto + gaveta + barra inferior) e desktop. */
export const CONSULTA_ESTREITA = '(max-width: 1023.98px)';

export const consultarMedia = (consulta: string): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia(consulta).matches;

/** `true` abaixo de 1024px — ativa a casca mobile (gaveta + barra inferior). */
export function useTelaEstreita(): boolean {
  const [estreita, setEstreita] = useState(() => consultarMedia(CONSULTA_ESTREITA));
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia(CONSULTA_ESTREITA);
    const aoMudar = (): void => setEstreita(mq.matches);
    aoMudar();
    mq.addEventListener('change', aoMudar);
    return () => mq.removeEventListener('change', aoMudar);
  }, []);
  return estreita;
}

export const ARRASTO_QUE_FECHA = 64;

/** Controle da gaveta lateral (menu hambúrguer): fecha no Esc, no véu, no swipe para a esquerda ou ao navegar. */
export function useGaveta() {
  const [aberta, setAberta] = useState(false);
  const gatilho = useRef<HTMLElement | null>(null);
  const toque = useRef<{ x: number; y: number } | null>(null);

  const abrir = useCallback(() => {
    gatilho.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setAberta(true);
  }, []);
  const fechar = useCallback(() => setAberta(false), []);

  useEffect(() => {
    if (!aberta) return undefined;
    const aoTeclar = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setAberta(false);
    };
    window.addEventListener('keydown', aoTeclar);
    return () => {
      window.removeEventListener('keydown', aoTeclar);
      gatilho.current?.focus({ preventScroll: true });
    };
  }, [aberta]);

  const onTouchStart = useCallback((e: TouchEvent) => {
    const t = e.touches[0];
    toque.current = t === undefined ? null : { x: t.clientX, y: t.clientY };
  }, []);

  const onTouchEnd = useCallback((e: TouchEvent) => {
    const inicio = toque.current;
    const t = e.changedTouches[0];
    toque.current = null;
    if (inicio === null || t === undefined) return;
    const dx = t.clientX - inicio.x;
    if (dx < -ARRASTO_QUE_FECHA && Math.abs(dx) > Math.abs(t.clientY - inicio.y) * 1.5) {
      setAberta(false);
    }
  }, []);

  return { aberta, abrir, fechar, onTouchStart, onTouchEnd };
}
