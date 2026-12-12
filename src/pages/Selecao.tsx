import { useEffect, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useDatabaseStore } from '../store/database';
import { useGameStore } from '../store/game';
import { Escudo } from '../components/Escudo';
import { EstrelatoBadge, BilingueBadge, StatusJogador } from '../components/StatusJogador';
import { OverallBadge } from '../components/viz';
import {
  criarMundoSelecao, convocarSelecao, coesaoPorClube, COTA_CONVOCACAO, TAMANHO_CONVOCACAO,
} from '../engine/selecao';
import { formatDataLonga } from '../lib/format';
import type { Jogador, Posicao, Time } from '../types/domain';

const POSICOES: Posicao[] = ['GOL', 'ZAG', 'LAT', 'MEI', 'ATA'];

/**
 * PÁGINA SELEÇÃO — a convocação HUMANA: escolher os 23 do país (cota por posição), ver a
 * colônia de clube (a química da seleção nasce dela) e os próximos compromissos. O elenco é
 * emprestado dos clubes por referência — aqui só se decide QUEM veste a camisa.
 */
export function Selecao() {
  const { selecoes, times, agentesLivres, paises, setConvocados, garantirElencosMinimosSelecoes, autoEscalarSelecao } = useDatabaseStore(useShallow((s) => ({
    selecoes: s.selecoes, times: s.times, agentesLivres: s.agentesLivres, paises: s.paises,
    setConvocados: s.setConvocados, garantirElencosMinimosSelecoes: s.garantirElencosMinimosSelecoes,
    autoEscalarSelecao: s.autoEscalarSelecao,
  })));
  // 🛟 Piso convocável: garante que o país tenha elenco mínimo antes de listar os elegíveis.
  useEffect(() => { garantirElencosMinimosSelecoes(); }, [garantirElencosMinimosSelecoes]);
  const { timeUsuarioId, partidas, dataAtual } = useGameStore(useShallow((s) => ({
    timeUsuarioId: s.timeUsuarioId, partidas: s.partidas, dataAtual: s.dataAtual,
  })));
  const [filtroPos, setFiltroPos] = useState<Posicao | null>(null);
  const [busca, setBusca] = useState('');
  const [confirmado, setConfirmado] = useState(false);

  const selecao = selecoes.find((s) => s.id === timeUsuarioId);
  const pais = paises.find((p) => p.id === selecao?.selecaoPaisId);

  // Índices do mundo (1× por render de dados — 52k jogadores varridos uma vez).
  const mundo = useMemo(() => criarMundoSelecao(times, agentesLivres), [times, agentesLivres]);

  const elegiveis = useMemo(() => {
    if (!selecao?.selecaoPaisId) return [];
    return [...(mundo.porPais.get(selecao.selecaoPaisId) ?? [])].sort((a, b) => b.habilidade - a.habilidade);
  }, [mundo, selecao?.selecaoPaisId]);

  const convocados = selecao?.convocados ?? [];
  const setLista = (ids: string[]) => selecao && setConvocados(selecao.id, ids);

  const porPosicao = useMemo(() => {
    const m: Record<Posicao, number> = { GOL: 0, ZAG: 0, LAT: 0, MEI: 0, ATA: 0 };
    convocados.forEach((id) => {
      const j = mundo.indice.get(id);
      if (j) m[j.posicao]++;
    });
    return m;
  }, [convocados, mundo]);

  // Colônia do XI provável (os 11 melhores convocados) — a química da seleção nasce daqui.
  const coesaoXI = useMemo(() => {
    const xi = convocados
      .map((id) => mundo.indice.get(id))
      .filter((j): j is Jogador => !!j)
      .sort((a, b) => b.habilidade - a.habilidade)
      .slice(0, 11);
    return xi.length ? coesaoPorClube(xi, mundo.clubeDe) : 0;
  }, [convocados, mundo]);

  const proximosJogos = useMemo(() => {
    if (!selecao) return [];
    return partidas
      .filter((p) => !p.jogada && p.data && p.data >= dataAtual && (p.mandanteId === selecao.id || p.visitanteId === selecao.id))
      .sort((a, b) => (a.data! < b.data! ? -1 : 1))
      .slice(0, 6);
  }, [partidas, selecao, dataAtual]);

  if (!selecao) {
    return (
      <div className="card">
        <p className="muted">Você não comanda uma seleção nacional. As federações interessadas aparecem em <strong>Clubes Interessados</strong> conforme sua reputação cresce.</p>
      </div>
    );
  }

  const nomeAdversario = (p: { mandanteId: string; visitanteId: string }) => {
    const advId = p.mandanteId === selecao.id ? p.visitanteId : p.mandanteId;
    return selecoes.find((s) => s.id === advId)?.nome ?? times.find((t) => t.id === advId)?.nome ?? '?';
  };
  const clubeNome = (j: Jogador) => {
    const cId = mundo.clubeDe.get(j.id);
    return cId ? times.find((t) => t.id === cId)?.nome ?? '?' : '🖊️ Agente livre';
  };
  /** Nº de companheiros de CLUBE já convocados (a colônia que ele traria/reforça). */
  const colegasConvocados = (j: Jogador) => {
    const cId = mundo.clubeDe.get(j.id);
    if (!cId) return 0;
    return convocados.filter((id) => id !== j.id && mundo.clubeDe.get(id) === cId).length;
  };

  const toggleConvocacao = (j: Jogador) => {
    if (convocados.includes(j.id)) {
      setLista(convocados.filter((id) => id !== j.id));
      return;
    }
    if (convocados.length >= TAMANHO_CONVOCACAO) return;
    if (porPosicao[j.posicao] >= COTA_CONVOCACAO[j.posicao]) return;
    setLista([...convocados, j.id]);
  };

  const autoConvocar = () => {
    const clone: Time = { ...selecao, convocados: [...convocados] };
    convocarSelecao(clone, mundo, dataAtual);
    setLista(clone.convocados ?? []);
  };

  /**
   * CONFIRMAR CONVOCAÇÃO: os convocados passam a ser o ELENCO da seleção de verdade —
   * aparecem em Elenco, Prancheta e Táticas como em qualquer clube. Monta o XI inicial
   * automaticamente (escalação PRÓPRIA da seleção, sem tocar na escalação dos clubes).
   */
  const confirmarConvocacao = () => {
    if (convocados.length < 11) return;
    autoEscalarSelecao(selecao.id, 'A');
    setConfirmado(true);
    setTimeout(() => setConfirmado(false), 4000);
  };

  const listaFiltrada = elegiveis.filter((j) => {
    if (filtroPos && j.posicao !== filtroPos) return false;
    if (busca && !j.nome.toLowerCase().includes(busca.toLowerCase())) return false;
    return true;
  });

  return (
    <div>
      <div className="hero" style={{ ['--team-1' as string]: selecao.corPrimaria || '#1d4ed8', ['--team-2' as string]: selecao.corSecundaria || '#facc15' }}>
        <div className="hero-row">
          <div className="hero-badge">
            {pais?.bandeiraUrl
              ? <img src={pais.bandeiraUrl} alt="" style={{ width: 52, height: 36, objectFit: 'cover', borderRadius: 4 }} />
              : <Escudo src={selecao.escudo} nome={selecao.nome} size="lg" />}
          </div>
          <div style={{ minWidth: 180, flex: 1 }}>
            <h1 className="hero-title">Seleção {selecao.nome}</h1>
            <p className="hero-sub muted">Convocação nacional — os jogadores seguem nos clubes; aqui você decide quem veste a camisa</p>
            <div className="hero-chips">
              <span className="hero-chip">🎽 {convocados.length}/{TAMANHO_CONVOCACAO}</span>
              <span className="hero-chip">🧩 Colônia do XI: {(coesaoXI * 100).toFixed(0)}%</span>
              <span className="hero-chip">🌍 {elegiveis.length} elegíveis</span>
            </div>
          </div>
          <div className="flex" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
            <button className="secondary" onClick={autoConvocar}>⚡ Auto-convocar os melhores</button>
            <button
              disabled={convocados.length < 11}
              title={convocados.length < 11 ? 'Convoque ao menos 11 jogadores' : 'Leva os convocados para o elenco e monta o XI'}
              onClick={confirmarConvocacao}
            >✅ Confirmar convocação</button>
          </div>
        </div>
      </div>

      {/* Cota por posição */}
      <div className="card">
        <div className="flex wrap" style={{ gap: '0.5rem' }}>
          {POSICOES.map((pos) => (
            <span key={pos} className="hero-chip" style={{ background: porPosicao[pos] >= COTA_CONVOCACAO[pos] ? 'var(--surface-2)' : undefined }}>
              {pos} {porPosicao[pos]}/{COTA_CONVOCACAO[pos]}
            </span>
          ))}
          <span className="muted" style={{ fontSize: '0.78rem', alignSelf: 'center' }}>
            💡 Convocar companheiros de CLUBE forma colônias — a seleção joga com a química do entrosamento deles.
          </span>
        </div>
      </div>

      {confirmado && (
        <div className="card" style={{ borderLeft: '3px solid var(--primary)' }}>
          <strong>✅ Convocação confirmada.</strong>{' '}
          <span className="muted">Os {convocados.length} convocados agora são o elenco da seleção — ajuste o time em
            <strong> Jogadores</strong> e <strong>Táticas</strong> como faria num clube.</span>
        </div>
      )}

      {proximosJogos.length > 0 && (
        <div className="card">
          <div className="section-title" style={{ margin: '0 0 0.5rem' }}>📅 Próximos compromissos</div>
          <div className="flex wrap" style={{ gap: '0.5rem' }}>
            {proximosJogos.map((p) => (
              <span key={p.id} className="hero-chip">
                {formatDataLonga(p.data!)} · {p.mandanteId === selecao.id ? 'vs' : '@'} {nomeAdversario(p)}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="card">
        <div className="flex between wrap" style={{ gap: '0.6rem', marginBottom: '0.6rem' }}>
          <div className="section-title" style={{ margin: 0 }}>Elegíveis de {selecao.nome}</div>
          <div className="flex wrap" style={{ gap: '0.35rem', width: '100%' }}>
            <input placeholder="Buscar por nome..." value={busca} onChange={(e) => setBusca(e.target.value)} style={{ flex: '1 1 150px', minWidth: 0, maxWidth: 260 }} />
            {POSICOES.map((pos) => (
              <button key={pos} className={`secondary action-btn${filtroPos === pos ? ' active' : ''}`} onClick={() => setFiltroPos(filtroPos === pos ? null : pos)}>{pos}</button>
            ))}
          </div>
        </div>
        <div style={{ overflowX: 'auto', maxHeight: 520, overflowY: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th></th><th>Nome</th><th>Pos</th><th>OVR</th><th>Idade</th><th>Clube</th><th>Colônia</th><th>Moral</th><th></th>
              </tr>
            </thead>
            <tbody>
              {listaFiltrada.slice(0, 120).map((j) => {
                const dentro = convocados.includes(j.id);
                const cotaCheia = !dentro && (porPosicao[j.posicao] >= COTA_CONVOCACAO[j.posicao] || convocados.length >= TAMANHO_CONVOCACAO);
                const colegas = colegasConvocados(j);
                return (
                  <tr key={j.id} style={dentro ? { background: 'var(--surface-2)' } : undefined}>
                    <td>{dentro ? '🎽' : ''}</td>
                    <td>
                      <strong>{j.nome}</strong>
                      <EstrelatoBadge j={j} /><BilingueBadge j={j} />
                      <StatusJogador j={j} ligas={[]} dataAtual={dataAtual} />
                    </td>
                    <td>{j.posicao}</td>
                    <td><OverallBadge value={j.habilidade} /></td>
                    <td>{j.idade}</td>
                    <td>{clubeNome(j)}</td>
                    <td>{colegas > 0 ? `🧩 +${colegas}` : '—'}</td>
                    <td>{j.moral ?? 70}</td>
                    <td>
                      <button
                        className={dentro ? 'danger' : 'secondary'}
                        disabled={cotaCheia}
                        title={cotaCheia ? 'Cota da posição (ou lista de 23) cheia' : undefined}
                        onClick={() => toggleConvocacao(j)}
                      >{dentro ? 'Cortar' : 'Convocar'}</button>
                    </td>
                  </tr>
                );
              })}
              {listaFiltrada.length === 0 && (
                <tr><td colSpan={9} style={{ textAlign: 'center', color: 'var(--muted)', padding: '1.5rem' }}>Nenhum jogador elegível encontrado.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
