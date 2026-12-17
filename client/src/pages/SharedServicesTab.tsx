import React, { useState } from 'react';
import {
  Droplets,
  Plus,
  Zap,
  Flame,
  Wifi,
  Users,
  CheckCircle2,
  Calculator,
  Check,
  Split
} from 'lucide-react';
import { formatCOP } from '../utils/colombianLaw';
import type { LocalSharedService, LocalProperty, LocalTenant } from '../db/index';

interface SharedServicesTabProps {
  sharedServices: LocalSharedService[];
  properties: LocalProperty[];
  currentTenant: LocalTenant;
  onAddSharedService: (service: Omit<LocalSharedService, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onMarkUnitPaid: (serviceId: string, unitIndex: number) => Promise<void>;
}

export const SharedServicesTab: React.FC<SharedServicesTabProps> = ({
  sharedServices,
  properties,
  currentTenant,
  onAddSharedService,
  onMarkUnitPaid
}) => {
  const [showModal, setShowModal] = useState(false);

  // Formulario de liquidación
  const [propertyId, setPropertyId] = useState('');
  const [serviceName, setServiceName] = useState('Agua');
  const [billPeriod, setBillPeriod] = useState('2026-09');
  const [totalAmount, setTotalAmount] = useState<number | ''>(250000);
  const [prorateMethod, setProrateMethod] = useState<'Por cabezas' | 'Por contador interno' | 'Partes iguales'>('Por cabezas');

  // Unidades a prorratear
  const [unit1Name, setUnit1Name] = useState('Apto 1');
  const [unit1Factor, setUnit1Factor] = useState<number | ''>(2);
  const [unit2Name, setUnit2Name] = useState('Apto 2');
  const [unit2Factor, setUnit2Factor] = useState<number | ''>(3);

  const calculateProrate = () => {
    const numTotal = Number(totalAmount) || 0;
    const f1 = Number(unit1Factor) || 0;
    const f2 = Number(unit2Factor) || 0;
    const sumFactors = f1 + f2;
    if (sumFactors <= 0 || numTotal <= 0) return [{ amount: 0 }, { amount: 0 }];

    if (prorateMethod === 'Partes iguales') {
      const half = Math.round(numTotal / 2);
      return [{ amount: half }, { amount: numTotal - half }];
    }

    const u1 = Math.round((numTotal * f1) / sumFactors);
    const u2 = numTotal - u1;
    return [{ amount: u1 }, { amount: u2 }];
  };

  const prorated = calculateProrate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numTotal = Number(totalAmount);
    if (!propertyId || !numTotal || numTotal <= 0) return;

    await onAddSharedService({
      tenantId: currentTenant.id,
      propertyId,
      serviceName,
      billPeriod,
      totalAmount: Number(totalAmount),
      prorateMethod,
      units: [
        {
          unitName: unit1Name,
          factor: Number(unit1Factor),
          calculatedAmount: prorated[0].amount,
          isPaid: false
        },
        {
          unitName: unit2Name,
          factor: Number(unit2Factor),
          calculatedAmount: prorated[1].amount,
          isPaid: false
        }
      ]
    });

    setShowModal(false);
  };

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Cabecera */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">Servicios Públicos Compartidos</h1>
          <p className="text-sm text-slate-500">Prorrateo por personas (cabezas), contador interno o partes iguales</p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-xs transition-colors"
        >
          <Plus className="w-4 h-4" />
          Liquidar Factura Compartida
        </button>
      </div>

      {/* Lista de Servicios Liquidados */}
      <div className="space-y-4">
        {sharedServices.map((s) => {
          const prop = properties.find(p => p.id === s.propertyId);
          const isAgua = s.serviceName.includes('Agua');
          const isLuz = s.serviceName.includes('Energía') || s.serviceName.includes('Luz');
          const isGas = s.serviceName.includes('Gas');
          const Icon = isAgua ? Droplets : isLuz ? Zap : isGas ? Flame : Wifi;

          return (
            <div key={s.id} className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2.5">
                  <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">{s.serviceName}</h3>
                    <p className="text-xs text-slate-500">
                      {prop?.name} • Periodo {s.billPeriod} • Prorrateo: <span className="font-semibold text-slate-700">{s.prorateMethod}</span>
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xs text-slate-400 font-medium">Factura Total</p>
                  <p className="text-base font-black text-slate-900">{formatCOP(s.totalAmount)}</p>
                </div>
              </div>

              {/* Detalle por unidad/apartamento */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-100">
                {s.units.map((u, idx) => (
                  <div
                    key={idx}
                    className={`p-3.5 rounded-xl border flex items-center justify-between ${
                      u.isPaid ? 'bg-emerald-50/60 border-emerald-200' : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div>
                      <p className="text-xs font-bold text-slate-800">{u.unitName}</p>
                      <p className="text-[11px] text-slate-500">
                        Factor: {u.factor} {s.prorateMethod === 'Por cabezas' ? 'personas' : 'pts'}
                      </p>
                      <p className="text-sm font-black text-blue-700 mt-1">
                        {formatCOP(u.calculatedAmount)}
                      </p>
                    </div>

                    <div>
                      {u.isPaid ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 text-xs font-bold bg-emerald-100 px-2 py-1 rounded-md">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Pagado
                        </span>
                      ) : (
                        <button
                          onClick={() => onMarkUnitPaid(s.id, idx)}
                          className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors"
                        >
                          Marcar Pago
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal Liquidar Factura */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200">
            <h2 className="text-lg font-bold text-slate-900 mb-1">Liquidar Factura de Servicio</h2>
            <p className="text-xs text-slate-500 mb-4">Prorrateo exacto según consumo o habitantes</p>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Inmueble Principal *</label>
                <select
                  required
                  value={propertyId}
                  onChange={(e) => setPropertyId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
                >
                  <option value="">Seleccione inmueble...</option>
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Servicio *</label>
                  <select
                    value={serviceName}
                    onChange={(e) => setServiceName(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
                  >
                    <option value="Acueducto y Alcantarillado (Agua)">Agua</option>
                    <option value="Energía Eléctrica (Luz)">Energía Eléctrica</option>
                    <option value="Gas Natural">Gas Natural</option>
                    <option value="Internet / Telecomunicaciones">Internet</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Periodo (Año-Mes) *</label>
                  <input
                    type="month"
                    value={billPeriod}
                    onChange={(e) => setBillPeriod(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Valor Total Factura (COP) *</label>
                  <input
                    type="number"
                    min={1000}
                    step={1000}
                    placeholder="0"
                    value={totalAmount}
                    onChange={(e) => {
                      const v = e.target.value;
                      setTotalAmount(v === '' ? '' : Number(v));
                    }}
                    onFocus={(e) => e.target.select()}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Método de Prorrateo *</label>
                  <select
                    value={prorateMethod}
                    onChange={(e) => setProrateMethod(e.target.value as any)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
                  >
                    <option value="Por cabezas">Por cabezas (Habitantes)</option>
                    <option value="Por contador interno">Por contador interno</option>
                    <option value="Partes iguales">Partes iguales</option>
                  </select>
                </div>
              </div>

              {/* Previsualización del Prorrateo */}
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                <p className="text-xs font-bold text-slate-700 flex items-center gap-1">
                  <Split className="w-3.5 h-3.5 text-blue-600" /> Distribución de Unidades
                </p>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <input
                      type="text"
                      value={unit1Name}
                      onChange={(e) => setUnit1Name(e.target.value)}
                      className="w-full px-2 py-1 border rounded bg-white mb-1"
                    />
                    <div className="flex items-center gap-1">
                      <span className="text-slate-400 text-[10px]">Factor:</span>
                      <input
                        type="number"
                        min={1}
                        placeholder="1"
                        value={unit1Factor}
                        onChange={(e) => {
                          const v = e.target.value;
                          setUnit1Factor(v === '' ? '' : Number(v));
                        }}
                        onFocus={(e) => e.target.select()}
                        className="w-16 px-1 py-0.5 border rounded bg-white text-center"
                      />
                    </div>
                    <p className="font-bold text-blue-700 mt-1">{formatCOP(prorated[0].amount)}</p>
                  </div>

                  <div>
                    <input
                      type="text"
                      value={unit2Name}
                      onChange={(e) => setUnit2Name(e.target.value)}
                      className="w-full px-2 py-1 border rounded bg-white mb-1"
                    />
                    <div className="flex items-center gap-1">
                      <span className="text-slate-400 text-[10px]">Factor:</span>
                      <input
                        type="number"
                        min={1}
                        placeholder="1"
                        value={unit2Factor}
                        onChange={(e) => {
                          const v = e.target.value;
                          setUnit2Factor(v === '' ? '' : Number(v));
                        }}
                        onFocus={(e) => e.target.select()}
                        className="w-16 px-1 py-0.5 border rounded bg-white text-center"
                      />
                    </div>
                    <p className="font-bold text-blue-700 mt-1">{formatCOP(prorated[1].amount)}</p>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-xs transition-colors"
                >
                  Registrar Liquidación
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
