# Cobrix

Sistema para prestamistas: clientes, préstamos con interés configurable, cobro del día por rutas, prendas con fotos, caja, capital, ganancias y notificaciones. Funciona primero en el celular (PWA instalable, también sin internet) y se ve bien en computador.

- **Modo real**: cada prestamista tiene su propia base de datos en Supabase y la app corre como un Worker en su propia cuenta de Cloudflare, con las fotos privadas en Workers KV. La guía está en [docs/PUESTA-EN-MARCHA.md](docs/PUESTA-EN-MARCHA.md).
- **Modo demo**: sin servidor, con datos de ejemplo. Arranca solo si no hay Supabase configurado, o con `NEXT_PUBLIC_DEMO_MODE=true`.

## Préstamos
- **Tipo de interés**:
  - Fijo sobre el total: 300.000 al 20% = 4 cuotas de 90.000.
  - Solo intereses: se paga el interés cada periodo y el capital al final.
  - Cuota fija tipo banco.
- **Frecuencia**: diaria, semanal, quincenal o mensual, con el número de cuotas que se quiera.
- **Días sin cobro**: sábados, domingos y festivos de Colombia.
- **Recargo por mora** opcional: valor fijo o % por día, con días de gracia.
- **Abonos parciales**, renovación cruzando el saldo, anulación con motivo y "dar por perdido".
- **Préstamos que vienen de la libreta** se cargan con lo que ya pagó el cliente.

## Cómo correrlo

```bash
pnpm install
pnpm dev          # http://localhost:3000
pnpm build && pnpm start   # modo producción (activa el service worker / PWA)
pnpm icons        # regenera los íconos PWA desde el logo
```

Para publicarlo: `pnpm run deploy` (Cloudflare Workers con OpenNext; ver la guía). En Android aparece "Instalar app"; en iPhone, Safari → Compartir → Agregar a inicio.

## Usuarios del demo

En la pantalla de ingreso puedes entrar como:

| Usuario | Rol | Ve |
|---|---|---|
| Carlos Restrepo | Dueño | Todo |
| Luisa Ocampo | Administradora | Todo menos configuración y anular préstamos |
| Juan Pablo Ríos / Andrés Galeano / Yeison Morales | Cobradores | Solo su ruta: cobro del día, clientes, caja, simulador |

Dentro de la app se cambia de usuario tocando el avatar. **Configuración → Reiniciar datos del demo** vuelve a generar los datos con fechas de hoy (úsalo antes de cada presentación).

## Módulos

- **Inicio**: recaudo del día por ruta (la "cinta de ruta"), capital en la calle, cartera, ganancia del mes, mora, clientes en mora y oportunidades de renovación.
- **Cobro del día**: lista por ruta en orden de visita, pago con un toque, abonos, "no pagó / no estaba / promesa", llamada, WhatsApp, cómo llegar, orden por cercanía (GPS) y recibo para enviar por WhatsApp o como imagen.
- **Clientes**: ficha completa, ubicación en mapa, referencias y fiador, puntaje Cobrix (verde / amarillo / rojo) calculado con la puntualidad real, bloqueo para nuevos préstamos.
- **Préstamos**: diario, semanal, quincenal o mensual; salta domingos y festivos de Colombia (calculados con Ley Emiliani); plan de pagos; renovación cruzando el saldo; anulación con motivo; PDF del plan de pagos con firmas.
- **Simulador**: cuota, total, ganancia y tasa efectiva vs. tasa de usura configurable.
- **Caja**: base, recaudo en efectivo, transferencias, préstamos entregados, gastos, efectivo esperado y cierre con faltante/sobrante.
- **Rutas y cobradores**: mapa por ruta, por estado o con el GPS de los cobros de hoy; orden de visitas; rendimiento por cobrador.
- **Reportes**: resultados por periodo, por ruta y cobrador, cartera y edad de la mora, proyección de flujo a 30 días; exportación a Excel, PDF y CSV.
- **Notificaciones**: centro de avisos + notificaciones del sistema (las mismas de una app nativa) cuando la app se abre.
- **Auditoría**: los pagos nunca se borran; las anulaciones quedan con usuario, fecha y motivo.
- **Configuración**: datos del negocio, valores por defecto, tasa de usura, respaldo/restauración en JSON, tema claro/oscuro, instalación.

## Arquitectura

```
src/
  app/                 Rutas (App Router). (app)/ = pantallas con sesión.
  components/          UI genérica (primitives, overlay, charts, map, layout, brand)
  features/            Componentes por dominio (collect, loans, clients, cash)
  lib/
    domain/            Lógica pura y testeable: tipos, cálculo de préstamos, festivos,
                       analítica, notificaciones, permisos
    services/          ÚNICA puerta para escribir datos (async, como una API)
    store/db.ts        "Base de datos" local (zustand + localStorage)
    seed/              Datos de ejemplo deterministas relativos a la fecha de hoy
    export/            Excel (exceljs), PDF (jspdf), CSV
    hooks.ts           Lectura de datos + índices derivados memoizados
```

### Paso a producción (Supabase)

Los componentes nunca escriben en el store directamente: todo pasa por `lib/services/*`, que ya son funciones `async`. Para el producto real:

1. Crear tablas equivalentes a `lib/domain/types.ts` con `organization_id` en cada una y políticas RLS por organización (multi-tenant).
2. Reemplazar la implementación de cada servicio por llamadas a Supabase, manteniendo las mismas firmas.
3. Cambiar `useTables()` en `lib/hooks.ts` por consultas (o un caché offline con Dexie + cola de sincronización para el cobro sin señal).
4. Mover la generación de notificaciones (`lib/domain/notifications.ts`) a un cron + Web Push (el service worker ya maneja los eventos `push` y `notificationclick`).
5. Mover `computeLoanState` y la analítica a vistas o funciones SQL cuando el volumen lo pida.

## Stack

Next.js 16 · React 19 · TypeScript · Tailwind CSS 4 · Zustand · Recharts · Leaflet / OpenStreetMap · Motion · ExcelJS · jsPDF · date-fns
