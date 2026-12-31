# Cobrix · puesta en marcha de una instalación

Cada prestamista tiene **su propia instalación**:
- Base de datos e inicio de sesión: un proyecto de **Supabase**.
- App: un **Worker de Cloudflare** en su propia cuenta.
- Fotos privadas (cédulas, prendas): **Workers KV** de esa misma cuenta.

El código es el mismo para todos; cambian `.env.local`, `.dev.vars`, `wrangler.jsonc` (el id del KV) y los secretos del Worker.

## Qué va en cada archivo

| Archivo | Qué guarda | ¿Se sube a GitHub? |
|---|---|---|
| `.env.local` | Solo valores **públicos** (`NEXT_PUBLIC_*`): URL y publishable key de Supabase, llave pública de notificaciones | No |
| `.dev.vars` | Secretos para `pnpm dev`: secret key de Supabase, CRON_SECRET, FILES_SIGNING_KEY, VAPID_PRIVATE_KEY | No |
| Secretos del Worker | Los mismos secretos, para producción (`pnpm setup:secrets`, `pnpm setup:push`) | No (viven en Cloudflare) |
| `wrangler.jsonc` | Nombre del Worker, id del KV, cron de las 7 a. m. | Sí (no tiene secretos) |

## 1. Supabase

1. Crea un proyecto con estos datos:
   - Región: **East US (North Virginia)**.
   - Plan: Free.
   - Contraseña de la base: guárdala en tu gestor de contraseñas.
2. En **Authentication → Sign In / Providers**, desactiva *Allow new users to sign up*.
3. En **Authentication → URL Configuration**, pon como *Site URL* `https://cobrix.<subdominio>.workers.dev`.
4. Copia el Project URL y la publishable key en `.env.local`, y la secret key en `.dev.vars`.
5. Crea las tablas:
   ```bash
   supabase login
   supabase link --project-ref <ref>
   supabase db push
   ```
6. En **Authentication → Users → Add user**, marca *Auto Confirm User*. El primer usuario queda como **dueño**. Su nombre se cambia en **Table Editor → profiles → name**.

Ya no hace falta `pg_cron` ni `pg_net`: el aviso de las 7 a. m. lo dispara Cloudflare.

## 2. Cloudflare (desde la carpeta del proyecto)

```bash
pnpm wrangler whoami                                # debe mostrar la cuenta del prestamista
pnpm wrangler kv namespace create cobrix-files      # copia el "id" en wrangler.jsonc (FILES_KV)
pnpm run deploy                                     # 1.ª publicación: crea el Worker "cobrix"
pnpm setup:secrets                                  # sube SUPABASE_SECRET_KEY, CRON_SECRET, FILES_SIGNING_KEY
pnpm setup:push                                     # llaves de notificaciones
pnpm run deploy                                     # 2.ª publicación: ya con la llave pública
```

La app queda en `https://cobrix.<subdominio>.workers.dev`.

## 3. Comprobaciones

- Ingresa con el usuario dueño y crea un cliente con foto de cédula: la foto debe verse.
- En el iPhone, agrega Cobrix a la pantalla de inicio (Safari → Compartir → Agregar a inicio), ábrela desde ese ícono y activa **Notificaciones**.
- En el panel de Cloudflare, en **Workers & Pages → cobrix → Settings → Trigger events**, debe aparecer el cron `0 12 * * *`.

## Cambiar las fotos a R2 más adelante

Si la cuenta agrega tarjeta y activa R2:
1. Crea el bucket: `pnpm wrangler r2 bucket create cobrix-files`.
2. En `wrangler.jsonc`, quita el comentario de `r2_buckets`.
3. Publica con `pnpm run deploy`.

Las fotos nuevas irán a R2 y las anteriores se siguen leyendo desde KV.

## Comandos útiles

```bash
pnpm dev          # local, con copias locales del KV (no toca la cuenta)
pnpm lint         # TypeScript
pnpm test:math    # motor de préstamos
pnpm preview      # la app corriendo en el motor de Cloudflare, en tu Mac
pnpm wrangler tail cobrix   # ver los logs del Worker en vivo
```
