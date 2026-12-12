import { useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useDatabaseStore } from '../store/database';
import { useGameStore } from '../store/game';
import { exportarSaveJSON } from '../io/exportar';
import { importarSaveJSON } from '../io/importar';
import { TimesTab } from './editor/TimesTab';
import { LigasTab } from './editor/LigasTab';
import { PaisesTab } from './editor/PaisesTab';
import { JogadoresTab } from './editor/JogadoresTab';

type Tab = 'times' | 'ligas' | 'paises' | 'jogadores';

export function EditorDB() {
  const [tab, setTab] = useState<Tab>('times');
  const fileRef = useRef<HTMLInputElement>(null);
  const db = useDatabaseStore(useShallow((s) => ({
    times: s.times, ligas: s.ligas, paises: s.paises, temporadaInicial: s.temporadaInicial,
    resetSeed: s.resetSeed, deletarTudo: s.deletarTudo, setTemporadaInicial: s.setTemporadaInicial,
  })));
  const resetarHistorico = useGameStore((s) => s.resetarHistorico);

  async function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await importarSaveJSON(file);
      alert('DB importado com sucesso!');
    } catch (err) {
      alert('Erro ao importar: ' + (err as Error).message);
    } finally {
      e.target.value = '';
    }
  }

  return (
    <div>
      <style>{`
        .editor-layout {
          display: grid;
          grid-template-columns: 200px 1fr;
          gap: 0;
          min-height: calc(100vh - 120px);
          background: var(--surface);
          border: 1px solid var(--border);
          border-radius: var(--radius);
          overflow: hidden;
        }
        @media (max-width: 768px) {
          .editor-layout {
            grid-template-columns: 1fr;
          }
          .editor-sidebar { display: none; }
          .editor-mobile-tabs { display: flex !important; }
        }
        .editor-sidebar {
          background: var(--bg-2);
          border-right: 1px solid var(--border);
          padding: 0;
          display: flex;
          flex-direction: column;
        }
        .editor-sidebar-header {
          padding: 1rem;
          border-bottom: 1px solid var(--border);
        }
        .editor-sidebar-header h3 {
          margin: 0;
          font-size: 0.88rem;
          font-weight: 700;
          color: var(--text);
        }
        .editor-sidebar-header p {
          margin: 0.2rem 0 0;
          font-size: 0.72rem;
          color: var(--muted);
        }
        .editor-sidebar-nav {
          padding: 0.5rem 0;
          flex: 1;
        }
        .editor-sidebar-nav button {
          width: 100%;
          background: transparent;
          color: var(--text-secondary);
          border: none;
          border-radius: 0;
          padding: 0.65rem 1rem;
          font-size: 0.84rem;
          font-weight: 500;
          text-align: left;
          display: flex;
          align-items: center;
          gap: 0.6rem;
          box-shadow: none;
          transition: all 0.1s;
        }
        .editor-sidebar-nav button:hover:not(:disabled) {
          background: rgba(255,255,255,0.03);
          color: var(--text);
          transform: none;
          box-shadow: none;
        }
        .editor-sidebar-nav button.active {
          background: rgba(37, 99, 235, 0.08);
          color: var(--primary);
          border-left: 3px solid var(--primary);
          font-weight: 600;
        }
        .editor-sidebar-nav .tab-count {
          margin-left: auto;
          font-size: 0.72rem;
          background: var(--surface-3);
          padding: 0.1rem 0.4rem;
          border-radius: 4px;
          color: var(--muted);
          font-weight: 700;
        }
        .editor-sidebar-actions {
          padding: 0.75rem;
          border-top: 1px solid var(--border);
          display: flex;
          flex-direction: column;
          gap: 0.35rem;
        }
        .editor-sidebar-actions button {
          padding: 0.45rem 0.7rem;
          font-size: 0.78rem;
          border-radius: var(--radius-sm);
          text-align: center;
          justify-content: center;
        }
        .editor-main {
          padding: 1.25rem;
          overflow-y: auto;
          background: var(--surface);
        }
        .editor-mobile-tabs {
          display: none;
          border-bottom: 1px solid var(--border);
          padding: 0.5rem;
          gap: 0.25rem;
          flex-wrap: wrap;
          background: var(--bg-2);
        }
      `}</style>

      <div className="editor-layout">
        {/* Sidebar */}
        <div className="editor-sidebar">
          <div className="editor-sidebar-header">
            <h3>🛠️ Editor de Dados</h3>
            <p>Gerencie seu banco de dados</p>
          </div>
          <div className="editor-sidebar-nav">
            <button className={tab === 'times' ? 'active' : ''} onClick={() => setTab('times')}>
              ⚽ Times <span className="tab-count">{db.times.length}</span>
            </button>
            <button className={tab === 'ligas' ? 'active' : ''} onClick={() => setTab('ligas')}>
              🏆 Competições <span className="tab-count">{db.ligas.length}</span>
            </button>
            <button className={tab === 'jogadores' ? 'active' : ''} onClick={() => setTab('jogadores')}>
              👤 Jogadores <span className="tab-count">{db.times.reduce((s, t) => s + t.jogadores.length, 0)}</span>
            </button>
            <button className={tab === 'paises' ? 'active' : ''} onClick={() => setTab('paises')}>
              🌎 Países <span className="tab-count">{db.paises.length}</span>
            </button>
          </div>
          <div className="editor-sidebar-actions">
            <div style={{ marginBottom: '0.35rem' }}>
              <label style={{ marginBottom: '0.25rem' }}>Temporada inicial</label>
              <input
                type="number"
                value={db.temporadaInicial}
                onChange={(e) => db.setTemporadaInicial(+e.target.value)}
                title="Ano em que o save começa — todas as competições iniciam nesta temporada."
              />
            </div>
            <button className="secondary" onClick={exportarSaveJSON}>📤 Exportar JSON</button>
            <button className="secondary" onClick={() => fileRef.current?.click()}>📥 Importar JSON</button>
            <button className="ghost" onClick={() => {
              if (confirm('Resetar HISTÓRICO do banco?\n\nIsto zera: pontos de ranking, temporadas, dinheiro, transferências, estatísticas dos jogadores e participantes das copas.\n\nMANTÉM: times, ligas, jogadores e países.')) {
                resetarHistorico();
                alert('Histórico resetado. Times, ligas e jogadores foram mantidos.');
              }
            }}>🧹 Resetar Histórico</button>
            <button className="ghost text-danger" onClick={() => {
              if (confirm('Resetar TUDO ao seed inicial? Apaga todas as customizações (times, ligas, jogadores).')) db.resetSeed();
            }}>♻️ Reset Total (seed)</button>
            <button className="ghost text-danger" onClick={() => {
              if (confirm('Deletar TODOS os campeonatos, jogadores, times e países do banco de dados?\n\nEsta ação removerá todos os dados permanentemente.')) {
                db.deletarTudo();
              }
            }}>🗑️ Deletar Banco de Dados</button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json"
              style={{ display: 'none' }}
              onChange={handleImport}
            />
          </div>
        </div>

        {/* Mobile tabs + actions fallback */}
        <div className="editor-mobile-tabs">
          <button className={`secondary action-btn ${tab === 'times' ? 'active' : ''}`} onClick={() => setTab('times')}>
            ⚽ Times ({db.times.length})
          </button>
          <button className={`secondary action-btn ${tab === 'ligas' ? 'active' : ''}`} onClick={() => setTab('ligas')}>
            🏆 Ligas ({db.ligas.length})
          </button>
          <button className={`secondary action-btn ${tab === 'jogadores' ? 'active' : ''}`} onClick={() => setTab('jogadores')}>
            👤 Jogadores
          </button>
          <button className={`secondary action-btn ${tab === 'paises' ? 'active' : ''}`} onClick={() => setTab('paises')}>
            🌎 Países ({db.paises.length})
          </button>
          <div style={{ flexBasis: '100%', display: 'flex', flexWrap: 'wrap', gap: '0.3rem', alignItems: 'center', marginTop: '0.25rem', paddingTop: '0.35rem', borderTop: '1px solid var(--border-soft)' }}>
            <label style={{ margin: 0, fontSize: '0.62rem' }}>Ano:</label>
            <input
              type="number"
              value={db.temporadaInicial}
              onChange={(e) => db.setTemporadaInicial(+e.target.value)}
              style={{ width: 68, padding: '0.2rem 0.35rem', fontSize: '0.72rem' }}
            />
            <button className="secondary action-btn" onClick={exportarSaveJSON}>📤 Exportar</button>
            <button className="secondary action-btn" onClick={() => fileRef.current?.click()}>📥 Importar</button>
            <button className="ghost action-btn" onClick={() => {
              if (confirm('Resetar HISTÓRICO do banco?')) {
                resetarHistorico();
                alert('Histórico resetado.');
              }
            }}>🧹 Hist.</button>
            <button className="ghost action-btn text-danger" onClick={() => {
              if (confirm('Resetar TUDO ao seed inicial?')) db.resetSeed();
            }}>♻️ Seed</button>
          </div>
        </div>

        {/* Main content */}
        <div className="editor-main">
          {tab === 'times' && <TimesTab />}
          {tab === 'ligas' && <LigasTab />}
          {tab === 'jogadores' && <JogadoresTab />}
          {tab === 'paises' && <PaisesTab />}
        </div>
      </div>
    </div>
  );
}
