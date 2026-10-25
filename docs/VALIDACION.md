# Validación de la base Lost Things

Fecha: 25 de octubre de 2026. Código fuente de desarrollo para Android y web.

## Comprobaciones realizadas

| Comprobación | Resultado | Alcance |
|---|---|---|
| Backend, `pytest -q` | **28 pruebas aprobadas** | PostgreSQL 16.15 y PostGIS 3.4.2 reales, base exclusiva con datos sintéticos. |
| `ruff check app tests` y `ruff format --check` | Aprobados | Sintaxis, imports y formato de 17 archivos Python. |
| TypeScript, `tsc --noEmit` | Aprobado | App y componentes específicos de Android/web. |
| Compatibilidad Expo | Dependencias alineadas a SDK 55 | Validación con metadatos locales en modo offline tras timeout del servicio remoto. |
| Configuración nativa Expo | Aprobada | Paquete `org.lostthings.app` y plugins Maps, fotos, ubicación y SecureStore resueltos. |
| Exportación Android | Aprobada | Bundle JavaScript/Hermes; no implica compilación o instalación del APK. |
| Exportación web | Aprobada | Bundle web y páginas estáticas de privacidad, normas y eliminación. |
| Smoke de interfaz web | Aprobado | Chromium en anchos 390 y 1440 px; navegación, formulario de consentimiento, privacidad, detalle de aviso y acceso a eliminación. Respuestas de API simuladas; sin clave de Maps. |
| Inspección visual | Revisada | Pantalla inicial móvil y escritorio; sin desbordamiento horizontal. |
| Compose | YAML válido | No se levantó Docker Compose en este entorno. La API y PostGIS se probaron directamente. |

## Casos cubiertos por las pruebas del backend

- Rechazo de números de documento/teléfono, correos y enlaces en contenido público y de DNI completo en pruebas privadas.
- Hash Argon2id, cifrado/descifrado de información privada, validación de fecha y coordenadas.
- Registro y aceptación obligatoria de normas/edad, correo de verificación, uso único del código, login/logout, recuperación y revocación de sesiones.
- Ocultamiento del punto exacto y búsqueda cercana/lejana contra el punto público.
- Publicaciones pendientes no visibles, bloqueo de fotos de documentos, recodificación y eliminación de EXIF, reingreso a moderación al agregar una foto.
- Lectura y escritura de chat sólo por participantes, roles de moderación, evidencia reportada y bloqueo de contacto.
- Ningún premio con una sola confirmación; ninguna acreditación automática con dos; revisión posterior sin duplicar puntos.
- Rol correcto de dueño/hallador según el aviso sea perdido o encontrado.
- Canje idempotente, doble gasto concurrente rechazado, stock/vencimiento y un solo uso.
- Consumo de cupones limitado al comercio autorizado.
- Borrado de cuenta: eliminación de datos/contenido, revocación de acceso y anonimización/cancelación de canjes.
- Limpieza de datos privados y avisos vencidos/completados conservando el saldo legítimo del libro de puntos.
- Límites de solicitudes confirmados en una transacción separada, incluso si se rechaza la operación.

Las pruebas de correo usan una bandeja simulada; no se enviaron mensajes a terceros. El despliegue local propuesto utiliza Mailpit para revisar correos sin enviarlos externamente.

## Pendiente antes de publicar

- Provisionar claves reales de Google Maps y verificar mapa/selección/permisos en navegador y dispositivo Android.
- Compilar, firmar e instalar APK/AAB; probar emulador/teléfono, cámara/galería, SecureStore, red y accesibilidad con TalkBack.
- Ejecutar Compose en el entorno destino, SMTP real con TLS y pruebas de entrega/recuperación.
- Configurar HTTPS, proxy confiable, límites de cuerpo/abuso y rol de DB de mínimos privilegios. El Compose es para desarrollo.
- Configurar MFA/acceso reforzado para operadores, copias cifradas, restauración y rotación de claves.
- Programar/monitorear limpieza, completar responsable/contacto/políticas y condiciones de comercios, y revisar los requisitos de Play Console.
- Hacer una prueba de carga y una revisión de seguridad independientes antes de abrir el servicio. Estas pruebas no constituyen una auditoría completa.

Se observó una advertencia de deprecación del adaptador `httpx` en Starlette TestClient; no hubo pruebas fallidas. Revisar la migración del adaptador de test cuando se actualice el stack.
