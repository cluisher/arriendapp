import { notify } from '../utils/notify';
import { TurnstileWidget } from '../components/TurnstileWidget';
import { syncService } from '../utils/syncService';
import { NotificationContainer } from '../components/NotificationModal';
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
  Building2,
  Lock,
  Mail,
  User,
  AlertTriangle,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  FileSignature,
  Clock,
  KeyRound,
  Send,
  HelpCircle,
  Eye,
  EyeOff
} from 'lucide-react';
import { db, type LocalTenant, type LocalUser } from '../db/index';
import {
  verifyOfficialTotp,
  getTotpUri,
  generateRandomBase32Secret
} from '../utils/totp';

interface AuthScreenProps {
  onLoginSuccess: (tenantId: string, userId: string) => void;
  allUsers: LocalUser[];
  allTenants: LocalTenant[];
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  onLoginSuccess,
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

  
  // Estado para verificación Cloudflare Turnstile
  const [regTurnstileToken, setRegTurnstileToken] = useState<string | null>(null);
  const [loginTurnstileToken, setLoginTurnstileToken] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'register' | 'login' | 'demo'>(() => {
    return hasPriorSession() ? 'login' : 'register';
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

  // Efecto para priorizar Iniciar Sesión en navegadores con uso previo
  React.useEffect(() => {
    const hasPrior =
      localStorage.getItem('arriendapp_has_logged_in') === 'true' ||
      !!localStorage.getItem('arriendapp_last_email') ||
      !!localStorage.getItem('arriendapp_active_user_id') ||
      (allUsers && allUsers.length > 0);

    if (hasPrior) {
      setActiveTab(prev => (prev === 'demo' ? 'demo' : 'login'));
      const savedEmail = localStorage.getItem('arriendapp_last_email');
      if (savedEmail && !loginEmail) {
        setLoginEmail(savedEmail);
      }
    }
  }, [allUsers]);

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

  // Continuar al paso 2 de registro
  const handleProceedToMfaOrFinish = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError(null);
    setRegEmailOtpSent(false);

    if (!regTenantName.trim() || !regUserName.trim() || !regEmail.trim() || !regPassword.trim() || !regConfirmPassword.trim()) {
      setRegError('Por favor complete todos los campos obligatorios.');
      return;
    }

    if (regPassword.length < 6) {
      setRegError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    if (regPassword !== regConfirmPassword) {
      setRegError('Las contraseñas no coinciden. Por favor verifique.');
      return;
    }

    
    // Verificación Cloudflare Turnstile
    if (!regTurnstileToken) {
      setRegError('Por favor complete la verificación de seguridad de Cloudflare Turnstile.');
      return;
    }

    if (!regHabeasDataAccepted) {
      setRegError('Debe autorizar el tratamiento de datos personales conforme a la Ley 1581 de 2012 para registrarse.');
      return;
    }

    // Verificar si el correo ya existe localmente
    const existing = allUsers.find(u => u.email.toLowerCase() === regEmail.trim().toLowerCase());
    if (existing) {
      setRegError('Este correo electrónico ya se encuentra registrado. Por favor inicie sesión.');
      return;
    }

    if (regEnableMfa) {
      const newSecret = generateRandomBase32Secret();
      setRegMfaSecret(newSecret);

      try {
        const uri = getTotpUri(regEmail.trim(), newSecret, regTenantName.trim() || 'Arriendapp');
        const qrUrl = await QRCode.toDataURL(uri, {
          width: 240,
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

  // Enviar código OTP de registro al correo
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
        setRegError(data.error || 'No se pudo enviar el correo de verificación.');
      }
    } catch (err) {
      setRegEmailOtpSent(true);
    } finally {
      setIsSendingRegEmailOtp(false);
    }
  };

  // Verificar código MFA del celular o de correo y completar registro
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
      setRegError('Código incorrecto o desincronizado. Verifique la hora de su celular o solicite el código por correo.');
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

    // Generar token único de sincronización para este usuario
    const regSyncToken = syncService.generateAndStoreSyncToken(userId);

    const newUser: LocalUser = {
      id: userId,
      tenantId: tenantId,
      email: regEmail.trim().toLowerCase(),
      name: regUserName.trim(),
      role: 'Owner',
      mfaEnabled: mfaActive,
      password: await hashPassword(regPassword),
      mfaSecret: mfaActive ? regMfaSecret : undefined,
      habeasDataAccepted: true,
      habeasDataTimestamp: now,
      syncToken: regSyncToken
    };

    try {
      await db.tenants.add(newTenant);
      await db.users.add(newUser);
      syncService.pushFullLocalDatabase(tenantId).catch(console.warn);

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
        console.warn('Backend API no disponible en deploy estático, guardado offline en Dexie:', backendErr);
      }

      confetti({
        particleCount: 120,
        spread: 80,
        origin: { y: 0.6 }
      });

      setRegStep(3);

      localStorage.setItem('arriendapp_has_logged_in', 'true');
      localStorage.setItem('arriendapp_last_email', regEmail.trim().toLowerCase());
      setTimeout(() => {
        onLoginSuccess(tenantId, userId);
      }, 1500);
    } catch (err: any) {
      setRegError('Error al crear cuenta: ' + (err?.message || err));
    }
  };

  // Login de cuenta existente
  
// ── A1: Hash seguro de contraseñas con Web Crypto API (SHA-256 + Salt) ──
async function hashPassword(password: string): Promise<string> {
  const enc = new TextEncoder();
  const salt = 'arriendapp_secure_salt_2026_';
  const data = enc.encode(salt + password);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return 'sha256:' + hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

async function verifyPassword(inputPassword: string, storedHashOrPlain?: string): Promise<boolean> {
  if (!storedHashOrPlain) return true;
  if (storedHashOrPlain.startsWith('sha256:')) {
    const hashed = await hashPassword(inputPassword);
    return hashed === storedHashOrPlain;
  }
  // Compatibilidad con contraseñas legadas en texto plano
  return storedHashOrPlain === inputPassword;
}

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);

    
    // Verificación Cloudflare Turnstile
    if (!loginTurnstileToken) {
      setLoginError('Por favor complete la verificación de seguridad de Cloudflare Turnstile.');
      return;
    }

    const cleanEmail = loginEmail.trim().toLowerCase();
    let user = allUsers.find(u => u.email.toLowerCase() === cleanEmail);
    if (!user) {
      try {
        user = (await db.users.filter(u => u.email.toLowerCase() === cleanEmail).first()) || undefined;
      } catch (err) {
        console.warn('Error consultando db.users:', err);
      }
      if (!user) {
        try {
          const pulled = await syncService.pullRemoteData(cleanEmail);
          if (pulled) {
            user = (await db.users.filter(u => u.email.toLowerCase() === cleanEmail).first()) || undefined;
          }
        } catch (err) {
          console.warn('Error sincronizando usuario desde Cloudflare D1:', err);
        }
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
          onLoginSuccess(data.user.tenantId, data.user.id);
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

    const isPasswordValid = await verifyPassword(loginPassword, user.password);
    if (!isPasswordValid) {
      setLoginError('Contraseña incorrecta. Por favor intente de nuevo o use "¿Olvidó su contraseña?".');
      return;
    }
    // Auto-migrar contraseña legada a hash SHA-256
    if (user.password && !user.password.startsWith('sha256:')) {
      const secureHash = await hashPassword(loginPassword);
      user.password = secureHash;
      db.users.update(user.id, { password: secureHash }).catch(console.warn);
    }

    setMatchedUser(user);

    localStorage.setItem('arriendapp_has_logged_in', 'true');
    localStorage.setItem('arriendapp_last_email', cleanEmail);
    if (user.mfaEnabled) {
      setLoginStep(2);
    } else {
      // Generar/renovar token de sincronización al iniciar sesión exitosamente
      if (user.syncToken) {
        syncService.generateAndStoreSyncToken(user.id + '_' + user.syncToken);
        // Store existing token
        try {
          sessionStorage.setItem('arriendapp_sync_token', user.syncToken);
          localStorage.setItem('arriendapp_sync_token', user.syncToken);
        } catch { /* ignore */ }
      } else {
        const newToken = syncService.generateAndStoreSyncToken(user.id);
        // Update user record with the new token
        try { await db.users.update(user.id, { syncToken: newToken }); } catch { /* ignore */ }
      }
      syncService.pullRemoteData(user.tenantId).catch(console.warn);
      syncService.pushFullLocalDatabase(user.tenantId).catch(console.warn);
      onLoginSuccess(user.tenantId, user.id);
    }
  };

    const handleSendLoginEmailOtp = async () => {
    if (!matchedUser && !loginEmail) return;
    const targetEmail = (matchedUser?.email || loginEmail).trim().toLowerCase();
    setIsSendingLoginEmailOtp(true);
    setLoginError(null);

    const generatedOtp = Math.floor(100000 + Math.random() * 900000).toString();
    const now = Date.now();

    // Guardar OTP SOLO en sessionStorage (se elimina al cerrar la pestaña, más seguro)
    try {
      sessionStorage.setItem('last_email_otp_' + targetEmail, generatedOtp);
      sessionStorage.setItem('last_email_otp_exp_' + targetEmail, String(now + 15 * 60 * 1000));
      // NO guardar en localStorage ni en window global para evitar exfiltración por XSS
    } catch (e) {
      console.warn('Error guardando OTP en sesión:', e);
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

    // 2. Verificar OTP desde sessionStorage (con expiración)
    if (!isValid) {
      const storedSessionOtp = sessionStorage.getItem('last_email_otp_' + emailKey);
      const storedExp = parseInt(sessionStorage.getItem('last_email_otp_exp_' + emailKey) || '0', 10);
      if (storedSessionOtp && cleanInputCode === storedSessionOtp && storedExp > now) {
        isValid = true;
        // Invalidar OTP luego de uso exitoso (one-time use)
        sessionStorage.removeItem('last_email_otp_' + emailKey);
        sessionStorage.removeItem('last_email_otp_exp_' + emailKey);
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
          syncService.pullRemoteData(matchedUser.tenantId).catch(console.warn);
    syncService.pushFullLocalDatabase(matchedUser.tenantId).catch(console.warn);
    onLoginSuccess(matchedUser.tenantId, matchedUser.id);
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

    // Generar/renovar token de sincronización al pasar MFA exitosamente
    if (matchedUser.syncToken) {
      try {
        sessionStorage.setItem('arriendapp_sync_token', matchedUser.syncToken);
        localStorage.setItem('arriendapp_sync_token', matchedUser.syncToken);
      } catch { /* ignore */ }
    } else {
      const mfaToken = syncService.generateAndStoreSyncToken(matchedUser.id);
      try { await db.users.update(matchedUser.id, { syncToken: mfaToken }); } catch { /* ignore */ }
    }

    onLoginSuccess(matchedUser.tenantId, matchedUser.id);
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
        setForgotSuccess('Hemos enviado un código de seguridad de 6 dígitos a tu correo electrónico. Por favor revisa tu bandeja de entrada o spam (vence en 15 minutos).');
        setLoginSubView('reset');
      } else {
        setForgotError(data.error || 'No se pudo procesar la solicitud.');
      }
    } catch (err: any) {
      setForgotSuccess('Hemos generado la solicitud de recuperación para ' + forgotEmail + '. Ingrese el código recibido en su correo.');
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

        notify.success('¡Contraseña actualizada exitosamente! Ya puedes iniciar sesión con tu nueva contraseña.', 'Contraseña Actualizada');
        setLoginPassword(newPassword);
        setLoginEmail(forgotEmail);
        setLoginSubView('login');
      } else {
        setForgotError(data.error || 'El código es incorrecto o ha expirado.');
      }
    } catch (err: any) {
      const local = allUsers.find(u => u.email.toLowerCase() === forgotEmail.trim().toLowerCase());
      if (local) {
        await db.users.update(local.id, { password: newPassword });
        notify.success('¡Contraseña actualizada exitosamente! Ya puedes iniciar sesión.', 'Contraseña Actualizada');
        setLoginPassword(newPassword);
        setLoginEmail(forgotEmail);
        setLoginSubView('login');
      } else {
        setForgotError('Error de conexión con el servidor.');
      }
    } finally {
      setIsSubmittingReset(false);
    }
  };

  const handleDemoAccess = () => {
    // Buscar la cuenta demo de Carlos Mendoza (Owner) y NO el SuperAdmin
    const demoUser =
      allUsers.find(u => u.id === 'user_demo_owner' || u.email.toLowerCase() === 'admin@arriendapp.co') ||
      allUsers.find(u => u.role === 'Owner' && !u.email.includes('luis') && !u.email.includes('datatools')) ||
      allUsers.find(u => u.role !== 'SuperAdmin');

    const demoTenant =
      allTenants.find(t => t.id === 'tenant_demo_1') ||
      (demoUser ? allTenants.find(t => t.id === demoUser.tenantId) : null) ||
      allTenants.find(t => t.id !== 'tenant_datatools_superadmin') ||
      allTenants[0];

    const finalUserId = demoUser ? demoUser.id : 'user_demo_owner';
    const finalTenantId = demoTenant ? demoTenant.id : 'tenant_demo_1';

    localStorage.setItem('arriendapp_active_tenant_id', finalTenantId);
    localStorage.setItem('arriendapp_active_user_id', finalUserId);
    localStorage.setItem('arriendapp_has_logged_in', 'true');
    localStorage.setItem('arriendapp_last_email', demoUser ? demoUser.email : 'admin@arriendapp.co');

    onLoginSuccess(finalTenantId, finalUserId);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8 relative overflow-hidden font-sans">
      <div className="absolute -top-40 -left-40 w-96 h-96 bg-blue-600/20 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-indigo-600/20 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-6xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center relative z-10">
        {/* Columna Izquierda */}
        <div className="lg:col-span-6 space-y-6 text-left">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center text-white font-black text-2xl shadow-lg shadow-blue-500/30">
              A
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-2xl font-black tracking-tight text-white">Arriendapp</span>
                <span className="text-[10px] bg-blue-500/20 text-blue-300 px-2 py-0.5 rounded-full font-bold border border-blue-400/30 uppercase tracking-wide">
                  Colombia
                </span>
              </div>
              <p className="text-xs text-slate-400">Software Inmobiliario de Alto Rendimiento</p>
            </div>
          </div>

          <div className="space-y-3">
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-white leading-tight">
              Gestión Legal de Arrendamientos en Colombia
            </h1>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
              Plataforma multi-tenant con contratos oficiales Minerva 101/102, firma electrónica legal, protección de segundo factor con Google / Microsoft Authenticator o Correo, y control de cobros bajo la Ley 2300.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <div className="p-3.5 bg-slate-900/80 border border-slate-800 rounded-2xl">
              <div className="flex items-center gap-2 text-blue-400 font-bold text-xs mb-1">
                <FileSignature className="w-4 h-4" />
                <span>Ley 820 de 2003</span>
              </div>
              <p className="text-[11px] text-slate-400 leading-snug">
                Contratos papelería Minerva con 13 cláusulas legales y liquidación de servicios compartidos.
              </p>
            </div>

            <div className="p-3.5 bg-slate-900/80 border border-slate-800 rounded-2xl">
              <div className="flex items-center gap-2 text-emerald-400 font-bold text-xs mb-1">
                <ShieldCheck className="w-4 h-4" />
                <span>Ley 527 de 1999</span>
              </div>
              <p className="text-[11px] text-slate-400 leading-snug">
                Firma electrónica legal inmutable con sellado hash SHA-256 e IP de auditoría.
              </p>
            </div>

            <div className="p-3.5 bg-slate-900/80 border border-slate-800 rounded-2xl">
              <div className="flex items-center gap-2 text-indigo-400 font-bold text-xs mb-1">
                <Smartphone className="w-4 h-4" />
                <span>MFA Seguro</span>
              </div>
              <p className="text-[11px] text-slate-400 leading-snug">
                Protección con Google/Microsoft Authenticator y código alternativo por correo electrónico.
              </p>
            </div>

            <div className="p-3.5 bg-slate-900/80 border border-slate-800 rounded-2xl">
              <div className="flex items-center gap-2 text-amber-400 font-bold text-xs mb-1">
                <Clock className="w-4 h-4" />
                <span>Ley 2300 de 2023</span>
              </div>
              <p className="text-[11px] text-slate-400 leading-snug">
                Semáforo legal automático para avisos de cobranza y límite de 2 contactos semanales.
              </p>
            </div>
          </div>
        </div>

        {/* Columna Derecha: Tarjeta de Registro y Acceso */}
        <div className="lg:col-span-6 bg-white text-slate-900 rounded-3xl p-6 sm:p-8 shadow-2xl border border-slate-200 relative">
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
              <span>Registrarse</span>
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
              onClick={handleDemoAccess}
              className="ml-auto text-xs font-bold text-slate-500 hover:text-blue-600 py-1 px-2.5 rounded-lg hover:bg-slate-100 transition-colors flex items-center gap-1"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>Ver Demo</span>
            </button>
          </div>

          {/* TAB 1: REGISTRO INICIAL */}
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
                    <h2 className="text-xl font-black text-slate-900 tracking-tight">Crear Cuenta de Arrendador</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Ingresa tus datos para habilitar tu espacio multi-tenant seguro.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Inmobiliaria o Arrendador *
                      </label>
                      <div className="relative">
                        <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="text"
                          required
                          placeholder="Ej: Inversiones Ruiz SAS"
                          value={regTenantName}
                          onChange={(e) => setRegTenantName(e.target.value)}
                          className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        NIT o Cédula (Opcional)
                      </label>
                      <input
                        type="text"
                        placeholder="Ej: 901.458.789-2"
                        value={regNitOrId}
                        onChange={(e) => setRegNitOrId(e.target.value)}
                        className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Nombre del Propietario *
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="text"
                          required
                          placeholder="Ej: Mariana Herrera"
                          value={regUserName}
                          onChange={(e) => setRegUserName(e.target.value)}
                          className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Correo Electrónico *
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="email"
                          required
                          placeholder="mariana@inmobiliaria.co"
                          value={regEmail}
                          onChange={(e) => setRegEmail(e.target.value)}
                          className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Contraseña y Repetir Contraseña con Ver/Ocultar */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Contraseña de Acceso *
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type={showRegPassword ? 'text' : 'password'}
                          required
                          placeholder="Mínimo 6 caracteres"
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          className="w-full pl-9 pr-10 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-600"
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
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Repetir Contraseña *
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type={showRegConfirmPassword ? 'text' : 'password'}
                          required
                          placeholder="Confirma tu contraseña"
                          value={regConfirmPassword}
                          onChange={(e) => setRegConfirmPassword(e.target.value)}
                          className="w-full pl-9 pr-10 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-600"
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

                  {/* Switch de MFA */}
                  <div className="p-3 bg-blue-50/80 rounded-2xl border border-blue-200 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 bg-blue-600 text-white rounded-xl">
                        <Smartphone className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-blue-950">
                          Segundo Factor (MFA con Authenticator o Correo)
                        </p>
                        <p className="text-[11px] text-blue-700">
                          Protege el acceso con código temporal de seguridad.
                        </p>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={regEnableMfa}
                      onChange={(e) => setRegEnableMfa(e.target.checked)}
                      className="w-4 h-4 rounded text-blue-600 accent-blue-600"
                    />
                  </div>

                                    {/* Aceptación obligatoria de Habeas Data Ley 1581 de 2012 */}
                  <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-slate-50 border border-slate-200">
                    <input
                      type="checkbox"
                      id="regHabeasData"
                      required
                      checked={regHabeasDataAccepted}
                      onChange={(e) => setRegHabeasDataAccepted(e.target.checked)}
                      className="mt-0.5 w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300 cursor-pointer"
                    />
                    <label htmlFor="regHabeasData" className="text-[11px] text-slate-600 leading-snug cursor-pointer select-none">
                      Autorizo de manera libre, previa y voluntaria el tratamiento de mis datos personales conforme a la{' '}
                      <strong className="text-slate-900">Ley 1581 de 2012</strong> (Habeas Data) y la{' '}
                      <button
                        type="button"
                        onClick={() => setShowHabeasPolicyModal(true)}
                        className="text-blue-600 font-bold underline hover:text-blue-800 transition-colors"
                      >
                        Política de Privacidad
                      </button>.
                    </label>
                  </div>

                  
                  {/* Cloudflare Turnstile Captcha */}
                  <TurnstileWidget
                    action="register"
                    onVerify={(token) => {
                      setRegTurnstileToken(token);
                      setRegError(null);
                    }}
                    onExpire={() => setRegTurnstileToken(null)}
                    onError={(err) => console.warn('Turnstile Reg Error:', err)}
                  />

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

              {/* Paso 2: Escaneo QR o Envío al Correo (SIN mostrar código en pantalla) */}
              {regStep === 2 && (
                <form onSubmit={handleVerifyTotpAndFinish} className="space-y-4 text-left">
                  <div className="text-center">
                    <span className="text-[11px] font-bold text-blue-600 uppercase tracking-wider bg-blue-50 px-2.5 py-1 rounded-full border border-blue-200">
                      Paso 2: Validación de Identidad
                    </span>
                    <h2 className="text-xl font-black text-slate-900 mt-2">
                      Conecta tu Aplicación Autenticadora
                    </h2>
                    <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                      Escanea el código con <strong>Google Authenticator</strong> o <strong>Microsoft Authenticator</strong>, o solicita recibir el código por correo.
                    </p>
                  </div>

                  {/* Código QR */}
                  <div className="flex flex-col items-center justify-center p-4 bg-slate-50 rounded-2xl border border-slate-200">
                    {regQrDataUrl ? (
                      <img
                        src={regQrDataUrl}
                        alt="Código QR MFA de Registro"
                        className="w-44 h-44 rounded-xl border border-slate-300 shadow-xs p-1 bg-white"
                      />
                    ) : (
                      <div className="w-44 h-44 flex items-center justify-center text-xs text-slate-400">Generando QR...</div>
                    )}

                    <span className="text-xs font-bold text-slate-800 mt-2 flex items-center gap-1.5">
                      <Smartphone className="w-4 h-4 text-blue-600" />
                      Arriendapp ({regEmail})
                    </span>

                    <div className="flex items-center gap-1.5 mt-2 text-[11px] text-slate-500">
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
                        title="Copiar clave"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {/* Alternativa: Correo */}
                  <div className="p-3 bg-indigo-50/70 rounded-2xl border border-indigo-200 flex flex-col sm:flex-row items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Mail className="w-4 h-4 text-indigo-600 flex-shrink-0" />
                      <div className="text-left">
                        <p className="text-xs font-bold text-indigo-950">¿Prefieres recibir el código por correo?</p>
                        <p className="text-[11px] text-indigo-700">Se enviará a <strong>{regEmail}</strong></p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isSendingRegEmailOtp}
                      onClick={handleSendRegEmailOtp}
                      className="w-full sm:w-auto px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center justify-center gap-1"
                    >
                      <Send className="w-3 h-3" />
                      <span>{isSendingRegEmailOtp ? 'Enviando...' : regEmailOtpSent ? 'Reenviar código' : 'Enviar al correo'}</span>
                    </button>
                  </div>

                  {regEmailOtpSent && (
                    <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                      <span>Código enviado a tu buzón de correo. Revisa tu bandeja de entrada o spam.</span>
                    </div>
                  )}

                  {/* Input de confirmación */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1 text-center">
                      Ingresa el código de 6 dígitos que emite tu app o tu correo:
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
                      className="w-48 mx-auto block px-3 py-2.5 text-center font-mono text-xl tracking-widest font-black rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-600 focus:outline-hidden"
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
                      <span>Confirmar y Entrar</span>
                    </button>
                  </div>
                </form>
              )}

              {/* Paso 3: Registro Exitoso */}
              {regStep === 3 && (
                <div className="text-center py-8 space-y-4">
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

          {/* TAB 2: INICIAR SESIÓN Y RECUPERACIÓN */}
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
                            className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-600"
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
                            className="w-full pl-9 pr-10 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-600"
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

                      
                      {/* Cloudflare Turnstile Captcha */}
                      <TurnstileWidget
                        action="login"
                        onVerify={(token) => {
                          setLoginTurnstileToken(token);
                          setLoginError(null);
                        }}
                        onExpire={() => setLoginTurnstileToken(null)}
                        onError={(err) => console.warn('Turnstile Login Error:', err)}
                      />

                      <div className="pt-2 space-y-2">
                        <button
                          type="submit"
                          className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm rounded-xl shadow-md transition-colors"
                        >
                          Ingresar
                        </button>

                        <button
                          type="button"
                          onClick={handleDemoAccess}
                          className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl transition-colors"
                        >
                          ⚡ Acceso Rápido como Carlos Mendoza (Demo)
                        </button>
                      </div>
                    </form>
                  )}

                  {loginStep === 2 && (
                    <form onSubmit={handleLoginMfaVerify} className="space-y-4 text-left">
                      <div className="p-3.5 bg-blue-50 rounded-2xl border border-blue-200 text-xs text-blue-900">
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
                          <span>{isSendingLoginEmailOtp ? 'Enviando...' : loginEmailOtpSent ? 'Reenviado' : 'Enviar al correo'}</span>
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
                          className="flex-2 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-md transition-colors"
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
                      Ingresa tu correo electrónico registrado y te enviaremos un código de seguridad de 6 dígitos.
                    </p>
                  </div>

                  {forgotError && (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-2xl text-xs text-red-700 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5 text-red-600" />
                      <p className="font-semibold">{forgotError}</p>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Correo Electrónico Registrado *</label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="email"
                        required
                        placeholder="tu-correo@inmobiliaria.co"
                        value={forgotEmail}
                        onChange={(e) => setForgotEmail(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </div>

                  <div className="p-3 bg-blue-50 rounded-2xl border border-blue-200 text-xs text-blue-900">
                    <p className="font-semibold flex items-center gap-1.5">
                      <HelpCircle className="w-4 h-4 text-blue-600" />
                      ¿Cómo funciona?
                    </p>
                    <p className="text-[11px] text-blue-700 mt-1">
                      Te enviaremos un código con remitente <strong>Arriendapp</strong> a tu buzón. Nunca compartas este código con terceros.
                    </p>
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
                      <span>{isSubmittingForgot ? 'Enviando código...' : 'Enviar Código de Seguridad'}</span>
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
                      Código de Recuperación de 6 Dígitos *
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
                        className="w-full pl-9 pr-10 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-600"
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
                        placeholder="Repite la nueva contraseña"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className="w-full pl-9 pr-10 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-600"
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
                      ← Reenviar código
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmittingReset}
                      className="flex-2 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm rounded-xl shadow-md transition-colors flex items-center justify-center gap-1.5"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{isSubmittingReset ? 'Actualizando...' : 'Actualizar Contraseña'}</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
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

      <NotificationContainer />
    </div>
  );
};
