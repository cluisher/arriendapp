import { notify } from '../utils/notify';
import React, { useState } from 'react';
import {
  FileSignature,
  Plus,
  FileText,
  CheckCircle2,
  Clock,
  Download,
  Send,
  XCircle,
  Copy,
  AlertTriangle,
  Calendar,
  DollarSign,
  Eye,
  Pencil,
  Mail,
  MessageSquare,
  X,
  Share2,
  Smartphone,
  QrCode,
  Receipt,
  ShieldCheck,
  RefreshCw
} from 'lucide-react';
import QRCode from 'qrcode';
import { buildWhatsAppUrl } from '../utils/notificationDispatcher';
import { formatCOP, isCommercialProperty } from '../utils/colombianLaw';
import { generateContractPdf, downloadContractPdfDirectly, getContractPdfBase64 } from '../utils/contractPdf';
import { downloadInvoicePdfDirectly, getInvoicePdfBase64 } from '../utils/invoicePdf';
import type { LocalContract, LocalProperty, LocalTenantContact, LocalTenant, ContractCategory, BillingMode, AdditionalSigner } from '../db/index';

interface ContractsTabProps {
  contracts: LocalContract[];
  properties: LocalProperty[];
  tenantContacts: LocalTenantContact[];
  currentTenant: LocalTenant;
  onAddContract: (contract: Omit<LocalContract, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdateContract?: (id: string, updates: Partial<LocalContract>) => Promise<void>;
  onOpenSignFlow: (contract: LocalContract) => void;
  onTerminateContract: (id: string, reason: string, finalBalance: number) => Promise<void>;
  onRenewContract: (sourceContract: LocalContract) => Promise<void>;
}

export const ContractsTab: React.FC<ContractsTabProps> = ({
  contracts,
  properties,
  tenantContacts,
  currentTenant,
  onAddContract,
  onUpdateContract,
  onOpenSignFlow,
  onTerminateContract,
  onRenewContract
}) => {
  const [editingContract, setEditingContract] = useState<LocalContract | null>(null);
  const [editRent, setEditRent] = useState<number>(0);
  const [editStartDate, setEditStartDate] = useState<string>('');
  const [editDuration, setEditDuration] = useState<number>(12);
  const [editDestination, setEditDestination] = useState<'Vivienda' | 'Comercial'>('Vivienda');
  const [editProviderName, setEditProviderName] = useState('');
  const [editProviderId, setEditProviderId] = useState('');
  const [editInvoiceNumber, setEditInvoiceNumber] = useState('');
  const [editServiceDescription, setEditServiceDescription] = useState('');
  const [editAdditionalSigners, setEditAdditionalSigners] = useState<AdditionalSigner[]>([]);
  const [newEditSignerName, setNewEditSignerName] = useState('');
  const [newEditSignerDoc, setNewEditSignerDoc] = useState('');
  const [newEditSignerPhone, setNewEditSignerPhone] = useState('');
  const [newEditSignerEmail, setNewEditSignerEmail] = useState('');
  const [newEditSignerRole, setNewEditSignerRole] = useState('Socio / Co-Prestador');
  const [isEditingSaving, setIsEditingSaving] = useState(false);

  const handleOpenEditContract = (c: LocalContract) => {
    setEditingContract(c);
    setEditRent(c.monthlyRent || 0);
    setEditStartDate(c.startDate ? c.startDate.substring(0, 10) : '');
    setEditDuration(c.durationMonths || 12);
    const prop = properties.find(p => p.id === c.propertyId);
    setEditDestination(c.destination || (isCommercialProperty(prop, c) ? 'Comercial' : 'Vivienda'));
    setEditProviderName(c.providerName || '');
    setEditProviderId(c.providerId || '');
    setEditInvoiceNumber(c.invoiceNumber || '');
    setEditServiceDescription(c.serviceDescription || '');
    setEditAdditionalSigners(c.additionalSigners || []);
  };

  const handleAddEditSigner = () => {
    if (!newEditSignerName.trim() || !newEditSignerDoc.trim() || !newEditSignerEmail.trim()) {
      notify.warning('Nombre, cédula y correo del firmante adicional son obligatorios.', 'Datos Incompletos');
      return;
    }
    setEditAdditionalSigners(prev => [
      ...prev,
      {
        id: 'signer_' + Math.random().toString(36).substring(2, 9),
        fullName: newEditSignerName.trim(),
        docType: 'CC',
        docNumber: newEditSignerDoc.trim(),
        phone: newEditSignerPhone.trim() || undefined,
        email: newEditSignerEmail.trim(),
        roleLabel: newEditSignerRole.trim() || 'Co-firmante'
      }
    ]);
    setNewEditSignerName('');
    setNewEditSignerDoc('');
    setNewEditSignerPhone('');
    setNewEditSignerEmail('');
  };

  const handleSaveEditContract = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingContract || !onUpdateContract) return;
    setIsEditingSaving(true);
    try {
      await onUpdateContract(editingContract.id, {
        monthlyRent: Number(editRent),
        startDate: editStartDate,
        durationMonths: Number(editDuration),
        destination: editDestination,
        providerName: editProviderName.trim() || undefined,
        providerId: editProviderId.trim() || undefined,
        invoiceNumber: editInvoiceNumber.trim() || undefined,
        serviceDescription: editServiceDescription.trim() || undefined,
        additionalSigners: editAdditionalSigners,
      });
      setEditingContract(null);
    } catch (err: any) {
      notify.error('Error al actualizar contrato: ' + (err?.message || 'desconocido'), 'Error al Actualizar');
    } finally {
      setIsEditingSaving(false);
    }
  };

  // Estado para modal de compartir / pedir firma
  const [selectedContractForShare, setSelectedContractForShare] = useState<LocalContract | null>(null);
  const [shareRecipientType, setShareRecipientType] = useState<string>('arrendatario');
  const [selectedSignerId, setSelectedSignerId] = useState<string | null>(null);
  const [sharePhone, setSharePhone] = useState('');
  const [shareEmail, setShareEmail] = useState('');
  const [shareName, setShareName] = useState('');
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string | null>(null);
  const [showQrCode, setShowQrCode] = useState(false);

  const handleOpenSendSignatureModal = (contract: LocalContract) => {
    setSelectedContractForShare(contract);
    setShareRecipientType('arrendatario');
    setSelectedSignerId(null);
    setShowQrCode(false);
    const tenant = tenantContacts.find(t => t.id === contract.tenantContactId);
    if (tenant) {
      setShareName(tenant.fullName);
      setSharePhone(tenant.phone || '');
      setShareEmail(tenant.email || '');
    } else {
      setShareName('Arrendatario');
      setSharePhone('');
      setShareEmail('');
    }

    const signUrl = `${window.location.origin}/?signContractId=${contract.id}`;
    QRCode.toDataURL(signUrl, { width: 220, margin: 1 })
      .then(setQrCodeDataUrl)
      .catch(console.error);
  };

  const handleSendTelegram = () => {
    const msg = getShareMessage();
    const signUrl = `${window.location.origin}/?signContractId=${selectedContractForShare?.id}`;
    const url = `https://t.me/share/url?url=${encodeURIComponent(signUrl)}&text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    notify.success('¡Telegram abierto con el mensaje y enlace de firma!', 'Telegram Abierto');
  };

  const handleSendSms = () => {
    if (!sharePhone.trim()) {
      notify.warning('Por favor ingrese el número de celular del destinatario.', 'Celular Requerido');
      return;
    }
    const cleanPhone = sharePhone.replace(/\D/g, '');
    const prop = properties.find(p => p.id === selectedContractForShare?.propertyId);
    const signUrl = `${window.location.origin}/?signContractId=${selectedContractForShare?.id}`;
    const smsText = `Arriendapp: Estimado(a) ${shareName}, firme aqui su contrato para ${prop?.name || 'su inmueble'}: ${signUrl}`;
    window.open(`sms:${cleanPhone}?body=${encodeURIComponent(smsText)}`, '_blank');
    notify.success('¡App de Mensajes SMS abierta!', 'SMS Abierto');
  };

  const handleNativeShare = async () => {
    const prop = properties.find(p => p.id === selectedContractForShare?.propertyId);
    const signUrl = `${window.location.origin}/?signContractId=${selectedContractForShare?.id}`;
    const msg = getShareMessage();
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: `Firma de Contrato - ${prop?.name || 'Inmueble'}`,
          text: msg,
          url: signUrl
        });
        notify.success('¡Contrato compartido exitosamente!');
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          handleCopySignLink();
        }
      }
    } else {
      handleCopySignLink();
    }
  };

  const handleSelectRecipient = (type: 'arrendatario' | 'arrendador') => {
    setShareRecipientType(type);
    if (!selectedContractForShare) return;
    if (type === 'arrendatario') {
      const tenant = tenantContacts.find(t => t.id === selectedContractForShare.tenantContactId);
      setShareName(tenant?.fullName || 'Arrendatario');
      setSharePhone(tenant?.phone || '');
      setShareEmail(tenant?.email || '');
    } else {
      setShareName(currentTenant.name || 'Arrendador / Propietario');
      setSharePhone('');
      setShareEmail('');
    }
  };

  const getShareMessage = () => {
    if (!selectedContractForShare) return '';
    const prop = properties.find(p => p.id === selectedContractForShare.propertyId);
    const propName = prop ? prop.name : 'Inmueble';
    const signUrl = `${window.location.origin}/?signContractId=${selectedContractForShare.id}`;
    return `Estimado(a) ${shareName || 'Usuario'}, cordial saludo. Le compartimos el Contrato de Arrendamiento para el inmueble "${propName}" (Canon: ${formatCOP(selectedContractForShare.monthlyRent)}).\n\nPara revisar el contrato y realizar la firma electrónica mediante código OTP y firma biométrica (Ley 527 de 1999), por favor ingrese al siguiente enlace oficial de Arriendapp:\n${signUrl}\n\n(Aviso formal emitido de conformidad con la Ley 820 de 2003 y Código de Comercio)`;
  };

  const handleSendWhatsApp = () => {
    if (!sharePhone.trim()) {
      notify.warning('Por favor ingrese el número de teléfono o celular del destinatario.', 'Teléfono Requerido');
      return;
    }
    const msg = getShareMessage();
    const url = buildWhatsAppUrl(sharePhone, msg);
    window.open(url, '_blank', 'noopener,noreferrer');
    notify.success('¡WhatsApp abierto con el mensaje y enlace de firma listos para enviar!', 'WhatsApp Abierto');
  };

  const handleSendEmail = () => {
    if (!shareEmail.trim()) {
      notify.warning('Por favor ingrese el correo electrónico del destinatario.', 'Correo Requerido');
      return;
    }
    const prop = properties.find(p => p.id === selectedContractForShare?.propertyId);
    const subject = `Solicitud de Firma Electrónica - Contrato de Arrendamiento ${prop?.name || ''}`;
    const body = getShareMessage();
    window.open(`mailto:${shareEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`, '_blank');
    notify.success('¡Cliente de correo abierto con la solicitud de firma!', 'Correo Abierto');
  };

  const handleCopySignLink = () => {
    if (!selectedContractForShare) return;
    const signUrl = `${window.location.origin}/?signContractId=${selectedContractForShare.id}`;
    navigator.clipboard.writeText(signUrl);
    notify.success('Enlace de firma copiado al portapapeles: ' + signUrl, 'Enlace Copiado');
  };

  const [showModal, setShowModal] = useState(false);
  const [showTerminateModal, setShowTerminateModal] = useState(false);
  const [selectedContractForTerminate, setSelectedContractForTerminate] = useState<LocalContract | null>(null);

  // Formulario nuevo contrato
  const [propertyId, setPropertyId] = useState('');
  const [tenantContactId, setTenantContactId] = useState('');
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [durationMonths, setDurationMonths] = useState<number | ''>(12);
  const [monthlyRent, setMonthlyRent] = useState<number | ''>(1500000);
  const [depositAmount, setDepositAmount] = useState<number | ''>('');
  const [notes, setNotes] = useState('');
  const [contractCategory, setContractCategory] = useState<ContractCategory>('Arrendamiento');
  const [billingMode, setBillingMode] = useState<BillingMode>('Mensual');
  const [serviceDescription, setServiceDescription] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [providerName, setProviderName] = useState('');
  const [providerId, setProviderId] = useState('');
  const [contractDestination, setContractDestination] = useState<'Vivienda' | 'Comercial'>('Vivienda');

  // Estado para envío por Correo Certificado (certmail)
  const [isSendingCertmail, setIsSendingCertmail] = useState(false);
  const [certmailApiKey, setCertmailApiKey] = useState(() => localStorage.getItem('arriendapp_certmail_key') || '');
  const [showCertmailKeyInput, setShowCertmailKeyInput] = useState(false);
  const [isCheckingCertmail, setIsCheckingCertmail] = useState<string | null>(null);

  // Estado para envío de Recibo WhatsApp (Plantilla InventariosApp factura_venta_pos)
  const [isSendingWaReceipt, setIsSendingWaReceipt] = useState(false);
  const [waTokenInput, setWaTokenInput] = useState(() => localStorage.getItem('arriendapp_wa_token') || '');
  const [waPhoneIdInput, setWaPhoneIdInput] = useState(() => localStorage.getItem('arriendapp_wa_phone_id') || '1519144274609373');
  const [showWaConfigInput, setShowWaConfigInput] = useState(false);

  // Formulario terminación
  const [terminateReason, setTerminateReason] = useState('Mutuo acuerdo');
  const [finalBalance, setFinalBalance] = useState<number | ''>(0);

  // Inmueble seleccionado para validar si es vivienda
  const selectedProperty = properties.find(p => p.id === propertyId);
  const isResidential = selectedProperty?.type === 'Inmueble';

  const defaultClauses = [
    'PRIMERA. OBJETO: El Arrendador entrega en arrendamiento el uso y goce del bien objeto del contrato, destinado a su uso conforme a la ley.',
    'SEGUNDA. CANON DE ARRENDAMIENTO: El arrendatario pagará mensualmente la suma acordada dentro de los primeros 5 días calendario de cada periodo.',
    'TERCERA. REAJUSTE ANUAL: Conforme a la Ley 820 de 2003 (artículo 20), el canon se incrementará anualmente según la variación del IPC del año anterior sin superar el 1% del valor comercial.',
    'CUARTA. PROHIBICIÓN DE SUBARRIENDO: El arrendatario no podrá ceder ni subarrendar total o parcialmente el bien sin autorización previa y escrita del arrendador.',
    'QUINTA. FUERZA PROBATORIA DE LA FIRMA ELECTRÓNICA: Conforme a la Ley 527 de 1999 y Decreto 2364 de 2012, las partes aceptan que la firma electrónica suscrita mediante código OTP, datos biométricos y hash SHA-256 constituye plena prueba entre las partes.'
  ];

  const softwareClauses = [
    'PRIMERA. OBJETO: El Prestador otorga al Cliente una licencia de uso no exclusiva e intransferible sobre el software contratado durante la vigencia pactada.',
    'SEGUNDA. VALOR Y PAGO: El Cliente pagará la suma acordada según la modalidad estipulada (Pago Único o Mensual) contra expedición de factura o cuenta de cobro.',
    'TERCERA. PROPIEDAD INTELECTUAL: El código fuente, diseño y marca pertenecen exclusivamente al Prestador.',
    'CUARTA. PROTECCIÓN DE DATOS (LEY 1581 DE 2012): Las partes garantizan la confidencialidad y el tratamiento adecuado de la información.',
    'QUINTA. FIRMA ELECTRÓNICA (LEY 527 DE 1999): La firma electrónica mediante OTP y correo certificado constituye plena prueba entre las partes.'
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!propertyId || !tenantContactId || !monthlyRent) return;

    const isSoftware = contractCategory === 'ServicioSoftware';
    const isCommercial = !isSoftware && contractDestination === 'Comercial';
    await onAddContract({
      tenantId: currentTenant.id,
      propertyId,
      tenantContactId,
      contractCategory,
      billingMode: isSoftware ? billingMode : 'Mensual',
      destination: isSoftware ? 'Comercial' : contractDestination,
      startDate,
      durationMonths: Number(durationMonths),
      monthlyRent: Number(monthlyRent),
      depositAmount: isCommercial ? (depositAmount ? Number(depositAmount) : 0) : 0,
      serviceDescription: isSoftware ? (serviceDescription.trim() || undefined) : undefined,
      invoiceNumber: invoiceNumber.trim() || undefined,
      providerName: providerName.trim() || undefined,
      providerId: providerId.trim() || undefined,
      notes: notes.trim() || undefined,
      status: 'PendienteFirma',
      clauses: isSoftware ? softwareClauses : defaultClauses,
      signatureToken: 'token_' + Math.random().toString(36).substring(2, 10)
    });

    setShowModal(false);
  };

  const handleDownloadInvoicePdf = (contract: LocalContract) => {
    const prop = properties.find(p => p.id === contract.propertyId);
    const tenant = tenantContacts.find(t => t.id === contract.tenantContactId);
    downloadInvoicePdfDirectly(contract, prop, tenant, currentTenant);
  };

  const handleSendCertifiedEmail = async () => {
    if (!selectedContractForShare) return;
    const email = shareEmail.trim();
    if (!email || !email.includes('@')) {
      notify.warning('Ingrese un correo electrónico válido para el destinatario.', 'Correo Requerido');
      return;
    }

    setIsSendingCertmail(true);
    try {
      const prop = properties.find(p => p.id === selectedContractForShare.propertyId);
      const tenant = tenantContacts.find(t => t.id === selectedContractForShare.tenantContactId);
      const signUrl = `${window.location.origin}/?signContractId=${selectedContractForShare.id}${selectedSignerId ? `&signerId=${encodeURIComponent(selectedSignerId)}` : ''}`;

      const contractPdf = getContractPdfBase64(selectedContractForShare, prop, tenant, currentTenant);
      const invoicePdf = getInvoicePdfBase64(selectedContractForShare, prop, tenant, currentTenant);

      if (certmailApiKey.trim()) {
        localStorage.setItem('arriendapp_certmail_key', certmailApiKey.trim());
      }

      const isSoft = selectedContractForShare.contractCategory === 'ServicioSoftware' || prop?.type === 'Servicio Software';
      const isOneTime = selectedContractForShare.billingMode === 'PagoUnico';
      const amountText = `${formatCOP(selectedContractForShare.monthlyRent)} COP${isOneTime ? ' (Pago Único)' : '/mes'}`;
      const invRef = selectedContractForShare.invoiceNumber || `CP-${selectedContractForShare.id.slice(-6).toUpperCase()}`;

      const res = await fetch('/api/contracts/send-certified', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          toEmail: email,
          toName: shareName || tenant?.fullName,
          subject: `${isSoft ? 'Contrato de Servicio de Software' : 'Contrato'} y Comprobante de Pago ${invRef} - ${prop?.name || 'Arriendapp'}`,
          contract: selectedContractForShare,
          property: prop,
          tenantContact: tenant,
          landlordTenant: currentTenant,
          signUrl,
          amountText,
          contractPdfBase64: contractPdf.base64,
          contractFilename: contractPdf.filename,
          invoicePdfBase64: invoicePdf.base64,
          invoiceFilename: invoicePdf.filename,
          certmailApiKey: certmailApiKey.trim() || undefined
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 400 && String(data?.error || '').includes('CERTMAIL_API_KEY')) {
          setShowCertmailKeyInput(true);
        }
        throw new Error(data.error || 'No se pudo enviar el correo certificado');
      }

      if (onUpdateContract && data.messageId) {
        await onUpdateContract(selectedContractForShare.id, {
          certmailMessageId: data.messageId,
          certmailSentAt: new Date().toISOString(),
          certmailStatus: data.status || 'queued'
        });
      }

      notify.success(
        `Contrato y Factura enviados por Correo Certificado a ${email}. ID de seguimiento: ${data.messageId}`,
        'Correo Certificado Enviado'
      );
    } catch (err: any) {
      notify.error(err?.message || 'Error enviando por Correo Certificado', 'Error Certmail');
    } finally {
      setIsSendingCertmail(false);
    }
  };

  const handleCheckCertmailStatus = async (contract: LocalContract) => {
    if (!contract.certmailMessageId) return;
    setIsCheckingCertmail(contract.id);
    try {
      const res = await fetch(`/api/contracts/certified-status/${encodeURIComponent(contract.certmailMessageId)}`, {
        headers: certmailApiKey.trim() ? { 'x-certmail-key': certmailApiKey.trim() } : {}
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Error consultando estado');

      const d = json.data;
      const summary = d?.confirmed_at
        ? `Confirmado/Leído (${new Date(d.confirmed_at).toLocaleString('es-CO')})`
        : d?.opened_at
          ? `Abierto (${new Date(d.opened_at).toLocaleString('es-CO')})`
          : d?.delivered_at
            ? `Entregado (${new Date(d.delivered_at).toLocaleString('es-CO')})`
            : d?.status || 'Enviado';

      if (onUpdateContract) {
        await onUpdateContract(contract.id, { certmailStatus: summary });
      }
      notify.info(`Estado en Certmail: ${summary}`, 'Trazabilidad Certificada');
    } catch (err: any) {
      notify.error(err?.message || 'No se pudo consultar el estado en Certmail', 'Error');
    } finally {
      setIsCheckingCertmail(null);
    }
  };

  const handleSendWhatsAppReceiptTemplate = async () => {
    if (!selectedContractForShare) return;
    if (!sharePhone.trim()) {
      notify.warning('Ingrese el número de celular/WhatsApp del destinatario.', 'Teléfono Requerido');
      return;
    }

    setIsSendingWaReceipt(true);
    try {
      const prop = properties.find(p => p.id === selectedContractForShare.propertyId);
      const tenant = tenantContacts.find(t => t.id === selectedContractForShare.tenantContactId);
      const signUrl = `${window.location.origin}/?signContractId=${selectedContractForShare.id}${selectedSignerId ? `&signerId=${encodeURIComponent(selectedSignerId)}` : ''}`;
      const invRef = selectedContractForShare.invoiceNumber || `FAC-${selectedContractForShare.id.slice(-6).toUpperCase()}`;

      if (waTokenInput.trim()) localStorage.setItem('arriendapp_wa_token', waTokenInput.trim());
      if (waPhoneIdInput.trim()) localStorage.setItem('arriendapp_wa_phone_id', waPhoneIdInput.trim());

      const res = await fetch('/api/contracts/send-whatsapp-receipt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          toPhone: sharePhone.trim(),
          customerName: shareName || tenant?.fullName || 'Cliente',
          storeName: `${currentTenant.name} (${prop?.name || 'Servicio'})`,
          invoiceNumber: invRef,
          totalCOP: selectedContractForShare.monthlyRent,
          invoiceUrl: signUrl,
          templateName: 'factura_venta_pos',
          phoneNumberId: waPhoneIdInput.trim() || undefined,
          whatsappToken: waTokenInput.trim() || undefined
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 400 && String(data?.error || '').includes('WHATSAPP_TOKEN')) {
          setShowWaConfigInput(true);
        }
        throw new Error(data.error || 'No se pudo enviar la plantilla de WhatsApp');
      }

      notify.success(`Recibo enviado por WhatsApp Cloud API (plantilla factura_venta_pos) a ${sharePhone}.`, 'Recibo WhatsApp Enviado');
    } catch (err: any) {
      notify.error(err?.message || 'Error enviando recibo por WhatsApp', 'Error WhatsApp');
    } finally {
      setIsSendingWaReceipt(false);
    }
  };

  const handleOpenWhatsAppReceiptWeb = () => {
    if (!selectedContractForShare) return;
    if (!sharePhone.trim()) {
      notify.warning('Ingrese el número de celular/WhatsApp del destinatario.', 'Teléfono Requerido');
      return;
    }
    const prop = properties.find(p => p.id === selectedContractForShare.propertyId);
    const tenant = tenantContacts.find(t => t.id === selectedContractForShare.tenantContactId);
    const signUrl = `${window.location.origin}/?signContractId=${selectedContractForShare.id}`;
    const invRef = selectedContractForShare.invoiceNumber || `FAC-${selectedContractForShare.id.slice(-6).toUpperCase()}`;
    const formattedCOP = `$ ${Number(selectedContractForShare.monthlyRent || 0).toLocaleString('es-CO')}`;

    const receiptMsg =
      `🧾 *Factura / Comprobante N° ${invRef}*\n\n` +
      `Estimado(a) *${shareName || tenant?.fullName || 'Cliente'}*,\n` +
      `*${currentTenant.name}* agradece su contratación de *${prop?.name || 'Servicio'}*.\n\n` +
      `💰 *Valor ${selectedContractForShare.billingMode === 'PagoUnico' ? 'Pago Único' : 'Mensual'}:* ${formattedCOP} COP\n` +
      `📅 *Vigencia:* ${selectedContractForShare.durationMonths} meses (desde ${selectedContractForShare.startDate})\n\n` +
      `📄 *Revise y firme electrónicamente su contrato aquí:*\n` +
      `${signUrl}\n\n` +
      `_Mensaje corporativo emitido desde Arriendapp & InventariosApp._`;

    const waUrl = buildWhatsAppUrl(sharePhone, receiptMsg);
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  const handleDownloadPdf = (contract: LocalContract) => {
    const prop = properties.find(p => p.id === contract.propertyId);
    const tenant = tenantContacts.find(t => t.id === contract.tenantContactId);
    const ok = downloadContractPdfDirectly(contract, prop, tenant, currentTenant);
    if (ok) {
      // Feedback visual rápido
      console.info('Descarga de contrato iniciada exitosamente.');
    }
  };

  const handlePreviewPdf = (contract: LocalContract) => {
    try {
      const prop = properties.find(p => p.id === contract.propertyId) || {
        id: contract.propertyId,
        tenantId: contract.tenantId,
        name: 'Inmueble Arrendado',
        type: 'Inmueble',
        address: 'Dirección Registrada',
        hasSharedServices: false,
        adminFeeEnabled: false,
        status: 'Arrendado',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      const tenant = tenantContacts.find(t => t.id === contract.tenantContactId) || {
        id: contract.tenantContactId,
        tenantId: contract.tenantId,
        fullName: 'Arrendatario Registrado',
        docType: 'CC',
        docNumber: '1000000000',
        phone: '3000000000',
        email: 'arrendatario@correo.com',
        habeasDataAccepted: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      const doc = generateContractPdf(contract, prop as any, tenant as any, currentTenant);
      const pdfBlob = doc.output('blob');
      const blobUrl = URL.createObjectURL(pdfBlob);
      window.open(blobUrl, '_blank');
    } catch (e) {
      console.error('Error abriendo vista previa de contrato:', e);
      handleDownloadPdf(contract);
    }
  };

  const handleConfirmTerminate = async () => {
    if (!selectedContractForTerminate) return;
    await onTerminateContract(selectedContractForTerminate.id, terminateReason, Number(finalBalance) || 0);
    setShowTerminateModal(false);
    setSelectedContractForTerminate(null);
  };

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Cabecera */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">Contratos y Servicios</h1>
          <p className="text-sm text-slate-500">Contratos de arrendamiento y servicios de software con firma electrónica (Ley 527) y correo certificado</p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-xs transition-colors"
        >
          <Plus className="w-4 h-4" />
          Crear Nuevo Contrato
        </button>
      </div>

      {/* Lista de Contratos */}
      <div className="space-y-4">
        {contracts.map((c) => {
          const prop = properties.find(p => p.id === c.propertyId);
          const tenant = tenantContacts.find(t => t.id === c.tenantContactId);
          const isPending = c.status === 'PendienteFirma';
          const isActive = c.status === 'Activo';
          const isTerminated = c.status === 'Terminado';

          return (
            <div
              key={c.id}
              className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs hover:border-slate-300 transition-all"
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2.5 mb-1.5">
                    <span
                      className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                        isActive
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : isPending
                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {c.status}
                    </span>
                    {c.contractCategory === 'ServicioSoftware' || prop?.type === 'Servicio Software' ? (
                      <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                        💻 Servicio de Software ({c.billingMode === 'PagoUnico' ? 'Pago Único' : 'Mensual'})
                      </span>
                    ) : isCommercialProperty(prop, c) ? (
                      <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                        🏪 Local Comercial
                      </span>
                    ) : (
                      <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        🏠 Vivienda Urbana
                      </span>
                    )}
                    <span className="text-xs text-slate-400">•</span>
                    <span className="text-xs font-semibold text-slate-600">
                      ID: {c.id}
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-slate-900">
                    {prop?.name || 'Inmueble'}
                  </h3>

                  <div className="mt-2 flex flex-wrap items-center gap-y-1 gap-x-4 text-xs text-slate-600">
                    <p>{c.contractCategory === 'ServicioSoftware' ? 'Cliente' : 'Arrendatario'}: <strong className="text-slate-800">{tenant?.fullName}</strong> ({tenant?.docNumber})</p>
                    <p>{c.billingMode === 'PagoUnico' ? 'Valor Pago Único' : 'Canon / Valor'}: <strong className="text-blue-700 font-bold">{formatCOP(c.monthlyRent)}</strong></p>
                    <p>Vigencia: <span className="text-slate-700">{c.startDate} ({c.durationMonths} meses)</span></p>
                  </div>

                  {c.certmailMessageId && (
                    <div className="mt-2.5 p-2.5 bg-indigo-50/70 border border-indigo-200 rounded-xl text-[11px] text-indigo-900 flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-indigo-600 flex-shrink-0" />
                        <span>
                          <strong>Correo Certificado:</strong> {c.certmailStatus || 'Enviado'} · ID: <code className="font-mono text-[10px]">{c.certmailMessageId}</code>
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCheckCertmailStatus(c)}
                        disabled={isCheckingCertmail === c.id}
                        className="px-2 py-1 rounded-lg bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-100 font-semibold flex items-center gap-1"
                      >
                        <RefreshCw className={`w-3 h-3 ${isCheckingCertmail === c.id ? 'animate-spin' : ''}`} />
                        <span>Estado</span>
                      </button>
                    </div>
                  )}

                  {c.signedEvidence && (
                    <div className="mt-3 p-2.5 bg-emerald-50/70 border border-emerald-200 rounded-xl text-[11px] text-emerald-800 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                      <span>
                        Firmado electrónicamente el {new Date(c.signedEvidence.timestamp).toLocaleString('es-CO')}. Hash SHA-256: <code className="text-[10px] bg-emerald-100 px-1 py-0.5 rounded font-mono">{c.signedEvidence.documentHashSha256.slice(0, 16)}...</code>
                      </span>
                    </div>
                  )}

                  {isTerminated && c.terminationDetails && (
                    <div className="mt-3 p-2.5 bg-slate-100 border border-slate-200 rounded-xl text-[11px] text-slate-700 space-y-1">
                      <p><strong>Contrato Terminado el:</strong> {c.terminationDetails.effectiveDate}</p>
                      <p><strong>Motivo:</strong> {c.terminationDetails.reason}</p>
                      <p><strong>Saldo de liquidación:</strong> {formatCOP(c.terminationDetails.finalBalance)}</p>
                    </div>
                  )}
                </div>

                {/* Acciones del Contrato */}
                <div className="flex flex-wrap items-center gap-2 lg:flex-nowrap">
                  <button
                    onClick={() => handleOpenSendSignatureModal(c)}
                    title="Enviar contrato por WhatsApp o correo y solicitar la firma electrónica"
                    className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{isPending ? 'Pedir Firma' : 'Enviar Contrato'}</span>
                  </button>

                  <button
                    onClick={() => handleDownloadPdf(c)}
                    title="Descargar contrato oficial en PDF"
                    className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 transition-colors shadow-xs"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Contrato PDF</span>
                  </button>

                  <button
                    onClick={() => handleDownloadInvoicePdf(c)}
                    title="Descargar Comprobante de Pago / Cuenta de Cobro en PDF"
                    className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition-colors shadow-xs"
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    <span>Comprobante PDF</span>
                  </button>

                  {onUpdateContract && (
                    <button
                      onClick={() => handleOpenEditContract(c)}
                      title="Editar canon o vigencia del contrato"
                      className="flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Editar</span>
                    </button>
                  )}

                  <button
                    onClick={() => handlePreviewPdf(c)}
                    title="Previsualizar contrato en el navegador"
                    className="flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Ver</span>
                  </button>

                  {isPending && (
                    <button
                      onClick={() => onOpenSignFlow(c)}
                      className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition-colors"
                    >
                      <FileSignature className="w-3.5 h-3.5" />
                      Firmar en Línea (OTP)
                    </button>
                  )}

                  {isActive && (
                    <>
                      <button
                        onClick={() => {
                          setSelectedContractForTerminate(c);
                          setShowTerminateModal(true);
                        }}
                        className="flex items-center gap-1 px-3 py-2 text-xs font-semibold rounded-xl border border-red-200 text-red-600 hover:bg-red-50 transition-colors"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Terminar
                      </button>

                      <button
                        onClick={() => onRenewContract(c)}
                        className="flex items-center gap-1 px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        Renovar
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal Nuevo Contrato */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-xl border border-slate-200 max-h-[90vh] overflow-y-auto">
            <h2 className="text-lg font-bold text-slate-900 mb-1">Generar Nuevo Contrato</h2>
            <p className="text-xs text-slate-500 mb-4">Arrendamiento (Ley 820 / C.Co.) o Servicios de Software (SaaS / Licencia)</p>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Categoría de Contrato *</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setContractCategory('Arrendamiento')}
                    className={`p-2.5 rounded-xl border text-xs font-semibold text-left transition-all ${
                      contractCategory === 'Arrendamiento'
                        ? 'border-blue-600 bg-blue-50 text-blue-800 ring-2 ring-blue-500/20'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    🏠 Arrendamiento (Inmueble / Bien)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setContractCategory('ServicioSoftware');
                      setBillingMode('PagoUnico');
                      setDurationMonths(12);
                      if (monthlyRent === 1500000) setMonthlyRent(300000);
                    }}
                    className={`p-2.5 rounded-xl border text-xs font-semibold text-left transition-all ${
                      contractCategory === 'ServicioSoftware'
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-800 ring-2 ring-indigo-500/20'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    💻 Servicio de Software (SaaS)
                  </button>
                </div>
              </div>

              {contractCategory === 'ServicioSoftware' ? (
                <div className="space-y-3 p-3.5 bg-indigo-50/50 rounded-2xl border border-indigo-200">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Modalidad de Cobro *</label>
                      <select
                        value={billingMode}
                        onChange={(e) => setBillingMode(e.target.value as BillingMode)}
                        className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white font-medium"
                      >
                        <option value="PagoUnico">Pago Único (Ej: Anual $300.000)</option>
                        <option value="Mensual">Suscripción Mensual</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">N° Factura / Cuenta Cobro</label>
                      <input
                        type="text"
                        placeholder="Ej: FAC-2026-001 (opcional)"
                        value={invoiceNumber}
                        onChange={(e) => setInvoiceNumber(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Alcance / Descripción del Software</label>
                    <input
                      type="text"
                      placeholder="Ej: Licencia anual de uso InventariosApp, soporte remoto y actualizaciones"
                      value={serviceDescription}
                      onChange={(e) => setServiceDescription(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Prestador / Marca (en el contrato)</label>
                      <input
                        type="text"
                        placeholder="Ej: Luis Hernández — HernanBern"
                        value={providerName}
                        onChange={(e) => setProviderName(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">C.C. / NIT del Prestador</label>
                      <input
                        type="text"
                        placeholder="Ej: Tu número de cédula"
                        value={providerId}
                        onChange={(e) => setProviderId(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Destinación Legal del Contrato *</label>
                  <select
                    value={contractDestination}
                    onChange={(e) => setContractDestination(e.target.value as 'Vivienda' | 'Comercial')}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white font-medium"
                  >
                    <option value="Vivienda">🏠 Vivienda Urbana Familiar (Ley 820 de 2003 - Apto, Casa)</option>
                    <option value="Comercial">🏪 Local Comercial / Establecimiento de Comercio (Código de Comercio)</option>
                  </select>
                  <span className="text-[11px] text-slate-400 mt-1 block">
                    {contractDestination === 'Comercial'
                      ? 'Régimen mercantil (Arts. 518-524 C.Co.): Cláusulas de local comercial, prohibido uso para vivienda, permite depósito en garantía.'
                      : 'Régimen residencial (Ley 820 de 2003): Cláusulas de vivienda familiar, prohibido exigir depósitos en efectivo.'}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Inmueble / Bien *</label>
                  <select
                    required
                    value={propertyId}
                    onChange={(e) => {
                      const pid = e.target.value;
                      setPropertyId(pid);
                      const chosenProp = properties.find(p => p.id === pid);
                      if (chosenProp) {
                        if (chosenProp.type === 'Servicio Software') {
                          setContractCategory('ServicioSoftware');
                          setBillingMode('PagoUnico');
                          if (monthlyRent === 1500000) setMonthlyRent(300000);
                        } else {
                          setContractDestination(isCommercialProperty(chosenProp) ? 'Comercial' : 'Vivienda');
                        }
                      }
                    }}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
                  >
                    <option value="">Seleccione inmueble...</option>
                    {properties.map((p) => (
                      <option key={p.id} value={p.id}>{p.name} ({p.status})</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Arrendatario *</label>
                  <select
                    required
                    value={tenantContactId}
                    onChange={(e) => setTenantContactId(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
                  >
                    <option value="">Seleccione arrendatario...</option>
                    {tenantContacts.map((t) => (
                      <option key={t.id} value={t.id}>{t.fullName} ({t.docNumber})</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Fecha de Inicio *</label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Plazo (Meses) *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    placeholder="12"
                    value={durationMonths}
                    onChange={(e) => {
                      const v = e.target.value;
                      setDurationMonths(v === '' ? '' : Number(v));
                    }}
                    onFocus={(e) => e.target.select()}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {contractCategory === 'ServicioSoftware'
                      ? (billingMode === 'PagoUnico' ? 'Valor Pago Único (COP) *' : 'Valor Mensual (COP) *')
                      : 'Canon Mensual (COP) *'}
                  </label>
                  <input
                    type="number"
                    min={50000}
                    step={10000}
                    required
                    placeholder="0"
                    value={monthlyRent}
                    onChange={(e) => {
                      const v = e.target.value;
                      setMonthlyRent(v === '' ? '' : Number(v));
                    }}
                    onFocus={(e) => e.target.select()}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 font-semibold text-slate-900"
                  />
                </div>
              </div>

              {/* Advertencia Legal sobre Depósitos en Efectivo */}
              {isResidential ? (
                <div className="p-3 bg-blue-50 rounded-xl border border-blue-200 text-xs text-blue-900 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-blue-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Ley 820 de 2003 (Art. 16) — Vivienda Urbana:</p>
                    <p className="text-[11px] text-blue-800 mt-0.5">
                      En vivienda urbana están <strong>prohibidos los depósitos en dinero en efectivo</strong>. Las garantías deben formalizarse mediante fiadores/codeudores o pólizas de fianza inmobiliaria.
                    </p>
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Depósito en Garantía (COP)</label>
                  <input
                    type="number"
                    placeholder="0"
                    value={depositAmount}
                    onChange={(e) => {
                      const v = e.target.value;
                      setDepositAmount(v === '' ? '' : Number(v));
                    }}
                    onFocus={(e) => e.target.select()}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Observaciones / Condiciones Especiales</label>
                <textarea
                  rows={2}
                  placeholder="Ej: Incluye parqueadero cubierto no. 14 y depósito no. 5."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                />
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
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-xs transition-colors"
                >
                  Generar y Enviar a Firma
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Terminar Contrato */}
      {showTerminateModal && selectedContractForTerminate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200">
            <h2 className="text-lg font-bold text-red-600 mb-1">Terminar Contrato</h2>
            <p className="text-xs text-slate-500 mb-4">
              Formalización de terminación y restitución de inmueble conforme a la ley
            </p>

            <div className="space-y-3 mb-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Motivo de Terminación</label>
                <select
                  value={terminateReason}
                  onChange={(e) => setTerminateReason(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
                >
                  <option value="Mutuo acuerdo">Mutuo acuerdo</option>
                  <option value="Vencimiento de plazo pactado">Vencimiento de plazo pactado</option>
                  <option value="Incumplimiento de canon (Mora)">Incumplimiento de canon (Mora)</option>
                  <option value="Restitución voluntaria">Restitución voluntaria</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Estado Final de Cuentas (Saldo COP)</label>
                <input
                  type="number"
                  placeholder="0"
                  value={finalBalance}
                  onChange={(e) => {
                    const v = e.target.value;
                    setFinalBalance(v === '' ? '' : Number(v));
                  }}
                  onFocus={(e) => e.target.select()}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                />
                <span className="text-[11px] text-slate-400">0 si está a paz y salvo. Si hay deuda, indique el valor pendiente.</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowTerminateModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmTerminate}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-xl shadow-xs transition-colors"
              >
                Confirmar Terminación
              </button>
            </div>
          </div>
        </div>
      )}


      {/* Modal Enviar Contrato y Solicitar Firma */}
      {selectedContractForShare && (() => {
        const shareProp = properties.find(p => p.id === selectedContractForShare.propertyId);
        const shareTenant = tenantContacts.find(t => t.id === selectedContractForShare.tenantContactId);
        const shareSignUrl = `${window.location.origin}/?signContractId=${selectedContractForShare.id}${selectedSignerId ? `&signerId=${encodeURIComponent(selectedSignerId)}` : ''}`;

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto animate-in fade-in duration-200">
            <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto transform transition-all animate-in zoom-in-95 duration-150">
              {/* Header */}
              <div className="flex items-start justify-between gap-3 mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center shadow-xs">
                    <Send className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider bg-blue-100/80 text-blue-800 px-2.5 py-0.5 rounded-full">
                        Firma Electrónica (Ley 527 de 1999)
                      </span>
                    </div>
                    <h2 className="text-lg font-bold text-slate-900 mt-0.5">
                      Enviar Contrato y Solicitar Firma
                    </h2>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedContractForShare(null)}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <p className="text-xs text-slate-500 mb-4">
                Envía el contrato al arrendador o arrendatario para que revise las cláusulas y estampe su firma electrónica segura con código OTP desde su celular o computador.
              </p>

              {/* Resumen del Contrato */}
              <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 text-xs space-y-1.5 mb-4">
                <div className="flex justify-between">
                  <span className="text-slate-500">Inmueble / Bien:</span>
                  <strong className="text-slate-800">{shareProp?.name || 'Inmueble'}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">{selectedContractForShare.contractCategory === 'ServicioSoftware' ? 'Prestador:' : 'Arrendador (Propietario):'}</span>
                  <strong className="text-slate-800">{selectedContractForShare.providerName || currentTenant.name} ({selectedContractForShare.providerId || currentTenant.nitOrId})</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Arrendatario (Inquilino):</span>
                  <strong className="text-slate-800">{shareTenant?.fullName || 'Arrendatario'}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Canon Mensual:</span>
                  <strong className="text-blue-700 font-bold">{formatCOP(selectedContractForShare.monthlyRent)}</strong>
                </div>
              </div>

              {/* Selector de Destinatario */}
              <div className="space-y-3 mb-4">
                <label className="block text-xs font-semibold text-slate-700">
                  ¿A quién deseas enviarle la solicitud de firma?
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSignerId(null);
                      handleSelectRecipient('arrendatario');
                    }}
                    className={`p-3 rounded-2xl border text-left transition-all ${
                      shareRecipientType === 'arrendatario'
                        ? 'border-blue-500 bg-blue-50/60 ring-2 ring-blue-500/20'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <span className="text-xs font-bold block text-slate-900">👤 Al Cliente / Arrendatario</span>
                    <span className="text-[11px] text-slate-500 block truncate mt-0.5">{shareTenant?.fullName || 'Cliente'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSignerId(null);
                      handleSelectRecipient('arrendador');
                    }}
                    className={`p-3 rounded-2xl border text-left transition-all ${
                      shareRecipientType === 'arrendador'
                        ? 'border-blue-500 bg-blue-50/60 ring-2 ring-blue-500/20'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <span className="text-xs font-bold block text-slate-900">🏢 Al Prestador / Arrendador</span>
                    <span className="text-[11px] text-slate-500 block truncate mt-0.5">{selectedContractForShare.providerName || currentTenant.name || 'Prestador'}</span>
                  </button>

                  {selectedContractForShare.additionalSigners?.map((signer) => (
                    <button
                      key={signer.id}
                      type="button"
                      onClick={() => {
                        setShareRecipientType(signer.id);
                        setSelectedSignerId(signer.id);
                        setShareName(signer.fullName);
                        setSharePhone(signer.phone || '');
                        setShareEmail(signer.email || '');
                      }}
                      className={`p-3 rounded-2xl border text-left transition-all ${
                        shareRecipientType === signer.id
                          ? 'border-indigo-500 bg-indigo-50/60 ring-2 ring-indigo-500/20'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <span className="text-xs font-bold block text-slate-900">🤝 {signer.roleLabel || 'Co-firmante'}</span>
                      <span className="text-[11px] text-slate-500 block truncate mt-0.5">{signer.fullName}</span>
                    </button>
                  ))}
                </div>

                {/* Datos de contacto del destinatario */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Teléfono / WhatsApp</label>
                    <input
                      type="text"
                      value={sharePhone}
                      onChange={(e) => setSharePhone(e.target.value)}
                      placeholder="3101234567"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Correo Electrónico</label>
                    <input
                      type="email"
                      value={shareEmail}
                      onChange={(e) => setShareEmail(e.target.value)}
                      placeholder="correo@ejemplo.com"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200"
                    />
                  </div>
                </div>
              </div>

              {/* Enlace directo */}
              <div className="mb-5">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Enlace Seguro de Firma Electrónica
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={shareSignUrl}
                    className="flex-1 px-3 py-2 text-xs bg-slate-50 rounded-xl border border-slate-200 font-mono text-slate-600 truncate select-all"
                  />
                  <button
                    type="button"
                    onClick={handleCopySignLink}
                    className="px-3 py-2 text-xs font-semibold rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors shrink-0 flex items-center gap-1.5"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copiar</span>
                  </button>
                </div>
              </div>

              {/* Vista previa Código QR si está activo */}
              {showQrCode && qrCodeDataUrl && (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl flex flex-col items-center justify-center text-center animate-in fade-in zoom-in-95 mb-4">
                  <img src={qrCodeDataUrl} alt="Código QR de Firma" className="w-44 h-44 rounded-xl shadow-xs bg-white p-2 border border-slate-200" />
                  <p className="text-xs font-bold text-slate-900 mt-2">Escanear para Firmar en Celular</p>
                  <p className="text-[11px] text-slate-500 max-w-xs mt-0.5">
                    Apunta con la cámara de cualquier teléfono móvil para abrir el contrato y firmar con OTP de inmediato.
                  </p>
                </div>
              )}

              {/* Botones de Despacho Multicanal */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Selecciona el canal de envío:
                </label>

                {/* Correo Certificado (Certmail) con Contrato + Factura */}
                <div className="p-3.5 bg-indigo-50/70 border border-indigo-200 rounded-2xl space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-indigo-900 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-indigo-600" />
                      Correo Certificado (Certmail)
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowCertmailKeyInput(!showCertmailKeyInput)}
                      className="text-[11px] font-semibold text-indigo-600 hover:underline"
                    >
                      {showCertmailKeyInput ? 'Ocultar API Key' : 'Configurar API Key'}
                    </button>
                  </div>

                  {showCertmailKeyInput && (
                    <input
                      type="password"
                      value={certmailApiKey}
                      onChange={(e) => setCertmailApiKey(e.target.value)}
                      placeholder="cm_live_... (opcional si ya está en server/.env)"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-indigo-200 bg-white font-mono"
                    />
                  )}

                  <button
                    type="button"
                    disabled={isSendingCertmail}
                    onClick={handleSendCertifiedEmail}
                    className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-semibold text-xs rounded-xl shadow-xs transition-all"
                  >
                    <Mail className="w-4 h-4" />
                    <span>
                      {isSendingCertmail
                        ? 'Adjuntando PDFs y enviando por Correo Certificado...'
                        : 'Enviar Contrato + Comprobante por Correo Certificado'}
                    </span>
                  </button>
                  <p className="text-[11px] text-indigo-700 leading-tight">
                    Adjunta automáticamente el Contrato PDF y el Comprobante de Pago PDF (Nequi/Bre-B 3204571811), incluye el enlace de firma electrónica y registra acuse de entrega y lectura certificado.
                  </p>
                </div>

                {/* WhatsApp Principal */}
                <button
                  type="button"
                  onClick={handleSendWhatsApp}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-xl shadow-xs transition-all hover:shadow-md"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>Enviar por WhatsApp (1-Clic)</span>
                </button>

                {/* Recibo WhatsApp con Plantilla InventariosApp (factura_venta_pos) */}
                <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                      <Receipt className="w-4 h-4 text-emerald-600" />
                      Recibo WhatsApp (Plantilla InventariosApp)
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowWaConfigInput(!showWaConfigInput)}
                      className="text-[11px] font-semibold text-emerald-700 hover:underline"
                    >
                      {showWaConfigInput ? 'Ocultar Token' : 'Configurar Token Meta'}
                    </button>
                  </div>

                  {showWaConfigInput && (
                    <div className="space-y-1.5">
                      <input
                        type="password"
                        value={waTokenInput}
                        onChange={(e) => setWaTokenInput(e.target.value)}
                        placeholder="Token Meta Graph API (EAA...)"
                        className="w-full px-3 py-1.5 text-xs rounded-xl border border-emerald-200 bg-white font-mono"
                      />
                      <input
                        type="text"
                        value={waPhoneIdInput}
                        onChange={(e) => setWaPhoneIdInput(e.target.value)}
                        placeholder="Phone Number ID (1519144274609373)"
                        className="w-full px-3 py-1.5 text-xs rounded-xl border border-emerald-200 bg-white font-mono"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={isSendingWaReceipt}
                      onClick={handleSendWhatsAppReceiptTemplate}
                      className="flex items-center justify-center gap-1.5 px-3 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-semibold text-[11px] rounded-xl transition-colors"
                    >
                      <Receipt className="w-3.5 h-3.5" />
                      <span>{isSendingWaReceipt ? 'Enviando...' : 'Plantilla Oficial Meta'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleOpenWhatsAppReceiptWeb}
                      className="flex items-center justify-center gap-1.5 px-3 py-2 bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-semibold text-[11px] rounded-xl transition-colors"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Formato Recibo (Web)</span>
                    </button>
                  </div>
                </div>

                {/* Canales Secundarios: Telegram, SMS y Correo */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={handleSendTelegram}
                    className="flex items-center justify-center gap-1.5 px-3 py-2.5 bg-sky-500 hover:bg-sky-600 text-white font-semibold text-xs rounded-xl transition-colors shadow-2xs"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Telegram</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSendSms}
                    className="flex items-center justify-center gap-1.5 px-3 py-2.5 bg-slate-800 hover:bg-slate-900 text-white font-semibold text-xs rounded-xl transition-colors shadow-2xs"
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>Mensaje SMS</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSendEmail}
                    className="flex items-center justify-center gap-1.5 px-3 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-xl transition-colors shadow-2xs"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Correo Email</span>
                  </button>
                </div>

                {/* Otros Medios: Compartir Nativo (Android/iOS), QR y Descarga */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleNativeShare}
                    className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 transition-colors"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Otras Apps...</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowQrCode(!showQrCode)}
                    className={`flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl transition-colors ${
                      showQrCode
                        ? 'bg-purple-600 text-white'
                        : 'bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200'
                    }`}
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>{showQrCode ? 'Ocultar QR' : 'Código QR'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const c = selectedContractForShare;
                      setSelectedContractForShare(null);
                      onOpenSignFlow(c);
                    }}
                    className="col-span-2 sm:col-span-1 flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                  >
                    <FileSignature className="w-3.5 h-3.5" />
                    <span>Firmar Ahora</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal Editar Contrato */}
      {editingContract && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 max-h-[90vh] overflow-y-auto">
            <h2 className="text-lg font-bold text-slate-900 mb-1">Editar Datos del Contrato</h2>
            <p className="text-xs text-slate-500 mb-4">
              Corrige el canon mensual pactado, fecha de inicio o duración en meses si hubo un error.
            </p>

            <form onSubmit={handleSaveEditContract} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Destinación Legal del Contrato *</label>
                <select
                  value={editDestination}
                  onChange={(e) => setEditDestination(e.target.value as 'Vivienda' | 'Comercial')}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white font-medium"
                >
                  <option value="Vivienda">🏠 Vivienda Urbana Familiar (Ley 820 de 2003)</option>
                  <option value="Comercial">🏪 Local Comercial / Negocio (Código de Comercio)</option>
                </select>
                <span className="text-[11px] text-slate-400 mt-0.5 block">
                  Cambia el régimen legal y las cláusulas del contrato entre Vivienda y Local Comercial.
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {editingContract.contractCategory === 'ServicioSoftware'
                    ? (editingContract.billingMode === 'PagoUnico' ? 'Valor Pago Único (COP) *' : 'Valor Mensual (COP) *')
                    : 'Canon Mensual (COP) *'}
                </label>
                <div className="relative">
                  <DollarSign className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="number"
                    required
                    min={1000}
                    value={editRent}
                    onChange={(e) => setEditRent(Number(e.target.value))}
                    className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-200 font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Prestador / Empresa</label>
                  <input
                    type="text"
                    placeholder="Ej: Luis Hernández — HernanBern"
                    value={editProviderName}
                    onChange={(e) => setEditProviderName(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">C.C. / NIT Prestador</label>
                  <input
                    type="text"
                    placeholder="Tu cédula (sin NIT aún)"
                    value={editProviderId}
                    onChange={(e) => setEditProviderId(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                  />
                </div>
              </div>

              {editingContract.contractCategory === 'ServicioSoftware' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">N° Comprobante de Pago</label>
                    <input
                      type="text"
                      placeholder="CP-134-2026"
                      value={editInvoiceNumber}
                      onChange={(e) => setEditInvoiceNumber(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Alcance del Servicio</label>
                    <input
                      type="text"
                      placeholder="Licencia anual..."
                      value={editServiceDescription}
                      onChange={(e) => setEditServiceDescription(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Fecha de Inicio *</label>
                  <input
                    type="date"
                    required
                    value={editStartDate}
                    onChange={(e) => setEditStartDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Duración (Meses) *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={120}
                    value={editDuration}
                    onChange={(e) => setEditDuration(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                  />
                </div>
              </div>

              {/* Firmantes Adicionales (Socios / Co-firmantes) */}
              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">Firmantes Adicionales ({editAdditionalSigners.length})</span>
                  {!editAdditionalSigners.some(s => s.docNumber === '79850546') && (
                    <button
                      type="button"
                      onClick={() => setEditAdditionalSigners(prev => [
                        ...prev,
                        {
                          id: 'signer_' + Math.random().toString(36).substring(2, 9),
                          fullName: 'Juan Carlos Martínez Ramos',
                          docType: 'CC',
                          docNumber: '79850546',
                          phone: '3144433822',
                          email: 'juancamara28@gmail.com',
                          roleLabel: 'Socio / Co-Prestador'
                        }
                      ])}
                      className="text-[11px] font-semibold px-2 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100"
                    >
                      + Socio Juan Carlos
                    </button>
                  )}
                </div>

                {editAdditionalSigners.map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-2 bg-white p-2 rounded-xl border border-slate-200 text-[11px]">
                    <div className="truncate">
                      <strong className="text-slate-800">{s.fullName}</strong> ({s.docNumber}) · <span className="text-indigo-600">{s.roleLabel || 'Co-firmante'}</span>
                      <div className="text-slate-400 truncate">{s.email} {s.phone ? `· ${s.phone}` : ''}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditAdditionalSigners(prev => prev.filter(item => item.id !== s.id))}
                      className="text-red-500 hover:text-red-700 font-bold px-2 py-1"
                    >
                      Quitar
                    </button>
                  </div>
                ))}

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <input
                    type="text"
                    placeholder="Nombre completo"
                    value={newEditSignerName}
                    onChange={(e) => setNewEditSignerName(e.target.value)}
                    className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                  />
                  <input
                    type="text"
                    placeholder="Cédula / NIT"
                    value={newEditSignerDoc}
                    onChange={(e) => setNewEditSignerDoc(e.target.value)}
                    className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                  />
                  <input
                    type="text"
                    placeholder="Celular"
                    value={newEditSignerPhone}
                    onChange={(e) => setNewEditSignerPhone(e.target.value)}
                    className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                  />
                  <input
                    type="email"
                    placeholder="Correo electrónico"
                    value={newEditSignerEmail}
                    onChange={(e) => setNewEditSignerEmail(e.target.value)}
                    className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                  />
                  <input
                    type="text"
                    placeholder="Rol (ej: Socio / Co-Prestador)"
                    value={newEditSignerRole}
                    onChange={(e) => setNewEditSignerRole(e.target.value)}
                    className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                  />
                  <button
                    type="button"
                    onClick={handleAddEditSigner}
                    className="px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-slate-800 hover:bg-slate-900 text-white"
                  >
                    + Añadir Firmante
                  </button>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingContract(null)}
                  className="px-4 py-2 text-xs font-semibold rounded-xl text-slate-600 hover:bg-slate-100 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isEditingSaving}
                  className="px-4 py-2 text-xs font-semibold rounded-xl bg-amber-600 hover:bg-amber-700 text-white transition-colors"
                >
                  {isEditingSaving ? 'Guardando...' : 'Guardar Cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
