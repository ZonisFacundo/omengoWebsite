// Lógica de "aceptar los términos", separada de Netlify para poder
// probarla (ver aceptacion.test.mjs). La función
// netlify/functions/aceptar-terminos.mjs solo conecta esto con Netlify
// Blobs, las variables de entorno y fetch.
//
// Orden, a propósito:
//   1. validar todo;
//   2. guardar el registro (si falla, se corta acá y no sale ningún mail);
//   3. mandar los mails; si alguno falla, el registro ya está guardado y
//      queda un aviso en el store de avisos + el log.
//
// Los logs NUNCA llevan datos personales: solo el id del registro y
// códigos de error.
import { randomUUID } from 'node:crypto'
import { getTerminos, VERSION_VIGENTE, formatearFechaVersion } from '../../src/terminos/index.js'
import { validarFormulario } from './validar.mjs'
import { armarMailCliente, armarMailPropietario, enviarConResend } from './mails.mjs'

const TITULAR = 'Facundo ZONIS'
const TAMANIO_MAX_BYTES = 8 * 1024
// Menos que esto entre que carga la página y se envía el formulario es un bot.
const MS_MINIMO_EN_PAGINA = 3000
const LOG = '[aceptar-terminos]'

const formatoArgentina = new Intl.DateTimeFormat('es-AR', {
  timeZone: 'America/Argentina/Buenos_Aires',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
  timeZoneName: 'longOffset',
})

// → "22/12/2026 12:13:34 (UTC-03:00)"
export function horaArgentina(fecha) {
  const p = Object.fromEntries(formatoArgentina.formatToParts(fecha).map((parte) => [parte.type, parte.value]))
  const offset = p.timeZoneName.replace('GMT', 'UTC')
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}:${p.second} (${offset})`
}

function json(status, cuerpo) {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  })
}

function leerConfigMail(env) {
  const config = {
    apiKey: env.RESEND_API_KEY,
    from: env.MAIL_FROM,
    owner: env.MAIL_PROPIETARIO,
    prestador: { nombre: TITULAR, dni: env.DNI_PROPIETARIO },
  }
  const faltantes = [
    ['RESEND_API_KEY', config.apiKey],
    ['MAIL_FROM', config.from],
    ['MAIL_PROPIETARIO', config.owner],
    ['DNI_PROPIETARIO', config.prestador.dni],
  ]
    .filter(([, valor]) => !valor)
    .map(([nombre]) => nombre)
  return { config, faltantes }
}

async function guardarAviso(avisos, clave, destino, error, log) {
  try {
    await avisos.setJSON(
      `${clave}_${destino}`,
      { registro: clave, destino, error, creadoEn: new Date().toISOString() },
      { onlyIfNew: true },
    )
  } catch {
    log.error(`${LOG} no se pudo guardar el aviso de mail fallido`, { registro: clave, destino })
  }
}

/**
 * @param {object} p
 * @param {Request} p.req
 * @param {string} p.ip
 * @param {{ setJSON: Function }} p.registros  store de Blobs de las aceptaciones
 * @param {{ setJSON: Function }} p.avisos     store de Blobs de los mails fallidos
 * @param {Record<string, string|undefined>} p.env
 * @param {typeof fetch} [p.fetchImpl]
 * @param {() => Date} [p.reloj]
 * @param {Pick<Console, 'error'|'warn'|'info'>} [p.log]
 */
export async function procesarAceptacion({ req, ip, registros, avisos, env, fetchImpl = fetch, reloj = () => new Date(), log = console }) {
  if (req.method !== 'POST') return json(405, { ok: false, mensaje: 'Método no permitido.' })

  if (!(req.headers.get('content-type') || '').includes('application/json')) {
    return json(415, { ok: false, mensaje: 'Formato no soportado.' })
  }

  const crudo = await req.text()
  if (new TextEncoder().encode(crudo).length > TAMANIO_MAX_BYTES) {
    return json(413, { ok: false, mensaje: 'Los datos enviados son demasiado grandes.' })
  }

  let body
  try {
    body = JSON.parse(crudo)
  } catch {
    return json(400, { ok: false, mensaje: 'No pudimos leer los datos enviados.' })
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return json(400, { ok: false, mensaje: 'No pudimos leer los datos enviados.' })
  }

  // Antispam 1: campo trampa, invisible para personas. Si viene completo,
  // se responde como si todo estuviera bien pero no se guarda nada.
  if (typeof body.sitioWeb === 'string' && body.sitioWeb.trim() !== '') {
    log.warn(`${LOG} descartado: campo trampa completo`)
    return json(200, { ok: true })
  }

  // Antispam 2: tiempo mínimo en la página (medido en el navegador).
  if (typeof body.msEnPagina !== 'number' || !(body.msEnPagina >= MS_MINIMO_EN_PAGINA)) {
    log.warn(`${LOG} descartado: enviado demasiado rápido`)
    return json(400, { ok: false, mensaje: 'Esperá unos segundos y volvé a intentar.' })
  }

  // La versión y el hash que se mostraron tienen que ser los vigentes. Si
  // cambiaron mientras la página estaba abierta, hay que recargarla.
  const terminos = getTerminos(VERSION_VIGENTE)
  if (body.version !== terminos.version || body.sha256 !== terminos.sha256) {
    return json(409, {
      ok: false,
      mensaje: 'Los términos se actualizaron mientras tenías la página abierta. Recargala, leé la versión nueva y volvé a aceptar.',
    })
  }

  const { datos, errores } = validarFormulario(body)
  if (errores) return json(400, { ok: false, mensaje: 'Revisá los datos marcados.', errores })

  // ── Registro ──────────────────────────────────────────────────────────
  const ahora = reloj()
  const id = randomUUID()
  const utc = ahora.toISOString()
  // La clave empieza con la fecha para que el listado salga en orden.
  const clave = `${utc.replace(/:/g, '-')}_${id}`
  const registro = {
    id,
    aceptadoEn: { utc, argentina: horaArgentina(ahora) },
    persona: datos,
    aceptoCasillero: true,
    terminos: {
      version: terminos.version,
      fechaVersion: formatearFechaVersion(terminos.fecha),
      sha256: terminos.sha256,
    },
    ip: ip || 'desconocida',
    userAgent: (req.headers.get('user-agent') || 'desconocido').slice(0, 500),
  }

  try {
    // onlyIfNew: un registro nunca pisa a otro.
    const resultado = await registros.setJSON(clave, registro, { onlyIfNew: true })
    if (!resultado?.modified) throw new Error('clave repetida')
  } catch {
    log.error(`${LOG} no se pudo guardar el registro`, { registro: clave })
    return json(500, { ok: false, mensaje: 'No pudimos registrar tu aceptación. Probá de nuevo en unos minutos.' })
  }
  log.info(`${LOG} registro guardado`, { registro: clave })

  // ── Mails ─────────────────────────────────────────────────────────────
  const { config, faltantes } = leerConfigMail(env)
  let estadoCliente
  let estadoPropietario

  if (faltantes.length) {
    const error = `faltan variables de entorno: ${faltantes.join(', ')}`
    estadoCliente = { ok: false, error }
    estadoPropietario = { ok: false, error }
  } else {
    const opciones = (destino) => ({ apiKey: config.apiKey, fetchImpl, idempotencia: `${id}-${destino}` })
    estadoCliente = await enviarConResend(armarMailCliente(registro, terminos, config), opciones('cliente'))
    estadoPropietario = await enviarConResend(
      armarMailPropietario(registro, terminos, config, estadoCliente),
      opciones('propietario'),
    )
  }

  for (const [destino, estado] of [
    ['cliente', estadoCliente],
    ['propietario', estadoPropietario],
  ]) {
    if (!estado.ok) {
      log.error(`${LOG} falló el mail`, { registro: clave, destino, error: estado.error })
      await guardarAviso(avisos, clave, destino, estado.error, log)
    }
  }

  return json(201, {
    ok: true,
    id,
    aceptadoEn: registro.aceptadoEn.argentina,
    version: terminos.version,
    mailCliente: estadoCliente.ok ? 'enviado' : 'fallido',
  })
}
