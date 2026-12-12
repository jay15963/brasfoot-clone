# Plano de Implementação — Pro Manager: Simulação Robusta + Microgerenciamento

> Objetivo: transformar o jogo num manager real e profundo, onde o conhecimento tático do
> jogador humano é a maior arma — capaz de dominar a liga com um time fraco via
> microgerenciamento, jogador herói e planejamento de temporada — mantendo a IA viva,
> competente e crível, mas sem acesso ao micro (exceto o raro "técnico milagroso").

---

## Visão geral das fases

| Fase | Tema | Depende de |
|------|------|-----------|
| 1 | Correções e fundações (bugs, energia diária, infra inicial) | — |
| 2 | Química por entrosamento + evolução por CT/jogos | 1 |
| 3 | Cartões, suspensões e lesões | 1 |
| 4 | IA viva 2.0 (rotação, gastos, herói, milagroso*) | 1–3 |
| 5 | Estrelas ⭐ e Ídolos 🌟 | 2 |
| 6 | Domínio do micro (atributos, funções, estratégias, herói) | 5 |
| 7 | Prancheta 3 colunas + listas de preferência + táticas salvas | 6 |
| 8 | Agenda: tática por jogo + previsões exatas | 7 |
| 9 | Motor de simulação 2.0 (camada micro + herói + contra-jogo) | 6 |
| 10 | Calibração em massa, migração de save (v8) e polimento | tudo |

*O "técnico milagroso" (Fase 4) só ativa de fato quando a Fase 9 existir; o flag e a
notícia entram na Fase 4, o efeito entra na 9.

---

## FASE 1 — Correções e fundações

### 1.1 Bug: previsões acumuladas no header
**Causa** (`engine/previsao.ts` + `components/Layout.tsx`): a base de datas das previsões
parte da última partida do time (pode estar no passado) e o header não filtra previsões
vencidas; ordenadas por data e cortadas em 4, as vencidas ficam grudadas para sempre.
- [x] `preverFasesFuturas`: ancorar `dataBase` em `max(dataBase, dataAtual)`.
- [x] Filtrar do retorno qualquer previsão com `data < dataAtual`.
- [x] Não prever fase que já tem partidas reais geradas (a partida real substitui a previsão).

### 1.2 Energia: descanso por DIA, não por partida
**Hoje**: energia só muda no pós-jogo (`engine/posJogo.ts`) — titular perde, reserva ganha
+18 *por partida do time*. Dia sem jogo não recupera nada.
- [x] Remover a recuperação por partida dos não-titulares em `aplicarPosJogo`.
- [x] Criar `recuperarEnergiaDiaria(times, nDias)` em novo `engine/energia.ts`:
      recuperação base **+4/dia**, modulada pelo CT (`+0.5 × nívelCT`), teto 100.
- [x] Chamar no `avancarDia` (modo carreira) para todos os clubes.
- [x] Chamar na simulação incremental do espectador (`simPassoData`) para os dias
      cruzados entre `currentData` e a próxima data com jogos (`diffDias`).
- [x] Titular continua perdendo energia por partida (modulado por intensidade).
      Resultado esperado: exausto → ~2 semanas p/ 100%; jogos a cada 3–4 dias forçam rotação.

### 1.3 Energia do goleiro
- [x] Em `aplicarPosJogo`: goleiro consome ~30% do desgaste de linha
      (`perda × 0.3`, mínimo 1). Recuperação diária igual à de linha.

### 1.4 Infraestrutura inicial por overall
Ao iniciar carreira e modo espectador (`game.ts: iniciarCarreira / iniciarModoEspectador`),
gerar `instalacoes` (CT e base) de TODOS os times que não têm níveis definidos:
- [x] overall < 60 → nível 1 · 60–69 → 2 · 70–79 → 3 · 80–89 → 4 · ≥ 90 → 5.
- [x] Mesma regra na migração (db v9) para saves existentes cujos times estejam no default.

---

## FASE 2 — Química por entrosamento + evolução por CT/jogos

### 2.1 Novo sistema de química (substitui `engine/quimica.ts`)
**Problema**: comparar XI atual vs anterior faz rotação A↔B zerar a química.
**Novo modelo — entrosamento por jogador:**
- [x] `Jogador.entrosamento?: number` (0–100, default 30 p/ recém-chegados, 50 na criação
      do save). Sobe **+3 por partida como titular**, **+1 como reserva que ficou no banco**,
      decai **−0.5 por semana sem jogar** (piso 20). Nunca despenca por uma escalação diferente.
- [x] Química do time na partida = média de `entrosamento` dos 11 escalados, com bônus de
      até +10 se muitos pares do XI já jogaram juntos na temporada (contador simples de
      "jogos juntos" por dupla é caro; aproximação: bônus por % do XI com entrosamento ≥ 60).
- [x] `fatorQuimica` mantém a faixa atual (~0.92–1.08) para não desestabilizar o motor.
- [x] Consequência desejada: Time B rotacionado com frequência constrói a própria química;
      só um XI de estranhos (contratações recentes/mistura inédita) começa fraco.
- [x] Migração (db v9): semear `entrosamento` a partir da química atual do time.

### 2.2 Evolução mensal de profissionais (CT + minutos)
**Hoje**: profissionais só evoluem no rollover anual (`base.ts: progredirJogadorAnual`).
- [x] Novo tick mensal em `processarMesGlobal` para jogadores ≤ 27 anos abaixo do potencial:
      - chance base de +1 por mês = `0.04 + 0.03 × nívelCT` (treino);
      - **bônus por jogos no mês**: cada partida disputada soma `+0.045` à chance
        (~2–3× o peso do treino para quem joga 4+ jogos/mês).
- [x] Rastrear `Jogador.jogosMes?: number` (zera na virada de mês, incrementa no pós-jogo).
- [x] Rollover anual: manter apenas o declínio de veteranos e uma progressão residual menor
      (evitar dupla contagem com o tick mensal).
- [x] Recalcular `valor` ao subir habilidade.

---

## FASE 3 — Cartões, suspensões e lesões

### 3.1 Domínio (`types/domain.ts`)
- [x] `Jogador.lesao?: { tipo: 'leve'|'media'|'grave'; retornaEm: string /*ISO*/ }`.
- [x] `Jogador.cartoesLiga?: Record<string /*ligaId*/, { amarelos: number; suspensoJogos: number }>`.
- [x] Helper `indisponivel(j, ligaId, dataAtual): 'ok'|'lesionado'|'suspenso'`.

### 3.2 Geração na partida (motor)
- [x] Amarelos: ~2.2/jogo por time em média, distribuídos com peso por posição (ZAG/VOL >
      ATA) e modulados por agressividade de marcação (slider) e intensidade.
- [x] (efeito no placar da simulação rápida via handicap −7%/vermelho, sorteado antes do placar; ao vivo a narração de cartões é cosmética — polimento) Vermelho: ~4% por jogo/time. Expulsão reduz a
      força do time no tempo restante (PartidaAoVivo) e na simulação rápida aplica um
      redutor médio no resultado.
- [x] Lesão: chance por titular/jogo ≈ 1.5%, multiplicada até ~3× com energia < 40 e
      intensidade Intensa. Duração: leve 3–10 dias · média 15–40 · grave 60–120.

### 3.3 Regras de suspensão
- [x] 3 amarelos na MESMA competição → 1 jogo de suspensão naquela competição (zera os 3).
- [x] Vermelho → 1–3 jogos na competição. Contadores zeram na virada de temporada.
- [x] Cumprimento automático: ao escalar (usuário, IA e fallback), jogador suspenso naquela
      liga ou lesionado é INELEGÍVEL — cai para o próximo da lista de preferência (Fase 7).

### 3.4 Feedback visual
- [x] (Elenco/Agenda feitos; Prancheta na Fase 7) Badges em Elenco, Prancheta e PartidaAoVivo: 🟨 pendurado (2 amarelos), 🟥 suspenso
      (+ nº de jogos), 🚑 lesionado (+ data de retorno).
- [x] Aviso na Agenda quando o próximo jogo tem desfalques.
- [x] Mensagens no inbox para lesões/suspensões do time do usuário.
- [x] Cura diária: tick no `avancarDia`/espectador remove lesões vencidas.

---

## FASE 4 — IA viva 2.0

### 4.1 Rotação de elenco por prioridade de competição
**Hoje**: IA nunca re-escala; `obterTitularesFallback` pega sempre os 11 melhores → mesmos
11 com 15% de energia.
- [x] Extrair `selecionarXI/scoreEscalacao` (hoje em `store/database.ts`) para
      `engine/escalacao.ts` reutilizável (usuário + IA).
- [x] Antes de cada partida da IA: decidir modo **A / Misto / B** pela importância do jogo:
      - prioridade = nível da competição (1 > 5); empate de nível → **copa > liga**;
      - olhar o PRÓXIMO jogo do time (até 5 dias à frente): se o próximo é mais importante,
        poupar agora (B/Misto); se este é o mais importante, Time A;
      - energia média dos titulares < 55 → força Misto mesmo em jogo importante.
- [x] Respeitar suspensões/lesões (Fase 3).

### 4.2 Gastos paralelos + contratação-herói
- [x] Estrutura e reforços em PARALELO (sem sequência forçada): orçamento mensal da IA
      dividido por prioridades conforme carências (elenco raso → profundidade; caixa alto e
      elenco ok → estrutura + estrela).
- [x] **Novo comportamento: CONTRATAÇÃO-HERÓI** — clube com caixa forte avalia comprar um
      jogador bem acima da média do elenco (≥ +8 sobre a média do XI), pagando ágio,
      priorizando Estrelas/Ídolos disponíveis. Motivação: o efeito herói (Fase 9) torna
      isso rentável no macro. Times pequenos recém-premiados são os principais usuários.
- [x] Profundidade: IA mantém elenco-alvo de 22–26 jogadores com pelo menos 2 por posição
      (senão compra peça barata de reposição) — necessário para a rotação da 4.1.

### 4.3 Técnico milagroso (flag nesta fase, efeito na Fase 9)
- [x] Na virada de temporada, cada clube da IA sorteia `tecnicoMilagroso: boolean` para a
      temporada: chance ≈ `clamp(0.09 − (overall − 55) × 0.0022, 0.01, 0.09)`
      (~7–9% p/ overall ≤ 60 · ~1% p/ 85+).
- [x] Notícia no inbox anunciando a "temporada mágica" do clube.
- [x] Efeito: o time joga com um setup micro coerente auto-gerado (sintonia 0.79 + bônus de playbook genérico; teto ~70% do
      micro humano perfeito). Zebras históricas, rotação de copas, dinheiro para pequenos.

---

## FASE 5 — Estrelas ⭐ e Ídolos 🌟

### 5.1 Conceito
Não é só teto de overall: Estrelas e Ídolos recebem **boost geral** — são os craques e
lendas que transformam times. Raridade mantida por auto-balanceamento global.

### 5.2 Domínio e geração
- [x] `Jogador.estrelato?: 'estrela' | 'idolo'` (ícone ⭐ amarela / 🌟 vermelha em todas as
      listas de jogadores, editor incluso).
- [x] Tetos de potencial: comum ≤ 90 · estrela ≤ 95 · ídolo ≤ 99.
- [x] **Boosts de estrelato** (aplicados na simulação e no desenvolvimento):
      - estrela: +6% de contribuição em campo, declínio por idade mais lento (−1 nível de
        severidade), moral do time sofre menos em derrotas;
      - ídolo: +12% em campo, declínio muito mais lento, efeito herói amplificado (Fase 9),
        bilheteria/produtos +10% no clube (ídolo enche estádio).
- [x] **Auto-balanceamento** (alvos: ~5 ídolos e ~50 estrelas ATIVOS no mundo):
      em cada ponto de geração (elencos do banco, jovens da base, regens), calcular déficit
      = alvo − ativos; chance de spawn proporcional ao déficit (déficit ≤ 0 → chance ~0).
      Funciona para qualquer tamanho de banco e ao longo de décadas.
- [x] Geração na base: jovem com estrelato nasce com potencial nas faixas de estrela/ídolo.

### 5.3 Economia do estrelato
- [x] `valorJogador`/`salarioJogador`: multiplicadores — estrela ×2 valor, ×1.8 salário ·
      ídolo ×3.5 valor, ×3 salário. Só clube rico banca no mercado.
- [x] **Contrato de promoção da base (todos os promovidos)**: 2 anos com salário reduzido
      (~40% do justo). Janela de ouro do clube pequeno: um ídolo da base rende 2 temporadas
      acessíveis.
- [x] **Renegociação pós-contrato**: ao fim dos 2 anos (ou ao ser vendido/listado/
      dispensado), o jogador exige o salário justo cheio (com multiplicador de estrelato).
- [x] **Regras da IA** (+ pool de agentes livres criado; UI de contratação pelo usuário entra na Fase 7):
      - NÃO vende estrela/ídolo enquanto está NA BASE (promove sempre — vale mais depois);
      - se não puder pagar o salário justo na renegociação, VENDE antes do fim do contrato
        de 2 anos (listagem prioritária com preço cheio);
      - agente livre estrela/ídolo é quase impossível: só se nenhum comprador tiver caixa/
        disposição até o fim do contrato (aí sim cai livre — raridade extrema, por design).
- [x] Migração (db v9): marcar retroativamente os melhores jogadores do save (top N por
      habilidade+potencial) até os alvos de 5/50; reprecificar valores/salários.

---

## FASE 6 — Domínio do microgerenciamento

### 6.1 Atributos detalhados (`types/domain.ts`, `lib/valores.ts`)
- [x] (derivados deterministicamente em engine/atributos.ts — zero migração) `Jogador.atributos?: { ritmo, finalizacao, passe, cruzamento, drible, visao, desarme,
      posicionamento, cabeceio, forca, resistencia, reacao, compostura,
      defesaGol?, saidaGol?, reposicao? }` (1–99).
- [x] Geração derivada de habilidade + posição + característica (Matador → finalização/
      compostura altas; Maestro → visão/passe; etc.), com variância individual.
      Estrelato eleva o piso dos atributos-chave.
- [x] Preferências: `formacaoPreferida` (existe) + `estrategiaPreferida` + `funcaoNatural`.
- [x] As 15 características atuais viram AMPLIFICADORES dos atributos coerentes.
- [x] (desnecessária — atributos são derivados) Migração v8: gerar atributos para todos os jogadores existentes.

### 6.2 Formações, estratégias e sliders
- [x] Formações: adicionar 4-1-4-1, 3-4-3, 5-4-1, 4-3-1-2, 4-4-1-1 (total 10) em
      `FORMACOES` + `engine/formacoes.ts` (slots).
- [x] `EstrategiaTime` (12): Tiki-Taka · Contra-Ataque Rápido · Pressão Total (Gegenpress) ·
      Domínio do Meio · Bola Longa Direta · Jogo pelas Pontas · Retranca Armada · Posse
      Paciente · Pressão na Saída · Verticalização · Bola Parada como Arma · **Jogar pelo
      Craque** (municia o herói; time foca marcação, pouca armação).
- [x] Sliders (0–100): linha defensiva · largura · agressividade na marcação · velocidade
      de transição · liberdade criativa · tempo de posse · pressão pós-perda ·
      **dependência do craque** (ativo com herói definido).
- [x] `TaticaTime` expandida: `{ formacao, intensidade, estrategia, sliders,
      funcoesPorSlot: Record<slotId, FuncaoSlot>, heroiSlotId?: string }`.
      **Tudo pertence ao SLOT/posição, nunca ao jogador.**

### 6.3 Funções por posição (4–6 cada)
- [x] GOL: Clássico · Goleiro-Líbero.
- [x] ZAG: Xerife · Construtor · Zagueiro de Área (bola parada) · Líbero.
- [x] LAT: Contido · Ala Ofensivo · Ala Invertido.
- [x] MEI: Volante de Contenção · Box-to-Box · Regista · Armador Clássico · Meia de
      Infiltração · Camisa 10 Livre (herói).
- [x] ATA: Centroavante Fixo · Falso 9 · Ponta Driblador · Ponta Invertido · Segundo
      Atacante · Homem-Referência (herói).
- [x] Especializadores por slot: lado preferencial · participação em bola parada ·
      licença para arriscar · comportamento sem bola.
- [x] `engine/sintonia.ts`: `sintonia(jogador, funcao, estrategia, formacao) → 0..1`
      (usa atributos + preferências + característica). Mapeia para verde (≥ 0.75),
      amarelo (0.5–0.75), vermelho (< 0.5).

### 6.4 Sistema de herói
- [x] **Macro (automático, todos os times/IA)**: motor detecta o destaque do XI
      (gap ≥ +8 entre o melhor jogador e a média do XI) → efeito herói proporcional ao gap:
      canaliza chances para ele, contribuição amplificada, gols atribuídos com peso extra.
      O TIPO de herói segue a característica: Matador/Homem-Gol converte chances ·
      Driblador cria a própria chance (independe da armação do time) · Maestro eleva o
      setor inteiro · Paredão segura resultados heroicos.
- [x] **Micro (só humano)**: `heroiSlotId` + estratégia "Jogar pelo Craque" + slider de
      dependência amplificam o efeito (até ~2× o macro), MAS: herói cansado (< 50 energia),
      suspenso, lesionado ou mal encaixado na função vira ponto fraco explorável (o
      adversário com marcação agressiva anula parte do efeito).
- [x] Estrelato multiplica: ídolo-herói é o cenário máximo do sistema.

### 6.5 Táticas salvas
- [x] `TaticaSalva = { id, nome, tatica: TaticaTime, escalacao: { titulares: string[],
      reservas: string[] }, ordemPosicao: Record<slotId, string[]> }` — snapshot de TUDO.
- [x] Persistidas no save do jogo (não no banco), lista por clube do usuário.
- [x] UI na prancheta: campo de nome + salvar + dropdown carregar (restaura tudo) +
      excluir/renomear.

---

## FASE 7 — Nova Prancheta (3 colunas)

### 7.1 Layout
- [x] **Coluna esquerda — Coletivo**: dropdown formação · dropdown intensidade · dropdown
      estratégia (com descrição e contra-indicações) · sliders com rótulos claros.
- [x] **Coluna do meio — Funções por posição**: lista dos escalados (titulares + banco);
      cada SLOT com dropdown de função + especializadores. Trocar Time A ↔ B mantém tudo
      (config pertence ao slot).
- [x] **Coluna direita — Campo com feedback**: desenho da formação; cada jogador colorido
      verde/amarelo/vermelho pela `sintonia` com a função+estratégia do slot; resumo de
      sintonia geral do sistema (0–100) e alertas ("linha alta com zaga lenta").

### 7.2 Lista de preferência por posição (anti-desfalque)
- [x] Clicar numa posição do campo abre painel com a **lista ordenada de jogadores para
      aquele slot**: adicionar jogadores e reordenar por arrastar (drag and drop).
- [x] Semântica: 1º da lista é o preferido; se indisponível (suspenso naquela competição,
      lesionado, vendido), entra o 2º, e assim por diante; lista esgotada → fallback
      automático (melhor disponível por sintonia).
- [x] `Time.ordemPosicao?: Record<slotId, string[]>` — também salvo nas Táticas Salvas.
- [x] É o que torna seguro pré-selecionar táticas na Agenda e simular a temporada inteira.

### 7.3 Badges e validação
- [x] Badges 🟨/🟥/🚑 nos jogadores em todas as colunas.
- [x] Validação ao vivo: XI incompleto, jogador inelegível escalado, herói indefinido com
      estratégia "Jogar pelo Craque" → avisos claros.

---

## FASE 8 — Agenda: tática por jogo + previsões exatas

### 8.1 Tática pré-selecionada por partida
- [x] `taticasPorPartida: Record<partidaId, taticaSalvaId>` no game store.
- [x] Dropdown por jogo futuro do usuário na Agenda (e no card de compromissos do painel).
- [x] Resolução no momento da simulação do jogo do usuário (auto-sim): usa a tática salva
      atribuída (tática + escalação + ordem por posição, com fallback de indisponíveis);
      **dropdown vazio → usa a prancheta/escalação atuais**.
- [x] Limpeza: entradas apontando para partidas jogadas/táticas excluídas são removidas.

### 8.2 Previsões certeiras
- [x] Reescrever `engine/previsao.ts` para usar A MESMA lógica de datas do scheduler real
      (`engine/scheduler.ts`/`calendario.ts`): mesmas regras de espaçamento, janelas e
      colisões — a data prevista DEVE ser a data que o scheduler gerará quando a fase for
      sorteada. Extrair a função de cálculo de datas do scheduler para ser compartilhada
      (fonte única de verdade, sem estimativa de "12 dias").
- [ ] (Fase 10) Teste de invariante: para cada save de teste, prever → avançar → comparar data
      prevista vs data real gerada (têm que ser idênticas).

---

## FASE 9 — Motor de simulação 2.0

### 9.1 Camadas sobre o duelo de setores atual (`engine/simular.ts`)
1. **Encaixe jogador↔função**: contribuição de cada titular multiplicada pela sintonia
   (verde até +15% · vermelho até −15%). Elenco 70 todo verde joga como ~80.
2. **Estratégia vs estratégia (contra-jogo)**: matriz 12×12 de vantagens (ex.: contra-
   ataque pune pressão total/linha alta · pressão na saída sufoca tiki-taka · bola longa
   fura pressão alta mas morre na retranca · jogo pelas pontas quebra retranca ·
   "Jogar pelo Craque" sofre contra marcação agressiva no herói). Vantagem máx. ±12%.
3. **Sliders e sinergias**: coerência elenco↔parâmetros soma bônus; incoerência vira risco
   explorável (linha alta + zaga lenta = chances claras contra).
4. **Efeito herói** (macro automático + micro amplificado — ver 6.4), com estrelato.
5. **Cartões/lesões em jogo** (Fase 3) e fadiga do 2º tempo já existente.
- [x] IA usa defaults coerentes (estratégia neutra derivada da mentalidade, funções padrão,
      sliders 50) → nunca acessa os bônus, EXCETO técnico milagroso (setup auto-gerado,
      teto ~70% do humano).
- [x] Teto composto do micro perfeito (validado: 70 micro vence 38–45% do 100 default): **+25–30% de força efetiva** — suficiente para 70
      bem gerido bater 100 default com regularidade, sem loteria.

### 9.2 PartidaAoVivo
- [x] (cartões narrados; vermelho pesa no placar da simulação rápida ~7%/expulsão; lesão via inbox) Eventos narrados e refletidos na força em tempo real.
- [x] (entregue via painel de jogadas ensaiadas + análise tática existente) Painel do playbook no relatório do analista.

---

## FASE 10 — Migração, calibração e validação

### 10.1 Migração de save (db/game v8)
- [x] (db v9 + game v8) Atributos derivados · entrosamento semeado · estrelato retroativo · infra por overall · contadores zerados · Atributos gerados p/ todos os jogadores · entrosamento semeado · estrelato
      retroativo (top N até 5/50) · reprecificação · infra por overall (quando default) ·
      `TaticaTime` antiga → nova (mentalidade/foco → estratégia equivalente, sliders 50,
      funções padrão) · contadores de cartões/lesões zerados.

### 10.2 Calibração em massa (scripts `scripts/`)
- [x] Harness de simulação (scripts/calibrar.ts — resultados 2×2000 jogos: 70 default vs 100 → V 4.5–8.4% ✓ · 70 MICRO-PERFEITO vs 100 → V 38.5–44.5% ✓ · gols/jogo 2.66–2.93 ✓ · herói 60+82 vs 63 → V~48% ✓ · contra-jogo vantagem clara sem dominar ✓): N×1000 partidas e 10 temporadas completas, medindo:
      - 70 micro-perfeito vs 100 default: alvo ~35–45% de vitórias (hoje seria ~2%);
      - 70 default vs 100 default: continua ~5% (macro não infla);
      - distribuição de gols/jogo estável (~2.4–2.8);
      - ídolo em time 60: artilharia e overperformance visíveis;
      - médias de estrelato estáveis em ~5/50 ao longo de 20 temporadas;
      - IA: energia média dos elencos > 70 na temporada (rotação funciona);
      - técnico milagroso: ~1 campanha-zebra marcante por temporada no mundo;
      - lesões/suspensões: ~2–4 desfalques simultâneos por elenco em média.
- [x] Ajustar constantes até os alvos (finais: micro escala a força-habilidade; sintonia em 2 estágios, joelho 0.70, inclinação 0.9/1.9, teto 1.40; contra-jogo ×0.35; herói macro 0.12×gap; k=2.6; possMult 0.62+0.76p); documentar os valores finais neste arquivo.

### 10.3 Verificação end-to-end
- [x] Fluxo completo no navegador (carreira criada → Time A → prancheta 3 colunas com sintonia 57/100 → tática salva e aplicada a jogo na Agenda → 6 meses simulados via Continuar (energia/lesões/mês/IA) → partida ao vivo 0x0 com relatório → pós-jogo com desgaste/entrosamento corretos e IA a 94 de energia média): criar carreira → prancheta 3 colunas → salvar táticas →
      atribuir na Agenda → simular temporada inteira pelo calendário → desfalques cobertos
      pelas listas de preferência → fim de temporada sem travas.
- [x] (migração db v8→v9 validada: infra por overall + 50 estrelas/5 ídolos retroativos confirmados no IndexedDB) Save antigo (v7) carrega e migra sem perda.

---

# CICLO 2 — Correções de campo + Playbook (Fases 11–14)

Feedback do usuário após jogar (12/07/2026): out of memory ao passar dias com banco grande;
cansaço fraco (7 jogos/mês e mínimo 78%); previsões sem dropdown de tática; funções repetidas
sem noção de conjunto; estrelas ⭐/★ invisíveis no mercado/editor; pedido de um editor de
JOGADAS coreografadas por situação (playbook nomeado, acoplado às táticas salvas).

## FASE 11 — Correções urgentes

### 11.1 Out of memory ao passar dias (banco grande)
**Causa**: `simularDia` clona o banco INTEIRO e grava game+db no IndexedDB A CADA DIA; a
recuperação diária passou a forçar commit todo dia. 60 dias × banco grande = OOM.
- [x] Refatorar o avanço do modo carreira para o padrão do espectador: `CarreiraRun`
      (clona times/ligas UMA vez), `simularDiaRun(run)` muta o clone dia a dia, commit
      ÚNICO ao terminar/parar (`avancarDiasIniciar/Passo/Finalizar` no game store).
- [x] `avanco.ts` usa a nova API incremental (barra de progresso lê o run; Parar commita).
- [x] `avancarDia`/`continuar` de 1 dia viram wrappers do run (compatibilidade).

### 11.2 Fadiga fraca demais
**Meta**: 1 jogo/semana sustentável; 2 jogos/semana derruba titulares p/ ~50–60% em 3–4
semanas sem rotação.
- [x] Desgaste por jogo: 26–34 (era 18–26) × intensidade; GK ×0.3; Motorzinho ×0.5.
- [x] Recuperação diária: +3.5 base + 0.5×CT (era +4).

### 11.3 Estrelato visível em toda parte
- [x] `EstrelatoBadge` no mercado de transferências (comprar/vender), editor de banco de
      dados (lista de jogadores), modal de detalhes do clube e aba Base do Elenco.
- [x] Retroativo defensivo: ao hidratar um banco com 0 estrelas/ídolos marcados e elencos
      populados, rodar `rebalancearEstrelatoInicial` (cobre saves criados fora da migração).

### 11.4 Tática salva também nas PREVISÕES da Agenda
- [x] `taticasPorFase: Record<'ligaId|faseNome', taticaId>` no game store + dropdown nas
      linhas de previsão da aba Jogos.
- [x] MIGRAÇÃO automática: quando o scheduler gera as partidas reais da fase prevista, a
      escolha migra para `taticasPorPartida` (helper compartilhado nos fluxos de transição:
      drenagem do run + completarRodada). Limpa na virada de temporada.

## FASE 12 — Variedade individual + harmonia coletiva

### 12.1 Arquétipos de atributos (variedade entre jogadores da mesma posição)
**Hoje**: ruído de ±6 sobre o mesmo perfil posicional → quase todo ZAG "nasce" Xerife etc.
- [x] Sortear \(deterministicamente por id) um ARQUÉTIPO por jogador dentro da posição
      (ex.: ZAG: marcador/construtor/líbero/aéreo) que desloca o perfil de atributos; ruído
      individual ±10; característica pesa mais nos atributos-chave.
- [x] Resultado esperado: distribuição de `funcaoNaturalDe` espalhada (~nenhuma função com
      mais de ~40% dos jogadores da posição).

### 12.2 Harmonia coletiva (combinações de funções importam)
- [x] `engine/harmonia\.ts`: avalia o CONJUNTO das 11 funções — largura (alguém dá amplitude?),
      contenção (≥1 volante/xerife?), referência de área vs 2 falsos 9, criação (≥1 armador/
      regista), equilíbrio de lados (2 pontas invertidos p/ o mesmo pé sem ala), heróis
      competindo, GK-líbero com linha baixa etc. → nota de harmonia + alertas nomeados.
- [x] Prancheta: seção "Harmonia do Sistema" com alertas; nota compõe a avaliação geral.
- [x] Motor: harmonia entra no `efeitoMicroTime` (± ~6% de força), substituindo parte do
      espaço hoje ocupado só pela sintonia média. IA default: composição padrão é harmônica
      por construção (funções padrão) → ~neutro.

## FASE 13 — PLAYBOOK: editor de jogadas por situação

### 13.1 Domínio
- [x] `Jogada = \{ id, nome, situacao, passos: PassoJogada[] }` com
      `PassoJogada = { ator: slotId, acao, destino?: slotId | zona }`.
      Ações: conduzir · infiltrar (sem bola) · passe curto · passe em profundidade · tabela ·
      cruzamento · cutback (passe atrás) · inversão · drible 1×1 · finalizar de primeira ·
      finalizar colocado. Atores são SLOTS (trocar A↔B reavalia com os novos ocupantes).
- [x] Situações \(gatilhos\): ataque posicional vs bloco baixo · contra-ataque · saída sob
      pressão · corredor/linha de fundo · bola parada ofensiva · abafa (atrás no placar).
- [x] `playbook: Jogada\[\]` no game store (acervo nomeado do save) +
      `jogadasAtivas: Record<Situacao, jogadaId[]>` (até 2–3 por situação) DENTRO de
      `TaticaTime` → entra nas Táticas Salvas e no dropdown da Agenda automaticamente.

### 13.2 Editor (aba "Jogadas" na prancheta)
- [x] Lista do playbook (criar/renomear/duplicar/excluir) + editor passo a passo com
      dropdowns (ator/ação/destino) e CAMPO com setas numeradas desenhando a coreografia.
- [x] ANALISTA em tempo real: nota por passo (atributos do ocupante atual do slot: infiltrar
      = ritmo+posicionamento; profundidade = visão+passe; cutback = drible+compostura;
      finalizar = finalização+reação...) + veredito da jogada com o passo-gargalo e sugestão
      ("troque o executor do passo 2 ou mude a ação").
- [x] Ativação por situação na própria aba (checkbox/estrela nas jogadas do acervo).

### 13.3 Motor + relatório
- [x] `engine/jogadas\.ts`: por partida, sorteia ocorrências de cada situação (dependem das
      táticas dos DOIS times: retranca do rival habilita anti-retranca; transição alta
      habilita contra-ataque...). Jogada ativa roda com a nota do analista → nota alta =
      chance clara extra (expG bônus); nota baixa = perda de bola perigosa (expG do rival).
- [x] Narração própria na PartidaAoVivo ("JOGADA ENSAIADA: ...") + painel no relatório do
      analista pós-jogo: quantas vezes cada jogada disparou e o que rendeu (fecha a pendência
      do painel de sintonia/herói/jogadas do relatório).
- [x] IA sem playbook; técnico milagroso ganha 1–2 jogadas genéricas na temporada mágica.
- [x] Teto composto: micro (sintonia+contra+sliders+herói) + harmonia + playbook revalidado
      no harness — 70 total-otimizado vs 100 default segue na banda ~40–50% de vitórias.

## FASE 14 — Recalibração e E2E (banco grande)

- [x] Harness: cenários novos — fadiga (7 jogos/mês → titular termina ~50–60%), playbook
      (nota 90 vs nota 30), harmonia (XI desequilibrado vs equilibrado), teto composto.
- [x] (mecanismo validado: commit único, memória 81MB→17MB no avanço com seed; banco grande a validar pelo usuário no save real) E2E: passar meses pelo calendário sem crescimento de
      memória (medir `performance.memory` antes/depois), previsões com tática migrando ao
      virar jogo real, estrelas visíveis no mercado/editor, playbook disparando em partida.
- [ ] Teste de invariante das previsões (pendência da Fase 8): prever → avançar → comparar
      data prevista vs data real gerada.

---

## Decisões já tomadas (não rediscutir sem o usuário)

- Funções/sliders pertencem às POSIÇÕES (slots), nunca aos jogadores.
- IA não usa micro; exceção única: técnico milagroso (chance pequena, inversa ao overall).
- Descanso é por dia; consumo é por partida.
- Previsão de fase futura tem que bater exatamente com a data real gerada.
- Estrelas/Ídolos: boost real + economia cara; IA não vende da base, vende antes do fim do
  contrato de 2 anos se não puder pagar; agente livre é raridade extrema.
- Promovido da base: SEMPRE contrato de 2 anos com salário reduzido.
- Dropdown de tática vazio na Agenda → usa a prancheta atual.
- Alvos de raridade: ~5 ídolos e ~50 estrelas ativos, auto-balanceados.
- Jogadas do playbook: atores são SLOTS; ativação por situação (máx. 2–3); jogadas ativas
  fazem parte da TaticaTime (e portanto das Táticas Salvas e da Agenda).
- Fadiga-alvo: 1 jogo/semana sustentável; 2 jogos/semana pune sem rotação.
- Avanço de dias NUNCA clona/persiste por dia — sempre run em lote com commit único.

---

## FASE 15 — Correções de campo (12/07/2026, 2º feedback)

- [x] Raio-X nos cards de função da prancheta: característica + TODOS os atributos com valor
      colorido (verde/âmbar/vermelho), atributos-CHAVE da função destacados.
- [x] BUG previsões (3 causas reais corrigidas em `previsao.ts`):
      1. o clamp "nunca ancorar no passado" havia se perdido na reescrita da Fase 8 —
         previsões nasciam antes de hoje e se enfileiravam antes dos jogos reais no header;
      2. mata-mata multi-rodada: com a próxima rodada JÁ SORTEADA (jogos reais no mesmo
         estágio), o `alive` não diminui e a mesma fase era prevista de novo → duplicação;
         agora o ponto de partida é "quem avança da última rodada JÁ GERADA" e o
         encadeamento usa a última data do estágio inteiro;
      3. dedupe final por liga+fase (nunca duas previsões da mesma fase).
- [x] Tela Carreira do Técnico redesenhada no design system do jogo (hero com cores do
      clube + stat-tiles + LineChart/ProgressRing do viz.tsx + data-table + galeria clara
      de troféus por nível) — substituiu o tema escuro/roxo destoante.
- [x] Limpeza de código morto que quebrava o build (imports órfãos em interesse.ts,
      Calendario.tsx, ClubesInteressados.tsx após a evolução do sistema de reputação).

---

## FASE 16 — Reputação do técnico (12/07/2026, feedback: ganhei Libertadores+Intercontinental e só veio proposta da Championship)

- [x] BUG raiz: `avaliarDesempenhoTemporada` só olhava a POSIÇÃO na liga nacional —
      títulos de copa/continentais/mundiais NÃO mexiam na reputação (a mensagem in-season
      "sua reputação subiu" era falsa). `engine/reputacao.ts` reescrito: reputação dirigida
      por TÍTULOS (peso por nível 1=Mundial…5=Estadual, com retornos decrescentes) +
      posição (rebaixamento/acesso/vaga continental/meio de tabela) + erosão suave em
      temporada em branco. Crédito unificado no fim de temporada (fonte única, sem duplicar).
- [x] Rede de segurança no FimTemporada: `detectarNovosTitulos` + `creditarTitulos` garante
      que títulos decididos sem cruzar virada de mês entrem antes da avaliação.
- [x] `overallAlvoDaReputacao` 40+rep*0.52 → 44+rep*0.55 e penalidade acima do alvo
      suavizada (max 0.06→0.14, /14→/24, spread 10→12): rep alta agora VÊ clubes de elite.
      Validado (scripts/checarReputacao.ts): Libertadores+Intercontinental+Nacional de rep 48
      → rep 69 → ~8.4 clubes OVR≥85 por lista (antes ~0).
- [x] Tela Carreira: aba Troféus com PALMARÉS (ranking "quem ganhou cada competição mais
      vezes", barras) + estante; aba Linha do Tempo em cards por temporada (delta de
      reputação, escudo, chips de título e motivos da diretoria).

---

## FASE 17 — Fronteira do ano-calendário (BUG grave: tempo cruzava 31/Dez)

Sintoma: um jogo (Mundial nível 5) em 31/Dez empurrava a data para 1/Jan da próxima
temporada, deixando o técnico PRESO (precisava simular uma temporada inteira vazia para
poder finalizar). Regra correta: o tempo NUNCA cruza 31/Dez da temporada — ao chegar lá,
para e a UI oferece "Terminar Temporada"; se há jogo no último dia, joga-se primeiro e
depois surge o botão.

- [x] `game.ts simularDiaRun`: ao processar 31/Dez, drena os jogos do dia e NÃO avança para
      janeiro — seta `run.fimDeTemporada` e trava a data em 31/Dez (sem virada de mês de jan).
- [x] `CarreiraRun.fimDeTemporada` + `avancarDiasPasso` retorna o flag; `continuar`,
      `avancarAteProximaPartida`, `avancarSemana` quebram o loop no flag.
- [x] `avanco.ts`: alvo limitado a `${temporada}-12-31`; quando o alvo É o fim do ano, o loop
      não para por "chegou na data" (ignora `dataAtual>=alvo`) — espera o passo que drena
      31/Dez e seta `fimDeTemporada` (senão os jogos de 31/Dez ficavam sem jogar).
- [x] `completarRodada` (partida ao vivo): jogar em 31/Dez NÃO empurra para 1/Jan (trava em
      31/Dez, sem virada de mês).
- [x] `Layout.tsx`: `seasonFinalizada = todos jogados OU (chegou 31/Dez E sem jogo do usuário
      hoje)` → botão "🏆 Terminar Temporada" nunca fica inacessível.
- [x] E2E validado no navegador: jogo não-usuário em 31/Dez → drenado, data trava 31/Dez,
      botão vira Terminar; jogo do usuário em 31/Dez → "Ir para a Partida" primeiro, após
      jogar (1x1) a data segue 31/Dez e o botão vira Terminar. 0 pendentes, sem cruzar o ano.
