import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Route, Routes, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Box } from '@mui/material';
import { motion } from 'framer-motion';
import './App.css';
import Home from './Principal/Home';
import LoginComponent from './Login/LoginComponent';
import Lectura from './Lecturas/Lectura';
import Alerta from './Notificaciones/Alerta';
import Usuarios from './Login/Usuarios';
import DatosHistoricos from './DatosHistoricos/DatosHistoricos';
import Zonas from './Zonas/zonas';
import Dashboard from './Dashboard/Dashboard';
import Sensores from './Sensores/Sensores';
import Equipos from './Equipos/Equipos';
import Analisis from './Analisis/Analisis';
import Sidebar from './Sidebar';
import { isAuthenticated, getUserRole, logout } from './axios/auth';
import ProtectedRoute from './axios/ProtecteRoute';
import AvisosAlertas from './components/AvisosAlertas';

// Transición de entrada de cada página. La página nueva se muestra apenas se
// toca el menú, sin esperar una animación de salida de la anterior (esa espera
// hacía que, en las páginas pesadas, pareciera que el primer clic no funcionaba).
const pageVariants = {
  initial: { opacity: 0, y: 10 },
  in: { opacity: 1, y: 0 },
};

function AppContent() {
  const [isAuth, setIsAuth] = useState(isAuthenticated());
  const location = useLocation();
  const navigate = useNavigate();

  // Se vuelve a comprobar la sesión en cada cambio de página: si el token
  // venció mientras el sistema estaba abierto, se vuelve al inicio de sesión.
  useEffect(() => {
    setIsAuth(isAuthenticated());
  }, [location.pathname]);

  const userRole = getUserRole();

  // Al cerrar sesión se reemplaza la página actual por el login, para que la
  // flecha atrás del navegador no vuelva a mostrar una página protegida.
  const handleLogout = () => {
    logout();
    setIsAuth(false);
    navigate('/login', { replace: true });
  };

  // El menú lateral y los avisos nunca se muestran en la pantalla de login.
  const mostrarMenu = isAuth && location.pathname !== '/login';

  return (
    <div className="App" style={{ display: 'flex' }}>
      {mostrarMenu && <Sidebar userRole={userRole} onLogout={handleLogout} />}
      {mostrarMenu && <AvisosAlertas key={userRole} userRole={userRole} />}

      <Box
        component="main"
        sx={{
          flexGrow: 1,
          minHeight: '100vh',
          minWidth: 0,
          pt: mostrarMenu ? { xs: 7, md: 0 } : 0,
        }}
      >
        <motion.div
          key={location.pathname}
          initial="initial"
          animate="in"
          variants={pageVariants}
          transition={{ duration: 0.2, ease: 'easeOut' }}
        >
          <Routes location={location}>
            <Route path="/" element={isAuth ? <Home /> : <Navigate to="/login" replace />} />
            {/* Con la sesión iniciada, volver al login (por ejemplo, con la flecha atrás) lleva a Inicio. */}
            <Route path="/login" element={isAuth ? <Navigate to="/" replace /> : <LoginComponent setAuth={setIsAuth} />} />
            {/* Rutas accesibles para todos los roles (el jefe de equipo de
                mitigación solo usa Inicio, Zonas y Notificaciones) */}
            <Route path="/zonas" element={isAuth ? <Zonas /> : <Navigate to="/login" replace />} />
            <Route path="/Alerta" element={isAuth ? <Alerta /> : <Navigate to="/login" replace />} />

            {/* Rutas de administradores y empleados */}
            <Route
              path="/Dashboard"
              element={<ProtectedRoute element={<Dashboard />} requiredRoles={['administrador', 'empleado']} />}
            />
            <Route
              path="/Lectura"
              element={<ProtectedRoute element={<Lectura />} requiredRoles={['administrador', 'empleado']} />}
            />
            <Route
              path="/Analisis"
              element={<ProtectedRoute element={<Analisis />} requiredRoles={['administrador', 'empleado']} />}
            />

            {/* Rutas accesibles solo para administradores */}
            <Route
              path="/Usuarios"
              element={<ProtectedRoute element={<Usuarios />} requiredRole="administrador" />}
            />
            {/* El empleado entra en modo solo lectura (desde el Dashboard) */}
            <Route
              path="/Sensores"
              element={<ProtectedRoute element={<Sensores />} requiredRoles={['administrador', 'empleado']} />}
            />
            <Route
              path="/Equipos"
              element={<ProtectedRoute element={<Equipos />} requiredRole="administrador" />}
            />
            <Route
              path="/DatosHistoricos"
              element={<ProtectedRoute element={<DatosHistoricos />} requiredRole="administrador" />}
            />
            <Route path="*" element={<Navigate to={isAuth ? '/' : '/login'} replace />} />
          </Routes>
        </motion.div>
      </Box>
    </div>
  );
}

function App() {
  return (
    <Router>
      <AppContent />
    </Router>
  );
}

export default App;
