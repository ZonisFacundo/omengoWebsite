// ─────────────────────────────────────────────────────────────────────────
// Términos y condiciones — VERSIÓN 2.
//
// NO MODIFICAR ESTE ARCHIVO una vez publicado. Cada aceptación guarda el
// SHA-256 de `texto`: si se cambia aunque sea una coma, los registros
// viejos dejan de coincidir con lo que hay acá. Para cualquier cambio,
// crear v3.js y apuntar VERSION_VIGENTE a 'v3' en src/terminos/index.js.
//
// Formato del texto (la página lo dibuja a partir de esto, ver
// src/components/TermsText.astro):
//   - una línea por párrafo, título o ítem de lista;
//   - una línea en blanco entre secciones;
//   - "N. Título" abre la sección N; "- " es un ítem de lista.
// ─────────────────────────────────────────────────────────────────────────

export const TERMINOS_V2 = {
  version: 'v2',
  // Fecha desde la que rige esta versión (AAAA-MM-DD).
  fecha: '2026-12-22',
  texto: `TÉRMINOS Y CONDICIONES DEL SERVICIO
Bot de WhatsApp de Omengo

Estos términos describen cómo funciona el servicio de bot de WhatsApp que Facundo ZONIS, titular de Omengo ("nosotros"), le brinda a la persona y al local indicados en el formulario de aceptación ("vos"), y qué pueden esperar ambas partes. Quien acepta declara ser el dueño del local o estar autorizado para hacerlo. Al aceptar este documento, estás de acuerdo con lo siguiente:

1. El servicio
Te damos un bot que responde consultas y gestiona pedidos por WhatsApp de forma automática, las 24 horas. Se conecta escaneando un QR, como WhatsApp Web, y no mediante la API oficial de WhatsApp.

2. Qué hacemos nosotros
- Mantenemos el bot funcionando, con nuestro mejor esfuerzo.
- Lo actualizamos según tus pedidos, dentro de lo razonable.
- Te damos soporte si algo falla, en un plazo razonable.
- No usamos los datos de tus clientes para otra cosa que no sea este servicio.

3. Qué necesitamos de vos
- Pagar en tiempo y forma.
- Darnos la información y los accesos necesarios para el servicio.
- Que el personal encargado de recibir los pedidos revise los mensajes enviados por el sistema.

4. Precio
El abono mensual y, si corresponde, el costo de instalación son los acordados entre las partes por escrito (WhatsApp o mail). El abono se paga mediante transferencia bancaria al alias facundo.zonis antes del día 5 de cada mes, y se actualizará cada cuatro meses de acuerdo al IPC publicado por el INDEC.

5. Qué no cubrimos y límite de responsabilidad
No respondemos por caídas, demoras o interrupciones de WhatsApp o de otras plataformas de terceros, por la suspensión, restricción o pérdida del número vinculado que pueda derivar de esa forma de conexión, ni por daños indirectos, lucro cesante o pérdida de chances.
En ningún caso nuestra responsabilidad por daños directos y comprobados va a superar el monto que hayas abonado por el servicio durante el mes calendario anterior al hecho que originó el reclamo.

6. Propiedad del desarrollo
El código y el desarrollo del bot nos pertenecen. Vos tenés derecho a usarlo mientras dure el servicio, pero no a revenderlo, copiarlo ni cederlo a terceros.

7. Cancelación
Cualquiera de las dos partes puede dejar de prestar o usar el servicio, avisando previamente.

8. Privacidad de los datos
Tratamos los datos de tus clientes conforme a la Ley N° 25.326 de Protección de Datos Personales, y no los usamos para otro fin que no sea brindarte este servicio.

9. Aceptación
Este documento queda aceptado cuando marcás el casillero de aceptación en nuestra web o lo confirmás por escrito (WhatsApp, mail o firma), conforme a los artículos 971 y 1106 del Código Civil y Comercial, que reconocen validez a los acuerdos celebrados por medios electrónicos.`,
}
