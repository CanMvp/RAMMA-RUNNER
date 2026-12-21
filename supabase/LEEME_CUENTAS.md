# Cuentas de usuario — pasos de instalación

1. Supabase → SQL Editor → ejecutar, en este orden:
   1. `ranking.sql` (solo si todavía no lo tenías)
   2. `cuentas.sql`  (NUEVO)
   3. `versus.sql`   (versión actualizada: el nombre sale de la cuenta)
2. Supabase → Authentication → URL Configuration:
   - **Site URL**: la dirección donde está publicado el juego (ej. `https://canmvp.github.io/…/`).
   - **Redirect URLs**: agregar esa misma dirección (y `http://127.0.0.1:5500/**` para probar en tu compu).
3. Supabase → Authentication → Providers → Email: dejarlo activado.
   - "Confirm email" activado: el jugador recibe un mail para confirmar (más seguro).
   - "Confirm email" desactivado: entra directo al crear la cuenta (más cómodo).
4. IMPORTANTE para producción: Supabase, con su servicio de mails por defecto, manda muy pocos mails por hora
   (límite global bajo). Para que muchos jugadores puedan confirmar cuenta o recuperar contraseña,
   configurá un SMTP propio en Authentication → SMTP Settings (Resend, Brevo, etc.), o desactivá "Confirm email".
5. Subir al hosting todos los archivos nuevos (`js/account.js` es nuevo).
