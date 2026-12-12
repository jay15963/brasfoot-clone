import { useState, useEffect, useRef } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useDatabaseStore } from '../../store/database';
import { Modal } from '../../components/Modal';
import { Escudo } from '../../components/Escudo';
import { PaisSelect, EstadoSelect } from '../../components/PaisEstadoSelects';
import { gerarEscudoSVG } from '../../lib/escudo';
import { derivarCamposTime } from '../../lib/gerarTime';
import type { Time } from '../../types/domain';

type Props = {
  open: boolean;
  onClose: () => void;
  timeId: string | null;
};

const inicial = {
  nome: '',
  apelido: '',
  cidade: '',
  escudo: '',
  overall: 60,
  paisId: null as string | null,
  estadoId: null as string | null,
  corPrimaria: '#22c55e',
  corSecundaria: '#ffffff',
  estadio: '',
  capacidade: 20000,
  saldo: 1_000_000,
};

export function TimeFormModal({ open, onClose, timeId }: Props) {
  const { times, estados, addTime, updateTime, preencherTimeAuto } = useDatabaseStore(useShallow((s) => ({ times: s.times, estados: s.estados, addTime: s.addTime, updateTime: s.updateTime, preencherTimeAuto: s.preencherTimeAuto })));
  const fileRef = useRef<HTMLInputElement>(null);
  const time = timeId ? times.find((t) => t.id === timeId) : null;

  const [form, setForm] = useState(inicial);
  const [gerarElenco, setGerarElenco] = useState(false);

  useEffect(() => {
    if (time) {
      setForm({
        nome: time.nome,
        apelido: time.apelido,
        cidade: time.cidade,
        escudo: time.escudo,
        overall: time.overall,
        paisId: time.paisId,
        estadoId: time.estadoId,
        corPrimaria: time.corPrimaria,
        corSecundaria: time.corSecundaria,
        estadio: time.estadio,
        capacidade: time.capacidade,
        saldo: time.saldo,
      });
    } else {
      setForm(inicial);
    }
    setGerarElenco(false);
  }, [time, open]);

  function set<K extends keyof typeof form>(k: K, v: (typeof form)[K]) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  function autoPreencher() {
    setForm((f) => {
      const estado = estados.find((e) => e.id === f.estadoId);
      const cidade = f.cidade || estado?.nome || '';
      const d = derivarCamposTime(f.overall, { cidade, nome: f.nome || 'Clube' });
      return {
        ...f,
        cidade: d.cidade,
        estadio: f.estadio && f.estadio !== 'Estádio' ? f.estadio : d.estadio,
        capacidade: d.capacidade,
        saldo: d.saldo,
        escudo: f.escudo || gerarEscudoSVG(f.nome || 'Clube', f.corPrimaria, f.corSecundaria, (f.nome || 'Clube') + Math.random()),
      };
    });
    setGerarElenco(true);
  }

  function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 200_000) {
      alert('Arquivo grande! Use até 200KB ou informe a URL.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => set('escudo', reader.result as string);
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  function salvar() {
    if (!form.nome.trim()) {
      alert('Nome obrigatório.');
      return;
    }
    if (timeId) {
      updateTime(timeId, form as Partial<Time>);
      if (gerarElenco) {
        const alvo = times.find((t) => t.id === timeId);
        if (alvo && alvo.jogadores.length === 0) preencherTimeAuto(timeId);
      }
    } else {
      const novo = addTime(form);
      if (gerarElenco) preencherTimeAuto(novo.id);
    }
    onClose();
  }

  return (
    <Modal open={open} onClose={onClose} title={timeId ? 'Editar Time' : 'Novo Time'} size="lg">
      <div className="flex wrap" style={{ alignItems: 'flex-start', gap: '0.85rem', marginBottom: '1rem' }}>
        <Escudo src={form.escudo} nome={form.nome || '??'} size="xl" cor1={form.corPrimaria} cor2={form.corSecundaria} />
        <div style={{ flex: '1 1 200px', minWidth: 0 }}>
          <label>URL ou Data URL do Escudo</label>
          <input value={form.escudo} onChange={(e) => set('escudo', e.target.value)} placeholder="https://... ou data:image/..." />
          <div className="flex wrap" style={{ marginTop: '0.5rem' }}>
            <button
              type="button"
              onClick={() => set('escudo', gerarEscudoSVG(form.nome || 'Time', form.corPrimaria, form.corSecundaria, form.nome + Math.random()))}
            >🎨 Gerar escudo</button>
            <button className="secondary" type="button" onClick={() => fileRef.current?.click()}>📁 Upload</button>
            <button className="ghost" type="button" onClick={() => set('escudo', '')}>Limpar</button>
            <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleUpload} />
          </div>
          <small className="muted" style={{ display: 'block', marginTop: '0.4rem' }}>
            O escudo é gerado automaticamente a partir das cores do clube. Use "Gerar escudo" para variar o desenho.
          </small>
        </div>
      </div>

      <div
        className="flex between wrap"
        style={{
          gap: '0.5rem',
          marginBottom: '0.85rem',
          padding: '0.65rem 0.85rem',
          background: 'var(--surface-2)',
          border: '1px solid var(--border)',
          borderLeft: '4px solid var(--primary)',
          borderRadius: 'var(--radius)',
        }}
      >
        <div style={{ fontSize: '0.8rem' }} className="muted">
          ⚡ Preencher caixa, cidade, arena, capacidade e gerar o elenco com base no <strong>overall ({form.overall})</strong>.
          {gerarElenco && <span style={{ color: 'var(--primary)' }}> ✓ Elenco será gerado ao salvar.</span>}
        </div>
        <button type="button" onClick={autoPreencher}>⚡ Preencher automaticamente</button>
      </div>

      <div className="form-grid">
        <div>
          <label>Nome*</label>
          <input value={form.nome} onChange={(e) => set('nome', e.target.value)} />
        </div>
        <div>
          <label>Apelido</label>
          <input value={form.apelido} onChange={(e) => set('apelido', e.target.value)} maxLength={5} />
        </div>
        <div>
          <label>Overall (1–100)</label>
          <input type="number" min={1} max={100} value={form.overall} onChange={(e) => set('overall', +e.target.value)} />
        </div>
        <div>
          <label>País*</label>
          <PaisSelect value={form.paisId} onChange={(id) => { set('paisId', id); set('estadoId', null); }} />
        </div>
        <div>
          <label>Estado (opcional)</label>
          <EstadoSelect paisId={form.paisId} value={form.estadoId} onChange={(id) => set('estadoId', id)} />
        </div>
        <div>
          <label>Cidade</label>
          <input value={form.cidade} onChange={(e) => set('cidade', e.target.value)} />
        </div>
        <div>
          <label>Estádio</label>
          <input value={form.estadio} onChange={(e) => set('estadio', e.target.value)} />
        </div>
        <div>
          <label>Capacidade</label>
          <input type="number" value={form.capacidade} onChange={(e) => set('capacidade', +e.target.value)} />
        </div>
        <div>
          <label>Saldo (US$)</label>
          <input type="number" value={form.saldo} onChange={(e) => set('saldo', +e.target.value)} />
        </div>
        <div>
          <label>Cor Primária</label>
          <input type="color" value={form.corPrimaria} onChange={(e) => set('corPrimaria', e.target.value)} />
        </div>
        <div>
          <label>Cor Secundária</label>
          <input type="color" value={form.corSecundaria} onChange={(e) => set('corSecundaria', e.target.value)} />
        </div>
      </div>

      <div className="flex" style={{ justifyContent: 'flex-end', marginTop: '1.25rem' }}>
        <button className="ghost" onClick={onClose}>Cancelar</button>
        <button onClick={salvar}>{timeId ? 'Salvar Alterações' : 'Criar Time'}</button>
      </div>
    </Modal>
  );
}
