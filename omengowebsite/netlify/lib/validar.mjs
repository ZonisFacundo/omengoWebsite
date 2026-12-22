// Validación y normalización de los datos del formulario de /terminos/.
// Es la única validación que cuenta: la del navegador es solo para guiar.

const LARGO_MAX = {
  nombreApellido: 120,
  local: 120,
  email: 254,
  documento: 20,
}

// Caracteres de control (saltos de línea, tabs, etc.): se sacan para que
// nada raro termine en el asunto de un mail o en el registro.
// oxlint-disable-next-line no-control-regex -- es justo lo que se busca sacar
const CONTROL = /[\u0000-\u001f\u007f]/g

function limpiarTexto(valor) {
  if (typeof valor !== 'string') return ''
  return valor.replace(CONTROL, ' ').replace(/\s+/g, ' ').trim()
}

const PREFIJOS_CUIT = new Set(['20', '23', '24', '25', '26', '27', '30', '33', '34'])

// Dígito verificador de CUIT/CUIL (módulo 11).
export function cuitEsValido(cuit) {
  if (!/^\d{11}$/.test(cuit)) return false
  if (!PREFIJOS_CUIT.has(cuit.slice(0, 2))) return false
  const pesos = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2]
  const suma = pesos.reduce((acc, peso, i) => acc + peso * Number(cuit[i]), 0)
  const resto = 11 - (suma % 11)
  const verificador = resto === 11 ? 0 : resto === 10 ? 9 : resto
  return verificador === Number(cuit[10])
}

function validarDocumento(valor) {
  const texto = limpiarTexto(valor)
  if (!texto) return { error: 'Completá tu DNI o CUIT.' }
  if (texto.length > LARGO_MAX.documento || !/^[\d.\-\s/]+$/.test(texto)) {
    return { error: 'Escribí solo los números del DNI o CUIT.' }
  }
  const numero = texto.replace(/\D/g, '')
  if (numero.length === 7 || numero.length === 8) {
    return { valor: { tipo: 'DNI', numero } }
  }
  if (numero.length === 11) {
    if (!cuitEsValido(numero)) return { error: 'El CUIT no es válido. Revisá los números.' }
    return { valor: { tipo: 'CUIT', numero } }
  }
  return { error: 'El DNI tiene 7 u 8 números y el CUIT, 11.' }
}

const EMAIL = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[a-z]{2,}$/i

/**
 * Valida el cuerpo del formulario. Devuelve { datos } si está todo bien,
 * o { errores } con un mensaje por campo.
 */
export function validarFormulario(body) {
  const errores = {}
  const datos = {}

  const nombreApellido = limpiarTexto(body.nombreApellido)
  if (!nombreApellido) errores.nombreApellido = 'Completá tu nombre y apellido.'
  else if (nombreApellido.length > LARGO_MAX.nombreApellido) errores.nombreApellido = 'Es demasiado largo.'
  else if (nombreApellido.split(' ').length < 2) errores.nombreApellido = 'Escribí nombre y apellido.'
  else datos.nombreApellido = nombreApellido

  const documento = validarDocumento(body.documento)
  if (documento.error) errores.documento = documento.error
  else datos.documento = documento.valor

  const local = limpiarTexto(body.local)
  if (!local) errores.local = 'Completá el nombre del local.'
  else if (local.length > LARGO_MAX.local) errores.local = 'Es demasiado largo.'
  else datos.local = local

  const email = limpiarTexto(body.email)
  if (!email) errores.email = 'Completá tu mail.'
  else if (email.length > LARGO_MAX.email || !EMAIL.test(email)) errores.email = 'El mail no parece válido.'
  else datos.email = email

  // Tiene que ser exactamente true: ni "on", ni "true", ni 1.
  if (body.acepto !== true) errores.acepto = 'Tenés que marcar que leíste y aceptás los términos.'

  return Object.keys(errores).length ? { errores } : { datos }
}
