const fs = require('fs');
const path = require('path');

function removeSuperLiga(filePath) {
  const db = JSON.parse(fs.readFileSync(filePath, 'utf8'));

  // 1. Remove the league
  const initialCount = db.ligas.length;
  db.ligas = db.ligas.filter(l => l.id !== 'liga_d9kmhg32fkdx');
  console.log(`Removed league from ${filePath}. Count went from ${initialCount} to ${db.ligas.length}`);

  // 2. Remove the classification zones
  db.ligas.forEach(l => {
    if (l.zonasClassificacao) {
      const initZones = l.zonasClassificacao.length;
      l.zonasClassificacao = l.zonasClassificacao.filter(z => z.ligaDestinoId !== 'liga_d9kmhg32fkdx');
      if (l.zonasClassificacao.length !== initZones) {
        console.log(`Updated zones for ${l.nome} in ${filePath}. Removed ${initZones - l.zonasClassificacao.length} zone(s).`);
      }
    }
  });

  fs.writeFileSync(filePath, JSON.stringify(db, null, 2), 'utf8');
}

removeSuperLiga(path.join(__dirname, 'public', 'Default DB.json'));
removeSuperLiga(path.join(__dirname, 'Databases', 'Default DB.json'));
