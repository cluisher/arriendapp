import { jsPDF } from 'jspdf';
import { formatCOP } from './colombianLaw';
import type { LocalPayment, LocalAccounting, LocalProperty, LocalTenantContact, LocalTenant } from '../db/index';

export function generatePaymentCertificatePdf(
  tenantContact: LocalTenantContact,
  property: LocalProperty,
  payments: LocalPayment[],
  landlordTenant: LocalTenant
): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 25;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('CERTIFICADO DE PAGOS Y PAZ Y SALVO DE ARRENDAMIENTO', pageWidth / 2, y, { align: 'center' });
  y += 10;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`${landlordTenant.name} (NIT/CC: ${landlordTenant.nitOrId})`, pageWidth / 2, y, { align: 'center' });
  y += 15;

  doc.text('A QUIEN PUEDA INTERESAR:', 20, y);
  y += 10;

  const bodyText = `Por medio de la presente, se certifica que el/la señor(a) ${tenantContact.fullName}, identificado(a) con ${tenantContact.docType} No. ${tenantContact.docNumber}, ostenta la calidad de arrendatario(a) del bien inmueble/mueble identificado como ${property.name}, ubicado en ${property.address || 'la dirección registrada'}.`;
  
  const splitText = doc.splitTextToSize(bodyText, pageWidth - 40);
  doc.text(splitText, 20, y);
  y += splitText.length * 5 + 10;

  doc.setFont('helvetica', 'bold');
  doc.text('HISTÓRICO Y ESTADO DE PAGOS REGISTRADOS:', 20, y);
  y += 8;

  // Tabla simple de pagos
  doc.setFontSize(9);
  doc.setFillColor(241, 245, 249);
  doc.rect(20, y, pageWidth - 40, 7, 'F');
  doc.text('Periodo', 25, y + 5);
  doc.text('Valor Cobrado', 60, y + 5);
  doc.text('Valor Pagado', 105, y + 5);
  doc.text('Estado', 150, y + 5);
  y += 8;

  doc.setFont('helvetica', 'normal');
  let hasOverdue = false;
  payments.forEach((p) => {
    if (p.status === 'Vencido' || p.status === 'Pendiente') hasOverdue = true;
    doc.text(p.periodYearMonth, 25, y + 5);
    doc.text(formatCOP(p.dueAmount), 60, y + 5);
    doc.text(formatCOP(p.paidAmount), 105, y + 5);
    doc.text(p.status, 150, y + 5);
    y += 7;
  });

  y += 10;
  doc.setFont('helvetica', 'bold');
  if (!hasOverdue) {
    doc.setTextColor(21, 128, 61);
    doc.text('ESTADO ACTUAL: SE ENCUENTRA A PAZ Y SALVO A LA FECHA', 20, y);
  } else {
    doc.setTextColor(185, 28, 28);
    doc.text('ESTADO ACTUAL: PRESENTA OBLIGACIONES PENDIENTES DE PAGO', 20, y);
  }
  doc.setTextColor(0, 0, 0);

  y += 25;
  doc.setFont('helvetica', 'normal');
  doc.text(`Expedido a los ${new Date().getDate()} días del mes de ${new Date().toLocaleString('es-CO', { month: 'long' })} de ${new Date().getFullYear()}.`, 20, y);
  
  y += 20;
  doc.line(20, y, 80, y);
  y += 5;
  doc.setFont('helvetica', 'bold');
  doc.text(landlordTenant.name, 20, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.text(`NIT/CC: ${landlordTenant.nitOrId}`, 20, y);

  return doc;
}

export function generateAccountingReportPdf(
  accounting: LocalAccounting[],
  landlordTenant: LocalTenant,
  periodTitle: string
): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 25;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('ESTADO DE RESULTADOS Y REPORTE CONTABLE', pageWidth / 2, y, { align: 'center' });
  y += 7;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`${landlordTenant.name} - ${periodTitle}`, pageWidth / 2, y, { align: 'center' });
  y += 15;

  let totalIngresos = 0;
  let totalGastos = 0;

  accounting.forEach((item) => {
    if (item.type === 'Ingreso') totalIngresos += item.amount;
    else totalGastos += item.amount;
  });

  const netIncome = totalIngresos - totalGastos;

  // Resumen
  doc.setFillColor(248, 250, 252);
  doc.rect(20, y, pageWidth - 40, 22, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.rect(20, y, pageWidth - 40, 22, 'S');

  doc.setFontSize(9.5);
  doc.text(`Total Ingresos: ${formatCOP(totalIngresos)}`, 25, y + 7);
  doc.text(`Total Gastos: ${formatCOP(totalGastos)}`, 85, y + 7);
  doc.setFont('helvetica', 'bold');
  doc.text(`Utilidad Neta: ${formatCOP(netIncome)}`, 140, y + 7);
  y += 30;

  doc.setFontSize(11);
  doc.text('Detalle de Movimientos', 20, y);
  y += 7;

  doc.setFontSize(8.5);
  doc.setFillColor(241, 245, 249);
  doc.rect(20, y, pageWidth - 40, 6, 'F');
  doc.text('Fecha', 22, y + 4.5);
  doc.text('Tipo', 45, y + 4.5);
  doc.text('Categoría', 70, y + 4.5);
  doc.text('Descripción', 110, y + 4.5);
  doc.text('Monto', 165, y + 4.5);
  y += 7;

  doc.setFont('helvetica', 'normal');
  accounting.forEach((m) => {
    if (y > 270) {
      doc.addPage();
      y = 20;
    }
    doc.text(m.date, 22, y + 4.5);
    doc.text(m.type, 45, y + 4.5);
    doc.text(m.category.slice(0, 18), 70, y + 4.5);
    doc.text(m.description.slice(0, 28), 110, y + 4.5);
    doc.text(formatCOP(m.amount), 165, y + 4.5);
    y += 6;
  });

  return doc;
}
