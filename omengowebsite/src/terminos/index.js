// ─────────────────────────────────────────────────────────────────────────
// Registro de versiones de los términos y condiciones.
//
// Lo usan la página (/terminos/) y la función que guarda la aceptación
// (netlify/functions/aceptar-terminos.mjs): las dos leen el MISMO texto,
// así que el hash que se guarda es el del texto que se mostró.
//
// Para publicar una versión nueva:
//   1. Crear src/terminos/v3.js copiando la forma de v2.js (nunca editar
//      un archivo de versión ya publicado).
//   2. Importarlo y sumarlo a VERSIONES.
//   3. Cambiar VERSION_VIGENTE a 'v3'.
// ─────────────────────────────────────────────────────────────────────────
import { createHash } from 'node:crypto'
import { TERMINOS_V2 } from './v2.js'

const VERSIONES = {
  v2: TERMINOS_V2,
}

export const VERSION_VIGENTE = 'v2'

// SHA-256 (hex) de los bytes UTF-8 del texto exacto.
export function hashTexto(texto) {
  return createHash('sha256').update(texto, 'utf8').digest('hex')
}

export function getTerminos(version) {
  const terminos = VERSIONES[version]
  if (!terminos) return null
  return { ...terminos, sha256: hashTexto(terminos.texto) }
}

export function getTerminosVigentes() {
  return getTerminos(VERSION_VIGENTE)
}

// "2026-12-22" → "22/12/2026", sin pasar por Date (evita corrimientos de zona horaria).
export function formatearFechaVersion(fechaIso) {
  const [anio, mes, dia] = fechaIso.split('-')
  return `${dia}/${mes}/${anio}`
}
