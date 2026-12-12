const fs = require('fs');
const path = require('path');

const dbPath = path.join(__dirname, '..', 'Databases', 'Default DB.json');
console.log('Lendo banco de dados:', dbPath);

const data = JSON.parse(fs.readFileSync(dbPath, 'utf8'));

console.log('Total de times em selecoes:', data.selecoes ? data.selecoes.length : 0);
console.log('Total de times em times:', data.times ? data.times.length : 0);

if (data.selecoes) {
  console.log('\nExemplos de selecoes:');
  data.selecoes.slice(0, 10).forEach(s => {
    console.log(`ID: ${s.id} | Nome: "${s.nome}" | Apelido: "${s.apelido}" | PaisId: ${s.paisId}`);
  });

  const selecoesComSelecaoNoNome = data.selecoes.filter(s => s.nome.toLowerCase().includes('seleção'));
  console.log(`\nSeleções com a palavra "Seleção" no NOME: ${selecoesComSelecaoNoNome.length}`);
  selecoesComSelecaoNoNome.slice(0, 5).forEach(s => {
    console.log(`- ID: ${s.id} | Nome: "${s.nome}"`);
  });
}

if (data.times) {
  const timesDeSelecao = data.times.filter(t => t.nome.toLowerCase().includes('seleção') || t.id.startsWith('sel-'));
  console.log(`\nClubes (times) com a palavra "Seleção" no NOME ou ID iniciando com "sel-": ${timesDeSelecao.length}`);
  timesDeSelecao.slice(0, 10).forEach(t => {
    console.log(`- ID: ${t.id} | Nome: "${t.nome}" | Apelido: "${t.apelido}"`);
  });
}
