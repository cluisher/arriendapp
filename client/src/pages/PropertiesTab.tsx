import React, { useState } from 'react';
import {
  Building2,
  Pencil,
  Plus,
  Car,
  Box,
  MapPin,
  Users,
  CheckCircle2,
  Droplets,
  DollarSign
} from 'lucide-react';
import { formatCOP, isCommercialProperty } from '../utils/colombianLaw';
import type { LocalProperty, PropertyType, LocalTenant } from '../db/index';

interface PropertiesTabProps {
  properties: LocalProperty[];
  currentTenant: LocalTenant;
  onAddProperty: (property: Omit<LocalProperty, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdateProperty?: (id: string, property: Partial<LocalProperty>) => Promise<void>;
  onUpdateStatus: (id: string, status: LocalProperty['status']) => Promise<void>;
}

export const PropertiesTab: React.FC<PropertiesTabProps> = ({
  properties,
  currentTenant,
  onAddProperty,
  onUpdateProperty,
  onUpdateStatus
}) => {
  const [showModal, setShowModal] = useState(false);
  const [editingProperty, setEditingProperty] = useState<LocalProperty | null>(null);
  const [filterType, setFilterType] = useState<string>('todos');

  // Estado del formulario
  const [name, setName] = useState('');
  const [type, setType] = useState<PropertyType>('Inmueble');
  const [address, setAddress] = useState('');
  const [unitNumber, setUnitNumber] = useState('');
  const [occupantsCount, setOccupantsCount] = useState<number | ''>(1);
  const [hasSharedServices, setHasSharedServices] = useState(false);
  const [adminFeeEnabled, setAdminFeeEnabled] = useState(false);
  const [adminFeeAmount, setAdminFeeAmount] = useState<number | ''>('');
  const [destination, setDestination] = useState<'Vivienda' | 'Comercial'>('Vivienda');

  const handleOpenEdit = (prop: LocalProperty) => {
    setEditingProperty(prop);
    setName(prop.name);
    setType(prop.type);
    setAddress(prop.address || '');
    setUnitNumber(prop.unitNumber || '');
    setOccupantsCount(prop.occupantsCount || 1);
    setHasSharedServices(prop.hasSharedServices || false);
    setAdminFeeEnabled(prop.adminFeeEnabled || false);
    setAdminFeeAmount(prop.adminFeeAmount || '');
    setDestination(prop.destination || (isCommercialProperty(prop) ? 'Comercial' : 'Vivienda'));
    setShowModal(true);
  };

  const handleOpenNew = () => {
    setEditingProperty(null);
    setName('');
    setType('Inmueble');
    setAddress('');
    setUnitNumber('');
    setOccupantsCount(1);
    setHasSharedServices(false);
    setAdminFeeEnabled(false);
    setAdminFeeAmount('');
    setDestination('Vivienda');
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    if (editingProperty) {
      if (onUpdateProperty) {
        await onUpdateProperty(editingProperty.id, {
          name: name.trim(),
          type,
          destination,
          address: address.trim() || undefined,
          unitNumber: unitNumber.trim() || undefined,
          occupantsCount: occupantsCount ? Number(occupantsCount) : 1,
          hasSharedServices,
          adminFeeEnabled,
          adminFeeAmount: adminFeeEnabled && adminFeeAmount ? Number(adminFeeAmount) : undefined
        });
      }
    } else {
      await onAddProperty({
        tenantId: currentTenant.id,
        name: name.trim(),
        type,
        destination,
        address: address.trim() || undefined,
        unitNumber: unitNumber.trim() || undefined,
        occupantsCount: occupantsCount ? Number(occupantsCount) : 1,
        hasSharedServices,
        adminFeeEnabled,
        adminFeeAmount: adminFeeEnabled && adminFeeAmount ? Number(adminFeeAmount) : undefined,
        status: 'Disponible'
      });
    }

    setEditingProperty(null);
    setName('');
    setAddress('');
    setUnitNumber('');
    setShowModal(false);
  };

  const filteredProperties = properties.filter((p) => {
    if (filterType === 'todos') return true;
    return p.type === filterType;
  });

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Cabecera */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">Inmuebles y Bienes</h1>
          <p className="text-sm text-slate-500">Gestión de apartamentos, casas, vehículos y locales</p>
        </div>
        <button
          onClick={handleOpenNew}
          className="flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-xs transition-colors"
        >
          <Plus className="w-4 h-4" />
          Registrar Inmueble / Bien
        </button>
      </div>

      {/* Filtros rápidos */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
        {['todos', 'Inmueble', 'Vehículo', 'Otro'].map((tab) => (
          <button
            key={tab}
            onClick={() => setFilterType(tab)}
            className={`px-3.5 py-1.5 rounded-lg font-medium transition-colors whitespace-nowrap ${
              filterType === tab
                ? 'bg-slate-900 text-white'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {tab === 'todos' ? 'Todos los bienes' : tab + 's'}
          </button>
        ))}
      </div>

      {/* Lista / Grid de Inmuebles */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredProperties.map((p) => {
          const Icon = p.type === 'Vehículo' ? Car : p.type === 'Otro' ? Box : Building2;
          const isAvailable = p.status === 'Disponible';
          const isLeased = p.status === 'Arrendado';

          return (
            <div key={p.id} className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-blue-700 bg-blue-50 px-2 py-0.5 rounded">
                        {p.type}
                      </span>
                      {p.type === 'Inmueble' && (
                        isCommercialProperty(p) ? (
                          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded ml-1">
                            🏪 Local Comercial
                          </span>
                        ) : (
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-600 bg-slate-100 px-2 py-0.5 rounded ml-1">
                            🏠 Vivienda
                          </span>
                        )
                      )}
                      <h3 className="text-base font-bold text-slate-900 leading-tight mt-0.5">{p.name}</h3>
                    </div>
                  </div>
                  <span
                    className={`text-[11px] font-semibold px-2.5 py-1 rounded-full ${
                      isAvailable
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : isLeased
                        ? 'bg-blue-50 text-blue-700 border border-blue-200'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {p.status}
                  </span>
                </div>

                {p.address && (
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-2">
                    <MapPin className="w-3.5 h-3.5 flex-shrink-0 text-slate-400" />
                    <span className="truncate">{p.address}</span>
                  </div>
                )}

                <div className="space-y-1.5 text-xs text-slate-600 bg-slate-50 p-3 rounded-xl mb-4">
                  {p.unitNumber && (
                    <div className="flex justify-between">
                      <span className="text-slate-400">Unidad / Interior:</span>
                      <span className="font-semibold text-slate-700">{p.unitNumber}</span>
                    </div>
                  )}
                  {p.occupantsCount && (
                    <div className="flex justify-between">
                      <span className="text-slate-400">Personas que habitan:</span>
                      <span className="font-semibold text-slate-700 flex items-center gap-1">
                        <Users className="w-3 h-3 text-slate-400" /> {p.occupantsCount}
                      </span>
                    </div>
                  )}
                  {p.hasSharedServices && (
                    <div className="flex justify-between text-blue-700 font-medium">
                      <span>Servicios compartidos:</span>
                      <span className="flex items-center gap-1"><Droplets className="w-3 h-3" /> Activado</span>
                    </div>
                  )}
                  {p.adminFeeEnabled && p.adminFeeAmount && (
                    <div className="flex justify-between">
                      <span className="text-slate-400">Cuota Administración:</span>
                      <span className="font-semibold text-slate-700">{formatCOP(p.adminFeeAmount)}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Acciones de estado */}
              <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                                {/* Botón de editar */}
                <button
                  type="button"
                  onClick={() => handleOpenEdit(p)}
                  className="p-1.5 rounded-lg border border-slate-200 hover:bg-blue-50 text-slate-500 hover:text-blue-600 transition-colors flex items-center justify-center"
                  title="Editar datos del inmueble si te equivocaste"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => onUpdateStatus(p.id, isAvailable ? 'Arrendado' : 'Disponible')}
                  className="flex-1 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 transition-colors"
                >
                  Marcar como {isAvailable ? 'Arrendado' : 'Disponible'}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal Nuevo Inmueble */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200">
            <h2 className="text-lg font-bold text-slate-900 mb-1">Registrar Inmueble o Bien</h2>
            <p className="text-xs text-slate-500 mb-4">Complete los datos requeridos por la especificación</p>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nombre / Identificador *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Apto 401 - Edificio Cedritos"
                  value={name}
                  onChange={(e) => {
                    const val = e.target.value;
                    setName(val);
                    if (/local|comercio|comercial|oficina|bodega|consultorio|stand|isla/i.test(val)) {
                      setDestination('Comercial');
                    }
                  }}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tipo de Bien *</label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as PropertyType)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-600 bg-white"
                >
                  <option value="Inmueble">Inmueble Raíz</option>
                  <option value="Vehículo">Vehículo</option>
                  <option value="Servicio Software">Servicio de Software (SaaS / Licencia)</option>
                  <option value="Otro">Otro bien mueble</option>
                </select>
              </div>

              {type === 'Inmueble' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Destinación Legal del Inmueble *</label>
                  <select
                    value={destination}
                    onChange={(e) => setDestination(e.target.value as 'Vivienda' | 'Comercial')}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-600 bg-white font-medium"
                  >
                    <option value="Vivienda">🏠 Vivienda Urbana Familiar (Ley 820 de 2003 - Apto, Casa, Habitación)</option>
                    <option value="Comercial">🏪 Local Comercial / Establecimiento de Comercio (Código de Comercio)</option>
                  </select>
                  <span className="text-[11px] text-slate-400 mt-1 block">
                    {destination === 'Comercial'
                      ? 'Régimen mercantil (Arts. 518-524 C.Co.): El contrato se genera como Local Comercial, prohíbe vivienda y aplica depósito comercial.'
                      : 'Régimen de vivienda urbana (Ley 820 de 2003): El contrato se genera como Vivienda Familiar sin depósitos en efectivo.'}
                  </span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ubicación / Dirección {type !== 'Inmueble' ? '(Opcional)' : '*'}
                </label>
                <input
                  type="text"
                  placeholder="Ej: Carrera 15 # 140-20, Bogotá"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-600"
                />
              </div>

              {type === 'Inmueble' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Apto / Interior</label>
                    <input
                      type="text"
                      placeholder="Ej: 401"
                      value={unitNumber}
                      onChange={(e) => {
                        const val = e.target.value;
                        setUnitNumber(val);
                        if (/local|comercio|comercial|oficina|bodega|consultorio|stand/i.test(val)) {
                          setDestination('Comercial');
                        }
                      }}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Habitantes (Cabezas)</label>
                    <input
                      type="number"
                      min={1}
                      placeholder="1"
                      value={occupantsCount}
                      onChange={(e) => {
                        const v = e.target.value;
                        setOccupantsCount(v === '' ? '' : Number(v));
                      }}
                      onFocus={(e) => e.target.select()}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>
              )}

              {type === 'Inmueble' && (
                <div className="flex items-center gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs">
                  <input
                    type="checkbox"
                    id="sharedServices"
                    checked={hasSharedServices}
                    onChange={(e) => setHasSharedServices(e.target.checked)}
                    className="rounded text-blue-600 w-4 h-4"
                  />
                  <label htmlFor="sharedServices" className="text-slate-700 font-medium">
                    ¿Comparte servicios públicos con otras unidades? (Agua, Gas, Energía)
                  </label>
                </div>
              )}

              {/* Cuota de administración */}
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2 text-xs">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="adminFee"
                    checked={adminFeeEnabled}
                    onChange={(e) => setAdminFeeEnabled(e.target.checked)}
                    className="rounded text-blue-600 w-4 h-4"
                  />
                  <label htmlFor="adminFee" className="text-slate-700 font-medium">
                    Cobro de Cuota de Administración
                  </label>
                </div>

                {adminFeeEnabled && (
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Valor mensual administración (COP)</label>
                    <input
                      type="number"
                      placeholder="0"
                      value={adminFeeAmount}
                      onChange={(e) => {
                        const v = e.target.value;
                        setAdminFeeAmount(v === '' ? '' : Number(v));
                      }}
                      onFocus={(e) => e.target.select()}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
                    />
                  </div>
                )}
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
                  Guardar Inmueble
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
