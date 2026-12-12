import { useRef, useCallback, memo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDatabaseStore } from '../store/database';
import { useGameStore } from '../store/game';
import { Escudo } from '../components/Escudo';
import { exportarSaveJSON } from '../io/exportar';
import { importarSaveJSON } from '../io/importar';
import { useInstalacaoPWA } from '../lib/pwa';

export const Menu = memo(function Menu() {
  const navigate = useNavigate();
  const pwa = useInstalacaoPWA();
  const fileRef = useRef<HTMLInputElement>(null);
  const timeUsuarioId = useGameStore((s) => s.timeUsuarioId);
  const modoEspectador = useGameStore((s) => s.modoEspectador);
  const time = useDatabaseStore((s) => s.times.find(t => t.id === timeUsuarioId));
  const iniciarModoEspectador = useGameStore((s) => s.iniciarModoEspectador);
  const resetSeed = useDatabaseStore((s) => s.resetSeed);
  const resetGame = useGameStore((s) => s.reset);

  const handleImport = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await importarSaveJSON(file);
      alert('Save importado com sucesso!');
    } catch (err) {
      alert('Erro ao importar: ' + (err as Error).message);
    } finally {
      e.target.value = '';
    }
  }, []);

  const novoJogo = useCallback(() => {
    if (window.location.search.includes('skipConfirm') || confirm('Iniciar novo jogo de carreira? Isso irá manter o banco de dados atual mas resetar a temporada.')) {
      resetGame();
      navigate('/iniciar-carreira');
    }
  }, [resetGame, navigate]);

  const novoJogoEspectador = useCallback(() => {
    if (window.location.search.includes('skipConfirm') || confirm('Iniciar nova simulação em Modo Espectador? Isso irá manter o banco de dados atual mas resetar a temporada.')) {
      resetGame();
      iniciarModoEspectador();
      navigate('/escritorio');
    }
  }, [resetGame, iniciarModoEspectador, navigate]);

  const resetarTudo = useCallback(() => {
    if (confirm('Resetar TUDO ao seed inicial? Você perderá todas as customizações.')) {
      resetSeed();
      resetGame();
    }
  }, [resetSeed, resetGame]);

  const hasActiveGame = !!(timeUsuarioId || modoEspectador);

  return (
    <div className="menu-screen">
      <style>{`
        .menu-inner {
          position: relative; z-index: 1; width: 100%;
          display: flex; flex-direction: column; align-items: center;
        }
        .menu-badge {
          font-size: 0.62rem; letter-spacing: 4px; text-transform: uppercase;
          color: var(--primary); font-weight: 800; margin-bottom: 0.6rem;
          padding: 0.35rem 1rem;
          border: 1px solid rgba(0, 122, 204, 0.25);
          border-radius: 4px;
          background: rgba(0, 122, 204, 0.06);
        }
        .menu-version {
          color: var(--muted);
          font-size: 0.72rem;
          margin-top: 2.5rem;
          opacity: 0.5;
          letter-spacing: 0.3px;
        }
        .menu-divider {
          width: 60px; height: 2px;
          background: linear-gradient(90deg, transparent, var(--primary), transparent);
          margin: 1.2rem auto 1.6rem;
          border: none;
        }
        .menu-actions-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 0.5rem;
          min-width: 320px;
          max-width: 460px;
          width: 100%;
        }
        .menu-actions-grid .menu-btn-primary {
          grid-column: 1 / -1;
        }
        .menu-actions-grid button {
          padding: 0.7rem 1rem;
          font-size: 0.88rem;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 0.4rem;
        }
        .menu-actions-grid button.secondary {
          font-size: 0.82rem;
        }
        .menu-actions-grid button.ghost {
          grid-column: 1 / -1;
          font-size: 0.78rem;
          opacity: 0.7;
        }
      `}</style>
      <div className="menu-inner">
        <div className="menu-badge">⚽ Football Manager</div>
        <h1>Pro Manager<span className="brand-dot">.</span></h1>
        <p className="subtitle">Construa seu mundo do futebol. Comande. Conquiste.</p>
        {hasActiveGame && time && (
          <div className="team-header" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: '1rem' }}>
            <Escudo src={time.escudo} nome={time.nome} size="lg" cor1={time.corPrimaria} cor2={time.corSecundaria} />
            <h2 style={{ marginTop: '0.5rem', fontSize: '1.2rem', color: 'var(--primary)' }}>{time.nome}</h2>
          </div>
        )}
        <hr className="menu-divider" />
        <div className="menu-actions-grid">
          {hasActiveGame && (
            <button className="menu-btn-primary" onClick={() => navigate('/escritorio')}>
              ▶ {timeUsuarioId ? 'Continuar Carreira' : 'Continuar Simulação'}
            </button>
          )}
          <button onClick={novoJogo} className={hasActiveGame ? 'secondary' : 'menu-btn-primary'}>
            🆕 Novo Jogo
          </button>
          <button onClick={novoJogoEspectador} className="secondary">
            📺 Espectador
          </button>
          <button className="secondary" onClick={() => navigate('/tutorial')}>
            📖 Tutorial
          </button>
          <button className="secondary" onClick={() => navigate('/editor')}>
            🛠️ Editor DB
          </button>
          <button className="secondary" onClick={() => fileRef.current?.click()}>
            📥 Importar
          </button>
          <button className="secondary" onClick={exportarSaveJSON}>
            📤 Exportar
          </button>
          {pwa.disponivel && (
            <button className="success" style={{ gridColumn: '1 / -1' }} onClick={() => void pwa.instalar()}>
              📲 Instalar App no Dispositivo
            </button>
          )}
          <button className="ghost" onClick={resetarTudo}>
            ♻️ Resetar ao Seed
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            style={{ display: 'none' }}
            onChange={handleImport}
          />
        </div>
        <div className="menu-version">Pro Manager v1.0 — Football Manager Simulator</div>
      </div>
    </div>
  );
});

