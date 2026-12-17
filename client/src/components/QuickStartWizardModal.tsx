import React, { useState } from 'react';
import {
  Sparkles,
  Building2,
  Users,
  FileSignature,
  DollarSign,
  Calendar,
  ShieldCheck,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  X,
  MapPin,
  Phone,
  Mail,
  FileText,
  BadgeCheck
} from 'lucide-react';
import { formatCOP } from '../utils/colombianLaw';
import type { LocalProperty, LocalTenantContact, LocalContract, LocalPayment } from '../db/index';

export interface QuickStartData {
  // Inmueble
  propertyName: string;
  propertyType: 'Inmueble' | 'Vehículo' | 'Otro';
  address: string;
  unitNumber: string;
  city: string;
  monthlyRent: number;
  hasSharedServices: boolean;

  // Inquilino
  tenantName: string;
  tenantDocType: 'CC' | 'CE' | 'NIT' | 'Pasaporte';
  tenantDocNumber: string;
  tenantPhone: string;
  tenantEmail: string;
  habeasDataAccepted: boolean;

  // Contrato
  startDate: string;
  payDueDay: number;
  durationMonths: number;
  generateFirstBill: boolean;
}

interface QuickStartWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
  tenantId: string;
  tenantBusinessName: string;
  onComplete: (data: QuickStartData) => Promise<void>;
  onNavigateToContracts?: () => void;
}

export const QuickStartWizardModal: React.FC<QuickStartWizardModalProps> = ({
  isOpen,
  onClose,
  tenantId,
  tenantBusinessName,
  onComplete,
  onNavigateToContracts
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Form State
  const todayStr = new Date().toISOString().split('T')[0];
  const [formData, setFormData] = useState<QuickStartData>({
    propertyName: '',
    propertyType: 'Inmueble',
    address: '',
    unitNumber: '',
    city: 'Bogotá',
    monthlyRent: 1500000,
    hasSharedServices: false,

    tenantName: '',
    tenantDocType: 'CC',
    tenantDocNumber: '',
    tenantPhone: '',
    tenantEmail: '',
    habeasDataAccepted: true,

    startDate: todayStr,
    payDueDay: 5,
    durationMonths: 12,
    generateFirstBill: true
  });

  if (!isOpen) return null;

  const handleNext = () => {
    setErrorMsg('');
    if (step === 1) {
      if (!formData.propertyName.trim()) {
        setErrorMsg('Por favor ingresa un nombre o identificador para el inmueble.');
        return;
      }
      if (!formData.address.trim()) {
        setErrorMsg('Por favor ingresa la dirección del inmueble.');
        return;
      }
      if (!formData.monthlyRent || formData.monthlyRent <= 0) {
        setErrorMsg('El canon mensual debe ser mayor a cero.');
        return;
      }
      setStep(2);
    } else if (step === 2) {
      if (!formData.tenantName.trim()) {
        setErrorMsg('Por favor ingresa el nombre completo del inquilino.');
        return;
      }
      if (!formData.tenantDocNumber.trim()) {
        setErrorMsg('Por favor ingresa el número de cédula o documento del inquilino.');
        return;
      }
      if (!formData.tenantPhone.trim()) {
        setErrorMsg('Por favor ingresa un celular o WhatsApp para notificaciones legales.');
        return;
      }
      setStep(3);
    }
  };

  const handleFinish = async () => {
    setErrorMsg('');
    setIsSubmitting(true);
    try {
      await onComplete(formData);
      setStep(4); // Pantalla de éxito
    } catch (err: any) {
      setErrorMsg(err?.message || 'Ocurrió un error al guardar la información.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/70 backdrop-blur-sm overflow-y-auto animate-fadeIn">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden my-auto">
        {/* Header con Barra de Progreso */}
        <div className="bg-linear-to-r from-blue-700 via-blue-600 to-indigo-700 text-white p-5 sm:p-6 relative">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 text-blue-100 hover:text-white p-1.5 rounded-full hover:bg-white/10 transition-colors"
            title="Cerrar asistente"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2 mb-2">
            <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-white text-[11px] font-bold tracking-wide uppercase flex items-center gap-1 backdrop-blur-xs">
              <Sparkles className="w-3 h-3 text-amber-300" />
              Puesta en Marcha Express
            </span>
            <span className="text-xs text-blue-100 font-medium">
              Espacio: {tenantBusinessName}
            </span>
          </div>

          <h2 className="text-xl sm:text-2xl font-black tracking-tight">
            {step === 1 && 'Paso 1: Registra tu Inmueble'}
            {step === 2 && 'Paso 2: Datos del Inquilino'}
            {step === 3 && 'Paso 3: Condiciones del Contrato Legal'}
            {step === 4 && '¡Todo Listo para Funcionar!'}
          </h2>
          <p className="text-xs sm:text-sm text-blue-100 mt-1 max-w-lg">
            {step === 1 && 'Define la propiedad y el canon mensual que vas a arrendar.'}
            {step === 2 && 'Ingresa los datos de contacto para avisos automáticos bajo la Ley 2300.'}
            {step === 3 && 'Generamos automáticamente el contrato Minerva de ley y la primera cuenta de cobro.'}
            {step === 4 && 'Tu espacio de trabajo está 100% operativo con métricas, contrato y cobranza.'}
          </p>

          {/* Stepper Indicator */}
          {step < 4 && (
            <div className="mt-5 grid grid-cols-3 gap-2">
              <div
                className={`h-2 rounded-full transition-all ${
                  step >= 1 ? 'bg-white shadow-xs' : 'bg-white/30'
                }`}
              />
              <div
                className={`h-2 rounded-full transition-all ${
                  step >= 2 ? 'bg-white shadow-xs' : 'bg-white/30'
                }`}
              />
              <div
                className={`h-2 rounded-full transition-all ${
                  step >= 3 ? 'bg-white shadow-xs' : 'bg-white/30'
                }`}
              />
            </div>
          )}
        </div>

        {/* Formulario Dinámico por Pasos */}
        <div className="p-5 sm:p-7">
          {errorMsg && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-center gap-2 animate-shake">
              <span className="font-bold">Error:</span> {errorMsg}
            </div>
          )}

          {/* PASO 1: INMUEBLE */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">
                    Nombre o Identificador del Inmueble *
                  </label>
                  <div className="relative">
                    <Building2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      type="text"
                      value={formData.propertyName}
                      onChange={(e) => setFormData({ ...formData, propertyName: e.target.value })}
                      placeholder="Ej: Apartamento 302 Edificio Los Sauces"
                      className="w-full pl-10 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-medium focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">
                    Tipo de Inmueble
                  </label>
                  <select
                    value={formData.propertyType}
                    onChange={(e) => setFormData({ ...formData, propertyType: e.target.value as any })}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-medium focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  >
                    <option value="Inmueble">Vivienda Urbana / Apartamento / Casa</option>
                    <option value="Otro">Local Comercial / Oficina</option>
                    <option value="Vehículo">Parqueadero / Garaje</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">
                    Número de Unidad / Apto
                  </label>
                  <input
                    type="text"
                    value={formData.unitNumber}
                    onChange={(e) => setFormData({ ...formData, unitNumber: e.target.value })}
                    placeholder="Ej: 302 o Local 1"
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-medium focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">
                    Dirección Completa *
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      type="text"
                      value={formData.address}
                      onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                      placeholder="Ej: Cra 15 # 85-40"
                      className="w-full pl-10 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-medium focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">
                    Ciudad / Municipio
                  </label>
                  <input
                    type="text"
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                    placeholder="Ej: Bogotá, Medellín, Cali"
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-medium focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">
                    Canon de Arrendamiento Mensual (COP) *
                  </label>
                  <div className="relative">
                    <DollarSign className="w-4 h-4 text-emerald-600 absolute left-3.5 top-3" />
                    <input
                      type="text"
                      inputMode="numeric"
                      value={formData.monthlyRent === 0 ? '' : formData.monthlyRent}
                      onChange={(e) => {
                        const clean = e.target.value.replace(/\D/g, '');
                        setFormData({ ...formData, monthlyRent: clean ? parseInt(clean, 10) : 0 });
                      }}
                      placeholder="Ej: 1800000"
                      className="w-full pl-10 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-base font-bold text-emerald-700 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Equivale a: <span className="font-semibold text-slate-800">{formatCOP(formData.monthlyRent || 0)}</span> / mes
                  </p>
                </div>
              </div>

              {/* Servicios compartidos switch */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-slate-800">¿Comparte servicios públicos con otra unidad?</p>
                  <p className="text-[11px] text-slate-500">Permite prorratear recibos de agua, luz o gas automáticamente</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.hasSharedServices}
                    onChange={(e) => setFormData({ ...formData, hasSharedServices: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                </label>
              </div>
            </div>
          )}

          {/* PASO 2: INQUILINO */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">
                    Nombre Completo del Inquilino / Empresa *
                  </label>
                  <div className="relative">
                    <Users className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      type="text"
                      value={formData.tenantName}
                      onChange={(e) => setFormData({ ...formData, tenantName: e.target.value })}
                      placeholder="Ej: Carlos Andrés Mendoza Ospina"
                      className="w-full pl-10 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-medium focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">
                    Tipo de Documento
                  </label>
                  <select
                    value={formData.tenantDocType}
                    onChange={(e) => setFormData({ ...formData, tenantDocType: e.target.value as any })}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-medium focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  >
                    <option value="CC">Cédula de Ciudadanía (CC)</option>
                    <option value="CE">Cédula de Extranjería (CE)</option>
                    <option value="NIT">NIT Empresa</option>
                    <option value="Pasaporte">Pasaporte</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">
                    Número de Documento *
                  </label>
                  <input
                    type="text"
                    value={formData.tenantDocNumber}
                    onChange={(e) => setFormData({ ...formData, tenantDocNumber: e.target.value })}
                    placeholder="Ej: 1020345678"
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-medium focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">
                    Teléfono Móvil / WhatsApp *
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      type="tel"
                      value={formData.tenantPhone}
                      onChange={(e) => setFormData({ ...formData, tenantPhone: e.target.value })}
                      placeholder="Ej: 3001234567"
                      className="w-full pl-10 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-medium focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    />
                  </div>
                  <span className="text-[10px] text-blue-600 font-medium">
                    Canal directo para avisos Ley 2300 de 2023
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">
                    Correo Electrónico
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      type="email"
                      value={formData.tenantEmail}
                      onChange={(e) => setFormData({ ...formData, tenantEmail: e.target.value })}
                      placeholder="Ej: carlos.mendoza@email.com"
                      className="w-full pl-10 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-medium focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    />
                  </div>
                  <span className="text-[10px] text-slate-500">
                    Para envío de contrato firmado y recibos
                  </span>
                </div>
              </div>

              {/* Habeas data compliance */}
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-2xl flex items-start gap-3">
                <input
                  type="checkbox"
                  id="wizardHabeas"
                  checked={formData.habeasDataAccepted}
                  onChange={(e) => setFormData({ ...formData, habeasDataAccepted: e.target.checked })}
                  className="mt-1 w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                />
                <label htmlFor="wizardHabeas" className="text-xs text-blue-900 leading-relaxed cursor-pointer">
                  <span className="font-bold">Autorización Habeas Data (Ley 1581 de 2012):</span> El arrendatario autoriza el tratamiento de sus datos personales para la ejecución del contrato y envío de recordatorios de pago dentro de los límites de la Ley 2300.
                </label>
              </div>
            </div>
          )}

          {/* PASO 3: CONTRATO Y COBRO */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-black">
                    <FileSignature className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-emerald-950">Contrato de Arrendamiento Norma Minerva</p>
                    <p className="text-[11px] text-emerald-700">Ajustado al régimen de vivienda urbana de Colombia (Ley 820 de 2003)</p>
                  </div>
                </div>
                <span className="px-2.5 py-1 bg-emerald-200 text-emerald-900 text-[10px] font-bold rounded-lg uppercase tracking-wide">
                  Minerva PDF
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">
                    Fecha de Inicio
                  </label>
                  <div className="relative">
                    <Calendar className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      type="date"
                      value={formData.startDate}
                      onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                      className="w-full pl-10 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">
                    Día Límite de Pago
                  </label>
                  <select
                    value={formData.payDueDay}
                    onChange={(e) => setFormData({ ...formData, payDueDay: parseInt(e.target.value, 10) })}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  >
                    <option value={1}>Día 1 de cada mes</option>
                    <option value={5}>Día 5 de cada mes (Habitual)</option>
                    <option value={10}>Día 10 de cada mes</option>
                    <option value={15}>Día 15 de cada mes</option>
                    <option value={20}>Día 20 de cada mes</option>
                    <option value={28}>Día 28 de cada mes</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">
                    Duración (Meses)
                  </label>
                  <select
                    value={formData.durationMonths}
                    onChange={(e) => setFormData({ ...formData, durationMonths: parseInt(e.target.value, 10) })}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  >
                    <option value={6}>6 Meses</option>
                    <option value={12}>12 Meses (Estándar)</option>
                    <option value={24}>24 Meses</option>
                    <option value={36}>36 Meses</option>
                  </select>
                </div>
              </div>

              {/* Cláusulas automáticas */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                <p className="text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-blue-600" />
                  Cláusulas legales automáticas incluidas:
                </p>
                <ul className="text-[11px] text-slate-600 space-y-1 list-disc list-inside">
                  <li>Incremento de canon indexado al IPC certificado por el DANE (Art. 20 Ley 820/2003).</li>
                  <li>Pago mensual anticipado dentro de los primeros días estipulados.</li>
                  <li>Notificaciones y cobranza legal bajo límites de la Ley 2300 de 2023.</li>
                </ul>
              </div>

              {/* Switch primera factura */}
              <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-2xl flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-blue-950">Generar Cuenta de Cobro del Mes Actual</p>
                  <p className="text-[11px] text-blue-700">
                    Crea la cuenta de cobro pendiente por <span className="font-bold">{formatCOP(formData.monthlyRent)}</span> para control de cartera
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.generateFirstBill}
                    onChange={(e) => setFormData({ ...formData, generateFirstBill: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                </label>
              </div>
            </div>
          )}

          {/* PASO 4: ÉXITO */}
          {step === 4 && (
            <div className="text-center py-4 space-y-4">
              <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-inner animate-bounce">
                <BadgeCheck className="w-10 h-10" />
              </div>

              <div>
                <h3 className="text-xl font-black text-slate-900">¡Tu Arriendo está en Marcha!</h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-md mx-auto">
                  Hemos registrado el inmueble, vinculado al inquilino, expedido el contrato legal tipo Minerva y configurado el control financiero.
                </p>
              </div>

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl text-left max-w-md mx-auto space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">Inmueble:</span>
                  <span className="font-bold text-slate-800">{formData.propertyName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">Inquilino:</span>
                  <span className="font-bold text-slate-800">{formData.tenantName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">Canon Mensual:</span>
                  <span className="font-bold text-emerald-700">{formatCOP(formData.monthlyRent)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">Día de Pago:</span>
                  <span className="font-bold text-slate-800">Día {formData.payDueDay} de cada mes</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">Contrato Legal:</span>
                  <span className="font-bold text-blue-700">Minerva Oficial (Activo)</span>
                </div>
              </div>

              <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
                {onNavigateToContracts && (
                  <button
                    onClick={() => {
                      onClose();
                      onNavigateToContracts();
                    }}
                    className="w-full sm:w-auto px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-1.5"
                  >
                    <FileText className="w-4 h-4" />
                    Descargar Contrato Minerva (PDF)
                  </button>
                )}
                <button
                  onClick={onClose}
                  className="w-full sm:w-auto px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-all shadow-sm"
                >
                  Ir al Tablero Principal
                </button>
              </div>
            </div>
          )}

          {/* Botones de Navegación del Asistente */}
          {step < 4 && (
            <div className="mt-7 pt-4 border-t border-slate-200 flex items-center justify-between">
              {step > 1 ? (
                <button
                  onClick={() => {
                    setErrorMsg('');
                    setStep((prev) => (prev - 1) as any);
                  }}
                  className="flex items-center gap-1.5 px-4 py-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl text-xs font-bold transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Atrás
                </button>
              ) : (
                <button
                  onClick={onClose}
                  className="px-4 py-2 text-slate-400 hover:text-slate-600 rounded-xl text-xs font-semibold"
                >
                  Configurar después
                </button>
              )}

              {step < 3 ? (
                <button
                  onClick={handleNext}
                  className="flex items-center gap-1.5 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md hover:shadow-lg transition-all"
                >
                  Siguiente
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  onClick={handleFinish}
                  disabled={isSubmitting}
                  className="flex items-center gap-2 px-7 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black shadow-md hover:shadow-lg transition-all disabled:opacity-50"
                >
                  {isSubmitting ? (
                    'Registrando todo...'
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 text-amber-300" />
                      ¡Poner en Marcha mi Arriendo!
                    </>
                  )}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
