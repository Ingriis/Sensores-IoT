# Práctica 5.2 · Control sensorial IoT

Aplicación web independiente para leer Device Orientation y Device Motion, calibrar una postura neutral e interpretar candidatos de control. Al abrir consulta el catálogo del vehículo y conecta WSS automáticamente sin credenciales; si la API no responde, conserva el modo local y muestra «Reintentar». Las órdenes REST no se envían hasta que el usuario inicia explícitamente el movimiento.

**Repositorio:** [Ingriis/Sensores-IoT](https://github.com/Ingriis/Sensores-IoT)  
**Aplicación publicada:** [GitHub Pages](https://ingriis.github.io/Sensores-IoT/)  
Pages publica la rama `main` desde la carpeta `/`.

## Contratos reconocidos en el frontend CONTROL

Fuente revisada: `frontend/assets/js/config.js`, `api.js`, `app.js`, `admin.js` y `websocket.js`.

| Recurso | Contrato visible en CONTROL | Estado de validación |
|---|---|---|
| API | `https://vehiculo-iot-ingrid.duckdns.org` | Configurado localmente; OpenAPI remoto no estuvo disponible durante esta revisión |
| Vehículo de prueba | `1` | Confirmado por la usuaria; mantener el hardware desconectado |
| Catálogo | `GET /vehicles/{id}/commands` | La app resuelve `id`, `codigo`, `nombre` y `activo` del catálogo recibido |
| Inicio de sesión | No requerido por el backend según confirmación de la usuaria; flujo legado `POST /auth/login` ya no se usa | La app consulta el catálogo sin credenciales; confirmar CORS y permisos de escritura en backend |
| Envío | `POST /vehicles/{id}/movements`, JSON `{command_id}` | Visible en `api.js`; `{id, codigo, nombre}` se consume del catálogo |
| WSS | `wss://vehiculo-iot-ingrid.duckdns.org/ws/vehicles/{id}` | Socket de navegador sin cabeceras de autenticación explícitas en el cliente CONTROL |
| Evento | `type: "movement"`, `id_vehiculo`, `codigo`, `timestamp` | Visible en `app.js`; distingue evento del dispositivo/ejecución física |
| Salud | `GET /health`; RDS `GET /health/database` | La app actualiza el indicador RDS con `status: available` y `database: Amazon RDS MySQL` |

El frontend enumera AVANZAR, RETROCEDER, GIRAR_IZQUIERDA, GIRAR_DERECHA, SUBIR_HORQUILLAS, BAJAR_HORQUILLAS, LUCES y SONIDO, entre otros. El catálogo activo del vehículo determina qué acciones aparecen. La fuente local no documenta códigos específicos de cabina; la app no inventa esos nombres ni códigos y bloqueará órdenes sin coincidencia exacta en el catálogo.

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
| Inclinación hacia delante/atrás | beta relativo invertido | 18°; estabilidad 300 ms | AVANZAR / RETROCEDER si está activo en catálogo |
| Inclinación lateral | gamma relativo invertido | 22°; estabilidad 300 ms | GIRAR_IZQUIERDA / GIRAR_DERECHA o giro combinado con avance o retroceso |
| Giro horizontal relativo | alpha circular | 25°; estabilidad 300 ms | SUBIR_HORQUILLAS / BAJAR_HORQUILLAS si están activos en catálogo |
| Sacudida vertical | aceleración lineal proyectada con orientación | 5 m/s²; ventana 250 ms; bloqueo 800 ms | SUBIR_HORQUILLAS / BAJAR_HORQUILLAS; pulso 500 ms simulado |
| Neutral, conflicto, pérdida de lectura | — | — | DETENER solicitado cuando hay sesión/canal disponible |

`accelerationIncludingGravity` no se usa como aceleración lineal ni como base de sacudidas: no se habilitó una estimación de gravedad sin validación en teléfono real. Con `acceleration === null`, la función queda sin datos y no dispara. La proyección vertical requiere validación física antes de considerar fiables los signos.

Si varios ejes superan su umbral, se usa el más dominante cuando excede al segundo por un factor de 1.2; movimientos diagonales equilibrados siguen solicitando DETENER.

## Accesibilidad y seguridad

Contraste alto, etiquetas, foco visible, botones nativos y botón DETENER accesible por teclado (`S`). La aplicación no usa ni guarda contraseña/token, no abre MySQL, no retransmite muestras y no reporta confirmación física. Los eventos WSS indican un mensaje recibido, no que el vehículo ejecutó un movimiento. Una desconexión desarma la sesión local; una orden STOP remota no puede garantizarse sin red. Watchdog y duración física de motores deben vivir en el dispositivo.

## Validación y limitaciones actuales

- Se incluyen muestras sintéticas para neutral, ruido, cruce 359°/0°, sacudida/frenado, conflicto y deduplicación de solicitudes.
- Verificación local ejecutada: `npm test` (5/5 pasan) y `node --check` en los módulos ES.
- No se ha podido consultar Swagger/OpenAPI remoto desde este entorno, abrir Postman ni comprobar CORS, códigos HTTP reales o eventos en cliente WSS independiente.
- No se ejecutaron pruebas de teléfono real; modelo, navegador, permisos, signos, aceleración y sensibilidad quedan pendientes de registrar.
- El indicador RDS se consulta con `GET /health/database`; si la verificación falla, el estado queda como “Verificación fallida”.
- La URL Pages se abrió correctamente en navegador y no mostró errores de consola al cargar. No se conectó hardware.

## Integración futura con CONTROL (4.1)

Importar los motores puros y el controlador desde el módulo de sensores junto a los controles manuales y visión por computadora. Implementar una selección exclusiva de fuente de control; al cambiarla, desarmar y pedir STOP al adaptador REST compartido. Mantener un único catálogo/API cliente, una sola arbitraje de comandos y la seguridad de hardware/watchdog fuera del navegador. No se modificó CONTROL ni 5.1 en esta práctica.

