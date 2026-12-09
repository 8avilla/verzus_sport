# Plan de pruebas exhaustivo: CRUD de productos

Complementa a `PLAN-productos.md` (pantalla completa) y a `productos.spec.ts` (72 pruebas ya en verde). Este plan organiza todo por operación (Crear, Leer, Actualizar, Eliminar), marca qué ya está cubierto (✅), qué falta (🆕) y qué decisiones de producto hacen falta antes (⚠️).

Entorno: copia `maro_test`, servidor en :3091, datos `TEST …`. Nunca producción. Archivo previsto para lo nuevo: `e2e/productos-crud.spec.ts`.

Superficies bajo prueba: UI (`/admin/productos`, `/nuevo`, `/[id]`), API (`/api/productos`, `/api/productos/[id]`, `/api/upload`, `/api/rotate`, `/api/admin/reorder`), tienda pública (`/`, `/producto/[id]`), pedidos que referencian productos (`lib/stock.ts`).

## Modelo de datos que se debe verificar en cada operación
`name` (3–100), `category` (slug existente), `price` (>0), `purchaseCost` (null o ≥0), `description` (≤300), `images` (≥1, strings), `variantGroups` [{name, options[]}], `active`, `freeShipping`, `soldOut`, `lastUnits`, `showPopup`+`popupImage`, `stockTracked`+`stock` (entero ≥0 o null), `position`, `createdAt`, `updatedAt`.

---

## C · CREAR

### C1. Camino feliz
| # | Caso | Estado |
|---|---|---|
| C1.1 | Todos los campos por UI; el documento guarda tipos correctos (`price` number, fechas Date, `variantGroups` array) | ✅ B4 |
| C1.2 | Mínimo viable (nombre, categoría, precio, 1 imagen) | ✅ B4 |
| C1.3 | Crear por API con sesión: 201 + `{id}`; el id existe en la base | ✅ B10/B11 |
| C1.4 | El producto nuevo aparece **primero** en el admin y en la tienda (no tiene `position`; verificar dónde cae respecto a los demás) | 🆕 |
| C1.5 | Tras crear, la tienda lo muestra sin esperar los 300 s de caché | ✅ B11 |
| C1.6 | Tras crear, `/producto/[id]` responde 200 con título, precio, imágenes y metadatos OpenGraph correctos | 🆕 |
| C1.7 | Toast de éxito y redirección a la lista | ✅ B4 |

### C2. Validación (UI y servidor deben coincidir)
| # | Caso | Estado |
|---|---|---|
| C2.1 | Cada campo obligatorio vacío: error visible, ninguna petición | ✅ B4 |
| C2.2 | Nombre: 0, 2, 3, 100, 101 caracteres; solo espacios; con espacios al borde (¿se recortan al guardar?) | ✅ parcial → 🆕 recorte |
| C2.3 | Nombre con tildes, ñ, emojis, comillas, `<script>`, unicode raro (RTL, ceros de ancho) | ✅ XSS → 🆕 unicode/emoji |
| C2.4 | Precio: 0, negativo, decimal, texto, `1e3`, 1, 99.999.999, `Infinity`, `NaN` | ✅ parcial → 🆕 notación científica y extremos |
| C2.5 | Costo de compra: vacío, 0, negativo, decimal, mayor que el precio (margen negativo: ¿se avisa?) | ✅ parcial → 🆕 margen negativo |
| C2.6 | Descripción: 0, 300, 301, saltos de línea, HTML | ✅ parcial → 🆕 saltos de línea se conservan |
| C2.7 | Categoría inexistente enviada por API (slug que no está en `categories`) | 🆕 ⚠️ hoy se acepta |
| C2.8 | Imágenes: 1, 10, 50; URL no http(s); URL externa ajena a Azure; duplicadas | 🆕 ⚠️ definir límites |
| C2.9 | Variantes: límites de grupos y de opciones, nombres largos, opciones con comas/espacios | ✅ parcial → 🆕 límites |
| C2.10 | Stock: negativo, decimal (se trunca), muy grande, con `stockTracked=false` | ✅ parcial → 🆕 decimales/gigantes |
| C2.11 | Servidor: mismos casos inválidos devuelven 400 con mensaje | ✅ B10 |
| C2.12 | Cuerpo JSON inválido/vacío, `Content-Type` incorrecto, array en vez de objeto | ✅ parcial → 🆕 array/otro tipo |

### C3. Duplicados y concurrencia
| # | Caso | Estado |
|---|---|---|
| C3.1 | Mismo nombre dos veces: ¿se permite? (hoy sí) | 🆕 ⚠️ decidir regla |
| C3.2 | Doble clic en "Crear producto" no crea dos | ✅ B4 |
| C3.3 | Dos peticiones POST simultáneas con el mismo nombre | 🆕 |
| C3.4 | Recargar la página a mitad del formulario descarta el borrador (comportamiento esperado) | 🆕 |

### C4. Errores y recuperación
| # | Caso | Estado |
|---|---|---|
| C4.1 | API devuelve 500: aviso, se conserva lo escrito, reintento OK | ✅ B4 |
| C4.2 | Red caída durante el guardado | 🆕 |
| C4.3 | Sesión caducada durante la creación (401): mensaje claro, no se pierde lo escrito | 🆕 |
| C4.4 | Falla la subida de una imagen en medio de varias | ✅ B6 |
| C4.5 | Categorías no cargan: formulario usable, error claro | ✅ B4 |

### C5. Seguridad al crear
| # | Caso | Estado |
|---|---|---|
| C5.1 | Anónimo: 401 | ✅ B10 |
| C5.2 | Campos extra (`_id`, `id`, `isAdmin`, `createdAt`) se ignoran | ✅ B10 |
| C5.3 | Inyección NoSQL en cualquier campo (`{"$ne":1}` como nombre/categoría) | 🆕 |
| C5.4 | Cuerpo de 5 MB (límite de tamaño) | 🆕 ⚠️ definir límite |
| C5.5 | CSRF: petición POST desde otro origen con cookie (comprobar `SameSite`) | 🆕 |

---

## R · LEER

### R1. Lista del admin
| # | Caso | Estado |
|---|---|---|
| R1.1 | Cantidad y orden = base (`position` asc, `createdAt` desc) | ✅ B1 |
| R1.2 | Campos mostrados: nombre, categoría, precio es-CO, imagen, badges Oculto/Agotado | ✅ B1 |
| R1.3 | Búsqueda, categorías, estados, precio, inventario, orden, combinación, limpiar | ✅ B2 |
| R1.4 | Productos con datos faltantes (sin `images`, sin `variantGroups`, sin `active`) no rompen la lista | ✅ parcial → 🆕 documentos legados |
| R1.5 | Rendimiento con 250 productos | ✅ B13 |
| R1.6 | Lista vacía (base sin productos) | 🆕 con base temporal aparte |

### R2. Detalle / formulario de edición
| # | Caso | Estado |
|---|---|---|
| R2.1 | Precarga de todos los campos, incluidos popup, stock, costo | ✅ B8 |
| R2.2 | Id inexistente y mal formado → 404 | ✅ B8 |
| R2.3 | Producto con documento antiguo (campos ausentes) abre sin error | 🆕 |

### R3. API de lectura
| # | Caso | Estado |
|---|---|---|
| R3.1 | `GET /api/productos` devuelve todos, con `id` y sin `_id` | ✅ B9 |
| R3.2 | `GET /api/productos/[id]`: 200 / 404 / 400 | ✅ B9 |
| R3.3 | La lectura pública NO expone `purchaseCost` (costo del proveedor) | 🆕 ⚠️ **hoy sí se expone** a cualquiera |
| R3.4 | `GET` no modifica nada (idempotente) | 🆕 |

### R4. Tienda pública
| # | Caso | Estado |
|---|---|---|
| R4.1 | Ocultos no aparecen; agotado muestra badge; últimas unidades; stock bajo | ✅ B7 |
| R4.2 | `/producto/[id]` de producto oculto o eliminado → 404 | ✅ B11 |
| R4.3 | Ficha pública: selectores de variantes, precio, galería, JSON-LD (`Product`, precio y disponibilidad) | ✅ parcial → 🆕 JSON-LD |
| R4.4 | `availability` del JSON-LD refleja `soldOut` (hoy fijo InStock) | 🆕 ⚠️ posible bug |
| R4.5 | El HTML de la tienda no contiene `purchaseCost` ni campos internos | 🆕 |

---

## U · ACTUALIZAR

### U1. Edición completa (PUT)
| # | Caso | Estado |
|---|---|---|
| U1.1 | Cambiar solo el precio: el resto intacto, `createdAt` igual, `updatedAt` mayor | ✅ B8 |
| U1.2 | Cambiar cada campo por separado (nombre, categoría, costo, descripción, imágenes, variantes, 6 interruptores, stock) y verificar el documento | ✅ parcial → 🆕 uno por uno |
| U1.3 | PUT conserva `position` (la edición no debe mandar el producto al final/inicio) | 🆕 ⚠️ revisar: el formulario no envía `position` |
| U1.4 | PUT conserva campos que el formulario no maneja | 🆕 |
| U1.5 | Vaciar el costo → null | ✅ B8 |
| U1.6 | Desactivar stock control: ¿se conserva el número? (revisar intención) | 🆕 ⚠️ |
| U1.7 | Cambiar de categoría: el producto cambia de filtro | ✅ B8 |
| U1.8 | Cambiar nombre: la tienda actualiza título y metadatos; el id y la URL no cambian | 🆕 |
| U1.9 | Editar sin cambiar nada y guardar: no rompe nada, solo mueve `updatedAt` | 🆕 |
| U1.10 | Ver el cambio en la tienda al instante (invalidación de caché) | ✅ B11 |

### U2. Actualización parcial (PATCH)
| # | Caso | Estado |
|---|---|---|
| U2.1 | `active`, `price` válido/ inválido, `stock` (negativo→0, null, texto→null), `stockTracked` | ✅ B9 |
| U2.2 | Campos no permitidos en PATCH se ignoran (`name`, `images`) | 🆕 |
| U2.3 | PATCH sobre id inexistente: hoy responde 200; debería ser 404 | 🆕 ⚠️ posible bug |
| U2.4 | Cuerpo vacío / JSON inválido → 400 | ✅ parcial |

### U3. Imágenes en edición
| # | Caso | Estado |
|---|---|---|
| U3.1 | Añadir, eliminar con confirmación, mover, rotar | ✅ B6 (en creación) → 🆕 repetir en **edición** y guardar |
| U3.2 | Quitar todas las imágenes: no deja guardar | ✅ parcial |
| U3.3 | Cambiar la principal y ver el cambio en lista y tienda | 🆕 |
| U3.4 | Imágenes huérfanas en Azure tras eliminarlas o reemplazarlas (no se borran) | 🆕 ⚠️ documentar |

### U4. Concurrencia y consistencia
| # | Caso | Estado |
|---|---|---|
| U4.1 | Dos pestañas editan el mismo producto: gana la última, sin corrupción | 🆕 |
| U4.2 | Editar mientras se confirma un pedido que descuenta stock (pérdida de stock por sobrescritura al guardar el formulario) | 🆕 ⚠️ **riesgo real**: el formulario envía `stock` viejo y pisa el descuento |
| U4.3 | Editar un producto que alguien eliminó en otra pestaña → 404 claro, no error silencioso | 🆕 |

### U5. Reordenar
| # | Caso | Estado |
|---|---|---|
| U5.1 | Arrastrar, persistir, reflejar en tienda, error y restaurar | ✅ B3 |
| U5.2 | Dos reordenamientos seguidos rápidos | 🆕 |
| U5.3 | Reordenar con ids repetidos o faltantes en el cuerpo | 🆕 |

### U6. Efecto sobre pedidos existentes
| # | Caso | Estado |
|---|---|---|
| U6.1 | Cambiar precio no altera pedidos existentes | ✅ B8 |
| U6.2 | Renombrar o ocultar un producto no rompe el gestor de pedidos ni los correos de pedidos antiguos | 🆕 |
| U6.3 | Cambiar el control de stock afecta correctamente a futuras confirmaciones | 🆕 |

---

## D · ELIMINAR

⚠️ **Decisión previa:** hoy la UI no tiene botón de eliminar (`DeleteButton` y `ToggleActiveButton` existen sin usarse). Definir: (a) solo ocultar (soft), (b) eliminar definitivo con confirmación, o (c) ambos. Las pruebas D1–D4 se escriben según lo que se decida; D5 ya se puede ejecutar.

### D1. Eliminar por API
| # | Caso | Estado |
|---|---|---|
| D1.1 | `DELETE` elimina; el documento ya no existe; 200 | ✅ B9 |
| D1.2 | Id mal formado → 400; anónimo → 401 | ✅ |
| D1.3 | Id inexistente: hoy 200 (¿debe ser 404?) | 🆕 ⚠️ |
| D1.4 | Idempotencia: borrar dos veces | 🆕 |
| D1.5 | Doble `DELETE` simultáneo | 🆕 |

### D2. Eliminar por UI (si se decide incluirlo)
| # | Caso | Estado |
|---|---|---|
| D2.1 | Botón visible solo en edición; pide confirmación; cancelar no elimina | 🆕 |
| D2.2 | Tras confirmar: toast, vuelve a la lista, la fila desaparece, el contador baja | 🆕 |
| D2.3 | Error del servidor al eliminar: aviso y el producto sigue | 🆕 |
| D2.4 | Doble clic en confirmar | 🆕 |

### D3. Integridad referencial
| # | Caso | Estado |
|---|---|---|
| D3.1 | Eliminar un producto con pedidos: los pedidos siguen mostrando su copia (nombre, precio) | 🆕 |
| D3.2 | Eliminar un producto con un pedido pendiente de confirmar: al confirmar, `decrementStock` no falla ni descuenta otro producto | 🆕 |
| D3.3 | Cliente con el producto en el carrito (localStorage) y el producto eliminado u oculto: el checkout lo rechaza o avisa | 🆕 ⚠️ |
| D3.4 | Eliminar una **categoría** con productos: los productos quedan con slug huérfano (hoy no se bloquea) | 🆕 ⚠️ |

### D4. Efectos en la tienda
| # | Caso | Estado |
|---|---|---|
| D4.1 | Desaparece de portada y `/producto/[id]` → 404 al instante | ✅ B11 |
| D4.2 | Sitemap / búsqueda / URLs antiguas: 404 correcto, sin error 500 | 🆕 |

### D5. Ocultar (baja lógica)
| # | Caso | Estado |
|---|---|---|
| D5.1 | Interruptor "Visible en la tienda" oculta y vuelve a mostrar | ✅ B7/B11 |
| D5.2 | Oculto sigue visible en admin con badge y atenuado | ✅ B1 |
| D5.3 | Oculto no se puede añadir al carrito ni comprar aunque se conozca el id (checkout por API) | 🆕 ⚠️ |

---

## X · Transversales

### X1. Flujo de ciclo de vida completo (una sola prueba larga)
Crear por UI → ver en lista y tienda → editar precio, stock y variantes → hacer un pedido con ese producto → confirmarlo (stock baja) → verificar la lista de admin → ocultar → verificar tienda → eliminar → verificar pedido histórico intacto → verificar tienda 404. 🆕

### X2. Autorización por rol
Rol `editor` vs `admin`: ¿puede un editor crear/editar/eliminar? (hoy cualquier sesión válida puede). 🆕 ⚠️ definir política.

### X3. Auditoría / trazabilidad
No hay registro de quién cambió qué ni cuándo. Verificar al menos que `updatedAt` cambia; proponer `updatedBy`. 🆕 ⚠️

### X4. Rendimiento y estabilidad
Crear 50 productos seguidos por API; lista con 500; tiempo de carga y de filtrado; memoria estable. ✅ parcial B13 → 🆕 escalar a 500

### X5. Responsive y accesibilidad
✅ B12 (375/800/1400, aria-label, alt, consola). 🆕 contraste y orden de foco en el formulario; etiquetas `label for` asociadas a inputs.

### X6. Producción (solo lectura y manual)
No se automatiza contra producción. Checklist manual tras cada despliegue, con un producto temporal "ZZ-PRUEBA" que se elimina al final: crear, aparece en la tienda, editar precio, ocultar, eliminar. Verificar imágenes en la tienda (sin esperas de 60 s tras el arreglo de nginx).

---

## Hallazgos potenciales a confirmar (resumen)
1. 🔴 `GET /api/productos` y `/api/productos/[id]` **exponen `purchaseCost`** (costo del proveedor) a cualquiera. Debe filtrarse en la lectura pública.
2. 🔴 Editar un producto desde el formulario **sobrescribe `stock`** con el valor que tenía al abrirlo: si entra un pedido mientras se edita, se pierde el descuento (U4.2). Solución: no enviar `stock` si no cambió, o actualizarlo con `$inc`.
3. 🟠 El JSON-LD de la ficha siempre dice `InStock` aunque el producto esté agotado (R4.4).
4. 🟠 `PATCH` y `DELETE` sobre un id inexistente responden 200 (D1.3, U2.3).
5. 🟠 Un producto oculto o eliminado puede seguir en el carrito de un cliente (D3.3, D5.3).
6. 🟡 Categoría inexistente aceptada al crear (C2.7); eliminar categoría deja productos huérfanos (D3.4).
7. 🟡 No hay botón de eliminar en el admin (decisión de producto).
8. 🟡 Imágenes huérfanas en Azure (U3.4).

## Estimación y orden
- Ya cubierto: ~75 % de los casos "felices" y de seguridad básica.
- Nuevo: ~55 pruebas automáticas en `productos-crud.spec.ts` (C ≈ 15, R ≈ 8, U ≈ 18, D ≈ 10, X ≈ 4) + checklist manual de producción.
- Orden: decisiones ⚠️ → R3.3 y U4.2 (los dos de más riesgo) → C → U → D → X1 (ciclo completo) → X4/X5.
- Criterio de salida: todo en verde en la copia de la base; cero errores de consola; `tsc` limpio; producción sin datos de prueba al terminar.
