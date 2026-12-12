import { useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useNavigate } from 'react-router-dom';
import { useDatabaseStore } from '../store/database';
import { useGameStore } from '../store/game';
import { SearchableSelect } from '../components/SearchableSelect';
import { ArvoreTimes } from '../components/ArvoreTimes';
import { TabelaTimesSelecao } from '../components/TabelaTimesSelecao';
import { TimeSelecaoCard } from '../components/TimeSelecaoCard';
import { montarCompeticoes } from '../engine/scheduler';
import { REPUTACAO_INICIAL, gerarInteressados, ligaPrincipalDoTime } from '../engine/interesse';

type Etapa = 'opcoes' | 'clube' | 'interessados';

export function IniciarCarreira() {
  const navigate = useNavigate();
  const { times, ligas, paises, temporadaInicial, selecoes } = useDatabaseStore(useShallow((s) => ({
    times: s.times,
    ligas: s.ligas,
    paises: s.paises,
    temporadaInicial: s.temporadaInicial,
    selecoes: s.selecoes,
  })));
  const iniciarCarreira = useGameStore((s) => s.iniciarCarreira);

  const [etapa, setEtapa] = useState<Etapa>('opcoes');
  const [nacionalidade, setNacionalidade] = useState<string | null>(null);
  const [selecionado, setSelecionado] = useState<string | null>(null);

  // Rosters PROJETADOS da 1ª temporada (para mostrar as competições certas de cada clube).
  const ligasProjetadas = useMemo(
    () => montarCompeticoes(ligas, [], [], temporadaInicial, times, paises, temporadaInicial, selecoes, []),
    [ligas, times, paises, temporadaInicial, selecoes],
  );

  // Lista de 20 clubes FRACOS interessados (início de carreira → reputação base). Enviesada pela
  // nacionalidade escolhida. Regenera ao trocar de nacionalidade.
  const interessados = useMemo(() => {
    const rep = REPUTACAO_INICIAL;
    return gerarInteressados({ reputacao: rep, nacionalidade, atual: [], excluir: [] }, times);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nacionalidade, times]);

  const opcoesPaises = useMemo(
    () => paises.map((p) => ({ value: p.id, label: p.nome, hint: p.continente })).sort((a, b) => a.label.localeCompare(b.label)),
    [paises],
  );

  const assumir = (timeId: string) => {
    const liga = ligaPrincipalDoTime(ligasProjetadas, timeId);
    if (!liga) {
      alert('Este clube não está inscrito em nenhuma competição. Escolha outro.');
      return;
    }
    iniciarCarreira(timeId, liga.id, nacionalidade);
    navigate('/escritorio');
  };

  // ── Cabeçalho comum ──
  const hero = (
    <div className="hero" style={{ ['--team-1' as string]: '#1d4ed8', ['--team-2' as string]: '#0891b2' }}>
      <div className="hero-row">
        <div className="hero-badge"><span style={{ fontSize: '2.4rem' }}>⚽</span></div>
        <div style={{ minWidth: 180, flex: 1 }}>
          <h1 className="hero-title">Iniciar Carreira</h1>
          <p className="hero-sub muted">Escolha como começar sua trajetória como treinador</p>
        </div>
        {etapa !== 'opcoes' && (
          <button className="secondary" onClick={() => { setEtapa('opcoes'); setSelecionado(null); }}>← Voltar</button>
        )}
      </div>
    </div>
  );

  const nacionalidadeBox = (
    <div className="card">
      <label style={{ display: 'block', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--muted)', fontWeight: 700, marginBottom: '0.35rem', letterSpacing: '0.5px' }}>
        🌍 Sua nacionalidade (opcional)
      </label>
      <div style={{ maxWidth: 460 }}>
        <SearchableSelect
          options={opcoesPaises}
          value={nacionalidade}
          onChange={setNacionalidade}
          placeholder="Sem preferência de nacionalidade"
        />
      </div>
      <p className="muted" style={{ fontSize: '0.78rem', margin: '0.5rem 0 0' }}>
        Clubes do seu país aparecem com mais frequência entre os interessados. Você pode mudar (naturalizar) depois, no painel.
      </p>
    </div>
  );

  if (etapa === 'opcoes') {
    return (
      <div>
        {hero}
        {nacionalidadeBox}
        <div className="isc-opcoes">
          <button className="isc-opcao" onClick={() => { setSelecionado(null); setEtapa('clube'); }}>
            <span className="isc-opcao-ico">🎯</span>
            <span className="isc-opcao-tit">Escolher meu clube</span>
            <span className="isc-opcao-desc">Navegue por continente, país e estado e assuma o clube que quiser comandar.</span>
          </button>
          <button className="isc-opcao" onClick={() => { setSelecionado(null); setEtapa('interessados'); }}>
            <span className="isc-opcao-ico">📨</span>
            <span className="isc-opcao-tit">Clubes interessados em mim</span>
            <span className="isc-opcao-desc">Comece por um dos 20 clubes interessados no seu trabalho. No início, só clubes modestos procuram você — evolua e clubes maiores virão.</span>
          </button>
        </div>
        <IscStyles />
      </div>
    );
  }

  return (
    <div>
      {hero}
      <div className="isc-grid">
        <div>
          {etapa === 'clube' ? (
            <ArvoreTimes selecionado={selecionado} onSelect={setSelecionado} paisPreferido={nacionalidade} />
          ) : (
            <>
              <div className="section-title" style={{ margin: '0 0 0.5rem' }}>📨 20 clubes interessados em você</div>
              <TabelaTimesSelecao timeIds={interessados} selecionado={selecionado} onSelect={setSelecionado} />
            </>
          )}
        </div>
        <div>
          <TimeSelecaoCard
            timeId={selecionado}
            ligas={ligasProjetadas}
            onAssumir={assumir}
            assumirLabel="✅ Assumir este clube"
          />
        </div>
      </div>
      <IscStyles />
    </div>
  );
}

/** Estilos compartilhados das telas de seleção de clube. */
export function IscStyles() {
  return (
    <style>{`
      .isc-opcoes { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
      @media (max-width: 760px) { .isc-opcoes { grid-template-columns: 1fr; } }
      .isc-opcao {
        display: flex; flex-direction: column; align-items: flex-start; gap: 0.35rem; text-align: left;
        padding: 1.4rem; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-lg);
        box-shadow: var(--shadow-1); color: var(--text); transition: border-color 0.15s, transform 0.15s;
      }
      .isc-opcao:hover { border-color: var(--primary); transform: translateY(-2px); box-shadow: var(--shadow-2); }
      .isc-opcao-ico { font-size: 1.8rem; }
      .isc-opcao-tit { font-weight: 800; font-size: 1.05rem; }
      .isc-opcao-desc { font-size: 0.84rem; color: var(--muted); font-weight: 400; }

      .isc-grid { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(320px, 1fr); gap: 1rem; align-items: start; }
      @media (max-width: 900px) { .isc-grid { grid-template-columns: 1fr; } }

      .isc-card { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-lg); box-shadow: var(--shadow-1); overflow: hidden; position: sticky; top: 1rem; }
      .isc-card-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 3rem 1rem; text-align: center; }
      .isc-card-hero {
        display: flex; align-items: center; gap: 0.85rem; padding: 1.1rem 1.1rem;
        background: linear-gradient(120deg, var(--tc-1, #1d4ed8), var(--tc-2, #0891b2)); color: #fff;
      }
      .isc-card-hero .escudo { box-shadow: 0 2px 10px rgba(0,0,0,0.25); }
      .isc-card-nome { font-weight: 800; font-size: 1.15rem; line-height: 1.1; }
      .isc-card-sub { font-size: 0.78rem; opacity: 0.9; }
      .isc-card-hero .overall-badge { margin-left: auto; }
      .isc-card-body { padding: 1rem; }
      .isc-stats { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; margin-bottom: 0.75rem; }
      .isc-stat { background: var(--surface-2); border: 1px solid var(--border-soft); border-radius: var(--radius-sm); padding: 0.5rem 0.6rem; display: flex; flex-direction: column; }
      .isc-stat span { font-size: 0.64rem; text-transform: uppercase; letter-spacing: 0.4px; color: var(--muted); font-weight: 700; }
      .isc-stat b { font-size: 1.05rem; font-family: 'Rajdhani', sans-serif; }
      .isc-info-row { font-size: 0.8rem; color: var(--text-secondary); margin-bottom: 0.85rem; }
      .isc-comp-title { font-weight: 800; font-size: 0.82rem; margin-bottom: 0.4rem; }
      .isc-comps { display: flex; flex-direction: column; gap: 0.35rem; margin-bottom: 1rem; }
      .isc-comp-chip { display: flex; align-items: center; gap: 0.45rem; font-size: 0.82rem; font-weight: 600; background: var(--surface-2); border: 1px solid var(--border-soft); border-radius: 999px; padding: 0.25rem 0.6rem; }
      .isc-comp-nivel { font-size: 0.6rem; font-weight: 800; color: #fff; padding: 0.1rem 0.4rem; border-radius: 999px; }
      .isc-assumir { width: 100%; padding: 0.85rem; font-size: 1rem; font-weight: 800; }
    `}</style>
  );
}
