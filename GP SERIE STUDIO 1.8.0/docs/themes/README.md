# Temas visuales — GP SERIE STUDIO 1.8.0

Los siete temas de color y los cuatro modelos de unidad ya están integrados en **Ajustes → Tema**.

- **Parte 1:** elegir **Default**, **Rack**, **Pedalera de piso** o **Sistema modular**.
- **Parte 2:** al elegir el modelo se muestra su galería de siete imágenes; al tocar una se aplica el color y se guarda la preferencia.

Las imágenes de producción están en [`models/`](models/): `default/`, `rack/`, `floor/` y `modular/`, con `silver.png`, `white.png`, `blue.png`, `green.png`, `gold.png`, `pink.png` y `orange.png` en cada carpeta. Son 28 capturas de la app real con un GP-180 simulado, preset `VOX AC30` y DSP estimado de 75 %. La matriz completa está en [`models/contacto-28.png`](models/contacto-28.png).

Los siete colores compartidos son:

| Color | Identificador | Aspecto |
|---|---|---|
| Plateado | `silver` | Acero cepillado, fondo grafito y LCD azul frío. |
| Blanco | `white` | Carcasa perla, fondo claro y LCD blanco azulado. |
| Azul | `blue` | Chasis azul anodizado con textura diagonal y LCD eléctrico. |
| Verde | `green` | Verde militar/oliva con LCD fósforo y luces salvia. |
| Dorado | `gold` | Negro lacado con reflejos oro, LCD ámbar y acentos dorados. |
| Rosado | `pink` | Ciruela profundo con iluminación rosa neón y LCD magenta. |
| Naranja | `orange` | Chasis naranja pintado, LCD ámbar y paneles negros. |

La paleta y los materiales se aplican a los cuatro modelos. El CSS activo está en [`css/themes.css`](../../css/themes.css) y [`css/models.css`](../../css/models.css). La vista rápida de los siete colores está en `tema-01` a `tema-07` y [`temas-contacto.png`](temas-contacto.png). Las capturas usan el arte propio Clean Rig; la referencia histórica de estilos anteriores se conserva en [`themes-preview.css`](themes-preview.css).
