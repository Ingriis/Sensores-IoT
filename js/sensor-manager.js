export class SensorManager {
  constructor(onSample, onStatus = () => {}) { this.onSample = onSample; this.onStatus = onStatus; this.running = false; }
  async start() {
    if (!window.isSecureContext && !['localhost', '127.0.0.1'].includes(location.hostname)) throw new Error('Los sensores requieren HTTPS.');
    const orientationPermission = window.DeviceOrientationEvent?.requestPermission;
    const motionPermission = window.DeviceMotionEvent?.requestPermission;
    const requests=[];
    if(orientationPermission)requests.push(orientationPermission.call(DeviceOrientationEvent));
    if(motionPermission)requests.push(motionPermission.call(DeviceMotionEvent));
    if((await Promise.all(requests)).some((result)=>result!=='granted'))throw new Error('Permiso de sensores denegado.');
    if (!('DeviceOrientationEvent' in window) && !('ondeviceorientation' in window)) throw new Error('DeviceOrientation no está disponible.');
    if (!('DeviceMotionEvent' in window) && !('ondevicemotion' in window)) throw new Error('DeviceMotion no está disponible.');
    this.orientation=null;
    this.motion=null;
    this.orientationHandler = (e) => { this.orientation = { alpha:e.alpha, beta:e.beta, gamma:e.gamma, t:performance.now() }; this.emit(); };
    this.motionHandler = (e) => { this.motion = { acceleration:e.acceleration, includingGravity:e.accelerationIncludingGravity, rotationRate:e.rotationRate, t:performance.now() }; this.emit(); };
    window.addEventListener('deviceorientation', this.orientationHandler); window.addEventListener('devicemotion', this.motionHandler);
    this.running = true; this.onStatus('active');
  }
  emit() { if (!this.running) return; this.onSample({ orientation:this.orientation, motion:this.motion, screenAngle:screen.orientation?.angle ?? window.orientation ?? 0, now:performance.now() }); }
  stop() { if (!this.running) return; window.removeEventListener('deviceorientation',this.orientationHandler); window.removeEventListener('devicemotion',this.motionHandler); this.orientationHandler=this.motionHandler=null; this.running=false; this.onStatus('inactive'); }
}
