import { UF_NOME, daysUntil, normalizeSearch, todayISO } from './format.ts';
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

/** Quebra a busca em palavras normalizadas: "Guarda  São Paulo" -> guarda, sao, paulo. */
export function searchTerms(q: string): string[] {
  return normalizeSearch(q).split(/\s+/).filter(Boolean);
}

// O texto pesquisável não muda depois que os dados são carregados. O cache evita
// normalizar milhares de concursos a cada tecla digitada.
const textoDoConcurso = new WeakMap<Concurso, string>();

function contestText(concurso: Concurso): string {
  let texto = textoDoConcurso.get(concurso);
  if (texto === undefined) {
    texto = normalizeSearch(
      [concurso.concurso, concurso.organizadora ?? '', ...concurso.cargos].join(' '),
    );
    textoDoConcurso.set(concurso, texto);
  }
  return texto;
}

function localText(local: Local): string {
  return normalizeSearch(
    [local.nome, local.uf ?? '', local.uf ? (UF_NOME[local.uf] ?? '') : ''].join(' '),
  );
}

function contestMatches(
  concurso: Concurso,
  filters: Filters,
  termos: string[],
  hoje: string,
): boolean {
  if (filters.escolaridade && !concurso.escolaridade.includes(filters.escolaridade)) {
    return false;
  }

  if (filters.novos && !isNovoEdital(concurso, hoje)) return false;

  if (!termos.length) return true;
  const alvo = contestText(concurso);
  return termos.every((termo) => alvo.includes(termo));
}

/**
 * Retorna uma cópia do local apenas com os concursos que passam nos filtros.
 * Retorna null quando o local inteiro deve desaparecer do mapa.
 */
export function applyFilters(local: Local, filters: Filters, hoje = todayISO()): Local | null {
  if (!filters.tipos.has(local.tipo)) return null;
  if (filters.uf && local.uf !== filters.uf) return null;

  // Todas as palavras precisam aparecer, em qualquer ordem. As que já batem com
  // a cidade ou o estado não precisam se repetir no texto do concurso.
  const nomeDoLocal = localText(local);
  const termos = searchTerms(filters.q).filter((termo) => !nomeDoLocal.includes(termo));

  const concursos = local.concursos.filter((concurso) =>
    contestMatches(concurso, filters, termos, hoje),
  );
  if (!concursos.length) return null;

  return { ...local, concursos };
}

export function filterLocais(locais: Local[], filters: Filters, hoje = todayISO()): Local[] {
  return locais
    .map((local) => applyFilters(local, filters, hoje))
    .filter((local): local is Local => local !== null);
}

/**
 * Remove concursos cujo prazo já passou. Os dados são atualizados a cada 12
 * horas, então um edital pode vencer entre uma coleta e outra. O último dia de
 * inscrição ainda conta como aberto.
 */
export function removeEncerrados(locais: Local[], hoje = todayISO()): Local[] {
  return locais
    .map((local) => ({
      ...local,
      concursos: local.concursos.filter((concurso) => concurso.data_inscricao_limite >= hoje),
    }))
    .filter((local) => local.concursos.length > 0);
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
