import { daysUntil, normalizeSearch, todayISO } from './format';
import type { Concurso, Local, TipoLocal } from './types';

export interface Filters {
  q: string;
  uf: string;
  escolaridade: string;
  novos: boolean;
  tipos: Set<TipoLocal>;
}

export const TODOS_OS_TIPOS: TipoLocal[] = ['cidade', 'estado', 'nacional'];

/** Janela do filtro "Novos Editais": inscrições abertas há até 7 dias. */
export const JANELA_NOVOS_DIAS = 7;

export function createFilters(): Filters {
  return {
    q: '',
    uf: '',
    escolaridade: '',
    novos: false,
    tipos: new Set(TODOS_OS_TIPOS),
  };
}

export function hasActiveFilters(filters: Filters): boolean {
  return (
    filters.q.trim() !== '' ||
    filters.uf !== '' ||
    filters.escolaridade !== '' ||
    filters.novos ||
    filters.tipos.size !== TODOS_OS_TIPOS.length
  );
}

/**
 * Edital novo: as inscrições começaram há no máximo 7 dias, contando hoje.
 * Concursos sem data de início ficam de fora.
 */
export function isNovoEdital(concurso: Concurso, hoje = todayISO()): boolean {
  if (!concurso.data_inscricao_inicio) return false;
  const dias = daysUntil(concurso.data_inscricao_inicio, hoje);
  return dias <= 0 && dias >= -JANELA_NOVOS_DIAS;
}

function contestMatches(concurso: Concurso, filters: Filters, hoje: string): boolean {
  if (filters.escolaridade && !concurso.escolaridade.includes(filters.escolaridade)) {
    return false;
  }

  if (filters.novos && !isNovoEdital(concurso, hoje)) return false;

  const termo = normalizeSearch(filters.q);
  if (!termo) return true;

  const alvo = normalizeSearch(
    [concurso.concurso, concurso.organizadora ?? '', ...concurso.cargos].join(' '),
  );
  return alvo.includes(termo);
}

/**
 * Retorna uma cópia do local apenas com os concursos que passam nos filtros.
 * Retorna null quando o local inteiro deve desaparecer do mapa.
 */
export function applyFilters(local: Local, filters: Filters, hoje = todayISO()): Local | null {
  if (!filters.tipos.has(local.tipo)) return null;
  if (filters.uf && local.uf !== filters.uf) return null;

  const concursos = local.concursos.filter((concurso) => contestMatches(concurso, filters, hoje));
  if (!concursos.length) return null;

  return { ...local, concursos };
}

export function filterLocais(locais: Local[], filters: Filters, hoje = todayISO()): Local[] {
  return locais
    .map((local) => applyFilters(local, filters, hoje))
    .filter((local): local is Local => local !== null);
}

export function countByType(locais: Local[]): Record<TipoLocal, number> {
  return locais.reduce(
    (acc, local) => {
      acc[local.tipo] += 1;
      return acc;
    },
    { cidade: 0, estado: 0, nacional: 0 },
  );
}

export function countNovosEditais(locais: Local[], hoje = todayISO()): number {
  return locais.reduce(
    (total, local) =>
      total + local.concursos.filter((concurso) => isNovoEdital(concurso, hoje)).length,
    0,
  );
}
