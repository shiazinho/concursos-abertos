#!/usr/bin/env node
import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { API_CIDADES, API_ESTADOS, USER_AGENT } from './constants.mjs';
import { buildDataset } from './normalize.mjs';

const args = process.argv.slice(2);
const outIndex = args.indexOf('--out');
const outPath = resolve(outIndex >= 0 ? args[outIndex + 1] : 'public/data/concursos.json');
const ifMissing = args.includes('--if-missing');

async function fetchJson(url, label) {
  let lastError;

  for (let tentativa = 1; tentativa <= 3; tentativa++) {
    try {
      const resposta = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': USER_AGENT,
        },
        signal: AbortSignal.timeout(30_000),
      });

      if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);

      const json = await resposta.json();
      if (json?.success !== true || !Array.isArray(json.data)) {
        throw new Error('resposta em formato inesperado');
      }
      return json;
    } catch (erro) {
      lastError = erro;
      if (tentativa < 3) {
        const espera = tentativa * 1000;
        console.warn(`${label}: tentativa ${tentativa} falhou (${erro.message}); retentando em ${espera} ms`);
        await new Promise((resolveWait) => setTimeout(resolveWait, espera));
      }
    }
  }

  throw new Error(`${label}: ${lastError?.message ?? 'falha desconhecida'}`);
}

function resumo(dataset) {
  const porTipo = { cidade: 0, estado: 0, nacional: 0 };
  let concursos = 0;
  for (const local of dataset.locais) {
    porTipo[local.tipo] += 1;
    concursos += local.concursos.length;
  }
  return {
    concursos,
    locais: dataset.locais.length,
    porTipo,
  };
}

async function main() {
  if (ifMissing && existsSync(outPath)) {
    console.log(`Dados já existem em ${outPath}; pulando coleta.`);
    return;
  }

  console.log('Coletando concursos da PCI Concursos...');
  const [cidades, estados] = await Promise.all([
    fetchJson(API_CIDADES, 'cidades'),
    fetchJson(API_ESTADOS, 'estados'),
  ]);

  const dataAtual = cidades?.meta?.data_atual;
  if (!dataAtual) throw new Error('meta.data_atual ausente na resposta de cidades');
  if (estados?.meta?.data_atual && estados.meta.data_atual !== dataAtual) {
    console.warn(`Aviso: datas diferentes entre endpoints (${dataAtual} e ${estados.meta.data_atual})`);
  }

  const dataset = buildDataset({ cidades, estados, dataAtual });
  const numeros = resumo(dataset);

  await mkdir(dirname(outPath), { recursive: true });
  const tmpPath = `${outPath}.tmp`;
  await writeFile(tmpPath, `${JSON.stringify(dataset, null, 2)}\n`, 'utf8');
  await rename(tmpPath, outPath);

  console.log(
    `OK: ${numeros.concursos} concursos em ${numeros.locais} locais ` +
      `(${numeros.porTipo.cidade} cidades, ${numeros.porTipo.estado} estados, ` +
      `${numeros.porTipo.nacional} nacional).`,
  );
  console.log(`Dados de ${dataAtual}. Arquivo: ${outPath}`);
}

main().catch((erro) => {
  console.error(`Erro ao atualizar os dados: ${erro.message}`);
  process.exitCode = 1;
});
