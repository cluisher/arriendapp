import nodemailer from 'nodemailer';

// Configuracion de transporte SMTP con Gmail y Llave de Aplicacion de Arriendapp
const SMTP_USER = process.env.SMTP_USER || 'luchonintendo64@gmail.com';
const SMTP_PASS = (process.env.SMTP_PASS || 'gplgaadjylqolgck').replace(/\s+/g, '');
const FROM_NAME = 'Arriendapp';

export const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: SMTP_USER,
    pass: SMTP_PASS,
  },
});

export async function sendPasswordResetEmail(
  toEmail: string,
  code: string,
  userName?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const greeting = userName ? ('Hola <strong>' + userName + '</strong>, ') : 'Hola, ';
    const html = '<!DOCTYPE html>' +
      '<html lang="es">' +
      '<head><meta charset="utf-8"><title>Recuperacion de Contrasena</title></head>' +
      '<body style="margin:0;padding:0;background-color:#0f172a;font-family:-apple-system,BlinkMacSystemFont,sans-serif;color:#f8fafc;">' +
      '<div style="max-width:540px;margin:30px auto;background-color:#1e293b;border-radius:20px;border:1px solid #334155;overflow:hidden;box-shadow:0 20px 25px -5px rgba(0,0,0,0.5);">' +
      '<div style="padding:32px;text-align:center;border-bottom:1px solid #334155;">' +
      '<div style="display:inline-block;width:48px;height:48px;line-height:48px;background:#2563eb;color:#fff;font-size:24px;font-weight:900;border-radius:14px;margin-bottom:8px;">A</div>' +
      '<h1 style="margin:0;font-size:22px;color:#fff;">Arriendapp</h1>' +
      '<p style="margin:4px 0 0;font-size:12px;color:#94a3b8;">Plataforma Inmobiliaria y Gestion Legal</p>' +
      '</div>' +
      '<div style="padding:32px;">' +
      '<h2 style="margin:0 0 12px;font-size:18px;color:#fff;">Recuperacion de Contrasena</h2>' +
      '<p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#cbd5e1;">' +
      greeting + 'recibimos una solicitud para restablecer la contrasena de tu cuenta en Arriendapp.' +
      '</p>' +
      '<div style="background-color:#0f172a;border:1px solid #3b82f6;border-radius:16px;padding:20px;text-align:center;margin-bottom:20px;">' +
      '<span style="display:block;font-size:11px;font-weight:700;color:#60a5fa;text-transform:uppercase;letter-spacing:1px;margin-bottom:6px;">Tu codigo de seguridad</span>' +
      '<span style="font-family:monospace;font-size:36px;font-weight:900;letter-spacing:8px;color:#38bdf8;">' + code + '</span>' +
      '<p style="margin:8px 0 0;font-size:11px;color:#94a3b8;">⏱️ Este codigo vence en <strong>15 minutos</strong>.</p>' +
      '</div>' +
      '<p style="margin:0 0 12px;font-size:13px;line-height:1.5;color:#94a3b8;">' +
      'Ingresa este codigo en el formulario de Arriendapp para establecer tu nueva contrasena.' +
      '</p>' +
      '<p style="margin:0;font-size:11px;line-height:1.4;color:#64748b;background-color:#0f172a;padding:10px 14px;border-radius:8px;border-left:3px solid #f59e0b;">' +
      '🛡️ <strong>Seguridad:</strong> Si tu no solicitaste este cambio, ignora este correo. Tu contrasena actual permanece segura.' +
      '</p>' +
      '</div>' +
      '<div style="padding:16px;background-color:#0f172a;text-align:center;border-top:1px solid #334155;font-size:10px;color:#64748b;">' +
      'Arriendapp Colombia · Mensaje generado automaticamente' +
      '</div></div></body></html>';

    await transporter.sendMail({
      from: '"' + FROM_NAME + '" <' + SMTP_USER + '>',
      to: toEmail,
      subject: 'Codigo de recuperacion de contrasena: ' + code + ' - Arriendapp',
      text: 'Tu codigo de recuperacion de contrasena en Arriendapp es: ' + code + '. Vence en 15 minutos.',
      html: html,
    });

    return { success: true };
  } catch (error: any) {
    console.error('Error enviando correo de recuperacion:', error);
    return { success: false, error: error?.message || 'Error enviando correo' };
  }
}

export async function sendMfaOtpEmail(
  toEmail: string,
  code: string,
  userName?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const greeting = userName ? ('Hola <strong>' + userName + '</strong>, ') : 'Hola, ';
    const html = '<!DOCTYPE html>' +
      '<html lang="es">' +
      '<head><meta charset="utf-8"><title>Codigo de Verificacion MFA</title></head>' +
      '<body style="margin:0;padding:0;background-color:#0f172a;font-family:-apple-system,BlinkMacSystemFont,sans-serif;color:#f8fafc;">' +
      '<div style="max-width:540px;margin:30px auto;background-color:#1e293b;border-radius:20px;border:1px solid #334155;overflow:hidden;box-shadow:0 20px 25px -5px rgba(0,0,0,0.5);">' +
      '<div style="padding:32px;text-align:center;border-bottom:1px solid #334155;">' +
      '<div style="display:inline-block;width:48px;height:48px;line-height:48px;background:#2563eb;color:#fff;font-size:24px;font-weight:900;border-radius:14px;margin-bottom:8px;">A</div>' +
      '<h1 style="margin:0;font-size:22px;color:#fff;">Arriendapp</h1>' +
      '<p style="margin:4px 0 0;font-size:12px;color:#94a3b8;">Verificacion en Dos Pasos (MFA)</p>' +
      '</div>' +
      '<div style="padding:32px;">' +
      '<h2 style="margin:0 0 12px;font-size:18px;color:#fff;">Codigo de Seguridad</h2>' +
      '<p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#cbd5e1;">' +
      greeting + 'utiliza este codigo de 6 digitos para verificar tu identidad en Arriendapp:' +
      '</p>' +
      '<div style="background-color:#0f172a;border:1px solid #10b981;border-radius:16px;padding:20px;text-align:center;margin-bottom:20px;">' +
      '<span style="display:block;font-size:11px;font-weight:700;color:#34d399;text-transform:uppercase;letter-spacing:1px;margin-bottom:6px;">Codigo de acceso unico</span>' +
      '<span style="font-family:monospace;font-size:36px;font-weight:900;letter-spacing:8px;color:#10b981;">' + code + '</span>' +
      '<p style="margin:8px 0 0;font-size:11px;color:#94a3b8;">⏱️ Vence en <strong>10 minutos</strong>.</p>' +
      '</div>' +
      '<p style="margin:0;font-size:11px;line-height:1.4;color:#64748b;background-color:#0f172a;padding:10px 14px;border-radius:8px;border-left:3px solid #3b82f6;">' +
      '🔒 <strong>Importante:</strong> No compartas este codigo con nadie por ningun motivo.' +
      '</p>' +
      '</div>' +
      '<div style="padding:16px;background-color:#0f172a;text-align:center;border-top:1px solid #334155;font-size:10px;color:#64748b;">' +
      'Arriendapp Colombia · Autenticacion Segura' +
      '</div></div></body></html>';

    await transporter.sendMail({
      from: '"' + FROM_NAME + '" <' + SMTP_USER + '>',
      to: toEmail,
      subject: 'Tu codigo de verificacion Arriendapp: ' + code,
      text: 'Tu codigo de verificacion MFA en Arriendapp es: ' + code + '. Vence en 10 minutos.',
      html: html,
    });

    return { success: true };
  } catch (error: any) {
    console.error('Error enviando correo OTP MFA:', error);
    return { success: false, error: error?.message || 'Error enviando correo' };
  }
}
