import React, { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Chip,
  Grid,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip as TooltipMui,
  Typography,
} from '@mui/material';
import { Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend, Filler } from 'chart.js';
import { Line } from 'react-chartjs-2';
import axios from '../axios/axiosConfig';
import { UMBRALES } from '../utils/estadoSensor';
import { CLASES_CALIDAD, TIPOS_ANOMALIA, METODOS_PRONOSTICO, NOMBRES_PARAMETRO, porcentaje } from '../utils/analisis';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend, Filler);

// Resultados de los modelos para un sensor, separados por modelo: cada
// pestaña de la página de Análisis usa solo el componente de su modelo.

const ROJO = '#D32F2F';
const MORADO = '#7B1FA2';
const UNIDADES = { ph: '', turbidez: 'NTU', conductividad: 'µS/cm' };
const LIMITES = { ph: UMBRALES.valor_ph, turbidez: UMBRALES.valor_turbidez, conductividad: UMBRALES.valor_conductividad };
const PARAMETROS_PRONOSTICO = ['ph', 'turbidez', 'conductividad'];

const hora = (fecha) => new Date(fecha).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const fechaHora = (fecha) => new Date(fecha).toLocaleString([], { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
export const textoPeriodo = (horas) => (horas === 168 ? 'los últimos 7 días' : `las últimas ${horas} horas`);

// Datos del análisis de un sensor en el periodo elegido (se actualizan cada minuto).
export function useAnalisisSensor(sensorId, horas) {
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (!sensorId) return undefined;
    let activo = true;
    const cargar = () =>
      axios
        .get(`/analisis/sensores/${sensorId}`, { params: { horas } })
        .then((res) => {
          if (!activo) return;
          setDatos(res.data);
          setError(null);
        })
        .catch(() => activo && setError('No se pudo cargar el análisis del sensor.'));
    setDatos(null);
    cargar();
    const intervalo = setInterval(cargar, 60000);
    return () => {
      activo = false;
      clearInterval(intervalo);
    };
  }, [sensorId, horas]);
  return { datos, error };
}

const ChipClase = ({ clase, size = 'small' }) => {
  const info = CLASES_CALIDAD[clase];
  if (!info) return <Chip size={size} label="Sin clasificar" />;
  return <Chip size={size} label={info.label} sx={{ bgcolor: info.color, color: '#fff', fontWeight: 700 }} />;
};

const lineaHorizontal = (texto, valor, cantidad, color = ROJO) => ({
  label: texto,
  data: Array(cantidad).fill(valor),
  borderColor: color,
  borderDash: [6, 4],
  borderWidth: 1.5,
  pointRadius: 0,
  fill: false,
});

const opcionesBase = (tituloY, min, max) => ({
  responsive: true,
  maintainAspectRatio: false,
  animation: { duration: 300 },
  interaction: { mode: 'index', intersect: false },
  plugins: { legend: { position: 'bottom', labels: { usePointStyle: true, pointStyle: 'line', boxWidth: 28, font: { size: 11 } } } },
  scales: {
    x: { ticks: { color: '#888', maxTicksLimit: 8 }, grid: { display: false }, title: { display: true, text: 'Hora', color: '#78909C' } },
    y: { min, max, ticks: { color: '#888' }, grid: { color: '#eef2f4' }, title: { display: true, text: tituloY, color: '#78909C' } },
  },
});

const Tarjeta = ({ titulo, children }) => (
  <Paper variant="outlined" sx={{ p: 2, height: '100%' }}>
    <Typography variant="subtitle2" color="text.secondary" gutterBottom>
      {titulo}
    </Typography>
    {children}
  </Paper>
);

const Bloque = ({ titulo, descripcion, children }) => (
  <Paper variant="outlined" sx={{ p: 2 }}>
    <Typography variant="subtitle1" fontWeight={700}>
      {titulo}
    </Typography>
    {descripcion && (
      <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
        {descripcion}
      </Typography>
    )}
    {children}
  </Paper>
);

const SinAnalisis = () => (
  <Alert severity="info">
    Todavía no hay lecturas analizadas de este sensor. El análisis empieza cuando el sensor envía lecturas y el servicio de aprendizaje
    automático está activo.
  </Alert>
);

// ------------------------------------------------------------ 1. Clasificación

export const ResultadosClasificacion = ({ datos, horas }) => {
  const { ultimo, distribucion, evolucion } = datos;
  if (!ultimo) return <SinAnalisis />;
  const total = Object.values(distribucion).reduce((a, b) => a + b, 0);
  const etiquetas = evolucion.map((e) => hora(e.fecha_hora));
  const grafico = {
    labels: etiquetas,
    datasets: [
      {
        label: 'Probabilidad de que el agua sea apta',
        data: evolucion.map((e) => (e.probabilidad_apta === null ? null : Number(e.probabilidad_apta))),
        borderColor: '#2E7D32',
        backgroundColor: '#2E7D3218',
        fill: true,
        tension: 0.3,
        pointRadius: 0,
        borderWidth: 2,
      },
      lineaHorizontal('50 %', 0.5, etiquetas.length, '#9E9E9E'),
    ],
  };
  return (
    <Stack spacing={2}>
      <Grid container spacing={2}>
        <Grid item xs={12} md={5}>
          <Tarjeta titulo="Última lectura">
            <ChipClase clase={ultimo.clase} size="medium" />
            <Typography variant="body2" sx={{ mt: 1.5 }}>
              Probabilidad de que el agua sea apta: <strong>{porcentaje(ultimo.probabilidad_apta)}</strong>
            </Typography>
            <Typography variant="body2">
              Según el modelo: <strong>{CLASES_CALIDAD[ultimo.clase_modelo]?.label || '—'}</strong>
            </Typography>
            <Typography variant="body2" color={Number(ultimo.cumple_nb512) === 1 ? 'success.main' : 'error.main'}>
              {Number(ultimo.cumple_nb512) === 1 ? 'Cumple los rangos de la NB 512-04' : 'Incumple la NB 512-04 (prevalece la norma)'}
            </Typography>
            <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1 }}>
              {fechaHora(ultimo.fecha_hora)}
            </Typography>
          </Tarjeta>
        </Grid>
        <Grid item xs={12} md={7}>
          <Tarjeta titulo={`Lecturas de ${textoPeriodo(horas)} por clase (${total})`}>
            {Object.entries(CLASES_CALIDAD).map(([clase, info]) => {
              const cantidad = distribucion[clase] || 0;
              const parte = total ? cantidad / total : 0;
              return (
                <Box key={clase} sx={{ mb: 1 }}>
                  <Stack direction="row" justifyContent="space-between">
                    <Typography variant="body2">{info.label}</Typography>
                    <Typography variant="body2" fontWeight={600}>
                      {cantidad} ({porcentaje(parte)})
                    </Typography>
                  </Stack>
                  <Box sx={{ height: 6, borderRadius: 3, bgcolor: 'grey.200', overflow: 'hidden' }}>
                    <Box sx={{ height: '100%', width: `${parte * 100}%`, bgcolor: info.color }} />
                  </Box>
                </Box>
              );
            })}
          </Tarjeta>
        </Grid>
      </Grid>
      {evolucion.length > 1 && (
        <Bloque
          titulo="Probabilidad de que el agua sea apta en el tiempo"
          descripcion="Promedios de 5 minutos"
        >
          <Box sx={{ height: 260 }}>
            <Line data={grafico} options={opcionesBase('Probabilidad (0 a 1)', 0, 1)} />
          </Box>
        </Bloque>
      )}
    </Stack>
  );
};

// ------------------------------------------------------------ 2. Anomalías

export const ResultadosAnomalias = ({ datos, horas }) => {
  const { ultimo, evolucion, anomalias } = datos;
  if (!ultimo) return <SinAnalisis />;
  const etiquetas = evolucion.map((e) => hora(e.fecha_hora));
  const anomala = evolucion.map((e) => Number(e.es_anomalia) === 1);
  const grafico = {
    labels: etiquetas,
    datasets: [
      {
        label: 'Puntaje de anomalía',
        data: evolucion.map((e) => (e.puntaje_anomalia === null ? null : Number(e.puntaje_anomalia))),
        borderColor: MORADO,
        backgroundColor: `${MORADO}14`,
        fill: true,
        tension: 0.3,
        borderWidth: 1.5,
        pointRadius: anomala.map((a) => (a ? 4 : 0)),
        pointBackgroundColor: anomala.map((a) => (a ? ROJO : MORADO)),
        pointBorderColor: anomala.map((a) => (a ? ROJO : MORADO)),
      },
      lineaHorizontal('Umbral (0,5)', 0.5, etiquetas.length, ROJO),
    ],
  };
  const ultimaAnomala = Number(ultimo.es_anomalia) === 1;
  return (
    <Stack spacing={2}>
      <Grid container spacing={2}>
        <Grid item xs={12} md={4}>
          <Tarjeta titulo={`Lecturas anómalas en ${textoPeriodo(horas)}`}>
            <Typography variant="h3" fontWeight={700} color={anomalias.length ? MORADO : 'text.primary'}>
              {anomalias.length}
            </Typography>
          </Tarjeta>
        </Grid>
        <Grid item xs={12} md={8}>
          <Tarjeta titulo="Última lectura">
            <Typography variant="h6" fontWeight={700} color={ultimaAnomala ? MORADO : 'success.main'}>
              {ultimaAnomala ? 'Anómala' : 'Normal'}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {ultimo.puntaje_anomalia === null
                ? 'Sin puntaje todavía'
                : `Puntaje ${Number(ultimo.puntaje_anomalia).toFixed(2)} · ${fechaHora(ultimo.fecha_hora)}`}
            </Typography>
          </Tarjeta>
        </Grid>
      </Grid>
      {evolucion.length > 1 && (
        <Bloque
          titulo="Puntaje de anomalía en el tiempo"
          descripcion="Promedios de 5 minutos"
        >
          <Box sx={{ height: 260 }}>
            <Line data={grafico} options={opcionesBase('Puntaje (0 a 1)', 0, 1)} />
          </Box>
        </Bloque>
      )}
      <Bloque titulo="Lecturas anómalas detectadas">
        {anomalias.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            No se detectaron lecturas anómalas en el periodo.
          </Typography>
        ) : (
          <TableContainer sx={{ maxHeight: 340 }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  {['Fecha y hora', 'Causa probable', 'Parámetros', 'Puntaje', 'pH', 'Turbidez', 'Conductividad', 'Temp.'].map((t) => (
                    <TableCell key={t} sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                      {t}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {anomalias.map((a) => {
                  const tipo = TIPOS_ANOMALIA[a.tipo_anomalia] || TIPOS_ANOMALIA.atipica;
                  return (
                    <TableRow key={a.lectura_id} hover>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>{fechaHora(a.fecha_hora)}</TableCell>
                      <TableCell>
                        <TooltipMui title={tipo.detalle}>
                          <span>{tipo.label}</span>
                        </TooltipMui>
                      </TableCell>
                      <TableCell>
                        {(a.parametros_anomalia || '')
                          .split(',')
                          .filter(Boolean)
                          .map((p) => NOMBRES_PARAMETRO[p] || p)
                          .join(', ') || '—'}
                      </TableCell>
                      <TableCell>{a.puntaje_anomalia === null ? '—' : Number(a.puntaje_anomalia).toFixed(2)}</TableCell>
                      <TableCell>{a.valor_ph ?? '—'}</TableCell>
                      <TableCell>{a.valor_turbidez ?? '—'}</TableCell>
                      <TableCell>{a.valor_conductividad ?? '—'}</TableCell>
                      <TableCell>{a.valor_temperatura ?? '—'}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Bloque>
    </Stack>
  );
};

// ------------------------------------------------------------ 3. Pronóstico

// Últimas lecturas (promedios de 15 min) y pronóstico a 3 horas de un parámetro.
const GraficoPronostico = ({ parametro, recientes, pronostico }) => {
  const unidad = UNIDADES[parametro];
  const historia = recientes.map((r) => ({ t: r.fecha_hora, v: r[parametro] === null ? null : Number(r[parametro]) }));
  const futuro = pronostico ? pronostico.puntos : [];
  const etiquetas = [...historia.map((h) => hora(h.t)), ...futuro.map((p) => hora(p.fecha_hora))];
  const n = historia.length;
  const limite = LIMITES[parametro];
  const datasets = [
    {
      label: 'Lecturas (promedio de 15 min)',
      data: [...historia.map((h) => h.v), ...futuro.map(() => null)],
      borderColor: '#0E7C9B',
      tension: 0.3,
      pointRadius: 0,
      borderWidth: 2,
    },
    {
      label: pronostico ? `Pronóstico (${METODOS_PRONOSTICO[pronostico.metodo] || pronostico.metodo})` : 'Pronóstico',
      // Empieza en la última lectura para que las dos líneas queden unidas.
      data: [...historia.map((h, i) => (i === n - 1 ? h.v : null)), ...futuro.map((p) => p.valor)],
      borderColor: '#ED6C02',
      borderDash: [5, 4],
      tension: 0.3,
      pointRadius: 0,
      borderWidth: 2,
    },
    lineaHorizontal(`Límite máximo NB 512-04 (${limite.max}${unidad ? ` ${unidad}` : ''})`, limite.max, etiquetas.length),
  ];
  if (limite.min > 0) datasets.push(lineaHorizontal(`Límite mínimo NB 512-04 (${limite.min})`, limite.min, etiquetas.length));
  const titulo = unidad ? `${NOMBRES_PARAMETRO[parametro]} (${unidad})` : NOMBRES_PARAMETRO[parametro];
  return (
    <Box sx={{ height: 230 }}>
      <Line data={{ labels: etiquetas, datasets }} options={opcionesBase(titulo)} />
    </Box>
  );
};

export const ResultadosPronostico = ({ datos }) => {
  const { pronosticos, recientes } = datos;
  const pronosticoDe = Object.fromEntries(pronosticos.map((p) => [p.parametro, p]));
  return (
    <Bloque
      titulo="Pronóstico de las próximas 3 horas"
    >
      <Grid container spacing={2} sx={{ mt: 0.5 }}>
        {PARAMETROS_PRONOSTICO.map((parametro) => {
          const pronostico = pronosticoDe[parametro];
          return (
            <Grid item xs={12} md={4} key={parametro}>
              <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 0.5 }}>
                <Typography variant="subtitle2">{NOMBRES_PARAMETRO[parametro]}</Typography>
                {pronostico?.fuera_de_rango && (
                  <TooltipMui title={`Se prevé ${pronostico.fuera_de_rango.valor} a las ${hora(pronostico.fuera_de_rango.fecha_hora)}`}>
                    <Chip size="small" label="Saldría de la norma" sx={{ bgcolor: ROJO, color: '#fff', fontWeight: 600 }} />
                  </TooltipMui>
                )}
              </Stack>
              {pronostico ? (
                <>
                  <GraficoPronostico parametro={parametro} recientes={recientes} pronostico={pronostico} />
                  <Typography variant="caption" color="text.secondary">
                    Generado a las {hora(pronostico.generado_en)}
                  </Typography>
                </>
              ) : (
                <Typography variant="body2" color="text.secondary" sx={{ py: 3 }}>
                  Sin pronóstico todavía (se necesitan al menos 2 días de lecturas).
                </Typography>
              )}
            </Grid>
          );
        })}
      </Grid>
    </Bloque>
  );
};
