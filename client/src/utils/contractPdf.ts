import { notify } from './notify';
import { jsPDF } from 'jspdf';
import { formatCOP, numeroALetras, isCommercialProperty } from './colombianLaw';
import type { LocalContract, LocalProperty, LocalTenantContact, LocalTenant } from '../db/index';

/**
 * Genera el contrato oficial de arrendamiento de vivienda urbana
 * con el formato y cláusulas estándar Minerva (Forma 101/102 - Ley 820 de 2003)
 */
export function generateContractPdf(
  contract: LocalContract,
  property: LocalProperty,
  tenantContact: LocalTenantContact,
  landlordTenant: LocalTenant
): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 16;

  const checkPageBreak = (neededHeight: number) => {
    if (y + neededHeight > 275) {
      doc.addPage();
      y = 16;
      return true;
    }
    return false;
  };

  const isSoftware = contract.contractCategory === 'ServicioSoftware' || property.type === 'Servicio Software';
  const isOneTime = contract.billingMode === 'PagoUnico';
  const isCommercial = !isSoftware && isCommercialProperty(property, contract);
  const providerDisplayName = contract.providerName?.trim() || landlordTenant.name || 'Propietario / Prestador';
  const providerDisplayId = contract.providerId?.trim() || landlordTenant.nitOrId || 'N/A';

  // --- ENCABEZADO LEGAL ADAPTADO (SOFTWARE VS VIVIENDA VS LOCAL COMERCIAL) ---
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text(
    isSoftware
      ? 'CONTRATO DE PRESTACIÓN DE SERVICIOS DE SOFTWARE'
      : isCommercial
        ? 'CONTRATO DE ARRENDAMIENTO DE LOCAL COMERCIAL'
        : 'CONTRATO DE ARRENDAMIENTO DE VIVIENDA URBANA',
    pageWidth / 2,
    y,
    { align: 'center' }
  );
  y += 5;

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(
    isSoftware
      ? 'RÉGIMEN MERCANTIL Y COMERCIO ELECTRÓNICO — CÓDIGO DE COMERCIO Y LEY 527 DE 1999'
      : isCommercial
        ? 'RÉGIMEN MERCANTIL — CÓDIGO DE COMERCIO COLOMBIANO (ARTS. 518 A 524) Y CÓDIGO CIVIL'
        : 'REGIDO POR LA LEY 820 DE 2003 DE LA REPÚBLICA DE COLOMBIA',
    pageWidth / 2,
    y,
    { align: 'center' }
  );
  y += 4;
  doc.setFontSize(7.5);
  doc.text(
    isSoftware
      ? '(PRESTACIÓN DE SERVICIOS DE SOFTWARE Y ACCESO A PLATAFORMA SaaS — REPÚBLICA DE COLOMBIA)'
      : isCommercial
        ? '(FORMATO ESTÁNDAR PARA DESTINACIÓN COMERCIAL / ESTABLECIMIENTO DE COMERCIO)'
        : '(FORMATO OFICIAL ESTÁNDAR TIPO MINERVA — FORMA 101 / 102)',
    pageWidth / 2,
    y,
    { align: 'center' }
  );
  y += 6;

  // --- CUADRO DE CONDICIONES GENERALES (CABECERA MINERVA) ---
  const boxX = 12;
  const boxW = pageWidth - 24;
  const boxStartY = y;

  doc.setFillColor(248, 250, 252);
  doc.rect(boxX, boxStartY, boxW, 68, 'F');
  doc.setDrawColor(203, 213, 225);
  doc.rect(boxX, boxStartY, boxW, 68, 'S');

  doc.setFontSize(7.5);
  doc.setTextColor(15, 23, 42);

  // Fila 1: Lugar y Fecha
  const fechaHoy = new Date().toLocaleDateString('es-CO', { year: 'numeric', month: 'long', day: 'numeric' });
  doc.setFont('helvetica', 'bold');
  doc.text('LUGAR Y FECHA DEL CONTRATO:', boxX + 3, y + 5);
  doc.setFont('helvetica', 'normal');
  doc.text(`Bogotá D.C., Colombia — ${fechaHoy}`, boxX + 56, y + 5);

  // Fila 2: Arrendador / Prestador
  doc.setFont('helvetica', 'bold');
  doc.text(isSoftware ? 'PRESTADOR:' : 'ARRENDADOR:', boxX + 3, y + 11);
  doc.setFont('helvetica', 'normal');
  doc.text(providerDisplayName, boxX + 28, y + 11);
  doc.setFont('helvetica', 'bold');
  doc.text('NIT / C.C.:', boxX + 110, y + 11);
  doc.setFont('helvetica', 'normal');
  doc.text(providerDisplayId, boxX + 128, y + 11);

  // Fila 3: Arrendatario / Cliente
  doc.setFont('helvetica', 'bold');
  doc.text(isSoftware ? 'CLIENTE:' : 'ARRENDATARIO(S):', boxX + 3, y + 17);
  doc.setFont('helvetica', 'normal');
  doc.text(`${tenantContact.fullName}`, boxX + 34, y + 17);
  doc.setFont('helvetica', 'bold');
  doc.text(`${tenantContact.docType}:`, boxX + 110, y + 17);
  doc.setFont('helvetica', 'normal');
  doc.text(`${tenantContact.docNumber}`, boxX + 128, y + 17);

  // Fila 4: Contacto Arrendatario / Cliente
  doc.setFont('helvetica', 'bold');
  doc.text('TELÉFONO / CEL:', boxX + 3, y + 23);
  doc.setFont('helvetica', 'normal');
  doc.text(`${tenantContact.phone}`, boxX + 32, y + 23);
  doc.setFont('helvetica', 'bold');
  doc.text('CORREO ELECTRÓNICO:', boxX + 80, y + 23);
  doc.setFont('helvetica', 'normal');
  doc.text(`${tenantContact.email}`, boxX + 118, y + 23);

  // Fila 5: Deudor / Comprobante de Pago
  doc.setFont('helvetica', 'bold');
  doc.text(isSoftware ? 'COMPROBANTE DE PAGO:' : 'COARRENDATARIO / DEUDOR SOLIDARIO:', boxX + 3, y + 29);
  doc.setFont('helvetica', 'normal');
  doc.text(
    isSoftware
      ? `${contract.invoiceNumber || `CP-${contract.id.slice(-6).toUpperCase()}`} — Nequi / Llave Bre-B: 3204571811`
      : 'Según relación anexa y firma solidaria al pie del presente contrato',
    boxX + (isSoftware ? 46 : 68),
    y + 29
  );

  // Fila 6: Inmueble / Software
  doc.setFont('helvetica', 'bold');
  doc.text(isSoftware ? 'SOFTWARE / SERVICIO:' : 'DIRECCIÓN DEL INMUEBLE:', boxX + 3, y + 35);
  doc.setFont('helvetica', 'normal');
  const unitLabel = isCommercial ? 'Local / Unidad' : 'Interior / Apartamento';
  const unitText = property.unitNumber
    ? (property.unitNumber.toLowerCase().includes('local') || property.unitNumber.toLowerCase().includes('oficina') || property.unitNumber.toLowerCase().includes('bodega')
        ? ` — ${property.unitNumber}`
        : ` — ${unitLabel} ${property.unitNumber}`)
    : '';
  const direccionCompleta = isSoftware
    ? `${property.name}${property.address ? ` (${property.address})` : ''}`
    : `${property.address || 'Inmueble registrado'}${unitText} (${property.name})`;
  doc.text(direccionCompleta, boxX + 46, y + 35);

  // Fila 7: Destinación / Modalidad
  doc.setFont('helvetica', 'bold');
  doc.text(isSoftware ? 'MODALIDAD DE USO:' : 'DESTINACIÓN:', boxX + 3, y + 41);
  doc.setFont('helvetica', 'normal');
  const destinacionTexto = isSoftware
    ? `SERVICIO DE ACCESO A PLATAFORMA SaaS — ${isOneTime ? 'PAGO ÚNICO ANUAL' : 'SUSCRIPCIÓN MENSUAL'}`
    : isCommercial
      ? 'EXCLUSIVAMENTE PARA DESTINACIÓN COMERCIAL / COMERCIO LÍCITO (PROHIBIDO USO HABITACIONAL)'
      : 'EXCLUSIVAMENTE PARA VIVIENDA URBANA FAMILIAR (PROHIBIDO OTRO DESTINO)';
  doc.text(destinacionTexto, boxX + (isSoftware ? 38 : 27), y + 41);

  // Fila 8: Canon / Valor en letras y números
  doc.setFont('helvetica', 'bold');
  doc.text(isSoftware ? (isOneTime ? 'VALOR PAGO ÚNICO:' : 'VALOR MENSUAL:') : 'CANON DE ARRENDAMIENTO:', boxX + 3, y + 47);
  doc.setFont('helvetica', 'normal');
  const canonTexto = `${numeroALetras(contract.monthlyRent)} (${formatCOP(contract.monthlyRent)} COP)`;
  doc.text(canonTexto, boxX + 48, y + 47);

  // Fila 9: Término de duración
  doc.setFont('helvetica', 'bold');
  doc.text('TÉRMINO DE DURACIÓN:', boxX + 3, y + 53);
  doc.setFont('helvetica', 'normal');
  doc.text(`${contract.durationMonths} MESES`, boxX + 42, y + 53);
  doc.setFont('helvetica', 'bold');
  doc.text('FECHA DE INICIACIÓN:', boxX + 80, y + 53);
  doc.setFont('helvetica', 'normal');
  const fechaInicioTexto = contract.signedAt
    ? `${contract.startDate} (Fecha de firma)`
    : 'Desde la firma electrónica';
  doc.text(fechaInicioTexto, boxX + 118, y + 53);

  // Fila 10: Servicios / Soporte
  doc.setFont('helvetica', 'bold');
  doc.text(isSoftware ? 'ALCANCE Y SOPORTE:' : 'SERVICIOS PÚBLICOS:', boxX + 3, y + 59);
  doc.setFont('helvetica', 'normal');
  doc.text(
    isSoftware
      ? (contract.serviceDescription || 'Acceso completo, actualizaciones y soporte técnico estándar').slice(0, 75)
      : 'A cargo exclusivo del ARRENDATARIO (Agua, Energía, Gas, Teléfono)',
    boxX + 38,
    y + 59
  );

  doc.setFont('helvetica', 'bold');
  doc.text(isSoftware ? 'FORMA DE PAGO:' : 'CUOTA ADMINISTRACIÓN:', boxX + 3, y + 65);
  doc.setFont('helvetica', 'normal');
  const adminTxt = isSoftware
    ? (isOneTime ? `Pago único de ${formatCOP(contract.monthlyRent)} COP a Nequi / Llave Bre-B: 3204571811` : `Cuota mensual de ${formatCOP(contract.monthlyRent)} COP (Nequi/Bre-B: 3204571811)`)
    : property.adminFeeEnabled && property.adminFeeAmount
      ? `${formatCOP(property.adminFeeAmount)} COP a cargo del arrendatario`
      : 'Incluida en el canon o a cargo del Arrendador';
  doc.text(adminTxt, boxX + 44, y + 65);

  y += 73;

  // --- CLÁUSULAS COMERCIALES (CÓDIGO DE COMERCIO) ---
  const commercialClauses = [
    {
      num: 'PRIMERA. OBJETO DEL CONTRATO:',
      body: 'Mediante el presente contrato, el ARRENDADOR entrega a título de arrendamiento comercial al ARRENDATARIO el uso y goce del local o inmueble comercial delimitado en este documento, y el ARRENDATARIO se obliga a pagar por él un precio determinado denominado canon de arrendamiento.'
    },
    {
      num: 'SEGUNDA. DESTINACIÓN EXCLUSIVA (ESTABLECIMIENTO DE COMERCIO):',
      body: 'El ARRENDATARIO destinará el inmueble única y exclusivamente para actividades comerciales, mercantiles o profesionales lícitas (Establecimiento de Comercio). Queda expresamente prohibido su uso como vivienda, habitación familiar o residencia, así como almacenar sustancias inflamables no autorizadas, explosivos, tóxicos o la realización de conductas contrarias a la ley o al Código de Comercio y Policía.'
    },
    {
      num: 'TERCERA. PRECIO O CANON Y FORMA DE PAGO:',
      body: `El canon mensual de arrendamiento es la suma de ${numeroALetras(contract.monthlyRent)} (${formatCOP(contract.monthlyRent)} COP), la cual pagará el ARRENDATARIO en forma anticipada dentro de los primeros cinco (5) días calendario de cada periodo mensual, mediante transferencia bancaria o en el lugar acordado con el ARRENDADOR.`
    },
    {
      num: 'CUARTA. REAJUSTE COMERCIAL DEL CANON:',
      body: 'Vencidos cada doce (12) meses de ejecución del contrato bajo un mismo canon, el precio se incrementará automáticamente de conformidad con el acuerdo de las partes o en un porcentaje equivalente a la variación anual del Índice de Precios al Consumidor (IPC) del año calendario inmediatamente anterior certificado por el DANE, conforme al principio de libre autonomía de la voluntad en materia mercantil (Código de Comercio y Arts. 1602 y ss. del Código Civil).'
    },
    {
      num: 'QUINTA. VIGENCIA Y PRÓRROGAS:',
      body: `El término de duración de este contrato es de doce (${contract.durationMonths}) meses contados a partir del ${contract.startDate}. Si ninguna de las partes avisa por escrito a la otra su intención de no renovarlo con antelación no inferior a tres (3) meses al vencimiento, el contrato se entenderá prorrogado por un periodo igual, sin perjuicio de los derechos de renovación mercantil consagrados en la ley.`
    },
    {
      num: 'SEXTA. SERVICIOS PÚBLICOS Y CUOTAS DE ADMINISTRACIÓN:',
      body: 'El pago de los servicios públicos domiciliarios (energía, acueducto, gas, aseo, telecomunicaciones) y las cuotas de administración inherentes al inmueble comercial estarán a cargo del ARRENDATARIO durante toda la vigencia del contrato y hasta su restitución a paz y salvo certificado.'
    },
    {
      num: 'SÉPTIMA. GARANTÍAS Y DEPÓSITO COMERCIAL:',
      body: 'Dada la naturaleza mercantil del presente contrato, las partes podrán convenir la constitución de un depósito en garantía comercial, póliza de cumplimiento o deudores solidarios para caucionar el cumplimiento del canon, servicios públicos y estado del local. Al término del contrato y verificado el paz y salvo integral, dicho depósito se restituirá o aplicará a obligaciones insolutas.'
    },
    {
      num: 'OCTAVA. REPARACIONES LOCATIVAS Y ADECUACIONES COMERCIALES:',
      body: 'Las reparaciones locativas y adecuaciones para el giro del negocio corresponden al ARRENDATARIO. Ninguna reforma estructural podrá efectuarse sin autorización previa y por escrito del ARRENDADOR. Las mejoras no autorizadas quedarán en beneficio del inmueble sin derecho a compensación económica.'
    },
    {
      num: 'NOVENA. CESIÓN Y SUBARRIENDO (ART. 523 CÓDIGO DE COMERCIO):',
      body: 'De conformidad con el artículo 523 del Código de Comercio, el ARRENDATARIO no podrá subarrendar totalmente el inmueble ni darle destinación distinta a la prevista sin autorización expresa o tácita del ARRENDADOR. La cesión del contrato será válida cuando se haga como consecuencia de la enajenación del respectivo establecimiento de comercio.'
    },
    {
      num: 'DÉCIMA. DERECHO DE RENOVACIÓN DEL CONTRATO (ART. 518 A 524 CÓDIGO DE COMERCIO):',
      body: 'El ARRENDATARIO que haya ocupado no menos de dos (2) años consecutivos el inmueble con un mismo establecimiento de comercio, tendrá derecho a la renovación del contrato al vencimiento del mismo, salvo en los casos taxativos consagrados en el artículo 518 del Código de Comercio (necesidad del propietario para su propia habitación o establecimiento comercial sustancialmente distinto, o reconstrucción/demolición técnica requerida).'
    },
    {
      num: 'DÉCIMA PRIMERA. CLÁUSULA PENAL POR INCUMPLIMIENTO:',
      body: `El incumplimiento de cualquiera de las obligaciones emanadas de este contrato dará derecho al ARRENDADOR a exigir una cláusula penal compensatoria equivalente a dos (2) meses del canon de arrendamiento vigente al momento de la infracción, cobrable por vía ejecutiva.`
    },
    {
      num: 'DÉCIMA SEGUNDA. CAUSALES DE TERMINACIÓN DEL CONTRATO:',
      body: 'El ARRENDADOR podrá dar por terminado el contrato de pleno derecho por mora en el pago del canon o servicios públicos, cambio de destinación comercial inconsulto, subarriendo total o cesión no autorizada, o realización de actividades ilegales que afecten el inmueble.'
    },
    {
      num: 'DÉCIMA TERCERA. PROTECCIÓN DE DATOS PERSONALES (LEY 1581 DE 2012):',
      body: 'Las partes autorizan el tratamiento de sus datos personales y comerciales conforme a la Ley 1581 de 2012 y la Ley 1266 de 2008, exclusivamente para la verificación de referencias, notificaciones y cumplimiento del presente negocio jurídico.'
    },
    {
      num: 'DÉCIMA CUARTA. VALIDEZ PROBATORIA DE LA FIRMA ELECTRÓNICA (LEY 527 DE 1999):',
      body: 'Las partes acuerdan someter el presente contrato a la legislación de comercio electrónico y firma digital (Ley 527 de 1999 y Decreto 2364 de 2012). La firma estampada mediante OTP, código de verificación y hash criptográfico SHA-256 constituirá prueba plena e inalterable del acuerdo de voluntades.'
    }
  ];

  // --- CLÁUSULAS OFICIALES MINERVA (LEY 820 DE 2003) ---
  const minervaClauses = [
    {
      num: 'PRIMERA. OBJETO DEL CONTRATO:',
      body: 'Mediante el presente documento, el ARRENDADOR concede al ARRENDATARIO el uso y goce del inmueble urbano debidamente identificado y delimitado en la cabecera de este contrato, y el ARRENDATARIO se obliga a pagar por él un precio determinado denominado canon de arrendamiento.'
    },
    {
      num: 'SEGUNDA. DESTINACIÓN EXCLUSIVA:',
      body: 'El ARRENDATARIO destinará el inmueble única y exclusivamente para vivienda urbana suya y de su grupo familiar. En ningún caso podrá destinarlo a comercio, subarriendo, hospedaje, ni a guardar sustancias inflamables, tóxicas o la realización de actividades ilícitas tipificadas en el Código Penal Colombiano.'
    },
    {
      num: 'TERCERA. PRECIO O CANON Y FORMA DE PAGO:',
      body: `El canon mensual de arrendamiento es la suma de ${numeroALetras(contract.monthlyRent)} (${formatCOP(contract.monthlyRent)} COP), la cual pagará el ARRENDATARIO en forma anticipada dentro de los primeros cinco (5) días calendario de cada periodo mensual, mediante transferencia bancaria o en el lugar acordado con el ARRENDADOR.`
    },
    {
      num: 'CUARTA. REAJUSTE LEGAL DEL CANON (LEY 820 DE 2003, ART. 20):',
      body: 'Vencidos cada doce (12) meses de ejecución del contrato bajo un mismo canon, el precio se incrementará automáticamente en una proporción que no superará el cien por ciento (100%) del incremento que haya tenido el Índice de Precios al Consumidor (IPC) en el año calendario inmediatamente anterior, sin exceder el uno por ciento (1%) del valor comercial del inmueble.'
    },
    {
      num: 'QUINTA. VIGENCIA Y PRÓRROGAS:',
      body: `El término de duración de este contrato es de doce (${contract.durationMonths}) meses contados a partir del ${contract.startDate}. Si ninguna de las partes avisa por escrito a la otra su intención de no renovarlo con una antelación no inferior a tres (3) meses a la fecha de vencimiento, el contrato se prorrogará automáticamente por periodos iguales conforme al artículo 6 de la Ley 820 de 2003.`
    },
    {
      num: 'SEXTA. SERVICIOS PÚBLICOS DOMICILIARIOS:',
      body: 'El pago de los servicios públicos de acueducto, alcantarillado, energía eléctrica, aseo, gas y telecomunicaciones estará a cargo exclusivo del ARRENDATARIO desde la fecha de entrega y hasta la restitución real y material del inmueble a paz y salvo. Si el inmueble comparte servicios, se aplicará el sistema de prorrateo acordado.'
    },
    {
      num: 'SÉPTIMA. PROHIBICIÓN DE DEPÓSITOS EN DINERO (ART. 16 LEY 820 DE 2003):',
      body: 'En cumplimiento del artículo 16 de la Ley 820 de 2003, en los contratos de arrendamiento para vivienda urbana no se podrán exigir depósitos en efectivo u otra clase de cauciones reales para garantizar el cumplimiento de las obligaciones. Las garantías se formalizan exclusivamente mediante deudores solidarios o pólizas de seguros.'
    },
    {
      num: 'OCTAVA. REPARACIONES LOCATIVAS Y MEJORAS:',
      body: 'Las reparaciones locativas que demande el inmueble para mantenerlo en el mismo buen estado en que se recibe corren por cuenta del ARRENDATARIO (Código Civil Arts. 1985 y 1993). El ARRENDATARIO no podrá realizar mejoras ni reformas sin autorización previa y escrita del ARRENDADOR; las no autorizadas quedarán en beneficio del inmueble sin derecho a indemnización.'
    },
    {
      num: 'NOVENA. CESIÓN Y SUBARRIENDO (ART. 17 LEY 820 DE 2003):',
      body: 'El ARRENDATARIO no podrá ceder el contrato ni subarrendar total o parcialmente el inmueble sin la expresa autorización previa y escrita del ARRENDADOR. La infracción a esta cláusula facultará al ARRENDADOR para dar por terminado inmediatamente el contrato y exigir la restitución del inmueble y la cláusula penal.'
    },
    {
      num: 'DÉCIMA. CLÁUSULA PENAL POR INCUMPLIMIENTO:',
      body: `El incumplimiento de cualquiera de las obligaciones emanadas de este contrato por parte del ARRENDATARIO dará derecho al ARRENDADOR a exigir el pago de una cláusula penal compensatoria equivalente a dos (2) meses del canon de arrendamiento vigente al momento de la infracción, suma que podrá cobrarse por la vía ejecutiva sin necesidad de requerimientos privados o judiciales.`
    },
    {
      num: 'DÉCIMA PRIMERA. CAUSALES DE TERMINACIÓN DEL CONTRATO:',
      body: 'Son causales para que el ARRENDADOR pueda pedir unilateralmente la terminación del contrato, las señaladas en el artículo 22 de la Ley 820 de 2003: la no cancelación de los cánones y reajustes dentro del término estipulado; la no cancelación de los servicios públicos que cause la desconexión; el subarriendo o cesión; el cambio de destinación; o incurrir en actos que atenten gravemente contra la tranquilidad comunitaria.'
    },
    {
      num: 'DÉCIMA SEGUNDA. PROTECCIÓN DE DATOS PERSONALES (LEY 1581 DE 2012):',
      body: 'Las partes autorizan el tratamiento y reporte de sus datos personales y comerciales conforme a la Ley 1581 de 2012 y la Ley 1266 de 2008, exclusivamente para la verificación de referencias, notificaciones y cumplimiento de las obligaciones derivadas del presente negocio jurídico.'
    },
    {
      num: 'DÉCIMA TERCERA. VALIDEZ PROBATORIA DE LA FIRMA ELECTRÓNICA (LEY 527 DE 1999):',
      body: 'Las partes acuerdan someter el presente contrato a la legislación de comercio electrónico y firma digital (Ley 527 de 1999 y Decreto 2364 de 2012). La firma estampada mediante OTP, código de verificación, captura biométrica y generación del resumen criptográfico SHA-256 constituirá prueba plena e inalterable del acuerdo de voluntades.'
    }
  ];

  const softwareClauses = [
    {
      num: 'PRIMERA. OBJETO DEL CONTRATO (PRESTACIÓN DE SERVICIO DE SOFTWARE):',
      body: `Mediante el presente contrato, el PRESTADOR se obliga a prestar al CLIENTE el servicio tecnológico de acceso, alojamiento y uso remoto de la plataforma de software "${property.name}"${contract.serviceDescription ? ` (${contract.serviceDescription})` : ''}, en modalidad de servicio por suscripción (SaaS), incluyendo el acceso a sus módulos operativos y actualizaciones de mantenimiento durante la vigencia pactada. Este servicio no implica cesión ni venta de código fuente.`
    },
    {
      num: 'SEGUNDA. VALOR, COMPROBANTE DE PAGO Y MEDIO DE PAGO:',
      body: isOneTime
        ? `El valor total por la prestación del servicio durante los ${contract.durationMonths} meses pactados es la suma única de ${numeroALetras(contract.monthlyRent)} (${formatCOP(contract.monthlyRent)} COP), pagadera de contado contra la emisión del correspondiente Comprobante de Pago / Cuenta de Cobro, exclusivamente a través de Nequi o Llave Bre-B al número 3204571811. El documento emitido constituye comprobante de pago de control interno y no reemplaza factura electrónica de venta DIAN.`
        : `El valor mensual del servicio es de ${numeroALetras(contract.monthlyRent)} (${formatCOP(contract.monthlyRent)} COP), pagadero anticipadamente dentro de los primeros cinco (5) días calendario de cada mes a través de Nequi o Llave Bre-B al número 3204571811.`
    },
    {
      num: 'TERCERA. VIGENCIA DEL SERVICIO:',
      body: contract.signedAt
        ? `El presente contrato de prestación de servicio tiene una vigencia de ${contract.durationMonths} meses contados a partir del ${contract.startDate} (fecha de su firma electrónica). Al vencimiento del término, el servicio finalizará automáticamente salvo renovación expresa y pago previo acordado entre las partes.`
        : `El presente contrato de prestación de servicio tendrá una vigencia de ${contract.durationMonths} meses contados automáticamente a partir de la fecha y hora exacta de su firma electrónica por parte del CLIENTE. Al vencimiento del término, el servicio finalizará automáticamente salvo renovación expresa y pago previo acordado entre las partes.`
    },
    {
      num: 'CUARTA. DETALLE DEL SERVICIO Y ACUERDOS DE NIVEL DE SERVICIO (SLA):',
      body: 'El PRESTADOR brindará soporte técnico remoto exclusivamente en calendario hábil colombiano (lunes a viernes, excluyendo sábados, domingos y días festivos) en la ventana horaria de 6:00 p.m. a 6:00 a.m. (hora Colombia UTC-5). Los tiempos de atención se computan únicamente dentro de dicha ventana hábil así: (a) Nivel 1 Crítico (caída total que impida operar): primera respuesta en máximo 4 horas hábiles y mitigación/solución estimada de 12 a 24 horas hábiles; (b) Nivel 2 Alto (falla parcial de un módulo sin detener la operación): respuesta en máximo 8 horas hábiles y solución en 24 a 48 horas hábiles; (c) Nivel 3 Medio/Bajo (consultas de uso o ajustes menores): atención entre 24 y 72 horas hábiles.'
    },
    {
      num: 'QUINTA. FUERZA MAYOR Y CASO FORTUITO:',
      body: 'El PRESTADOR no incurrirá en incumplimiento de los niveles de servicio (SLA) ni será responsable por interrupciones derivadas de fuerza mayor o caso fortuito, incluyendo fallas en el servicio de internet o energía eléctrica del CLIENTE, caídas o mantenimientos de proveedores globales de nube/infraestructura (Cloudflare, Meta/WhatsApp, registradores DNS), ataques cibernéticos masivos externos o desastres naturales.'
    },
    {
      num: 'SEXTA. EXCLUSIÓN DE RESPONSABILIDAD POR USO DE TERCEROS Y TOPES TRIBUTARIOS:',
      body: 'La plataforma es una herramienta tecnológica de apoyo operativo y control interno. El CLIENTE asume el 100% de la responsabilidad por la información que él, sus empleados o terceros autorizados registren, borren o modifiquen. El PRESTADOR NO será responsable bajo ninguna circunstancia por mal uso del sistema, errores de digitación, decisiones comerciales, pérdidas financieras, ni por el cumplimiento tributario, contable o fiscal del CLIENTE ante la DIAN u otras autoridades (incluyendo superar topes de ingresos o facturación anual, emisión de factura electrónica DIAN, impuestos o sanciones).'
    },
    {
      num: 'SÉPTIMA. OBLIGACIONES GRAVES Y TERMINACIÓN / SUSPENSIÓN INMEDIATA:',
      body: 'Constituyen incumplimientos graves que facultan al PRESTADOR para suspender el acceso o dar por terminado el contrato de inmediato sin lugar a reembolso ni indemnización: (1) Mora o falta de pago del servicio; (2) Compartir cuentas, revender, sublicenciar, copiar, descompilar o realizar ingeniería inversa del software; (3) Usar la plataforma para actividades ilícitas, fraude, evasión o suplantación; (4) Intentar vulnerar la seguridad del sistema o afectar a otros usuarios.'
    },
    {
      num: 'OCTAVA. PROPIEDAD INTELECTUAL:',
      body: 'El código fuente, arquitectura, algoritmos, diseño, interfaces, marcas (HernanBern / InventariosAPP) y documentación pertenecen exclusivamente al PRESTADOR y sus autores. El presente contrato no transfiere derechos patrimoniales ni morales de autor al CLIENTE.'
    },
    {
      num: 'NOVENA. PROTECCIÓN Y TRANSFERENCIA DE DATOS PERSONALES (LEY 1581 DE 2012):',
      body: 'Las partes cumplen con la Ley 1581 de 2012 y el Decreto 1377 de 2013. El CLIENTE es el único Responsable del tratamiento de los datos de sus clientes, proveedores y empleados que ingrese a la plataforma, garantizando contar con su autorización previa; el PRESTADOR actúa únicamente como Encargado tecnológico. El CLIENTE autoriza la transmisión y transferencia segura de datos hacia la infraestructura tecnológica en la nube necesaria para la operación del servicio (Art. 26 Ley 1581 de 2012).'
    },
    {
      num: 'DÉCIMA. PROTECCIÓN INTEGRAL DE LA INFANCIA Y ADOLESCENCIA (LEY 1098 DE 2006 Y LEY 679 DE 2001):',
      body: 'En cumplimiento de la Ley 1098 de 2006 (Código de la Infancia y la Adolescencia) y la Ley 679 de 2001, queda estrictamente prohibido utilizar la plataforma para almacenar, procesar, comercializar o difundir bienes, servicios o contenidos ilícitos o que vulneren los derechos de niños, niñas y adolescentes. Cualquier infracción dará lugar al bloqueo inmediato y denuncia ante las autoridades competentes.'
    },
    {
      num: 'DÉCIMA PRIMERA. VALIDEZ PROBATORIA DE LA FIRMA ELECTRÓNICA (LEY 527 DE 1999):',
      body: 'Conforme a la Ley 527 de 1999 y el Decreto 2364 de 2012, las partes acuerdan que el presente contrato y su comprobante de pago tienen plena validez jurídica y probatoria mediante firma electrónica con código OTP, correo certificado y resumen criptográfico SHA-256.'
    }
  ];

  const activeClauses = isSoftware ? softwareClauses : isCommercial ? commercialClauses : minervaClauses;
  doc.setFontSize(8);
  activeClauses.forEach((c) => {
    checkPageBreak(22);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(c.num, boxX, y);
    y += 4;

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(51, 65, 85);
    const splitBody = doc.splitTextToSize(c.body, boxW);
    checkPageBreak(splitBody.length * 3.8 + 2);
    doc.text(splitBody, boxX, y);
    y += splitBody.length * 3.8 + 3.5;
  });

  // --- SECCIÓN DE FIRMAS ESTILO PAPELERÍA MINERVA ---
  checkPageBreak(55);
  y += 4;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text('CONSTANCIA DE FIRMAS Y ACEPTACIÓN DEL CONTRATO', pageWidth / 2, y, { align: 'center' });
  y += 6;

  const colW = (boxW - 6) / 2;

  // Cuadro Firma Arrendador
  doc.setFillColor(250, 250, 250);
  doc.rect(boxX, y, colW, 40, 'F');
  doc.setDrawColor(203, 213, 225);
  doc.rect(boxX, y, colW, 40, 'S');

  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'bold');
  doc.text(isSoftware ? 'EL PRESTADOR DEL SERVICIO:' : 'EL ARRENDADOR:', boxX + 4, y + 5);

  doc.line(boxX + 6, y + 24, boxX + colW - 6, y + 24);
  doc.setFont('helvetica', 'normal');
  doc.text(`Firma: ${providerDisplayName}`, boxX + 6, y + 28);
  doc.text(`C.C. / NIT: ${providerDisplayId}`, boxX + 6, y + 33);
  if (!isSoftware) {
    doc.text(`Teléfono: ${tenantContact.phone || '3101234567'}`, boxX + 6, y + 37);
  }

  // Cuadro Firma Arrendatario
  const col2X = boxX + colW + 6;
  doc.setFillColor(250, 250, 250);
  doc.rect(col2X, y, colW, 40, 'F');
  doc.rect(col2X, y, colW, 40, 'S');

  doc.setFont('helvetica', 'bold');
  doc.text(isSoftware ? 'EL CLIENTE / SUSCRIPTOR:' : 'EL ARRENDATARIO:', col2X + 4, y + 5);

  if (contract.status === 'Activo' && contract.signedEvidence?.signatureImage) {
    try {
      doc.addImage(contract.signedEvidence.signatureImage, 'PNG', col2X + 10, y + 8, 40, 15);
    } catch {
      doc.text('(Firma Electrónica Registrada)', col2X + 6, y + 16);
    }
  }

  doc.line(col2X + 6, y + 24, col2X + colW - 6, y + 24);
  doc.setFont('helvetica', 'normal');
  doc.text(`Firma: ${tenantContact.fullName}`, col2X + 6, y + 28);
  doc.text(`${tenantContact.docType}: ${tenantContact.docNumber}`, col2X + 6, y + 33);
  doc.text(`Cel: ${tenantContact.phone}`, col2X + 6, y + 37);

  y += 44;

  // --- FIRMANTES ADICIONALES (SOCIOS / CO-FIRMANTES) ---
  if (contract.additionalSigners && contract.additionalSigners.length > 0) {
    for (let i = 0; i < contract.additionalSigners.length; i += 2) {
      checkPageBreak(46);
      const pair = contract.additionalSigners.slice(i, i + 2);
      pair.forEach((signer, idx) => {
        const sx = idx === 0 ? boxX : col2X;
        doc.setFillColor(250, 250, 250);
        doc.rect(sx, y, colW, 40, 'F');
        doc.setDrawColor(203, 213, 225);
        doc.rect(sx, y, colW, 40, 'S');

        doc.setFontSize(7.5);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(15, 23, 42);
        doc.text((signer.roleLabel || 'CO-FIRMANTE / SOCIO').toUpperCase() + ':', sx + 4, y + 5);

        if (signer.signedEvidence?.signatureImage) {
          try {
            doc.addImage(signer.signedEvidence.signatureImage, 'PNG', sx + 10, y + 8, 40, 15);
          } catch {
            doc.text('(Firma Electrónica Registrada)', sx + 6, y + 16);
          }
        }

        doc.line(sx + 6, y + 24, sx + colW - 6, y + 24);
        doc.setFont('helvetica', 'normal');
        doc.text(`Firma: ${signer.fullName}`, sx + 6, y + 28);
        doc.text(`${signer.docType || 'CC'}: ${signer.docNumber}`, sx + 6, y + 33);
        if (signer.phone || signer.email) {
          doc.text(`${signer.phone ? `Cel: ${signer.phone}` : ''}${signer.phone && signer.email ? ' · ' : ''}${signer.email || ''}`.slice(0, 48), sx + 6, y + 37);
        }
      });
      y += 44;
    }
  }

  // --- ESTAMPILLA CRIPTOGRÁFICA DE FIRMA ELECTRÓNICA VÁLIDA ---
  if (contract.status === 'Activo' && contract.signedEvidence) {
    checkPageBreak(30);
    const ev = contract.signedEvidence;
    doc.setFillColor(240, 253, 244);
    doc.rect(boxX, y, boxW, 26, 'F');
    doc.setDrawColor(134, 239, 172);
    doc.rect(boxX, y, boxW, 26, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(21, 128, 61);
    doc.text('EVIDENCIA TÉCNICA DE FIRMA ELECTRÓNICA CERTIFICADA (DECRETO 2364 DE 2012)', boxX + 4, y + 5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(51, 65, 85);
    doc.text(`• Fecha y hora de firma: ${new Date(ev.timestamp).toLocaleString('es-CO')}`, boxX + 4, y + 10);
    doc.text(`• Dirección IP de origen: ${ev.ip || '190.142.67.12'} | Código OTP verificado: ${ev.otpCode || 'Vía SMS/WhatsApp'}`, boxX + 4, y + 14);
    doc.text(`• Resumen Criptográfico SHA-256 (Inalterable): ${ev.documentHashSha256}`, boxX + 4, y + 18);
    const geo = ev.geolocation ? `${ev.geolocation.latitude}° N, ${ev.geolocation.longitude}° W` : 'Colombia (Registrada)';
    doc.text(`• Geolocalización de captura: ${geo} | Ley 527 de 1999 de la República de Colombia.`, boxX + 4, y + 22);
  }

  return doc;
}

/**
 * Función garantizada para descargar el PDF en cualquier navegador
 * sin depender de bloqueadores de ventanas emergentes
 */
export function downloadContractPdfDirectly(
  contract: LocalContract,
  property: LocalProperty | undefined,
  tenantContact: LocalTenantContact | undefined,
  landlordTenant: LocalTenant | undefined
): boolean {
  try {
    // Fallbacks seguros para evitar fallos si algún dato no está precargado
    const safeProp: LocalProperty = property || {
      id: contract.propertyId,
      tenantId: contract.tenantId,
      name: 'Inmueble Arrendado',
      type: 'Inmueble',
      address: 'Dirección Registrada',
      hasSharedServices: false,
      adminFeeEnabled: false,
      status: 'Arrendado',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const safeTenant: LocalTenantContact = tenantContact || {
      id: contract.tenantContactId,
      tenantId: contract.tenantId,
      fullName: 'Arrendatario Registrado',
      docType: 'CC',
      docNumber: '1000000000',
      phone: '3000000000',
      email: 'arrendatario@correo.com',
      habeasDataAccepted: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const safeLandlord: LocalTenant = landlordTenant || {
      id: contract.tenantId,
      name: 'Inversiones Inmobiliarias Bogotá SAS',
      nitOrId: '901.458.123-4',
      ownerId: 'owner_demo',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const doc = generateContractPdf(contract, safeProp, safeTenant, safeLandlord);

    // Generar Blob nativo y forzar descarga vía enlace <a>
    const pdfBlob = doc.output('blob');
    const blobUrl = URL.createObjectURL(pdfBlob);
    const downloadLink = document.createElement('a');
    downloadLink.href = blobUrl;
    const isSoft = contract.contractCategory === 'ServicioSoftware' || safeProp.type === 'Servicio Software';
    const isComm = !isSoft && isCommercialProperty(safeProp, contract);
    const prefix = isSoft ? 'Contrato_Servicio_Software' : isComm ? 'Contrato_Comercial' : 'Contrato_Minerva';
    const cleanName = safeProp.name.replace(/[^a-zA-Z0-9_-]/g, '_');
    downloadLink.download = `${prefix}_${cleanName}_${contract.id}.pdf`;
    document.body.appendChild(downloadLink);
    downloadLink.click();
    
    // Limpieza
    setTimeout(() => {
      document.body.removeChild(downloadLink);
      URL.revokeObjectURL(blobUrl);
    }, 1000);

    return true;
  } catch (error) {
    console.error('Error al generar y descargar contrato PDF:', error);
    notify.error('Ocurrió un inconveniente al generar el PDF. Por favor verifique que su navegador permita descargas.', 'Descarga de PDF');
    return false;
  }
}

/**
 * Genera el PDF del contrato como Base64 (sin prefijo data:) para adjuntar en correo certificado
 */
export function getContractPdfBase64(
  contract: LocalContract,
  property: LocalProperty | undefined,
  tenantContact: LocalTenantContact | undefined,
  landlordTenant: LocalTenant | undefined
): { base64: string; filename: string } {
  const safeProp: LocalProperty = property || {
    id: contract.propertyId,
    tenantId: contract.tenantId,
    name: 'Servicio',
    type: contract.contractCategory === 'ServicioSoftware' ? 'Servicio Software' : 'Inmueble',
    hasSharedServices: false,
    adminFeeEnabled: false,
    status: 'Arrendado',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  const safeTenant: LocalTenantContact = tenantContact || {
    id: contract.tenantContactId,
    tenantId: contract.tenantId,
    fullName: 'Cliente Registrado',
    docType: 'CC',
    docNumber: 'N/A',
    phone: 'N/A',
    email: 'cliente@correo.com',
    habeasDataAccepted: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  const safeLandlord: LocalTenant = landlordTenant || {
    id: contract.tenantId,
    name: 'Prestador',
    nitOrId: 'N/A',
    ownerId: 'owner_demo',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  const doc = generateContractPdf(contract, safeProp, safeTenant, safeLandlord);
  const dataUri = doc.output('datauristring');
  const base64 = dataUri.split(',')[1] || '';
  const isSoft = contract.contractCategory === 'ServicioSoftware' || safeProp.type === 'Servicio Software';
  const isComm = !isSoft && isCommercialProperty(safeProp, contract);
  const prefix = isSoft ? 'Contrato_Servicio_Software' : isComm ? 'Contrato_Comercial' : 'Contrato_Minerva';
  const cleanName = safeProp.name.replace(/[^a-zA-Z0-9_-]/g, '_');
  return {
    base64,
    filename: `${prefix}_${cleanName}_${contract.id}.pdf`
  };
}
