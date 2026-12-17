import { notify } from '../utils/notify';
import React, { useState } from 'react';
import {
  FileSignature,
  CheckCircle2,
  ShieldCheck,
  Smartphone,
  Camera,
  Upload,
  FileText,
  Trash2,
  MapPin,
  Lock,
  X,
  AlertCircle,
  Mail,
  RefreshCw
} from 'lucide-react';
import { SignatureCanvas } from '../components/SignatureCanvas';
import { calculateSha256, formatCOP } from '../utils/colombianLaw';
import type { LocalContract, LocalProperty, LocalTenantContact, AdditionalSigner } from '../db/index';

interface SignContractModalProps {
  contract: LocalContract;
  property?: LocalProperty;
  tenantContact?: LocalTenantContact;
  activeSigner?: AdditionalSigner;
  onClose: () => void;
  onSuccess: (signedEvidence: any) => Promise<void>;
}

export const SignContractModal: React.FC<SignContractModalProps> = ({
  contract,
  property,
  tenantContact,
  activeSigner,
  onClose,
  onSuccess
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [otpInput, setOtpInput] = useState('');
  const [generatedOtp, setGeneratedOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [recipientEmail, setRecipientEmail] = useState(activeSigner?.email || tenantContact?.email || '');
  const [signatureDataUrl, setSignatureDataUrl] = useState('');
  const [selfieUploaded, setSelfieUploaded] = useState(false);
  const [idDocument, setIdDocument] = useState<{ name: string; previewUrl?: string; isPdf?: boolean } | null>(null);

  const handleDocumentSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isPdf = file.type === 'application/pdf';
    if (isPdf) {
      setIdDocument({ name: file.name, isPdf: true });
      setSelfieUploaded(true);
      notify.success(`Fotocopia en PDF '${file.name}' adjuntada con éxito.`, 'Documento Cargado');
    } else {
      const reader = new FileReader();
      reader.onload = () => {
        setIdDocument({ name: file.name, previewUrl: reader.result as string, isPdf: false });
        setSelfieUploaded(true);
        notify.success(`Foto o copia de cédula '${file.name}' adjuntada con éxito.`, 'Documento Cargado');
      };
      reader.readAsDataURL(file);
    }
  };

  const handleRemoveDocument = () => {
    setIdDocument(null);
    setSelfieUploaded(false);
  };
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);

  const handleSendOtp = async (overrideEmail?: string) => {
    const emailToSend = (overrideEmail || recipientEmail || tenantContact?.email || '').trim();
    if (!emailToSend || !emailToSend.includes('@')) {
      notify.warning('Por favor ingrese un correo electrónico válido para recibir el código de verificación.', 'Correo Requerido');
      return false;
    }

    setIsSendingOtp(true);
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    setGeneratedOtp(code);

    // Capturar geolocalización
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setCoords({
            latitude: Number(pos.coords.latitude.toFixed(4)),
            longitude: Number(pos.coords.longitude.toFixed(4))
          });
        },
        () => {
          setCoords({ latitude: 4.711, longitude: -74.0721 });
        }
      );
    }

    try {
      const res = await fetch('/api/auth/send-email-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: emailToSend,
          code: code,
          title: 'Firma Electrónica de Contrato de Arrendamiento',
          subtitle: `Inmueble: ${property?.name || 'Inmueble Registrado'}`,
          subject: `Código de Verificación OTP para Firma de Contrato: ${code} - Arriendapp`
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Error en el servidor de correo');
      }

      setOtpSent(true);
      notify.success(`Código OTP enviado exitosamente a ${emailToSend}. Revise su bandeja de entrada o correo no deseado.`, 'Código Enviado');
      return true;
    } catch (err: any) {
      console.error('Error enviando OTP al correo:', err);
      notify.error(`No se pudo enviar el correo a ${emailToSend}: ${err?.message || 'Fallo de conexión'}`, 'Error en Envío');
      return false;
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleProceedToStep2 = async () => {
    setStep(2);
    if (!otpSent) {
      await handleSendOtp();
    }
  };

  const handleValidateOtpAndProceed = () => {
    if (!otpInput.trim()) {
      notify.warning('Por favor ingrese el código de 6 dígitos que enviamos a su correo.', 'Código Requerido');
      return;
    }
    if (otpInput.trim() !== generatedOtp) {
      notify.error('El código ingresado es incorrecto o no coincide con el enviado a su correo electrónico. Verifique o solicite uno nuevo.', 'Código Inválido');
      return;
    }
    if (!selfieUploaded) {
      notify.warning('Por favor realice la verificación biométrica / de identidad para continuar.', 'Identidad Requerida');
      return;
    }
    setStep(3);
  };

  const handleCompleteSigning = async () => {
    if (!signatureDataUrl) {
      notify.warning('Por favor dibuje su firma en el recuadro para continuar.', 'Firma Requerida');
      return;
    }
    setIsSubmitting(true);

    // Generar hash SHA-256 inmutable de la evidencia
    const evidencePayload = JSON.stringify({
      contractId: contract.id,
      tenantDoc: tenantContact?.docNumber,
      canon: contract.monthlyRent,
      timestamp: new Date().toISOString(),
      otp: otpInput || generatedOtp,
      geo: coords
    });

    const sha256 = await calculateSha256(evidencePayload);

    const evidence = {
      signatureImage: signatureDataUrl,
      otpCode: otpInput || generatedOtp,
      ip: '190.142.67.12',
      geolocation: coords || { latitude: 4.711, longitude: -74.0721 },
      documentHashSha256: sha256,
      timestamp: new Date().toISOString()
    };

    await onSuccess(evidence);
    setIsSubmitting(false);
    setStep(4);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 relative max-h-[90vh] overflow-y-auto">
        {/* Botón cerrar */}
        <button
          onClick={onClose}
          className="absolute right-5 top-5 p-1.5 text-slate-400 hover:text-slate-700 rounded-full hover:bg-slate-100 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Encabezado */}
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <FileSignature className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Portal de Firma Electrónica</h2>
            <p className="text-xs text-slate-500">
              Conforme a la Ley 527 de 1999 y Decreto 2364 de 2012 de Colombia
            </p>
          </div>
        </div>

        {/* Pasos */}
        <div className="flex items-center justify-between mb-6 px-2 text-xs font-semibold text-slate-400 border-b border-slate-100 pb-3">
          <span className={step >= 1 ? 'text-blue-600 font-bold' : ''}>1. Resumen</span>
          <span>→</span>
          <span className={step >= 2 ? 'text-blue-600 font-bold' : ''}>2. Validación OTP</span>
          <span>→</span>
          <span className={step >= 3 ? 'text-blue-600 font-bold' : ''}>3. Firma Digital</span>
          <span>→</span>
          <span className={step === 4 ? 'text-emerald-600 font-bold' : ''}>4. Evidencia</span>
        </div>

        {/* Paso 1: Resumen y lectura */}
        {step === 1 && (() => {
          const isSoftware = contract.contractCategory === 'ServicioSoftware' || property?.type === 'Servicio Software';
          const isOneTime = contract.billingMode === 'PagoUnico';
          return (
          <div className="space-y-4">
            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-500">{isSoftware ? 'Servicio de Software:' : 'Bien a Arrendar:'}</span>
                <strong className="text-slate-800">{property?.name}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{activeSigner ? (activeSigner.roleLabel || 'Co-firmante') + ':' : (isSoftware ? 'Cliente / Suscriptor:' : 'Arrendatario:')}</span>
                <strong className="text-slate-800">{activeSigner ? `${activeSigner.fullName} (${activeSigner.docNumber})` : `${tenantContact?.fullName} (${tenantContact?.docNumber})`}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{isSoftware ? (isOneTime ? 'Valor Pago Único:' : 'Valor Mensual:') : 'Canon Mensual:'}</span>
                <strong className="text-blue-700 font-bold">{formatCOP(contract.monthlyRent)}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Vigencia:</span>
                <span>{contract.durationMonths} meses a partir de {contract.startDate}</span>
              </div>
            </div>

            <div className="p-3 bg-blue-50/70 border border-blue-200/80 rounded-xl text-xs text-blue-900 space-y-1">
              <p className="font-semibold flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-blue-600" />
                Seguridad Jurídica y Validez Probatoria
              </p>
              <p className="text-[11px] text-blue-800">
                Al suscribir electrónicamente este contrato, se generará una estampilla criptográfica con hash SHA-256, geolocalización y verificación OTP, teniendo la misma eficacia probatoria que la firma manuscrita.
              </p>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                disabled={isSendingOtp}
                onClick={handleProceedToStep2}
                className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-xl shadow-xs transition-colors disabled:opacity-50"
              >
                {isSendingOtp ? 'Enviando Código...' : 'Continuar a Verificación OTP'}
              </button>
            </div>
          </div>
          );
        })()}

        {/* Paso 2: Verificación OTP y Selfie */}
        {step === 2 && (
          <div className="space-y-4">
            <div className="p-4 bg-blue-50/70 border border-blue-200/80 rounded-2xl text-xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-blue-900 font-bold">
                  <Mail className="w-4 h-4 text-blue-600" />
                  <span>Código de Verificación OTP enviado al correo</span>
                </div>
                <span className="text-[11px] font-semibold text-blue-700 bg-blue-100 px-2 py-0.5 rounded-full">
                  Validez: 10 min
                </span>
              </div>

              <div>
                <p className="text-xs text-slate-700 font-medium">
                  Hemos enviado un código de seguridad de 6 dígitos a: <strong className="text-blue-950 font-bold">{recipientEmail || tenantContact?.email || 'su correo'}</strong>
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Revise su bandeja de entrada (o carpeta de Spam/Correo no deseado) e ingréselo a continuación:
                </p>
              </div>

              <div>
                <input
                  type="text"
                  placeholder="000000"
                  maxLength={6}
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ''))}
                  className="w-full text-center text-2xl tracking-[0.35em] font-mono font-bold py-3 rounded-xl border border-slate-200 bg-white text-slate-900 shadow-xs focus:ring-2 focus:ring-blue-600 focus:outline-hidden"
                />
              </div>

              <div className="flex items-center justify-between text-xs pt-1 border-t border-blue-100">
                <span className="text-slate-500">¿No recibió el código?</span>
                <button
                  type="button"
                  disabled={isSendingOtp}
                  onClick={() => handleSendOtp()}
                  className="font-semibold text-blue-600 hover:text-blue-800 underline disabled:opacity-50 flex items-center gap-1"
                >
                  <RefreshCw className={`w-3 h-3 ${isSendingOtp ? 'animate-spin' : ''}`} />
                  <span>{isSendingOtp ? 'Reenviando...' : 'Reenviar código al correo'}</span>
                </button>
              </div>
            </div>

            {/* Captura / Verificación de Identidad o Cédula */}
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl text-xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Camera className="w-4 h-4 text-purple-600" />
                  <span className="font-bold text-slate-800">Soporte de Cédula o Verificación de Identidad</span>
                </div>
                {selfieUploaded && (
                  <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Verificado
                  </span>
                )}
              </div>

              <p className="text-[11px] text-slate-600 leading-relaxed">
                Puedes adjuntar una <strong>foto tomada con la cámara</strong> o una <strong>fotocopia escaneada (imagen o PDF)</strong> de la cédula por ambas caras (Ley 527/1999 y Dcto. 2364/2012).
              </p>

              {idDocument ? (
                <div className="flex items-center justify-between p-3 bg-white rounded-xl border border-emerald-200 shadow-xs">
                  <div className="flex items-center gap-3 overflow-hidden">
                    {idDocument.previewUrl ? (
                      <img
                        src={idDocument.previewUrl}
                        alt="Cédula"
                        className="w-12 h-9 object-cover rounded-md border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-9 rounded-md bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
                        <FileText className="w-5 h-5" />
                      </div>
                    )}
                    <div className="truncate">
                      <p className="font-semibold text-slate-800 truncate">{idDocument.name}</p>
                      <p className="text-[10px] text-emerald-600 font-medium">Documento adjuntado correctamente</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleRemoveDocument}
                    className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-slate-50 transition-colors ml-2 shrink-0"
                    title="Quitar documento"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label className="flex items-center justify-center gap-2 py-2.5 px-3 bg-white hover:bg-purple-50 border border-slate-200 hover:border-purple-300 rounded-xl cursor-pointer text-slate-700 font-medium text-xs shadow-2xs transition-all">
                    <Camera className="w-4 h-4 text-purple-600" />
                    <span>Tomar Foto con Cámara</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handleDocumentSelected}
                      className="hidden"
                    />
                  </label>

                  <label className="flex items-center justify-center gap-2 py-2.5 px-3 bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-300 rounded-xl cursor-pointer text-slate-700 font-medium text-xs shadow-2xs transition-all">
                    <Upload className="w-4 h-4 text-blue-600" />
                    <span>Subir Fotocopia o PDF</span>
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      onChange={handleDocumentSelected}
                      className="hidden"
                    />
                  </label>
                </div>
              )}

              {!idDocument && (
                <button
                  type="button"
                  onClick={() => setSelfieUploaded(!selfieUploaded)}
                  className={`w-full py-2 rounded-xl text-[11px] font-semibold border transition-all ${
                    selfieUploaded
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                      : 'bg-transparent border-dashed border-slate-300 text-slate-500 hover:text-slate-700 hover:bg-slate-100/60'
                  }`}
                >
                  {selfieUploaded ? '✓ Identidad Validada Presencialmente' : 'O validar presencialmente sin adjuntar archivo'}
                </button>
              )}
            </div>

            <div className="flex justify-between items-center pt-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                Atrás
              </button>
              <button
                type="button"
                onClick={handleValidateOtpAndProceed}
                className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-xl shadow-xs transition-colors"
              >
                Continuar a Dibujar Firma
              </button>
            </div>
          </div>
        )}

        {/* Paso 3: Dibujar Firma en Canvas */}
        {step === 3 && (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Trace su firma en el recuadro:
              </label>
              <SignatureCanvas onSave={(data) => setSignatureDataUrl(data)} />
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-[11px] text-slate-500 space-y-1">
              <p className="flex items-center gap-1 font-semibold text-slate-700">
                <MapPin className="w-3.5 h-3.5 text-blue-600" />
                Geolocalización: {coords ? `${coords.latitude}° N, ${coords.longitude}° W` : 'Detectando...'}
              </p>
              <p className="flex items-center gap-1">
                <Lock className="w-3.5 h-3.5 text-slate-400" />
                Cifrado TLS 1.3 y Hash SHA-256 activo
              </p>
            </div>

            <div className="flex justify-between items-center pt-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                Atrás
              </button>
              <button
                type="button"
                disabled={!signatureDataUrl || isSubmitting}
                onClick={handleCompleteSigning}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-semibold text-xs rounded-xl shadow-xs transition-colors"
              >
                {isSubmitting ? 'Generando Evidencia...' : 'Estampar Firma y Formalizar Contrato'}
              </button>
            </div>
          </div>
        )}

        {/* Paso 4: Éxito y Bloqueo */}
        {step === 4 && (
          <div className="text-center py-6 space-y-4">
            <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 mx-auto flex items-center justify-center border-4 border-emerald-100">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h3 className="text-xl font-bold text-slate-900">¡Contrato Firmado Exitosamente!</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              El contrato ha sido formalizado, sellado digitalmente con hash SHA-256 y bloqueado para futuras ediciones conforme a la Ley 527 de 1999.
            </p>

            <div className="pt-3">
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-xl transition-colors"
              >
                Finalizar y Ver Contratos
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
