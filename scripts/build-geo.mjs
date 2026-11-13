import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Malha estadual do IBGE (27 UFs) e países da América do Sul do Natural Earth.
const IBGE_UF_URL =
  'https://servicodados.ibge.gov.br/api/v3/malhas/paises/BR?formato=application/vnd.geo+json&qualidade=minima&intrarregiao=UF';
const NATURAL_EARTH_URL =
  'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson';

const DIR = fileURLToPath(new URL('../public/data/', import.meta.url));

const UF_POR_CODIGO = {
  11: 'RO',
  12: 'AC',
  13: 'AM',
  14: 'RR',
  15: 'PA',
  16: 'AP',
  17: 'TO',
  21: 'MA',
  22: 'PI',
  23: 'CE',
  24: 'RN',
  25: 'PB',
  26: 'PE',
  27: 'AL',
  28: 'SE',
  29: 'BA',
  31: 'MG',
  32: 'ES',
  33: 'RJ',
  35: 'SP',
  41: 'PR',
  42: 'SC',
  43: 'RS',
  50: 'MS',
  51: 'MT',
  52: 'GO',
  53: 'DF',
};

const UF_NOME = {
  AC: 'Acre',
  AL: 'Alagoas',
  AM: 'Amazonas',
  AP: 'Amapá',
  BA: 'Bahia',
  CE: 'Ceará',
  DF: 'Distrito Federal',
  ES: 'Espírito Santo',
  GO: 'Goiás',
  MA: 'Maranhão',
  MG: 'Minas Gerais',
  MS: 'Mato Grosso do Sul',
  MT: 'Mato Grosso',
  PA: 'Pará',
  PB: 'Paraíba',
  PE: 'Pernambuco',
  PI: 'Piauí',
  PR: 'Paraná',
  RJ: 'Rio de Janeiro',
  RN: 'Rio Grande do Norte',
  RO: 'Rondônia',
  RR: 'Roraima',
  RS: 'Rio Grande do Sul',
  SC: 'Santa Catarina',
  SE: 'Sergipe',
  SP: 'São Paulo',
  TO: 'Tocantins',
};

// A Guiana Francesa pertence à França no Natural Earth, mas fica na América
// do Sul. Sem esse recorte extra ela apareceria coberta pela máscara.
const GUIANA_FRANCESA = { minLng: -55, maxLng: -50, minLat: 1, maxLat: 7 };

function roundCoord(value) {
  return Math.round(value * 1e5) / 1e5;
}

function roundRing(ring) {
  return ring.map(([lng, lat]) => [roundCoord(lng), roundCoord(lat)]);
}

function closeRing(ring) {
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (!first || !last) return ring;
  if (first[0] === last[0] && first[1] === last[1]) return ring;
  return [...ring, [first[0], first[1]]];
}

function signedArea(ring) {
  let area = 0;
  for (let i = 0; i < ring.length - 1; i += 1) {
    area += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  }
  return area / 2;
}

/** Buracos seguem o sentido horário, como pede o RFC 7946. */
function asHole(ring) {
  let result = closeRing(roundRing(ring));
  if (signedArea(result) > 0) {
    result = [result[0], ...result.slice(1, -1).reverse(), result[0]];
  }
  return result;
}

function polygonsOf(geometry) {
  if (geometry.type === 'Polygon') return [geometry.coordinates];
  if (geometry.type === 'MultiPolygon') return geometry.coordinates;
  return [];
}

function ringBox(ring) {
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;

  for (const [lng, lat] of ring) {
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }

  return { minLng, minLat, maxLng, maxLat };
}

function insideBox(box, bounds) {
  const lng = (box.minLng + box.maxLng) / 2;
  const lat = (box.minLat + box.maxLat) / 2;
  return (
    lng >= bounds.minLng &&
    lng <= bounds.maxLng &&
    lat >= bounds.minLat &&
    lat <= bounds.maxLat
  );
}

async function fetchJson(url, label) {
  let lastError;

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { 'user-agent': 'concursos-abertos/0.1 (dados geograficos)' },
        signal: AbortSignal.timeout(60_000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.json();
    } catch (error) {
      lastError = error;
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
    }
  }

  throw new Error(`Falha ao baixar ${label}: ${lastError?.message ?? lastError}`);
}

function buildEstados(ibge) {
  const features = (ibge.features ?? []).map((feature) => {
    const codigo = String(feature.properties?.codarea ?? '');
    const uf = UF_POR_CODIGO[codigo];
    if (!uf) throw new Error(`Código de UF desconhecido: ${codigo}`);

    return {
      type: 'Feature',
      properties: { codarea: codigo, uf, nome: UF_NOME[uf] },
      geometry: feature.geometry,
    };
  });

  if (features.length !== 27) {
    throw new Error(`Esperadas 27 UFs, recebidas ${features.length}`);
  }

  return { type: 'FeatureCollection', features };
}

function buildMascara(naturalEarth) {
  const holes = [];

  for (const feature of naturalEarth.features ?? []) {
    const properties = feature.properties ?? {};
    const isSouthAmerica = properties.CONTINENT === 'South America';

    for (const polygon of polygonsOf(feature.geometry)) {
      const exterior = polygon[0];
      if (!exterior?.length) continue;

      if (!isSouthAmerica) {
        // Só a Guiana Francesa interessa fora dos países marcados como
        // América do Sul; as demais partes ultramarinas da França ficam fora.
        if (properties.NAME !== 'France') continue;
        if (!insideBox(ringBox(exterior), GUIANA_FRANCESA)) continue;
      }

      holes.push(asHole(exterior));
    }
  }

  if (holes.length < 14) {
    throw new Error(`Esperados ao menos 14 recortes sul-americanos, recebidos ${holes.length}`);
  }

  const world = [
    [-180, -85],
    [180, -85],
    [180, 85],
    [-180, 85],
    [-180, -85],
  ];

  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { tipo: 'mascara' },
        geometry: { type: 'Polygon', coordinates: [world, ...holes] },
      },
    ],
  };
}

function write(name, data) {
  const json = `${JSON.stringify(data)}\n`;
  writeFileSync(`${DIR}${name}`, json);
  console.log(`${name}: ${(Buffer.byteLength(json) / 1024).toFixed(1)} KB`);
}

async function main() {
  mkdirSync(DIR, { recursive: true });

  const [ibge, naturalEarth] = await Promise.all([
    fetchJson(IBGE_UF_URL, 'malha estadual do IBGE'),
    fetchJson(NATURAL_EARTH_URL, 'países do Natural Earth'),
  ]);

  const estados = buildEstados(ibge);
  const mascara = buildMascara(naturalEarth);

  write('estados-br.geojson', estados);
  write('america-do-sul-mascara.geojson', mascara);

  console.log(`UFs: ${estados.features.length}`);
  console.log(`Recortes da máscara: ${mascara.features[0].geometry.coordinates.length - 1}`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
