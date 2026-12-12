import { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useNavigate } from 'react-router-dom';
import { useDatabaseStore } from '../store/database';
import { useGameStore } from '../store/game';
import { Escudo } from '../components/Escudo';

import { formatMoney } from '../lib/format';

export function SelecionarTime() {
  const navigate = useNavigate();
  const { times, ligas } = useDatabaseStore(useShallow((s) => ({ times: s.times, ligas: s.ligas })));
  const iniciarCarreira = useGameStore((s) => s.iniciarCarreira);
  const [ligaId, setLigaId] = useState(ligas[0]?.id ?? '');

  const liga = ligas.find((l) => l.id === ligaId);
  const timesDaLiga = liga
    ? times.filter((t) => liga.timesIds.includes(t.id)).sort((a, b) => b.overall - a.overall)
    : [];

  function escolher(timeId: string) {
    if (!liga) return;
    if (liga.timesIds.length < 2) {
      alert('A liga precisa de pelo menos 2 times.');
      return;
    }
    iniciarCarreira(timeId, liga.id);
    navigate('/escritorio');
  }

  return (
    <div>
      <div className="card">
        <div className="section-title">Início de Carreira</div>
        <h2 style={{ marginTop: 0 }}>Escolha sua liga e seu clube</h2>
        <label>Liga / Competição</label>
        <select value={ligaId} onChange={(e) => setLigaId(e.target.value)} style={{ maxWidth: 460 }}>
          {ligas.map((l) => (
            <option key={l.id} value={l.id}>
              {l.nome} · {l.timesIds.length} times
            </option>
          ))}
        </select>
      </div>

      <div className="grid">
        {timesDaLiga.map((t) => (
          <div
            key={t.id}
            className="time-card"
            onClick={() => escolher(t.id)}
            style={{ ['--tc-1' as string]: t.corPrimaria, ['--tc-2' as string]: t.corSecundaria }}
          >
            <Escudo src={t.escudo} nome={t.nome} size="lg" cor1={t.corPrimaria} cor2={t.corSecundaria} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="nome" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.nome}</div>
              <div className="info">{t.cidade || t.estadio}</div>
              <div className="info">{t.jogadores.length} jogadores · {formatMoney(t.saldo)}</div>
            </div>
          </div>
        ))}
        {timesDaLiga.length === 0 && (
          <p className="muted">Esta liga não tem times. Use o Editor para adicionar times à competição.</p>
        )}
      </div>
    </div>
  );
}
