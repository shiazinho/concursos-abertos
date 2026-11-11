import { normalizeSearch } from './format';
import type { Concurso, Local, TipoLocal } from './types';

export interface Filters {
  q: string;
  uf: string;
  escolaridade: string;
  tipos: Set<TipoLocal>;
}

export const TODOS_OS_TIPOS: TipoLocal[] = ['cidade', 'estado', 'nacional'];

export function createFilters(): Filters {
  return {
    q: '',
    uf: '',
    escolaridade: '',
    tipos: new Set(TODOS_OS_TIPOS),
  };
}

export function hasActiveFilters(filters: Filters): boolean {
  return (
    filters.q.trim() !== '' ||
    filters.uf !== '' ||
    filters.escolaridade !== '' ||
    filters.tipos.size !== TODOS_OS_TIPOS.length
  );
}

function contestMatches(concurso: Concurso, filters: Filters): boolean {
  if (filters.escolaridade && !concurso.escolaridade.includes(filters.escolaridade)) {
    return false;
  }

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
export function applyFilters(local: Local, filters: Filters): Local | null {
  if (!filters.tipos.has(local.tipo)) return null;
  if (filters.uf && local.uf !== filters.uf) return null;

  const concursos = local.concursos.filter((concurso) => contestMatches(concurso, filters));
  if (!concursos.length) return null;

  return { ...local, concursos };
}

export function filterLocais(locais: Local[], filters: Filters): Local[] {
  return locais
    .map((local) => applyFilters(local, filters))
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
