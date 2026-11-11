import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ESTADOS, NACIONAL } from '../scripts/constants.mjs';
import {
  buildDataset,
  isOpen,
  parseCargos,
  parseEscolaridade,
  parseSalario,
  parseVagas,
  validateDataset,
} from '../scripts/normalize.mjs';

const fixture = (name) =>
  JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));

const cidades = fixture('cidades.json');
const estados = fixture('estados.json');
const dataset = buildDataset({ cidades, estados, dataAtual: '2026-11-11' });

const local = (id) => dataset.locais.find((item) => item.id === id);
const concurso = (id) => dataset.locais.flatMap((item) => item.concursos).find((item) => item.id === id);

test('parseCargos transforma "Vários Cargos" em lista vazia', () => {
  assert.deepEqual(parseCargos('Vários Cargos'), []);
  assert.deepEqual(parseCargos('varios cargos'), []);
  assert.deepEqual(parseCargos(''), []);
  assert.deepEqual(parseCargos('Professor, Médico; Analista'), ['Professor', 'Médico', 'Analista']);
});

test('parseEscolaridade normaliza rótulos e usa os níveis da API', () => {
  assert.deepEqual(parseEscolaridade('Ensino Médio', []), ['Médio']);
  assert.deepEqual(parseEscolaridade('Ensino Técnico', []), ['Técnico']);
  assert.deepEqual(parseEscolaridade('Não informada', []), []);
  assert.deepEqual(parseEscolaridade('Fundamental / Médio', ['fundamental', 'medio']), [
    'Fundamental',
    'Médio',
  ]);
  assert.deepEqual(parseEscolaridade('Qualquer', []), ['Qualquer']);
});

test('parseSalario usa o número e recorre ao texto quando necessário', () => {
  assert.equal(parseSalario(12062.91, ''), 12062.91);
  assert.equal(parseSalario(null, 'Cadastro de reserva até R$ 8.374,00'), 8374);
  assert.equal(parseSalario(null, 'Vagas até R$ 5.000,00'), 5000);
  assert.equal(parseSalario(null, 'sem valor'), null);
});

test('parseVagas distingue cadastro de reserva de vagas não informadas', () => {
  assert.equal(parseVagas(10, '10 vagas'), 10);
  assert.equal(parseVagas(0, 'Cadastro de Reserva até R$ 12.000,00'), null);
  assert.equal(parseVagas(0, 'Vagas até R$ 5.000,00'), 0);
});

test('isOpen inclui apenas inscrições abertas com data final', () => {
  assert.equal(isOpen({ datas: { situacao: 'aberto', fim: '2026-11-11' } }), true);
  assert.equal(isOpen({ datas: { situacao: 'em_breve', fim: '2026-12-01' } }), false);
  assert.equal(isOpen({ datas: { situacao: 'aberto', fim: null } }), false);
});

test('buildDataset mantém apenas concursos abertos', () => {
  assert.equal(dataset.locais.length, 4);
  assert.equal(dataset.locais.reduce((total, item) => total + item.concursos.length, 0), 5);
  assert.equal(concurso(103), undefined);
  assert.equal(local('cidade:3550308').concursos.length, 2);
});

test('buildDataset aplica o schema enxuto', () => {
  const defensoria = concurso(101);
  assert.deepEqual(defensoria.cargos, ['Defensor Público']);
  assert.deepEqual(defensoria.escolaridade, ['Superior']);
  assert.equal(defensoria.vagas, 70);
  assert.equal(defensoria.salario_max, null);
  assert.equal(defensoria.data_inscricao_limite, '2026-11-11');
  assert.equal(defensoria.organizadora, 'FCC');
  assert.ok(!('vagas_texto' in defensoria));
  assert.ok(!('cargos_texto' in defensoria));
  assert.ok(!('niveis' in defensoria));

  const suzano = concurso(102);
  assert.equal(suzano.vagas, null);
  assert.deepEqual(suzano.cargos, []);
  assert.deepEqual(suzano.escolaridade, ['Fundamental', 'Médio', 'Superior']);

  const campinas = concurso(104);
  assert.equal(campinas.vagas, 0);
  assert.equal(campinas.salario_max, 5000);
  assert.deepEqual(campinas.cargos, ['Professor', 'Médico']);
  assert.deepEqual(campinas.escolaridade, ['Médio']);
});

test('buildDataset posiciona estados e concursos nacionais corretamente', () => {
  const santaCatarina = local('estado:SC');
  assert.equal(santaCatarina.tipo, 'estado');
  assert.equal(santaCatarina.lat, ESTADOS.SC.lat);
  assert.equal(santaCatarina.lng, ESTADOS.SC.lng);

  const nacional = local('nacional:BR');
  assert.equal(nacional.tipo, 'nacional');
  assert.equal(nacional.uf, 'DF');
  assert.equal(nacional.lat, NACIONAL.lat);
  assert.equal(nacional.lng, NACIONAL.lng);
});

test('buildDataset gera saída determinística', () => {
  const outra = buildDataset({ cidades, estados, dataAtual: '2026-11-11' });
  assert.equal(JSON.stringify(dataset), JSON.stringify(outra));
});

test('validateDataset rejeita concurso duplicado', () => {
  const invalido = structuredClone(dataset);
  invalido.locais[0].concursos.push({ ...invalido.locais[0].concursos[0] });
  assert.throws(() => validateDataset(invalido), /duplicado/);
});

test('validateDataset rejeita coordenada fora do Brasil', () => {
  const invalido = structuredClone(dataset);
  invalido.locais[0].lat = 99;
  assert.throws(() => validateDataset(invalido), /latitude inválida/);
});
