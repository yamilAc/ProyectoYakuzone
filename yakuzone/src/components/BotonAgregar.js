import React from 'react';
import { Box, Button, Fab, Zoom, useScrollTrigger } from '@mui/material';
import { motion } from 'framer-motion';

// Botones para agregar un registro (usuario, sensor, equipo).
//
// BotonAgregar va en el encabezado de la página: blanco sólido sobre el
// degradado de la marca, para que se vea de inmediato.
// BotonAgregarFlotante aparece abajo a la derecha cuando se baja por la lista
// y el encabezado ya no se ve, para tenerlo siempre a mano.

export const BotonAgregar = ({ texto, icono: Icono, onClick, disabled }) => (
  <Box component={motion.div} whileHover={{ scale: 1.05, y: -2 }} whileTap={{ scale: 0.97 }} sx={{ display: 'inline-flex' }}>
    <Button
      variant="contained"
      size="large"
      startIcon={<Icono />}
      onClick={onClick}
      disabled={disabled}
      sx={{
        bgcolor: '#fff',
        color: '#0B5E77',
        fontWeight: 800,
        fontSize: '1rem',
        textTransform: 'none',
        px: 3,
        py: 1.2,
        borderRadius: 3,
        boxShadow: '0 6px 18px rgba(0, 0, 0, 0.25)',
        '&:hover': { bgcolor: '#F1FAFD', boxShadow: '0 10px 24px rgba(0, 0, 0, 0.3)' },
        '& .MuiButton-startIcon > *:nth-of-type(1)': { fontSize: 24 },
      }}
    >
      {texto}
    </Button>
  </Box>
);

export const BotonAgregarFlotante = ({ texto, icono: Icono, onClick, disabled }) => {
  const bajoElEncabezado = useScrollTrigger({ disableHysteresis: true, threshold: 180 });
  return (
    <Zoom in={bajoElEncabezado}>
      <Fab
        variant="extended"
        onClick={onClick}
        disabled={disabled}
        aria-label={texto}
        sx={{
          position: 'fixed',
          bottom: { xs: 20, md: 32 },
          right: { xs: 20, md: 32 },
          zIndex: (theme) => theme.zIndex.speedDial,
          px: 3,
          color: '#fff',
          fontWeight: 800,
          textTransform: 'none',
          fontSize: '1rem',
          background: 'linear-gradient(135deg, #0B5E77 0%, #0E7C9B 55%, #1CB5E0 100%)',
          boxShadow: '0 8px 22px rgba(11, 94, 119, 0.45)',
          '&:hover': { background: 'linear-gradient(135deg, #094C61 0%, #0B6A85 55%, #18A3CB 100%)' },
        }}
      >
        <Icono sx={{ mr: 1 }} />
        {texto}
      </Fab>
    </Zoom>
  );
};
