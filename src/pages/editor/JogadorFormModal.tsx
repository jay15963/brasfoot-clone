import { useEffect, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useDatabaseStore } from '../../store/database';
import { Modal } from '../../components/Modal';
import {
  CARACTERISTICAS, CARACTERISTICA_INFO, ESTRELATO_INFO,
  type Jogador, type Posicao, type Caracteristica, type Estrelato,
} from '../../types/domain';
import { tetoPotencial } from '../../lib/valores';

const POSICOES: Posicao[] = ['GOL', 'ZAG', 'LAT', 'MEI', 'ATA'];

type Rascunho = Pick<
  Jogador,
  'nome' | 'posicao' | 'idade' | 'habilidade' | 'energia' | 'moral' | 'salario' | 'contratoAte' | 'valor' | 'escalado' | 'aVenda'
> & { caracteristica: Caracteristica | ''; estrelato: Estrelato | '' };

const padrao = (ano: number): Rascunho => ({
  nome: 'Novo Jogador', posicao: 'MEI', idade: 22, habilidade: 65, energia: 100, moral: 75,
  salario: 20000, contratoAte: ano + 3, valor: 2000000, escalado: 'cortado', aVenda: false, caracteristica: '', estrelato: '',
});

/** Modal de criação/edição de jogador (inclui característica especial). */
export function JogadorFormModal({
  open,
  onClose,
  timeId,
  jogadorId,
}: {
  open: boolean;
  onClose: () => void;
  timeId: string | null;
  jogadorId: string | null;
}) {
  const { times, temporadaInicial, addJogador, updateJogador, deleteJogador } = useDatabaseStore(useShallow((s) => ({ times: s.times, temporadaInicial: s.temporadaInicial, addJogador: s.addJogador, updateJogador: s.updateJogador, deleteJogador: s.deleteJogador })));
  const [d, setD] = useState<Rascunho>(padrao(temporadaInicial));

  const time = times.find((t) => t.id === timeId);
  const jogador = time?.jogadores.find((j) => j.id === jogadorId);

  useEffect(() => {
    if (!open) return;
    if (jogador) {
      setD({
        nome: jogador.nome, posicao: jogador.posicao, idade: jogador.idade, habilidade: jogador.habilidade,
        energia: jogador.energia, moral: jogador.moral, salario: jogador.salario, contratoAte: jogador.contratoAte,
        valor: jogador.valor, escalado: jogador.escalado, aVenda: jogador.aVenda, caracteristica: jogador.caracteristica ?? '',
        estrelato: jogador.estrelato ?? '',
      });
    } else {
      setD(padrao(temporadaInicial));
    }
  }, [open, jogadorId, timeId]);

  if (!time) return null;

  const set = <K extends keyof Rascunho>(k: K, v: Rascunho[K]) => setD((p) => ({ ...p, [k]: v }));

  function salvar() {
    const estrelato = d.estrelato === '' ? undefined : (d.estrelato as Estrelato);
    const patch: Partial<Jogador> = {
      ...d,
      caracteristica: d.caracteristica === '' ? undefined : (d.caracteristica as Caracteristica),
      estrelato,
    };
    // Estrelato eleva o teto de potencial; garante coerência com o status escolhido.
    if (estrelato && jogador) {
      patch.potencial = Math.max(jogador.potencial ?? d.habilidade, Math.min(tetoPotencial(estrelato), d.habilidade + 6));
    }
    if (jogadorId) updateJogador(time!.id, jogadorId, patch);
    else addJogador(time!.id, patch);
    onClose();
  }

  // Características compatíveis com a posição escolhida + a atual (se houver).
  const caracsValidas = CARACTERISTICAS.filter((c) => CARACTERISTICA_INFO[c].posicoes.includes(d.posicao));

  return (
    <Modal open={open} onClose={onClose} title={`${jogadorId ? 'Editar' : 'Novo'} jogador — ${time.nome}`} size="md">
      <div className="form-grid">
        <div style={{ gridColumn: '1 / -1' }}>
          <label>Nome</label>
          <input value={d.nome} onChange={(e) => set('nome', e.target.value)} autoFocus />
        </div>
        <div>
          <label>Posição</label>
          <select value={d.posicao} onChange={(e) => set('posicao', e.target.value as Posicao)}>
            {POSICOES.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
        <div>
          <label>Característica</label>
          <select value={d.caracteristica} onChange={(e) => set('caracteristica', e.target.value as Rascunho['caracteristica'])}>
            <option value="">— Nenhuma —</option>
            {caracsValidas.map((c) => <option key={c} value={c}>{CARACTERISTICA_INFO[c].icone} {c}</option>)}
          </select>
        </div>
        <div>
          <label>Estrelato</label>
          <select value={d.estrelato} onChange={(e) => set('estrelato', e.target.value as Rascunho['estrelato'])}>
            <option value="">— Comum —</option>
            <option value="estrela">{ESTRELATO_INFO.estrela.icone} Estrela</option>
            <option value="idolo">{ESTRELATO_INFO.idolo.icone} Ídolo</option>
          </select>
        </div>
        <div>
          <label>Overall (habilidade)</label>
          <input type="number" min={1} max={100} value={d.habilidade} onChange={(e) => set('habilidade', +e.target.value)} />
        </div>
        <div>
          <label>Idade</label>
          <input type="number" min={15} max={45} value={d.idade} onChange={(e) => set('idade', +e.target.value)} />
        </div>
        <div>
          <label>Energia</label>
          <input type="number" min={0} max={100} value={d.energia} onChange={(e) => set('energia', +e.target.value)} />
        </div>
        <div>
          <label>Moral</label>
          <input type="number" min={0} max={100} value={d.moral} onChange={(e) => set('moral', +e.target.value)} />
        </div>
        <div>
          <label>Salário (US$/mês)</label>
          <input type="number" min={0} value={d.salario} onChange={(e) => set('salario', +e.target.value)} />
        </div>
        <div>
          <label>Valor (US$)</label>
          <input type="number" min={0} value={d.valor} onChange={(e) => set('valor', +e.target.value)} />
        </div>
        <div>
          <label>Contrato até</label>
          <input type="number" value={d.contratoAte} onChange={(e) => set('contratoAte', +e.target.value)} />
        </div>
        <div>
          <label>Escalação</label>
          <select value={d.escalado} onChange={(e) => set('escalado', e.target.value as Rascunho['escalado'])}>
            <option value="titular">Titular</option>
            <option value="reserva">Reserva</option>
            <option value="cortado">Cortado</option>
          </select>
        </div>
        <div>
          <label className="chk" style={{ paddingTop: '1.4rem' }}>
            <input type="checkbox" checked={d.aVenda} onChange={(e) => set('aVenda', e.target.checked)} />
            À venda
          </label>
        </div>
      </div>

      <div className="flex between" style={{ marginTop: '1rem' }}>
        {jogadorId ? (
          <button className="danger" onClick={() => { if (confirm(`Deletar ${d.nome}?`)) { deleteJogador(time.id, jogadorId); onClose(); } }}>🗑️ Deletar</button>
        ) : <span />}
        <div className="flex" style={{ gap: '0.4rem' }}>
          <button className="ghost" onClick={onClose}>Cancelar</button>
          <button onClick={salvar}>{jogadorId ? 'Salvar' : 'Criar'}</button>
        </div>
      </div>
    </Modal>
  );
}
