import React, { useState } from 'react';
import {
  ArrowRight,
  BookMarked,
  BookOpen,
  Check,
  CheckCircle2,
  Cloud,
  Download,
  FileText,
  Flame,
  HardDrive,
  Highlighter,
  Layers,
  Lock,
  PenTool,
  Quote,
  ShieldCheck,
  Sparkles,
  StickyNote,
  Target,
} from 'lucide-react';
import type { ReaderTheme } from '../types';

interface LandingViewProps {
  onOpenAuth: () => void;
  onContinueOffline: () => void;
  canInstallPwa?: boolean;
  onInstallPwa?: () => void;
}

const PREVIEW_THEMES: Record<
  ReaderTheme,
  {
    label: string;
    shell: string;
    page: string;
    text: string;
    muted: string;
    border: string;
    highlight: string;
  }
> = {
  paper: {
    label: 'Papel',
    shell: 'bg-[#ebe5d8]',
    page: 'bg-[#faf7f0]',
    text: 'text-stone-900',
    muted: 'text-stone-500',
    border: 'border-stone-300/80',
    highlight: 'bg-amber-300/55 text-stone-950',
  },
  light: {
    label: 'Claro',
    shell: 'bg-stone-100',
    page: 'bg-white',
    text: 'text-stone-900',
    muted: 'text-stone-500',
    border: 'border-stone-200',
    highlight: 'bg-amber-200/75 text-stone-950',
  },
  dark: {
    label: 'Noturno',
    shell: 'bg-stone-950',
    page: 'bg-stone-900',
    text: 'text-stone-100',
    muted: 'text-stone-400',
    border: 'border-stone-800',
    highlight: 'bg-amber-400/25 text-amber-100',
  },
};

interface SlideArrowButtonProps {
  label: string;
  onClick: () => void;
  className: string;
  iconClassName?: string;
}

const SlideArrowButton: React.FC<SlideArrowButtonProps> = ({
  label,
  onClick,
  className,
  iconClassName = 'w-4 h-4',
}) => (
  <button
    type="button"
    onClick={onClick}
    className={`group relative overflow-hidden inline-flex items-center justify-center transition-all duration-300 ease-out hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer ${className}`}
  >
    <span className="inline-flex items-center justify-center gap-2 transition-all duration-300 ease-out group-hover:opacity-0 group-hover:translate-x-2">
      <span>{label}</span>
      <ArrowRight className={iconClassName} />
    </span>
    <span
      aria-hidden="true"
      className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-0 -translate-x-8 transition-all duration-300 ease-out group-hover:opacity-100 group-hover:translate-x-0"
    >
      <ArrowRight className={iconClassName} />
    </span>
  </button>
);

export const LandingView: React.FC<LandingViewProps> = ({
  onOpenAuth,
  onContinueOffline,
  canInstallPwa = false,
  onInstallPwa,
}) => {
  const [previewTheme, setPreviewTheme] = useState<ReaderTheme>('paper');
  const activeTheme = PREVIEW_THEMES[previewTheme];

  const handleNavClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    targetId: string,
  ) => {
    e.preventDefault();
    if (targetId === 'topo') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const target = document.getElementById(targetId);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="min-h-dvh bg-[#f6f3ec] text-stone-900 flex flex-col">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 pt-safe bg-[#f6f3ec]/90 backdrop-blur-md border-b border-stone-300/60">
        <div className="max-w-6xl mx-auto px-4 md:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4">
          <a
            href="#topo"
            onClick={(e) => handleNavClick(e, 'topo')}
            className="flex items-center gap-2 sm:gap-2.5 shrink-0"
          >
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-stone-900 text-amber-300 flex items-center justify-center shadow-xs">
              <BookOpen className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div>
              <span className="font-display text-xl sm:text-2xl leading-none block text-stone-900">
                Leitor digital
              </span>
              <span className="hidden sm:block text-[10px] uppercase tracking-widest text-stone-500 font-semibold">
                Leitor &amp; Fichamento
              </span>
            </div>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-stone-600">
            <a
              href="#recursos"
              onClick={(e) => handleNavClick(e, 'recursos')}
              className="relative py-1 hover:text-stone-900 transition-colors after:absolute after:bottom-0 after:left-0 after:h-[1.5px] after:w-0 after:bg-stone-900 after:transition-all after:duration-200 hover:after:w-full"
            >
              Recursos
            </a>
            <a
              href="#gratuito"
              onClick={(e) => handleNavClick(e, 'gratuito')}
              className="relative py-1 hover:text-stone-900 transition-colors after:absolute after:bottom-0 after:left-0 after:h-[1.5px] after:w-0 after:bg-stone-900 after:transition-all after:duration-200 hover:after:w-full"
            >
              100% Gratuito
            </a>
            <a
              href="#como-funciona"
              onClick={(e) => handleNavClick(e, 'como-funciona')}
              className="relative py-1 hover:text-stone-900 transition-colors after:absolute after:bottom-0 after:left-0 after:h-[1.5px] after:w-0 after:bg-stone-900 after:transition-all after:duration-200 hover:after:w-full"
            >
              Offline ou Nuvem
            </a>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2.5">
            {canInstallPwa && onInstallPwa && (
              <button
                type="button"
                onClick={onInstallPwa}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 text-xs font-semibold transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer"
                title="Instalar App"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Instalar App</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-2.5 sm:px-3.5 py-2 rounded-xl text-xs md:text-sm font-medium text-stone-700 hover:bg-stone-200/70 transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer whitespace-nowrap"
            >
              Entrar
            </button>
            <SlideArrowButton
              label="Abrir leitor"
              onClick={onContinueOffline}
              className="px-3 sm:px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-amber-50 text-xs md:text-sm font-semibold shadow-xs hover:shadow-md whitespace-nowrap"
              iconClassName="w-3.5 h-3.5"
            />
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section id="topo" className="scroll-mt-20 pt-12 pb-16 md:pt-20 md:pb-24 px-5 md:px-8">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-100/80 border border-amber-300/70 text-amber-950 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5 text-amber-600" />
              <span>100% Gratuito • Sem assinatura • Sem anúncios</span>
            </div>

            <h1 className="font-display text-5xl sm:text-6xl lg:text-[4rem] leading-[1.03] text-stone-900 tracking-tight">
              Leia, grife e fiche suas ideias —{' '}
              <span className="italic text-stone-700">com a calma do papel.</span>
            </h1>

            <p className="text-base md:text-lg text-stone-600 leading-relaxed max-w-xl">
              O <strong className="font-semibold text-stone-900">Leitor digital</strong> é um
              leitor de PDFs criado para estudo profundo. Grife em 5 cores,
              crie blocos de anotações na página, desenhe à mão livre, gere
              fichamentos em ABNT e acompanhe suas metas de leitura —{' '}
              <span className="underline decoration-amber-400 decoration-2 underline-offset-4 font-medium text-stone-800">
                totalmente gratuito
              </span>
              .
            </p>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
              <SlideArrowButton
                label="Criar conta gratuita"
                onClick={onOpenAuth}
                className="px-6 py-3.5 rounded-2xl bg-stone-900 hover:bg-stone-800 text-amber-50 text-sm font-semibold shadow-md hover:shadow-lg"
              />
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-stone-500 font-medium">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                PDFs ilimitados
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                Citações ABNT &amp; Markdown
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                Funciona sem internet (PWA)
              </span>
            </div>
          </div>

          {/* Interactive Platform Preview */}
          <div className="lg:col-span-6">
            <div className="rounded-3xl bg-[#efeae0] border border-stone-300/80 shadow-2xl overflow-hidden">
              {/* Mock Reader Toolbar */}
              <div className="px-4 py-3 bg-[#1c1917] text-amber-50 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-400/80" />
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80" />
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/80" />
                  <span className="ml-2 text-xs text-stone-300 font-medium truncate max-w-[170px] sm:max-w-none">
                    Pedagogia da Autonomia.pdf
                  </span>
                </div>

                {/* Theme Switcher */}
                <div className="flex items-center gap-1 bg-white/10 p-1 rounded-xl">
                  {(['paper', 'light', 'dark'] as ReaderTheme[]).map((themeKey) => (
                    <button
                      key={themeKey}
                      type="button"
                      onClick={() => setPreviewTheme(themeKey)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition cursor-pointer ${
                        previewTheme === themeKey
                          ? 'bg-amber-400 text-stone-950'
                          : 'text-stone-300 hover:text-white'
                      }`}
                    >
                      {PREVIEW_THEMES[themeKey].label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Mock Tool Strip */}
              <div className="px-4 py-2.5 bg-[#faf7f0] border-b border-stone-200 flex items-center justify-between text-xs text-stone-600">
                <div className="flex items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-stone-900 text-amber-50 font-medium">
                    <Highlighter className="w-3.5 h-3.5" />
                    Grifar
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg hover:bg-stone-200/60">
                    <StickyNote className="w-3.5 h-3.5" />
                    Nota
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg hover:bg-stone-200/60">
                    <PenTool className="w-3.5 h-3.5" />
                    Caneta
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-3.5 h-3.5 rounded-full bg-amber-300 border border-amber-500/40" />
                  <span className="w-3.5 h-3.5 rounded-full bg-emerald-300 border border-emerald-500/40" />
                  <span className="w-3.5 h-3.5 rounded-full bg-sky-300 border border-sky-500/40" />
                  <span className="w-3.5 h-3.5 rounded-full bg-rose-300 border border-rose-500/40" />
                </div>
              </div>

              {/* Mock PDF Page Canvas */}
              <div className={`p-5 md:p-7 transition-colors duration-200 ${activeTheme.shell}`}>
                <div
                  className={`rounded-2xl border p-5 md:p-6 shadow-md transition-colors duration-200 relative ${activeTheme.page} ${activeTheme.border}`}
                >
                  <div className="flex items-center justify-between text-[11px] mb-4">
                    <span className={`uppercase tracking-widest font-semibold ${activeTheme.muted}`}>
                      Capítulo 2 • Prática Docente
                    </span>
                    <span className={activeTheme.muted}>p. 47 / 144</span>
                  </div>

                  <p className={`font-editorial text-[15px] md:text-base leading-relaxed ${activeTheme.text}`}>
                    &ldquo;Ensinar não é transferir conhecimento, mas{' '}
                    <mark className={`px-1 py-0.5 rounded ${activeTheme.highlight}`}>
                      criar as possibilidades para a sua própria produção ou a sua construção.
                    </mark>{' '}
                    Quando entro em uma sala de aula devo estar sendo um ser aberto a
                    indagações, à curiosidade, às perguntas dos alunos.&rdquo;
                  </p>

                  {/* Floating PageNoteCard preview + ABNT Quote badge */}
                  <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-xl bg-amber-50 border border-amber-300/80 p-3 shadow-xs text-stone-900">
                      <div className="flex items-center justify-between mb-1">
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-900">
                          <StickyNote className="w-3 h-3" />
                          Bloco na página
                        </span>
                        <span className="text-[10px] text-amber-700 font-medium">Cap. 2</span>
                      </div>
                      <p className="text-xs text-stone-700 leading-relaxed">
                        Relacionar com o conceito de autonomia ativa no fichamento do TCC.
                      </p>
                    </div>

                    <div className="rounded-xl bg-[#f6f3ec] border border-stone-300/80 p-3 shadow-xs text-stone-900">
                      <div className="flex items-center justify-between mb-1">
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-stone-800">
                          <Quote className="w-3 h-3 text-amber-600" />
                          Fichamento ABNT
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-stone-200 text-[10px] font-semibold text-stone-700">
                          Conceito
                        </span>
                      </div>
                      <p className="text-[11px] text-stone-600 leading-relaxed">
                        FREIRE, Paulo. <em>Pedagogia da autonomia</em>. p. 47.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 100% Free Highlight Banner */}
      <section id="gratuito" className="scroll-mt-20 px-5 md:px-8 pb-16 md:pb-20">
        <div className="max-w-6xl mx-auto rounded-3xl bg-[#1c1917] text-amber-50 p-7 md:p-11 relative overflow-hidden shadow-xl">
          <div className="absolute -right-20 -top-20 w-72 h-72 rounded-full bg-amber-500/10 blur-3xl pointer-events-none" />
          <div className="absolute -left-16 -bottom-24 w-64 h-64 rounded-full bg-amber-400/10 blur-3xl pointer-events-none" />

          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-3">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-amber-300">
                <Sparkles className="w-3.5 h-3.5" />
                Acesso livre e sem pegadinhas
              </p>
              <h2 className="font-display text-3xl md:text-5xl leading-[1.08] text-amber-50">
                100% gratuito, para todos os seus livros e estudos.
              </h2>
              <p className="text-sm md:text-base text-stone-300 leading-relaxed max-w-2xl">
                Não existe plano pago, período de teste, limite de PDFs ou recursos
                bloqueados atrás de assinatura. Todo o leitor, as anotações na página,
                os fichamentos ABNT, as metas e a sincronização na nuvem são gratuitos.
              </p>
            </div>

            <div className="lg:col-span-5 grid grid-cols-2 gap-3">
              {[
                ['R$ 0 / mês', 'Sem assinatura ou cartão'],
                ['Sem limites', 'Livros, grifos e notas livres'],
                ['Sem anúncios', 'Leitura focada e silenciosa'],
                ['Seus dados', 'Exportação JSON e Markdown'],
              ].map(([title, desc]) => (
                <div
                  key={title}
                  className="p-4 rounded-2xl bg-white/5 border border-white/10"
                >
                  <div className="flex items-center gap-1.5 text-amber-300 font-semibold text-sm">
                    <Check className="w-4 h-4 shrink-0" />
                    <span>{title}</span>
                  </div>
                  <p className="text-xs text-stone-400 mt-1 leading-relaxed">{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section id="recursos" className="scroll-mt-20 px-5 md:px-8 pb-16 md:pb-24">
        <div className="max-w-6xl mx-auto">
          <div className="max-w-2xl mb-10 md:mb-12">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-stone-500 mb-2">
              Feito para quem estuda de verdade
            </p>
            <h2 className="font-display text-4xl md:text-5xl text-stone-900 leading-tight">
              Tudo o que você precisa da leitura ao fichamento final.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[
              {
                icon: BookOpen,
                title: 'Leitor confortável com 3 temas',
                desc: 'Alterne entre Papel, Claro e Noturno com zoom fluido, navegação rápida por página e abertura instantânea em cache local.',
              },
              {
                icon: Highlighter,
                title: 'Grifos, caneta e marcador livre',
                desc: 'Destaque trechos em 5 cores, escreva ou desenhe direto sobre o PDF com caneta, marcador e borracha.',
              },
              {
                icon: StickyNote,
                title: 'Blocos de anotações na página',
                desc: 'Crie notas flutuantes em 5 cores, arraste para qualquer ponto da página, redimensione ou minimize quando quiser foco total.',
              },
              {
                icon: BookMarked,
                title: 'Central de Fichamentos & ABNT',
                desc: 'Organize citações por categoria (Conceito, Argumento, Referência, Dúvida, Inspiração) e tags, copie em formato ABNT ou exporte tudo em Markdown.',
              },
              {
                icon: Target,
                title: 'Metas de Leitura & Ritmo',
                desc: 'Defina metas diárias de páginas ou minutos e metas anuais de livros com perfis Leve, Constante ou Intenso.',
              },
              {
                icon: Layers,
                title: 'Estante organizada em pastas',
                desc: 'Separe livros por pastas coloridas e tags, acompanhe o progresso de leitura e filtre rapidamente sua biblioteca.',
              },
            ].map(({ icon: Icon, title, desc }) => (
              <div
                key={title}
                className="p-6 rounded-3xl bg-[#faf7f0] border border-stone-200/90 shadow-xs hover:shadow-md transition-shadow flex flex-col gap-3"
              >
                <div className="w-10 h-10 rounded-2xl bg-[#efeae0] border border-stone-300/70 text-stone-900 flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-display text-2xl text-stone-900 leading-snug">
                  {title}
                </h3>
                <p className="text-sm text-stone-600 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Offline vs Cloud Section */}
      <section id="como-funciona" className="scroll-mt-20 px-5 md:px-8 pb-16 md:pb-24">
        <div className="max-w-6xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-stone-500 mb-2">
              Escolha seu fluxo
            </p>
            <h2 className="font-display text-4xl md:text-5xl text-stone-900 leading-tight">
              Privacidade local ou sincronização na nuvem. Você decide.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-7 md:p-8 rounded-3xl bg-[#faf7f0] border border-stone-300/70 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#efeae0] text-stone-800 text-xs font-semibold">
                  <HardDrive className="w-3.5 h-3.5" />
                  Modo 100% Offline
                </div>
                <h3 className="font-display text-3xl text-stone-900">
                  Zero cadastro. Tudo no seu dispositivo.
                </h3>
                <p className="text-sm text-stone-600 leading-relaxed">
                  Abra o Leitor digital agora mesmo sem criar conta. Seus PDFs, grifos, blocos
                  de notas e fichamentos ficam salvos localmente no navegador
                  (IndexedDB), com backup completo em arquivo JSON quando quiser.
                </p>
                <ul className="space-y-2 text-xs text-stone-700">
                  <li className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                    Nenhum dado sai do seu computador ou tablet
                  </li>
                  <li className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-emerald-600 shrink-0" />
                    Exportação e restauração completa em JSON
                  </li>
                </ul>
              </div>

              <SlideArrowButton
                label="Abrir no modo offline"
                onClick={onContinueOffline}
                className="w-full px-5 py-3 rounded-2xl bg-[#efeae0] hover:bg-stone-200 border border-stone-300/80 text-stone-900 text-sm font-semibold"
              />
            </div>

            <div className="p-7 md:p-8 rounded-3xl bg-[#faf7f0] border border-stone-300/70 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-100 text-amber-950 text-xs font-semibold">
                  <Cloud className="w-3.5 h-3.5 text-amber-700" />
                  Conta Gratuita na Nuvem
                </div>
                <h3 className="font-display text-3xl text-stone-900">
                  Sua estante sincronizada em qualquer tela.
                </h3>
                <p className="text-sm text-stone-600 leading-relaxed">
                  Crie uma conta gratuita para sincronizar biblioteca, páginas lidas,
                  grifos, blocos de notas, fichamentos e metas entre computador e
                  tablet, mantendo abertura instantânea offline.
                </p>
                <ul className="space-y-2 text-xs text-stone-700">
                  <li className="flex items-center gap-2">
                    <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                    Sincronização segura via Supabase
                  </li>
                  <li className="flex items-center gap-2">
                    <Flame className="w-4 h-4 text-amber-600 shrink-0" />
                    Continue de onde parou em qualquer dispositivo
                  </li>
                </ul>
              </div>

              <SlideArrowButton
                label="Criar conta gratuita"
                onClick={onOpenAuth}
                className="w-full px-5 py-3 rounded-2xl bg-stone-900 hover:bg-stone-800 text-amber-50 text-sm font-semibold hover:shadow-md"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="px-5 md:px-8 pb-16">
        <div className="max-w-4xl mx-auto rounded-3xl bg-[#efeae0] border border-stone-300/80 p-8 md:p-12 text-center space-y-5">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-stone-500">
            100% Gratuito para ler e estudar
          </p>
          <h2 className="font-display text-4xl md:text-5xl text-stone-900 leading-tight">
            Comece sua próxima leitura no Leitor digital hoje.
          </h2>
          <p className="text-sm md:text-base text-stone-600 max-w-xl mx-auto leading-relaxed">
            Sem mensalidade, sem burocracia. Envie seu primeiro PDF e experimente ler,
            grifar e fichar em um só lugar.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <SlideArrowButton
              label="Entrar ou criar conta grátis"
              onClick={onOpenAuth}
              className="w-full sm:w-auto px-6 py-3.5 rounded-2xl bg-stone-900 hover:bg-stone-800 text-amber-50 text-sm font-semibold shadow-sm hover:shadow-md"
            />
            <button
              type="button"
              onClick={onContinueOffline}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-[#faf7f0] hover:bg-white border border-stone-300/80 text-stone-900 text-sm font-semibold transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer"
            >
              Testar offline sem login
            </button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t border-stone-300/70 bg-[#efeae0]/70 py-7 px-5 md:px-8">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-stone-600">
          <div className="flex items-center gap-2">
            <span className="font-display text-xl text-stone-900">Leitor digital</span>
            <span>•</span>
            <span>Leitura &amp; Fichamento • 100% Gratuito</span>
          </div>

          <div className="flex items-center gap-4">
            <a
              href="https://www.buymeacoffee.com/zanondev"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-stone-900 underline underline-offset-4 transition"
            >
              Apoiar o projeto (opcional)
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};
