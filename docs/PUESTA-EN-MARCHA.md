# Cobrix · puesta en marcha de una instalación

Cada prestamista tiene **su propia instalación**: su propio proyecto de Supabase, su propio bucket de fotos y su propio hosting. El código es el mismo para todos; cambian solo las variables de entorno.

## 1. En tu Mac (una sola vez)

```bash
cd ~/Desktop/Trabajos/cobrix
rm -rf node_modules          # venían de yarn
pnpm install
cp .env.example .env.local   # y llénalo con los pasos de abajo
pnpm dev                     # http://localhost:3000
```

Sin `NEXT_PUBLIC_SUPABASE_URL`, la app abre en **modo demo**, con datos de ejemplo guardados en el navegador. Ese modo sirve para mostrarle Cobrix a otros prestamistas.

## 2. Supabase (base de datos)

1. Crea un proyecto nuevo con estos datos:
   - Región: **East US (North Virginia)**.
   - Plan: Free.
   - Contraseña de la base: guárdala en tu gestor de contraseñas.
2. **Authentication → Sign In / Providers**: desactiva *Allow new users to sign up*. Nadie se puede registrar solo; los usuarios los crea el dueño desde la app.
3. **Project Settings → API Keys**: copia el Project URL, la *publishable key* y la *secret key* en `.env.local`.
4. Sube las tablas:
   ```bash
   brew install supabase/tap/supabase
   supabase login
   supabase link --project-ref <ref-del-proyecto>
   supabase db push
   ```
   Esto crea todas las tablas, las reglas de seguridad (RLS) y una ruta inicial llamada "Ruta principal".
5. **Authentication → Users → Add user**: crea el usuario del prestamista con su correo y contraseña. **El primer usuario queda como dueño automáticamente.** Los cobradores se crean después desde la app, en *Rutas y cobradores*.
6. Revisa **Advisors → Security** en Supabase: no debería aparecer ninguna alerta.

### ¿Por qué es seguro?
- La *publishable key* es pública a propósito. La cerradura real son las reglas RLS: sin iniciar sesión no se puede leer ni escribir nada.
- Un usuario desactivado deja de ver todo al instante.
- Un cobrador solo ve los clientes, préstamos y pagos de **su** ruta.
- Los pagos y los préstamos **nunca se borran**: se anulan con un motivo y quedan en la auditoría.
- La *secret key* solo vive en el servidor y se usa para crear usuarios y enviar notificaciones.

## 3. Cloudflare R2 (fotos de cédulas y prendas)

1. Crea una cuenta de Cloudflare para este cliente y activa R2.
2. Crea el bucket `cobrix-files` sin acceso público y sin dominio. Las fotos se ven con enlaces firmados que vencen en 10 minutos.
3. En **Manage API tokens**, crea un token *Object Read & Write* solo para ese bucket y copia sus datos en `.env.local`.
4. En el bucket, ve a **Settings → CORS policy** y pega esta regla, cambiando el dominio por el de la app:
   ```json
   [{ "AllowedOrigins": ["http://localhost:3000", "https://TU-DOMINIO"], "AllowedMethods": ["PUT", "GET"], "AllowedHeaders": ["content-type"], "MaxAgeSeconds": 3600 }]
   ```

Las fotos se comprimen en el celular (WebP, máximo 1600 px) antes de subirse, así que pesan poco aunque el cliente use datos móviles.

## 4. Notificaciones al celular

1. Genera las llaves con `pnpm vapid`: la *Public Key* va en `NEXT_PUBLIC_VAPID_PUBLIC_KEY` y la *Private Key* en `VAPID_PRIVATE_KEY`.
2. Crea `CRON_SECRET` con `openssl rand -hex 32`.
3. En Supabase, en **Database → Extensions**, activa `pg_cron` y `pg_net`. Luego, en el **SQL Editor**, programa el aviso diario de las 7:00 a. m. de Colombia (12:00 UTC):
   ```sql
   select cron.schedule(
     'cobrix-aviso-diario',
     '0 12 * * *',
     $$ select net.http_get(
          url := 'https://TU-DOMINIO/api/cron/daily',
          headers := jsonb_build_object('Authorization', 'Bearer TU_CRON_SECRET')
        ) $$
   );
   ```
4. **En el iPhone** primero hay que agregar Cobrix a la pantalla de inicio: en Safari, **Compartir → Agregar a inicio**. Después se abre la app desde ese ícono y se toca **Notificaciones → Activar**. Necesita iOS 16.4 o más.

## 5. Pasar las libretas

En la app, ve a **Pasar libretas**, descarga la plantilla, llénala con una fila por cada préstamo activo y súbela. Cobrix revisa cada fila antes de guardar y crea los clientes, las rutas y los préstamos con lo que ya pagaron.

Lo que ya estaba pagado entra como **"pago de apertura"**. Así el saldo queda bien, pero no se cuenta como plata recogida hoy.

## 6. Sin internet

La app guarda todo en el celular primero y lo sube cuando vuelve la señal. Arriba se ve el estado: *Sin internet · 3 por subir*, *Subiendo* o *Actualizando*. Si alguien intenta cerrar sesión con cambios sin subir, la app no lo deja hasta que se sincronicen.

## 7. Hosting

- **Prueba rápida**: Vercel. Conecta el repo, pon las variables de entorno y usa `main` como rama de producción.
- **Producción por cliente**: Cloudflare. Vercel Hobby no permite uso comercial, así que antes de pasar cada cliente a Cloudflare hay que confirmar que Next 16 funciona bien ahí.

## Comprobaciones

```bash
pnpm lint        # TypeScript sin errores
pnpm test:math   # motor de cálculo de préstamos
pnpm build
```
