import { useNavigate } from 'react-router-dom';

/** Tutorial do jogo — foco na ECONOMIA do modo carreira e nas boas práticas de gestão. */
export function Tutorial() {
  const navigate = useNavigate();

  return (
    <div style={{ maxWidth: 900, margin: '0 auto' }}>
      <style>{`
        .tut-section { margin-bottom: 1rem; }
        .tut-section h2 { display: flex; align-items: center; gap: 0.5rem; }
        .tut-section p, .tut-section li { font-size: 0.88rem; line-height: 1.55; color: var(--text-secondary); }
        .tut-section ul { margin: 0.4rem 0 0.4rem 1.1rem; padding: 0; }
        .tut-table td { font-size: 0.84rem; }
        .tut-table td:first-child { font-weight: 700; white-space: nowrap; }
        .tut-good { border-left: 4px solid var(--success); }
        .tut-bad { border-left: 4px solid var(--danger); }
        .tut-kbd { background: var(--surface-3); border: 1px solid var(--border); border-radius: 5px; padding: 0.05rem 0.45rem; font-weight: 700; font-size: 0.78rem; }
      `}</style>

      <div className="page-title-row">
        <h1>📖 Tutorial — Como jogar</h1>
        <button className="secondary" onClick={() => navigate(-1)}>← Voltar</button>
      </div>

      <div className="card tut-section">
        <h2>⏱️ Como o tempo passa</h2>
        <p>
          Use o botão <span className="tut-kbd">Continuar</span> no topo para avançar os dias — o jogo para automaticamente
          nos <b>dias de jogo do seu time</b>. Quando aparecer <span className="tut-kbd">▶ Ir para a Partida</span> (verde), é dia de jogo!
        </p>
        <ul>
          <li>Na <b>virada de cada mês</b> a economia roda para TODOS os clubes: salários e custeios são pagos, TV/patrocínio/produtos entram, e você recebe o <b>relatório financeiro mensal</b> na Caixa de Entrada.</li>
          <li>A <b>bilheteria</b> entra na hora, a cada jogo em casa.</li>
          <li>Os jovens da base <b>evoluem todo mês</b>; os clubes da IA também administram elencos e finanças.</li>
        </ul>
      </div>

      <div className="card tut-section">
        <h2>💵 Receitas — de onde vem o dinheiro</h2>
        <div style={{ overflowX: 'auto' }}>
        <table className="tut-table">
          <tbody>
            <tr><td>🎟️ Bilheteria</td><td>A cada jogo em casa: capacidade do estádio × ocupação (divisão, moral do elenco) × preço do ingresso. <b>Estádio maior = mais renda.</b></td></tr>
            <tr><td>📺 Cota de TV</td><td>Mensal, pela sua melhor divisão: 1ª divisão paga MUITO mais que a 2ª/3ª. Cair de divisão derruba a receita — e subir multiplica.</td></tr>
            <tr><td>🤝 Patrocínio</td><td>Contrato master mensal, renegociado a cada temporada conforme a força do clube e a divisão.</td></tr>
            <tr><td>👕 Produtos</td><td>Licenciamento mensal — cresce com o prestígio (overall) e a torcida do clube.</td></tr>
            <tr><td>🏆 Premiação</td><td>Paga ao fim de cada competição, conforme a posição final (configurável no Editor).</td></tr>
            <tr><td>🔁 Vendas</td><td>Transferências de jogadores e de <b>promessas da base</b> — muitas vezes a maior receita de um clube pequeno.</td></tr>
          </tbody>
        </table>
        </div>
      </div>

      <div className="card tut-section">
        <h2>💸 Despesas — para onde o dinheiro vai</h2>
        <div style={{ overflowX: 'auto' }}>
        <table className="tut-table">
          <tbody>
            <tr><td>🧾 Salários</td><td>A folha do elenco (+ base), paga todo mês. É de longe a maior despesa — jogadores de overall alto custam caro <b>todo mês</b>.</td></tr>
            <tr><td>👔 Treinador</td><td>Comissão técnica: ~6% da folha.</td></tr>
            <tr><td>🏟️ Estádio</td><td>Manutenção mensal proporcional à capacidade.</td></tr>
            <tr><td>🌱 Base e 🏋️ CT</td><td>Custeio mensal pelo nível das instalações (nível 5 é caro — só para clubes ricos).</td></tr>
            <tr><td>🛒 Compras</td><td>Transferências de entrada e luvas de renovação de contrato.</td></tr>
          </tbody>
        </table>
        </div>
        <p>Acompanhe tudo em <b>Finanças</b>: a coluna “Projeção/mês” mostra o fluxo esperado e o “Resultado Mensal” diz se você está operando no azul ou no vermelho.</p>
      </div>

      <div className="card tut-section">
        <h2>🏗️ Instalações e Estádio</h2>
        <ul>
          <li><b>Centro de Treinamento</b>: acelera a evolução anual dos jogadores jovens do profissional (até 23 anos) e segura o declínio dos veteranos.</li>
          <li><b>Categorias de Base</b>: academias melhores revelam jovens com <b>potencial mais alto</b>, com mais frequência, e os desenvolvem mais rápido.</li>
          <li><b>Estádio</b>: amplie a capacidade em Finanças → Instalações. Mais lugares = mais bilheteria (mas mais manutenção). Expanda quando a ocupação estiver alta.</li>
          <li>Obras custam caro e levam semanas/meses — o dinheiro sai na hora e o benefício vem depois. Não inicie obras com o caixa apertado.</li>
        </ul>
      </div>

      <div className="card tut-section">
        <h2>🌱 Categorias de Base — a mina de ouro</h2>
        <ul>
          <li>Em <b>Elenco → Base</b> você vê os jovens: habilidade atual, <b>potencial</b> (teto) e a barra de progresso.</li>
          <li>💎 = grande promessa (potencial 80+). Olheiros de outros clubes fazem propostas por elas mesmo sem você listar.</li>
          <li>Estratégias: <b>promover</b> (elenco barato e de qualidade), <b>vender</b> a promessa por milhões (salva o caixa), ou <b>segurar</b> até o valor subir com o desenvolvimento.</li>
          <li>Jovens saem da base aos 20 anos — promova ou venda antes disso.</li>
        </ul>
      </div>

      <div className="card tut-section">
        <h2>⚽ Elenco, características e formação</h2>
        <ul>
          <li>Todo jogador tem uma <b>característica</b> (estilo Brasfoot): Matador e Homem-Gol turbinam o ataque, Muralha/Paredão a defesa, Maestro o meio-campo, Líder segura a moral, Motorzinho gasta menos energia…</li>
          <li>Todo jogador tem uma <b>formação preferida</b> — jogando nela (símbolo ▲ verde no Elenco), ele ganha bônus de overall na partida. Monte a tática combinando o máximo de preferências.</li>
          <li>Cuide de <b>energia</b> (rotação em calendário cheio), <b>moral</b> e <b>química</b> (escalações estáveis).</li>
        </ul>
      </div>

      <div className="card tut-section">
        <h2>⚡ Energia, Físico e Moral — quando afetam a vitória</h2>
        <p>
          <b>Físico e Energia são a mesma coisa</b> (a coluna “Físico” do Elenco mostra a energia atual).
          O rendimento do jogador na partida é o overall multiplicado por três fatores:
        </p>
        <div style={{ overflowX: 'auto' }}>
        <table className="tut-table">
          <tbody>
            <tr><td>⚡ Energia</td><td><b>Penalidade progressiva desde os 99%</b> — cada ponto perdido já custa rendimento, e a queda ACELERA com o cansaço: 90% ≈ −3% · 80% ≈ −6% · 70% ≈ −9% · 50% ≈ −16% · 30% ≈ −25% de rendimento. Não existe “zona segura”.</td></tr>
            <tr><td>😊 Moral</td><td>Vai de −8% (moral 0) a +5% (moral 100). Vitórias sobem, derrotas derrubam — <i>Líder</i> no elenco corta a queda pela metade.</td></tr>
            <tr><td>🧩 Química</td><td>Entrosamento do time: escalações estáveis sobem a química; mudar demais o XI de um jogo para o outro derruba.</td></tr>
          </tbody>
        </table>
        </div>
        <ul>
          <li><b>Pós-jogo</b>: cada titular perde ~6–10 de energia (Intensidade <i>Intensa</i> gasta ×1.6; <i>Cadenciado</i> ×0.7; <i>Motorzinho</i> gasta metade). Quem fica no banco recupera +18.</li>
          <li><b>Dentro da partida</b> a fadiga também conta: no 2º tempo a energia cai conforme a intensidade — time <i>Intenso</i> começa forte e murcha no fim.</li>
          <li>🔁 <b>Substituições automáticas no intervalo</b> (até 3 por time): sai quem rende menos no 2º tempo (cansado ou fraco), entra o melhor do banco descansado. Quem entra pode marcar — e gasta menos energia que um titular.</li>
          <li>Use o <b>Auto-escalar Misto</b> em maratonas de jogos: ele poupa automaticamente quem está no limite. Dois jogos seguidos com o mesmo XI = segundo jogo com ~15% a menos de rendimento.</li>
        </ul>
      </div>

      <div className="card tut-section">
        <h2>🤖 O mercado vivo (os clubes da IA jogam de verdade)</h2>
        <ul>
          <li>Todo mês os clubes da IA <b>listam jogadores à venda</b> — aparecem no Mercado (filtro “À Venda”) e ficam listados por <b>semanas ou meses</b>: você tem tempo de cobrir a oferta antes de outro clube.</li>
          <li>Clubes ricos têm <b>ambição</b>: compram reforços que elevam o elenco (pagando ágio por quem não está listado), investem em CT, base e estádio. Dinheiro de títulos vira time mais forte.</li>
          <li>💸 <b>Balanço de fim de temporada</b>: clube com folha de gigante que termina na metade de baixo da tabela entra em crise — perde <b>12% a 25% do caixa</b> e o craque pode forçar a saída. É assim que a elite gira entre as décadas: mal geridos despencam, bem geridos emergem.</li>
          <li>O <b>overall do clube é fixo</b> (a identidade definida no banco de dados) — o que evolui é a <b>Força do elenco</b> (média dos 11 melhores, exibida no Painel e no modal do clube): contratações, crises e a base mudam a força real dos rivais ao longo dos anos, e é ela que vale em campo e nas receitas.</li>
        </ul>
      </div>

      <div className="card tut-section tut-good">
        <h2>✅ Boas práticas — mantendo o caixa verde</h2>
        <ul>
          <li><b>Folha ≤ Orçamento Salarial</b> (Finanças): se os salários passarem do teto sugerido, o resultado mensal fica negativo e o caixa derrete.</li>
          <li><b>Olhe o “Resultado Mensal (projeção)”</b> antes de contratar: um craque de $1M/mês custa $12M por temporada — dá pra pagar?</li>
          <li><b>Venda reservas caros</b>: jogador bom que não joga é salário jogado fora. Liste-o no Mercado.</li>
          <li><b>Invista cedo na base</b>: nível 2–3 de academia se paga com UMA venda de promessa.</li>
          <li><b>Expanda o estádio com sobra de caixa</b> — bilheteria é receita permanente.</li>
          <li><b>Premiações e acesso</b>: subir de divisão multiplica TV e patrocínio. Brigar por título/acesso é a melhor jogada financeira.</li>
          <li>Recebeu o aviso “<i>diretoria preocupada</i>”? Aja no mesmo mês: venda alguém, promova jovens baratos, cancele planos de compra.</li>
        </ul>
      </div>

      <div className="card tut-section tut-bad">
        <h2>⚠️ Como os clubes quebram</h2>
        <ul>
          <li>Saldo negativo → todo mês a IA (e você) precisa <b>vender jogadores para se salvar</b> — inclusive promessas e titulares.</li>
          <li>Clube que vende os melhores fica fraco → cai de divisão → recebe menos TV → vende mais… é a espiral da falência. Times da elite podem despencar e times de base forte podem emergir.</li>
          <li>Rebaixamento com folha de 1ª divisão é a receita clássica do colapso: corte salários IMEDIATAMENTE ao cair.</li>
        </ul>
      </div>

      <div className="card tut-section">
        <h2>🗺️ Onde fica cada coisa</h2>
        <ul>
          <li><b>Painel</b>: visão geral, próxima partida, tabela e atalhos.</li>
          <li><b>Caixa de Entrada</b>: resultados, relatórios financeiros, propostas, avisos da diretoria.</li>
          <li><b>Elenco</b>: Jogadores (escala/valores) · Táticas (campo, instruções) · Base (jovens).</li>
          <li><b>Transferências</b>: comprar, vender, propostas recebidas e movimentações do mercado.</li>
          <li><b>Finanças</b>: receitas × despesas, orçamentos, instalações, estádio e patrocinador.</li>
          <li><b>Competições / Agenda / Ranking / Histórico</b>: tabelas, calendário e a história do seu mundo.</li>
        </ul>
        <div className="flex wrap" style={{ marginTop: '0.75rem' }}>
          <button onClick={() => navigate('/')}>🏠 Menu Principal</button>
          <button className="secondary" onClick={() => navigate('/financas')}>💵 Abrir Finanças</button>
        </div>
      </div>
    </div>
  );
}
