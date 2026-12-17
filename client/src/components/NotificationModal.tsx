import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  AlertOctagon,
  Info,
  X,
  ShieldCheck,
  Building2,
  Scale
} from 'lucide-react';
import { notify, type ToastNotification, type ModalAlertOptions } from '../utils/notify';

export const NotificationContainer: React.FC = () => {
  const [toasts, setToasts] = useState<ToastNotification[]>([]);
  const [modal, setModal] = useState<ModalAlertOptions | null>(null);

  useEffect(() => {
    const unsubToasts = notify.subscribeToasts(setToasts);
    const unsubModal = notify.subscribeModal(setModal);
    return () => {
      unsubToasts();
      unsubModal();
    };
  }, []);

  return (
    <>
      {/* Toast Stack Flotante */}
      <div className="fixed top-5 right-5 z-[9998] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        {toasts.map((t) => {
          let icon = <Info className="w-5 h-5 text-blue-600 shrink-0" />;
          let borderClass = 'border-blue-200 bg-white/95';
          let accentBg = 'bg-blue-50';

          if (t.type === 'success') {
            icon = <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />;
            borderClass = 'border-emerald-200 bg-white/95';
            accentBg = 'bg-emerald-50';
          } else if (t.type === 'warning') {
            icon = <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />;
            borderClass = 'border-amber-200 bg-white/95';
            accentBg = 'bg-amber-50';
          } else if (t.type === 'error') {
            icon = <AlertOctagon className="w-5 h-5 text-rose-600 shrink-0" />;
            borderClass = 'border-rose-200 bg-white/95';
            accentBg = 'bg-rose-50';
          }

          return (
            <div
              key={t.id}
              className={`pointer-events-auto rounded-2xl shadow-xl border p-3.5 flex items-start gap-3 backdrop-blur-md transition-all duration-300 animate-in slide-in-from-top-2 fade-in ${borderClass}`}
            >
              <div className={`p-1.5 rounded-xl shrink-0 ${accentBg}`}>
                {icon}
              </div>
              <div className="flex-1 min-w-0 pt-0.5">
                {t.title && (
                  <h4 className="text-xs font-bold text-slate-900 leading-tight mb-0.5">
                    {t.title}
                  </h4>
                )}
                <p className="text-xs text-slate-600 font-medium leading-relaxed break-words whitespace-pre-line">
                  {t.message}
                </p>
              </div>
              <button
                onClick={() => notify.dismissToast(t.id)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Modal Dialog Prominente (Look and feel Arriendapp) */}
      {modal && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden transform transition-all animate-in zoom-in-95 duration-150">
            {/* Barra superior de acento */}
            <div
              className={`h-1.5 w-full ${
                modal.type === 'success'
                  ? 'bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-600'
                  : modal.type === 'error'
                  ? 'bg-gradient-to-r from-rose-500 via-red-500 to-rose-600'
                  : modal.type === 'warning'
                  ? 'bg-gradient-to-r from-amber-500 via-orange-400 to-amber-600'
                  : 'bg-gradient-to-r from-blue-600 via-indigo-500 to-blue-700'
              }`}
            />

            <div className="p-6 sm:p-7">
              {/* Encabezado con Icono y Badge */}
              <div className="flex items-start gap-4 mb-4">
                <div
                  className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border shadow-xs ${
                    modal.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-600'
                      : modal.type === 'error'
                      ? 'bg-rose-50 border-rose-200 text-rose-600'
                      : modal.type === 'warning'
                      ? 'bg-amber-50 border-amber-200 text-amber-600'
                      : 'bg-blue-50 border-blue-200 text-blue-600'
                  }`}
                >
                  {modal.type === 'success' && <CheckCircle2 className="w-6 h-6" />}
                  {modal.type === 'error' && <AlertOctagon className="w-6 h-6" />}
                  {modal.type === 'warning' && (
                    modal.message.includes('LEY 2300') ? <Scale className="w-6 h-6" /> : <AlertTriangle className="w-6 h-6" />
                  )}
                  {modal.type === 'info' && <Info className="w-6 h-6" />}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        modal.type === 'success'
                          ? 'bg-emerald-100/80 text-emerald-800'
                          : modal.type === 'error'
                          ? 'bg-rose-100/80 text-rose-800'
                          : modal.type === 'warning'
                          ? 'bg-amber-100/80 text-amber-800'
                          : 'bg-blue-100/80 text-blue-800'
                      }`}
                    >
                      {modal.badge || 'Arriendapp'}
                    </span>
                    <span className="text-[11px] text-slate-400 font-medium">Plataforma Inmobiliaria</span>
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
                    {modal.title || 'Aviso del Sistema'}
                  </h3>
                </div>

                <button
                  onClick={() => {
                    if (modal.onCancel) modal.onCancel();
                    else notify.closeModal();
                  }}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Contenido del Mensaje Formateado */}
              <div className="mt-3 space-y-2.5 max-h-[60vh] overflow-y-auto pr-1">
                {modal.message.split('\n\n').map((block, idx) => {
                  const trimmed = block.trim();
                  if (!trimmed) return null;

                  // Estilo destacado si menciona Ley o Prohibición
                  if (trimmed.startsWith('⛔') || trimmed.includes('LEY 2300') || trimmed.includes('LÍMITE SEMANAL')) {
                    return (
                      <div
                        key={idx}
                        className="p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200/80 text-xs font-semibold text-amber-900 leading-relaxed"
                      >
                        {trimmed}
                      </div>
                    );
                  }

                  return (
                    <p
                      key={idx}
                      className="text-xs sm:text-sm text-slate-600 font-medium leading-relaxed whitespace-pre-line"
                    >
                      {trimmed}
                    </p>
                  );
                })}
              </div>

              {/* Botones de Acción */}
              <div className="flex items-center justify-end gap-2.5 mt-6 pt-4 border-t border-slate-100">
                {modal.isConfirm && (
                  <button
                    type="button"
                    onClick={() => {
                      if (modal.onCancel) modal.onCancel();
                      else notify.closeModal();
                    }}
                    className="px-4 py-2.5 text-xs font-semibold rounded-xl text-slate-600 hover:bg-slate-100 transition-colors"
                  >
                    {modal.cancelText || 'Cancelar'}
                  </button>
                )}

                <button
                  type="button"
                  autoFocus
                  onClick={() => {
                    if (modal.onConfirm) modal.onConfirm();
                    else notify.closeModal();
                  }}
                  className={`px-5 py-2.5 text-xs font-semibold rounded-xl text-white shadow-xs transition-all ${
                    modal.type === 'success'
                      ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-500/20'
                      : modal.type === 'error'
                      ? 'bg-rose-600 hover:bg-rose-700 shadow-rose-500/20'
                      : modal.type === 'warning'
                      ? 'bg-amber-600 hover:bg-amber-700 shadow-amber-500/20'
                      : 'bg-blue-600 hover:bg-blue-700 shadow-blue-500/20'
                  }`}
                >
                  {modal.confirmText || (modal.isConfirm ? 'Confirmar' : 'Aceptar')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
