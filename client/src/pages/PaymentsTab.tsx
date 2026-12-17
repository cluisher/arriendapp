import React, { useState } from 'react';
import {
  DollarSign,
  Plus,
  CheckCircle2,
  Clock,
  AlertTriangle,
  CreditCard,
  History,
  Calendar
} from 'lucide-react';
import { formatCOP } from '../utils/colombianLaw';
import type { LocalPayment, LocalProperty, LocalContract, PaymentInstallment } from '../db/index';

interface PaymentsTabProps {
  payments: LocalPayment[];
  properties: LocalProperty[];
  contracts: LocalContract[];
  onAddPaymentRecord: (record: Omit<LocalPayment, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onRegisterInstallment: (paymentId: string, installment: PaymentInstallment) => Promise<void>;
}

export const PaymentsTab: React.FC<PaymentsTabProps> = ({
  payments,
  properties,
  contracts,
  onAddPaymentRecord,
  onRegisterInstallment
}) => {
  const [showInstallmentModal, setShowInstallmentModal] = useState(false);
  const [selectedPayment, setSelectedPayment] = useState<LocalPayment | null>(null);

  // Formulario de Abono
  const [amount, setAmount] = useState<number | ''>('');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split('T')[0]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentInstallment['paymentMethod']>('Transferencia');
  const [notes, setNotes] = useState('');

  const handleOpenInstallment = (payment: LocalPayment) => {
    setSelectedPayment(payment);
    const pending = Math.max(0, payment.dueAmount - payment.paidAmount);
    setAmount(pending > 0 ? pending : '');
    setShowInstallmentModal(true);
  };

  const handleSaveInstallment = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!selectedPayment || !numericAmount || numericAmount <= 0) return;

    const installment: PaymentInstallment = {
      id: 'inst_' + Math.random().toString(36).substring(2, 9),
      amount: numericAmount,
      paymentDate,
      paymentMethod,
      notes: notes.trim() || undefined
    };

    await onRegisterInstallment(selectedPayment.id, installment);
    setShowInstallmentModal(false);
    setSelectedPayment(null);
    setNotes('');
  };

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Cabecera */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">Registro de Pagos y Abonos</h1>
          <p className="text-sm text-slate-500">Control mensual tipo cuenta corriente con semaforización de cartera</p>
        </div>
      </div>

      {/* Lista de Pagos */}
      <div className="space-y-4">
        {payments.map((p) => {
          const prop = properties.find(pr => pr.id === p.propertyId);
          const isPaid = p.status === 'Pagado';
          const isPartial = p.status === 'Parcial';
          const isOverdue = p.status === 'Vencido' || p.status === 'Pendiente';
          const pendingBalance = Math.max(0, p.dueAmount - p.paidAmount);

          return (
            <div
              key={p.id}
              className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs hover:border-slate-300 transition-all"
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-1.5">
                    <span
                      className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                        isPaid ? 'badge-paid' : isPartial ? 'badge-partial' : 'badge-overdue'
                      }`}
                    >
                      {p.status}
                    </span>
                    <span className="text-xs font-semibold text-slate-500">
                      Periodo: {p.periodYearMonth}
                    </span>
                    <span className="text-xs text-slate-400">• Vence: {p.dueDate}</span>
                  </div>

                  <h3 className="text-base font-bold text-slate-900">{prop?.name}</h3>

                  <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-1 text-xs text-slate-600">
                    <p>Total Canon: <strong className="text-slate-900">{formatCOP(p.dueAmount)}</strong></p>
                    <p>Total Abonado: <strong className="text-emerald-700 font-bold">{formatCOP(p.paidAmount)}</strong></p>
                    {pendingBalance > 0 && (
                      <p>Saldo Pendiente: <strong className="text-red-600 font-bold">{formatCOP(pendingBalance)}</strong></p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {!isPaid && (
                    <button
                      onClick={() => handleOpenInstallment(p)}
                      className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-colors"
                    >
                      <DollarSign className="w-3.5 h-3.5" />
                      Registrar Abono
                    </button>
                  )}
                </div>
              </div>

              {/* Histórico de Abonos */}
              {p.installments && p.installments.length > 0 && (
                <div className="mt-4 pt-3 border-t border-slate-100">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2 flex items-center gap-1">
                    <History className="w-3 h-3" /> Historial de Abonos Recibidos
                  </p>
                  <div className="space-y-1.5">
                    {p.installments.map((inst) => (
                      <div
                        key={inst.id}
                        className="flex items-center justify-between text-xs bg-slate-50 px-3 py-1.5 rounded-lg text-slate-600"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-800">{formatCOP(inst.amount)}</span>
                          <span className="text-slate-400">•</span>
                          <span>{inst.paymentDate}</span>
                          <span className="text-[10px] bg-slate-200/80 px-1.5 py-0.5 rounded font-medium">
                            {inst.paymentMethod}
                          </span>
                        </div>
                        {inst.notes && <span className="text-slate-400 italic truncate max-w-xs">{inst.notes}</span>}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Modal Registrar Abono */}
      {showInstallmentModal && selectedPayment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200">
            <h2 className="text-lg font-bold text-slate-900 mb-1">Registrar Abono de Arriendo</h2>
            <p className="text-xs text-slate-500 mb-4">
              Periodo {selectedPayment.periodYearMonth} — Saldo pendiente: {formatCOP(selectedPayment.dueAmount - selectedPayment.paidAmount)}
            </p>

            <form onSubmit={handleSaveInstallment} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Monto del Abono (COP) *</label>
                <input
                  type="number"
                  required
                  min={1000}
                  placeholder="0"
                  value={amount}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '') {
                      setAmount('');
                    } else {
                      const n = Number(val);
                      setAmount(isNaN(n) ? '' : n);
                    }
                  }}
                  onFocus={(e) => e.target.select()}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 font-bold text-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Fecha de Pago *</label>
                  <input
                    type="date"
                    required
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Medio de Pago *</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as any)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
                  >
                    <option value="Transferencia">Transferencia Bancaria</option>
                    <option value="Nequi">Nequi</option>
                    <option value="Daviplata">Daviplata</option>
                    <option value="Efectivo">Efectivo</option>
                    <option value="Otro">Otro medio</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Comentarios / Soporte</label>
                <input
                  type="text"
                  placeholder="Ej: Comprobante no. 09384729"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowInstallmentModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition-colors"
                >
                  Confirmar Abono
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
