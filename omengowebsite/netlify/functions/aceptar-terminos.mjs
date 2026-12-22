// POST /api/aceptar-terminos — guarda la aceptación de los términos que
// se envía desde /terminos/ y manda los mails de constancia.
//
// Toda la lógica está en netlify/lib/aceptacion.mjs. Acá solo se conecta
// con Netlify:
//   - Netlify Blobs: store "aceptaciones-terminos" (un registro por
//     aceptación, nunca se pisa) y "avisos-mail" (mails que fallaron).
//     Son privados: solo se leen con la cuenta de Netlify (panel o CLI).
//   - Variables de entorno: ver README, sección "Términos y condiciones".
import { getStore } from '@netlify/blobs'
import { procesarAceptacion } from '../lib/aceptacion.mjs'

export default async (req, context) => {
  return procesarAceptacion({
    req,
    ip: context.ip,
    registros: getStore('aceptaciones-terminos'),
    avisos: getStore('avisos-mail'),
    env: process.env,
  })
}

export const config = {
  path: '/api/aceptar-terminos',
  method: 'POST',
  // Antispam 3: como mucho 5 envíos por minuto desde la misma IP.
  rateLimit: {
    windowLimit: 5,
    windowSize: 60,
    aggregateBy: ['ip', 'domain'],
  },
}
