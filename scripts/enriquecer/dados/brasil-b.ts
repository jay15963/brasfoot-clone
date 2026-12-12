/**
 * Elencos reais — Brasileirão Série B (base 2025).
 *
 * DUAS REGRAS que este arquivo respeita à risca:
 *
 *  1. Nenhum nome inventado. Onde eu não sei o elenco, o clube simplesmente não aparece aqui e
 *     segue com os nomes gerados por cultura — que é o comportamento correto, não uma falha.
 *     Ausentes de propósito: São Raimundo (AM), Mixto (MT), Aparecidense (GO), Treze (PB),
 *     Água Santa (SP), Bangu (RJ), São José (RS), Tombense (MG), Ferroviário (CE), Caxias (RS),
 *     Santo André (SP) e Brusque (SC).
 *
 *  2. Nenhum sufixo de desambiguação. Se um nome colidiria com outro jogador do banco, ou eu uso
 *     o nome COMPLETO real do jogador, ou eu deixo o jogador de fora. "Léo Ortiz Bragantino" não
 *     é um jogador — é um bug com cara de dado.
 */
import type { Elenco } from '../lib';

const L = 'Brasileirão Série B';
const P = 'Brasil';

export const BRASIL_B: Elenco[] = [
  {
    liga: L, pais: P, time: 'Coritiba', estado: 'Paraná',
    jogadores: [
      { nome: 'Pedro Morisco', pos: 'GOL', idade: 25, hab: 70 },
      { nome: 'Marcelo Rangel', pos: 'GOL', idade: 33, hab: 71 },
      { nome: 'Maurício Antônio', pos: 'ZAG', idade: 31, hab: 70 },
      { nome: 'Bruno Melo', pos: 'ZAG', idade: 33, hab: 70 },
      { nome: 'Thiago Dombroski', pos: 'ZAG', idade: 27, hab: 69 },
      { nome: 'Jamerson', pos: 'LAT', idade: 29, hab: 69 },
      { nome: 'Zeca', pos: 'LAT', idade: 31, hab: 70 },
      { nome: 'Josué', pos: 'MEI', idade: 30, hab: 71 },
      { nome: 'Sebastián Gómez', pos: 'MEI', idade: 29, hab: 71, nac: 'Colômbia' },
      { nome: 'Matheus Frizzo', pos: 'MEI', idade: 27, hab: 70 },
      { nome: 'Wallisson', pos: 'MEI', idade: 26, hab: 68 },
      { nome: 'Lucas Ronier', pos: 'MEI', idade: 23, hab: 69 },
      { nome: 'Dellatorre', pos: 'ATA', idade: 33, hab: 70 },
      { nome: 'Everaldo Stum', pos: 'ATA', idade: 24, hab: 67 },
    ],
  },
  {
    liga: L, pais: P, time: 'Vitória', estado: 'Bahia',
    jogadores: [
      { nome: 'Lucas Arcanjo', pos: 'GOL', idade: 27, hab: 71 },
      { nome: 'Wagner Leonardo', pos: 'ZAG', idade: 26, hab: 71 },
      { nome: 'Camutanga', pos: 'ZAG', idade: 31, hab: 70 },
      { nome: 'Neris', pos: 'ZAG', idade: 31, hab: 69 },
      { nome: 'Raúl Cáceres', pos: 'LAT', idade: 33, hab: 69, nac: 'Paraguai' },
      { nome: 'Lucas Esteves', pos: 'LAT', idade: 25, hab: 69 },
      { nome: 'Willian Oliveira', pos: 'MEI', idade: 33, hab: 70 },
      { nome: 'Ricardo Ryller', pos: 'MEI', idade: 30, hab: 69 },
      { nome: 'Matheusinho', pos: 'MEI', idade: 29, hab: 70 },
      { nome: 'Osvaldo', pos: 'ATA', idade: 38, hab: 69 },
      { nome: 'Janderson', pos: 'ATA', idade: 26, hab: 69 },
    ],
  },
  {
    liga: L, pais: P, time: 'Mirassol', estado: 'São Paulo',
    jogadores: [
      { nome: 'Alex Muralha', pos: 'GOL', idade: 35, hab: 72 },
      { nome: 'Luiz Otávio', pos: 'ZAG', idade: 35, hab: 71 },
      { nome: 'Lucas Ramon', pos: 'LAT', idade: 28, hab: 71 },
      { nome: 'Reinaldo', pos: 'LAT', idade: 35, hab: 73 },
      { nome: 'Danielzinho', pos: 'MEI', idade: 30, hab: 73 },
      { nome: 'Neto Moura', pos: 'MEI', idade: 29, hab: 71 },
      { nome: 'Yago Felipe', pos: 'MEI', idade: 30, hab: 71 },
      { nome: 'Chico Kim', pos: 'MEI', idade: 26, hab: 69 },
      { nome: 'Negueba', pos: 'ATA', idade: 33, hab: 70 },
      { nome: 'Edson Carioca', pos: 'ATA', idade: 27, hab: 69 },
      { nome: 'Guilherme Marques', pos: 'ATA', idade: 25, hab: 68 },
    ],
  },
  {
    liga: L, pais: P, time: 'Bragantino', estado: 'São Paulo',
    jogadores: [
      { nome: 'Cleiton Schwengber', pos: 'GOL', idade: 27, hab: 76 },
      { nome: 'Eduardo Santos', pos: 'ZAG', idade: 29, hab: 73 },
      { nome: 'Juninho Capixaba', pos: 'LAT', idade: 28, hab: 73 },
      { nome: 'Nathan Mendes', pos: 'LAT', idade: 25, hab: 72 },
      { nome: 'Andrés Hurtado', pos: 'LAT', idade: 24, hab: 71, nac: 'Colômbia' },
      { nome: 'Jadsom Silva', pos: 'MEI', idade: 25, hab: 73 },
      { nome: 'Lucas Evangelista', pos: 'MEI', idade: 30, hab: 75 },
      { nome: 'Eric Ramires', pos: 'MEI', idade: 29, hab: 72 },
      { nome: 'Lincoln', pos: 'ATA', idade: 25, hab: 73 },
      { nome: 'Thiago Borbas', pos: 'ATA', idade: 23, hab: 74, nac: 'Uruguai' },
      { nome: 'Eduardo Sasha', pos: 'ATA', idade: 33, hab: 72 },
    ],
  },
  {
    liga: L, pais: P, time: 'Juventude', estado: 'Rio Grande do Sul',
    jogadores: [
      { nome: 'Thiago Couto', pos: 'GOL', idade: 26, hab: 68 },
      { nome: 'Rodrigo Sam', pos: 'ZAG', idade: 33, hab: 68 },
      { nome: 'Wilker Ángel', pos: 'ZAG', idade: 32, hab: 69, nac: 'Venezuela' },
      { nome: 'Zé Marcos', pos: 'ZAG', idade: 30, hab: 67 },
      { nome: 'Alan Ruschel', pos: 'LAT', idade: 36, hab: 68 },
      { nome: 'Marcelo Hermes', pos: 'LAT', idade: 30, hab: 68 },
      { nome: 'Jean Carlos', pos: 'MEI', idade: 32, hab: 69 },
      { nome: 'Mandaca', pos: 'MEI', idade: 29, hab: 68 },
      { nome: 'Nenê', pos: 'MEI', idade: 43, hab: 68 },
      { nome: 'Erick Farias', pos: 'ATA', idade: 27, hab: 68 },
      { nome: 'Ênio', pos: 'ATA', idade: 26, hab: 67 },
    ],
  },
  {
    liga: L, pais: P, time: 'CRB', estado: 'Alagoas',
    jogadores: [
      { nome: 'Matheus Albino', pos: 'GOL', idade: 30, hab: 66 },
      { nome: 'Fábio Alemão', pos: 'ZAG', idade: 30, hab: 64 },
      { nome: 'Saimon', pos: 'ZAG', idade: 30, hab: 63 },
      { nome: 'Matheus Ribeiro', pos: 'LAT', idade: 32, hab: 64 },
      { nome: 'Hereda', pos: 'LAT', idade: 30, hab: 63 },
      { nome: 'Falcão', pos: 'MEI', idade: 29, hab: 64 },
      { nome: 'Gegê', pos: 'MEI', idade: 28, hab: 64 },
      { nome: 'Higor Meritão', pos: 'MEI', idade: 27, hab: 63 },
      { nome: 'Dadá Belmonte', pos: 'ATA', idade: 30, hab: 65 },
      { nome: 'Anselmo Ramon', pos: 'ATA', idade: 36, hab: 64 },
    ],
  },
  {
    liga: L, pais: P, time: 'Portuguesa', estado: 'São Paulo',
    jogadores: [
      { nome: 'Rodrigo Viana', pos: 'GOL', idade: 29, hab: 62 },
      { nome: 'Diogo Batista', pos: 'ZAG', idade: 27, hab: 60 },
      { nome: 'Fábio Sanches', pos: 'ZAG', idade: 30, hab: 61 },
      { nome: 'Rafael Vaz', pos: 'ZAG', idade: 35, hab: 61 },
      { nome: 'Diego Guerra', pos: 'LAT', idade: 26, hab: 60 },
      { nome: 'Zé Mateus', pos: 'MEI', idade: 27, hab: 61 },
      { nome: 'Douglas Baggio', pos: 'ATA', idade: 31, hab: 62 },
    ],
  },
  {
    liga: L, pais: P, time: 'América', estado: 'Rio Grande do Norte',
    jogadores: [
      { nome: 'Alan Cardoso', pos: 'ZAG', idade: 28, hab: 65 },
      { nome: 'Rayan Ribeiro', pos: 'ZAG', idade: 26, hab: 64 },
      { nome: 'Diego Ferreira', pos: 'LAT', idade: 30, hab: 64 },
      { nome: 'Renan Gorne', pos: 'ATA', idade: 27, hab: 65 },
      { nome: 'Berguinho', pos: 'ATA', idade: 26, hab: 64 },
    ],
  },
];
