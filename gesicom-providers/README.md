# Portal de Proveedores de Gesicom

Frontend independiente con React, TypeScript y Vite. Consume el mismo backend de Gesicom y mantiene el acceso a la API mediante un proxy de mismo origen.

## Desarrollo

1. Desde el backend, aplicá las migraciones de proveedores a una base de desarrollo.
2. Iniciá Gesicom y Redis. Desde el backend ejecutá `npm run worker:importaciones-proveedores` en otro proceso.
3. En este proyecto ejecutá `npm ci` y `npm run dev`. Ajustá el destino de la API en `.env.local` y la URL pública del portal en el backend.

Configuración del backend

| Variable | Uso |
| --- | --- |
| `PROVIDERS_FRONTEND_URL` | Origen exacto del portal, sin barra final. Controla CORS, cookies del portal y enlaces de recuperación. |
| `PROVIDERS_PRIVATE_BUCKET` | Bucket R2 privado para archivos de catálogo. En producción debe diferir del bucket público de imágenes. |
| `PROVIDERS_PRIVATE_PATH` | Directorio persistente local para desarrollo. Lo comparten API y worker. |
| `PROVIDERS_IMPORT_CONCURRENCY` | Procesamientos simultáneos por worker. Predeterminado 2. |
| `PROVIDERS_IMPORT_MAX_MB`, `PROVIDERS_IMPORT_MAX_ROWS` | Límites de archivo. Predeterminados 8 MB y 10.000 filas. |
| `PROVIDERS_MCP_BACKEND_URL`, `PROVIDERS_MCP_PORT` | Backend de Gesicom al que apunta el MCP y puerto propio del proceso. |

## Despliegue

La portada abre el registro en https://proveedores.gesicomm.com/?registro=1. Configurá el origen del backend como https://proveedores.gesicomm.com al publicar el portal.

`npm run check` verifica tipos y `npm run build` genera `dist/`. Publicá esos archivos en un host dedicado con fallback a `index.html` y proxy a Gesicom para las rutas autorizadas. La plantilla de Nginx está en `deploy/nginx/portal-proveedores.conf.example`.

En una base representativa, corré la auditoría de SKU antes de habilitar claves nuevas para proveedores migrados. Los SKU de credenciales previas conservan sus referencias. La resolución compartida reporta un conflicto si hay varias referencias históricas y el SKU no existe ya en la credencial solicitante.

## MCP

Ejecutá `npm run mcp:proveedores` desde el backend. Un cliente Streamable HTTP que admita headers personalizados puede usar `POST /mcp` con `Authorization: Bearer TU_API_KEY`. Usá permisos de lectura y escritura de productos para subir, consultar y validar lotes. El proveedor confirma los cambios desde el portal. Para una publicación remota, configurá el proxy TLS y asigná explícitamente los orígenes compatibles mediante `PROVIDERS_MCP_ALLOWED_ORIGINS`. El proceso usa la API de Gesicom.

## Seguimiento para el cliente

El checkout ofrece el enlace de seguimiento cuando el backend tiene `PROVIDERS_FRONTEND_URL`. Para pedidos manuales o externos, el comercio puede copiarlo desde el historial del pedido. El enlace vence a los 90 días y muestra únicamente los artículos comprados, estados, fechas y guía de envío cuando está disponible.

El pedido general avanza cuando todos los artículos están asignados a proveedores y todos sus segmentos llegan a la etapa correspondiente. Si la tienda debe gestionar parte del pedido, los segmentos de proveedor avanzan por su cuenta y el comercio sigue gestionando el estado general.

## Operación

Los pedidos se asignan al confirmar y el historial comercial registra la preparación y el despacho de cada proveedor. El estado general de entrega, incidencias y movimientos de inventario se sigue operando desde la logística de Gesicom. La política de retención del bucket privado debe tratar los archivos de importación como datos comerciales del proveedor. Usá Redis 6.2 o superior para el worker.

## Identidad visual

El portal usa los archivos aprobados de `gesicomm-frontend/public/brand/identidad` para el logotipo y los iconos. Su paleta y escala tipográfica corresponden a `gesicomm-frontend/src/styles/gesicomTheme.css` y `gesicomm-frontend/docs/typography.md`.

## Pruebas

Con una base local de pruebas y una cuenta con perfil de proveedor, definí `PORTAL_TEST_URL`, `PORTAL_TEST_EMAIL` y `PORTAL_TEST_PASSWORD`. Ejecutá `npm run test:e2e` desde el portal y `node --test test-portal-proveedores/catalogo.test.cjs` desde el backend. Usá `npx playwright install chromium` si el navegador de pruebas todavía no está instalado.
