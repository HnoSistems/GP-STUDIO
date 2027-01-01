# Notas de protocolo para V2

Todo lo de esta página se refiere al GP-5. **Nada de lo marcado como “no validado” debe enviarse al pedal** sin capturar antes la acción real y probar en una ranura de prueba.

## Base ya verificada

- Trama: `F0` + cada byte del cuerpo como dos nibbles (alto, bajo) + `F7`.
- Cuerpo: `CRC-8, clase, índice, largo, payload`.
- CRC-8: polinomio `0x07`, init 0, sin reflexión, sobre `00, clase, índice, largo, payload`.
- Petición: clase `01`, índice `00`, payload `12 <selector>`.

| Operación | Payload | Estado |
|---|---|---|
| Leer nombres | `12 40` | Verificado con la captura real del GP-5 (100 nombres) |
| Leer patch activo | `12 41` | Verificado con la captura real (466 bytes de cuerpo) |
| Consultar número de patch | `12 43` | Formato deducido del proyecto comunitario gp5-wc: respuesta `12 43 <slot> 00` |
| Seleccionar patch por CC#0 | `B0 00 <slot>` (canal 1) | Método recomendado en la V1 y la V2; el GP-5 no usa Program Change para seleccionar patches |
| Seleccionar patch por SysEx | `11 43 <slot> 00 00 00` | Verificado en la unidad; asociado al fallo de congelamiento al repetirlo. La V1 lo oculta; la V2 lo ofrece como método experimental con aviso de riesgo |
| Módulo ON/OFF | `11 49 <idx> 00 00 00 <1/0> 00 00 00` | Frames publicados por rvalladares; usados en V1 |

La máscara de bloques del cuerpo (registro `01 30 04 00` + 4 bytes) tiene un bit por módulo en orden NR, PRE, DST, AMP, CAB, EQ, MOD, DLY, RVB, N→S; bit 1 = bloque activo. Se comprobó la semántica en el código comunitario (aunque allí la variable se llame `bypass`).

## Comandos comunitarios pendientes de validar

Estos aparecen en el proyecto `helvecioneto/gp5-wc` como plantillas; en USB no se han verificado aquí. La V1 no los usa y la V2 los deja disponibles solo mediante el Constructor SysEx y la trama cruda, no como funciones guiadas:

- Cambiar efecto de bloque: clase `01`, índice `00`, largo `0E`, payload
  `11 47 <bloque> 00 00 00 <bloque> 00 00 00 <fxid 4 bytes>`.
- Cambiar parámetro: clase `01`, índice `00`, largo `0E`, payload
  `11 48 <bloque> 00 00 00 <param> 00 00 00 <float32 LE>`.
- Escritura de patch completo (según el repositorio `drewmerc302/valeton-gp50`): stream con command `0x1D`, bloques de 19 bytes, payload `11 4F <slot> 00 00 00 + prst[0x19:]`. **En GP-5 está marcado como no verificado** por el autor comunitario. No usar sin captura de un Save/importación real.
- SnapTone upload: stream de command `0x92` con bloques de 19 bytes; capturado en GP-50. Igual de pendiente en GP-5.

## Cómo validar

1. Abrir Valeton Suite (o el editor de rvalladares) con el GP-5 y una ranura de prueba vacía.
2. Capturar el tráfico MIDI de una sola acción: cambiar un parámetro, cambiar un modelo y guardar.
3. Decodificar las tramas con el codec de la V1 y compararlas con las plantillas.
4. Construir la misma secuencia en un script que **no envíe nada** y comparar byte a byte.
5. Solo si coincide, enviar a una ranura de prueba con respaldo previo y verificar por lectura posterior.

## Riesgos

- El GP-5 se congela durante cambios de preset repetidos; no se sabe si otras escrituras también pueden disparar el fallo.
- Un Save interrumpido puede dejar el patch a medias.
- El pedal no reporta todos los cambios hechos desde su propia interfaz por USB; hay que releer el estado.

## Fuentes

- drewmerc302/valeton-gp50 (MIT): `re/DEVICE_READ.md`, `re/DEVICE_WRITE.md`, `patch/device_write.py`, `prst.js`.
- helvecioneto/gp5-wc (MIT): `ble_sysex.json`, `index.html`; consulta del patch actual y plantillas de edición.
- rvalladares.com/gp5: códigos SysEx y capturas de la interfaz del editor con escenas.
- OpenGP5: documentación del formato de trama y del firmware original.
