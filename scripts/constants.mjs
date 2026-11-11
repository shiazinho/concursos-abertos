export const API_CIDADES = 'https://www.pciconcursos.com.br/api/w1/mapa/cidades';
export const API_ESTADOS = 'https://www.pciconcursos.com.br/api/w1/mapa/estados';
export const FONTE_URL = 'https://www.pciconcursos.com.br/concursos/';
export const FONTE = 'PCI Concursos';

const repo = process.env.GITHUB_REPOSITORY;
export const USER_AGENT = `concursos-abertos/0.1 (+https://github.com/${repo ?? 'concursos-abertos'})`;

/**
 * Centros geográficos aproximados das unidades federativas.
 * Fonte: https://github.com/kelvins/municipios-brasileiros (MIT).
 */
export const ESTADOS = {
  AC: { nome: 'Acre', lat: -8.77, lng: -70.55 },
  AL: { nome: 'Alagoas', lat: -9.62, lng: -36.82 },
  AP: { nome: 'Amapá', lat: 1.41, lng: -51.77 },
  AM: { nome: 'Amazonas', lat: -3.47, lng: -65.1 },
  BA: { nome: 'Bahia', lat: -13.29, lng: -41.71 },
  CE: { nome: 'Ceará', lat: -5.2, lng: -39.53 },
  DF: { nome: 'Distrito Federal', lat: -15.83, lng: -47.86 },
  ES: { nome: 'Espírito Santo', lat: -19.19, lng: -40.34 },
  GO: { nome: 'Goiás', lat: -15.98, lng: -49.86 },
  MA: { nome: 'Maranhão', lat: -5.42, lng: -45.44 },
  MT: { nome: 'Mato Grosso', lat: -12.64, lng: -55.42 },
  MS: { nome: 'Mato Grosso do Sul', lat: -20.51, lng: -54.54 },
  MG: { nome: 'Minas Gerais', lat: -18.1, lng: -44.38 },
  PA: { nome: 'Pará', lat: -3.79, lng: -52.48 },
  PB: { nome: 'Paraíba', lat: -7.28, lng: -36.72 },
  PR: { nome: 'Paraná', lat: -24.89, lng: -51.55 },
  PE: { nome: 'Pernambuco', lat: -8.38, lng: -37.86 },
  PI: { nome: 'Piauí', lat: -6.6, lng: -42.28 },
  RJ: { nome: 'Rio de Janeiro', lat: -22.25, lng: -42.66 },
  RN: { nome: 'Rio Grande do Norte', lat: -5.81, lng: -36.59 },
  RS: { nome: 'Rio Grande do Sul', lat: -30.17, lng: -53.5 },
  RO: { nome: 'Rondônia', lat: -10.83, lng: -63.34 },
  RR: { nome: 'Roraima', lat: 1.99, lng: -61.33 },
  SC: { nome: 'Santa Catarina', lat: -27.45, lng: -50.95 },
  SP: { nome: 'São Paulo', lat: -22.19, lng: -48.79 },
  SE: { nome: 'Sergipe', lat: -10.57, lng: -37.45 },
  TO: { nome: 'Tocantins', lat: -9.46, lng: -48.26 },
};

/**
 * Concursos nacionais são marcados no Distrito Federal. O deslocamento
 * evita sobrepor o marcador da cidade de Brasília.
 */
export const NACIONAL = {
  nome: 'Nacional',
  uf: 'DF',
  lat: -15.7,
  lng: -47.79,
};
