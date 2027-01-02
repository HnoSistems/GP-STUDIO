# GP SERIE STUDIO · Presentación

Presentación de los proyectos **GP SERIE STUDIO** (abreviatura **GPS-STUDIO**) y GP-5 Studio. El index está publicado con GitHub Pages:

https://hnosistems.github.io/GPS-STUDIO/

## Fases

El index agrupa los proyectos en tres fases:

1. **Fase Prototipo**
   - GP5 Web Prototype
   - GP5 Studio V1
   - GP5 Studio V2
   - GP5 Studio V3
2. **Fase Inicial**
   - GP SERIE STUDIO 1.8.0
3. **Versión Actualizada**
   - Reservada para la versión más reciente cuando se publique.

V3 requiere el servidor local de `INICIAR_V3.bat`; el botón abre su código fuente en GitHub.

## Crecimiento

- La **Fase 03 / Versión Actualizada** se completa cuando se publique la versión actual.
- Cuando aparezca una versión más nueva, la que estaba en Fase 03 pasa a **Fase Inicial** y la nueva ocupa la Fase 03.
- Si la Fase Inicial crece demasiado, se define una **cuarta fase**.

## Apertura

Doble clic en `index.html` para abrir la presentación local.

Para publicar los cambios:

```powershell
git add .
git commit -m "Actualizar presentación"
git push
```

Los botones usan rutas relativas, por lo que funcionan tanto en local como en GitHub Pages.

## Estructura

- `index.html`, `styles.css`, `presentation.js`: presentación.
- `favicon.svg`, `preview.png`: recursos.
- `gp5_web_prototype/`, `gp5_studio_v1/`, `gp5_studio_v2/`, `gp5_studio_v3/`, `GP SERIE STUDIO 1.8.0/`: proyectos publicados.
