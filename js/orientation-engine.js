export const wrapDegrees = (value) => ((value + 180) % 360 + 360) % 360 - 180;
export const relativeOrientation = (sample, neutral) => ({ beta:wrapDegrees(sample.beta-neutral.beta), gamma:wrapDegrees(sample.gamma-neutral.gamma), alpha:wrapDegrees(sample.alpha-neutral.alpha) });
export function orientationCandidate(relative, config) {
  if (!relative || Object.values(relative).some((v)=>!Number.isFinite(v))) return null;
  const pitch=relative.beta*(config.invertPitch===false?1:-1);
  const tracks=relative.gamma*(config.invertTracks===false?1:-1);
  const moving = Math.abs(pitch) >= config.deadZoneTracksDeg;
  const steering = Math.abs(tracks) >= config.deadZoneTracksDeg;
  if (!moving) return { conflict:false, candidate:'DETENER', axis:steering ? 'steering-neutral' : 'neutral' };
  const drive = pitch > 0 ? 'AVANZAR' : 'RETROCEDER';
  if (!steering) return { conflict:false, candidate:drive, axis:'pitch' };
  const side = tracks > 0 ? 'DERECHA' : 'IZQUIERDA';
  return { conflict:false, candidate:`${drive}_${side}`, axis:'drive+tracks' };
}

