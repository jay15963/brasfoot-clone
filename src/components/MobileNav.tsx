import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { ARRASTO_QUE_FECHA, consultarMedia } from '../lib/mobileHooks';

const menosMovimento = (): boolean => consultarMedia('(prefers-reduced-motion: reduce)');

/* Ícones SVG minimalistas (24×24, traço fino) para a barra inferior, topo e gaveta. */
const TRACOS: Readonly<Record<string, ReactNode>> = {
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  fechar: <path d="M6 6l12 12M18 6L6 18" />,
  voltar: <path d="M15 5l-7 7 7 7" />,
  inicio: (
    <path d="M4 10.5L12 4l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z" />
  ),
  elenco: (
    <>
      <circle cx="9" cy="8.5" r="3" />
      <path d="M3.5 19.5c.6-3 2.7-4.8 5.5-4.8s4.9 1.8 5.5 4.8" />
      <path d="M15.5 5.8a3 3 0 0 1 0 5.4M17.5 14.8c1.5.7 2.6 2.3 3 4.7" />
    </>
  ),
  mercado: <path d="M4 8.5h15l-4-4M20 15.5H5l4 4" />,
  ligas: (
    <>
      <path d="M8 4h8v5a4 4 0 0 1-8 0z" />
      <path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20.5h7M9.5 17h5" />
    </>
  ),
  clube: (
    <>
      <path d="M12 3.5l7 2.8v5.5c0 4.6-3 7.5-7 8.7-4-1.2-7-4.1-7-8.7V6.3z" />
      <path d="M9.5 12h5M12 9.5v5" />
    </>
  ),
  inbox: (
    <>
      <path d="M3.5 13.5l2.6-7.3A1.5 1.5 0 0 1 7.5 5h9a1.5 1.5 0 0 1 1.4 1.2l2.6 7.3V18a1.5 1.5 0 0 1-1.5 1.5h-14A1.5 1.5 0 0 1 3.5 18z" />
      <path d="M3.5 13.5H8l1.5 2.5h5l1.5-2.5h4.5" />
    </>
  ),
  ranking: <path d="M5 20V12M10 20V6M15 20v-9M20 20V9M3 20.5h18" />,
  calendario: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </>
  ),
  proximo: <path d="M4.5 6.5v11l7.5-5.5zM12 6.5v11l7.5-5.5z" fill="currentColor" />,
  jogar: <path d="M7.5 5.5v13l11-6.5z" fill="currentColor" />,
  carregando: <path d="M12 3.5a8.5 8.5 0 1 0 8.5 8.5" />,
  parar: <rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor" />,
  instalar: (
    <>
      <path d="M12 4v11M8 11l4 4 4-4" />
      <path d="M4.5 17.5v1a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-1" />
    </>
  ),
};

export function Icone({ nome, tamanho = 20 }: { nome: keyof typeof TRACOS | string; tamanho?: number }) {
  return (
    <svg
      className="icone-svg"
      width={tamanho}
      height={tamanho}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {TRACOS[nome] ?? null}
    </svg>
  );
}

export type SubdestinoInferior = {
  readonly chave: string;
  readonly rotulo: string;
  readonly ativo: boolean;
  readonly selo?: number;
  readonly aoTocar: () => void;
};

export type DestinoInferior = {
  readonly chave: string;
  readonly rotulo: string;
  readonly icone: string;
  readonly ativo: boolean;
  readonly aoTocar: () => void;
  /** Contador no canto do ícone (ex.: mensagens não lidas). */
  readonly selo?: number;
  /** Botões complementares que sobem acima do item ativo; tocar de novo no item recolhe/reabre. */
  readonly subdestinos?: readonly SubdestinoInferior[];
};

export type AcaoCentral = {
  readonly rotulo: string;
  readonly icone: string;
  readonly aoTocar: () => void;
  readonly desabilitado?: boolean;
  readonly titulo?: string;
  readonly nomeAcessivel?: string;
  readonly variante?: 'padrao' | 'jogo' | 'fim' | 'ocupado';
  /** 0..1 enquanto avança/simula; `null` parado. */
  readonly progresso: number | null;
  readonly girar?: boolean;
};

/**
 * BARRA INFERIOR MOBILE (até 6 destinos — 3 à esquerda, 3 à direita — com o botão central de
 * Próximo Jogo / Jogar em destaque no meio).
 *
 * Subdestinos complementares (ex.: Elenco → Jogadores | Táticas | Jogadas | Base):
 * - Entrar na seção abre os botões flutuantes acima do ícone.
 * - Tocar NOVAMENTE no botão ativo recolhe os botões; tocar outra vez reabre.
 */
export function BarraInferior({
  rotulo,
  destinos,
  central,
}: {
  rotulo: string;
  destinos: readonly DestinoInferior[];
  central?: AcaoCentral;
}) {
  const ativoAtual = destinos.find((d) => d.ativo);
  const chaveAtiva = ativoAtual?.chave ?? null;
  const temSubNoAtivo = (ativoAtual?.subdestinos?.length ?? 0) > 0;

  // Guarda { chave, aberto } para derivar estado sem `setState` síncrono em useEffect.
  const [toggleState, setToggleState] = useState<{ chave: string | null; aberto: boolean }>({
    chave: chaveAtiva,
    aberto: temSubNoAtivo,
  });

  const subAberto =
    toggleState.chave === chaveAtiva ? toggleState.aberto : temSubNoAtivo;

  const metade = Math.ceil(destinos.length / 2);

  const handleTocarDestino = (d: DestinoInferior) => {
    const temSub = (d.subdestinos?.length ?? 0) > 0;
    if (d.ativo) {
      if (temSub) {
        setToggleState({ chave: d.chave, aberto: !subAberto });
      } else {
        d.aoTocar();
      }
      return;
    }
    setToggleState({ chave: d.chave, aberto: temSub });
    d.aoTocar();
  };

  const desenhar = (d: DestinoInferior) => {
    const temSub = (d.subdestinos?.length ?? 0) > 0;
    const subVisivel = d.ativo && temSub && subAberto;

    const botao = (
      <button
        key={d.chave}
        type="button"
        className={`barra-inferior-item${temSub && d.ativo ? ' tem-sub' : ''}${subVisivel ? ' sub-aberta' : ''}`}
        aria-current={d.ativo ? 'page' : undefined}
        aria-expanded={temSub && d.ativo ? subVisivel : undefined}
        onClick={() => handleTocarDestino(d)}
      >
        <span className="barra-inferior-icone">
          <Icone nome={d.icone} tamanho={19} />
          {(d.selo ?? 0) > 0 && (
            <span className="barra-inferior-selo" aria-label={`${d.selo} pendente(s)`}>
              {(d.selo ?? 0) > 99 ? '99+' : d.selo}
            </span>
          )}
        </span>
        <span className="barra-inferior-rotulo">
          {d.rotulo}
          {temSub && d.ativo && (
            <span className="barra-inferior-seta" aria-hidden="true">
              {subVisivel ? '▾' : '▴'}
            </span>
          )}
        </span>
      </button>
    );

    if (!subVisivel) return botao;
    return (
      <div key={d.chave} className="barra-inferior-com-sub">
        <Subdestinos rotulo={`Opções de ${d.rotulo}`} itens={d.subdestinos ?? []} />
        {botao}
      </div>
    );
  };

  const anel = central?.progresso ?? null;
  const variante = central?.variante ?? 'padrao';

  return (
    <nav className="barra-inferior" aria-label={rotulo}>
      {destinos.slice(0, metade).map(desenhar)}
      {central !== undefined && (
        <button
          type="button"
          className={`barra-inferior-central variante-${variante}${anel !== null ? ' ocupado' : ''}${anel !== null && central.girar !== false ? ' girando' : ''}`}
          onClick={central.aoTocar}
          disabled={central.desabilitado === true}
          title={central.titulo}
          aria-label={central.nomeAcessivel ?? central.rotulo}
        >
          <span
            className="barra-inferior-disco"
            style={
              anel === null
                ? undefined
                : ({ ['--anel' as string]: `${Math.round(anel * 360)}deg` } as CSSProperties)
            }
          >
            <Icone nome={central.icone} tamanho={22} />
          </span>
          <span className="barra-inferior-rotulo" aria-hidden="true">
            {central.rotulo}
          </span>
        </button>
      )}
      {destinos.slice(metade).map(desenhar)}
    </nav>
  );
}

const MARGEM_DOS_SUBDESTINOS = 8;

/** Pílula flutuante acima do item ativo — auto-alinhada para nunca cortar nas bordas da tela. */
function Subdestinos({
  rotulo,
  itens,
}: {
  rotulo: string;
  itens: readonly SubdestinoInferior[];
}) {
  const grupo = useRef<HTMLDivElement>(null);

  const reposicionar = useCallback(() => {
    const el = grupo.current;
    if (el === null) return;
    el.style.setProperty('--desvio', '0px');
    const r = el.getBoundingClientRect();
    const largura = document.documentElement.clientWidth;
    let delta = 0;
    if (r.left < MARGEM_DOS_SUBDESTINOS) {
      delta = MARGEM_DOS_SUBDESTINOS - r.left;
    } else if (r.right > largura - MARGEM_DOS_SUBDESTINOS) {
      delta = largura - MARGEM_DOS_SUBDESTINOS - r.right;
    }
    el.style.setProperty('--desvio', `${Math.round(delta)}px`);
  }, []);

  useLayoutEffect(() => {
    reposicionar();
    window.addEventListener('resize', reposicionar);
    return () => window.removeEventListener('resize', reposicionar);
  }, [itens.length, reposicionar]);

  return (
    <div ref={grupo} className="barra-inferior-sub" role="group" aria-label={rotulo}>
      {itens.map((s) => (
        <button key={s.chave} type="button" aria-pressed={s.ativo} onClick={s.aoTocar}>
          {s.rotulo}
          {(s.selo ?? 0) > 0 && (
            <span className="sub-selo">{(s.selo ?? 0) > 99 ? '99+' : s.selo}</span>
          )}
        </button>
      ))}
    </div>
  );
}

export const Veu = ({ visivel, aoTocar }: { visivel: boolean; aoTocar: () => void }) => (
  <div className={`veu${visivel ? ' visivel' : ''}`} onClick={aoTocar} aria-hidden="true" />
);

/** Bottom-sheet mobile animada (como a `Folha` do CSmanager) para ações rápidas do modo espectador/menus. */
export function Folha({
  titulo,
  aoFechar,
  children,
}: {
  titulo: string;
  aoFechar: () => void;
  children: ReactNode | ((fechar: () => void) => ReactNode);
}) {
  const [saindo, setSaindo] = useState(false);
  const toque = useRef<number | null>(null);
  const painel = useRef<HTMLDivElement>(null);

  const pedirParaFechar = useCallback(() => {
    if (menosMovimento()) aoFechar();
    else setSaindo(true);
  }, [aoFechar]);

  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') pedirParaFechar();
    };
    window.addEventListener('keydown', aoTeclar);
    painel.current?.focus({ preventScroll: true });
    return () => window.removeEventListener('keydown', aoTeclar);
  }, [pedirParaFechar]);

  return createPortal(
    <div className={`folha-cortina${saindo ? ' saindo' : ''}`} onClick={pedirParaFechar}>
      <div
        ref={painel}
        className="folha"
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        onAnimationEnd={(e) => {
          if (saindo && e.target === e.currentTarget) aoFechar();
        }}
      >
        <div
          className="folha-alca"
          onTouchStart={(e) => {
            toque.current = e.touches[0]?.clientY ?? null;
          }}
          onTouchEnd={(e) => {
            const y = e.changedTouches[0]?.clientY;
            if (toque.current !== null && y !== undefined && y - toque.current > ARRASTO_QUE_FECHA) {
              pedirParaFechar();
            }
            toque.current = null;
          }}
        >
          <span />
        </div>
        <header className="folha-topo">
          <h3>{titulo}</h3>
          <button type="button" className="folha-fechar" onClick={pedirParaFechar} aria-label="Fechar">
            <Icone nome="fechar" tamanho={18} />
          </button>
        </header>
        <div className="folha-corpo">
          {typeof children === 'function' ? children(pedirParaFechar) : children}
        </div>
      </div>
    </div>,
    document.body,
  );
}
