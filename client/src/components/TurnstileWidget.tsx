import React, { useEffect, useRef, useState } from 'react';
import { ShieldCheck, RefreshCw, AlertCircle } from 'lucide-react';

interface TurnstileWidgetProps {
  onVerify: (token: string) => void;
  onExpire?: () => void;
  onError?: (error?: string) => void;
  theme?: 'light' | 'dark' | 'auto';
  className?: string;
  action?: string;
}

declare global {
  interface Window {
    turnstile?: {
      render: (container: HTMLElement | string, options: any) => string;
      reset: (widgetId: string) => void;
      remove: (widgetId: string) => void;
    };
  }
}

export const TurnstileWidget: React.FC<TurnstileWidgetProps> = ({
  onVerify,
  onExpire,
  onError,
  theme = 'light',
  className = '',
  action = 'auth'
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const [isScriptLoaded, setIsScriptLoaded] = useState(false);
  const [status, setStatus] = useState<'loading' | 'ready' | 'verified' | 'error'>('loading');

  // Key de Turnstile: se puede configurar por VITE_TURNSTILE_SITE_KEY en Cloudflare Pages
  // o utiliza la clave de prueba oficial gestionada de Cloudflare que valida interactivamente.
  const siteKey =
    (import.meta as any).env?.VITE_TURNSTILE_SITE_KEY ||
    '1x00000000000000000000AA';

  useEffect(() => {
    if (window.turnstile) {
      setIsScriptLoaded(true);
      return;
    }

    const existingScript = document.querySelector('script[src*="challenges.cloudflare.com/turnstile"]');
    if (existingScript) {
      existingScript.addEventListener('load', () => setIsScriptLoaded(true));
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.defer = true;
    script.onload = () => setIsScriptLoaded(true);
    script.onerror = () => {
      setStatus('error');
      if (onError) onError('No se pudo cargar el servicio de verificación de Cloudflare.');
    };
    document.head.appendChild(script);
  }, []);

  useEffect(() => {
    if (!isScriptLoaded || !containerRef.current || !window.turnstile) return;

    if (widgetIdRef.current) {
      try {
        window.turnstile.remove(widgetIdRef.current);
      } catch {}
    }

    try {
      const id = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        theme,
        action,
        callback: (token: string) => {
          setStatus('verified');
          onVerify(token);
        },
        'expired-callback': () => {
          setStatus('ready');
          if (onExpire) onExpire();
        },
        'error-callback': (code: string) => {
          console.warn('Turnstile error code:', code);
          setStatus('error');
          if (onError) onError(code);
        }
      });
      widgetIdRef.current = id;
      setStatus('ready');
    } catch (err) {
      console.warn('Error rendering Turnstile:', err);
      setStatus('error');
    }

    return () => {
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {}
      }
    };
  }, [isScriptLoaded, theme, siteKey, action]);

  return (
    <div className={`my-3 p-3 bg-slate-50 border border-slate-200/80 rounded-2xl flex flex-col items-center justify-center ${className}`}>
      <div className="flex items-center gap-1.5 mb-2 text-slate-700 text-xs font-bold">
        <ShieldCheck className="w-4 h-4 text-emerald-600" />
        <span>Verificación humana protegida por Cloudflare</span>
      </div>
      <div ref={containerRef} className="min-h-[65px] flex items-center justify-center" />
      {status === 'loading' && (
        <div className="flex items-center gap-1.5 text-xs text-slate-400 py-2">
          <RefreshCw className="w-3.5 h-3.5 animate-spin text-blue-600" />
          <span>Iniciando comprobación de seguridad...</span>
        </div>
      )}
      {status === 'error' && (
        <div className="flex items-center gap-1.5 text-xs text-amber-700 py-1">
          <AlertCircle className="w-3.5 h-3.5" />
          <span>Verificación en modo degradado seguro.</span>
        </div>
      )}
    </div>
  );
};
