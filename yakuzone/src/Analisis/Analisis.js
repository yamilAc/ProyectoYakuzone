import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Chip,
  CircularProgress,
  Container,
  Grid,
  Paper,
  Stack,
  Tab,
  Tabs,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import InsightsIcon from '@mui/icons-material/Insights';
import FactCheckIcon from '@mui/icons-material/FactCheck';
import TroubleshootIcon from '@mui/icons-material/Troubleshoot';
import TimelineIcon from '@mui/icons-material/Timeline';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import axios from '../axios/axiosConfig';
import PageHeader from '../components/PageHeader';
import { useAnalisisSensor, ResultadosClasificacion, ResultadosAnomalias, ResultadosPronostico } from './AnalisisSensor';
import { Clasificacion, Anomalias, Pronostico } from './DesempenoModelos';
import { CLASES_CALIDAD, METODOS_PRONOSTICO, porcentaje } from '../utils/analisis';

// Los tres modelos de aprendizaje automático, cada uno en su pestaña.
const MODELOS = [
  { clave: 'clasificacion', etiqueta: 'Clasificación', titulo: 'Clasificación de la calidad del agua', icono: FactCheckIcon, color: '#2E7D32' },
  { clave: 'anomalias', etiqueta: 'Detección de anomalías', titulo: 'Detección de anomalías', icono: TroubleshootIcon, color: '#7B1FA2' },
  { clave: 'pronostico', etiqueta: 'Pronóstico', titulo: 'Pronóstico a 3 horas', icono: TimelineIcon, color: '#ED6C02' },
];

// Algoritmo de cada modelo, tomado de las métricas del servicio.
function algoritmo(clave, metricas) {
  const r = metricas && metricas[clave];
  if (!r) return null;
  if (clave === 'clasificacion') return r.modelo_elegido;
  if (clave === 'anomalias') return 'Isolation Forest';
  const metodos = [...new Set(Object.values(r.parametros).map((d) => METODOS_PRONOSTICO[d.metodo_elegido] || d.metodo_elegido))];
  return metodos.join(' / ');
}

const EncabezadoModelo = ({ modelo, metricas }) => {
  const Icono = modelo.icono;
  const nombre = algoritmo(modelo.clave, metricas);
  return (
    <Paper variant="outlined" sx={{ px: 2.5, py: 1.5, borderLeft: `5px solid ${modelo.color}` }}>
      <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
        <Icono sx={{ color: modelo.color }} />
        <Typography variant="h6" fontWeight={700}>
          {modelo.titulo}
        </Typography>
        {nombre && <Chip size="small" label={nombre} sx={{ bgcolor: `${modelo.color}18`, color: modelo.color, fontWeight: 700 }} />}
      </Stack>
    </Paper>
  );
};

const Analisis = () => {
  const sensorElegido = useLocation().state?.sensorId;
  const [modelo, setModelo] = useState(0);
  const [estado, setEstado] = useState(null);
  const [resumen, setResumen] = useState([]);
  const [sensorId, setSensorId] = useState(null);
  const [horas, setHoras] = useState(24);
  const [metricas, setMetricas] = useState(undefined);
  const [cargando, setCargando] = useState(true);
  const { datos, error } = useAnalisisSensor(sensorId, horas);

  useEffect(() => {
    let activo = true;
    const cargar = async () => {
      const [resEstado, resResumen] = await Promise.all([
        axios.get('/analisis/estado').catch(() => ({ data: null })),
        axios.get('/analisis/resumen').catch(() => ({ data: [] })),
      ]);
      if (!activo) return;
      setEstado(resEstado.data);
      setResumen(resResumen.data);
      setSensorId((actual) => actual || (resResumen.data.find((s) => s.id === sensorElegido) || resResumen.data[0] || {}).id || null);
      setCargando(false);
    };
    cargar();
    const intervalo = setInterval(cargar, 60000);
    return () => {
      activo = false;
      clearInterval(intervalo);
    };
  }, [sensorElegido]);

  // Métricas de la evaluación de los tres modelos (para la parte 3 de cada pestaña).
  useEffect(() => {
    axios
      .get('/analisis/metricas')
      .then((res) => setMetricas(res.data))
      .catch(() => setMetricas(null));
  }, []);

  const servicio = estado?.servicio;
  const actual = MODELOS[modelo];

  const evaluacion = () => {
    if (metricas === undefined) return <CircularProgress size={24} />;
    if (!metricas) return <Alert severity="warning">El servicio de aprendizaje automático no está disponible; no se pueden mostrar las métricas.</Alert>;
    const r = metricas[actual.clave];
    if (!r) return <Alert severity="info">Este modelo todavía no se entrenó.</Alert>;
    if (actual.clave === 'clasificacion') return <Clasificacion r={r} />;
    if (actual.clave === 'anomalias') return <Anomalias r={r} />;
    return <Pronostico r={r} />;
  };

  const resultados = () => {
    if (error) return <Alert severity="error">{error}</Alert>;
    if (!datos) {
      return (
        <Box display="flex" justifyContent="center" py={4}>
          <CircularProgress />
        </Box>
      );
    }
    if (actual.clave === 'clasificacion') return <ResultadosClasificacion datos={datos} horas={horas} />;
    if (actual.clave === 'anomalias') return <ResultadosAnomalias datos={datos} horas={horas} />;
    return <ResultadosPronostico datos={datos} />;
  };

  return (
    <>
      <PageHeader
        icon={InsightsIcon}
        title="Análisis"
        subtitle="Clasificación de la calidad del agua, detección de anomalías y pronóstico"
        action={
          estado && (
            <Chip
              label={servicio ? 'Servicio de análisis activo' : 'Servicio de análisis sin conexión'}
              sx={{ color: '#fff', bgcolor: servicio ? 'rgba(46,125,50,0.85)' : 'rgba(211,47,47,0.85)', fontWeight: 600 }}
            />
          )
        }
      />
      <Container maxWidth="lg" sx={{ pb: 5 }}>
        {estado && !servicio && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            El servicio de aprendizaje automático no responde. Para levantarlo, en la carpeta <code>ml</code> ejecuta:{' '}
            <code>.venv\Scripts\python -m uvicorn servicio.main:app --host 127.0.0.1 --port 8000</code>. Mientras tanto, el monitoreo y las
            alertas de la NB 512-04 siguen funcionando con normalidad.
          </Alert>
        )}

        {cargando ? (
          <Box display="flex" justifyContent="center" py={6}>
            <CircularProgress />
          </Box>
        ) : resumen.length === 0 ? (
          <Typography color="text.secondary">Todavía no hay sensores registrados.</Typography>
        ) : (
          <>
            {/* Sensor y periodo: comunes a los tres modelos */}
            <Paper elevation={1} sx={{ p: 2, mb: 2.5 }}>
              <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} gap={1} sx={{ mb: 1.5 }}>
                <Typography variant="subtitle1" fontWeight={700}>
                  Sensor analizado
                </Typography>
                <Stack direction="row" spacing={1} alignItems="center">
                  <Typography variant="body2" color="text.secondary">
                    Periodo:
                  </Typography>
                  <ToggleButtonGroup size="small" exclusive value={horas} onChange={(e, v) => v && setHoras(v)}>
                    <ToggleButton value={6}>6 h</ToggleButton>
                    <ToggleButton value={24}>24 h</ToggleButton>
                    <ToggleButton value={168}>7 días</ToggleButton>
                  </ToggleButtonGroup>
                </Stack>
              </Stack>
              <Grid container spacing={1.5}>
                {resumen.map((s) => {
                  const clase = CLASES_CALIDAD[s.ultimo_analisis?.clase];
                  const elegido = s.id === sensorId;
                  return (
                    <Grid item xs={12} sm={6} md={3} key={s.id}>
                      <Paper
                        onClick={() => setSensorId(s.id)}
                        elevation={elegido ? 6 : 0}
                        variant={elegido ? 'elevation' : 'outlined'}
                        sx={{
                          p: 1.5,
                          cursor: 'pointer',
                          height: '100%',
                          borderTop: '3px solid',
                          borderColor: clase ? clase.color : 'divider',
                          outline: elegido ? '2px solid' : 'none',
                          outlineColor: 'primary.main',
                        }}
                      >
                        <Stack direction="row" justifyContent="space-between" alignItems="center">
                          <Typography fontWeight={700}>{s.n_serie}</Typography>
                          {clase ? (
                            <Chip size="small" label={clase.label} sx={{ bgcolor: clase.color, color: '#fff', fontWeight: 600 }} />
                          ) : (
                            <Chip size="small" label="Sin análisis" />
                          )}
                        </Stack>
                        <Typography variant="caption" color="text.secondary" display="block" noWrap>
                          {s.ubicacion || 'Sin ubicación'}
                        </Typography>
                        <Typography variant="caption" display="block" sx={{ mt: 0.5 }}>
                          {s.ultimo_analisis ? `Prob. apta ${porcentaje(s.ultimo_analisis.probabilidad_apta)} · ` : ''}
                          {s.anomalias_24h} anomalía(s) en 24 h
                        </Typography>
                        {s.pronostico?.parametros_fuera > 0 && (
                          <Typography variant="caption" color="error.main" fontWeight={600} display="block">
                            El pronóstico sale de la norma
                          </Typography>
                        )}
                      </Paper>
                    </Grid>
                  );
                })}
              </Grid>
            </Paper>

            {/* Una pestaña por modelo */}
            <Tabs
              value={modelo}
              onChange={(e, v) => setModelo(v)}
              variant="scrollable"
              allowScrollButtonsMobile
              sx={{ mb: 2, borderBottom: 1, borderColor: 'divider', '& .Mui-selected': { fontWeight: 700 } }}
            >
              {MODELOS.map((m) => {
                const Icono = m.icono;
                return <Tab key={m.clave} icon={<Icono sx={{ color: m.color }} />} iconPosition="start" label={m.etiqueta} />;
              })}
            </Tabs>

            <Stack spacing={2.5}>
              <EncabezadoModelo modelo={actual} metricas={metricas} />
              {resultados()}
              <Accordion disableGutters variant="outlined" sx={{ '&:before': { display: 'none' } }}>
                <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                  <Typography variant="subtitle1" fontWeight={700}>
                    Métricas de evaluación del modelo
                  </Typography>
                </AccordionSummary>
                <AccordionDetails>{evaluacion()}</AccordionDetails>
              </Accordion>
            </Stack>
          </>
        )}
      </Container>
    </>
  );
};

export default Analisis;
