import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useShallow } from 'zustand/react/shallow';
import { useDatabaseStore } from '../store/database';
import { useGameStore } from '../store/game';
import { Escudo } from '../components/Escudo';
import { TimeLink } from '../components/TimeDetalhesModal';
import { StatTile } from '../components/viz';
import { SearchableSelect, SearchableMultiSelect } from '../components/SearchableSelect';
import { somarRanking, preverClassificacao, type EscopoRanking } from '../engine/ranking';
import { CONTINENTES } from '../types/domain';

export function Ranking() {
  const { times, selecoes, ligas, paises, estados } = useDatabaseStore(useShallow((s) => ({ times: s.times, selecoes: s.selecoes, ligas: s.ligas, paises: s.paises, estados: s.estados })));
  const temporadaInicial = useDatabaseStore((s) => s.temporadaInicial);
  const { pontosRanking, partidas, temporadaAtual, timeUsuarioId } = useGameStore(useShallow((s) => ({ pontosRanking: s.pontosRanking, partidas: s.partidas, temporadaAtual: s.temporadaAtual, timeUsuarioId: s.timeUsuarioId })));

  const [searchParams, setSearchParams] = useSearchParams();
  const queryTipo = searchParams.get('tipo');
  const tipoFiltro: 'clubes' | 'selecoes' = queryTipo === 'selecoes' ? 'selecoes' : 'clubes';
  const [escopoKey, setEscopoKey] = useState<string>('global');
  const [temporadas, setTemporadas] = useState<string[]>([]);
  const [ligaDestaque, setLigaDestaque] = useState<string | null>(null);

  const poolDeTimes = useMemo(() => tipoFiltro === 'clubes' ? times : selecoes, [tipoFiltro, times, selecoes]);

  const handleSwitchTipo = (tipo: 'clubes' | 'selecoes') => {
    setSearchParams((prev) => {
      const copy = new URLSearchParams(prev);
      copy.set('tipo', tipo);
      return copy;
    });
    setLigaDestaque(null);
  };

  const escopoOptions = useMemo(() => {
    const opts = [{ value: 'global', label: '🌐 Global', hint: 'Todos os times' }];
    CONTINENTES.forEach((c) => opts.push({ value: `continente:${c}`, label: c, hint: 'Continente' }));
    paises.forEach((p) => opts.push({ value: `pais:${p.id}`, label: p.nome, hint: 'País' }));
    estados.forEach((e) => {
      const pais = paises.find((p) => p.id === e.paisId)?.nome ?? '';
      opts.push({ value: `estado:${e.id}`, label: e.nome, hint: `Estado · ${pais}` });
    });
    return opts;
  }, [paises, estados]);

  const escopo: EscopoRanking = useMemo(() => {
    if (escopoKey.startsWith('continente:')) return { tipo: 'continente', valor: escopoKey.slice(11) };
    if (escopoKey.startsWith('pais:')) return { tipo: 'pais', valor: escopoKey.slice(5) };
    if (escopoKey.startsWith('estado:')) return { tipo: 'estado', valor: escopoKey.slice(7) };
    return { tipo: 'global' };
  }, [escopoKey]);

  const temporadasOptions = useMemo(() => {
    const anos = new Set<number>(pontosRanking.map((p) => p.temporada));
    anos.add(temporadaAtual);
    return [...anos].sort((a, b) => b - a).map((a) => ({ value: String(a), label: String(a) }));
  }, [pontosRanking, temporadaAtual]);

  const ligaOptions = useMemo(
    () => ligas
      .filter((l) => tipoFiltro === 'clubes' ? !l.competicaoSelecoes : l.competicaoSelecoes)
      .map((l) => ({ value: l.id, label: l.nome, hint: `${l.tamanho} · N${l.nivel}` })),
    [ligas, tipoFiltro],
  );

  const ranking = useMemo(
    () => somarRanking(pontosRanking, temporadas.map(Number), escopo, poolDeTimes, paises),
    [pontosRanking, temporadas, escopo, poolDeTimes, paises],
  );

  const destaque = useMemo(() => {
    if (!ligaDestaque) return new Map<string, { cor: string; rotulo: string }>();
    const liga = ligas.find((l) => l.id === ligaDestaque);
    if (!liga) return new Map<string, { cor: string; rotulo: string }>();
    return preverClassificacao(liga, pontosRanking, temporadaAtual, ligas, partidas, poolDeTimes, paises, temporadaInicial);
  }, [ligaDestaque, ligas, pontosRanking, temporadaAtual, partidas, poolDeTimes, paises, temporadaInicial]);

  const legendaDestaque = useMemo(() => {
    const m = new Map<string, string>();
    destaque.forEach((d) => m.set(`${d.cor}|${d.rotulo}`, d.rotulo));
    return [...m.entries()].map(([k, rotulo]) => ({ cor: k.split('|')[0], rotulo }));
  }, [destaque]);

  const semPontos = ranking.length > 0 && !ranking[0].temPontos;
  const ligaDestaqueObj = ligas.find((l) => l.id === ligaDestaque);
  const ligaDestaqueNome = ligaDestaqueObj?.nome;
  const periodicidadeDestaque = Math.max(1, ligaDestaqueObj?.periodicidadeAnos ?? 1);

  const maxPontos = Math.max(1, ranking[0]?.pontos ?? 1);
  const minhaLinha = ranking.find((r) => r.timeId === timeUsuarioId);
  const escopoLabel = escopoOptions.find((o) => o.value === escopoKey)?.label ?? 'Global';
  const top3 = ranking.slice(0, 3);

  return (
    <div>
      {/* ===== HERO ===== */}
      <div className="hero" style={{ ['--team-1' as string]: '#1d4ed8', ['--team-2' as string]: '#d97706' }}>
        <div className="hero-row">
          <div className="hero-badge"><span style={{ fontSize: '2.6rem' }}>🏅</span></div>
          <div style={{ minWidth: 180, flex: 1 }}>
            <h1 className="hero-title">Ranking Mundial</h1>
            <p className="hero-sub muted">
              {temporadas.length === 0 ? 'Somando pontos de todas as temporadas' : `Temporada(s): ${[...temporadas].sort().join(', ')}`}
              {semPontos && ' · sem pontos ainda (ordenado por overall)'}
            </p>
            <div className="hero-chips">
              <span className="hero-chip">🔎 {escopoLabel}</span>
              <span className="hero-chip">🛡️ {ranking.length} {tipoFiltro === 'clubes' ? 'clubes' : 'seleções'}</span>
            </div>
          </div>
          <div className="hero-metrics">
            {minhaLinha && <div className="hero-metric"><div className="hm-val">{minhaLinha.posicao}º</div><div className="hm-label">{tipoFiltro === 'clubes' ? 'Seu clube' : 'Sua seleção'}</div></div>}
            <div className="hero-metric"><div className="hm-val">{maxPontos}</div><div className="hm-label">Líder (pts)</div></div>
          </div>
        </div>
      </div>

      {/* ===== ABAS DE ALTERNÂNCIA ===== */}
      <div className="tabs" style={{ marginBottom: '1rem' }}>
        <button className={tipoFiltro === 'clubes' ? 'active' : ''} onClick={() => handleSwitchTipo('clubes')}>
          🛡️ Clubes
        </button>
        <button className={tipoFiltro === 'selecoes' ? 'active' : ''} onClick={() => handleSwitchTipo('selecoes')}>
          🏳️ Seleções
        </button>
      </div>

      {/* ===== Pódio ===== */}
      {top3.length === 3 && (
        <div className="ranking-podium">
          {[1, 0, 2].map((idx) => {
            const linha = top3[idx];
            const t = poolDeTimes.find((x) => x.id === linha.timeId);
            if (!t) return null;
            const medalCls = idx === 0 ? 'gold' : idx === 1 ? 'silver' : 'bronze';
            return (
              <div key={t.id} className={`podium-col ${medalCls}`}>
                <div className="podium-rank"><span className={`medal ${medalCls}`}>{idx + 1}</span></div>
                <Escudo src={t.escudo} nome={t.nome} size="lg" cor1={t.corPrimaria} cor2={t.corSecundaria} />
                <div className="podium-name">{t.apelido || t.nome}</div>
                <div className="podium-pts">{linha.pontos} <span className="muted" style={{ fontSize: '0.62rem', fontWeight: 500 }}>pts</span></div>
                <div className="podium-stand" />
              </div>
            );
          })}
        </div>
      )}

      <div className="kpi-row">
        <StatTile icon="👑" label="Líder do ranking" accent="var(--accent)" value={<span style={{ fontSize: '1.05rem' }}>{poolDeTimes.find((t) => t.id === ranking[0]?.timeId)?.nome ?? '—'}</span>} sub={`${maxPontos} pontos`} />
        <StatTile icon="🌍" label="Escopo" accent="var(--primary)" value={<span style={{ fontSize: '1.05rem' }}>{escopoLabel}</span>} sub={`${ranking.length} ${tipoFiltro === 'clubes' ? 'clubes classificados' : 'seleções classificadas'}`} />
        {minhaLinha
          ? <StatTile icon="⭐" label={tipoFiltro === 'clubes' ? 'Seu clube' : 'Sua seleção'} accent="var(--info)" value={`${minhaLinha.posicao}º`} sub={`${minhaLinha.pontos} pts · ${poolDeTimes.find((t) => t.id === minhaLinha.timeId)?.nome ?? ''}`} />
          : <StatTile icon="⭐" label={tipoFiltro === 'clubes' ? 'Seu clube' : 'Sua seleção'} accent="var(--info)" value="—" sub="Fora do escopo atual" />}
      </div>

      <div className="card">
        <div className="filter-bar">
          <div style={{ minWidth: 220 }}>
            <label>Escopo</label>
            <SearchableSelect options={escopoOptions} value={escopoKey} onChange={(v) => setEscopoKey(v ?? 'global')} placeholder="Global" />
          </div>
          <div style={{ minWidth: 200 }}>
            <label>Temporada(s)</label>
            <SearchableMultiSelect options={temporadasOptions} values={temporadas} onChange={setTemporadas} placeholder="Todas (todos os tempos)" />
          </div>
          <div style={{ minWidth: 240 }}>
            <label>Destacar classificados para</label>
            <SearchableSelect options={ligaOptions} value={ligaDestaque} onChange={setLigaDestaque} placeholder="Nenhuma competição" />
          </div>
        </div>

        {ligaDestaque && (
          <div className="flex wrap" style={{ gap: '0.5rem', marginBottom: '0.75rem', fontSize: '0.8rem', alignItems: 'center' }}>
            <span className="muted">
              Previsão de classificação p/ <strong style={{ color: 'var(--text)' }}>{ligaDestaqueNome}</strong>
              {periodicidadeDestaque > 1 ? ` na próxima edição (a cada ${periodicidadeDestaque} anos — zonas acumulam 1/ano)` : ' na próxima temporada'} ({destaque.size}):
            </span>
            {legendaDestaque.length === 0 ? (
              <span className="muted">nenhuma vaga prevista ainda.</span>
            ) : legendaDestaque.map((l) => (
              <span key={l.cor + l.rotulo} className="chip" style={{ boxShadow: `inset 0 0 0 1px ${l.cor}` }}>
                <span style={{ width: 10, height: 10, borderRadius: 3, background: l.cor, display: 'inline-block' }} />{l.rotulo}
              </span>
            ))}
          </div>
        )}

        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: 48 }}>#</th>
                <th>{tipoFiltro === 'clubes' ? 'Clube' : 'Seleção'}</th>
                <th>País</th>
                <th style={{ minWidth: 160 }}>Pontos</th>
              </tr>
            </thead>
            <tbody>
              {ranking.slice(0, 200).map((linha) => {
                const t = poolDeTimes.find((x) => x.id === linha.timeId);
                if (!t) return null;
                const pais = paises.find((p) => p.id === t.paisId);
                const meu = timeUsuarioId === t.id;
                const dest = destaque.get(t.id);
                const medal = linha.posicao <= 3 ? (linha.posicao === 1 ? 'gold' : linha.posicao === 2 ? 'silver' : 'bronze') : null;
                return (
                  <tr key={t.id} style={{ background: meu ? 'var(--primary-glow)' : undefined }}>
                    <td style={{ fontWeight: 700, borderLeft: `4px solid ${dest?.cor ?? 'transparent'}`, paddingLeft: 10 }}>
                      {medal ? <span className={`medal ${medal}`}>{linha.posicao}</span> : linha.posicao}
                    </td>
                    <td>
                      <div className="flex" style={{ gap: '0.5rem', alignItems: 'center' }}>
                        <TimeLink timeId={t.id}>
                          <Escudo src={t.escudo} nome={t.nome} cor1={t.corPrimaria} cor2={t.corSecundaria} />
                          <span style={{ fontWeight: meu ? 800 : 600 }}>{t.nome}</span>
                        </TimeLink>
                        {dest && <span className="tag" style={{ background: dest.cor, color: '#fff' }} title={dest.rotulo}>{dest.rotulo}</span>}
                      </div>
                    </td>
                    <td className="muted">{pais?.nome ?? '—'}</td>
                    <td>
                      <div className="flex" style={{ gap: '0.5rem', alignItems: 'center' }}>
                        <div className="stat-bar-track" style={{ flex: 1, minWidth: 60 }}>
                          <div className="stat-bar-fill" style={{ width: `${(linha.pontos / maxPontos) * 100}%`, background: meu ? 'var(--primary)' : 'var(--info)' }} />
                        </div>
                        <strong style={{ color: linha.pontos > 0 ? 'var(--info)' : 'var(--muted)', minWidth: 34, textAlign: 'right' }}>{linha.pontos}</strong>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {ranking.length === 0 && (
                <tr><td colSpan={4} style={{ textAlign: 'center', color: 'var(--muted)', padding: '2rem' }}>{tipoFiltro === 'clubes' ? 'Nenhum clube no escopo selecionado.' : 'Nenhuma seleção no escopo selecionado.'}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <style>{`
        .ranking-podium { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.75rem; align-items: end; margin-bottom: 1rem; max-width: 560px; margin-left: auto; margin-right: auto; }
        .podium-col { display: flex; flex-direction: column; align-items: center; gap: 0.3rem; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius) var(--radius) 0 0; padding: 0.85rem 0.5rem 0; box-shadow: var(--shadow-1); position: relative; }
        .podium-col.gold { border-top: 3px solid #d97706; }
        .podium-col.silver { border-top: 3px solid #9ca3af; }
        .podium-col.bronze { border-top: 3px solid #b45309; }
        .podium-name { font-weight: 800; font-size: 0.82rem; text-align: center; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 100%; }
        .podium-pts { font-weight: 900; color: var(--info); font-size: 1.05rem; }
        .podium-stand { width: 100%; margin-top: 0.4rem; border-radius: 4px 4px 0 0; }
        .podium-col.gold .podium-stand { height: 42px; background: linear-gradient(180deg, #fde047, #d97706); }
        .podium-col.silver .podium-stand { height: 30px; background: linear-gradient(180deg, #e5e7eb, #9ca3af); }
        .podium-col.bronze .podium-stand { height: 22px; background: linear-gradient(180deg, #fcd34d, #b45309); }
      `}</style>
    </div>
  );
}
