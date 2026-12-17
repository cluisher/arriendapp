// Sistema Unificado de Notificaciones y Alertas Arriendapp
// Reemplaza los diálogos nativos del navegador por un diseño moderno y consistente

export type NotificationType = 'success' | 'error' | 'warning' | 'info';

export interface ToastNotification {
  id: string;
  type: NotificationType;
  title?: string;
  message: string;
  duration?: number;
}

export interface ModalAlertOptions {
  id?: string;
  type?: NotificationType;
  title?: string;
  badge?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  isConfirm?: boolean;
  onConfirm?: () => void;
  onCancel?: () => void;
}

type ToastListener = (toasts: ToastNotification[]) => void;
type ModalListener = (modal: ModalAlertOptions | null) => void;

class NotificationManager {
  private toasts: ToastNotification[] = [];
  private toastListeners: Set<ToastListener> = new Set();

  private activeModal: ModalAlertOptions | null = null;
  private modalListeners: Set<ModalListener> = new Set();
  private isPolyfilled = false;

  constructor() {
    this.installAlertPolyfill();
  }

  // --- Suscripciones para React ---
  subscribeToasts(listener: ToastListener) {
    this.toastListeners.add(listener);
    listener(this.toasts);
    return () => this.toastListeners.delete(listener);
  }

  subscribeModal(listener: ModalListener) {
    this.modalListeners.add(listener);
    listener(this.activeModal);
    return () => this.modalListeners.delete(listener);
  }

  private notifyToasts() {
    this.toastListeners.forEach(l => l([...this.toasts]));
  }

  private notifyModal() {
    this.modalListeners.forEach(l => l(this.activeModal));
  }

  // --- Toasts Rápidos ---
  toast(message: string, type: NotificationType = 'info', title?: string, duration = 4000) {
    const id = 'toast_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
    const item: ToastNotification = { id, type, title, message, duration };
    
    // Máximo 4 toasts simultáneos
    if (this.toasts.length >= 4) {
      this.toasts.shift();
    }
    this.toasts.push(item);
    this.notifyToasts();

    if (duration > 0) {
      setTimeout(() => {
        this.dismissToast(id);
      }, duration);
    }
    return id;
  }

  dismissToast(id: string) {
    this.toasts = this.toasts.filter(t => t.id !== id);
    this.notifyToasts();
  }

  success(message: string, title?: string) {
    return this.toast(message, 'success', title || 'Operación Exitosa');
  }

  error(message: string, title?: string) {
    return this.toast(message, 'error', title || 'Error');
  }

  warning(message: string, title?: string) {
    return this.toast(message, 'warning', title || 'Atención');
  }

  info(message: string, title?: string) {
    return this.toast(message, 'info', title || 'Información');
  }

  // --- Modales Prominentes (Legal / Avisos / Confirmaciones) ---
  alert(messageOrOptions: string | ModalAlertOptions): Promise<void> {
    return new Promise((resolve) => {
      let options: ModalAlertOptions;

      if (typeof messageOrOptions === 'string') {
        const msg = messageOrOptions;
        let detectedType: NotificationType = 'info';
        let detectedTitle = 'Aviso de Arriendapp';
        let detectedBadge = 'Arriendapp';

        if (msg.includes('LEY 2300') || msg.includes('BLOQUEADO') || msg.includes('LÍMITE SEMANAL')) {
          detectedType = 'warning';
          detectedTitle = 'Notificación Legal - Ley 2300 de 2023';
          detectedBadge = 'Control Legal SIC';
        } else if (msg.includes('Error') || msg.includes('error') || msg.includes('inválido') || msg.includes('incorrecto')) {
          detectedType = 'error';
          detectedTitle = 'Atención Requerida';
          detectedBadge = 'Validación';
        } else if (msg.includes('¡') || msg.includes('éxito') || msg.includes('exitosamente') || msg.includes('despachado')) {
          detectedType = 'success';
          detectedTitle = '¡Acción Completada!';
          detectedBadge = 'Confirmado';
        }

        options = {
          message: msg,
          type: detectedType,
          title: detectedTitle,
          badge: detectedBadge,
          confirmText: 'Entendido'
        };
      } else {
        options = messageOrOptions;
      }

      this.activeModal = {
        ...options,
        onConfirm: () => {
          if (options.onConfirm) options.onConfirm();
          this.closeModal();
          resolve();
        }
      };
      this.notifyModal();
    });
  }

  confirm(options: {
    title?: string;
    badge?: string;
    message: string;
    type?: NotificationType;
    confirmText?: string;
    cancelText?: string;
  }): Promise<boolean> {
    return new Promise((resolve) => {
      this.activeModal = {
        ...options,
        isConfirm: true,
        type: options.type || 'warning',
        title: options.title || '¿Desea Continuar?',
        badge: options.badge || 'Confirmación Requerida',
        confirmText: options.confirmText || 'Sí, Continuar',
        cancelText: options.cancelText || 'Cancelar',
        onConfirm: () => {
          this.closeModal();
          resolve(true);
        },
        onCancel: () => {
          this.closeModal();
          resolve(false);
        }
      };
      this.notifyModal();
    });
  }

  closeModal() {
    this.activeModal = null;
    this.notifyModal();
  }

  // Polyfill seguro para capturar cualquier alert() nativo del navegador
  private installAlertPolyfill() {
    if (typeof window === 'undefined' || this.isPolyfilled) return;
    this.isPolyfilled = true;

    const originalAlert = window.alert;
    window.alert = (msg?: any) => {
      const text = String(msg ?? '');
      // Si el mensaje es informativo corto, toast; si es largo, legal o advertencia, modal
      if (text.includes('\n') || text.includes('LEY') || text.includes('Error') || text.length > 80) {
        this.alert(text);
      } else if (text.includes('¡') || text.includes('exitosamente') || text.includes('copiad')) {
        this.success(text);
      } else {
        this.alert(text);
      }
    };

    (window as any).__originalAlert = originalAlert;
  }
}

export const notify = new NotificationManager();
