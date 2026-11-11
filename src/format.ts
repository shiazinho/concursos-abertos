import type { TipoLocal } from './types';

export const TIPO_LABEL: Record<TipoLocal, string> = {
  cidade: 'Cidade',
  estado: 'Estado',
  nacional: 'Nacional',
};

export const TIPO_PLURAL: Record<TipoLocal, string> = {
  cidade: 'cidades',
  estado: 'estados',
  nacional: 'nacional',
};

export const UF_NOME: Record<string, string> = {
  AC: 'Acre',
  AL: 'Alagoas',
  AP: 'Amapá',
  AM: 'Amazonas',
  BA: 'Bahia',
  CE: 'Ceará',
  DF: 'Distrito Federal',
  ES: 'Espírito Santo',
  GO: 'Goiás',
  MA: 'Maranhão',
  MT: 'Mato Grosso',
  MS: 'Mato Grosso do Sul',
  MG: 'Minas Gerais',
  PA: 'Pará',
  PB: 'Paraíba',
  PR: 'Paraná',
  PE: 'Pernambuco',
  PI: 'Piauí',
  RJ: 'Rio de Janeiro',
  RN: 'Rio Grande do Norte',
  RS: 'Rio Grande do Sul',
  RO: 'Rondônia',
  RR: 'Roraima',
  SC: 'Santa Catarina',
  SP: 'São Paulo',
  SE: 'Sergipe',
  TO: 'Tocantins',
};

const numberFormatter = new Intl.NumberFormat('pt-BR');
const currencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});
const dateFormatter = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'UTC',
});

export function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function formatNumber(value: number): string {
  return numberFormatter.format(value);
}

export function formatCurrency(value: number | null): string {
  return value === null ? 'Salário não informado' : `Até ${currencyFormatter.format(value)}`;
}

export function formatDate(iso: string | null): string {
  if (!iso) return '—';
  const [ano, mes, dia] = iso.split('-').map(Number);
  if (!ano || !mes || !dia) return '—';
  return dateFormatter.format(new Date(Date.UTC(ano, mes - 1, dia)));
}

export function todayISO(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function isoToUtc(iso: string): number {
  const [ano, mes, dia] = iso.split('-').map(Number);
  return Date.UTC(ano, mes - 1, dia);
}

export function daysUntil(iso: string, hoje = todayISO()): number {
  return Math.round((isoToUtc(iso) - isoToUtc(hoje)) / 86_400_000);
}

export type DeadlineTone = 'urgent' | 'soon' | 'normal' | 'expired';

export function deadlineInfo(iso: string, hoje = todayISO()): { label: string; tone: DeadlineTone } {
  const dias = daysUntil(iso, hoje);
  if (dias < 0) return { label: 'Encerrado', tone: 'expired' };
  if (dias === 0) return { label: 'Último dia', tone: 'urgent' };
  if (dias === 1) return { label: 'Encerra amanhã', tone: 'urgent' };
  if (dias <= 3) return { label: `Encerra em ${dias} dias`, tone: 'urgent' };
  if (dias <= 7) return { label: `Encerra em ${dias} dias`, tone: 'soon' };
  return { label: `Até ${formatDate(iso)}`, tone: 'normal' };
}

export function formatVagas(vagas: number | null): string {
  if (vagas === null) return 'Cadastro de reserva';
  if (vagas === 0) return 'Vagas não informadas';
  return `${formatNumber(vagas)} ${vagas === 1 ? 'vaga' : 'vagas'}`;
}

export function formatCargos(cargos: string[], limite = 3): string {
  if (!cargos.length) return 'Vários cargos';
  if (cargos.length <= limite) return cargos.join(', ');
  return `${cargos.slice(0, limite).join(', ')} +${cargos.length - limite}`;
}

export function formatEscolaridade(escolaridade: string[]): string {
  return escolaridade.length ? escolaridade.join(' / ') : 'Não informada';
}

export function formatLocalName(nome: string, uf: string | null, tipo: TipoLocal): string {
  if (tipo === 'nacional') return 'Nacional';
  return uf ? `${nome} · ${uf}` : nome;
}
