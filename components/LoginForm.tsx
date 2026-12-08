import React, { useState, useCallback, useEffect, useMemo } from 'react';
import { User } from '../types';
import RegisterModal from './RegisterModal';
import { Eye, EyeOff, Check, Users, ChevronDown } from 'lucide-react';

interface LoginFormProps {
  onLoginSuccess: (username: string, rememberMe: boolean, box: string, sector: string) => void;
  users: User[];
}

const LoginForm: React.FC<LoginFormProps> = ({ onLoginSuccess, users }) => {
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [box, setBox] = useState(localStorage.getItem('computerBox') || '');
  const [sector, setSector] = useState(localStorage.getItem('computerSector') || '');
  const [error, setError] = useState<string | null>(null);
  const [rememberMe, setRememberMe] = useState(true);
  const [lowResources, setLowResources] = useState(false);
  const [isRegisterModalOpen, setIsRegisterModalOpen] = useState(false);

  useEffect(() => {
    const remembered = localStorage.getItem('rememberMe') === 'true';
    if (remembered) {
      setUsernameInput(localStorage.getItem('rememberedUsername') || '');
      setPasswordInput(localStorage.getItem('rememberedPassword') || '');
      setRememberMe(true);
    }
  }, []);

  const isUsernameValid = useMemo(() => {
    const trimmed = usernameInput.trim().toLowerCase();
    if (!trimmed) return false;
    return users.some((u) => u.username.toLowerCase() === trimmed);
  }, [usernameInput, users]);

  const handleSubmit = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const foundUser = users.find(
      (user) => user.username.toLowerCase() === usernameInput.trim().toLowerCase()
    );

    if (foundUser) {
      if (foundUser.password === passwordInput.trim()) {
        localStorage.setItem('computerBox', box);
        localStorage.setItem('computerSector', sector);

        if (rememberMe) {
          localStorage.setItem('rememberMe', 'true');
          localStorage.setItem('rememberedUsername', usernameInput.trim());
          localStorage.setItem('rememberedPassword', passwordInput.trim());
        } else {
          localStorage.removeItem('rememberMe');
          localStorage.removeItem('rememberedUsername');
          localStorage.removeItem('rememberedPassword');
        }

        localStorage.setItem('lowResources', lowResources ? 'true' : 'false');

        onLoginSuccess(foundUser.username, rememberMe, box, sector);
      } else {
        setError('Contraseña incorrecta.');
      }
    } else {
      setError('Usuario no encontrado.');
    }
  }, [usernameInput, passwordInput, users, onLoginSuccess, rememberMe, box, sector, lowResources]);

  const handleGuestLogin = () => {
    localStorage.setItem('lowResources', lowResources ? 'true' : 'false');

    const guestUser = users.find(u => u.username === 'house');
    if (guestUser) {
      onLoginSuccess(guestUser.username, false, box || '1', sector || 'VERDE');
    } else {
      onLoginSuccess('house', false, box || '1', sector || 'VERDE');
    }
  };

  return (
    <>
      <div className="flex items-center justify-center min-h-[calc(100vh-110px)] w-full relative px-3 sm:px-6 py-4">
        <div className="flex flex-col md:flex-row w-full max-w-[920px] bg-white dark:bg-[#1A1B26] shadow-2xl rounded-[28px] overflow-hidden p-2.5 sm:p-3 gap-2 border border-slate-200/80 dark:border-[#2E303E] z-10 relative">

          {/* Left Side: Vibrant Sky-Blue Gradient Panel (matching app header sky-600/sky-700) */}
          <div
            className="hidden md:flex flex-col w-[48%] rounded-[22px] text-white p-7 relative overflow-hidden justify-between min-h-[540px]"
            style={{
              background:
                'radial-gradient(circle at 72% 38%, #38bdf8 0%, #0ea5e9 36%, #0284c7 72%, #0369a1 100%)',
            }}
          >
            {/* Soft luminous mesh glows */}
            <div className="pointer-events-none absolute -top-16 -left-16 w-64 h-64 rounded-full bg-[#0369a1]/70 blur-3xl" />
            <div className="pointer-events-none absolute bottom-12 -right-12 w-56 h-56 rounded-full bg-[#7dd3fc]/40 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-16 left-1/3 w-64 h-64 rounded-full bg-[#075985]/70 blur-3xl" />

            {/* Top-left Brand */}
            <div className="relative z-10 flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-white/15 backdrop-blur-md border border-white/25 flex items-center justify-center shadow-xs">
                <svg className="w-4 h-4 text-white" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="currentColor">
                  <rect x="30" y="10" width="40" height="80" rx="6" />
                  <rect x="10" y="30" width="80" height="40" rx="6" />
                </svg>
              </div>
              <span className="text-sm font-bold tracking-tight text-white/95">PORTAL MÉDICO</span>
            </div>

            {/* Bottom Hero + 3 Step Cards */}
            <div className="relative z-10 mt-auto space-y-5">
              <div className="space-y-2.5">
                <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-white/15 backdrop-blur-md border border-white/20 text-[11px] font-medium text-white shadow-2xs">
                  <span>CESFAM San Juan • Atención Primaria</span>
                </div>
                <h1 className="text-[32px] lg:text-[34px] font-bold tracking-tight text-white leading-[1.12]">
                  Comienza tu Jornada
                </h1>
                <p className="text-xs text-white/85 leading-relaxed max-w-[300px]">
                  Sigue estos simples pasos para acceder a tus fichas clínicas, recetas y herramientas.
                </p>
              </div>

              {/* 3 Step Cards */}
              <div className="grid grid-cols-3 gap-2.5 pt-1">
                {/* Step 1: Active white card */}
                <div className="bg-white text-slate-800 rounded-2xl p-3 flex flex-col justify-between min-h-[108px] shadow-md">
                  <div className="w-6 h-6 rounded-full bg-sky-600 text-white text-[11px] font-bold flex items-center justify-center">
                    1
                  </div>
                  <p className="text-[11px] font-bold text-slate-800 leading-snug">
                    Ingresa con tu usuario
                  </p>
                </div>

                {/* Step 2: Glass card */}
                <div className="bg-white/15 backdrop-blur-md border border-white/25 text-white rounded-2xl p-3 flex flex-col justify-between min-h-[108px]">
                  <div className="w-6 h-6 rounded-full bg-white/20 border border-white/30 text-white text-[11px] font-semibold flex items-center justify-center">
                    2
                  </div>
                  <p className="text-[11px] font-medium text-white/90 leading-snug">
                    Elige tu Box y Sector
                  </p>
                </div>

                {/* Step 3: Glass card */}
                <div className="bg-white/15 backdrop-blur-md border border-white/25 text-white rounded-2xl p-3 flex flex-col justify-between min-h-[108px]">
                  <div className="w-6 h-6 rounded-full bg-white/20 border border-white/30 text-white text-[11px] font-semibold flex items-center justify-center">
                    3
                  </div>
                  <p className="text-[11px] font-medium text-white/90 leading-snug">
                    Gestiona tus atenciones
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right Side: Clean Minimalist Form */}
          <div className="w-full md:w-[52%] px-5 sm:px-9 py-6 sm:py-8 flex flex-col justify-center bg-white dark:bg-[#1A1B26] rounded-[22px]">
            <div className="w-full max-w-[360px] mx-auto">
              <div className="text-center mb-6">
                <div className="md:hidden inline-flex w-10 h-10 bg-sky-50 rounded-xl items-center justify-center mb-2 border border-sky-100">
                  <svg className="h-5 w-5 text-sky-600" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="currentColor">
                    <rect x="30" y="10" width="40" height="80" rx="5" />
                    <rect x="10" y="30" width="80" height="40" rx="5" />
                  </svg>
                </div>
                <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                  Iniciar Sesión
                </h2>
              </div>

              <form onSubmit={handleSubmit} className="space-y-3.5">
                {/* Usuario */}
                <div>
                  <label htmlFor="username" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Usuario
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      id="username"
                      name="username"
                      placeholder="Ej: house"
                      value={usernameInput}
                      onChange={(e) => setUsernameInput(e.target.value)}
                      required
                      className="w-full pl-3.5 pr-9 py-2.5 bg-[#f5f6f8] dark:bg-[#16161E] border border-transparent focus:border-sky-600 focus:bg-white dark:focus:bg-[#1E1F2A] rounded-xl text-sm text-slate-800 dark:text-white placeholder-slate-400 outline-none transition-all"
                    />
                    {isUsernameValid && (
                      <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-emerald-500">
                        <Check className="w-4 h-4 stroke-[2.5]" />
                      </div>
                    )}
                  </div>
                </div>

                {/* Box y Sector (2 columns) */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="box" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Box
                    </label>
                    <div className="relative">
                      <select
                        id="box"
                        value={box}
                        onChange={(e) => setBox(e.target.value)}
                        required
                        className="w-full pl-3.5 pr-8 py-2.5 bg-[#f5f6f8] dark:bg-[#16161E] border border-transparent focus:border-sky-600 focus:bg-white dark:focus:bg-[#1E1F2A] rounded-xl text-sm text-slate-700 dark:text-slate-200 appearance-none outline-none transition-all cursor-pointer"
                      >
                        <option value="" disabled hidden>Seleccionar</option>
                        {[...Array(12)].map((_, i) => (
                          <option key={i + 1} value={(i + 1).toString()}>Box {i + 1}</option>
                        ))}
                      </select>
                      <div className="absolute inset-y-0 right-0 pr-2.5 flex items-center pointer-events-none text-slate-400">
                        <ChevronDown className="w-4 h-4" />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="sector" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Sector
                    </label>
                    <div className="relative">
                      <select
                        id="sector"
                        value={sector}
                        onChange={(e) => setSector(e.target.value)}
                        required
                        className="w-full pl-3.5 pr-8 py-2.5 bg-[#f5f6f8] dark:bg-[#16161E] border border-transparent focus:border-sky-600 focus:bg-white dark:focus:bg-[#1E1F2A] rounded-xl text-sm text-slate-700 dark:text-slate-200 appearance-none outline-none transition-all cursor-pointer"
                      >
                        <option value="" disabled hidden>Seleccionar</option>
                        {['VERDE', 'AMARILLO', 'NARANJO', 'AZUL', 'ROJO', 'FARMACIA', 'ZÓCALO', 'SOME CENTRAL', 'PUNTA MIRA'].map(s => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                      <div className="absolute inset-y-0 right-0 pr-2.5 flex items-center pointer-events-none text-slate-400">
                        <ChevronDown className="w-4 h-4" />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Contraseña */}
                <div>
                  <label htmlFor="password" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Contraseña
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      id="password"
                      name="password"
                      placeholder="••••••••••••"
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      required
                      className="w-full pl-3.5 pr-10 py-2.5 bg-[#f5f6f8] dark:bg-[#16161E] border border-transparent focus:border-sky-600 focus:bg-white dark:focus:bg-[#1E1F2A] rounded-xl text-sm text-slate-800 dark:text-white placeholder-slate-400 outline-none transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(prev => !prev)}
                      className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                      tabIndex={-1}
                      title={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Opciones: Recordar usuario / Bajos recursos */}
                <div className="flex items-center justify-between pt-0.5 gap-2">
                  <label className="flex items-center gap-2 cursor-pointer group">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-sky-600 focus:ring-sky-600 cursor-pointer"
                    />
                    <span className="text-[11.5px] font-medium text-slate-500 group-hover:text-slate-700 dark:text-slate-400">
                      Recordar usuario
                    </span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer group">
                    <input
                      type="checkbox"
                      checked={lowResources}
                      onChange={(e) => setLowResources(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-sky-600 focus:ring-sky-600 cursor-pointer"
                    />
                    <span className="text-[11.5px] font-medium text-slate-500 group-hover:text-slate-700 dark:text-slate-400">
                      Bajos recursos
                    </span>
                  </label>
                </div>

                {error && (
                  <div className="bg-red-50 text-red-600 text-xs font-medium px-3 py-2 rounded-xl flex items-center gap-2 border border-red-100">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                    <span>{error}</span>
                  </div>
                )}

                {/* Primary CTA */}
                <button
                  type="submit"
                  className="w-full py-2.5 bg-gradient-to-r from-sky-600 to-sky-700 hover:from-sky-500 hover:to-sky-600 text-white rounded-xl text-sm font-semibold shadow-sm focus:outline-none focus:ring-2 focus:ring-sky-600 focus:ring-offset-2 transition-all cursor-pointer mt-1"
                >
                  Continuar
                </button>
              </form>

              {/* Register link */}
              <div className="mt-3.5 text-center text-xs text-slate-500 dark:text-slate-400">
                ¿No tienes una cuenta aún?{' '}
                <button
                  type="button"
                  onClick={() => setIsRegisterModalOpen(true)}
                  className="text-sky-600 font-bold hover:text-sky-700 hover:underline transition-colors focus:outline-none cursor-pointer"
                >
                  Regístrate
                </button>
              </div>

              {/* Or Divider */}
              <div className="my-3.5 flex items-center gap-3">
                <div className="h-px flex-1 bg-slate-200 dark:bg-[#2E303E]" />
                <span className="text-[11px] font-medium text-slate-400">o</span>
                <div className="h-px flex-1 bg-slate-200 dark:bg-[#2E303E]" />
              </div>

              {/* Secondary Guest Button */}
              <button
                type="button"
                onClick={handleGuestLogin}
                className="w-full py-2.5 bg-white dark:bg-[#1E1F2A] border border-slate-200 dark:border-[#2E303E] hover:bg-slate-50 dark:hover:bg-[#252736] text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold shadow-2xs transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <Users className="w-4 h-4 text-sky-600" />
                <span>Ingresar como invitado</span>
              </button>

              <p className="mt-4 text-center text-[10.5px] text-slate-400 leading-relaxed">
                Portal de Profesionales • CESFAM San Juan
              </p>
            </div>
          </div>

        </div>
      </div>
      <RegisterModal isOpen={isRegisterModalOpen} onClose={() => setIsRegisterModalOpen(false)} />
    </>
  );
};

export default LoginForm;
