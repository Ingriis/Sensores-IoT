# Práctica 5.2 · Control sensorial IoT

Aplicación web independiente para leer Device Orientation y Device Motion, calibrar una postura neutral e interpretar candidatos de control. Al abrir consulta el catálogo del vehículo y conecta WSS automáticamente sin credenciales; si la API no responde, conserva el modo local y muestra «Reintentar». Las órdenes REST no se envían hasta que el usuario inicia explícitamente el movimiento.

**Repositorio:** [Ingriis/Sensores-IoT](https://github.com/Ingriis/Sensores-IoT)
**Aplicación publicada:** [GitHub Pages](https://ingriis.github.io/Sensores-IoT/)
Pages publica la rama `main` desde la carpeta `/`.

## Contratos verificados

[Swagger](https://vehiculo-iot-ingrid.duckdns.org/docs) · [OpenAPI](https://vehiculo-iot-ingrid.duckdns.org/openapi.json)

| Recurso | Contrato |
|---|---|
| Vehículo | `GET /vehicles/1`, HTTP 200. El backend identifica el vehículo 1 como Carretilla Elevadora IoT. |
| Catálogo | `GET /vehicles/1/commands`, HTTP 200. Campos observados: `id_comando`, `id_vehiculo`, `nombre`, `codigo`, `activo`. |
| Envío | `POST /vehicles/1/movements`, JSON `{"command_id":9}` para DETENER. OpenAPI documenta HTTP 201 con objeto JSON y 422 para validación. El contrato no declara autenticación para esta operación. |
| WSS | `wss://vehiculo-iot-ingrid.duckdns.org/ws/vehicles/1`. Se observó `initial_state` al conectar. CONTROL consume eventos `movement` con `id_vehiculo`, `codigo` y `timestamp`. |
| Salud | `GET /health`; `GET /health/database` respondió `status: available` y `database: Amazon RDS MySQL`. |

El preflight de escritura devolvió HTTP 200 y autorizó el origen `https://ingriis.github.io`. El catálogo no incluye giros de cabina. Esos gestos se pueden observar en modo local y se bloquean en REST. La API de este vehículo usa nombres de horquillas.

## Archivos

```text
index.html
config.js
css/styles.css
css/overrides.css
css/mobile-controls.css
js/app.js
js/sensor-manager.js
js/orientation-engine.js
js/shake-engine.js
js/command-controller.js
js/api-client.js
js/ws-client.js
js/ui.js
tests/engines.test.js
assets/favicon.svg
package.json
.gitignore
```

## Ejecutar

- Interfaz local: sirve la carpeta con Live Server o `python -m http.server 8080` y abre `http://localhost:8080`.
- Sensores físicos: publica en HTTPS y abre desde el teléfono. El navegador debe conceder DeviceOrientation y DeviceMotion. En ciertos navegadores, el permiso requiere el gesto directo del botón.
- Pruebas puras: desde esta carpeta, ejecuta `npm test` con Node.js instalado.
- Bootstrap 5.3.3 se carga desde jsDelivr; se requiere conexión al CDN para los estilos base.

## Arquitectura y flujo

`sensor-manager.js` pide permisos y administra listeners. `orientation-engine.js` y `shake-engine.js` son funciones puras para calibración/interpretación. `command-controller.js` arbitra estado, estabilidad y habilitación. `api-client.js` contiene Fetch y los contratos vistos en CONTROL; `ws-client.js` informa eventos con espera creciente y tope. `ui.js` presenta estado y consola usando `textContent` para texto remoto. El modo local nunca envía REST.

## Umbrales y correspondencia

| Gesto | Candidato | Umbral inicial | Comando real |
|---|---|---:|---|
| Inclinación hacia delante/atrás | beta relativo invertido | 15°; estabilidad 400 ms | AVANZAR / RETROCEDER · códigos 1 / 2 |
| Inclinación lateral | gamma relativo | 15°; estabilidad 400 ms | GIRAR_IZQUIERDA / GIRAR_DERECHA · códigos 3 / 4 |
| Giro horizontal relativo | alpha circular | 20°; estabilidad 400 ms | Sin códigos de cabina en el catálogo del vehículo 1 |
| Sacudida vertical | aceleración lineal proyectada con orientación | 5 m/s²; ventana 100–250 ms; bloqueo 800 ms | SUBIR_HORQUILLAS / BAJAR_HORQUILLAS · códigos 5 / 6; pulso 500 ms simulado |
| Neutral, conflicto, pérdida de lectura | — | — | DETENER · código 9 · solicitado cuando hay sesión/canal disponible |

`accelerationIncludingGravity` no se usa como aceleración lineal ni como base de sacudidas: no se habilitó una estimación de gravedad sin validación en teléfono real. Con `acceleration === null`, la función queda sin datos y no dispara. La proyección vertical requiere validación física antes de considerar fiables los signos.

Si varios ejes superan su umbral, se usa el más dominante cuando excede al segundo por un factor de 1.2; movimientos diagonales equilibrados siguen solicitando DETENER.

Controles táctiles del catálogo (códigos): CAMBIAR_VELOCIDAD (7), LUCES (8), ENCENDER_AUTO (11), SONIDO (12), ACTIVAR_CRUCERO (13), AVANZAR_IZQUIERDA (14), AVANZAR_DERECHA (15), RETROCEDER_IZQUIERDA (16), RETROCEDER_DERECHA (17). El cliente envía el ID de catálogo, que puede diferir del código.

## Accesibilidad y seguridad

Contraste alto, etiquetas, foco visible, botones nativos y botón DETENER accesible por teclado (`S`). La aplicación no usa ni guarda contraseña/token, no abre MySQL, no retransmite muestras y no reporta confirmación física. Los eventos WSS indican un mensaje recibido, no que el vehículo ejecutó un movimiento. Una desconexión desarma la sesión local; una orden STOP remota no puede garantizarse sin red. Watchdog y duración física de motores deben vivir en el dispositivo.

## Validación y limitaciones actuales

- Automatizada: `npm test` valida zona muerta, cruce 359°/0°, conflicto, sacudida y frenado, y arbitraje STOP.
- Remota de lectura: OpenAPI, vehículo, catálogo, CORS y diagnóstico RDS consultados. Un cliente WSS independiente recibió `initial_state`.
- Pendiente en teléfono físico: modelo, navegador, permisos, signos, calibración y sensibilidad. Orientación se expresa en grados, aceleración en m/s² y velocidad angular en grados/s. Consulta [DeviceOrientationEvent](https://developer.mozilla.org/en-US/docs/Web/API/DeviceOrientationEvent) y [DeviceMotionEvent](https://developer.mozilla.org/en-US/docs/Web/API/DeviceMotionEvent).
- Pendiente con el vehículo físicamente desconectado: ejecutar cada comando disponible y DETENER, comparar la respuesta REST con el evento `movement` observado fuera de la app, y verificar desarme y rearme manual ante fallo de red. Cotejar código de catálogo, vehículo y hora cuando estén disponibles.
- Para operar desde el teléfono, activa los sensores, calibra y selecciona REST explícitamente. Toca ACTIVAR CONTROL desde neutral. Toca DESACTIVAR CONTROL o DETENER para desarmar. Si las lecturas se atrasan, el movimiento se pausa y el control sigue activado. Vuelve a neutral con lecturas válidas para continuar. Si falla la red, el resultado de STOP queda indeterminado. La simulación es exclusivamente local.

## Integración futura con CONTROL (4.1)

Importar los motores puros y el controlador desde el módulo de sensores junto a los controles manuales y visión por computadora. Implementar una selección exclusiva de fuente de control; al cambiarla, desarmar y pedir STOP al adaptador REST compartido. Mantener un único catálogo/API cliente, un solo arbitraje de comandos y la seguridad de hardware/watchdog fuera del navegador. No se modificó CONTROL ni 5.1 en esta práctica.
