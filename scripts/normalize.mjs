import { ESTADOS, NACIONAL } from './constants.mjs';

const TIPOS = new Set(['cidade', 'estado', 'nacional']);
const ORDEM_TIPO = { cidade: 0, estado: 1, nacional: 2 };
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/** "Vários Cargos" vira lista vazia, conforme o schema do projeto. */
export function parseCargos(value) {
  const texto = String(value ?? '').trim();
  if (!texto || normalizeText(texto) === 'varios cargos') return [];
  return texto
    .split(/[,;]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

const ESCOLARIDADE_POR_NIVEL = {
  fundamental: 'Fundamental',
  medio: 'Médio',
  tecnico: 'Técnico',
  superior: 'Superior',
};

function rotuloEscolaridade(texto) {
  const n = normalizeText(texto);
  if (n.includes('fundamental')) return 'Fundamental';
  if (n.includes('medio')) return 'Médio';
  if (n.includes('tecnico')) return 'Técnico';
  if (n.includes('superior')) return 'Superior';
  return texto.trim();
}

/**
 * Usa os níveis normalizados da API quando disponíveis e cai para o texto
 * de formação quando necessário. Retorna apenas rótulos legíveis.
 */
export function parseEscolaridade(formacao, niveis) {
  const ids = Array.isArray(niveis) ? niveis.filter(Boolean) : [];
  const porNivel = ids
    .map((id) => ESCOLARIDADE_POR_NIVEL[normalizeText(id)])
    .filter(Boolean);
  if (porNivel.length) return [...new Set(porNivel)];

  const texto = String(formacao ?? '').trim();
  if (!texto || normalizeText(texto) === 'nao informada') return [];

  return [
    ...new Set(
      texto
        .split('/')
        .map(rotuloEscolaridade)
        .filter(Boolean),
    ),
  ];
}

/** Fallback para quando a API não traz salario_max, mas traz o texto. */
export function parseSalario(salarioMax, vagasSalario) {
  if (typeof salarioMax === 'number' && Number.isFinite(salarioMax)) {
    return salarioMax;
  }
  const match = String(vagasSalario ?? '').match(/R\$\s*([\d.]+),(\d{2})/);
  if (!match) return null;
  const valor = Number(`${match[1].replace(/\./g, '')}.${match[2]}`);
  return Number.isFinite(valor) ? valor : null;
}

/**
 * `vagas: null` = cadastro de reserva.
 * `vagas: 0` = a fonte não informou a quantidade de vagas.
 */
export function parseVagas(vagas, vagasSalario) {
  if (/cadastro\s+de\s+reserva/i.test(String(vagasSalario ?? ''))) return null;
  return typeof vagas === 'number' && Number.isFinite(vagas) ? vagas : 0;
}

export function isOpen(raw) {
  return raw?.datas?.situacao === 'aberto' && Boolean(raw?.datas?.fim);
}

export function normalizeContest(raw) {
  return {
    id: raw.id,
    concurso: raw.titulo,
    vagas: parseVagas(raw.vagas, raw.vagas_salario),
    cargos: parseCargos(raw.cargos),
    salario_max: parseSalario(raw.salario_max, raw.vagas_salario),
    escolaridade: parseEscolaridade(raw.formacao, raw.niveis),
    data_inscricao_inicio: raw.datas?.inicio ?? null,
    data_inscricao_limite: raw.datas?.fim,
    organizadora: raw.organizadora ?? null,
    link: raw.link,
  };
}

function sortContests(a, b) {
  return (
    String(a.data_inscricao_limite).localeCompare(String(b.data_inscricao_limite)) ||
    a.concurso.localeCompare(b.concurso, 'pt-BR') ||
    a.id - b.id
  );
}

function sortLocais(a, b) {
  return ORDEM_TIPO[a.tipo] - ORDEM_TIPO[b.tipo] || a.nome.localeCompare(b.nome, 'pt-BR');
}

function makeLocal({ id, tipo, nome, uf, lat, lng, concursos }) {
  return {
    id,
    tipo,
    nome,
    uf,
    lat,
    lng,
    concursos: concursos.sort(sortContests),
  };
}

export function buildDataset({ cidades, estados, dataAtual }) {
  if (!ISO_DATE.test(String(dataAtual ?? ''))) {
    throw new Error(`dataAtual inválida: ${dataAtual}`);
  }

  const locais = [];

  for (const cidade of cidades?.data ?? []) {
    const concursos = (cidade.concursos ?? []).filter(isOpen).map(normalizeContest);
    if (!concursos.length) continue;

    const chave = cidade.ibge ?? `${cidade.uf}:${cidade.uri}`;
    locais.push(
      makeLocal({
        id: `cidade:${chave}`,
        tipo: 'cidade',
        nome: cidade.nome,
        uf: cidade.uf,
        lat: cidade.lat,
        lng: cidade.lng,
        concursos,
      }),
    );
  }

  for (const estado of estados?.data ?? []) {
    const concursos = (estado.concursos ?? []).filter(isOpen).map(normalizeContest);
    if (!concursos.length) continue;

    if (estado.tipo === 'nacional') {
      locais.push(
        makeLocal({
          id: 'nacional:BR',
          tipo: 'nacional',
          nome: NACIONAL.nome,
          uf: NACIONAL.uf,
          lat: NACIONAL.lat,
          lng: NACIONAL.lng,
          concursos,
        }),
      );
      continue;
    }

    const centro = ESTADOS[estado.uf];
    if (!centro) throw new Error(`UF sem centroide cadastrado: ${estado.uf}`);

    locais.push(
      makeLocal({
        id: `estado:${estado.uf}`,
        tipo: 'estado',
        nome: estado.nome ?? centro.nome,
        uf: estado.uf,
        lat: centro.lat,
        lng: centro.lng,
        concursos,
      }),
    );
  }

  const seen = new Set();
  const semDuplicatas = [];
  for (const local of locais) {
    const concursos = local.concursos.filter((concurso) => {
      if (seen.has(concurso.id)) return false;
      seen.add(concurso.id);
      return true;
    });
    if (concursos.length) semDuplicatas.push({ ...local, concursos });
  }

  const dataset = {
    meta: {
      schema_version: 1,
      data_atual: dataAtual,
      fonte: 'PCI Concursos',
      fonte_url: 'https://www.pciconcursos.com.br/concursos/',
    },
    locais: semDuplicatas.sort(sortLocais),
  };

  validateDataset(dataset);
  return dataset;
}

export function validateDataset(dataset) {
  const erros = [];
  const idsLocais = new Set();
  const idsConcursos = new Set();

  if (!dataset?.meta || !ISO_DATE.test(String(dataset.meta.data_atual))) {
    erros.push('meta.data_atual ausente ou inválida');
  }
  if (!Array.isArray(dataset?.locais) || !dataset.locais.length) {
    erros.push('lista de locais vazia');
  }

  for (const local of dataset?.locais ?? []) {
    if (!local.id || idsLocais.has(local.id)) erros.push(`local duplicado: ${local.id}`);
    idsLocais.add(local.id);

    if (!TIPOS.has(local.tipo)) erros.push(`tipo inválido em ${local.id}: ${local.tipo}`);
    if (!local.nome) erros.push(`local sem nome: ${local.id}`);
    if (!Number.isFinite(local.lat) || local.lat < -35 || local.lat > 6) {
      erros.push(`latitude inválida em ${local.id}: ${local.lat}`);
    }
    if (!Number.isFinite(local.lng) || local.lng < -75 || local.lng > -30) {
      erros.push(`longitude inválida em ${local.id}: ${local.lng}`);
    }
    if (!Array.isArray(local.concursos) || !local.concursos.length) {
      erros.push(`local sem concursos: ${local.id}`);
    }

    for (const concurso of local.concursos ?? []) {
      if (!Number.isInteger(concurso.id) || idsConcursos.has(concurso.id)) {
        erros.push(`concurso duplicado ou sem id: ${concurso.id}`);
      }
      idsConcursos.add(concurso.id);

      if (!concurso.concurso) erros.push(`concurso sem nome: ${concurso.id}`);
      if (concurso.vagas !== null && (!Number.isInteger(concurso.vagas) || concurso.vagas < 0)) {
        erros.push(`vagas inválidas em ${concurso.id}: ${concurso.vagas}`);
      }
      if (
        concurso.salario_max !== null &&
        (!Number.isFinite(concurso.salario_max) || concurso.salario_max < 0)
      ) {
        erros.push(`salário inválido em ${concurso.id}: ${concurso.salario_max}`);
      }
      if (!Array.isArray(concurso.cargos)) erros.push(`cargos inválidos em ${concurso.id}`);
      if (!Array.isArray(concurso.escolaridade)) {
        erros.push(`escolaridade inválida em ${concurso.id}`);
      }
      if (!ISO_DATE.test(String(concurso.data_inscricao_limite))) {
        erros.push(`data limite inválida em ${concurso.id}: ${concurso.data_inscricao_limite}`);
      }
      if (!String(concurso.link ?? '').startsWith('https://')) {
        erros.push(`link inválido em ${concurso.id}: ${concurso.link}`);
      }
    }
  }

  if (erros.length) {
    throw new Error(`Dataset inválido:\n- ${erros.slice(0, 20).join('\n- ')}`);
  }

  return true;
}
