import { notify } from '../utils/notify';
import React, { useState } from 'react';
import {
  Users,
  Pencil,
  Plus,
  Search,
  ExternalLink,
  ShieldCheck,
  AlertCircle,
  Phone,
  Mail,
  FileCheck,
  CheckCircle2
} from 'lucide-react';
import type { LocalTenantContact, LocalTenant } from '../db/index';

interface TenantsTabProps {
  tenants: LocalTenantContact[];
  currentTenant: LocalTenant;
  onAddTenant: (tenant: Omit<LocalTenantContact, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdateTenant?: (id: string, tenant: Partial<LocalTenantContact>) => Promise<void>;
}

export const TenantsTab: React.FC<TenantsTabProps> = ({ tenants, currentTenant, onAddTenant, onUpdateTenant }) => {
  const [showModal, setShowModal] = useState(false);
  const [editingTenant, setEditingTenant] = useState<LocalTenantContact | null>(null);
  const [showBackgroundModal, setShowBackgroundModal] = useState(false);
  const [selectedTenantForCheck, setSelectedTenantForCheck] = useState<LocalTenantContact | null>(null);

  // Formulario
  const [fullName, setFullName] = useState('');
  const [docType, setDocType] = useState<'CC' | 'CE' | 'NIT' | 'Pasaporte'>('CC');
  const [docNumber, setDocNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [habeasDataAccepted, setHabeasDataAccepted] = useState(false);

  const handleOpenEdit = (tenant: LocalTenantContact) => {
    setEditingTenant(tenant);
    setFullName(tenant.fullName);
    setDocType(tenant.docType as any);
    setDocNumber(tenant.docNumber);
    setPhone(tenant.phone);
    setEmail(tenant.email);
    setHabeasDataAccepted(tenant.habeasDataAccepted || true);
    setShowModal(true);
  };

  const handleOpenNew = () => {
    setEditingTenant(null);
    setFullName('');
    setDocType('CC');
    setDocNumber('');
    setPhone('');
    setEmail('');
    setHabeasDataAccepted(false);
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !docNumber.trim() || !phone.trim() || !email.trim()) return;
    if (!habeasDataAccepted) {
      notify.warning('Debe registrar la autorización de tratamiento de datos personales conforme a la Ley 1581 de 2012.', 'Habeas Data Obligatorio');
      return;
    }

    if (editingTenant) {
      if (onUpdateTenant) {
        await onUpdateTenant(editingTenant.id, {
          fullName: fullName.trim(),
          docType,
          docNumber: docNumber.trim(),
          phone: phone.trim(),
          email: email.trim()
        });
      }
    } else {
      await onAddTenant({
        tenantId: currentTenant.id,
        fullName: fullName.trim(),
        docType,
        docNumber: docNumber.trim(),
        phone: phone.trim(),
        email: email.trim(),
        habeasDataAccepted: true,
        habeasDataTimestamp: new Date().toISOString()
      });
    }

    setEditingTenant(null);
    setFullName('');
    setDocNumber('');
    setPhone('');
    setEmail('');
    setShowModal(false);
  };

  const handleOpenBackgroundCheck = (tenant: LocalTenantContact) => {
    setSelectedTenantForCheck(tenant);
    setShowBackgroundModal(true);
  };

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Cabecera */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">Directorio de Arrendatarios</h1>
          <p className="text-sm text-slate-500">Gestión de datos de contacto y antecedentes con Habeas Data</p>
        </div>
        <button
          onClick={handleOpenNew}
          className="flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-xs transition-colors"
        >
          <Plus className="w-4 h-4" />
          Registrar Arrendatario
        </button>
      </div>

      {/* Grid de Arrendatarios */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {tenants.map((t) => (
          <div key={t.id} className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-2 mb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center font-bold text-sm">
                    {t.fullName.slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 leading-tight">{t.fullName}</h3>
                    <p className="text-xs text-slate-500 font-medium mt-0.5">
                      {t.docType}: {t.docNumber}
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-2 text-xs text-slate-600 bg-slate-50 p-3 rounded-xl mb-4">
                <div className="flex items-center gap-2">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  <span>{t.phone}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Mail className="w-3.5 h-3.5 text-slate-400" />
                  <span className="truncate">{t.email}</span>
                </div>
                <div className="flex items-center gap-2 text-emerald-700 pt-1 border-t border-slate-200/60 font-medium">
                  <FileCheck className="w-3.5 h-3.5" />
                  <span>Habeas Data Aceptado (Ley 1581)</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleOpenEdit(t)}
                className="p-2 rounded-xl border border-slate-200 hover:bg-blue-50 text-slate-500 hover:text-blue-600 transition-colors"
                title="Editar datos del arrendatario si te equivocaste"
              >
                <Pencil className="w-4 h-4" />
              </button>
              <button
                onClick={() => handleOpenBackgroundCheck(t)}
                className="flex-1 flex items-center justify-center gap-2 py-2 text-xs font-semibold rounded-xl bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors border border-blue-200/60"
              >
                <ShieldCheck className="w-4 h-4" />
                Consultar Antecedentes
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Modal Registrar Arrendatario */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200">
            <h2 className="text-lg font-bold text-slate-900 mb-1">{editingTenant ? 'Editar Arrendatario' : 'Nuevo Arrendatario'}</h2>
            <p className="text-xs text-slate-500 mb-4">Ingrese la información de contacto y verificación</p>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nombre Completo *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Laura Sofía Martínez López"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tipo Doc. *</label>
                  <select
                    value={docType}
                    onChange={(e) => setDocType(e.target.value as any)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
                  >
                    <option value="CC">CC (Cédula)</option>
                    <option value="CE">CE (Extranjería)</option>
                    <option value="NIT">NIT</option>
                    <option value="Pasaporte">Pasaporte</option>
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Número de Identificación *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: 1020304050"
                    value={docNumber}
                    onChange={(e) => setDocNumber(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Celular / WhatsApp *</label>
                  <input
                    type="tel"
                    required
                    placeholder="Ej: 3101234567"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Correo Electrónico *</label>
                  <input
                    type="email"
                    required
                    placeholder="ejemplo@correo.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              {/* Cláusula Habeas Data obligatoria */}
              <div className="p-3.5 bg-blue-50/70 rounded-xl border border-blue-200/80 space-y-2 text-xs">
                <div className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    id="habeas"
                    checked={habeasDataAccepted}
                    onChange={(e) => setHabeasDataAccepted(e.target.checked)}
                    className="mt-0.5 rounded text-blue-600 w-4 h-4"
                  />
                  <label htmlFor="habeas" className="text-slate-700 leading-relaxed font-medium">
                    Autorización de Tratamiento de Datos (Ley 1581 de 2012): El arrendatario autoriza expresamente el uso de sus datos para validación de referencias, antecedentes, notificaciones y elaboración del contrato.
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!habeasDataAccepted}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 rounded-xl shadow-xs transition-colors"
                >
                  Guardar Arrendatario
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Consulta de Antecedentes Públicos Gratuitos (Sección 2.2 de la especificación) */}
      {showBackgroundModal && selectedTenantForCheck && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-blue-600" />
                Consulta de Fuentes Oficiales Gratuitas
              </h2>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              Consultando datos para: <strong className="text-slate-800">{selectedTenantForCheck.fullName}</strong> ({selectedTenantForCheck.docType} {selectedTenantForCheck.docNumber})
            </p>

            {/* Advertencia Legal */}
            <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-800 mb-4 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0 text-amber-600 mt-0.5" />
              <div>
                <p className="font-semibold">Marco Legal y Protección de Datos (Ley 1581 de 2012)</p>
                <p className="text-[11px] text-amber-700 mt-0.5">
                  Las centrales de riesgo privadas (Datacrédito, CIFIN) no tienen APIs gratuitas. Estas consultas se realizan en portales oficiales abiertos con el consentimiento previo del titular.
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              <a
                href="https://antecedentes.policia.gov.co:7005/WebJudicial/"
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between p-3 rounded-xl border border-slate-200 hover:border-blue-400 hover:bg-blue-50/50 transition-all text-xs text-slate-800 font-medium"
              >
                <div>
                  <p className="font-bold text-slate-900">Policía Nacional de Colombia</p>
                  <p className="text-[11px] text-slate-500">Consulta de antecedentes judiciales y penales</p>
                </div>
                <ExternalLink className="w-4 h-4 text-blue-600" />
              </a>

              <a
                href="https://procesos.ramajudicial.gov.co/procesos/index.xhtml"
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between p-3 rounded-xl border border-slate-200 hover:border-blue-400 hover:bg-blue-50/50 transition-all text-xs text-slate-800 font-medium"
              >
                <div>
                  <p className="font-bold text-slate-900">Rama Judicial (Consulta de Procesos)</p>
                  <p className="text-[11px] text-slate-500">Histórico de litigios civiles, laborales o penales</p>
                </div>
                <ExternalLink className="w-4 h-4 text-blue-600" />
              </a>

              <a
                href="https://www.contraloria.gov.co/control-fiscal/responsabilidad-fiscal/boletin-de-responsables-fiscales"
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between p-3 rounded-xl border border-slate-200 hover:border-blue-400 hover:bg-blue-50/50 transition-all text-xs text-slate-800 font-medium"
              >
                <div>
                  <p className="font-bold text-slate-900">Contraloría General de la República</p>
                  <p className="text-[11px] text-slate-500">Boletín de responsables fiscales (Sirec)</p>
                </div>
                <ExternalLink className="w-4 h-4 text-blue-600" />
              </a>

              <a
                href="https://www.rues.org.co/"
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between p-3 rounded-xl border border-slate-200 hover:border-blue-400 hover:bg-blue-50/50 transition-all text-xs text-slate-800 font-medium"
              >
                <div>
                  <p className="font-bold text-slate-900">RUES / Cámara de Comercio</p>
                  <p className="text-[11px] text-slate-500">Registro mercantil (si es persona jurídica o comerciante)</p>
                </div>
                <ExternalLink className="w-4 h-4 text-blue-600" />
              </a>
            </div>

            <div className="flex justify-end pt-4 mt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowBackgroundModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
