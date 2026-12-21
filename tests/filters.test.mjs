import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyFilters,
  createFilters,
  filterLocais,
  isNovoEdital,
  removeEncerrados,
  searchTerms,
} from '../src/filters.ts';
import { deadlineInfo } from '../src/format.ts';
import { filtersFromSearch, filtersToSearch } from '../src/url.ts';

const HOJE = '2026-11-11';

const concurso = (dados = {}) => ({
  id: 1,
  concurso: 'Prefeitura abre seleção',
  vagas: 10,
  cargos: ['Guarda Municipal', 'Médico'],
  salario_max: 3000,
  escolaridade: ['Médio'],
  data_inscricao_inicio: '2026-11-01',
  data_inscricao_limite: '2026-11-30',
  organizadora: 'Vunesp',
  link: 'https://example.com',
  ...dados,
});

const local = (dados = {}) => ({
  id: 'cidade-campinas-sp',
  tipo: 'cidade',
  nome: 'Campinas',
  uf: 'SP',
  lat: 0,
  lng: 0,
  concursos: [concurso()],
  ...dados,
});

const encontra = (q, item = local()) =>
  applyFilters(item, { ...createFilters(), q }, HOJE) !== null;

test('searchTerms separa palavras e ignora acentos, caixa e espaços', () => {
  assert.deepEqual(searchTerms('  Guarda  São Paulo '), ['guarda', 'sao', 'paulo']);
  assert.deepEqual(searchTerms('   '), []);
});

test('a busca encontra cargo, órgão e organizadora', () => {
  assert.ok(encontra('medico'));
  assert.ok(encontra('prefeitura'));
  assert.ok(encontra('VUNESP'));
  assert.ok(!encontra('professor'));
});

test('a busca encontra pelo nome da cidade, da UF e do estado', () => {
  assert.ok(encontra('campinas'));
  assert.ok(encontra('são paulo'));
  assert.ok(encontra('sp'));
  assert.ok(!encontra('curitiba'));
});

test('as palavras da busca podem vir em qualquer ordem e de campos diferentes', () => {
  assert.ok(encontra('municipal guarda'));
  assert.ok(encontra('guarda vunesp'));
  assert.ok(encontra('guarda campinas'));
  assert.ok(!encontra('guarda curitiba'));
});

test('a busca mantém só os concursos que batem dentro do local', () => {
  const item = local({
    concursos: [concurso(), concurso({ id: 2, cargos: ['Professor'] })],
  });
  const filtrado = applyFilters(item, { ...createFilters(), q: 'campinas professor' }, HOJE);
  assert.deepEqual(filtrado.concursos.map((c) => c.id), [2]);
  assert.equal(item.concursos.length, 2, 'o local original não pode ser alterado');
});

test('os filtros de UF, tipo, escolaridade e novos editais se combinam', () => {
  const locais = [local(), local({ id: 'estado-mg', tipo: 'estado', nome: 'Minas Gerais', uf: 'MG' })];
  const ids = (parcial) =>
    filterLocais(locais, { ...createFilters(), ...parcial }, HOJE).map((item) => item.id);

  assert.deepEqual(ids({ uf: 'MG' }), ['estado-mg']);
  assert.deepEqual(ids({ tipos: new Set(['cidade']) }), ['cidade-campinas-sp']);
  assert.deepEqual(ids({ escolaridade: 'Superior' }), []);
  assert.deepEqual(ids({ novos: true }), []);
});

test('isNovoEdital aceita de hoje até 7 dias atrás', () => {
  const novo = (inicio) => isNovoEdital(concurso({ data_inscricao_inicio: inicio }), HOJE);
  assert.ok(novo('2026-11-11'));
  assert.ok(novo('2026-11-04'));
  assert.ok(!novo('2026-11-03'));
  assert.ok(!novo('2026-11-12'));
  assert.ok(!novo(null));
});

test('removeEncerrados tira prazos vencidos, mantém o último dia e descarta locais vazios', () => {
  const vencido = concurso({ id: 2, data_inscricao_limite: '2026-11-10' });
  const ultimoDia = concurso({ id: 3, data_inscricao_limite: HOJE });
  const resultado = removeEncerrados(
    [local({ concursos: [vencido, ultimoDia] }), local({ id: 'vazio', concursos: [vencido] })],
    HOJE,
  );
  assert.deepEqual(resultado.map((item) => item.id), ['cidade-campinas-sp']);
  assert.deepEqual(resultado[0].concursos.map((c) => c.id), [3]);
});

test('deadlineInfo muda de tom conforme o prazo', () => {
  assert.equal(deadlineInfo('2026-11-10', HOJE).tone, 'expired');
  assert.equal(deadlineInfo(HOJE, HOJE).label, 'Último dia');
  assert.equal(deadlineInfo('2026-11-12', HOJE).label, 'Encerra amanhã');
  assert.equal(deadlineInfo('2026-11-18', HOJE).tone, 'soon');
  assert.equal(deadlineInfo('2026-11-19', HOJE).tone, 'normal');
});

const validos = { ufs: ['MG', 'SP'], escolaridades: ['Médio', 'Superior'] };

test('os filtros sobrevivem à ida e volta pela URL', () => {
  const filtros = {
    q: 'guarda são paulo',
    uf: 'SP',
    escolaridade: 'Médio',
    novos: true,
    tipos: new Set(['cidade', 'nacional']),
  };
  assert.deepEqual(filtersFromSearch(filtersToSearch(filtros), validos), filtros);

  const semTipos = { ...createFilters(), tipos: new Set() };
  assert.deepEqual(filtersFromSearch(filtersToSearch(semTipos), validos), semTipos);
});

test('filtros padrão não poluem a URL e outros parâmetros são preservados', () => {
  assert.equal(filtersToSearch(createFilters()), '');
  assert.equal(filtersToSearch(createFilters(), '?utm=x&uf=MG'), '?utm=x');
});

test('valores desconhecidos na URL são ignorados', () => {
  const lidos = filtersFromSearch('?uf=XX&escolaridade=Outra&tipos=planeta&novos=sim', validos);
  assert.deepEqual(lidos, createFilters());
  assert.equal(filtersFromSearch('?uf=mg', validos).uf, 'MG');
});
