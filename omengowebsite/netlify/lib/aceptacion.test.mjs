// Tests de la aceptación de términos: `npm test`.
// Usan un store en memoria y un fetch falso en lugar de Blobs y Resend.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { procesarAceptacion, horaArgentina } from './aceptacion.mjs'
import { cuitEsValido } from './validar.mjs'
import { getTerminosVigentes } from '../../src/terminos/index.js'

const terminos = getTerminosVigentes()

function storeEnMemoria() {
  const datos = new Map()
  return {
    datos,
    async setJSON(clave, valor, opciones = {}) {
      if (opciones.onlyIfNew && datos.has(clave)) return { modified: false }
      datos.set(clave, structuredClone(valor))
      return { modified: true, etag: 'x' }
    },
  }
}

const ENV_OK = {
  RESEND_API_KEY: 're_test',
  MAIL_FROM: 'Omengo <terminos@omengo.com.ar>',
  MAIL_PROPIETARIO: 'duenio@example.com',
  DNI_PROPIETARIO: '30123456',
}

// fetch falso de Resend: `fallar` puede ser 'cliente', 'propietario' o 'todos'.
function resendFalso({ fallar } = {}) {
  const enviados = []
  const fetchImpl = async (url, opciones) => {
    const mail = JSON.parse(opciones.body)
    const destino = mail.to[0] === ENV_OK.MAIL_PROPIETARIO ? 'propietario' : 'cliente'
    enviados.push({ destino, mail, headers: opciones.headers })
    if (fallar === 'todos' || fallar === destino) {
      return new Response(JSON.stringify({ name: 'internal_server_error', message: 'algo con x@y.com' }), { status: 500 })
    }
    return new Response(JSON.stringify({ id: `mail-${enviados.length}` }), { status: 200 })
  }
  return { fetchImpl, enviados }
}

const logSilencioso = () => {
  const lineas = []
  const anotar = (...args) => lineas.push(JSON.stringify(args))
  return { lineas, error: anotar, warn: anotar, info: anotar }
}

const FORM_OK = {
  nombreApellido: 'Ana  Pérez',
  documento: '20-12345678-6',
  local: 'La Esquina',
  email: 'ana@example.com',
  acepto: true,
  version: terminos.version,
  sha256: terminos.sha256,
  msEnPagina: 15000,
  sitioWeb: '',
}

async function enviar(body, { env = ENV_OK, fallar, headers } = {}) {
  const registros = storeEnMemoria()
  const avisos = storeEnMemoria()
  const resend = resendFalso({ fallar })
  const log = logSilencioso()
  const req = new Request('https://omengo.com.ar/api/aceptar-terminos', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'user-agent': 'Prueba/1.0', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
  const res = await procesarAceptacion({
    req,
    ip: '190.1.2.3',
    registros,
    avisos,
    env,
    fetchImpl: resend.fetchImpl,
    reloj: () => new Date('2026-12-22T15:04:05.000Z'),
    log,
  })
  return { res, json: await res.json(), registros, avisos, enviados: resend.enviados, log }
}

test('CUIT: dígito verificador', () => {
  assert.equal(cuitEsValido('20123456786'), true)
  assert.equal(cuitEsValido('20123456787'), false)
  assert.equal(cuitEsValido('99123456786'), false)
})

test('hora argentina', () => {
  assert.equal(horaArgentina(new Date('2026-12-22T15:04:05Z')), '22/12/2026 12:04:05 (UTC-03:00)')
})

test('campos vacíos: 400 con un error por campo, sin guardar ni mandar mails', async () => {
  const r = await enviar({ ...FORM_OK, nombreApellido: '', documento: ' ', local: '', email: '' })
  assert.equal(r.res.status, 400)
  assert.deepEqual(Object.keys(r.json.errores).sort(), ['documento', 'email', 'local', 'nombreApellido'])
  assert.equal(r.registros.datos.size, 0)
  assert.equal(r.enviados.length, 0)
})

test('casillero sin tildar (o con un valor que no es true): 400', async () => {
  for (const acepto of [false, undefined, 'true', 'on', 1]) {
    const r = await enviar({ ...FORM_OK, acepto })
    assert.equal(r.res.status, 400, `acepto=${acepto}`)
    assert.ok(r.json.errores.acepto)
    assert.equal(r.registros.datos.size, 0)
  }
})

test('DNI, CUIT y mail inválidos', async () => {
  const casos = [
    { documento: '123' },
    { documento: '20-12345678-0' },
    { documento: 'abc12345678' },
    { email: 'ana@' },
    { email: 'ana example.com' },
    { nombreApellido: 'Ana' },
  ]
  for (const caso of casos) {
    const r = await enviar({ ...FORM_OK, ...caso })
    assert.equal(r.res.status, 400, JSON.stringify(caso))
  }
})

test('aceptación correcta: guarda el registro completo y manda los dos mails', async () => {
  const r = await enviar(FORM_OK)
  assert.equal(r.res.status, 201)
  assert.equal(r.json.ok, true)
  assert.equal(r.json.mailCliente, 'enviado')

  assert.equal(r.registros.datos.size, 1)
  const [clave, registro] = [...r.registros.datos][0]
  assert.match(clave, /^2026-12-22T15-04-05\.000Z_[0-9a-f-]{36}$/)
  assert.deepEqual(registro.persona, {
    nombreApellido: 'Ana Pérez',
    documento: { tipo: 'CUIT', numero: '20123456786' },
    local: 'La Esquina',
    email: 'ana@example.com',
  })
  assert.deepEqual(registro.aceptadoEn, { utc: '2026-12-22T15:04:05.000Z', argentina: '22/12/2026 12:04:05 (UTC-03:00)' })
  assert.equal(registro.terminos.version, 'v2')
  assert.equal(registro.terminos.sha256, terminos.sha256)
  assert.equal(registro.ip, '190.1.2.3')
  assert.equal(registro.userAgent, 'Prueba/1.0')
  assert.equal(registro.aceptoCasillero, true)
  // Lo que no es del formulario no se guarda.
  assert.equal(registro.sitioWeb, undefined)
  assert.equal(r.avisos.datos.size, 0)

  assert.deepEqual(r.enviados.map((e) => e.destino), ['cliente', 'propietario'])
  for (const { mail } of r.enviados) {
    assert.ok(mail.text.includes(terminos.texto), 'el mail lleva los términos completos')
    assert.ok(mail.text.includes('DNI 30123456'), 'el mail lleva el DNI del titular')
    assert.ok(mail.text.includes(terminos.sha256))
    assert.ok(mail.text.includes('20123456786'))
  }
  assert.equal(r.enviados[0].mail.to[0], 'ana@example.com')
  assert.ok(r.enviados[0].headers['Idempotency-Key'])
})

test('aceptar de nuevo crea otro registro, no pisa el anterior', async () => {
  const registros = storeEnMemoria()
  const avisos = storeEnMemoria()
  const { fetchImpl } = resendFalso()
  for (let i = 0; i < 2; i++) {
    const req = new Request('https://x/api', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(FORM_OK) })
    const res = await procesarAceptacion({ req, ip: '1.1.1.1', registros, avisos, env: ENV_OK, fetchImpl, reloj: () => new Date('2026-12-22T15:04:05Z'), log: logSilencioso() })
    assert.equal(res.status, 201)
  }
  assert.equal(registros.datos.size, 2)
})

test('falla el mail al cliente: registro guardado, aviso guardado y el mail al dueño lo avisa', async () => {
  const r = await enviar(FORM_OK, { fallar: 'cliente' })
  assert.equal(r.res.status, 201)
  assert.equal(r.json.mailCliente, 'fallido')
  assert.equal(r.registros.datos.size, 1)
  assert.equal(r.avisos.datos.size, 1)
  const [aviso] = r.avisos.datos.values()
  assert.equal(aviso.destino, 'cliente')
  const mailDuenio = r.enviados.find((e) => e.destino === 'propietario').mail
  assert.match(mailDuenio.subject, /⚠️/)
  assert.match(mailDuenio.text, /no se pudo mandar la constancia al cliente/)
})

test('fallan los dos mails: registro guardado y dos avisos', async () => {
  const r = await enviar(FORM_OK, { fallar: 'todos' })
  assert.equal(r.res.status, 201)
  assert.equal(r.registros.datos.size, 1)
  assert.deepEqual([...r.avisos.datos.values()].map((a) => a.destino).sort(), ['cliente', 'propietario'])
})

test('faltan variables de entorno: registro guardado, no se intenta mandar nada y queda el aviso', async () => {
  const r = await enviar(FORM_OK, { env: { ...ENV_OK, DNI_PROPIETARIO: '' } })
  assert.equal(r.res.status, 201)
  assert.equal(r.registros.datos.size, 1)
  assert.equal(r.enviados.length, 0)
  assert.equal(r.avisos.datos.size, 2)
  assert.match([...r.avisos.datos.values()][0].error, /DNI_PROPIETARIO/)
})

test('los logs no llevan datos personales', async () => {
  const r = await enviar(FORM_OK, { fallar: 'todos' })
  const todo = r.log.lineas.join('\n')
  for (const dato of ['Ana', 'Pérez', 'La Esquina', 'ana@example.com', '20123456786', '190.1.2.3', 'x@y.com', '30123456']) {
    assert.ok(!todo.includes(dato), `el log incluye "${dato}"`)
  }
})

test('campo trampa completo: responde ok pero no guarda ni manda nada', async () => {
  const r = await enviar({ ...FORM_OK, sitioWeb: 'http://spam' })
  assert.equal(r.res.status, 200)
  assert.equal(r.registros.datos.size, 0)
  assert.equal(r.enviados.length, 0)
})

test('enviado demasiado rápido o sin el tiempo en página: 400', async () => {
  for (const msEnPagina of [500, undefined, '20000']) {
    const r = await enviar({ ...FORM_OK, msEnPagina })
    assert.equal(r.res.status, 400)
    assert.equal(r.registros.datos.size, 0)
  }
})

test('versión o hash distintos de los vigentes: 409', async () => {
  for (const cambio of [{ version: 'v1' }, { sha256: 'abc' }, { version: undefined }]) {
    const r = await enviar({ ...FORM_OK, ...cambio })
    assert.equal(r.res.status, 409)
    assert.equal(r.registros.datos.size, 0)
  }
})

test('cuerpo inválido, demasiado grande o sin JSON', async () => {
  assert.equal((await enviar('no es json')).res.status, 400)
  assert.equal((await enviar('[]')).res.status, 400)
  assert.equal((await enviar({ ...FORM_OK, relleno: 'x'.repeat(9000) })).res.status, 413)
  assert.equal((await enviar(FORM_OK, { headers: { 'content-type': 'text/plain' } })).res.status, 415)
})

test('si falla guardar el registro: 500 y no sale ningún mail', async () => {
  const { fetchImpl, enviados } = resendFalso()
  const req = new Request('https://x/api', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(FORM_OK) })
  const res = await procesarAceptacion({
    req,
    ip: '1.1.1.1',
    registros: { setJSON: async () => { throw new Error('caído') } },
    avisos: storeEnMemoria(),
    env: ENV_OK,
    fetchImpl,
    log: logSilencioso(),
  })
  assert.equal(res.status, 500)
  assert.equal(enviados.length, 0)
})
