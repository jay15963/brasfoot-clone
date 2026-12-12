import { SaveSchema, type SaveData } from './schemas';
import { useDatabaseStore, sincronizarSelecoes } from '../store/database';
import { useGameStore, repararCompeticoesVazias } from '../store/game';


function limparNomes(times: any[]): any[] {
  return times.map((t) => {
    let nome = t.nome;
    let apelido = t.apelido;
    let changed = false;
    
    if (nome.toLowerCase().startsWith('seleção ')) {
      nome = nome.substring(8).trim();
      changed = true;
    }
    if (apelido && apelido.toLowerCase().startsWith('seleção ')) {
      apelido = apelido.substring(8).trim();
      changed = true;
    }
    
    return changed ? { ...t, nome, apelido } : t;
  });
}

export async function importarSaveJSON(file: File): Promise<SaveData> {
  const texto = await file.text();
  const json = JSON.parse(texto);
  const save = SaveSchema.parse(json);

  const timesLimpos = limparNomes(save.times);
  const selecoesLimpas = limparNomes(save.selecoes ?? []);

  // Converte prêmios antigos (campeão/vice) em premiação por posição, se necessário.
  const ligas = save.ligas.map((l: any) => {
    let premiacoes = l.premiacoes ?? [];
    if (premiacoes.length === 0 && (l.premioCampeao || l.premioVice)) {
      premiacoes = [];
      if (l.premioCampeao) premiacoes.push({ posicao: 1, rotulo: '1º Lugar', dinheiro: l.premioCampeao, pontosRanking: 0 });
      if (l.premioVice) premiacoes.push({ posicao: 2, rotulo: '2º Lugar', dinheiro: l.premioVice, pontosRanking: 0 });
    }
    const { premioCampeao: _pc, premioVice: _pv, ...rest } = l;
    return { ...rest, premiacoes, regrasRanking: l.regrasRanking ?? [] };
  });

  useDatabaseStore.setState({
    times: timesLimpos,
    selecoes: sincronizarSelecoes(save.paises, selecoesLimpas),
    agentesLivres: save.agentesLivres ?? [],
    ligas: ligas as any,
    paises: save.paises,
    estados: save.estados,
    temporadaInicial: save.temporadaInicial ?? save.temporadaAtual,
  });
  useGameStore.setState({
    temporadaAtual: save.temporadaAtual,
    dataAtual: save.dataAtual,
    timeUsuarioId: save.timeUsuarioId,
    ligaUsuarioId: save.ligaUsuarioId,
    partidas: save.partidas as any,
    propostasRecebidas: save.propostasRecebidas,
    pontosRanking: save.pontosRanking ?? [],
    transferencias: (save.transferencias ?? []) as any,
    historico: (save.historico ?? []) as any,
  });

  repararCompeticoesVazias();

  return save;
}
