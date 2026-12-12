import { useMemo } from 'react';
import { useDatabaseStore } from '../../store/database';
import { gerarRotulosPosicao, gerarCurvaPremiacao, nPosicoesCompeticao } from '../../engine/ranking';
import { formatMoney } from '../../lib/format';
import type { Liga, PremiacaoPosicao } from '../../types/domain';

export function LigaPremiacao({ liga }: { liga: Liga }) {
  const setPremiacoes = useDatabaseStore((s) => s.setPremiacoes);

  const rotulos = useMemo(() => gerarRotulosPosicao(liga), [liga]);
  const n = nPosicoesCompeticao(liga);

  const porPosicao = useMemo(() => {
    const m = new Map<number, PremiacaoPosicao>();
    (liga.premiacoes ?? []).forEach((p) => m.set(p.posicao, p));
    return m;
  }, [liga.premiacoes]);

  const valor = (posicao: number, rotulo: string): PremiacaoPosicao =>
    porPosicao.get(posicao) ?? { posicao, rotulo, dinheiro: 0, pontosRanking: 0 };

  function atualizar(posicao: number, rotulo: string, patch: Partial<PremiacaoPosicao>) {
    const atual = valor(posicao, rotulo);
    const novo = { ...atual, rotulo, ...patch };
    const lista = rotulos.map((r) => {
      if (r.posicao === posicao) return novo;
      const ex = porPosicao.get(r.posicao);
      return ex ? { ...ex, rotulo: r.rotulo } : { posicao: r.posicao, rotulo: r.rotulo, dinheiro: 0, pontosRanking: 0 };
    });
    setPremiacoes(liga.id, lista);
  }

  function gerar() {
    const base = valor(1, rotulos[0]?.rotulo ?? '1º Lugar');
    if (base.dinheiro <= 0 && base.pontosRanking <= 0) {
      alert('Defina a premiação do 1º lugar antes de gerar a curva.');
      return;
    }
    setPremiacoes(liga.id, gerarCurvaPremiacao(base, liga));
  }

  function limpar() {
    if (confirm('Zerar todas as premiações desta competição?')) setPremiacoes(liga.id, []);
  }

  if (n === 0) {
    return (
      <p className="muted" style={{ textAlign: 'center', padding: '2rem' }}>
        Adicione times ou configure as vagas do 1º estágio para definir as posições premiáveis.
      </p>
    );
  }

  const estagios = [...(liga.estagios ?? [])].sort((a, b) => a.ordem - b.ordem);
  const finalStage = estagios[estagios.length - 1];

  return (
    <div>
      <div className="flex between wrap" style={{ marginBottom: '0.85rem', gap: '0.75rem' }}>
        <p className="muted" style={{ margin: 0, maxWidth: 460 }}>
          Cada posição final recebe <strong>dinheiro em caixa</strong> e <strong>pontos de ranking</strong>.
          {finalStage?.formato === 'MataMata'
            ? ' O estágio final é mata-mata: os rótulos seguem a chave (Campeão, Vice, Semifinalista…).'
            : ' Defina o 1º lugar e use “Gerar premiações” para preencher a curva decrescente.'}
        </p>
        <div className="flex" style={{ gap: '0.4rem' }}>
          <button onClick={gerar}>⚙️ Gerar premiações</button>
          <button className="ghost" onClick={limpar}>Limpar</button>
        </div>
      </div>

      <div style={{ maxHeight: 420, overflowY: 'auto', overflowX: 'auto' }}>
        <table className="data-table">
          <thead>
            <tr>
              <th style={{ width: 56 }}>Pos</th>
              <th>Classificação</th>
              <th style={{ width: 180 }}>Dinheiro (US$)</th>
              <th style={{ width: 150 }}>Pontos Ranking</th>
            </tr>
          </thead>
          <tbody>
            {rotulos.map(({ posicao, rotulo }) => {
              const v = valor(posicao, rotulo);
              return (
                <tr key={posicao}>
                  <td style={{ fontWeight: 700, color: posicao <= 2 ? 'var(--accent)' : 'var(--text)' }}>
                    {posicao}º
                  </td>
                  <td style={{ fontWeight: 600 }}>{rotulo}</td>
                  <td>
                    <input
                      type="number"
                      min={0}
                      value={v.dinheiro || ''}
                      placeholder="0"
                      onChange={(e) => atualizar(posicao, rotulo, { dinheiro: Math.max(0, +e.target.value) })}
                    />
                    {v.dinheiro > 0 && (
                      <small className="muted" style={{ fontSize: '0.68rem' }}>{formatMoney(v.dinheiro)}</small>
                    )}
                  </td>
                  <td>
                    <input
                      type="number"
                      min={0}
                      value={v.pontosRanking || ''}
                      placeholder="0"
                      onChange={(e) => atualizar(posicao, rotulo, { pontosRanking: Math.max(0, +e.target.value) })}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
