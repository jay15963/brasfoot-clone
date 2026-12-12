/**
 * Pipeline completo de enriquecimento — REPRODUTÍVEL e IDEMPOTENTE.
 *
 * Sempre parte do banco original (`DB Default.json.bak`, criado na primeira execução) e reaplica
 * todas as etapas do zero. Rodar N vezes dá exatamente o mesmo resultado, então dá para iterar nos
 * dados sem medo de acumular alteração em cima de alteração.
 *
 *   npx tsx scripts/enriquecer/run.ts
 */
import * as fs from 'node:fs';
import {
  CAMINHO_DB, carregarDB, salvarDB, Indice, aplicarElenco, liberarReivindicados,
  novoRelatorio, ehNomeGenerico, detectarNomesFabricados, type Elenco, type EscritoEm,
} from './lib';
import { trocarDivisoesBrasil } from './01-ligas-brasil';
import { BRASIL_A } from './dados/brasil-a';
import { BRASIL_B } from './dados/brasil-b';
import { EUROPA } from './dados/europa';
import { gerarAgentesLivres } from './03-agentes-livres';

const ELENCOS: Elenco[] = [...BRASIL_A, ...BRASIL_B, ...EUROPA];

// ── Restaura o original antes de tudo (idempotência) ──
const bak = CAMINHO_DB + '.bak';
if (fs.existsSync(bak)) {
  fs.copyFileSync(bak, CAMINHO_DB);
  console.log('banco restaurado do backup original\n');
}

const db = carregarDB();
const idx = new Indice(db);
const rel = novoRelatorio();

// ── Etapa 1: divisões do Brasil ──
const troca = trocarDivisoesBrasil(db, idx);
console.log(`[1] Série A ← ${troca.sobem.join(', ')}`);
console.log(`    Série B ← ${troca.descem.join(', ')}`);

// ── Etapa 2: elencos reais ──
// Trava anti-invenção ANTES de escrever qualquer coisa: nome com sufixo de clube aborta a rodada.
const fabricados = detectarNomesFabricados(db, ELENCOS);
if (fabricados.length) {
  console.error(`\n❌ ${fabricados.length} nome(s) possivelmente fabricado(s) — nada foi gravado:`);
  fabricados.forEach((s) => console.error('   ' + s));
  process.exit(1);
}

// Escreve PRIMEIRO, realoca DEPOIS — só limpa a entrada antiga de quem de fato ganhou casa nova.
const escritos: EscritoEm[] = [];
for (const elenco of ELENCOS) escritos.push(...aplicarElenco(db, idx, elenco, rel));
liberarReivindicados(db, idx, escritos, rel);

console.log(`\n[2] clubes ................ ${rel.clubes}`);
console.log(`    jogadores escritos .... ${rel.escritos}`);
console.log(`    já presentes (pulados)  ${rel.jaPresentes}`);
console.log(`    sem vaga .............. ${rel.semVaga}`);
console.log(`    realocados ............ ${rel.realocados.length}`);
if (rel.realocados.length) rel.realocados.forEach((r) => console.log('      ' + r));
if (rel.avisos.length) {
  console.log('\n    avisos:');
  rel.avisos.forEach((a) => console.log('      ' + a));
}

// ── Etapa 3: agentes livres das principais nacionalidades ──
const antesAL = db.agentesLivres.length;
const { criados, porPais } = gerarAgentesLivres(db, idx);
db.agentesLivres = [...db.agentesLivres, ...criados];
console.log(`\n[3] agentes livres: ${antesAL} → ${db.agentesLivres.length} (+${criados.length})`);
console.log('    ' + [...porPais].map(([p, n]) => `${p} ${n}`).join(' · '));
{
  const habs = criados.map((j) => j.habilidade).sort((a, b) => a - b);
  console.log(`    habilidade: min ${habs[0]} · mediana ${habs[Math.floor(habs.length / 2)]} · max ${habs.at(-1)}`);
}

// ── Validações finais ──
const vistos = new Map<string, string[]>();
for (const t of db.times) {
  for (const j of t.jogadores) {
    if (ehNomeGenerico(j.nome) || j.nome.split(' ').length < 2) continue;
    (vistos.get(j.nome) ?? vistos.set(j.nome, []).get(j.nome)!).push(t.nome);
  }
}
const dup = [...vistos.entries()].filter(([, o]) => o.length > 1);
const nomesEscritos = new Set(ELENCOS.flatMap((e) => e.jogadores.map((j) => j.nome)));
const dupMinhas = dup.filter(([n]) => nomesEscritos.has(n));

console.log(`\n[3] duplicatas introduzidas por mim: ${dupMinhas.length}`);
dupMinhas.forEach(([n, o]) => console.log(`      ⚠ ${n}: ${o.join(' | ')}`));
console.log(`    duplicatas pré-existentes no banco: ${dup.length - dupMinhas.length}`);

// Variante do MESMO jogador dentro de um clube ("Raphinha" + "Raphinha Dias", "Íñigo Martínez" +
// "Inigo Martínez"). A checagem por igualdade exata não pega isso — e foi exatamente assim que o
// Barcelona ficou com dois Raphinha: eu supus que o clube era genérico usando busca por NOME
// SOLTO, que casou com o Barcelona-BA em vez do espanhol.
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const variantes: string[] = [];
for (const t of db.times) {
  const nomes = t.jogadores.map((j) => j.nome).filter((n) => !ehNomeGenerico(n));
  for (let a = 0; a < nomes.length; a++) {
    for (let b = a + 1; b < nomes.length; b++) {
      const [x, y] = [norm(nomes[a]), norm(nomes[b])];
      if (x === y || x.startsWith(y + ' ') || y.startsWith(x + ' ')) {
        variantes.push(`${t.nome}: "${nomes[a]}" ~ "${nomes[b]}"`);
      }
    }
  }
}
console.log(`\n[5] variantes do mesmo jogador no mesmo clube: ${variantes.length}`);
variantes.slice(0, 20).forEach((v) => console.log('      ⚠ ' + v));

const totalJog = db.times.reduce((s, t) => s + t.jogadores.length, 0);
console.log(`\n[4] total de jogadores em clubes: ${totalJog} (deve seguir 53115)`);

salvarDB(db);
console.log('\nbanco gravado.');
