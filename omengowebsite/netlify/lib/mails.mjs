// Armado y envío (vía Resend) de los dos mails de cada aceptación: la
// constancia para el cliente y el aviso para Omengo. Los dos llevan los
// términos completos, tal cual se mostraron.

const RESEND_URL = 'https://api.resend.com/emails'
// Corto a propósito: son dos envíos seguidos y la función tiene un límite
// de 10 s en Netlify. Si se pasa, el registro ya está guardado igual.
const TIMEOUT_MS = 4_000

function escaparHtml(texto) {
  return String(texto)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

// Filas "etiqueta: valor" → versión texto plano y versión HTML.
function tabla(filas) {
  const texto = filas.map(([etiqueta, valor]) => `${etiqueta}: ${valor}`).join('\n')
  const html = `<table cellpadding="4" style="border-collapse:collapse">${filas
    .map(
      ([etiqueta, valor]) =>
        `<tr><td style="color:#564b6e;vertical-align:top"><strong>${escaparHtml(etiqueta)}</strong></td><td>${escaparHtml(valor)}</td></tr>`,
    )
    .join('')}</table>`
  return { texto, html }
}

function cuerpo({ saludo, intro, filas, aviso, terminos }) {
  const datos = tabla(filas)
  const separador = '────────────────────────────────────────'
  const texto = [
    saludo,
    '',
    intro,
    ...(aviso ? ['', aviso] : []),
    '',
    datos.texto,
    '',
    separador,
    `Términos aceptados (versión ${terminos.version}):`,
    separador,
    '',
    terminos.texto,
  ].join('\n')

  const html = `<div style="font-family:Arial,Helvetica,sans-serif;color:#221733;line-height:1.5;max-width:680px">
<p>${escaparHtml(saludo)}</p>
<p>${escaparHtml(intro)}</p>
${aviso ? `<p style="background:#fff4e5;border-left:4px solid #b45309;padding:8px 12px"><strong>${escaparHtml(aviso)}</strong></p>` : ''}
${datos.html}
<hr style="border:none;border-top:1px solid #e4def0;margin:24px 0">
<p><strong>Términos aceptados (versión ${escaparHtml(terminos.version)}):</strong></p>
<pre style="white-space:pre-wrap;font-family:inherit;font-size:14px;margin:0">${escaparHtml(terminos.texto)}</pre>
</div>`

  return { texto, html }
}

function filasComunes(registro, prestador) {
  const { persona, aceptadoEn, terminos } = registro
  return [
    ['Nombre y apellido', persona.nombreApellido],
    [persona.documento.tipo, persona.documento.numero],
    ['Local', persona.local],
    ['Mail', persona.email],
    ['Fecha y hora (Argentina)', aceptadoEn.argentina],
    ['Fecha y hora (UTC)', aceptadoEn.utc],
    ['Versión de los términos', `${terminos.version} (vigente desde ${terminos.fechaVersion})`],
    ['SHA-256 del texto', terminos.sha256],
    ['N° de comprobante', registro.id],
    ['Prestador', `${prestador.nombre}, DNI ${prestador.dni}, titular de Omengo`],
  ]
}

export function armarMailCliente(registro, terminos, config) {
  const { texto, html } = cuerpo({
    saludo: `Hola, ${registro.persona.nombreApellido}:`,
    intro: `Esta es la constancia de que aceptaste los términos y condiciones del servicio de bot de WhatsApp de Omengo para ${registro.persona.local}. Guardala: es tu copia de lo que aceptaste.`,
    filas: filasComunes(registro, config.prestador),
    terminos,
  })
  return {
    from: config.from,
    to: [registro.persona.email],
    reply_to: config.owner,
    subject: `Aceptaste los términos y condiciones de Omengo (${terminos.version})`,
    text: texto,
    html,
  }
}

export function armarMailPropietario(registro, terminos, config, estadoMailCliente) {
  const aviso =
    estadoMailCliente.ok
      ? null
      : `ATENCIÓN: no se pudo mandar la constancia al cliente (${estadoMailCliente.error}). Mandásela a mano.`
  const { texto, html } = cuerpo({
    saludo: 'Nueva aceptación de términos y condiciones.',
    intro: `${registro.persona.nombreApellido} aceptó los términos ${terminos.version} para ${registro.persona.local}.`,
    aviso,
    filas: [
      ...filasComunes(registro, config.prestador),
      ['IP', registro.ip],
      ['Navegador (user agent)', registro.userAgent],
      ['Mail al cliente', estadoMailCliente.ok ? 'enviado' : `FALLÓ (${estadoMailCliente.error})`],
    ],
    terminos,
  })
  return {
    from: config.from,
    to: [config.owner],
    reply_to: registro.persona.email,
    subject: `${estadoMailCliente.ok ? '' : '⚠️ '}Aceptación de términos: ${registro.persona.local} (${terminos.version})`,
    text: texto,
    html,
  }
}

/**
 * Manda un mail por la API de Resend. Nunca tira excepción: devuelve
 * { ok: true, id } o { ok: false, error } con un motivo corto.
 * `idempotencia` evita mails duplicados si el pedido se reintenta.
 */
export async function enviarConResend(mail, { apiKey, fetchImpl = fetch, idempotencia }) {
  try {
    const respuesta = await fetchImpl(RESEND_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        ...(idempotencia ? { 'Idempotency-Key': idempotencia } : {}),
      },
      body: JSON.stringify(mail),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (!respuesta.ok) {
      let detalle = ''
      try {
        const json = await respuesta.json()
        // Solo el código de error de Resend (p. ej. "validation_error"):
        // el `message` a veces incluye direcciones de mail, y esto termina
        // en los logs.
        detalle = typeof json?.name === 'string' ? json.name.replace(/[^\w-]/g, '') : ''
      } catch {
        // cuerpo vacío o no-JSON: alcanza con el código HTTP
      }
      return { ok: false, error: `Resend respondió ${respuesta.status}${detalle ? ` ${String(detalle).slice(0, 80)}` : ''}` }
    }
    const json = await respuesta.json().catch(() => ({}))
    return { ok: true, id: json?.id ?? null }
  } catch (error) {
    return { ok: false, error: error?.name === 'TimeoutError' ? 'timeout' : 'error de red' }
  }
}
