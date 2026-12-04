export class CommandController {
  constructor({ onCommand, onState=()=>{}, config }) { this.onCommand=onCommand; this.onState=onState; this.config=config; this.armed=false; this.held=false; this.neutral=false; this.candidate='DETENER'; this.since=0; this.suspended=false; this.busy=false; this.lastSent=''; }
  setNeutral(value) { this.neutral=Boolean(value); }
  setHeld(value) { this.held=Boolean(value); if (!this.held) this.disarm('Habilitación liberada'); else this.onState('ESPERANDO NEUTRAL'); }
  armIfReady() { if (!this.held || !this.neutral) return false; this.armed=true; this.onState('ARMADO'); return true; }
  update(candidate, now, valid=true) {
    if (!valid || !this.held) { if (this.armed) this.disarm(valid?'Habilitación liberada':'Muestra inválida'); return; }
    if (!this.armed && !this.armIfReady()) return;
    if (this.suspended) return;
    if (candidate===this.candidate) { if (now-this.since>=this.config.stableMs && candidate!=='DETENER'&&!this.busy&&candidate!==this.lastSent) this.dispatch(candidate); return; }
    this.candidate=candidate; this.since=now;
    if (candidate==='DETENER') this.dispatch('DETENER');
  }
  async dispatch(name) { if(name===this.lastSent)return;this.lastSent=name;this.busy=true; this.onState('ENVIANDO'); try { await this.onCommand(name); } finally { this.busy=false; if(this.armed)this.onState('ARMADO'); } }
  disarm(reason='Desarmado') { const was=this.armed; this.armed=false; this.held=false; this.suspended=false; this.onState('DESARMADO'); if(was) return this.dispatch('DETENER'); }
  async stop(reason='DETENER solicitado') { const pending=this.disarm(reason); if(pending) return pending; return this.dispatch('DETENER'); }
}
