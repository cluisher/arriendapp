import { jsPDF } from 'jspdf';
import { formatCOP, numeroALetras } from './colombianLaw';
import type { LocalContract, LocalProperty, LocalTenantContact, LocalTenant } from '../db/index';

export function generateInvoicePdf(
  contract: LocalContract,
  property: LocalProperty | undefined,
  tenantContact: LocalTenantContact | undefined,
  landlordTenant: LocalTenant | undefined
): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const boxW = pageWidth - margin * 2;
  let y = 18;

  const isSoftware = contract.contractCategory === 'ServicioSoftware' || property?.type === 'Servicio Software';
  const isOneTime = contract.billingMode === 'PagoUnico';
  const invoiceNum = contract.invoiceNumber || `CP-${contract.id.slice(-6).toUpperCase()}`;
  const fechaEmision = new Date().toLocaleDateString('es-CO', { year: 'numeric', month: 'long', day: 'numeric' });

  const providerDisplayName = contract.providerName?.trim() || landlordTenant?.name || 'ARRIENDAPP SERVICIOS';
  const providerDisplayId = contract.providerId?.trim() || landlordTenant?.nitOrId || 'N/A';

  // Encabezado Emisor
  doc.setFillColor(15, 23, 42);
  doc.rect(margin, y, boxW, 28, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(providerDisplayName.toUpperCase(), margin + 6, y + 10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(`NIT / C.C.: ${providerDisplayId}`, margin + 6, y + 16);
  doc.text('Comprobante de Pago / Cuenta de Cobro de Servicios', margin + 6, y + 22);

  // Recuadro Número de Comprobante
  doc.setFillColor(37, 99, 235);
  doc.rect(pageWidth - margin - 58, y + 4, 52, 20, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('COMPROBANTE DE PAGO', pageWidth - margin - 32, y + 10, { align: 'center' });
  doc.setFontSize(11);
  doc.text(invoiceNum, pageWidth - margin - 32, y + 18, { align: 'center' });

  y += 35;

  // Datos del Cliente y Fechas
  doc.setFillColor(248, 250, 252);
  doc.rect(margin, y, boxW, 30, 'F');
  doc.setDrawColor(203, 213, 225);
  doc.rect(margin, y, boxW, 30, 'S');

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.text('CLIENTE / ADQUIRIENTE:', margin + 4, y + 7);
  doc.setFont('helvetica', 'normal');
  doc.text(tenantContact?.fullName || 'Cliente Registrado', margin + 46, y + 7);

  doc.setFont('helvetica', 'bold');
  doc.text(`${tenantContact?.docType || 'CC'}:`, margin + 120, y + 7);
  doc.setFont('helvetica', 'normal');
  doc.text(tenantContact?.docNumber || 'N/A', margin + 132, y + 7);

  doc.setFont('helvetica', 'bold');
  doc.text('CORREO ELECTRÓNICO:', margin + 4, y + 14);
  doc.setFont('helvetica', 'normal');
  doc.text(tenantContact?.email || 'N/A', margin + 46, y + 14);

  doc.setFont('helvetica', 'bold');
  doc.text('TELÉFONO:', margin + 120, y + 14);
  doc.setFont('helvetica', 'normal');
  doc.text(tenantContact?.phone || 'N/A', margin + 140, y + 14);

  doc.setFont('helvetica', 'bold');
  doc.text('FECHA DE EMISIÓN:', margin + 4, y + 21);
  doc.setFont('helvetica', 'normal');
  doc.text(fechaEmision, margin + 46, y + 21);

  doc.setFont('helvetica', 'bold');
  doc.text('CONTRATO REF:', margin + 120, y + 21);
  doc.setFont('helvetica', 'normal');
  doc.text(contract.id, margin + 148, y + 21);

  doc.setFont('helvetica', 'bold');
  doc.text('ESTADO DE PAGO:', margin + 4, y + 27);
  doc.setFont('helvetica', 'normal');
  doc.text(contract.status === 'Activo' ? 'ACTIVO / PENDIENTE O EN VERIFICACIÓN' : 'PENDIENTE DE FIRMA Y PAGO', margin + 46, y + 27);

  y += 38;

  // Tabla de Conceptos
  doc.setFillColor(226, 232, 240);
  doc.rect(margin, y, boxW, 9, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text('DESCRIPCIÓN DEL SERVICIO / CONCEPTO', margin + 4, y + 6);
  doc.text('CANT.', margin + 115, y + 6, { align: 'center' });
  doc.text('V. UNITARIO', margin + 142, y + 6, { align: 'right' });
  doc.text('TOTAL', margin + boxW - 4, y + 6, { align: 'right' });

  y += 9;

  const serviceTitle = isSoftware
    ? `Prestación de Servicio de Software "${property?.name || 'Software'}" — ${isOneTime ? `Servicio Anual (${contract.durationMonths} meses, Pago Único)` : `Mensualidad (${contract.durationMonths} meses)`}`
    : `Canon de Arrendamiento — ${property?.name || 'Inmueble'}`;

  const serviceDetail = contract.serviceDescription
    ? `${serviceTitle}\nAlcance: ${contract.serviceDescription}\nVigencia desde: ${contract.startDate} (${contract.durationMonths} meses)`
    : `${serviceTitle}\nVigencia desde: ${contract.startDate} (${contract.durationMonths} meses)`;

  const descLines = doc.splitTextToSize(serviceDetail, 102);
  const rowH = Math.max(18, descLines.length * 5 + 8);

  doc.rect(margin, y, boxW, rowH, 'S');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(descLines, margin + 4, y + 6);
  doc.text('1', margin + 115, y + 7, { align: 'center' });
  doc.text(formatCOP(contract.monthlyRent), margin + 142, y + 7, { align: 'right' });
  doc.setFont('helvetica', 'bold');
  doc.text(formatCOP(contract.monthlyRent), margin + boxW - 4, y + 7, { align: 'right' });

  y += rowH + 8;

  // Totales
  const totalBoxX = margin + boxW - 74;
  doc.setFillColor(248, 250, 252);
  doc.rect(totalBoxX, y, 74, 24, 'F');
  doc.rect(totalBoxX, y, 74, 24, 'S');

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.text('SUBTOTAL:', totalBoxX + 4, y + 7);
  doc.text(formatCOP(contract.monthlyRent), totalBoxX + 70, y + 7, { align: 'right' });

  doc.text('IVA (0% / No Resp.):', totalBoxX + 4, y + 13);
  doc.text('$0', totalBoxX + 70, y + 13, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(37, 99, 235);
  doc.text('TOTAL A PAGAR:', totalBoxX + 4, y + 20);
  doc.text(`${formatCOP(contract.monthlyRent)} COP`, totalBoxX + 70, y + 20, { align: 'right' });

  // Valor en letras
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.text('VALOR EN LETRAS:', margin, y + 7);
  doc.setFont('helvetica', 'normal');
  const letrasLines = doc.splitTextToSize(`${numeroALetras(contract.monthlyRent)} M/CTE.`, 95);
  doc.text(letrasLines, margin, y + 12);

  y += 34;

  // Nota de Pago y Legal
  doc.setFillColor(239, 246, 255);
  doc.rect(margin, y, boxW, 14, 'F');
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(30, 58, 138);
  doc.text('MEDIO DE PAGO AUTORIZADO: Nequi o Llave Bre-B al número 3204571811', margin + 4, y + 8.5);

  y += 18;

  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, boxW, 20, 'F');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  const nota = `Documento generado electrónicamente conforme a la Ley 527 de 1999. Este comprobante de pago / cuenta de cobro acompaña al contrato ${contract.id} y NO constituye factura electrónica de venta DIAN.`;
  doc.text(doc.splitTextToSize(nota, boxW - 8), margin + 4, y + 7);

  return doc;
}

export function downloadInvoicePdfDirectly(
  contract: LocalContract,
  property: LocalProperty | undefined,
  tenantContact: LocalTenantContact | undefined,
  landlordTenant: LocalTenant | undefined
): boolean {
  try {
    const doc = generateInvoicePdf(contract, property, tenantContact, landlordTenant);
    const pdfBlob = doc.output('blob');
    const blobUrl = URL.createObjectURL(pdfBlob);
    const link = document.createElement('a');
    link.href = blobUrl;
    const invoiceNum = contract.invoiceNumber || `CP-${contract.id.slice(-6).toUpperCase()}`;
    link.download = `Comprobante_Pago_${invoiceNum}_${contract.id}.pdf`;
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      document.body.removeChild(link);
      URL.revokeObjectURL(blobUrl);
    }, 1000);
    return true;
  } catch (err) {
    console.error('Error generando factura PDF:', err);
    return false;
  }
}

export function getInvoicePdfBase64(
  contract: LocalContract,
  property: LocalProperty | undefined,
  tenantContact: LocalTenantContact | undefined,
  landlordTenant: LocalTenant | undefined
): { base64: string; filename: string } {
  const doc = generateInvoicePdf(contract, property, tenantContact, landlordTenant);
  const dataUri = doc.output('datauristring');
  const base64 = dataUri.split(',')[1] || '';
  const invoiceNum = contract.invoiceNumber || `CP-${contract.id.slice(-6).toUpperCase()}`;
  return {
    base64,
    filename: `Comprobante_Pago_${invoiceNum}_${contract.id}.pdf`
  };
}
