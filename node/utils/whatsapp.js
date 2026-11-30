// Aviso por WhatsApp al jefe del equipo de mitigación cuando se le asigna una
// alerta: la plataforma muestra el botón "Enviar por WhatsApp", un enlace de
// chat directo (click to chat) que abre WhatsApp con el número del jefe y el
// mensaje ya escrito; quien asignó la alerta solo confirma el envío (ver
// services/mitigacionService.js y la sección "Avisos por correo y WhatsApp"
// del README).

// Número en formato internacional, sin "+" ni espacios (lo que piden los
// enlaces wa.me). Los celulares bolivianos de 8 dígitos llevan el 591.
function normalizarTelefono(telefono) {
  const digitos = String(telefono || '').replace(/\D/g, '');
  if (!digitos) return null;
  return digitos.length === 8 ? `591${digitos}` : digitos;
}

// Enlace que abre WhatsApp (web o celular) con el número y el mensaje ya
// escritos, o null si no hay teléfono.
function enlaceWhatsapp(telefono, texto) {
  const numero = normalizarTelefono(telefono);
  return numero ? `https://wa.me/${numero}?text=${encodeURIComponent(texto)}` : null;
}

module.exports = { enlaceWhatsapp, normalizarTelefono };
