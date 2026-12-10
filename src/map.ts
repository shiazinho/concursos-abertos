import {
  AttributionControl,
  Map,
  NavigationControl,
  Popup,
  setWorkerUrl,
  type GeoJSONSource,
  type LngLatBoundsLike,
  type MapGeoJSONFeature,
  type MapLayerMouseEvent,
  type MapLibreMap,
  type PaddingOptions,
} from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { boundsByUf, type GeoBounds } from './geo';
import type { Local } from './types';

// O worker do MapLibre é publicado como asset pelo Vite. Sem isso, o caminho
// calculado a partir do bundle aponta para um arquivo que não existe.
setWorkerUrl(workerUrl);

const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';
const SOURCE_ID = 'locais';
const SOURCE_LABELS = 'locais-nomes';
const LAYER_CLUSTERS = 'clusters';
const LAYER_CLUSTER_COUNT = 'cluster-count';
const LAYER_POINTS = 'locais-pontos';

const ESTADOS_SOURCE = 'estados-br';
const LAYER_ESTADOS = 'estados-br-linhas';
const LAYER_ESTADOS_NOMES = 'estados-br-nomes';
const LAYER_CIDADES_NOMES = 'locais-cidades-nomes';
const MASCARA_SOURCE = 'america-do-sul-mascara';
const LAYER_MASCARA = 'america-do-sul-mascara';

const FONTE_REGULAR = ['Noto Sans Regular'];
const FONTE_BOLD = ['Noto Sans Bold'];

// Limite de navegação: apenas a América do Sul (inclui as ilhas do Pacífico
// que aparecem na base do Natural Earth, mas não outros continentes).
const AMERICA_DO_SUL_BOUNDS: LngLatBoundsLike = [
  [-95, -58],
  [-30, 15],
];

const BRASIL_BOUNDS: LngLatBoundsLike = [
  [-74, -34],
  [-34, 6],
];

export interface MapController {
  map: MapLibreMap;
  setData: (locais: Local[]) => void;
  focusLocal: (local: Local) => void;
  focusUf: (uf: string) => Promise<void>;
  resetView: (duration?: number) => void;
}

function popupContent(title: string, subtitle: string): HTMLElement {
  const root = document.createElement('div');
  root.className = 'map-popup';

  const strong = document.createElement('strong');
  strong.textContent = title;
  root.append(strong);

  const small = document.createElement('span');
  small.textContent = subtitle;
  root.append(small);

  return root;
}

function featureTitle(feature: MapGeoJSONFeature): string {
  const nome = String(feature.properties?.nome ?? '');
  const uf = feature.properties?.uf ? ` · ${feature.properties.uf}` : '';
  return `${nome}${uf}`;
}

/**
 * Adiciona as camadas geográficas próprias:
 * - divisas estaduais do IBGE, sempre visíveis e abaixo dos rótulos da base;
 * - máscara que cobre tudo fora da América do Sul, acima dos rótulos da base
 *   para que nomes de outros países não apareçam;
 * - a camada `boundary_3` do OpenFreeMap é escondida para não duplicar as
 *   divisas estaduais (ela só apareceria a partir do zoom 8).
 *
 * Os rótulos do mapa base (`place`) trazem países, estados e cidades do mundo
 * inteiro e não têm código de país fora das feições de país, então não há como
 * filtrá-los por `iso_a2`. Em vez disso eles são escondidos e os nomes
 * brasileiros são desenhados a partir das nossas próprias fontes: as UFs da
 * malha do IBGE e as cidades com concursos.
 */
function addGeoLayers(map: MapLibreMap): void {
  if (map.getLayer('boundary_3')) {
    map.setLayoutProperty('boundary_3', 'visibility', 'none');
  }

  for (const layer of map.getStyle().layers ?? []) {
    if (layer.type === 'symbol' && layer['source-layer'] === 'place') {
      map.setLayoutProperty(layer.id, 'visibility', 'none');
    }
  }

  const firstSymbol = map.getStyle().layers?.find((layer) => layer.type === 'symbol');

  map.addSource(ESTADOS_SOURCE, {
    type: 'geojson',
    data: './data/estados-br.geojson',
  });

  map.addLayer(
    {
      id: LAYER_ESTADOS,
      type: 'line',
      source: ESTADOS_SOURCE,
      layout: {
        'line-join': 'round',
        'line-cap': 'round',
      },
      paint: {
        'line-color': '#7c8798',
        'line-width': [
          'interpolate',
          ['linear'],
          ['zoom'],
          3,
          0.5,
          5,
          0.9,
          8,
          1.2,
          12,
          2,
        ],
        'line-opacity': 0.85,
      },
    },
    firstSymbol?.id,
  );

  map.addLayer(
    {
      id: LAYER_ESTADOS_NOMES,
      type: 'symbol',
      source: ESTADOS_SOURCE,
      minzoom: 4,
      layout: {
        'text-field': ['get', 'nome'],
        'text-font': FONTE_BOLD,
        'text-size': ['interpolate', ['linear'], ['zoom'], 4, 9.5, 6, 11.5, 9, 13.5],
        'text-letter-spacing': 0.04,
        'text-max-width': 8,
        'text-padding': 2,
      },
      paint: {
        'text-color': '#64748b',
        'text-halo-color': 'rgba(255, 255, 255, 0.92)',
        'text-halo-width': 1.3,
      },
    },
    firstSymbol?.id,
  );

  map.addSource(MASCARA_SOURCE, {
    type: 'geojson',
    data: './data/america-do-sul-mascara.geojson',
  });

  // A mesma cor da água do Positron faz a máscara se fundir com o oceano.
  // O fade a partir do zoom 6 evita que a costa simplificada do Natural
  // Earth apareça desalinhada em zoom alto.
  map.addLayer({
    id: LAYER_MASCARA,
    type: 'fill',
    source: MASCARA_SOURCE,
    maxzoom: 8,
    paint: {
      'fill-color': 'rgb(194, 200, 202)',
      'fill-antialias': true,
      'fill-opacity': ['interpolate', ['linear'], ['zoom'], 0, 1, 6, 1, 7.5, 0],
    },
  });
}

export async function createMap(
  container: HTMLElement,
  onSelect: (id: string) => void,
  onClose: () => void,
): Promise<MapController> {
  const map = new Map({
    container,
    style: STYLE_URL,
    center: [-51.5, -14],
    zoom: window.matchMedia('(max-width: 720px)').matches ? 3.1 : 3.5,
    minZoom: 2.4,
    maxZoom: 16,
    maxBounds: AMERICA_DO_SUL_BOUNDS,
    renderWorldCopies: false,
    attributionControl: false,
    dragRotate: false,
    pitchWithRotate: false,
  });

  map.addControl(new NavigationControl({ showCompass: false }), 'bottom-right');
  map.addControl(
    new AttributionControl({
      compact: true,
      customAttribution:
        '<a href="https://openfreemap.org" target="_blank" rel="noopener noreferrer">OpenFreeMap</a> · ' +
        '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> · ' +
        '<a href="https://www.ibge.gov.br/geociencias/organizacao-do-territorio/malhas-territoriais.html" target="_blank" rel="noopener noreferrer">IBGE</a> · ' +
        '<a href="https://www.naturalearthdata.com/" target="_blank" rel="noopener noreferrer">Natural Earth</a> · ' +
        '<a href="https://www.pciconcursos.com.br/concursos/" target="_blank" rel="noopener noreferrer">PCI Concursos</a>',
    }),
    'bottom-right',
  );

  map.on('error', (event) => {
    console.warn('Erro no mapa:', event.error);
  });

  // Os limites de cada UF saem da mesma malha desenhada no mapa, para que o
  // zoom de um estado selecionado enquadre exatamente o seu contorno.
  const ufBoundsPromise: Promise<ReadonlyMap<string, GeoBounds> | null> = fetch(
    './data/estados-br.geojson',
  )
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json() as Promise<unknown>;
    })
    .then(boundsByUf)
    .catch((error: unknown) => {
      console.warn('Não foi possível carregar os limites das UFs:', error);
      return null;
    });

  await new Promise<void>((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      reject(new Error('Tempo esgotado ao carregar o mapa.'));
    }, 20_000);

    map.once('load', () => {
      window.clearTimeout(timeout);
      resolve();
    });
  });

  addGeoLayers(map);

  map.addSource(SOURCE_ID, {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] },
    cluster: true,
    clusterMaxZoom: 13,
    clusterRadius: 48,
    clusterProperties: {
      concursos: ['+', ['get', 'total']],
      cidade: ['+', ['case', ['==', ['get', 'tipo'], 'cidade'], 1, 0]],
      estado: ['+', ['case', ['==', ['get', 'tipo'], 'estado'], 1, 0]],
      nacional: ['+', ['case', ['==', ['get', 'tipo'], 'nacional'], 1, 0]],
    },
  });

  map.addSource(SOURCE_LABELS, {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] },
  });

  map.addLayer({
    id: LAYER_CLUSTERS,
    type: 'circle',
    source: SOURCE_ID,
    filter: ['has', 'point_count'],
    paint: {
      'circle-color': [
        'case',
        ['==', ['get', 'nacional'], ['get', 'point_count']],
        '#7c3aed',
        ['==', ['get', 'estado'], ['get', 'point_count']],
        '#d97706',
        ['==', ['get', 'cidade'], ['get', 'point_count']],
        '#2563eb',
        '#0f172a',
      ],
      'circle-radius': ['step', ['get', 'concursos'], 16, 10, 20, 50, 26, 200, 34],
      'circle-stroke-width': 3,
      'circle-stroke-color': 'rgba(255, 255, 255, 0.9)',
      'circle-opacity': 0.92,
    },
  });

  map.addLayer({
    id: LAYER_CLUSTER_COUNT,
    type: 'symbol',
    source: SOURCE_ID,
    filter: ['has', 'point_count'],
    layout: {
      'text-field': ['get', 'concursos'],
      'text-font': ['Noto Sans Bold'],
      'text-size': ['step', ['get', 'concursos'], 12, 10, 13, 50, 14, 200, 15],
      'text-allow-overlap': true,
    },
    paint: {
      'text-color': '#ffffff',
    },
  });

  map.addLayer({
    id: LAYER_POINTS,
    type: 'circle',
    source: SOURCE_ID,
    filter: ['!', ['has', 'point_count']],
    paint: {
      'circle-color': [
        'match',
        ['get', 'tipo'],
        'cidade',
        '#2563eb',
        'estado',
        '#d97706',
        'nacional',
        '#7c3aed',
        '#64748b',
      ],
      'circle-radius': ['step', ['get', 'total'], 9, 3, 12, 8, 16, 20, 22],
      'circle-stroke-width': 2.5,
      'circle-stroke-color': '#ffffff',
      'circle-opacity': 0.95,
    },
  });

  // Nome da cidade abaixo do marcador: substitui os rótulos do mapa base, que
  // traziam cidades de fora do Brasil.
  map.addLayer({
    id: LAYER_CIDADES_NOMES,
    type: 'symbol',
    source: SOURCE_LABELS,
    filter: ['==', ['get', 'tipo'], 'cidade'],
    minzoom: 5,
    layout: {
      'text-field': ['get', 'nome'],
      'text-font': FONTE_REGULAR,
      'text-size': ['interpolate', ['linear'], ['zoom'], 5, 10, 9, 12, 13, 13],
      'text-anchor': 'top',
      'text-offset': [0, 1.5],
      'text-max-width': 9,
      'text-padding': 3,
      // Cidades com mais concursos ganham a colisão de rótulos.
      'symbol-sort-key': ['-', ['get', 'total']],
    },
    paint: {
      'text-color': '#1e293b',
      'text-halo-color': 'rgba(255, 255, 255, 0.95)',
      'text-halo-width': 1.4,
    },
  });

  const hoverPopup = new Popup({
    closeButton: false,
    closeOnClick: false,
    offset: 12,
    className: 'map-tooltip',
  });

  map.on('mouseenter', LAYER_POINTS, () => {
    map.getCanvas().style.cursor = 'pointer';
  });

  map.on('mouseleave', LAYER_POINTS, () => {
    map.getCanvas().style.cursor = '';
    hoverPopup.remove();
  });

  map.on('mousemove', LAYER_POINTS, (event) => {
    const feature = event.features?.[0];
    if (!feature) return;
    const total = Number(feature.properties?.total ?? 1);
    hoverPopup
      .setLngLat(event.lngLat)
      .setDOMContent(
        popupContent(featureTitle(feature), `${total} ${total === 1 ? 'concurso' : 'concursos'}`),
      )
      .addTo(map);
  });

  map.on('mouseenter', LAYER_CLUSTERS, () => {
    map.getCanvas().style.cursor = 'pointer';
  });

  map.on('mouseleave', LAYER_CLUSTERS, () => {
    map.getCanvas().style.cursor = '';
    hoverPopup.remove();
  });

  map.on('mousemove', LAYER_CLUSTERS, (event) => {
    const feature = event.features?.[0];
    if (!feature) return;
    const concursos = Number(feature.properties?.concursos ?? 0);
    hoverPopup
      .setLngLat(event.lngLat)
      .setDOMContent(
        popupContent(
          `${concursos} ${concursos === 1 ? 'concurso' : 'concursos'}`,
          'Clique para aproximar',
        ),
      )
      .addTo(map);
  });

  let suppressMapClick = false;

  map.on('click', LAYER_CLUSTERS, (event: MapLayerMouseEvent) => {
    suppressMapClick = true;
    const feature = event.features?.[0];
    if (!feature) return;

    const clusterId = feature.properties?.cluster_id;
    const coordinates = (feature.geometry as { coordinates: [number, number] }).coordinates;
    const source = map.getSource(SOURCE_ID) as GeoJSONSource;

    source.getClusterExpansionZoom(clusterId).then((zoom) => {
      map.easeTo({ center: coordinates, zoom: Math.min(zoom + 0.2, 14), duration: 450 });
    });
  });

  map.on('click', LAYER_POINTS, (event: MapLayerMouseEvent) => {
    suppressMapClick = true;
    const id = event.features?.[0]?.properties?.id;
    if (typeof id === 'string') onSelect(id);
  });

  map.on('click', () => {
    if (suppressMapClick) {
      suppressMapClick = false;
      return;
    }
    onClose();
  });

  const setData = (locais: Local[]): void => {
    const source = map.getSource(SOURCE_ID) as GeoJSONSource | undefined;
    if (!source) return;

    const collection = {
      type: 'FeatureCollection' as const,
      features: locais.map((local) => ({
        type: 'Feature' as const,
        id: local.id,
        geometry: {
          type: 'Point' as const,
          coordinates: [local.lng, local.lat] as [number, number],
        },
        properties: {
          id: local.id,
          tipo: local.tipo,
          nome: local.nome,
          uf: local.uf,
          total: local.concursos.length,
        },
      })),
    };

    source.setData(collection);

    // A fonte dos rótulos não agrupa: o nome da cidade continua aparecendo
    // mesmo quando o marcador está dentro de um cluster.
    const labels = map.getSource(SOURCE_LABELS) as GeoJSONSource | undefined;
    labels?.setData(collection);
  };

  const resetView = (duration = 600): void => {
    const mobile = window.matchMedia('(max-width: 720px)').matches;
    map.fitBounds(BRASIL_BOUNDS, {
      padding: mobile
        ? { top: window.innerHeight * 0.5, bottom: 24, left: 16, right: 16 }
        : { top: 40, bottom: 40, left: 430, right: 40 },
      duration,
    });
  };

  const focusLocal = (local: Local): void => {
    const zoom = local.tipo === 'cidade' ? 8 : 5.5;
    map.easeTo({
      center: [local.lng, local.lat],
      zoom: Math.max(map.getZoom(), zoom),
      duration: 500,
    });
  };

  // Reserva o espaço dos cartões sobrepostos (filtros à esquerda, lista à
  // direita) para que o estado selecionado não fique escondido atrás deles.
  const focusPadding = (): PaddingOptions => {
    const { clientWidth: width, clientHeight: height } = map.getContainer();

    if (width <= 720) {
      return { top: height * 0.38, bottom: height * 0.34, left: 16, right: 16 };
    }

    const lateral = Math.min(430, width * 0.32);
    return { top: 32, bottom: 40, left: lateral, right: lateral };
  };

  const focusUf = async (uf: string): Promise<void> => {
    const bounds = await ufBoundsPromise;
    const box = bounds?.get(uf);

    if (!box) {
      resetView();
      return;
    }

    map.fitBounds(
      [
        [box.minLng, box.minLat],
        [box.maxLng, box.maxLat],
      ],
      { padding: focusPadding(), duration: 700, maxZoom: 9 },
    );
  };

  return { map, setData, focusLocal, focusUf, resetView };
}
