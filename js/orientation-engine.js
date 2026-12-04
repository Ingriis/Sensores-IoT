export const wrapDegrees = (value) => ((value + 180) % 360 + 360) % 360 - 180;
export const relativeOrientation = (sample, neutral) => ({ beta:wrapDegrees(sample.beta-neutral.beta), gamma:wrapDegrees(sample.gamma-neutral.gamma), alpha:wrapDegrees(sample.alpha-neutral.alpha) });
export function filterOrientation(previous, sample, gain = 0.35) {
  if (!previous) return sample;
  return {
    alpha: wrapDegrees(previous.alpha + gain * wrapDegrees(sample.alpha - previous.alpha)),
    beta: wrapDegrees(previous.beta + gain * wrapDegrees(sample.beta - previous.beta)),
    gamma: wrapDegrees(previous.gamma + gain * wrapDegrees(sample.gamma - previous.gamma)),
  };
}
export function orientationCandidate(relative, config, active='DETENER') {
  if (!relative || Object.values(relative).some((v)=>!Number.isFinite(v))) return null;
  const pitch=relative.beta*(config.invertPitch===false?1:-1);
  const tracks=relative.gamma*(config.invertTracks===false?1:-1);
  const cabin=relative.alpha*(config.invertCabin===false?1:-1);
  const axes=[];
  for(const [value, threshold, axis, positive, negative] of [
    [pitch,config.deadZoneTracksDeg,'pitch','AVANZAR','RETROCEDER'],
    [tracks,config.deadZoneTracksDeg,'tracks','GIRAR_DERECHA','GIRAR_IZQUIERDA'],
    [cabin,config.deadZoneCabDeg,'cab','GIRAR_DERECHA_CABINA','GIRAR_IZQUIERDA_CABINA'],
  ]){
    const direction=value>0?positive:negative;
    const score=Math.abs(value)/threshold;
    if(score >= (direction===active ? 0.8 : 1))axes.push({axis,direction,score});
  }
  axes.sort((a,b)=>b.score-a.score);
  if (axes.length>1&&axes[0].score<axes[1].score*(config.axisDominanceRatio??1.2)) return { conflict:true, candidate:null };
  return { conflict:false, candidate:axes[0]?.direction ?? 'DETENER', axis:axes[0]?.axis ?? 'neutral' };
}
