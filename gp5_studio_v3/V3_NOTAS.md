# GP-5 Studio V3 — copia de trabajo del upstream

Esta carpeta es una **copia base del proyecto de la comunidad** [drewmerc302/valeton-gp50](https://github.com/drewmerc302/valeton-gp50), no un proyecto propio nuevo. Se creó como V3 para separar la ruta comunitaria de nuestra V1 y nuestra V2.

## Procedencia y licencia

- Repositorio: `https://github.com/drewmerc302/valeton-gp50`
- Commit base: `47b2b583bc9b2ba8936fe247ae29af790c6dc6a3` (rama `master`, 2026-10-26)
- Licencia: **MIT**, Copyright (c) 2026 Andrew Mercurio. El archivo `LICENSE` original se conserva.
- Esta copia se descargó como ZIP, por lo que **no incluye historial Git**. Para contribuir hay que forkear/clonar el repositorio y trabajar con Git.

El código del upstream se conserva; las únicas incorporaciones locales son esta nota, el selector de color de acento y el panel de fondo/textos descritos abajo.

## Cambio local: color de acento configurable

Se añadió a la V3 un selector de color de acento con entrada **HEX o CMYK**, manteniendo el rojo del upstream (`#d0342f`) como color oficial por defecto.

- Archivos nuevos: `app/static/accent_theme.js` y `app/static/accent_theme.css`.
- Se enlazan en las tres páginas principales (`index.html`, `explorer.html`, `device.html`).
- La elección se guarda en `localStorage` con la clave `gp50_accent`.
- El botón **Color** aparece en la barra de navegación, junto al selector de tema claro/oscuro.
- **Color oficial** elimina la elección guardada y vuelve al rojo del upstream.
- El CMYK se convierte a sRGB de forma aproximada para pantalla; no hay gestión de color ICC.
- Los botones rellenos con el color de acento usan un texto con contraste calculado.
- El selector está en inglés, igual que el resto de la interfaz del upstream.

Este cambio es local y todavía no se ha propuesto al repositorio original.

## Cambio local: fondo y textos

Se añadió también el panel **Background** con fondo configurable y color de textos.

- Archivos nuevos: `app/static/appearance_theme.js` y `app/static/appearance_theme.css`.
- Se enlazan en `index.html`, `explorer.html` y `device.html`.
- **Fondo**: oficial, color HEX/CMYK, URL de imagen o imagen local.
- **Textos**: títulos, subtítulos y campos, activables por separado con sus propios colores HEX/CMYK.
- Las preferencias se guardan en `localStorage` con la clave `gp50_appearance`.
- **Official values** restaura únicamente el fondo y los colores de texto; el rojo oficial y el selector de acento no cambian.
- La imagen local se comprime a JPEG (máximo 1920 px de lado) antes de guardarse en `localStorage`. Las URL solo admiten `http:` o `https:`.
- El panel está en inglés, como el resto de la interfaz del upstream.

Estos cambios son locales y todavía no se han propuesto al repositorio original.

## Estado del upstream

- La demo web en Vercel está **retirada**: el último commit público reemplazó el despliegue por un aviso de proyecto no mantenido. El código fuente sigue en este repositorio y se puede revisar.
- El mantenedor indica que ya no tiene hardware GP-50 desde septiembre de 2026; los cambios de la ruta de escritura solo se validan con tests, no con pedal.
- El editor completo, la escritura, el explorador, los presets, las capturas, los IR y la conversión `.prst` están implementados en este código.
- La escritura del **GP-50** está verificada en hardware. La escritura del **GP-5** sigue apagada por defecto:

```js
WRITE_VERIFIED = { gp50: true, gp5: false }
```

En `webmidi_write.js`, `writeSlot` exige `confirm: true`, un stream validado y `WRITE_VERIFIED`; el GP-5 requiere `allowUnverified` para saltar la puerta. El comando `0x1D`, el marcador `0x11 0x4F` y los bloques de 19 bytes están confirmados con capturas de Suite en GP-50, pero **no hay captura equivalente de GP-5**.

## Relación con V1 y V2

- **V1** (`gp5_studio_v1`): nuestro proyecto seguro de laboratorio + editor de escenas; no se toca.
- **V2** (`gp5_studio_v2`): nuestro proyecto propio; sigue su ruta y no se modifica por crear V3.
- **V3** (`gp5_studio_v3`): base del upstream para estudiar, portar o contribuir. No tiene integradas nuestras escenas, footswitches A–D ni el sistema de 9 idiomas.

## Próximo hito técnico pendiente

El trabajo más valioso para la comunidad es verificar la escritura del GP-5 y poder abrir la puerta con evidencia:

1. Asegurar un respaldo de presets hecho desde Valeton Suite.
2. Capturar (solo escucha MIDI) una importación de un patch desde Suite hacia un slot vacío del GP-5.
3. Comparar la captura con el stream que genera esta ruta (`webmidi_write.js` / `patch/device_write.py`).
4. Si coincide, proponer el cambio de `WRITE_VERIFIED.gp5` con pruebas y captura de referencia.
5. Si no coincide, documentar la diferencia real del GP-5.

No usar `allowUnverified` ni escribir en slots con contenido sin respaldo. La V2 actual sigue siendo nuestro desarrollo independiente hasta que se decida integrar la ruta MIT.

## Pruebas ejecutadas sobre esta copia

- `app/tests/test_env_check_js.mjs`: 18/18.
- `app/tests/test_reorder_js.mjs`: 12/12.
- Comprobación local de las funciones de conversión HEX/CMYK del selector de color: OK.
- Sintaxis comprobada de `accent_theme.js` y `appearance_theme.js`.
- No se pudieron ejecutar aquí las pruebas que invocan el oráculo Python ni las que necesitan `presetExports`/datos generados: el entorno bloqueó la creación del venv y los procesos hijos de Node. No son fallos de código; quedan pendientes de validación local.
- No se conectó ningún pedal.

## Cómo está organizado

Se conserva la estructura original del upstream (`app/`, `patch/`, `re/`, `a2a1/`, `docs/`, etc.). Las instrucciones de ejecución y dependencias están en el `README.md` original; el servidor de desarrollo usa FastAPI/uvicorn en el puerto 8756.

## Uso local en Windows (20/12/2026)

Se levantó el servidor local en Windows:

- `.venv-app` (Python 3.14): FastAPI, uvicorn, python-multipart y dependencias.
- `.venv-midi` (Python 3.12): mido 1.3.3, python-rtmidi 1.5.8 y packaging 26.4. Se usó Python 3.12 porque python-rtmidi no tenía rueda para Python 3.14. Las ruedas descargadas quedaron en `.wheels-midi/`.
- `app/device_io.py`: corregida la ruta del intérprete MIDI para Windows (`Scripts\python.exe` en vez de `bin/python`).
- Arranque: `./.venv-app/Scripts/python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8756`.
- Comprobación de solo lectura: `/api/device/status` devolvió `{"connected":true,"device":{"key":"gp5","name":"GP-5"},"port":"GP-5 0"}`.
- No se lanzó el escaneo completo ni se envió ninguna escritura al pedal.

Ruta de lectura/selección GP-5 adaptada (20/12/2026):

- `patch/live_read.py`: nuevo `select_slot(out, profile, slot)` que envía CC#0 en GP-5 y Program Change en GP-50. También nuevo `find_ports_optional()`: en Windows el GP-5 expone entrada `GP-5 0` y salida `GP-5 1`; antes se reutilizaba un solo nombre y fallaba con "unknown port".
- `patch/scan_bank.py`: usa el par entrada/salida detectado, el tamaño de cuerpo del perfil activo y reconstruye el `.prst` con el perfil detectado; ya no abre el puerto fijo `"GP-50"`.
- `patch/select_patch.py` y `app/static/webmidi_device.js`: usan CC#0 en GP-5 y Program Change en GP-50.
- Prueba real de lectura de un slot: leyó el preset `00 GreatPedal` del GP-5 y generó un `.prst` de 507 bytes (el preset 00 quedó seleccionado). No se lanzó el escaneo completo. La escritura del GP-5 sigue bloqueada por el upstream.
