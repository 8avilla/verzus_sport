# Plan de pruebas: `/admin/productos` (lista, nuevo, editar)

Entorno: copia de la base `maro_test`, servidor en :3091, datos sembrados con prefijo `TEST `. Nunca producción.
Archivos bajo prueba: `app/admin/productos/*`, `components/admin/ProductForm.tsx`, `app/api/productos/**`, `app/api/upload`, `app/api/rotate`, `app/api/admin/reorder`, `lib/store-data.ts` (caché de la tienda).

## 0. Preparación
| # | Tarea |
|---|---|
| 0.1 | Ampliar `seed-test-data.mjs` con productos `TEST *`: activo con 2 grupos de variantes; oculto; agotado (`soldOut`); con stock controlado (stock 3 y stock 0); `lastUnits`; envío gratis; con popup; sin imágenes; precio extremo (1 y 99.999.999); y 1 categoría `TEST-cat`. |
| 0.2 | Azure está desactivado en el servidor de pruebas: interceptar `/api/upload` y `/api/rotate` con `page.route` (devuelven URL de imagen local) y, aparte, probar los endpoints reales con sharp mockeando solo `uploadBlob`. |
| 0.3 | Fixtures: `test-assets/` con PNG, JPG, WEBP, GIF, un PDF/TXT (inválido) y una imagen grande (>5 MB, 4000 px). |
| 0.4 | `data-testid` en lista (fila, filtros, buscador, conteo) y formulario (campos, toggles, errores, miniaturas). |

## B1. Acceso y carga de la lista
1. Sin cookie `admin_session` → redirige a `/admin/login`; con cookie inválida → también.
2. Con sesión: carga sin errores ni warnings de consola; título "Productos"; botón "+ Nuevo producto" enlaza a `/nuevo`.
3. Cantidad de filas = productos en la base; contador "N productos · arrastra ⠿ para reordenar".
4. Orden inicial = `position` ascendente, luego `createdAt` descendente.
5. Base sin productos → estado vacío con enlace "Crear el primero" (usar base vacía temporal o mock de la página).
6. Fila muestra: imagen (o placeholder sin imagen), nombre, categoría, precio con formato `es-CO`, badges "Oculto" y "Agotado" correctos, y fila atenuada si está oculta.

## B2. Filtros y búsqueda
1. Chips de categoría: "Todas" + una por categoría; filtrar deja solo esa categoría.
2. Chips de estado: Todos / Activos / Ocultos / Agotados devuelven los conjuntos correctos (un producto sin campo `active` cuenta como activo).
3. Buscador por nombre: coincidencia parcial, sin distinguir mayúsculas, con tildes y espacios al borde; sin resultados → "Sin productos con estos filtros".
4. Filtros avanzados (abrir/cerrar panel): orden por nombre A-Z/Z-A, precio asc/desc, stock asc (sin control de stock al final); rango de precio solo mín, solo máx, ambos, mín > máx (vacío), valores iguales (incluyente).
5. Inventario: "Con control de stock" y "Bajo stock (≤ 5)" (stock 0, 5 y 6 como bordes; `stock null` excluido).
6. Combinación categoría + estado + búsqueda + precio + stock; el contador muestra "X de N productos".
7. "Limpiar filtros" restaura todo y reaparece el texto de reordenar; el botón solo aparece con filtros activos.

## B3. Reordenar (drag & drop)
1. Arrastrar fila 3 a la posición 1: orden en pantalla cambia y `POST /api/admin/reorder` envía `{collection:'products', ids}` completo.
2. Recargar la página: el orden persiste (`position` en base).
3. La tienda pública (`/`) refleja el nuevo orden (verifica invalidación de caché).
4. Con cualquier filtro activo o con orden distinto a "Manual", las filas no son arrastrables.
5. Soltar sobre la misma fila o fuera de la lista: no hay petición.
6. Fallo de red / 500 en reorder: se muestra "No se pudo guardar el orden" y se restaura el orden anterior.
7. API: colección no permitida → 400; `ids` ausente → 400; id inexistente o mal formado (hoy puede lanzar 500: documentar).

## B4. Crear producto (`/admin/productos/nuevo`)
1. Camino feliz con todos los campos: se guarda, toast "Producto guardado correctamente", vuelve a la lista y el producto aparece; documento en base con tipos correctos (`price` número, `purchaseCost` número o null, `variantGroups` array, fechas).
2. Producto mínimo (nombre, categoría, precio, 1 imagen); descripción vacía permitida.
3. Cada campo obligatorio vacío: mensaje de error tras tocar el campo o tras intentar enviar; no se hace petición.
4. Límites: nombre de 2, 3, 100 y 101 caracteres; descripción en el máximo y +1; precio 0, negativo, decimal, texto, 1 y valor muy grande; costo de compra vacío, 0, negativo, decimal.
5. Sin imágenes → "Agrega al menos una imagen".
6. Categorías: el selector carga de `/api/categorias`; si la carga falla, el formulario no se rompe.
7. Botón "Guardar" deshabilitado mientras guarda o sube; doble clic rápido no crea dos productos.
8. Fallo de API (500/red) → muestra "Error guardando producto" y deja reintentar sin perder lo escrito.
9. "Cancelar" vuelve a la lista sin guardar; recarga a mitad de formulario descarta el borrador (confirmar comportamiento esperado).

## B5. Variantes
1. Agregar grupo con opciones "S, M, L" → se guarda `{name, options:['S','M','L']}`.
2. Espacios extra y comas dobles se limpian; opciones repetidas ("M, m") se advierten y se deduplican al guardar.
3. Errores: opciones sin nombre de grupo; nombre sin opciones; nombre de grupo duplicado (sin distinguir mayúsculas); bloquea el envío.
4. Quitar un grupo; varios grupos; grupo vacío (sin nombre ni opciones) se ignora al guardar.
5. Editar producto con variantes: se precargan como texto "S, M, L".
6. La tienda muestra los selectores de variante del producto y exige elegirlos para comprar.

## B6. Imágenes
1. Subir 1 y varias a la vez (miniaturas, estado "subiendo", input se limpia); formatos aceptados: JPG, PNG, WEBP, GIF.
2. Archivo no permitido (TXT/PDF) → "Tipo de archivo no permitido" (400) y no se agrega.
3. Archivo grande: la API reduce a máx. 1200 px de ancho y convierte a WebP (probar con sharp real, verificar dimensiones y tipo).
4. Subida con servidor caído (500 sin JSON) → mensaje genérico; ya subidas no se pierden.
5. Eliminar imagen: diálogo de confirmación; cancelar no elimina; aceptar quita solo esa.
6. Mover izquierda/derecha cambia el orden; la primera es la principal (lista y tienda).
7. Rotar izquierda/derecha: llama a `/api/rotate` y reemplaza la URL; error 400 con dirección inválida; error 502 si la URL no se descarga.
8. Popup: subir imagen, cambiar, quitar; se guarda `popupImage`.

## B7. Toggles y stock
1. Visible/oculto, envío gratis, agotado, últimas unidades, popup, control de stock: cada toggle cambia el valor y se guarda tal cual.
2. Control de stock activado muestra el campo de cantidad; desactivado lo oculta; stock vacío, 0, negativo, decimal.
3. Efectos en tienda pública: oculto no aparece; agotado se muestra sin poder comprar; "últimas unidades" muestra la etiqueta; envío gratis aplica en el checkout; popup aparece según la configuración.
4. Interacción con pedidos: confirmar un pedido descuenta stock y la lista de productos muestra el nuevo valor (ordenar por stock asc).

## B8. Editar producto (`/admin/productos/[id]`)
1. Precarga correcta de todos los campos (incluye `active` por defecto, costo, popup, stock).
2. Cambiar un campo y guardar: `PUT` solo con ese cambio, resto intacto; `updatedAt` cambia y `createdAt` no.
3. Vaciar el costo de compra → queda null.
4. Id inexistente (ObjectId válido) y mal formado → 404 de Next.
5. Dos pestañas editando el mismo producto: gana la última (documentar, no es error).
6. Cambiar la categoría; el producto se mueve de filtro en la lista.
7. Editar precio y verificar que el pedido ya existente conserva su precio.

## B9. Activar/ocultar y eliminar
Nota: `ToggleActiveButton` y `DeleteButton` existen pero **no se usan** en la lista actual. Verificar con un grep y decidir si se quitan o se reincorporan. Mientras tanto, probar vía API:
1. `PATCH {active:false}` oculta; `PATCH {price:-5}` o `{price:'abc'}` se ignora; `PATCH {stock:-3}` guarda 0; `PATCH {stock:null}` guarda null.
2. `DELETE` elimina; id inexistente responde 200 (documentar); id mal formado → 500.
3. `GET` por id: 200/404.

## B10. API, seguridad y datos
1. **Sin autenticación (hallazgo):** `proxy.ts` solo protege `/admin/*`. `POST/PUT/PATCH/DELETE /api/productos`, `/api/upload`, `/api/rotate` y `/api/admin/reorder` aceptan peticiones anónimas. Test: sin cookie, `POST /api/productos` debería dar 401; hoy da 201. Esperado tras corregir: 401 en todas las escrituras (`GET` público de productos sigue abierto si la tienda lo usa).
2. **SSRF en `/api/rotate`:** hace `fetch(url)` de cualquier URL. Debe aceptar solo URLs del contenedor de Azure.
3. **Mass assignment:** `POST/PUT` guardan `...data` sin lista blanca; un cuerpo con campos extra (`_id`, `stock`, `isAdmin`) se persiste. Test: enviar campos ajenos y verificar que se ignoran (hoy se guardan).
4. Sin validación de servidor: `price` negativo/NaN, nombre vacío o `images` ausente se aceptan por API aunque el formulario los bloquea. Debe validarse también en servidor.
5. JSON inválido o cuerpo vacío → debe dar 400, no 500.
6. Inyección: nombre/descripción con `<script>`, comillas y emojis se guardan y se muestran escapados en admin y tienda.

## B11. Caché y tienda pública
1. Crear, editar, ocultar, eliminar y reordenar: la portada `/` y `/producto/[id]` reflejan el cambio de inmediato (tag `products`), sin esperar los 300 s.
2. `/producto/[id]` de un producto oculto o eliminado → 404 en la tienda.
3. Cambios de categoría invalidan la caché de categorías.

## B12. Responsive y accesibilidad
1. Viewports 375, 800 y 1400 px: sin scroll horizontal; en móvil el precio y "Entrar" quedan en la fila inferior y el grip se oculta.
2. Navegación por teclado: chips, buscador, panel avanzado, formulario y toggles (`aria-label` presentes); foco visible; Enter envía el formulario.
3. Etiquetas de campos asociadas a inputs (hoy son `label` sin `htmlFor`: revisar).
4. `alt` en imágenes de la lista; sin warnings de Next Image en consola.

## B13. Rendimiento (ligero)
1. Lista con ~200 productos sembrados: carga < 2 s en dev/prod build, sin warnings, filtros responden sin lag.
2. Medir tamaño del bundle de `/admin/productos` con `check-bundle` (los presupuestos actuales siguen cumpliéndose).

## Criterios de salida
- 100 % de B1–B9 en verde con la copia de la base; B10–B11 documentan o corrigen los hallazgos.
- Cero errores de consola; `tsc` limpio; producción sin documentos `TEST *` (verificación al final).
- Hallazgos esperados a corregir antes de dar por buena la sección: **B10.1 (autenticación en la API), B10.2 (SSRF), B10.3/B10.4 (validación y lista blanca)**, y los componentes sin uso de B9.

## Orden de ejecución
0 → B1 → B2 → B4/B5/B6/B7 → B8 → B3 → B9 → B10 → B11 → B12/B13. Estimado: ~70 pruebas automáticas con Playwright (`e2e/productos.spec.ts`) más 5 comprobaciones manuales (arrastre real con ratón, subida desde el selector del sistema, tienda en móvil real).
