import { useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useDatabaseStore } from '../../store/database';
import { SearchableSelect } from '../../components/SearchableSelect';
import { zonaMoveTime } from '../../engine/zonas';
import type { Liga } from '../../types/domain';

export function LigaClassificacao({ liga }: { liga: Liga }) {
  const { ligas, addZona, updateZona, deleteZona } = useDatabaseStore(useShallow((s) => ({ ligas: s.ligas, addZona: s.addZona, updateZona: s.updateZona, deleteZona: s.deleteZona })));
  const ligasDestinoOptions = ligas
    .filter((l) => l.id !== liga.id)
    .map((l) => ({ value: l.id, label: l.nome, hint: `Div ${l.divisao}` }));

  return (
    <div>
      <div className="flex between" style={{ marginBottom: '1rem' }}>
        <p className="muted" style={{ margin: 0 }}>
          Defina zonas de promoção, rebaixamento ou classificação para outras competições.
        </p>
        <button onClick={() => addZona(liga.id)}>+ Nova Zona</button>
      </div>

      {(liga.zonasClassificacao ?? []).length === 0 && (
        <p className="muted" style={{ textAlign: 'center', padding: '2rem' }}>
          Nenhuma zona configurada.
        </p>
      )}

      {(liga.zonasClassificacao ?? []).map((z) => (
        <ZonaCard
          key={z.id}
          liga={liga}
          zona={z}
          ligasDestinoOptions={ligasDestinoOptions}
          ligas={ligas}
          onUpdate={(patch) => updateZona(liga.id, z.id, patch)}
          onDelete={() => {
            if (confirm(`Deletar zona "${z.nome}"?`)) deleteZona(liga.id, z.id);
          }}
        />
      ))}
    </div>
  );
}

type ZonaCardProps = {
  liga: Liga;
  zona: Liga['zonasClassificacao'][number];
  ligasDestinoOptions: { value: string; label: string; hint?: string }[];
  ligas: Liga[];
  onUpdate: (patch: Partial<Liga['zonasClassificacao'][number]>) => void;
  onDelete: () => void;
};

function ZonaCard({ liga, zona: z, ligasDestinoOptions, ligas, onUpdate, onDelete }: ZonaCardProps) {
  const ligaDestino = z.ligaDestinoId ? ligas.find((l) => l.id === z.ligaDestinoId) : null;
  // Com destino explícito é o motor que decide mover vs qualificar (engine/zonas) — o
  // `mantemNaLiga` não entra na conta, então a caixa não deve dar a impressão de que entra.
  const ehQualificacao = ligaDestino != null && !zonaMoveTime(liga, z, ligaDestino);
  const estagiosDestino = ligaDestino
    ? [...(ligaDestino.estagios ?? [])].sort((a, b) => a.ordem - b.ordem)
    : [];
  const estagiosOptions = estagiosDestino.map((e, i) => ({
    value: e.id,
    label: `${i + 1}. ${e.nome}`,
    hint: `${e.formato} · ${e.vagas} vagas${e.ehFinal ? ' · final' : ''}`,
  }));

  useEffect(() => {
    if (ligaDestino && estagiosDestino.length === 1 && z.estagioDestinoId !== estagiosDestino[0].id) {
      onUpdate({ estagioDestinoId: estagiosDestino[0].id });
    }
    if (ligaDestino && !estagiosDestino.find((e) => e.id === z.estagioDestinoId)) {
      if (estagiosDestino.length > 0) {
        onUpdate({ estagioDestinoId: estagiosDestino[0].id });
      } else {
        onUpdate({ estagioDestinoId: null });
      }
    }
    if (!ligaDestino && z.estagioDestinoId !== null) {
      onUpdate({ estagioDestinoId: null });
    }
  }, [ligaDestino, estagiosDestino, z.estagioDestinoId]);

  return (
    <div className="zona-card" style={{ borderLeftColor: z.cor }}>
      <div className="form-grid">
        <div>
          <label>Nome da zona</label>
          <input
            value={z.nome}
            onChange={(e) => onUpdate({ nome: e.target.value })}
            placeholder="Ex: Promoção, Rebaixamento, Libertadores..."
          />
        </div>
        <div>
          <label>Posição início</label>
          <input
            type="number"
            min={1}
            value={z.posicaoInicio}
            onChange={(e) => onUpdate({ posicaoInicio: +e.target.value })}
          />
        </div>
        <div>
          <label>Posição fim</label>
          <input
            type="number"
            min={1}
            value={z.posicaoFim}
            onChange={(e) => onUpdate({ posicaoFim: +e.target.value })}
          />
        </div>
        <div>
          <label>Cor</label>
          <input
            type="color"
            value={z.cor}
            onChange={(e) => onUpdate({ cor: e.target.value })}
          />
        </div>
        <div style={{ gridColumn: '1 / -1' }}>
          <label>Competição destino</label>
          <SearchableSelect
            options={ligasDestinoOptions}
            value={z.ligaDestinoId}
            onChange={(v) => onUpdate({ ligaDestinoId: v, estagioDestinoId: null })}
            placeholder="Nenhuma (apenas posição final)"
          />
        </div>
        {ligaDestino && (
          <div style={{ gridColumn: '1 / -1' }}>
            <label>Estágio destino</label>
            {estagiosDestino.length === 0 ? (
              <p className="muted" style={{ margin: 0, fontSize: '0.8rem', padding: '0.5rem', background: 'var(--bg)', borderRadius: 6 }}>
                ⚠️ A competição destino não tem estágios configurados.
              </p>
            ) : (
              <SearchableSelect
                options={estagiosOptions}
                value={z.estagioDestinoId}
                onChange={(v) => onUpdate({ estagioDestinoId: v })}
                placeholder="Selecionar estágio..."
                disabled={estagiosDestino.length === 1}
              />
            )}
          </div>
        )}
        <div style={{ gridColumn: '1 / -1' }}>
          <label className="chk" style={{ opacity: ehQualificacao ? 0.55 : 1 }}>
            <input
              type="checkbox"
              checked={ehQualificacao ? true : z.mantemNaLiga}
              disabled={ehQualificacao}
              onChange={(e) => onUpdate({ mantemNaLiga: e.target.checked })}
            />
            <span>
              Manter time nesta competição
              <small style={{ display: 'block', color: 'var(--muted)' }}>
                {ehQualificacao ? (
                  <>
                    Esta zona é uma <strong>vaga de qualificação</strong>: o destino é uma copa que não
                    é uma divisão inferior, então o time disputa os dois torneios e continua aqui.
                    A opção não se aplica.
                  </>
                ) : (
                  <>
                    Marcado → vaga continental (time continua aqui).
                    Desmarcado → promoção/rebaixamento (time muda de liga ao fim da temporada).
                  </>
                )}
              </small>
            </span>
          </label>
        </div>
      </div>
      <div style={{ textAlign: 'right', marginTop: '0.5rem' }}>
        <button className="danger" style={{ padding: '0.3rem 0.7rem' }} onClick={onDelete}>
          🗑️ Remover Zona
        </button>
      </div>
    </div>
  );
}
