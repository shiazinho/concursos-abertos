import {
  TIPO_LABEL,
  UF_NOME,
  deadlineInfo,
  formatCargos,
  formatDate,
  formatEscolaridade,
  formatLocalName,
  formatNumber,
  formatVagas,
} from './format';
import type { Concurso, Local, TipoLocal } from './types';

export type SortKey = 'prazo' | 'salario' | 'vagas';

/** Concurso com o local de origem, usado quando a lista agrega vários locais. */
interface ContestEntry {
  concurso: Concurso;
  contexto: string | null;
}

function compareContests(a: Concurso, b: Concurso, sortKey: SortKey): number {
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
}

function sortContests(concursos: Concurso[], sortKey: SortKey): ContestEntry[] {
  return [...concursos]
    .sort((a, b) => compareContests(a, b, sortKey))
    .map((concurso) => ({ concurso, contexto: null }));
}

function buildContestCard({ concurso, contexto }: ContestEntry): HTMLElement {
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

  if (contexto) {
    const origem = document.createElement('span');
    origem.className = 'detail-chip local-chip';
    origem.textContent = contexto;
    details.append(origem);
  }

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

interface PanelParts {
  eyebrow: HTMLElement;
  title: HTMLElement;
  subtitle: HTMLElement;
  list: HTMLElement;
}

function panelParts(panel: HTMLElement): PanelParts | null {
  const eyebrow = panel.querySelector<HTMLElement>('#panel-eyebrow');
  const title = panel.querySelector<HTMLElement>('#panel-title');
  const subtitle = panel.querySelector<HTMLElement>('#panel-subtitle');
  const list = panel.querySelector<HTMLElement>('#panel-list');
  if (!eyebrow || !title || !subtitle || !list) return null;
  return { eyebrow, title, subtitle, list };
}

function setEyebrow(eyebrow: HTMLElement, label: string, tipo: TipoLocal): void {
  const dot = document.createElement('span');
  dot.className = `dot dot-${tipo}`;
  dot.setAttribute('aria-hidden', 'true');
  eyebrow.replaceChildren(dot, document.createTextNode(label));
}

function showPanel(panel: HTMLElement): void {
  panel.hidden = false;
  panel.scrollTop = 0;
}

export function renderPanel(panel: HTMLElement, local: Local, sortKey: SortKey): void {
  const parts = panelParts(panel);
  if (!parts) return;

  setEyebrow(parts.eyebrow, TIPO_LABEL[local.tipo], local.tipo);
  parts.title.textContent = formatLocalName(local.nome, local.uf, local.tipo);

  const total = local.concursos.length;
  const abrangencia = local.tipo === 'nacional' ? ' · marcador em Brasília/DF' : '';
  parts.subtitle.textContent = `${formatNumber(total)} ${
    total === 1 ? 'concurso com inscrições abertas' : 'concursos com inscrições abertas'
  }${abrangencia}`;

  parts.list.replaceChildren(...sortContests(local.concursos, sortKey).map(buildContestCard));
  showPanel(panel);
}

function contextoDoLocal(local: Local): string {
  if (local.tipo === 'nacional') return 'Nacional';
  if (local.tipo === 'estado') return 'Estado';
  return local.nome;
}

/**
 * Lista todos os concursos dos locais de um estado que passaram nos filtros.
 * Cada cartão mostra de qual local o concurso veio (cidade, estado ou nacional).
 */
export function renderUfPanel(
  panel: HTMLElement,
  uf: string,
  locais: Local[],
  sortKey: SortKey,
): void {
  const parts = panelParts(panel);
  if (!parts) return;

  setEyebrow(parts.eyebrow, TIPO_LABEL.estado, 'estado');
  parts.title.textContent = `${UF_NOME[uf] ?? uf} · ${uf}`;

  const entradas: ContestEntry[] = locais.flatMap((local) =>
    local.concursos.map((concurso) => ({ concurso, contexto: contextoDoLocal(local) })),
  );
  entradas.sort((a, b) => compareContests(a.concurso, b.concurso, sortKey));

  const total = entradas.length;
  if (!total) {
    parts.subtitle.textContent = 'Nenhum concurso com inscrições abertas para os filtros atuais';

    const vazio = document.createElement('p');
    vazio.className = 'panel-empty';
    vazio.textContent =
      'Ajuste a busca, a escolaridade ou os tipos de abrangência para ver concursos deste estado.';
    parts.list.replaceChildren(vazio);
    showPanel(panel);
    return;
  }

  parts.subtitle.textContent = `${formatNumber(total)} ${
    total === 1 ? 'concurso com inscrições abertas' : 'concursos com inscrições abertas'
  } em ${formatNumber(locais.length)} ${locais.length === 1 ? 'local' : 'locais'}`;

  parts.list.replaceChildren(...entradas.map(buildContestCard));
  showPanel(panel);
}
