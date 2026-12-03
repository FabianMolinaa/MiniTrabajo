import type { TrabajoUI } from '../services/trabajos';
import {
  aproximarUbicacion,
  esUbicacionEnRM,
  LIMITES_RM,
  type Coordenadas,
} from './ubicacion';

// Encuadre inicial del mapa y referencia de respaldo.
export const SANTIAGO_REGION_DEFAULT = {
  latitude: -33.4489,
  longitude: -70.6693,
  latitudeDelta: 0.09,
  longitudeDelta: 0.09,
};

function hashString(texto: string): number {
  let hash = 0;
  for (let i = 0; i < texto.length; i++) {
    hash = Math.imul(31, hash) + texto.charCodeAt(i);
    hash |= 0;
  }
  return hash >>> 0;
}

export function obtenerCoordenadasTrabajo(trabajo: TrabajoUI): Coordenadas {
  const lat = Number(trabajo.latitud);
  const lng = Number(trabajo.longitud);
  const comunaLat = Number(trabajo.comunaLatitud);
  const comunaLng = Number(trabajo.comunaLongitud);

  let base: Coordenadas;

  if (esUbicacionEnRM(lat, lng)) {
    base = aproximarUbicacion({ latitude: lat, longitude: lng });
  } else if (esUbicacionEnRM(comunaLat, comunaLng)) {
    base = { latitude: comunaLat, longitude: comunaLng };
  } else {
    base = SANTIAGO_REGION_DEFAULT;
  }

  // Separación visual estable, de hasta unos 85 m, para distinguir pines.
  // La protección del GPS proviene de la cuadrícula aproximada guardada.
  const semilla = hashString(trabajo.id || trabajo.titulo);
  const offsetLat = ((semilla % 101) - 50) * 0.000015;
  const offsetLng = ((Math.floor(semilla / 101) % 101) - 50) * 0.000018;

  return {
    latitude: Math.max(
      LIMITES_RM.LAT_MIN,
      Math.min(LIMITES_RM.LAT_MAX, base.latitude + offsetLat),
    ),
    longitude: Math.max(
      LIMITES_RM.LNG_MIN,
      Math.min(LIMITES_RM.LNG_MAX, base.longitude + offsetLng),
    ),
  };
}

export const lightMapStyle = [
  {
    elementType: 'geometry',
    stylers: [{ color: '#F5F5F3' }],
  },
  {
    elementType: 'labels.text.stroke',
    stylers: [{ color: '#FFFFFF' }],
  },
  {
    elementType: 'labels.text.fill',
    stylers: [{ color: '#6E6A66' }],
  },
  {
    featureType: 'administrative.locality',
    elementType: 'labels.text.fill',
    stylers: [{ color: '#44403C' }],
  },
  {
    featureType: 'poi',
    elementType: 'labels.text.fill',
    stylers: [{ color: '#78716C' }],
  },
  {
    featureType: 'poi.park',
    elementType: 'geometry',
    stylers: [{ color: '#D2E8D2' }],
  },
  {
    featureType: 'poi.park',
    elementType: 'labels.text.fill',
    stylers: [{ color: '#4B7A4B' }],
  },
  {
    featureType: 'road',
    elementType: 'geometry',
    stylers: [{ color: '#FFFFFF' }],
  },
  {
    featureType: 'road',
    elementType: 'geometry.stroke',
    stylers: [{ color: '#E7E5E4' }],
  },
  {
    featureType: 'road',
    elementType: 'labels.text.fill',
    stylers: [{ color: '#78716C' }],
  },
  {
    featureType: 'road.highway',
    elementType: 'geometry',
    stylers: [{ color: '#FFFFFF' }],
  },
  {
    featureType: 'road.highway',
    elementType: 'geometry.stroke',
    stylers: [{ color: '#D6D3D1' }],
  },
  {
    featureType: 'road.highway',
    elementType: 'labels.text.fill',
    stylers: [{ color: '#57534E' }],
  },
  {
    featureType: 'transit',
    elementType: 'geometry',
    stylers: [{ color: '#ECEBE9' }],
  },
  {
    featureType: 'transit.station',
    elementType: 'labels.text.fill',
    stylers: [{ color: '#57534E' }],
  },
  {
    featureType: 'water',
    elementType: 'geometry',
    stylers: [{ color: '#C8E0F4' }],
  },
  {
    featureType: 'water',
    elementType: 'labels.text.fill',
    stylers: [{ color: '#5B8FB9' }],
  },
  {
    featureType: 'water',
    elementType: 'labels.text.stroke',
    stylers: [{ color: '#FFFFFF' }],
  },
];

export const darkMapStyle = lightMapStyle;
