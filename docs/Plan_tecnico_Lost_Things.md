# Lost Things — plan técnico y de producto

**Enfoque:** Android como plataforma principal, con una aplicación web que comparte la mayor parte del código. Piloto para personas adultas, inicialmente en una ciudad/zona de Argentina. Fecha: 25 de octubre de 2026.

**Entrega:** código fuente de un MVP de desarrollo, esquema SQL, API, pantallas, pruebas y guía de arranque. No equivale a un APK firmado, a un despliegue productivo ni a una aprobación de Google Play. Las credenciales y los comercios reales se configuran por el operador.

## 1. Visión del producto

Lost Things conecta a una persona que perdió un objeto con alguien que lo encontró. Su propuesta es reducir el tiempo y el riesgo de la devolución mediante avisos cercanos, una prueba privada de pertenencia y comunicación dentro de la app.

El servicio esencial —buscar, publicar, reclamar y conversar— es gratuito. Los puntos reconocen devoluciones verificadas y permiten acceder a promociones de empresas; no son una condición para entregar un objeto ni representan dinero o una garantía de recuperación.

### Decisiones de alcance

- Categorías: documentos, billeteras, llaves, electrónicos, mascotas y otros. No se admiten avisos de personas desaparecidas, ventas ni bienes ilegales.
- El autor marca el **punto exacto** en el mapa. El punto se conserva cifrado y se publica sólo una **zona aproximada**. Es una decisión de privacidad, no una limitación de Google Maps.
- Documentos: tipo y descripción genérica en público. Sin fotos, número completo, domicilio, fecha de nacimiento, firma, QR ni nombre completo. No se recopila una copia del DNI para abrir cuenta.
- Recompensa piloto: 100 puntos después de una devolución confirmada por ambas partes y aprobada por un moderador ajeno a ellas. Topes: tres devoluciones premiadas por semana y una por pareja de cuentas en 30 días. Estos topes reducen abuso; no resuelven identidades múltiples.
- La verificación básica comprueba control de correo y elementos privados de pertenencia. **No acredita identidad legal ni reemplaza un procedimiento de KYC.**

Métrica principal: porcentaje de avisos que termina en devolución confirmada. Métricas secundarias: tiempo al primer contacto útil, tiempo a devolución, reportes por 100 avisos, tiempo de moderación, cupones usados y costo operativo por devolución. No registrar cuerpos de chats ni coordenadas exactas en analítica.

## 2. Arquitectura inicial

| Capa | Elección | Motivo |
|---|---|---|
| Android + web | React Native, Expo y TypeScript | Comparte componentes, validaciones y flujos; mantiene mapa nativo en Android. |
| Mapa Android | `react-native-maps`, proveedor Google | Pin por toque y marcadores sobre Google Maps nativo. |
| Mapa web | Maps JavaScript API con `@vis.gl/react-google-maps` | Implementación específica para navegador; la librería nativa no se usa en web. |
| API | FastAPI, Python 3.12, REST/OpenAPI | Monolito fácil de mantener, validación de entrada y contrato explorable en `/docs`. |
| Base de datos | PostgreSQL 16 + PostGIS | Transacciones, bloqueos, índices espaciales y búsquedas de cercanía en metros. |
| Identidad | Argon2id, JWT de 30 minutos y tabla de sesiones | Contraseñas no reversibles, sesión revocable y roles consultados en servidor. |
| Correo | SMTP; Mailpit sólo en desarrollo | Verificación y recuperación sin integrar un proveedor adicional en la base. |
| Fotos | Bytes JPEG privados en PostgreSQL, con límites | Reduce infraestructura para un piloto chico y permite borrado transaccional. Migrar a object storage privado al crecer. |
| Operación | Docker Compose para desarrollo y CI | Entorno reproducible. Producción requiere HTTPS, roles mínimos, respaldo y atención de incidentes. |

```mermaid
flowchart TD
  A["App Android"] --> C["API FastAPI"]
  B["App web"] --> C
  A --> D["Google Maps"]
  B --> D
  C --> E["PostgreSQL y PostGIS"]
  C --> F["Correo SMTP"]
  G["Moderación y comercios"] --> C
```

El cliente nunca recibe credenciales de PostgreSQL ni claves de cifrado. Toda lectura/escritura privada pasa por la API, que verifica pertenencia al recurso. En esta arquitectura no se expone la base a clientes ni se depende de RLS para autorizar solicitudes.

El monolito contiene módulos de autenticación, avisos, reclamos/chat, moderación y beneficios. Se puede escalar la API con varias réplicas porque sesiones, límites, stock y saldos se guardan en PostgreSQL. El pool es de hasta diez conexiones por réplica: dimensionarlo junto con el límite de conexiones de la base.

### Geolocalización sin filtrar el punto privado

1. El cliente envía latitud/longitud elegidas por el autor. Se cifra ese dato con Fernet y se guarda en `exact_location_cipher`.
2. El servidor proyecta a Web Mercator, ajusta a una grilla estable de 500 unidades de la proyección y vuelve a WGS84. La escala en tierra varía con la latitud: no se presenta como una celda geográfica de exactamente 500 metros.
3. Las respuestas públicas contienen ese punto representativo y muestran una incertidumbre aproximada de 400 metros, sin dirección exacta ni distancia al punto oculto. Se limitan latitudes a ±80° para este piloto.
4. La búsqueda por radio se ejecuta **contra `public_location`**. Buscar contra la coordenada privada permitiría inferirla haciendo muchas consultas. Por esta decisión, los resultados en el borde del radio son aproximados.
5. Radios de API: 500–20.000 metros. El cliente ofrece 500 m, 2, 5 y 10 km. Filtros de categoría/tipo y páginas de 30 resultados con un límite de profundidad.

Consulta principal, usando parámetros enlazados de psycopg:

```sql
CREATE INDEX posts_geo_idx ON posts USING gist(public_location);

SELECT id, title, category
FROM posts
WHERE status = 'active'
  AND expires_at > now()
  AND ST_DWithin(
    public_location,
    ST_SetSRID(ST_MakePoint(%s, %s), 4326)::geography,
    %s
  );
-- Parámetros en orden: longitud, latitud, radio_en_metros.
```

PostGIS documenta `ST_DWithin` como una consulta compatible con índices espaciales; con `geography` la distancia se expresa en metros [1]. Google Maps se usa para visualizar y seleccionar; buscar avisos no consume Places Nearby Search.

### Integración y costos de Maps

Habilitar Maps SDK for Android y Maps JavaScript API. Usar claves diferentes: Android restringida por paquete y SHA-1; web restringida por dominios/referrers. Restringir cada clave además a la API necesaria y separar desarrollo/producción [2, 3]. Las claves de cliente son visibles y su protección depende de esas restricciones.

La tabla oficial consultada muestra Dynamic Maps web con 10.000 eventos mensuales sin cargo y USD 7 por 1.000 en el primer tramo pago; Maps SDK figura con uso sin cargo ilimitado en ese SKU [4]. No implica que todos los servicios de Google Maps sean gratuitos. Ejemplo aritmético: 30.000 cargas web en ese tramo = aproximadamente USD 140, sin impuestos ni otros SKUs. Confirmar la tarifa y el SKU aplicable en el momento del lanzamiento. No se contratan servicios en esta entrega.

Evitar recrear el mapa en cada render y no habilitar Places, rutas ni geocodificación hasta que una necesidad concreta lo justifique. Alertas de presupuesto más cuotas de API; una alerta de presupuesto por sí sola no detiene la facturación.

### Camino de crecimiento

Primero medir. Al crecer: mover imágenes a un bucket privado y servir únicamente versiones aprobadas con acceso controlado; agregar outbox/cola para correos y notificaciones, Redis si el volumen lo exige, índices/paginación por cursor y WebSockets para chat. OIDC y MFA para operadores antes de abrir el panel públicamente. No hacen falta microservicios para el MVP.

## 3. Modelo de datos

El SQL completo está en `backend/migrations/001_initial.sql`.

| Entidad | Campos y relaciones principales | Privacidad o integridad |
|---|---|---|
| `users` | UUID, correo único, alias, hash, verificación, rol, aceptación de términos/edad | Correo y hash nunca se incluyen en un aviso público. |
| `auth_sessions` / `email_tokens` | Usuario, vencimiento, propósito y hash del código de correo | Revocación, expiración y códigos de un solo uso. |
| `posts` | Autor, perdido/encontrado, categoría, título, descripción, fecha, estado, punto público y punto privado cifrado | Estado inicial pendiente. La ubicación privada se excluye explícitamente de DTOs públicos. |
| `photos` | Aviso, JPEG recodificado, fecha | Máximo tres. Ninguna foto es pública antes de aprobar el aviso. |
| `claims` | Aviso, reclamante, prueba cifrada, estado | Un reclamo por cuenta/aviso y un solo reclamo aceptado por aviso. |
| `messages` | Reclamo, remitente, texto cifrado, fecha | Sólo participantes. Moderación accede a mensajes de conversaciones reportadas con auditoría. |
| `returns` | Aviso/reclamo únicos, dueño, hallador, confirmaciones y estado de premio | No se permiten dueño y hallador iguales. |
| `blocks` / `reports` | Bloqueos por usuario; motivo y detalle cifrado de reporte | Bloquear impide contacto en ambos sentidos; un reporte no prueba abuso por sí mismo. |
| `partners` / `partner_members` | Empresa, estado y usuarios autorizados del comercio | Un comercio sólo consume cupones de sus empresas. |
| `coupons` | Empresa, promoción, términos, costo en puntos, stock, vencimiento, activo | Condiciones, vencimiento y stock explícitos. |
| `redemptions` | Usuario, cupón, clave de idempotencia, hash/cifrado de código, estado | Código impredecible y de un solo uso; no se usa un código global compartido. |
| `points_ledger` | Usuario, variación de saldo, devolución/canje únicos, fecha | Saldo = suma de movimientos. La API no recibe un saldo editable del cliente. |
| `audit_log` / `rate_buckets` | Decisiones/accesos de moderación y límites de solicitudes | Sin cuerpos de chats ni coordenadas en auditoría. IP en clave HMAC y retención acotada del límite. |

### Estados

Aviso: `pending → active → matched → returned`. Moderación puede pasar a `hidden`; los avisos abiertos o coordinaciones sin completar vencen. Reclamo: `pending → accepted/rejected`. Premio: `awaiting → pending → approved/rejected`. Cupón: `issued → used/cancelled`, con vencimiento validado por servidor.

El rol de dueño/hallador depende del tipo de aviso. En uno encontrado, el autor es hallador; en uno perdido, el autor es dueño. Esta distinción evita premiar al dueño por recuperar su objeto.

### Canje seguro

El código real en `backend/app/rewards.py` abre una transacción, bloquea la fila del usuario y la del cupón, revisa saldo/stock/vencimiento, inserta el canje, descuenta stock y agrega un movimiento negativo. Si una operación falla, no se descuenta parcialmente.

```python
# Esquema resumido; implementación completa y parametrizada en rewards.py.
with transaction() as conn:
    lock_user(conn, user_id)
    existing = find_by_idempotency_key(conn, user_id, key)
    if existing:
        return existing
    coupon = lock_coupon(conn, coupon_id)
    validate_balance_stock_and_expiry(conn, user_id, coupon)
    redemption = issue_private_single_use_code(conn, user_id, coupon)
    decrement_stock(conn, coupon_id)
    append_points_debit(conn, user_id, redemption)
```

Este bloque explica el algoritmo; los helpers de ese ejemplo son descriptivos, no una API adicional. La implementación ejecutable usa SQL y funciones reales en los archivos entregados.

## 4. Flujos de usuario

### A. Publicar algo perdido o encontrado

Crear cuenta → aceptar normas y mayoría de edad → verificar correo → elegir tipo/categoría/fecha → escribir descripción genérica → fijar pin → adjuntar hasta tres fotos, salvo documentos → enviar → revisión humana → publicación activa.

Agregar una foto a un aviso activo lo devuelve a revisión. Así no se puede aprobar un texto inocuo y después agregar una imagen con un DNI.

### B. Buscar y reclamar

Buscar sin cuenta por zona/radio/categoría → abrir aviso → ingresar con correo verificado → aportar una prueba privada que no esté publicada → iniciar conversación. Para una billetera, por ejemplo, describir una costura o contenido no expuesto; para un documento, datos mínimos parciales y comprobación presencial, sin escanearlo.

Quien publicó compara la prueba, puede pedir otro detalle y aceptar o rechazar. La UI aclara que un correo verificado no prueba titularidad. No se revela automáticamente teléfono, correo ni punto exacto a quien simplemente toque “es mío”.

### C. Devolver y recibir puntos

Aceptar reclamo → coordinar en un espacio público o punto institucional → dueño confirma recepción → hallador confirma entrega → caso pendiente de recompensa → moderación independiente revisa → acredita 100 puntos.

No se permite autoclaim, un segundo premio por la misma devolución ni la aprobación por un moderador participante. Confirmaciones de dos cuentas pueden ser ficticias; por eso los premios requieren revisión y el piloto debe comenzar con beneficios de valor acotado y un presupuesto de promociones acordado con los comercios.

### D. Canjear un beneficio

Ver saldo y condiciones → elegir cupón → emitir código privado → mostrarlo al comercio → personal autenticado valida → queda usado. La misma solicitud reintentada con igual clave devuelve el mismo canje; un código ya usado se rechaza.

### E. Reportar, bloquear y borrar

Aviso o chat → reportar motivo → moderación revisa → mantiene/oculta contenido y registra motivo. Bloquear corta la interacción aunque la otra persona conserve el ID de la conversación. El borrado de cuenta exige contraseña, elimina contenido y cancela códigos pendientes; conserva transacciones disociadas.

La app ofrece eliminación desde Cuenta y la web incluye `delete-account.html`. Para Google Play, la ruta externa debe estar desplegada y accesible, además del mecanismo dentro de la app [5].

## 5. Privacidad y seguridad

| Información | Vista pública | Tratamiento |
|---|---|---|
| Tipo de objeto, fecha, categoría, descripción genérica | Sí, después de revisar | No incluir direcciones ni detalles que prueben por sí solos la propiedad. |
| Foto del objeto común | Opcional, aprobada | Se eliminan EXIF/GPS y se comprueba el contenido humano. |
| Foto de DNI, licencia o pasaporte | No | Rechazada en categoría documentos; también debe rechazarse si se intenta publicar en otra categoría. |
| DNI completo, firma, QR, tarjeta bancaria | No | No son necesarios para el servicio y facilitan suplantación/fraude. |
| Punto exacto | No | Cifrado; sólo lo recupera el autor. Se elimina según retención. |
| Correo y teléfono | No | Correo para cuenta; no se pide teléfono en el MVP. |
| Prueba de pertenencia y chat | No | Cifrados en servidor, con autorización por participante. No hay cifrado de extremo a extremo. |
| Código de cupón | No | Sólo usuario y comercio autorizado al validarlo. |

Las expresiones regulares bloquean patrones obvios de documentos, teléfono, correo o enlaces; no reconocen todo dato personal ni sustituyen la revisión humana. Las fotos se validan por contenido, no por nombre de archivo; se limitan bytes y píxeles y se recodifican. El proxy debe limitar el tamaño de la petición antes de que llegue al parser multipart.

Autenticación: hash Argon2id; JWT firmado, con emisor/audiencia/vencimiento y sesión vigente en base. Android guarda sesión en SecureStore; web sólo en memoria, por lo que recargar exige volver a ingresar. Se omiten refresh tokens para acotar el MVP. Contraseñas de 12 o más caracteres; código de correo de alta entropía, hash persistido y vigencia de 30 minutos. Recuperar contraseña revoca sesiones.

Producción: HTTPS, SMTP TLS, límites de abuso, cuentas separadas de DB, auditoría sin PII, dependencias revisadas y copias cifradas con prueba de restauración. La cuenta de Compose tiene permisos de desarrollo; `docs/runtime-permissions.sql` contiene un esquema de permisos mínimos para una cuenta de API distinta de la de migraciones. No se publica el panel de operadores sin MFA o un control de acceso equivalente.

### Retención propuesta e implementada por el comando de limpieza

- Avisos abiertos/coordinaciones sin completar: vencen a 60 días; purga 30 días después.
- Devoluciones completadas: pruebas, mensajes y pin exacto se borran a 30 días; aviso se purga a 90 días. El libro de puntos conserva el saldo.
- Reportes resueltos: 90 días. Auditoría: 180 días. Los reportes aún abiertos requieren seguimiento; no se borran como resueltos automáticamente.
- Cuenta borrada: elimina avisos/fotos/pruebas/conversaciones y datos de acceso; cancela códigos activos y elimina vínculo de usuario en transacciones retenidas.
- Copias de seguridad: fijar un plazo real antes del lanzamiento y repetir supresiones tras una restauración. No prometer borrado de backups instantáneo.

El operador debe **programar y monitorear** `python -m app.manage cleanup`. La entrega incluye el comando; no crea un scheduler ni mantiene un servicio ejecutándose. Retenciones excepcionales por disputas/obligaciones legales requieren un proceso adicional documentado.

## 6. Plan de MVP

### Primera versión incluida en el código

Registro, verificación y recuperación por correo; perdido/encontrado con categorías y fecha; pin y radio; fotos moderadas con bloqueo de documentos; chat por reclamo; aceptar/rechazar; doble confirmación; puntos aprobados; empresas, cupones y canje de un solo uso; reportes, bloqueo, panel de moderación, borrado de cuenta y limpieza.

El chat usa consulta periódica sólo mientras está abierto. Las empresas y sus cupones se administran mediante endpoints autenticados; el portal comercial completo queda fuera. No hay promociones reales precargadas.

### Secuencia sugerida para llevarlo a un piloto real

| Etapa | Objetivo | Criterio de salida |
|---|---|---|
| 1 | Identidad del responsable, reglas, moderación y ciudad piloto | Política y atención de derechos definidas; datos de prueba. |
| 2 | Entorno, Maps, SMTP, DB y copia de seguridad | Flujo cuenta→aviso probado en web y Android real. |
| 3 | Reclamos y devoluciones | Prueba de ajeno/rechazo/bloqueo y entrega supervisada correctas. |
| 4 | Comercios iniciales y beneficios pequeños | Acuerdo de stock/términos, canje real y prevención de doble uso. |
| 5 | Seguridad final, accesibilidad y Google Play | APK/AAB firmado, políticas públicas, Data safety y prueba cerrada. |

Estimación de planificación: aproximadamente 4–6 semanas para endurecer y validar un piloto con una persona full-stack y apoyo puntual de diseño, legal y moderación. No es una cotización ni un plazo garantizado; depende de las cuentas de proveedores, revisión de políticas y pruebas en dispositivos.

### Fases posteriores

Notificaciones push y alertas guardadas; coincidencias sugeridas por categoría/texto/zona; fotos en almacenamiento de objetos; validación de empresas y puntos de entrega; portal B2B multisucursal; QR de comercios; MFA/OIDC y recuperación avanzada; mensajes en tiempo real. iOS puede aprovechar el código, pero no se configura ni se valida en esta entrega. OCR/redacción asistida sólo como apoyo a moderación, sin abrir fotos de documentos por defecto.

No incluir inicialmente dinero entre particulares, escrow, pagos por documentos, rastreo permanente, reconocimiento facial, ranking público de identidad ni una IA que decida automáticamente quién es dueño.

## 7. Estrategia de monetización

| Opción | Evaluación | Recomendación |
|---|---|---|
| Plan empresarial | Campañas de cupones, múltiples sucursales, validadores y estadísticas agregadas de canjes | Principal vía futura: ingreso recurrente sin cobrar por ayudar. El beneficio debe justificar el descuento para el comercio. |
| Patrocinio local | Una empresa financia promociones o visibilidad identificada como patrocinio | Adecuado para el piloto; separar de resultados y reclamos. |
| Publicidad contextual por zona amplia | Usar barrio/comuna seleccionados, sin historial de movimientos, chats ni datos de documentos | Sólo más adelante y con límites de frecuencia; no vender coordenadas ni audiencias de personas que perdieron DNI. |
| Destacar avisos de particulares | Puede dar visibilidad, pero favorece a quien paga cuando la persona está vulnerable | No lanzarlo en el MVP. Si se agrega, limitar a objetos no documentales, distinguir el espacio pago y conservar búsqueda orgánica y contactos gratuitos. |
| Comisiones de comercios por cupón usado | El comercio paga por un resultado que puede medirse | Posible, con acuerdo explícito y sin trasladar un cobro al usuario que recupera el objeto. |
| Donaciones voluntarias | Aporta comunidad; ingreso poco previsible | Complementaria, después de ayudar y sin exigir un aporte. |

Los descuentos solos no producen ingresos para la plataforma: hace falta un contrato de patrocinio, abono o comisión. Tampoco deben financiarse prometiendo descuentos inexistentes. Limitar stock, vencimiento y costo para el aliado.

Ejemplo de hipótesis comercial, **no pronóstico**: 12 empresas a un equivalente de USD 15 mensuales producen USD 180 brutos. Restar infraestructura, mapas web, correo, soporte, moderación, impuestos y costo de promociones antes de hablar de rentabilidad. Validar disposición a pagar con comercios de una zona primero.

No cobrar por reclamar, ver el contacto, enviar mensajes, retirar un documento o acceder a herramientas de privacidad. Evitar anuncios dentro de una conversación de devolución. Los reportes comerciales deben ser agregados y evitar grupos pequeños que permitan identificar usuarios.

## 8. Riesgos legales y de privacidad

El marco inicial es argentino por el contexto del piloto; no implica cobertura legal de otros países.

1. **Datos personales.** La Ley 25.326 exige considerar finalidad, información al titular, calidad/minimización, seguridad, derechos y transferencias internacionales. El consentimiento del publicador no autoriza por sí solo a divulgar la identidad de la persona de un DNI encontrado. Revisar el registro de bases y las obligaciones aplicables con AAIP [6, 7]. Un DNI es dato personal de alto riesgo en este producto; no debe confundirse automáticamente con la categoría jurídica específica de “datos sensibles” del artículo 2.
2. **Cosas halladas.** El art. 1955 del Código Civil y Comercial contempla restitución y, cuando no se identifica a quien tiene derecho, entrega a la policía del lugar. El art. 1956 regula gastos/recompensa. La app no reemplaza esas obligaciones y sus puntos comerciales no se presentan como sustitución de una recompensa legal [8]. Revisar procedimientos especiales para documentos y mascotas antes de operar en cada jurisdicción.
3. **Suplantación, extorsión y seguridad física.** Pruebas parciales, chat privado, bloqueo, moderación y entrega en lugar público reducen riesgo. No eliminan la posibilidad de un reclamante falso. Un proceso institucional de entrega puede ser más conveniente para documentos de alto riesgo.
4. **Fraude de puntos.** Dos cuentas pueden simular una devolución. Límites e intervención humana son controles iniciales, no una garantía. Mantener beneficios pequeños, revisar duplicados y prever reversión/reclamos en una fase posterior.
5. **Google Play.** La política de contenido generado por usuarios exige términos, moderación y mecanismos de reporte/bloqueo [9]. También se necesita política de privacidad coherente con los SDKs, Data safety y eliminación de cuenta dentro/fuera de la app [5]. No se garantiza aprobación por tener estas pantallas.
6. **Promociones y consumo.** Acordar con cada empresa condiciones, stock, vigencia, responsables del descuento y resolución de reclamos. No sugerir afiliaciones sin contrato ni usar marcas ajenas como si fueran socios confirmados.
7. **Niñez y animales.** El piloto es para adultos con declaración de edad; esa declaración no equivale a verificación fuerte. Mascotas requieren cuidados y verificación de pertenencia específicos. No se habilita un directorio de personas ni se publican datos de menores.

## 9. Mapa del código y ejemplos principales

| Archivo | Responsabilidad |
|---|---|
| `client/App.tsx` | Navegación, sesión, estados y acceso a pantallas. |
| `client/src/components/Map.native.tsx` / `Map.web.tsx` | Google Maps Android y web. |
| `client/src/Publish.tsx` / `Explore.tsx` | Publicación, selección privada y búsqueda por radio. |
| `client/src/Inbox.tsx` | Pruebas, chat, confirmaciones, reporte y bloqueo. |
| `client/src/Benefits.tsx` | Canje del usuario y validación del comercio. |
| `backend/app/security.py` | Cifrado, autenticación, roles, bloqueo y límites. |
| `backend/app/posts.py` | DTO público, consulta geoespacial y fotos. |
| `backend/app/claims.py` | Autorización por conversación y flujo de devolución. |
| `backend/app/rewards.py` | Saldo, stock, idempotencia y código de un solo uso. |
| `backend/app/moderation.py` | Cola, reportes, acceso auditado y aprobación de puntos. |
| `backend/app/manage.py` | Migración, operadores, membresías y retención. |

Ejemplo Android de la implementación compartida:

```tsx
<MapView
  provider={PROVIDER_GOOGLE}
  initialRegion={{ ...center, latitudeDelta: 0.055, longitudeDelta: 0.055 }}
  onPress={event => onPick?.(event.nativeEvent.coordinate)}
>
  {selected && <Marker coordinate={selected} title="Tu punto privado" />}
</MapView>
```

Ejemplo real de autorización por recurso, simplificado:

```python
claim = load_claim_and_post(conn, claim_id)
if not claim or user_id not in (claim['claimant_id'], claim['publisher_id']):
    raise HTTPException(404, 'Conversación no disponible')
if blocked(conn, claim['claimant_id'], claim['publisher_id']):
    raise HTTPException(403, 'Interacción bloqueada')
```

`load_claim_and_post` en este ejemplo resume la consulta implementada dentro de `thread()` en `claims.py`; no se requiere crear ese helper para ejecutar el proyecto. Todas las piezas ejecutables están en el ZIP, junto con instalación y validación.

## 10. Fuentes oficiales consultadas

Consultadas el 25/10/2026. Los enlaces documentan APIs, políticas y normas; las decisiones de producto, fases y estimaciones son propuestas de este plan.

1. PostGIS, ST_DWithin e índices: https://postgis.net/documentation/tips/st-dwithin/ y https://postgis.net/docs/ST_DWithin.html
2. Expo, react-native-maps/Android: https://docs.expo.dev/versions/latest/sdk/map-view/
3. Google, seguridad de claves: https://developers.google.com/maps/api-security-best-practices
4. Google Maps, tarifas por SKU: https://developers.google.com/maps/billing-and-pricing/pricing
5. Google Play, User Data y eliminación: https://support.google.com/googleplay/android-developer/answer/10144311
6. Ley 25.326, texto actualizado: https://www.argentina.gob.ar/normativa/nacional/ley-25326-64790/actualizacion
7. AAIP, obligaciones y registro: https://www.argentina.gob.ar/aaip/datospersonales
8. Código Civil y Comercial, arts. 1955 y 1956: https://www.argentina.gob.ar/normativa/nacional/ley-26994-235975/actualizacion
9. Google Play, contenido de usuarios: https://support.google.com/googleplay/android-developer/answer/9876937
10. FastAPI, contraseñas y JWT: https://fastapi.tiangolo.com/tutorial/security/oauth2-jwt/
