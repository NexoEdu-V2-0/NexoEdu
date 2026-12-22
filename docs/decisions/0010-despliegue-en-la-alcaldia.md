# 0010 — Despliegue en los servidores de la Alcaldía

- **Estado:** Propuesta
- **Fecha:** 2026-12-21
- **Decide:** Habith (Scrum Master y DevOps). Lo prepara Daniel.
- **¿Se aparta del PDF de arquitectura?:** No.
- **Historias:** HU-75 (NEXOEDU-314) y HU-66 (NEXOEDU-78), Sprint 4

## Contexto

En pruebas, Vercel, Render y Supabase ponen el TLS, los parches y la red. En la Alcaldía eso es responsabilidad nuestra y de su equipo. Todavía no tenemos acceso al servidor ni sabemos cómo es, así que la solución tiene que ser portable (ADR 0002), segura por defecto y fácil de explicar.

## Opciones

1. **Instalar todo directo en el servidor** (Node, nginx, Postgres, systemd): no pide Docker, pero es otro entorno distinto al que probamos y cada parche se hace a mano.
2. **Kubernetes:** sobra para un solo servidor y nadie del equipo lo opera.
3. **Docker Compose con las mismas imágenes de pruebas**, endurecidas: un archivo describe todo y se ensaya igual en cualquier máquina. Pide que la Alcaldía acepte Docker.

## Decisión

Opción 3, en `deploy/alcaldia/`.

**Red.** Solo el proxy publica puertos (80 y 443). `db` y `redis` están en una red interna de Docker, sin salida a internet ni puertos publicados. La API sí tiene salida, porque Brevo se llama por HTTP.

**Proxy.** Un nginx propio delante del de la web: TLS 1.2 y 1.3, redirección de 80 a 443 y HSTS. Manda todo a `web:3000`, que sigue reenviando `/api/` a la API como en pruebas. De ahí salen tres detalles:

- `TRUST_PROXY=2`, porque hay dos nginx delante de la API. Con `1`, todos los usuarios tendrían la IP del proxy y compartirían el límite de peticiones. El proxy pisa el `X-Forwarded-For` del cliente para que nadie invente su IP.
- `client_max_body_size` es 6 MB, uno más que `IMPORT_MAX_FILE_MB`: el formulario pesa un poco más que el archivo, y con 5 exactos se rechazaría uno válido de 5 MB. El límite real lo valida la API.
- El log de peticiones no guarda la query ni el Referer, y tapa el token de los enlaces de activación y de recuperar contraseña. El log del nginx de la web se apaga porque repetiría lo mismo sin ese cuidado.

**Contenedores.** Versión fija, usuario no root, `cap_drop: ALL`, `no-new-privileges`, disco de solo lectura (con `tmpfs` o volumen donde hace falta escribir), límite de memoria y rotación de logs.

**Base de datos.** `scram-sha-256` en todas las conexiones. La primera vez se crea `nexoedu_migrator`, dueño de la base y sin ser superusuario; los demás roles salen de `roles.sql` (ADR 0009). La API nunca recibe la clave del superusuario. `roles.sql` tiene su propio servicio (`roles`) porque necesita `psql`, que la imagen de `migrate` no trae.

**Secretos.** Un `.env` con permisos 600, con claves nuevas y distintas a las de pruebas. Cada servicio recibe solo las variables que usa. La API no arranca si queda un valor de ejemplo.

**Imágenes.** Se construyen en el servidor desde el tag de la versión (`v2.0.0`). Así no hace falta un registro ni sus credenciales.

**Correo.** Brevo. `SmtpMailAdapter` no soporta usuario ni TLS (se hizo para Mailpit), así que el SMTP de la Alcaldía no es solo cambiar `MAIL_PROVIDER`: hay que ampliarlo antes.

## Consecuencias

- El servidor necesita salida a internet para construir las imágenes (Docker Hub y npm) y para Brevo. Si la Alcaldía no la permite, hay que construir afuera y llevar las imágenes con `docker save` y `docker load`.
- Los límites de memoria suman unos 2,5 GB con todo arriba. Proponemos mínimo 4 GB de RAM. Es un punto de partida: con 300 colegios hay que medir (`docs/context/DEBT.md`).
- **Riesgo aceptado:** `nexoedu_migrator` puede crear roles, porque `roles.sql` corre con él, y la API conserva `DIRECT_URL` para crear colegios (ADR 0009). No puede volverse superusuario.
- El puerto publicado es solo IPv4. Por IPv6, Docker mostraría a la API una misma IP para todos los usuarios.
- HSTS va sin `includeSubDomains` ni `preload`: el dominio es de la Alcaldía y podría afectar otros sitios suyos.
- Si la base queda en otro servidor, la conexión tiene que ir con TLS y verificar el certificado. No está configurado ni probado: aquí la base corre en la misma máquina y no sale de la red de Docker.
- El firewall, SSH, los parches y la retención de logs son pasos del runbook (HU-66). Los respaldos son HU-65. El escaneo de imágenes con Trivy va en el CI.

## Preguntas abiertas para la Alcaldía

1. ¿Aceptan Docker? ¿Qué sistema operativo, memoria y disco tiene el servidor?
2. ¿Quién lo administra y desde qué IPs se entra por SSH?
3. ¿Qué dominio se usa? ¿El certificado lo dan ustedes o usamos Let's Encrypt? Let's Encrypt pide que el puerto 80 sea visible desde internet.
4. ¿El servidor tiene salida a internet?
5. ¿La base puede vivir en el mismo servidor o debe ir en uno de la Alcaldía?
6. ¿Brevo está permitido o exigen su SMTP? ¿Qué dominio y remitente usamos?
7. ¿A qué correo llegan las alertas de seguridad (`ALERT_EMAIL_TO`)?
8. ¿Cuánto tiempo se guardan los logs, y dónde? Docker conserva 200 MB por contenedor y los pierde al recrearlo.
