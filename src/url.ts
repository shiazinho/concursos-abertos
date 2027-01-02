import { TODOS_OS_TIPOS, type Filters } from './filters.ts';
import type { TipoLocal } from './types';

/** Parâmetros que representam os filtros na URL. Os demais são preservados. */
const PARAMETROS = ['q', 'uf', 'escolaridade', 'novos', 'tipos'] as const;

/** Valor de `tipos` quando nenhuma abrangência está marcada. */
const NENHUM_TIPO = 'nenhum';

/**
 * Query string que representa os filtros ativos, com o "?" inicial ou vazia.
 * Só entram valores diferentes do padrão, para manter o link curto.
 */
export function filtersToSearch(filters: Filters, atual = ''): string {
  const params = new URLSearchParams(atual);
  for (const nome of PARAMETROS) params.delete(nome);

  const q = filters.q.trim();
  if (q) params.set('q', q);
  if (filters.uf) params.set('uf', filters.uf);
  if (filters.escolaridade) params.set('escolaridade', filters.escolaridade);
  if (filters.novos) params.set('novos', '1');
  if (filters.tipos.size !== TODOS_OS_TIPOS.length) {
    const tipos = TODOS_OS_TIPOS.filter((tipo) => filters.tipos.has(tipo));
    params.set('tipos', tipos.join('.') || NENHUM_TIPO);
  }

  const search = params.toString();
  return search ? `?${search}` : '';
}

/**
 * Lê os filtros da query string. Valores que não existem nos dados atuais são
 * ignorados, para que um link antigo nunca deixe o mapa vazio sem explicação.
 */
export function filtersFromSearch(
  search: string,
  validos: { ufs: readonly string[]; escolaridades: readonly string[] },
): Filters {
  const params = new URLSearchParams(search);
  const uf = (params.get('uf') ?? '').toUpperCase();
  const escolaridade = params.get('escolaridade') ?? '';

  return {
    q: params.get('q') ?? '',
    uf: validos.ufs.includes(uf) ? uf : '',
    escolaridade: validos.escolaridades.includes(escolaridade) ? escolaridade : '',
    novos: params.get('novos') === '1',
    tipos: parseTipos(params.get('tipos')),
  };
}

function parseTipos(valor: string | null): Set<TipoLocal> {
  if (valor === NENHUM_TIPO) return new Set();
  const pedidos = (valor ?? '').split('.');
  const tipos = TODOS_OS_TIPOS.filter((tipo) => pedidos.includes(tipo));
  return new Set(tipos.length ? tipos : TODOS_OS_TIPOS);
}
