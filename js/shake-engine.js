export class ShakeEngine {
  constructor(config) { this.config=config; this.lastAt=-Infinity; this.previous=0; this.phaseAt=0; this.phase=0; }
  update(verticalMps2, now, valid) {
    if (!valid || !Number.isFinite(verticalMps2)) { this.phase=0; return null; }
    if (now-this.lastAt<this.config.shakeLockoutMs) return null;
    const v=verticalMps2;
    if (this.phase===0 && Math.abs(v)>=this.config.shakeThresholdMps2) { this.phase=1; this.phaseAt=now; this.firstSign=Math.sign(v); this.previous=v; return null; }
    if (this.phase===1) {
      if (now-this.phaseAt>this.config.shakeWindowMs) { this.phase=0; }
      else if (now-this.phaseAt>=(this.config.shakeMinWindowMs??100) && Math.sign(v)===-this.firstSign && Math.abs(v)>=this.config.shakeThresholdMps2*0.45) {
        const direction=this.firstSign>0?'SUBIR_HORQUILLAS':'BAJAR_HORQUILLAS'; this.lastAt=now; this.phase=0; return { direction, simulatedPulseMs:this.config.simulatedPulseMs };
      }
    }
    this.previous=v; return null;
  }
  reset() { this.phase=0; }
}
