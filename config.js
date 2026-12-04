export const CONFIG = Object.freeze({
  apiBaseUrl: 'https://vehiculo-iot-ingrid.duckdns.org',
  vehicleId: '1',
  wsUrl: 'wss://vehiculo-iot-ingrid.duckdns.org/ws/vehicles/1',
  staleAfterMs: 1000,
  deadZoneTracksDeg: 10,
  deadZoneCabDeg: 15,
  stableMs: 250,
  shakeThresholdMps2: 5,
  shakeWindowMs: 250,
  shakeLockoutMs: 800,
  simulatedPulseMs: 500,
  allowGravityEstimate: false,
});

export function validateConfig(config = CONFIG) {
  const api = new URL(config.apiBaseUrl);
  const ws = new URL(config.wsUrl);
  if (api.protocol !== 'https:' || ws.protocol !== 'wss:') throw new Error('API HTTPS y WSS son obligatorios.');
  if (!/^\d+$/.test(String(config.vehicleId))) throw new Error('ID de vehículo no válido.');
  return config;
}
