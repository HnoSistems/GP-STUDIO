# GP-5 Web Prototype (no oficial)

Prototipo funcional y autocontenido para el **Valeton GP-5**, hecho con **Web MIDI** (Chrome/Edge de escritorio). Sirve como base para un editor/consola propio entendiendo el protocolo SysEx comunitario.

> **Importante:** este prototipo **no hace respaldo de presets**. El respaldo se hace desde **Valeton Suite**. Este prototipo solo lee nombres y el preset activo, y envía los comandos manuales que pulses. No escribe ni guarda presets. No tiene afiliación con Valeton/Hotone.

## El problema del congelamiento

El GP-5 tiene un fallo conocido: puede **congelarse al cambiar presets** mediante la app/MIDI. El comando SysEx `11 43` (el que usa la app) es el que se ha asociado a ese fallo. Si el pedal se congela, **desconéctalo del USB y vuelve a conectarlo**.

Por ese motivo el prototipo:

- **No escanea presets automáticamente**.
- Solo selecciona un preset cuando pulsas una fila concreta.
- Exige una casilla de confirmación para el método SysEx `11 43`.
- Ofrece **Program Change** como método alternativo (menos agresivo). Para que funcione, el canal MIDI del GP-5 debe coincidir (Global → MIDI; normalmente 1 u Omni).

## Cómo abrirlo

1. Cierra **Valeton Suite** y la app del móvil (si están usando el puerto).
2. Conecta el GP-5 por USB-C con un cable que soporte datos y enciéndelo.
3. Usa **Chrome o Edge de escritorio**. Web MIDI requiere un contexto seguro (HTTPS o localhost); por eso se recomienda servir la carpeta en local:
   - Ejecuta `serve.ps1` (PowerShell) y se abrirá `http://127.0.0.1:8765/`.
   - O desde PowerShell:
     ```powershell
     & "C:\Users\SamHouse\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe" -m http.server 8765 --bind 127.0.0.1 --directory "C:\Users\SamHouse\Downloads\OTROS SOFTWARE\gp5_web_prototype"
     ```
     Luego abre `http://127.0.0.1:8765/`.
4. Pulsa **Conectar GP-5** y concede el permiso **MIDI/SysEx** cuando el navegador lo pida.

Abrir `index.html` directamente con doble clic puede funcionar según el navegador, pero si Web MIDI no está disponible usa el servidor local.

## Si aparece «Permission to use Web MIDI API was not granted»

Es el permiso del **navegador**, no un error del GP-5 ni del protocolo.

1. Usa **Chrome o Edge de escritorio**. Opera u otros navegadores pueden no conceder Web MIDI con SysEx.
2. Pulsa **Conectar GP-5** y acepta el aviso de MIDI/SysEx. Según la versión del navegador puede ser un aviso o dos permisos (MIDI devices y MIDI SysEx).
3. Si ya lo bloqueaste antes: pulsa el **candado / icono de ajustes del sitio** junto a la URL → **Permisos del sitio** → permite **MIDI devices** y **MIDI Sysex** → recarga la página.
   En Chrome también puedes ir a **Configuración → Privacidad y seguridad → Configuración de sitios → Permisos adicionales** y buscar MIDI.
4. Vuelve a pulsar **Conectar GP-5**.

El servidor debe seguir en `http://127.0.0.1:8765/`; no hace falta conectar el pedal para comprobar que la página carga.

## Qué hace

- **Leer nombres de presets** (selector `0x40`): 100 nombres del banco del GP-5. No cambia de preset.
- **Leer el cuerpo del preset activo** (selector `0x41`): 466 bytes; muestra volumen, BPM, máscara de bloques, footswitches, cadena de 10 modelos y el hex crudo. No incluye el nombre del preset.
- **Seleccionar preset**:
  - `Program Change` en el canal elegido (1–16).
  - `SysEx 11 43 <slot> 00 00 00` (el mismo que usa la app; con confirmación).
- **Encender/apagar módulos** en vivo: NR, PRE, DST, AMP, CAB, EQ, MOD, DLY, RVB y N→S (NAM/SnapTone), usando los comandos publicados por la comunidad.
- **Constructor SysEx**: clase, índice y payload; calcula CRC-8/0x07 y codifica cada byte en dos nibbles (`F0 ... F7`).
- **Enviar trama SysEx cruda** (F0 … F7) y **monitor** TX/RX con decodificación de cabecera y CRC.
- **Mapa de efectos** (`fx_map.json`) para mostrar nombres legibles; generado a partir de los datos del GP-5 de la instalación local de Valeton Suite. Si un `fxid` no está en el mapa, se muestra en hexadecimal.

## Qué NO hace

- No respalda ni restaura presets.
- No guarda cambios ni escribe presets/bancos.
- No sube IRs, perfiles NAM ni SnapTones.
- No actualiza firmware.
- No implementa un editor completo de parámetros ni todas las funciones de la app.

## Protocolo usado

Cada frame es un mensaje SysEx:

```text
F0  <cada byte del cuerpo como 2 nibbles (alto, bajo)>  F7
cuerpo = CRC-8, clase, índice, largo, payload
CRC-8: polinomio 0x07, init 0, sin reflexión, sobre:
        00, clase, índice, largo, payload
```

Comandos usados:

- Leer nombres: `clase=01 index=00 payload=12 40`
- Leer preset activo: `clase=01 index=00 payload=12 41`
- Seleccionar preset: `clase=01 index=00 payload=11 43 slot 00 00 00`
- Módulo ON/OFF: `clase=01 index=00 payload=11 49 módulo 00 00 00 estado 00 00 00` (estado 1/0)

El prototipo fue probado offline contra:

- los 20 frames de módulos publicados por rvalladares,
- los frames de selección de preset publicados,
- la captura real de los 100 nombres del GP-5,
- el cuerpo real de 466 bytes del preset activo (que decodifica a la cadena `AI Gate → Comparoma 4 → Green Drive → …`).

## Archivos

- `index.html` — prototipo final autocontenido (CSS, JS y mapa de efectos incrustados).
- `serve.ps1` — servidor local + apertura del navegador.
- `protocol.js`, `app.js`, `styles.css`, `template.html`, `fx_map.json` — fuentes y datos.
- `build.cjs` — regenera `index.html` a partir de las fuentes.
- `test_protocol.cjs` — pruebas del codec y de las capturas reales.
- `test_static.cjs` — valida IDs del DOM, mapa y sintaxis de los scripts incrustados.

Para reconstruir y probar:

```powershell
node build.cjs
node test_protocol.cjs
node test_static.cjs
```

Las pruebas usan las capturas que están en `..\gp5_tools\captures\`; `index.html` no las necesita para funcionar.

## Créditos

Protocolo y datos comunitarios:

- [rvalladares — GP5/GP50 y lista de SysEx](https://rvalladares.com/gp5/sysex.php)
- [drewmerc302/valeton-gp50](https://github.com/drewmerc302/valeton-gp50) (MIT)
- [OpenGP5 — documentación de protocolos](https://opengp5.github.io/docs/platform/protocols/)
- [helvecioneto/gp5-wc](https://github.com/helvecioneto/gp5-wc) (MIT)
- Reportes de congelamiento: reseñas de usuarios de GP-5 (Thomann / TheGearPage).
