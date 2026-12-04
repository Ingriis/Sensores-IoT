import test from 'node:test';
import assert from 'node:assert/strict';
import { wrapDegrees, relativeOrientation, orientationCandidate, filterOrientation } from '../js/orientation-engine.js';
import { ShakeEngine } from '../js/shake-engine.js';
import { CommandController } from '../js/command-controller.js';

const cfg={deadZoneTracksDeg:10,deadZoneCabDeg:15,stableMs:250,shakeThresholdMps2:5,shakeWindowMs:250,shakeLockoutMs:800,simulatedPulseMs:500};

test('alpha cruza 359/0 por la diferencia circular mínima',()=>{
  assert.equal(wrapDegrees(359-1),-2);
  assert.deepEqual(relativeOrientation({alpha:1,beta:0,gamma:0},{alpha:359,beta:0,gamma:0}),{alpha:2,beta:0,gamma:0});
});

test('neutral y zona muerta producen DETENER',()=>{
  assert.equal(orientationCandidate({alpha:0,beta:0,gamma:0},cfg).candidate,'DETENER');
  assert.equal(orientationCandidate({alpha:0,beta:9,gamma:0},cfg).candidate,'DETENER');
});

test('muestras inválidas y conflictos no producen movimiento',()=>{
  assert.equal(orientationCandidate({alpha:0,beta:NaN,gamma:0},cfg),null);
  assert.equal(orientationCandidate({alpha:0,beta:14,gamma:12},cfg).conflict,true);
});

test('sacudida exige impulso contrario en la ventana y aplica bloqueo',()=>{
  const engine=new ShakeEngine(cfg);
  assert.equal(engine.update(6,0,true),null);
  assert.equal(engine.update(-3,140,true).direction,'SUBIR_HORQUILLAS');
  assert.equal(engine.update(7,200,true),null);
  assert.equal(engine.update(null,900,false),null);
});

test('control no repite comando por muestra y suelta con STOP',async()=>{
  const sent=[];const c=new CommandController({config:cfg,onCommand:async x=>sent.push(x)});
  c.setHeld(true);c.setNeutral(true);c.update('DETENER',0,true);c.setNeutral(true);c.update('AVANZAR',0,true);c.update('AVANZAR',260,true);c.update('AVANZAR',520,true);await new Promise(r=>setTimeout(r,0));
  assert.deepEqual(sent,['AVANZAR']);
  c.disarm();await new Promise(r=>setTimeout(r,0));assert.deepEqual(sent,['AVANZAR','DETENER']);
});

test('filtro circular e histeresis en el umbral',()=>{
  const filtered=filterOrientation({alpha:179,beta:0,gamma:0},{alpha:-179,beta:0,gamma:0},0.5);
  assert.equal(filtered.alpha,-180);
  const relative={alpha:0,beta:-9,gamma:0};
  assert.equal(orientationCandidate(relative,cfg).candidate,'DETENER');
  assert.equal(orientationCandidate(relative,cfg,'AVANZAR').candidate,'AVANZAR');
});

test('STOP se emite sin esperar y bloquea el rearme hasta resolver envios pendientes',async()=>{
  const sent=[];
  let resolveMovement;
  const movement=new Promise(resolve=>{resolveMovement=resolve;});
  const controller=new CommandController({config:cfg,onCommand:name=>{
    sent.push(name);
    return name==='DETENER'?Promise.resolve():movement;
  }});
  controller.setNeutral(true);
  controller.setHeld(true);
  controller.armIfReady();
  const pending=controller.dispatch('AVANZAR');
  await controller.disarm();
  assert.deepEqual(sent,['AVANZAR','DETENER']);
  controller.setHeld(true);
  assert.equal(controller.armIfReady(),false);
  resolveMovement();
  await pending;
  assert.equal(controller.armed,false);
});
