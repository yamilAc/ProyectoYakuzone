-- Yakuzone - Migración: celular de los usuarios, para avisar por WhatsApp al
-- jefe del equipo de mitigación (enlace de chat directo).
-- NO destructiva. Correr UNA sola vez, después de migration_fotos_mitigacion.sql.
--
-- Uso:
--   mysql -u root -p yakuDB < migration_whatsapp.sql

USE yakuDB;

-- Teléfono (celular) del usuario; obligatorio para los jefes de equipo de
-- mitigación, que reciben por WhatsApp las alertas asignadas a su equipo.
ALTER TABLE usuarios
  ADD COLUMN telefono VARCHAR(20) NULL AFTER ci;
