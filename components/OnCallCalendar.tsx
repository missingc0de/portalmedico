import React, { useState, useMemo } from 'react';
import { OnCallSchedule, SpecialEvent, User } from '../types';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon } from 'lucide-react';

interface OnCallCalendarProps {
  initialDate?: Date;
  onCallData?: OnCallSchedule;
  onCallScheduleData?: OnCallSchedule;
  specialEventsData?: Record<number, Record<number, Record<number, SpecialEvent[]>>>;
  dynamicEvents?: SpecialEvent[];
  loggedInUser?: User;
  compact?: boolean;
  onSelectMenuItem?: (view: any) => void;
}

const OnCallCalendar: React.FC<OnCallCalendarProps> = ({ 
  initialDate, 
  onCallData: propOnCallData,
  onCallScheduleData, 
  specialEventsData = {}, 
}) => {
  const onCallData = propOnCallData || onCallScheduleData || {};
  // Always default to November 2026 as requested
  const november2026Default = useMemo(() => new Date(2026, 10, 1), []);
  const [currentDisplayDate, setCurrentDisplayDate] = useState<Date>(initialDate || november2026Default);
  
  const today = useMemo(() => new Date(), []);

  const monthName = useMemo(() => {
    return currentDisplayDate.toLocaleDateString('es-ES', { month: 'long' });
  }, [currentDisplayDate]);

  const year = useMemo(() => {
    return currentDisplayDate.getFullYear();
  }, [currentDisplayDate]);

  const daysInMonth = useMemo(() => {
    return new Date(currentDisplayDate.getFullYear(), currentDisplayDate.getMonth() + 1, 0).getDate();
  }, [currentDisplayDate]);

  const firstDayOfMonth = useMemo(() => {
    const day = new Date(currentDisplayDate.getFullYear(), currentDisplayDate.getMonth(), 1).getDay();
    return day === 0 ? 6 : day - 1;
  }, [currentDisplayDate]);

  // ALL UPPERCASE last name formatter (e.g. "ROJAS", "VEGA", "CUELLO")
  const getLastNameUpper = (fullName: string): string => {
    if (!fullName) return "";
    const nameWithoutAnnotation = fullName.split('[')[0].trim();
    const parts = nameWithoutAnnotation.split(' ');
    const lastName = parts[parts.length - 1];
    if (!lastName) return "";
    return lastName.toUpperCase();
  };

  const getDayEvents = (targetDate: Date) => {
      const tgtYear = targetDate.getFullYear();
      const tgtMonth = targetDate.getMonth();
      const tgtDay = targetDate.getDate();

      const legacyEventsMap = (specialEventsData?.[tgtYear]?.[tgtMonth]) || {};
      const currentYearData = onCallData?.[tgtYear] || {};
      const currentMonthData = currentYearData?.[tgtMonth] || {};
      
      const doctors = currentMonthData?.[tgtDay] || [];
      const legacyEvents = legacyEventsMap?.[tgtDay] || [];

      return {
          doctors,
          legacyEvents,
      };
  };

  const navigateDate = (direction: 'prev' | 'next' | 'today') => {
    if (direction === 'today') {
      setCurrentDisplayDate(new Date());
      return;
    }
    setCurrentDisplayDate(prev => {
        const d = new Date(prev);
        d.setMonth(direction === 'prev' ? d.getMonth() - 1 : d.getMonth() + 1);
        return d;
    });
  };

  // Render Month View: day numbers in top-left corner, Sat & Sun with subtle reddish tint
  const renderMonthView = () => {
    const cells = [];
    const isAugust2026 = year === 2026 && currentDisplayDate.getMonth() === 7;
    const isNovember = currentDisplayDate.getMonth() === 10;
    const omitSundayNov1 = isNovember && (year === 2026 || new Date(year, 10, 1).getDay() === 0);

    const startDayNumber = isAugust2026 ? 3 : omitSundayNov1 ? 2 : 1;
    const paddingCells = (isAugust2026 || omitSundayNov1) ? 0 : firstDayOfMonth;

    // Empty padding cells for Monday-first layout
    for (let i = 0; i < paddingCells; i++) {
        cells.push(<div key={`empty-${i}`} className="bg-transparent border-none"></div>);
    }

    for (let day = startDayNumber; day <= daysInMonth; day++) {
        const tgtDate = new Date(year, currentDisplayDate.getMonth(), day);
        const dayOfWeekIndex = tgtDate.getDay(); // 0 is Sun, 6 is Sat
        const isWeekend = dayOfWeekIndex === 0 || dayOfWeekIndex === 6;

        const { doctors, legacyEvents } = getDayEvents(tgtDate);

        const isCurrentDay = today.getDate() === day &&
                             today.getMonth() === currentDisplayDate.getMonth() &&
                             today.getFullYear() === year;

        const hasFeriado = legacyEvents.some(e => !e.noBackground);

        // Rectangular cell styling: Sat/Sun highlighted with subtle reddish tint bg-rose-50/70 border-rose-200/80
        let cellClasses = "relative p-1.5 h-[78px] sm:h-[86px] flex flex-col text-xs overflow-hidden rounded-md shadow-2xs border transition-all duration-150";
        
        if (isCurrentDay) {
            cellClasses += " ring-2 ring-sky-500 bg-sky-50 dark:bg-[#1E1F2A] border-sky-300 dark:border-sky-500";
        } else if (hasFeriado) {
            cellClasses += " bg-emerald-100/90 dark:bg-[#262738] border-emerald-300 dark:border-[#383A4E] text-emerald-900 dark:text-emerald-300 font-semibold";
        } else if (isWeekend) {
            cellClasses += " bg-rose-50/70 dark:bg-[#262738] border-rose-200/80 dark:border-[#383A4E] hover:border-rose-300 dark:hover:border-[#89B1D6]/50 hover:shadow-xs";
        } else {
            cellClasses += " bg-white dark:bg-[#1E1F2A] border-slate-300 dark:border-[#2E303E] hover:border-slate-400 dark:hover:border-[#89B1D6]/50 hover:shadow-xs";
        }

        cells.push(
            <div 
                key={day} 
                className={cellClasses}
            >
                {/* Day Header number positioned in TOP-LEFT corner closer to edges */}
                <div className="flex justify-between items-center mb-0.5 shrink-0 pl-0.5 pt-0.5">
                    <span className={`font-semibold text-[11px] ${
                      isCurrentDay 
                        ? 'bg-sky-500 text-white rounded-full w-4 h-4 flex items-center justify-center font-semibold font-sans shadow-2xs text-[10px]' 
                        : (isWeekend ? 'text-rose-800 dark:text-rose-400 font-bold' : 'text-slate-800 dark:text-white')
                    }`}>
                        {day}
                    </span>
                </div>

                {/* Day cell body listing doctors in ALL UPPERCASE (ROJAS) */}
                <div className="flex-1 flex flex-col gap-0.5 overflow-y-auto custom-scrollbar pr-0.5 pl-0.5">
                    
                    {/* Feriado Banner */}
                    {legacyEvents.filter(e => e && e.title && typeof e.title === 'string' && e.creator === 'system' && !e.title.toUpperCase().startsWith('CONTINUIDAD') && !e.title.toUpperCase().startsWith('[C]')).map(evt => (
                      <div 
                        key={evt.id}
                        className={`text-[9px] uppercase font-semibold tracking-tight leading-tight ${
                          evt.noBackground ? 'text-sky-900' : 'text-emerald-800'
                        }`}
                        title={evt.title}
                      >
                        {evt.title}
                      </div>
                    ))}

                    {/* Doctors on call: ALL UPPERCASE (ROJAS, VEGA) */}
                    {doctors.length > 0 && doctors.map((docName, idx) => {
                      const displayName = getLastNameUpper(docName);
                      return (
                        <div 
                          key={idx} 
                          className={`text-[10px] font-normal leading-tight truncate ${
                            idx === 0 ? 'font-bold text-slate-900 dark:text-white' : 'font-normal text-slate-500 dark:text-[#89B1D6]'
                          }`} 
                          title={docName}
                        >
                          {displayName}
                        </div>
                      );
                    })}

                </div>
            </div>
        );
    }

    const daysOfWeek = ['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'];

    return (
        <div className="bg-white dark:bg-[#1A1B26] rounded-xl shadow-md border-[1.5px] border-slate-300 dark:border-[#2E303E] p-4 sm:p-5 pt-3 sm:pt-3.5 flex flex-col w-full font-sans">
            
            {/* Top Card Header with Calendar Icon */}
            <div className="flex items-center justify-between pb-2 mb-3 border-b border-slate-100 dark:border-[#20222F] shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <CalendarIcon className="w-4 h-4 text-sky-600 dark:text-[#89B1D6] shrink-0" />
                <h3 className="text-sm font-semibold text-slate-800 dark:text-[#89B1D6] tracking-tight uppercase truncate">
                  URGENCIA NO PROGRAMADA: {monthName} DE {year}
                </h3>
              </div>

              {/* Month Navigation Buttons */}
              <div className="flex items-center gap-1 bg-slate-50 dark:bg-[#16161E] border border-slate-200 dark:border-[#2E303E] rounded-lg p-0.5 shadow-2xs shrink-0">
                <button
                  onClick={() => navigateDate('prev')}
                  className="p-1 hover:bg-slate-200/60 dark:hover:bg-[#1E1F2A] rounded text-slate-600 dark:text-[#89B1D6] hover:text-slate-900 transition-colors cursor-pointer"
                  title="Mes anterior"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() => navigateDate('next')}
                  className="p-1 hover:bg-slate-200/60 dark:hover:bg-[#1E1F2A] rounded text-slate-600 dark:text-[#89B1D6] hover:text-slate-900 transition-colors cursor-pointer"
                  title="Siguiente mes"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Days of week Header (LUN - DOM: 7 columns) */}
            <div className="grid grid-cols-7 gap-2 text-center text-xs font-semibold text-slate-600 uppercase tracking-wide mb-2 shrink-0">
                {daysOfWeek.map((d, idx) => (
                  <div key={d} className={idx >= 5 ? 'text-rose-700 font-bold' : ''}>
                    {d}
                  </div>
                ))}
            </div>

            {/* Grid of Days */}
            <div className="grid grid-cols-7 gap-2 flex-1">
                {cells}
            </div>
        </div>
    );
  };

  return (
    <div className="w-full font-sans">
      {renderMonthView()}
    </div>
  );
};

export default OnCallCalendar;
