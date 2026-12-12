const fs = require('fs');
const path = require('path');

const dbPath = path.join(__dirname, '..', 'Databases', 'DB Default.json');
console.log('Lendo banco de dados:', dbPath);

const data = JSON.parse(fs.readFileSync(dbPath, 'utf8'));

console.log('Total de times em selecoes:', data.selecoes ? data.selecoes.length : 0);
console.log('Total de times em times:', data.times ? data.times.length : 0);

if (data.selecoes) {
  const selecoesComSelecaoNoNome = data.selecoes.filter(s => s.nome.toLowerCase().includes('seleção'));
  console.log(`Seleções com a palavra "Seleção" no NOME: ${selecoesComSelecaoNoNome.length}`);
  selecoesComSelecaoNoNome.slice(0, 10).forEach(s => {
    console.log(`- ID: ${s.id} | Nome: "${s.nome}" | Apelido: "${s.apelido}"`);
  });
}

if (data.times) {
  const timesDeSelecao = data.times.filter(t => t.nome.toLowerCase().includes('seleção') || t.id.startsWith('sel-'));
  console.log(`Clubes (times) com a palavra "Seleção" no NOME ou ID iniciando com "sel-": ${timesDeSelecao.length}`);
}

if (data.paises) {
  const paisesComSelecaoNoNome = data.paises.filter(p => p.nome.toLowerCase().includes('seleção'));
  console.log(`Países com a palavra "Seleção" no NOME: ${paisesComSelecaoNoNome.length}`);
}
