# Ideas y decisiones abiertas — GP SERIE STUDIO 1.8.0

Autor: Hno. Sistem  
Semilla de trabajo: prototipo visual de una suite para Valeton GP-5 y GP-180.

## Dirección general

La aplicación no debe parecer un panel administrativo ni una colección de tarjetas. Debe sentirse como un equipo de guitarra:

- chasis físico con tornillos, metal cepillado y luces;
- pantalla LCD azul con información de patch y bloque;
- una pedalboard con los módulos reales representados como pedales/amplis;
- perillas grandes para el bloque activo;
- footswitches de escena con luces;
- pocos textos, muchos iconos y controles visuales.

El objetivo es que una persona que use el pedal reconozca el lenguaje del equipo y pueda orientarse sin leer un manual.

## Qué conservar de esta versión

- La jerarquía: pantalla → pedalboard → deck de controles.
- La apariencia de hardware; los tornillos, el metal y la luz azul/ámbar del acento por dispositivo.
- Las imágenes propias de efectos como iconos visuales de cada bloque.
- El cambio de perfil GP-5 / GP-180 desde la barra superior.
- La biblioteca lateral con búsqueda, no una página separada.
- Las perillas de arrastre y el LED de bypass por pedal.
- La idea de que el bloque activo tenga su propia imagen y su selector de modelo.
- Los paneles IDEAS y Acerca de con versión y autor.
- La detección WebMIDI con botón Conectar, estados y diálogo de puertos.
- La separación entre perfil de dispositivo y conexión realmente detectada.
- La lectura real de la cadena, modelos y parámetros del patch activo.
- La selección directa de preset desde la biblioteca, con lectura posterior.
- La sincronización automática de cambios de preset, bypass y parámetros hechos físicamente.
- El bypass de bloques en vivo, de ida y vuelta con el pedal.
- El doble clic en cualquier bloque, incluido AMP, para elegir modelo en una ventana modal.
- El selector de modelo para todos los bloques y la edición en vivo de parámetros con perillas o faders.
- El selector Perillas/Faders en la cabecera de Parámetros, con preferencia local.
- Mover bloques en GP-180 con `0x3034`; GP-5 queda con aviso y botones deshabilitados.
- El indicador de DSP estimado en GP-180 con icono de memoria, colores y modelos atenuados.
- El Monitor MIDI modal sobre la pantalla azul, con auto-scroll, limpieza y tráfico TX/RX.
- El botón de engranaje con Fondo, Tema, Idioma y Ayuda.
- Los cuatro modelos de unidad (Default, Rack, Pedalera de piso y Sistema modular) y los siete colores compartidos (Plateado, Blanco, Azul, Verde, Dorado, Rosado y Naranja).
- La galería de 28 imágenes de modelos × colores, con cambio en vivo y persistencia.
- El fondo oficial, color, URL o imagen local.
- La interfaz en nueve idiomas y el manual propio con visor y PDF.
- El mapa Graphify del proyecto.
- Las escenas locales de solo ON/OFF, ocho por preset, con exportación e importación.
- Los estados claros: sin conexión, leyendo, cambiando, lectura real y error.
- El modo sin guardado visible: la edición es en vivo.

## Qué revisar contigo

1. **Escenas locales o escenas del dispositivo.**  
   El port actual usa ocho escenas locales por preset, guardadas en el navegador. El GP-180 tiene CTRL por footswitch y el GP-5 puede controlar módulos desde su footswitch. ¿Queremos acercar estas escenas al hardware o mantenerlas como memoria local?

2. **Asociación de parámetros y bloques.**  
   La cadena se lee del pedal; los nombres/rangos y los `algId` vienen del catálogo. La correspondencia de parámetros por modelo debe validarse con más casos reales, especialmente en modelos con ranuras no consecutivas.

3. **Estética de la pantalla.**  
   El LCD es un guiño al hardware, pero tiene un idioma visual propio. ¿Lo acercamos más al display real del GP-180/GP-5 o lo dejamos como una pantalla de la app?

4. **Arte de los efectos.**  
   Se aplicó la dirección Clean Rig: 19 imágenes de efectos y 2 de dispositivo, creadas para GP SERIE STUDIO. Ya no se usan renders de Valeton Suite.

5. **Selector de modelo.**  
   Se combinan el desplegable del bloque activo y la modal por doble clic; AMP usa ambos. Revisar si conviene mantener los dos accesos o dejar solo la modal en la versión pública.

6. **Control MASTER / PARA / EXP.**  
   El GP-180 tiene controles físicos que no están representados. ¿Queremos añadir un MASTER funcional, un control de tempo o expresión?

7. **Biblioteca.**  
   Faltan filtros por tipo de efecto, favoritos, bancos y comparación de presets. Para 200 presets probablemente convenga agrupar por bancos o búsqueda con filtros.

8. **Densidad visual.**  
   ¿La interfaz está suficientemente “hardware” o demasiado? ¿La pedalboard debe pesar más visualmente que el deck?

9. **DSP estimado.**  
   Mientras no aparezca el comando real, estamos usando coste por tipo de bloque y parámetros, con umbrales de 60 % y 85 %. ¿Mantenemos esos umbrales o los acercamos al comportamiento del GP-180?

10. **Traducciones y manual.**  
   Los nueve idiomas usan base V2 más completado automático. ¿Revisamos los textos con hablantes nativos y traducimos también el manual, o mantenemos el manual solo en español como en V2?

11. **Temas visuales.**  
   Hay cuatro modelos de unidad y siete paletas. ¿Mantenemos esta matriz o añadimos más formas o colores en una siguiente ronda? ¿Debe la Pedalera de piso incorporar un pedal de expresión funcional o conservar solo las ocho escenas reales?

## Qué añadir en fases siguientes

- Escenas, footswitches y asignaciones CTL reales del pedal.
- Guardar modelo, parámetro y bypass en el preset del pedal, con backup previo y confirmación.
- Validar `0x47`/`0x48` del GP-5 y `0x3032`/`0x3033`/`0x3034` del GP-180 en hardware real.
- Encontrar un comando que entregue el porcentaje DSP real del GP-180 y reemplazar la estimación.
- Evaluar mover bloques en GP-5 mediante un protocolo verificado.
- Imágenes específicas por modelo, en lugar de una imagen genérica por tipo.
- Selector de canal MIDI GP-5 en la interfaz (la selección actual usa CC#0 en canal 1).
- Nombres de escenas locales (la exportación/importación ya está disponible).
- Traducción del manual a los nueve idiomas.
- Revisión editorial de los diccionarios automáticos.
- Firmware del GP-5, si se valida un comando de solo lectura.
- Mapeo fino de parámetros por algoritmo (los valores ya se leen; los nombres/rangos vienen del catálogo).
- Backup y restauración.
- Importar/exportar `.prst` (507 B / 1.128 B de momento son longitudes conocidas, pero el formato debe validarse).
- Biblioteca real y favoritos.
- Renombrar, copiar, mover e intercambiar presets.
- IRs y capturas NAM.
- Tuner y metrónomo si el dispositivo lo permite.
- Generador de presets a partir de recetas.
- Setlists.
- Modo lectura / escritura con candado por modelo.
- Exportación de `graph.html`/documentación del propio GP SERIE STUDIO (Graphify ya está instalado).

## Qué quitar o evitar

- La metáfora de fotos de producto como fondo de toda la app; el equipo debe ser la interfaz, no una imagen.
- Los controles falsos que no hacen nada. En esta versión están activos el bypass, los modelos, los parámetros, el orden GP-180, las escenas y el Monitor MIDI; el guardado en memoria sigue fuera de alcance.
- La duplicación de controles (por ejemplo, dos sitios para hacer lo mismo) sin una razón clara.
- El exceso de texto explicativo dentro del rig.
- Mostrar soporte para GP-50, GP-150, GP-200 o variantes que no se han probado.

## Restricciones técnicas

- WebMIDI en Chrome/Edge para el puente de dispositivos.
- La detección inicial usa el nombre de los puertos; el GP-180 se confirma con su handshake al leer. El modelo GP-5 no tiene un handshake de firmware validado en esta fase.
- GP-5 solo permite leer el cuerpo del patch activo; por eso seleccionar otro preset implica enviarle CC#0. El bypass en vivo usa `0x49`; modelo y parámetro usan `0x47` y `0x48`.
- La edición, el bypass, el orden y las escenas locales no guardan presets en la memoria. Las escenas viven en `localStorage`; el monitor y el DSP estimado viven solo en memoria de la sesión.
- La selección, el sondeo, el bypass, el cambio de modelo, las perillas, el orden GP-180, el DSP estimado y el monitor están probados con dispositivos simulados; falta validarlos en hardware real. Los comandos GP-180 `0x3031`/`0x3032`/`0x3033`/`0x3034` están validados en el proyecto comunitario GP-150, no todavía en un GP-180 propio.
- Los comandos GP-5 `0x47`/`0x48` son plantillas comunitarias pendientes de validar en USB real. GP-5 no tiene un comando en vivo documentado para reordenar bloques.
- El porcentaje DSP del GP-180 es una estimación local (umbrales de 60/85 y tope de 100), no una lectura del equipo. La app no replica el apagado automático de módulos del GP-180.
- El tema se guarda en `gp_studio_model` y `gp_studio_theme`; el fondo en `gp_studio_appearance`; el idioma en `gp_studio_lang`; la vista de parámetros en `gp_studio_param_view`. El manual se mantiene en español; el manual en PDF y el mapa Graphify son archivos locales del proyecto.
- Protocolos distintos: no se pueden reutilizar tramas GP-5 en GP-180.
- El riesgo residual de los datos derivados de Valeton Suite (catálogo y algId) se acepta y documenta en `NOTICE`; no hay autorización expresa de Valeton.
- Cualquier escritura en el pedal exige backup previo y prueba en slot sacrificial.
- La UI debe seguir funcionando sin backend, o con un backend local mínimo.

## Preguntas para la próxima ronda

1. ¿Se mantiene el arte propio Clean Rig como base visual o se explora una variante en una fase posterior?
2. ¿Ocho escenas locales por preset son suficientes o hay que acercarlas a los footswitches/CTL de cada pedal?
3. ¿El siguiente paso es guardar el bypass en el preset del pedal o priorizar escenas del dispositivo?
4. ¿GP-5 y GP-180 comparten la biblioteca o son dos bibliotecas separadas?

Estas respuestas definen qué se queda en la versión 1.8.0.
