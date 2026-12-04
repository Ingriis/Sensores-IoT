import { CONFIG, validateConfig } from '../config.js?v=tracks-right-1';
import { SensorManager } from './sensor-manager.js?v=hold-control-1';
import { filterOrientation, relativeOrientation, orientationCandidate } from './orientation-engine.js?v=hold-control-1';
import { ShakeEngine } from './shake-engine.js?v=hold-control-1';
import { CommandController } from './command-controller.js?v=hold-control-1';
import { ApiClient } from './api-client.js?v=hold-control-1';
import { WsClient } from './ws-client.js';
import { $, log, status } from './ui.js';

const config=validateConfig(CONFIG), api=new ApiClient(config), shake=new ShakeEngine(config);
let neutral=null, latest=null, catalog=[], local=true, screenAngle=0;
let filtered, lastOrientationTime, waitingForOrientation=false;
let apiReady=false, wsReady=false, commandVersion=0, pulseTimer, lastMotionTime;
const pretty={AVANZAR:'AVANZAR',RETROCEDER:'RETROCEDER',GIRAR_IZQUIERDA:'GIRO DE ORUGAS IZQUIERDA',GIRAR_DERECHA:'GIRO DE ORUGAS DERECHA',GIRAR_IZQUIERDA_CABINA:'GIRO DE CABINA IZQUIERDA',GIRAR_DERECHA_CABINA:'GIRO DE CABINA DERECHA',SUBIR_HORQUILLAS:'SUBIR PALA / HORQUILLAS',BAJAR_HORQUILLAS:'BAJAR PALA / HORQUILLAS',DETENER:'DETENER'};
const sensor=new SensorManager(onSample,(s)=>{ $('sensorState').textContent=s==='active'?'Activos':'Desactivados'; });
const ws=new WsClient(config.wsUrl,{onState:(s)=>{wsReady=s==='online';status('wsStatus','wsLed',s);if(s==='online')log('WebSocket conectado; no confirma conexión con hardware.');else if(s==='reconnecting'){controller.disarm('WSS perdido');log('WSS perdido: desarmado.');}},onMessage:onWsMessage});
const controller=new CommandController({config,onState:(s)=>{ $('armState').textContent=waitingForOrientation&&controller.armed?'PAUSADO':s; $('armState').classList.toggle('danger',s==='DESARMADO'||s==='ERROR'); if(s==='DESARMADO'){stopButtonText();clearTimeout(pulseTimer);shake.reset();} },onCommand:sendCommand});
function onSample(sample){if(sample.synthetic && !local)return;latest=sample;screenAngle=sample.screenAngle;const o=sample.orientation,m=sample.motion;const valid=o&&[o.alpha,o.beta,o.gamma].every(Number.isFinite);
  if(!o)return;
  if(!valid){controller.setNeutral(false);controller.disarm('Orientación inválida');return;}
  if(performance.now()-o.t>=config.staleAfterMs){pauseForOrientation();return;}
  const normalized=normalizeScreen(o,screenAngle); $('alpha').textContent=fmt(o.alpha);$('beta').textContent=fmt(o.beta);$('gamma').textContent=fmt(o.gamma);
  const displayedAcceleration=m?.acceleration||m?.includingGravity;
  if(displayedAcceleration){for(const [key,id] of [['x','accX'],['y','accY'],['z','accZ']])$(id).textContent=fmt(displayedAcceleration[key]);$('accSource').textContent=m?.acceleration?'Aceleración lineal del sensor':'Incluye gravedad · no se usa para sacudidas';}
  else { for(const id of ['accX','accY','accZ'])$(id).textContent='—'; $('accSource').textContent='Aceleración null: sacudidas deshabilitadas'; }
  $('phone').style.transform=`rotateX(${Math.max(-45,Math.min(45,normalized.beta))}deg) rotateY(${Math.max(-45,Math.min(45,normalized.gamma))}deg) rotateZ(${normalized.alpha}deg)`;
  if(neutral){const rel=relativeOrientation(normalized,neutral);$('relBeta').textContent=fmt(rel.beta);$('relGamma').textContent=fmt(rel.gamma);$('relAlpha').textContent=fmt(rel.alpha);$('compassValue').textContent=`${fmt(rel.alpha)}°`; $('compass').style.transform=`rotate(${-rel.alpha}deg)`;
    if(controller.suspended)return;
    controller.setNeutral(Math.abs(rel.beta)<config.deadZoneTracksDeg/2&&Math.abs(rel.gamma)<config.deadZoneTracksDeg/2&&Math.abs(rel.alpha)<config.deadZoneCabDeg/2);
    if(waitingForOrientation){
      if(!controller.neutral||controller.busy)return;
      waitingForOrientation=false;
      $('armState').textContent='ARMADO';
      log('Control disponible en neutral.');
    }
    if(m?.t!==lastMotionTime){
      lastMotionTime=m?.t;
      const freshMotion=m && sample.now-m.t<config.staleAfterMs;
      const reading=freshMotion ? projectVertical(m.acceleration,o) : null;
      const gesture=shake.update(reading,sample.now,controller.armed && Number.isFinite(reading));
      if(gesture){
        if(controller.suspended || controller.busy)return;
        if(controller.lastSent && controller.lastSent!=='DETENER'){controller.disarm('Conflicto con sacudida');return;}
        pulse(gesture.direction,gesture.simulatedPulseMs);
        return;
      }
    }
    if(shake.phase){if(controller.lastSent && controller.lastSent!=='DETENER')controller.disarm('Conflicto con sacudida');return;}
    if(o.t!==lastOrientationTime){filtered=filterOrientation(filtered,rel);lastOrientationTime=o.t;}
    const candidate=orientationCandidate(filtered,config,controller.lastSent);if(candidate?.conflict){$('gesture').textContent='Conflicto de ejes';controller.disarm('Conflicto de ejes');return;}
    const gesture=candidate?.candidate||'DETENER';$('gesture').textContent=pretty[gesture]||gesture;controller.update(gesture,sample.now,true);
  }
}
function normalizeScreen(o,angle){if(angle===90)return {...o,beta:o.gamma,gamma:-o.beta};if(angle===-90||angle===270)return {...o,beta:-o.gamma,gamma:o.beta};if(Math.abs(angle)===180)return {...o,beta:-o.beta,gamma:-o.gamma};return o;}
function projectVertical(a,o){if(!a)return null;const r=Math.PI/180,b=o.beta*r,g=o.gamma*r;if(![a.x,a.y,a.z].every(Number.isFinite))return null;return -Math.cos(b)*Math.sin(g)*a.x+Math.sin(b)*a.y+Math.cos(b)*Math.cos(g)*a.z;}
function fmt(v){return Number.isFinite(v)?Number(v).toFixed(1):'—';}
function findCommand(name){const aliases={GIRAR_IZQUIERDA_CABINA:['GIRAR_CABINA_IZQUIERDA','GIRAR_IZQUIERDA_CABINA'],GIRAR_DERECHA_CABINA:['GIRAR_CABINA_DERECHA','GIRAR_DERECHA_CABINA']};return catalog.find(c=>(aliases[name]||[name]).includes(c.nombre)&&Number(c.activo)!==0);}
async function sendCommand(name){
  const version=++commandVersion;
  $('command').textContent=pretty[name]||name;
  if(local){$('httpResult').textContent='Simulación local';log(`Comando local: ${name}`);return;}
  const found=findCommand(name);
  const id=Number(found?.id_comando);
  if(!Number.isSafeInteger(id)||id<=0){
    $('httpResult').textContent='Comando ausente del catálogo';
    log(`Sin código activo para ${name}.`,'error');
    if(name!=='DETENER')controller.disarm('Comando no disponible');
    return;
  }
  $('httpResult').textContent='Pendiente';
  try{
    const result=await api.sendCommand(config.vehicleId,id);
    if(version!==commandVersion)return;
    $('httpResult').textContent=`HTTP ${result.status} · aceptado`;
    log(`REST · ${name} · código ${found.codigo} · HTTP ${result.status}`);
  }catch(e){
    if(version!==commandVersion)return;
    $('httpResult').textContent=e.status?`HTTP ${e.status} · rechazado`:'Sin respuesta HTTP';
    showApiError(e.message);
    log(`Error REST · ${name} · ${e.message}`,'error');
    controller.disarm('Fallo REST');
    if(name==='DETENER')controller.lastSent='';
    $('armState').textContent='ERROR';
  }
}
function onWsMessage(message){
  if(message?.type!=='movement'||Number(message.id_vehiculo)!==Number(config.vehicleId))return;
  const detail=`movement · vehículo ${message.id_vehiculo} · código ${message.codigo} · ${message.timestamp||'sin hora'}`;
  $('lastEvent').textContent=detail;
  log(`Evento WSS recibido: ${detail}`);
}
function pulse(name,duration){
  if(!controller.armed||controller.busy||controller.suspended||waitingForOrientation)return;
  if(controller.lastSent && controller.lastSent!=='DETENER')return;
  controller.suspended=true;
  void controller.dispatch(name);
  if(controller.held)pulseTimer=setTimeout(()=>pauseUntilNeutral('Fin del pulso. Vuelve a neutral para continuar.'),duration);
}
function renderCatalog(){
  const root=$('touchControls');
  root.replaceChildren();
  for(const item of catalog){
    if(pretty[item.nombre]||!item.activo)continue;
    const button=document.createElement('button');
    button.className='btn btn-outline-info';
    button.textContent=item.nombre.replaceAll('_',' ');
    button.addEventListener('click',()=>{
      if(!controller.held||!controller.neutral||waitingForOrientation){log('Activa el control y deja el teléfono en neutral.','error');return;}
      pulse(item.nombre,config.simulatedPulseMs);
    });
    root.append(button);
  }
  if(!root.childElementCount)root.textContent='Sin comandos adicionales en el catálogo.';
}
async function refreshRds(){status('rdsStatus','rdsLed','Verificando…');try{const result=await api.databaseHealth();const connected=result?.status==='available'&&result?.database==='Amazon RDS MySQL';status('rdsStatus','rdsLed',connected?'Activo · conectado':'No disponible');}catch{status('rdsStatus','rdsLed','Verificación fallida');}}
function showApiError(message){$('sensorNotice').textContent=message;$('sensorNotice').classList.add('is-error');}
async function connect(){const retry=$('apiRetry');retry.hidden=true;status('apiStatus','apiLed','Conectando…');try{const [commands,vehicle]=await Promise.all([api.catalog(),api.vehicle()]);if(Number(vehicle?.id_vehiculo)!==Number(config.vehicleId))throw new Error('Vehiculo inesperado');catalog=commands;if(!Array.isArray(catalog))throw new Error('Formato de catálogo inválido');renderCatalog();apiReady=true;status('apiStatus','apiLed','Conectada');$('sensorNotice').textContent='Desarmado · activa sensores y calibra en neutral.';$('sensorNotice').classList.remove('is-error');ws.start();void refreshRds();log(`API conectada; catálogo del vehículo ${config.vehicleId} cargado y WSS iniciado.`);}catch(e){apiReady=false;local=true;$('localMode').checked=true;$('modeBadge').textContent=e.status?`LOCAL · ERROR HTTP ${e.status}`:'LOCAL · API NO DISPONIBLE';$('modeBadge').className='badge rounded-pill text-bg-info';status('apiStatus','apiLed',e.status?`HTTP ${e.status}`:'No disponible');status('rdsStatus','rdsLed','Sin verificar');retry.hidden=false;showApiError(e.status?`API respondió HTTP ${e.status}: ${e.message}`:`API no disponible: ${e.message}`);log(`Conexión API no disponible: ${e.message}`,'error');}}
$('sensorToggle').addEventListener('click',async()=>{if(sensor.running){sensor.stop();latest=null;neutral=null;$('calibrate').disabled=true;controller.setNeutral(false);controller.disarm('Sensores desactivados');$('sensorToggle').textContent='Activar sensores';log('Lectura de sensores desactivada.');return;}try{await sensor.start();$('sensorToggle').textContent='Desactivar sensores';$('calibrate').disabled=false;log('Listeners de orientación y movimiento activos.');}catch(e){$('sensorNotice').textContent=e.message;log(e.message,'error');}});
$('calibrate').addEventListener('click',()=>{if(!latest?.orientation||![latest.orientation.alpha,latest.orientation.beta,latest.orientation.gamma].every(Number.isFinite)||performance.now()-latest.orientation.t>config.staleAfterMs){log('No se calibró: muestra de orientación ausente o atrasada.','error');return;}controller.disarm('Nueva calibración');neutral=normalizeScreen(latest.orientation,latest.screenAngle);controller.setNeutral(true);log(`Neutral calibrado: alpha ${fmt(neutral.alpha)}°, beta ${fmt(neutral.beta)}°, gamma ${fmt(neutral.gamma)}°.`);});
$('localMode').addEventListener('change',()=>{const nextLocal=$('localMode').checked;controller.disarm('Cambio de modo');if(latest?.synthetic){latest=null;neutral=null;controller.setNeutral(false);}local=nextLocal;$('simulator').hidden=!local||!matchMedia('(pointer: fine)').matches;$('modeBadge').textContent=local?'LOCAL · SIN ENVÍOS':'REST · CONEXIÓN AUTOMÁTICA';$('modeBadge').className=`badge rounded-pill ${local?'text-bg-info':'text-bg-warning'}`;log(local?'Modo local activado.':'Modo REST seleccionado.');});
$('apiRetry').addEventListener('click',connect);
connect();
function stopButtonText(){
  waitingForOrientation=false;
  filtered=null;
  lastOrientationTime=undefined;
  $('deadman').setAttribute('aria-pressed','false');
  $('deadman').textContent='ACTIVAR CONTROL';
}
const deadman=$('deadman');
deadman.addEventListener('click',()=>{
  if(controller.held){
    controller.disarm('Control desactivado');
    return;
  }
  if(!neutral||!controller.neutral||performance.now()-(latest?.orientation?.t??-Infinity)>=config.staleAfterMs){
    log('Calibra y vuelve a neutral para iniciar.','error');return;
  }
  if(!local&&(!apiReady||!wsReady||!sensor.running||latest.synthetic||!findCommand('DETENER'))){
    log('El modo REST requiere sensores, API, WSS y DETENER en el catálogo.','error');return;
  }
  controller.setHeld(true);
  if(!controller.armIfReady()){
    controller.disarm('Envío pendiente');
    return;
  }
  deadman.setAttribute('aria-pressed','true');
  deadman.textContent='DESACTIVAR CONTROL';
});
function pauseUntilNeutral(message){
  if(!controller.armed||waitingForOrientation)return;
  waitingForOrientation=true;
  controller.setNeutral(false);
  controller.suspended=false;
  clearTimeout(pulseTimer);
  shake.reset();
  filtered=null;
  lastOrientationTime=undefined;
  void controller.dispatch('DETENER');
  controller.update('DETENER',performance.now());
  if(controller.armed)$('armState').textContent='PAUSADO';
  log(message);
}
function pauseForOrientation(){
  pauseUntilNeutral('Orientación atrasada. Vuelve a neutral para continuar.');
}
setInterval(()=>{
  if(performance.now()-(latest?.orientation?.t??-Infinity)>=config.staleAfterMs)pauseForOrientation();
},100);
window.addEventListener('offline',()=>controller.disarm('Pérdida de red'));
$('stop').addEventListener('click',()=>{controller.stop();stopButtonText();$('gesture').textContent='DETENER';log('DETENER prioritario solicitado.');});
document.addEventListener('visibilitychange',()=>{if(document.hidden){controller.disarm('Página oculta');log('Página oculta: desarme local y STOP solicitado.');}});
function screenChanged(){controller.disarm('Cambio de orientación');neutral=null;latest=null;controller.setNeutral(false);}
if(screen.orientation?.addEventListener)screen.orientation.addEventListener('change',screenChanged);
else window.addEventListener('orientationchange',screenChanged);
$('clearLog').addEventListener('click',()=>$('console').replaceChildren());
if(matchMedia('(pointer: fine)').matches)$('simulator').hidden=false;
$('simulator').addEventListener('click',e=>{
  const gesture=e.target.closest('[data-sim]')?.dataset.sim;
  if(!gesture||!local)return;
  const now=performance.now();
  const orientation={alpha:0,beta:0,gamma:0,t:now};
  const values={
    AVANZAR:['beta',-22],RETROCEDER:['beta',22],
    GIRAR_IZQUIERDA:['gamma',-22],GIRAR_DERECHA:['gamma',22],
    GIRAR_IZQUIERDA_CABINA:['alpha',-25],GIRAR_DERECHA_CABINA:['alpha',25],
  };
  if(gesture==='neutral'){controller.disarm('Neutral simulado');neutral={...orientation};}
  const value=values[gesture];
  if(value)orientation[value[0]]=value[1];
  onSample({orientation,motion:{acceleration:{x:0,y:0,z:0},t:now},screenAngle:0,now,synthetic:true});
  if(gesture==='neutral')return;
  $('gesture').textContent=`Simulación · ${pretty[gesture]}`;
  if(controller.armed)pulse(gesture,config.simulatedPulseMs);
});
window.addEventListener('keydown',e=>{if((e.key==='s'||e.key==='S')&&!['INPUT','TEXTAREA'].includes(document.activeElement.tagName))$('stop').click();});
log(`Proyecto independiente listo para vehículo ${config.vehicleId}. Modo local activo; no hay órdenes enviadas.`);
