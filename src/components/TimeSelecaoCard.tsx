import { useMemo } from 'react';
import { useDatabaseStore } from '../store/database';
import { Escudo } from './Escudo';

import { forcaElenco } from '../engine/economia';
import { formatMoney } from '../lib/format';
import type { Liga } from '../types/domain';

/**
 * Card de detalhe de um clube para SELEÇÃO (início de carreira / clubes interessados): escudo, infos,
 * força do elenco, competições da 1ª temporada e um botão de "assumir".
 */
export function TimeSelecaoCard({
  timeId,
  ligas,
  onAssumir,
  assumirLabel,
  assumirDisabled,
}: {
  timeId: string | null;
  /** Ligas de referência para listar as competições (projetadas no início; reais no dashboard). */
  ligas: Liga[];
  onAssumir: (timeId: string) => void;
  assumirLabel: string;
  assumirDisabled?: boolean;
}) {
  const times = useDatabaseStore((s) => s.times);
  const paises = useDatabaseStore((s) => s.paises);
  const time = times.find((t) => t.id === timeId);

  const competicoes = useMemo(
    () => (timeId ? ligas.filter((l) => (l.timesIds ?? []).includes(timeId)).sort((a, b) => a.nivel - b.nivel) : []),
    [ligas, timeId],
  );

  if (!time) {
    return (
      <div className="isc-card isc-card-empty">
        <div style={{ fontSize: '2.4rem', opacity: 0.35 }}>🛡️</div>
        <p className="muted" style={{ margin: '0.5rem 0 0' }}>Selecione um clube para ver os detalhes.</p>
      </div>
    );
  }

  const forca = forcaElenco(time);
  const pais = paises.find((p) => p.id === time.paisId);
  const nivelGrad: Record<number, string> = {
    1: 'linear-gradient(115deg,#b45309,#78350f)', 2: 'linear-gradient(115deg,#b91c1c,#7f1d1d)',
    3: 'linear-gradient(115deg,#15803d,#14532d)', 4: 'linear-gradient(115deg,#1d4ed8,#1e3a8a)',
    5: 'linear-gradient(115deg,#4b5563,#1f2937)',
  };

  return (
    <div className="isc-card">
      <div className="isc-card-hero" style={{ ['--tc-1' as string]: time.corPrimaria, ['--tc-2' as string]: time.corSecundaria }}>
        <Escudo src={time.escudo} nome={time.nome} size="xl" cor1={time.corPrimaria} cor2={time.corSecundaria} />
        <div style={{ minWidth: 0 }}>
          <div className="isc-card-nome">{time.nome}</div>
          <div className="isc-card-sub">{time.apelido || time.cidade}{pais ? ` · ${pais.nome}` : ''}</div>
        </div>
      </div>

      <div className="isc-card-body">
        <div className="isc-stats">
          <div className="isc-stat"><span>Overall</span><b>{time.overall}</b></div>
          <div className="isc-stat"><span>Força do elenco</span><b>{forca}</b></div>
          <div className="isc-stat"><span>Elenco</span><b>{time.jogadores.length}</b></div>
          <div className="isc-stat"><span>Caixa</span><b style={{ color: (time.saldo ?? 0) < 0 ? 'var(--danger)' : 'var(--success-dark)' }}>{formatMoney(time.saldo)}</b></div>
        </div>
        <div className="isc-info-row">🏟️ {time.estadio || '—'} · {time.capacidade?.toLocaleString('pt-BR') ?? 0} lugares · {time.cidade || '—'}</div>

        <div className="isc-comp-title">🏆 Competições nesta temporada</div>
        {competicoes.length > 0 ? (
          <div className="isc-comps">
            {competicoes.map((l) => (
              <span key={l.id} className="isc-comp-chip">
                <span className="isc-comp-nivel" style={{ background: nivelGrad[l.nivel] }}>N{l.nivel}</span>
                {l.nome}
              </span>
            ))}
          </div>
        ) : (
          <p className="muted" style={{ fontSize: '0.82rem', margin: '0.25rem 0' }}>Sem competições definidas para este clube.</p>
        )}

        <button className="success isc-assumir" onClick={() => onAssumir(time.id)} disabled={assumirDisabled}>
          {assumirLabel}
        </button>
      </div>
    </div>
  );
}
