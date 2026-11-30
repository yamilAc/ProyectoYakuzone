# Yakuzone — Backend

API REST (Express) + broker MQTT embebido (Aedes) + MySQL, para el monitoreo
en tiempo real de calidad del agua (proyecto de grado Yakuzone).

## Arquitectura

```
Sensores / simulador  --MQTT-->  Broker Aedes (embebido)  --suscriptor-->  MySQL
                                                                              |
Frontend React  <---- API REST (/api/...) con JWT ----  Express  <----------+
```

## Primer uso

1. Instalar dependencias:
   ```
   npm install
   ```
2. Crear la base de datos y las tablas (antes, completa en `.env` el usuario
   y la contraseña de tu MySQL en `DB_USER` y `DB_PASSWORD`):
   ```
   mysql -u root -p < schema.sql
   ```
   Esto crea la base `yakuDB`, todas las tablas (`usuarios`, `sensores`,
   `lecturas`, `equipos_mitigacion`, `miembros_equipo`, `alertas`,
   `sugerencias_mitigacion`, `informes_mitigacion`, `fotos_mitigacion`,
   `analisis_lecturas`, `pronosticos` y `alertas_preventivas`), un sensor de ejemplo
   (`SN-001`) y un usuario administrador:
   - correo: `admin@yakuzone.com`
   - contraseña: `Admin123!`
   (cámbiala luego desde la pantalla de Usuarios).

   Si ya tenías la base creada con una versión anterior, en vez de
   `schema.sql` (que borra todo) corre una sola vez la migración no
   destructiva del rediseño de Notificaciones:
   ```
   mysql -u root -p yakuDB < migration_notificaciones.sql
   mysql -u root -p yakuDB < migration_fotos_mitigacion.sql
   mysql -u root -p yakuDB < migration_whatsapp.sql
   mysql -u root -p yakuDB < migration_revision_informes.sql
   mysql -u root -p yakuDB < migration_analisis_ml.sql
   ```

   Las fotos de evidencia que suben los jefes de equipo se guardan en
   `uploads/mitigaciones/` (la carpeta se crea sola y no se sube a git).

3. Levantar el servidor (API + broker MQTT, todo en un solo proceso):
   ```
   npm start
   ```
   Deberías ver en la consola algo como:
   ```
   [HTTP] Servidor Yakuzone escuchando en el puerto 3001
   [MQTT] Broker escuchando en el puerto 1883
   [MQTT] Backend conectado al broker como suscriptor
   ```

4. (Opcional) Agrega más sensores de ejemplo, para simular varias
   viviendas monitoreadas a la vez en vez de solo una:
   ```
   mysql -u root -p yakuDB < seed_sensores_adicionales.sql
   ```
   Esto agrega SN-002, SN-003 y SN-004 (no borra nada existente).

5. En otra terminal, corre el simulador (hace de sensor ESP32 mientras no
   se tenga el firmware/hardware real conectado). Por defecto simula los 4
   nodos (SN-001 a SN-004) al mismo tiempo, cada uno con su propia
   caminata aleatoria de valores:
   ```
   npm run simulate
   ```
   También puedes simular uno solo o una lista específica:
   ```
   node simulator.js SN-001
   node simulator.js SN-001,SN-002
   ```
   Vas a ver lecturas publicándose cada 5 segundos por sensor, y
   ocasionalmente una fuera de rango para probar las alertas.

6. Levanta el frontend (`yakuzone/`) normalmente con `npm start` e inicia
   sesión con el usuario administrador de arriba.

## Variables de entorno (`.env`)

Ver `.env.example`. `JWT_SECRET` ya viene generado con un valor aleatorio.

## Autenticación de los nodos en MQTT

Con `MQTT_SECRETO` configurado en `.env`, el broker solo acepta conexiones con
usuario y contraseña. Cada nodo usa su número de serie como usuario y una
contraseña propia, derivada del secreto con HMAC-SHA256 (no se guarda en la
base). Para obtener la de un nodo y copiarla en su `credenciales.h`:
```
npm run clave-nodo -- SN-010
```
Cada nodo solo puede publicar en su propio tópico
(`yakuzone/sensores/<n_serie>/lecturas`) y ningún nodo puede suscribirse, así
que un dispositivo de la red no puede enviar lecturas a nombre de otro ni leer
las ajenas. El backend se conecta como un usuario interno. Si se cambia
`MQTT_SECRETO`, cambian todas las contraseñas y hay que actualizar el firmware
de cada nodo. El tráfico MQTT no va cifrado (sin TLS), por lo que la red local
debe ser de confianza.

## Avisos por correo y WhatsApp

Cuando un administrador o empleado asigna una alerta a un equipo, el backend
avisa al jefe del equipo por correo (además de mostrársela en Notificaciones).
Si el correo no está configurado, la asignación igual se guarda.

El aviso por WhatsApp se envía a mano: en el detalle de la alerta, el botón
"Enviar por WhatsApp" es un enlace de chat directo (`https://wa.me/...`) que
abre WhatsApp con el número del jefe y el mensaje ya escrito; quien asignó la
alerta solo confirma el envío. No requiere cuenta de empresa, plantillas ni
configuración en `.env`. El jefe necesita tener su celular registrado en
Usuarios.

### Correo (por ejemplo, con Gmail)

1. En la cuenta de Gmail que enviará los avisos, activa la verificación en
   dos pasos.
2. Crea una contraseña de aplicación en https://myaccount.google.com/apppasswords
   (son 16 letras; no es la contraseña normal de la cuenta).
3. Completa en `.env`:
   ```
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=587
   SMTP_SECURE=false
   SMTP_USER=la-cuenta@gmail.com
   SMTP_PASS=la-contraseña-de-aplicación
   SMTP_FROM=Yakuzone <la-cuenta@gmail.com>
   ```
4. Reinicia el servidor.

## Rutas de la API (todas bajo `/api`)

- `POST /api/login`
- `GET/POST/PUT/DELETE /api/usuarios` (solo administrador)
- `GET /api/sensores` — incluye los datos del propietario de cada vivienda
- `POST/PUT/DELETE /api/sensores` (solo administrador)
- `GET /api/lecturas?sensor_id=N&limite=100` — últimas lecturas (de todos los
  sensores o de uno)
- `GET /api/lecturas/ultimas` — última lectura de cada sensor (para colorear el mapa)
- `GET /api/lecturas/:sensorId?fechaInicio=YYYY-MM-DD&fechaFin=YYYY-MM-DD`
- `POST /api/lecturas` — inserción manual (pruebas sin MQTT)
- `GET /api/alertas?estado=pendiente|asignada|en_revision|mitigada&sensor_id=N`
  — el jefe de un equipo de mitigación solo recibe las alertas de su equipo
- `GET /api/alertas/resumen` — cantidad de alertas por estado
- `GET /api/alertas/:id` — detalle: sensor, propietario, sugerencia de la IA,
  equipo asignado e historial de alertas pendientes y mitigadas del sensor
- `PUT /api/alertas/:id/asignar` — asigna la alerta a un equipo y avisa a su
  jefe (administrador y empleado); si estaba en revisión, el informe queda
  rechazado y la alerta vuelve a "asignada" para una nueva visita
- `POST /api/alertas/:id/informes` (multipart) — el jefe del equipo asignado
  envía el informe de la visita: `resultado` (`realizada` o `no_realizada`),
  `observacion` y las fotos `equipo`, `casa` y `trabajo` (JPG, PNG o WebP de
  hasta 5 MB; si no se realizó, la del trabajo es opcional). La alerta pasa a
  "pendiente de revisión"
- `PUT /api/alertas/:id/aprobar` — un administrador o empleado aprueba el
  informe (solo si se realizó) y la alerta queda mitigada
- `GET /api/alertas/:id/informes/:informeId/fotos/:tipo` — descarga una foto
  de evidencia de un informe
- `GET /api/lecturas/:sensorId/serie?desde&hasta` — serie para los gráficos de
  Datos Históricos (agrupada en hasta 300 puntos) y sus estadísticas
- Reportes en PDF o Excel (solo administrador), con `desde`, `hasta` y
  `formato=pdf|xlsx`: `GET /api/reportes/alertas?sensor_id=N` (alertas de un
  sensor), `GET /api/reportes/alertas-general` (todas las alertas con datos
  del sensor y del propietario) y `GET /api/reportes/general` (todo el sistema)
- `GET /api/equipos` (administrador y empleado),
  `POST/PUT/DELETE /api/equipos` (solo administrador)
- Análisis con aprendizaje automático (administrador y empleado):
  `GET /api/analisis/estado` (servicio de ML y últimos ciclos),
  `GET /api/analisis/resumen` (último análisis de cada sensor),
  `GET /api/analisis/sensores/:id?horas=24` (evolución, anomalías y
  pronósticos de un sensor), `GET /api/analisis/metricas` y
  `GET /api/analisis/figuras/:nombre` (desempeño de los modelos)
- Alertas preventivas (informativas): `GET /api/alertas-preventivas`,
  `GET /api/alertas-preventivas/resumen`, `PUT /api/alertas-preventivas/vistas`
  (marca todas como vistas) y `PUT /api/alertas-preventivas/:id/vista`

## Servicio de aprendizaje automático

El backend consulta al microservicio FastAPI de `ml/` (ver `ml/README.md`) en
`ML_URL` (por defecto `http://127.0.0.1:8000`): cada minuto envía las
lecturas nuevas de cada sensor para clasificarlas (apta / en riesgo / no apta)
y detectar anomalías, y cada 15 minutos pide el pronóstico a 3 horas. Los
resultados se guardan en `analisis_lecturas` y `pronosticos`; las lecturas
anómalas y los pronósticos fuera de la NB 512-04 generan alertas preventivas.
Si el servicio no está levantado, el resto del sistema funciona igual y el
análisis se retoma cuando vuelve. Con `ML_URL=desactivado` no se consulta.

## Umbrales de alerta

Definidos en `utils/thresholds.js` según la Norma Boliviana NB 512-04
(3ra revisión): pH 6,5 – 9,0; turbiedad hasta 5 UNT y conductividad hasta
1500 µS/cm (Tabla 6). La temperatura no tiene valor normado y no genera alertas.
