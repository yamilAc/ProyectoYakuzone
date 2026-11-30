import React, { useEffect, useMemo, useState } from 'react';
import L from 'leaflet';
import { MapContainer, TileLayer, Marker, Popup, Polygon, Circle, LayersControl, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { Container, Box, Paper, Alert, CircularProgress, Stack, Typography, Chip, Button } from '@mui/material';
import RoomIcon from '@mui/icons-material/Room';
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive';
import DirectionsIcon from '@mui/icons-material/Directions';
import MyLocationIcon from '@mui/icons-material/MyLocation';
import { motion } from 'framer-motion';
import axios from '../axios/axiosConfig';
import PageHeader from '../components/PageHeader';
import DetalleAlerta from '../Notificaciones/DetalleAlerta';
import { getUserRole } from '../axios/auth';
import { LIMITE_OTB, NOMBRE_OTB } from '../utils/otb';
import { ESTADOS_ALERTA, textoParametro, textoValor } from '../utils/alertas';
import {
  evaluarEstadoSensor,
  evaluarParametros,
  crearIconoEstado,
  textoUltimaLectura,
  COLORES_ESTADO,
  ETIQUETAS_ESTADO,
  LEYENDA_ESTADOS,
} from '../utils/estadoSensor';

// Área de la OTB y "máscara" gris para todo lo que queda afuera.
const LIMITES = L.latLngBounds(LIMITE_OTB);
const MUNDO = [
  [-90, -180],
  [-90, 180],
  [90, 180],
  [90, -180],
];

// Alertas activas (todavía sin mitigar), de la más urgente a la menos.
const ESTADOS_ACTIVOS = ['pendiente', 'asignada', 'en_revision'];

// Distancia en metros entre dos puntos (fórmula de haversine).
function distanciaMetros(a, b) {
  const rad = (g) => (g * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}
const textoDistancia = (m) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`);

// Encuadra el mapa en la OTB y no deja alejarse ni desplazarse fuera de ella.
const AjustarAOtb = () => {
  const map = useMap();
  useEffect(() => {
    map.fitBounds(LIMITES, { padding: [16, 16] });
    map.setMinZoom(map.getZoom());
    map.setMaxBounds(LIMITES.pad(0.25));
  }, [map]);
  return null;
};

// Anillo alrededor del nodo que tiene alertas activas: parpadea si alguna está
// pendiente (sin asignar) y muestra cuántas son.
const iconoAnilloAlerta = (estado, cantidad) =>
  L.divIcon({
    className: 'yz-divicon',
    html: `<div class="yz-anillo-alerta yz-anillo-${estado}"><span>${cantidad}</span></div>`,
    iconSize: [40, 40],
    iconAnchor: [20, 20],
  });

const iconoUsuario = L.divIcon({
  className: 'yz-divicon',
  html: '<div class="yz-usuario-marker"></div>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

const Zonas = () => {
  const esJefe = getUserRole() === 'equipo_mitigacion';
  const [sensores, setSensores] = useState([]);
  const [ultimasPorSensor, setUltimasPorSensor] = useState({});
  const [alertas, setAlertas] = useState([]);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(true);
  const [estadosVisibles, setEstadosVisibles] = useState(() => new Set(LEYENDA_ESTADOS));
  const [verAlertas, setVerAlertas] = useState(true);
  const [alertaAbierta, setAlertaAbierta] = useState(null);
  const [ubicacion, setUbicacion] = useState(null); // { lat, lng, precision }
  const [avisoUbicacion, setAvisoUbicacion] = useState('');

  const cargarDatos = async () => {
    try {
      const [resSensores, resUltimas, resAlertas] = await Promise.all([
        axios.get('/sensores'),
        axios.get('/lecturas/ultimas'),
        axios.get('/alertas'),
      ]);
      setSensores(
        resSensores.data.filter((s) => s.latitud !== null && s.longitud !== null && !isNaN(s.latitud) && !isNaN(s.longitud))
      );
      setUltimasPorSensor(Object.fromEntries(resUltimas.data.map((l) => [l.sensor_id, l])));
      setAlertas(resAlertas.data.filter((a) => ESTADOS_ACTIVOS.includes(a.estado)));
      setError('');
    } catch (err) {
      console.error('Error al obtener los datos del mapa:', err);
      setError('No se pudo cargar la información del mapa.');
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarDatos();
    // Refresca cada 10 s, igual que las demás vistas en tiempo real.
    const intervalo = setInterval(cargarDatos, 10000);
    return () => clearInterval(intervalo);
  }, []);

  // Ubicación del jefe de equipo, para mostrar dónde está y a qué distancia
  // queda cada nodo. El navegador solo la da en localhost o con HTTPS.
  useEffect(() => {
    if (!esJefe) return undefined;
    if (!navigator.geolocation || !window.isSecureContext) {
      setAvisoUbicacion('Tu ubicación solo está disponible abriendo el sistema en este equipo (localhost) o con HTTPS.');
      return undefined;
    }
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        setUbicacion({ lat: pos.coords.latitude, lng: pos.coords.longitude, precision: pos.coords.accuracy });
        setAvisoUbicacion('');
      },
      () => setAvisoUbicacion('Activa el permiso de ubicación del navegador para ver a qué distancia está cada nodo.'),
      { enableHighAccuracy: true, maximumAge: 30000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [esJefe]);

  // Estado de cada nodo (un nodo sin lecturas cuenta como "sin conexión").
  const nodos = useMemo(
    () =>
      sensores.map((sensor) => {
        const ultima = ultimasPorSensor[sensor.id];
        const estado = evaluarEstadoSensor(ultima);
        const posicion = { lat: parseFloat(sensor.latitud), lng: parseFloat(sensor.longitud) };
        const activas = alertas.filter((a) => a.sensor_id === sensor.id);
        const masUrgente = ESTADOS_ACTIVOS.find((e) => activas.some((a) => a.estado === e));
        return { sensor, ultima, estado, grupo: estado || 'desconectado', posicion, activas, masUrgente };
      }),
    [sensores, ultimasPorSensor, alertas]
  );
  const visibles = nodos.filter((n) => estadosVisibles.has(n.grupo));
  const conteo = (estado) => nodos.filter((n) => n.grupo === estado).length;

  const alternarEstado = (estado) =>
    setEstadosVisibles((actual) => {
      const nuevo = new Set(actual);
      if (nuevo.has(estado)) nuevo.delete(estado);
      else nuevo.add(estado);
      return nuevo;
    });

  const ubicacionFuera = ubicacion && !LIMITES.pad(0.25).contains([ubicacion.lat, ubicacion.lng]);

  return (
    <>
      <PageHeader
        icon={RoomIcon}
        title="Zonas"
        subtitle={`Mapa de la ${NOMBRE_OTB}: estado en tiempo real de los nodos y sus alertas`}
      />
      <Container maxWidth="lg" sx={{ pb: 4 }}>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        {cargando ? (
          <Box display="flex" justifyContent="center" alignItems="center" minHeight="300px">
            <CircularProgress />
          </Box>
        ) : (
          <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.5, ease: 'easeOut' }}>
            <Paper elevation={2} sx={{ p: 2 }}>
              <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ md: 'center' }} sx={{ mb: 1.5, gap: 1 }}>
                <Typography variant="subtitle2" color="text.secondary">
                  {visibles.length} de {nodos.length} nodo(s) en el mapa · toca un estado para mostrarlo u ocultarlo
                </Typography>
                <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
                  {LEYENDA_ESTADOS.map((estado) => {
                    const activo = estadosVisibles.has(estado);
                    const color = COLORES_ESTADO[estado];
                    return (
                      <Chip
                        key={estado}
                        size="small"
                        clickable
                        onClick={() => alternarEstado(estado)}
                        label={`${ETIQUETAS_ESTADO[estado]} (${conteo(estado)})`}
                        variant={activo ? 'filled' : 'outlined'}
                        sx={{
                          bgcolor: activo ? `${color}18` : 'transparent',
                          color: activo ? color : 'text.disabled',
                          borderColor: activo ? 'transparent' : 'divider',
                          fontWeight: 600,
                          textDecoration: activo ? 'none' : 'line-through',
                          '&::before': {
                            content: '""',
                            display: 'inline-block',
                            width: 8,
                            height: 8,
                            borderRadius: '50%',
                            bgcolor: activo ? color : 'text.disabled',
                            mr: 0.7,
                          },
                        }}
                      />
                    );
                  })}
                  <Chip
                    size="small"
                    clickable
                    icon={<NotificationsActiveIcon sx={{ color: verAlertas ? '#D32F2F !important' : undefined }} />}
                    onClick={() => setVerAlertas((v) => !v)}
                    label={`Alertas activas (${alertas.length})`}
                    variant={verAlertas ? 'filled' : 'outlined'}
                    sx={{ bgcolor: verAlertas ? '#D32F2F18' : 'transparent', color: verAlertas ? '#D32F2F' : 'text.disabled', fontWeight: 600 }}
                  />
                </Stack>
              </Stack>

              {esJefe && (avisoUbicacion || ubicacionFuera) && (
                <Alert severity="info" icon={<MyLocationIcon fontSize="inherit" />} sx={{ mb: 1.5 }}>
                  {avisoUbicacion ||
                    `Estás fuera de la OTB, a ${textoDistancia(distanciaMetros(ubicacion, LIMITES.getCenter()))} de su centro. Usa "Cómo llegar" en un nodo para ver la ruta.`}
                </Alert>
              )}

              <Box sx={{ height: 600, width: '100%', borderRadius: 1, overflow: 'hidden' }}>
                <MapContainer bounds={LIMITES} maxZoom={19} style={{ height: '100%', width: '100%' }}>
                  <AjustarAOtb />
                  <LayersControl position="topright">
                    <LayersControl.BaseLayer checked name="Calles">
                      <TileLayer
                        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                        maxZoom={19}
                      />
                    </LayersControl.BaseLayer>
                    <LayersControl.BaseLayer name="Satélite">
                      <TileLayer
                        attribution="Imágenes &copy; Esri, Maxar, Earthstar Geographics"
                        url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
                        maxZoom={19}
                      />
                    </LayersControl.BaseLayer>
                  </LayersControl>

                  {/* Fuera de la OTB, sombreado; la OTB, con su contorno. */}
                  <Polygon positions={[MUNDO, LIMITE_OTB]} pathOptions={{ stroke: false, fillColor: '#37474F', fillOpacity: 0.35 }} interactive={false} />
                  <Polygon positions={LIMITE_OTB} pathOptions={{ color: '#0B5E77', weight: 3, dashArray: '8 6', fill: false }} interactive={false} />

                  {verAlertas &&
                    visibles
                      .filter((n) => n.activas.length > 0)
                      .map((n) => (
                        <Marker
                          key={`alerta-${n.sensor.id}`}
                          position={n.posicion}
                          icon={iconoAnilloAlerta(n.masUrgente, n.activas.length)}
                          interactive={false}
                          zIndexOffset={-100}
                        />
                      ))}

                  {visibles.map((n) => {
                    const parametros = evaluarParametros(n.ultima);
                    const distancia = esJefe && ubicacion ? distanciaMetros(ubicacion, n.posicion) : null;
                    return (
                      <Marker key={n.sensor.id} position={n.posicion} icon={crearIconoEstado(n.estado)}>
                        <Popup>
                          <div style={{ minWidth: 230 }}>
                            <strong>{n.sensor.n_serie || 'Sensor'}</strong>
                            <br />
                            {n.sensor.ubicacion || 'Sin ubicación registrada'}
                            {n.sensor.descripcion && (
                              <>
                                <br />
                                {n.sensor.descripcion}
                              </>
                            )}
                            <div style={{ marginTop: 6, fontWeight: 700, color: n.estado ? COLORES_ESTADO[n.estado] : '#9e9e9e' }}>
                              {n.estado ? ETIQUETAS_ESTADO[n.estado] : 'Sin lecturas todavía'}
                            </div>
                            {n.ultima && <div style={{ fontSize: 12, color: '#78909C' }}>{textoUltimaLectura(n.ultima)}</div>}
                            {parametros.length > 0 && (
                              <div style={{ marginTop: 6, borderTop: '1px solid #eee', paddingTop: 6 }}>
                                {parametros.map((p) => (
                                  <div key={p.campo} style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3, fontSize: 13 }}>
                                    <span
                                      style={{
                                        width: 8,
                                        height: 8,
                                        borderRadius: '50%',
                                        flexShrink: 0,
                                        background: p.estado ? COLORES_ESTADO[p.estado] : '#9e9e9e',
                                      }}
                                    />
                                    <span>
                                      {p.nombre}: {p.valor !== null ? `${p.valor.toFixed(1)}${p.unidad}` : '—'} — {p.texto}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}

                            {n.activas.length > 0 && (
                              <div style={{ marginTop: 8, borderTop: '1px solid #eee', paddingTop: 6 }}>
                                <div style={{ fontWeight: 700, fontSize: 13, color: '#D32F2F' }}>Alertas activas ({n.activas.length})</div>
                                {n.activas.map((a) => (
                                  <div key={a.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginTop: 4, fontSize: 12.5 }}>
                                    <span>
                                      {textoParametro(a.parametro)}: {textoValor(a.parametro, a.valor)} ·{' '}
                                      <span style={{ color: ESTADOS_ALERTA[a.estado]?.color, fontWeight: 600 }}>
                                        {ESTADOS_ALERTA[a.estado]?.label || a.estado}
                                      </span>
                                    </span>
                                    <Button size="small" sx={{ minWidth: 0, py: 0 }} onClick={() => setAlertaAbierta(a.id)}>
                                      Ver
                                    </Button>
                                  </div>
                                ))}
                              </div>
                            )}

                            {esJefe && (
                              <div style={{ marginTop: 8, borderTop: '1px solid #eee', paddingTop: 8 }}>
                                {distancia !== null && (
                                  <div style={{ fontSize: 12.5, marginBottom: 6 }}>
                                    Estás a <strong>{textoDistancia(distancia)}</strong> de este nodo
                                  </div>
                                )}
                                <Button
                                  size="small"
                                  variant="contained"
                                  startIcon={<DirectionsIcon />}
                                  component="a"
                                  href={`https://www.google.com/maps/dir/?api=1&destination=${n.posicion.lat},${n.posicion.lng}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  sx={{ color: '#fff !important' }}
                                >
                                  Cómo llegar
                                </Button>
                              </div>
                            )}
                          </div>
                        </Popup>
                      </Marker>
                    );
                  })}

                  {esJefe && ubicacion && (
                    <>
                      <Circle
                        center={ubicacion}
                        radius={Math.min(ubicacion.precision, 200)}
                        pathOptions={{ color: '#1E88E5', weight: 1, fillOpacity: 0.12 }}
                        interactive={false}
                      />
                      <Marker position={ubicacion} icon={iconoUsuario}>
                        <Popup>Tú estás aquí</Popup>
                      </Marker>
                    </>
                  )}
                </MapContainer>
              </Box>
            </Paper>
          </motion.div>
        )}
      </Container>

      <DetalleAlerta alertaId={alertaAbierta} onClose={() => setAlertaAbierta(null)} onCambio={cargarDatos} />
    </>
  );
};

export default Zonas;
