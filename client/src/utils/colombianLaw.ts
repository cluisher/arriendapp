/**
 * Utilidades y reglas basadas en la legislación colombiana aplicables a Arriendapp
 */

export interface LegalContactCheck {
  isAllowedNow: boolean;
  reason: string;
  allowedHours: string;
}

/**
 * Lista de festivos de Colombia comunes (Ley Emiliani) para validación de Ley 2300
 */
export const COLOMBIAN_HOLIDAYS_2026 = [
  '2026-01-01', '2026-01-12', '2026-03-23', '2026-04-02', '2026-04-03',
  '2026-05-01', '2026-05-18', '2026-06-08', '2026-06-15', '2026-06-29',
  '2026-07-20', '2026-08-07', '2026-08-17', '2026-10-12', '2026-11-02',
  '2026-11-16', '2026-12-08', '2026-12-25'
];

/**
 * Valida si una fecha específica corresponde a un día festivo en Colombia
 */
export function isColombianHoliday(date: Date = new Date()): boolean {
  const utc = date.getTime() + (date.getTimezoneOffset() * 60000);
  const colombiaDate = new Date(utc - (3600000 * 5));
  const isoDate = colombiaDate.toISOString().split('T')[0];
  return COLOMBIAN_HOLIDAYS_2026.includes(isoDate);
}

/**
 * Valida si la hora actual en Colombia (UTC-5) es legal para gestiones de cobro
 * según la Ley 2300 de 2023 ("Dejen de Fregar").
 */
export function validateColombianCollectionHours(date: Date = new Date()): LegalContactCheck {
  const utc = date.getTime() + (date.getTimezoneOffset() * 60000);
  const colombiaDate = new Date(utc - (3600000 * 5));

  const dayOfWeek = colombiaDate.getDay();
  const hours = colombiaDate.getHours();
  const minutes = colombiaDate.getMinutes();
  const timeInMinutes = hours * 60 + minutes;

  // 1. Domingos o Festivos
  if (dayOfWeek === 0 || isColombianHoliday(date)) {
    return {
      isAllowedNow: false,
      reason: dayOfWeek === 0
        ? 'Ley 2300 de 2023 prohíbe gestiones de cobro los domingos.'
        : 'Ley 2300 de 2023 prohíbe gestiones de cobro en días festivos oficiales en Colombia.',
      allowedHours: 'Lunes a Viernes de 7:00 a.m. a 7:00 p.m. | Sábados de 8:00 a.m. a 3:00 p.m.'
    };
  }

  // 2. Sábados: 8:00 a.m. a 3:00 p.m. (480 a 900 minutos)
  if (dayOfWeek === 6) {
    if (timeInMinutes >= 480 && timeInMinutes <= 900) {
      return {
        isAllowedNow: true,
        reason: 'Dentro del horario hábil legal para sábados (8:00 a.m. a 3:00 p.m.).',
        allowedHours: 'Sábados de 8:00 a.m. a 3:00 p.m.'
      };
    }
    return {
      isAllowedNow: false,
      reason: 'Fuera del horario permitido para sábados (Solo permitido de 8:00 a.m. a 3:00 p.m.).',
      allowedHours: 'Sábados de 8:00 a.m. a 3:00 p.m.'
    };
  }

  // 3. Lunes a Viernes: 7:00 a.m. a 7:00 p.m. (420 a 1140 minutos)
  if (timeInMinutes >= 420 && timeInMinutes <= 1140) {
    return {
      isAllowedNow: true,
      reason: 'Dentro del horario hábil legal de lunes a viernes (7:00 a.m. a 7:00 p.m.).',
      allowedHours: 'Lunes a Viernes de 7:00 a.m. a 7:00 p.m.'
    };
  }

  return {
    isAllowedNow: false,
    reason: 'Fuera de la jornada legal de cobranza (Solo permitido de 7:00 a.m. a 7:00 p.m.).',
    allowedHours: 'Lunes a Viernes de 7:00 a.m. a 7:00 p.m.'
  };
}

/**
 * Valida el límite de contactos semanales para gestiones de cobranza (Ley 2300 de 2023)
 */
export function validateWeeklyContactLimit(currentWeeklyContacts: number, maxAllowed = 2) {
  const remaining = Math.max(0, maxAllowed - currentWeeklyContacts);
  if (currentWeeklyContacts >= maxAllowed) {
    return {
      canSend: false,
      warning: `Límite legal alcanzado: La Ley 2300 de 2023 prohíbe realizar más de ${maxAllowed} contactos a la semana para gestiones de cobranza.`,
      remaining: 0
    };
  }
  return {
    canSend: true,
    warning: remaining === 1 ? 'Atención: Le queda 1 solo contacto permitido esta semana para este arrendatario.' : undefined,
    remaining
  };
}

/**
 * Formatea un valor numérico a moneda colombiana (COP)
 */
export function formatCOP(amount: number): string {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0
  }).format(amount);
}

/**
 * Convierte un número en pesos a su representación escrita en letras (para contratos oficiales)
 */
export function numeroALetras(amount: number): string {
  const unidades = ['', 'UN', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO', 'NUEVE'];
  const decenas = ['', 'DIEZ', 'VEINTE', 'TREINTA', 'CUARENTA', 'CINCUENTA', 'SESENTA', 'SETENTA', 'OCHENTA', 'NOVENTA'];
  const especiales: Record<number, string> = {
    11: 'ONCE', 12: 'DOCE', 13: 'TRECE', 14: 'CATORCE', 15: 'QUINCE',
    16: 'DIECISÉIS', 17: 'DIECISIETE', 18: 'DIECIOCHO', 19: 'DIECINUEVE',
    21: 'VEINTIÚN', 22: 'VEINTIDÓS', 23: 'VEINTITRÉS', 24: 'VEINTICUATRO',
    25: 'VEINTICINCO', 26: 'VEINTISÉIS', 27: 'VEINTISIETE', 28: 'VEINTIOCHO', 29: 'VEINTINUEVE'
  };
  const centenas = ['', 'CIENTO', 'DOSCIENTOS', 'TRESCIENTOS', 'CUATROCIENTOS', 'QUINIENTOS', 'SEISCIENTOS', 'SETECIENTOS', 'OCHOCIENTOS', 'NOVECIENTOS'];

  function convertirCentenas(n: number): string {
    if (n === 0) return '';
    if (n === 100) return 'CIEN';
    const c = Math.floor(n / 100);
    const resto = n % 100;
    let str = centenas[c] ? centenas[c] + ' ' : '';
    if (resto > 0) {
      if (especiales[resto]) {
        str += especiales[resto];
      } else {
        const d = Math.floor(resto / 10);
        const u = resto % 10;
        if (d > 0) {
          str += decenas[d];
          if (u > 0) str += ' Y ' + unidades[u];
        } else if (u > 0) {
          str += unidades[u];
        }
      }
    }
    return str.trim();
  }

  const num = Math.floor(Math.abs(amount));
  if (num === 0) return 'CERO PESOS M/CTE';

  const millones = Math.floor(num / 1000000);
  const miles = Math.floor((num % 1000000) / 1000);
  const cientos = num % 1000;

  let resultado = '';
  if (millones === 1) {
    resultado += 'UN MILLÓN ';
  } else if (millones > 1) {
    resultado += convertirCentenas(millones) + ' MILLONES ';
  }

  if (miles === 1) {
    resultado += 'MIL ';
  } else if (miles > 1) {
    resultado += convertirCentenas(miles) + ' MIL ';
  }

  if (cientos > 0) {
    resultado += convertirCentenas(cientos) + ' ';
  }

  return resultado.trim() + ' PESOS M/CTE.';
}

/**
 * Calcula el hash SHA-256 criptográfico para integridad de contratos (Ley 527 de 1999)
 */
export async function calculateSha256(data: string): Promise<string> {
  const encoder = new TextEncoder();
  const dataBuffer = encoder.encode(data);
  const hashBuffer = await crypto.subtle.digest('SHA-256', dataBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Determina si un inmueble o contrato corresponde a destinación comercial (Local, Oficina, Bodega, etc.)
 * o a vivienda urbana familiar (Ley 820 de 2003 vs Código de Comercio).
 */
export function isCommercialProperty(
  property?: { name?: string; unitNumber?: string; address?: string; destination?: string } | null,
  contract?: { destination?: string } | null
): boolean {
  // 1. Si el contrato o inmueble explícitamente se configuró como Comercial
  if (contract?.destination === 'Comercial') return true;
  if (property?.destination === 'Comercial') return true;

  // 2. Si el número de unidad / interior es o contiene "Local", "Oficina", "Bodega", etc.
  if (property?.unitNumber && /local|comercio|comercial|oficina|bodega|consultorio|stand|isla/i.test(property.unitNumber)) {
    return true;
  }

  // 3. Si el nombre del bien contiene "Local", "Comercial", etc.
  if (property?.name && /local|comercio|comercial|oficina|bodega|consultorio|parqueadero|almacen|stand|isla/i.test(property.name)) {
    return true;
  }

  // 4. Si la dirección contiene la palabra local u oficina
  if (property?.address && /\blocal\b|\boficina\b|\bbodega\b|\bconsultorio\b/i.test(property.address)) {
    return true;
  }

  // 5. Exclusión explícita a Vivienda si no tiene ningún indicador comercial
  if (contract?.destination === 'Vivienda') return false;
  if (property?.destination === 'Vivienda') return false;

  return false;
}
