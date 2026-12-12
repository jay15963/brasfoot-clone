# Plano de Implementação — Nacionalidade, Cultura e Seleções

> Objetivo: dar ao mundo do jogo uma **geografia real**. Hoje o japonês se chama João Silva e a
> química é a constante 1.08 para todos os times. Ao fim deste plano, o overall de um jogador conta
> a história dele (acima de 90 = ganhou algo; acima de 99 = ganhou Copas), montar elenco vira um
> quebra-cabeça de colônias, e a Copa do Mundo é o que forja as lendas do save.

## O ciclo econômico que amarra tudo

O overall do país limita quantos 85+ ele produz → o clube rico não acha 85+ em casa → é **obrigado**
a se internacionalizar → a internacionalização penaliza a máquina coletiva → mas só o 85+ é imune →
logo só quem tem dinheiro sustenta elenco internacional. O time médio que imita o rico com
estrangeiros de 78 se autodestrói. "Jogar pelo Craque" é a escapatória do time pequeno.

Nada aqui é um sistema pendurado no jogo: isto é o que passa a explicar **por que** clubes ricos são
ricos e **por que** eles compram fora.

## Norte de escopo

O jogo é o **sweet spot dos managers**: simples como o Brasfoot, não complexo como o Football
Manager. Já foram rejeitadas por complexidade, e não devem voltar: dupla nacionalidade, arbitragem
de mercado com jogador bilíngue, e adaptação parcial do estrangeiro ao longo do tempo.

---

## Visão geral das fases

| Fase | Tema | Depende de |
|------|------|-----------|
| 1 | Fundação: cultura, família cultural e campos de país/jogador | — |
| 2 | Geração de jogadores por nacionalidade (nome, viés, espalhamento) | 1 |
| 3 | Química 2.0: coesão como teto, colônia e o conserto da saturação | 1 |
| 4 | Cota dos 44 e agentes livres vivos | 1, 2 |
| 5 | Calendário: bug de julho, código morto e ano de início | — |
| **— marco: o mundo ganha nacionalidade (jogável e fechado) —** | | |
| 6 | Seleções: país como seleção, Time-sombra e a blindagem da dupla contagem | 1 |
| 7 | Convocação (IA + humano) e a flag `convocado` | 6 |
| 8 | Assumir uma seleção | 6, 7 |
| 9 | Amistosos (exclusivo do humano) | 5 |
| 10 | Copa do Mundo: consagração, estrelato por título e o teto biológico | 5, 6, 7 |

As fases 1–5 formam um jogo completo e fechado por si só — dá para parar ali, jogar, e o mundo já
está transformado. As 6–10 constroem as seleções em cima dessa fundação.

---

## FASE 1 — Fundação: cultura, família cultural e campos novos

### 1.1 Catálogo de culturas e famílias
Três níveis: **País → Cultura → Família cultural**. A cultura gera o nome; a família agrupa culturas
aparentadas. É o que faz o brasileiro e o argentino se entenderem (mesma família Latina) sem serem a
mesma cultura (nomes distintos).

- [x] `src/data/culturas.ts`: `FAMILIAS_CULTURAIS` e `CULTURAS` (cada cultura → `familiaId` + bancos
      de `primeiros[]` e `sobrenomes[]`).
- [x] Cobrir o máximo de culturas: Latina (Brasileira, Hispânica, Portuguesa, Italiana, Francesa,
      Romena, Mexicana), Anglo-Saxã, Germânica (Alemã, Neerlandesa, Nórdica), Eslava (Russa, Polonesa,
      Tcheca, Balcânica), Helênica, Árabe/Oriente Médio (Árabe, Magrebina, Turca, Persa, Hebraica),
      África Ocidental (Iorubá, Akan, Wolof), África Oriental/Austral (Suaíli, Bantu, Etíope,
      Sul-Africana), Ásia Oriental (Japonesa, Coreana, Chinesa, Vietnamita), Sudeste Asiático,
      Sul-Asiática, Oceânica (Polinésia, Melanésia).
- [x] `afinidade(paisA, paisB)` em 4 degraus: mesmo país > mesma cultura > mesma família > nada.
      **Função única, usada pela colônia da Fase 3.**

### 1.2 Campos novos
- [x] `Pais.overall` (0–100, escala dos times — representatividade futebolística).
- [x] `Pais.culturaId`.
- [x] `Pais.bandeiraUrl` (equivalente ao `Time.escudo`).
- [x] `Jogador.nacionalidadeId` (→ `Pais.id`).

### 1.3 Persistência
- [x] `io/schemas.ts`: `PaisSchema` ganha os 3 campos; `JogadorSchema` ganha `nacionalidadeId`.
      Todos `.optional()` para não rejeitar DB antigo na importação.
- [x] `store/database.ts`: **db v9 → v10**. Migração: país sem cultura recebe uma inferida pelo
      continente; país sem overall recebe um derivado da média de overall dos seus times.
- [x] Jogador sem `nacionalidadeId` herda o `paisId` do clube (a regeneração do Default DB corrige
      os nomes depois — ver 2.6).

### 1.4 Editor de países
- [x] `pages/editor/PaisesTab.tsx`: campos de overall, bandeira e cultura no modal de criar/editar.
- [x] Cultura usa o `SearchableSelect` que **já existe** (`components/SearchableSelect.tsx`) — é o
      dropdown com busca por nome pedido no briefing.
- [x] Colunas de overall e cultura na tabela, ordenáveis.

---

## FASE 2 — Geração de jogadores por nacionalidade

### 2.1 O nome (a causa do bug original)
`lib/gerarTime.ts:25` tem 30 primeiros nomes e 30 sobrenomes, **todos brasileiros** — 900 combinações
para os 52.398 jogadores do Default DB. É por isso que o japonês se chama João Silva.

- [x] `gerarNomeJogador(culturaId)` sorteia dos bancos da cultura.
- [x] Atualizar os **4 pontos de chamada**: `lib/gerarTime.ts:66`, `engine/base.ts:38`,
      `store/game.ts:1851`, `pages/FimTemporada.tsx:397`.

### 2.2 Unificar o regen duplicado (dívida técnica encontrada)
`gerarRegen` está **duplicado**: `store/game.ts:1843` e `pages/FimTemporada.tsx:389`, com a mesma
lógica copiada. Dois lugares para consertar em toda mudança futura.
- [x] Extrair para `lib/gerarTime.ts` e ter uma fonte só.

### 2.3 Viés cultural (~40%)
- [x] **40% dos jogadores** nascem com viés da cultura em posição/atributos/característica; 60% saem
      neutros. Sem isso vira estereótipo e todo zagueiro italiano sai igual.
- [x] Perfis por cultura (ex.: Brasileira puxa drible/criação, Italiana puxa zaga/posicionamento,
      Nórdica puxa força/cabeceio). Viés **leve** — muda a tendência do país, não determina o jogador.

### 2.4 Overall do país → distribuição
- [x] O `Pais.overall` governa **média e teto** da habilidade/potencial da nacionalidade — distribuição,
      não trava rígida: o país fraco precisa poder soltar um fenômeno raro.
- [x] Na geração pelo clube, o overall do clube segue mandando; o do país modula. Na geração por cota
      (Fase 4), o do país manda sozinho.

### 2.5 Espalhamento (receitas de semeadura)
Dois eixos multiplicando: **overall do clube** = quanto ele se abre ao estrangeiro; **origem do clube**
= de onde o estrangeiro vem.
- [x] Elite europeia bem internacionalizada; sul-americanos majoritariamente nacionais + continentais,
      europeu de vez em quando; norte-americanos idem com menos europeus; asiáticos com poucos europeus
      mas bons sul-americanos; **cultura árabe** trazendo europeus e sul-americanos; demais continentes
      preferindo nacionais e continentais.
- [x] **A regra árabe é CULTURAL, não continental**: a busca da receita checa cultura primeiro e cai
      para continente como padrão. Arábia Saudita e Japão são ambos Ásia e se comportam de forma oposta.
- [x] Base **sempre** gera nacional. O clube só se internacionaliza comprando.
- [x] Isto é semeadura de DB, não preferência de contratação: a erosão pela IA de mercado em 10–20
      temporadas é **desejada**. A penalidade da Fase 3 recria a preferência sozinha, pela economia.

### 2.6 Reset do Default DB
- [x] Regenerar os 52.398 jogadores com nome e nacionalidade corretos (o usuário confirmou que o DB
      será resetado; **não há migração de nomes a fazer**).
- [x] `removerTodosJogadores` + `gerarJogadoresTimes` já existem em `store/database.ts:515` e são
      usados por `pages/editor/JogadoresTab.tsx:79` em lotes.

---

## FASE 3 — Química 2.0: coesão, colônia e o conserto da saturação

### 3.1 Bug: a química satura e vira constante
**Causa** (`engine/quimica.ts`): titular ganha +3/partida a partir de 50, teto 100. A ~4 jogos/mês,
todo titular chega a 100 em ~17 jogos (≈4 meses da 1ª temporada). Aí `quimicaDoXI` clampa em 100 e
`fatorQuimica` devolve **1.08 para todos os times do save**. A faixa útil real é ~3%, dentro de um ±8%
que ainda se cancela parcialmente entre mandante e visitante (`engine/simular.ts:175-176`). Alargar a
faixa não resolveria: seria alargar uma constante.

- [x] **Coesão vira o TETO do entrosamento, não um multiplicador separado.** Entrosamento = há quanto
      tempo jogam juntos (satura, tudo bem). Coesão = o quão bem eles *conseguem* se entender (estrutural,
      nunca satura). XI 100% nacional chega a 100; XI de onze nacionalidades trava em ~70 para sempre.
      Reaproveita o conceito de teto que já existe (`TETO_BANCO = 70`).
- [x] Recalibrar `fatorQuimica` para uma faixa que se perceba em campo, agora que ela volta a variar.

### 3.2 Colônia — uma função, duas chaves
A penalidade mede **isolamento**, não contagem de estrangeiros. Um brasileiro sozinho num clube
ucraniano sofre; quatro juntos formam colônia e quase não sofrem (é o Shakhtar).

- [x] `coesaoDoXI(jogadores, chave)`: agrupa o XI por uma chave e mede isolamento, usando a
      `afinidade()` de 4 degraus da Fase 1.
- [x] **Chave = nacionalidade** → coesão do clube.
- [x] **Chave = clube de origem** → entrosamento da seleção (Fase 7). Mesmo algoritmo, outro eixo.
- [x] Complexidade O(11) por XI, não O(11²) — o motor roda isso em ~45k partidas/temporada.

### 3.3 Imunidade em rampa e flag de bilíngue
- [x] Imunidade **começa em 80 e é completa em 85** — sem penhasco onde 84→85 muda tudo por um ponto.
      (85 já é a linha "Elite" em `engine/demografia.ts:22` — a régua nova e a antiga são a mesma.)
- [x] Flag visual de **bilíngue** na ficha, disparada pelo **potencial** alcançar a faixa, mesmo com
      overall ainda abaixo. É informação, não estratégia de mercado.

### 3.4 Jogar pelo Craque ganha razão de existir
A estratégia já existe (`types/domain.ts:99`) mas hoje é decorativa.
- [x] Boost ao herói **às custas da energia do resto do time** (os dez correm para municiar e cobrir).
- [x] **Reduz a penalidade de coesão**: o plano não exige que os onze se entendam, exige que dez achem um.
- [x] Funciona com herói de **qualquer nacionalidade** — não é gated por estrangeiro.

---

## FASE 4 — Cota dos 44 e agentes livres vivos

Todo país precisa de ≥ 44 jogadores **em atividade** (base do sistema de seleções). Eles moram nos
**agentes livres** — injetar em clubes entupiria os elencos.

- [x] Cota verificada na virada de temporada: país abaixo de 44 gera agentes livres daquela
      nacionalidade, com overall vindo do `Pais.overall`.
- [x] Gerar com **idade e habilidade coerentes entre si**, não como jovens promessas — agente livre não
      tem CT nem jogos, então promessa nunca amadurece.
- [x] Agentes livres **evoluem, mas pouco** comparado a quem está em clube.
- [x] Repõe ~2,6/ano por país: é filete, e a população estabiliza. Bônus: popula o pool hoje escasso.
- [x] **Não mexer no filtro da IA**: `engine/ia.ts:338` já exige `habilidade >= mediaTitular - 3`, então
      os bons são absorvidos pelos clubes e os fracos ficam no pool. O mercado se auto-organiza sozinho.

---

## FASE 5 — Calendário: o bug de julho

### 5.1 Bug: Mundial de Clubes cai em dezembro, não na Data FIFA
**Causa raiz em três camadas:**

1. **Código morto.** `engine/datas.ts` `obterFase()` e `janelaFase()` **não são chamadas por ninguém**.
   O `tamanho` da liga não decide calendário nenhum. Quem agenda é `scheduler.ts:24`
   `mesesPermitidos(nivel)`, que decide por **`nivel`**: 5 → Jan-Fev · 4 e 3 → Mar-Nov exceto Jul ·
   2 → Dez · **1 → Jul (Data FIFA)**.
2. **Julho está superlotado.** O Default DB tem **4 competições em nivel 1** disputando os mesmos 31
   dias: Mundial de Clubes + Champions League + Champions League CAF + outra Continental nivel 1. Com
   `DESCANSO_IDEAL` entre rodadas, não cabe.
3. **A válvula despeja em dezembro.** `scheduler.ts:1061-1063` passa `permitirDezembro: true`
   **incondicionalmente** aos estágios criados conforme a competição avança (os mata-matas). O filtro
   libera o mês 11 e o fim da janela vira 31/Dez.

A válvula foi criada para impedir estágio de escorregar para o **ano seguinte** (ver a invariante do
calendário) e nisso funciona. O erro é o transbordo ser sempre dezembro: para uma competição de julho,
dezembro não é Data FIFA coisa nenhuma.

- [x] Transbordo respeita o **período da própria competição** em vez de cair sempre em dezembro.
- [x] Resolver a lotação de julho (comprimir descanso na Data FIFA e/ou revisar quantas competições
      cabem em nivel 1).
- [x] Deletar `obterFase`/`janelaFase` ou fazê-las a fonte real — **não deixar as duas verdades**.

> **Pré-requisito da Fase 10, não bug lateral:** a Copa do Mundo também é Mundial/nivel 1 e vai entrar
> exatamente no julho que já não comporta o que tem hoje.

**Confirmado que NÃO precisa mudar:** intercontinental fica em dezembro (clubes e seleções) e só o
Mundial cai na Data FIFA (clubes e seleções). Como o scheduler já decide por `nivel` (1 → Jul, 2 → Dez),
isso já funciona hoje.

### 5.2 Ano absoluto de início da competição
Hoje a periodicidade é `(ano - temporadaInicial) % n === 0` (`types/domain.ts:716`).
- [x] Campo de **ano de início** por competição. Ex.: DB começa em 2028, Copa do Mundo com início 2026 e
      periodicidade 4 → acontece em 2030. É declarativo: você informa o fato histórico em vez de calcular
      um deslocamento.

### 5.3 Zona que auto-completa (o buraco que o ano de início escancara)
**Causa** (`engine/ranking.ts:330`): `reservadoNoEstagio` faz
`usado += (posicaoFim - posicaoInicio + 1) * multZona` — **reserva as 4 vagas africanas assumindo que a
acumulação rodou os 4 anos**. Com início defasado só rodaram 2, mas as 4 seguem reservadas e a regra
`ateLimite` é informada de que não sobrou espaço. As vagas ficam vazias.

- [x] A **zona** ganha auto-completar: entregou M de N, o motor puxa N−M do ranking filtrado pelo
      continente da competição de **origem** da zona. A informação já está toda lá — a zona conhece a liga
      de origem, a liga conhece o continente, e `filtrarCandidatosRegra` já filtra por continente.
- [x] Atacar na zona e não em regras `ateLimite` por continente: elas brigariam pela mesma capacidade
      global do estágio em vez de terem cota própria.
- [x] O fallback final já existe e está correto (`ranking.ts:46`): ordena por pontos, desempata por
      `overall`, e ordena puramente por overall se ninguém pontuou.

---

## FASE 6 — Seleções: estrutura

### 6.1 A seleção é o país
- [x] Criar país cria **automaticamente o Time-sombra** da seleção (`Time.selecaoPaisId`). É o que faz
      o motor inteiro rodar de graça: `Liga.timesIds`, `Partida.mandanteId`, simulação, tática, prancheta,
      escalação, mata-mata e classificação só sabem falar `Time`.
- [x] `Liga.competicaoSelecoes` (flag). O prestígio sai do `tamanho`, que já existe.

### 6.2 Elenco emprestado por referência
- [x] `convocados: string[]` (ids). Na partida, `jogadores` é montado com os **objetos reais dos clubes**.
- [x] Cai de graça, e tudo é desejável: energia gasta na seleção volta cansada para o clube; lesão pega
      na seleção é a lesão que o clube perde; gols e jogos contam na carreira. Fonte única de verdade.

### 6.3 🚨 Blindagem da dupla contagem (risco crítico)
O mesmo objeto `Jogador` estará no array do clube **e** no da seleção. Toda varredura global conta o
convocado duas vezes:

| Alvo | Estrago |
|---|---|
| `demografia.ts` `atualizarCenso` | prateleiras infladas ao dobro → poda potencial de jovem inocente |
| `estrelato.ts` `atualizarContagemEstrelato` | acha 80 estrelas onde há 50 → **trava a coroação da Fase 10** |
| `economia.ts` virada de mês | paga o salário duas vezes |
| `base.ts` `desenvolverProfissionaisMensal` | evolui em dobro e zera `jogosMes` errado |
| `quimica.ts` `registrarEntrosamentoPosJogo` | jogo da seleção sobe o entrosamento **com o clube** |

- [x] `times.filter(t => !t.selecaoPaisId)` em **toda** varredura global. Isto não é estética de
      listagem, é o que impede o save de se corromper em silêncio.

### 6.4 Nunca misturar em listagem nenhuma
- [x] Ranking com **abas** (seleções × clubes).
- [x] Editor de DB com separação de competições de seleção e times de seleção.
- [x] Transferências, seleção de time na carreira, árvore de times, histórico: seleção **nunca** aparece.

---

## FASE 7 — Convocação

### 7.1 Dois tempos
- [x] **Janeiro** (pré-lista, janela de pré-temporada Jan 1–Fev 28) e **antes da Data FIFA** (final).
- [x] Em ano de Copa só existe a Copa para seleções, então a pré-lista de janeiro é observação dos
      convocados nos clubes. Nos outros anos os continentais rodam na temporada regular e servem de teste.

### 7.2 IA
- [x] Melhores por posição com cota (3 GOL / 7 ZAG-LAT / 8 MEI / 5 ATA), pesando habilidade e moral.
- [x] Índice `Map<paisId, Jogador[]>` montado **1×** por convocação — varrer 52k jogadores por país a
      cada consulta mata a performance (ver a arquitetura de 2000+ times já estabelecida).

### 7.3 Humano
- [x] Lista de elegíveis do país, ordenável, escolher 23. A prancheta funciona como está, porque a
      seleção é um `Time`.
- [x] Seleção substitui lesionado **automaticamente** na véspera — em vez de uma 2ª tela de reconvocação.

### 7.4 Entrosamento por colônia de clube
- [x] Reusa `coesaoDoXI` da Fase 3 com **chave = clube**. Quatro do mesmo time chegam se entendendo; o
      solitário chega em ~30 (a régua do `ENTROSAMENTO_CONTRATADO` que já existe).
- [x] Acumula devagar por torneio disputado.
- [x] **Acidente feliz:** a seleção é 100% coesa (todos da mesma nacionalidade) mas com entrosamento
      baixíssimo → talento máximo jogando como estranhos. É o fenômeno real da seleção, de graça.
- [x] A decisão de verdade da convocação nasce daqui: os 5 melhores individuais de 5 clubes, ou os 4 do
      mesmo clube que já se entendem? É a Espanha de 2010 na espinha do Barcelona.

### 7.5 Flag `convocado` — 3º impedimento de escalação
- [x] Ao lado de cartão e lesão: jogo pela seleção num dia bloqueia o **clube** pelos **7 dias seguintes**
      (viagem e recuperação). Resolve a dupla marcação sozinha.
- [x] **Consequência emergente — a 3ª camada da penalidade de internacionalização:** cada seleção joga
      numa janela diferente da temporada regular, então o clube com onze nacionalidades sangra
      disponibilidade o ano inteiro (some o espanhol na Euro, o brasileiro na Copa América, o nigeriano na
      CAN), enquanto o clube com vinte e dois nacionais perde três caras de uma vez só. É literalmente a
      reclamação real dos clubes europeus sobre a CAN.

---

## FASE 8 — Assumir uma seleção

- [x] Seleções aparecem no meio da tela de **Clubes Interessados**, travadas por reputação (o sistema de
      reputação do técnico já existe).
- [x] **Nunca clube e seleção ao mesmo tempo** — ou uma, ou outra. (Isso também mata o exploit de
      convocar o craque do rival para torrar a energia dele antes do clássico.)
- [x] Convite vindo do país onde o técnico trabalha é o mais intuitivo.
- [x] Calendário de seleção não é problema: o usuário cria as competições que quiser, inclusive em ano
      de Copa.

---

## FASE 9 — Amistosos

- [x] Abrir o calendário, escolher adversário em dropdown com busca por nome, clicar no dia, botão de
      confirmar agendamento.
- [x] Serve para **clube e seleção**. **Exclusivo do humano** — a IA não marca amistoso.
- [x] **Teto de 12 por temporada**, igual para clube e seleção.
- [x] `Partida` exige `ligaId` → usar flag `amistoso` (preferível) em vez de liga sintética.
- [x] Vigiar o exploit: amistoso é bilheteria e farm de entrosamento. O teto de 12 resolve o grosso;
      restringir a datas livres fecha o resto.

---

## FASE 10 — Copa do Mundo: consagração

### 10.1 Fim da geração artificial
- [x] **Remover `sortearEstrelatoGeracao()` de `engine/base.ts:57` e do regen.** Nenhuma estrela nasce
      mais de dado aleatório.
- [x] Consequência assumida: a base nunca mais revela um futuro ídolo, só um jogador bom de potencial 90.
      A joia agora é **conquistada**, não sorteada.
- [x] Isso dá significado ao número: potencial comum trava em 90, então **overall acima de 90 passa a
      significar "este homem ganhou alguma coisa"**, e acima de 99, "ganhou Copas do Mundo". A ficha conta
      a história do cara sem escrever uma linha de texto.

### 10.2 A escada
| Competição | Ídolo | Estrela | Frequência |
|---|---|---|---|
| Copa do Mundo | sim | sim | máxima |
| Continental de seleção, 1º e 2º continentes | sim | sim | menor que a Copa |
| Continental de seleção, demais continentes | não | sim | baixa (Oceania a menor) |
| Continental de **clubes**, 1º continente (Champions) | sim | sim | menor que seleções |
| Continental de **clubes**, 2º continente (Libertadores) | não | sim | menor ainda |

- [x] Peso do continente **derivado da média de `Pais.overall`** dos participantes — sem hardcode de
      'Europa'/'América do Sul'. Hoje isso produz exatamente esse ranking; num mundo fictício onde a
      África é a potência, o sistema acompanha sozinho.

### 10.3 A Copa entra na FILA DO DÉFICIT, não cria vaga
`engine/estrelato.ts` é movido a déficit (alvos ~50 estrelas / ~5 ídolos; `sortearEstrelatoGeracao()`
devolve nada sem déficit). Hoje a vaga aberta por uma aposentadoria é preenchida por um dado num
moleque anônimo de alguma base — invisível, sem história.

- [x] A Copa ganha **prioridade na fila do déficit existente**. Escassez intocada (50/5), história
      incomparavelmente melhor: o ídolo é coroado diante do mundo no momento em que ganhou o direito.
- [x] **Sem vaga aberta, ninguém é coroado.** Nem toda Copa gera lenda — e é isso que faz a Copa que
      gera valer alguma coisa. A mecânica nunca infla.
- [x] A conta fecha sozinha: o mundo perde ~13 estrelas e ~1,3 ídolos a cada 4 anos por aposentadoria,
      contra ~15 eventos por ciclo (1 Copa + 1 Euro + 1 Copa América + ~4 continentais menores + 4
      Champions + 4 Libertadores) → **~1 estrela por título grande**. Nos 3 anos sem Copa a fila represa e
      o ano de Copa explode em consagrações: um **pulso de 4 anos**, de graça.

### 10.4 O boost segue o jogador, não o elenco
- [x] Semifinal dá acréscimo de overall e potencial; final dá mais; título dá mais ainda.
- [x] **Ponderado por quem foi decisivo** (`jogos` e `gols` já existem no `Jogador`) — o terceiro goleiro
      que passou a Copa no banco não pode ganhar o mesmo que o artilheiro.
- [x] Peso extra para **juventude**: o boost num veterano de 33 em declínio não faz nada; no garoto de 21
      é o estalo de carreira. É o Mbappé em 2018.
- [x] Não ameaça o balanço: 92 jogadores a cada 4 anos contra um alvo de censo de ~3.622 elite num mundo
      de 52k é 2,5%. E `demografia.ts` **se autocorrige** — se o boost estoura o alvo,
      `aplicarFiltroSaturacao` poda os jovens novos até voltar ao teto. A geração que ganhou a Copa rouba
      vagas de elite do pipeline da base, que é o que acontece de verdade.

### 10.5 Passar de 99 — e o teto biológico
- [x] **Só ídolo** passa de 99 (estrela e comum mantêm 95/90).
- [x] **Sem teto artificial.** Um jogador disputa no máximo 3–4 Copas na vida (≈22, 26, 30, 34) e depois
      se aposenta. Se o título dá ~+12 ao ídolo decisivo, três títulos levam a ~135 e quatro chegam perto
      de 150. **O teto é biológico, não um `Math.min`** — os 150 são a assíntota de uma carreira impossível.
- [x] Mexer em: `lib/valores.ts` `tetoPotencial()` (ídolo trava em 99), o clamp de
      `engine/base.ts:179` (`Math.min(99, ...)`), e `io/schemas.ts` (`habilidade: max(100)`).
- [x] Varrer a UI que assume 2 dígitos (ex.: `components/viz.tsx:50` clampa barra em 100).

### 10.6 Os tetos econômicos (obrigatórios)
A curva de valor é exponencial (`60_000 * exp((hab-50) * 0.155)`) e **explode muito antes dos 150**:

| Overall | Valor |
|---|---|
| 99 | ~US$ 313 M |
| 105 | ~US$ 795 M |
| 120 | ~US$ 8,1 BI |
| 150 | ~US$ 849 **bilhões** |

- [x] **Teto de valor: US$ 500 M** (atingido em ~102 de overall — daí para cima congela).
- [x] **Teto de salário: ~US$ 7 M/mês**, que é o valor da curva no mesmo ponto — mantém a proporção que
      `salarioJogador` já usa e faz os dois tetos dispararem no mesmo overall.
- [x] **A simulação não precisa de teto:** `geral()` faz média do XI, então um 150 cercado de dez de 75
      rende ~+9% de força. Um deus sozinho não ganha jogo, o que está futebolisticamente certo.
- [x] **Consequência aceita conscientemente:** com o valor travado, um 102 e um 150 custam o mesmo, então
      o clube mais rico sempre leva a lenda. É o Real Madrid comprando o galáctico.

---

## Riscos e pontos de atenção

1. **A dupla contagem (6.3) é o maior risco técnico do plano.** Ela corrompe em silêncio: ninguém vê o
   censo inflado, só o efeito colateral três temporadas depois. Fazer o filtro primeiro, antes de
   qualquer partida de seleção existir.
2. **Julho (5.1) é pré-requisito da Copa**, não polimento.
3. **Performance:** o Default DB tem 2.415 times e 52.398 jogadores em 43 MB. Coesão roda em ~45k
   partidas/temporada e a convocação varre por país. Índices e O(11), como já estabelecido para 2000+ times.
4. **Duas verdades de calendário** (`obterFase` morto vs `mesesPermitidos` vivo) já custaram um bug e
   quase custaram outro neste briefing. Resolver na Fase 5, não conviver.
5. **Migração:** db v9 → v10. O game store também persiste (v8) — conferir se o `Jogador` dentro dele
   precisa de bump.
