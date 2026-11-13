import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import test from 'node:test';

const readGeo = (name) =>
  JSON.parse(readFileSync(new URL(`../public/data/${name}`, import.meta.url), 'utf8'));
const geoSize = (name) => statSync(new URL(`../public/data/${name}`, import.meta.url)).size;

const estados = readGeo('estados-br.geojson');
const mascara = readGeo('america-do-sul-mascara.geojson');

function bounds(coordinates) {
  const points = coordinates.flat(Infinity);
  const lngs = [];
  const lats = [];

  for (let i = 0; i < points.length; i += 2) {
    lngs.push(points[i]);
    lats.push(points[i + 1]);
  }

  return {
    minLng: Math.min(...lngs),
    maxLng: Math.max(...lngs),
    minLat: Math.min(...lats),
    maxLat: Math.max(...lats),
  };
}

function polygons(geometry) {
  if (geometry.type === 'Polygon') return [geometry.coordinates];
  return geometry.coordinates;
}

test('malha estadual tem as 27 UFs e fica dentro do Brasil', () => {
  assert.equal(estados.type, 'FeatureCollection');
  assert.equal(estados.features.length, 27);

  const ufs = estados.features.map((feature) => feature.properties.uf);
  assert.equal(new Set(ufs).size, 27);
  assert.ok(ufs.includes('DF'));

  for (const feature of estados.features) {
    assert.match(feature.geometry.type, /^(Polygon|MultiPolygon)$/);

    const box = bounds(feature.geometry.coordinates);
    assert.ok(box.minLng >= -75 && box.maxLng <= -33, `longitude fora do Brasil: ${feature.properties.uf}`);
    assert.ok(box.minLat >= -35 && box.maxLat <= 6, `latitude fora do Brasil: ${feature.properties.uf}`);
  }
});

test('máscara cobre o mundo e recorta toda a América do Sul', () => {
  assert.equal(mascara.type, 'FeatureCollection');
  assert.equal(mascara.features.length, 1);

  const [polygon] = polygons(mascara.features[0].geometry);
  const [outer, ...holes] = polygon;

  assert.deepEqual(outer, [
    [-180, -85],
    [180, -85],
    [180, 85],
    [-180, 85],
    [-180, -85],
  ]);
  // 13 países do Natural Earth + Guiana Francesa, alguns com ilhas.
  assert.ok(holes.length >= 14, `recortes insuficientes: ${holes.length}`);

  for (const hole of holes) {
    assert.deepEqual(hole[0], hole[hole.length - 1], 'anel do recorte precisa estar fechado');

    const box = bounds([hole]);
    assert.ok(box.minLng >= -115 && box.maxLng <= -30, 'recorte fora da América do Sul');
    assert.ok(box.minLat >= -58 && box.maxLat <= 15, 'recorte fora da América do Sul');
  }

  const brasil = holes.find((hole) => {
    const box = bounds([hole]);
    return box.minLng <= -70 && box.maxLng >= -40 && box.minLat <= -20 && box.maxLat >= 0;
  });
  assert.ok(brasil, 'o Brasil precisa estar entre os recortes da máscara');
});

test('arquivos geográficos continuam leves', () => {
  assert.ok(geoSize('estados-br.geojson') < 500_000);
  assert.ok(geoSize('america-do-sul-mascara.geojson') < 500_000);
});
