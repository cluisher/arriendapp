import { notify } from '../utils/notify';
import React, { useState, useMemo, useEffect } from 'react';
import QRCode from 'qrcode';
import {
  ShieldAlert,
  ShieldCheck,
  Key,
  Users,
  Building2,
  Lock,
  Smartphone,
  CheckCircle2,
  AlertCircle,
  Eye,
  RefreshCw,
  Plus,
  Copy,
  Trash2,
  ExternalLink,
  Download,
  Search,
  Filter,
  Sparkles,
  QrCode,
  X,
  FileSignature,
  DollarSign,
  ArrowRight,
  Shield,
  Clock,
  KeyRound
} from 'lucide-react';
import { db, type LocalTenant, type LocalUser, type UserRole } from '../db/index';
import { getTotpUri, generateRandomBase32Secret } from '../utils/totp';

interface SuperAdminTabProps {
  currentUser: LocalUser;
  allUsers: LocalUser[];
  allTenants: LocalTenant[];
  onSelectAccount: (tenantId: string, userId: string) => void;
  showToast: (msg: string) => void;
}

export const SuperAdminTab: React.FC<SuperAdminTabProps> = ({
  currentUser,
  allUsers,
  allTenants,
  onSelectAccount,
  showToast
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [isExporting, setIsExporting] = useState(false);

  // Modales
  const [passwordModalUser, setPasswordModalUser] = useState<LocalUser | null>(null);
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createTenantName, setCreateTenantName] = useState('');
  const [createNit, setCreateNit] = useState('');
  const [createUserName, setCreateUserName] = useState('');
  const [createUserEmail, setCreateUserEmail] = useState('');
  const [createUserPassword, setCreateUserPassword] = useState('');
  const [createUserRole, setCreateUserRole] = useState<UserRole>('Owner');
  const [createUserMfa, setCreateUserMfa] = useState(false);

  const [showQrModal, setShowQrModal] = useState(false);
  const [qrCodeUrl, setQrCodeUrl] = useState('');
  const [copiedSecret, setCopiedSecret] = useState(false);

  // Estadísticas globales del sistema
  const [totalProperties, setTotalProperties] = useState(0);
  const [totalContracts, setTotalContracts] = useState(0);
  const [totalPaymentsAmount, setTotalPaymentsAmount] = useState(0);

  // Configuración de Correo Certificado (Certmail)
  const [certmailConfigured, setCertmailConfigured] = useState(false);
  const [certmailMaskedKey, setCertmailMaskedKey] = useState('');
  const [certmailSource, setCertmailSource] = useState<'d1' | 'env' | 'none'>('none');
  const [certmailUrlInput, setCertmailUrlInput] = useState('https://certmail-api.luchonintendo64.workers.dev');
  const [certmailKeyInput, setCertmailKeyInput] = useState('');
  const [isSavingCertmail, setIsSavingCertmail] = useState(false);

  useEffect(() => {
    fetch('/api/admin/certmail-config')
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (data) {
          setCertmailConfigured(Boolean(data.configured));
          setCertmailMaskedKey(data.maskedKey || '');
          setCertmailSource(data.source || 'none');
          if (data.apiUrl) setCertmailUrlInput(data.apiUrl);
        }
      })
      .catch(() => {});
  }, []);

  const handleSaveCertmailConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!certmailKeyInput.trim()) {
      notify.warning('Ingresa la nueva API Key de Certmail (cm_live_...).', 'Clave Requerida');
      return;
    }
    setIsSavingCertmail(true);
    try {
      const res = await fetch('/api/admin/certmail-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.id,
          userEmail: currentUser.email,
          role: currentUser.role,
          apiKey: certmailKeyInput.trim(),
          apiUrl: certmailUrlInput.trim()
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'No se pudo guardar la configuración');

      setCertmailConfigured(true);
      setCertmailMaskedKey(data.maskedKey || '');
      setCertmailSource('d1');
      setCertmailKeyInput('');
      showToast('API Key de Certmail actualizada correctamente en Cloudflare D1.');
    } catch (err: any) {
      notify.error(err?.message || 'Error guardando configuración de Certmail', 'Error');
    } finally {
      setIsSavingCertmail(false);
    }
  };

  useEffect(() => {
    async function loadStats() {
      try {
        const [propsCount, contractsCount, payments] = await Promise.all([
          db.properties.count(),
          db.contracts.count(),
          db.payments.toArray()
        ]);
        setTotalProperties(propsCount);
        setTotalContracts(contractsCount);
        const sum = payments.reduce((acc, p) => acc + (p.paidAmount || 0), 0);
        setTotalPaymentsAmount(sum);
      } catch (err) {
        console.warn('Error cargando métricas globales:', err);
      }
    }
    loadStats();
  }, []);

  // Generar QR para el SuperAdmin Luis
  useEffect(() => {
    async function genQr() {
      try {
        const uri = getTotpUri(currentUser.email, currentUser.mfaSecret || generateRandomBase32Secret(), 'Arriendapp SuperAdmin');
        const url = await QRCode.toDataURL(uri, { width: 260, margin: 1.5 });
        setQrCodeUrl(url);
      } catch (err) {
        console.warn('Error generando QR SuperAdmin:', err);
      }
    }
    genQr();
  }, [currentUser]);

  // Filtrado de usuarios
  const filteredUsers = useMemo(() => {
    return allUsers.filter(u => {
      const matchesSearch =
        u.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        u.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (u.tenantId && u.tenantId.toLowerCase().includes(searchTerm.toLowerCase()));
      const matchesRole = roleFilter === 'all' || u.role === roleFilter;
      return matchesSearch && matchesRole;
    });
  }, [allUsers, searchTerm, roleFilter]);

  // Total usuarios con MFA activo
  const mfaEnabledCount = allUsers.filter(u => u.mfaEnabled).length;
  const mfaPercentage = allUsers.length > 0 ? Math.round((mfaEnabledCount / allUsers.length) * 100) : 0;

  // Alternar MFA de un usuario
  const handleToggleMfa = async (user: LocalUser) => {
    const newState = !user.mfaEnabled;
    try {
      await db.users.update(user.id, {
        mfaEnabled: newState,
        mfaSecret: newState ? (user.mfaSecret || generateRandomBase32Secret()) : user.mfaSecret
      });
      showToast(newState ? `MFA activado para ${user.email}` : `MFA desactivado para ${user.email}`);
    } catch (err) {
      showToast('Error al modificar MFA.');
    }
  };

  // Cambiar rol de un usuario
  const handleChangeRole = async (userId: string, newRole: UserRole) => {
    try {
      await db.users.update(userId, { role: newRole });
      showToast(`Rol actualizado a ${newRole}`);
    } catch {
      showToast('Error al actualizar rol.');
    }
  };

  // Guardar nueva contraseña directa
  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordModalUser || !newPasswordInput.trim()) return;

    setIsSavingPassword(true);
    try {
      await db.users.update(passwordModalUser.id, {
        password: newPasswordInput.trim()
      });
      showToast(`Contraseña cambiada exitosamente para ${passwordModalUser.email}`);
      setPasswordModalUser(null);
      setNewPasswordInput('');
    } catch (err) {
      showToast('Error guardando la nueva contraseña.');
    } finally {
      setIsSavingPassword(false);
    }
  };

  // Eliminar usuario
  const handleDeleteUser = async (user: LocalUser) => {
    if (user.id === currentUser.id) {
      notify.warning('No puedes eliminar tu propia cuenta de Super Usuario.', 'Acción no permitida');
      return;
    }
    const conf = await notify.confirm({
      title: 'Eliminar Usuario',
      badge: 'Acción Definitiva',
      type: 'error',
      message: `¿Está seguro de que desea eliminar al usuario ${user.name} (${user.email})?\n\nSe revocarán sus accesos inmediatamente.`,
      confirmText: 'Sí, Eliminar',
      cancelText: 'Cancelar'
    });
    if (!conf) return;

    try {
      await db.users.delete(user.id);
      showToast(`Usuario ${user.email} eliminado.`);
    } catch (err) {
      showToast('Error al eliminar usuario.');
    }
  };

  // Crear nuevo Tenant y Usuario
  const handleCreateTenantAndUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createTenantName.trim() || !createUserName.trim() || !createUserEmail.trim() || !createUserPassword.trim()) {
      notify.warning('Complete todos los campos obligatorios.', 'Campos Requeridos');
      return;
    }

    const now = new Date().toISOString();
    const newTenantId = 'tenant_' + Math.random().toString(36).substring(2, 9);
    const newUserId = 'user_' + Math.random().toString(36).substring(2, 9);

    try {
      await db.tenants.add({
        id: newTenantId,
        name: createTenantName.trim(),
        nitOrId: createNit.trim() || 'No especificado',
        ownerId: newUserId,
        createdAt: now,
        updatedAt: now
      });

      await db.users.add({
        id: newUserId,
        tenantId: newTenantId,
        email: createUserEmail.trim().toLowerCase(),
        name: createUserName.trim(),
        role: createUserRole,
        password: createUserPassword.trim(),
        mfaEnabled: createUserMfa,
        mfaSecret: createUserMfa ? generateRandomBase32Secret() : undefined
      });

      showToast('Empresa y Usuario creados exitosamente.');
      setIsCreateModalOpen(false);
      setCreateTenantName('');
      setCreateNit('');
      setCreateUserName('');
      setCreateUserEmail('');
      setCreateUserPassword('');
    } catch (err: any) {
      notify.error('Error creando cuenta: ' + (err?.message || err), 'Error al Crear Cuenta');
    }
  };

  // Exportar respaldo JSON completo del sistema
  const handleExportDatabase = async () => {
    setIsExporting(true);
    try {
      const [tenants, users, properties, contracts, payments, shared, accounting] = await Promise.all([
        db.tenants.toArray(),
        db.users.toArray(),
        db.properties.toArray(),
        db.contracts.toArray(),
        db.payments.toArray(),
        db.sharedServices.toArray(),
        db.accounting.toArray()
      ]);

      const backup = {
        exportedAt: new Date().toISOString(),
        exportedBy: currentUser.email,
        version: 'Arriendapp 2.0 SuperAdmin Export',
        data: {
          tenants,
          users,
          properties,
          contracts,
          payments,
          sharedServices: shared,
          accounting
        }
      };

      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `arriendapp_backup_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Respaldo descargado exitosamente.');
    } catch (err) {
      showToast('Error al exportar base de datos.');
    } finally {
      setIsExporting(false);
    }
  };

  const copySecretToClipboard = (sec: string) => {
    navigator.clipboard.writeText(sec);
    setCopiedSecret(true);
    showToast('Clave secreta copiada al portapapeles');
    setTimeout(() => setCopiedSecret(false), 3000);
  };

  return (
    <div className="space-y-8 pb-16">
      {/* Header Superior del Panel SuperAdmin */}
      <div className="bg-linear-to-r from-slate-900 via-indigo-950 to-purple-950 rounded-3xl p-6 lg:p-8 text-white shadow-xl border border-indigo-900/50 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-purple-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-2xl bg-amber-400/20 text-amber-300 border border-amber-400/30 backdrop-blur-md">
                <ShieldAlert className="w-7 h-7" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-2xl font-black tracking-tight text-white">Panel de Super Usuario</h1>
                  <span className="bg-amber-400/20 text-amber-300 text-xs px-2.5 py-0.5 rounded-full font-bold border border-amber-400/30 uppercase tracking-wider">
                    Root / SuperAdmin
                  </span>
                </div>
                <p className="text-sm text-indigo-200">
                  Control maestro de Arriendapp — Gestión integral de empresas, usuarios y seguridad
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-2 text-xs text-indigo-300 font-medium">
              <span className="flex items-center gap-1.5 bg-white/10 px-3 py-1 rounded-xl">
                <Key className="w-3.5 h-3.5 text-amber-300" />
                Usuario Activo: <strong className="text-white">{currentUser.email}</strong>
              </span>
              <span className="flex items-center gap-1.5 bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-3 py-1 rounded-xl">
                <ShieldCheck className="w-3.5 h-3.5" />
                MFA Activo en Login
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => setShowQrModal(true)}
              className="flex items-center gap-2 bg-indigo-600/50 hover:bg-indigo-600 text-white px-4 py-2.5 rounded-2xl font-bold text-xs border border-indigo-400/30 transition-all shadow-sm"
            >
              <QrCode className="w-4 h-4" />
              Ver QR de Authenticator
            </button>
            <button
              onClick={() => setIsCreateModalOpen(true)}
              className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2.5 rounded-2xl font-bold text-xs shadow-md transition-all"
            >
              <Plus className="w-4 h-4" />
              Nueva Empresa / Usuario
            </button>
            <button
              onClick={handleExportDatabase}
              disabled={isExporting}
              className="flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white px-4 py-2.5 rounded-2xl font-bold text-xs border border-white/20 transition-all"
            >
              <Download className="w-4 h-4" />
              {isExporting ? 'Exportando...' : 'Respaldo JSON'}
            </button>
          </div>
        </div>
      </div>

      {/* Métricas Globales del Sistema */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold">Empresas</span>
            <Building2 className="w-4 h-4 text-blue-600" />
          </div>
          <p className="text-2xl font-black text-slate-900">{allTenants.length}</p>
          <span className="text-[10px] text-slate-400 font-medium">Tenants registrados</span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold">Usuarios</span>
            <Users className="w-4 h-4 text-purple-600" />
          </div>
          <p className="text-2xl font-black text-slate-900">{allUsers.length}</p>
          <span className="text-[10px] text-slate-400 font-medium">Cuentas activas</span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold">Inmuebles</span>
            <Building2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-black text-slate-900">{totalProperties}</p>
          <span className="text-[10px] text-slate-400 font-medium">Unidades en total</span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold">Contratos</span>
            <FileSignature className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-2xl font-black text-slate-900">{totalContracts}</p>
          <span className="text-[10px] text-slate-400 font-medium">Contratos firmados</span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold">Recaudos</span>
            <DollarSign className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-xl font-black text-slate-900">
            ${(totalPaymentsAmount / 1000000).toFixed(1)}M
          </p>
          <span className="text-[10px] text-slate-400 font-medium">COP procesados</span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold">2FA Activo</span>
            <ShieldCheck className="w-4 h-4 text-indigo-600" />
          </div>
          <p className="text-2xl font-black text-indigo-600">{mfaPercentage}%</p>
          <span className="text-[10px] text-slate-400 font-medium">{mfaEnabledCount} de {allUsers.length} usuarios</span>
        </div>
      </div>

      {/* Cuentas Clave del Sistema (Status Cards) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Tarjeta Luis SuperAdmin */}
        <div className="bg-linear-to-br from-indigo-50 to-purple-50 border border-indigo-200 rounded-3xl p-5 shadow-xs flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center font-bold text-lg shadow-sm">
              LH
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-900 text-sm">Luis Hernández</span>
                <span className="bg-purple-100 text-purple-700 text-[10px] font-bold px-2 py-0.5 rounded-full border border-purple-200">
                  SuperAdmin
                </span>
              </div>
              <p className="text-xs text-slate-600 font-mono">luishernandezbernal@hotmail.com</p>
              <p className="text-[11px] text-indigo-600 font-medium mt-0.5">
                Clave: Mapola$3489 • MFA Obligatorio en Login
              </p>
            </div>
          </div>
          <button
            onClick={() => setShowQrModal(true)}
            className="text-xs font-bold text-indigo-600 hover:text-indigo-800 bg-white px-3 py-1.5 rounded-xl border border-indigo-200 shadow-xs"
          >
            Ver QR
          </button>
        </div>

        {/* Tarjeta Edilma Bernal */}
        <div className="bg-linear-to-br from-emerald-50 to-teal-50 border border-emerald-200 rounded-3xl p-5 shadow-xs flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center font-bold text-lg shadow-sm">
              EB
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-900 text-sm">Edilma Bernal</span>
                <span className="bg-emerald-100 text-emerald-700 text-[10px] font-bold px-2 py-0.5 rounded-full border border-emerald-200">
                  Owner
                </span>
                <span className="bg-emerald-50 text-emerald-700 text-[10px] font-bold px-2 py-0.5 rounded-full border border-emerald-200">
                  Protegida
                </span>
              </div>
              <p className="text-xs text-slate-600 font-mono">edilma.bernal@gmail.com</p>
              <p className="text-[11px] text-emerald-700 font-medium mt-0.5">
                Clave: Edilma$3489 • Acceso Directo Garantizado
              </p>
            </div>
          </div>
          {(() => {
            const ed = allUsers.find(u => u.email.toLowerCase() === 'edilma.bernal@gmail.com');
            return ed ? (
              <button
                onClick={() => onSelectAccount(ed.tenantId, ed.id)}
                className="text-xs font-bold text-emerald-700 hover:text-emerald-900 bg-white px-3 py-1.5 rounded-xl border border-emerald-200 shadow-xs flex items-center gap-1"
              >
                Ingresar <ArrowRight className="w-3 h-3" />
              </button>
            ) : null;
          })()}
        </div>
      </div>

      {/* Configuración Global de Correo Certificado (Certmail) */}
      <div className="bg-white rounded-3xl border border-indigo-200/80 p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Correo Certificado (Certmail API)</h3>
              <p className="text-xs text-slate-500">
                Usado para códigos MFA, recuperación de contraseña y envío certificado de contratos + facturas.
              </p>
            </div>
          </div>
          <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full self-start sm:self-center ${
            certmailConfigured
              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
              : 'bg-amber-50 text-amber-700 border border-amber-200'
          }`}>
            {certmailConfigured
              ? `Activa (${certmailMaskedKey}) · ${certmailSource === 'd1' ? 'D1' : 'Secret Env'}`
              : 'No configurada'}
          </span>
        </div>

        <form onSubmit={handleSaveCertmailConfig} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-5">
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">URL del Worker Certmail</label>
            <input
              type="url"
              value={certmailUrlInput}
              onChange={(e) => setCertmailUrlInput(e.target.value)}
              placeholder="https://certmail-api.luchonintendo64.workers.dev"
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 font-mono"
            />
          </div>
          <div className="sm:col-span-5">
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Nueva API Key (cm_live_...)</label>
            <input
              type="password"
              value={certmailKeyInput}
              onChange={(e) => setCertmailKeyInput(e.target.value)}
              placeholder="Pegar nueva clave para actualizar..."
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 font-mono"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={isSavingCertmail}
              className="w-full py-2 px-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-bold rounded-xl transition-colors"
            >
              {isSavingCertmail ? 'Guardando...' : 'Guardar Key'}
            </button>
          </div>
        </form>
      </div>

      {/* Tabla Principal de Gestión de Todos los Usuarios */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
        {/* Barra de Filtros y Búsqueda */}
        <div className="p-6 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">Directorio Global de Usuarios</h2>
            <p className="text-xs text-slate-500">
              Visualice, modifique contraseñas, active/desactive MFA y gestione permisos de todas las cuentas.
            </p>
          </div>

          <div className="flex items-center gap-3">
            {/* Buscador */}
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Buscar por nombre o correo..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-500 w-64"
              />
            </div>

            {/* Filtro de Rol */}
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-500 font-medium text-slate-700"
            >
              <option value="all">Todos los Roles</option>
              <option value="SuperAdmin">SuperAdmin</option>
              <option value="Owner">Owner</option>
              <option value="Admin">Admin</option>
              <option value="Contador">Contador</option>
              <option value="Solo lectura">Solo lectura</option>
            </select>
          </div>
        </div>

        {/* Tabla */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 text-[11px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-100">
                <th className="py-3.5 px-6">Usuario</th>
                <th className="py-3.5 px-6">Empresa / Tenant</th>
                <th className="py-3.5 px-6">Rol del Sistema</th>
                <th className="py-3.5 px-6">Estado 2FA (MFA)</th>
                <th className="py-3.5 px-6 text-right">Acciones de SuperAdmin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400 font-medium">
                    No se encontraron usuarios coincidentes con la búsqueda.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((user) => {
                  const tenant = allTenants.find(t => t.id === user.tenantId);
                  const isCurrent = user.id === currentUser.id;

                  return (
                    <tr key={user.id} className="hover:bg-slate-50/80 transition-colors">
                      {/* Usuario */}
                      <td className="py-4 px-6">
                        <div className="flex items-center gap-3">
                          <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-white text-xs ${
                            user.role === 'SuperAdmin'
                              ? 'bg-linear-to-tr from-purple-600 to-indigo-600'
                              : user.role === 'Owner'
                              ? 'bg-blue-600'
                              : 'bg-slate-600'
                          }`}>
                            {user.name.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-slate-900">{user.name}</span>
                              {isCurrent && (
                                <span className="text-[10px] bg-amber-50 text-amber-700 font-bold px-1.5 py-0.2 rounded border border-amber-200">
                                  Tú
                                </span>
                              )}
                            </div>
                            <span className="text-slate-500 text-[11px] font-mono">{user.email}</span>
                          </div>
                        </div>
                      </td>

                      {/* Empresa */}
                      <td className="py-4 px-6">
                        <div>
                          <p className="font-semibold text-slate-800">{tenant ? tenant.name : 'Empresa General'}</p>
                          <span className="text-[10px] text-slate-400 font-mono">ID: {user.tenantId}</span>
                        </div>
                      </td>

                      {/* Rol con Selector */}
                      <td className="py-4 px-6">
                        <select
                          value={user.role}
                          onChange={(e) => handleChangeRole(user.id, e.target.value as UserRole)}
                          className={`text-xs font-bold rounded-lg px-2.5 py-1 border transition-colors cursor-pointer ${
                            user.role === 'SuperAdmin'
                              ? 'bg-purple-50 text-purple-700 border-purple-200'
                              : user.role === 'Owner'
                              ? 'bg-blue-50 text-blue-700 border-blue-200'
                              : 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          <option value="SuperAdmin">SuperAdmin</option>
                          <option value="Owner">Owner</option>
                          <option value="Admin">Admin</option>
                          <option value="Contador">Contador</option>
                          <option value="Solo lectura">Solo lectura</option>
                        </select>
                      </td>

                      {/* Estado MFA con Switch de 1 clic */}
                      <td className="py-4 px-6">
                        <button
                          onClick={() => handleToggleMfa(user)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold transition-all border ${
                            user.mfaEnabled
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                              : 'bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200'
                          }`}
                          title="Haga clic para alternar MFA"
                        >
                          {user.mfaEnabled ? (
                            <>
                              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                              Activo
                            </>
                          ) : (
                            <>
                              <Shield className="w-3.5 h-3.5 text-slate-400" />
                              Desactivado
                            </>
                          )}
                        </button>
                      </td>

                      {/* Acciones */}
                      <td className="py-4 px-6 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {/* Cambiar Contraseña */}
                          <button
                            onClick={() => {
                              setPasswordModalUser(user);
                              setNewPasswordInput('');
                            }}
                            className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                            title="Cambiar contraseña de este usuario"
                          >
                            <KeyRound className="w-4 h-4" />
                          </button>

                          {/* Iniciar sesión / Impersonar Empresa */}
                          <button
                            onClick={() => onSelectAccount(user.tenantId, user.id)}
                            className="flex items-center gap-1 text-[11px] font-bold text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1 rounded-lg border border-indigo-200 transition-colors"
                            title="Gestionar inmuebles y contratos como este usuario"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            Ingresar
                          </button>

                          {/* Eliminar (si no es el superadmin actual) */}
                          {!isCurrent && (
                            <button
                              onClick={() => handleDeleteUser(user)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                              title="Eliminar usuario"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL: Cambiar Contraseña Directa */}
      {passwordModalUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-50 text-blue-600">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Cambiar Contraseña</h3>
                  <p className="text-xs text-slate-500 font-mono">{passwordModalUser.email}</p>
                </div>
              </div>
              <button
                onClick={() => setPasswordModalUser(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePassword} className="space-y-4 pt-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nueva Contraseña Directa
                </label>
                <div className="relative">
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    placeholder="Ingrese al menos 6 caracteres"
                    value={newPasswordInput}
                    onChange={(e) => setNewPasswordInput(e.target.value)}
                    className="w-full px-4 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 pr-10 font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-[10px] text-slate-500 mt-1">
                  Esta acción sobrescribe la contraseña en la base de datos de inmediato.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setPasswordModalUser(null)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSavingPassword || !newPasswordInput.trim()}
                  className="px-5 py-2 text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white rounded-xl shadow-md transition-all"
                >
                  {isSavingPassword ? 'Guardando...' : 'Asignar Contraseña'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Código QR de Luis Hernández */}
      {showQrModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 text-center animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <div className="flex items-center gap-2 text-left">
                <div className="p-2 rounded-xl bg-purple-50 text-purple-600">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Clave MFA SuperAdmin</h3>
                  <p className="text-xs text-slate-500 font-mono">{currentUser.email}</p>
                </div>
              </div>
              <button onClick={() => setShowQrModal(false)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600 mb-4">
              Escanea este código con <strong>Google Authenticator</strong> o <strong>Microsoft Authenticator</strong> en tu celular:
            </p>

            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 inline-block mb-4 shadow-xs">
              {qrCodeUrl ? (
                <img src={qrCodeUrl} alt="QR Code" className="w-48 h-48 mx-auto" />
              ) : (
                <div className="w-48 h-48 flex items-center justify-center text-slate-400 text-xs">Cargando...</div>
              )}
            </div>

            <div className="bg-slate-100 rounded-xl p-3 flex items-center justify-between font-mono text-xs text-slate-800 mb-4">
              <span className="font-bold">{currentUser.mfaSecret || '(Secreto no configurado)'}</span>
              <button
                onClick={() => copySecretToClipboard(currentUser.mfaSecret || '')}
                className="text-indigo-600 hover:text-indigo-800 flex items-center gap-1 font-sans text-xs font-bold"
              >
                <Copy className="w-3.5 h-3.5" />
                {copiedSecret ? 'Copiado' : 'Copiar'}
              </button>
            </div>

            <p className="text-[11px] text-slate-500 mb-4">
              Nota: En el login puedes ingresar el código de 6 dígitos de tu aplicación autenticadora o presionar "Enviar código a mi correo".
            </p>

            <button
              onClick={() => setShowQrModal(false)}
              className="w-full py-2.5 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-xl"
            >
              Cerrar
            </button>
          </div>
        </div>
      )}

      {/* MODAL: Crear Nuevo Tenant y Usuario */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Registrar Empresa y Usuario</h3>
                  <p className="text-xs text-slate-500">Alta directa administrada por SuperAdmin</p>
                </div>
              </div>
              <button onClick={() => setIsCreateModalOpen(false)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateTenantAndUser} className="space-y-4 pt-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Nombre de la Empresa</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Inmobiliaria Andes SAS"
                    value={createTenantName}
                    onChange={(e) => setCreateTenantName(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">NIT o Cédula</label>
                  <input
                    type="text"
                    placeholder="901.234.567-8"
                    value={createNit}
                    onChange={(e) => setCreateNit(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Nombre del Administrador</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Andrés Gómez"
                    value={createUserName}
                    onChange={(e) => setCreateUserName(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Correo Electrónico</label>
                  <input
                    type="email"
                    required
                    placeholder="andres@ejemplo.com"
                    value={createUserEmail}
                    onChange={(e) => setCreateUserEmail(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Contraseña Inicial</label>
                  <input
                    type="text"
                    required
                    minLength={6}
                    placeholder="Clave inicial"
                    value={createUserPassword}
                    onChange={(e) => setCreateUserPassword(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Rol</label>
                  <select
                    value={createUserRole}
                    onChange={(e) => setCreateUserRole(e.target.value as UserRole)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
                  >
                    <option value="Owner">Owner (Dueño)</option>
                    <option value="Admin">Admin (Administrador)</option>
                    <option value="Contador">Contador</option>
                    <option value="Solo lectura">Solo lectura</option>
                    <option value="SuperAdmin">SuperAdmin</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="createMfa"
                  checked={createUserMfa}
                  onChange={(e) => setCreateUserMfa(e.target.checked)}
                  className="w-4 h-4 text-blue-600 rounded"
                />
                <label htmlFor="createMfa" className="font-medium text-slate-700 cursor-pointer">
                  Activar Segundo Factor (MFA) para esta cuenta
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-4 py-2 text-slate-600 font-bold hover:bg-slate-100 rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl shadow-md"
                >
                  Crear Cuenta
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
