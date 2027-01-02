# GP SERIE STUDIO 1.8.0

**Autor:** Hno. Sistem  
**Estado:** prototipo visual con lectura, edición en vivo, 4 modelos de interfaz, 7 temas de color, 9 idiomas, manual y Monitor MIDI  
**Carpeta:** `GP SERIE STUDIO 1.8.0`

GP SERIE STUDIO es una suite de efectos con apariencia de rig para los Valeton **GP-5** y **GP-180**: chasis metálico, pantalla LCD, pedalboard, perillas y biblioteca. También se abrevia **GPS-STUDIO**.

## Licencia y avisos

El código, la documentación y el arte propio Clean Rig están bajo licencia MIT; consulta `LICENSE`. Los datos de catálogo derivados de Valeton Suite no están cubiertos por esa licencia y se mantienen con el riesgo residual documentado en `NOTICE`. Valeton, GP-5, GP-180 y los nombres de modelos se usan solo como referencia de compatibilidad; GP SERIE STUDIO no está afiliado ni patrocinado por Valeton.

## Novedades de 1.8.0

- **Pestaña Tema en dos partes:** se retiró la pestaña Color (HEX/CMYK y acentos sueltos). Ahora **Tema** elige primero uno de cuatro modelos y después su color.
- **Cuatro modelos reales:** Default, Rack, Pedalera de piso y Sistema modular. Cambian la forma de la unidad y conservan todos los controles funcionales.
- **Siete colores compartidos:** Plateado, Blanco, Azul, Verde, Dorado, Rosado y Naranja. Cada modelo tiene su propia galería de imágenes y se aplica en vivo.
- **Perillas o faders:** el panel de Parámetros permite elegir cómo se muestran los controles del bloque activo, sin perder los valores ni la edición en vivo.
- **Fondo:** fondo oficial, color sólido, URL o imagen local redimensionada.
- **Nueve idiomas:** Español, English, Português (Brasil), Français, Deutsch, Italiano, 日本語, 한국어 y 中文 (简体).
- **Ayuda integrada:** visor del manual propio de GP SERIE STUDIO, descarga en PDF y enlace al mapa Graphify.
- **Graphify:** mapa del proyecto generado en `graphify-out/`.
- Se mantienen el bypass bidireccional, la selección de preset, las perillas o faders, el DSP estimado, el Monitor MIDI, las 8 escenas locales y la exportación/importación JSON.

> **Importante:** la edición es **en vivo**. Cambiar modelo, parámetro, orden o bypass no guarda el preset en la memoria del pedal. Las escenas locales viven en este navegador y se pueden exportar/importar, pero no son escenas del equipo. El porcentaje de DSP del GP-180 es una **estimación local**, no una medición del aparato. Las traducciones de la interfaz son asistidas por máquina; conviene revisarlas antes de publicar.

## Cómo funciona la interacción

| Acción | Resultado |
|---|---|
| Conectar MIDI | Detección WebMIDI, lectura inicial y comienzo del registro de tráfico |
| Tocar un preset en la biblioteca | Envía la selección al pedal, relee el patch y actualiza la pantalla |
| Cambiar el preset físicamente en el pedal | El sondeo lo detecta y actualiza la app |
| LED o botón BYPASS de un bloque | Cambia el bloque en vivo, de ida y vuelta |
| Doble clic en cualquier efecto | Abre la ventana modal de modelos, incluido AMP |
| Selector del bloque activo | Cambia el modelo del bloque, con opciones atenuadas por DSP en GP-180 |
| Perilla o fader virtual | Envía el parámetro al soltar o con el teclado |
| Selector Perillas / Faders | Cambia la representación de los parámetros del bloque activo; conserva valores y edición en vivo |
| Mover izquierda/derecha en GP-180 | Envía el nuevo orden de bloques y relee el patch |
| Botones MOVER en GP-5 | Quedan deshabilitados con aviso; no hay comando en vivo documentado |
| Doble clic sobre la pantalla azul | Abre el modal de Monitor MIDI; el LCD pasa a ser la cabecera |
| Auto-scroll / Limpiar | Controlan el registro TX/RX del monitor |
| Engranaje / AJUSTES | Abre el drawer de Fondo, Tema, Idioma y Ayuda |
| Elegir modelo en Tema | Cambia la forma real de la unidad y actualiza la galería de colores |
| Elegir color en Tema | Aplica el tema al modelo y lo guarda |
| Imagen de la galería | Muestra el modelo elegido en ese color |
| Selector de Idioma | Cambia toda la interfaz y guarda la preferencia |
| Ver manual / Descargar PDF | Abre el manual integrado o descarga el PDF |
| Mapa Graphify | Abre el mapa interactivo del proyecto |
| Escena local vacía | Captura el ON/OFF actual de los bloques |
| Escena local llena | Aplica su ON/OFF al preset activo |
| Botón de exportar/importar escenas | Descarga o reemplaza las escenas locales en JSON |
| Cambios físicos en el pedal | El sondeo los detecta en preset, bypass y parámetros |
| Guardar en memoria del pedal | No implementado |

## GP-5

- La lectura de cadena del GP-5 solo funciona para el **patch activo**.
- La selección de preset usa CC#0 en el canal 1.
- El bypass usa `0x49`.
- El cambio de modelo usa la plantilla comunitaria `0x47`:
  `11 47 <bloque> 00 00 00 <bloque> 00 00 00 <fxid LE32>`.
- El cambio de parámetro usa la plantilla comunitaria `0x48`:
  `11 48 <bloque> 00 00 00 <algId> 00 00 00 <float32 LE>`.
- El doble clic abre la modal también en AMP. No hay DSP estimado ni reordenamiento visible en la app para GP-5.
- `0x47` y `0x48` están documentados en gp5-wc/V2, pero **no están validados en USB real en esta app**.
- El sondeo lee patch activo y cuerpo cada ~2,5 s para detectar cambios físicos.

## GP-180

- La interacción usa el protocolo GP-150; la biblioteca selecciona el preset en el pedal.
- El bypass usa `0x3031`.
- El cambio de modelo usa `0x3032` con el fxid destino.
- El cambio de parámetro usa `0x3033` con el modelo actual, el `algId` y el valor f32.
- El reordenamiento usa `0x3034` con los 12 módulos `MODULE_FF` en su nuevo orden.
- Los mensajes `0x3032`, `0x3033` y `0x3034` están tomados y validados en el proyecto comunitario de GP-150; falta la validación en un GP-180 físico propio.
- El sondeo lee el edit buffer activo y detecta cambios de preset, bypass, parámetros y orden.

### DSP estimado

El protocolo comunitario no entrega un porcentaje de DSP del GP-180, así que esta versión usa una estimación local:

- Cada bloque activo aporta un coste base por tipo más `0.35` por parámetro del modelo. Los amplificadores y gabinetes son los bloques más pesados; N2S es especialmente pesado.
- El porcentaje se muestra con `≈` y el icono de memoria.
- **Normal:** menos de 60 %.
- **Media-alta:** 60 % a 84 %.
- **Crítica:** 85 % o más.
- Si un modelo haría superar el **100 %** estimado, se muestra atenuado y no se puede seleccionar. El modelo actual sigue visible.
- El número es orientativo. La app **no lee el DSP real** del GP-180 ni reproduce su apagado automático de módulos. Los umbrales y pesos están en `js/studio.js` y se pueden ajustar.

### Mover bloques

- Los botones `MOVER` laterales funcionan en GP-180 y envían `0x3034`.
- La selección sigue al bloque movido; si se mueve un bloque del borde, el botón correspondiente queda deshabilitado.
- En GP-5 no hay comando comunitario en vivo documentado para reordenar; los botones se deshabilitan y aparece «MOVER · GP-180».
- El orden se cambia en vivo, sin guardar en memoria.

### Monitor MIDI

- Doble clic (o Enter/Espacio con foco) sobre la pantalla azul abre el modal.
- El contenido completo del LCD se clona como cabecera del modal.
- Debajo quedan el título **Monitor MIDI**, la casilla **Auto-scroll**, el botón **Limpiar** y el registro.
- El registro captura el tráfico del pedal que la app abre o recibe: mensajes TX/RX, hora, hexadecimal y una breve interpretación (GP-5, GP-180 o CC).
- Se guardan hasta 500 entradas en memoria; **Limpiar** las vacía. No se escribe en `localStorage`.
- Mientras el modal está abierto, el sondeo sigue generando tráfico y el registro se actualiza.

## Ajustes, fondo y tema

El botón de engranaje junto a **IDEAS** abre un drawer lateral con cuatro pestañas:

1. **Fondo:** fondo oficial, color sólido, URL http/https o imagen local.
2. **Tema:** dos partes. Primero se elige uno de los cuatro modelos de unidad; después aparece la galería de sus siete colores. La forma y el color se aplican en vivo y se guardan.
3. **Idioma:** selector de los nueve idiomas.
4. **Ayuda:** visor del manual, descarga del PDF y enlace a Graphify.

### Cuatro modelos

| Modelo | Forma |
|---|---|
| Default | La unidad actual, con pantalla superior, pedalboard y paneles inferiores. |
| Rack | Consola de rack con orejas exteriores y cabecera propia: pantalla grande a la izquierda, bloque activo y parámetros al centro, escenas a la derecha y cadena inferior. |
| Pedalera de piso | Formato bajo con pantalla, cadena compacta y ocho escenas convertidas en footswitches. |
| Sistema modular | Núcleo de control y los 12 módulos de efecto en dos filas sobre una bandeja. |

Los cuatro modelos usan los mismos controles reales: perillas, bypass, selector de modelo, escenas, biblioteca, monitor y ajustes. Cambiar de modelo recompone la forma, no la lógica.

### Siete colores

Los colores compartidos por los cuatro modelos son:

| Color | Identificador |
|---|---|
| Plateado | `silver` |
| Blanco | `white` |
| Azul | `blue` |
| Verde | `green` |
| Dorado | `gold` |
| Rosado | `pink` |
| Naranja | `orange` |

Al abrir **Tema**, la parte 1 muestra las cuatro tarjetas de modelo con su nombre. Al seleccionar una, la parte 2 muestra las siete imágenes de ese modelo. Al tocar una imagen, el color se aplica a la unidad completa: chasis, materiales, LCD, acento y paneles. El color elegido se conserva al cambiar de modelo.

La pestaña **Color** anterior, con HEX/CMYK y los siete acentos sueltos, se retiró. El fondo personalizado sigue disponible en **Fondo**; la sección **Textos** (títulos, subtítulos y campos) también se retiró.

### Persistencia

- Modelo: `localStorage` → `gp_studio_model`.
- Color del tema: `localStorage` → `gp_studio_theme`.
- Fondo: `localStorage` → `gp_studio_appearance`.
- Idioma: `localStorage` → `gp_studio_lang`.
- Vista de parámetros: `localStorage` → `gp_studio_param_view`.

Las imágenes de la galería están en `docs/themes/models/<modelo>/<color>.png`. El tema inicial es Default + Plateado.

## Idiomas

El selector de la pestaña **Idioma** ofrece:

- Español
- English
- Português (Brasil)
- Français
- Deutsch
- Italiano
- 日本語
- 한국어
- 中文 (简体)

El idioma guardado se respeta; si no hay preferencia se usa el idioma del navegador y, si no está soportado, se vuelve al español. La interfaz se actualiza al instante: etiquetas estáticas, estados, diálogos, escenas, monitor y avisos. La preferencia queda en `gp_studio_lang`.

Las traducciones toman como base las cadenas curadas de GP-5 Studio V2 donde coinciden y se completan de forma asistida para las nuevas. El manual se mantiene en español, como en V2; el visor y los botones sí siguen el idioma elegido.

## Ayuda y manual

- **Ver manual:** abre el manual integrado dentro de un visor.
- **Descargar PDF:** descarga `docs/GP-Studio-1.8-Manual-ES.pdf`.
- **Mapa Graphify:** abre el mapa interactivo si se generó `graphify-out/graph.html`.

El manual cubre conexión, presets, bloques, perillas o faders, movimiento GP-180, DSP estimado, Monitor MIDI, escenas, fondo, tema con modelos y colores, idioma, límites y créditos. Se genera a partir de `manual/manual.html`; el visor y el PDF comparten contenido.

## Graphify

El proyecto se indexa con **Graphify**:

- Mapa interactivo: [graphify-out/graph.html](graphify-out/graph.html)
- Informe: [graphify-out/GRAPH_REPORT.md](graphify-out/GRAPH_REPORT.md)
- Datos: `graphify-out/graph.json`

El gráfico se genera con `graphify_build` y se actualiza cuando cambia el código o la documentación. El enlace de la pestaña Ayuda abre el mapa en otra pestaña.

## Modelos y parámetros

- Los modelos disponibles por bloque salen del catálogo derivado de Valeton Suite.
- Todos los bloques tienen selector de modelo en el panel activo y también admiten doble clic para abrir la modal.
- Los parámetros se muestran con su nombre, rango y paso del catálogo.
- La cabecera de Parámetros permite elegir **Perillas** o **Faders**. El cambio es local: no escribe en el pedal y conserva el valor.
- En faders se puede hacer clic en la pista para colocar un valor y arrastrar; el teclado usa las mismas teclas que las perillas.
- Cada parámetro usa su `algId` real. Esto corrige modelos con ranuras no consecutivas, por ejemplo ciertos DLY, CAB y AMP.
- `js/real-param-index.js` contiene los `algId` derivados de `module_data.json` y `module150_data.json` de Valeton Suite.
- Al cambiar un modelo se relee el patch porque el pedal puede reordenar o reinicializar parámetros.
- Las perillas y faders envían el valor al soltar; no se envían decenas de comandos durante el arrastre.

## Escenas locales

- **Cantidad:** 8 por preset.
- **Qué guardan:** únicamente la máscara de bloques ON/OFF (10 bits en GP-5, 12 en GP-180).
- **Dónde viven:** en `localStorage` del navegador, bajo `gp_studio_scenes_v1`.
- **No se escriben en el pedal.**
- **No guardan** parámetros, modelos, orden ni nombres de escena.
- **Exportar:** descarga un JSON `gp_studio_escenas_<fecha>.json` con las escenas de GP-5 y GP-180.
- **Importar:** acepta el formato propio y el formato `gp5-studio-v1-editor-data` de V2 para GP-5. Reemplaza todas las escenas locales después de confirmar.
- El formato propio es:
  ```json
  {
    "format": "gp-studio-scenes",
    "version": 1,
    "app": "GP SERIE STUDIO",
    "appVersion": "1.8.0",
    "exportedAt": "....",
    "scenes": {
      "gp5": { "4": { "1": { "mask": 383, "capturedAt": "...." } } },
      "gp180": {}
    }
  }
  ```

## Capturas

![Estado sin conexión](docs/preview-empty.png)

![GP-5 con selector universal, perillas y escenas](docs/preview-1440.png)

![GP-180 con DSP estimado, mover bloques y escenas](docs/preview-gp180.png)

![Ventana modal de modelos con DSP estimado](docs/preview-model-modal.png)

![Monitor MIDI sobre la pantalla azul](docs/preview-monitor-dialog.png)

![Rack: pantalla grande a la izquierda, bloque activo y parámetros al centro, escenas a la derecha y cadena inferior](docs/preview-rack.png)

![Parámetros en vista de faders con el bloque EQ de seis controles](docs/preview-faders.png)

![Ajustes: Tema con cuatro modelos y galería de colores](docs/preview-settings-theme.png)

![Ajustes: Fondo](docs/preview-settings-background.png)

![Manual de usuario integrado](docs/preview-manual.png)

Más capturas: [biblioteca real](docs/preview-library.png) · [ideas](docs/preview-ideas.png) · [vista 1226 px](docs/preview-1226.png) · [matriz de 28 temas](docs/themes/models/contacto-28.png).

Las capturas de GP-5 y GP-180 se generaron con dispositivos WebMIDI simulados; el cuerpo GP-5 de las pruebas usa datos de catálogo real de la Suite. El DSP mostrado en las capturas es la estimación local, no una lectura del equipo.

## Abrir el prototipo

Abre `index.html` en **Chrome o Edge** de escritorio. También puedes servirlo localmente:

```powershell
cd "C:\Users\SamHouse\Downloads\OTROS SOFTWARE\GP SERIE STUDIO 1.8.0"
py -3 -m http.server 8780
```

Luego abre:

`http://127.0.0.1:8780/`

No necesita Node, backend, API key ni conexión a internet. Para WebMIDI hay que usar localhost o HTTPS y conceder el permiso MIDI/SysEx.

## Probar

1. Cierra **Valeton Suite** para que no ocupe el puerto MIDI.
2. Conecta el GP-5 o el GP-180 por **USB de datos** y enciéndelo.
3. Abre GP SERIE STUDIO en Chrome/Edge.
4. Pulsa **Conectar MIDI** y acepta el permiso.
5. Espera a que termine la lectura; la cadena del patch activo aparecerá en el pedalboard.
6. Abre **Biblioteca** y toca un preset.
7. Toca el LED o BYPASS de un bloque.
8. Cambia el modelo desde el selector del bloque activo o con doble clic.
9. En GP-180, haz doble clic en AMP y elige otro amplificador en la modal.
10. Arrastra una perilla o un fader y suéltalo; alterna **Perillas/Faders** en la cabecera de Parámetros y comprueba que se conserva la vista al recargar.
11. En GP-180, usa los botones MOVER; en GP-5 deben estar deshabilitados con aviso.
12. En **Escenas locales**, captura y exporta/importa escenas.
13. Haz doble clic en la pantalla azul y revisa el Monitor MIDI; prueba Auto-scroll y Limpiar.
14. Abre **AJUSTES** (engranaje) y prueba las pestañas Fondo, Tema, Idioma y Ayuda.
15. En **Tema**, elige Default, Rack, Pedalera de piso y Sistema modular; observa cómo cambia la forma.
16. Elige un color de la galería y comprueba que se aplica en vivo; recarga y verifica que se conservan modelo y color.
17. Cambia el idioma, prueba que la interfaz se actualice y vuelve a Español.
18. Abre **Ver manual** y descarga el PDF; prueba el enlace **Mapa Graphify**.
19. Cambia el preset, bypass o parámetro físicamente en el pedal: la app debe reflejarlo.

Puertos esperados en Windows:

| Dispositivo | Entrada | Salida |
|---|---|---|
| GP-5 | `GP-5 0` | `GP-5 1` |
| GP-180 | `Valeton GP-180 Subdevice 0` | `Valeton GP-180 Subdevice 1` |

## Qué incluye

- Dos perfiles de dispositivo: **GP-5** (100 presets, 10 bloques) y **GP-180** (200 presets, 12 bloques).
- Detección WebMIDI, lectura y estados explícitos de conexión/lectura.
- Pedalboard con la cadena real, modelos reales y estado on/off.
- Biblioteca real con selección directa.
- Bypass en vivo, de ida y vuelta.
- Selector de modelo para todos los bloques y modal con doble clic, incluido AMP.
- Edición de parámetros con perillas o faders y `algId` reales.
- Mover bloques en GP-180 mediante `0x3034`.
- DSP estimado en GP-180, colores y modelos atenuados.
- Monitor MIDI modal con cabecera LCD, auto-scroll, limpieza y tráfico TX/RX.
- Escenas locales: 8 por preset, con exportación e importación JSON.
- Sincronización automática de preset, bypass, parámetros y orden.
- Ajustes con Fondo, Tema, Idioma y Ayuda.
- Cuatro modelos reales de unidad: Default, Rack, Pedalera de piso y Sistema modular.
- Galería de 28 imágenes (4 modelos × 7 colores) y 7 temas aplicables en vivo.
- Arte propio **Clean Rig**: 19 imágenes de efectos y 2 de dispositivo, sin renders de Valeton.
- Fondo oficial, color, URL o imagen local.
- Interfaz en 9 idiomas.
- Manual de usuario integrado y PDF.
- Mapa Graphify del proyecto.
- **Sin escritura de presets en memoria**.
- Crédito al protocolo comunitario en el pie y en Acerca de.

## Estructura

```text
GP SERIE STUDIO/
  index.html              estructura, iconos SVG y paneles
  css/studio.css          tema visual completo y responsive
  css/themes.css          siete paletas de color para los cuatro modelos
  css/models.css          disposición y materiales de Rack, Piso y Modular
  js/data.js              categorías visuales y datos base
  js/midi-read.js         protocolos GP-5 y GP-180/GP-150 (lectura y edición en vivo)
  js/real-catalog.js      catálogo de modelos y parámetros de Valeton Suite
  js/real-param-index.js  algId reales por modelo, derivados de Valeton Suite
  js/i18n.js              motor de idiomas y aplicación de textos estáticos
  js/lang/                diccionarios en/ pt-BR/ fr/ de/ it/ ja/ ko/ zh-Hans
  js/theme.js             selector de modelo/color, galería y persistencia
  js/appearance.js        fondo oficial, color, URL e imagen local
  js/studio.js            estado, render, lectura, edición, monitor y escenas
  manual/manual.html      fuente del manual de usuario
  graphify-out/           mapa Graphify (graph.json, graph.html, informe)
  assets/devices/         arte propio GP-5 y GP-180
  assets/effects/         arte propio de efectos
  docs/                   capturas, PDF del manual y propuestas visuales
  favicon.svg             icono original de la marca
  README.md               este documento
  IDEAS.md                lluvia de ideas y decisiones abiertas
  ATTRIBUTION.md          origen, licencias y referencias de protocolo
  LICENSE                  licencia MIT del código y arte propios
  NOTICE                   materiales de terceros y riesgo residual
```

## Recursos visuales y datos

Las imágenes de dispositivos y efectos son arte propio de GP SERIE STUDIO (dirección **Clean Rig**) y no provienen de Valeton Suite. El catálogo de modelos/parámetros y los `algId` se derivaron de los datos de esa instalación (`module_data.json`, `module150_data.json`, `fxid_ring_gp5.json`) y se conservan con el riesgo residual aceptado y documentado en `NOTICE`; no hay autorización expresa de Valeton. Revisa `LICENSE`, `NOTICE` y `ATTRIBUTION.md`.

El coste de DSP usado para la estimación local no viene de Valeton: es una aproximación propia basada en tipos de bloque, cantidad de parámetros y referencias públicas sobre el orden de magnitud de amplificadores y gabinetes. Los iconos de interfaz y el logotipo de GP SERIE STUDIO son SVG originales.

Las traducciones de la interfaz usan como base las cadenas de GP-5 Studio V2 que coinciden y se completan de forma asistida por máquina. No son traducciones profesionales; conviene revisarlas con hablantes nativos antes de publicar. El manual integrado está en español.

## Protocolos y fuentes

- **GP-5:** lectura de nombres/cuerpo, selección por CC#0, toggle `0x49`, modelo `0x47` y parámetro `0x48`, basados en los proyectos locales GP-5 Studio V1/V2/V3 y en:
  - [rvalladares — GP5/GP50 SysEx](https://rvalladares.com/gp5/sysex.php)
  - [drewmerc302/valeton-gp50](https://github.com/drewmerc302/valeton-gp50)
  - [OpenGP5 — protocolos](https://opengp5.github.io/docs/platform/protocols/)
  - [helvecioneto/gp5-wc](https://github.com/helvecioneto/gp5-wc)
- **GP-180/GP-150:** framing, CRC, lectura, edición y reordenamiento a partir de:
  - [majabojarska/Valeton-GP180-Rev-Eng](https://github.com/majabojarska/Valeton-GP180-Rev-Eng)
  - [VLTN-Tone-Studio](https://github.com/grzmol/VLTN-Tone-Studio)
  - [drewmerc302/valeton-gp50, issue #5](https://github.com/drewmerc302/valeton-gp50/issues/5)
  - [lucanenni/valeton-gp150-editor](https://github.com/lucanenni/valeton-gp150-editor)
- `js/midi-read.js` es una implementación propia. No se copió código de los proyectos GPL; se usaron hechos de protocolo documentados y el formato de los mensajes de edición en vivo.
- Las notas locales de **GP-5 Studio V2** (`../gp5_studio_v2/md/PROTOCOL.md`) documentan las plantillas `0x47`/`0x48` usadas aquí; V3 aportó el parser de parámetros por `algId`. V3 es una copia base de `drewmerc302/valeton-gp50`.
- El **Monitor MIDI** sigue la idea y el formato de registro de GP-5 Studio V2, adaptado a la conexión actual y al modal de GP SERIE STUDIO.

## Próximos pasos

1. Validar en hardware real `0x47`/`0x48` del GP-5 y `0x3032`/`0x3033`/`0x3034` del GP-180.
2. Encontrar o confirmar un comando que entregue el porcentaje DSP real del GP-180 y reemplazar la estimación.
3. Guardar modelos, parámetros, orden y bypass en el preset del pedal, con backup previo y confirmación.
4. Escenas y asignaciones CTL reales del dispositivo.
5. Imágenes específicas por modelo, en lugar de una imagen por tipo.
6. Selector de canal MIDI GP-5 y movimiento de bloques GP-5 con protocolo verificado.
7. Backup/restauración y exportación `.prst`.
8. Revisar las traducciones con hablantes nativos y ampliar el manual a otros idiomas.

Nada de lo anterior se ejecuta todavía. Esta versión edita en vivo y no guarda presets en la memoria del pedal.

## Verificación de esta versión

- Tema: pestaña Tema en orden Fondo/Tema/Idioma/Ayuda, 4 modelos y 7 colores por modelo, galería de 28 imágenes, cambio en vivo, persistencia y comprobación de que el fondo personalizado conserva prioridad.
- Arte: 19 imágenes de efectos y 2 de dispositivo con dirección Clean Rig; 28 capturas de la galería, 13 previews y las referencias de temas/formas regeneradas sin imágenes de Valeton.
- Formas: las 3 formas nuevas conservan la selección de bloque, la captura de escenas y la modal de modelos. El Rack fue recompuesto con orejas exteriores, pantalla grande a la izquierda, bloque activo y parámetros al centro, escenas a la derecha, cadena inferior y cabecera GP SERIE STUDIO · RACK CONSOLE; se midió sin solapes a 1600, 1440, 1226, 1024, 945 y 760 px, también con bloques de 8 parámetros.
- Fondo: los cuatro modos (Oficial, Color, URL e Imagen local) se probaron; la sección Textos y sus colores de títulos, subtítulos y campos se eliminaron.
- Parámetros: selector Perillas/Faders, bloques de 6 y 8 controles, cambio de vista conservando valores, faders con clic y teclado, preferencia persistente y etiquetas en Español/English; sin solapes en Rack.
- Idiomas: los nueve diccionarios cargan; se verificaron cambios a English y 日本語 y vuelta a Español, incluidos textos estáticos y dinámicos.
- Ayuda: visor del manual, enlace de descarga y apertura/cierre; el PDF se genera desde `manual/manual.html`.
- GP-5 simulado: selector habilitado para todos los bloques, AMP con modal, doble clic LCD → Monitor MIDI, limpieza y cierre.
- GP-180 simulado: DSP 103 % crítico → 75 % medio al bypassear N2S, opciones atenuadas, cambio de AMP por modal, `MOVER` con cambio de orden y selección persistente, monitor con tráfico TX/RX.
- Estructura de `0x3034` comparada con el layout GP-150: 24 bytes, 12 módulos y rechazo de duplicados.
- Pendiente de hardware: los comandos de edición no se ejecutaron en un GP-5/GP-180 físico desde esta app; el DSP es estimado, el monitor se probó con dispositivos simulados y las traducciones son asistidas.

