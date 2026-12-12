import { useState, memo } from 'react';

type Props = {
  src?: string;
  nome: string;
  size?: 'sm' | 'lg' | 'xl';
  cor1?: string;
  cor2?: string;
};

export const Escudo = memo(function Escudo({ src, nome, size, cor1, cor2 }: Props) {
  const [erro, setErro] = useState(false);
  const cls = size === 'sm' ? 'escudo sm' : size === 'lg' ? 'escudo lg' : size === 'xl' ? 'escudo xl' : 'escudo';
  if (!src || erro) {
    const inicial = nome.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase();
    const bg = cor1
      ? `linear-gradient(135deg, ${cor1}, ${cor2 ?? cor1})`
      : 'linear-gradient(135deg, var(--surface-3), var(--surface-2))';
    return (
      <div
        className={cls}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontWeight: 800,
          background: bg,
          color: '#fff',
          textShadow: '0 1px 2px rgba(0,0,0,0.6)',
          fontSize: size === 'xl' ? '2rem' : size === 'lg' ? '1.25rem' : '0.75rem',
        }}
      >
        {inicial}
      </div>
    );
  }
  return <img className={cls} src={src} alt={nome} onError={() => setErro(true)} loading="lazy" />;
});

