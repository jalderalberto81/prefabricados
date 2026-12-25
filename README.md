# Prefabricados: diseñador de casas con losetas

Programa libre para diseñar, presupuestar y planificar casas en Nicaragua. El mismo plano se puede construir con **columnas y losetas prefabricadas**, **bloque confinado** o **concreto colado en sitio**, y el programa compara cuánto cuesta cada uno.

Trae un catálogo de **16 modelos de 50 a 200 m²**, de 2 a 5 dormitorios, con baños, cocina, muebles e instalaciones.

Dibujas la casa una vez y el programa saca:
- el **juego de planos** para el permiso,
- la **lista de piezas** para el pedido,
- el **presupuesto**,
- el **cronograma de obra**,
- la **cotización para el cliente** con tu logo,
- y el **modelo BIM para Revit**.

Se instala en tu Mac o en tu servidor local con **Docker**, y funciona sin internet.

![Plano](docs/plano.jpg)

![Catálogo de modelos](docs/catalogo.jpg)

## Instalar con Docker

**Requisito:** tener [Docker Desktop](https://www.docker.com/products/docker-desktop/) instalado y abierto en la Mac (o Docker en tu servidor).

```bash
git clone https://github.com/jalderalberto81/prefabricados.git
cd prefabricados
./iniciar.sh          # o: docker compose up -d --build
```

Abre **http://localhost:8080**. Desde otra computadora de tu red, entra con `http://IP-DEL-SERVIDOR:8080`.

| Acción | Comando |
|---|---|
| Actualizar | `git pull && ./iniciar.sh` |
| Detener | `./detener.sh` |
| Ver el registro | `docker compose logs -f` |
| Cambiar el puerto | En `docker-compose.yml`, cambia `"8080:8080"` por `"9000:8080"` |

**Sin Docker:** con Node.js 18 o más nuevo, corre `node server/server.js`.

### Usuarios y contraseña

La primera vez que abres la app te pide **crear el usuario administrador**. Luego, en el ícono de usuario (arriba a la derecha), el administrador puede agregar más usuarios (por ejemplo, el maestro de obra) y cambiar contraseñas. Las contraseñas se guardan cifradas (scrypt) y la sesión dura 30 días. Después de 5 intentos fallidos se bloquea 5 minutos. Al cerrar sesión se cierran todas las sesiones de esa cuenta.

> **Importante:** quien abre la app por primera vez crea el administrador. Hazlo tú antes de dejar la app al alcance de otras personas en tu red, y recuerda que todos los usuarios que agregues pueden ver y cambiar todos los proyectos y precios.

Si solo tú usas la app en tu Mac y no quieres contraseña, pon `AUTH=off` en `docker-compose.yml`.

### Tus datos

Todo queda en la carpeta **`datos/`**:

| Archivo o carpeta | Qué guarda |
|---|---|
| `proyectos/` | Tus casas |
| `respaldos/` | Copia automática cada hora, y de todo lo que borres |
| `respaldos/diario/` | Un respaldo completo por día (se guardan los últimos 14) |
| `versiones/` | Las versiones que guardas de cada proyecto |
| `precios.json` · `precios_historial.json` | Tus precios por defecto y quién los cambió y cuándo |
| `empresa.json` | Nombre, teléfono y logo de tu empresa |
| `usuarios.json` | Usuarios (contraseñas cifradas) |

Respaldos:
- **Automático diario:** el servidor copia todo una vez al día. Con `BACKUP_DIR` también lo copia a otro disco (ver `docker-compose.yml`).
- **Manual:** ícono de usuario → *Descargar respaldo de todo* te baja un solo archivo `.json`; *Restaurar un respaldo* lo vuelve a cargar (en esta u otra computadora).

## Qué hace

| Pestaña | Qué tiene |
|---|---|
| **Plano** | Editor profesional. Hay dos vistas: *Arquitectónico* (paredes grises) y *Piezas* (cada loseta con su color). Tiene guías inteligentes, imán a las esquinas, selección múltiple, copiar y pegar, espejo, rotar, muebles, terrazas, lote con retiros, muro perimetral, cotas y notas manuales, puntos eléctricos y sanitarios editables (botón ⚡) y vista dividida 2D + 3D. |
| **3D** | Vista realista con sombras, texturas de concreto y zinc, y cielo. Puedes ocultar el techo, hacer un recorrido a pie (W A S D) y sacar una captura en imagen. |
| **Planos** | Hasta 16 láminas con ejes, cotas, simbología y cajetín, listas para imprimir (ver lista abajo). Un clic las agranda. |
| **Presupuesto** | Precios editables en C$ y US$, barra de costos por rubro, precios por defecto, importar precios desde Excel (.csv), historial de cambios de precio, utilidad del constructor y exportación a Excel. |
| **Obra** | Tres partes: **Cronograma** (Gantt y flujo de pagos), **Control de gastos y avance** (anotas lo que pagas y el % de cada etapa; calcula el costo final proyectado y la curva S) y **Lista de compras** por proveedor (PDF, o pedido directo por WhatsApp). |
| **Revisión** | Auditoría automática de arquitectura, estructura, instalaciones y terreno (tamaños mínimos, ventilación, distancia entre columnas, muros largos sin arriostrar, pendiente del techo, cerchas, zona sísmica…). |
| **Piezas** | El pedido para Concretera Total: losetas por medida, columnas y peso. |

**Las hojas de planos** (G-0, P-1, D-1 y R-1 salen solo en el PDF):

| Hoja | Plano |
|---|---|
| G-0 | Portada con la fachada, datos e índice |
| A-0 | Conjunto (si hay lote o terraza) |
| A-1 | Planta arquitectónica |
| A-2 | Elevaciones (fachadas) |
| A-3 | Corte |
| A-4 | Planta de techos: caídas, limatesas, limahoyas y bajantes |
| A-5 | Modulación de losetas (solo en sistema de losetas) |
| E-1 | Fundaciones (cimiento corrido y detalle CC-1) |
| E-2 | Detalles constructivos y cuadro de acabados |
| E-3 | Planta de viga corona, con su sección y alturas |
| E-4 | Estructura de techo: vigas, medias vigas, limatesas, perlines y lista de piezas |
| E-5 | Detalles de techo (cuando no caben en la E-4) |
| IE-1 | Iluminación y apagadores |
| IE-2 | Tomacorrientes |
| IE-3 | Diagrama unifilar y cuadro de cargas |
| IH-1 | Agua potable y aguas negras, con cajas de registro y pendientes |
| C-1 | Cronograma |
| P-1 / D-1 | Presupuesto y desglose |
| R-1 | Memoria de revisión técnica |

![3D](docs/vista3d.jpg)

![3D sin techo](docs/interior.jpg)

![Presupuesto](docs/presupuesto.jpg)

### Exportar (botón azul **Exportar**)

- **Juego de planos en PDF**, a escala, en carta, tabloide (11×17") o 24×36".
- **Cotización para el cliente en PDF**, con:
  - tu logo y una imagen 3D de la casa,
  - el plano y el desglose por rubro,
  - la forma de pago sugerida y espacio para las firmas.
- **AutoCAD (.dxf)**, con todas las hojas y capas separadas.
- **Revit / BIM (.ifc)**, en formato IFC4. Lleva columnas, muros de losetas, puertas, ventanas, piso, zapatas, techo, terrazas, muebles y cuartos.
- **Excel (.csv)** con el presupuesto.
- **Versiones del proyecto:** guarda «Propuesta 1», «Propuesta 2»…, compáralas y vuelve a cualquiera.
- **Imagen 3D (.png)**.

![Obra](docs/obra.jpg)

![Revisión técnica](docs/revision.jpg)

## Atajos de teclado

| Tecla | Acción |
|---|---|
| `S` | Seleccionar. `Shift`+clic agrega a la selección; arrastra en un espacio vacío para seleccionar varios. |
| `M` | Muro. Escribe el largo (ej. `3.5`) y presiona `Enter`. |
| `R` | Cuarto de 4 muros |
| `P` / `V` / `A` | Puerta / Ventana / Vano |
| `N` | Nombre de cuarto |
| `U` | Muebles (`.` para girarlos) |
| `T` | Terraza o porche con techo |
| `L` | Lote o terreno (los retiros se ajustan en Propiedades) |
| `C` | Cota manual |
| `X` | Texto o nota |
| `E` | Punto eléctrico o sanitario (luz, toma, inodoro…) |
| `B` | Borrar |
| `Supr` | Borrar lo seleccionado |
| Flechas | Mover lo seleccionado 25 cm |
| `⌘C` / `⌘V` / `⌘D` / `⌘A` | Copiar / Pegar / Duplicar / Seleccionar todo |
| `⌘Z` / `⌘⇧Z` / `⌘S` | Deshacer / Rehacer / Guardar |
| `Espacio` + arrastrar | Mover la vista |
| Rueda o trackpad | Acercar y alejar |
| `F` | Ver todo el plano |

## El sistema constructivo (como se hace en el mercado)

El programa sigue la forma estándar del sistema de columnas y losetas que se usa en Nicaragua, Costa Rica y El Salvador:

- **Fundación:** cimiento corrido de 40 × 30 cm bajo todas las paredes (4 varillas de 3/8" y estribos de 1/4" a cada 20 cm), con un dado de concreto que abraza cada columna. Desplante mínimo de 0.50 m bajo el terreno.
- **Columnas:** el programa escoge solo la de 3.30 m o la de 3.80 m para que queden enterradas al menos 0.55 m. En este sistema la columna es la pieza crítica, por eso nunca quedan a más de 2 m.
- **Solera (viga corona):** perfil C 6"×2" chapa 14 soldado a cada columna, o de concreto 15 × 15 cm. Amarra las paredes arriba.
- **Culatas:** si caben con columnas de 3.80 m se hacen de losetas cortadas; si no, de lámina sobre marco de perlín, y la revisión sugiere techo a **cuatro aguas** (sin culatas, mejor contra viento).
- **Anclajes:** varilla doblada columna-solera y angulares con perno en cada viga o cercha.

Fuentes: ensayos del LanammeUCR (Universidad de Costa Rica) y el manual del sistema bloque-panel (JICA / El Salvador).

## Los tres sistemas de paredes

El mismo plano se puede construir de tres formas. Se elige en el selector **Sistema** de la barra de arriba (también está en Planos, en Presupuesto y en Ajustes); al cambiarlo cambian el presupuesto, el juego de planos (fundaciones, detalles de pared y viga corona propios de cada sistema), el 3D, el cronograma y la lista de compras.

| Sistema | Pared | Viga corona (pared de 3.00 m) |
|---|---|---|
| **Columnas y losetas** | Piezas prefabricadas de Concretera Total | Metálica, de +3.00 a +3.15 m |
| **Bloque confinado** | Bloque de 6", columnas de 15×15 cm cada 3 m como máximo y tres vigas | Concreto 15×20 cm, de +3.00 a +3.20 m |
| **Concreto colado en sitio** | 10 cm con malla, formaleta alquilada o de madera y concreto premezclado | Dentro de la pared, de +2.80 a +3.00 m |

Cada uno tiene tres acabados:

- **Obra gris:** estructura, techo, piso de concreto, puertas, ventanas, luz y agua.
- **Económica:** agrega repello, pintura, y baño y cocina funcionando.
- **Llave en mano:** agrega cerámica, cielo, verjas, mueble de cocina, tanque, canales y acera.

El concreto premezclado, la bomba y el alquiler de la formaleta no tienen precio público en Nicaragua. Los valores del programa son estimados: pide cotización y cámbialos en Presupuesto.

## Cómo calcula

- **Losetas:** cada pared se divide en las losetas del catálogo de Concretera Total (2.00, 1.75, 1.50, 1.25, 1.00, 0.75 y 0.50 m, de 0.50 m de alto), y el programa avisa si una medida no cuadra.
- **Fundaciones:**
  - zapata de 0.60 × 0.60 m por columna,
  - viga de amarre de 0.20 × 0.25 m,
  - concreto convertido a bolsas de cemento, arena, piedrín y varillas.
- **Techo:**
  - a una, dos o cuatro aguas, con perlines 2"×4" cada 0.90 m, vigas dobles de 2"×4" o 2"×6" según el claro, zinc cal. 26, cumbrera y tornillos;
  - las casas en L, T o U se dividen en cuerpos rectangulares, cada uno con su techo, y se calculan las limahoyas;
  - a cuatro aguas lleva limatesas dobles de 2"×6" y medias vigas hasta la cumbrera;
  - cada viga se apoya con parales en las paredes que cruza; si el claro libre pasa de 6 m usa cerchas (armaduras) de perlín;
  - las terrazas llevan su propio techo de una agua y sus postes.
- **Instalaciones:**
  - luces, tomas, GFCI y circuitos según el tipo de cuarto;
  - una sola tubería principal de agua, con ramal y llave de paso por cuarto;
  - un solo colector de aguas negras de 4" con pendiente del 2 % y cajas de registro en cada cambio de dirección.
- **Costos:**
  - presupuesto llave en mano por secciones (fundaciones, paredes, techo, piso, electricidad, agua, baños, cocina, repello, cielo, puertas…), en córdobas y dólares;
  - precios publicados por SINSA, Ferretería Jenny, El Halcón y El Constructor (Rivas), cada uno con su fuente, que puedes editar;
  - mano de obra por rubro (por m², metro, punto o unidad), estimada, e imprevistos al 5 %;
  - partidas opcionales: cielo, repello, verjas, aislante, canales, acera, tanque, mueble de cocina, realce de paredes, fosa séptica, muro perimetral, permisos, estudio de suelo y utilidad.
- **Medidas estándar:** dormitorio de 3.00 × 3.00 m o más (9 m²), principal de 10.5 m² o más con 3.00 m de lado, baño completo de 1.50 × 2.00 m o más.
- **Puertas de medida comercial:** solo se usan las hojas que se venden (0.70, 0.80, 0.90 y 1.00 m), cada una con su marco. En losetas, con columnas de 13 cm y vanos en módulos de 0.25 m, calzan justas dos: vano de 1.00 m → hoja de 0.80 m (dormitorios, baños y patio) y vano de 1.25 m → hoja de 1.00 m (entrada principal). En bloque y concreto el boquete se deja a la medida de la hoja más su marco. El cuadro de puertas del plano lo detalla, y Revisión avisa si un vano no calza con ninguna.
- **Medidas mínimas:** cada tipo de cuarto tiene un ancho y un área mínimos; al ampliar se corre la sección completa, sin dejar huecos ni achicar otro cuarto por debajo de su mínimo.
- **Puertas y ventanas:** el giro de cada puerta se elige para no chocar con muebles ni otras puertas, y las ventanas de baño quedan altas.
- **Precios estimados:** losetas, columnas y flete traen un precio estimado (marcado con ≈ en naranja) para que el total no salga engañosamente bajo. Cámbialos por tu cotización.
- **Partidas de clima y servicios:** aislante bajo el zinc, canales y bajantes, acera perimetral, tanque o cisterna, estudio de suelo y conexiones de agua y luz.
- **Cronograma:** los días salen de las cantidades de obra y del tamaño de la cuadrilla, contando lunes a sábado como días hábiles.

> ⚠️ Los planos son un **borrador**. Para el permiso, los planos de fundaciones (E), eléctrico (IE) e hidrosanitario (IH) deben ir firmados por un ingeniero o arquitecto colegiado. Las losetas y columnas no tienen precio público: pide cotización a Concretera Total, por WhatsApp al +505 8851-5019.

## Lo que el sistema NO hace, y por qué

- **Paredes en diagonal o curvas:** las columnas de Concretera Total tienen las ranuras a 90° y 180°. Una loseta en ángulo no entra en la ranura; habría que fabricar columnas especiales.
- **Dos personas editando el mismo proyecto:** si otra persona guardó mientras lo tenías abierto, el programa te avisa en vez de borrar su trabajo.
- **Casas de dos pisos:** las columnas miden 3.30 o 3.80 m y las losetas no están diseñadas para cargar una losa de entrepiso. Una segunda planta necesita columnas y vigas de concreto reforzado diseñadas por un ingeniero estructural.

## Archivos del proyecto

| Archivo | Qué contiene |
|---|---|
| `server/server.js` | Servidor local sin dependencias: proyectos, precios, empresa y respaldos |
| `js/catalogo.js` | Medidas y pesos de Concretera Total, y valores por defecto |
| `js/modelo.js` | Muros → losetas → columnas → piezas |
| `js/editor2d.js`, `js/edicion.js` | Editor del plano: guías, selección, mover, espejo, rotar, copiar |
| `js/ambientes.js` | Detecta los cuartos y sus áreas |
| `js/instalaciones.js` | Reglas eléctricas e hidrosanitarias |
| `js/exterior.js` | Terrazas y lote |
| `js/muebles.js`, `js/amueblar.js` | Catálogo de muebles y equipamiento automático |
| `js/alinear.js`, `js/ampliar.js`, `js/minimos.js` | Alineación a losetas, ampliación por secciones y medidas mínimas |
| `js/puertas.js` | Sentido de giro de las puertas y choques |
| `js/cantidades.js`, `js/precios.js` | Cantidades de obra y presupuesto |
| `js/cronograma.js` | Cronograma y flujo de pagos |
| `js/techo.js`, `js/armadotecho.js` | Forma del techo y sus piezas (vigas, limatesas, perlines) |
| `js/redes.js` | Trazado de las tuberías de agua y drenaje |
| `js/dibujo.js`, `js/laminas.js`, `js/planos.js`, `js/render.js` | Juego de planos en pantalla, PDF y DXF |
| `js/cotizacion.js` | Cotización en PDF |
| `js/ifc.js` | Modelo BIM IFC4 |
| `js/vista3d.js`, `js/muebles3d.js` | Vista 3D (three.js) y forma de cada mueble |
| `js/preparar.js` | Deja listo cualquier proyecto (viejo, importado o dañado) antes de calcular |
| `js/sistemas.js` | Losetas, bloque y concreto colado: medidas, viga corona, cantidades y acabados |
| `vendor/` | three.js, jsPDF e íconos Lucide incluidos |
| `ejemplos/plantillas.json` | Catálogo de 16 modelos de 50 a 200 m² (se genera con `node herramientas/plantillas.mjs`) |
| `tests/` | Pruebas (`npm test`) |

## Pruebas

`npm test` corre todas las pruebas (modelo, catálogo, casos límite, alineación, techo, tuberías, planos, 3D y servidor) en cerca de un minuto. No hay que instalar nada.

## Precios

Los precios son de referencia, de diciembre de 2026 y en córdobas. Los de tienda llevan su fuente. Las losetas, las columnas, el premezclado, la formaleta y **toda la mano de obra** son estimados. Antes de construir o de cotizarle a alguien, pide precios actuales y cámbialos en **Presupuesto**.

## Aviso

Es una herramienta de apoyo, sin garantía. No reemplaza a un ingeniero o arquitecto: los planos, las fundaciones y el hierro los debe revisar y firmar un profesional. El proyecto es independiente y no pertenece a Concretera Total ni a las tiendas y marcas que menciona.

## Licencia

[MIT](LICENSE): puedes usarlo, cambiarlo y compartirlo libremente, dejando el aviso de autor. Incluye three.js, jsPDF y los íconos de Lucide, cada uno con su propia licencia en `vendor/`.
