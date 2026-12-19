import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Cloud,
  HardDrive,
  Lock,
  Mail,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

interface AuthViewProps {
  onContinueOffline?: () => void;
  onAuthenticated: () => void;
  onBackToLanding?: () => void;
}

type AuthMode = 'login' | 'signup' | 'reset';

export const AuthView: React.FC<AuthViewProps> = ({
  onAuthenticated,
  onBackToLanding,
}) => {
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!supabase) {
      setErrorMsg(
        'O Supabase ainda não está configurado. Preencha VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no arquivo .env.'
      );
      return;
    }

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setErrorMsg('Informe seu e-mail.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'reset') {
        const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
          redirectTo: window.location.origin,
        });
        if (error) throw error;
        setSuccessMsg(
          'Enviamos um link de redefinição de senha para o seu e-mail. Verifique sua caixa de entrada.'
        );
        return;
      }

      if (password.length < 6) {
        setErrorMsg('A senha deve ter pelo menos 6 caracteres.');
        return;
      }

      if (mode === 'signup') {
        if (password !== confirmPassword) {
          setErrorMsg('As senhas não coincidem.');
          return;
        }
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
        });
        if (error) throw error;
        if (data.session) {
          onAuthenticated();
        } else {
          setSuccessMsg(
            'Conta criada! Verifique seu e-mail para confirmar o cadastro antes de entrar.'
          );
          setMode('login');
        }
        return;
      }

      // login
      const { error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      if (error) throw error;
      onAuthenticated();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao autenticar.';
      if (msg.toLowerCase().includes('invalid login credentials')) {
        setErrorMsg('E-mail ou senha incorretos.');
      } else if (msg.toLowerCase().includes('email not confirmed')) {
        setErrorMsg('Confirme seu e-mail antes de fazer login.');
      } else if (msg.toLowerCase().includes('user already registered')) {
        setErrorMsg('Este e-mail já está cadastrado. Tente entrar.');
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#f6f3ec] text-stone-900 flex flex-col lg:flex-row">
      {/* Left Editorial Brand Panel (compact header on mobile, full panel on lg+) */}
      <div className="lg:w-[46%] bg-[#1c1917] text-amber-50 px-5 py-5 pt-safe lg:p-16 flex flex-col justify-between relative overflow-hidden">
        <div className="absolute -right-24 -top-24 w-80 h-80 rounded-full bg-amber-500/10 blur-3xl pointer-events-none" />
        <div className="absolute -left-20 -bottom-24 w-72 h-72 rounded-full bg-amber-400/10 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 lg:w-11 lg:h-11 rounded-2xl bg-amber-400 text-stone-950 flex items-center justify-center shadow-md shrink-0">
              <BookOpen className="w-5 h-5 lg:w-6 lg:h-6" />
            </div>
            <div>
              <span className="font-display text-2xl lg:text-3xl leading-none block text-amber-50">Leitor digital</span>
              <span className="text-[10px] uppercase tracking-[0.22em] text-amber-200/70 font-semibold">
                Leitor & Fichamento
              </span>
            </div>
          </div>

          {onBackToLanding && (
            <button
              type="button"
              onClick={onBackToLanding}
              className="lg:hidden inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/10 text-amber-100 text-xs font-medium cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Início
            </button>
          )}
        </div>

        <div className="hidden lg:block relative z-10 my-10 lg:my-0">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-amber-300 mb-3">
            <Sparkles className="w-3.5 h-3.5" />
            Sua estante sincronizada
          </p>
          <h1 className="font-display text-4xl md:text-5xl lg:text-6xl leading-[1.05] text-amber-50 mb-5">
            Leia, grife e organize suas ideias em qualquer lugar.
          </h1>
          <p className="text-sm md:text-base text-stone-300 leading-relaxed max-w-md">
            Seus livros em PDF, grifos, blocos de notas na página, fichamentos ABNT e metas de leitura salvos na nuvem com Supabase e disponíveis offline no seu dispositivo.
          </p>

          <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-lg">
            <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10">
              <Cloud className="w-4 h-4 text-amber-300 mb-1.5" />
              <p className="text-xs font-semibold text-amber-50">Banco na nuvem</p>
              <p className="text-[11px] text-stone-400 mt-0.5 leading-relaxed">
                Sincronize sua biblioteca e fichamentos entre dispositivos.
              </p>
            </div>
            <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10">
              <HardDrive className="w-4 h-4 text-amber-300 mb-1.5" />
              <p className="text-xs font-semibold text-amber-50">Cache local rápido</p>
              <p className="text-[11px] text-stone-400 mt-0.5 leading-relaxed">
                Abertura instantânea dos PDFs via IndexedDB mesmo sem internet.
              </p>
            </div>
          </div>
        </div>

        <div />
      </div>

      {/* Right Auth Form Panel */}
      <div className="flex-1 flex items-center justify-center p-4 sm:p-6 md:p-12">
        <div className="w-full max-w-md">
          {onBackToLanding && (
            <button
              type="button"
              onClick={onBackToLanding}
              className="hidden lg:inline-flex mb-4 items-center gap-1.5 text-xs font-medium text-stone-600 hover:text-stone-900 transition cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Voltar para a página inicial
            </button>
          )}
          <div className="bg-[#faf7f0] border border-stone-200/90 rounded-3xl shadow-xl p-6 sm:p-7 md:p-8">
            <div className="mb-6">
              <h2 className="font-display text-3xl text-stone-900 leading-tight">
                {mode === 'login'
                  ? 'Entrar na sua conta'
                  : mode === 'signup'
                    ? 'Criar conta gratuita'
                    : 'Recuperar senha'}
              </h2>
              <p className="text-xs text-stone-500 mt-1">
                {mode === 'login'
                  ? 'Acesse seus livros, grifos e fichamentos sincronizados.'
                  : mode === 'signup'
                    ? 'Comece a salvar sua biblioteca e metas no Supabase.'
                    : 'Enviaremos instruções para o seu e-mail cadastrado.'}
              </p>
            </div>

            {!isSupabaseConfigured && (
              <div className="mb-5 p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs leading-relaxed flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold mb-0.5">Supabase não configurado</p>
                  <p>
                    Crie um arquivo <code className="px-1 py-0.5 rounded bg-amber-100">.env</code> com{' '}
                    <code className="px-1 py-0.5 rounded bg-amber-100">VITE_SUPABASE_URL</code> e{' '}
                    <code className="px-1 py-0.5 rounded bg-amber-100">VITE_SUPABASE_ANON_KEY</code> para ativar o login na nuvem.
                  </p>
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1.5">E-mail</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="voce@exemplo.com"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-stone-200 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>
              </div>

              {mode !== 'reset' && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-medium text-stone-600">Senha</label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => switchMode('reset')}
                        className="text-[11px] font-medium text-amber-700 hover:text-amber-900 cursor-pointer"
                      >
                        Esqueci minha senha
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Mínimo de 6 caracteres"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-stone-200 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-amber-400"
                    />
                  </div>
                </div>
              )}

              {mode === 'signup' && (
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1.5">
                    Confirmar senha
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repita a senha"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-stone-200 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-amber-400"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading || !isSupabaseConfigured}
                className="w-full py-2.5 px-4 rounded-xl bg-stone-900 hover:bg-stone-800 text-amber-50 text-sm font-medium shadow-xs transition flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {loading ? (
                  'Aguarde...'
                ) : mode === 'login' ? (
                  <>
                    Entrar
                    <ArrowRight className="w-4 h-4" />
                  </>
                ) : mode === 'signup' ? (
                  <>
                    <UserPlus className="w-4 h-4" />
                    Criar conta
                  </>
                ) : (
                  'Enviar link de recuperação'
                )}
              </button>
            </form>

            <div className="mt-5 pt-5 border-t border-stone-200/80 flex flex-col gap-3 text-center">
              {mode === 'login' ? (
                <p className="text-xs text-stone-600">
                  Ainda não tem conta?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('signup')}
                    className="font-semibold text-amber-800 hover:text-amber-950 cursor-pointer"
                  >
                    Criar conta
                  </button>
                </p>
              ) : (
                <p className="text-xs text-stone-600">
                  Já possui uma conta?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="font-semibold text-amber-800 hover:text-amber-950 cursor-pointer"
                  >
                    Voltar para o login
                  </button>
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
