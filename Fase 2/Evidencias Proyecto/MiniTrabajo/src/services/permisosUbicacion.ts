import * as Location from 'expo-location';

export interface PermisoUbicacion {
  granted: boolean;
  status: 'granted' | 'denied';
  precise: boolean;
}

function esUbicacionPrecisa(
  permiso: Location.LocationPermissionResponse,
): boolean {
  if (!permiso.granted) return false;
  if (permiso.android) return permiso.android.accuracy === 'fine';
  if (permiso.ios) return permiso.ios.accuracy === 'full';
  return true;
}

export async function solicitarPermisoUbicacion(): Promise<PermisoUbicacion> {
  const actual = await Location.getForegroundPermissionsAsync();

  const permiso =
    actual.granted && esUbicacionPrecisa(actual)
      ? actual
      : await Location.requestForegroundPermissionsAsync();

  return {
    granted: permiso.granted,
    status: permiso.granted ? 'granted' : 'denied',
    precise: esUbicacionPrecisa(permiso),
  };
}
