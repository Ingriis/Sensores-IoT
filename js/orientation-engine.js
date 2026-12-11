export const wrapDegrees = (value) => ((value + 180) % 360 + 360) % 360 - 180;
export const relativeOrientation = (sample, neutral) => ({ beta:wrapDegrees(sample.beta-neutral.beta), gamma:wrapDegrees(sample.gamma-neutral.gamma), alpha:wrapDegrees(sample.alpha-neutral.alpha) });
export function orientationCandidate(relative, config) {
  if (!relative || Object.values(relative).some((v)=>!Number.isFinite(v))) return null;
  const pitch=relative.beta*(config.invertPitch===false?1:-1);
  const tracks=relative.gamma*(config.invertTracks===false?1:-1);
  const lift=relative.alpha*(config.invertCabin===false?1:-1);
  const moving = Math.abs(pitch) >= config.deadZoneTracksDeg;
  const steering = Math.abs(tracks) >= (config.deadZoneSteeringDeg ?? config.deadZoneTracksDeg);
  if (!moving && !steering && Math.abs(lift) >= config.deadZoneCabDeg) {
    return { conflict:false, candidate:lift > 0 ? 'BAJAR_HORQUILLAS' : 'SUBIR_HORQUILLAS', axis:'lift' };
  }
  if (!moving) {
    const turn = tracks > 0 ? 'GIRAR_DERECHA' : 'GIRAR_IZQUIERDA';
    return { conflict:false, candidate:steering ? turn : 'DETENER', axis:steering ? 'tracks' : 'neutral' };
  }
  const drive = pitch > 0 ? 'AVANZAR' : 'RETROCEDER';
  if (!steering) return { conflict:false, candidate:drive, axis:'pitch' };
  // Al retroceder, la referencia lateral se percibe invertida desde el puesto
  // del operador: atrás + derecha debe conservar el lado derecho del vehículo.
  const side = drive === 'RETROCEDER'
    ? (tracks > 0 ? 'IZQUIERDA' : 'DERECHA')
    : (tracks > 0 ? 'DERECHA' : 'IZQUIERDA');
  return { conflict:false, candidate:`${drive}_${side}`, axis:'drive+tracks' };
}

