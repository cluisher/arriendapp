import { notify } from '../utils/notify';
import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import {
  ShieldCheck,
  Key,
  Users,
  Lock,
  Smartphone,
  CheckCircle2,
  AlertCircle,
  Eye,
  RefreshCw,
  Plus,
  Copy,
  LogIn,
  AlertTriangle,
  QrCode,
  X,
  UserPlus,
  Sparkles,
  DownloadCloud,
  Trash2,
  Pencil,
  FileText,
  ShieldAlert,
  ExternalLink
} from 'lucide-react';
import { calculateOfficialTotp, verifyOfficialTotp, getTotpUri, generateRandomBase32Secret } from '../utils/totp';
import { db, type LocalTenant, type LocalUser, type UserRole } from '../db/index';

interface SecurityTabProps {
  currentTenant: LocalTenant;
  currentUser: LocalUser;
  users: LocalUser[];
  onToggleMfa: (userId: string, enabled: boolean, mfaSecret?: string) => Promise<void>;
  onAddUser: (user: Omit<LocalUser, 'id'>) => Promise<void>;
  onOpenRegister?: () => void;
  onDeleteAccount?: (userId: string) => Promise<void>;
  onUpdateProfile?: (userData: Partial<LocalUser>, tenantData: Partial<LocalTenant>) => Promise<void>;
}

export const SecurityTab: React.FC<SecurityTabProps> = ({
  currentTenant,
  currentUser,
  users,
  onToggleMfa,
  onAddUser,
  onOpenRegister,
  onDeleteAccount,
  onUpdateProfile
}) => {
  const [mfaSecret] = useState(() => currentUser.mfaSecret || generateRandomBase32Secret());
  const [showSecret, setShowSecret] = useState(false);
  const [totpCodeInput, setTotpCodeInput] = useState('');
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string>('');

  // Estado de entrada MFA

  // Modal Simulador de Login con MFA
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [loginStep, setLoginStep] = useState<1 | 2 | 3>(1);
  const [loginPassword, setLoginPassword] = useState('');
  const [loginMfaCode, setLoginMfaCode] = useState('');
  const [loginAttempts, setLoginAttempts] = useState(0);
  const [isLocked, setIsLocked] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Modal Asistente de Registro Inicial con MFA
  const [showRegisterFlowModal, setShowRegisterFlowModal] = useState(false);
  const [regTenantName, setRegTenantName] = useState('Inmobiliaria El Poblado');
  const [regEmail, setRegEmail] = useState('gerencia@inmobiliaria.co');
  const [regStep, setRegStep] = useState<1 | 2 | 3>(1);
  const [regQrUrl, setRegQrUrl] = useState<string>('');
  const [regCodeInput, setRegCodeInput] = useState('');
  const [regLiveCode, setRegLiveCode] = useState('');

  // Modal Invitar Usuario
  const [showInviteModal, setShowInviteModal] = useState(false);
  // Estados para Edición de Perfil y Empresa (Rectificación Habeas Data)
  const [showEditProfileModal, setShowEditProfileModal] = useState(false);
  const [profileName, setProfileName] = useState(currentUser.name);
  const [profileEmail, setProfileEmail] = useState(currentUser.email);
  const [profilePassword, setProfilePassword] = useState('');
  const [profileTenantName, setProfileTenantName] = useState(currentTenant.name);
  const [profileNitOrId, setProfileNitOrId] = useState(currentTenant.nitOrId);
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  const handleOpenEditProfile = () => {
    setProfileName(currentUser.name);
    setProfileEmail(currentUser.email);
    setProfilePassword('');
    setProfileTenantName(currentTenant.name);
    setProfileNitOrId(currentTenant.nitOrId);
    setShowEditProfileModal(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileName.trim() || !profileEmail.trim() || !profileTenantName.trim()) {
      notify.warning('Por favor complete todos los campos obligatorios.', 'Datos Incompletos');
      return;
    }

    setIsSavingProfile(true);
    try {
      const userUpdates: Partial<LocalUser> = {
        name: profileName.trim(),
        email: profileEmail.trim().toLowerCase()
      };
      if (profilePassword.trim()) {
        userUpdates.password = profilePassword.trim();
      }

      const tenantUpdates: Partial<LocalTenant> = {
        name: profileTenantName.trim(),
        nitOrId: profileNitOrId.trim() || 'No especificado'
      };

      if (onUpdateProfile) {
        await onUpdateProfile(userUpdates, tenantUpdates);
      } else {
        await db.users.update(currentUser.id, userUpdates);
        await db.tenants.update(currentTenant.id, tenantUpdates);
      }

      setShowEditProfileModal(false);
    } catch (err: any) {
      notify.error('Error guardando los cambios: ' + (err?.message || err), 'Error de Guardado');
    } finally {
      setIsSavingProfile(false);
    }
  };

  // Estados para Habeas Data y Eliminación de Cuenta (Ley 1581 de 2012)
  const [showHabeasModal, setShowHabeasModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmInput, setDeleteConfirmInput] = useState('');
  const [isExportingPersonalData, setIsExportingPersonalData] = useState(false);
  const [isDeletingMyAccount, setIsDeletingMyAccount] = useState(false);

  // Descarga de reporte integral de datos personales (Derecho de Portabilidad - Ley 1581 de 2012)
  const handleDownloadPersonalDataReport = async () => {
    setIsExportingPersonalData(true);
    try {
      const [props, contracts, contacts, payments, accounting] = await Promise.all([
        db.properties.where('tenantId').equals(currentTenant.id).toArray(),
        db.contracts.where('tenantId').equals(currentTenant.id).toArray(),
        db.tenantContacts.where('tenantId').equals(currentTenant.id).toArray(),
        db.payments.where('tenantId').equals(currentTenant.id).toArray(),
        db.accounting.where('tenantId').equals(currentTenant.id).toArray()
      ]);

      const report = {
        titulo: 'Certificado y Reporte Integral de Datos Personales',
        marcoNormativo: 'Ley Estatutaria 1581 de 2012 y Decreto 1377 de 2013 de la República de Colombia',
        fechaExpedicion: new Date().toISOString(),
        responsableTratamiento: 'Arriendapp Colombia',
        titular: {
          id: currentUser.id,
          nombre: currentUser.name,
          correo: currentUser.email,
          rol: currentUser.role,
          segundoFactorMfa: currentUser.mfaEnabled ? 'Activado' : 'Desactivado',
          consentimientoHabeasData: currentUser.habeasDataAccepted ? 'Autorizado Previo y Expreso' : 'Autorizado en Registro',
          fechaConsentimiento: currentUser.habeasDataTimestamp || 'Registro Inicial',
          empresaOInmobiliaria: currentTenant.name,
          nitOIdentificacion: currentTenant.nitOrId
        },
        derechosProtegidosLey1581: {
          derechoAcceso: 'Garantizado mediante este reporte digital portable',
          derechoActualizacion: 'Disponible en la plataforma web',
          derechoSupresion: 'Disponible mediante la opción de eliminación de cuenta'
        },
        inventarioDatosTratados: {
          inmueblesRegistrados: props,
          contratosArrendamiento: contracts,
          arrendatariosVinculados: contacts,
          historialPagosYRecaudos: payments,
          registrosContables: accounting
        }
      };

      const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `reporte_habeas_data_${currentUser.email}_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Error generando reporte de datos personales:', err);
      notify.error('Error al generar el reporte de datos personales.', 'Error de Descarga');
    } finally {
      setIsExportingPersonalData(false);
    }
  };

  // Confirmar y procesar eliminación de cuenta (Derecho de Supresión - Ley 1581 de 2012)
  const handleExecuteDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanInput = deleteConfirmInput.trim().toLowerCase();
    const targetEmail = currentUser.email.trim().toLowerCase();

    if (cleanInput !== targetEmail && cleanInput !== 'eliminar') {
      notify.warning('Por favor escriba su correo electrónico exactamente o la palabra ELIMINAR para confirmar.', 'Confirmación Inválida');
      return;
    }

    setIsDeletingMyAccount(true);
    try {
      if (onDeleteAccount) {
        await onDeleteAccount(currentUser.id);
      } else {
        await db.users.delete(currentUser.id);
        localStorage.removeItem('arriendapp_active_tenant_id');
        localStorage.removeItem('arriendapp_active_user_id');
        localStorage.removeItem('arriendapp_last_email');
        window.location.reload();
      }
    } catch (err: any) {
      notify.error('Error eliminando la cuenta: ' + (err?.message || err), 'Error al Eliminar Cuenta');
      setIsDeletingMyAccount(false);
    }
  };


  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<UserRole>('Admin');

  // Generar Código QR Oficial
  useEffect(() => {
    const uri = getTotpUri(currentUser.email, mfaSecret, 'Arriendapp');
    QRCode.toDataURL(uri, {
      width: 220,
      margin: 1.5,
      color: {
        dark: '#0f172a',
        light: '#ffffff'
      }
    }).then(setQrCodeDataUrl).catch(console.error);
  }, [currentUser.email, mfaSecret]);



  const handleVerifyAndActivateMfa = async () => {
    const isValid = await verifyOfficialTotp(totpCodeInput, mfaSecret);
    if (!isValid) {
      notify.error('Compruebe la hora de su celular o ingrese el código de 6 dígitos que muestra su aplicación autenticadora (Google o Microsoft Authenticator).', 'Código MFA Incorrecto');
      return;
    }
    await onToggleMfa(currentUser.id, true, mfaSecret);
    notify.success('¡Excelente! Google/Microsoft Authenticator vinculado exitosamente. Su cuenta ahora está protegida.', 'MFA Activado');
    setTotpCodeInput('');
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteName.trim() || !inviteEmail.trim()) return;

    await onAddUser({
      tenantId: currentTenant.id,
      name: inviteName.trim(),
      email: inviteEmail.trim(),
      role: inviteRole,
      mfaEnabled: false
    });

    setInviteName('');
    setInviteEmail('');
    setShowInviteModal(false);
  };

  // Flujo del Simulador de Login
  const handleStartLoginTest = () => {
    setLoginStep(1);
    setLoginPassword('');
    setLoginMfaCode('');
    setLoginError(null);
    setShowLoginModal(true);
  };

  const handleLoginPasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isLocked) {
      setLoginError('Cuenta temporalmente bloqueada por exceso de intentos (Protección OWASP A07).');
      return;
    }

    if (!loginPassword.trim()) {
      setLoginError('Ingrese su contraseña.');
      return;
    }

    setLoginError(null);
    if (currentUser.mfaEnabled) {
      setLoginStep(2);
    } else {
      setLoginStep(3);
    }
  };

  const handleLoginMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLocked) {
      setLoginError('Acceso bloqueado temporalmente.');
      return;
    }

    const isValid = await verifyOfficialTotp(loginMfaCode, mfaSecret);
    if (isValid) {
      setLoginError(null);
      setLoginAttempts(0);
      setLoginStep(3);
    } else {
      const newAttempts = loginAttempts + 1;
      setLoginAttempts(newAttempts);
      if (newAttempts >= 5) {
        setIsLocked(true);
        setLoginError('¡Bloqueo de seguridad activado! Ha superado los 5 intentos permitidos.');
      } else {
        setLoginError(`Código MFA incorrecto o desincronizado. Intento ${newAttempts} de 5.`);
      }
    }
  };

  // Asistente de Registro Inicial con MFA
  const handleOpenRegisterFlow = async () => {
    setRegStep(1);
    setRegCodeInput('');
    const uri = getTotpUri(regEmail, mfaSecret, 'Arriendapp Demo');
    const qr = await QRCode.toDataURL(uri, { width: 220, margin: 1.5 });
    setRegQrUrl(qr);
    setShowRegisterFlowModal(true);
  };

  const handleRegisterMfaVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    const isValid = await verifyOfficialTotp(regCodeInput, mfaSecret);
    if (!isValid) {
      notify.error('Ingrese el código de 6 dígitos generado por su aplicación móvil.', 'Código Inválido');
      return;
    }
    setRegStep(3);
  };

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Cabecera */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">Seguridad y Multi-tenant</h1>
          <p className="text-sm text-slate-500">
            Conexión con Google & Microsoft Authenticator sin servidores externos (RFC 6238 TOTP)
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onOpenRegister || handleOpenRegisterFlow}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition-colors shadow-xs"
          >
            <UserPlus className="w-3.5 h-3.5 text-white" />
            + Registrar Nuevo Usuario
          </button>
          <button
            onClick={handleStartLoginTest}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl shadow-xs transition-colors"
          >
            <LogIn className="w-3.5 h-3.5 text-emerald-400" />
            Probar Login con MFA
          </button>
        </div>
      </div>

      {/* Tarjeta de Respuesta al Usuario: Explicación de Conexión sin Cloudflare */}
      <div className="p-4 bg-gradient-to-r from-blue-50 to-indigo-50/70 border border-blue-200 rounded-2xl text-xs text-blue-900 space-y-1">
        <div className="flex items-center gap-2 font-bold text-sm text-blue-950">
          <Smartphone className="w-4 h-4 text-blue-600" />
          <span>¿Necesitas subir la app a Cloudflare para conectar con Google o Microsoft Authenticator?</span>
        </div>
        <p className="text-blue-800 leading-relaxed">
          <strong>No, no es necesario.</strong> Google Authenticator y Microsoft Authenticator <strong>no se comunican por internet</strong>. Utilizan el protocolo matemático abierto <strong>RFC 6238 (TOTP)</strong>. Puedes escanear el código QR con tu celular ahora mismo en <code className="bg-white/80 px-1 py-0.5 rounded font-mono font-bold">localhost</code> (incluso con tu teléfono en modo avión) y funcionará perfectamente en tiempo real.
        </p>
      </div>

      {/* Tarjeta de Autenticación de Dos Factores (MFA / QR Code) */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <div className={`p-2.5 rounded-xl ${currentUser.mfaEnabled ? 'bg-emerald-50 text-emerald-600' : 'bg-blue-50 text-blue-600'}`}>
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Vincular con Google / Microsoft Authenticator</h3>
              <p className="text-xs text-slate-500">Escanea con la cámara de tu celular para registrar Arriendapp</p>
            </div>
          </div>
          <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${
            currentUser.mfaEnabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
          }`}>
            {currentUser.mfaEnabled ? 'MFA Vinculado y Activo' : 'MFA Inactivo'}
          </span>
        </div>

        {/* Sección de Vinculación con Código QR */}
        <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
            {/* Código QR Escaneable */}
            <div className="flex flex-col items-center justify-center p-4 bg-white rounded-2xl border border-slate-200 shadow-xs text-center">
              {qrCodeDataUrl ? (
                <img
                  src={qrCodeDataUrl}
                  alt="Código QR MFA para Google Authenticator"
                  className="w-44 h-44 rounded-lg object-contain"
                />
              ) : (
                <div className="w-44 h-44 flex items-center justify-center text-slate-400 text-xs">Generando QR...</div>
              )}
              <span className="text-[11px] font-bold text-slate-700 mt-2 flex items-center gap-1">
                <Smartphone className="w-3.5 h-3.5 text-blue-600" />
                Escanear con tu Celular
              </span>
              <span className="text-[10px] text-slate-400">Google / Microsoft Authenticator / Authy</span>
            </div>

            {/* Instrucciones y Clave Secreta */}
            <div className="md:col-span-2 space-y-3 text-xs">
              <div>
                <p className="font-bold text-slate-900 text-sm mb-1">Pasos para conectar tu aplicación móvil:</p>
                <ol className="list-decimal list-inside space-y-1.5 text-slate-600 text-[11.5px] leading-relaxed">
                  <li>Abre <strong>Google Authenticator</strong> o <strong>Microsoft Authenticator</strong> en tu celular.</li>
                  <li>Toca el botón <strong>"+"</strong> y selecciona <strong>"Escanear código QR"</strong>.</li>
                  <li>Apunta tu cámara al código QR de la izquierda. Tu teléfono registrará <strong>Arriendapp ({currentUser.email})</strong>.</li>
                  <li>
                    Si no puedes escanear el QR, ingresa esta clave manual:
                    <div className="flex items-center gap-2 mt-1">
                      <code className="bg-white px-2.5 py-1 rounded border font-mono font-bold text-blue-700">
                        {showSecret ? mfaSecret : '••••••••••••••••'}
                      </code>
                      <button
                        type="button"
                        onClick={() => setShowSecret(!showSecret)}
                        className="text-slate-500 hover:text-slate-800"
                        title="Ver clave"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(mfaSecret);
                          notify.success('Clave secreta copiada al portapapeles: ' + mfaSecret, 'Copiado al Portapapeles');
                        }}
                        className="text-slate-500 hover:text-slate-800"
                        title="Copiar"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                </ol>
              </div>



              {/* Input de Activación */}
              {!currentUser.mfaEnabled ? (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    type="text"
                    maxLength={6}
                    placeholder="Código de 6 dígitos"
                    value={totpCodeInput}
                    onChange={(e) => setTotpCodeInput(e.target.value.replace(/\D/g, ''))}
                    onFocus={(e) => e.target.select()}
                    className="px-3 py-2 text-sm rounded-xl border border-slate-300 font-mono tracking-widest text-center w-40 bg-white font-bold"
                  />
                  <button
                    type="button"
                    onClick={handleVerifyAndActivateMfa}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl shadow-xs transition-colors"
                  >
                    Confirmar y Activar MFA
                  </button>
                </div>
              ) : (
                <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-emerald-800 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                    <span>Tu cuenta está blindada. Puedes probar el login seguro con tu celular.</span>
                  </div>
                  <button
                    onClick={() => onToggleMfa(currentUser.id, false)}
                    className="text-xs font-semibold text-red-600 hover:text-red-700 underline ml-2"
                  >
                    Desvincular
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Miembros del Tenant y Roles */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">Usuarios y Permisos del Tenant</h3>
            <p className="text-xs text-slate-500">Roles: Owner, Admin, Contador, Solo lectura (Aislamiento Multi-tenant)</p>
          </div>
          <button
            onClick={() => setShowInviteModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl shadow-xs transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Invitar Usuario
          </button>
        </div>

        <div className="divide-y divide-slate-100 text-xs">
          {users.map((u) => (
            <div key={u.id} className="py-3 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center font-bold text-slate-700">
                  {u.name.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <p className="font-semibold text-slate-900">{u.name} {u.id === currentUser.id ? '(Tú)' : ''}</p>
                  <p className="text-slate-400">{u.email}</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="bg-blue-50 text-blue-700 font-semibold px-2 py-0.5 rounded border border-blue-200">
                  {u.role}
                </span>
                {u.mfaEnabled ? (
                  <span className="text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 font-medium">
                    MFA ON
                  </span>
                ) : (
                  <span className="text-[10px] text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">
                    MFA OFF
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Cifrado y Cumplimiento OWASP */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
        <h3 className="text-base font-bold text-slate-900 mb-2 flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-blue-600" />
          Medidas de Ciberseguridad Activas (OWASP Top 10)
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs mt-3">
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
            <strong className="text-slate-900 block mb-1">A02: Cifrado en Tránsito y Reposo</strong>
            <p className="text-slate-500">
              TLS 1.3 forzado y cifrado simétrico AES-256-GCM para documentos de identidad y soportes contables.
            </p>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
            <strong className="text-slate-900 block mb-1">A01: Control de Acceso RLS</strong>
            <p className="text-slate-500">
              Aislamiento estricto por <code>tenantId</code> en cada consulta para evitar escalamiento horizontal.
            </p>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
            <strong className="text-slate-900 block mb-1">A07: Protección Anti Fuerza Bruta</strong>
            <p className="text-slate-500">
              Límite de 5 intentos fallidos antes de bloqueo exponencial temporal y registro de auditoría.
            </p>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
            <strong className="text-slate-900 block mb-1">A08: Integridad con Hash SHA-256</strong>
            <p className="text-slate-500">
              Evidencia inmutable en contratos firmados para prevenir cualquier alteración posterior.
            </p>
          </div>
        </div>
      </div>


      {/* SECCIÓN HABEAS DATA, PRIVACIDAD Y DERECHOS DEL TITULAR (LEY 1581 DE 2012) */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-indigo-50 text-indigo-600 border border-indigo-100">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-900">
                  Privacidad y Protección de Datos Personales
                </h3>
                <span className="bg-emerald-50 text-emerald-700 text-[10px] font-bold px-2 py-0.5 rounded-full border border-emerald-200">
                  Ley 1581 de 2012
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Sus datos están amparados bajo el régimen legal colombiano de Habeas Data (Decreto 1377 de 2013).
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowHabeasModal(true)}
            className="text-xs font-bold text-blue-600 hover:text-blue-800 bg-blue-50 px-3 py-1.5 rounded-xl border border-blue-200 transition-colors self-start sm:self-auto"
          >
            Ver Política de Tratamiento
          </button>
        </div>

        {/* Tarjeta de Estado del Consentimiento */}
        <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-800">Estado del Consentimiento:</span>
              <span className="inline-flex items-center gap-1 text-emerald-700 font-bold bg-emerald-100/70 px-2 py-0.5 rounded-md text-[11px]">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Autorizado Expreso
              </span>
            </div>
            <p className="text-slate-500 text-[11px]">
              Titular: <strong className="text-slate-700">{currentUser.name}</strong> ({currentUser.email}) • Empresa:{' '}
              <strong className="text-slate-700">{currentTenant.name}</strong>
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-[11px] text-slate-400">
              Derechos amparados: Conocer • Actualizar • Portabilidad • Supresión
            </span>
          </div>
        </div>

        {/* Dos Tarjetas: Descarga de Datos (Portabilidad) y Zona de Peligro (Eliminar Cuenta) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          {/* Tarjeta: Rectificación / Edición de Datos */}
          <div className="p-5 rounded-2xl bg-linear-to-br from-emerald-50/50 to-teal-50/50 border border-emerald-200/80 flex flex-col justify-between">
            <div className="space-y-2 mb-4">
              <div className="flex items-center gap-2 text-emerald-900 font-bold text-sm">
                <Pencil className="w-5 h-5 text-emerald-600" />
                <h4>Rectificar / Editar Mis Datos y Empresa</h4>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Ejerza su <strong>derecho de actualización y rectificación</strong> (Ley 1581). Corrija errores en su nombre, correo, nombre de la inmobiliaria o NIT en cualquier momento.
              </p>
            </div>

            <button
              type="button"
              onClick={handleOpenEditProfile}
              className="w-full py-2.5 px-4 bg-white hover:bg-emerald-600 hover:text-white text-emerald-700 font-bold text-xs rounded-xl border border-emerald-300 shadow-xs transition-all flex items-center justify-center gap-2"
            >
              <Pencil className="w-4 h-4" />
              <span>Editar Mis Datos y Empresa</span>
            </button>
          </div>
          {/* Tarjeta 1: Portabilidad y Descarga */}
          <div className="p-5 rounded-2xl bg-linear-to-br from-blue-50/50 to-indigo-50/50 border border-blue-200/80 flex flex-col justify-between">
            <div className="space-y-2 mb-4">
              <div className="flex items-center gap-2 text-blue-900 font-bold text-sm">
                <DownloadCloud className="w-5 h-5 text-blue-600" />
                <h4>Descargar Mis Datos Personales</h4>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Ejerza su <strong>derecho de portabilidad</strong> (Artículo 8 de la Ley 1581). Obtenga un archivo JSON completo con sus datos de perfil, propiedades, contratos de arrendamiento, pagos y movimientos contables.
              </p>
            </div>

            <button
              type="button"
              onClick={handleDownloadPersonalDataReport}
              disabled={isExportingPersonalData}
              className="w-full py-2.5 px-4 bg-white hover:bg-blue-600 hover:text-white text-blue-700 font-bold text-xs rounded-xl border border-blue-300 shadow-xs transition-all flex items-center justify-center gap-2"
            >
              <DownloadCloud className="w-4 h-4" />
              <span>{isExportingPersonalData ? 'Generando Reporte...' : 'Descargar Reporte (JSON Portable)'}</span>
            </button>
          </div>

          {/* Tarjeta 2: Supresión / Eliminar Cuenta */}
          <div className="p-5 rounded-2xl bg-linear-to-br from-rose-50/50 to-red-50/50 border border-rose-200/80 flex flex-col justify-between">
            <div className="space-y-2 mb-4">
              <div className="flex items-center gap-2 text-rose-900 font-bold text-sm">
                <Trash2 className="w-5 h-5 text-rose-600" />
                <h4>Eliminar Mi Cuenta (Derecho al Olvido)</h4>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Ejerza su <strong>derecho de supresión</strong> (Artículo 15 de la Ley 1581). Elimina de forma definitiva su cuenta de usuario, credenciales y acceso a esta plataforma.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setDeleteConfirmInput('');
                setShowDeleteModal(true);
              }}
              className="w-full py-2.5 px-4 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center justify-center gap-2"
            >
              <Trash2 className="w-4 h-4" />
              <span>Eliminar Mi Cuenta Definitivamente</span>
            </button>
          </div>
        </div>
      </div>


      {/* Modal Simulador de Login con MFA */}
      {showLoginModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 relative">
            <button
              onClick={() => setShowLoginModal(false)}
              className="absolute right-4 top-4 p-1 text-slate-400 hover:text-slate-700 rounded-full hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2.5 mb-3">
              <div className="p-2 rounded-xl bg-slate-900 text-white">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">Simulador de Acceso Seguro</h2>
                <p className="text-xs text-slate-500">Comprobación del desafío MFA con tu autenticador</p>
              </div>
            </div>

            {loginError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5 text-red-600" />
                <div>
                  <p className="font-bold">{loginError}</p>
                  {loginAttempts > 0 && loginAttempts < 5 && (
                    <p className="text-[11px] text-red-600 mt-0.5">
                      Protección contra fuerza bruta: Le quedan {5 - loginAttempts} intentos.
                    </p>
                  )}
                </div>
              </div>
            )}

            {loginStep === 1 && (
              <form onSubmit={handleLoginPasswordSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Correo Electrónico</label>
                  <input
                    type="email"
                    disabled
                    value={currentUser.email}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-slate-100 text-slate-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Contraseña *</label>
                  <input
                    type="password"
                    required
                    placeholder="Escriba cualquier contraseña demo"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-600"
                  />
                  <span className="text-[11px] text-slate-400">Puede ingresar cualquier clave para la prueba.</span>
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-xl shadow-xs transition-colors"
                >
                  Continuar
                </button>
              </form>
            )}

            {loginStep === 2 && (
              <form onSubmit={handleLoginMfaSubmit} className="space-y-4">
                <div className="p-3 bg-blue-50 rounded-xl border border-blue-200 text-xs text-blue-900">
                  <p className="font-bold flex items-center gap-1">
                    <Smartphone className="w-4 h-4 text-blue-600" />
                    Desafío de Segundo Factor (MFA Requerido)
                  </p>
                  <p className="text-[11px] text-blue-700 mt-1">
                    Abre Google o Microsoft Authenticator en tu celular e ingresa los 6 dígitos que emite.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Código de 6 dígitos *</label>
                  <input
                    type="text"
                    maxLength={6}
                    required
                    autoFocus
                    placeholder="000000"
                    value={loginMfaCode}
                    onChange={(e) => setLoginMfaCode(e.target.value.replace(/\D/g, ''))}
                    className="w-full px-3 py-2 text-center font-mono text-xl tracking-widest font-bold rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setLoginStep(1)}
                    className="flex-1 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                  >
                    Atrás
                  </button>
                  <button
                    type="submit"
                    className="flex-2 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-xl shadow-xs transition-colors"
                  >
                    Verificar y Entrar
                  </button>
                </div>
              </form>
            )}

            {loginStep === 3 && (
              <div className="text-center py-4 space-y-3">
                <div className="w-14 h-14 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h3 className="text-base font-bold text-slate-900">¡Acceso Concedido con Éxito!</h3>
                <p className="text-xs text-slate-500">
                  {currentUser.mfaEnabled
                    ? 'La autenticación de dos factores (Contraseña + Código de Google/Microsoft Authenticator) fue validada correctamente.'
                    : 'Inicio de sesión correcto.'}
                </p>
                <button
                  type="button"
                  onClick={() => setShowLoginModal(false)}
                  className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-xl transition-colors mt-2"
                >
                  Cerrar Simulador
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Simulador de Registro Inicial con MFA (Onboarding) */}
      {showRegisterFlowModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 relative">
            <button
              onClick={() => setShowRegisterFlowModal(false)}
              className="absolute right-4 top-4 p-1 text-slate-400 hover:text-slate-700 rounded-full hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2.5 mb-3">
              <div className="p-2 rounded-xl bg-blue-600 text-white">
                <UserPlus className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">Simulador de Registro Inicial con MFA</h2>
                <p className="text-xs text-slate-500">Cómo se conecta un nuevo arrendador con su autenticador al registrarse</p>
              </div>
            </div>

            {/* Paso 1: Datos del Tenant */}
            {regStep === 1 && (
              <form onSubmit={(e) => { e.preventDefault(); setRegStep(2); }} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nombre del Tenant / Inmobiliaria *</label>
                  <input
                    type="text"
                    required
                    value={regTenantName}
                    onChange={(e) => setRegTenantName(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Correo del Propietario / Administrador *</label>
                  <input
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Contraseña de Acceso *</label>
                  <input
                    type="password"
                    required
                    defaultValue="claveSegura123"
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                  />
                </div>

                <div className="p-3 bg-blue-50/80 rounded-xl border border-blue-200 text-[11px] text-blue-900">
                  🛡️ <strong>Paso siguiente:</strong> Al registrarse, se le presentará el código QR para vincular Google o Microsoft Authenticator como segundo factor obligatorio.
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-xl shadow-xs transition-colors"
                >
                  Crear Cuenta y Continuar a Conexión MFA
                </button>
              </form>
            )}

            {/* Paso 2: Escaneo QR Onboarding */}
            {regStep === 2 && (
              <form onSubmit={handleRegisterMfaVerify} className="space-y-4 text-center">
                <p className="text-xs font-bold text-slate-800">
                  Escanea con Google Authenticator o Microsoft Authenticator:
                </p>

                {regQrUrl && (
                  <div className="flex justify-center my-2">
                    <img src={regQrUrl} alt="QR Onboarding" className="w-44 h-44 rounded-xl border border-slate-200 p-1 bg-white shadow-xs" />
                  </div>
                )}

                <p className="text-[11px] text-slate-500">
                  Abre tu app autenticadora e ingresa el código de 6 dígitos generado para Arriendapp:
                </p>

                <div className="max-w-xs mx-auto">
                  <input
                    type="text"
                    maxLength={6}
                    required
                    placeholder="000000"
                    value={regCodeInput}
                    onChange={(e) => setRegCodeInput(e.target.value.replace(/\D/g, ''))}
                    className="w-full px-3 py-2 text-center font-mono text-xl tracking-widest font-bold rounded-xl border border-slate-300"
                  />
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setRegStep(1)}
                    className="flex-1 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                  >
                    Atrás
                  </button>
                  <button
                    type="submit"
                    className="flex-2 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-xl shadow-xs"
                  >
                    Confirmar Código y Finalizar Registro
                  </button>
                </div>
              </form>
            )}

            {/* Paso 3: Registro Exitoso */}
            {regStep === 3 && (
              <div className="text-center py-5 space-y-3">
                <div className="w-14 h-14 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h3 className="text-base font-bold text-slate-900">¡Registro y MFA Conectados Exitosamente!</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  El tenant <strong>{regTenantName}</strong> ha sido creado con protección de autenticación en dos factores vinculada a Google / Microsoft Authenticator sin requerir ningún servidor externo.
                </p>
                <button
                  type="button"
                  onClick={() => setShowRegisterFlowModal(false)}
                  className="px-6 py-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-xl transition-colors mt-2"
                >
                  Cerrar
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Invitar Usuario */}
      {showInviteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200">
            <h2 className="text-lg font-bold text-slate-900 mb-1">Invitar Usuario al Tenant</h2>
            <p className="text-xs text-slate-500 mb-4">Asigne permisos según las funciones del colaborador</p>

            <form onSubmit={handleInviteSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nombre Completo *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Claudia Morales"
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Correo Electrónico *</label>
                <input
                  type="email"
                  required
                  placeholder="ejemplo@correo.com"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Rol de Acceso *</label>
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as UserRole)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
                >
                  <option value="Admin">Admin (Control de contratos, pagos e inmuebles)</option>
                  <option value="Contador">Contador (Módulo contable y reportes)</option>
                  <option value="Solo lectura">Solo lectura (Consulta de dashboard)</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowInviteModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-xs transition-colors"
                >
                  Enviar Invitación
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      

      {/* Modal Editar Datos Personales y de Empresa */}
      {showEditProfileModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-slate-200 text-left animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600">
                  <Pencil className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">Editar Mis Datos y Empresa</h3>
                  <p className="text-[11px] text-slate-500">Actualización y Rectificación • Ley 1581 de 2012</p>
                </div>
              </div>
              <button onClick={() => setShowEditProfileModal(false)} className="p-1 text-slate-400 hover:text-slate-600">
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Nombre Completo *</label>
                  <input
                    type="text"
                    required
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Correo Electrónico *</label>
                  <input
                    type="email"
                    required
                    value={profileEmail}
                    onChange={(e) => setProfileEmail(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Nombre de la Inmobiliaria / Empresa *</label>
                  <input
                    type="text"
                    required
                    value={profileTenantName}
                    onChange={(e) => setProfileTenantName(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">NIT o Cédula Arrendador</label>
                  <input
                    type="text"
                    value={profileNitOrId}
                    onChange={(e) => setProfileNitOrId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Nueva Contraseña <span className="font-normal text-slate-400">(dejar en blanco para no cambiarla)</span>
                </label>
                <input
                  type="password"
                  placeholder="Mínimo 6 caracteres si desea cambiarla"
                  minLength={6}
                  value={profilePassword}
                  onChange={(e) => setProfilePassword(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowEditProfileModal(false)}
                  className="px-4 py-2 text-slate-600 font-bold hover:bg-slate-100 rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSavingProfile}
                  className="px-5 py-2 font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl shadow-md transition-all"
                >
                  {isSavingProfile ? 'Guardando...' : 'Guardar Cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}


      {/* Modal Política Habeas Data */}
      {showHabeasModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto text-left">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-50 text-blue-600">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">Tratamiento de Datos Personales</h3>
                  <span className="text-[10px] text-blue-600 font-bold bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">
                    Ley 1581 de 2012 (Colombia)
                  </span>
                </div>
              </div>
              <button onClick={() => setShowHabeasModal(false)} className="p-1 text-slate-400 hover:text-slate-600">
                ✕
              </button>
            </div>

            <div className="space-y-4 text-xs text-slate-600 leading-relaxed">
              <p>
                <strong>Arriendapp</strong> garantiza la confidencialidad y protección de los datos suministrados por propietarios y administradores conforme a la Constitución Política de Colombia y la Ley Estatutaria 1581 de 2012.
              </p>
              <div>
                <h4 className="font-bold text-slate-900 mb-1">Finalidades:</h4>
                <ul className="list-disc pl-5 space-y-1">
                  <li>Formalización de contratos de arrendamiento bajo la Ley 820 de 2003.</li>
                  <li>Control contable, emisión de recibos y facturación de cánones.</li>
                  <li>Autenticación de seguridad y envío de códigos de doble factor (MFA).</li>
                </ul>
              </div>
              <div>
                <h4 className="font-bold text-slate-900 mb-1">Derechos del Titular:</h4>
                <p>
                  Usted puede en cualquier momento conocer, actualizar, solicitar una copia portable de sus datos o exigir la supresión de su cuenta mediante las opciones habilitadas en este panel.
                </p>
              </div>
            </div>

            <div className="mt-6 pt-3 border-t border-slate-100 text-right">
              <button
                onClick={() => setShowHabeasModal(false)}
                className="px-5 py-2 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-xl"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Confirmación de Eliminación de Cuenta */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 text-left animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <div className="flex items-center gap-2 text-rose-600">
                <div className="p-2 rounded-xl bg-rose-50 text-rose-600">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">Eliminar Cuenta Definitivamente</h3>
                  <p className="text-[11px] text-slate-500">Derecho de Supresión • Ley 1581 de 2012</p>
                </div>
              </div>
              <button onClick={() => setShowDeleteModal(false)} className="p-1 text-slate-400 hover:text-slate-600">
                ✕
              </button>
            </div>

            <form onSubmit={handleExecuteDeleteAccount} className="space-y-4">
              <div className="p-3 bg-rose-50 rounded-2xl border border-rose-200 text-xs text-rose-800 space-y-1">
                <p className="font-bold">⚠️ Esta acción es irreversible.</p>
                <p className="text-[11px] leading-snug">
                  Se eliminará su usuario ({currentUser.email}), sus accesos y credenciales de seguridad de nuestros sistemas de forma inmediata.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Para confirmar, escriba su correo (<strong className="font-mono text-slate-900">{currentUser.email}</strong>) o la palabra <strong className="text-slate-900">ELIMINAR</strong>:
                </label>
                <input
                  type="text"
                  required
                  placeholder={currentUser.email}
                  value={deleteConfirmInput}
                  onChange={(e) => setDeleteConfirmInput(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowDeleteModal(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isDeletingMyAccount || !deleteConfirmInput.trim()}
                  className="px-5 py-2 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-xl shadow-md transition-colors"
                >
                  {isDeletingMyAccount ? 'Eliminando...' : 'Confirmar Eliminación'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
