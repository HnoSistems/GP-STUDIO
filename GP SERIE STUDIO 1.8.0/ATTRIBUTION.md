# Atribución y licencias de assets y datos — GP SERIE STUDIO 1.8.0

> **Licencia y avisos:** el código, la documentación y el arte propio Clean Rig están bajo licencia MIT (`LICENSE`). Los datos derivados de Valeton Suite no están cubiertos por esa licencia; su riesgo residual se documenta en `NOTICE`. GP SERIE STUDIO no está afiliado ni patrocinado por Valeton.

Los archivos de la carpeta `assets/` son arte propio de GP SERIE STUDIO, creados para esta versión por **Hno. Sistem** con la dirección visual **Clean Rig**. No son renders de Valeton Suite ni reproducen logos, nombres de modelos, siluetas o trade dress de Valeton.

## Apariencia

`assets/` contiene 19 imágenes de efectos y 2 de dispositivo, en PNG con transparencia. La dirección Clean Rig combina grafito, hueso, metal cepillado, luz de estudio y un monograma GS propio. Las imágenes se usan en el pedalboard, la modal de modelos, la biblioteca y las capturas de la app.

## Derechos

El arte de `assets/` es creación propia de GP SERIE STUDIO y puede distribuirse con el proyecto. No se han copiado ni incluido renders de Valeton Suite. Las marcas Valeton, GP-5 y GP-180 pertenecen a sus titulares; GP SERIE STUDIO no está afiliado a Valeton.

El código HTML, CSS, JavaScript, los iconos SVG de interfaz, el logotipo y el arte de `assets/` fueron creados para este proyecto por **Hno. Sistem** en la versión 1.8.0.

## Catálogo de modelos

`js/real-catalog.js` contiene nombres, módulos y rangos de parámetros derivados localmente de los datos de **Valeton Suite 2.1.0** (`module150_data.json` para GP-180 y el catálogo `fxid_ring_gp5.json` para GP-5). Es un dato auxiliar del prototipo local; su riesgo residual se acepta y documenta en `NOTICE`. No hay autorización expresa de Valeton; para una publicación de menor riesgo conviene reemplazarlo desde una fuente propia o solicitar permiso.

## Protocolos y control en vivo

`js/midi-read.js` implementa lectura, selección de preset, bypass, cambio de modelo, cambio de parámetro y reordenamiento en vivo (sin escritura de presets en memoria) para GP-5 y GP-180/GP-150. Las operaciones de control usan estos hechos de protocolo comunitario:

- [rvalladares — GP5/GP50 SysEx](https://rvalladares.com/gp5/sysex.php) — frames de módulos GP-5, incluido el toggle `0x49`.
- [drewmerc302/valeton-gp50](https://github.com/drewmerc302/valeton-gp50) — proyecto GP-5/GP-50 (MIT) y su [issue #5](https://github.com/drewmerc302/valeton-gp50/issues/5), con hallazgos de framing y comandos GP-180.
- [OpenGP5 — protocolos](https://opengp5.github.io/docs/platform/protocols/) — documentación de protocolos.
- [helvecioneto/gp5-wc](https://github.com/helvecioneto/gp5-wc) — proyecto GP-5 (MIT), plantillas de edición y consulta del patch activo.
- [lucanenni/valeton-gp150-editor](https://github.com/lucanenni/valeton-gp150-editor) — editor comunitario GP-150 (MIT): formato 1128 B, mensajes `0x3031` de habilitación de bloque, `0x3032`/`0x3033` de modelo/parámetro y `0x3034` de reordenamiento, validados en GP-150.
- [majabojarska/Valeton-GP180-Rev-Eng](https://github.com/majabojarska/Valeton-GP180-Rev-Eng) — GPL-3.0, capturas y análisis USB del GP-180.
- [grzmol/VLTN-Tone-Studio](https://github.com/grzmol/VLTN-Tone-Studio) — GPL-3.0, documentación del protocolo GP-150 y vectores de captura.

Se usaron esos hechos para escribir una implementación propia. No se copió código de los proyectos GPL; los proyectos MIT se citan por sus hechos de protocolo y formato. La selección GP-5 usa CC#0; el bypass GP-5 usa `0x49`, el modelo `0x47` y el parámetro `0x48` (plantillas comunitarias pendientes de validar en USB). El bypass GP-180/GP-150 usa `0x3031`, el modelo `0x3032`, el parámetro `0x3033` y el orden `0x3034` (validados en el proyecto comunitario GP-150, pendientes en un GP-180 propio). Nada de esto guarda presets en la memoria del pedal.

El **Monitor MIDI** de 1.8.0 adapta la idea y el formato del Monitor TX/RX de GP-5 Studio V2: hora, dirección, hexadecimal, interpretación breve, auto-scroll, límite de entradas y botón Limpiar. La captura se hace con los eventos de los puertos WebMIDI y un envoltorio de envío.

## Índices de parámetros

`js/real-param-index.js` contiene los `algId` de parámetros por modelo, derivados de `module_data.json` (GP-5) y `module150_data.json` (GP-180/GP-150) de Valeton Suite. Se usan porque algunos modelos tienen ranuras de parámetro no consecutivas. Es dato derivado de la Suite; su riesgo residual se documenta en `NOTICE`, con la misma situación que `real-catalog.js`.

Las escenas locales (8 por preset) son una adaptación de la herramienta de GP-5 Studio V2 del mismo autor. Se guardan en `localStorage` del navegador y solo contienen la máscara ON/OFF de bloques; no se escriben en el equipo. La exportación/importación de escenas se añadió en 1.6.0 y la importación acepta el formato de escenas de V2.

Los proyectos locales **GP-5 Studio V1/V2/V3** se revisaron como referencia. V1/V2 documentan la selección y edición en vivo; V2 aportó además el formato del monitor; V3 es una copia base del proyecto comunitario `drewmerc302/valeton-gp50` y aportó el parser de parámetros por `algId`. Las plantillas `0x47`/`0x48` de GP-5 están anotadas en `../gp5_studio_v2/md/PROTOCOL.md` y se atribuyen a `helvecioneto/gp5-wc`.

## Temas, formas y galería

Los cuatro modelos de unidad (Default, Rack, Pedalera de piso y Sistema modular) y las siete paletas (plateado, blanco, azul, verde, dorado, rosado y naranja) son diseño propio de GP SERIE STUDIO. Las 28 imágenes de `docs/themes/models/` se generaron desde la propia app con un GP-180 simulado y el preset `VOX AC30`; no son fotografías de hardware real. El arte de dispositivos y efectos que aparece dentro de esas capturas es el arte propio de GP SERIE STUDIO (Clean Rig).

## Idiomas, manual y Graphify

La interfaz de 1.8.0 se traduce a nueve idiomas (español, inglés, portugués de Brasil, francés, alemán, italiano, japonés, coreano y chino simplificado). Los diccionarios de `js/lang/` usan como base las traducciones de GP-5 Studio V2 del mismo autor donde la clave coincide y se completan con traducción automática asistida. No son traducciones profesionales; deben revisarse antes de publicar.

El manual de usuario `manual/manual.html` y su PDF `docs/GP-Studio-1.8-Manual-ES.pdf` son propios de GP SERIE STUDIO, están escritos en español y describen esta versión. El visor de la pestaña Ayuda carga ese mismo documento.

El mapa del proyecto se genera con **Graphify** y se publica en `graphify-out/` (`graph.json`, `graph.html`, `GRAPH_REPORT.md`). Es un artefacto de análisis del proyecto, no un dato del pedal.

## DSP estimado

El indicador de DSP del GP-180 de 1.8.0 no usa datos de Valeton: es una estimación local propia. Toma un coste base por tipo de bloque y suma `0.35` por parámetro del modelo. Los umbrales de color (60 % y 85 %) y el tope del 100 % para atenuar modelos también son decisiones de este prototipo. No debe presentarse como una lectura del equipo ni como una función oficial del GP-180.

## Marcas

Valeton, GP-5 y GP-180 son marcas de sus respectivos propietarios. GP SERIE STUDIO es un proyecto no oficial y no está afiliado a Valeton.
