const fs = require('fs');
const path = require('path');

// ==========================================
// LISTAS HARDCODED E CONFIGURAÇÕES REAIS (COM PAÍS E NOMES EXATOS DO BANCO)
// ==========================================
const SUPER_ELITE = [
  { nome: 'Real Madrid', pais: 'Espanha' },
  { nome: 'Manchester City', pais: 'Inglaterra' },
  { nome: 'Bayern', pais: 'Alemanha' }, // Corrigido de "FC Bayern München" para "Bayern"
  { nome: 'Liverpool', pais: 'Inglaterra' },
  { nome: 'Arsenal', pais: 'Inglaterra' },
  { nome: 'Inter', pais: 'Itália' },
  { nome: 'PSG', pais: 'França' }, 
  { nome: 'Barcelona', pais: 'Espanha' } // Corrigido de "FC Barcelona" para "Barcelona"
];

const GRANDES_EUROPEUS = [
  { nome: 'Borussia', pais: 'Alemanha' }, // Corrigido de "Borussia Dortmund" para "Borussia"
  { nome: 'Juventus', pais: 'Itália' },
  { nome: 'Milan', pais: 'Itália' },
  { nome: 'Atlético de Madrid', pais: 'Espanha' }, // Corrigido de "Atlético Madrid" para "Atlético de Madrid"
  { nome: 'Tottenham', pais: 'Inglaterra' }, // Corrigido de "Tottenham Hotspur" para "Tottenham"
  { nome: 'Napoli', pais: 'Itália' },
  { nome: 'Leverkusen', pais: 'Alemanha' }, // Corrigido de "Bayer 04 Leverkusen" para "Leverkusen"
  { nome: 'Porto', pais: 'Portugal' }, // Corrigido de "FC Porto" para "Porto"
  { nome: 'Benfica', pais: 'Portugal' },
  { nome: 'Sporting', pais: 'Portugal' }, // Corrigido de "Sporting CP" para "Sporting"
  { nome: 'PSV', pais: 'Holanda' },
  { nome: 'Ajax', pais: 'Holanda' }, // Adicionado
  { nome: 'Feyenoord', pais: 'Holanda' }, // Adicionado
  { nome: 'Chelsea', pais: 'Inglaterra' },
  { nome: 'Manchester United', pais: 'Inglaterra' },
  { nome: 'Aston Villa', pais: 'Inglaterra' },
  { nome: 'Leipzig', pais: 'Alemanha' }, // Corrigido de "RB Leipzig" para "Leipzig"
  { nome: 'Atalanta', pais: 'Itália' },
  { nome: 'Roma', pais: 'Itália' },
  { nome: 'Lázio', pais: 'Itália' } // Corrigido de "Lazio" para "Lázio"
];

const EXCECAO_SULAMERICANA = [
  { nome: 'Flamengo', pais: 'Brasil' },
  { nome: 'Palmeiras', pais: 'Brasil' }
];

const GRANDES_SULAMERICANOS = [
  { nome: 'São Paulo', pais: 'Brasil' },
  { nome: 'River Plate', pais: 'Argentina' },
  { nome: 'Boca Juniors', pais: 'Argentina' },
  { nome: 'Fluminense', pais: 'Brasil', estado: 'Rio de Janeiro' },
  { nome: 'Atlético Mineiro', pais: 'Brasil' },
  { nome: 'Botafogo', pais: 'Brasil' },
  { nome: 'Grêmio', pais: 'Brasil' },
  { nome: 'Cruzeiro', pais: 'Brasil' },
  { nome: 'Internacional', pais: 'Brasil' },
  { nome: 'Corinthians', pais: 'Brasil' },
  { nome: 'Racing', pais: 'Argentina' }, // Corrigido de "Racing Club" para "Racing"
  { nome: 'Independiente', pais: 'Argentina' },
  { nome: 'Colo Colo', pais: 'Chile' }, // Corrigido de "Colo-Colo" para "Colo Colo"
  { nome: 'LDU', pais: 'Equador' }, // Corrigido de "LDU Quito" para "LDU"
  { nome: 'Penarol', pais: 'Uruguai' }, // Corrigido de "Peñarol" para "Penarol"
  { nome: 'Nacional', pais: 'Uruguai' },
  { nome: 'Independiente del Valle', pais: 'Equador' }
];

const ELITE_EMERGENTE = [
  { nome: 'Al Hilal', pais: 'Arábia Saudita' },
  { nome: 'Al Nassr', pais: 'Arábia Saudita' },
  { nome: 'Al Ittihad', pais: 'Arábia Saudita' },
  { nome: 'Al Ahli', pais: 'Arábia Saudita' },
  { nome: 'Monterrey', pais: 'México' },
  { nome: 'Tigres U.A.N.L.', pais: 'México' },
  { nome: 'América', pais: 'México' },
  { nome: 'Cruz Azul', pais: 'México' },
  { nome: 'Inter Miami CF', pais: 'Estados Unidos' },
  { nome: 'Los Angeles FC', pais: 'Estados Unidos' },
  { nome: 'LA Galaxy', pais: 'Estados Unidos' },
  { nome: 'Al Ahly', pais: 'Egito' },
  { nome: 'Wydad AC', pais: 'Marrocos' },
  { nome: 'Mamelodi Sundowns', pais: 'África do Sul' },
  { nome: 'ES Tunis', pais: 'Tunísia' },
  { nome: 'Urawa Red Diamonds', pais: 'Japão' },
  { nome: 'Kawasaki Frontale', pais: 'Japão' },
  { nome: 'Jeonbuk Hyundai Motors', pais: 'Coréia do Sul' },
  { nome: 'Ulsan Hyundai', pais: 'Coréia do Sul' }
];

// Regras de hard reset para corrigir os falsos positivos
const CORRECOES_MANUAIS = [
  { nome: 'Liverpool', pais: 'Uruguai', target: 74 },
  { nome: 'Juventus', pais: 'Brasil', target: 50 },
  { nome: 'Nacional', pais: 'Brasil', target: 50 },
  { nome: 'Fluminense', pais: 'Brasil', estadoNot: 'Rio de Janeiro', target: 50 },
  { nome: 'Nacional', pais: 'Paraguai', target: 65 },
  { nome: 'Nacional', pais: 'Portugal', target: 68 },
];

function isMatch(t, paisNome, estadoNome, rule) {
  if (t.nome !== rule.nome) return false;
  if (rule.pais && paisNome !== rule.pais) return false;
  if (rule.estado && estadoNome !== rule.estado) return false;
  if (rule.estadoNot && estadoNome === rule.estadoNot) return false;
  return true;
}

// Ligas com Monopólio
const MONOPOLIOS = {
  'Croácia': { lideres: ['Dinamo'], top: 70 },
  'Suiça': { lideres: ['Young Boys', 'Basel'], top: 70 },
  'Polônia': { lideres: ['Legia Warszawa'], top: 68 },
  'Sérvia': { lideres: ['Crvena zvezda', 'Partizan'], top: 70 },
  'Grécia': { lideres: ['Olympiacos', 'Panathinaikos', 'AEK', 'PAOK'], top: 72 },
  'Escócia': { lideres: ['Celtic', 'Rangers'], top: 72 },
  'Tchequia': { lideres: ['Slavia Praha', 'Sparta Praha'], top: 70 },
  'Ucrânia': { lideres: ['Shakhtar', 'Dynamo Kyiv'], top: 72 },
  'Dinamarca': { lideres: ['København', 'Midtjylland'], top: 70 }
};

// ==========================================
// SCRIPT DE APLICAÇÃO
// ==========================================

function lerDB(filepath) {
  return JSON.parse(fs.readFileSync(filepath, 'utf8'));
}

function salvarDB(filepath, data) {
  fs.writeFileSync(filepath, JSON.stringify(data, null, 2), 'utf8');
}

function rebalanceDB(filepath) {
  const db = lerDB(filepath);
  const paises = new Map(db.paises.map(p => [p.id, p]));
  const estados = new Map(db.estados.map(e => [e.id, e]));

  const timesPorPais = {};
  db.times.forEach(t => {
    if (!timesPorPais[t.paisId]) timesPorPais[t.paisId] = [];
    timesPorPais[t.paisId].push(t);
  });

  db.times.forEach(t => {
    const pais = paises.get(t.paisId);
    if (!pais) return;
    const estado = estados.get(t.estadoId);
    
    const paisNome = pais.nome;
    const estadoNome = estado ? estado.nome : '';
    const nome = t.nome;

    let targetOverall = null;

    // APLICAR CORREÇÕES MANUAIS PRIMEIRO
    for (const rule of CORRECOES_MANUAIS) {
      if (isMatch(t, paisNome, estadoNome, rule)) {
        targetOverall = rule.target;
        break;
      }
    }

    if (targetOverall === null) {
      if (SUPER_ELITE.some(r => isMatch(t, paisNome, estadoNome, r))) {
        targetOverall = 95 + Math.floor(Math.random() * 5); // 95-99
      } else if (GRANDES_EUROPEUS.some(r => isMatch(t, paisNome, estadoNome, r))) {
        targetOverall = 80 + Math.floor(Math.random() * 11); // 80-90
      } else if (EXCECAO_SULAMERICANA.some(r => isMatch(t, paisNome, estadoNome, r))) {
        targetOverall = 90;
      } else if (GRANDES_SULAMERICANOS.some(r => isMatch(t, paisNome, estadoNome, r))) {
        targetOverall = 80 + Math.floor(Math.random() * 6); // 80-85
      } else if (ELITE_EMERGENTE.some(r => isMatch(t, paisNome, estadoNome, r))) {
        targetOverall = 70;
      } else if (nome === 'Auckland City' && paisNome === 'Nova Zelândia') {
        targetOverall = 60;
      }
    }

    if (targetOverall !== null) {
      t.overall = targetOverall;
    }
  });

  // APLICAR MONOPOLIOS NOVAMENTE
  for (const [paisId, timesDoPais] of Object.entries(timesPorPais)) {
    const pais = paises.get(paisId);
    if (!pais) continue;
    const regraMonopolio = MONOPOLIOS[pais.nome];

    if (regraMonopolio) {
      timesDoPais.forEach(t => {
        if (regraMonopolio.lideres.includes(t.nome)) {
          t.overall = regraMonopolio.top;
        } else {
          t.overall = Math.min(t.overall, regraMonopolio.top - 10);
        }
      });
    }
  }

  // ATUALIZAR JOGADORES 
  db.times.forEach(t => {
    t.jogadores.forEach(j => {
      const diff = (j.habilidade || 60) - (t.overall || 50);
      j.habilidade = Math.max(30, Math.min(99, t.overall + Math.max(-5, Math.min(5, diff))));
    });
  });

  salvarDB(filepath, db);
  console.log(`Corrigido e rebalanceado: ${filepath}`);
}

const target1 = path.join(__dirname, 'public', 'Default DB.json');
const target2 = path.join(__dirname, 'Databases', 'Default DB.json');

rebalanceDB(target1);
rebalanceDB(target2);
