# Plan de pruebas general del panel de administración (lo que falta por probar)

**Ya probado y por tanto excluido** (ver `e2e/*.spec.ts`): gestor de pedidos v2 (`/admin/pedidos/v2`), CRUD completo de productos (UI, API, imágenes, stock, caché), webhook y sincronización de Bold, firma del checkout, envío de correos de pedido, y los permisos del rol `editor` sobre usuarios/configuración/mantenimiento.

Entorno: copia `maro_test` (servidor :3091, Bold simulado, Mailgun bloqueado), datos con prefijo `TEST`. Nunca producción. Un archivo por módulo: `e2e/admin-<modulo>.spec.ts`.

Leyenda: 🆕 por escribir · ⚠️ requiere decisión o es un hallazgo probable · 🔴 riesgo alto

---

## Mapa de módulos pendientes

| # | Módulo | Ruta | API asociada | Tamaño |
|---|---|---|---|---|
| A | Login, logout y sesión | `/admin/login` | `/api/admin/login`, `/logout`, `/me` | 97 líneas |
| B | Dashboard | `/admin` | `/api/admin/stats` | ~600 |
| C | Pedidos clásico y Kanban | `/admin/pedidos`, `/admin/pedidos/kanban` | `/api/orders` | ~2.800 |
| D | Categorías | `/admin/categorias` (+ `nuevo`, `[id]`) | `/api/categorias` | 185 + form |
| E | Clientes | `/admin/clientes` | (derivado de pedidos) | 260 |
| F | Tarifas de domicilio | `/admin/domicilios` | `/api/shipping-rates` | 254 |
| G | Popup de aviso | `/admin/popup` | `/api/popup`, `/api/upload` | 226 |
| H | Plantillas de mensajes | `/admin/plantillas` | `/api/admin/plantillas` | 261 |
| I | Analíticas / embudo | `/admin/analiticas` | `/api/analytics/event` | 717 |
| J | Carritos abandonados | `/admin/abandonos` | `/api/abandonos` | 150 |
| K | Configuración | `/admin/configuracion` | `/api/admin/configuracion` | 420 |
| L | Usuarios (como administrador) | `/admin/usuarios` | `/api/admin/usuarios` | 408 |
| M | Navegación del panel | `AdminNav` | `/api/admin/stats`, `/abandonos` | — |
| N | Seguridad transversal de la API | todas | todas | — |
| O | Integración admin ↔ tienda | `/`, `/checkout` | varias | — |

## 0 · Preparación (una sola vez)
| # | Tarea |
|---|---|
| 0.1 | Ampliar `seed-test-data.mjs`: usuarios (`TEST admin`, `TEST editor`, `TEST inactivo`, contraseñas conocidas con `hashPassword`), 6 `abandonos` (3 pendientes, 1 convertido, 1 sin teléfono, 1 con 10 ítems), 4 plantillas, tarifas de envío conocidas, 40 eventos de `analytics` repartidos en 14 días, pedidos con varios clientes y repetidos (mismo teléfono con nombres distintos), popup activo y apagado, anuncio activo. |
| 0.2 | Copia de seguridad/restauración de `config`, `settings` y `shipping_rates` antes y después de cada módulo (estos documentos no llevan prefijo `TEST`). |
| 0.3 | `data-testid` en tablas, tarjetas y botones de cada módulo. |
| 0.4 | Helper `loginAs(page, rol)` que usa la API real de login con los usuarios sembrados. |

---

## A · Login, logout y sesión 🔴
| # | Caso |
|---|---|
| A1 | Credenciales correctas (admin y editor) → cookie `admin_session` HttpOnly, SameSite=Lax, 7 días; redirige a `/admin` |
| A2 | Contraseña incorrecta, correo inexistente, correo con mayúsculas, espacios al borde: mensaje genérico, sin revelar si el usuario existe, misma respuesta en ambos casos |
| A3 | Campos vacíos, solo contraseña sin correo, JSON inválido → 400 sin error 500 |
| A4 | Usuario inactivo → 403 "Usuario inactivo" y no se emite cookie |
| A5 | Base sin usuarios: autoalta con `ADMIN_PASSWORD` solo para `admin@marocreaciones.com`; otra contraseña/correo → 401; una vez creado el primero, la vía queda cerrada (probar en base vacía temporal) |
| A6 | ⚠️ Fuerza bruta: 50 intentos seguidos fallidos no se bloquean hoy; decidir límite de intentos o retardo |
| A7 | Logout borra la cookie; volver atrás o abrir `/admin` redirige a login; `POST /logout` sin sesión no falla |
| A8 | Token caducado, con firma alterada, con rol alterado a `admin` por un editor, y token legado `ADMIN_TOKEN` (equivale a admin) |
| A9 | Login en dos pestañas / dos navegadores a la vez; cerrar sesión en una no invalida la otra (documentar: tokens sin lista de revocación) |
| A10 | Desactivar a un usuario con sesión abierta: su token sigue válido hasta caducar (⚠️ 7 días) — documentar y decidir |
| A11 | Redirección tras login conserva destino original (`/admin/productos` → login → vuelve) o va al panel; ya autenticado, `/admin/login` no debería mostrar el formulario |
| A12 | UI del login: mostrar/ocultar contraseña, Enter envía, botón deshabilitado mientras envía, foco, errores accesibles, móvil 375 px |

## B · Dashboard (`/admin`)
| # | Caso |
|---|---|
| B1 | Tarjetas de KPI calculadas contra la base: ventas de hoy, del mes, ganancia neta y margen, tiempo de despacho (total y hábil), pedidos activos, ticket promedio. Verificar cada cifra con una agregación independiente |
| B2 | Variaciones porcentuales vs ayer y vs mes pasado (casos: mes anterior 0 → no divide por cero; crecimiento negativo; sin datos) |
| B3 | Qué estados cuentan como venta (CONFIRMADO, EN PREPARACIÓN, ENVIADO, ENTREGADO) y cuáles no (CANCELADO, PAGO PENDIENTE, `deleted`) |
| B4 | Zona horaria: un pedido a las 23:30 hora Colombia cae en "hoy", no en el día UTC siguiente; cambio de mes |
| B5 | Ganancia neta con productos sin costo (`—` y mensaje "Agrega costos") y con costo mayor al precio |
| B6 | "Pedidos recientes", "Por estado" (cuentas = base), "Más vendidos" y "Productos Hueso" (sin ventas) con datos sembrados conocidos |
| B7 | Base sin pedidos: la página no se rompe y muestra vacíos |
| B8 | Caché de 60 s (`unstable_cache` con tag `dashboard`): un pedido nuevo/ cambio de estado invalida y se ve al instante; botón "Actualizar" fuerza la lectura |
| B9 | Gráficas cargan de forma diferida sin errores de consola; datos de las gráficas = base |
| B10 | Rendimiento con 20.000 pedidos sembrados (tiempo de carga < 3 s, índices usados) |
| B11 | Responsive 375/800/1400 px |

## C · Pedidos clásico y Kanban (el gestor v2 ya está probado)
| # | Caso |
|---|---|
| C1 | `/admin/pedidos`: ventana de 120 días; los terminales viejos no aparecen; banner de ventana; "Cargar historial completo" trae el resto y cambia el contador |
| C2 | Filtros, búsqueda, orden, selección múltiple y acciones masivas del listado clásico |
| C3 | Edición de pedido (estado, canal, método de pago, notas, guía, transportadora, datos de envío) y su efecto en la base; descuento de stock una sola vez |
| C4 | Exportar a Excel desde el listado clásico: contenido y filtros aplicados |
| C5 | Papelera: mover y restaurar (`deleted`, `deletedAt`) y que el dashboard y el gestor v2 lo reflejen |
| C6 | Kanban: una columna por estado, conteos, tarjetas con datos correctos |
| C7 | Kanban: arrastrar una tarjeta a otra columna llama a `PUT /api/orders` y persiste; error de red revierte la tarjeta; arrastrar a la misma columna no hace nada |
| C8 | Kanban: transición a CONFIRMADO descuenta stock y envía correo (con el bloqueo de pruebas) una sola vez |
| C9 | Coherencia entre las tres vistas (clásico, Kanban, v2): el mismo pedido muestra el mismo estado en las tres |
| C10 | Envío de correo desde `/api/admin/orders/send-email`: plantilla inexistente, sin email del cliente, destinatario distinto a `MAIL_ONLY_TO` |

## D · Categorías (CRUD completo)
| # | Caso |
|---|---|
| D1 | Crear: nombre y slug; slug generado automáticamente a partir del nombre (tildes, ñ, espacios, mayúsculas) y editable |
| D2 | Validaciones: nombre vacío, slug vacío, slug con espacios/mayúsculas/caracteres raros, longitudes máximas, slug duplicado → 409 con mensaje, duplicado que difiere solo en mayúsculas |
| D3 | Editar: cambiar nombre sin cambiar slug; cambiar slug ⚠️ (¿arrastra los productos que usan el slug viejo? hoy no, quedan huérfanos → decidir y probar) |
| D4 | Eliminar con confirmación; eliminar una categoría con productos ⚠️ (bloquear, o reasignar, o avisar); cancelar no elimina |
| D5 | Reordenar por arrastre (`order`), persistir y reflejar en los filtros de la tienda y del admin de productos |
| D6 | Caché: crear/editar/borrar invalida `categories` y `products`; la tienda lo refleja al instante |
| D7 | API: `POST/PUT/DELETE /api/categorias` sin sesión → 401 (🔴 hoy no piden sesión), JSON inválido, id mal formado, `PUT` de id inexistente |
| D8 | Lista vacía, 100 categorías, nombres con emojis/HTML (sin XSS) |

## E · Clientes
| # | Caso |
|---|---|
| E1 | La lista agrupa pedidos por cliente (¿por teléfono, correo o nombre?): verificar la regla con clientes repetidos, con datos distintos y con datos faltantes |
| E2 | Totales por cliente: número de pedidos, total gastado, último pedido; excluye cancelados y papelera |
| E3 | Búsqueda por nombre, celular y correo (parcial, tildes, mayúsculas, espacios); sin resultados |
| E4 | Orden y paginación con 1.000 clientes sembrados |
| E5 | Acciones (WhatsApp, copiar, ver pedidos): enlaces con el número bien formado (`57…`), números con espacios/guiones |
| E6 | Privacidad: la página y su API requieren sesión; no deben ser accesibles de forma anónima 🔴 |
| E7 | Exportar (si existe) con caracteres especiales y comas |

## F · Tarifas de domicilio
| # | Caso |
|---|---|
| F1 | Carga todos los departamentos/municipios; contador y estructura |
| F2 | Búsqueda de municipio (tildes, mayúsculas, parcial), sin resultados |
| F3 | Editar una tarifa y guardar: persiste en la base y el checkout usa el valor nuevo |
| F4 | Validaciones: negativos, texto, decimales, vacío, 0 (envío gratis), valores enormes |
| F5 | Guardado masivo: cambiar 10 tarifas y guardar; error del servidor conserva lo editado |
| F6 | `PUT /api/shipping-rates` sin sesión → 401 (🔴 hoy cualquiera podría poner envíos a $0); `GET` sigue público (lo usa el checkout) |
| F7 | Efecto en la tienda: carrito con envío gratis por producto (`freeShipping`) vs tarifa por municipio; ciudad no listada |
| F8 | Concurrencia: dos administradores guardan a la vez (última gana, sin corrupción) |

## G · Popup de aviso
| # | Caso |
|---|---|
| G1 | Activar/desactivar y guardar: `config.type='globalPopup'`; carga el estado actual al abrir |
| G2 | Subir imagen (simulada y real con validación de tipo), cambiar, quitar; vista previa |
| G3 | Con popup activo y sin imagen: ¿se permite guardar? ⚠️ definir regla |
| G4 | La tienda muestra el popup solo si está activo; frecuencia (una vez por sesión), cierre, accesibilidad (Escape, foco) |
| G5 | Popup global vs popup por producto (`showPopup`): no se muestran ambos a la vez |
| G6 | `PUT /api/popup` sin sesión → 401 (🔴 hoy sin autenticación); `GET` público |
| G7 | Imagen eliminada en Azure: la tienda no rompe el diseño |

## H · Plantillas de mensajes
| # | Caso |
|---|---|
| H1 | CRUD: crear, editar, eliminar con confirmación, lista vacía |
| H2 | Variables `{nombre}`, `{orderId}`…: sustitución correcta, variable desconocida, variables repetidas, texto con llaves |
| H3 | Validaciones: título/cuerpo vacíos, longitud máxima, caracteres especiales y emojis, HTML (sin XSS) |
| H4 | Uso desde pedidos: la plantilla se inserta con los datos reales y el enlace de WhatsApp queda bien codificado (tildes, saltos de línea, `&`, `#`) |
| H5 | Orden de las plantillas y duplicados de título |
| H6 | `GET/POST/PUT/DELETE /api/admin/plantillas` sin sesión → 401 (🔴 hoy sin autenticación) |
| H7 | Eliminar una plantilla en uso por una automatización de correo (si existe) |

## I · Analíticas / embudo de ventas
| # | Caso |
|---|---|
| I1 | Eventos del embudo (pageview, vista de producto, añadir al carrito, inicio de checkout, compra) contados contra los 40 eventos sembrados |
| I2 | Filtros de fecha (hoy, 7, 30 días, rango propio), cambio de rango sin recargar, rango vacío |
| I3 | Tasas de conversión entre pasos (división por cero, pasos con 0) |
| I4 | Gráficas y tablas coinciden con la base; orden y totales |
| I5 | `POST /api/analytics/event`: payload válido, evento desconocido, JSON inválido, cuerpo enorme, sesión sin id; limitación de frecuencia ⚠️; que no acepte fechas del cliente |
| I6 | Los eventos reales de la tienda (`PageviewTracker`, `ProductViewTracker`, carrito) llegan a la base con sesión anónima |
| I7 | Privacidad: no se guarda IP ni datos personales; cabeceras DNT (⚠️ decidir) |
| I8 | Rendimiento con 100.000 eventos; índices `date` y `event+date` usados |
| I9 | Responsive y accesibilidad de los gráficos (alternativa de texto) |

## J · Carritos abandonados
| # | Caso |
|---|---|
| J1 | Lista = `abandonos` con `converted != true`, orden por actualización, contador del menú igual a la lista |
| J2 | Datos mostrados: nombre, correo, teléfono, ciudad, ítems, total, tiempo transcurrido |
| J3 | Descartar con confirmación (`converted:true`), desaparece y baja el contador |
| J4 | Contactar por WhatsApp/correo: enlace correcto con teléfono y mensaje |
| J5 | `POST /api/abandonos`: sin correo se ignora; mismo `sessionId` actualiza y no duplica; total/ítems inválidos; cuerpo enorme |
| J6 | Al completarse la compra el abandono pasa a convertido |
| J7 | 🔴 `GET` y `DELETE /api/abandonos` sin sesión: exponen correos y teléfonos de clientes a cualquiera → debe dar 401 (el `POST` público sí debe seguir abierto) |
| J8 | Lista vacía y 500 abandonos; ítems con productos eliminados |

## K · Configuración
| # | Caso |
|---|---|
| K1 | Carga de valores actuales y valores por defecto cuando no existe el documento |
| K2 | Guardar cada sección (contacto/WhatsApp, correo de administración, anuncio, redes sociales, logo, integraciones) y verificar el documento `settings/main` |
| K3 | Validaciones: teléfono, correo, URLs de redes (esquema `https`, XSS en `javascript:`), anuncio muy largo, vacío |
| K4 | El anuncio activo aparece en la cinta superior de la tienda y se apaga al desactivarlo (caché `settings`) |
| K5 | Número de WhatsApp y redes se reflejan en el pie y botones de la tienda |
| K6 | Interruptor de entorno de Bold (`boldSandbox`) y correo del administrador: efecto real en el checkout y en las notificaciones (con Bold y Mailgun simulados) |
| K7 | ⚠️ `PUT /api/admin/configuracion` guarda el cuerpo completo sin lista blanca: probar campos extra y `$`-operadores, y restringirlo |
| K8 | `GET /api/admin/configuracion` expone integraciones a cualquier sesión (y a anónimos 🔴): verificar y decidir qué es público |
| K9 | Error del servidor al guardar conserva lo editado; doble clic |

## L · Usuarios (desde el administrador)
| # | Caso |
|---|---|
| L1 | Listado: no muestra `passwordHash`; orden; rol y estado visibles |
| L2 | Crear usuario: validaciones (nombre, correo con formato, contraseña ≥ 6, rol), correo duplicado (sin distinguir mayúsculas), correo normalizado a minúsculas, contraseña almacenada con hash (no en claro) |
| L3 | El usuario creado puede iniciar sesión con su rol (admin y editor) |
| L4 | Editar nombre, correo, rol y contraseña opcional; cambiar de correo a uno existente → error |
| L5 | Desactivar y reactivar: el usuario desactivado no puede entrar |
| L6 | Protección del último administrador: no se puede borrar, desactivar ni degradar al último admin (⚠️ revisar el código en `[id]/route.ts`) |
| L7 | Un administrador no puede eliminarse a sí mismo (⚠️ definir) |
| L8 | Eliminar con confirmación; id inexistente/ mal formado |
| L9 | Escalada: un editor intenta crearse admin vía API → 403 (ya cubierto); un admin no puede poner roles inválidos (`root`, vacío) |
| L10 | Contraseña: longitud máxima, caracteres unicode, que no se registre en logs ni se devuelva en ninguna respuesta |

## M · Navegación del panel (`AdminNav`)
| # | Caso |
|---|---|
| M1 | Cada enlace del menú lleva a su página con 200 y marca activo el ítem correcto (también rutas hijas) |
| M2 | Insignia de pedidos pendientes = `stats.pendingOrders`; insignia de abandonos = lista |
| M3 | Sondeo cada 60 s: se pausa con la pestaña oculta; notificación de navegador solo cuando aumentan los pedidos nuevos (simular permiso `granted`) |
| M4 | Menú móvil: abrir/cerrar, cerrar al navegar, foco y scroll del fondo |
| M5 | Cerrar sesión desde el menú |
| M6 | Enlace "Ver tienda" abre en pestaña nueva con `rel="noopener noreferrer"` |
| M7 | Páginas inexistentes dentro de `/admin/…` muestran 404 con el menú; sin errores de consola en ninguna página del panel (recorrido automático de todas las rutas) |

## N · Seguridad transversal de la API 🔴
Matriz de autenticación: para cada endpoint, probar anónimo / editor / admin. Hoy varios endpoints de administración no piden sesión (el análisis del código muestra 0 llamadas a `checkAuth` en ellos).

| Endpoint | Anónimo debería | Hoy (por lectura de código) |
|---|---|---|
| `POST/PUT/DELETE /api/categorias[/id]` | 401 | sin autenticación |
| `PUT /api/popup` | 401 (GET público) | sin autenticación |
| `PUT /api/shipping-rates` | 401 (GET público) | sin autenticación |
| `GET/POST/PUT/DELETE /api/admin/plantillas` | 401 | sin autenticación |
| `GET /api/admin/stats` | 401 | sin autenticación |
| `GET /api/admin/configuracion` | 401 o solo campos públicos | sin autenticación |
| `GET/DELETE /api/abandonos` | 401 (POST público) | sin autenticación — expone correos y teléfonos |
| `PUT/DELETE /api/orders` | 401 | sin autenticación (puede confirmar pedidos y vaciar stock) |
| `GET /api/orders` (listado) | 401 salvo consulta por `orderId` | por verificar |
| `POST /api/admin/orders/send-email` | 401 | por verificar |
| `POST /api/admin/logout` | 200 siempre | — |

Otros casos transversales:
| # | Caso |
|---|---|
| N1 | Recorrido automático que falla si aparece un endpoint de `/api/admin/*` sin sesión que responda 200 |
| N2 | Inyección NoSQL en filtros y parámetros de todos los endpoints (`{"$ne":null}`) |
| N3 | Cuerpos enormes, JSON inválido y tipos incorrectos: siempre 4xx, nunca 500 |
| N4 | Cabeceras de seguridad (CSP, X-Frame-Options, HSTS, nosniff) en `/admin` |
| N5 | CSRF: peticiones desde otro origen con la cookie no deben poder escribir (SameSite=Lax cubre POST de formularios entre sitios; probar `PUT/DELETE` con `fetch` cruzado) |
| N6 | Mensajes de error sin trazas ni datos internos |

## O · Integración panel ↔ tienda
| # | Caso |
|---|---|
| O1 | Cambio de configuración → tienda (anuncio, redes, WhatsApp) sin esperar los 300 s de caché |
| O2 | Cambio de tarifa → total del checkout |
| O3 | Popup → aparece/desaparece en la tienda |
| O4 | Categoría nueva/renombrada/eliminada → filtros de la tienda |
| O5 | Pedido hecho en la tienda (WhatsApp y Bold simulado) → aparece en dashboard, listados, Kanban y v2 con los mismos datos y la insignia del menú |
| O6 | Carrito abandonado generado en la tienda → aparece en `/admin/abandonos` y desaparece al comprar |
| O7 | Eventos de la tienda → métricas del embudo |

## P · Calidad transversal
| # | Caso |
|---|---|
| P1 | Responsive 375/800/1400 px en cada página: sin scroll horizontal |
| P2 | Accesibilidad: etiquetas asociadas, `alt`, roles, foco visible, contraste en botones principales |
| P3 | Cero errores y advertencias de consola en cada página |
| P4 | Rendimiento con datos grandes (pedidos 20.000, clientes 1.000, eventos 100.000) y presupuestos del bundle (`check-bundle`) |
| P5 | Carga inicial en frío tras reinicio (con y sin `npm run warmup`) |
| P6 | Idioma y formato: moneda COP, fechas en hora de Bogotá, números con separadores es-CO |

## Q · Checklist manual en producción (tras cada despliegue)
1. Entrar con un usuario de pruebas real; cerrar sesión.
2. Recorrer cada página del menú sin errores.
3. Cambiar y revertir un anuncio y una tarifa de prueba.
4. Hacer una compra mínima con Bold en modo de pruebas y verificar pedido, correo y stock.
5. Revisar que las imágenes de la tienda cargan sin esperas (arreglo de nginx) y que Cloudflare las sirve con `cf-cache-status: HIT`.

---

## Hallazgos probables (a confirmar al ejecutar)
1. 🔴 **Endpoints de administración sin sesión:** categorías, plantillas, estadísticas, popup, tarifas de envío, abandonos y configuración. Dos de ellos exponen datos personales (abandonos: correo y teléfono) y otros permiten alterar precios de envío o contenido de la tienda.
2. 🔴 **`PUT /api/orders` sin sesión** permite confirmar pedidos y descontar stock sin pagar (ya anotado antes).
3. 🟠 **Sin límite de intentos de login** y sesiones que siguen válidas 7 días tras desactivar un usuario.
4. 🟠 **Configuración sin lista blanca de campos.**
5. 🟠 **Categorías:** renombrar el slug o borrarla deja productos huérfanos.
6. 🟡 Variables de plantilla y enlaces de WhatsApp con caracteres especiales; zona horaria de los KPI.

## Orden recomendado y estimación
1. **N** (matriz de seguridad) → es lo de mayor riesgo y arregla varios módulos a la vez.
2. **A** (login/sesión) → **L** (usuarios) → **K** (configuración).
3. **D, F, G, H** (CRUD y ajustes que afectan la tienda) con **O**.
4. **B, C, E, J, I** (lectura, cálculos y datos).
5. **M, P** al final, como barrido transversal.

Estimado: ~190 pruebas automáticas en 12 archivos (`admin-*.spec.ts`) más el checklist manual. Con la suite actual (≈190 pruebas, 18 min) el total rondaría 35–40 min; conviene dividir por proyectos de Playwright o por etiquetas (`@seguridad`, `@lectura`, `@crud`) para poder correr solo lo necesario.

Criterio de salida: todo en verde sobre la copia, cero errores de consola, `tsc` limpio, ningún dato `TEST` en producción y la matriz N sin endpoints administrativos abiertos.
