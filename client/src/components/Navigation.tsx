import React from 'react';
import {
  LayoutDashboard,
  Building2,
  Users,
  FileSignature,
  DollarSign,
  Droplets,
  Calculator,
  BellRing,
  FileText,
  ShieldCheck,
  ShieldAlert,
  Wifi,
  WifiOff,
  RefreshCw,
  UserPlus,
  LogOut,
  Sparkles
} from 'lucide-react';
import type { SyncState } from '../utils/syncService';
import type { UserRole } from '../db/index';

export type NavTab =
  | 'dashboard'
  | 'properties'
  | 'tenants'
  | 'contracts'
  | 'payments'
  | 'shared_services'
  | 'accounting'
  | 'notifications'
  | 'reports'
  | 'security'
  | 'superadmin';

interface NavigationProps {
  currentTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  syncState: SyncState;
  pendingSyncCount: number;
  onForceSync: () => void;
  tenantName: string;
  userRole: UserRole;
  userName: string;
  onOpenAuth: () => void;
  onLogout: () => void;
  onOpenQuickStart?: () => void;
}

export const Navigation: React.FC<NavigationProps> = ({
  currentTab,
  onSelectTab,
  syncState,
  pendingSyncCount,
  onForceSync,
  tenantName,
  userRole,
  userName,
  onOpenAuth,
  onLogout,
  onOpenQuickStart
}) => {
  const navItems = [
    ...(userRole === 'SuperAdmin' ? [{ id: 'superadmin' as NavTab, label: 'Super Admin', icon: ShieldAlert }] : []),
    { id: 'dashboard' as NavTab, label: 'Tablero', icon: LayoutDashboard },
    { id: 'properties' as NavTab, label: 'Inmuebles', icon: Building2 },
    { id: 'tenants' as NavTab, label: 'Arrendatarios', icon: Users },
    { id: 'contracts' as NavTab, label: 'Contratos', icon: FileSignature },
    { id: 'payments' as NavTab, label: 'Pagos y Cartera', icon: DollarSign },
    { id: 'shared_services' as NavTab, label: 'Servicios Compartidos', icon: Droplets },
    { id: 'accounting' as NavTab, label: 'Contabilidad', icon: Calculator },
    { id: 'notifications' as NavTab, label: 'Notificaciones', icon: BellRing },
    { id: 'reports' as NavTab, label: 'Reportes PDF', icon: FileText },
    { id: 'security' as NavTab, label: 'MFA y Seguridad', icon: ShieldCheck }
  ];

  return (
    <>
      {/* Header Superior */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 lg:px-8 py-3 flex items-center justify-between shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white font-black text-xl shadow-sm">
            A
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-900 tracking-tight text-base">Arriendapp</span>
              <span className="text-[10px] bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full font-semibold border border-blue-200 uppercase tracking-wide">
                Colombia
              </span>
            </div>
            <p className="text-xs text-slate-500 font-medium truncate max-w-[200px] sm:max-w-xs">
              {tenantName}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Indicador de Sincronización y Modo Offline */}
          <button
            onClick={onForceSync}
            title={syncState === 'offline' ? 'Modo Offline: datos seguros en el dispositivo' : 'Hacer clic para sincronizar'}
            className={`flex items-center gap-2 text-xs font-medium px-3 py-1.5 rounded-full border transition-all ${
              syncState === 'offline'
                ? 'bg-amber-50 text-amber-800 border-amber-300'
                : syncState === 'syncing'
                ? 'bg-blue-50 text-blue-700 border-blue-300'
                : 'bg-emerald-50 text-emerald-700 border-emerald-300'
            }`}
          >
            {syncState === 'offline' ? (
              <>
                <WifiOff className="w-3.5 h-3.5 text-amber-600" />
                <span className="hidden sm:inline">Offline</span>
                {pendingSyncCount > 0 && <span className="bg-amber-200 px-1.5 py-0.2 rounded-full text-[10px]">{pendingSyncCount}</span>}
              </>
            ) : syncState === 'syncing' ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-blue-600" />
                <span className="hidden sm:inline">Sincronizando...</span>
              </>
            ) : (
              <>
                <Wifi className="w-3.5 h-3.5 text-emerald-600" />
                <span className="hidden sm:inline">En línea</span>
              </>
            )}
          </button>

          {/* Botón Asistente Express / Puesta en Marcha */}
          {onOpenQuickStart && (
            <button
              onClick={onOpenQuickStart}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-xl text-xs font-black transition-all shadow-xs hover:shadow-sm"
              title="Registrar Inmueble, Inquilino y Contrato en 3 pasos rápidos"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>Alta Rápida</span>
            </button>
          )}

          {/* Botón Registrar Usuario / Cambiar Cuenta */}
          <button
            onClick={onOpenAuth}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-xl text-xs font-bold border border-blue-200 transition-colors shadow-xs"
            title="Registrar un nuevo arrendador o cambiar de usuario"
          >
            <UserPlus className="w-3.5 h-3.5 text-blue-600" />
            <span className="hidden sm:inline">Nuevo Usuario / Cambiar</span>
          </button>

          {/* Perfil y Rol (Clickeable para ver cuenta) */}
          <button
            onClick={onOpenAuth}
            className="flex items-center gap-2 pl-2 border-l border-slate-200 text-left hover:opacity-80 transition-opacity"
            title="Haga clic para ver o cambiar de cuenta"
          >
            <div className="w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center font-bold text-xs shadow-xs">
              {userName.slice(0, 2).toUpperCase()}
            </div>
            <div className="hidden md:block text-left text-xs">
              <p className="font-semibold text-slate-800 leading-tight">{userName}</p>
              <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                userRole === 'SuperAdmin'
                  ? 'bg-purple-100 text-purple-700 border border-purple-200'
                  : 'bg-slate-100 text-slate-500'
              }`}>
                {userRole}
              </span>
            </div>
          </button>

          {/* Botón Salir / Cerrar Sesión */}
          <button
            onClick={onLogout}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-xl text-xs font-semibold transition-colors border border-transparent hover:border-red-200"
            title="Cerrar sesión y volver a la pantalla de registro"
          >
            <LogOut className="w-3.5 h-3.5 text-slate-400 group-hover:text-red-600" />
            <span className="hidden sm:inline">Salir</span>
          </button>
        </div>
      </header>

      {/* Barra de Navegación Lateral para Escritorio */}
      <aside className="hidden lg:flex flex-col w-64 fixed left-0 top-[61px] bottom-0 bg-white border-r border-slate-200 p-4 overflow-y-auto">
        <div className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-slate-500'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tarjeta de Multi-tenant y Registro */}
        <div className="mt-auto pt-4">
          <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-2xl mb-3">
            <div className="flex items-center gap-2 text-xs font-bold text-blue-950 mb-1">
              <UserPlus className="w-4 h-4 text-blue-600" />
              <span>Multi-tenant & MFA</span>
            </div>
            <p className="text-[11px] text-blue-800 leading-tight mb-2.5">
              Registra otro arrendador o vincula con Google Authenticator.
            </p>
            <button
              onClick={onOpenAuth}
              className="w-full py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-xs transition-colors"
            >
              + Registrar Usuario
            </button>
          </div>

          <div className="border-t border-slate-100 pt-3 text-xs text-slate-400 space-y-0.5">
            <p className="font-medium text-slate-600">Arriendapp v1.0</p>
            <p className="text-[11px]">Conforme a Ley 820 / 2003</p>
          </div>
        </div>
      </aside>

      {/* Barra de Navegación Inferior para Móvil / Tablet */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 px-2 py-1.5 flex items-center justify-around shadow-lg overflow-x-auto">
        {navItems.slice(0, 5).map((item) => {
          const Icon = item.icon;
          const isActive = currentTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              className={`flex flex-col items-center justify-center min-w-[58px] py-1 px-1 rounded-lg text-[11px] font-medium transition-colors ${
                isActive ? 'text-blue-600 font-bold' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <Icon className={`w-5 h-5 mb-0.5 ${isActive ? 'text-blue-600' : 'text-slate-400'}`} />
              <span className="truncate max-w-[62px]">{item.label}</span>
            </button>
          );
        })}
        {/* Botón más para los demás módulos en móvil */}
        <button
          onClick={() => onSelectTab(currentTab === 'accounting' ? 'reports' : 'accounting')}
          className={`flex flex-col items-center justify-center min-w-[58px] py-1 px-1 rounded-lg text-[11px] font-medium ${
            ['accounting', 'shared_services', 'notifications', 'reports', 'security'].includes(currentTab)
              ? 'text-blue-600 font-bold'
              : 'text-slate-500'
          }`}
        >
          <Calculator className="w-5 h-5 mb-0.5" />
          <span>Más...</span>
        </button>
      </nav>
    </>
  );
};
