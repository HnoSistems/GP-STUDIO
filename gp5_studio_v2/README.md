# GP-5 Studio V2 — rama experimental

La **V2** es la rama experimental de GP-5 Studio para Valeton GP-5. Reúne la base funcional de la V1 y vuelve a exponer la parte que se dejó fuera de la V1 segura: la **selección SysEx 11 43**, el **Constructor SysEx**, el **envío de trama SysEx cruda** y el **Monitor TX/RX**.

La V1 sigue siendo la rama recomendada para leer, seleccionar con CC#0, usar módulos y escenas sin herramientas de escritura manual. La V2 está pensada para seguir investigando y probando el protocolo, no como reemplazo de la V1 en uso normal.

## Estado actual

- Web MIDI con conexión y lectura de nombres, patch activo y número de patch.
- Selección de patch con tres métodos:
  - **Control Change CC#0** (recomendado, valor 0–99 = patch 00–99).
  - **Program Change** (el GP-5 no lo usa para seleccionar patches; queda para pruebas).
  - **SysEx 11 43** (experimental, requiere marcar la casilla de aviso de riesgo).
- ON/OFF de los 10 módulos por SysEx `11 49`.
- **Monitor MIDI TX/RX**.
- **Constructor SysEx** con Clase, Index, Payload, vista previa, CRC/framing, accesos rápidos y envío.
- **Envío de trama SysEx cruda** `F0 ... F7`.
- Editor con patch actual, footswitches A–D, escenas, cadena y export/import JSON.
- Apariencia, 9 idiomas y manual integrado con PDF.

La V2 **no implementa todavía** Save ni edición guiada de parámetros o modelos, Global, Tap tempo, asignación CTL, carga de IR/NAM ni edición completa de la cadena. El Constructor y la trama cruda pueden enviar comandos de escritura manuales, pero no sustituyen esas funciones.

## Seguridad

- No uses el Constructor ni la trama cruda sin un respaldo de presets hecho desde **Valeton Suite**.
- El Constructor admite cualquier comando; no tiene confirmación ni lectura automática de vuelta.
- La selección SysEx `11 43` es experimental y puede congelar el GP-5. Hay que marcar la casilla de riesgo para usarla.
- Mantén Valeton Suite y la app móvil cerradas mientras la V2 esté conectada.
- Si el GP-5 se congela: desconecta el USB, apaga el pedal y vuelve a encenderlo.

El aviso de la interfaz y el manual desarrollan estas advertencias.

## Prueba BLE-MIDI (Web Bluetooth)

Antes de integrar Bluetooth en la V2 hay una página de diagnóstico independiente:

`http://127.0.0.1:8767/html/ble_test.html`

Filtra por el servicio BLE-MIDI estándar (`03b80e5a-ede8-4b33-a751-6ce34ec4c700`), conecta a la característica `7772e5db-3868-4112-a1a9-f2669d106bf3`, activa notificaciones y envía una sincronización y una lectura del número de patch. Muestra el TX/RX en bruto. No envía escrituras.

Requisitos: Chrome/Edge de escritorio, Bluetooth activo, **adaptador Bluetooth con soporte BLE 4.0 o superior**, GP-5 en modo de emparejamiento (mantener pulsado **PARA**) y la app móvil cerrada. El enlace de audio AVRCP de Windows no es este canal. Un adaptador “Generic Bluetooth Radio” CSR que solo soporta Bluetooth clásico puede reproducir audio, pero no permite Web Bluetooth.

## Cómo abrirla

Se recomienda **Chrome o Edge de escritorio**. Desde PowerShell, en la carpeta de la V2:

```powershell
.\serve.ps1
```

Abre `http://127.0.0.1:8767/`. La V1 continúa en `http://127.0.0.1:8766/` y no fue modificada por esta rama experimental.

## Diferencias con la V1

| Aspecto | V1 | V2 |
| --- | --- | --- |
| Base de laboratorio y editor | Sí | Sí |
| Selección CC#0 | Sí | Sí (por defecto) |
| Selección Program Change | No | Sí, para pruebas |
| Selección SysEx 11 43 | Oculta | Habilitada con aviso de riesgo |
| Constructor SysEx | Eliminado | Incluido |
| Trama cruda `F0 ... F7` | Eliminada | Incluida |
| Monitor TX/RX | Sí | Sí |
| Escritura guiada / Save | No | No |

## Ayuda y manual

La cabecera tiene el botón **Ayuda** con:

- **Descargar PDF**: `pdf/GP5-STUDIO_V2_Manual_HNO_SISTEMS.pdf`.
- **Ver manual**: manual en modal responsive con scroll.

El manual se titula **GP5-STUDIO V2**, lleva la marca **HNO SISTEMS** y el copyright `© 2026 HNO SISTEMS`. Describe la rama experimental, los métodos de selección, el Constructor SysEx, la trama cruda, el monitor y las precauciones. El contenido está en español; el menú de Ayuda usa los nueve idiomas de la interfaz.

- `json/manual_v2.json`: fuente única.
- `cjs/manual_render.cjs`: render HTML incrustado en `index.html`.
- `js/help.js`: menú, modal, foco, Escape y clic fuera.
- `py/build_manual_pdf.py`: genera el DOCX base para exportar el PDF.
- `cjs/test_manual.cjs` y `cjs/test_help_ui.cjs`: validaciones del manual y de la Ayuda.

Mantén la carpeta `pdf/` junto a `index.html`.

## Organización y pruebas

Archivos agrupados por extensión en `js/`, `css/`, `html/`, `json/`, `md/`, `cjs/`, `py/` y `pdf/`. En la raíz quedan `index.html`, `serve.ps1` y `README.md`.

```powershell
node cjs/build_v2.cjs
node cjs/test_v2.cjs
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

- `js/store.js`: escenas, footswitches y export/import. Usa `gp5_studio_v2_editor_data`; el formato de exportación conserva el identificador de la V1 para poder importar copias de escenas de la V1.
- `js/protocol.js`: codec SysEx y frames de selección CC#0, Program Change y SysEx 11 43.
- `js/app.js`: laboratorio, constructor, monitor y editor.
- `js/i18n.js`, `js/lang/*.js`: 9 idiomas. Los diccionarios de la V2 ya no cargan los textos antiguos de la portada de fase 0.
- `json/fx_map.json`: nombres de modelos para la cadena.

## Créditos

- [rvalladares — GP5/GP50 SysEx y editores](https://rvalladares.com/gp5/sysex.php)
- [drewmerc302/valeton-gp50](https://github.com/drewmerc302/valeton-gp50) (MIT)
- [OpenGP5 — protocolos](https://opengp5.github.io/docs/platform/protocols/)
- [helvecioneto/gp5-wc](https://github.com/helvecioneto/gp5-wc) (MIT)
- Mapa de efectos `json/fx_map.json`: generado desde los datos locales del GP-5 instalados con Valeton Suite; solo se usa para mostrar nombres.

Proyecto experimental no oficial, sin relación con Valeton/Hotone. Úsalo bajo tu responsabilidad.
