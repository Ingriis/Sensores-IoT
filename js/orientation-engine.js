export const wrapDegrees = (value) => ((value + 180) % 360 + 360) % 360 - 180;
export const relativeOrientation = (sample, neutral) => ({ beta:wrapDegrees(sample.beta-neutral.beta), gamma:wrapDegrees(sample.gamma-neutral.gamma), alpha:wrapDegrees(sample.alpha-neutral.alpha) });
export function orientationCandidate(relative, config) {
  if (!relative || Object.values(relative).some((v)=>!Number.isFinite(v))) return null;
  const axes=[];
  if (Math.abs(relative.beta)>=config.deadZoneTracksDeg) axes.push({ axis:'pitch', direction:relative.beta>0?'AVANZAR':'RETROCEDER', value:relative.beta });
  if (Math.abs(relative.gamma)>=config.deadZoneTracksDeg) axes.push({ axis:'tracks', direction:relative.gamma>0?'GIRAR_DERECHA':'GIRAR_IZQUIERDA', value:relative.gamma });
  if (Math.abs(relative.alpha)>=config.deadZoneCabDeg) axes.push({ axis:'cab', direction:relative.alpha>0?'GIRAR_DERECHA_CABINA':'GIRAR_IZQUIERDA_CABINA', value:relative.alpha });
  if (axes.length>1) return { conflict:true, candidate:null };
  return { conflict:false, candidate:axes[0]?.direction ?? 'DETENER', axis:axes[0]?.axis ?? 'neutral' };
}
