import { notify } from '../utils/notify';
import React, { useState } from 'react';
import {
  FileText,
  Download,
  FileSpreadsheet,
  Award,
  ShieldCheck,
  Database,
  CheckCircle2,
  FileDown
} from 'lucide-react';
import { generatePaymentCertificatePdf, generateAccountingReportPdf } from '../utils/reportsPdf';
import type { LocalPayment, LocalAccounting, LocalProperty, LocalTenantContact, LocalTenant, LocalContract } from '../db/index';

interface ReportsTabProps {
  payments: LocalPayment[];
  accounting: LocalAccounting[];
  properties: LocalProperty[];
  tenantContacts: LocalTenantContact[];
  contracts: LocalContract[];
  currentTenant: LocalTenant;
}

export const ReportsTab: React.FC<ReportsTabProps> = ({
  payments,
  accounting,
  properties,
  tenantContacts,
  contracts,
  currentTenant
}) => {
  const [selectedTenantForCert, setSelectedTenantForCert] = useState('');

  // 1. Descarga Certificado de Paz y Salvo
  const handleDownloadCertificate = () => {
    const tenant = tenantContacts.find(t => t.id === selectedTenantForCert);
    if (!tenant) {
      notify.warning('Seleccione un arrendatario para emitir el certificado.', 'Arrendatario Requerido');
      return;
    }

    const activeContract = contracts.find(c => c.tenantContactId === tenant.id);
    const prop = properties.find(p => p.id === activeContract?.propertyId) || properties[0];
    const tenantPayments = payments.filter(p => p.contractId === activeContract?.id);

    const doc = generatePaymentCertificatePdf(tenant, prop, tenantPayments, currentTenant);
    doc.save(`Certificado_Paz_y_Salvo_${tenant.fullName.replace(/\s+/g, '_')}.pdf`);
  };

  // 2. Descarga Reporte Contable PDF
  const handleDownloadAccountingPdf = () => {
    const doc = generateAccountingReportPdf(accounting, currentTenant, 'Periodo Anual 2026');
    doc.save(`Reporte_Contable_${currentTenant.name.replace(/\s+/g, '_')}.pdf`);
  };

  // 5. Descarga de Reporte de Datos Personales (Habeas Data Ley 1581 de 2012)
  const handleDownloadHabeasDataReport = () => {
    const report = {
      titulo: 'Reporte de Datos Personales y Portabilidad (Habeas Data)',
      normativa: 'Ley Estatutaria 1581 de 2012 y Decreto 1377 de 2013 de la República de Colombia',
      fechaExpedicion: new Date().toISOString(),
      responsableTratamiento: 'Arriendapp Colombia',
      empresaOTenant: currentTenant,
      resumenInventario: {
        totalInmuebles: properties.length,
        totalContratos: contracts.length,
        totalArrendatarios: tenantContacts.length,
        totalPagosRegistrados: payments.length,
        totalAsientosContables: accounting.length
      },
      derechosAmparados: {
        acceso: 'Garantizado',
        portabilidad: 'Garantizado',
        actualizacion: 'Habilitado en plataforma',
        supresion: 'Habilitado en panel de seguridad'
      },
      datosPersonalesEInmuebles: properties,
      contratosArrendamiento: contracts,
      contactosArrendatarios: tenantContacts,
      recibosYPagos: payments,
      asientosContables: accounting
    };

    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reporte_habeas_data_${currentTenant.name.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // 3. Exportación general Backup JSON
  const handleExportJsonBackup = () => {
    const backupData = {
      tenant: currentTenant,
      properties,
      tenantContacts,
      contracts,
      payments,
      accounting,
      exportedAt: new Date().toISOString(),
      version: '1.0'
    };

    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(backupData, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `Backup_Arriendapp_${new Date().toISOString().split('T')[0]}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  // 4. Exportación Cartera CSV
  const handleExportCsvPayments = () => {
    const headers = ['Periodo', 'Inmueble_ID', 'Canon_Cobrado', 'Canon_Pagado', 'Estado', 'Fecha_Vencimiento'];
    const rows = payments.map(p => [
      p.periodYearMonth,
      p.propertyId,
      p.dueAmount,
      p.paidAmount,
      p.status,
      p.dueDate
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Reporte_Cartera_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Cabecera */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">Reportes y Certificados</h1>
          <p className="text-sm text-slate-500">Descarga en formatos oficiales PDF, hojas de cálculo CSV y copias de seguridad</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Certificado de Paz y Salvo */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl">
                <Award className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Certificado de Paz y Salvo</h3>
                <p className="text-xs text-slate-500">Documento formal con firma del arrendador y registro de cumplimiento</p>
              </div>
            </div>

            <div className="my-4">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Seleccione Arrendatario:</label>
              <select
                value={selectedTenantForCert}
                onChange={(e) => setSelectedTenantForCert(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
              >
                <option value="">Seleccione arrendatario...</option>
                {tenantContacts.map((t) => (
                  <option key={t.id} value={t.id}>{t.fullName} ({t.docNumber})</option>
                ))}
              </select>
            </div>
          </div>

          <button
            onClick={handleDownloadCertificate}
            disabled={!selectedTenantForCert}
            className="w-full flex items-center justify-center gap-2 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 text-white font-semibold text-xs rounded-xl transition-colors shadow-xs"
          >
            <Download className="w-4 h-4" />
            Descargar Certificado (PDF)
          </button>
        </div>

        {/* Reporte Contable y Estado de Resultados */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Estado de Resultados Contable</h3>
                <p className="text-xs text-slate-500">Balance detallado de ingresos brutos, gastos de mantenimiento y utilidad neta</p>
              </div>
            </div>
            <p className="text-xs text-slate-600 my-4 bg-slate-50 p-3 rounded-xl">
              Genera un informe con todos los ingresos recaudados y gastos deducibles registrados en el periodo fiscal.
            </p>
          </div>

          <button
            onClick={handleDownloadAccountingPdf}
            className="w-full flex items-center justify-center gap-2 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-xl transition-colors shadow-xs"
          >
            <Download className="w-4 h-4" />
            Descargar Estado de Resultados (PDF)
          </button>
        </div>

        {/* Exportación de Cartera en CSV */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2.5 bg-purple-50 text-purple-600 rounded-xl">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Libro de Pagos y Cartera</h3>
                <p className="text-xs text-slate-500">Exportable en hoja de cálculo compatible con Excel</p>
              </div>
            </div>
            <p className="text-xs text-slate-600 my-4 bg-slate-50 p-3 rounded-xl">
              Listado tabular de todos los cánones, abonos recibidos, medios de pago y fechas para conciliación contable.
            </p>
          </div>

          <button
            onClick={handleExportCsvPayments}
            className="w-full flex items-center justify-center gap-2 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-xl transition-colors shadow-xs"
          >
            <FileDown className="w-4 h-4" />
            Exportar Cartera (CSV / Excel)
          </button>
        </div>

        {/* Reporte Habeas Data (Ley 1581 de 2012) */}
        <div className="bg-white p-5 rounded-2xl border border-indigo-200/80 shadow-xs flex flex-col justify-between bg-gradient-to-br from-white to-indigo-50/30">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Reporte de Datos Personales (Habeas Data)</h3>
                <p className="text-xs text-slate-500">Portabilidad conforme a la Ley 1581 de 2012 y Decreto 1377 de 2013</p>
              </div>
            </div>
            <p className="text-xs text-slate-600 my-4 bg-slate-50 p-3 rounded-xl leading-relaxed">
              Descargue un expediente certificado con todos los datos personales, inmuebles, contratos y transacciones registrados bajo su titularidad.
            </p>
          </div>

          <button
            onClick={handleDownloadHabeasDataReport}
            className="w-full flex items-center justify-center gap-2 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs rounded-xl transition-colors shadow-xs"
          >
            <Download className="w-4 h-4" />
            Descargar Reporte Habeas Data (JSON)
          </button>
        </div>

        {/* Copia de Seguridad Completa (Backup) */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2.5 bg-amber-50 text-amber-700 rounded-xl">
                <Database className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Copia de Seguridad del Tenant</h3>
                <p className="text-xs text-slate-500">Exportación total de la base de datos local y contratos</p>
              </div>
            </div>
            <p className="text-xs text-slate-600 my-4 bg-slate-50 p-3 rounded-xl">
              Descarga un archivo JSON cifrable con todos los registros para custodia local o migración a otro dispositivo.
            </p>
          </div>

          <button
            onClick={handleExportJsonBackup}
            className="w-full flex items-center justify-center gap-2 py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs rounded-xl transition-colors shadow-xs"
          >
            <Download className="w-4 h-4" />
            Descargar Respaldo Completo (JSON)
          </button>
        </div>
      </div>
    </div>
  );
};
