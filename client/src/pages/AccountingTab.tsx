import React, { useState } from 'react';
import {
  Calculator,
  Plus,
  ArrowUpRight,
  ArrowDownLeft,
  Calendar,
  Filter,
  Paperclip,
  FileText
} from 'lucide-react';
import { formatCOP } from '../utils/colombianLaw';
import type { LocalAccounting, LocalProperty, LocalTenant } from '../db/index';

interface AccountingTabProps {
  accounting: LocalAccounting[];
  properties: LocalProperty[];
  currentTenant: LocalTenant;
  onAddEntry: (entry: Omit<LocalAccounting, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
}

export const AccountingTab: React.FC<AccountingTabProps> = ({
  accounting,
  properties,
  currentTenant,
  onAddEntry
}) => {
  const [showModal, setShowModal] = useState(false);
  const [filterProperty, setFilterProperty] = useState<string>('todos');

  // Formulario
  const [type, setType] = useState<'Ingreso' | 'Gasto'>('Ingreso');
  const [propertyId, setPropertyId] = useState('');
  const [category, setCategory] = useState('Canon Arrendamiento');
  const [amount, setAmount] = useState<number | ''>('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [description, setDescription] = useState('');

  const filteredEntries = accounting.filter((entry) => {
    if (filterProperty === 'todos') return true;
    return entry.propertyId === filterProperty;
  });

  const totalIngresos = filteredEntries
    .filter(e => e.type === 'Ingreso')
    .reduce((sum, e) => sum + e.amount, 0);

  const totalGastos = filteredEntries
    .filter(e => e.type === 'Gasto')
    .reduce((sum, e) => sum + e.amount, 0);

  const netIncome = totalIngresos - totalGastos;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = Number(amount);
    if (!numAmount || numAmount <= 0 || !description.trim()) return;

    await onAddEntry({
      tenantId: currentTenant.id,
      propertyId: propertyId || undefined,
      type,
      category,
      amount: numAmount,
      date,
      description: description.trim()
    });

    setShowModal(false);
    setAmount('');
    setDescription('');
  };

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Cabecera */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">Módulo Contable</h1>
          <p className="text-sm text-slate-500">Control de ingresos, gastos operativos y estado de resultados</p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-xs transition-colors"
        >
          <Plus className="w-4 h-4" />
          Registrar Movimiento
        </button>
      </div>

      {/* Resumen Financiero */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-medium">Ingresos Totales</span>
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg">
              <ArrowUpRight className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-900">{formatCOP(totalIngresos)}</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-medium">Gastos Totales</span>
            <div className="p-2 bg-red-50 text-red-600 rounded-lg">
              <ArrowDownLeft className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-red-600">{formatCOP(totalGastos)}</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-medium">Utilidad Neta (Balance)</span>
            <div className={`p-2 rounded-lg ${netIncome >= 0 ? 'bg-blue-50 text-blue-600' : 'bg-red-50 text-red-600'}`}>
              <Calculator className="w-4 h-4" />
            </div>
          </div>
          <p className={`text-2xl font-black ${netIncome >= 0 ? 'text-blue-700' : 'text-red-600'}`}>
            {formatCOP(netIncome)}
          </p>
        </div>
      </div>

      {/* Filtro por Inmueble */}
      <div className="flex items-center gap-2 text-xs">
        <span className="font-semibold text-slate-500">Filtrar por:</span>
        <select
          value={filterProperty}
          onChange={(e) => setFilterProperty(e.target.value)}
          className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-medium text-slate-700"
        >
          <option value="todos">Todos los inmuebles (Consolidado)</option>
          {properties.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
      </div>

      {/* Tabla de Movimientos */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="divide-y divide-slate-100">
          {filteredEntries.map((m) => {
            const isIngreso = m.type === 'Ingreso';
            const prop = properties.find(p => p.id === m.propertyId);

            return (
              <div key={m.id} className="p-4 sm:px-5 flex items-center justify-between hover:bg-slate-50/70 transition-colors">
                <div className="flex items-center gap-3">
                  <div className={`p-2.5 rounded-xl ${isIngreso ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'}`}>
                    {isIngreso ? <ArrowUpRight className="w-4 h-4" /> : <ArrowDownLeft className="w-4 h-4" />}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-800">{m.category}</span>
                      {prop && <span className="text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">{prop.name}</span>}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{m.description} • {m.date}</p>
                  </div>
                </div>

                <div className="text-right">
                  <span className={`text-sm font-black ${isIngreso ? 'text-emerald-700' : 'text-red-600'}`}>
                    {isIngreso ? '+' : '-'}{formatCOP(m.amount)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Modal Nuevo Movimiento */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200">
            <h2 className="text-lg font-bold text-slate-900 mb-1">Registrar Movimiento Contable</h2>
            <p className="text-xs text-slate-500 mb-4">Ingreso o gasto asociado a un inmueble o administración general</p>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setType('Ingreso');
                    setCategory('Canon Arrendamiento');
                  }}
                  className={`py-2 rounded-xl text-xs font-bold transition-colors ${
                    type === 'Ingreso'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  + Ingreso
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setType('Gasto');
                    setCategory('Mantenimiento y Reparación');
                  }}
                  className={`py-2 rounded-xl text-xs font-bold transition-colors ${
                    type === 'Gasto'
                      ? 'bg-red-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  - Gasto
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Inmueble (Opcional)</label>
                <select
                  value={propertyId}
                  onChange={(e) => setPropertyId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
                >
                  <option value="">Gasto General de Administración</option>
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Categoría</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
                  >
                    {type === 'Ingreso' ? (
                      <>
                        <option value="Canon Arrendamiento">Canon Arrendamiento</option>
                        <option value="Cuota Administración">Cuota Administración</option>
                        <option value="Reembolso Servicios">Reembolso Servicios</option>
                        <option value="Otros Ingresos">Otros Ingresos</option>
                      </>
                    ) : (
                      <>
                        <option value="Mantenimiento y Reparación">Mantenimiento y Reparación</option>
                        <option value="Administración Edificio">Administración Edificio</option>
                        <option value="Impuesto Predial">Impuesto Predial</option>
                        <option value="Seguros / Pólizas">Seguros / Pólizas</option>
                        <option value="Comisiones">Comisiones</option>
                        <option value="Otros Gastos">Otros Gastos</option>
                      </>
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Monto (COP) *</label>
                  <input
                    type="number"
                    min={100}
                    step={500}
                    required
                    placeholder="0"
                    value={amount}
                    onChange={(e) => {
                      const v = e.target.value;
                      setAmount(v === '' ? '' : Number(v));
                    }}
                    onFocus={(e) => e.target.select()}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Fecha *</label>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Descripción / Detalle *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Pintura de muros internos y cambio de bombillos"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                />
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
                  Guardar Movimiento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
