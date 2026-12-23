# Verificación en dos pasos (MFA) del superadmin (HU-17)

## Qué amenaza cubre

Que alguien se quede con la cuenta del superadmin, que ve y administra todos los colegios, con solo conocer su contraseña (robada, reutilizada o adivinada). Con MFA activo también necesita el código de 6 dígitos del celular.

No cubre una sesión ya robada: mientras el token de esa sesión siga vigente, sirve. Tampoco lo tienen los administradores de colegio ni los estudiantes.

## Activarlo

1. El superadmin inicia sesión y pide configurar el MFA, escribiendo otra vez su contraseña (`POST /auth/mfa/setup`).
2. Escanea el QR con una app de autenticación (Google Authenticator, Microsoft Authenticator, etc.).
3. Escribe el código que muestra la app (`POST /auth/mfa/verify`). Solo desde aquí queda activo; antes, el login no lo pide.

## Iniciar sesión

`POST /auth/login` no abre sesión: responde `mfaRequired` y un `mfaToken` que vale 5 minutos. Con ese token y el código, `POST /auth/login/mfa` entrega la sesión. Cada código sirve una sola vez, así que si se acaba de usar hay que esperar al siguiente (30 segundos). Los códigos errados quedan en la auditoría (`AUTH_MFA_FAILED`) y cuentan para las alertas de inicios de sesión fallidos. 5 códigos errados de la misma cuenta en 15 min → 429 `RATE_LIMITED` sin revisar el código.

## Si pierde el celular

No hay botón ni endpoint para desactivarlo. Lo hace con el script de soporte una persona con acceso al servidor y a la base (en la Alcaldía, quien opera el servidor; en pruebas, Habith o quien tenga las credenciales), después de confirmar por otro medio que quien lo pide es el superadmin.

```bash
# Local
pnpm --filter api mfa:disable <correo>
# En el contenedor de la API
node dist/scripts/disable-mfa.js <correo>
```

En local, `mfa:disable` compila la API (`nest build`) y reemplaza la carpeta `dist`. Si `pnpm --filter api dev` está corriendo, se cae con `MODULE_NOT_FOUND`: vuelve a levantarlo después del script. En el contenedor no pasa, porque ahí no se compila.

El script quita el secreto, cierra todas las sesiones de esa cuenta (un token de acceso ya emitido puede durar hasta `JWT_ACCESS_TTL_SECONDS`) y deja `AUTH_MFA_DISABLED` en la auditoría. Después el superadmin entra con su contraseña y lo configura de nuevo. Si además sospecha que le robaron la contraseña, que la cambie.

## Variables de entorno

| Variable | Para qué |
|---|---|
| `MFA_ISSUER` | Nombre que aparece en la app de autenticación (`NexoEdu`). |
| `MFA_ENCRYPTION_KEY` | 32 bytes en base64 (`openssl rand -base64 32`). Cifra los secretos en la base con AES-256-GCM. Obligatoria en producción. |

Si la llave se pierde o se cambia, los secretos guardados ya no se pueden leer: hay que correr el script para cada superadmin y configurar el MFA otra vez.
