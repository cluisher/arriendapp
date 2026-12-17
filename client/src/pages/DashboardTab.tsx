import React from 'react';
import {
  Building2,
  Users,
  AlertTriangle,
  TrendingUp,
  Clock,
  Calendar,
  ChevronRight,
  Sparkles
} from 'lucide-react';
import { formatCOP } from '../utils/colombianLaw';
import type { LocalProperty, LocalContract, LocalPayment, LocalTenantContact } from '../db/index';

interface DashboardTabProps {
  properties: LocalProperty[];
  contracts: LocalContract[];
  payments: LocalPayment[];
  tenantContacts: LocalTenantContact[];
  onNavigate: (tab: any) => void;
  onOpenQuickStart?: () => void;
}

export const DashboardTab: React.FC<DashboardTabProps> = ({
  properties,
  contracts,
  payments,
  tenantContacts,
  onNavigate,
  onOpenQuickStart
}) => {
  const currentMonth = '2026-09'; // Periodo activo

  // Cálculos de métricas
  const totalProperties = properties.length;
  const leasedProperties = properties.filter(p => p.status === 'Arrendado').length;
  const availableProperties = properties.filter(p => p.status === 'Disponible').length;
  const activeContracts = contracts.filter(c => c.status === 'Activo').length;

  const currentMonthPayments = payments.filter(p => p.periodYearMonth === currentMonth);
  const totalExpected = currentMonthPayments.reduce((sum, p) => sum + p.dueAmount, 0);
  const totalCollected = currentMonthPayments.reduce((sum, p) => sum + p.paidAmount, 0);
  const pendingAmount = Math.max(0, totalExpected - totalCollected);
  const collectionRate = totalExpected > 0 ? Math.round((totalCollected / totalExpected) * 100) : 100;

  // Cartera en mora
  const overduePayments = payments.filter(p => p.status === 'Vencido' || (p.status === 'Pendiente' && p.dueDate < '2026-09-05'));
  const totalOverdueDebt = overduePayments.reduce((sum, p) => sum + (p.dueAmount - p.paidAmount), 0);

  // Vencimiento de contratos próximos
  const upcomingContracts = contracts.filter(c => c.status === 'Activo');

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Título y Bienvenida */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">Tablero de Control</h1>
          <p className="text-sm text-slate-500">Resumen operativo y financiero para el periodo {currentMonth}</p>
        </div>
        <div className="flex items-center gap-2">
          {onOpenQuickStart && (
            <button
              onClick={onOpenQuickStart}
              className="px-3.5 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all flex items-center gap-1.5"
              title="Asistente guiado en 3 pasos: Inmueble + Inquilino + Contrato"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>Alta Rápida</span>
            </button>
          )}
          <button
            onClick={() => onNavigate('payments')}
            className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-xs transition-colors"
          >
            Registrar Pago
          </button>
          <button
            onClick={() => onNavigate('contracts')}
            className="px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl shadow-xs transition-colors"
          >
            Nuevo Contrato
          </button>
        </div>
      </div>

      {/* Banner de Bienvenida Onboarding para Usuario Nuevo */}
      {totalProperties === 0 && (
        <div className="p-5 sm:p-6 bg-gradient-to-r from-blue-700 via-indigo-600 to-blue-800 rounded-3xl text-white shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-5 animate-in fade-in">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-white text-[11px] font-black uppercase tracking-wider flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-amber-300" />
                Asistente de Inicio
              </span>
            </div>
            <h3 className="font-black text-lg sm:text-xl tracking-tight">¡Pon en marcha tu primer arriendo en 2 minutos!</h3>
            <p className="text-xs sm:text-sm text-blue-100 max-w-xl leading-relaxed mt-1">
              Con nuestro asistente en 3 simples pasos registras tu inmueble, vinculas a tu inquilino y generas tu contrato de ley Norma Minerva listo para descargar.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {onOpenQuickStart && (
              <button
                onClick={onOpenQuickStart}
                className="px-5 py-3 bg-white text-blue-800 hover:bg-blue-50 text-xs font-black rounded-2xl shadow-md hover:shadow-lg transition-all flex items-center gap-2"
              >
                <Sparkles className="w-4 h-4 text-amber-500" />
                Iniciar Asistente (3 Pasos)
              </button>
            )}
            <button
              onClick={() => onNavigate('properties')}
              className="px-4 py-3 bg-blue-800/60 hover:bg-blue-800 text-white text-xs font-semibold rounded-2xl border border-white/20 transition-all"
            >
              Manual
            </button>
          </div>
        </div>
      )}

      {/* Tarjetas de Métricas Principales (KPIs) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Recaudado del Mes */}
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-medium">Recaudado (Mes)</span>
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xl sm:text-2xl font-bold text-slate-900">{formatCOP(totalCollected)}</p>
          <div className="mt-2 flex items-center text-xs">
            <span className="text-emerald-700 font-semibold">{collectionRate}%</span>
            <span className="text-slate-400 ml-1.5">de {formatCOP(totalExpected)}</span>
          </div>
        </div>

        {/* Cartera Pendiente / Vencida */}
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-medium">Cartera Vencida</span>
            <div className="p-2 bg-red-50 text-red-600 rounded-lg">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xl sm:text-2xl font-bold text-red-600">{formatCOP(totalOverdueDebt || pendingAmount)}</p>
          <div className="mt-2 text-xs text-slate-500">
            {overduePayments.length} cánones por regularizar
          </div>
        </div>

        {/* Ocupación de Inmuebles */}
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-medium">Inmuebles / Bienes</span>
            <div className="p-2 bg-blue-50 text-blue-600 rounded-lg">
              <Building2 className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xl sm:text-2xl font-bold text-slate-900">{totalProperties}</p>
          <div className="mt-2 flex items-center gap-2 text-xs">
            <span className="text-blue-700 font-medium">{leasedProperties} arrendados</span>
            <span className="text-slate-300">•</span>
            <span className="text-emerald-600 font-medium">{availableProperties} libres</span>
          </div>
        </div>

        {/* Arrendatarios Activos */}
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-medium">Arrendatarios</span>
            <div className="p-2 bg-purple-50 text-purple-600 rounded-lg">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xl sm:text-2xl font-bold text-slate-900">{tenantContacts.length}</p>
          <div className="mt-2 text-xs text-purple-700 font-medium">
            {activeContracts} contratos vigentes
          </div>
        </div>
      </div>

      {/* Semáforo de Pagos del Mes (Módulo 2) */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">Estado de Pagos — {currentMonth}</h2>
            <p className="text-xs text-slate-500">Semáforo de cumplimiento por inmueble arrendado</p>
          </div>
          <button
            onClick={() => onNavigate('payments')}
            className="text-xs text-blue-600 hover:text-blue-700 font-semibold flex items-center gap-1"
          >
            Ver todos <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="divide-y divide-slate-100">
          {currentMonthPayments.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-sm">
              No hay registros de pago programados para este mes.
            </div>
          ) : (
            currentMonthPayments.map((p) => {
              const prop = properties.find(pr => pr.id === p.propertyId);
              const isPaid = p.status === 'Pagado';
              const isPartial = p.status === 'Parcial';
              const isOverdue = p.status === 'Vencido' || p.status === 'Pendiente';

              return (
                <div key={p.id} className="p-4 sm:px-5 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors">
                  <div className="flex items-center gap-3">
                    {/* Indicador Semáforo */}
                    <div
                      className={`w-3.5 h-3.5 rounded-full flex-shrink-0 ${
                        isPaid ? 'bg-emerald-500 ring-4 ring-emerald-100' :
                        isPartial ? 'bg-amber-400 ring-4 ring-amber-100' :
                        'bg-red-500 ring-4 ring-red-100'
                      }`}
                    />
                    <div>
                      <p className="text-sm font-semibold text-slate-800">
                        {prop?.name || 'Inmueble'}
                      </p>
                      <p className="text-xs text-slate-500">
                        Vence: {p.dueDate} {prop?.unitNumber ? `• Unidad ${prop.unitNumber}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="text-right">
                    <p className="text-sm font-bold text-slate-900">
                      {formatCOP(p.paidAmount)} <span className="text-xs font-normal text-slate-400">/ {formatCOP(p.dueAmount)}</span>
                    </p>
                    <span
                      className={`inline-block text-[11px] px-2 py-0.5 rounded-full font-semibold mt-0.5 ${
                        isPaid ? 'badge-paid' : isPartial ? 'badge-partial' : 'badge-overdue'
                      }`}
                    >
                      {p.status}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Próximos Vencimientos de Contratos (Ley 820 y preaviso) */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-blue-600" />
            <div>
              <h2 className="text-base font-bold text-slate-900">Vencimientos y Renovaciones</h2>
              <p className="text-xs text-slate-500">Alertas de preaviso de 3 meses conforme a la Ley 820 de 2003</p>
            </div>
          </div>
          <button
            onClick={() => onNavigate('contracts')}
            className="text-xs text-blue-600 font-semibold"
          >
            Gestionar Contratos
          </button>
        </div>

        <div className="space-y-3">
          {upcomingContracts.map((c) => {
            const prop = properties.find(p => p.id === c.propertyId);
            const tenant = tenantContacts.find(t => t.id === c.tenantContactId);

            return (
              <div key={c.id} className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                <div className="space-y-0.5">
                  <p className="font-semibold text-slate-800 text-sm">{prop?.name}</p>
                  <p className="text-slate-500">Arrendatario: <span className="font-medium text-slate-700">{tenant?.fullName}</span></p>
                  <p className="text-slate-400">Inicio: {c.startDate} • Plazo: {c.durationMonths} meses</p>
                </div>
                <div className="text-right">
                  <span className="inline-flex items-center gap-1 text-emerald-700 bg-emerald-100/80 px-2 py-1 rounded-md font-semibold">
                    <Clock className="w-3 h-3" />
                    Vigente
                  </span>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Canon: {formatCOP(c.monthlyRent)}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
