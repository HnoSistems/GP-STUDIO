# Hoja de ruta — GP-5 Studio V2

## Estado actual — rama experimental

- La base funcional de la V1 está portada a la V2: conexión, lectura, selección, módulos, monitor, editor, footswitches, escenas, apariencia, idiomas y Ayuda.
- La V2 reincorporó las herramientas experimentales: **selección SysEx 11 43**, **Constructor SysEx**, **envío de trama cruda** y **Monitor TX/RX**.
- La selección SysEx está habilitada con casilla de aviso de riesgo; CC#0 sigue siendo el método recomendado.
- El Constructor y la trama cruda pueden enviar cualquier comando manual, incluidas escrituras. No hay Save ni edición guiada de parámetros/modelos.
- La V1 se mantiene como rama segura y no usa estas herramientas manuales.

## Fase 0 — Base del proyecto (completada)

- Proyecto separado de la V1 y del prototipo original.
- Documentación de alcance, riesgos y protocolo conocido.
- Base funcional portada a la V2. Las herramientas de envío manual están activas; no hay escritura guiada ni Save.

## Fase 1 — Validación del protocolo de escritura (requiere pedal)

Para cada operación, capturar una acción real y reproducirla byte a byte antes de enviar nada:

1. Cambio de modelo de bloque (`11 47`, plantilla comunitaria).
2. Cambio de parámetro (`11 48`, plantilla comunitaria).
3. ON/OFF de bloque (`11 49`, ya usado en V1; se puede revalidar).
4. Escritura/guardado del patch completo (`0x1D` / `11 4F`; el repositorio comunitario la marca como no verificada para GP-5).
5. Renombrado y cambio de orden de bloques en el patch.
6. Ajustes globales y CTL.

Criterios de aceptación:

- Una escritura de prueba en una ranura vacía.
- Lectura posterior que devuelva exactamente lo esperado.
- Pedal estable después de la operación.
- Secuencia documentada y cubierta por una prueba offline del constructor de tramas.

## Fase 2 — Motor de edición en memoria

- Cargar un patch leído del pedal en un modelo editable.
- Cambiar modelos/parámetros/orden/ajustes sin enviar todavía.
- Validar rangos, unidades y parámetros antes de construir tramas.
- Comparar el patch editado con el original (diff).
- Generar un stream de comandos para “Live edit” y para Save.

## Fase 3 — Interfaz de editor completo

- Cadena visual de 10 bloques.
- Selector de modelo por bloque y controles de parámetros.
- Editor de nombre, volumen, BPM y orden.
- Footswitch CTL por patch.
- Global settings.
- Tempo/Tap y división de delay (según el comportamiento del GP-5).
- Escenas con parámetros de bloques activos.
- IR y SnapTone/NAM (lectura y carga, solo tras validar).
- Mensajes de estado/sync y monitor de diagnóstico.

## Fase 4 — Respaldo y librería

- Exportar/importar `.prst`.
- Exportar/importar escenas y ajustes del editor.
- Copias del banco de presets (sin escaneo automático destructivo).
- Gestión de perfiles de dispositivo GP-5/GP-50 si aporta valor.

## Fase 5 — Pruebas y publicación

- Pruebas offline de todos los constructores de frames.
- Pruebas con hardware en ranuras de prueba.
- Pruebas de congelamiento/recuperación y documentación.
- README, advertencias y licencias/atribuciones.

## Fuera de alcance por ahora

- Firmware personalizado del GP-5 (proyecto OpenGP5, separado).
- Automatizar backups masivos que recreen el patrón que congeló el pedal.
- Cualquier intento de saltar verificaciones de licencia o seguridad.
