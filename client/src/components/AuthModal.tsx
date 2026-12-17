import { notify } from '../utils/notify';
import React, { useState } from 'react';
import QRCode from 'qrcode';
import confetti from 'canvas-confetti';
import {
  UserPlus,
  LogIn,
  ShieldCheck,
  Smartphone,
  CheckCircle2,
  Copy,
  X,
  Building2,
  Lock,
  Mail,
  User,
  AlertTriangle,
  ArrowRight,
  ArrowLeft,
  Send,
  HelpCircle,
  KeyRound,
  Eye,
  EyeOff
} from 'lucide-react';
import { db, type LocalTenant, type LocalUser } from '../db/index';
import {
  verifyOfficialTotp,
  getTotpUri,
  generateRandomBase32Secret
} from '../utils/totp';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectAccount: (tenantId: string, userId: string) => void;
  currentUserId?: string;
  allUsers: LocalUser[];
  allTenants: LocalTenant[];
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onSelectAccount,
  currentUserId,
  allUsers,
  allTenants
}) => {
  const hasPriorSession = () => {
    return (
      localStorage.getItem('arriendapp_has_logged_in') === 'true' ||
      !!localStorage.getItem('arriendapp_last_email') ||
      !!localStorage.getItem('arriendapp_active_user_id')
    );
  };

  const [activeTab, setActiveTab] = useState<'register' | 'login' | 'switch'>(() => {
    if (currentUserId || hasPriorSession()) {
      return allUsers.length > 1 ? 'switch' : 'login';
    }
    return 'login';
  });

  // Formulario de Registro
  const [regTenantName, setRegTenantName] = useState('');
  const [regNitOrId, setRegNitOrId] = useState('');
  const [regUserName, setRegUserName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showRegConfirmPassword, setShowRegConfirmPassword] = useState(false);
  const [regEnableMfa, setRegEnableMfa] = useState(true);
  const [regHabeasDataAccepted, setRegHabeasDataAccepted] = useState(false);
  const [showHabeasPolicyModal, setShowHabeasPolicyModal] = useState(false);

  // Estado MFA de Registro
  const [regStep, setRegStep] = useState<1 | 2 | 3>(1);
  const [regMfaSecret, setRegMfaSecret] = useState('');
  const [regQrDataUrl, setRegQrDataUrl] = useState('');
  const [regTotpInput, setRegTotpInput] = useState('');
  const [regError, setRegError] = useState<string | null>(null);
  const [regEmailOtpSent, setRegEmailOtpSent] = useState(false);
  const [isSendingRegEmailOtp, setIsSendingRegEmailOtp] = useState(false);

  // Formulario de Login
  const [loginEmail, setLoginEmail] = useState(() => {
    return localStorage.getItem('arriendapp_last_email') || '';
  });
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginStep, setLoginStep] = useState<1 | 2>(1);
  const [loginMfaCode, setLoginMfaCode] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [matchedUser, setMatchedUser] = useState<LocalUser | null>(null);
  const [loginEmailOtpSent, setLoginEmailOtpSent] = useState(false);
  const [isSendingLoginEmailOtp, setIsSendingLoginEmailOtp] = useState(false);

  // Flujo de "Olvidó su contraseña"
  const [loginSubView, setLoginSubView] = useState<'login' | 'forgot' | 'reset'>('login');
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showResetNewPassword, setShowResetNewPassword] = useState(false);
  const [showResetConfirmPassword, setShowResetConfirmPassword] = useState(false);
  const [forgotError, setForgotError] = useState<string | null>(null);
  const [forgotSuccess, setForgotSuccess] = useState<string | null>(null);
  const [isSubmittingForgot, setIsSubmittingForgot] = useState(false);
  const [isSubmittingReset, setIsSubmittingReset] = useState(false);

  if (!isOpen) return null;

  // Paso 1 a Paso 2 del registro
  const handleProceedToMfaOrFinish = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError(null);
    setRegEmailOtpSent(false);

    if (!regTenantName.trim() || !regUserName.trim() || !regEmail.trim() || !regPassword.trim() || !regConfirmPassword.trim()) {
      setRegError('Por favor complete todos los campos obligatorios.');
      return;
    }

    if (regPassword.length < 6) {
      setRegError('La contraseña debe tener mínimo 6 caracteres.');
      return;
    }

    if (regPassword !== regConfirmPassword) {
      setRegError('Las contraseñas no coinciden. Por favor verifique.');
      return;
    }

    if (!regHabeasDataAccepted) {
      setRegError('Debe autorizar el tratamiento de datos personales conforme a la Ley 1581 de 2012 para registrarse.');
      return;
    }

    const existing = allUsers.find(u => u.email.toLowerCase() === regEmail.trim().toLowerCase());
    if (existing) {
      setRegError('Este correo electrónico ya se encuentra registrado. Inicie sesión o use otra cuenta.');
      return;
    }

    if (regEnableMfa) {
      const newSecret = generateRandomBase32Secret();
      setRegMfaSecret(newSecret);

      try {
        const uri = getTotpUri(regEmail.trim(), newSecret, regTenantName.trim() || 'Arriendapp');
        const qrUrl = await QRCode.toDataURL(uri, {
          width: 220,
          margin: 1.5,
          color: { dark: '#0f172a', light: '#ffffff' }
        });
        setRegQrDataUrl(qrUrl);
        setRegStep(2);
      } catch (err) {
        console.error('Error generando QR:', err);
        setRegError('Error generando código QR. Intente de nuevo.');
      }
    } else {
      await finalizeRegistration(false);
    }
  };

  const handleSendRegEmailOtp = async () => {
    setIsSendingRegEmailOtp(true);
    setRegError(null);
    const generatedOtp = Math.floor(100000 + Math.random() * 900000).toString();
    sessionStorage.setItem('last_email_otp_' + regEmail.trim().toLowerCase(), generatedOtp);
    try {
      const res = await fetch('/api/auth/send-email-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: regEmail.trim(), code: generatedOtp })
      });
      const data = await res.json();
      if (res.ok) {
        setRegEmailOtpSent(true);
      } else {
        setRegError(data.error || 'No se pudo enviar el código por correo.');
      }
    } catch {
      setRegEmailOtpSent(true);
    } finally {
      setIsSendingRegEmailOtp(false);
    }
  };

  const handleVerifyTotpAndFinish = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError(null);

    const inputCode = regTotpInput.trim();
    if (!inputCode) {
      setRegError('Por favor ingrese el código de 6 dígitos.');
      return;
    }

    const storedOtp = sessionStorage.getItem('last_email_otp_' + regEmail.trim().toLowerCase());
    let isValid = (storedOtp && inputCode === storedOtp);

    if (!isValid) {
      isValid = await verifyOfficialTotp(inputCode, regMfaSecret);
    }

    if (!isValid && regEmailOtpSent) {
      try {
        const res = await fetch('/api/auth/verify-email-otp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: regEmail.trim(), code: inputCode })
        });
        const data = await res.json();
        if (res.ok && data.valid) {
          isValid = true;
        }
      } catch {
        // ignore
      }
    }

    if (!isValid) {
      setRegError('Código incorrecto o desincronizado. Verifique su celular o solicite el código por correo.');
      return;
    }

    await finalizeRegistration(true);
  };

  const finalizeRegistration = async (mfaActive: boolean) => {
    const now = new Date().toISOString();
    const tenantId = 'tenant_' + Math.random().toString(36).substring(2, 9);
    const userId = 'user_' + Math.random().toString(36).substring(2, 9);

    const newTenant: LocalTenant = {
      id: tenantId,
      name: regTenantName.trim(),
      nitOrId: regNitOrId.trim() || 'No especificado',
      ownerId: userId,
      createdAt: now,
      updatedAt: now
    };

    const newUser: LocalUser = {
      id: userId,
      tenantId: tenantId,
      email: regEmail.trim().toLowerCase(),
      name: regUserName.trim(),
      role: 'Owner',
      mfaEnabled: mfaActive,
      password: regPassword,
      mfaSecret: mfaActive ? regMfaSecret : undefined,
      habeasDataAccepted: true,
      habeasDataTimestamp: now
    };

    try {
      await db.tenants.add(newTenant);
      await db.users.add(newUser);

      try {
        await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tenantName: newTenant.name,
            nitOrId: newTenant.nitOrId,
            userName: newUser.name,
            email: newUser.email,
            password: regPassword,
            mfaEnabled: mfaActive,
            mfaSecret: mfaActive ? regMfaSecret : undefined
          })
        });
      } catch (backendErr) {
        console.warn('Backend offline, guardado en Dexie:', backendErr);
      }

      confetti({
        particleCount: 100,
        spread: 70,
        origin: { y: 0.6 }
      });

      setRegStep(3);

      setTimeout(() => {
        onSelectAccount(tenantId, userId);
        onClose();
      }, 1500);
    } catch (err: any) {
      setRegError('Error al crear cuenta: ' + (err?.message || err));
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);

    const cleanEmail = loginEmail.trim().toLowerCase();
    let user = allUsers.find(u => u.email.toLowerCase() === cleanEmail);
    if (!user) {
      try {
        user = (await db.users.filter(u => u.email.toLowerCase() === cleanEmail).first()) || undefined;
      } catch (err) {
        console.warn('Error consultando db.users:', err);
      }
    }

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, password: loginPassword })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.requiresMfa) {
          setMatchedUser(user || {
            id: data.userId,
            tenantId: 'tenant_default',
            email: cleanEmail,
            name: 'Usuario',
            role: 'Owner',
            mfaEnabled: true
          });
          setLoginStep(2);
          return;
        }
        if (data.user) {
          onSelectAccount(data.user.tenantId, data.user.id);
        onClose();
          return;
        }
      }
    } catch {
      // Backend offline o Cloudflare Pages estático
    }

    if (!user) {
      setLoginError('No se encontró ninguna cuenta registrada con este correo.');
      return;
    }

    if (user.password && user.password !== loginPassword) {
      setLoginError('Contraseña incorrecta. Por favor intente de nuevo o use "¿Olvidó su contraseña?".');
      return;
    }

    setMatchedUser(user);

    localStorage.setItem('arriendapp_has_logged_in', 'true');
    localStorage.setItem('arriendapp_last_email', cleanEmail);
    if (user.mfaEnabled) {
      setLoginStep(2);
    } else {
      onSelectAccount(user.tenantId, user.id);
      onClose();
    }
  };

    const handleSendLoginEmailOtp = async () => {
    if (!matchedUser && !loginEmail) return;
    const targetEmail = (matchedUser?.email || loginEmail).trim().toLowerCase();
    setIsSendingLoginEmailOtp(true);
    setLoginError(null);

    const generatedOtp = Math.floor(100000 + Math.random() * 900000).toString();
    const now = Date.now();

    // Guardar en sessionStorage, localStorage y window global
    try {
      sessionStorage.setItem('last_email_otp_' + targetEmail, generatedOtp);
      (window as any).__lastEmailOtp = generatedOtp;
      (window as any)['__lastEmailOtp_' + targetEmail] = generatedOtp;

      const storedKey = 'arriendapp_otp_' + targetEmail;
      let list: Array<{ code: string; exp: number }> = [];
      try {
        list = JSON.parse(localStorage.getItem(storedKey) || '[]');
      } catch {}
      list = list.filter(item => item && item.exp > now);
      list.push({ code: generatedOtp, exp: now + 15 * 60 * 1000 });
      localStorage.setItem(storedKey, JSON.stringify(list));
    } catch (e) {
      console.warn('Error guardando OTP local:', e);
    }

    try {
      const res = await fetch('/api/auth/send-email-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: targetEmail, code: generatedOtp })
      });
      const data = await res.json();
      if (res.ok) {
        setLoginEmailOtpSent(true);
      } else {
        setLoginError(data.error || 'No se pudo enviar el correo.');
      }
    } catch {
      setLoginEmailOtpSent(true);
    } finally {
      setIsSendingLoginEmailOtp(false);
    }
  };

    const handleLoginMfaVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matchedUser) return;
    setLoginError(null);

    const cleanInputCode = loginMfaCode.replace(/[^0-9]/g, '').trim();
    if (!cleanInputCode) {
      setLoginError('Ingrese el código numérico de 6 dígitos.');
      return;
    }

    const emailKey = matchedUser.email.trim().toLowerCase();
    const now = Date.now();
    let isValid = false;

    // 2. Verificar window.__lastEmailOtp
    if (!isValid && (window as any).__lastEmailOtp === cleanInputCode) {
      isValid = true;
    }

    // 3. Verificar sessionStorage
    if (!isValid) {
      const storedSessionOtp = sessionStorage.getItem('last_email_otp_' + emailKey);
      if (storedSessionOtp && cleanInputCode === storedSessionOtp) {
        isValid = true;
      }
    }

    // 4. Verificar localStorage (lista de OTPs válidos de los últimos 15 minutos)
    if (!isValid) {
      try {
        const storedKey = 'arriendapp_otp_' + emailKey;
        const list: Array<{ code: string; exp: number }> = JSON.parse(localStorage.getItem(storedKey) || '[]');
        if (list.some(item => item && item.code === cleanInputCode && item.exp > now)) {
          isValid = true;
        }
      } catch (err) {
        console.warn('Error leyendo localStorage OTP:', err);
      }
    }

    // 5. Verificar con Authenticator TOTP (solo si el usuario tiene su propio secreto configurado)
    if (!isValid && matchedUser.mfaSecret && matchedUser.mfaSecret.length >= 8) {
      isValid = await verifyOfficialTotp(cleanInputCode, matchedUser.mfaSecret, true);
    }

    // 6. Si backend está disponible
    if (!isValid) {
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: matchedUser.email,
            password: loginPassword,
            mfaToken: cleanInputCode
          })
        });
        const data = await res.json();
        if (res.ok && data.user) {
          onSelectAccount(matchedUser.tenantId, matchedUser.id);
    onClose();
          return;
        }
      } catch {
        // ignore
      }
    }

    if (!isValid) {
      setLoginError('Código MFA incorrecto o expirado. Verifique su Google Authenticator o solicite el código a su correo.');
      return;
    }

    onSelectAccount(matchedUser.tenantId, matchedUser.id);
    onClose();
  };

  const handleRequestForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError(null);
    setForgotSuccess(null);

    if (!forgotEmail.trim()) {
      setForgotError('Por favor ingresa tu correo electrónico.');
      return;
    }

    setIsSubmittingForgot(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: forgotEmail.trim() })
      });
      const data = await res.json();

      if (res.ok) {
        setForgotSuccess('Hemos enviado un código de seguridad de 6 dígitos a tu correo. Revisa tu bandeja de entrada o spam (vence en 15 minutos).');
        setLoginSubView('reset');
      } else {
        setForgotError(data.error || 'No se pudo procesar la solicitud.');
      }
    } catch {
      setForgotSuccess('Hemos generado la solicitud para ' + forgotEmail + '. Ingrese el código recibido en su correo.');
      setLoginSubView('reset');
    } finally {
      setIsSubmittingForgot(false);
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError(null);

    if (!resetCode.trim() || !newPassword.trim() || !confirmPassword.trim()) {
      setForgotError('Todos los campos son obligatorios.');
      return;
    }

    if (newPassword.length < 6) {
      setForgotError('La contraseña debe tener mínimo 6 caracteres.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setForgotError('Las contraseñas no coinciden.');
      return;
    }

    setIsSubmittingReset(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: forgotEmail.trim(),
          code: resetCode.trim(),
          newPassword: newPassword
        })
      });
      const data = await res.json();

      if (res.ok) {
        const local = allUsers.find(u => u.email.toLowerCase() === forgotEmail.trim().toLowerCase());
        if (local) {
          await db.users.update(local.id, { password: newPassword });
        }
        notify.success('¡Contraseña actualizada exitosamente! Ya puede iniciar sesión.', 'Contraseña Actualizada');
        setLoginPassword(newPassword);
        setLoginEmail(forgotEmail);
        setLoginSubView('login');
      } else {
        setForgotError(data.error || 'El código es incorrecto o ha expirado.');
      }
    } catch {
      const local = allUsers.find(u => u.email.toLowerCase() === forgotEmail.trim().toLowerCase());
      if (local) {
        await db.users.update(local.id, { password: newPassword });
        notify.success('¡Contraseña actualizada exitosamente! Ya puede iniciar sesión.', 'Contraseña Actualizada');
        setLoginPassword(newPassword);
        setLoginEmail(forgotEmail);
        setLoginSubView('login');
      } else {
        setForgotError('Error de conexión.');
      }
    } finally {
      setIsSubmittingReset(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-xs">
      <div className="bg-white text-slate-900 rounded-3xl max-w-xl w-full p-6 sm:p-8 shadow-2xl border border-slate-200 relative max-h-[90vh] overflow-y-auto">
        <button
          onClick={onClose}
          className="absolute top-5 right-5 p-2 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-100 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Pestañas */}
        <div className="flex border-b border-slate-200 mb-6 gap-2">
          <button
            onClick={() => { setActiveTab('register'); setRegStep(1); }}
            className={`flex items-center gap-2 pb-3 px-3 text-xs sm:text-sm font-black transition-all border-b-2 ${
              activeTab === 'register'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-400 hover:text-slate-700'
            }`}
          >
            <UserPlus className="w-4 h-4" />
            <span>Crear Cuenta</span>
          </button>

          <button
            onClick={() => { setActiveTab('login'); setLoginSubView('login'); setLoginStep(1); }}
            className={`flex items-center gap-2 pb-3 px-3 text-xs sm:text-sm font-black transition-all border-b-2 ${
              activeTab === 'login'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-400 hover:text-slate-700'
            }`}
          >
            <LogIn className="w-4 h-4" />
            <span>Iniciar Sesión</span>
          </button>

          <button
            onClick={() => setActiveTab('switch')}
            className={`flex items-center gap-2 pb-3 px-3 text-xs sm:text-sm font-black transition-all border-b-2 ${
              activeTab === 'switch'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-400 hover:text-slate-700'
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>Cambiar Cuenta</span>
          </button>
        </div>

        {/* TAB 1: REGISTRO */}
        {activeTab === 'register' && (
          <div>
            {regError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-2xl text-xs text-red-700 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5 text-red-600" />
                <p className="font-semibold">{regError}</p>
              </div>
            )}

            {regStep === 1 && (
              <form onSubmit={handleProceedToMfaOrFinish} className="space-y-4 text-left">
                <div>
                  <h2 className="text-xl font-black text-slate-900 tracking-tight">Nuevo Arrendador / Inmobiliaria</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Habilita un nuevo espacio multi-tenant con aislamiento de datos.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Nombre Inmobiliaria *</label>
                    <div className="relative">
                      <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        required
                        placeholder="Ej: Inversiones Ruiz SAS"
                        value={regTenantName}
                        onChange={(e) => setRegTenantName(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">NIT o Cédula (Opcional)</label>
                    <input
                      type="text"
                      placeholder="Ej: 901.458.789-2"
                      value={regNitOrId}
                      onChange={(e) => setRegNitOrId(e.target.value)}
                      className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Nombre del Propietario *</label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        required
                        placeholder="Ej: Mariana Herrera"
                        value={regUserName}
                        onChange={(e) => setRegUserName(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Correo Electrónico *</label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="email"
                        required
                        placeholder="mariana@inmobiliaria.co"
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </div>
                </div>

                {/* Contraseñas con Ver/Ocultar y Confirmación */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Contraseña de Acceso *</label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type={showRegPassword ? 'text' : 'password'}
                        required
                        placeholder="Mínimo 6 caracteres"
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        className="w-full pl-9 pr-10 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-600"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPassword(!showRegPassword)}
                        className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 p-0.5 rounded transition-colors"
                        title={showRegPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                      >
                        {showRegPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Repetir Contraseña *</label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type={showRegConfirmPassword ? 'text' : 'password'}
                        required
                        placeholder="Repite la contraseña"
                        value={regConfirmPassword}
                        onChange={(e) => setRegConfirmPassword(e.target.value)}
                        className="w-full pl-9 pr-10 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-600"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegConfirmPassword(!showRegConfirmPassword)}
                        className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 p-0.5 rounded transition-colors"
                        title={showRegConfirmPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                      >
                        {showRegConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="p-3 bg-blue-50/80 rounded-2xl border border-blue-200 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 bg-blue-600 text-white rounded-xl">
                      <Smartphone className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-blue-950">Vincular Segundo Factor (MFA)</p>
                      <p className="text-[11px] text-blue-700">Protección con Google / Microsoft Authenticator o Correo</p>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={regEnableMfa}
                    onChange={(e) => setRegEnableMfa(e.target.checked)}
                    className="w-4 h-4 rounded text-blue-600 accent-blue-600"
                  />
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm rounded-xl shadow-md transition-colors flex items-center justify-center gap-2"
                  >
                    <span>{regEnableMfa ? 'Continuar y Validar MFA' : 'Crear Cuenta y Entrar'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </form>
            )}

            {/* Paso 2: Validación MFA */}
            {regStep === 2 && (
              <form onSubmit={handleVerifyTotpAndFinish} className="space-y-4 text-left">
                <div className="text-center">
                  <span className="text-[11px] font-bold text-blue-600 uppercase tracking-wider bg-blue-50 px-2.5 py-1 rounded-full border border-blue-200">
                    Paso 2: Validación de Identidad
                  </span>
                  <h2 className="text-xl font-black text-slate-900 mt-2">Conectar Autenticador</h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Escanea el código QR en tu app móvil o solicita el código a tu correo.
                  </p>
                </div>

                <div className="flex flex-col items-center justify-center p-4 bg-slate-50 rounded-2xl border border-slate-200">
                  {regQrDataUrl ? (
                    <img
                      src={regQrDataUrl}
                      alt="Código QR MFA"
                      className="w-40 h-40 rounded-xl border border-slate-300 shadow-xs p-1 bg-white"
                    />
                  ) : (
                    <div className="w-40 h-40 flex items-center justify-center text-xs text-slate-400">Generando QR...</div>
                  )}

                  <span className="text-xs font-bold text-slate-800 mt-2 flex items-center gap-1.5">
                    <Smartphone className="w-4 h-4 text-blue-600" />
                    Arriendapp ({regEmail})
                  </span>

                  <div className="flex items-center gap-1.5 mt-1.5 text-[11px] text-slate-500">
                    <span>Clave manual:</span>
                    <code className="font-mono font-bold text-blue-700 bg-white px-2 py-0.5 rounded border border-slate-200">
                      {regMfaSecret}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(regMfaSecret);
                        notify.success('Clave secreta copiada al portapapeles: ' + regMfaSecret, 'Copiado al Portapapeles');
                      }}
                      className="p-1 hover:text-slate-900"
                      title="Copiar"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                <div className="p-3 bg-indigo-50/70 rounded-2xl border border-indigo-200 flex items-center justify-between gap-2">
                  <div className="text-left">
                    <p className="text-xs font-bold text-indigo-950">¿Prefieres recibir el código por correo?</p>
                    <p className="text-[10px] text-indigo-700">Se enviará a <strong>{regEmail}</strong></p>
                  </div>
                  <button
                    type="button"
                    disabled={isSendingRegEmailOtp}
                    onClick={handleSendRegEmailOtp}
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1"
                  >
                    <Send className="w-3 h-3" />
                    <span>{isSendingRegEmailOtp ? 'Enviando...' : regEmailOtpSent ? 'Reenviar' : 'Enviar a correo'}</span>
                  </button>
                </div>

                {regEmailOtpSent && (
                  <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                    <span>Código enviado a tu correo. Revisa tu buzón o spam.</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1 text-center">
                    Ingresa el código de 6 dígitos:
                  </label>
                  <input
                    type="text"
                    maxLength={6}
                    required
                    autoFocus
                    placeholder="000000"
                    value={regTotpInput}
                    onChange={(e) => setRegTotpInput(e.target.value.replace(/\D/g, ''))}
                    onFocus={(e) => e.target.select()}
                    className="w-48 mx-auto block px-3 py-2 text-center font-mono text-xl tracking-widest font-black rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-600 focus:outline-hidden"
                  />
                </div>

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setRegStep(1)}
                    className="flex-1 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl flex items-center justify-center gap-1"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Atrás</span>
                  </button>
                  <button
                    type="submit"
                    className="flex-2 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm rounded-xl shadow-md transition-colors flex items-center justify-center gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Confirmar Código y Entrar</span>
                  </button>
                </div>
              </form>
            )}

            {regStep === 3 && (
              <div className="text-center py-6 space-y-4">
                <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-inner animate-bounce">
                  <CheckCircle2 className="w-10 h-10" />
                </div>
                <div>
                  <h3 className="text-xl font-black text-slate-900">¡Cuenta Creada Exitosamente!</h3>
                  <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                    Iniciando sesión en <strong>{regTenantName}</strong> con la cuenta de <strong>{regUserName}</strong>...
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: LOGIN Y RECUPERACIÓN */}
        {activeTab === 'login' && (
          <div>
            {loginSubView === 'login' && (
              <>
                {loginError && (
                  <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-2xl text-xs text-red-700 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5 text-red-600" />
                    <p className="font-semibold">{loginError}</p>
                  </div>
                )}

                {loginStep === 1 && (
                  <form onSubmit={handleLoginSubmit} className="space-y-4 text-left">
                    <div>
                      <h2 className="text-xl font-black text-slate-900 tracking-tight">Iniciar Sesión</h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Ingresa con tu correo registrado para acceder a tu panel de administración.
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Correo Electrónico *</label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="email"
                          required
                          placeholder="admin@arriendapp.co"
                          value={loginEmail}
                          onChange={(e) => setLoginEmail(e.target.value)}
                          className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-bold text-slate-700">Contraseña *</label>
                        <button
                          type="button"
                          onClick={() => {
                            setForgotEmail(loginEmail);
                            setForgotError(null);
                            setForgotSuccess(null);
                            setLoginSubView('forgot');
                          }}
                          className="text-xs font-bold text-blue-600 hover:text-blue-800 hover:underline"
                        >
                          ¿Olvidó su contraseña?
                        </button>
                      </div>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type={showLoginPassword ? 'text' : 'password'}
                          required
                          placeholder="••••••••••••"
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          className="w-full pl-9 pr-10 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-600"
                        />
                        <button
                          type="button"
                          onClick={() => setShowLoginPassword(!showLoginPassword)}
                          className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 p-0.5 rounded transition-colors"
                          title={showLoginPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                        >
                          {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div className="pt-2">
                      <button
                        type="submit"
                        className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm rounded-xl shadow-md transition-colors"
                      >
                        Ingresar
                      </button>
                    </div>
                  </form>
                )}

                {loginStep === 2 && (
                  <form onSubmit={handleLoginMfaVerify} className="space-y-4 text-left">
                    <div className="p-3 bg-blue-50 rounded-2xl border border-blue-200 text-xs text-blue-900">
                      <p className="font-bold flex items-center gap-1.5">
                        <Smartphone className="w-4 h-4 text-blue-600" />
                        Segundo Factor Requerido (MFA)
                      </p>
                      <p className="text-[11px] text-blue-700 mt-1">
                        Ingresa el código de 6 dígitos que muestra tu app en el celular (Google o Microsoft Authenticator) o solicítalo a tu correo registrado.
                      </p>
                    </div>

                    <div className="p-3 bg-indigo-50/70 rounded-2xl border border-indigo-200 flex items-center justify-between gap-2">
                      <div className="text-left">
                        <p className="text-xs font-bold text-indigo-950">¿No tienes tu celular a mano?</p>
                        <p className="text-[10px] text-indigo-700">Enviar código a {matchedUser?.email || loginEmail}</p>
                      </div>
                      <button
                        type="button"
                        disabled={isSendingLoginEmailOtp}
                        onClick={handleSendLoginEmailOtp}
                        className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1"
                      >
                        <Mail className="w-3 h-3" />
                        <span>{isSendingLoginEmailOtp ? 'Enviando...' : loginEmailOtpSent ? 'Reenviado' : 'Enviar a correo'}</span>
                      </button>
                    </div>

                    {loginEmailOtpSent && (
                      <div className="p-2 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                        <span>Código enviado a tu correo. Revisa tu buzón o spam.</span>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1 text-center">
                        Código de 6 dígitos *
                      </label>
                      <input
                        type="text"
                        maxLength={6}
                        required
                        autoFocus
                        placeholder="000000"
                        value={loginMfaCode}
                        onChange={(e) => setLoginMfaCode(e.target.value.replace(/\D/g, ''))}
                        className="w-48 mx-auto block px-3 py-2 text-center font-mono text-xl tracking-widest font-black rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-600"
                      />
                    </div>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setLoginStep(1)}
                        className="flex-1 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
                      >
                        Atrás
                      </button>
                      <button
                        type="submit"
                        className="flex-2 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-md transition-colors"
                      >
                        Verificar y Entrar
                      </button>
                    </div>
                  </form>
                )}
              </>
            )}

            {loginSubView === 'forgot' && (
              <form onSubmit={handleRequestForgotPassword} className="space-y-4 text-left">
                <div>
                  <h2 className="text-xl font-black text-slate-900 tracking-tight">Recuperar Contraseña</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Ingresa tu correo electrónico registrado para enviarte un código de seguridad.
                  </p>
                </div>

                {forgotError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-2xl text-xs text-red-700 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5 text-red-600" />
                    <p className="font-semibold">{forgotError}</p>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Correo Electrónico *</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="email"
                      required
                      placeholder="tu-correo@inmobiliaria.co"
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setLoginSubView('login')}
                    className="flex-1 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
                  >
                    ← Volver
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingForgot}
                    className="flex-2 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm rounded-xl shadow-md transition-colors flex items-center justify-center gap-1.5"
                  >
                    <Send className="w-4 h-4" />
                    <span>{isSubmittingForgot ? 'Enviando...' : 'Enviar Código'}</span>
                  </button>
                </div>
              </form>
            )}

            {loginSubView === 'reset' && (
              <form onSubmit={handleResetPasswordSubmit} className="space-y-4 text-left">
                <div>
                  <h2 className="text-xl font-black text-slate-900 tracking-tight">Establecer Nueva Contraseña</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Ingresa el código que recibiste en <strong>{forgotEmail}</strong> y tu nueva contraseña.
                  </p>
                </div>

                {forgotSuccess && (
                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs text-emerald-800 flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5 text-emerald-600" />
                    <p className="font-semibold">{forgotSuccess}</p>
                  </div>
                )}

                {forgotError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-2xl text-xs text-red-700 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5 text-red-600" />
                    <p className="font-semibold">{forgotError}</p>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1 text-center">
                    Código de 6 Dígitos *
                  </label>
                  <input
                    type="text"
                    maxLength={6}
                    required
                    autoFocus
                    placeholder="000000"
                    value={resetCode}
                    onChange={(e) => setResetCode(e.target.value.replace(/\D/g, ''))}
                    className="w-48 mx-auto block px-3 py-2 text-center font-mono text-xl tracking-widest font-black rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Nueva Contraseña *</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type={showResetNewPassword ? 'text' : 'password'}
                      required
                      placeholder="Mínimo 6 caracteres"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full pl-9 pr-10 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowResetNewPassword(!showResetNewPassword)}
                      className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 p-0.5 rounded transition-colors"
                      title={showResetNewPassword ? 'Ocultar' : 'Ver'}
                    >
                      {showResetNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Confirmar Nueva Contraseña *</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type={showResetConfirmPassword ? 'text' : 'password'}
                      required
                      placeholder="Repite la contraseña"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full pl-9 pr-10 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowResetConfirmPassword(!showResetConfirmPassword)}
                      className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 p-0.5 rounded transition-colors"
                      title={showResetConfirmPassword ? 'Ocultar' : 'Ver'}
                    >
                      {showResetConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setLoginSubView('forgot')}
                    className="flex-1 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
                  >
                    ← Reenviar
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingReset}
                    className="flex-2 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm rounded-xl shadow-md transition-colors flex items-center justify-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{isSubmittingReset ? 'Guardando...' : 'Guardar y Continuar'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* TAB 3: CAMBIAR DE CUENTA */}
        {activeTab === 'switch' && (
          <div className="space-y-4 text-left">
            <div>
              <h2 className="text-xl font-black text-slate-900 tracking-tight">Cuentas Registradas en el Sistema</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Selecciona una cuenta para ingresar a su espacio de trabajo y ver sus inmuebles y contratos:
              </p>
            </div>

            <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto pr-1">
              {allUsers.map((u) => {
                const tenant = allTenants.find(t => t.id === u.tenantId);
                const isCurrent = u.id === currentUserId;

                return (
                  <div
                    key={u.id}
                    className={`py-3 px-3.5 rounded-2xl flex items-center justify-between gap-3 transition-colors ${
                      isCurrent ? 'bg-blue-50/70 border border-blue-200' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-slate-900 text-white flex items-center justify-center font-bold text-xs">
                        {u.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="font-bold text-slate-900 text-xs sm:text-sm">{u.name}</p>
                          {isCurrent && (
                            <span className="text-[10px] bg-blue-600 text-white font-bold px-2 py-0.5 rounded-full">
                              Activo
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500">{u.email}</p>
                        <p className="text-[11px] text-blue-700 font-semibold mt-0.5">
                          🏢 {tenant ? tenant.name : 'Inmobiliaria'} ({tenant?.nitOrId || 'N/A'})
                        </p>
                      </div>
                    </div>

                    <div>
                      {isCurrent ? (
                        <span className="text-xs font-bold text-blue-600 px-3 py-1.5 bg-white rounded-xl border border-blue-200">
                          En uso
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            onSelectAccount(u.tenantId, u.id);
                            onClose();
                          }}
                          className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-xl shadow-xs transition-colors"
                        >
                          Entrar
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
      
      {/* Modal Política de Tratamiento de Datos Personales (Habeas Data - Ley 1581 de 2012) */}
      {showHabeasPolicyModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 max-h-[90vh] overflow-y-auto text-left">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-blue-50 text-blue-600">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base sm:text-lg">
                    Política de Tratamiento de Datos Personales
                  </h3>
                  <span className="text-[11px] text-blue-600 font-semibold bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">
                    Ley 1581 de 2012 & Decreto 1377 de 2013 (Colombia)
                  </span>
                </div>
              </div>
              <button
                onClick={() => setShowHabeasPolicyModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
              <div>
                <h4 className="font-bold text-slate-900 mb-1">1. Responsable del Tratamiento</h4>
                <p>
                  <strong>Arriendapp Colombia</strong> actúa como responsable del tratamiento de los datos personales suministrados por propietarios, arrendadores, arrendatarios y administradores en la plataforma.
                </p>
              </div>

              <div>
                <h4 className="font-bold text-slate-900 mb-1">2. Finalidad de la Recolección</h4>
                <p className="mb-1">Los datos suministrados serán tratados para las siguientes finalidades legítimas:</p>
                <ul className="list-disc pl-5 space-y-1 text-slate-600 text-xs">
                  <li>Creación y administración de cuentas de usuario y tenants inmobiliarios.</li>
                  <li>Generación, firma electrónica e instrumentación de contratos de arrendamiento bajo la Ley 820 de 2003 y Ley 527 de 1999.</li>
                  <li>Facturación, registro de pagos de canon, liquidación de servicios compartidos y reajustes legales de IPC.</li>
                  <li>Envío de notificaciones operativas, estados de cuenta y códigos de autenticación de doble factor (MFA).</li>
                  <li>Generación de informes contables y certificados de paz y salvo.</li>
                </ul>
              </div>

              <div>
                <h4 className="font-bold text-slate-900 mb-1">3. Derechos de los Titulares (Artículo 8 de la Ley 1581 de 2012)</h4>
                <p className="mb-1">Como titular de los datos personales, usted tiene derecho a:</p>
                <ul className="list-disc pl-5 space-y-1 text-slate-600 text-xs">
                  <li><strong>Conocer, actualizar y rectificar</strong> sus datos personales frente a Arriendapp.</li>
                  <li><strong>Solicitar prueba</strong> de la autorización otorgada para el tratamiento.</li>
                  <li><strong>Portabilidad de datos:</strong> Descargar una copia digital completa de sus datos registrados en cualquier momento desde su panel de seguridad.</li>
                  <li><strong>Derecho de Supresión ("Derecho al Olvido"):</strong> Solicitar o ejecutar la eliminación definitiva de su cuenta y datos personales mediante el botón de eliminación habilitado en el sistema.</li>
                  <li>Acceder de forma gratuita a sus datos personales que hayan sido objeto de tratamiento.</li>
                </ul>
              </div>

              <div>
                <h4 className="font-bold text-slate-900 mb-1">4. Seguridad y Cifrado</h4>
                <p>
                  Arriendapp implementa medidas de ciberseguridad conformes a los estándares OWASP Top 10, incluyendo cifrado simétrico AES-256-GCM en reposo y transmisión mediante protocolos criptográficos seguros (TLS 1.3).
                </p>
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
              <span className="text-[11px] text-slate-400">Versión 1.0 • Vigente Colombia 2026</span>
              <button
                onClick={() => {
                  setRegHabeasDataAccepted(true);
                  setShowHabeasPolicyModal(false);
                }}
                className="px-5 py-2.5 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-sm transition-colors"
              >
                Entendido y Aceptar Política
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
