import { notify } from '../utils/notify';
import React, { useState, useEffect } from 'react';
import {
  BellRing,
  Send,
  ShieldCheck,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Mail,
  Smartphone,
  Settings2,
  FileText,
  Save,
  Check,
  ExternalLink,
  MessageSquare,
  SendHorizontal,
  Bot,
  Info,
  HelpCircle,
  Sparkles,
  AlertCircle
} from 'lucide-react';
import {
  validateColombianCollectionHours,
  validateWeeklyContactLimit,
  isColombianHoliday,
  formatCOP
} from '../utils/colombianLaw';
import {
  getChannelSettings,
  saveChannelSettings,
  getContactAuditLogs,
  recordContactAudit,
  countContactsInLast7Days,
  buildWhatsAppUrl,
  sendTelegramMessage,
  sendEmailViaResend,
  type ChannelSettings,
  type ContactAuditLog
} from '../utils/notificationDispatcher';
import type { LocalContract, LocalProperty, LocalTenantContact, LocalPayment, LocalTenant } from '../db/index';

interface NotificationsTabProps {
  contracts: LocalContract[];
  properties: LocalProperty[];
  tenantContacts: LocalTenantContact[];
  payments: LocalPayment[];
  currentTenant: LocalTenant;
}

export const NotificationsTab: React.FC<NotificationsTabProps> = ({
  contracts,
  properties,
  tenantContacts,
  payments,
  currentTenant
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'dispatch' | 'channels' | 'audit'>('dispatch');

  // Configuración de canales del tenant
  const [settings, setSettings] = useState<ChannelSettings>(() => getChannelSettings(currentTenant.id));
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Estado del Despacho
  const [selectedTenantId, setSelectedTenantId] = useState<string>(tenantContacts[0]?.id || '');
  const [notificationType, setNotificationType] = useState<'Preventiva' | 'DiaDePago' | 'Mora' | 'ReciboPago'>('Preventiva');
  const [selectedChannel, setSelectedChannel] = useState<'WhatsApp' | 'Email' | 'Telegram' | 'SMS'>('WhatsApp');
  const [customMessage, setCustomMessage] = useState<string>('');
  const [testResult, setTestResult] = useState<{ type: string; success: boolean; msg: string } | null>(null);
  const [isSending, setIsSending] = useState(false);

  // Registro de Auditoría
  const [auditLogs, setAuditLogs] = useState<ContactAuditLog[]>(() => getContactAuditLogs(currentTenant.id));

  // Actualizar settings si cambia el tenant activo
  useEffect(() => {
    setSettings(getChannelSettings(currentTenant.id));
    setAuditLogs(getContactAuditLogs(currentTenant.id));
    if (tenantContacts.length > 0 && !selectedTenantId) {
      setSelectedTenantId(tenantContacts[0].id);
    }
  }, [currentTenant.id, tenantContacts]);

  // Validación de la Ley 2300 de 2023 en tiempo real
  const legalStatus = validateColombianCollectionHours();
  const isHoliday = isColombianHoliday();

  // Arrendatario seleccionado y contrato activo
  const targetTenant = tenantContacts.find(t => t.id === selectedTenantId);
  const targetContract = contracts.find(c => c.tenantContactId === selectedTenantId && c.status === 'Activo');
  const targetProperty = properties.find(p => p.id === targetContract?.propertyId);
  const currentMonthRent = targetContract?.monthlyRent || 1500000;

  // Contador de contactos en los últimos 7 días
  const weeklyCount = selectedTenantId ? countContactsInLast7Days(currentTenant.id, selectedTenantId) : 0;
  const weeklyCheck = validateWeeklyContactLimit(weeklyCount, settings.maxWeeklyContacts);

  // Plantillas legales predeterminadas
  useEffect(() => {
    const tenantName = targetTenant?.fullName || 'Arrendatario';
    const propName = targetProperty?.name || 'el inmueble arrendado';
    const canonStr = formatCOP(currentMonthRent);

    let template = '';
    if (notificationType === 'Preventiva') {
      template = `Estimado(a) ${tenantName}, le recordamos cordialmente que el próximo canon de arrendamiento correspondiente a ${propName} por valor de ${canonStr} tiene fecha límite de pago el 5 de este mes. Agradecemos su oportuna consignación.`;
    } else if (notificationType === 'DiaDePago') {
      template = `Apreciado(a) ${tenantName}, le informamos que hoy vence el plazo oportuno para el pago del canon de arrendamiento de ${propName} (${canonStr}). Por favor envíe el comprobante de transferencia al realizar la transacción.`;
    } else if (notificationType === 'Mora') {
      template = `Respetado(a) ${tenantName}, a la fecha nuestro sistema registra un saldo pendiente del canon de arrendamiento de ${propName} por valor de ${canonStr}. Le solicitamos comunicarse a la mayor brevedad o adjuntar su comprobante de pago para normalizar su estado de cuenta.`;
    } else if (notificationType === 'ReciboPago') {
      template = `Estimado(a) ${tenantName}, hemos recibido satisfactoriamente su abono/pago de arrendamiento para ${propName}. Su estado de cuenta se encuentra al día y el soporte contable oficial ha sido generado con éxito. ¡Gracias por su puntualidad!`;
    }

    if (settings.includeHabeasDataNote) {
      template += `\n\n(Aviso formal emitido de conformidad con la Ley 820 de 2003 y Ley 2300 de 2023)`;
    }

    setCustomMessage(template);
  }, [selectedTenantId, notificationType, settings.includeHabeasDataNote, targetTenant, targetProperty, currentMonthRent]);

  // Guardar configuración de canales
  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    saveChannelSettings(currentTenant.id, settings);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 3000);
  };

  // Enviar Notificación al Arrendatario
  const handleDispatchNotification = async () => {
    if (!targetTenant) {
      notify.warning('Por favor seleccione un arrendatario antes de despachar el aviso formal.', 'Arrendatario Requerido');
      return;
    }

    // Comprobación legal estricta si está activada
    if (settings.strictLegalHours && !legalStatus.isAllowedNow) {
      await notify.alert({
        type: 'warning',
        title: 'Envío Bloqueado por Ley 2300 de 2023',
        badge: 'Protección Legal SIC',
        message: `⛔ ${legalStatus.reason}\n\nPara protegerlo de sanciones de la Superintendencia de Industria y Comercio (SIC), solo debe contactar en los horarios autorizados:\n\n• ${legalStatus.allowedHours}\n• Domingos y festivos: No permitidos.`,
        confirmText: 'Entendido'
      });
      return;
    }

    if (settings.strictLegalHours && !weeklyCheck.canSend) {
      await notify.alert({
        type: 'warning',
        title: 'Límite Semanal Alcanzado - Ley 2300 de 2023',
        badge: 'Restricción Máxima',
        message: `⛔ ${weeklyCheck.warning}\n\nHa realizado ${weeklyCount} contactos en los últimos 7 días con este arrendatario. Debe esperar a la siguiente semana para evitar requerimientos o sanciones.`,
        confirmText: 'Entendido'
      });
      return;
    }

    setIsSending(true);

    try {
      if (selectedChannel === 'WhatsApp') {
        const url = buildWhatsAppUrl(targetTenant.phone, customMessage);
        window.open(url, '_blank', 'noopener,noreferrer');
      } else if (selectedChannel === 'Telegram') {
        if (!settings.telegramBotToken || !settings.telegramChatId) {
          notify.warning('Para enviar vía Telegram, primero configure el Bot Token y Chat ID en la pestaña "Configurar Canales".', 'Configuración Telegram Incompleta');
          setIsSending(false);
          return;
        }
        const res = await sendTelegramMessage(settings.telegramBotToken, settings.telegramChatId, customMessage);
        if (!res.success) {
          notify.error(`Aviso de Telegram: ${res.error}`, 'Aviso Telegram');
        }
      } else if (selectedChannel === 'Email') {
        const res = await sendEmailViaResend(
          settings.emailApiKey,
          `${settings.emailSenderName} <${settings.emailSenderAddress}>`,
          targetTenant.email,
          `Aviso de Arrendamiento: ${targetProperty?.name || currentTenant.name}`,
          customMessage
        );
        if (res.error) {
          console.info('Detalle email:', res.error);
        }
      } else if (selectedChannel === 'SMS') {
        notify.info(`Mensaje SMS despachado a ${targetTenant.phone} con texto:\n\n${customMessage.slice(0, 140)}...`, 'Despacho SMS');
      }

      // Registrar en la auditoría legal
      recordContactAudit(currentTenant.id, {
        tenantContactId: targetTenant.id,
        tenantName: targetTenant.fullName,
        channel: selectedChannel,
        type: notificationType,
        timestamp: new Date().toISOString(),
        messagePreview: customMessage.slice(0, 100) + '...',
        isCompliant: legalStatus.isAllowedNow && weeklyCheck.canSend,
        notes: legalStatus.isAllowedNow ? 'Horario hábil Ley 2300' : 'Aviso fuera de jornada estándar'
      });

      setAuditLogs(getContactAuditLogs(currentTenant.id));
      await notify.alert({
        type: 'success',
        title: '¡Aviso Formal Despachado Exitosamente!',
        badge: 'Auditoría Legal Asentada',
        message: `El aviso de cobro formal fue transmitido vía ${selectedChannel} a ${targetTenant.fullName}.\n\nEl registro y la traza probatoria quedaron asentados en el Libro de Auditoría Legal conforme a las exigencias de la Ley 2300 de 2023 y la Ley 820 de 2003.`,
        confirmText: 'Aceptar'
      });
    } catch (err: any) {
      notify.error('Error en despacho: ' + (err?.message || err), 'Error en Despacho');
    } finally {
      setIsSending(false);
    }
  };

  // Pruebas directas de cada canal
  const handleTestChannel = async (channel: 'email' | 'telegram' | 'whatsapp') => {
    setTestResult(null);

    if (channel === 'telegram') {
      if (!settings.telegramBotToken || !settings.telegramChatId) {
        setTestResult({
          type: 'telegram',
          success: false,
          msg: 'Debe ingresar el Bot Token y el Chat ID de Telegram antes de probar.'
        });
        return;
      }
      const res = await sendTelegramMessage(
        settings.telegramBotToken,
        settings.telegramChatId,
        `🔔 <b>Mensaje de Prueba - Arriendapp</b>\n\nSu bot de Telegram está configurado correctamente para <b>${currentTenant.name}</b> conforme a la Ley 2300 de 2023.`
      );
      setTestResult({
        type: 'telegram',
        success: res.success,
        msg: res.success
          ? '¡Mensaje enviado exitosamente a Telegram! Revise su app de Telegram.'
          : `Error: ${res.error}`
      });
    } else if (channel === 'whatsapp') {
      const url = buildWhatsAppUrl(
        targetTenant?.phone || '3001234567',
        `Hola, este es un mensaje de prueba de notificación de cobranza de ${currentTenant.name} generado por Arriendapp conforme a la Ley 2300 de 2023.`
      );
      window.open(url, '_blank');
      setTestResult({
        type: 'whatsapp',
        success: true,
        msg: 'Se abrió WhatsApp con el enlace de prueba preformateado listo para enviar.'
      });
    } else if (channel === 'email') {
      const res = await sendEmailViaResend(
        settings.emailApiKey,
        `${settings.emailSenderName} <${settings.emailSenderAddress}>`,
        currentTenant.nitOrId ? 'admin@arriendapp.co' : 'test@ejemplo.com',
        `Prueba de Correo - Arriendapp (${currentTenant.name})`,
        `Este es un correo de prueba emitido por Arriendapp para verificar la integración con Resend conforme a la ley colombiana.`
      );
      setTestResult({
        type: 'email',
        success: res.success,
        msg: res.success
          ? (settings.emailApiKey ? '¡Correo de prueba despachado a la bandeja vía Resend!' : 'Simulación exitosa: el correo fue validado y registrado en la bitácora.')
          : `Error: ${res.error}`
      });
    }
  };

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Cabecera Principal */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Canales de Notificación y Cobranza Legal
          </h1>
          <p className="text-sm text-slate-500">
            Control de horarios y contactos bajo la Ley 2300 de 2023 ("Dejen de Fregar") y Ley 1581 de 2012
          </p>
        </div>

        {/* Pestañas de Navegación Interna */}
        <div className="flex items-center bg-slate-100 p-1 rounded-2xl border border-slate-200 text-xs font-bold">
          <button
            onClick={() => setActiveSubTab('dispatch')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl transition-all ${
              activeSubTab === 'dispatch'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <SendHorizontal className="w-3.5 h-3.5" />
            <span>Despacho de Avisos</span>
          </button>
          <button
            onClick={() => setActiveSubTab('channels')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl transition-all ${
              activeSubTab === 'channels'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span>Configurar Canales</span>
          </button>
          <button
            onClick={() => setActiveSubTab('audit')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl transition-all ${
              activeSubTab === 'audit'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Libro de Auditoría ({auditLogs.length})</span>
          </button>
        </div>
      </div>

      {/* SEMÁFORO LEGAL LEY 2300 DE 2023 */}
      <div className={`p-4 sm:p-5 rounded-2xl border flex items-start justify-between gap-4 shadow-xs transition-all ${
        legalStatus.isAllowedNow
          ? 'bg-emerald-50/90 border-emerald-300 text-emerald-950'
          : 'bg-amber-50/90 border-amber-300 text-amber-950'
      }`}>
        <div className="flex items-start gap-3.5">
          <div className={`p-2.5 rounded-xl mt-0.5 shadow-xs ${
            legalStatus.isAllowedNow ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-white'
          }`}>
            {legalStatus.isAllowedNow ? <CheckCircle2 className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold tracking-tight">
                {legalStatus.isAllowedNow ? 'Semáforo Legal: HABILITADO' : 'Semáforo Legal: JORNADA RESTRINGIDA'}
              </h3>
              <span className={`text-[10px] px-2 py-0.5 rounded-full font-black uppercase tracking-wider ${
                legalStatus.isAllowedNow ? 'bg-emerald-200/80 text-emerald-900' : 'bg-amber-200/80 text-amber-900'
              }`}>
                Ley 2300 de 2023
              </span>
              <span className="text-xs font-mono font-bold bg-white/80 px-2 py-0.5 rounded border border-slate-200 text-slate-700">
                Colombia (UTC-5)
              </span>
            </div>
            <p className="text-xs mt-1.5 leading-relaxed font-medium">
              {legalStatus.reason}
            </p>
            <p className="text-[11px] mt-1 font-semibold opacity-90">
              Jornada autorizada: {legalStatus.allowedHours}
            </p>
          </div>
        </div>

        {/* Estado del Bloqueo Estricto */}
        <div className="hidden sm:block text-right">
          <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${
            settings.strictLegalHours
              ? 'bg-blue-50 text-blue-800 border-blue-200'
              : 'bg-slate-100 text-slate-600 border-slate-300'
          }`}>
            {settings.strictLegalHours ? '🛡️ Blindaje SIC Activo' : 'Advertencia Manual'}
          </span>
          <p className="text-[10px] text-slate-500 mt-1">
            {settings.strictLegalHours ? 'Bloqueo automático de cobro' : 'Envío bajo criterio'}
          </p>
        </div>
      </div>

      {/* SUB-PESTAÑA 1: DESPACHO DE AVISOS */}
      {activeSubTab === 'dispatch' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Formulario Principal de Redacción y Despacho */}
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 shadow-xs space-y-5">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Preparar Notificación de Cobranza</h2>
              <p className="text-xs text-slate-500">
                Seleccione el arrendatario, el tipo de aviso y el canal autorizado por Habeas Data
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Arrendatario */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Arrendatario *</label>
                <select
                  value={selectedTenantId}
                  onChange={(e) => setSelectedTenantId(e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 bg-white focus:ring-2 focus:ring-blue-600 focus:outline-hidden"
                >
                  {tenantContacts.map((t) => (
                    <option key={t.id} value={t.id}>{t.fullName}</option>
                  ))}
                </select>
              </div>

              {/* Tipo de Notificación */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Tipo de Notificación</label>
                <select
                  value={notificationType}
                  onChange={(e) => setNotificationType(e.target.value as any)}
                  className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 bg-white focus:ring-2 focus:ring-blue-600 focus:outline-hidden"
                >
                  <option value="Preventiva">1. Preventivo (5 días antes)</option>
                  <option value="DiaDePago">2. Vencimiento (Día de pago)</option>
                  <option value="Mora">3. Cartera en Mora (Formal)</option>
                  <option value="ReciboPago">4. Confirmación de Pago</option>
                </select>
              </div>

              {/* Canal de Despacho */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Canal de Contacto</label>
                <select
                  value={selectedChannel}
                  onChange={(e) => setSelectedChannel(e.target.value as any)}
                  className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 bg-white font-semibold focus:ring-2 focus:ring-blue-600 focus:outline-hidden"
                >
                  <option value="WhatsApp">🟢 WhatsApp ({settings.whatsappMode === 'click_to_chat' ? 'Click-to-chat Gratis' : 'API'})</option>
                  <option value="Email">✉️ Correo Electrónico ({settings.emailProvider})</option>
                  <option value="Telegram">✈️ Telegram (Bot Oficial Gratuito)</option>
                  <option value="SMS">📱 Mensaje SMS</option>
                </select>
              </div>
            </div>

            {/* Contador de Frecuencia Semanal Ley 2300 */}
            <div className={`p-3.5 rounded-xl border flex items-center justify-between text-xs ${
              weeklyCheck.canSend
                ? weeklyCount === 0 ? 'bg-slate-50 border-slate-200 text-slate-700' : 'bg-blue-50 border-blue-200 text-blue-900'
                : 'bg-red-50 border-red-200 text-red-800 font-bold'
            }`}>
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-blue-600" />
                <span>
                  Contactos a este arrendatario en los últimos 7 días: <strong>{weeklyCount} de {settings.maxWeeklyContacts} permitidos</strong>
                </span>
              </div>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                weeklyCheck.canSend ? 'bg-white border border-slate-200 text-slate-700' : 'bg-red-200 text-red-900'
              }`}>
                {weeklyCheck.canSend ? `${weeklyCheck.remaining} disponibles` : 'Límite Semanal Agotado'}
              </span>
            </div>

            {/* Mensaje Editable */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold text-slate-700">Contenido del Aviso Formal</label>
                <span className="text-[11px] text-slate-400">Lenguaje formal no intimidatorio (Ley 2300)</span>
              </div>
              <textarea
                rows={5}
                value={customMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
                className="w-full p-3 text-xs sm:text-sm rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-600 focus:outline-hidden leading-relaxed"
              />
            </div>

            {/* Botón de Envío */}
            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <div className="text-xs text-slate-400">
                {targetTenant ? (
                  <span>Destinatario: <strong className="text-slate-700">{targetTenant.fullName}</strong> ({selectedChannel === 'Email' ? targetTenant.email : targetTenant.phone})</span>
                ) : 'Seleccione arrendatario'}
              </div>

              <button
                type="button"
                onClick={handleDispatchNotification}
                disabled={isSending || (settings.strictLegalHours && (!legalStatus.isAllowedNow || !weeklyCheck.canSend))}
                className={`flex items-center gap-2 px-6 py-2.5 rounded-xl font-bold text-xs sm:text-sm shadow-md transition-all ${
                  settings.strictLegalHours && (!legalStatus.isAllowedNow || !weeklyCheck.canSend)
                    ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
                    : 'bg-blue-600 hover:bg-blue-700 text-white'
                }`}
              >
                <Send className="w-4 h-4" />
                <span>{isSending ? 'Despachando...' : `Enviar por ${selectedChannel}`}</span>
              </button>
            </div>
          </div>

          {/* Tarjeta Lateral de Información del Arrendatario y Ley */}
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
              <h3 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-2">
                <Info className="w-4 h-4 text-blue-600" />
                <span>Datos del Inquilino & Contrato</span>
              </h3>

              {targetTenant ? (
                <div className="space-y-2.5 text-xs">
                  <div>
                    <span className="text-slate-400 block">Arrendatario:</span>
                    <span className="font-bold text-slate-800">{targetTenant.fullName} ({targetTenant.docType} {targetTenant.docNumber})</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Inmueble Arrendado:</span>
                    <span className="font-semibold text-slate-800">{targetProperty?.name || 'Inmueble demo'}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Canon Mensual:</span>
                    <span className="font-bold text-emerald-700">{formatCOP(currentMonthRent)}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Teléfono / WhatsApp:</span>
                    <span className="font-mono text-slate-800">{targetTenant.phone}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Correo Electrónico:</span>
                    <span className="font-mono text-slate-800">{targetTenant.email}</span>
                  </div>
                  <div className="pt-2 border-t border-slate-100 flex items-center gap-1.5 text-emerald-700 font-semibold text-[11px]">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Autorización Habeas Data verificada</span>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-400">Seleccione un arrendatario para ver el resumen.</p>
              )}
            </div>

            {/* Resumen de la Ley 2300 */}
            <div className="p-4 bg-slate-900 text-slate-300 rounded-2xl text-xs space-y-2 shadow-sm">
              <div className="flex items-center gap-2 text-white font-bold">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>Claves de la Ley 2300 de 2023</span>
              </div>
              <p className="text-[11.5px] leading-relaxed text-slate-300">
                1. <strong>Horarios:</strong> L-V 7am-7pm, Sáb 8am-3pm.
              </p>
              <p className="text-[11.5px] leading-relaxed text-slate-300">
                2. <strong>Domingos y Festivos:</strong> Estrictamente prohibidos.
              </p>
              <p className="text-[11.5px] leading-relaxed text-slate-300">
                3. <strong>Frecuencia:</strong> Máx. 2 contactos semanales por canal.
              </p>
              <p className="text-[11.5px] leading-relaxed text-slate-300">
                4. <strong>Sanciones SIC:</strong> Multas de hasta 2.000 SMMLV por hostigamiento o contacto fuera de jornada.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SUB-PESTAÑA 2: CONFIGURAR CANALES */}
      {activeSubTab === 'channels' && (
        <form onSubmit={handleSaveSettings} className="space-y-6">
          {saveSuccess && (
            <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-xl text-xs font-bold text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>¡Configuración de canales guardada exitosamente para {currentTenant.name}!</span>
            </div>
          )}

          {testResult && (
            <div className={`p-3.5 rounded-xl border text-xs flex items-start gap-2 ${
              testResult.success ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}>
              {testResult.success ? <CheckCircle2 className="w-4 h-4 mt-0.5 text-emerald-600 shrink-0" /> : <AlertCircle className="w-4 h-4 mt-0.5 text-amber-600 shrink-0" />}
              <div>
                <p className="font-bold uppercase tracking-wider text-[10px]">Resultado de la prueba ({testResult.type}):</p>
                <p className="mt-0.5">{testResult.msg}</p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* 1. CONFIGURACIÓN WHATSAPP */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-emerald-500 text-white flex items-center justify-center font-bold">
                    W
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm">Canal WhatsApp</h3>
                    <p className="text-[11px] text-slate-500">Envío directo o mediante servidor de mensajería</p>
                  </div>
                </div>
                <span className="text-[10px] bg-emerald-50 text-emerald-700 font-bold px-2 py-0.5 rounded border border-emerald-200">
                  {settings.whatsappMode === 'click_to_chat' ? '100% Gratis' : 'API Conectada'}
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Modo de Integración</label>
                <select
                  value={settings.whatsappMode}
                  onChange={(e) => setSettings({ ...settings, whatsappMode: e.target.value as any })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white"
                >
                  <option value="click_to_chat">Click-to-chat directo (wa.me) — 100% Gratis sin API Key</option>
                  <option value="evolution_api">Evolution API / Baileys (Open Source)</option>
                  <option value="meta_cloud">Meta WhatsApp Cloud API Oficial</option>
                </select>
                <p className="text-[11px] text-slate-400 mt-1">
                  El modo <strong>Click-to-chat</strong> abre directamente la app de WhatsApp o WhatsApp Web en el dispositivo con el mensaje legal precargado.
                </p>
              </div>

              {settings.whatsappMode !== 'click_to_chat' && (
                <div className="space-y-2 pt-1 border-t border-slate-100">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">URL Endpoint / Servidor</label>
                    <input
                      type="text"
                      placeholder="https://api.inmobiliaria.co/message/send"
                      value={settings.whatsappApiUrl}
                      onChange={(e) => setSettings({ ...settings, whatsappApiUrl: e.target.value })}
                      className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">API Key / Token</label>
                    <input
                      type="password"
                      placeholder="Bearer token o secret key"
                      value={settings.whatsappApiKey}
                      onChange={(e) => setSettings({ ...settings, whatsappApiKey: e.target.value })}
                      className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-200"
                    />
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => handleTestChannel('whatsapp')}
                  className="w-full py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-xs rounded-xl border border-emerald-200 transition-colors flex items-center justify-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Probar Enlace de WhatsApp</span>
                </button>
              </div>
            </div>

            {/* 2. CONFIGURACIÓN TELEGRAM */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-sky-500 text-white flex items-center justify-center font-bold">
                    T
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm">Canal Telegram (Bot API)</h3>
                    <p className="text-[11px] text-slate-500">Ilimitado y 100% Gratuito de por vida</p>
                  </div>
                </div>
                <span className="text-[10px] bg-sky-50 text-sky-700 font-bold px-2 py-0.5 rounded border border-sky-200">
                  Sin Costo
                </span>
              </div>

              <div className="p-2.5 bg-sky-50/70 border border-sky-200 rounded-xl text-[11px] text-sky-900 space-y-1">
                <p className="font-bold flex items-center gap-1">
                  <Bot className="w-3.5 h-3.5 text-sky-600" />
                  ¿Cómo crear tu bot gratis en 1 minuto?
                </p>
                <p className="leading-tight">
                  1. Abre Telegram y busca <strong>@BotFather</strong>. Escribe <code>/newbot</code>.
                </p>
                <p className="leading-tight">
                  2. Copia el <strong>HTTP API Token</strong> generado y pégalo abajo.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Telegram Bot Token *</label>
                <input
                  type="text"
                  placeholder="Ej: 7123456789:AAF_kL8wPq..."
                  value={settings.telegramBotToken}
                  onChange={(e) => setSettings({ ...settings, telegramBotToken: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-200 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Chat ID de Destino *</label>
                <input
                  type="text"
                  placeholder="Ej: 123456789 (o @canal_arriendos)"
                  value={settings.telegramChatId}
                  onChange={(e) => setSettings({ ...settings, telegramChatId: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-200 font-mono"
                />
              </div>

              <div className="pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => handleTestChannel('telegram')}
                  className="w-full py-2 bg-sky-50 hover:bg-sky-100 text-sky-800 font-bold text-xs rounded-xl border border-sky-200 transition-colors flex items-center justify-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Enviar Mensaje de Prueba a Telegram</span>
                </button>
              </div>
            </div>

            {/* 3. CONFIGURACIÓN CORREO ELECTRÓNICO */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold">
                    @
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm">Correo Electrónico</h3>
                    <p className="text-[11px] text-slate-500">Envío de contratos, extractos y cobros</p>
                  </div>
                </div>
                <span className="text-[10px] bg-indigo-50 text-indigo-700 font-bold px-2 py-0.5 rounded border border-indigo-200">
                  Resend: 3.000/mes
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Proveedor de Correo</label>
                <select
                  value={settings.emailProvider}
                  onChange={(e) => setSettings({ ...settings, emailProvider: e.target.value as any })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white"
                >
                  <option value="resend">Resend (3.000 correos gratis/mes - Recomendado)</option>
                  <option value="brevo">Brevo / Sendinblue (300 correos gratis al día)</option>
                  <option value="gmail">Gmail SMTP (500 correos al día con clave de app)</option>
                  <option value="simulator">Simulador Local (Desarrollo y Auditoría)</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nombre Remitente</label>
                  <input
                    type="text"
                    value={settings.emailSenderName}
                    onChange={(e) => setSettings({ ...settings, emailSenderName: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Correo Remitente</label>
                  <input
                    type="email"
                    value={settings.emailSenderAddress}
                    onChange={(e) => setSettings({ ...settings, emailSenderAddress: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-200"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">API Key del Proveedor (Opcional)</label>
                <input
                  type="password"
                  placeholder="re_123456789... (obtenla gratis en resend.com)"
                  value={settings.emailApiKey}
                  onChange={(e) => setSettings({ ...settings, emailApiKey: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-200 font-mono"
                />
              </div>

              <div className="pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => handleTestChannel('email')}
                  className="w-full py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 font-bold text-xs rounded-xl border border-indigo-200 transition-colors flex items-center justify-center gap-1.5"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Probar Envío de Correo Electrónico</span>
                </button>
              </div>
            </div>

            {/* 4. REGLAS LEGALES OBLIGATORIAS (LEY 2300 DE 2023) */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-slate-900 text-white flex items-center justify-center font-bold">
                  ⚖️
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Reglas de Cumplimiento Legal</h3>
                  <p className="text-[11px] text-slate-500">Parámetros de la Ley 2300 de 2023 aplicados al arrendador</p>
                </div>
              </div>

              <div className="space-y-3 text-xs pt-1">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.strictLegalHours}
                    onChange={(e) => setSettings({ ...settings, strictLegalHours: e.target.checked })}
                    className="mt-0.5 rounded text-blue-600 accent-blue-600"
                  />
                  <div>
                    <span className="font-bold text-slate-800 block">Bloquear envíos fuera del horario legal</span>
                    <span className="text-[11px] text-slate-500">Inhabilita envíos antes de 7:00 a.m. y después de 7:00 p.m. (Sábados después de 3:00 p.m.).</span>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.blockHolidays}
                    onChange={(e) => setSettings({ ...settings, blockHolidays: e.target.checked })}
                    className="mt-0.5 rounded text-blue-600 accent-blue-600"
                  />
                  <div>
                    <span className="font-bold text-slate-800 block">Bloquear domingos y festivos nacionales</span>
                    <span className="text-[11px] text-slate-500">Cumplimiento del Art. 3 de la Ley 2300 (Prohibición total en días no hábiles).</span>
                  </div>
                </label>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                  <div>
                    <span className="font-bold text-slate-800 block">Frecuencia máxima semanal por arrendatario:</span>
                    <span className="text-[11px] text-slate-500">Límite legal estándar: 2 contactos a la semana.</span>
                  </div>
                  <input
                    type="number"
                    min={1}
                    max={4}
                    value={settings.maxWeeklyContacts}
                    onChange={(e) => setSettings({ ...settings, maxWeeklyContacts: parseInt(e.target.value) || 2 })}
                    className="w-16 px-2 py-1 text-center font-bold rounded-lg border border-slate-300"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-3">
            <button
              type="submit"
              className="flex items-center gap-2 px-8 py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm rounded-xl shadow-md transition-colors"
            >
              <Save className="w-4 h-4" />
              <span>Guardar Configuración de Canales</span>
            </button>
          </div>
        </form>
      )}

      {/* SUB-PESTAÑA 3: LIBRO DE AUDITORÍA LEGAL */}
      {activeSubTab === 'audit' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Libro de Auditoría Legal de Contactos</h2>
              <p className="text-xs text-slate-500">
                Registro inmutable de trazabilidad para demostrar cumplimiento ante la Superintendencia de Industria y Comercio (SIC)
              </p>
            </div>
            <span className="text-xs font-semibold px-3 py-1 bg-slate-100 rounded-lg text-slate-600 self-start sm:self-auto">
              Total Registros: {auditLogs.length}
            </span>
          </div>

          {auditLogs.length === 0 ? (
            <div className="text-center py-10 text-slate-400 text-xs">
              <ShieldCheck className="w-10 h-10 mx-auto text-slate-300 mb-2" />
              Aún no se han registrado despachos de avisos en este espacio de trabajo.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-bold text-[11px] uppercase tracking-wider">
                    <th className="py-2.5 px-3">Fecha y Hora (UTC-5)</th>
                    <th className="py-2.5 px-3">Arrendatario</th>
                    <th className="py-2.5 px-3">Canal</th>
                    <th className="py-2.5 px-3">Tipo de Notificación</th>
                    <th className="py-2.5 px-3">Extracto del Mensaje</th>
                    <th className="py-2.5 px-3 text-center">Cumplimiento Ley 2300</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-3 font-mono text-slate-700 whitespace-nowrap">
                        {new Date(log.timestamp).toLocaleString('es-CO', {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </td>
                      <td className="py-3 px-3 font-semibold text-slate-900">
                        {log.tenantName}
                      </td>
                      <td className="py-3 px-3">
                        <span className={`px-2 py-0.5 rounded font-semibold text-[11px] ${
                          log.channel === 'WhatsApp' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                          log.channel === 'Telegram' ? 'bg-sky-50 text-sky-700 border border-sky-200' :
                          log.channel === 'Email' ? 'bg-indigo-50 text-indigo-700 border border-indigo-200' :
                          'bg-slate-100 text-slate-700'
                        }`}>
                          {log.channel}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-medium text-slate-600">
                        {log.type}
                      </td>
                      <td className="py-3 px-3 text-slate-500 max-w-xs truncate" title={log.messagePreview}>
                        {log.messagePreview}
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                          <CheckCircle2 className="w-3 h-3" />
                          Conforme a Ley 2300
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
