import { CONFIG, validateConfig } from '../config.js?v=cabin-right-2';
import { SensorManager } from './sensor-manager.js';
import { wrapDegrees, relativeOrientation, orientationCandidate } from './orientation-engine.js?v=axis-dominance-1';
import { ShakeEngine } from './shake-engine.js';
import { CommandController } from './command-controller.js';
import { ApiClient } from './api-client.js?v=command-id-fix-1';
import { WsClient } from './ws-client.js';
import { $, log, status } from './ui.js';

const config=validateConfig(CONFIG), api=new ApiClient(config), shake=new ShakeEngine(config);
let neutral=null, latest=null, catalog=[], local=$('localMode').checked, lastOrientationCommand='DETENER', screenAngle=0;
let socketOnline=false;
const pretty={AVANZAR:'AVANZAR',RETROCEDER:'RETROCEDER',GIRAR_IZQUIERDA:'GIRO DE ORUGAS IZQUIERDA',GIRAR_DERECHA:'GIRO DE ORUGAS DERECHA',GIRAR_IZQUIERDA_CABINA:'GIRO DE CABINA IZQUIERDA',GIRAR_DERECHA_CABINA:'GIRO DE CABINA DERECHA',SUBIR_HORQUILLAS:'SUBIR PALA / HORQUILLAS',BAJAR_HORQUILLAS:'BAJAR PALA / HORQUILLAS',DETENER:'DETENER'};
const sensor=new SensorManager(onSample,(s)=>{ $('sensorState').textContent=s==='active'?'Activos':'Desactivados'; });
const ws=new WsClient(config.wsUrl,{onState:(s)=>{socketOnline=s==='online';status('wsStatus','wsLed',s);if(socketOnline)log('WebSocket conectado; no confirma conexión con hardware.');else if(s==='reconnecting'){controller.disarm('WSS perdido');log('WSS perdido: desarmado.');}},onMessage:onWsMessage});
const controller=new CommandController({config,onState:(s)=>{ $('armState').textContent=s; $('armState').classList.toggle('danger',s==='DESARMADO'||s==='ERROR'); if(s==='DESARMADO')stopButtonText(); },onCommand:sendCommand});
function onSample(sample){latest=sample;screenAngle=sample.screenAngle;const o=sample.orientation,m=sample.motion;const valid=o&&[o.alpha,o.beta,o.gamma].every(Number.isFinite);
  if(!valid){controller.disarm('Orientación inválida');return;}
  if(performance.now()-o.t>=config.staleAfterMs)return;
  const normalized=normalizeScreen(o,screenAngle); $('alpha').textContent=fmt(o.alpha);$('beta').textContent=fmt(o.beta);$('gamma').textContent=fmt(o.gamma);
  const displayedAcceleration=m?.acceleration||m?.includingGravity;
  if(displayedAcceleration){for(const [key,id] of [['x','accX'],['y','accY'],['z','accZ']])$(id).textContent=fmt(displayedAcceleration[key]);$('accSource').textContent=m?.acceleration?'Aceleración lineal del sensor':'Incluye gravedad · no se usa para sacudidas';}
  else { for(const id of ['accX','accY','accZ'])$(id).textContent='—'; $('accSource').textContent='Aceleración null: sacudidas deshabilitadas'; }
  $('phone').style.transform=`rotateX(${Math.max(-45,Math.min(45,normalized.beta))}deg) rotateY(${Math.max(-45,Math.min(45,normalized.gamma))}deg) rotateZ(${normalized.alpha}deg)`;
  if(neutral){const rel=relativeOrientation(normalized,neutral);$('relBeta').textContent=fmt(rel.beta);$('relGamma').textContent=fmt(rel.gamma);$('relAlpha').textContent=fmt(rel.alpha);$('compassValue').textContent=`${fmt(rel.alpha)}°`; $('compass').style.transform=`rotate(${-rel.alpha}deg)`;
    controller.setNeutral(Math.abs(rel.beta)<config.deadZoneTracksDeg/2&&Math.abs(rel.gamma)<config.deadZoneTracksDeg/2&&Math.abs(rel.alpha)<config.deadZoneCabDeg/2);
    const reading=projectVertical(m?.acceleration,normalized);const shakeCandidate=shake.update(reading,sample.now,Boolean(m?.acceleration));
    if(shakeCandidate){if(controller.armed)controller.dispatch(shakeCandidate.direction);controller.suspended=true;setTimeout(()=>{controller.suspended=false;controller.dispatch('DETENER');controller.setNeutral(false);shake.reset();},shakeCandidate.simulatedPulseMs);$('gesture').textContent=`Sacudida ${shakeCandidate.direction.startsWith('SUBIR')?'arriba':'abajo'}`;log(`Gesto reconocido: ${shakeCandidate.direction}; pulso ${shakeCandidate.simulatedPulseMs} ms (simulado).`);return;}
    const candidate=orientationCandidate(rel,config);if(candidate?.conflict){$('gesture').textContent='Conflicto de ejes';controller.update('DETENER',sample.now,true);return;}
    const gesture=candidate?.candidate||'DETENER';$('gesture').textContent=pretty[gesture]||gesture;controller.update(gesture,sample.now,true);lastOrientationCommand=gesture;
  }
}
function normalizeScreen(o,angle){if(angle===90)return {...o,beta:o.gamma,gamma:-o.beta};if(angle===-90||angle===270)return {...o,beta:-o.gamma,gamma:o.beta};if(Math.abs(angle)===180)return {...o,beta:-o.beta,gamma:-o.gamma};return o;}
function projectVertical(a,o){if(!a)return null;const r=Math.PI/180,b=o.beta*r,g=o.gamma*r;return -Math.sin(b)*a.x+Math.cos(b)*Math.sin(g)*a.y+Math.cos(b)*Math.cos(g)*a.z;}
function fmt(v){return Number.isFinite(v)?Number(v).toFixed(1):'—';}
function findCommand(name){const aliases={GIRAR_IZQUIERDA_CABINA:['GIRAR_CABINA_IZQUIERDA','GIRAR_IZQUIERDA_CABINA'],GIRAR_DERECHA_CABINA:['GIRAR_CABINA_DERECHA','GIRAR_DERECHA_CABINA']};return catalog.find(c=>(aliases[name]||[name]).includes(c.nombre)&&Number(c.activo)!==0);}
async function sendCommand(name){$('command').textContent=pretty[name]||name;
  if(local){log(`Comando local simulado: ${name}`);return;}
  const found=findCommand(name);if(!found){log(`Bloqueado: el catálogo activo no contiene ${name}.`,'error');return;}
  const commandId=Number(found.id_comando??found.id);if(!Number.isInteger(commandId)||commandId<=0){log(`Bloqueado: el catálogo no entregó un ID válido para ${name}.`,'error');showApiError(`El catálogo no entregó el ID del comando ${name}.`);return;}
  try{const result=await api.sendCommand(config.vehicleId,commandId);$('sensorNotice').classList.remove('is-error');log(`POST /vehicles/${config.vehicleId}/movements · ${name} · ID catálogo ${commandId} · HTTP ${result.status}`);}
  catch(e){controller.disarm('Fallo al enviar comando');if(e.status){status('apiStatus','apiLed','Conectada');showApiError(`Comando rechazado (HTTP ${e.status}): ${e.message}`);}else{status('apiStatus','apiLed','Error de conexión');showApiError(`Error de conexión API: ${e.message}`);}log(`Error REST: ${e.message}`,'error');}
}
function onWsMessage(message){if(message.type==='movement'&&Number(message.id_vehiculo)!==Number(config.vehicleId))return;const detail=message.type==='movement'?`movement · vehículo ${message.id_vehiculo} · código ${message.codigo} · ${message.timestamp||'sin hora'}`:JSON.stringify(message).slice(0,180);log(`Evento WSS recibido: ${detail}`);}
function renderCatalog(){const root=$('touchControls');root.replaceChildren();const movements=catalog.filter(c=>!['DETENER','AVANZAR','RETROCEDER','GIRAR_IZQUIERDA','GIRAR_DERECHA'].includes(c.nombre)&&Number(c.activo)!==0);if(!movements.length){root.textContent='Sin comandos restantes disponibles en el catálogo.';return;}for(const item of movements){const b=document.createElement('button');b.className='btn btn-outline-info';b.textContent=item.nombre.replaceAll('_',' ');b.addEventListener('click',async()=>{if(!controller.armed){log('Toca INICIAR MOVIMIENTO y deja el teléfono en neutral para armar los controles táctiles.','error');return;}await sendCommand(item.nombre);});root.append(b);}}
async function refreshRds(){status('rdsStatus','rdsLed','Verificando…');try{const result=await api.databaseHealth();const connected=result?.status==='available'&&result?.database==='Amazon RDS MySQL';status('rdsStatus','rdsLed',connected?'Activo · conectado':'No disponible');}catch{status('rdsStatus','rdsLed','Verificación fallida');}}
function showApiError(message){$('sensorNotice').textContent=message;$('sensorNotice').classList.add('is-error');}
async function connect(){
  const retry=$('apiRetry');
  retry.hidden=true;
  status('apiStatus','apiLed','Conectando…');
  try {
    catalog=await api.catalog();
    renderCatalog();
    $('modeBadge').textContent=local?'LOCAL · SIN ENVÍOS':'REST · CONECTADA';
    $('modeBadge').className=`badge rounded-pill ${local?'text-bg-info':'text-bg-success'}`;
    status('apiStatus','apiLed','Conectada');
    $('sensorNotice').textContent='Desarmado · activa sensores y calibra en neutral.';
    $('sensorNotice').classList.remove('is-error');
    if(ws.stopped) ws.start();
    void refreshRds();
    log(`API conectada; catálogo del vehículo ${config.vehicleId} cargado y WSS iniciado.`);
  } catch(e) {
    catalog=[];
    $('modeBadge').textContent=local?'LOCAL · SIN ENVÍOS':'REST · API NO DISPONIBLE';
    $('modeBadge').className=`badge rounded-pill ${local?'text-bg-info':'text-bg-warning'}`;
    status('apiStatus','apiLed',e.status?`HTTP ${e.status}`:'No disponible');
    status('rdsStatus','rdsLed','Sin verificar');
    retry.hidden=false;
    showApiError(e.status?`API respondió HTTP ${e.status}: ${e.message}`:`API no disponible: ${e.message}`);
    log(`Conexión API no disponible: ${e.message}`,'error');
  }
}
$('sensorToggle').addEventListener('click',async()=>{if(sensor.running){sensor.stop();controller.disarm('Sensores desactivados');$('sensorToggle').textContent='Activar sensores';log('Lectura de sensores desactivada.');return;}try{await sensor.start();$('sensorToggle').textContent='Desactivar sensores';$('calibrate').disabled=false;log('Listeners de orientación y movimiento activos.');}catch(e){$('sensorNotice').textContent=e.message;log(e.message,'error');}});
$('calibrate').addEventListener('click',()=>{if(!latest?.orientation||performance.now()-latest.orientation.t>config.staleAfterMs){log('No se calibró: muestra de orientación ausente o atrasada.','error');return;}neutral=normalizeScreen(latest.orientation,latest.screenAngle);controller.setNeutral(true);log(`Neutral calibrado: alpha ${fmt(neutral.alpha)}°, beta ${fmt(neutral.beta)}°, gamma ${fmt(neutral.gamma)}°.`);});
$('localMode').addEventListener('change',()=>{const nextLocal=$('localMode').checked;if(!local)controller.disarm('Cambio de modo');local=nextLocal;if(local)controller.disarm('Cambio de modo');$('modeBadge').textContent=local?'LOCAL · SIN ENVÍOS':'REST · CONEXIÓN AUTOMÁTICA';$('modeBadge').className=`badge rounded-pill ${local?'text-bg-info':'text-bg-warning'}`;log(local?'Modo local activado.':'Modo REST seleccionado.');});
$('apiRetry').addEventListener('click',connect);
connect();
function stopButtonText(){ $('deadman').setAttribute('aria-pressed','false');$('deadman').textContent='INICIAR MOVIMIENTO';$('deadman').setAttribute('aria-label','Iniciar control de movimiento'); }
$('deadman').addEventListener('click',()=>{
  if($('deadman').matches('[aria-pressed="true"]')){controller.stop('Control detenido');stopButtonText();$('gesture').textContent='Neutral';log('Control detenido; STOP solicitado.');return;}
  if(!neutral){log('Activa y calibra los sensores en neutral antes de iniciar.','error');return;}
  if(!local&&(!socketOnline||!findCommand('DETENER'))){showApiError('REST aún no está listo. Verifica el catálogo y WSS antes de iniciar.');return;}
  controller.setHeld(true);$('deadman').setAttribute('aria-pressed','true');$('deadman').textContent='ACTIVO · TOCA';$('deadman').setAttribute('aria-label','Control activo. Toca para detener');
  log('Control activo. Ya puedes soltar el botón e inclinar el teléfono; toca DETENER para terminar.');
});
$('stop').addEventListener('click',()=>{controller.stop();stopButtonText();$('gesture').textContent='DETENER';log('DETENER prioritario solicitado.');});
document.addEventListener('visibilitychange',()=>{if(document.hidden){controller.disarm('Página oculta');log('Página oculta: desarme local y STOP solicitado.');}});
window.addEventListener('orientationchange',()=>{controller.disarm('Cambio de orientación');neutral=null;});
$('clearLog').addEventListener('click',()=>$('console').replaceChildren());
if(!('DeviceOrientationEvent'in window)||!('DeviceMotionEvent'in window)){$('simulator').hidden=false;$('sensorNotice').textContent='Escritorio: simulación local disponible; no representa lecturas de un teléfono.';}
$('simulator').addEventListener('click',e=>{const gesture=e.target.closest('[data-sim]')?.dataset.sim;if(!gesture)return;if(!local){log('La simulación solo está disponible en modo local.','error');return;}const now=performance.now();const base={alpha:0,beta:0,gamma:0,t:now};let orientation={...base};const acceleration={x:0,y:0,z:0};if(gesture==='AVANZAR')orientation.beta=22;if(gesture==='RETROCEDER')orientation.beta=-22;if(gesture==='GIRAR_IZQUIERDA')orientation.gamma=-18;if(gesture==='GIRAR_DERECHA')orientation.gamma=18;if(gesture==='GIRAR_IZQUIERDA_CABINA')orientation.alpha=-20;if(gesture==='GIRAR_DERECHA_CABINA')orientation.alpha=20;orientation.beta*=-1;orientation.gamma*=-1;orientation.alpha*=-1;neutral={...base};controller.setNeutral(true);onSample({orientation,motion:{acceleration,t:now},screenAngle:0,now});if(gesture==='neutral'){controller.setNeutral(true);log('Muestra sintética neutral cargada.');return;}if(gesture==='SUBIR_HORQUILLAS'||gesture==='BAJAR_HORQUILLAS'){if(!controller.armed){log('Toca INICIAR MOVIMIENTO y carga neutral antes de simular una sacudida.','error');return;}controller.dispatch(gesture);controller.suspended=true;$('gesture').textContent=`Simulación: ${pretty[gesture]}`;setTimeout(()=>{controller.suspended=false;controller.dispatch('DETENER');controller.setNeutral(false);},config.simulatedPulseMs);return;}if(!controller.armed){log('Simulación local: toca INICIAR MOVIMIENTO para habilitar comandos.','error');return;}controller.dispatch(gesture);setTimeout(()=>{controller.suspended=false;controller.dispatch('DETENER');},config.stableMs+20);log(`Muestra sintética: ${gesture}; datos de demostración, no lecturas del teléfono.`);});
window.addEventListener('keydown',e=>{if((e.key==='s'||e.key==='S')&&!['INPUT','TEXTAREA'].includes(document.activeElement.tagName))$('stop').click();});
log(`Proyecto independiente listo para vehículo ${config.vehicleId}. Modo local activo; no hay órdenes enviadas.`);

