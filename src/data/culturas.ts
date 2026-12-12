import type { Caracteristica, Continente, Pais } from '../types/domain';

/**
 * CULTURAS E FAMÍLIAS CULTURAIS — a fundação do sistema de nacionalidade.
 *
 * Três níveis: País → Cultura → Família cultural.
 *  • A CULTURA gera o NOME do jogador (bancos de primeiros nomes e sobrenomes) e é escolhida
 *    num dropdown com busca ao criar o país — um país fictício pode adotar qualquer cultura real.
 *  • A FAMÍLIA agrupa culturas aparentadas: é o que faz o brasileiro e o argentino se entenderem
 *    em campo (mesma família Latina) sem serem a mesma cultura (nomes distintos).
 *
 * A afinidade entre dois jogadores tem 4 degraus:
 *   mesmo país > mesma cultura > mesma família > nada
 * e alimenta a coesão/colônia do XI (engine/quimica.ts, Fase 3 do plano).
 */

export type FamiliaCultural = {
  id: string;
  nome: string;
};

export type Cultura = {
  id: string;
  nome: string;
  familiaId: string;
  /** Banco de primeiros nomes (masculinos, estilo jogador de futebol). */
  primeiros: string[];
  /** Banco de sobrenomes/nomes de família. */
  sobrenomes: string[];
};

// ───────────────────────── Famílias ─────────────────────────

export const FAMILIAS_CULTURAIS: FamiliaCultural[] = [
  { id: 'latina', nome: 'Latina' },
  { id: 'anglo-saxa', nome: 'Anglo-Saxã' },
  { id: 'germanica', nome: 'Germânica' },
  { id: 'eslava', nome: 'Eslava' },
  { id: 'helenica', nome: 'Helênica' },
  { id: 'oriente-medio', nome: 'Oriente Médio' },
  { id: 'africa-ocidental', nome: 'África Ocidental' },
  { id: 'africa-oriental-austral', nome: 'África Oriental e Austral' },
  { id: 'asia-oriental', nome: 'Ásia Oriental' },
  { id: 'sudeste-asiatico', nome: 'Sudeste Asiático' },
  { id: 'sul-asiatica', nome: 'Sul-Asiática' },
  { id: 'oceanica', nome: 'Oceânica' },
];

// ───────────────────────── Culturas ─────────────────────────

export const CULTURAS: Cultura[] = [
  // ── Família LATINA ──
  {
    id: 'brasileira', nome: 'Brasileira', familiaId: 'latina',
    primeiros: [
      'Bruno', 'Carlos', 'Diego', 'Eduardo', 'Fábio', 'Gustavo', 'Henrique', 'Igor', 'João', 'Lucas',
      'Marcelo', 'Nelson', 'Otávio', 'Paulo', 'Rafael', 'Sérgio', 'Thiago', 'Vinícius', 'Wesley', 'Yuri',
      'Gabriel', 'Mateus', 'Daniel', 'Felipe', 'Rodrigo', 'Ricardo', 'Leandro', 'Marcos', 'Alex', 'Roberto',
      'Caio', 'Douglas', 'Everton', 'Gilberto', 'Jean', 'Kaio', 'Luan', 'Murilo', 'Renan', 'Vitor',
    ],
    sobrenomes: [
      'Silva', 'Souza', 'Santos', 'Oliveira', 'Pereira', 'Costa', 'Almeida', 'Rodrigues', 'Lima', 'Gomes',
      'Ribeiro', 'Carvalho', 'Ferreira', 'Martins', 'Araújo', 'Barbosa', 'Cardoso', 'Mendes', 'Nunes', 'Moreira',
      'Teixeira', 'Pinto', 'Melo', 'Neves', 'Rocha', 'Alves', 'Machado', 'Dias', 'Castro', 'Correia',
      'Freitas', 'Barros', 'Campos', 'Monteiro', 'Vieira', 'Ramos', 'Farias', 'Batista', 'Duarte', 'Moura',
    ],
  },
  {
    id: 'hispanica', nome: 'Hispânica', familiaId: 'latina',
    primeiros: [
      'Alejandro', 'Andrés', 'Ángel', 'Carlos', 'Cristian', 'Diego', 'Emiliano', 'Enzo', 'Esteban', 'Facundo',
      'Federico', 'Fernando', 'Franco', 'Gonzalo', 'Ignacio', 'Iván', 'Javier', 'Joaquín', 'Jorge', 'Juan',
      'Lautaro', 'Leandro', 'Lucas', 'Luis', 'Manuel', 'Matías', 'Mauricio', 'Nicolás', 'Pablo', 'Ramiro',
      'Raúl', 'Rodrigo', 'Santiago', 'Sebastián', 'Sergio', 'Thiago', 'Tomás', 'Valentín', 'Óscar', 'Máximo',
    ],
    sobrenomes: [
      'González', 'Rodríguez', 'Fernández', 'López', 'Martínez', 'Pérez', 'García', 'Sánchez', 'Romero', 'Díaz',
      'Álvarez', 'Torres', 'Ruiz', 'Ramírez', 'Flores', 'Acosta', 'Benítez', 'Medina', 'Herrera', 'Aguirre',
      'Giménez', 'Molina', 'Ortiz', 'Silva', 'Núñez', 'Cabrera', 'Rojas', 'Vargas', 'Castro', 'Morales',
      'Ríos', 'Suárez', 'Vega', 'Campos', 'Bravo', 'Paredes', 'Quintero', 'Salazar', 'Ibáñez', 'Palacios',
    ],
  },
  {
    id: 'mexicana', nome: 'Mexicana', familiaId: 'latina',
    primeiros: [
      'Alexis', 'Armando', 'Carlos', 'César', 'Cuauhtémoc', 'Edson', 'Erick', 'Fernando', 'Guillermo', 'Gerardo',
      'Héctor', 'Hirving', 'Hugo', 'Irving', 'Jesús', 'Jonathan', 'Jorge', 'José', 'Julián', 'Luis',
      'Marco', 'Miguel', 'Orbelín', 'Osvaldo', 'Rafael', 'Raúl', 'Roberto', 'Rodolfo', 'Santiago', 'Uriel',
    ],
    sobrenomes: [
      'Hernández', 'García', 'Martínez', 'López', 'González', 'Rodríguez', 'Pérez', 'Sánchez', 'Ramírez', 'Cruz',
      'Flores', 'Gómez', 'Vázquez', 'Jiménez', 'Reyes', 'Torres', 'Gutiérrez', 'Ochoa', 'Guardado', 'Lozano',
      'Pineda', 'Antuna', 'Gallardo', 'Montes', 'Araujo', 'Alvarado', 'Sepúlveda', 'Zendejas', 'Quiñones', 'Cortés',
    ],
  },
  {
    id: 'portuguesa', nome: 'Portuguesa', familiaId: 'latina',
    primeiros: [
      'Afonso', 'André', 'António', 'Bernardo', 'Bruno', 'Cristiano', 'Diogo', 'Duarte', 'Fábio', 'Francisco',
      'Gonçalo', 'Guilherme', 'Hélder', 'Hugo', 'João', 'Joaquim', 'José', 'Manuel', 'Martim', 'Miguel',
      'Nuno', 'Paulo', 'Pedro', 'Rafael', 'Ricardo', 'Rúben', 'Rui', 'Tiago', 'Tomás', 'Vasco',
    ],
    sobrenomes: [
      'Silva', 'Santos', 'Ferreira', 'Pereira', 'Oliveira', 'Costa', 'Rodrigues', 'Martins', 'Jesus', 'Sousa',
      'Fernandes', 'Gonçalves', 'Gomes', 'Lopes', 'Marques', 'Alves', 'Almeida', 'Ribeiro', 'Pinto', 'Carvalho',
      'Teixeira', 'Moreira', 'Correia', 'Mendes', 'Nunes', 'Soares', 'Vieira', 'Monteiro', 'Cardoso', 'Neves',
    ],
  },
  {
    id: 'italiana', nome: 'Italiana', familiaId: 'latina',
    primeiros: [
      'Alessandro', 'Alessio', 'Andrea', 'Antonio', 'Davide', 'Domenico', 'Edoardo', 'Emanuele', 'Enrico', 'Fabio',
      'Federico', 'Filippo', 'Francesco', 'Gabriele', 'Giacomo', 'Gianluca', 'Gianluigi', 'Giorgio', 'Giovanni', 'Giuseppe',
      'Leonardo', 'Lorenzo', 'Luca', 'Marco', 'Matteo', 'Mattia', 'Michele', 'Nicolò', 'Paolo', 'Pietro',
      'Riccardo', 'Roberto', 'Salvatore', 'Simone', 'Stefano', 'Tommaso', 'Umberto', 'Valerio', 'Vincenzo', 'Vittorio',
    ],
    sobrenomes: [
      'Rossi', 'Russo', 'Ferrari', 'Esposito', 'Bianchi', 'Romano', 'Colombo', 'Ricci', 'Marino', 'Greco',
      'Bruno', 'Gallo', 'Conti', 'De Luca', 'Mancini', 'Costa', 'Giordano', 'Rizzo', 'Lombardi', 'Moretti',
      'Barbieri', 'Fontana', 'Santoro', 'Mariani', 'Rinaldi', 'Caruso', 'Ferrara', 'Gatti', 'Pellegrini', 'Palumbo',
      'Vitale', 'Longo', 'Martinelli', 'Serra', 'Coppola', 'De Santis', 'Marchetti', 'Parisi', 'Villa', 'Bernardi',
    ],
  },
  {
    id: 'francesa', nome: 'Francesa', familiaId: 'latina',
    primeiros: [
      'Adrien', 'Alexandre', 'Antoine', 'Aurélien', 'Baptiste', 'Benjamin', 'Clément', 'Corentin', 'Dimitri', 'Enzo',
      'Florian', 'Gaël', 'Guillaume', 'Hugo', 'Jean', 'Jérémy', 'Julien', 'Kylian', 'Lucas', 'Ludovic',
      'Matéo', 'Maxime', 'Nicolas', 'Olivier', 'Paul', 'Pierre', 'Quentin', 'Romain', 'Théo', 'Thomas',
      'Timothée', 'Valentin', 'Vincent', 'Yann', 'Yoann', 'Anthony', 'Bastien', 'Damien', 'Fabien', 'Loïc',
    ],
    sobrenomes: [
      'Martin', 'Bernard', 'Dubois', 'Thomas', 'Robert', 'Richard', 'Petit', 'Durand', 'Leroy', 'Moreau',
      'Simon', 'Laurent', 'Lefebvre', 'Michel', 'Garcia', 'David', 'Bertrand', 'Roux', 'Vincent', 'Fournier',
      'Morel', 'Girard', 'André', 'Lefèvre', 'Mercier', 'Blanc', 'Guérin', 'Boyer', 'Garnier', 'Chevalier',
      'François', 'Legrand', 'Gauthier', 'Perrin', 'Robin', 'Clément', 'Morin', 'Nicolas', 'Henry', 'Roussel',
    ],
  },
  {
    id: 'romena', nome: 'Romena', familiaId: 'latina',
    primeiros: [
      'Adrian', 'Alexandru', 'Andrei', 'Bogdan', 'Cătălin', 'Ciprian', 'Claudiu', 'Constantin', 'Cristian', 'Dan',
      'Daniel', 'Darius', 'Denis', 'Dragoș', 'Florin', 'Gabriel', 'George', 'Ianis', 'Ion', 'Ionuț',
      'Lucian', 'Marius', 'Mihai', 'Nicolae', 'Octavian', 'Ovidiu', 'Radu', 'Răzvan', 'Sorin', 'Valentin',
    ],
    sobrenomes: [
      'Popescu', 'Ionescu', 'Popa', 'Stan', 'Dumitru', 'Stoica', 'Gheorghe', 'Rusu', 'Munteanu', 'Matei',
      'Constantin', 'Șerban', 'Marin', 'Tudor', 'Dobre', 'Bărbulescu', 'Nistor', 'Florea', 'Petrescu', 'Manole',
      'Vasile', 'Ciobanu', 'Radu', 'Moldovan', 'Ilie', 'Preda', 'Ene', 'Coman', 'Drăgușin', 'Hagi',
    ],
  },

  // ── Família ANGLO-SAXÃ ──
  {
    id: 'inglesa', nome: 'Inglesa', familiaId: 'anglo-saxa',
    primeiros: [
      'Aaron', 'Adam', 'Alfie', 'Archie', 'Ben', 'Callum', 'Charlie', 'Connor', 'Daniel', 'Declan',
      'Dominic', 'Elliot', 'Ethan', 'Freddie', 'George', 'Harry', 'Harvey', 'Jack', 'Jacob', 'James',
      'Jordan', 'Joe', 'Kieran', 'Lewis', 'Liam', 'Luke', 'Mason', 'Michael', 'Nathan', 'Oliver',
      'Owen', 'Reece', 'Ryan', 'Sam', 'Thomas', 'Tyler', 'William', 'Kyle', 'Louie', 'Marcus',
    ],
    sobrenomes: [
      'Smith', 'Jones', 'Taylor', 'Brown', 'Williams', 'Wilson', 'Johnson', 'Davies', 'Robinson', 'Wright',
      'Thompson', 'Evans', 'Walker', 'White', 'Roberts', 'Green', 'Hall', 'Wood', 'Jackson', 'Clarke',
      'Harris', 'Lewis', 'Baker', 'Turner', 'Carter', 'Mitchell', 'Phillips', 'Shaw', 'Bennett', 'Gray',
      'King', 'Palmer', 'Watson', 'Barnes', 'Fletcher', 'Grant', 'Hardy', 'Mills', 'Stone', 'Webb',
    ],
  },
  {
    id: 'celta', nome: 'Celta (Irlandesa/Escocesa)', familiaId: 'anglo-saxa',
    primeiros: [
      'Aidan', 'Angus', 'Brendan', 'Callum', 'Ciarán', 'Cillian', 'Conor', 'Cormac', 'Craig', 'Darragh',
      'Declan', 'Eoin', 'Ewan', 'Fergus', 'Finn', 'Fraser', 'Gavin', 'Hamish', 'Kenny', 'Kevin',
      'Lachlan', 'Liam', 'Niall', 'Oisín', 'Paddy', 'Rory', 'Ross', 'Seán', 'Shane', 'Stuart',
    ],
    sobrenomes: [
      "O'Brien", "O'Connor", "O'Neill", "O'Sullivan", 'Murphy', 'Kelly', 'Walsh', 'Ryan', 'Byrne', 'Doyle',
      'McCarthy', 'Gallagher', 'Doherty', 'Kennedy', 'Lynch', 'Murray', 'Quinn', 'Brennan', 'MacDonald', 'Campbell',
      'Stewart', 'Robertson', 'MacLeod', 'Ferguson', 'Fraser', 'Duncan', 'Cameron', 'Boyle', 'Flanagan', 'Keane',
    ],
  },
  {
    id: 'americana', nome: 'Americana', familiaId: 'anglo-saxa',
    primeiros: [
      'Austin', 'Blake', 'Brandon', 'Bryce', 'Caleb', 'Chase', 'Christian', 'Cody', 'Cole', 'Dylan',
      'Ethan', 'Gio', 'Hunter', 'Jalen', 'Jaxon', 'Jesse', 'Jordan', 'Josh', 'Kellyn', 'Landon',
      'Logan', 'Malik', 'Mason', 'Matt', 'Miles', 'Noah', 'Trevor', 'Tyler', 'Walker', 'Zack',
    ],
    sobrenomes: [
      'Adams', 'Anderson', 'Brooks', 'Carter', 'Coleman', 'Cooper', 'Diaz', 'Ferreira', 'Fisher', 'Foster',
      'Garcia', 'Gonzalez', 'Grant', 'Hayes', 'Henderson', 'Hunter', 'Jenkins', 'Long', 'McKennie', 'Morgan',
      'Morris', 'Parker', 'Perry', 'Powell', 'Reyna', 'Richards', 'Sargent', 'Scott', 'Tillman', 'Washington',
    ],
  },

  // ── Família GERMÂNICA ──
  {
    id: 'alema', nome: 'Alemã', familiaId: 'germanica',
    primeiros: [
      'Alexander', 'Andreas', 'Benedikt', 'Christian', 'Daniel', 'David', 'Dennis', 'Dominik', 'Fabian', 'Felix',
      'Florian', 'Jan', 'Jonas', 'Julian', 'Kai', 'Kevin', 'Leon', 'Lukas', 'Manuel', 'Marcel',
      'Marco', 'Mario', 'Matthias', 'Maximilian', 'Michael', 'Niklas', 'Nico', 'Pascal', 'Philipp', 'Robin',
      'Sebastian', 'Simon', 'Stefan', 'Sven', 'Thomas', 'Timo', 'Tobias', 'Tim', 'Moritz', 'Finn',
    ],
    sobrenomes: [
      'Müller', 'Schmidt', 'Schneider', 'Fischer', 'Weber', 'Meyer', 'Wagner', 'Becker', 'Schulz', 'Hoffmann',
      'Koch', 'Bauer', 'Richter', 'Klein', 'Wolf', 'Schröder', 'Neumann', 'Schwarz', 'Zimmermann', 'Braun',
      'Krüger', 'Hofmann', 'Hartmann', 'Lange', 'Schmitt', 'Werner', 'Krause', 'Lehmann', 'Köhler', 'Maier',
      'Vogel', 'Jung', 'Keller', 'Berger', 'Frank', 'Roth', 'Beck', 'Lorenz', 'Brandt', 'Kraus',
    ],
  },
  {
    id: 'neerlandesa', nome: 'Neerlandesa', familiaId: 'germanica',
    primeiros: [
      'Bart', 'Bas', 'Daan', 'Davy', 'Dirk', 'Frenkie', 'Gijs', 'Jasper', 'Jeroen', 'Joep',
      'Joost', 'Jordy', 'Jurriën', 'Kees', 'Koen', 'Lars', 'Luuk', 'Maarten', 'Marten', 'Memphis',
      'Mika', 'Niels', 'Pieter', 'Rick', 'Rik', 'Ruud', 'Sem', 'Stefan', 'Sven', 'Teun',
      'Thijs', 'Tijjani', 'Tim', 'Virgil', 'Wout', 'Xavi', 'Youri', 'Jesse', 'Denzel', 'Donny',
    ],
    sobrenomes: [
      'De Jong', 'Jansen', 'De Vries', 'Van den Berg', 'Van Dijk', 'Bakker', 'Visser', 'Smit', 'Meijer', 'De Boer',
      'Mulder', 'De Groot', 'Bos', 'Vos', 'Peters', 'Hendriks', 'Van Leeuwen', 'Dekker', 'Brouwer', 'Dijkstra',
      'Smits', 'De Graaf', 'Van der Meer', 'Kuipers', 'Veldman', 'Timber', 'Gakpo', 'Blind', 'Wijnaldum', 'Klaassen',
    ],
  },
  {
    id: 'nordica', nome: 'Nórdica', familiaId: 'germanica',
    primeiros: [
      'Anders', 'Andreas', 'Axel', 'Bjørn', 'Carl', 'Christoffer', 'Emil', 'Erik', 'Filip', 'Fredrik',
      'Gustav', 'Håkon', 'Henrik', 'Jesper', 'Joakim', 'Johan', 'Jonas', 'Kasper', 'Kristian', 'Lasse',
      'Magnus', 'Mads', 'Marcus', 'Martin', 'Mikkel', 'Nikolaj', 'Oliver', 'Oscar', 'Rasmus', 'Sander',
      'Sebastian', 'Simon', 'Sindre', 'Søren', 'Teemu', 'Viktor', 'Villiam', 'Aleksander', 'Eemil', 'Oskar',
    ],
    sobrenomes: [
      'Hansen', 'Johansen', 'Olsen', 'Larsen', 'Andersen', 'Pedersen', 'Nilsen', 'Kristiansen', 'Jensen', 'Karlsson',
      'Andersson', 'Johansson', 'Eriksson', 'Lindberg', 'Nielsen', 'Christensen', 'Rasmussen', 'Sørensen', 'Berg', 'Haaland',
      'Ødegaard', 'Virtanen', 'Korhonen', 'Nieminen', 'Mäkinen', 'Laine', 'Dahl', 'Lund', 'Holm', 'Strand',
      'Bakke', 'Solbakken', 'Nygaard', 'Isaksen', 'Højbjerg', 'Skov', 'Lindstrøm', 'Wind', 'Forsberg', 'Kulusevski',
    ],
  },

  // ── Família ESLAVA ──
  {
    id: 'russa', nome: 'Russa', familiaId: 'eslava',
    primeiros: [
      'Aleksandr', 'Aleksei', 'Anatoli', 'Andrei', 'Anton', 'Artem', 'Boris', 'Daniil', 'Denis', 'Dmitri',
      'Egor', 'Fyodor', 'Georgi', 'Igor', 'Ilya', 'Ivan', 'Kirill', 'Konstantin', 'Maksim', 'Mikhail',
      'Nikita', 'Nikolai', 'Oleg', 'Pavel', 'Pyotr', 'Roman', 'Sergei', 'Stanislav', 'Vadim', 'Vladimir',
      'Vladislav', 'Vyacheslav', 'Yaroslav', 'Yevgeni', 'Yuri', 'Timofei', 'Matvei', 'Ruslan', 'Danila', 'Gleb',
    ],
    sobrenomes: [
      'Ivanov', 'Smirnov', 'Kuznetsov', 'Popov', 'Vasiliev', 'Petrov', 'Sokolov', 'Mikhailov', 'Novikov', 'Fedorov',
      'Morozov', 'Volkov', 'Alekseev', 'Lebedev', 'Semenov', 'Egorov', 'Pavlov', 'Kozlov', 'Stepanov', 'Nikolaev',
      'Orlov', 'Andreev', 'Makarov', 'Nikitin', 'Zakharov', 'Zaitsev', 'Solovyov', 'Borisov', 'Yakovlev', 'Grigoriev',
      'Romanov', 'Vorobyov', 'Sergeev', 'Kuzmin', 'Frolov', 'Aleksandrov', 'Dmitriev', 'Korolyov', 'Gusev', 'Kiselyov',
    ],
  },
  {
    id: 'polonesa', nome: 'Polonesa', familiaId: 'eslava',
    primeiros: [
      'Adam', 'Adrian', 'Arkadiusz', 'Bartosz', 'Damian', 'Dawid', 'Dominik', 'Filip', 'Grzegorz', 'Hubert',
      'Jakub', 'Jan', 'Kacper', 'Kamil', 'Karol', 'Krystian', 'Krzysztof', 'Łukasz', 'Maciej', 'Marcin',
      'Marek', 'Mateusz', 'Michał', 'Mikołaj', 'Patryk', 'Paweł', 'Piotr', 'Przemysław', 'Rafał', 'Robert',
      'Sebastian', 'Szymon', 'Tomasz', 'Wojciech', 'Nikodem', 'Igor', 'Oskar', 'Tymoteusz', 'Aleksander', 'Norbert',
    ],
    sobrenomes: [
      'Nowak', 'Kowalski', 'Wiśniewski', 'Wójcik', 'Kowalczyk', 'Kamiński', 'Lewandowski', 'Zieliński', 'Szymański', 'Woźniak',
      'Dąbrowski', 'Kozłowski', 'Jankowski', 'Mazur', 'Kwiatkowski', 'Krawczyk', 'Piotrowski', 'Grabowski', 'Zając', 'Pawłowski',
      'Michalski', 'Król', 'Wieczorek', 'Jabłoński', 'Wróbel', 'Nowicki', 'Majewski', 'Olszewski', 'Stępień', 'Malinowski',
      'Jaworski', 'Adamczyk', 'Dudek', 'Nowakowski', 'Pawlak', 'Górski', 'Witkowski', 'Walczak', 'Sikora', 'Baran',
    ],
  },
  {
    id: 'tcheca', nome: 'Tcheca/Eslovaca', familiaId: 'eslava',
    primeiros: [
      'Adam', 'Aleš', 'Antonín', 'David', 'Dominik', 'Filip', 'Jakub', 'Jan', 'Jaroslav', 'Jiří',
      'Josef', 'Karel', 'Ladislav', 'Lukáš', 'Marek', 'Martin', 'Matěj', 'Michal', 'Milan', 'Miroslav',
      'Ondřej', 'Patrik', 'Pavel', 'Petr', 'Radek', 'Roman', 'Stanislav', 'Tomáš', 'Václav', 'Vladimír',
    ],
    sobrenomes: [
      'Novák', 'Svoboda', 'Novotný', 'Dvořák', 'Černý', 'Procházka', 'Kučera', 'Veselý', 'Horák', 'Němec',
      'Pokorný', 'Marek', 'Pospíšil', 'Hájek', 'Král', 'Jelínek', 'Růžička', 'Beneš', 'Fiala', 'Sedláček',
      'Doležal', 'Zeman', 'Kolář', 'Navrátil', 'Čech', 'Urban', 'Vávra', 'Blažek', 'Kadlec', 'Šimek',
    ],
  },
  {
    id: 'balcanica', nome: 'Balcânica', familiaId: 'eslava',
    primeiros: [
      'Aleksandar', 'Ante', 'Bojan', 'Branimir', 'Darko', 'Dejan', 'Dragan', 'Duje', 'Dušan', 'Filip',
      'Goran', 'Ivan', 'Ivica', 'Josip', 'Jovan', 'Lazar', 'Luka', 'Marin', 'Marko', 'Mateo',
      'Matija', 'Milan', 'Miloš', 'Mislav', 'Nemanja', 'Nikola', 'Petar', 'Stefan', 'Stipe', 'Strahinja',
      'Toni', 'Uroš', 'Vedran', 'Vladimir', 'Zoran', 'Zvonimir', 'Ognjen', 'Relja', 'Sava', 'Vuk',
    ],
    sobrenomes: [
      'Horvat', 'Kovačević', 'Babić', 'Marić', 'Jurić', 'Novak', 'Kovačić', 'Knežević', 'Vuković', 'Petrović',
      'Jovanović', 'Nikolić', 'Marković', 'Đorđević', 'Stojanović', 'Ilić', 'Stanković', 'Pavlović', 'Milošević', 'Perišić',
      'Modrić', 'Brozović', 'Gvardiol', 'Milinković', 'Tadić', 'Mitrović', 'Vlahović', 'Radonjić', 'Šimić', 'Zubac',
    ],
  },

  // ── Família HELÊNICA ──
  {
    id: 'grega', nome: 'Grega', familiaId: 'helenica',
    primeiros: [
      'Alexandros', 'Anastasios', 'Andreas', 'Angelos', 'Apostolos', 'Charalampos', 'Christos', 'Dimitris', 'Efthymios', 'Emmanouil',
      'Georgios', 'Giannis', 'Ilias', 'Ioannis', 'Konstantinos', 'Kostas', 'Lazaros', 'Michalis', 'Nikos', 'Odysseas',
      'Panagiotis', 'Pantelis', 'Petros', 'Sotiris', 'Spyros', 'Stavros', 'Stefanos', 'Thanasis', 'Theodoros', 'Vangelis',
    ],
    sobrenomes: [
      'Papadopoulos', 'Papadakis', 'Ioannidis', 'Georgiou', 'Dimitriou', 'Nikolaou', 'Konstantinou', 'Antoniou', 'Vasileiou', 'Michailidis',
      'Karagounis', 'Samaras', 'Sokratis', 'Fortounis', 'Bakasetas', 'Mantalos', 'Tsimikas', 'Mavropanos', 'Giakoumakis', 'Pavlidis',
      'Athanasiadis', 'Koulierakis', 'Chatzidiakos', 'Siopis', 'Bouchalakis', 'Retsos', 'Limnios', 'Douvikas', 'Masouras', 'Kourbelis',
    ],
  },

  // ── Família ORIENTE MÉDIO ──
  {
    id: 'arabe', nome: 'Árabe', familiaId: 'oriente-medio',
    primeiros: [
      'Abdullah', 'Ahmed', 'Ali', 'Amir', 'Bader', 'Bassam', 'Fahad', 'Faisal', 'Firas', 'Hamad',
      'Hassan', 'Hussein', 'Ibrahim', 'Jassim', 'Khaled', 'Majed', 'Mohammed', 'Mubarak', 'Nasser', 'Nawaf',
      'Omar', 'Rashid', 'Saad', 'Salem', 'Salman', 'Sami', 'Saud', 'Sultan', 'Tariq', 'Turki',
      'Yasser', 'Youssef', 'Zaid', 'Abdulaziz', 'Abdulrahman', 'Fawaz', 'Ghanim', 'Hamdan', 'Mansour', 'Waleed',
    ],
    sobrenomes: [
      'Al-Ahmed', 'Al-Ali', 'Al-Amri', 'Al-Anazi', 'Al-Bishi', 'Al-Buraik', 'Al-Dawsari', 'Al-Faraj', 'Al-Ghamdi', 'Al-Ghanam',
      'Al-Harbi', 'Al-Hassan', 'Al-Juwayr', 'Al-Khaibari', 'Al-Malki', 'Al-Muwallad', 'Al-Najjar', 'Al-Obaid', 'Al-Otaibi', 'Al-Owais',
      'Al-Qahtani', 'Al-Rashidi', 'Al-Shahrani', 'Al-Shammari', 'Al-Shehri', 'Al-Sulaiman', 'Al-Tamimi', 'Al-Yami', 'Al-Zahrani', 'Bin Saleh',
    ],
  },
  {
    id: 'magrebina', nome: 'Magrebina', familiaId: 'oriente-medio',
    primeiros: [
      'Achraf', 'Adel', 'Amine', 'Anis', 'Ayoub', 'Aziz', 'Bilal', 'Djamel', 'Fouad', 'Hakim',
      'Hamza', 'Hicham', 'Ilyas', 'Ismaël', 'Karim', 'Mehdi', 'Mounir', 'Nabil', 'Nayef', 'Noussair',
      'Oussama', 'Rachid', 'Ramy', 'Riyad', 'Sofiane', 'Soufiane', 'Walid', 'Yassine', 'Youcef', 'Zakaria',
    ],
    sobrenomes: [
      'Benali', 'Benzema', 'Bouhaddouz', 'Boukhalfa', 'Bounou', 'Brahimi', 'Chakla', 'Dari', 'El-Ahmadi', 'El-Kaabi',
      'El-Khannouss', 'Ez-Zarzouri', 'Feghouli', 'Ghezzal', 'Hakimi', 'Harit', 'Mahrez', 'Mazraoui', 'Meslem', 'Ounahi',
      'Rahimi', 'Saïss', 'Slimani', 'Taârabt', 'Talbi', 'Ziyech', 'Zerrouki', 'Amrabat', 'Aguerd', 'Belaïli',
    ],
  },
  {
    id: 'turca', nome: 'Turca', familiaId: 'oriente-medio',
    primeiros: [
      'Ahmet', 'Arda', 'Barış', 'Berat', 'Berkay', 'Burak', 'Can', 'Cengiz', 'Cenk', 'Doğan',
      'Emre', 'Enes', 'Ferdi', 'Furkan', 'Hakan', 'Halil', 'İlkay', 'İrfan', 'Kaan', 'Kenan',
      'Kerem', 'Mert', 'Merih', 'Muhammed', 'Okay', 'Orkun', 'Ozan', 'Salih', 'Serdar', 'Uğur',
      'Umut', 'Volkan', 'Yunus', 'Yusuf', 'Zeki', 'Abdülkerim', 'Altay', 'Batuhan', 'Efe', 'Oğuzhan',
    ],
    sobrenomes: [
      'Yılmaz', 'Kaya', 'Demir', 'Şahin', 'Çelik', 'Yıldız', 'Yıldırım', 'Öztürk', 'Aydın', 'Özdemir',
      'Arslan', 'Doğan', 'Kılıç', 'Aslan', 'Çetin', 'Kara', 'Koç', 'Kurt', 'Özkan', 'Şimşek',
      'Güler', 'Aktürkoğlu', 'Kökçü', 'Kabak', 'Söyüncü', 'Çalhanoğlu', 'Tosun', 'Ünder', 'Yazıcı', 'Bardakcı',
    ],
  },
  {
    id: 'persa', nome: 'Persa', familiaId: 'oriente-medio',
    primeiros: [
      'Alireza', 'Amir', 'Ashkan', 'Danial', 'Ehsan', 'Farhad', 'Hossein', 'Kaveh', 'Karim', 'Majid',
      'Mehdi', 'Milad', 'Mohammad', 'Morteza', 'Omid', 'Pouya', 'Ramin', 'Reza', 'Roozbeh', 'Saeid',
      'Saman', 'Sardar', 'Shahab', 'Vahid', 'Ali', 'Bahram', 'Dariush', 'Iman', 'Payam', 'Sina',
    ],
    sobrenomes: [
      'Ahmadi', 'Amiri', 'Ansarifard', 'Azmoun', 'Beiranvand', 'Ebrahimi', 'Esmaeili', 'Ghoddos', 'Gholizadeh', 'Hajsafi',
      'Hosseini', 'Jahanbakhsh', 'Karimi', 'Mohammadi', 'Moradi', 'Mousavi', 'Nourollahi', 'Rahmani', 'Rezaei', 'Sadeghi',
      'Taremi', 'Torabi', 'Kanaani', 'Khalilzadeh', 'Pouraliganji', 'Sarlak', 'Shojaei', 'Ezatolahi', 'Niazmand', 'Ghaedi',
    ],
  },
  {
    id: 'hebraica', nome: 'Hebraica', familiaId: 'oriente-medio',
    primeiros: [
      'Almog', 'Amit', 'Ariel', 'Aviv', 'Daniel', 'Dor', 'Eden', 'Eitan', 'Eran', 'Gal',
      'Guy', 'Idan', 'Itay', 'Liel', 'Lior', 'Manor', 'Matan', 'Nadav', 'Neta', 'Nir',
      'Ofir', 'Omer', 'Oren', 'Osher', 'Raz', 'Ron', 'Shon', 'Tai', 'Tomer', 'Yonatan',
    ],
    sobrenomes: [
      'Abada', 'Baribo', 'Ben David', 'Ben Haim', 'Biton', 'Cohen', 'Dabbur', 'Dahan', 'Davidzada', 'Elmkies',
      'Gershon', 'Gloukh', 'Golan', 'Hazan', 'Jehezkel', 'Kanichowsky', 'Levi', 'Malul', 'Mizrahi', 'Natcho',
      'Ohana', 'Peretz', 'Safuri', 'Shlomo', 'Solomon', 'Turgeman', 'Vered', 'Yehezkel', 'Zahavi', 'Zamir',
    ],
  },

  // ── Família ÁFRICA OCIDENTAL ──
  {
    id: 'ioruba', nome: 'Iorubá (Nigéria/Benin)', familiaId: 'africa-ocidental',
    primeiros: [
      'Adebayo', 'Ademola', 'Adekunle', 'Ayodele', 'Babatunde', 'Bamidele', 'Chidera', 'Chinedu', 'Chukwueze', 'Emeka',
      'Femi', 'Ifeanyi', 'Ikechukwu', 'Kelechi', 'Kenneth', 'Moses', 'Nnamdi', 'Obinna', 'Olamide', 'Olumide',
      'Oluwaseun', 'Osas', 'Samuel', 'Segun', 'Sunday', 'Taiwo', 'Tobi', 'Uche', 'Victor', 'Wilfred',
      'Yakubu', 'Zaidu', 'Alex', 'Bright', 'Cyriel', 'Frank', 'Joseph', 'Paul', 'Peter', 'Terem',
    ],
    sobrenomes: [
      'Adebayo', 'Adeleke', 'Adeyemi', 'Aina', 'Ajayi', 'Akande', 'Akinfenwa', 'Aribo', 'Awoniyi', 'Bassey',
      'Chukwu', 'Dennis', 'Ejuke', 'Ekong', 'Eze', 'Ibrahim', 'Iheanacho', 'Iwobi', 'Kalu', 'Lookman',
      'Ndidi', 'Nwakali', 'Obi', 'Ogbonna', 'Okafor', 'Okocha', 'Okoye', 'Olayinka', 'Onuachu', 'Onyeka',
      'Osimhen', 'Sanusi', 'Simon', 'Troost', 'Uzoho', 'Adarabioyo', 'Ajibade', 'Balogun', 'Ogunbayo', 'Oyelakin',
    ],
  },
  {
    id: 'akan', nome: 'Akan (Gana/Costa do Marfim)', familiaId: 'africa-ocidental',
    primeiros: [
      'Kwame', 'Kofi', 'Kwesi', 'Kwabena', 'Kwaku', 'Yaw', 'Kojo', 'Osei', 'Nana', 'Ebenezer',
      'Emmanuel', 'Daniel', 'Michael', 'Isaac', 'Joseph', 'Abdul', 'Ibrahima', 'Sébastien', 'Didier', 'Yaya',
      'Wilfried', 'Serge', 'Franck', 'Maxwel', 'Simon', 'Eric', 'Jean-Philippe', 'Nicolas', 'Odilon', 'Amad',
      'Mohammed', 'Salis', 'Tariq', 'Antoine', 'Ernest', 'Fatawu', 'Gideon', 'Jordan', 'Majeed', 'Thomas',
    ],
    sobrenomes: [
      'Mensah', 'Owusu', 'Boateng', 'Asante', 'Appiah', 'Osei', 'Agyemang', 'Amoah', 'Annan', 'Antwi',
      'Baffour', 'Bediako', 'Danso', 'Frimpong', 'Gyan', 'Gyasi', 'Kudus', 'Kyereh', 'Lamptey', 'Nketiah',
      'Ofori', 'Opoku', 'Partey', 'Quansah', 'Sarpong', 'Schindler', 'Semenyo', 'Sulemana', 'Tetteh', 'Yeboah',
      'Kessié', 'Zaha', 'Bailly', 'Aurier', 'Kouassi', 'Konan', 'Koffi', 'Djédjé', 'Gnamien', 'Tanoh',
    ],
  },
  {
    id: 'wolof', nome: 'Wolof/Mandê (Senegal/Mali)', familiaId: 'africa-ocidental',
    primeiros: [
      'Abdou', 'Abdoulaye', 'Alioune', 'Amadou', 'Bamba', 'Boubacar', 'Cheikh', 'Cheikhou', 'Demba', 'Djibril',
      'El Hadji', 'Famara', 'Fodé', 'Formose', 'Gana', 'Habib', 'Idrissa', 'Iliman', 'Ismaïla', 'Kalidou',
      'Krépin', 'Lamine', 'Mamadou', 'Moussa', 'Nampalys', 'Ousmane', 'Pape', 'Sadio', 'Salif', 'Seydou',
      'Sékou', 'Souleymane', 'Youssouf', 'Adama', 'Bafodé', 'Ibou', 'Makhtar', 'Modou', 'Omar', 'Serigne',
    ],
    sobrenomes: [
      'Diop', 'Ndiaye', 'Fall', 'Faye', 'Gueye', 'Diouf', 'Sarr', 'Sy', 'Cissé', 'Diallo',
      'Ba', 'Sow', 'Niang', 'Mbaye', 'Kane', 'Camara', 'Touré', 'Keita', 'Traoré', 'Konaté',
      'Coulibaly', 'Doucouré', 'Fofana', 'Sissoko', 'Dembélé', 'Diarra', 'Haïdara', 'Kouyaté', 'Mané', 'Mendy',
      'Sabaly', 'Sakho', 'Seck', 'Thiam', 'Wade', 'Badji', 'Balde', 'Dieng', 'Gassama', 'Ndour',
    ],
  },

  // ── Família ÁFRICA ORIENTAL E AUSTRAL ──
  {
    id: 'suaili', nome: 'Suaíli (África Oriental)', familiaId: 'africa-oriental-austral',
    primeiros: [
      'Abdi', 'Ali', 'Amani', 'Ayub', 'Baraka', 'Daudi', 'Emmanuel', 'Eric', 'Farouk', 'Hamisi',
      'Hassan', 'Ibrahim', 'Issa', 'Jamal', 'Joseph', 'Juma', 'Kelvin', 'Kevin', 'Michael', 'Musa',
      'Mbwana', 'Novatus', 'Omari', 'Paul', 'Rashid', 'Said', 'Salum', 'Simon', 'Victor', 'Yusuph',
    ],
    sobrenomes: [
      'Abdallah', 'Bakari', 'Hamad', 'Juma', 'Kambole', 'Kapombe', 'Kibu', 'Makame', 'Matola', 'Mbwana',
      'Mkude', 'Mohamed', 'Morrison', 'Msuva', 'Mudathir', 'Mwamnyeto', 'Ndemla', 'Niyonzima', 'Okwi', 'Olunga',
      'Omolo', 'Onyango', 'Otieno', 'Ouma', 'Salum', 'Samatta', 'Simbeye', 'Ulimwengu', 'Wanyama', 'Were',
    ],
  },
  {
    id: 'bantu-central', nome: 'Bantu Central (Congo/Camarões)', familiaId: 'africa-oriental-austral',
    primeiros: [
      'André', 'Arthur', 'Cédric', 'Chancel', 'Christian', 'Dieumerci', 'Distel', 'Eric', 'Fabrice', 'Gaël',
      'Grejohn', 'Jackson', 'Jean', 'Jonathan', 'Joël', 'Karl', 'Marcel', 'Meschak', 'Néstor', 'Paul-José',
      'Samuel', 'Silas', 'Simon', 'Théo', 'Vincent', 'Yoane', 'Bryan', 'Carlos', 'Frank', 'Martin',
    ],
    sobrenomes: [
      'Mbemba', 'Bakambu', 'Wissa', 'Mukiele', 'Katompa', 'Elia', 'Moutoussamy', 'Kayembe', 'Tuanzebe', 'Masuaku',
      'Kakuta', 'Bolasie', 'Mbokani', 'Luyindama', 'Mangala', 'Matondo', 'Banza', 'Muleka', 'Ngonda', 'Nkaka',
      'Aboubakar', 'Anguissa', 'Choupo-Moting', 'Ekambi', 'Fai', 'Hongla', 'Mbeumo', 'Ngamaleu', 'Onana', 'Toko',
    ],
  },
  {
    id: 'etiope', nome: 'Etíope/Chifre da África', familiaId: 'africa-oriental-austral',
    primeiros: [
      'Abel', 'Abubeker', 'Amanuel', 'Aschalew', 'Bereket', 'Biniam', 'Dawit', 'Ephrem', 'Fitsum', 'Gatoch',
      'Getaneh', 'Henok', 'Kenean', 'Mesfin', 'Mujib', 'Natnael', 'Ramadan', 'Saladin', 'Shimelis', 'Surafel',
      'Tafese', 'Tekalign', 'Temesgen', 'Tesfaye', 'Yared', 'Yohannes', 'Zerihun', 'Beniyam', 'Ermias', 'Kalkidan',
    ],
    sobrenomes: [
      'Abate', 'Abera', 'Alemu', 'Assefa', 'Bekele', 'Berhanu', 'Debebe', 'Demissie', 'Girma', 'Hailu',
      'Kassa', 'Kebede', 'Kedir', 'Lemma', 'Mekonnen', 'Mengistu', 'Mohammed', 'Negash', 'Tadesse', 'Tesfay',
      'Tessema', 'Tolossa', 'Wolde', 'Worku', 'Yohannes', 'Zeleke', 'Gebre', 'Desta', 'Fikru', 'Shiferaw',
    ],
  },
  {
    id: 'sul-africana', nome: 'Sul-Africana', familiaId: 'africa-oriental-austral',
    primeiros: [
      'Andile', 'Bongani', 'Bradley', 'Dean', 'Itumeleng', 'Kagiso', 'Kamohelo', 'Keagan', 'Lebo', 'Luther',
      'Lyle', 'Mihlali', 'Njabulo', 'Nkosinathi', 'Percy', 'Ronwen', 'Sibusiso', 'Siphamandla', 'Siyabonga', 'Sphephelo',
      'Teboho', 'Themba', 'Thulani', 'Veli', 'Zakhele', 'Ayanda', 'Fortune', 'Gift', 'Katlego', 'Lehlohonolo',
    ],
    sobrenomes: [
      'Dlamini', 'Nkosi', 'Ndlovu', 'Khumalo', 'Mokoena', 'Mahlangu', 'Zwane', 'Mthembu', 'Sithole', 'Tshabalala',
      'Radebe', 'Modise', 'Mokwena', 'Zungu', 'Mabena', 'Maboe', 'Makgopa', 'Mashiane', 'Mudau', 'Mvala',
      'Ngcobo', 'Ntseki', 'Pule', 'Sibisi', 'Tau', 'Williams', 'Xulu', 'Zothwane', 'Foster', 'Mngqithi',
    ],
  },

  // ── Família ÁSIA ORIENTAL ──
  {
    id: 'japonesa', nome: 'Japonesa', familiaId: 'asia-oriental',
    primeiros: [
      'Daichi', 'Daiki', 'Gaku', 'Genki', 'Haruki', 'Hayato', 'Hidemasa', 'Hiroki', 'Junya', 'Kaito',
      'Kaoru', 'Keito', 'Kenta', 'Koji', 'Kota', 'Kyogo', 'Makoto', 'Naoki', 'Reo', 'Ritsu',
      'Ryota', 'Shinji', 'Shogo', 'Shoya', 'Sota', 'Takefusa', 'Takehiro', 'Takumi', 'Wataru', 'Yuki',
      'Yuma', 'Yuta', 'Yuya', 'Zion', 'Ayase', 'Hikaru', 'Kein', 'Mao', 'Ren', 'Sho',
    ],
    sobrenomes: [
      'Sato', 'Suzuki', 'Takahashi', 'Tanaka', 'Watanabe', 'Ito', 'Yamamoto', 'Nakamura', 'Kobayashi', 'Kato',
      'Yoshida', 'Yamada', 'Sasaki', 'Yamaguchi', 'Matsumoto', 'Inoue', 'Kimura', 'Hayashi', 'Shimizu', 'Saito',
      'Kubo', 'Mitoma', 'Tomiyasu', 'Kamada', 'Minamino', 'Endo', 'Doan', 'Furuhashi', 'Ueda', 'Machino',
      'Morita', 'Taniguchi', 'Itakura', 'Sugawara', 'Nakayama', 'Hatate', 'Ogawa', 'Sano', 'Hosoya', 'Sekine',
    ],
  },
  {
    id: 'coreana', nome: 'Coreana', familiaId: 'asia-oriental',
    primeiros: [
      'Min-jae', 'Heung-min', 'Kang-in', 'Woo-yeong', 'Jae-sung', 'Hyun-woo', 'In-beom', 'Young-woo', 'Tae-hwan', 'Seung-ho',
      'Ji-sung', 'Chang-hoon', 'Dong-gyeong', 'Eui-jo', 'Gyu-sung', 'Hee-chan', 'Ho-jae', 'Jin-su', 'Jun-ho', 'Kyung-won',
      'Min-kyu', 'Sang-ho', 'Seon-min', 'Seung-woo', 'Si-woo', 'Tae-seok', 'Won-sang', 'Yong-woo', 'Joon-ho', 'Hyeon-gyu',
    ],
    sobrenomes: [
      'Kim', 'Lee', 'Park', 'Choi', 'Jung', 'Kang', 'Cho', 'Yoon', 'Jang', 'Lim',
      'Han', 'Oh', 'Seo', 'Shin', 'Kwon', 'Hwang', 'Ahn', 'Song', 'Hong', 'Yang',
      'Ko', 'Moon', 'Son', 'Bae', 'Baek', 'Heo', 'Nam', 'Noh', 'Ha', 'Jeon',
    ],
  },
  {
    id: 'chinesa', nome: 'Chinesa', familiaId: 'asia-oriental',
    primeiros: [
      'Wei', 'Lei', 'Jun', 'Chao', 'Bin', 'Peng', 'Hao', 'Yang', 'Bo', 'Long',
      'Tao', 'Fei', 'Gang', 'Hui', 'Jian', 'Kai', 'Liang', 'Ming', 'Qiang', 'Rui',
      'Shuai', 'Tianyi', 'Wenjie', 'Xiang', 'Xin', 'Yifan', 'Yu', 'Yuning', 'Zhen', 'Zhi',
    ],
    sobrenomes: [
      'Wang', 'Li', 'Zhang', 'Liu', 'Chen', 'Yang', 'Huang', 'Zhao', 'Wu', 'Zhou',
      'Xu', 'Sun', 'Ma', 'Zhu', 'Hu', 'Guo', 'He', 'Lin', 'Gao', 'Luo',
      'Zheng', 'Liang', 'Xie', 'Tang', 'Xu', 'Han', 'Feng', 'Deng', 'Cao', 'Peng',
    ],
  },
  {
    id: 'vietnamita', nome: 'Vietnamita', familiaId: 'asia-oriental',
    primeiros: [
      'Anh', 'Bao', 'Cong', 'Duc', 'Dung', 'Hai', 'Hieu', 'Hoang', 'Hung', 'Huy',
      'Khanh', 'Long', 'Minh', 'Nam', 'Phong', 'Quan', 'Quang', 'Son', 'Thanh', 'Tien',
      'Toan', 'Trung', 'Tuan', 'Van', 'Viet', 'Vinh', 'Xuan', 'Duy', 'Khoa', 'Phuc',
    ],
    sobrenomes: [
      'Nguyen', 'Tran', 'Le', 'Pham', 'Hoang', 'Phan', 'Vu', 'Vo', 'Dang', 'Bui',
      'Do', 'Ho', 'Ngo', 'Duong', 'Ly', 'Dinh', 'Trinh', 'Dao', 'Doan', 'Luong',
      'Mai', 'Ta', 'Thai', 'Chau', 'Cao', 'Ha', 'Lam', 'Luu', 'Quach', 'Ton',
    ],
  },

  // ── Família SUDESTE ASIÁTICO ──
  {
    id: 'indonesia-malaia', nome: 'Indonésia/Malaia', familiaId: 'sudeste-asiatico',
    primeiros: [
      'Adam', 'Agus', 'Andik', 'Arif', 'Asnawi', 'Bagas', 'Bambang', 'Bayu', 'Budi', 'Dedik',
      'Dimas', 'Egy', 'Evan', 'Fachruddin', 'Febri', 'Hansamu', 'Irfan', 'Marselino', 'Pratama', 'Rachmat',
      'Ricky', 'Rizky', 'Saddil', 'Septian', 'Stefano', 'Syahrul', 'Witan', 'Yakob', 'Zulfiandi', 'Faisal',
    ],
    sobrenomes: [
      'Alwi', 'Amiruddin', 'Arhan', 'Bachdim', 'Baggott', 'Dimyati', 'Ferdinan', 'Hardiansyah', 'Idzes', 'Jenner',
      'Kambuaya', 'Mangkualam', 'Maulana', 'Pattynama', 'Ramadhan', 'Ridho', 'Sananta', 'Sayuri', 'Struick', 'Sulaeman',
      'Verdonk', 'Walanda', 'Wahyudi', 'Yudha', 'Zainuddin', 'Rahmat', 'Saputra', 'Santoso', 'Utomo', 'Wibowo',
    ],
  },
  {
    id: 'tailandesa', nome: 'Tailandesa', familiaId: 'sudeste-asiatico',
    primeiros: [
      'Chanathip', 'Theerathon', 'Sarach', 'Supachok', 'Supachai', 'Teerasil', 'Bordin', 'Ekanit', 'Jaroensak', 'Kritsada',
      'Manuel', 'Nicholas', 'Pansa', 'Peeradon', 'Phitiwat', 'Poramet', 'Sasalak', 'Sittichok', 'Suphanan', 'Suphanat',
      'Thanawat', 'Theerathon', 'Weerathep', 'Worachit', 'Anan', 'Apisit', 'Chalermsak', 'Kakana', 'Narubadin', 'Saringkan',
    ],
    sobrenomes: [
      'Songkrasin', 'Bunmathan', 'Yooyen', 'Sarachat', 'Chaided', 'Dangda', 'Phala', 'Panya', 'Wongwan', 'Kaman',
      'Bihr', 'Mickelson', 'Hemviboon', 'Chamratsamee', 'Jaroenpong', 'Deeromram', 'Sangsanoi', 'Promsupa', 'Mueanta', 'Bureerat',
      'Chudech', 'Sukjitthammakul', 'Tomas', 'Prasertwit', 'Boonkerd', 'Sitthisak', 'Nuanmanee', 'Kraisorn', 'Charoenrattanapirom', 'Yotharuck',
    ],
  },

  // ── Família SUL-ASIÁTICA ──
  {
    id: 'indiana', nome: 'Indiana', familiaId: 'sul-asiatica',
    primeiros: [
      'Aakash', 'Amarjit', 'Anirudh', 'Anwar', 'Apuia', 'Ashique', 'Brandon', 'Chinglensana', 'Deepak', 'Dheeraj',
      'Gurpreet', 'Ishan', 'Jeakson', 'Lallianzuala', 'Liston', 'Manvir', 'Mohammed', 'Naorem', 'Nikhil', 'Pritam',
      'Rahim', 'Rahul', 'Roshan', 'Sahal', 'Sandesh', 'Sunil', 'Suresh', 'Udanta', 'Vikram', 'Anas',
    ],
    sobrenomes: [
      'Chhetri', 'Singh', 'Sharma', 'Kumar', 'Jhingan', 'Sandhu', 'Bheke', 'Kotal', 'Bose', 'Ali',
      'Abdul Samad', 'Chhangte', 'Colaco', 'Fernandes', 'Kaith', 'Lalengmawia', 'Mishra', 'Naik', 'Passi', 'Poojary',
      'Prabhu', 'Rai', 'Ralte', 'Rathi', 'Sana', 'Sekar', 'Thapa', 'Vaz', 'Wangjam', 'Yadav',
    ],
  },

  // ── Família OCEÂNICA ──
  {
    id: 'polinesia', nome: 'Polinésia', familiaId: 'oceanica',
    primeiros: [
      'Alvin', 'Ariiura', 'Benaia', 'Eddy', 'Heimano', 'Heirauarii', 'Jonathan', 'Kaveinga', 'Lorenzo', 'Manarii',
      'Matatia', 'Moana', 'Nicodème', 'Rainui', 'Raimana', 'Roonui', 'Sylvain', 'Tamatoa', 'Tauhiti', 'Teaonui',
      'Tehau', 'Teiki', 'Temanava', 'Terai', 'Toanui', 'Tumatai', 'Vaea', 'Viri', 'Yohann', 'Manutea',
    ],
    sobrenomes: [
      'Tehau', 'Vahirua', 'Temataua', 'Aitamai', 'Barbe', 'Bennett', 'Chong Hue', 'Faarodo', 'Hauata', 'Hmae',
      'Kaltack', 'Kalo', 'Kapum', 'Lolohea', 'Mango', 'Nauove', 'Paama', 'Pouira', 'Punua', 'Ravarua',
      'Sami', 'Taruia', 'Tauatevai', 'Teheiura', 'Teina', 'Tepa', 'Tuteina', 'Vaki', 'Wajoka', 'Xowie',
    ],
  },
  {
    id: 'melanesia', nome: 'Melanésia', familiaId: 'oceanica',
    primeiros: [
      'Alick', 'Baptiste', 'Barthélémy', 'Brian', 'Cesar', 'Dick', 'Emile', 'Fenedy', 'Georges', 'Gibson',
      'Jacques', 'Jean-Baptiste', 'John', 'Joses', 'Junior', 'Kensi', 'Marcel', 'Michel', 'Nicol', 'Obed',
      'Patrick', 'Raphael', 'Roy', 'Ruben', 'Silas', 'Timothy', 'Tony', 'Ullrich', 'Wilfried', 'Willie',
    ],
    sobrenomes: [
      'Anwar', 'Bakale', 'Chilia', 'Dabwido', 'Fakari', 'Gope-Fenepej', 'Hmaen', 'Iwai', 'Kaltak', 'Kayara',
      'Lauru', 'Lolowai', 'Maleb', 'Menaouer', 'Naprapol', 'Nemani', 'Ounei', 'Poissonnier', 'Qenegei', 'Saken',
      'Tabe', 'Taiava', 'Tarere', 'Toto', 'Waita', 'Wajux', 'Watombey', 'Xolawawa', 'Yeiwene', 'Zeoula',
    ],
  },
];

// ───────────────────────── Índices e helpers ─────────────────────────

export const CULTURA_PADRAO = 'brasileira';

const culturaPorId = new Map<string, Cultura>(CULTURAS.map((c) => [c.id, c]));
const familiaPorId = new Map<string, FamiliaCultural>(FAMILIAS_CULTURAIS.map((f) => [f.id, f]));

/** Cultura por id, com fallback seguro para a padrão (nunca retorna undefined). */
export function culturaDe(culturaId: string | undefined | null): Cultura {
  return (culturaId && culturaPorId.get(culturaId)) || culturaPorId.get(CULTURA_PADRAO)!;
}

export function familiaDe(familiaId: string | undefined | null): FamiliaCultural | null {
  return (familiaId && familiaPorId.get(familiaId)) || null;
}

/** Cultura efetiva de um país (fallback: padrão). */
export function culturaDoPais(pais: Pick<Pais, 'culturaId'> | undefined | null): Cultura {
  return culturaDe(pais?.culturaId);
}

// ───────────────────────── Afinidade (4 degraus) ─────────────────────────

/**
 * AFINIDADE entre duas nacionalidades — o degrau alimenta a coesão/colônia do XI:
 *   3 = mesmo país · 2 = mesma cultura · 1 = mesma família cultural · 0 = nada em comum.
 * Ex.: Brasil×Brasil = 3; Argentina×Uruguai (ambos hispânicos) = 2; Brasil×Argentina
 * (culturas distintas, família Latina) = 1; Brasil×Japão = 0.
 */
export type GrauAfinidade = 0 | 1 | 2 | 3;

export function afinidadePaises(a: Pais | undefined | null, b: Pais | undefined | null): GrauAfinidade {
  if (!a || !b) return 0;
  if (a.id === b.id) return 3;
  const ca = culturaDoPais(a);
  const cb = culturaDoPais(b);
  if (ca.id === cb.id) return 2;
  if (ca.familiaId === cb.familiaId) return 1;
  return 0;
}

// ───────────────────────── Geração de nome ─────────────────────────

const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

/** Gera um nome coerente com a cultura (fallback: cultura padrão). */
export function gerarNomeCultura(culturaId: string | undefined | null): string {
  const c = culturaDe(culturaId);
  return `${pick(c.primeiros)} ${pick(c.sobrenomes)}`;
}

// ───────────────────────── Viés cultural de geração ─────────────────────────

/**
 * ~40% dos jogadores nascem ENVIESADOS pela cultura: a característica sai deste pool
 * (interseção com as válidas da posição) em vez do sorteio uniforme. Como os atributos
 * derivam da característica (engine/atributos.ts), o viés se propaga ao estilo de jogo —
 * o país ganha TENDÊNCIA sem virar estereótipo (os outros 60% saem neutros).
 */
export const VIES_CULTURAL_CHANCE = 0.4;

export const VIES_CULTURAL: Record<string, Caracteristica[]> = {
  'brasileira': ['Driblador', 'Foguete', 'Maestro'],
  'hispanica': ['Maestro', 'Xerife', 'Matador'],
  'mexicana': ['Oportunista', 'Driblador', 'Reflexos'],
  'portuguesa': ['Maestro', 'Driblador', 'Cruzador'],
  'italiana': ['Xerife', 'Muralha', 'Líder'],
  'francesa': ['Foguete', 'Motorzinho', 'Driblador'],
  'romena': ['Xerife', 'Cabeça de Área', 'Maestro'],
  'inglesa': ['Motorzinho', 'Cabeça de Área', 'Homem-Gol'],
  'celta': ['Motorzinho', 'Líder', 'Cabeça de Área'],
  'americana': ['Motorzinho', 'Foguete', 'Paredão'],
  'alema': ['Líder', 'Paredão', 'Homem-Gol'],
  'neerlandesa': ['Maestro', 'Saída de Bola', 'Líder'],
  'nordica': ['Muralha', 'Homem-Gol', 'Motorzinho'],
  'russa': ['Paredão', 'Motorzinho', 'Xerife'],
  'polonesa': ['Homem-Gol', 'Paredão', 'Muralha'],
  'tcheca': ['Paredão', 'Cabeça de Área', 'Homem-Gol'],
  'balcanica': ['Maestro', 'Xerife', 'Matador'],
  'grega': ['Muralha', 'Xerife', 'Cabeça de Área'],
  'arabe': ['Driblador', 'Oportunista', 'Foguete'],
  'magrebina': ['Driblador', 'Maestro', 'Foguete'],
  'turca': ['Maestro', 'Matador', 'Líder'],
  'persa': ['Matador', 'Homem-Gol', 'Foguete'],
  'hebraica': ['Oportunista', 'Maestro', 'Motorzinho'],
  'ioruba': ['Foguete', 'Matador', 'Muralha'],
  'akan': ['Motorzinho', 'Cabeça de Área', 'Foguete'],
  'wolof': ['Muralha', 'Foguete', 'Paredão'],
  'suaili': ['Motorzinho', 'Foguete', 'Homem-Gol'],
  'bantu-central': ['Muralha', 'Foguete', 'Matador'],
  'etiope': ['Motorzinho', 'Foguete', 'Oportunista'],
  'sul-africana': ['Driblador', 'Foguete', 'Reflexos'],
  'japonesa': ['Motorzinho', 'Maestro', 'Cruzador'],
  'coreana': ['Foguete', 'Motorzinho', 'Matador'],
  'chinesa': ['Motorzinho', 'Muralha', 'Cruzador'],
  'vietnamita': ['Foguete', 'Driblador', 'Motorzinho'],
  'indonesia-malaia': ['Foguete', 'Driblador', 'Oportunista'],
  'tailandesa': ['Driblador', 'Maestro', 'Foguete'],
  'indiana': ['Foguete', 'Oportunista', 'Paredão'],
  'polinesia': ['Muralha', 'Homem-Gol', 'Motorzinho'],
  'melanesia': ['Foguete', 'Muralha', 'Motorzinho'],
};

// ───────────────────────── Sugestão de cultura (migração + editor) ─────────────────────────

/**
 * Mapa nome-do-país → cultura sugerida (nomes normalizados, sem acento, minúsculos).
 * Usado na migração v10 (países existentes ganham cultura) e como sugestão no editor.
 */
const SUGESTAO_POR_NOME: Record<string, string> = {
  // América do Sul
  'brasil': 'brasileira', 'argentina': 'hispanica', 'uruguai': 'hispanica', 'chile': 'hispanica',
  'paraguai': 'hispanica', 'bolivia': 'hispanica', 'peru': 'hispanica', 'equador': 'hispanica',
  'colombia': 'hispanica', 'venezuela': 'hispanica', 'guiana': 'inglesa', 'suriname': 'neerlandesa',
  // América do Norte/Central
  'estados unidos': 'americana', 'eua': 'americana', 'canada': 'americana', 'mexico': 'mexicana',
  'costa rica': 'hispanica', 'honduras': 'hispanica', 'panama': 'hispanica', 'guatemala': 'hispanica',
  'nicaragua': 'hispanica', 'el salvador': 'hispanica', 'cuba': 'hispanica', 'jamaica': 'inglesa',
  'haiti': 'francesa', 'republica dominicana': 'hispanica', 'trinidad e tobago': 'inglesa',
  // Europa
  'inglaterra': 'inglesa', 'escocia': 'celta', 'irlanda': 'celta', 'pais de gales': 'celta',
  'portugal': 'portuguesa', 'espanha': 'hispanica', 'italia': 'italiana', 'franca': 'francesa',
  'alemanha': 'alema', 'austria': 'alema', 'suica': 'alema', 'holanda': 'neerlandesa',
  'paises baixos': 'neerlandesa', 'belgica': 'neerlandesa', 'dinamarca': 'nordica', 'noruega': 'nordica',
  'suecia': 'nordica', 'finlandia': 'nordica', 'islandia': 'nordica', 'russia': 'russa',
  'ucrania': 'russa', 'belarus': 'russa', 'polonia': 'polonesa', 'tchequia': 'tcheca',
  'republica tcheca': 'tcheca', 'eslovaquia': 'tcheca', 'croacia': 'balcanica', 'servia': 'balcanica',
  'bosnia': 'balcanica', 'eslovenia': 'balcanica', 'montenegro': 'balcanica', 'macedonia': 'balcanica',
  'albania': 'balcanica', 'bulgaria': 'balcanica', 'romenia': 'romena', 'moldavia': 'romena',
  'grecia': 'grega', 'chipre': 'grega', 'turquia': 'turca', 'hungria': 'tcheca',
  // África
  'nigeria': 'ioruba', 'benin': 'ioruba', 'togo': 'ioruba', 'gana': 'akan',
  'costa do marfim': 'akan', 'burkina faso': 'wolof', 'senegal': 'wolof', 'mali': 'wolof',
  'guine': 'wolof', 'gambia': 'wolof', 'mauritania': 'magrebina', 'marrocos': 'magrebina',
  'argelia': 'magrebina', 'tunisia': 'magrebina', 'libia': 'arabe', 'egito': 'arabe',
  'sudao': 'arabe', 'camaroes': 'bantu-central', 'congo': 'bantu-central', 'rd congo': 'bantu-central',
  'republica democratica do congo': 'bantu-central', 'gabao': 'bantu-central', 'angola': 'portuguesa',
  'mocambique': 'portuguesa', 'cabo verde': 'portuguesa', 'quenia': 'suaili', 'tanzania': 'suaili',
  'uganda': 'suaili', 'ruanda': 'suaili', 'burundi': 'suaili', 'etiopia': 'etiope',
  'eritreia': 'etiope', 'somalia': 'etiope', 'africa do sul': 'sul-africana', 'zambia': 'sul-africana',
  'zimbabue': 'sul-africana', 'botsuana': 'sul-africana', 'namibia': 'sul-africana', 'malawi': 'suaili',
  // Ásia / Oriente Médio
  'japao': 'japonesa', 'coreia do sul': 'coreana', 'coreia do norte': 'coreana', 'china': 'chinesa',
  'taiwan': 'chinesa', 'hong kong': 'chinesa', 'vietna': 'vietnamita', 'tailandia': 'tailandesa',
  'indonesia': 'indonesia-malaia', 'malasia': 'indonesia-malaia', 'filipinas': 'indonesia-malaia',
  'singapura': 'chinesa', 'india': 'indiana', 'paquistao': 'indiana', 'bangladesh': 'indiana',
  'sri lanka': 'indiana', 'nepal': 'indiana', 'ira': 'persa', 'iraque': 'arabe',
  'arabia saudita': 'arabe', 'emirados arabes': 'arabe', 'emirados arabes unidos': 'arabe',
  'catar': 'arabe', 'kuwait': 'arabe', 'bahrein': 'arabe', 'oma': 'arabe',
  'iemen': 'arabe', 'jordania': 'arabe', 'libano': 'arabe', 'siria': 'arabe',
  'israel': 'hebraica', 'uzbequistao': 'russa', 'cazaquistao': 'russa', 'azerbaijao': 'turca',
  'armenia': 'russa', 'georgia': 'russa',
  // Oceania
  'australia': 'inglesa', 'nova zelandia': 'inglesa', 'taiti': 'polinesia', 'samoa': 'polinesia',
  'tonga': 'polinesia', 'ilhas cook': 'polinesia', 'fiji': 'melanesia', 'vanuatu': 'melanesia',
  'ilhas salomao': 'melanesia', 'papua nova guine': 'melanesia', 'nova caledonia': 'melanesia',
};

/** Cultura default por continente (último fallback da sugestão). */
const SUGESTAO_POR_CONTINENTE: Record<Continente, string> = {
  'América do Sul': 'hispanica',
  'América do Norte': 'hispanica',
  'Europa': 'inglesa',
  'África': 'wolof',
  'Ásia': 'arabe',
  'Oceania': 'melanesia',
  'Antártida': 'inglesa',
};

const normalizar = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

/**
 * Sugere uma cultura para um país pelo NOME (mapa de países reais) com fallback pelo
 * continente. Usada na migração v10 e como pré-seleção no editor de países.
 */
export function sugerirCultura(nomePais: string, continente: Continente): string {
  return SUGESTAO_POR_NOME[normalizar(nomePais)] ?? SUGESTAO_POR_CONTINENTE[continente] ?? CULTURA_PADRAO;
}
