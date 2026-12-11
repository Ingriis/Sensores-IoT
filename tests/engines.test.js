import test from 'node:test';
import assert from 'node:assert/strict';
import { wrapDegrees, relativeOrientation, orientationCandidate } from '../js/orientation-engine.js';
import { ShakeEngine } from '../js/shake-engine.js';
import { CommandController } from '../js/command-controller.js';
import { CONFIG } from '../config.js';

const cfg={deadZoneTracksDeg:10,deadZoneCabDeg:15,stableMs:250,shakeThresholdMps2:5,shakeWindowMs:250,shakeLockoutMs:800,simulatedPulseMs:500};

test('el giro lateral exige una inclinación más marcada que el avance', () => {
  const candidate = (beta, gamma, alpha = 0) => orientationCandidate({ alpha, beta, gamma }, CONFIG).candidate;
  assert.equal(candidate(-17, 0), 'DETENER');
  assert.equal(candidate(-18, -21), 'AVANZAR');
  assert.equal(candidate(-18, -22), 'AVANZAR_DERECHA');
  assert.equal(candidate(0, -21), 'DETENER');
  assert.equal(candidate(0, -22), 'GIRAR_DERECHA');
  assert.equal(candidate(0, 22), 'GIRAR_IZQUIERDA');
  assert.equal(candidate(18, -22), 'RETROCEDER_IZQUIERDA');
  assert.equal(candidate(0, 0, 24), 'DETENER');
  assert.equal(candidate(0, 0, 25), 'BAJAR_HORQUILLAS');
});

test('alpha cruza 359/0 por la diferencia circular mínima',()=>{
  assert.equal(wrapDegrees(359-1),-2);
  assert.deepEqual(relativeOrientation({alpha:1,beta:0,gamma:0},{alpha:359,beta:0,gamma:0}),{alpha:2,beta:0,gamma:0});
});

test('neutral y zona muerta producen DETENER',()=>{
  assert.equal(orientationCandidate({alpha:0,beta:0,gamma:0},cfg).candidate,'DETENER');
  assert.equal(orientationCandidate({alpha:0,beta:9,gamma:0},cfg).candidate,'DETENER');
});

test('muestras inválidas se descartan y los ejes combinados producen una diagonal',()=>{
  assert.equal(orientationCandidate({alpha:0,beta:NaN,gamma:0},cfg),null);
  assert.equal(orientationCandidate({alpha:0,beta:14,gamma:12},cfg).candidate,'RETROCEDER_DERECHA');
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
