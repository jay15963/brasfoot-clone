import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useDatabaseStore } from '../../store/database';
import { SearchableSelect, SearchableMultiSelect } from '../../components/SearchableSelect';
import { CONTINENTES, TAMANHOS_LIGA, PERIODICIDADES, PERIODICIDADE_LABEL, type Liga, type TamanhoLiga, type Continente } from '../../types/domain';

type Props = {
  liga: Partial<Liga>;
  onChange: (patch: Partial<Liga>) => void;
};

export function LigaDetalhesForm({ liga, onChange }: Props) {
  const { paises, estados } = useDatabaseStore(useShallow((s) => ({ paises: s.paises, estados: s.estados })));

  const paisesOptions = useMemo(
    () => paises.map((p) => ({ value: p.id, label: p.nome, hint: p.continente })),
    [paises],
  );
  const estadosOptions = useMemo(
    () => estados.filter((e) => e.paisId === liga.paisId).map((e) => ({ value: e.id, label: e.nome })),
    [estados, liga.paisId],
  );
  const continentesOptions = CONTINENTES.map((c) => ({ value: c, label: c }));

  return (
    <div className="form-grid">
      <div style={{ gridColumn: '1 / -1' }}>
        <label>Nome*</label>
        <input value={liga.nome ?? ''} onChange={(e) => onChange({ nome: e.target.value })} />
      </div>
      <div>
        <label>Divisão</label>
        <input type="number" min={1} value={liga.divisao ?? 1} onChange={(e) => onChange({ divisao: +e.target.value })} />
      </div>
      <div>
        <label>Nível (1–5)</label>
        <select value={liga.nivel ?? 1} onChange={(e) => onChange({ nivel: +e.target.value as Liga['nivel'] })}>
          {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </div>
      <div>
        <label>Tamanho</label>
        <select
          value={liga.tamanho ?? 'Nacional'}
          onChange={(e) => onChange({
            tamanho: e.target.value as TamanhoLiga,
            continentes: [],
            continente: null,
            paisId: null,
            estadoId: null,
          })}
        >
          {TAMANHOS_LIGA.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
      </div>

      <div style={{ gridColumn: '1 / -1' }}>
        <label>Tipo de competição</label>
        <div className="flex wrap" style={{ gap: '0.5rem' }}>
          <label className="chk" style={{ margin: 0, cursor: 'pointer' }}>
            <input
              type="radio"
              name={`tipo-${liga.id}`}
              checked={(liga.tipoCompeticao ?? 'liga') === 'liga'}
              onChange={() => onChange({ tipoCompeticao: 'liga' })}
            />
            <span>🏆 Liga (mantém vagas entre temporadas)</span>
          </label>
          <label className="chk" style={{ margin: 0, cursor: 'pointer' }}>
            <input
              type="radio"
              name={`tipo-${liga.id}`}
              checked={liga.tipoCompeticao === 'copa'}
              onChange={() => onChange({ tipoCompeticao: 'copa' })}
            />
            <span>🥇 Copa (reseta participantes a cada temporada)</span>
          </label>
        </div>
        <small className="muted" style={{ display: 'block', marginTop: '0.3rem' }}>
          Copa → a cada temporada os participantes são limpos e repreenchidos pelas zonas de classificação e regras de ranking.
        </small>
      </div>

      <div>
        <label>Periodicidade</label>
        <select
          value={liga.periodicidadeAnos ?? 1}
          onChange={(e) => onChange({ periodicidadeAnos: +e.target.value })}
        >
          {PERIODICIDADES.map((n) => (
            <option key={n} value={n}>{PERIODICIDADE_LABEL[n]}</option>
          ))}
        </select>
        <small className="muted" style={{ display: 'block', marginTop: '0.3rem' }}>
          A cada N anos a competição acontece; nos anos intermediários fica <strong>dormente</strong> e vai
          <strong> acumulando</strong> os classificados (ideal p/ Mundial de Clubes de 4 em 4 anos).
          Uma copa periódica só reseta os participantes <strong>depois</strong> que a edição é disputada.
        </small>
        {(liga.periodicidadeAnos ?? 1) > 1 && (
          <div style={{ marginTop: '0.5rem' }}>
            <label>Ano da 1ª edição (âncora)</label>
            <input
              type="number"
              placeholder="ex.: 2026 (vazio = início do save)"
              value={liga.anoInicio ?? ''}
              onChange={(e) => onChange({ anoInicio: e.target.value === '' ? undefined : Math.round(+e.target.value) })}
            />
            <small className="muted" style={{ display: 'block', marginTop: '0.3rem' }}>
              As edições caem nos anos <strong>âncora + N</strong>: Copa de 2026 com periodicidade 4 → 2030, 2034…
              Se o save começar no meio do ciclo, as vagas que não acumularam são completadas pelo
              <strong> ranking do escopo de origem</strong> de cada zona.
            </small>
          </div>
        )}
      </div>

      <div style={{ gridColumn: '1 / -1' }}>
        <label className="chk" style={{ margin: 0, cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={!!liga.competicaoSelecoes}
            onChange={(e) => onChange({ competicaoSelecoes: e.target.checked })}
          />
          <span>🏳️ Competição de SELEÇÕES nacionais</span>
        </label>
        <small className="muted" style={{ display: 'block', margin: '0.3rem 0 0.6rem' }}>
          Os participantes passam a ser <strong>seleções</strong> (nunca clubes). O prestígio vem do
          tamanho: <strong>Mundial</strong> = Copa do Mundo (julho, Data FIFA) · <strong>Continental</strong> =
          Euro/Copa América (temporada regular) · <strong>Intercontinental</strong> = dezembro.
        </small>
        <label className="chk" style={{ margin: 0, cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={!!liga.temporadaRegular}
            onChange={(e) => onChange({ temporadaRegular: e.target.checked })}
          />
          <span>📅 Campeonato de temporada regular (Mar–Nov)</span>
        </label>
        <small className="muted" style={{ display: 'block', marginTop: '0.3rem' }}>
          Força o campeonato a acontecer no período regular mesmo não sendo desse nível — ex.: uma copa estadual (nível 5) que preenche a temporada regular em vez de cair só na pré-temporada.
        </small>
      </div>

      {liga.tamanho === 'Intercontinental' && (
        <div style={{ gridColumn: '1 / -1' }}>
          <label>Continentes Participantes</label>
          <SearchableMultiSelect
            options={continentesOptions}
            values={liga.continentes ?? []}
            onChange={(vs) => onChange({ continentes: vs as Continente[] })}
            placeholder="Selecionar continentes..."
          />
        </div>
      )}

      {liga.tamanho === 'Continental' && (
        <div>
          <label>Continente</label>
          <SearchableSelect
            options={continentesOptions}
            value={liga.continente ?? null}
            onChange={(v) => onChange({ continente: v as Continente | null })}
            placeholder="Selecionar continente..."
          />
        </div>
      )}

      {(liga.tamanho === 'Nacional' || liga.tamanho === 'Estadual') && (
        <div>
          <label>País</label>
          <SearchableSelect
            options={paisesOptions}
            value={liga.paisId ?? null}
            onChange={(v) => onChange({ paisId: v, estadoId: null })}
            placeholder="Selecionar país..."
          />
        </div>
      )}

      {liga.tamanho === 'Estadual' && (
        <div>
          <label>Estado</label>
          <SearchableSelect
            options={estadosOptions}
            value={liga.estadoId ?? null}
            onChange={(v) => onChange({ estadoId: v })}
            placeholder={liga.paisId ? 'Selecionar estado...' : 'Selecione país primeiro'}
            disabled={!liga.paisId}
          />
        </div>
      )}

      <div style={{ gridColumn: '1 / -1' }}>
        <p className="muted" style={{ margin: '0.25rem 0 0', fontSize: '0.78rem' }}>
          💡 As premiações (dinheiro + pontos de ranking) agora são configuradas por posição na aba <strong>🏅 Premiação</strong>.
        </p>
      </div>
    </div>
  );
}
