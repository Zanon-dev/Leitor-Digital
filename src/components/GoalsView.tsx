import React, { useMemo, useState } from 'react';
import {
  Award,
  BookCheck,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Flame,
  Plus,
  Power,
  Settings2,
  Sparkles,
  Target,
  TrendingUp,
  X,
} from 'lucide-react';
import type { Book, DailyReadingLog, ReadingGoals } from '../types';
import { getLocalDateKey } from '../db/database';

interface GoalsViewProps {
  books: Book[];
  goals: ReadingGoals;
  logs: DailyReadingLog[];
  onSaveGoals: (goals: ReadingGoals) => Promise<void>;
  onLogManualReading: (params: { pagesDelta: number; secondsDelta: number }) => Promise<void>;
  onOpenBook: (book: Book) => void;
}

const GOAL_PRESETS = [
  {
    id: 'leve',
    label: 'Leve',
    description: 'Para criar o hábito sem pressão',
    dailyPagesTarget: 10,
    dailyMinutesTarget: 15,
    yearlyBooksTarget: 6,
  },
  {
    id: 'constante',
    label: 'Constante',
    description: 'Ritmo equilibrado no dia a dia',
    dailyPagesTarget: 20,
    dailyMinutesTarget: 30,
    yearlyBooksTarget: 12,
  },
  {
    id: 'intenso',
    label: 'Intenso',
    description: 'Foco forte em estudo e leitura',
    dailyPagesTarget: 40,
    dailyMinutesTarget: 60,
    yearlyBooksTarget: 24,
  },
];

function isDailyGoalMet(log: DailyReadingLog | undefined, goals: ReadingGoals): boolean {
  if (!log) return false;
  const pagesMet = goals.dailyPagesEnabled && log.pagesRead >= goals.dailyPagesTarget;
  const minsMet =
    goals.dailyMinutesEnabled && Math.floor(log.secondsRead / 60) >= goals.dailyMinutesTarget;

  if (goals.dailyPagesEnabled && goals.dailyMinutesEnabled) {
    return pagesMet || minsMet;
  }
  if (goals.dailyPagesEnabled) return pagesMet;
  if (goals.dailyMinutesEnabled) return minsMet;
  return log.pagesRead > 0 || log.secondsRead >= 60;
}

function addDays(base: Date, delta: number): Date {
  const d = new Date(base);
  d.setDate(d.getDate() + delta);
  return d;
}

function formatShortDay(date: Date): string {
  return date
    .toLocaleDateString('pt-BR', { weekday: 'short' })
    .replace('.', '')
    .slice(0, 3);
}

function formatDayMonth(date: Date): string {
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

function formatMinutesLabel(totalMinutes: number): string {
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

const ProgressRing: React.FC<{
  percent: number;
  colorClass: string;
  trackClass?: string;
  size?: number;
  strokeWidth?: number;
  children?: React.ReactNode;
}> = ({
  percent,
  colorClass,
  trackClass = 'text-stone-200',
  size = 86,
  strokeWidth = 7,
  children,
}) => {
  const clamped = Math.max(0, Math.min(100, percent));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className={trackClass}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className={`${colorClass} transition-all duration-500 ease-out`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
};

export const GoalsView: React.FC<GoalsViewProps> = ({
  books,
  goals,
  logs,
  onSaveGoals,
  onLogManualReading,
  onOpenBook,
}) => {
  const [configModalOpen, setConfigModalOpen] = useState(false);
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [chartMetric, setChartMetric] = useState<'pages' | 'minutes'>('pages');
  const [activeChartDayKey, setActiveChartDayKey] = useState<string | null>(null);

  // Config form state
  const [draftGoals, setDraftGoals] = useState<ReadingGoals>(goals);
  const [savingGoals, setSavingGoals] = useState(false);

  // Manual log form state
  const [manualPages, setManualPages] = useState<string>('10');
  const [manualMinutes, setManualMinutes] = useState<string>('15');
  const [savingManual, setSavingManual] = useState(false);

  const today = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => getLocalDateKey(today), [today]);
  const currentYear = today.getFullYear();

  const logsByDate = useMemo(() => {
    const map = new Map<string, DailyReadingLog>();
    logs.forEach((l) => map.set(l.date, l));
    return map;
  }, [logs]);

  const todayLog = logsByDate.get(todayKey);
  const pagesToday = todayLog?.pagesRead ?? 0;
  const minutesToday = Math.floor((todayLog?.secondsRead ?? 0) / 60);

  const pagesPct = goals.dailyPagesTarget > 0 ? Math.round((pagesToday / goals.dailyPagesTarget) * 100) : 0;
  const minutesPct =
    goals.dailyMinutesTarget > 0 ? Math.round((minutesToday / goals.dailyMinutesTarget) * 100) : 0;

  // Books completed this year
  const finishedBooksThisYear = useMemo(() => {
    return books.filter((b) => {
      const isFinished = b.totalPages > 0 && b.currentPage >= b.totalPages;
      if (!isFinished) return false;
      const finishDate = new Date(b.finishedAt ?? b.lastOpenedAt);
      return finishDate.getFullYear() === currentYear;
    });
  }, [books, currentYear]);

  const yearlyBooksPct =
    goals.yearlyBooksTarget > 0
      ? Math.round((finishedBooksThisYear.length / goals.yearlyBooksTarget) * 100)
      : 0;

  // Streak calculation (current & best)
  const { currentStreak, bestStreak, totalActiveDays } = useMemo(() => {
    let current = 0;
    const todayMet = isDailyGoalMet(logsByDate.get(todayKey), goals);
    let cursor = todayMet ? new Date(today) : addDays(today, -1);

    while (true) {
      const key = getLocalDateKey(cursor);
      if (isDailyGoalMet(logsByDate.get(key), goals)) {
        current++;
        cursor = addDays(cursor, -1);
      } else {
        break;
      }
    }

    // Best streak across all logged dates
    const metDates = logs
      .filter((l) => isDailyGoalMet(l, goals))
      .map((l) => l.date)
      .sort();

    let best = 0;
    let run = 0;
    let prevDateObj: Date | null = null;

    for (const dStr of metDates) {
      const [y, m, d] = dStr.split('-').map(Number);
      const currObj = new Date(y, m - 1, d);
      if (prevDateObj) {
        const diffDays = Math.round((currObj.getTime() - prevDateObj.getTime()) / 86400000);
        run = diffDays === 1 ? run + 1 : 1;
      } else {
        run = 1;
      }
      if (run > best) best = run;
      prevDateObj = currObj;
    }

    const activeDays = logs.filter((l) => l.pagesRead > 0 || l.secondsRead >= 60).length;
    return { currentStreak: current, bestStreak: Math.max(best, current), totalActiveDays: activeDays };
  }, [logs, logsByDate, goals, today, todayKey]);

  // Last 14 days data for chart
  const last14Days = useMemo(() => {
    const items: Array<{
      dateKey: string;
      dayLabel: string;
      fullDate: string;
      isToday: boolean;
      pages: number;
      minutes: number;
      goalMet: boolean;
    }> = [];

    for (let i = 13; i >= 0; i--) {
      const d = addDays(today, -i);
      const key = getLocalDateKey(d);
      const log = logsByDate.get(key);
      items.push({
        dateKey: key,
        dayLabel: formatShortDay(d),
        fullDate: formatDayMonth(d),
        isToday: i === 0,
        pages: log?.pagesRead ?? 0,
        minutes: Math.floor((log?.secondsRead ?? 0) / 60),
        goalMet: isDailyGoalMet(log, goals),
      });
    }
    return items;
  }, [today, logsByDate, goals]);

  const weeklyTotals = useMemo(() => {
    const last7 = last14Days.slice(-7);
    return {
      pages: last7.reduce((sum, d) => sum + d.pages, 0),
      minutes: last7.reduce((sum, d) => sum + d.minutes, 0),
      metDays: last7.filter((d) => d.goalMet).length,
    };
  }, [last14Days]);

  const chartTarget =
    chartMetric === 'pages'
      ? goals.dailyPagesEnabled
        ? goals.dailyPagesTarget
        : 0
      : goals.dailyMinutesEnabled
        ? goals.dailyMinutesTarget
        : 0;

  const chartMax = useMemo(() => {
    const maxVal = Math.max(
      ...last14Days.map((d) => (chartMetric === 'pages' ? d.pages : d.minutes)),
      chartTarget,
      1
    );
    return Math.ceil(maxVal * 1.15);
  }, [last14Days, chartMetric, chartTarget]);

  // Books currently in progress (for pace estimates)
  const inProgressBooks = useMemo(() => {
    const reading = books.filter((b) => b.totalPages > 1 && b.currentPage < b.totalPages);
    return reading.slice(0, 4);
  }, [books]);

  const openConfigModal = () => {
    setDraftGoals({ ...goals });
    setConfigModalOpen(true);
  };

  const handleToggleGoalsEnabled = async (nextEnabled: boolean) => {
    await onSaveGoals({ ...goals, enabled: nextEnabled });
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingGoals(true);
    try {
      await onSaveGoals({
        ...draftGoals,
        dailyPagesTarget: Math.max(1, Math.min(500, Math.round(draftGoals.dailyPagesTarget || 1))),
        dailyMinutesTarget: Math.max(1, Math.min(600, Math.round(draftGoals.dailyMinutesTarget || 1))),
        yearlyBooksTarget: Math.max(1, Math.min(365, Math.round(draftGoals.yearlyBooksTarget || 1))),
      });
      setConfigModalOpen(false);
    } finally {
      setSavingGoals(false);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const pages = Math.max(0, Math.round(Number(manualPages) || 0));
    const mins = Math.max(0, Math.round(Number(manualMinutes) || 0));
    if (pages === 0 && mins === 0) return;

    setSavingManual(true);
    try {
      await onLogManualReading({ pagesDelta: pages, secondsDelta: mins * 60 });
      setManualModalOpen(false);
    } finally {
      setSavingManual(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 md:p-10 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-700 mb-1">
            Constância & Progresso
          </p>
          <h1 className="font-display text-4xl md:text-5xl text-stone-900 leading-none">
            Metas de Leitura
          </h1>
          <p className="text-stone-500 text-sm mt-2">
            Acompanhe seu ritmo diário e anual. O progresso é registrado automaticamente enquanto você lê.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {goals.enabled ? (
            <>
              <button
                type="button"
                onClick={() => handleToggleGoalsEnabled(false)}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white hover:bg-rose-50 border border-stone-200/90 hover:border-rose-200 text-stone-600 hover:text-rose-700 text-sm font-medium shadow-2xs transition cursor-pointer"
                title="Desativar acompanhamento e indicadores de metas"
              >
                <Power className="w-4 h-4" />
                Desativar metas
              </button>
              <button
                type="button"
                onClick={() => setManualModalOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-stone-100 border border-stone-200/90 text-stone-700 text-sm font-medium shadow-2xs transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Registrar leitura
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => handleToggleGoalsEnabled(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium shadow-xs transition cursor-pointer"
            >
              <Power className="w-4 h-4" />
              Ativar metas
            </button>
          )}
          <button
            type="button"
            onClick={openConfigModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-amber-50 text-sm font-medium shadow-xs transition cursor-pointer"
          >
            <Settings2 className="w-4 h-4" />
            Configurar metas
          </button>
        </div>
      </div>

      {!goals.enabled ? (
        <div className="bg-white rounded-3xl border border-stone-200/90 p-10 md:p-14 text-center shadow-2xs max-w-2xl mx-auto mt-6">
          <div className="w-14 h-14 rounded-2xl bg-stone-100 border border-stone-200 text-stone-500 flex items-center justify-center mx-auto mb-4">
            <Power className="w-6 h-6" />
          </div>
          <h2 className="font-display text-3xl text-stone-900 mb-2">
            Metas de leitura desativadas
          </h2>
          <p className="text-sm text-stone-500 leading-relaxed max-w-md mx-auto mb-6">
            O acompanhamento automático e os indicadores de meta no leitor estão pausados. Seu histórico anterior continua salvo e pode ser retomado quando quiser.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => handleToggleGoalsEnabled(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-amber-50 text-sm font-medium shadow-xs transition cursor-pointer"
            >
              <Power className="w-4 h-4" />
              Ativar metas de leitura
            </button>
            <button
              type="button"
              onClick={openConfigModal}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-sm font-medium transition cursor-pointer"
            >
              <Settings2 className="w-4 h-4" />
              Personalizar antes
            </button>
          </div>
        </div>
      ) : (
        <>

      {/* Hero Goal Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 mb-6">
        {/* Daily Pages Card */}
        <div className="bg-white rounded-2xl border border-stone-200/90 p-5 shadow-2xs flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-500 mb-1.5">
              <BookOpen className="w-3.5 h-3.5 text-amber-600" />
              Páginas hoje
            </div>
            {goals.dailyPagesEnabled ? (
              <>
                <div className="flex items-baseline gap-1.5">
                  <span className="font-display text-4xl text-stone-900 leading-none">
                    {pagesToday}
                  </span>
                  <span className="text-sm text-stone-400 font-medium">
                    / {goals.dailyPagesTarget} págs
                  </span>
                </div>
                <p className="text-xs mt-2.5 text-stone-500">
                  {pagesToday >= goals.dailyPagesTarget ? (
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Meta diária concluída!
                    </span>
                  ) : (
                    <>
                      Faltam{' '}
                      <strong className="text-stone-800">
                        {goals.dailyPagesTarget - pagesToday}
                      </strong>{' '}
                      páginas hoje
                    </>
                  )}
                </p>
              </>
            ) : (
              <>
                <span className="font-display text-4xl text-stone-900 leading-none block">
                  {pagesToday}
                </span>
                <p className="text-xs mt-2.5 text-stone-400">Meta de páginas desativada</p>
              </>
            )}
          </div>

          {goals.dailyPagesEnabled && (
            <ProgressRing
              percent={pagesPct}
              colorClass={pagesToday >= goals.dailyPagesTarget ? 'text-emerald-500' : 'text-amber-500'}
            >
              <span className="text-sm font-bold text-stone-800">{Math.min(999, pagesPct)}%</span>
            </ProgressRing>
          )}
        </div>

        {/* Daily Time Card */}
        <div className="bg-white rounded-2xl border border-stone-200/90 p-5 shadow-2xs flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-500 mb-1.5">
              <Clock className="w-3.5 h-3.5 text-sky-600" />
              Tempo hoje
            </div>
            {goals.dailyMinutesEnabled ? (
              <>
                <div className="flex items-baseline gap-1.5">
                  <span className="font-display text-4xl text-stone-900 leading-none">
                    {minutesToday}
                  </span>
                  <span className="text-sm text-stone-400 font-medium">
                    / {goals.dailyMinutesTarget} min
                  </span>
                </div>
                <p className="text-xs mt-2.5 text-stone-500">
                  {minutesToday >= goals.dailyMinutesTarget ? (
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Meta de tempo batida!
                    </span>
                  ) : (
                    <>
                      Faltam{' '}
                      <strong className="text-stone-800">
                        {goals.dailyMinutesTarget - minutesToday} min
                      </strong>{' '}
                      hoje
                    </>
                  )}
                </p>
              </>
            ) : (
              <>
                <span className="font-display text-4xl text-stone-900 leading-none block">
                  {formatMinutesLabel(minutesToday)}
                </span>
                <p className="text-xs mt-2.5 text-stone-400">Meta de tempo desativada</p>
              </>
            )}
          </div>

          {goals.dailyMinutesEnabled && (
            <ProgressRing
              percent={minutesPct}
              colorClass={minutesToday >= goals.dailyMinutesTarget ? 'text-emerald-500' : 'text-sky-500'}
            >
              <span className="text-sm font-bold text-stone-800">{Math.min(999, minutesPct)}%</span>
            </ProgressRing>
          )}
        </div>

        {/* Streak Card */}
        <div className="bg-gradient-to-br from-[#faf7f0] to-[#f3ead8] rounded-2xl border border-amber-300/60 p-5 shadow-2xs flex items-center justify-between gap-4 md:col-span-2 lg:col-span-1">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 mb-1.5">
              <Flame className="w-3.5 h-3.5 text-amber-600" />
              Sequência atual
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="font-display text-4xl text-stone-900 leading-none">
                {currentStreak}
              </span>
              <span className="text-sm text-stone-600 font-medium">
                {currentStreak === 1 ? 'dia seguido' : 'dias seguidos'}
              </span>
            </div>
            <div className="flex items-center gap-3 mt-2.5 text-xs text-stone-600">
              <span className="inline-flex items-center gap-1">
                <Award className="w-3.5 h-3.5 text-amber-700" />
                Recorde: <strong className="text-stone-900">{bestStreak}d</strong>
              </span>
              <span className="text-stone-400">·</span>
              <span>
                <strong className="text-stone-900">{totalActiveDays}</strong>{' '}
                {totalActiveDays === 1 ? 'dia lido' : 'dias lidos'}
              </span>
            </div>
          </div>

          <div className="w-16 h-16 rounded-2xl bg-amber-400/25 border border-amber-400/40 flex items-center justify-center shrink-0">
            <Flame
              className={`w-8 h-8 ${currentStreak > 0 ? 'text-amber-600' : 'text-stone-400'}`}
            />
          </div>
        </div>
      </div>

      {/* Yearly Books Goal + 14-day Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        {/* 14-day Activity Chart */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-stone-200/90 p-6 shadow-2xs flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-700">
                <TrendingUp className="w-4 h-4 text-amber-600" />
                Atividade nos últimos 14 dias
              </div>
              <p className="text-xs text-stone-500 mt-0.5">
                Últimos 7 dias: <strong className="text-stone-800">{weeklyTotals.pages} páginas</strong> ·{' '}
                <strong className="text-stone-800">{formatMinutesLabel(weeklyTotals.minutes)}</strong> ·{' '}
                <strong className="text-emerald-700">{weeklyTotals.metDays}/7</strong> metas batidas
              </p>
            </div>

            <div className="inline-flex rounded-xl bg-stone-100 p-1 self-start">
              <button
                type="button"
                onClick={() => setChartMetric('pages')}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                  chartMetric === 'pages'
                    ? 'bg-white text-stone-900 shadow-2xs'
                    : 'text-stone-500 hover:text-stone-800'
                }`}
              >
                Páginas
              </button>
              <button
                type="button"
                onClick={() => setChartMetric('minutes')}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                  chartMetric === 'minutes'
                    ? 'bg-white text-stone-900 shadow-2xs'
                    : 'text-stone-500 hover:text-stone-800'
                }`}
              >
                Minutos
              </button>
            </div>
          </div>

          <div className="relative h-48 mt-2 flex items-end gap-1.5 sm:gap-2.5 pt-4">
            {/* Target reference line */}
            {chartTarget > 0 && (
              <div
                className="absolute left-0 right-0 border-t border-dashed border-amber-400/80 pointer-events-none z-10 flex justify-end"
                style={{ bottom: `${Math.min(96, (chartTarget / chartMax) * 100)}%` }}
              >
                <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded -translate-y-1/2 border border-amber-200/80">
                  Meta: {chartTarget}
                  {chartMetric === 'pages' ? 'p' : 'm'}
                </span>
              </div>
            )}

            {last14Days.map((day) => {
              const value = chartMetric === 'pages' ? day.pages : day.minutes;
              const heightPct = value > 0 ? Math.max(6, (value / chartMax) * 100) : 0;
              const hitTarget = chartTarget > 0 && value >= chartTarget;
              const isSelected = activeChartDayKey === day.dateKey;

              return (
                <button
                  type="button"
                  key={day.dateKey}
                  onClick={() =>
                    setActiveChartDayKey((prev) => (prev === day.dateKey ? null : day.dateKey))
                  }
                  className="flex-1 h-full flex flex-col items-center justify-end group relative cursor-pointer focus:outline-none"
                >
                  {/* Hover / Tap Tooltip */}
                  <div
                    className={`${
                      isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                    } pointer-events-none transition-opacity absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap bg-stone-900 text-amber-50 text-[10px] font-medium px-2 py-1 rounded-lg shadow-md z-20`}
                  >
                    {day.fullDate}: {day.pages} págs · {day.minutes} min
                  </div>

                  <div className="w-full flex-1 flex items-end">
                    <div
                      className={`w-full rounded-t-lg transition-all duration-300 ${
                        value === 0
                          ? 'bg-stone-100 h-1'
                          : hitTarget
                            ? 'bg-emerald-500 group-hover:bg-emerald-600'
                            : day.isToday
                              ? 'bg-amber-500 group-hover:bg-amber-600'
                              : 'bg-amber-300/90 group-hover:bg-amber-400'
                      }`}
                      style={value > 0 ? { height: `${heightPct}%` } : undefined}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 mt-2">
            {last14Days.map((day, idx) => (
              <div key={day.dateKey} className="flex-1 text-center">
                <span
                  className={`text-[9px] sm:text-[10px] block leading-none ${
                    day.isToday ? 'font-bold text-stone-900' : 'text-stone-400'
                  } ${!day.isToday && idx % 2 === 1 ? 'hidden sm:block' : ''}`}
                >
                  {day.isToday ? 'Hoje' : day.dayLabel}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Yearly Books Goal Card */}
        <div className="bg-white rounded-2xl border border-stone-200/90 p-6 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-700">
                <BookCheck className="w-4 h-4 text-emerald-600" />
                Meta anual de livros ({currentYear})
              </div>
              {goals.yearlyBooksEnabled && finishedBooksThisYear.length >= goals.yearlyBooksTarget && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-semibold">
                  <Sparkles className="w-3 h-3" />
                  Batida!
                </span>
              )}
            </div>

            {goals.yearlyBooksEnabled ? (
              <>
                <div className="flex items-baseline gap-2 mb-3">
                  <span className="font-display text-5xl text-stone-900 leading-none">
                    {finishedBooksThisYear.length}
                  </span>
                  <span className="text-sm text-stone-400 font-medium">
                    de {goals.yearlyBooksTarget} livros
                  </span>
                </div>

                <div className="w-full h-2.5 rounded-full bg-stone-100 overflow-hidden mb-2">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      finishedBooksThisYear.length >= goals.yearlyBooksTarget
                        ? 'bg-emerald-500'
                        : 'bg-stone-900'
                    }`}
                    style={{ width: `${Math.min(100, yearlyBooksPct)}%` }}
                  />
                </div>
                <p className="text-xs text-stone-500 mb-5">
                  {finishedBooksThisYear.length >= goals.yearlyBooksTarget
                    ? 'Parabéns! Você atingiu sua meta anual de leitura.'
                    : `${yearlyBooksPct}% concluído · faltam ${goals.yearlyBooksTarget - finishedBooksThisYear.length} ${
                        goals.yearlyBooksTarget - finishedBooksThisYear.length === 1 ? 'livro' : 'livros'
                      }.`}
                </p>
              </>
            ) : (
              <p className="text-xs text-stone-500 mb-5">
                Meta anual desativada. Você concluiu{' '}
                <strong className="text-stone-800">{finishedBooksThisYear.length}</strong>{' '}
                {finishedBooksThisYear.length === 1 ? 'livro' : 'livros'} em {currentYear}.
              </p>
            )}

            {finishedBooksThisYear.length > 0 ? (
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">
                  Concluídos em {currentYear}
                </p>
                <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                  {finishedBooksThisYear.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => onOpenBook(b)}
                      className="w-full text-left flex items-center gap-2.5 p-2 rounded-xl bg-stone-50 hover:bg-amber-50/70 border border-stone-200/70 transition cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-stone-800 truncate">{b.title}</p>
                        {b.author && (
                          <p className="text-[10px] text-stone-400 truncate">{b.author}</p>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-[#faf7f0] border border-stone-200/80 text-xs text-stone-500 leading-relaxed">
                Quando você chegar à última página de um livro no leitor, ele aparecerá aqui
                automaticamente.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Pace Forecast for Books in Progress */}
      {inProgressBooks.length > 0 && (
        <div className="bg-white rounded-2xl border border-stone-200/90 p-6 shadow-2xs">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-stone-700">
              <Calendar className="w-4 h-4 text-amber-600" />
              Previsão para suas leituras em andamento
            </div>
            {goals.dailyPagesEnabled && (
              <span className="text-xs text-stone-400">
                Baseado na meta de {goals.dailyPagesTarget} págs/dia
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {inProgressBooks.map((book) => {
              const remaining = Math.max(0, book.totalPages - book.currentPage);
              const pct = Math.round((book.currentPage / Math.max(1, book.totalPages)) * 100);
              const daysLeft =
                goals.dailyPagesEnabled && goals.dailyPagesTarget > 0
                  ? Math.ceil(remaining / goals.dailyPagesTarget)
                  : null;

              return (
                <div
                  key={book.id}
                  className="flex items-center gap-3.5 p-3.5 rounded-xl bg-[#faf7f0]/80 border border-stone-200/80 hover:border-amber-300 transition"
                >
                  <div className="w-11 h-14 rounded-lg bg-stone-200 overflow-hidden shrink-0 border border-stone-200 flex items-center justify-center">
                    {book.coverDataUrl ? (
                      <img
                        src={book.coverDataUrl}
                        alt={book.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <BookOpen className="w-4 h-4 text-stone-400" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <h4 className="text-sm font-semibold text-stone-900 truncate">{book.title}</h4>
                    <div className="flex items-center gap-2 mt-1">
                      <div className="flex-1 h-1.5 rounded-full bg-stone-200 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-amber-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="text-[11px] font-medium text-stone-500 shrink-0">
                        {pct}%
                      </span>
                    </div>
                    <p className="text-[11px] text-stone-500 mt-1">
                      Faltam <strong className="text-stone-700">{remaining} págs</strong>
                      {daysLeft !== null && (
                        <>
                          {' '}
                          · ~<strong className="text-amber-800">{daysLeft}</strong>{' '}
                          {daysLeft === 1 ? 'dia' : 'dias'}
                        </>
                      )}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenBook(book)}
                    className="px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-amber-50 text-xs font-medium shrink-0 transition cursor-pointer"
                  >
                    Ler
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
        </>
      )}

      {/* Configure Goals Modal */}
      {configModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-stone-950/45 backdrop-blur-xs flex items-center justify-center p-4 animate-dialog-backdrop"
          onClick={() => setConfigModalOpen(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveConfig}
            className="bg-[#faf7f0] border border-stone-200 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden animate-dialog-panel"
          >
            <div className="p-6 pb-5">
              <div className="flex items-start justify-between gap-4 mb-5">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-700 mb-1">
                    <Target className="w-3.5 h-3.5" />
                    Personalizar ritmo
                  </div>
                  <h3 className="font-display text-3xl text-stone-900 leading-none">
                    Configurar Metas
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setConfigModalOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-stone-200/70 text-stone-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Master Toggle */}
              <div className="mb-4 p-3.5 rounded-xl bg-white border border-stone-200 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-stone-900">Ativar metas de leitura</p>
                  <p className="text-[11px] text-stone-500">
                    Desative para ocultar os indicadores e pausar o registro automático
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={draftGoals.enabled}
                  onClick={() => setDraftGoals((prev) => ({ ...prev, enabled: !prev.enabled }))}
                  className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                    draftGoals.enabled ? 'bg-stone-900' : 'bg-stone-300'
                  }`}
                >
                  <span
                    className={`block w-4.5 h-4.5 rounded-full bg-white shadow-xs transition-transform ${
                      draftGoals.enabled ? 'translate-x-5.5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {/* Quick Presets */}
              <div className={`mb-5 transition-opacity ${!draftGoals.enabled ? 'opacity-45 pointer-events-none' : ''}`}>
                <p className="text-xs font-medium text-stone-500 mb-2">Perfis rápidos</p>
                <div className="grid grid-cols-3 gap-2">
                  {GOAL_PRESETS.map((preset) => {
                    const isSelected =
                      draftGoals.dailyPagesTarget === preset.dailyPagesTarget &&
                      draftGoals.dailyMinutesTarget === preset.dailyMinutesTarget &&
                      draftGoals.yearlyBooksTarget === preset.yearlyBooksTarget;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          setDraftGoals((prev) => ({
                            ...prev,
                            enabled: true,
                            dailyPagesEnabled: true,
                            dailyMinutesEnabled: true,
                            yearlyBooksEnabled: true,
                            dailyPagesTarget: preset.dailyPagesTarget,
                            dailyMinutesTarget: preset.dailyMinutesTarget,
                            yearlyBooksTarget: preset.yearlyBooksTarget,
                          }))
                        }
                        className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                          isSelected
                            ? 'bg-amber-100/80 border-amber-400 text-stone-900 shadow-2xs'
                            : 'bg-white border-stone-200 hover:border-stone-300 text-stone-700'
                        }`}
                      >
                        <p className="text-xs font-semibold">{preset.label}</p>
                        <p className="text-[10px] text-stone-500 mt-0.5">
                          {preset.dailyPagesTarget}p · {preset.dailyMinutesTarget}m · {preset.yearlyBooksTarget}/ano
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Individual Goal Rows */}
              <div className={`space-y-3 transition-opacity ${!draftGoals.enabled ? 'opacity-45 pointer-events-none' : ''}`}>
                {/* Daily Pages */}
                <div className="p-3.5 rounded-xl bg-white border border-stone-200 flex items-center justify-between gap-4">
                  <label className="flex items-center gap-3 cursor-pointer flex-1">
                    <input
                      type="checkbox"
                      checked={draftGoals.dailyPagesEnabled}
                      onChange={(e) =>
                        setDraftGoals((prev) => ({ ...prev, dailyPagesEnabled: e.target.checked }))
                      }
                      className="w-4 h-4 accent-stone-900 rounded cursor-pointer"
                    />
                    <div>
                      <p className="text-sm font-medium text-stone-900">Páginas por dia</p>
                      <p className="text-[11px] text-stone-500">
                        Contabilizadas automaticamente ao avançar páginas
                      </p>
                    </div>
                  </label>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      type="number"
                      min={1}
                      max={500}
                      disabled={!draftGoals.dailyPagesEnabled}
                      value={draftGoals.dailyPagesTarget}
                      onChange={(e) =>
                        setDraftGoals((prev) => ({
                          ...prev,
                          dailyPagesTarget: Number(e.target.value),
                        }))
                      }
                      className="w-20 px-2.5 py-1.5 rounded-lg bg-[#faf7f0] border border-stone-200 text-sm font-semibold text-center text-stone-900 disabled:opacity-40 focus:outline-none focus:ring-2 focus:ring-amber-400"
                    />
                    <span className="text-xs text-stone-500 w-9">págs</span>
                  </div>
                </div>

                {/* Daily Minutes */}
                <div className="p-3.5 rounded-xl bg-white border border-stone-200 flex items-center justify-between gap-4">
                  <label className="flex items-center gap-3 cursor-pointer flex-1">
                    <input
                      type="checkbox"
                      checked={draftGoals.dailyMinutesEnabled}
                      onChange={(e) =>
                        setDraftGoals((prev) => ({
                          ...prev,
                          dailyMinutesEnabled: e.target.checked,
                        }))
                      }
                      className="w-4 h-4 accent-stone-900 rounded cursor-pointer"
                    />
                    <div>
                      <p className="text-sm font-medium text-stone-900">Tempo diário de leitura</p>
                      <p className="text-[11px] text-stone-500">
                        Medido automaticamente com o livro aberto
                      </p>
                    </div>
                  </label>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      type="number"
                      min={1}
                      max={600}
                      disabled={!draftGoals.dailyMinutesEnabled}
                      value={draftGoals.dailyMinutesTarget}
                      onChange={(e) =>
                        setDraftGoals((prev) => ({
                          ...prev,
                          dailyMinutesTarget: Number(e.target.value),
                        }))
                      }
                      className="w-20 px-2.5 py-1.5 rounded-lg bg-[#faf7f0] border border-stone-200 text-sm font-semibold text-center text-stone-900 disabled:opacity-40 focus:outline-none focus:ring-2 focus:ring-amber-400"
                    />
                    <span className="text-xs text-stone-500 w-9">min</span>
                  </div>
                </div>

                {/* Yearly Books */}
                <div className="p-3.5 rounded-xl bg-white border border-stone-200 flex items-center justify-between gap-4">
                  <label className="flex items-center gap-3 cursor-pointer flex-1">
                    <input
                      type="checkbox"
                      checked={draftGoals.yearlyBooksEnabled}
                      onChange={(e) =>
                        setDraftGoals((prev) => ({
                          ...prev,
                          yearlyBooksEnabled: e.target.checked,
                        }))
                      }
                      className="w-4 h-4 accent-stone-900 rounded cursor-pointer"
                    />
                    <div>
                      <p className="text-sm font-medium text-stone-900">
                        Livros concluídos em {currentYear}
                      </p>
                      <p className="text-[11px] text-stone-500">
                        Meta anual de obras finalizadas na estante
                      </p>
                    </div>
                  </label>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      type="number"
                      min={1}
                      max={365}
                      disabled={!draftGoals.yearlyBooksEnabled}
                      value={draftGoals.yearlyBooksTarget}
                      onChange={(e) =>
                        setDraftGoals((prev) => ({
                          ...prev,
                          yearlyBooksTarget: Number(e.target.value),
                        }))
                      }
                      className="w-20 px-2.5 py-1.5 rounded-lg bg-[#faf7f0] border border-stone-200 text-sm font-semibold text-center text-stone-900 disabled:opacity-40 focus:outline-none focus:ring-2 focus:ring-amber-400"
                    />
                    <span className="text-xs text-stone-500 w-9">livros</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-[#f3efe5]/75 border-t border-stone-200/80 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfigModalOpen(false)}
                className="px-4 py-2 rounded-xl text-sm font-medium text-stone-600 hover:bg-stone-200/70 transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingGoals}
                className="px-5 py-2 rounded-xl text-sm font-medium bg-stone-900 hover:bg-stone-800 text-amber-50 shadow-xs transition disabled:opacity-60 cursor-pointer"
              >
                {savingGoals ? 'Salvando...' : 'Salvar metas'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Manual Reading Log Modal */}
      {manualModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-stone-950/45 backdrop-blur-xs flex items-center justify-center p-4 animate-dialog-backdrop"
          onClick={() => setManualModalOpen(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleManualSubmit}
            className="bg-[#faf7f0] border border-stone-200 rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden animate-dialog-panel"
          >
            <div className="p-6 pb-5">
              <div className="flex items-start justify-between gap-4 mb-4">
                <div>
                  <h3 className="font-display text-2xl text-stone-900 leading-tight">
                    Registrar leitura de hoje
                  </h3>
                  <p className="text-xs text-stone-500 mt-1">
                    Ideal para somar páginas ou minutos lidos fora do aplicativo (ex: livro físico).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setManualModalOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-stone-200/70 text-stone-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1.5">
                    Páginas lidas
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    value={manualPages}
                    onChange={(e) => setManualPages(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-white border border-stone-200 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1.5">
                    Minutos lidos
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={600}
                    value={manualMinutes}
                    onChange={(e) => setManualMinutes(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-white border border-stone-200 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-[#f3efe5]/75 border-t border-stone-200/80 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setManualModalOpen(false)}
                className="px-4 py-2 rounded-xl text-sm font-medium text-stone-600 hover:bg-stone-200/70 transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingManual}
                className="px-5 py-2 rounded-xl text-sm font-medium bg-stone-900 hover:bg-stone-800 text-amber-50 shadow-xs transition disabled:opacity-60 cursor-pointer"
              >
                {savingManual ? 'Adicionando...' : 'Adicionar a hoje'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
