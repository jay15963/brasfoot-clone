import { useDatabaseStore } from '../../store/database';
import { useShallow } from 'zustand/react/shallow';
import type { Liga, Estagio, FormatoEstagio } from '../../types/domain';
import { FORMATOS_ESTAGIO } from '../../types/domain';
import { detalharOcupacao } from '../../engine/ocupacao';

export function LigaEstagios({ liga }: { liga: Liga }) {
  const { ligas, addEstagio, updateEstagio, deleteEstagio, reordenarEstagio } = useDatabaseStore(useShallow((s) => ({ ligas: s.ligas, addEstagio: s.addEstagio, updateEstagio: s.updateEstagio, deleteEstagio: s.deleteEstagio, reordenarEstagio: s.reordenarEstagio })));
  const estagiosOrd = [...(liga.estagios ?? [])].sort((a, b) => a.ordem - b.ordem);

  return (
    <div>
      <div className="flex between" style={{ marginBottom: '1rem' }}>
        <p className="muted" style={{ margin: 0 }}>
          Estrutura do campeonato em fases (ex: Fase de Grupos → Mata-mata → Final).
        </p>
        <button onClick={() => addEstagio(liga.id)}>+ Novo Estágio</button>
      </div>

      {estagiosOrd.length === 0 && (
        <p className="muted" style={{ textAlign: 'center', padding: '2rem' }}>
          Nenhum estágio configurado.
        </p>
      )}

      {estagiosOrd.map((e, i) => (
        <EstagioCard
          key={e.id}
          liga={liga}
          estagio={e}
          posicao={i}
          total={estagiosOrd.length}
          todasLigas={ligas}
          onUpdate={(patch) => updateEstagio(liga.id, e.id, patch)}
          onDelete={() => {
            if (confirm(`Deletar estágio "${e.nome}"?`)) deleteEstagio(liga.id, e.id);
          }}
          onMover={(dir) => reordenarEstagio(liga.id, e.id, dir)}
        />
      ))}
    </div>
  );
}

type CardProps = {
  liga: Liga;
  estagio: Estagio;
  posicao: number;
  total: number;
  todasLigas: Liga[];
  onUpdate: (patch: Partial<Estagio>) => void;
  onDelete: () => void;
  onMover: (dir: -1 | 1) => void;
};

function EstagioCard({ liga, estagio: e, posicao, total, todasLigas, onUpdate, onDelete, onMover }: CardProps) {
  const det = detalharOcupacao(liga, e, todasLigas);
  const dinamico = !!e.vagasDinamicas;
  const pct = e.vagas > 0 ? Math.min(100, (det.ocupado / e.vagas) * 100) : 0;
  const corBarra =
    det.ocupado === 0 ? 'var(--muted)' :
    det.ocupado > e.vagas ? 'var(--danger)' :
    det.ocupado === e.vagas ? 'var(--primary)' :
    'var(--accent)';
  // Mínimo de times para iniciar (Liga/MataMata 2; Grupos 3; e sempre > classificam ao próximo).
  const minBase = e.formato === 'Grupos' ? 3 : 2;
  const minTimes = e.ehFinal ? minBase : Math.max(minBase, (e.classificamProximo || 0) + 1);

  const classifPar = e.classificamProximo % 2 === 0;
  const classifEhPotenciaDe2 = e.classificamProximo > 0 && (e.classificamProximo & (e.classificamProximo - 1)) === 0;
  const grupoEhPar = e.qtdGrupos % 2 === 0;

  let avisoMata = '';
  if (e.formato === 'MataMata' && !e.ehFinal && e.classificamProximo > 0) {
    if (!classifEhPotenciaDe2) {
      avisoMata = 'Classificam um número não potência de 2 → será usada classificação geral (melhores N).';
    } else if (e.classificamProximo >= 4) {
      const fase = e.classificamProximo === 4 ? 'semifinais' : e.classificamProximo === 8 ? 'quartas' : `${e.classificamProximo} avos`;
      avisoMata = `Estágio finaliza nas ${fase} (não tem final).`;
    }
  }

  return (
    <div className="zona-card" style={{ borderLeftColor: e.ehFinal ? 'var(--accent)' : 'var(--primary)' }}>
      <div className="flex between" style={{ marginBottom: '0.75rem' }}>
        <div className="flex">
          <strong style={{ color: 'var(--accent)' }}>Estágio {posicao + 1}</strong>
          {e.ehFinal && <span className="tag-zona" style={{ background: 'var(--accent)', color: '#0f172a' }}>FINAL</span>}
        </div>
        <div className="flex">
          <button className="ghost" disabled={posicao === 0} onClick={() => onMover(-1)} style={{ padding: '0.25rem 0.5rem' }}>▲</button>
          <button className="ghost" disabled={posicao === total - 1} onClick={() => onMover(1)} style={{ padding: '0.25rem 0.5rem' }}>▼</button>
          <button className="danger" onClick={onDelete} style={{ padding: '0.25rem 0.5rem' }}>🗑️</button>
        </div>
      </div>

      {dinamico ? (
        <div style={{ marginBottom: '0.75rem', fontSize: '0.78rem', padding: '0.5rem 0.6rem', background: 'var(--bg)', borderRadius: 6, borderLeft: '3px solid var(--info)' }}>
          <span style={{ color: 'var(--info)', fontWeight: 600 }}>♾️ Número de times dinâmico</span>
          <span className="muted"> — entram todos os que se classificarem{(e.limiteVagas ?? 0) > 0 ? `, até no máximo ${e.limiteVagas}` : ' (sem limite)'}. Mínimo {minTimes} p/ iniciar, senão a edição é cancelada na temporada.</span>
        </div>
      ) : (
        <div style={{ marginBottom: '0.75rem' }}>
          <div className="flex between" style={{ fontSize: '0.8rem', marginBottom: '0.25rem' }}>
            <span className="muted">Ocupação de vagas</span>
            <span><strong style={{ color: corBarra }}>{det.ocupado}</strong> / {e.vagas}</span>
          </div>
          <div style={{ height: 10, background: 'var(--bg)', borderRadius: 5, overflow: 'hidden' }}>
            <div style={{ width: `${pct}%`, height: '100%', background: corBarra, transition: 'width 0.3s' }} />
          </div>
          <div className="flex" style={{ fontSize: '0.72rem', marginTop: '0.35rem', color: 'var(--muted)', gap: '1rem', flexWrap: 'wrap' }}>
            {det.manuais > 0 && <span>📋 Manuais: {det.manuais}</span>}
            {det.doEstagioAnterior > 0 && <span>⤴ Estágio anterior: {det.doEstagioAnterior}</span>}
            {det.deOutrasCompeticoes > 0 && (
              <span>🌐 Outras competições: {det.deOutrasCompeticoes}{det.periodicidade > 1 ? ` (${det.periodicidade}× ao longo dos anos)` : ''}</span>
            )}
            {det.porRanking > 0 && <span>🎯 Por ranking: {det.porRanking}</span>}
            {det.ocupado > e.vagas && <span style={{ color: 'var(--danger)' }}>⚠️ Excesso de {det.ocupado - e.vagas}</span>}
          </div>
          {det.periodicidade > 1 && (
            <p className="muted" style={{ margin: '0.4rem 0 0', fontSize: '0.72rem', padding: '0.4rem 0.5rem', background: 'var(--bg)', borderRadius: 6, borderLeft: '3px solid var(--info)' }}>
              🔁 Competição <strong>a cada {det.periodicidade} anos</strong>: os classificados por zona <strong>acumulam</strong> 1 por temporada ({det.periodicidade} edições) até a competição acontecer; as vagas por ranking entram só no ano da disputa.
            </p>
          )}
        </div>
      )}

      <div className="form-grid">
        <div>
          <label>Nome</label>
          <input value={e.nome} onChange={(ev) => onUpdate({ nome: ev.target.value })} />
        </div>
        <div>
          <label>Formato</label>
          <select value={e.formato} onChange={(ev) => onUpdate({ formato: ev.target.value as FormatoEstagio })}>
            {FORMATOS_ESTAGIO.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
        </div>
        {dinamico ? (
          <div>
            <label>Limite de times (0 = ilimitado)</label>
            <input
              type="number"
              min={0}
              value={e.limiteVagas ?? 0}
              onChange={(ev) => {
                const v = Math.max(0, +ev.target.value);
                onUpdate({ limiteVagas: v === 1 ? 2 : v }); // limite não pode ser 1
              }}
            />
            <small className="muted" style={{ fontSize: '0.72rem' }}>≥ 2 (o limite não pode ser 1).</small>
          </div>
        ) : (
          <div>
            <label>Vagas (times que entram)</label>
            <input type="number" min={0} value={e.vagas} onChange={(ev) => onUpdate({ vagas: +ev.target.value })} />
          </div>
        )}
        <div>
          <label className="chk" style={{ paddingTop: '1.4rem' }}>
            <input type="checkbox" checked={dinamico} onChange={(ev) => onUpdate({ vagasDinamicas: ev.target.checked })} />
            Sem limite de vagas (nº dinâmico de times)
          </label>
        </div>
        {!e.ehFinal && (
          <div>
            <label>Classificam ao próximo</label>
            <input type="number" min={0} value={e.classificamProximo} onChange={(ev) => onUpdate({ classificamProximo: +ev.target.value })} />
          </div>
        )}
        <div>
          <label className="chk" style={{ paddingTop: '1.4rem' }}>
            <input type="checkbox" checked={e.idaVolta} onChange={(ev) => onUpdate({ idaVolta: ev.target.checked })} />
            Ida e volta (desmarcado = jogo único)
          </label>
        </div>
      </div>

      {e.formato === 'Grupos' && dinamico && (
        <p className="muted" style={{ margin: '0.5rem 0 0', fontSize: '0.78rem', padding: '0.4rem 0.5rem', background: 'var(--bg)', borderRadius: 6 }}>
          ⚠️ Como o nº de times é dinâmico, se chegarem menos de 3 times o estágio vira <strong>mata-mata</strong> automaticamente.
        </p>
      )}

      {e.formato === 'Grupos' && (
        <div className="form-grid" style={{ marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px dashed var(--border)' }}>
          <div>
            <label>Qtd. de grupos</label>
            <input type="number" min={1} value={e.qtdGrupos} onChange={(ev) => onUpdate({ qtdGrupos: +ev.target.value })} />
          </div>
          {grupoEhPar ? (
            <div>
              <label>Classificam por grupo</label>
              <input type="number" min={0} value={e.classificamPorGrupo} onChange={(ev) => onUpdate({ classificamPorGrupo: +ev.target.value })} />
            </div>
          ) : (
            <div style={{ gridColumn: '1 / -1' }}>
              <label>Classificação por grupo</label>
              <p className="muted" style={{ margin: 0, fontSize: '0.8rem', padding: '0.5rem', background: 'var(--bg)', borderRadius: 6 }}>
                ℹ️ Número ímpar de grupos → classificação geral (os {e.classificamProximo || 'N'} melhores do estágio avançam).
              </p>
            </div>
          )}
        </div>
      )}

      {e.formato === 'MataMata' && (
        <div style={{ marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px dashed var(--border)' }}>
          {!e.ehFinal && (
            <>
              {!classifPar && e.classificamProximo > 0 && (
                <p className="muted" style={{ margin: '0 0 0.5rem', fontSize: '0.8rem', padding: '0.5rem', background: 'var(--bg)', borderRadius: 6 }}>
                  ℹ️ Número ímpar de classificados → classificação geral (melhores N do estágio).
                </p>
              )}
              {avisoMata && (
                <p style={{ margin: 0, fontSize: '0.8rem', padding: '0.5rem', background: 'var(--surface-2)', borderRadius: 6, borderLeft: '3px solid var(--accent)' }}>
                  {avisoMata}
                </p>
              )}
              <p className="muted" style={{ margin: '0.5rem 0 0', fontSize: '0.75rem' }}>
                Se número de times ≠ potência de 2, seeds maiores recebem bye.
              </p>
            </>
          )}
          {e.ehFinal && (
            <p className="muted" style={{ margin: 0, fontSize: '0.8rem' }}>
              Mata-mata final → termina em final (1 campeão).
            </p>
          )}
        </div>
      )}

      {e.formato === 'Liga' && (
        <div className="form-grid" style={{ marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px dashed var(--border)' }}>
          <div>
            <label>Qtd. de rodadas</label>
            <input type="number" min={0} value={e.qtdRodadas} onChange={(ev) => onUpdate({ qtdRodadas: +ev.target.value })} />
            <small className="muted" style={{ fontSize: '0.72rem' }}>0 = automático (todos contra todos)</small>
          </div>
        </div>
      )}
    </div>
  );
}
