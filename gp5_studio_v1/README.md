# GP-5 Studio V1 (no oficial)

Proyecto **V1** para Valeton GP-5 con dos módulos en una sola aplicación Web MIDI:

- **Laboratorio**: la consola de pruebas (lectura, selección, monitor, ON/OFF de módulos).
- **Editor & Escenas**: navegación de patches, footswitches virtuales A–D, escenas 1–8 por patch, modo Live y datos guardados en el navegador.

> **V1 no escribe presets ni parámetros en la memoria del GP-5.** No hace Save, no cambia modelos, no edita parámetros, no guarda escenas en el pedal y no implementa ajustes Global. Los únicos cambios que envía al pedal son en vivo: selección de patch y ON/OFF de módulos. Eso queda reservado para la V2.
>
> Proyecto experimental, sin afiliación con Valeton/Hotone. El GP-5 puede congelarse al cambiar de patch por MIDI (fallo conocido); usa tu respaldo de Valeton y evita ráfagas de cambios. Si se congela, desconéctalo del USB y vuelve a conectarlo.

## Cómo abrirlo

Se recomienda **Chrome o Edge de escritorio**. Web MIDI necesita un contexto seguro (localhost). Desde PowerShell:

```powershell
.\serve.ps1
```

Abre `http://127.0.0.1:8766/`. Si prefieres levantarlo a mano:

```powershell
& "C:\Users\SamHouse\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe" -m http.server 8766 --bind 127.0.0.1 --directory "C:\Users\SamHouse\Downloads\OTROS SOFTWARE\gp5_studio_v1"
```

1. Cierra Valeton Suite y la app del móvil.
2. Conecta el GP-5 por USB-C (cable de datos) y enciéndelo.
3. Pulsa **Conectar GP-5** y concede el permiso MIDI/SysEx.
4. Pulsa **Leer nombres** o **Leer estado actual** cuando quieras; no se escanea nada automáticamente.

## Idiomas

La interfaz está disponible en **9 idiomas**: Español, English, Português (Brasil), Français, Deutsch, Italiano, 日本語, 한국어 y 中文 (简体).

- El selector está en la cabecera, junto al estado de conexión.
- Al cambiar de idioma se actualiza toda la interfaz al momento, incluidos avisos, botones, ayudas, mensajes de estado y diálogos.
- Detecta el idioma del navegador en la primera visita y recuerda la elección en `localStorage` (`gp5_studio_lang`).
- Si falta una traducción concreta, se usa el inglés y, en último caso, el texto español.
- No se traducen nombres propios: nombres de presets, escenas, efectos/modelos, marcas ni siglas técnicas (NR, PRE, DST, AMP, CAB, EQ, MOD, DLY, RVB, N→S).
- También se traducen los mensajes de error del códec y del importador; solo los errores nativos imprevistos del navegador pueden aparecer en el idioma del sistema.
- Se usan variantes base por idioma: `pt-BR` y `zh-Hans`. No se incluyen todavía idiomas de derecha a izquierda.

### Añadir o editar un idioma

- `json/messages_source.json`: las 236 claves de texto (español) usadas por la interfaz.
- `js/lang/<código>.js`: diccionario que asigna el texto destino a cada clave. El formato está en `js/lang/en.js`.
- `js/i18n.js`: motor de traducción, detección, persistencia y selectores.
- `cjs/test_i18n.cjs`: comprueba que los 8 diccionarios tengan las 236 claves y conserven los placeholders `{...}`.

Para añadir otro idioma basta con crear su archivo en `js/lang/`, registrarlo en `LANGS` dentro de `js/i18n.js`, añadir sus claves y volver a ejecutar `node cjs/build.cjs`.

## Color de acento

La cabecera tiene un botón **Color** para personalizar el color de acento manteniendo el color oficial (verde azulado, `#39d5c0`) como valor por defecto.

- Acepta **HEX** (3 o 6 dígitos) o **CMYK** (C/M/Y/K de 0 a 100), con vista previa y sincronización entre ambos.
- **Aplicar** guarda la elección en `localStorage` (`gp5_studio_accent`); **Color oficial** la borra y vuelve al valor de fábrica.
- El color personalizado se aplica al acento, estados ON, pestaña activa, botones primarios y brillos. Los colores semánticos de aviso, error y el segundo brillo violeta se mantienen.
- El texto de los botones rellenos con el color de acento se elige automáticamente para conservar contraste.
- **CMYK es una conversión aproximada a sRGB para pantalla**; no hay gestión de color con perfil ICC. El resultado visible es el color RGB equivalente.
- El mismo selector está en la V2 (color oficial verde azulado) y en la V3 (color oficial rojo del upstream).

## Fondo y textos

La cabecera tiene además un botón **Fondo** con el panel **Fondo y textos**.

- **Fondo**: permite elegir entre el fondo oficial, un **color** (HEX/CMYK), una **URL de imagen** o una **imagen local**.
- **Textos**: permite personalizar por separado **Títulos**, **Subtítulos** y **Campos**. Cada grupo tiene su casilla de activación; si está desactivado, no se aplica ningún cambio.
- Los títulos personalizados cubren `h1`–`h3` y el nombre del patch; los subtítulos, la línea superior y los textos de ayuda/estado; los campos, etiquetas, inputs, selects y textareas.
- El fondo y los colores se guardan en `localStorage` (`gp5_studio_appearance`). **Valores oficiales** borra esa preferencia y vuelve al aspecto original.
- La imagen local se comprime a JPEG (máximo 1920 px de lado) antes de guardarla; el navegador impone un límite de almacenamiento. Si no cabe, se muestra un aviso y no se aplica.
- Las URL aceptan solo `http:` o `https:`; el resto se rechaza.
- El mismo panel está en la V2 y en la V3; V3 usa el fondo y los textos oficiales de su tema claro/oscuro.

## Ayuda y manual

La cabecera tiene un botón **Ayuda** con dos opciones:

- **Descargar PDF**: descarga `pdf/GP5-STUDIO_V1_Manual_HNO_SISTEMS.pdf`.
- **Ver manual**: abre el mismo contenido en una ventana modal responsive, con scroll propio.

El manual se presenta con el título **GP5-STUDIO V1** y el nombre **HNO SISTEMS**; el PDF incluye la marca y el copyright `© 2026 HNO SISTEMS`. El contenido está en español y las etiquetas del menú de Ayuda están traducidas a los nueve idiomas.

- `json/manual_v1.json` es la fuente única del contenido; `cjs/manual_render.cjs` lo convierte al HTML que se incrusta en `index.html` durante `node cjs/build.cjs`.
- `js/help.js` controla el menú, la modal, el foco, Escape y el cierre al hacer clic fuera.
- `py/build_manual_pdf.py` genera el DOCX base del PDF a partir de la misma fuente. El DOCX se convierte a PDF con la herramienta de Office del entorno.
- El enlace de descarga es relativo: mantén la carpeta `pdf/` junto a `index.html`. Si abres la app desde el servidor local, el servidor ya sirve esa carpeta.

## Módulo Laboratorio

- Leer los 100 nombres de presets (`0x40`).
- Leer el número de patch activo (`0x43`) y el cuerpo del patch (`0x41`), con decodificación de cadena, volumen, BPM, máscara y footswitches.
- Encender/apagar los 10 módulos por SysEx `11 49`.
- Monitor TX/RX.
- La interfaz no incluye constructor de tramas ni envío SysEx crudo; esas funciones se retiraron de la V1.

## Módulo Editor & Escenas

- **Patch actual**: número, nombre (si se leyeron los nombres), selector de patch, anterior/siguiente y botón **Leer estado actual**.
- **Selección de patch**: la V1 usa **Control Change CC#0** (valor 0–99 = patch 00–99) en el canal MIDI indicado. El GP-5 no usa Program Change para cambiar de patch. Ya no ofrece el método SysEx `11 43` en la interfaz. El canal debe coincidir con el ajuste Global del pedal.
- **Verificación de selección**: después de seleccionar consulta el número de patch activo (`0x43`). Si no coincide, avisa; así se detecta un canal MIDI incorrecto o un CC#0 que no se aplicó.
- **Footswitches A–D**: asignación de slots guardada en el navegador; al pulsarlos cargan el patch asignado.
- **Escenas 1–8 por patch**: se guardan en el navegador. Una escena guarda **solo la máscara de bloques ON/OFF** del patch, no parámetros ni modelos. Se crean con el estado actual, se recuerdan enviando ON/OFF a los 10 módulos y se borran fuera de Live. El campo **Gap** regula la pausa entre comandos.
- **Live mode**: las teclas `1`–`8` recuerdan escenas y `A`–`D` cargan los footswitches. En Live no se pueden crear ni borrar escenas.
- **Cadena del patch**: muestra los bloques en orden de señal; se puede hacer clic en cada bloque para enviar ON/OFF en vivo.
- **Datos del editor**: exportar/importar escenas y asignaciones A–D a JSON. La importación reemplaza los datos actuales.
- **Refrescar al seleccionar**: opción opcional (desactivada por defecto) que, tras seleccionar un patch, lee también su cuerpo. Desactivada, solo se envía la selección y se verifica el número; el cuerpo se lee al pulsar **Leer estado actual** o al capturar una escena.

### Datos guardados en el navegador

Clave de `localStorage`: `gp5_studio_v1_editor_data`.

```json
{
  "version": 1,
  "device": "GP-5",
  "scenes": {
    "91": {
      "1": { "name": "Clean", "mask": 570, "capturedAt": "..." }
    }
  },
  "footswitches": { "A": 0, "B": 99, "C": 97, "D": 91 },
  "settings": { "gapMs": 30 }
}
```

La máscara usa los bits 0–9 en el orden de almacenamiento: NR, PRE, DST, AMP, CAB, EQ, MOD, DLY, RVB, N→S. Bit a 1 = bloque activo (el nombre `bypassMask` del protocolo comunitario es histórico; se verificó en el código de la comunidad que bit 1 = activo).

## Lo que V1 no hace

- No guarda cambios en el pedal (Save).
- No edita parámetros ni cambia el modelo de efecto de un bloque.
- No guarda escenas en el GP-5: solo en el navegador.
- No implementa Global settings, Tap tempo, CTL assignment, carga de IR/NAM.
- No respalda ni reescribe presets.

Todo eso se aborda en el proyecto **V2**, en otra carpeta y separado de este.

## Organización y estructura

Los archivos están agrupados por extensión: `js/` (incluido `js/lang/`), `css/`, `html/`, `json/`, `cjs/`, `py/` y `pdf/`. Se quedan en la raíz los puntos de entrada y documentación (`index.html`, `serve.ps1`, `README.md`) para no romper el servidor local ni el enlace habitual de apertura.

- `js/protocol.js`: codec SysEx, parser de nombres/patch, consulta de patch actual.
- `js/store.js`: escenas, footswitches y export/import; probado con un storage falso.
- `js/app.js`: interfaz de ambos módulos.
- `css/styles.css` / `html/template.html`: diseño y plantilla.
- `js/i18n.js` / `js/lang/*.js`: motor y diccionarios de idioma; `json/messages_source.json` guarda las claves.
- `js/theme.js`: selector de color de acento HEX/CMYK, persistencia y derivación de colores.
- `js/appearance.js`: fondo (color/URL/imagen local) y colores de títulos/subtítulos/campos; comprime y guarda la imagen local.
- `js/help.js`: menú de Ayuda, descarga del PDF y manual modal.
- `json/manual_v1.json` / `cjs/manual_render.cjs`: fuente y renderizador HTML del manual incrustado.
- `pdf/GP5-STUDIO_V1_Manual_HNO_SISTEMS.pdf`: manual descargable con marca HNO SISTEMS.
- `py/build_manual_pdf.py`: generador del DOCX base del manual para exportarlo a PDF.
- `cjs/build.cjs`: genera `index.html` autocontenido con todos los idiomas, los selectores de color/apariencia y el manual incrustado.
- `cjs/test_protocol.cjs`: frames de módulos, selección, peticiones, nombres reales, patch real y respuesta de patch actual.
- `cjs/test_store.cjs`: persistencia/validación de escenas y footswitches.
- `cjs/test_static.cjs`: IDs usados por la app, mapa de efectos y compilación de los scripts incrustados.
- `cjs/test_i18n.cjs`: cobertura de las 236 claves y placeholders en los 8 diccionarios.
- `cjs/test_theme.cjs`: conversiones HEX/CMYK y contraste del selector de color.
- `cjs/test_theme_ui.cjs`: prueba con DOM simulado del modal, aplicar, error, restablecer y Escape.
- `cjs/test_appearance_ui.cjs`: prueba con DOM simulado del fondo por color, títulos personalizados, URL inválida, valores oficiales y Escape.
- `cjs/test_manual.cjs`: fuente, render HTML, 12 secciones, anclas del índice y validez del PDF.
- `cjs/test_help_ui.cjs`: prueba con DOM simulado del menú de Ayuda, descarga, modal, foco y Escape.

```powershell
node cjs/build.cjs
node cjs/test_protocol.cjs
node cjs/test_store.cjs
node cjs/test_static.cjs
node cjs/test_i18n.cjs
node cjs/test_theme.cjs
node cjs/test_theme_ui.cjs
node cjs/test_appearance_ui.cjs
node cjs/test_manual.cjs
node cjs/test_help_ui.cjs
```

Las pruebas de protocolo usan las capturas de `..\gp5_tools\captures\` (relativo a la raíz de esta V1); `index.html` no depende de esas capturas para funcionar.

## Créditos

- [rvalladares — GP5/GP50 SysEx y editores](https://rvalladares.com/gp5/sysex.php)
- [drewmerc302/valeton-gp50](https://github.com/drewmerc302/valeton-gp50) (MIT)
- [OpenGP5 — protocolos](https://opengp5.github.io/docs/platform/protocols/)
- [helvecioneto/gp5-wc](https://github.com/helvecioneto/gp5-wc) (MIT): base para la consulta del patch actual (`0x43`).
- Mapa de efectos `json/fx_map.json`: generado desde los datos locales del GP-5 de Valeton Suite instalada; solo se usa para mostrar nombres.
