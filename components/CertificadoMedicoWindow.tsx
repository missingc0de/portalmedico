import React, { useState, useRef, useEffect, useCallback, lazy, Suspense } from 'react';
import { User } from '../types';
import CertificadoMedicoForm from './CertificadoMedicoForm';
import FormField from './FormField';
import RutInput, { formatRutChilean } from './RutInput';
import {
  SharedGeneratorPatientData,
  getSharedGeneratorPatient,
  setSharedGeneratorPatient,
  subscribeSharedGeneratorPatient,
} from '../services/sharedGeneratorPatient';
import { fetchActiveAvisPatient } from '../services/avisSyncService';

const OrdenLaboratorioForm = lazy(() => import('./OrdenLaboratorioForm'));
const OrdenImagenologiaForm = lazy(() => import('./OrdenImagenologiaForm'));
const RecetaMedicaForm = lazy(() => import('./RecetaMedicaForm'));

type DocWindowType = 'certificado' | 'laboratorio' | 'imagenes' | 'receta';

const DOC_OPTIONS: Array<{ id: DocWindowType; label: string }> = [
  { id: 'certificado', label: 'GENERAR CERTIFICADO MÉDICO' },
  { id: 'laboratorio', label: 'SOLICITUD DE EXÁMENES DE LABORATORIO' },
  { id: 'imagenes', label: 'SOLICITUD DE EXÁMENES DE IMÁGENES' },
  { id: 'receta', label: 'GENERAR RECETA MÉDICA' },
];

const DEFAULT_WIDTH = 680;
const DEFAULT_HEIGHT = 520;
const MIN_WIDTH = 400;
const MIN_HEIGHT = 300;

interface CertificadoMedicoWindowProps {
  isOpen: boolean;
  onClose: () => void;
  loggedInUser: User | null;
}

export const CertificadoMedicoWindow: React.FC<CertificadoMedicoWindowProps> = ({
  isOpen,
  onClose,
  loggedInUser,
}) => {
  const [activeDoc, setActiveDoc] = useState<DocWindowType>('certificado');
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [avisImportStatus, setAvisImportStatus] = useState<'idle' | 'loading' | 'ok' | 'empty'>('idle');
  const menuRef = useRef<HTMLDivElement>(null);

  const handleImportFromAvis = useCallback(async () => {
    setAvisImportStatus('loading');
    const patient = await fetchActiveAvisPatient();
    if (patient && (patient.nombre || patient.rut || patient.edad)) {
      const patch: Partial<SharedGeneratorPatientData> = {};
      if (patient.nombre) patch.nombrePaciente = patient.nombre;
      if (patient.rut) patch.rutPaciente = formatRutChilean(patient.rut);
      if (patient.edad) patch.edad = patient.edad;
      setPatientData((prev) => ({ ...prev, ...patch }));
      setSharedGeneratorPatient(patch);
      setAvisImportStatus('ok');
      window.setTimeout(() => setAvisImportStatus('idle'), 2200);
    } else {
      setAvisImportStatus('empty');
      window.setTimeout(() => setAvisImportStatus('idle'), 2500);
    }
  }, []);

  const [patientData, setPatientData] = useState<SharedGeneratorPatientData>(() => {
    const shared = getSharedGeneratorPatient();
    return {
      nombrePaciente: shared.nombrePaciente || '',
      rutPaciente: shared.rutPaciente || '',
      edad: shared.edad || '',
      direccion: shared.direccion || '',
      diagnostico: shared.diagnostico || '',
    };
  });

  useEffect(() => {
    if (!isOpen) return;
    const shared = getSharedGeneratorPatient();
    setPatientData({
      nombrePaciente: shared.nombrePaciente || '',
      rutPaciente: shared.rutPaciente || '',
      edad: shared.edad || '',
      direccion: shared.direccion || '',
      diagnostico: shared.diagnostico || '',
    });
    const unsubscribe = subscribeSharedGeneratorPatient((updated) => {
      setPatientData((prev) => ({
        nombrePaciente: updated.nombrePaciente !== undefined ? updated.nombrePaciente : (prev.nombrePaciente || ''),
        rutPaciente: updated.rutPaciente !== undefined ? updated.rutPaciente : (prev.rutPaciente || ''),
        edad: updated.edad !== undefined ? updated.edad : (prev.edad || ''),
        direccion: updated.direccion !== undefined ? updated.direccion : (prev.direccion || ''),
        diagnostico: updated.diagnostico !== undefined ? updated.diagnostico : (prev.diagnostico || ''),
      }));
    });
    return unsubscribe;
  }, [isOpen]);

  const handlePatientFieldChange = useCallback((e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setPatientData((prev) => ({ ...prev, [name]: value }));
    setSharedGeneratorPatient({ [name]: value });
  }, []);

  const handlePatientRutChange = useCallback((value: string) => {
    setPatientData((prev) => ({ ...prev, rutPaciente: value }));
    setSharedGeneratorPatient({ rutPaciente: value });
  }, []);

  const [width, setWidth] = useState(DEFAULT_WIDTH);
  const [height, setHeight] = useState(DEFAULT_HEIGHT);
  const [xOffset, setXOffset] = useState(0);

  const isDraggingRef = useRef(false);
  const [isDragging, setIsDragging] = useState(false);
  const isMovingRef = useRef(false);
  const [isMoving, setIsMoving] = useState(false);
  const dragStart = useRef({ x: 0, y: 0, width: 0, height: 0 });
  const moveStart = useRef({ x: 0, xOffset: 0 });

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsMenuOpen(false);
      }
    };
    if (isMenuOpen) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isMenuOpen]);

  const handleResizeMouseDown = (e: React.MouseEvent) => {
    isDraggingRef.current = true;
    setIsDragging(true);
    dragStart.current = { x: e.clientX, y: e.clientY, width, height };
    e.preventDefault();
  };

  const handleTopBarMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('button') || target.closest('a') || target.closest('input') || target.closest('select')) return;
    isMovingRef.current = true;
    setIsMoving(true);
    moveStart.current = { x: e.clientX, xOffset };
    e.preventDefault();
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isDraggingRef.current) {
        const dx = dragStart.current.x - e.clientX;
        const dy = dragStart.current.y - e.clientY;
        setWidth(Math.max(MIN_WIDTH, dragStart.current.width + dx));
        setHeight(Math.max(MIN_HEIGHT, dragStart.current.height + dy));
      } else if (isMovingRef.current) {
        const dx = e.clientX - moveStart.current.x;
        setXOffset(moveStart.current.xOffset + dx);
      }
    };
    const handleMouseUp = () => {
      isDraggingRef.current = false;
      setIsDragging(false);
      isMovingRef.current = false;
      setIsMoving(false);
    };
    if (isOpen) {
      setActiveDoc('certificado');
      setIsMenuOpen(false);
      setWidth(DEFAULT_WIDTH);
      setHeight(DEFAULT_HEIGHT);
      setXOffset(0);
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const currentOption = DOC_OPTIONS.find((opt) => opt.id === activeDoc) || DOC_OPTIONS[0];

  const renderHeaderIcon = (docType: DocWindowType, dark = false) => {
    const cls = `w-4 h-4 shrink-0 ${dark ? 'text-sky-600' : 'text-white'}`;
    if (docType === 'laboratorio') {
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M10 2v7.527a2 2 0 0 1-.211.896L4.72 20.55A1 1 0 0 0 5.611 22h12.778a1 1 0 0 0 .891-1.45l-5.069-10.127A2 2 0 0 1 14 9.527V2" />
          <line x1="8.5" y1="2" x2="15.5" y2="2" />
          <path d="M8.5 14h7" />
        </svg>
      );
    }
    if (docType === 'imagenes') {
      return (
        <span className={`text-[13px] font-black tracking-tighter leading-none select-none flex items-center justify-center font-sans shrink-0 ${dark ? 'text-sky-600' : 'text-white'}`}>
          RX
        </span>
      );
    }
    if (docType === 'receta') {
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8 2h8v3H8z" />
          <path d="M9 5v3a2 2 0 0 1-2 2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1a2 2 0 0 1-2-2V5" />
          <line x1="12" y1="12" x2="12" y2="16" />
          <line x1="10" y1="14" x2="14" y2="14" />
        </svg>
      );
    }
    return (
      <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <line x1="16" y1="13" x2="8" y2="13" />
        <line x1="16" y1="17" x2="8" y2="17" />
      </svg>
    );
  };

  return (
    <div
      className="fixed bottom-0 md:bottom-6 right-0 md:right-6 z-[60] bg-white rounded-lg shadow-2xl flex flex-col border border-slate-300 overflow-hidden"
      style={{
        width,
        height,
        transform: `translateX(${xOffset}px)`,
      }}
    >
      {/* Redimensionador */}
      <div
        className="absolute top-0 left-0 w-4 h-4 cursor-nwse-resize z-10"
        onMouseDown={handleResizeMouseDown}
        title="Arrastrar para redimensionar"
      >
        <div className="w-0 h-0 border-t-[10px] border-l-[10px] border-t-slate-400 border-l-slate-400 border-r-[10px] border-r-transparent border-b-[10px] border-b-transparent opacity-50" />
      </div>

      {/* Barra de título con menú desplegable para cambiar entre documentos */}
      <div
        onMouseDown={handleTopBarMouseDown}
        className={`relative bg-gradient-to-r from-sky-600 to-sky-700 text-white border-b border-sky-800 flex items-center justify-between px-3.5 py-2 shrink-0 shadow-sm ${
          isMoving ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        <div ref={menuRef} className="relative min-w-0">
          <button
            type="button"
            onClick={() => setIsMenuOpen((prev) => !prev)}
            className="flex items-center gap-2 px-2 py-1 -ml-1 rounded-lg hover:bg-white/15 active:bg-white/20 transition-colors cursor-pointer"
            title="Cambiar tipo de documento"
          >
            {renderHeaderIcon(activeDoc)}
            <span className="text-sm font-bold tracking-tight text-white uppercase whitespace-nowrap">
              {currentOption.label}
            </span>
            <svg
              className={`w-4 h-4 text-white/90 shrink-0 transition-transform duration-150 ${isMenuOpen ? 'rotate-180' : ''}`}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>

          {isMenuOpen && (
            <div className="absolute left-0 top-full mt-1.5 w-max min-w-[340px] bg-white text-slate-800 rounded-xl shadow-2xl border border-slate-200 py-1.5 z-50 animate-fadeIn">
              {DOC_OPTIONS.map((opt) => {
                const isSelected = opt.id === activeDoc;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setActiveDoc(opt.id);
                      setIsMenuOpen(false);
                    }}
                    className={`w-full px-3.5 py-2 text-left text-xs font-bold uppercase tracking-tight flex items-center gap-2.5 whitespace-nowrap transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-sky-50 text-sky-700'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {renderHeaderIcon(opt.id, true)}
                    <span className="whitespace-nowrap">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Acciones derecha: Importar desde AVIS + Cerrar */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleImportFromAvis}
            disabled={avisImportStatus === 'loading'}
            className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer border ${
              avisImportStatus === 'ok'
                ? 'bg-emerald-500/90 border-emerald-300/60 text-white'
                : avisImportStatus === 'empty'
                  ? 'bg-amber-500/90 border-amber-300/60 text-white'
                  : 'bg-white/15 hover:bg-white/25 border-white/25 text-white'
            }`}
            title="Importar Nombre, RUT y Edad desde la ficha activa en AVIS"
          >
            <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            <span className="whitespace-nowrap">
              {avisImportStatus === 'loading'
                ? 'Importando...'
                : avisImportStatus === 'ok'
                  ? 'Importado ✓'
                  : avisImportStatus === 'empty'
                    ? 'Sin ficha AVIS'
                    : 'Importar AVIS'}
            </span>
          </button>

          {/* Botón cerrar */}
          <button
            onClick={onClose}
            className="p-1 rounded-full hover:bg-white/20 text-white/90 hover:text-white transition-colors shrink-0 cursor-pointer"
            title="Cerrar"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>

      {/* Contenido: Datos constantes del paciente + Formulario específico */}
      <div className="flex-1 bg-slate-50 overflow-y-auto custom-scrollbar p-3 flex flex-col min-h-0">
        <div className="w-full h-full bg-white p-2 rounded-xl border border-slate-200/90 shadow-sm flex flex-col gap-2 overflow-hidden">
          {/* Datos constantes del paciente compartidos entre los 4 tipos de documento */}
          <section className="bg-[#F8FAFC] rounded-xl shadow-sm border border-slate-200 p-2.5 flex flex-col gap-2 shrink-0">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
              <div className="md:col-span-6">
                <FormField
                  label="Nombre completo"
                  id="shared_nombrePaciente"
                  name="nombrePaciente"
                  value={patientData.nombrePaciente || ''}
                  onChange={handlePatientFieldChange}
                  placeholder="Ej: Juan Pérez González"
                  inputClassName="!py-1.5 !px-2.5 text-xs"
                  labelClassName="text-xs font-semibold text-slate-800 mb-1.5"
                />
              </div>
              <div className="md:col-span-3">
                <RutInput
                  label="RUT"
                  id="shared_rutPaciente"
                  name="rutPaciente"
                  value={patientData.rutPaciente || ''}
                  onChange={handlePatientRutChange}
                  placeholder="Ej: 12.345.678-9"
                  inputClassName="!py-1.5 !px-2.5 text-xs"
                  labelClassName="block text-xs font-semibold text-slate-800 mb-1.5"
                />
              </div>
              <div className="md:col-span-3">
                <FormField
                  label="Edad"
                  id="shared_edad"
                  name="edad"
                  value={patientData.edad || ''}
                  onChange={handlePatientFieldChange}
                  placeholder="Ej: 30 años"
                  inputClassName="!py-1.5 !px-2.5 text-xs"
                  labelClassName="text-xs font-semibold text-slate-800 mb-1.5"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <FormField
                label="Dirección"
                id="shared_direccion"
                name="direccion"
                value={patientData.direccion || ''}
                onChange={handlePatientFieldChange}
                placeholder="Ej: Calle Falsa 123, Coquimbo"
                inputClassName="!py-1.5 !px-2.5 text-xs"
                labelClassName="text-xs font-semibold text-slate-800 mb-1.5"
              />
              <FormField
                label="Diagnóstico"
                id="shared_diagnostico"
                name="diagnostico"
                value={patientData.diagnostico || ''}
                onChange={handlePatientFieldChange}
                placeholder="Ej: Hipertensión Arterial"
                inputClassName="!py-1.5 !px-2.5 text-xs"
                labelClassName="text-xs font-semibold text-slate-800 mb-1.5"
              />
            </div>
          </section>

          {/* Contenido específico según el tipo de documento seleccionado */}
          <div className="flex-1 min-h-0 flex flex-col">
            <Suspense fallback={<div className="p-6 text-center text-xs text-slate-400">Cargando formulario...</div>}>
              {activeDoc === 'certificado' && (
                <CertificadoMedicoForm
                  onBackToMenu={onClose}
                  loggedInUser={loggedInUser}
                  hidePatientFields
                  externalPatientData={patientData}
                />
              )}
              {activeDoc === 'laboratorio' && (
                <OrdenLaboratorioForm
                  onBackToMenu={onClose}
                  loggedInUser={loggedInUser}
                  hidePatientFields
                  externalPatientData={patientData}
                />
              )}
              {activeDoc === 'imagenes' && (
                <OrdenImagenologiaForm
                  onBackToMenu={onClose}
                  loggedInUser={loggedInUser}
                  hidePatientFields
                  externalPatientData={patientData}
                />
              )}
              {activeDoc === 'receta' && (
                <RecetaMedicaForm
                  onBackToMenu={onClose}
                  loggedInUser={loggedInUser}
                  hidePatientFields
                  externalPatientData={patientData}
                />
              )}
            </Suspense>
          </div>
        </div>
      </div>

      {/* Overlay durante drag/move */}
      {(isDragging || isMoving) && (
        <div
          className="absolute inset-0 z-50"
          style={{ cursor: isDragging ? 'nwse-resize' : isMoving ? 'grabbing' : 'auto' }}
        />
      )}
    </div>
  );
};
