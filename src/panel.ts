import {
  TIPO_LABEL,
  deadlineInfo,
  formatCargos,
  formatDate,
  formatEscolaridade,
  formatLocalName,
  formatNumber,
  formatVagas,
} from './format';
import type { Concurso, Local } from './types';

export type SortKey = 'prazo' | 'salario' | 'vagas';

function sortContests(concursos: Concurso[], sortKey: SortKey): Concurso[] {
  const copia = [...concursos];
  copia.sort((a, b) => {
    if (sortKey === 'salario') {
      return (b.salario_max ?? -1) - (a.salario_max ?? -1) || a.concurso.localeCompare(b.concurso, 'pt-BR');
    }
    if (sortKey === 'vagas') {
      return (b.vagas ?? -1) - (a.vagas ?? -1) || a.concurso.localeCompare(b.concurso, 'pt-BR');
    }
    return (
      a.data_inscricao_limite.localeCompare(b.data_inscricao_limite) ||
      a.concurso.localeCompare(b.concurso, 'pt-BR')
    );
  });
  return copia;
}

function buildContestCard(concurso: Concurso): HTMLElement {
  const card = document.createElement('article');
  card.className = 'contest-card';

  const head = document.createElement('div');
  head.className = 'contest-head';

  const title = document.createElement('h3');
  title.textContent = concurso.concurso;
  head.append(title);

  const prazo = deadlineInfo(concurso.data_inscricao_limite);
  const badge = document.createElement('span');
  badge.className = `deadline deadline-${prazo.tone}`;
  badge.textContent = prazo.label;
  head.append(badge);

  const meta = document.createElement('div');
  meta.className = 'contest-meta';

  const vagas = document.createElement('span');
  vagas.className = 'meta-pill';
  vagas.textContent = formatVagas(concurso.vagas);
  meta.append(vagas);

  if (concurso.salario_max !== null) {
    const salario = document.createElement('span');
    salario.className = 'meta-pill meta-salary';
    salario.textContent = `Até ${new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }).format(concurso.salario_max)}`;
    meta.append(salario);
  }

  const cargos = document.createElement('p');
  cargos.className = 'contest-cargos';
  cargos.textContent = `Cargos: ${formatCargos(concurso.cargos)}`;
  if (concurso.cargos.length > 3) cargos.title = concurso.cargos.join(', ');

  const details = document.createElement('div');
  details.className = 'contest-details';

  const escolaridade = document.createElement('span');
  escolaridade.className = 'detail-chip';
  escolaridade.textContent = formatEscolaridade(concurso.escolaridade);
  details.append(escolaridade);

  if (concurso.organizadora) {
    const banca = document.createElement('span');
    banca.className = 'detail-muted';
    banca.textContent = `Banca: ${concurso.organizadora}`;
    details.append(banca);
  }

  const datas = document.createElement('span');
  datas.className = 'detail-muted';
  datas.textContent = concurso.data_inscricao_inicio
    ? `Inscrições: ${formatDate(concurso.data_inscricao_inicio)} a ${formatDate(
        concurso.data_inscricao_limite,
      )}`
    : `Inscrições até ${formatDate(concurso.data_inscricao_limite)}`;
  details.append(datas);

  const footer = document.createElement('div');
  footer.className = 'contest-footer';

  const link = document.createElement('a');
  link.className = 'contest-link';
  link.href = concurso.link;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = 'Ver notícia no PCI ↗';
  footer.append(link);

  card.append(head, meta, cargos, details, footer);
  return card;
}

export function renderPanel(panel: HTMLElement, local: Local, sortKey: SortKey): void {
  const eyebrow = panel.querySelector<HTMLElement>('#panel-eyebrow');
  const title = panel.querySelector<HTMLElement>('#panel-title');
  const subtitle = panel.querySelector<HTMLElement>('#panel-subtitle');
  const list = panel.querySelector<HTMLElement>('#panel-list');
  if (!eyebrow || !title || !subtitle || !list) return;

  const dot = document.createElement('span');
  dot.className = `dot dot-${local.tipo}`;
  dot.setAttribute('aria-hidden', 'true');
  eyebrow.replaceChildren(dot, document.createTextNode(TIPO_LABEL[local.tipo]));

  title.textContent = formatLocalName(local.nome, local.uf, local.tipo);

  const total = local.concursos.length;
  const abrangencia = local.tipo === 'nacional' ? ' · marcador em Brasília/DF' : '';
  subtitle.textContent = `${formatNumber(total)} ${
    total === 1 ? 'concurso com inscrições abertas' : 'concursos com inscrições abertas'
  }${abrangencia}`;

  list.replaceChildren(...sortContests(local.concursos, sortKey).map(buildContestCard));
  panel.hidden = false;
  panel.scrollTop = 0;
}
