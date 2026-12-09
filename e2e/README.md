# Pruebas e2e de `/admin/pedidos/v2`

Corren contra la **copia** de la base (`maro_test`), nunca contra producción.

## Entorno propio de pruebas (`.env.test.local`)
Las pruebas NO usan `.env.local` (que apunta a producción). Tienen su archivo con credenciales propias:
```bash
npm run test:init     # crea .env.test.local desde .env.test.example (base *_test, Bold/Mailgun/Azure de mentira)
```
- `.env.test.local` está en `.gitignore` (lleva la contraseña de Mongo); `.env.test.example` es la plantilla sin secretos.
- Lo leen `npm run dev:test`, `npm run seed:test` y Playwright (vía `scripts/test-env.mjs`). `npm run dev` y el VPS no lo tocan.
- Salvaguardas en código: la base debe terminar en `_test`; la clave de Bold debe empezar por `e2e-`; Mailgun queda bloqueado salvo `TEST_LIVE_MAIL=1`.
- `npm run dev` muestra al arrancar qué base usa (`[db] … PRODUCCIÓN` o `PRUEBAS`).

## Cómo usarlas

```bash
npm run db:clone      # (solo si quieres refrescar la copia desde producción; usa --replace dentro del script si ya tiene datos)
npm run seed:test     # recrea los pedidos TEST-* y los productos "TEST ..."
npm run dev:test      # app en http://localhost:3091 contra la copia (no choca con `npm run dev` en 3090)
npm run test:e2e      # corre las pruebas (levanta el servidor de pruebas si no está activo)
npx playwright show-report   # reporte HTML
```

## Garantías de seguridad
- `scripts/test-env.mjs` fuerza que `DATABASE_URL` termine en `_test` y aborta si no puede garantizarlo.
- El servidor de pruebas arranca con Mailgun, Bold y Azure desactivados (correos y pagos nunca salen).
- Los datos sembrados llevan prefijo `TEST-` / `TEST ` y no se mezclan con los pedidos reales de la copia.

## Cobertura (38 pruebas)
| Bloque | Qué verifica |
|---|---|
| B1 | Redirección sin sesión, carga sin errores de consola, métricas y filtro inicial |
| B2 | Chips de estado, "Ver todos", búsqueda (ID, nombre, teléfono, ciudad, producto), fechas, combinaciones, contador y orden |
| B3 | Datos de la tarjeta y pedidos con datos incompletos |
| B4 | Drawer: precarga, cierre (✕ / fondo / Escape), campos de ENVIADO |
| B5 | Guardar datos, estados, guía, descuento de stock único y agotado, fallo de API |
| B6 | Correo: petición, errores de servidor y red, endpoint real sin plantilla |
| B7 | Papelera: cancelar, confirmar, persistencia |
| B8 | Actualizar: sync Bold simulado, sin credenciales, papelera, cambios externos, API caída |
| B9 | Excel pedidos y empaque (contenido real del xlsx), sin pedidos |
| B10 | Imprimir guías y caso sin pedidos |
| B11 | Responsive 375/800/1400 px y drawer en móvil |

## Pruebas de Bold y correo (`e2e/bold-email.spec.ts`)
- **Siempre activas (10):** firma de integridad del checkout, webhook (firma ausente/inválida/alterada, payload inválido, orden inexistente, `SALE_APPROVED` idempotente con stock, `SALE_REJECTED`, otros eventos, paymentId tardío) y sincronización contra un Bold **simulado** (`e2e/fake-bold.ts`, puerto 3092). No se habla nunca con el Bold real.
- **Correo real (6, opcionales):** solo corren con `TEST_LIVE_MAIL=1` y `LIVE_EMAIL_TO=<tu correo>`:
  ```bash
  TEST_LIVE_MAIL=1 LIVE_EMAIL_TO=tucorreo@dominio.com npx playwright test e2e/bold-email.spec.ts -g "Correo real"
  ```
  Envía 5 correos (confirmado por webhook, confirmado, en preparación y enviado desde el gestor, pedido recibido). `MAIL_ONLY_TO` (en `lib/mail.ts`) descarta cualquier otro destinatario.

## Hallazgos corregidos
- El selector "Mover a estado" no ofrecía `NUEVO PEDIDO` ni `PAGO PENDIENTE`, y `CONFIRMADO`/`EN PREPARACIÓN` se llamaban ambos "Pagado". Ahora lista los 7 estados con sus etiquetas (cubierto por pruebas).
- Advertencia de Next por el logo (`has either width or height modified`): corregida en `Header` y `AdminNav` (cubierta por una prueba que falla si reaparece).

## Pruebas de productos (`e2e/productos.spec.ts`, plan en `PLAN-productos.md`)
72 pruebas: acceso, lista, filtros, reordenar (drag & drop con viewport alto), crear/editar, variantes, imágenes (subida y rotación simuladas con `page.route`), interruptores y stock, API, seguridad, caché de la tienda, responsive y rendimiento.
Hallazgos corregidos: API de productos/upload/rotate/reorder sin autenticación (`lib/api-auth.ts`), SSRF en `/api/rotate`, falta de validación y lista blanca de campos (`lib/product-input.ts`), ids mal formados (500 → 400), y la lista de admin no recibía `stock`/`stockTracked` (los filtros de inventario no funcionaban).
