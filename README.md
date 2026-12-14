# Lost Things · Android + web

Base funcional de MVP. **No incluye un APK firmado ni un servicio publicado.** Las pruebas de Google Maps en dispositivo y el lanzamiento requieren claves y cuentas del operador. Usar datos sintéticos hasta completar los requisitos de producción.

El [plan de producto y arquitectura](docs/Plan_tecnico_Lost_Things.md) explica alcance, privacidad, monetización y fases. [VALIDACION.md](docs/VALIDACION.md) registra las comprobaciones realizadas y sus límites.

## Incluye

- React Native + Expo + TypeScript: explorar, publicar, cuenta, reclamos/chat, beneficios, moderación y validación de cupones para comercios.
- Android: Google Maps nativo; web: Maps JavaScript API. Se elige un punto privado y se publica una zona aproximada. Filtros por radio, categoría y tipo de aviso.
- FastAPI, PostgreSQL/PostGIS, SQL parametrizado, permisos por recurso, Argon2id, JWT con sesión revocable y vencimiento a los 30 minutos. Verificación de correo, recuperación y eliminación de cuenta.
- Fotos opcionales: máximo tres, hasta 4 MB cada una; se recodifican sin metadatos y requieren revisión. **Las fotos de documentos están bloqueadas.**
- Confirmación doble de devolución, puntos aprobados por un moderador distinto de los participantes y canjes transaccionales con clave de idempotencia.
- Docker Compose de desarrollo, migración inicial, pruebas, ejemplos de permisos de producción y CI.

## Requisitos

Docker con Compose, Node.js 24, npm, Python 3.12 para scripts y Android Studio si vas a ejecutar un emulador o compilar localmente. Para generar el APK mediante EAS necesitás una cuenta Expo. Las versiones de cliente quedan fijadas en `package-lock.json`.

## Arranque local

Desde la carpeta `lost-things`:

```bash
python scripts/setup_env.py
docker compose up --build -d
docker compose logs api migrate
```

El script genera secretos locales nuevos y no sobrescribe una configuración existente. La migración se ejecuta una vez; no se borran datos al reiniciar.

- API: http://localhost:8000/health
- OpenAPI/Swagger: http://localhost:8000/docs
- Correos locales: http://localhost:8025 (Mailpit, **sólo desarrollo**, no envía a terceros).

En otra terminal:

```bash
cd client
npm ci
npm run web
```

Abrí http://localhost:8081. Sin clave de Maps aparece un aviso y podés usar coordenadas manuales; no se inventa un mapa ni publicaciones. Creá una cuenta, leé el código en Mailpit, ingresá y verificalo desde Cuenta.

Para preparar moderación:

```bash
docker compose exec api python -m app.manage create-admin moderacion@example.com
```

La contraseña se pide por entrada oculta. No hay administradores, empresas ni cupones precargados.

## Google Maps

En `client/.env`:

```dotenv
EXPO_PUBLIC_API_URL=http://localhost:8000
EXPO_PUBLIC_GOOGLE_MAPS_WEB_API_KEY=tu_clave_web_restringida
GOOGLE_MAPS_ANDROID_API_KEY=tu_clave_android_restringida
```

1. Habilitá Maps JavaScript API para web y Maps SDK for Android para Android en Google Cloud.
2. Creá **dos claves distintas**. Restringí web por referrers HTTP de tus dominios autorizados; Android por paquete `org.lostthings.app` + SHA-1 de la firma. Restringí además cada clave a su API.
3. Separá desarrollo/producción y certificados debug/Play App Signing. Reconstruí el binario al cambiar la configuración nativa.
4. Activá alertas de presupuesto y cuotas para APIs facturables. Las alertas de presupuesto no garantizan un corte de consumo.

Las claves de Maps se incorporan al cliente y son identificadores restringidos, no secretos del backend. `JWT_SECRET`, `ENCRYPTION_KEY` y credenciales de base/SMTP no deben aparecer en Expo ni en variables `EXPO_PUBLIC_*`.

Se fija el punto tocando el mapa; no se utiliza Places ni geocodificación para la búsqueda de los avisos. PostGIS realiza las consultas por cercanía.

## Android

Para un emulador, configurá `EXPO_PUBLIC_API_URL=http://10.0.2.2:8000` y ejecutá:

```bash
cd client
npm run android
```

También podés iniciar Metro con `npm start` y abrir en un cliente de desarrollo compatible. Para un teléfono físico usá un endpoint HTTPS de desarrollo; el Compose publica la API sólo en loopback. Por USB, `adb reverse tcp:8000 tcp:8000` permite acceder al servidor local mediante `http://localhost:8000` en un cliente de desarrollo. Una compilación de distribución debe usar HTTPS.

Para un APK de instalación interna mediante EAS:

```bash
cd client
npx eas-cli login
npx eas-cli build:configure
npx eas-cli build --platform android --profile preview
```

Configurá las variables para el entorno de build en tu proyecto EAS. No agregues secretos a Git. El perfil `preview` solicita APK; `production` solicita AAB para Google Play. Revisá paquete, versión y certificado con la cuenta del operador antes de publicar.

`npm run build:android-js` sólo valida la exportación del código JavaScript/Hermes de Android; **no genera ni prueba un APK**.

## Conector para IA (MCP)

La API publica un servidor MCP en `https://api.lostthings.us/mcp` (Streamable HTTP sin estado, respuestas JSON, sin autenticación). Sirve para agregar Lost Things como conector en Claude u otro asistente compatible.

| Herramienta | Qué hace |
|---|---|
| `search_lost_and_found` | Busca avisos activos cerca de un lugar escrito en texto (o de coordenadas), con filtros de tipo y categoría. Devuelve el enlace `?post=` de cada aviso. |
| `get_post` | Muestra un aviso activo y cómo reclamarlo. |
| `create_post_draft` | Prepara un aviso y devuelve un enlace `?draft=` que vence a las 24 horas. La persona lo abre, ingresa, revisa y publica; después pasa por moderación. |

- La IA nunca publica por su cuenta y no recibe correos, ubicaciones exactas, pruebas privadas ni chats.
- Los borradores guardan sólo texto público validado (sin documentos, teléfonos, correos ni enlaces). El token se guarda como hash; `cleanup` borra los vencidos.
- Los lugares en texto se ubican con OpenStreetMap (Nominatim): un pedido por segundo como máximo, con caché y atribución.
- `GET` y `DELETE` en `/mcp` responden 405. Los límites por IP son de 120 búsquedas por minuto y 60 borradores por hora.
- `client/public/llms.txt` anuncia el servidor.

Para agregarlo en Claude: Configuración → Conectores → Agregar conector personalizado, con nombre `Lost Things` y la URL de arriba.

## Empresas y cupones

Desde `/docs`, con el token de una cuenta administradora:

1. `POST /admin/partners` con `{ "name": "Comercio aliado" }`.
2. `POST /admin/coupons` con el `partner_id` real, título, condiciones, costo en puntos, stock y vencimiento ISO con zona horaria.
3. El comercio crea/verifica su cuenta; un operador asigna su membresía:

```bash
docker compose exec api python -m app.manage partner-member comercio@example.com UUID_EMPRESA
```

El rol `partner` puede consumir códigos **sólo de sus empresas**. El usuario canjea desde Beneficios; el comercio introduce el código allí mismo para marcarlo usado. No se cobra dinero ni se promete una equivalencia entre puntos y moneda.

## Pruebas

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
ruff check app tests
ruff format --check app tests
pytest tests/test_security.py -q
```

Para integración creá **una base vacía exclusiva de pruebas** con PostGIS habilitable. No uses `lost` con datos reales. Los tests se niegan a borrar una base que ya tenga la tabla `users`.

```bash
TEST_DATABASE_URL=postgresql://usuario:clave@localhost:5432/lost_test pytest -q
```

Creá otra base vacía para repetir la ejecución. El fixture instala el esquema y conserva sus datos sintéticos. Sin `TEST_DATABASE_URL` se omiten las pruebas de integración, sin presentarlas como aprobadas.

Cliente:

```bash
cd client
npm run typecheck
npx expo install --check
npm run build:web
npm run build:android-js
```

Cada exportación reemplaza `client/dist`; para desplegar la web, ejecutá `build:web` como último paso. CI valida ambas exportaciones por separado.

## Retención y operación

Programá diariamente, en un scheduler del despliegue y con credenciales de operador:

```bash
docker compose exec -T api python -m app.manage cleanup
```

La tarea no queda programada por entregar este código. Debe operar y monitorearse antes de recibir usuarios reales. Los borradores de `client/public/privacy.html` y `terms.html` describen sus plazos propuestos; falta identificar al responsable y su contacto y definir copias de seguridad, transferencias y atención de derechos. `delete-account.html` enlaza a la eliminación desde la web.

## Antes de producción

- HTTPS, dominio y API accesibles; correo real con SPF/DKIM/DMARC y credenciales por entorno. Si existe `RESEND_API_KEY`, los correos salen por la API HTTPS de Resend (Railway no permite SMTP saliente en los planes Free, Trial y Hobby); si no, por SMTP.
- Una cuenta de migración y otra de API sin superusuario, sin creación de esquema y sin UPDATE/DELETE sobre el libro de puntos. Ver `docs/runtime-permissions.sql`. El usuario del Compose es de desarrollo.
- Respaldos cifrados, restauración probada, separación de la clave de cifrado respecto de los respaldos y plan de rotación/recuperación de claves.
- Proxy con límite de tamaño de cuerpo y protección de abuso. Ver `docs/nginx.example.conf`. Deshabilitar logs de cuerpos, tokens y query strings con coordenadas. Configurar proxies confiables antes de utilizar una IP reenviada para límites por cliente; por defecto la API no confía en cabeceras reenviadas y puede agrupar clientes detrás de un proxy.
- Moderadores disponibles, reglas, atención a reportes, recuperación de cuentas y proceso para incidentes. MFA para operadores antes de abrir el panel a Internet.
- Pruebas reales de Maps Android/web, permisos de ubicación, negación de permisos, fotos, firma, red lenta, accesibilidad y eliminación.
- Política final, términos y sección Data safety de Play Console, enlace externo de eliminación, revisión de SDKs y del régimen de objetos hallados.

Más adelante: fotos en object storage privado, notificaciones push, matching asistido, SMS/KYC opcional proporcional al riesgo, MFA, OIDC, streaming/WebSockets y un portal empresarial completo. No se implementan en esta entrega.
