/**
 * Infraestrutura da rotina de enriquecimento do banco padrão.
 *
 * REGRA DE OURO: um time NUNCA é resolvido por nome solto. O banco tem 70 nomes duplicados
 * espalhados por 161 times — existe Juventus-SP, Juventus-SC e Juventus (Itália); Vasco-RJ e
 * Vasco-AC; Barcelona-BA, Barcelona-RO e Barcelona (Espanha). Toda resolução passa pela LIGA,
 * e opcionalmente pelo estado, para nunca escrever o elenco do Porto no Porto-BA.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Jogador, Pais, Posicao, Time, Liga, Estrelato } from '../../src/types/domain';
import { CARACTERISTICAS, CARACTERISTICA_INFO } from '../../src/types/domain';
import { valorJogador, salarioJogador } from '../../src/lib/valores';
import { CULTURAS, culturaDoPais } from '../../src/data/culturas';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
export const RAIZ = path.resolve(AQUI, '../..');
export const CAMINHO_DB = path.join(RAIZ, 'Databases', 'DB Default.json');

export type DB = {
  paises: Pais[];
  estados: { id: string; nome: string; paisId: string }[];
  ligas: Liga[];
  times: Time[];
  agentesLivres: Jogador[];
  temporadaAtual: number;
  [k: string]: unknown;
};

export function carregarDB(): DB {
  return JSON.parse(fs.readFileSync(CAMINHO_DB, 'utf8')) as DB;
}

/** Grava o banco preservando um backup .bak da versão anterior (uma vez só). */
export function salvarDB(db: DB): void {
  const bak = CAMINHO_DB + '.bak';
  if (!fs.existsSync(bak)) fs.copyFileSync(CAMINHO_DB, bak);
  fs.writeFileSync(CAMINHO_DB, JSON.stringify(db));
}

// ───────────────────────── Detecção de genérico ─────────────────────────

const PRIMEIROS = new Set(CULTURAS.flatMap((c) => c.primeiros));
const SOBRENOMES = new Set(CULTURAS.flatMap((c) => c.sobrenomes));

/**
 * O jogador tem nome montado pelos bancos de cultura (logo, é substituível)?
 *
 * Heurística deliberadamente CONSERVADORA no sentido inverso do esperado: ela dá falso-positivo
 * em nomes reais compostos de tokens comuns ("Thiago Silva", "Gustavo Gómez"). Por isso quem
 * chama nunca substitui às cegas — passa por `NOMES_REAIS_PROTEGIDOS` e pela ordem de
 * preferência de `escolherAlvo`, que só toca no elenco depois de esgotar os inequívocos.
 */
export function ehNomeGenerico(nome: string): boolean {
  const p = nome.split(' ');
  return p.length === 2 && PRIMEIROS.has(p[0]) && SOBRENOMES.has(p[1]);
}

/**
 * Nomes que a heurística marcaria como genéricos mas são jogadores REAIS já presentes no banco.
 * Sobrescrevê-los apagaria conteúdo bom — a lista existe para o script nunca fazer isso.
 */
export const NOMES_REAIS_PROTEGIDOS = new Set<string>([
  'Thiago Silva', 'Gustavo Gómez', 'Marcos Rocha', 'Felipe Anderson', 'Felipe Melo',
  'Diogo Barbosa', 'Thiago Santos', 'Felipe Alves', 'Bruno Henrique', 'Pedro Raul',
  'Rodrigo Caio', 'Léo Pereira', 'David Luiz', 'Fabrício Bruno', 'Lucas Silva',
  'Everton Ribeiro', 'Giorgian Arrascaeta', 'Gabriel Barbosa', 'Pedro Guilherme',
]);

// ───────────────────────── Resolução de time/país ─────────────────────────

export class Indice {
  private ligaPorNome = new Map<string, Liga[]>();
  private timePorId = new Map<string, Time>();
  private paisPorNome = new Map<string, Pais>();
  private estadoPorId = new Map<string, { id: string; nome: string; paisId: string }>();

  constructor(private db: DB) {
    for (const l of db.ligas) {
      const arr = this.ligaPorNome.get(l.nome) ?? [];
      arr.push(l);
      this.ligaPorNome.set(l.nome, arr);
    }
    for (const t of db.times) this.timePorId.set(t.id, t);
    for (const p of db.paises) this.paisPorNome.set(p.nome, p);
    for (const e of db.estados ?? []) this.estadoPorId.set(e.id, e);
  }

  pais(nome: string): Pais {
    const p = this.paisPorNome.get(nome);
    if (!p) throw new Error(`País não encontrado: "${nome}"`);
    return p;
  }

  /** Liga por nome; se houver homônimas, desempata pelo país. */
  liga(nome: string, paisNome?: string): Liga {
    const cands = this.ligaPorNome.get(nome) ?? [];
    if (cands.length === 0) throw new Error(`Liga não encontrada: "${nome}"`);
    if (cands.length === 1) return cands[0];
    const paisId = paisNome ? this.pais(paisNome).id : null;
    const filtrada = cands.filter((l) => l.paisId === paisId);
    if (filtrada.length !== 1) {
      throw new Error(`Liga ambígua: "${nome}" (${cands.length} candidatas, país="${paisNome ?? '-'}")`);
    }
    return filtrada[0];
  }

  /**
   * Time DENTRO de uma liga — a única forma segura de desambiguar homônimos.
   * `estado` só é necessário se a própria liga tiver dois times com o mesmo nome.
   */
  time(ligaNome: string, timeNome: string, paisNome?: string, estado?: string): Time {
    const liga = this.liga(ligaNome, paisNome);
    const cands = liga.timesIds
      .map((id) => this.timePorId.get(id))
      .filter((t): t is Time => !!t && t.nome === timeNome);
    if (cands.length === 0) {
      throw new Error(`Time "${timeNome}" não está na liga "${ligaNome}"`);
    }
    if (cands.length === 1) return cands[0];
    const porEstado = cands.filter((t) => this.estadoPorId.get(t.estadoId ?? '')?.nome === estado);
    if (porEstado.length !== 1) {
      throw new Error(`Time ambíguo: "${timeNome}" em "${ligaNome}" (${cands.length}, estado="${estado ?? '-'}")`);
    }
    return porEstado[0];
  }

  nomeEstado(t: Time): string {
    return this.estadoPorId.get(t.estadoId ?? '')?.nome ?? '-';
  }
}

// ───────────────────────── Escrita de jogador real ─────────────────────────

export type JogadorReal = {
  nome: string;
  pos: Posicao;
  idade: number;
  hab: number;
  /** Nome do país de nacionalidade. Ausente → herda o país do clube. */
  nac?: string;
  /** ⭐ estrela / ★ ídolo. Eleva o teto de evolução, o valor e o salário do jogador. */
  estrelato?: Estrelato;
};

const caracteristicaDa = (pos: Posicao, semente: number) => {
  const opts = CARACTERISTICAS.filter((c) => CARACTERISTICA_INFO[c].posicoes.includes(pos));
  return opts.length ? opts[semente % opts.length] : undefined;
};

/** Potencial coerente: jovem ainda cresce, veterano já é o que é. */
function potencialDe(hab: number, idade: number): number {
  if (idade <= 21) return Math.min(99, hab + 8);
  if (idade <= 24) return Math.min(99, hab + 5);
  if (idade <= 27) return Math.min(99, hab + 2);
  return hab;
}

/**
 * Sobrescreve UM jogador do elenco com os dados de um jogador real, preservando a identidade da
 * entrada (`id`) e tudo que amarra o save (contrato, moral, estatísticas). Recalcula valor e
 * salário pelas MESMAS funções do jogo, para o jogador não destoar da economia.
 */
export function escreverReal(alvo: Jogador, real: JogadorReal, paisNac: Pais | null, semente: number): void {
  // Ídolo/estrela tem teto de evolução próprio (ver engine/consagracao) — o potencial não pode
  // ficar preso à conta por idade, senão o craque nasceria já sem espaço para crescer.
  const estrelato = real.estrelato ?? alvo.estrelato;
  const potencial = estrelato ? Math.max(real.hab, potencialDe(real.hab, real.idade)) : potencialDe(real.hab, real.idade);
  alvo.nome = real.nome;
  alvo.posicao = real.pos;
  alvo.idade = real.idade;
  alvo.habilidade = real.hab;
  alvo.potencial = potencial;
  alvo.estrelato = estrelato;
  alvo.valor = valorJogador(real.hab, real.idade, potencial, estrelato);
  alvo.salario = salarioJogador(real.hab, real.idade, estrelato);
  alvo.caracteristica = caracteristicaDa(real.pos, semente);
  if (paisNac) alvo.nacionalidadeId = paisNac.id;
}

/** O slot pode ser sobrescrito? (genérico não-protegido, ou explicitamente liberado) */
function slotLivre(j: Jogador, usados: Set<string>, liberados: Set<string>): boolean {
  return (
    !usados.has(j.id) &&
    (liberados.has(j.nome) || (ehNomeGenerico(j.nome) && !NOMES_REAIS_PROTEGIDOS.has(j.nome)))
  );
}

/**
 * Distribui os jogadores reais pelos slots substituíveis do elenco, em DOIS PASSES:
 *
 *  1º — cada real tenta um slot da MESMA posição (o de habilidade mais próxima);
 *  2º — quem sobrou pega qualquer slot restante.
 *
 * Os dois passes existem para maximizar o acerto posicional GLOBALMENTE. Alocar na ordem da lista
 * faria o primeiro da fila tomar um slot de outra posição e empurrar o erro para todos os
 * seguintes — num clube com poucos genéricos isso escreveria goleiro em vaga de meia.
 */
export function distribuirSlots(
  elenco: Jogador[],
  reais: JogadorReal[],
  liberados: Set<string> = new Set(),
): { par: [JogadorReal, Jogador][]; semVaga: JogadorReal[] } {
  const usados = new Set<string>();
  const par: [JogadorReal, Jogador][] = [];
  const pendentes: JogadorReal[] = [];

  const reivindicar = (real: JogadorReal, mesmaPosicao: boolean): boolean => {
    const pool = elenco.filter(
      (j) => slotLivre(j, usados, liberados) && (!mesmaPosicao || j.posicao === real.pos),
    );
    if (pool.length === 0) return false;
    pool.sort((a, b) => Math.abs(a.habilidade - real.hab) - Math.abs(b.habilidade - real.hab));
    usados.add(pool[0].id);
    par.push([real, pool[0]]);
    return true;
  };

  for (const real of reais) if (!reivindicar(real, true)) pendentes.push(real);
  const semVaga = pendentes.filter((real) => !reivindicar(real, false));
  return { par, semVaga };
}

export type Elenco = {
  liga: string;
  time: string;
  pais: string;
  estado?: string;
  jogadores: JogadorReal[];
  /**
   * Nomes REAIS deste elenco que podem ser sobrescritos. Serve para realocar estrela que o banco
   * pôs no clube errado: o Santos guardava Oblak, Wirtz, Grimaldo e Tah, e o Al-Hilal guardava o
   * Neymar. Liberando a vaga aqui, a estrela reaparece no clube certo pelo elenco de destino.
   */
  liberar?: string[];
};

/** Jogador real efetivamente gravado, e em que clube. */
export type EscritoEm = { nome: string; time: string };

/**
 * Devolve um slot ao estado genérico, com nome novo coerente com a cultura da nacionalidade.
 * Usado quando um clube reivindica um jogador que o banco tinha posto em outro lugar: a entrada
 * ANTIGA vira um genérico qualquer em vez de virar uma cópia fantasma do mesmo jogador.
 */
export function regenerarComoGenerico(j: Jogador, pais: Pais | null, tetoClube: number): void {
  const cultura = pais ? culturaDoPais(pais) : CULTURAS[0];
  const semente = j.id.split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  const primeiro = cultura.primeiros[semente % cultura.primeiros.length];
  const sobrenome = cultura.sobrenomes[(semente * 7) % cultura.sobrenomes.length];
  j.nome = `${primeiro} ${sobrenome}`;

  // A habilidade PRECISA cair junto com o nome. Trocar só o nome deixava a nota de elite órfã no
  // clube errado: com Oblak, Wirtz e Grimaldo saindo do Santos, o elenco ficava com um "Daniel
  // Köhler" de 92 e um "Filip Marić" de 90 — genéricos melhores que o Neymar.
  if (j.habilidade > tetoClube) {
    j.habilidade = Math.max(40, tetoClube - (semente % 5));
    j.potencial = Math.max(j.habilidade, Math.min(j.potencial ?? j.habilidade, j.habilidade + 3));
    j.estrelato = undefined;
    j.valor = valorJogador(j.habilidade, j.idade, j.potencial);
    j.salario = salarioJogador(j.habilidade, j.idade);
  }
}

/**
 * Limpa entradas ANTIGAS de jogadores que outro clube JÁ recebeu.
 *
 * Roda DEPOIS da escrita, sobre os nomes efetivamente gravados — nunca sobre os pretendidos. Se
 * baseasse nos pretendidos, um clube que reivindicou mas ficou sem vaga (o Bayern tem só 3 slots
 * genéricos) faria o jogador ser apagado da entrada antiga sem reaparecer em lugar nenhum: o
 * Jonathan Tah sumiria do banco.
 *
 * Só age sobre nomes com mais de um token (evita mexer em mononímias como "Wesley", "Allan",
 * "Pablo", "Marlon" — onde clubes diferentes têm homônimos que são pessoas DIFERENTES) e só fora
 * do clube que recebeu. Sem isto, realocar o Neymar deixaria ele no Santos E no Al-Hilal.
 */
export function liberarReivindicados(db: DB, _idx: Indice, escritos: EscritoEm[], rel: Relatorio): void {
  const donoPretendido = new Map<string, string>();
  for (const { nome, time } of escritos) {
    if (nome.split(' ').length < 2) continue; // mononímia: ambígua demais
    donoPretendido.set(nome, time);
  }

  for (const t of db.times) {
    for (const j of t.jogadores) {
      const dono = donoPretendido.get(j.nome);
      if (!dono || dono === t.nome) continue;
      // Só realoca quem é INEQUIVOCAMENTE aquele jogador. Nome montável pelos bancos de cultura
      // ("Thiago Silva", "Lucas Romero", "Enzo Díaz") é genérico coincidente espalhado pelo mundo
      // inteiro — renomeá-lo não resolveria nada e poluiria o relatório com centenas de linhas.
      if (ehNomeGenerico(j.nome)) continue;
      const pais = db.paises.find((p) => p.id === j.nacionalidadeId) ?? null;
      // Teto = o OVERALL do clube. Usar "o melhor que sobra no elenco" não funciona: com o Neymar
      // de 95 no Santos o teto virava 95 e o genérico de 92 passava batido.
      const teto = t.overall;
      rel.realocados.push(`${j.nome}: ${t.nome} → ${dono}`);
      regenerarComoGenerico(j, pais, teto);
    }
  }
}

/**
 * 🚧 TRAVA ANTI-INVENÇÃO: acusa nome de jogador que termina com o nome de um clube do banco.
 *
 * Existe porque eu mesmo caí nisso ao escrever a Série B — para fugir de colisão de nomes,
 * comecei a colar o clube no fim ("Léo Ortiz Bragantino", "João Pedro CRB", "Wellington
 * Portuguesa"). Isso não é desambiguação, é dado falso com aparência de real, e chegaria ao
 * usuário como se fosse um jogador de verdade. Colisão se resolve com o nome COMPLETO real do
 * jogador ou deixando-o de fora — nunca com sufixo.
 */
export function detectarNomesFabricados(_db: DB, elencos: Elenco[]): string[] {
  const suspeitos: string[] = [];
  for (const e of elencos) {
    // Só interessa o sufixo igual ao clube de DESTINO — é essa a assinatura do erro. Casar contra
    // todos os clubes do banco dava falso-positivo em nome real: Marlon Santos, Enner Valencia,
    // Matheus Bahia, Raúl Cáceres e Juninho Capixaba são jogadores de verdade.
    const alvo = e.time.toLowerCase();
    for (const j of e.jogadores) {
      const nome = j.nome.toLowerCase();
      if (nome !== alvo && nome.endsWith(' ' + alvo)) {
        suspeitos.push(`${e.time}: "${j.nome}" parece nome com sufixo do próprio clube`);
      }
    }
  }
  return suspeitos;
}

export type Relatorio = {
  escritos: number;
  semVaga: number;
  clubes: number;
  /** Reais que o banco já trazia no clube — pedido ignorado para não duplicar. */
  jaPresentes: number;
  /** Entradas antigas devolvidas ao pool genérico por realocação. */
  realocados: string[];
  avisos: string[];
};

export const novoRelatorio = (): Relatorio => ({
  escritos: 0, semVaga: 0, clubes: 0, jaPresentes: 0, realocados: [], avisos: [],
});

/**
 * Aplica um elenco real sobre um clube. Não cria nem remove jogadores — só sobrescreve.
 * Devolve os jogadores efetivamente gravados, para a realocação saber quem de fato tem casa nova.
 */
export function aplicarElenco(db: DB, idx: Indice, elenco: Elenco, rel: Relatorio): EscritoEm[] {
  let time: Time;
  try {
    time = idx.time(elenco.liga, elenco.time, elenco.pais, elenco.estado);
  } catch (e) {
    rel.avisos.push(`✗ ${elenco.pais} / ${elenco.time}: ${(e as Error).message}`);
    return [];
  }

  const liberados = new Set(elenco.liberar ?? []);
  for (const nome of liberados) {
    if (!time.jogadores.some((j) => j.nome === nome)) {
      rel.avisos.push(`⚠ ${elenco.time}: "liberar" cita "${nome}", que não está no elenco`);
    }
  }

  // Se o clube JÁ tem o jogador real (o banco veio com ele), não escreve uma segunda cópia num
  // slot genérico — era assim que surgiam "Calleri | Calleri" no mesmo elenco.
  const jaNoElenco = new Set(time.jogadores.filter((j) => !liberados.has(j.nome)).map((j) => j.nome));
  const pedidos = elenco.jogadores.filter((r) => !jaNoElenco.has(r.nome));
  rel.jaPresentes += elenco.jogadores.length - pedidos.length;

  // Nome repetido DENTRO da própria lista é erro de dados — falha alto, não silencia.
  const contagem = new Map<string, number>();
  for (const r of elenco.jogadores) contagem.set(r.nome, (contagem.get(r.nome) ?? 0) + 1);
  for (const [nome, n] of contagem) {
    if (n > 1) throw new Error(`Dados: "${nome}" aparece ${n}× no elenco de ${elenco.time}`);
  }

  const { par, semVaga } = distribuirSlots(time.jogadores, pedidos, liberados);
  par.forEach(([real, alvo], i) => {
    const paisNac = real.nac ? idx.pais(real.nac) : (db.paises.find((p) => p.id === time.paisId) ?? null);
    escreverReal(alvo, real, paisNac, i);
  });

  rel.escritos += par.length;
  rel.semVaga += semVaga.length;
  rel.clubes++;

  // "Dono" inclui quem o clube JÁ tinha, não só quem acabou de ser gravado. O Flamengo já vinha
  // com o Bruno Henrique: ele é pulado na escrita, mas o clube segue sendo a casa dele — sem
  // contá-lo aqui, a cópia homônima no Internacional nunca seria limpa.
  const jaEram = elenco.jogadores
    .filter((r) => jaNoElenco.has(r.nome))
    .map((r) => ({ nome: r.nome, time: time.nome }));
  return [...par.map(([real]) => ({ nome: real.nome, time: time.nome })), ...jaEram];
}
