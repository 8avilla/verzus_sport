# Plan de implementación: Verzus, tienda de camisetas de fútbol (proyecto `verzus_sport`, carpeta `/home/ivan/Documentos/Proyectos/verzus_sport`)

> **Decisiones del dueño (9-dic-2026):**
> - Marca: **Verzus** (línea deportiva). Es un **proyecto nuevo e independiente**: **NO reemplaza** a `../verzus_tienda1` (verzus.co sigue en ese proyecto). Dominio: **sport.verzus.co** (ya configurado en `NEXT_PUBLIC_SITE_URL`).
> - **Sin personalización** (nombre/número) en el lanzamiento.
> - **Stock real** (no preventa).
> - WhatsApp: **+57 300 249 3031** (`NEXT_PUBLIC_WHATSAPP_NUMBER=573002493031`, ya configurado).
> - La categoría de Bogotá es **Millonarios** (slug `millonarios`).
> - Se usan **las mismas cuentas** de Bold y Mailgun que las otras tiendas. El WhatsApp es propio (arriba).

> Proyecto clonado de `../maro` (Next.js 16 + MongoDB + Bold + Mailgun + Azure Blob).
> **Antes de escribir código, lee `AGENTS.md`**: esta versión de Next.js tiene cambios incompatibles; consulta `node_modules/next/dist/docs/` para cualquier API (route handlers, `cacheTag`/`revalidateTag`, `proxy.ts`, metadata).

## 0. Estado actual (ya hecho)

| Hecho | Detalle |
|---|---|
| Copia del código | `rsync` de `../maro` sin `node_modules`, `.next`, `.git`, `test-results`, `.env.test.local` |
| `.env.local` | `DATABASE_URL` → BD `camisetas` (mismo cluster), `PORT=3095`, `AZURE_STORAGE_DEFAULT_CONTAINER=camisetas`, `MAILGUN_FROM_NAME=Verzus`, `NEXT_PUBLIC_SITE_URL=https://sport.verzus.co`, `NEXT_PUBLIC_WHATSAPP_NUMBER=573002493031`, **`ADMIN_TOKEN` y `CRON_SECRET` nuevos**. Bold, Mailgun y WhatsApp se heredan de maro (decisión: mismas cuentas) |
| Logos Verzus | Copiados de `../verzus_tienda1/public/images/`: `public/images/LOGO_VERZUS.png` y `public/images/logo_verzus.svg` |
| `.env.test.example` | Saneado (sin credenciales reales) |
| `package.json` | `name: "verzus_sport"` |
| BD `camisetas` | Colecciones `categories` (7 docs + índice único `slug_1`), índices de `orders`, `analytics`, `abandonos` (vía `scripts/create-indexes.mjs --apply`). Ya existía una colección `users` (no la usa la app; no tocar) |
| Script | `scripts/seed-categories.mjs` (idempotente) |

Categorías creadas (`{ name, slug, order, createdAt, updatedAt }`, igual que las crea `app/api/categorias/route.ts`):

| order | name | slug |
|---|---|---|
| 0 | Camisetas | `camisetas` |
| 1 | América | `america` |
| 2 | Millonarios | `millonarios` |
| 3 | Medellín | `medellin` |
| 4 | Santa Fe | `santa-fe` |
| 5 | Nacional | `nacional` |
| 6 | Junior | `junior` |

Los productos referencian la categoría por **slug** (`product.category`).

> [!NOTE]
> Todavía **no** hay `node_modules` ni repositorio git. Las fases 1–7 quedan pendientes.

---

## Fase 1: Arranque del proyecto
1. `npm ci`, y luego `git init`. Crea el repo remoto `verzus_sport` (no reutilices el remoto de maro).
2. Revisa que `.gitignore` cubra `.env.test.example` si va a tener secretos. Hoy cubre solo `.env*.local`.
3. `npm run dev` → http://localhost:3095. Verifica que el banner muestre la BD `camisetas`.
4. Primer login admin: `/admin/login` con email `admin@<nuevo-dominio>` (ver fase 2) y `ADMIN_PASSWORD`. La app crea el primer usuario automáticamente si `admin_users` está vacío. **Cambia `ADMIN_PASSWORD`** en `.env.local`, porque hoy es la misma de maro.

**Criterio de aceptación:** la tienda carga sin productos, muestra las 7 categorías y el admin entra.

## Fase 2: Rebranding (quitar "Maro")
Haz un reemplazo controlado (no ciego) de todas las referencias y centralízalas en un módulo nuevo `lib/brand.ts`:

```ts
export const BRAND = {
  name: 'Verzus',
  domain: 'sport.verzus.co',  // NO usar verzus.co (es de verzus_tienda1)
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL!,
  orderPrefix: 'VRZ',          // antes MARO-. DEBE ser único: Bold es compartido con LTS- (Silvestrista y verzus_tienda1) y MARO-
  cartStorageKey: 'verzus-sport-cart',
  adminDefaultEmail: 'admin@sport.verzus.co',
  logo: '/images/LOGO_VERZUS.png', // también existe logo_verzus.svg
  hero: '/images/portada.jpg',     // pendiente: foto de portada futbolera
};
```

Puedes tomar como referencia el copy y la identidad de la tienda Verzus existente en `../verzus_tienda1` (p. ej., `app/layout.tsx`: "Verzus — Ropa para gente como tú"). Es solo lectura: no modifiques ese proyecto.

Archivos con referencias a Maro (buscar `-i "maro"` excluyendo `node_modules`, `.next`):

| Área | Archivos |
|---|---|
| SEO/metadata | `app/layout.tsx`, `app/page.tsx`, `app/producto/[id]/page.tsx`, `app/robots.ts`, `app/sitemap.ts` |
| Pedidos | `app/api/orders/route.ts` (prefijo `MARO-` → `BRAND.orderPrefix`), `app/seguimiento/page.tsx` (placeholder) |
| Admin | `app/api/admin/login/route.ts` (email por defecto), `app/api/admin/configuracion/route.ts`, `app/admin/configuracion/page.tsx` y `ConfigForm.tsx`, `app/admin/login/page.tsx`, `app/admin/usuarios/page.tsx`, `app/admin/pedidos/v2/GestorV2.tsx` (guías de envío), `app/admin/abandonos/AbandonosList.tsx` (mensaje WhatsApp), `components/admin/AdminNav.tsx` |
| Tienda | `components/Header.tsx`, `components/Hero.tsx`, `components/FAQ.tsx`, `components/SizeGuide.tsx`, `components/CartProvider.tsx` (`STORAGE_KEY`), `app/carrito/page.tsx` |
| Correo | `lib/mail.ts` (nombre, logo, color `#582285`, footer) |
| Seguridad | `lib/crypto.ts`: fallback `'maro-fallback-secret-2026'`. Mejor lanzar un error si falta `ADMIN_TOKEN` en producción. Actualiza también `e2e/helpers.ts` |
| Scripts | `scripts/clone-db.mjs` (`maro_test` → `camisetas_test`), `scripts/run-test-server.mjs`, `scripts/sync-bold.sh` (`/var/www/maro` → `/var/www/verzus_sport`) |
| Docs/tests | `README.md`, `e2e/*.md`, `e2e/*.spec.ts` |
| Imágenes | `public/images/logo-maro-creaciones.png`, `portada-maro.jpeg`, `fondo-seda.webp`, y fotos de Colombia/sombrero heredadas → reemplazar. `data/products.json` no lo usa la app: bórralo |

**Criterio de aceptación:** `grep -rni "maro" --exclude-dir={node_modules,.next,.git} .` no devuelve nada (salvo `lib/colombia.ts` si aparece algún municipio).

## Fase 3: Quitar el tema de Navidad y aplicar identidad futbolera
1. Elimina `components/Snowfall.tsx` y `components/SantaHat.tsx`, y sus usos en `components/StoreShell.tsx` y `components/Header.tsx`.
2. `app/globals.css` → sección "Identidad Maro Creaciones": sustituye la paleta morado/dorado (`#582285`, `#c9a24a`) por la identidad nueva (p. ej., verde césped `#0b6b3a`, negro `#111`, blanco, acento amarillo `#f5c400`). Renombra las clases solo si es necesario. `.btn-brand`, `.text-brand-gradient`, `.gold-rule` y `.gold-frame` se usan en muchos componentes; cambia los colores, no los nombres.
3. Fondo `.store-bg`: textura sutil de césped o líneas de cancha en lugar de `fondo-seda.webp`.
4. `components/Hero.tsx`: copy orientado a hinchas ("Viste tu pasión", "Diseños de autor para tu equipo"), con CTA hacia las categorías.
5. `components/TrustBand.tsx` y `components/AnnouncementBar.tsx`: mensajes de envío a toda Colombia, pago seguro con Bold y cambios de talla.

## Fase 4: Navegación por equipo
1. **Home**: grilla de "Elige tu equipo" con 6 tarjetas (América, Bogotá, Medellín, Santa Fe, Nacional, Junior), cada una con el color del club y enlace al filtro de la categoría. Luego un listado general con la categoría "Camisetas".
   - Colores sugeridos (solo como acento visual, **sin escudos**): América rojo `#c8102e`, Millonarios azul `#0033a0`, Medellín rojo/azul `#d71920`/`#003da5`, Santa Fe rojo/blanco `#e30613`, Nacional verde/blanco `#00843d`, Junior rojo/blanco/azul `#d50032`.
2. Revisa cómo `components/ProductGrid.tsx` filtra por categoría hoy (slug). Si es posible, agrega rutas dedicadas `/equipo/[slug]` para SEO, con `generateMetadata` y `generateStaticParams` desde `categories`, usando el patrón de caché de `lib/store-data.ts` (`TAGS.categories`, `TAGS.products`).
3. Agrega las rutas de equipo en `app/sitemap.ts`.

> [!WARNING]
> **Riesgo legal:** no uses escudos, nombres oficiales registrados como marca principal del producto, patrocinadores ni réplicas de uniformes oficiales. Los diseños deben ser "alusivos" (colores, ciudad, cultura de tribuna). Agrega un aviso en el footer o en la FAQ: "Productos no oficiales, sin afiliación con los clubes".

## Fase 5: Producto
1. Variantes por defecto para camisetas (`variantGroups`): `Talla: S, M, L, XL, XXL` y `Corte: Hombre, Mujer`. Las ventas de Silvestrista muestran que S y M son el 75 %, así que conviene ofrecer corte de mujer.
   - **Normaliza los nombres** de los grupos (en Silvestrista había "Alto Gramaje", "Talla" y "Camiseta de alta calidad" mezclados). Pon una lista fija sugerida en `components/admin` (formulario de producto).
2. ~~Personalización~~: **fuera de alcance** (decisión del dueño). No la implementes.
3. Haz obligatorio `purchaseCost` en el formulario admin (hoy en las otras tiendas queda en 0 y no se puede medir el margen).
4. `components/SizeGuide.tsx`: tabla de medidas de camiseta (hombre y mujer).

## Fase 6: Stock real por talla y medición por equipo
Decisión: **stock real** (no preventa). No implementes `preorder` ni `waitlist`.

1. **Stock por variante.** Hoy `lib/stock.ts` descuenta el stock a nivel de producto (`products.stock`, `stockTracked`, `soldOut`, `lastUnits`). Con tallas, eso no basta: una talla puede agotarse y el resto no.
   - Agrega a `Product` (en `types/index.ts`) `variantStock?: Record<string, number>`, donde la clave es la combinación normalizada de selecciones (p. ej. `"Corte:Mujer|Talla:M"`). Mantén `stock` como el total, calculado por suma.
   - Formulario admin de producto: una grilla Corte × Talla para cargar unidades.
   - Página de producto y carrito: deshabilita las combinaciones con 0 y muestra "Últimas unidades" cuando queden 3 o menos por combinación.
   - Checkout y webhook: valida la disponibilidad por combinación antes de crear el pedido, y descuéntala de forma atómica en `lib/stock.ts` (`$inc` sobre `variantStock.<clave>` con la condición `> = quantity`). Revisa en qué momento descuenta hoy el stock (al crear el pedido o al confirmarse el pago con Bold) y conserva ese mismo momento. Devuelve el stock si el pedido se cancela (hoy hay muchos pagos cancelados en las otras tiendas).
   - Si el producto no tiene `variantStock`, se comporta como hoy (compatibilidad).
2. **Alertas de reposición:** en el dashboard admin, lista las combinaciones con stock ≤ 3.
3. **Dashboard por equipo** (`app/admin/analiticas`): tabla con `product_view`, `add_to_cart`, `checkout_start`, `order_completed`, unidades vendidas, ingresos y margen (usa `purchaseCost`). Agrega `category` en `meta` al emitir `product_view` y `add_to_cart` si hoy no va. Sirve para decidir qué equipos reponer o ampliar.

## Fase 7: Pagos, correo, imágenes y despliegue
1. **Bold (cuenta compartida con Silvestrista, Maro y verzus_tienda1).** Se mantienen las llaves.
   - El aislamiento depende de que el `orderId` sea único: usa el prefijo **`VRZ-`**. `app/api/checkout/bold/webhook/route.ts` ya ignora referencias que no existen en su BD. No elimines ese comportamiento: un 404 o 500 haría que Bold reintente.
   - Confirma en el panel de Bold si la cuenta admite varias URLs de webhook. Si sí, agrega `https://sport.verzus.co/api/checkout/bold/webhook`. Si no, la confirmación depende del cron `sync-bold` (polling por `orderId` vía `lib/bold-status.ts`), que es obligatorio configurar.
   - `scripts/sync-bold.sh` trae **hardcodeados** `BASE_URL=http://localhost:3090` y el `SECRET` de maro. Cámbialo para que lea `PORT` y `CRON_SECRET` desde `.env.local` (o variables del entorno), con rutas `/var/www/verzus_sport`.
2. **Mailgun**: misma cuenta y dominio (`runnapp.co`). Solo cambia `MAILGUN_FROM_NAME=Verzus` (ya hecho) y el branding del template en `lib/mail.ts`.
3. **Azure**: crea el contenedor `camisetas` (o ajusta `AZURE_STORAGE_DEFAULT_CONTAINER`).
4. `NEXT_PUBLIC_WHATSAPP_NUMBER=573002493031`: ya configurado. Revisa los fallbacks hardcodeados (p. ej. `components/FAQ.tsx`: `?? '573128977257'`) y cámbialos a este número o elimínalos.
5. **Dominio `sport.verzus.co`**: crea el registro DNS (A/CNAME del subdominio hacia el VPS), el server block del proxy reverso hacia el puerto 3095 y el certificado TLS. Este proyecto convive con `verzus_tienda1` (verzus.co, puerto 3092, BD `verzus`), al que **no hay que tocar**.
6. VPS: `/var/www/verzus_sport`, puerto 3095 (verificado libre entre los proyectos locales: 3073, 3085, 3090, 3092 y 3096 están en uso), proxy reverso con el nuevo dominio, y crontab de `sync-bold.sh` con la nueva ruta y el nuevo `CRON_SECRET`.
7. Entorno de pruebas: `npm run test:init`, `npm run db:clone camisetas_test`, `npm run seed:test` y `npm run test:e2e`. Actualiza los e2e que dependen de categorías o productos de maro (Navidad, Cartagena).

## Fase 8: Verificación final
- [ ] `npm run lint` y `npm run build` sin errores.
- [ ] `npm run test:e2e` en verde.
- [ ] Al agotar una talla, deja de poder comprarse y el resto sigue disponible. Al cancelar el pedido, el stock se devuelve.
- [ ] Flujo manual en https://sport.verzus.co: home → equipo → producto (talla y corte) → carrito → checkout Bold (sandbox) → webhook → pedido `VRZ-...` en el admin → correo recibido.
- [ ] Sin referencias a "maro" ni a Navidad. La marca visible es "Verzus" en la tienda, el admin, los correos y la metadata.
- [ ] Footer con aviso de "producto no oficial".

## Decisiones
**Resueltas:** marca Verzus, proyecto nuevo `verzus_sport` en **sport.verzus.co** (no reemplaza a verzus_tienda1) · Bogotá = Millonarios · mismas cuentas de Bold y Mailgun · WhatsApp +57 300 249 3031 · sin personalización · stock real.

**Abiertas:** ninguna bloqueante. Faltan los assets: foto de portada, fotos de producto y la paleta final de la marca (si el dueño no la da, usa la de la fase 3).
