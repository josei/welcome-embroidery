// @ts-check
import {ES_ADDITIONS} from './i18nAdditions.js';import {countText, formatCount} from './decimalText.js';
// Tiny UI translation layer: English is the source language, Spanish is looked up by exact string.
// Static markup and dynamically written text/attributes are translated by a DOM walker + observer; strings with numbers use {name} placeholders.
export const ES={...ES_ADDITIONS,
  'Stitch type|Fill':'Relleno','Stitch type|Running':'Recta','Stitch type|Satin':'Satén','Stitch type|Loops':'Bucles','Stitch type|Sequins':'Lentejuelas','Stitch type|Beads':'Abalorios','Stitch type|Bling':'Pedrería','Line ends|Flat':'Planos','Line ends|Round':'Redondos','Line ends|Square':'Cuadrados','Corners|Rounded':'Redondas','Corners|Sharp':'En punta','Corners|Bevelled':'Biseladas','Fill pattern|Rows':'Filas','Fill pattern|Rings':'Anillos','Fill pattern|Spiral':'Espiral','Fill pattern|Meander':'Meandro','Fill pattern|Guided':'Guiado','Fill pattern|Cross':'Cruz','Fill pattern|Ripple':'Ondas','Fill pattern|Loops':'Bucles','Fill pattern|Sequins':'Lentejuelas','Fill pattern|Bling':'Piedras','Run style|Single':'Simple','Run style|Triple':'Triple','Run style|Redwork':'Redwork','Run style|Stem stitch':'Punto tallo','Sew as|Fill':'Relleno','Sew as|Outline':'Contorno','Mitered: the columns meet in a point, cut on the diagonal.':'Inglete: las columnas se unen en punta, cortadas en diagonal.','Bean: each stitch is sewn three times, for a bold line.':'Bean: cada puntada se cose tres veces, para una línea gruesa.','Overlapping stitches that form a braid.':'Puntadas solapadas que forman una trenza.','The rows follow a line you draw.':'Las filas siguen una línea que dibujas.',"The letters' edges, in running stitch.":'El borde de las letras, en puntada recta.','Tatami: parallel rows of short stitches, each row offset from the last, so the fill lies flat and even.':'Tatami: filas paralelas de puntadas cortas, cada fila desplazada respecto a la anterior, para que el relleno quede plano y uniforme.','Redwork: one run sewn out along a line and back over the same stitches, for a fine outline.':'Redwork: una recta cosida de ida y vuelta sobre las mismas puntadas, para un contorno fino.',
'Hand':'Mano','Canvas':'Lienzo','Playback':'Reproducción',
'Import':'Importar','Not connected':'No conectado','Settings: agent connected':'Ajustes: agente conectado','Settings: waiting for agent':'Ajustes: esperando al agente','Messages':'Mensajes','Dismiss':'Descartar','No messages yet.':'Todavía no hay mensajes.',
'Welcome Embroidery':'Welcome Embroidery','Untitled.welcome':'Sin título.welcome','New design':'Nuevo diseño','Open project or SVG':'Abrir proyecto o SVG',
  'Import JEF, VP3, DST, SEW, PEC, PES, EXP, HUS, XXX, DSB, DSZ, TAP, TBF, PCS, SHV, STX, BRO, EMD, KSM or 10O':
  'Importar JEF, VP3, DST, SEW, PEC, PES, EXP, HUS, XXX, DSB, DSZ, TAP, TBF, PCS, SHV, STX, BRO, EMD, KSM o 10O',
  'Choose a .jef, .vp3, .dst, .sew, .pec, .pes, .exp, .hus, .xxx, .dsb, .dsz, .tap, .tbf, .pcs, .shv, .stx, .bro, .emd, .ksm or .10o file.':
  'Elige un archivo .jef, .vp3, .dst, .sew, .pec, .pes, .exp, .hus, .xxx, .dsb, .dsz, .tap, .tbf, .pcs, .shv, .stx, .bro, .emd, .ksm o .10o.','Drop an SVG, or use Trace for a picture':'Suelta un SVG, o usa Trazar para una imagen.','Drop an SVG, .welcome, .dxf or JSON file to open it.':'Suelta un archivo SVG, .welcome, .dxf o JSON para abrirlo.','Drop one file at a time.':'Suelta un archivo a la vez.','Drop an SVG file to import it':'Suelta un archivo SVG para importarlo',
'Settings':'Ajustes',
'Save As':'Guardar como','File name':'Nombre del archivo',
'Arrange':'Organizar','Align':'Alinear','Flip':'Voltear','Order':'Orden','Boolean':'Booleano','Tap objects to add them to the selection':'Toca objetos para añadirlos a la selección','Several':'Varios','Menu':'Menú','Bring to front':'Traer al frente','Send to back':'Enviar al fondo','Subtract':'Restar','Union':'Unión','Intersect':'Interseccionar',
'Autosaved in this browser':'Autoguardado en este navegador','Autosaved':'Autoguardado','Saved':'Guardado','Saved {time}':'Guardado {time}','Saved {time} to {file}':'Guardado {time} en {file}','Unsaved':'Sin guardar','Unsaved changes':'Cambios sin guardar',
'This design is too large to autosave, so this browser does not keep a copy. Save the project file to keep your work.':'Este diseño es demasiado grande para el autoguardado, así que este navegador no guarda una copia. Guarda el archivo del proyecto para conservar tu trabajo.',
'Stitch length':'Largo de puntada','Row spacing':'Separación de filas','Border width':'Ancho del borde','The document':'El documento',
'Max {n}':'Máx. {n}','Min {n}':'Mín. {n}',
'Writes to the file you chose':'Escribe en el archivo que elegiste','Downloads the project file':'Descarga el archivo del proyecto',
'Choose a new file':'Elegir un archivo nuevo','Download under a name you type':'Descargar con el nombre que escribas',
'This browser downloads the project file. The name below is the file name.':'Este navegador descarga el archivo del proyecto. El nombre de abajo es el nombre del archivo.',
'The project could not be saved.':'No se pudo guardar el proyecto.','Show pull for the fabric':'Mostrar la tracción de la tela','Pull':'Tracción','Less pull':'Menos','More pull':'Más',
  ['Peak estimate {n}% of the scale on {fabric}. Lines show the direction the fabric pulls. A guide for where to look: it uses stitch density, stitch ' +
  'direction and fabric stretch, not a simulation of the machine.']:
  'Estimación máxima del {n}% de la escala en {fabric}. Las líneas muestran la dirección en la que tira la tela. Una guía para saber dónde mirar: usa la ' +
  'densidad de puntadas, su dirección y el estiramiento de la tela, no una simulación de la máquina.',
  'AI agent':'Agente de IA','Connect an AI agent':'Conectar un agente de IA',
'View':'Vista','Design':'Diseño','Stitches':'Puntadas','Preview':'Vista previa','Undo':'Deshacer','Redo':'Rehacer','Duplicate selected object':
  'Duplicar el objeto seleccionado','Duplicate':'Duplicar','Delete selected object':'Eliminar el objeto seleccionado','Delete':'Eliminar','Export':'Exportar',
'Objects':'Objetos','Tools':'Herramientas','Insert':'Insertar','Select (V)':'Seleccionar (V)',
'Select ({shortcut})':'Seleccionar ({shortcut})','Draw path ({shortcut})':'Dibujar trazado ({shortcut})','Measure ({shortcut})':'Medir ({shortcut})','Line ({shortcut}, drag)':'Línea ({shortcut}, arrastrar)','Polygon ({shortcut}, drag from center)':'Polígono ({shortcut}, arrastrar desde el centro)','Star ({shortcut}, drag from center)':'Estrella ({shortcut}, arrastrar desde el centro)','Pen with curves ({shortcut}, drag for handles)':'Pluma con curvas ({shortcut}, arrastrar para tiradores)','Add rectangle ({shortcut})':'Añadir rectángulo ({shortcut})','Add ellipse ({shortcut})':'Añadir elipse ({shortcut})','Add lettering ({shortcut})':'Añadir texto ({shortcut})','Export ({shortcut})':'Exportar ({shortcut})',
'Add rectangle':'Añadir rectángulo','Skip to drawing tools':'Ir a las herramientas de dibujo','Add ellipse':'Añadir elipse','Draw path':
  'Dibujar trazado','Draw path (N)':'Dibujar trazado (N)','Add lettering':'Añadir texto',
'Line (L, drag)':'Línea (L, arrastrar)','Polygon (G, drag from center)':'Polígono (G, arrastrar desde el centro)','Star (S, drag from center)':
  'Estrella (S, arrastrar desde el centro)','Pen with curves (P, drag for handles)':'Pluma con curvas (P, arrastrar para tiradores)',
'Sides / star points':'Lados / puntas de estrella','Hoop':'Bastidor','Hoop width (mm)':'Ancho del bastidor (mm)','Hoop height (mm)':'Alto del bastidor (mm)',
  'mm':'mm',
'3D thread preview. Drag to turn, scroll to zoom, right-drag to pan, tap the cloth to press it, double-click to reset.':
  'Vista previa 3D del hilo. Arrastra para girar, rueda para zoom, arrastra con el botón derecho para mover la vista, toca la tela para presionarla, doble clic para restablecer.',
'3D thread preview. Drag to turn, pinch to zoom, drag with two fingers to pan, tap the cloth to press it, double-tap to reset.':
  'Vista previa 3D del hilo. Arrastra para girar, pellizca para zoom, arrastra con dos dedos para mover la vista, toca la tela para presionarla, doble toque para restablecer.','Front ¾':'Frontal ¾','Close-up':'Primer plano','Turntable':
  'Giro','Three-quarter view of the whole design':'Vista ¾ de todo el diseño','Close-up of the middle of the design, zoomed in':'Primer plano del centro del diseño, con zoom','The design turning slowly; pause to stop it':'El diseño gira despacio; pausa para detenerlo','Pause':'Pausa','Pause the turntable':'Pausar el giro','Loupe 8×':'Lupa 8×','3D view':'Vista 3D',
'Design canvas':'Lienzo de diseño','empty':'vacío','1 object':'1 objeto','{n} objects':'{n} objetos',
'Stitch {n} of {m}':'Puntada {n} de {m}','{n} of {m} stitches':'{n} de {m} puntadas','1 color change':'1 cambio de color','{n} color changes':
  '{n} cambios de color','1 trim':'1 corte','{n} trims':'{n} cortes','Changes':'Cambios','Trims':'Cortes','{m} m thread':'{m} m de hilo',
'Agent connected':'Agente conectado','Waiting for agent':'Esperando al agente','Agent':'Agente','Waiting':'Esperando','Connected':'Conectado','Export format':
  'Formato de exportación',
'1 stitch':'1 puntada','{n} stitches':'{n} puntadas','not compiled':'sin compilar',
'No objects yet. Draw a shape or import an image to start.':'Aún no hay objetos. Dibuja una forma o importa una imagen para empezar.','Add an object to export':'Añade un objeto para exportar',
'Start here: pick a tool on the left, or open an SVG or embroidery file.':'Empieza aquí: elige una herramienta a la izquierda, o abre un SVG o un archivo de bordado.',
'Use document value':'Usar el valor del documento',
'Sets density, pull compensation and the stabilizer tip for the design. Objects with their own values keep them.':
  'Ajusta la densidad, la compensación de tirón y la estabilización de la tela del diseño. Los objetos con valores propios los mantienen.',
'Fix tip':'Corregir','Ignore':'Ignorar',
'Stabilizer for {label}: {tip}':'Estabilizador para {label}: {tip}',
'tear-away backing with a water-soluble topping on the loops, so the stitches do not sink into the pile.':
  'respaldo desgarrable con una capa hidrosoluble sobre los bucles, para que las puntadas no se hundan en el rizo.',
'cut-away mesh, so the backing stays under the stitches while the knit stretches.':
  'malla cut-away, para que el respaldo quede bajo las puntadas mientras el punto se estira.',
'cut-away or heavy tear-away backing for a dense, stable woven.':
  'respaldo cut-away o desgarrable grueso para un tejido denso y estable.',
'Color change to {n} at {time}':'Cambio de color a {n} en {time}',
'{n} color changes from {time}':'{n} cambios de color desde los {time}','Thread {n}':'Hilo {n}',
'Grid spacing: {n} mm. Click to change.':'Separación de la cuadrícula: {n} mm. Haz clic para cambiarla.','Grid spacing: {n} mm':'Cuadrícula: {n} mm',
'Drag to orbit':'Arrastra para orbitar','Scroll to zoom':'Rueda para hacer zoom','Pinch to zoom':'Pellizca para hacer zoom',
'Double-click to reset':'Doble clic para restablecer','Reset':'Restablecer','Double-tap to reset':'Doble toque para restablecer',
'Zoom':'Ampliación','Color 1':'Color 1','Color gradient':'Degradado de color','Blend thread':'Hilo del degradado','Direction':'Dirección','From':'Desde','To':'Hasta','Color 2':'Color 2','Color 3':'Color 3','Color 4':'Color 4','Choose at least two colors for a palette.':
  'Elige al menos dos colores para la paleta.','Hand tool: drag to pan':'Herramienta mano: arrastra para mover la vista','Zoom out (−)':'Alejar (−)',
  'Zoom in (+)':'Acercar (+)','Reset to 100% ({shortcut})':'Restablecer al 100% ({shortcut})','Fit the hoop in view':'Ajustar el bastidor a la vista',
  'Fit everything ({shortcut})':'Ajustar todo ({shortcut})','All':'Todo',
'Canvas tools':'Herramientas del lienzo','Snap to grid':'Encajar a la cuadrícula','Grid size':'Tamaño de cuadrícula',
'Grid 0.1 mm':'Cuadrícula 0.1 mm','Grid 0.25 mm':'Cuadrícula 0.25 mm','Grid 0.5 mm':'Cuadrícula 0.5 mm',
'Grid 1 mm':'Cuadrícula 1 mm','Grid 2 mm':'Cuadrícula 2 mm','Grid 5 mm':'Cuadrícula 5 mm',
'Grid spacing: the distance Snap to grid snaps to':'Separación de la cuadrícula: distancia a la que encajan los objetos',
'Align left':'Alinear a la izquierda','Align horizontal centers':'Centrar horizontalmente','Align right':'Alinear a la derecha','Align top':'Alinear arriba',
  'Align vertical centers':'Centrar verticalmente','Align bottom':'Alinear abajo','Align center':'Centrar',
'Distribute horizontally':'Distribuir horizontalmente','Distribute vertically':'Distribuir verticalmente','Group ({shortcut})':'Agrupar ({shortcut})',
  'Ungroup ({shortcut})':'Desagrupar ({shortcut})',
'Subtract the others from the lowest shape':'Restar las demás de la forma inferior','Union of selected shapes':'Unión de las formas seleccionadas',
  'Intersection of selected shapes':'Intersección de las formas seleccionadas',
'Put the selected text on the selected path':'Poner el texto seleccionado sobre el trazado seleccionado','Detach text from its path':
  'Separar el texto de su trazado','Flip horizontally':'Voltear horizontalmente','Flip vertically':'Voltear verticalmente',
'Edit nodes (Enter) — converts rectangles and ellipses to paths':'Editar nodos (Intro) — convierte rectángulos y elipses en trazados','Edit nodes (Enter)':'Editar nodos (Intro)',
  'Paired loops across the width (uses Satin width)':'Bucles en pareja a lo ancho (usa el ancho de satén)','Spacing (mm)':'Separación (mm)',
  '{perHoop} copies fit one {hoop} hoop ({cols} × {rows}). {copies} copies need {hoops} hoop(s).':
  '{perHoop} copias caben en un bastidor de {hoop} ({cols} × {rows}). {copies} copias necesitan {hoops} bastidores.','{perHoop} copies fit one {hoop} hoop ({cols} × {rows}). {copies} copies need 1 hoop.':'{perHoop} copias caben en un bastidor de {hoop} ({cols} × {rows}). {copies} copias necesitan 1 bastidor.','{n} {fmt} files exported, one per hoop.':
  '{n} archivos {fmt} exportados, uno por bastidor.','Export batch':'Exportar lote','Batch format':'Formato del lote','The design does not fit in one hoop.':
  'El diseño no cabe en un solo bastidor.','Close edges at the mask (back-stitch at cut ends)':'Cerrar bordes en la máscara (pespunte en los cortes)','Loop shape':
  'Forma del bucle','Stone shape':'Forma de la piedra','Oval':'Óvalo','Twin sequins (two side by side across the path)':
  'Lentejuelas gemelas (dos juntas a lo ancho del trazado)','Turn stones with the path':'Girar las piedras con el trazado','Heart':'Corazón',
  'DXF · paths (CAD)':'DXF · trazados (CAD)','Vertical (one letter under another)':'Vertical (una letra debajo de otra)','Organize fonts':'Organizar fuentes','Load TrueType':'Cargar TrueType','Organize':'Organizar','All fonts':'Todas',
  'Pivot':'Pivote','Style':'Estilo',
  'Remove unused fonts':'Quitar fuentes sin usar','Close':'Cerrar','Satin end inset: start (mm)':'Retracción del inicio del satén (mm)',
  'Satin end inset: end (mm)':'Retracción del final del satén (mm)','Bling fill':'Relleno de piedras','Raised spacing (mm)':
  'Separación del relleno elevado (mm)','Accordion start (mm)':'Inicio del acordeón (mm)','Accordion end (mm)':'Final del acordeón (mm)',
  'Raised fill (extra tatami underlay)':'Relleno elevado (base de relleno extra)','Custom':'Manual','4×4 in':'4×4 in','5×7 in':
  '5×7 in','6×10 in':'6×10 in','Sequin fill':'Relleno de lentejuelas','Loop fill':'Relleno de bucles','Satin end inset (mm)':'Retracción de los extremos del satén (mm)','Redwork outline':
  'Contorno en ida y vuelta','Fabric':'Tela','Stretchy knit':'Punto elástico','Terry towel or fleece':'Toalla de rizo o polar','Fabric stabilizer':
  'Estabilizador de tela','Woven (default)':'Tejido (por defecto)','Woven':'Tejido','Towel':'Toalla','Knit':'Punto','Towel or fleece':'Toalla o polar','Appliqué templates · 1:1 SVG':
  'Plantillas de aplicación · SVG a 1:1',
  'Laydown (wide rows)':'Base de relleno (filas anchas)','Wide rows':'Filas anchas','Satin pull on the right (mm)':'Empuje del satén a la derecha (mm)','Satin pull on the left (mm)':
  'Empuje del satén a la izquierda (mm)','Fixing rings':'Anillos de fijación','Bead shape':'Forma de la cuenta','Twin beads (two side by side across the path)':
  'Cuentas gemelas (dos juntas a lo ancho del trazado)','Dash':'Raya','Dot':'Punto','Two rings':'Dos anillos','One ring':'Un anillo','Hexagon':'Hexágono',
  'Round':'Redonda','Square':'Cuadrada','Circle':'Círculo','Leaf (along the path)':'Hoja (siguiendo el trazado)','Loop size warp':
  'Variación del tamaño de los bucles','Along the path':'A lo largo del trazado',
  'Shrinks the motif loops from one edge of the shape to the other, or from the start of a motif path to its end (approximate depth cue)':
  'Reduce los bucles de motivo de un borde de la forma al otro, o del inicio de un trazado de motivo a su final (pista de profundidad aproximada)',
  'Left to right':'De izquierda a derecha','Top to bottom':'De arriba abajo','Size (mm)':'Tamaño (mm)','Sequins':'Lentejuelas','Beads':'Abalorios','Bling':
  'Pedrería','Motif loops':'Bucles repetidos','Buttonhole (bar tacks at both ends)':'Ojal (fijaciones en ambos extremos)','Redwork':'Redwork','Raised satin (thick underlay)':'Satén elevado (base gruesa)','Continue digitizing':'Seguir digitalizando',
  'Continue digitizing this path':'Seguir digitalizando este trazado','Click to add points. Click the first point to close the path, or press Enter to finish.':
  'Haz clic para añadir puntos. Haz clic en el primer punto para cerrar el trazado, o pulsa Intro para terminar.','Select a path first.':
  'Selecciona primero un trazado.','Add node at the midpoint of the segment after the selected node':
  'Añadir nodo en el punto medio del segmento tras el nodo seleccionado',
'Delete selected node (Delete key)':'Eliminar el nodo seleccionado (tecla Supr)','Smooth node (Bézier handles)':'Nodo suave (tiradores Bézier)',
  'Corner node (remove handles)':'Nodo en esquina (quitar tiradores)',
'Restart stitch simulation':'Reiniciar la simulación de puntadas','Restart simulation':'Reiniciar simulación','Play stitch simulation':
  'Reproducir la simulación de puntadas','Play simulation':'Reproducir simulación','Pause stitch simulation':'Pausar la simulación de puntadas',
  'Compile and play stitch simulation':'Compilar y reproducir la simulación de puntadas',
'Stitch simulation progress':'Progreso de la simulación','Compile the design':'Compila el diseño','Ready to simulate':'Listo para simular','Needle at start':
  'Aguja al inicio','Compiling…':'Compilando…','Nothing to sew yet':'Aún no hay nada que bordar','No generated stitches.':'No hay puntadas generadas.',
'Select an object':'Selecciona un objeto','Nothing selected. Click an object, drag a box around several, or pick a tool on the left.':
  'Nada seleccionado. Haz clic en un objeto, arrastra un recuadro alrededor de varios o elige una herramienta a la izquierda.',
'Transform · mm':'Transformar · mm','Set pivot':'Fijar pivote','Use center':'Usar el centro','Choose the point the rotation field turns the selection around':
  'Elige el punto alrededor del cual el campo de rotación gira la selección','Click the canvas to set the pivot.':'Haz clic en el lienzo para fijar el pivote.',
  'Pivot at {x}, {y} mm':'Pivote en {x}, {y} mm','Measure (M)':'Medir (M)','Stem stitch':'Punto tallo','Corner radii (mm)':
  'Radios de esquina (mm)','Also download the sewing worksheet (text)':'Descargar también la hoja de bordado (texto)',
  ' The sewing worksheet is downloaded with it.':' La hoja de bordado se descarga con él.','Measure: click the first point':
  'Medir: haz clic en el primer punto','Measure: click the second point':'Medir: haz clic en el segundo punto','Distance {d} mm · dx {dx} mm · dy {dy} mm':
  'Distancia {d} mm · dx {dx} mm · dy {dy} mm','Click two points to measure the distance. Esc leaves the tool.':
  'Haz clic en dos puntos para medir la distancia. Esc sale de la herramienta.','Sewing tips to show':'Consejos de bordado a mostrar','Outside the hoop':
  'Fuera del bastidor','Duplicate objects':'Objetos duplicados','Small or thin fills':'Rellenos pequeños o finos','Very short paths':'Trazados muy cortos',
  'Satin columns too narrow or too wide':'Columnas de satén demasiado estrechas o anchas','Small text':'Texto pequeño','by {author}':'de {author}',
  'Teardrop':'Gota','Baguette':'Baguette','Marquise':'Marquesa','Pear':'Pera','Trim jumps from (mm)':'Cortar saltos desde (mm)','Ease in':'Entrada','Ease out':
  'Salida','Stem width (mm)':'Ancho del punto tallo (mm)','Laydown rows (mm)':'Filas de base (mm)','Raised underlay turn (° from the fill)':
  'Giro del relleno elevado (° desde el relleno)','Accordion curve':'Curva del acordeón','Ease in and out':'Entrada y salida',
  'Vertical text needs a bundled or loaded font. Choose one in Font.':'El texto vertical necesita una fuente incluida o cargada. Elige una en Fuente.',
  'Vertical text fitted to the hoop at {h} mm.':'Texto vertical ajustado al bastidor a {h} mm.','Remove small holes':'Quitar agujeros pequeños',
  'Remove small islands':'Quitar islas pequeñas','Island limit (mm²)':'Límite de islas (mm²)','Removed small islands: {n}.':'Islas pequeñas quitadas: {n}.',
  'The island limit must be 0.1 to 20 mm².':'El límite de islas debe estar entre 0.1 y 20 mm².','No islands under {a} mm² in the selection.':
  'No hay islas por debajo de {a} mm² en la selección.','Removed small holes: {n}.':'Agujeros pequeños quitados: {n}.',
  'No holes under {a} mm² in the selection.':'No hay agujeros de menos de {a} mm² en la selección.','The hole limit must be 0.1 to 20 mm².':
  'El límite de agujeros debe estar entre 0.1 y 20 mm².','Name drop: this text takes each name':'Sustitución por nombres: este texto toma cada nombre',
  'Replace with…':'Reemplazar por…','Replace this thread everywhere':'Reemplazar este hilo en todo el diseño','Replaced {thread} in {n} objects.':
  'Se reemplazó {thread} en {n} objetos.','Replaced {thread} in 1 object.':'Se reemplazó {thread} en 1 objeto.','Rotate hoop':'Girar el bastidor','Appliqué from a group needs two or more closed shapes.':
  'Aplicado desde un grupo necesita dos formas cerradas o más.','{n} open objects left as they are.':'{n} objetos abiertos se dejan como están.',
  'Thin regions sewn as running outline: {n}.':'Regiones finas cosidas como contorno de punto corrido: {n}.','Cushion':'Cojín','Redwork by color':
  'Contorno por color','Knife ({shortcut}): click two points to cut the selected closed shape along the line between them':
  'Cuchillo ({shortcut}): haz clic en dos puntos para cortar la forma cerrada seleccionada por la línea entre ellos','Select a closed shape to cut.':
  'Selecciona una forma cerrada para cortar.','Knife':'Cuchillo','Appliqué from selection':'Aplicado desde la selección',
  'With two or more closed shapes selected: the bottom-most stays the fabric, and each other shape becomes an appliqué on it':
  'Con dos o más formas cerradas seleccionadas: la más inferior queda como tela y cada una de las demás se convierte en un aplicado sobre ella',
  'Click two points to cut the selected closed shape along the line between them. Esc leaves the tool.':
  'Haz clic en dos puntos para cortar la forma cerrada seleccionada por la línea entre ellos. Esc sale de la herramienta.','Copy worksheet':'Copiar hoja',
  'A filled path with several subpaths imports as an outline: its counters would otherwise fill in.':
  'Una ruta rellena con varios subtrazados se importa como contorno: sus contraformas se rellenarían.',
  'A filled path that is not closed imports as an outline.':'Una ruta rellena que no está cerrada se importa como contorno.',
  'Closest of your threads':'Más cercano de tus hilos',
  'Worksheet copied to the clipboard.':'Hoja copiada al portapapeles.',
  'The browser did not allow copying. Use Download instead.':'El navegador no permitió copiar. Usa Descargar.','Rotation (°)':'Rotación (°)','Degrees':'Grados','Stitching':
  'Puntadas','Default for objects without their own value':'Predeterminado para objetos sin valor propio',
  'Inherits {value} mm from document':'Hereda {value} mm del documento','Set on this object':'Definido en este objeto','Document':'Documento','Stitch type':'Tipo de puntada','Go to the stitch type of the selected object':'Ir al tipo de puntada del objeto seleccionado','Fill':'Relleno',
  'Running stitch':'Puntada recta','Satin column':'Columna de satén',
'Thread':'Hilo','Forest':'Bosque','Coral':'Coral','Honey':'Miel','Sage':'Salvia','Satin width (mm)':'Ancho del satén (mm)','Row spacing (mm)':
  'Separación de filas (mm)','Angle (°)':'Ángulo (°)','Stitch length (mm)':'Largo de puntada (mm)',
'Needle stagger':'Desfase de agujas','Off':'Desactivado','2 phases':'2 fases','4 phases':'4 fases','8 phases':'8 fases','Underlay':'Base',
  'Inset (mm)':'Margen interior (mm)',
'Auto (by size)':'Automática','None':'Ninguna','Edge walk':'Recorrido del borde','Tatami (90°)':'Tatami (90°)','Edge walk + tatami':
  'Contorno + tatami','Auto (by width)':'Auto (según ancho)','Center run':'Línea central','Zigzag':'Zigzag','Center + zigzag':'Centro + zigzag',
  'Edge walk + zigzag':'Contorno + zigzag',
'Border':'Borde','Border thread':'Hilo del borde','Closed shape':'Forma cerrada','Smooth curve':'Curva suave','This object overrides row spacing/angle':
  'Este objeto sustituye la separación/ángulo de filas','Use defaults':'Restablecer',
'Lettering':'Texto','Offset along path (mm)':'Desplazamiento a lo largo del trazado (mm)','Font':'Fuente','Embroidery font':'Fuente de bordado',
  'Néon blinking (centerline)':'Néon blinking (línea central)','Text':'Texto','Text content':'Contenido del texto','Edit text content':
  'Editar contenido del texto',
'Enter or clicking outside saves the text. Escape cancels.':'Intro o clic fuera guarda el texto. Esc cancela.',
'Font size (mm)':'Tamaño de fuente (mm)','Text style':'Estilo de texto','Bold (adds weight to fills and satin columns)':
  'Negrita (añade grosor a rellenos y columnas de satén)','Bold':'Negrita','Italic (slant)':'Cursiva (inclinación)','Italic':'Cursiva',
'Letter spacing (mm)':'Espaciado de letras (mm)','Word spacing (mm)':'Espaciado de palabras (mm)','Line height (×)':'Interlineado (×)','Bold (mm)':
  'Negrita (mm)','Italic (°)':'Cursiva (°)','Sew as':'Bordar como','Outline':'Contorno',
'Shape & path tools':'Forma y trazado','Offset (mm)':'Desplazamiento (mm)','Offset':'Desplazar',
  'Grow (positive) or shrink (negative) the selected closed shape':'Agranda (positivo) o reduce (negativo) la forma cerrada seleccionada',
'Stroke width (mm)':'Grosor del trazo (mm)','Stroke → shape':'Trazo → forma','Turn the selected path into a filled shape of this width':
  'Convierte el trazado seleccionado en una forma rellena de este ancho','Simplify (mm)':'Simplificar (mm)','Simplify':'Simplificar',
  'Remove nodes that change the path by less than this':'Quita los nodos que cambian el trazado menos que esto',
'Reverse':'Invertir','Reverse the path direction':'Invierte la dirección del trazado','Split at node':'Dividir en el nodo',
  'Split the selected path at the selected node':'Divide el trazado seleccionado en el nodo seleccionado','Join':'Unir',
  'Join the selected open paths end to end':'Une los trazados abiertos seleccionados extremo con extremo',
'Select same thread':'Seleccionar el mismo hilo','Select every object with this thread color':'Selecciona todos los objetos con este color de hilo',
'Array':'Matriz','Mode':'Modo','Linear':'Lineal','Radial (around a point)':'Radial (alrededor de un punto)','Around a point':'alrededor de un punto','Along':'A lo largo','Along a path':'A lo largo de un trazado',
  'Copies (incl. original)':'Copias (incl. original)','Step X (mm)':'Paso X (mm)','Step Y (mm)':'Paso Y (mm)','Center X (mm)':'Centro X (mm)','Center Y (mm)':
  'Centro Y (mm)','Total angle (°)':'Ángulo total (°)',
'Create array':'Crear matriz','Linear and radial use the selected object; along-path needs the motif and the path selected':
  'Lineal y radial usan el objeto seleccionado; a lo largo de un trazado necesita el motivo y el trazado seleccionados',
'Layers':'Capas','Design name':'Nombre del diseño','Grid spacing':'Separación de la cuadrícula','Properties':'Propiedades','Sewing order':'Orden de bordado','To back':'Al fondo','Sew first':'Bordar primero','Earlier':'Antes','Sew earlier':'Bordar antes','Later':'Después',
  'Sew later':'Bordar después','To front':'Al frente','Sew last':'Bordar al final','Sort by color':'Ordenar por color',
  'Group objects by thread color to minimize color changes':'Agrupa los objetos por color de hilo para minimizar los cambios de color',
'Advanced stitch settings':'Ajustes de puntada','Default underlay':'Base predeterminada','Tie-in / tie-off':'Remates de inicio y fin','Trim long jumps':'Cortar saltos largos',
  'Pull compensation (mm)':'Compensación de tirón (mm)',
'MCP endpoint (private link)':'Punto de conexión para agentes (enlace privado)','Copy URL':'Copiar URL','Revoke & make new link':'Revocar y crear un enlace nuevo',
['Anyone holding this link can read and edit the design open in this tab, so share it only with your agent. The server only relays the agent\'s requests while this tab is open. Closing the tab ends the link.']:
  'Cualquiera que tenga este enlace puede leer y editar el diseño abierto en esta pestaña, así que compártelo solo con tu agente. El servidor solo retransmite las peticiones del agente mientras esta pestaña esté abierta. Al cerrar la pestaña, el enlace termina.',
'The link works only with an MCP client running on this computer; web-based assistants cannot reach it.':'El enlace funciona solo con un cliente MCP que se ejecute en este equipo; los asistentes web no pueden acceder a él.',
'This server listens on the network, so the link can be reached from other machines. The design goes to any agent that connects.':'Este servidor escucha en la red, así que el enlace puede usarse desde otras máquinas. El diseño llega a cualquier agente que se conecte.','In the agent, use':'En el agente, usa',
'About the agent link: the design you share goes from your own computer (the desktop app) or the self-hosted server you run, to an outside AI service, the one your agent uses. Files the agent exports stay on that computer or server for 7 days.':'Sobre el enlace del agente: el diseño que compartes sale de tu propio ordenador (la aplicación de escritorio) o del servidor autoalojado que ejecutas, hacia un servicio de IA externo, el que usa tu agente. Los archivos que exporta el agente se guardan en ese ordenador o servidor durante 7 días.',
', for example: “Use the Welcome MCP to draw a leaf badge with BLOOM text on the live document, then export JEF.”':
  ', por ejemplo: «Usa Welcome para dibujar una insignia de hoja con el texto BLOOM en el documento en vivo y luego exporta a JEF.»',
'Not connected.':'No conectado.','Connected. Waiting for an agent to use the link.':'Conectado. Esperando a que un agente use el enlace.','Agent active.':
  'Agente activo.','Connection problem.':'Problema de conexión.','Agent relay unavailable.':'Conexión con agentes no disponible.',
'This copy of Welcome is a static site without the agent relay. Run the Welcome server or the desktop app to connect an agent.':'Esta copia de Welcome es un sitio estático sin conexión con agentes. Ejecuta el servidor de Welcome o la aplicación de escritorio para conectar un agente.',
'Choose a font':'Elegir una fuente','Search {n} fonts…':'Buscar entre {n} fuentes…','Search fonts':'Buscar fuentes','Font categories':'Categorías de fuentes',
  'Fonts':'Fuentes','Satin':'Satén','Running':'Recta','Cross stitch':'Punto de cruz','Serif':'Serif','Sans':'Sans','Script':'Manuscrita','Display':'Decorativa',
  'Loaded':'Cargadas','No fonts match.':'Ninguna fuente coincide.',
'Load a TrueType file…':'Cargar un archivo TrueType…','Fonts shown with your text · OFL / CC-BY-SA licenses listed per font':
  'Fuentes mostradas con tu texto · licencias OFL / CC-BY-SA indicadas por fuente',
'Nothing here has been sewn on a real machine yet.':'Nada de esto se ha bordado todavía en una máquina real.','Export embroidery':'Exportar bordado','Download {fmt} file':'Descargar archivo {fmt}','Downloading…':'Descargando…','File format':'Formato de archivo','Your machine':'Tu máquina','Show every format':'Todos los formatos','{fmt}: {n} stitches (the preview shows {p})':'{fmt}: {n} puntadas (la vista previa muestra {p})','Not sure':'Otra / no sé','Machine embroidery formats':'Formatos de bordado para máquina','Print and vector':'Impresión y vectorial','Worksheet format':'Formato de la hoja','Import JEF / VP3…':'Importar JEF / VP3…','Output file:':'Archivo de salida:','Exporting does not save your project. Use Save to keep it as a .welcome file.':'Exportar no guarda tu proyecto. Usa Guardar para conservarlo como archivo .welcome.','JEF · Janome':'JEF · Janome','VP3 · Pfaff':'VP3 · Pfaff','DST · Tajima':'DST · Tajima','SVG · vector design (Inkscape)':'SVG · diseño vectorial (Inkscape)','Cancel':
  'Cancelar',
'Check hoop and thread for your machine.':'Revisa el bastidor y los hilos de tu máquina.','Check hoop and thread for your machine':'Revisa el bastidor y los hilos de tu máquina','One file':'Un archivo','By name':'Por nombre','By hoop':'Por bastidor','Include':'Incluir','Format':'Formato','Language':'Idioma',
'Click to add points. Click the first point to close a polygon, Enter or double-click to finish.':
  'Haz clic para añadir puntos. Haz clic en el primero para cerrar el polígono; Intro o doble clic para terminar.',
'Click to add corner nodes, drag to pull curve handles. Click the first node to close, Enter to finish.':
  'Haz clic para añadir nodos de esquina, arrastra para sacar tiradores de curva. Clic en el primer nodo para cerrar, Intro para terminar.',
'Drag on the canvas to draw a line.':'Arrastra sobre el lienzo para dibujar una línea.','Drag from the center to size and rotate. Sides come from the sidebar.':
  'Arrastra desde el centro para ajustar tamaño y giro. Los lados se eligen en la barra lateral.',
  'Drag from the center to size and rotate. Points come from the sidebar.':
  'Arrastra desde el centro para ajustar tamaño y giro. Las puntas se eligen en la barra lateral.',
'Finish path (Enter · click first point to close · Esc cancels)':'Terminar trazado (Intro · clic en el primer punto para cerrar · Esc cancela)',
'Path point is outside the supported workspace.':'El punto del trazado está fuera del área de trabajo admitida.','A path is limited to 1,000 points.':
  'Un trazado está limitado a 1.000 puntos.','Drag to draw a line.':'Arrastra para dibujar una línea.',
'Select a node that has a following segment, or double-click the path.':'Selecciona un nodo que tenga un segmento siguiente, o haz doble clic en el trazado.',
  'Snap off.':'Ajuste desactivado.','Select a path and one of its nodes first.':'Selecciona primero un trazado y uno de sus nodos.',
'Select two or more open paths to join.':'Selecciona dos o más trazados abiertos para unir.','Select the motif and the path to follow (two objects).':
  'Selecciona el motivo y el trazado a seguir (dos objetos).','Select an object to repeat.':'Selecciona un objeto para repetir.','A text object needs some text.':
  'Un objeto de texto necesita algo de texto.',
'Project name cannot be empty.':'El nombre del proyecto no puede estar vacío.',
  'SVG exported (design only, not a stitch plan).':'SVG exportado (solo el diseño, no un plan de puntadas).','Copied the private MCP link.':
  'Enlace privado copiado.','Select and copy the link.':'Selecciona y copia el enlace.','This would go over the 100-object limit.':'Esto superaría el límite de 100 objetos.','Select one shape, path or text first.':
  'Selecciona primero una forma, un trazado o un texto.',
'Discard unsaved changes?':'¿Descartar los cambios sin guardar?',
'Discard {objects} from «{name}», edited {m} min ago?':'¿Descartar {objects} de «{name}», editado hace {m} min?','Discard {objects} from «{name}»?':'¿Descartar {objects} de «{name}»?',
'1 object':'1 objeto','{n} objects':'{n} objetos',
'Discard':'Descartar','Not saved. The design is still open.':'No se ha guardado. El diseño sigue abierto.','Open canceled.':'Apertura cancelada.','Import canceled.':'Importación cancelada.','Saved. This document is also open in another tab.':'Guardado. Este documento también está abierto en otra pestaña.','This document is open in another tab. Each tab keeps its own edits and autosave copy.':'Este documento está abierto en otra pestaña. Cada pestaña guarda sus propios cambios y su copia de autoguardado.','Revoke this link? Agents using it lose access immediately.':
  '¿Revocar este enlace? Los agentes que lo usen perderán el acceso de inmediato.',
'Paste':'Pegar','Select all':'Seleccionar todo','Fit hoop in view':'Ajustar el bastidor a la vista','Fit hoop':'Ajustar bastidor','Fit everything':'Ajustar todo','Edit text':'Editar texto',
  'Edit nodes':'Editar nodos','Edit nodes (convert to path)':'Editar nodos (convertir a trazado)','Convert to path':'Convertir a trazado','Satin column needs a path. Convert to path first.':'La columna de satén necesita un trazado. Convierte primero a trazado.',
  'Mixed':'Mezclado','Mixed: these objects have different stitch types. Changing type applies to the last-clicked object only.':'Mezclado: estos objetos tienen tipos de puntada distintos. Cambiar el tipo se aplica solo al objeto que clicaste por último.',
'Cut':'Cortar','Copy':'Copiar','Group':'Agrupar','Ungroup':'Desagrupar','Sew first (to back)':'Bordar primero (al fondo)','Sew last (to front)':
  'Bordar al final (al frente)','Unlock':'Desbloquear','Lock':'Bloquear','Hide':'Ocultar','Zoom to selection':'Zoom a la selección',
'based on':'basada en','single-line font: spacing, bold and italic apply to bundled outline/stitch fonts; pick a satin or fill font to set the stitch density':
  'fuente de una sola línea: el espaciado, la negrita y la cursiva se aplican a las fuentes de contorno/puntada incluidas; elige una fuente de satén o ' +
  'relleno para ajustar la densidad',
'Hide {x}':'Ocultar {x}','Show {x}':'Mostrar {x}','Lock {x}':'Bloquear {x}','Unlock {x}':'Desbloquear {x}','Show':'Mostrar',
  '{l} reaches outside the {w}×{h} mm hoop.':'{l} sale del bastidor de {w}×{h} mm.','{l} is a duplicate of {o}: it would be sewn twice. Delete one.':
  '{l} es un duplicado de {o}: se bordaría dos veces. Elimina uno.',
  '{l} is {w}×{h} mm, too small for a clean fill. Make it at least about 2 mm across, or use a satin column or running stitch.':
  '{l} mide {w}×{h} mm, demasiado pequeño para un relleno limpio. Hazlo de al menos unos 2 mm de ancho o usa una columna de satén o puntada recta.',
  ['{l} is a small fill ({w}×{h} mm): it will sew, but the rows are very short and can look dense or rough. A satin stitch or a slightly larger shape ' +
    'usually ' +
  'sews cleaner.']:
  '{l} es un relleno pequeño ({w}×{h} mm): se bordará, pero las filas son muy cortas y pueden verse densas o ásperas. Un satén o una forma algo mayor suele ' +
  'bordarse mejor.',
  '{l} is mostly narrower than 1.4 mm, so a fill will skip or look thin. Use a satin column along its center line.':
  '{l} es casi todo más estrecho que 1,4 mm, así que el relleno se omitirá o quedará fino. Usa una columna de satén a lo largo de su línea central.',
  '{l} is only {n} mm long; stitches this short are skipped or bunch up.':'{l} mide solo {n} mm de largo; las puntadas tan cortas se omiten o se apelmazan.',
  '{l} is a satin column under 1 mm wide, which is hard to sew cleanly. Use a running stitch, or widen it to at least 1.5 mm.':
  '{l} es una columna de satén de menos de 1 mm de ancho, difícil de bordar limpiamente. Usa una puntada recta o ensánchala a al menos 1,5 mm.',
  '{l} is a satin column wider than 7 mm; long satin stitches snag. Use a fill, or split it into narrower columns.':
  '{l} es una columna de satén de más de 7 mm de ancho; las puntadas largas de satén se enganchan. Usa un relleno o divídela en columnas más estrechas.',
  '{l} is only {n} mm tall; text under about 5 mm rarely sews cleanly in a satin or fill font.':
  '{l} mide solo {n} mm de alto; el texto de menos de unos 5 mm rara vez se borda limpio en una fuente de satén o relleno.',
  '{l} extends {n} mm past the hoop. Move it or choose a larger hoop.':'{l} sobrepasa el bastidor en {n} mm. Muévelo o elige un bastidor más grande.',
  'Object {l} lies outside its clipping mask, so nothing is sewn.':'El objeto {l} queda fuera de su máscara de recorte, así que no se borda nada.',
  'Sewing tips':'Consejos de bordado','Issues':'Avisos','1 issue':'1 aviso','{n} issues':'{n} avisos','1 sewing tip':'1 consejo','{n} sewing tips':'{n} consejos',
  'Third thread (mid-tones)':'Tercer hilo (tonos medios)','Fourth thread (mid-dark)':'Cuarto hilo (tonos medio-oscuros)','Copy style':'Copiar estilo',
  'Paste style':'Pegar estilo','Copy / paste style':'Copiar / pegar estilo','Select one object to copy its style from.':
  'Selecciona un objeto del que copiar el estilo.','Style copied. Paste it onto other objects with {shortcut}.':
  'Estilo copiado. Pégalo en otros objetos con {shortcut}.','Copy a style first ({shortcut}).':'Copia primero un estilo ({shortcut}).','Keyboard shortcuts (?)':
  'Atajos de teclado (?)','Keyboard shortcuts':'Atajos de teclado','File':'Archivo','Save':'Guardar','Open':'Abrir','New':'Nuevo','Thread plan':'Plan de hilos',
  'Compile first':'Compila primero',
  'Download sewing worksheet':'Descargar hoja de bordado','Text (.txt)':'Texto (.txt)','SVG (printable)':'SVG (imprimible)','Sewing worksheet downloaded.':
  'Hoja de bordado descargada.','Compile the design first.':'Compila el diseño primero.','Edit':'Editar','Select':'Seleccionar','Pen with curves':
  'Pluma con curvas','Line':'Línea','Polygon':'Polígono','Star':'Estrella','Edit nodes / finish a path':'Editar nodos / terminar un trazado',
  'Cancel, go back to select':'Cancelar, volver a seleccionar','Undo / redo':'Deshacer / rehacer','Copy, cut, paste':'Copiar, cortar, pegar','Group / ungroup':
  'Agrupar / desagrupar','Nudge ({shift} = 5 mm, {alt} = 0.1 mm)':'Mover ({shift} = 5 mm, {alt} = 0,1 mm)','Resize':'Redimensionar','Rotate':'Girar',
  'Measure':'Medir','Knife: click two or more points along the cut, then Enter':'Cuchillo: haz clic en dos o más puntos del corte y luego Intro',
  'Remove the last point while drawing a path':'Quitar el último punto mientras dibujas un trazado','Resize from the top-left corner ({shift} = 5 mm steps)':
  'Redimensionar desde la esquina superior izquierda ({shift} = pasos de 5 mm)','Rotate (1° per press, {shift} = 15°)':'Girar (1° por pulsación, {shift} = 15°)',
  'Send backward (sew earlier)':'Enviar atrás (bordar antes)','Bring forward (sew later)':'Traer adelante (bordar después)','Send to back (sew first)':
  'Enviar al fondo (bordar primero)','Bring to front (sew last)':'Traer al frente (bordar al final)','Del / Backspace':'Supr / Retroceso','Backspace':'Retroceso',
  'Convert to path and edit nodes':'Convertir a trazado y editar nodos','Bring forward':'Traer adelante','Send backward':'Enviar atrás',
  'Sew earlier / later':'Bordar antes / después','Sew first / last':'Bordar primero / al final','Fit the hoop':'Ajustar el bastidor','Zoom in / out':
  'Acercar / alejar','This list':'Esta lista','Restore your last design?':'¿Restaurar tu último diseño?','Restore':'Restaurar','Start fresh':'Empezar de cero',
  '"{name}", {objects}. Matches saved file "{file}".':'"{name}", {objects}. Coincide con el archivo guardado "{file}".',
  '"{name}", {objects}. Matches saved file.':'"{name}", {objects}. Coincide con el archivo guardado.',
  '"{name}", {objects}. Unsaved changes, {m} min ago. Saved file: "{file}".':'"{name}", {objects}. Cambios sin guardar, hace {m} min. Archivo guardado: "{file}".',
  '"{name}", {objects}. Autosaved in this browser, {m} min ago.':'"{name}", {objects}. Autoguardado en este navegador, hace {m} min.','about {t} to sew':'unos {t} de bordado','Recent':'Recientes',
  'Use':'Usar','Change this object\'s thread color':'Cambiar el color de hilo de este objeto','Custom color':'Color personalizado','Hex color':'Color hexadecimal','Choose a thread color':'Elegir un color de hilo','White':'Blanco',
  'Ivory':'Marfil','Cream':'Crema','Light gray':'Gris claro','Silver':'Plata','Gray':'Gris','Charcoal':'Carbón','Black':'Negro','Pale pink':'Rosa pálido',
  'Pink':'Rosa','Hot pink':'Fucsia','Red':'Rojo','Cherry':'Cereza','Burgundy':'Burdeos','Rust':'Óxido','Peach':'Melocotón','Orange':'Naranja','Gold':'Oro',
  'Yellow':'Amarillo','Lemon':'Limón','Mustard':'Mostaza','Tan':'Arena','Mint':'Menta','Lime':'Lima','Green':'Verde','Emerald':'Esmeralda','Olive':'Oliva',
  'Dark green':'Verde oscuro','Baby blue':'Celeste','Sky':'Cielo','Turquoise':'Turquesa','Teal':'Verde azulado','Blue':'Azul','Royal':'Azul rey','Navy':
  'Marino','Denim':'Vaquero','Lavender':'Lavanda','Lilac':'Lila','Purple':'Morado','Plum':'Ciruela','Brown':'Marrón','Chocolate':'Chocolate','Beige':'Beige',
  'Skin':'Piel','Reference image':'Imagen de referencia',
  'Load a picture to draw over: it is shown under your shapes (never sewn), so you can trace it by hand with the drawing tools.':
  'Carga una imagen para dibujar encima: se muestra bajo tus formas (nunca se borda), así puedes calcarla a mano con las herramientas de dibujo.',
  'Load picture…':'Cargar imagen…','Replace picture…':'Reemplazar…','Remove':'Quitar','Opacity':'Opacidad','Show the picture':'Mostrar la imagen',
  'Lock its position':'Bloquear su posición','Fit to hoop':'Ajustar al bastidor','Move on canvas':'Mover en el lienzo',
  'Drag the picture on the canvas to position it':'Arrastra la imagen en el lienzo para colocarla','That picture is too large to keep in the project.':
  'Esa imagen es demasiado grande para guardarla en el proyecto.','Reference picture loaded. Draw on top of it; it is not sewn.':
  'Imagen de referencia cargada. Dibuja encima; no se borda.','Drag on the canvas to move the picture. Press the button again to go back to drawing.':
  'Arrastra en el lienzo para mover la imagen. Pulsa de nuevo el botón para volver a dibujar.','Regions':'Regiones','Line art':'Dibujo lineal','Nothing to trace: no dark strokes were found.':
  'Nada que vectorizar: no se encontraron trazos oscuros.','Traced {n} strokes.':'Se vectorizaron {n} trazos.','Trace a picture into filled shapes':
  'Vectorizar una imagen en formas rellenas','Trace a picture':'Vectorizar una imagen','More tools':'Más herramientas',
  'Turns a logo, drawing or clip art into filled shapes, one per color region. For photographs use the photo stitch tool instead.':
  'Convierte un logotipo, dibujo o clip art en formas rellenas, una por región de color. Para fotografías usa la herramienta de punto foto.','Picture':'Imagen',
  'Colors':'Colores','Detail':'Detalle','Fine':'Fino','Normal':'Normal','Smooth':'Suave','Width (mm)':'Ancho (mm)','Skip background':'Omitir fondo','Trace':'Vectorizar','Vectorize image':'Vectorizar imagen','Choose file':'Elegir','No file chosen':'Ningún archivo','No file':'Ningún archivo','Choose a picture first.':'Elige primero una imagen.','Tracing…':'Vectorizando…',
  'Nothing to trace: only the background color was found.':'Nada que vectorizar: solo se encontró el color de fondo.',
  'The document would exceed 100 objects; trace with fewer colors or delete some objects first.':
  'El documento superaría los 100 objetos; vectoriza con menos colores o elimina objetos antes.','Traced {n} shapes in {c} colors.':
  'Se vectorizaron {n} formas en {c} colores.','{n} small regions were left out.':'Se omitieron {n} regiones pequeñas.','Second thread (light tones)':
  'Segundo hilo (tonos claros)','Ripple':'Ondas','Ripple center':'Centro de las ondas','Click the canvas to choose the point the ripple shrinks towards':
  'Haz clic en el lienzo para elegir el punto hacia el que se encogen las ondas','Click the canvas to place the ripple center.':
  'Haz clic en el lienzo para colocar el centro de las ondas.','Direction (°)':'Dirección (°)','Angle of the blend; empty blends across the rows':
  'Ángulo del degradado; vacío degrada a través de las filas','Underpath travel':'Recorrido bajo filas',
  'Hide longer travel stitches under rows that are sewn later instead of jumping':
  'Oculta los desplazamientos largos bajo filas que se bordan después, en lugar de saltar','Select mask':'Seleccionar máscara',
  'Select the shape that clips this object so it can be moved or edited':'Selecciona la forma que recorta este objeto para poder moverla o editarla',
  'Photo stitch from a picture':'Punto foto a partir de una imagen','Photo row spacing (mm)':'Separación de filas de la foto (mm)','Photo contrast':
  'Contraste de la foto','Invert picture':'Invertir la imagen','Photo stitch added. Adjust spacing and contrast in the sidebar.':
  'Punto foto añadido. Ajusta la separación y el contraste en la barra lateral.','That picture could not be read.':'No se pudo leer esa imagen.',
  'Rectangle added, {w} × {h} mm':'Rectángulo añadido, {w} × {h} mm',
  'Ellipse added, {w} × {h} mm':'Elipse añadida, {w} × {h} mm', 'Rectangle added over another shape, {w} × {h} mm':'Rectángulo añadido sobre otra forma, {w} × {h} mm', 'Ellipse added over another shape, {w} × {h} mm':'Elipse añadida sobre otra forma, {w} × {h} mm', 'Rectangle added beside the others, {w} × {h} mm':'Rectángulo añadido junto a los demás, {w} × {h} mm', 'Ellipse added beside the others, {w} × {h} mm':'Elipse añadida junto a las demás, {w} × {h} mm',
  'Cross size (mm)':'Tamaño de la cruz (mm)','Run style':'Estilo de la recta','Single run':'Recta simple','Triple run':'Recta triple',
  'Stitch length variation (%)':'Variación del largo de puntada (%)','Randomises the needle spacing from row to row so the fill shows less pattern (moiré)':
  'Varía al azar el espaciado de agujas entre filas para que el relleno muestre menos patrón (moiré)','Appliqué':'Aplique',
  'Appliqué: sews a placement line, stops for the fabric, tacks it down, stops to trim, then covers the edge with satin (the area is not filled)':
  'Aplique: borda una línea de colocación, para para poner la tela, la fija, para para recortar y cubre el borde con satén (la superficie no se rellena)',
  'Cover width (mm)':'Ancho del remate (mm)','Overrides the document pull compensation for this object; leave empty to use the document value':
  'Sustituye la compensación del documento para este objeto; déjalo vacío para usar la del documento',
  'Clip: use the top selected shape as a mask for the other selected objects':
  'Recortar: usa la forma superior seleccionada como máscara de los demás objetos seleccionados','Release the clipping mask':'Liberar la máscara de recorte',
  'Snap to other objects (nodes, midpoints, edges, centers)':'Encajar a otros objetos (nodos, puntos medios, bordes, centros)','Snap to other objects':
  'Encajar a otros objetos','Snapping to other objects on.':'Encaje a otros objetos activado.','Snapping to other objects off.':
  'Encaje a otros objetos desactivado.','Line ends':'Extremos de línea','Flat ends':'Extremos planos','Round ends':'Extremos redondos','Square ends':
  'Extremos cuadrados','Corners':'Esquinas','Rounded corners':'Esquinas redondas','Sharp corners':'Esquinas en punta','Bevelled corners':
  'Esquinas biseladas','Width at selected node (mm)':'Ancho en el nodo seleccionado (mm)',
  'Select a node of the satin path in node-edit mode, then set the column width there; the width eases between nodes':
  'Selecciona un nodo del trazado de satén en modo edición de nodos y fija ahí el ancho de la columna; el ancho cambia suavemente entre nodos',
  'Clear node widths':'Quitar anchos por nodo','Remove the per-node widths and go back to one width':'Quita los anchos por nodo y vuelve a un solo ancho',
  'Blend into thread':'Degradar hacia el hilo','From (%)':'Desde (%)','To (%)':'Hasta (%)','Corner radius (mm)':'Radio de esquina (mm)','End width':'Ancho final','End width (mm)':
  'Ancho final (mm)','Leave empty for a constant width; a different value tapers the column from the start width to this one':
  'Déjalo vacío para un ancho constante; un valor distinto estrecha la columna del ancho inicial a este','Follow path':'Seguir trazado',
  'Make the text follow a path; it stays attached when the path is edited':'Hace que el texto siga un trazado; sigue unido cuando se edita el trazado',
  'Custom path':'Trazado propio','Border width (mm)':'Ancho del borde (mm)',
  '0 sews a plain running outline; more makes a satin border of that width':'0 borda un contorno de puntada recta; más crea un borde de satén de ese ancho',
  'Round corners (mm)':'Redondear esquinas (mm)','Round corners':'Redondear esquinas',
  'Round the corners: rectangles get a corner radius, paths get arcs at their corner nodes (selected nodes only, when some are selected)':
  'Redondea las esquinas: los rectángulos reciben un radio, los trazados arcos en sus nodos de esquina (solo los nodos seleccionados, si hay alguno)',
  'Rounding works on rectangles and paths. Convert the shape to a path first.':
  'Redondear funciona en rectángulos y trazados. Convierte antes la forma en trazado.','Border: sew an outline around the fill':
  'Borde: borda un contorno alrededor del relleno','Closed shape: joins the last point to the first, so the path can be filled':
  'Forma cerrada: une el último punto con el primero, así el trazado se puede rellenar','Smooth curve: rounds the corners of the path':
  'Curva suave: redondea las esquinas del trazado','Rows':'Filas','Stitch spacing (mm) · lower = denser':
  'Separación de puntadas (mm) · menor = más denso','Spiral':'Espiral','Meander':'Meandro','Guided':'Guiado','Draw guide':
  'Dibujar guía','Finish guide':'Terminar guía','Clear guide':'Quitar guía',
  'Click points on the canvas for the line the rows follow, then press this button again':
  'Haz clic en puntos del lienzo para la línea que siguen las filas y luego pulsa de nuevo este botón','Remove the guide line':'Quita la línea guía',
  'Click points for the guide, then press Finish guide.':'Haz clic en puntos para la guía y luego pulsa Terminar guía.','Fill pattern':'Patrón de relleno',
  'Rings':'Anillos','Start point':'Punto de inicio','End point':'Punto final','Clear':'Quitar',
  'Click the canvas to choose where this object starts sewing':'Haz clic en el lienzo para elegir dónde empieza a bordarse este objeto',
  'Click the canvas to choose where this object finishes sewing':'Haz clic en el lienzo para elegir dónde termina de bordarse este objeto',
  'Remove the start and end points':'Quita los puntos de inicio y final','Click the canvas to place the start point.':
  'Haz clic en el lienzo para colocar el punto de inicio.','Click the canvas to place the end point.':'Haz clic en el lienzo para colocar el punto final.',
  'Compile and play':'Compilar y reproducir','Single-line capitals, {lo}–{hi} mm':'Mayúsculas de una sola línea, {lo}–{hi} mm',
'running':'recta','cross':'cruz','stitch':'puntada','tartan':'tartán','applique':'aplique','satin':'satén','fill':'relleno','run':'recta','Rectangle':
  'Rectángulo','Ellipse':'Elipse','Rectangle {n}':'Rectángulo {n}','Ellipse {n}':'Elipse {n}','Path {n}':'Trazado {n}','Shape {n}':'Forma {n}','Star {n}':
  'Estrella {n}','Drawn path':'Trazado dibujado','Imported rectangle':'Rectángulo importado','Imported ellipse':'Elipse importada','{x} copy':'{x} copia',
'Botanical badge':'Insignia botánica','Wildflower':'Flor silvestre','Flower center':'Centro de la flor','Stem':'Tallo','Leaf':'Hoja','Untitled design':
  'Diseño sin título','Imported path':'Trazado importado','Imported SVG':'SVG importado','Imported · replace all':'Importado · reemplazar todo',
'The JEF file was written, but it is set for the 110 × 110 mm hoop, which this {w} × {h} mm design does not fit. Make it smaller or export another format.':
  'Se escribió el archivo JEF, pero está configurado para el bastidor de 110 × 110 mm, en el que este diseño de {w} × {h} mm no cabe. Hazlo más pequeño o exporta otro formato.',
'This object':'Este objeto','This text':'Este texto','another object':'otro objeto','another text':'otro texto',
'Snap to {n} mm grid on.':'Ajuste a la cuadrícula de {n} mm activado.',
  'Loaded {name}. It is stored in this project.':'{name} cargada. Se guarda en este proyecto.','Imported {name} as {article} {fmt} stitch layer.':
  '{name} importado como capa de puntadas {fmt}.',
'Agent applied {n} edits.':'El agente aplicó {n} ediciones.',
  'Agent applied 1 edit.':'El agente aplicó 1 edición.','Agent imported {name}.':'El agente importó {name}.','Copied {n} objects.':'{n} objetos copiados.',
  'Copied 1 object.':'1 objeto copiado.',
'{n} objects selected':'{n} objetos seleccionados','⚠ {n} issues':'⚠ {n} avisos','⚠ 1 issue':'⚠ 1 aviso','{n} requests so far.':'{n} peticiones hasta ahora.',
  '1 request so far.':'1 petición hasta ahora.',
'Ready · {n} stitches':'Listo · {n} puntadas','{a} / {b} stitches · {p}%':'{a} / {b} puntadas · {p}%','Needle {x}, {y} mm':'Aguja {x}, {y} mm','Ready to sew':'listo para bordar','⚠ Can\'t compile: {e}':'⚠ No se puede compilar: {e}',
'{n} stitches · {m} m estimated thread · {c} thread colors':'{n} puntadas · {m} m de hilo estimado · {c} colores de hilo','{n} stitches · {m} m estimated thread · {c} thread color':'{n} puntadas · {m} m de hilo estimado · {c} color de hilo','about 1 min to sew':'menos de 1 min de bordado',
  '{n} stitches · {m} m estimated thread · {c} thread colors · {x}':'{n} puntadas · {m} m de hilo estimado · {c} colores de hilo · {x}',
'{lo}–{hi} mm for this font':'{lo}–{hi} mm para esta fuente','Text "{t}"':'Texto "{t}"',
'{name} — loaded from a file; stored inside this project. Check the license of the font file before sharing the design.':
  '{name} — cargada desde un archivo; guardada dentro de este proyecto. Revisa la licencia del archivo de fuente antes de compartir el diseño.',
'x {x} mm · y {y} mm':'x {x} mm · y {y} mm',
'{l} uses the font “{font}”, which is not bundled or stored in this project.':'{l} usa la fuente “{font}”, que no está incluida ni guardada en este proyecto.',
'This text uses the font “{font}”, which is not bundled or stored in this project. Choose another font.':
  'Este texto usa la fuente “{font}”, que no está incluida ni guardada en este proyecto. Elige otra fuente.',
'{l} needs text of 1 to {n} characters.':'{l} necesita entre 1 y {n} caracteres.',
'This text needs text of 1 to {n} characters. Type some text into it, or delete it.':
  'Este texto necesita entre 1 y {n} caracteres. Escribe algo de texto en él, o bórralo.',
'{l} is {h} mm tall; the size range of {font} is {lo}–{hi} mm.':'{l} mide {h} mm de alto; el rango de tamaño de {font} es de {lo}–{hi} mm.',
'This text is {h} mm tall; the size range of {font} is {lo}–{hi} mm. Change its height, or choose another font.':
  'Este texto mide {h} mm de alto; el rango de tamaño de {font} es de {lo}–{hi} mm. Cambia su altura o elige otra fuente.',
'This object lies outside its clipping mask, so nothing is sewn. Move it inside the mask, or release the mask.':
  'Este objeto queda fuera de su máscara de recorte, así que no se borda nada. Muévelo dentro de la máscara o quita la máscara.',
'{name} uses the font {font}, which is not bundled here; it is set in Welcome Mono.':'{name} usa la fuente {font}, que no está incluida aquí; se ha puesto en Welcome Mono.',
'The reference picture could not be read, so it was left out.':'No se pudo leer la imagen de referencia, así que se ha omitido.',
'Could not load the font {font}. Choose another font.':'No se pudo cargar la fuente {font}. Elige otra fuente.',
'Could not load this font. Choose another font.':'No se pudo cargar esta fuente. Elige otra fuente.',
'DXF file downloaded ({file}).':'Archivo DXF descargado ({file}).',
'{fmt} file downloaded ({file}).':'Archivo {fmt} descargado ({file}).',
'1 stitch layer skipped (no outline).':'1 capa de puntadas omitida (sin contorno).',
'{n} stitch layers skipped (no outline).':'{n} capas de puntadas omitidas (sin contorno).',
'Appliqué templates downloaded ({file}). Print at 100% and check the 10 mm bar before cutting fabric.':'Plantillas de aplicación descargadas ({file}). Imprime al 100% y comprueba la barra de 10 mm antes de cortar la tela.',
'Print template downloaded ({file}). Print it at 100% and check the 10 mm bar before placing fabric.':'Plantilla para imprimir descargada ({file}). Imprímela al 100% y comprueba la barra de 10 mm antes de colocar la tela.',
'SVG file downloaded ({file}) (design only, not a stitch plan).':'Archivo SVG descargado ({file}) (solo el diseño, no un plan de puntadas).',
'The document changed during export. Export the current revision again.':'El documento cambió durante la exportación. Exporta la versión actual de nuevo.',
'DXF imported: {paths}':'DXF importado: {paths}',
'1 path':'1 trazado',
'{n} paths':'{n} trazados',
'; skipped {list}':'; omitido: {list}',
'; 1 arc sewn as straight segments':'; 1 arco bordado como segmento recto',
'; {n} arcs sewn as straight segments':'; {n} arcos bordados como segmentos rectos',
'Removed 1 unused font.':'Se quitó 1 fuente sin usar.',
'Deleted {n} objects.':'Eliminados {n} objetos.','Deleted {name}.':'Eliminado {name}.','delete {n} objects':'eliminar {n} objetos','delete {name}':'eliminar {name}',
'change':'cambio','edit text':'editar texto','move':'mover','resize':'redimensionar','nudge':'desplazar','reorder':'reordenar','hoop width':'ancho del bastidor','new design':'nuevo diseño','open file':'abrir archivo','import file':'importar archivo','Undo {action}':'Deshacer {action}','Redo {action}':'Rehacer {action}','Nothing to undo':'No hay nada que deshacer','Nothing to redo':'No hay nada que rehacer','Select an object first':'Selecciona un objeto primero','Select two or more objects':'Selecciona dos o más objetos','Select three or more objects':'Selecciona tres o más objetos','Copy something first':'Copia algo primero',
'Removed {n} unused fonts.':'Se quitaron {n} fuentes sin usar.',
'batch: {field} on {n} objects':'lote: {field} en {n} objetos','row spacing':'separación de filas','stitch length':'longitud de puntada','angle':'ángulo',
'Arrow keys':'Teclas de flecha','Copies the text worksheet to the clipboard':'Copia la hoja de texto al portapapeles','Sewing sheet':'Hoja de bordado','stitch layer':'capa de puntadas','{fmt} stitch layer':'{fmt} capa de puntadas','used by 1 text object':'usada por 1 objeto de texto','used by {n} text objects':'usada por {n} objetos de texto','(bundled, not removed)':'(incluida, no se quita)','Fonts used by text objects are kept. Removing a font that a text object uses is not offered.':'Las fuentes usadas por objetos de texto se conservan. No se ofrece quitar una fuente que use un objeto de texto.',
'Command palette':'Paleta de comandos','Repeat last action':'Repetir la última acción','Type a command':'Escribe un comando','Matching commands':'Comandos coincidentes','All commands':'Todos los comandos','Commands':'Comandos','No command matches.':'Ningún comando coincide.',
'No previous action to repeat.':'No hay ninguna acción anterior que repetir.','Nothing to repeat: {command} does not apply to the current selection.':'Nada que repetir: {command} no se aplica a la selección actual.','Select tool':'Herramienta de selección','Rectangle tool':'Herramienta rectángulo','Ellipse tool':'Herramienta elipse','Lettering tool':'Herramienta de texto','Draw path tool':'Herramienta de trazado','Pen with curves tool':'Herramienta pluma con curvas',
'Line tool':'Herramienta línea','Polygon tool':'Herramienta polígono','Star tool':'Herramienta estrella','Measure tool':'Herramienta medir','Knife tool':'Herramienta cuchillo','Zoom to 100%':'Ampliar al 100 %','Zoom in':'Acercar','Zoom out':'Alejar',
};
/** @type {Array<{re: RegExp, names: string[], out: string}>} */
const rx=[];
/** @type {Map<string, string>} */
const exact=new Map();
for(const [k,v] of Object.entries(ES)){
 // A template key is also kept as an exact key, so a call that passes the whole template (with its {name} placeholders) gets
 // that translation rather than a shorter key that happens to match the braces.
 exact.set(k,v);
 if(!k.includes('{'))continue;
 /** @type {string[]} */
 const names=[];const src=k.replace(/[.*+?^$()|[\]\\]/g,'\\$&').replace(/\{(\w+)\}/g,(_,n)=>{names.push(n);return '(.+?)';});
 rx.push({re:new RegExp(`^${src}$`),names,out:v});
}
export function detectLang(){
 try{const q=new URLSearchParams(location.search).get('lang');if(q==='es'||q==='en')return q;}catch{}
 try{const s=localStorage.getItem('welcome.lang');if(s==='es'||s==='en')return s;}catch{}
 for(const l of (typeof navigator==='undefined'?['en']:navigator.languages?.length?navigator.languages:[navigator.language||'en'])){const p=String(l).toLowerCase().slice(0,2);
   if(p==='es'||p==='en')return p;}
 return 'en';
}
export const lang=detectLang();
/**
 * @param {any} s the text to translate; anything that is not a string is returned as it is
 * @param {Record<string, any>} [vars] values for {name} placeholders
 * @returns {any}
 */
export function t(s,vars){
 if(typeof s!=='string')return s;
 let out=s;
 if(lang==='es'){
  const e=exact.get(s);
  if(e!==undefined)out=e;
  else for(const r of rx){const m=r.re.exec(s);
    if(m){const v=Object.fromEntries(r.names.map((n,i)=>[n,/^[whn]$/.test(n)?countText(t(m[i+1]),lang):t(m[i+1])]));out=r.out.replace(/\{(\w+)\}/g,(_,n)=>v[n]);break;}}
 }
 // A whole count of a thousand or more is grouped in the UI language ("1.102" in Spanish, "1,102" in English), so callers pass the number.
 return vars?out.replace(/\{(\w+)\}/g,(_,n)=>{const v=vars[n];if(typeof v==='number'&&Number.isInteger(v)&&Math.abs(v)>=1000)return formatCount(v,lang);return /^[whn]$/.test(n)&&lang==='es'?countText(String(v??''),lang):v??'';}):out;
}
const ATTRS=['title','aria-label','data-tooltip','placeholder'];
/** @type {Set<string|undefined>} */
const SKIP=new Set(['SCRIPT','STYLE','TEXTAREA','CODE']);
/** @param {any} node a DOM text node */
function fixText(node){
 const v=node.nodeValue;if(!v||!v.trim())return;
 const core=v.trim(),out=t(core);
 if(out!==core)node.nodeValue=v.replace(core,()=>out);
}
/** @param {any} el a DOM element */
function fixElement(el){for(const a of ATTRS){const v=el.getAttribute?.(a);if(v){const out=t(v);if(out!==v)el.setAttribute(a,out);}}}
/** @param {any} root a DOM node */
function walk(root){
 if(root.nodeType===3){if(!SKIP.has(root.parentNode?.nodeName))fixText(root);return;}
 if(root.nodeType!==1)return;
 fixElement(root);
 if(SKIP.has(root.nodeName))return;
 for(const n of root.childNodes)walk(n);
}
if(lang==='es'&&typeof document!=='undefined'){
 document.documentElement.lang='es';
 const start=()=>{
  walk(document.body);document.title=t(document.title);
  new MutationObserver(list=>{for(const m of list){
   if(m.type==='characterData'){if(!SKIP.has(m.target.parentNode?.nodeName))fixText(m.target);}
   else if(m.type==='attributes')fixElement(m.target);
   else for(const n of m.addedNodes)walk(n);
  }}).observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:ATTRS});
 };
 if(document.body)start();else addEventListener('DOMContentLoaded',start);
}
/** Saves the language the user picks and reloads, so the whole page is drawn in it. A ?lang= in the address outranks the saved choice, so it is dropped first. */
/** @param {string} code */
export function setLanguage(code){if(code===lang||(code!=='en'&&code!=='es'))return;try{localStorage.setItem('welcome.lang',code);}catch{}try{const u=new URL(location.href);if(u.searchParams.has('lang')){u.searchParams.delete('lang');history.replaceState(history.state,'',u.pathname+u.search+u.hash);}}catch{}location.reload();}
