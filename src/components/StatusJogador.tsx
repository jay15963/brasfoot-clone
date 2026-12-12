import type { Jogador, Liga } from '../types/domain';
import { ESTRELATO_INFO } from '../types/domain';
import { formatDataLonga } from '../lib/format';

/**
 * Badge de ESTRELATO: ★ amarela (Estrela) ou ★ vermelha (Ídolo). Nada para jogador comum.
 */
export function EstrelatoBadge({ j }: { j: Pick<Jogador, 'estrelato'> }) {
  if (!j.estrelato) return null;
  const info = ESTRELATO_INFO[j.estrelato];
  return (
    <span
      title={`${info.label}: ${info.descricao}`}
      style={{ color: info.cor, fontWeight: 900, marginLeft: 3, textShadow: '0 0 4px rgba(0,0,0,0.15)' }}
    >
      {info.icone}
    </span>
  );
}

/**
 * Badge de BILÍNGUE 🗣️: o jogador tem (ou terá) nível para superar a barreira da língua —
 * a imunidade à penalidade de internacionalização começa aos 80 e é total aos 85 de overall.
 * A flag acende pelo POTENCIAL (≥ 80): informa que ele vai chegar lá, mesmo abaixo hoje.
 */
export function BilingueBadge({ j }: { j: Pick<Jogador, 'habilidade' | 'potencial'> }) {
  if ((j.potencial ?? j.habilidade) < 80) return null;
  const ja = j.habilidade >= 85;
  const caminho = !ja && j.habilidade < 80;
  return (
    <span
      title={
        ja
          ? 'Bilíngue: grande profissional — não sente a penalidade de internacionalização.'
          : caminho
            ? 'Caminho de bilíngue: tem potencial para alcançar o nível internacional (80+).'
            : 'Quase bilíngue: a barreira da língua já pesa pouco (imunidade total aos 85).'
      }
      style={{ marginLeft: 3, fontSize: '0.72rem', opacity: ja ? 1 : 0.55, cursor: 'help' }}
    >
      🗣️
    </span>
  );
}

const TIPO_LESAO_LABEL: Record<string, string> = { leve: 'leve', media: 'média', grave: 'GRAVE' };

/**
 * Badges de disponibilidade do jogador: 🚑 lesionado (com retorno), 🟥 suspenso (com nº de
 * jogos e competição) e 🟨 pendurado (2 amarelos na competição). Usado em Elenco, Prancheta
 * e relatórios. Não renderiza nada se o jogador está 100% disponível.
 */
export function StatusJogador({ j, ligas, dataAtual }: { j: Jogador; ligas: Liga[]; dataAtual: string }) {
  const badges: React.ReactNode[] = [];

  if (j.lesao && j.lesao.retornaEm > dataAtual) {
    badges.push(
      <span
        key="lesao"
        className="badge-status lesao"
        title={`Lesão ${TIPO_LESAO_LABEL[j.lesao.tipo]}: ${j.lesao.descricao} — retorna em ${formatDataLonga(j.lesao.retornaEm)}`}
      >
        🚑
      </span>,
    );
  }

  // ✈️ Convocado: bloqueado para o CLUBE até a data (jogo pela seleção + 7 dias de logística).
  if (j.convocadoAte && j.convocadoAte > dataAtual) {
    badges.push(
      <span
        key="convocado"
        className="badge-status convocado"
        title={`Convocado pela seleção — indisponível para o clube até ${formatDataLonga(j.convocadoAte)} (viagem e recuperação).`}
      >
        ✈️
      </span>,
    );
  }

  const nomeLiga = (id: string) => ligas.find((l) => l.id === id)?.nome ?? 'competição';
  for (const [ligaId, c] of Object.entries(j.cartoesLiga ?? {})) {
    if (c.suspensoJogos > 0) {
      badges.push(
        <span key={`susp-${ligaId}`} className="badge-status suspenso" title={`Suspenso por ${c.suspensoJogos} jogo(s) — ${nomeLiga(ligaId)}`}>
          🟥{c.suspensoJogos > 1 ? `×${c.suspensoJogos}` : ''}
        </span>,
      );
    } else if (c.amarelos >= 2) {
      badges.push(
        <span key={`pend-${ligaId}`} className="badge-status pendurado" title={`Pendurado (${c.amarelos} amarelos) — ${nomeLiga(ligaId)}`}>
          🟨
        </span>,
      );
    }
  }

  if (badges.length === 0) return null;
  return <span className="status-jogador" style={{ display: 'inline-flex', gap: 2, marginLeft: 4, fontSize: '0.72rem' }}>{badges}</span>;
}
