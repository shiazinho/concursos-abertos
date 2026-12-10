import 'maplibre-gl/dist/maplibre-gl.css';
import './styles.css';
import {
  TODOS_OS_TIPOS,
  countByType,
  countNovosEditais,
  createFilters,
  filterLocais,
  hasActiveFilters,
} from './filters';
import { UF_NOME, formatDate, formatNumber } from './format';
import { createMap, type MapController } from './map';
import { renderPanel, renderUfPanel, type SortKey } from './panel';
import type { Dataset, Local, TipoLocal } from './types';

function $<T extends HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Elemento não encontrado: ${selector}`);
  return element;
}

const mapEl = $<HTMLElement>('#map');
const statusEl = $<HTMLElement>('#status');
const summaryEl = $<HTMLElement>('#summary');
const dataDateEl = $<HTMLElement>('#data-date');
const searchInput = $<HTMLInputElement>('#search');
const searchClear = $<HTMLButtonElement>('#search-clear');
const ufFilter = $<HTMLSelectElement>('#uf-filter');
const escolaridadeFilter = $<HTMLSelectElement>('#escolaridade-filter');
const clearFiltersButton = $<HTMLButtonElement>('#clear-filters');
const typeChips = $<HTMLElement>('#type-chips');
const novosChip = $<HTMLButtonElement>('#novos-chip');
const novosCount = $<HTMLElement>('#novos-count');
const panel = $<HTMLElement>('#panel');
const panelClose = $<HTMLButtonElement>('#panel-close');
const sortSelect = $<HTMLSelectElement>('#sort-select');

const filters = createFilters();
let dataset: Dataset | null = null;
let locais: Local[] = [];
let filteredLocais: Local[] = [];
let mapController: MapController | null = null;
let selectedId: string | null = null;
let sortKey: SortKey = 'prazo';
let searchTimer: number | undefined;

/** 'local' lista um marcador; 'uf' lista todos os concursos do estado filtrado. */
type PanelMode = 'local' | 'uf';
let panelMode: PanelMode | null = null;

async function loadData(): Promise<Dataset> {
  const response = await fetch('./data/concursos.json', { cache: 'no-store' });
  if (!response.ok) throw new Error(`HTTP ${response.status} ao carregar os dados`);

  const data = (await response.json()) as Dataset;
  if (!data?.meta?.data_atual || !Array.isArray(data.locais)) {
    throw new Error('Formato de dados inválido');
  }
  return data;
}

function populateFilters(): void {
  const ufs = [...new Set(locais.map((local) => local.uf).filter((uf): uf is string => Boolean(uf)))];
  ufs.sort((a, b) => (UF_NOME[a] ?? a).localeCompare(UF_NOME[b] ?? b, 'pt-BR'));

  for (const uf of ufs) {
    const option = document.createElement('option');
    option.value = uf;
    option.textContent = `${uf} — ${UF_NOME[uf] ?? uf}`;
    ufFilter.append(option);
  }

  const ordem = ['Fundamental', 'Médio', 'Técnico', 'Superior'];
  const presentes = new Set(
    locais.flatMap((local) => local.concursos.flatMap((concurso) => concurso.escolaridade)),
  );
  const escolaridades = [...presentes].sort((a, b) => {
    const posicaoA = ordem.indexOf(a);
    const posicaoB = ordem.indexOf(b);
    return (
      (posicaoA < 0 ? 99 : posicaoA) - (posicaoB < 0 ? 99 : posicaoB) ||
      a.localeCompare(b, 'pt-BR')
    );
  });

  for (const escolaridade of escolaridades) {
    const option = document.createElement('option');
    option.value = escolaridade;
    option.textContent = escolaridade;
    escolaridadeFilter.append(option);
  }

  const contagens = countByType(locais);
  for (const [tipo, total] of Object.entries(contagens) as [TipoLocal, number][]) {
    const countEl = typeChips.querySelector<HTMLElement>(`[data-count="${tipo}"]`);
    if (countEl) countEl.textContent = formatNumber(total);
  }

  novosCount.textContent = formatNumber(countNovosEditais(locais));
}

function updateSummary(): void {
  const totalConcursos = filteredLocais.reduce(
    (total, local) => total + local.concursos.length,
    0,
  );

  if (!totalConcursos) {
    summaryEl.textContent = 'Nenhum concurso encontrado com esses filtros';
    return;
  }

  const totalLocais = filteredLocais.length;
  summaryEl.textContent = `${formatNumber(totalConcursos)} ${
    totalConcursos === 1 ? 'concurso' : 'concursos'
  } em ${formatNumber(totalLocais)} ${totalLocais === 1 ? 'local' : 'locais'}`;
}

function updateClearButton(): void {
  clearFiltersButton.hidden = !hasActiveFilters(filters);
  searchClear.hidden = searchInput.value === '';
}

function applyFilters(): void {
  if (!dataset) return;

  filteredLocais = filterLocais(locais, filters);
  mapController?.setData(filteredLocais);
  updateSummary();
  updateClearButton();
  renderCurrentPanel();
}

function renderCurrentPanel(): void {
  if (panelMode === 'uf' && filters.uf) {
    const locaisDoEstado = filteredLocais.filter((local) => local.uf === filters.uf);
    renderUfPanel(panel, filters.uf, locaisDoEstado, sortKey);
    return;
  }

  const selecionado =
    panelMode === 'local' && selectedId
      ? filteredLocais.find((local) => local.id === selectedId)
      : undefined;

  if (selecionado) {
    renderPanel(panel, selecionado, sortKey);
    return;
  }

  // Sem local ou estado para listar, o painel sai de cena.
  if (panelMode !== null || selectedId !== null) closePanel();
  else panel.hidden = true;
}

function selectLocal(id: string, focus = true): void {
  const local = filteredLocais.find((item) => item.id === id);
  if (!local) return;

  selectedId = id;
  panelMode = 'local';
  renderPanel(panel, local, sortKey);
  if (focus) mapController?.focusLocal(local);
  if (window.location.hash !== `#local=${encodeURIComponent(id)}`) {
    history.replaceState(null, '', `#local=${encodeURIComponent(id)}`);
  }
}

function clearLocalHash(): void {
  if (window.location.hash.startsWith('#local=')) {
    history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
  }
}

function closePanel(): void {
  selectedId = null;
  panelMode = null;
  panel.hidden = true;
  clearLocalHash();
}

function readHash(): string | null {
  if (!window.location.hash.startsWith('#local=')) return null;
  try {
    return decodeURIComponent(window.location.hash.slice('#local='.length));
  } catch {
    return null;
  }
}

function resetFilters(): void {
  filters.q = '';
  filters.uf = '';
  filters.escolaridade = '';
  filters.tipos.clear();
  for (const tipo of TODOS_OS_TIPOS) filters.tipos.add(tipo);

  searchInput.value = '';
  ufFilter.value = '';
  escolaridadeFilter.value = '';

  for (const button of typeChips.querySelectorAll<HTMLButtonElement>('button[data-tipo]')) {
    button.classList.add('is-active');
    button.setAttribute('aria-pressed', 'true');
  }

  setNovosAtivo(false);

  closePanel();
  applyFilters();
  mapController?.resetView();
}

function showError(error: unknown): void {
  console.error(error);

  summaryEl.textContent = 'Erro ao carregar os dados';
  statusEl.hidden = false;
  statusEl.className = 'status-card card is-error';
  statusEl.setAttribute('role', 'alert');
  statusEl.replaceChildren();

  const title = document.createElement('strong');
  title.textContent = 'Não foi possível carregar os concursos.';

  const message = document.createElement('span');
  message.textContent = 'Verifique sua conexão e tente novamente em alguns instantes.';

  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'retry-button';
  retry.textContent = 'Tentar novamente';
  retry.addEventListener('click', () => window.location.reload());

  statusEl.append(title, message, retry);
}

searchInput.addEventListener('input', () => {
  searchClear.hidden = searchInput.value === '';
  window.clearTimeout(searchTimer);
  searchTimer = window.setTimeout(() => {
    filters.q = searchInput.value;
    applyFilters();
  }, 180);
});

searchInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    window.clearTimeout(searchTimer);
    filters.q = searchInput.value;
    applyFilters();
  }
});

searchClear.addEventListener('click', () => {
  searchInput.value = '';
  filters.q = '';
  searchClear.hidden = true;
  searchInput.focus();
  applyFilters();
});

ufFilter.addEventListener('change', () => {
  filters.uf = ufFilter.value;
  selectedId = null;
  panelMode = filters.uf ? 'uf' : null;
  clearLocalHash();

  applyFilters();

  if (!mapController) return;
  if (filters.uf) void mapController.focusUf(filters.uf);
  else mapController.resetView();
});

escolaridadeFilter.addEventListener('change', () => {
  filters.escolaridade = escolaridadeFilter.value;
  applyFilters();
});

typeChips.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-tipo]');
  if (!button?.dataset.tipo) return;

  const tipo = button.dataset.tipo as TipoLocal;
  if (filters.tipos.has(tipo)) filters.tipos.delete(tipo);
  else filters.tipos.add(tipo);

  const ativo = filters.tipos.has(tipo);
  button.classList.toggle('is-active', ativo);
  button.setAttribute('aria-pressed', String(ativo));
  applyFilters();
});

function setNovosAtivo(ativo: boolean): void {
  filters.novos = ativo;
  novosChip.classList.toggle('is-active', ativo);
  novosChip.setAttribute('aria-pressed', String(ativo));
}

novosChip.addEventListener('click', () => {
  setNovosAtivo(!filters.novos);
  applyFilters();
});

clearFiltersButton.addEventListener('click', resetFilters);

panelClose.addEventListener('click', closePanel);

sortSelect.addEventListener('change', () => {
  sortKey = sortSelect.value as SortKey;
  renderCurrentPanel();
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !panel.hidden) closePanel();
});

window.addEventListener('hashchange', () => {
  const id = readHash();
  if (id) selectLocal(id);
  else closePanel();
});

async function init(): Promise<void> {
  try {
    const [data, controller] = await Promise.all([
      loadData(),
      createMap(
        mapEl,
        (id) => selectLocal(id),
        () => closePanel(),
      ),
    ]);

    dataset = data;
    locais = data.locais;
    mapController = controller;

    dataDateEl.textContent = `Dados de ${formatDate(data.meta.data_atual)}`;
    populateFilters();

    statusEl.hidden = true;
    applyFilters();
    controller.resetView(0);

    const id = readHash();
    if (id) selectLocal(id);
  } catch (error) {
    showError(error);
  }
}

void init();
