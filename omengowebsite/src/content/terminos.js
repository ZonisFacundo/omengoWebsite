// Contenido de la página /terminos/ que NO es el texto legal: <head>,
// resumen y textos del formulario. El texto de los términos vive en
// src/terminos/ (un archivo por versión) — no copiarlo acá.

export const terminosContent = {
  // noindex: la página es para clientes que reciben el link, no para
  // buscadores. Por eso tampoco está en sitemap.xml ni en llms.txt.
  seo: {
    path: '/terminos/',
    title: 'Términos y condiciones | Omengo',
    description: 'Términos y condiciones del servicio de bot de WhatsApp de Omengo.',
    socialDescription: 'Leé y aceptá los términos y condiciones del servicio de bot de WhatsApp de Omengo.',
    ogImage: '/og-image.png',
    noindex: true,
  },

  encabezado: {
    eyebrow: 'Bot de WhatsApp de Omengo',
    titulo: 'Aceptación de términos y condiciones',
    bajada: 'Completá tus datos y aceptá los términos y condiciones del servicio.',
  },

  // Va arriba de los términos, dentro de la ventana que se abre desde el
  // casillero. Cada ítem termina con un link al punto que resume.
  resumen: {
    titulo: 'Resumen',
    items: [
      {
        texto: 'El precio es el que acordamos por escrito, y el abono mensual se actualiza cada cuatro meses por IPC',
        punto: 4,
      },
      {
        texto: 'El bot se conecta escaneando un QR, como WhatsApp Web, y no por la API oficial',
        punto: 1,
      },
      {
        texto: 'Hay un límite de responsabilidad, que incluye la suspensión del número',
        punto: 5,
      },
    ],
  },

  // El casillero dice "Leí y acepto los términos y condiciones"; la
  // segunda parte es el link que abre los términos.
  formulario: {
    titulo: 'Formulario de aceptación',
    casilleroAntes: 'Leí y acepto los',
    casilleroLink: 'términos y condiciones',
    boton: 'Aceptar',
  },

  ventana: {
    cerrar: 'Cerrar',
  },
}
