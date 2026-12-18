import React, { useState, useCallback, useEffect } from 'react';
import { FichaControlNinoSano6AnosFormData, User } from '../types';
import FormField from './FormField';
import CopyButton from './CopyButton';
import SmartAntecedentesTextarea from './SmartAntecedentesTextarea';
import SmartFarmacosTextarea from './SmartFarmacosTextarea';
import SmartDietaTextarea from './SmartDietaTextarea';
import { useFormLocalStorage } from '../hooks/useFormLocalStorage';

const getAntecedentIcon = (label: string) => {
  if (label === 'Alergias') return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4 text-slate-700 shrink-0">
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
    </svg>
  );
  if (label === 'Cirugías') return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4 text-slate-700 shrink-0">
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6M12 9v6" />
    </svg>
  );
  if (label === 'Hospitalizaciones') return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4 text-slate-700 shrink-0">
      <path strokeLinecap="round" strokeLinejoin="round" d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0016.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 002 8.5c0 2.3 1.5 4.05 3 5.5l7 7 7-7z" />
    </svg>
  );
  if (label === 'Controles con Especialistas') return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4 text-slate-700 shrink-0">
      <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
  );
  return null;
};

const initialExamenFisico6Anos = `- Examen general: Buenas condiciones generales, hidratado/a, bien perfundido/a. Ánimo tranquilo/a, reactivo/a. Contacto visual adecuado, interactúa activamente.
- Piel y fanéreos: Piel y mucosas rosadas, limpias, hidratadas. Sin lesiones dermatológicas, sin acantosis nigricans, sin alopecia ni pediculosis. Uñas normales. Sin olor axilar ni signos de adrenarquia.
- Cabeza y cuello: Cabeza simétrica, sin deformidades evidentes. Sin adenopatías palpables. Tiroides sin alteraciones palpables.
- Oftalmológico: Agudeza visual (cartilla E) OD 20/20, OI 20/20. Reflejo rojo simétrico, sin estrabismo, motilidad ocular conservada.
- Auditivo: Evaluación auditiva normal. Otoscopia: CAE libre, membrana timpánica indemne bilateral.
- Cavidad oral: Dentición mixta, recambio dentario fisiológico, sin caries visibles, encías sanas sin gingivitis, sin maloclusión, higiene oral adecuada. Pauta CERO revisada.
- Cardiovascular: RR2T, sin soplos.
- Pulmonar: MP (+), sin ruidos agregados. Niega síntomas sugerentes de asma con ejercicio.
- Abdomen: RHA (+), blando, depresible, indoloro. Sin masas ni visceromegalias. Sin hernias.
- Genitourinario / Desarrollo puberal: Realizado con consentimiento/asentimiento. Genitales externos de aspecto normal, Tanner 1 (prepúber, G1P1/B1P1), sin signos de pubertad precoz. Testículos descendidos bilateralmente.
- Musculoesquelético: Marcha normal y simétrica, simetría EEII conservada, actitud postural normolíneo. Test de Adams negativo, sin sospecha de escoliosis. Pie plano flexible fisiológico, sin desgaste asimétrico del calzado.
- Neurológico: Marcha y carrera simétricas, sin déficit neurológico evidente. Fuerza y movilidad conservadas en 4 extremidades, ROT simétricos.`;

const initialFormData: FichaControlNinoSano6AnosFormData = {
  // Encabezado
  edad: '6',
  sexo: '',
  acompanante: '',
  parentesco: '',
  establecimientoEducacionalCurso: '',

  // Anamnesis - Antecedentes Generales
  antecedentesMorbidos: '',
  cirugias: 'Niega',
  hospitalizaciones: 'Niega',
  medicamentos: '',
  alergias: 'Niega',
  controlesEspecialistas: 'Niega',
  enfermedadesConsultasRecientes: '',
  antecedentesFamiliaresRelevantes: 'Sin antecedentes relevantes.',
  vacunas: 'Al día.',

  // Escolaridad y Desarrollo
  escolaridadEstablecimiento: '',
  escolaridadCurso: '',
  escolaridadRendimiento: 'Adecuado.',
  escolaridadAsistencia: 'Adecuada.',
  escolaridadRelacionCompaneros: 'Buena relación con pares.',
  escolaridadRelacionProfesores: 'Buena relación.',
  escolaridadDificultadesAprendizaje: 'Niega.',
  escolaridadConducta: 'Adecuada para la edad.',
  escolaridadBullying: 'Niega.',
  escolaridadPreocupaciones: 'Sin preocupaciones referidas.',

  // Área Socioemocional
  socioemocionalAnimoHabitual: 'Eutímico, estable.',
  socioemocionalAnsiedadMiedos: 'Niega.',
  socioemocionalIrritabilidadAgresividad: 'Niega.',
  socioemocionalRelacionFamiliar: 'Buena dinámica familiar.',
  socioemocionalRedApoyo: 'Familia presente y activa.',
  socioemocionalEventosEstresores: 'Sin eventos estresores recientes.',
  socioemocionalSospechaMaltrato: 'No.',

  // Alimentación
  encuestaAlimentaria: '- CEREALES: \n- PAN: \n- FRUTAS: \n- VERDURAS: \n- LÁCTEOS: \n- CARNES BLANCAS: \n- CARNE ROJA: \n- PESCADOS/MARISCOS: \n- HUEVOS: \n- LEGUMBRES: \n- ALIMENTOS ALTOS EN SODIO: \n- AZÚCARES: \n- GOLOSINAS: \n- SNACKS SALADOS: \n- BEBIDAS/JUGOS: \n- AGUA: \n- COMIDA CHATARRA: \n',
  alimentacionComidasDiarias: '4 comidas diarias.',
  alimentacionDesayuno: 'Sí.',
  alimentacionFrutasVerduras: 'Diario.',
  alimentacionLacteos: '2-3 porciones/día.',
  alimentacionAgua: 'Consumo habitual de agua.',
  alimentacionBebidasJugos: 'Escaso / Ocasional.',
  alimentacionGolosinasSnacks: 'Ocasional.',
  alimentacionComidaRapida: 'Ocasional.',
  alimentacionConductasPreocupantes: 'Niega.',

  // Actividad Física y Sedentarismo
  actividadFisicaMinutosDia: '60 min/día.',
  actividadFisicaDeporte: 'Juego activo diario.',
  actividadFisicaHorasPantalla: '< 1 h/día.',
  actividadFisicaPantallasComidas: 'No.',

  // Sueño
  sueno: '10 horas/noche (21:00 a 07:00), sueño reparador. Niega ronquido habitual ni apneas.',
  suenoHoras: '10 horas/noche.',
  suenoHorarioHabitual: '21:00 a 07:00.',
  suenoReparador: 'Sí.',
  suenoRonquidoApneas: 'Niega.',

  // Eliminación
  eliminacionDiuresis: 'Conservada.',
  eliminacionDeposiciones: 'Conservadas.',
  eliminacionEnuresis: 'Niega.',
  eliminacionEncopresis: 'Niega.',

  // Salud Bucal
  saludBucalCepillado: '2-3 veces/día.',
  saludBucalPastaFluorada: 'Sí.',
  saludBucalControlVigente: 'Sí.',
  saludBucalPautaCero: 'Realizada / Al día.',
  saludBucalDolorCaries: 'Niega.',

  // Visión / Audición
  visionDificultadVisual: 'Niega.',
  visionUsoLentes: 'No.',
  audicionDificultadAuditiva: 'Niega.',
  audicionOtitisRecurrente: 'Niega.',

  // Seguridad
  seguridadCinturonRetencion: 'Uso de sistema de retención infantil / cinturón al día.',
  seguridadCasco: 'Uso de casco en bicicleta/scooter.',
  seguridadHumoTabaco: 'Niega.',
  seguridadOtrosRiesgos: 'Sin riesgos ambientales identificados.',

  // Exploración - Antropometría
  efPeso: '',
  efTalla: '',
  efImc: '',
  efImcE: '',
  efTE: '',
  efDiagnosticoNutricional: 'Eutrófico/a.',
  efDiagnosticoTalla: 'Talla normal.',
  efEvolucionCurva: 'Normocrecimiento.',

  // Signos Vitales
  efPa: '',
  efPercentilPa: 'P50 (Normal).',
  efFc: '',
  efFr: '',

  // Examen General
  efGeneralSegmentario: initialExamenFisico6Anos,
  efGeneral: 'Buenas condiciones generales. Hidratado/a, bien perfundido/a.',
  efAnimoEnergia: 'Tranquilo/a, reactivo/a.',
  efInteraccionContactoVisual: 'Contacto visual adecuado, interactúa activamente.',

  // Piel y Fanéreos
  efPielMucosas: 'Piel y mucosas rosadas, limpias, hidratadas.',
  efLesionesDermatologicas: 'No.',
  efAcantosisNigricans: 'No.',
  efAlopeciaPediculosis: 'No.',
  efUnas: 'Normales.',
  efOlorAxilarAdrenarquia: 'Sin signos de adrenarquia.',

  // Cabeza y Cuello
  efCabezaCuello: 'Cabeza simétrica, sin deformidades evidentes.',
  efAdenopatias: 'No.',
  efTiroides: 'Sin alteraciones palpables.',

  // Oftalmológico
  efAgudezaVisualOd: '20/20',
  efAgudezaVisualOi: '20/20',
  efReflejoRojo: 'Simétrico.',
  efEstrabismo: 'No.',
  efMotilidadOcular: 'Conservada.',

  // Auditivo
  efEvaluacionAuditiva: 'Normal.',
  efOtoscopia: 'CAE libre, membrana timpánica indemne bilateral.',

  // Cavidad Oral
  efDenticion: 'Dentición mixta.',
  efRecambioDentario: 'Fisiológico.',
  efCariesVisibles: 'No.',
  efEncias: 'Sanas, sin gingivitis.',
  efMaloclusion: 'No.',
  efHigieneOral: 'Adecuada.',
  efPautaCeroRevisada: 'Sí.',

  // Cardiopulmonar
  efCardiovascular: 'RR2T, sin soplos.',
  efPulmonar: 'MP (+), sin ruidos agregados.',
  efSintomasAsmaEjercicio: 'Niega.',

  // Abdomen
  efAbdomen: 'RHA (+), blando, depresible, indoloro. Sin masas ni visceromegalias. Sin hernias.',

  // Genitourinario / Desarrollo Puberal
  efConsentimientoGenitales: 'Sí.',
  efGenitalesExternos: 'Tanner 1 (Prepúber), de aspecto normal.',
  efTanner: 'Tanner 1 (G1P1 / B1P1).',
  efSignosPubertadPrecoz: 'No.',
  efTesticulosDescendidos: 'Testículos descendidos bilateralmente.',

  // Musculoesquelético
  efMarcha: 'Normal, simétrica.',
  efSimetriaEeii: 'Conservada.',
  efActitudPostural: 'Normolineo.',
  efTestAdams: 'Negativo.',
  efEscoliosisSospechada: 'No.',
  efPies: 'Pie plano flexible fisiológico.',
  efDesgasteCalzado: 'No.',

  // Neurológico
  efNeurologico: 'Marcha y carrera simétricas. Sin déficit neurológico evidente.',
  efFuerzaMovilidad: 'Conservada en 4 extremidades.',
  efReflejosSimetria: 'ROT simétricos.',

  // Cuestionario de Salud Infantil y Pauta CERO
  cuestionarioSaludInfantil: 'Aplicado y revisado.',
  cuestionarioHallazgos: 'Sin hallazgos patológicos.',
  pautaCeroResultado: 'Bajo riesgo de caries.',

  // Diagnósticos
  diagnosticos: `1. Escolar de 6 años en control de salud infantil.
2. Estado nutricional: Eutrófico/a.
3. Talla: Normal.
4. Presión arterial: Normal.
5. Desarrollo integral y escolar adecuado.
6. Salud visual y auditiva normal.
7. Salud bucal adecuada (Pauta CERO al día).
8. Desarrollo puberal: Tanner 1 (Prepúber).
9. Evaluación musculoesquelética normal.
10. Riesgo biopsicosocial: Bajo.`,

  // Actuación / Indicaciones
  indicaciones: `- Entregar resultado del control al niño/a y cuidador, explicando hallazgos y acuerdos.
- Promover alimentación saludable, variada y adecuada a la edad.
- Favorecer consumo de agua y limitar bebidas azucaradas, golosinas y alimentos ultraprocesados.
- Promover actividad física diaria y disminuir conductas sedentarias/tiempo de pantalla.
- Mantener horarios regulares y sueño suficiente para la edad (10 a 11 horas nocturnas).
- Reforzar higiene corporal y lavado de manos.
- Cepillado dental al menos 2 veces al día con pasta fluorada y especialmente antes de dormir.
- Mantener controles odontológicos. Corresponde control de salud bucal CERO y atención odontológica GES de Salud Oral Integral de los 6 años.
- Reforzar seguridad vial, uso de cinturón/sistema de retención correspondiente y casco para bicicleta/scooter.
- Educar respecto a prevención de accidentes y autocuidado.
- Favorecer actividades familiares, sociales, recreativas y escolares saludables.
- Reforzar crianza respetuosa y comunicación familiar.
- Mantener esquema de inmunizaciones vigente.
- Próximo control de salud infantil: 7 años.`,
};

interface SectionConfig {
  title: string;
  fields: { name: keyof FichaControlNinoSano6AnosFormData; label: string; isTextArea?: boolean; rows?: number }[];
}

const formSections: SectionConfig[] = [
  {
    title: "1. Datos del Control",
    fields: [
      { name: 'edad', label: 'Edad' },
      { name: 'acompanante', label: 'Acompañante' },
    ]
  },
  {
    title: "2. Anamnesis - Antecedentes Generales",
    fields: [
      { name: 'antecedentesMorbidos', label: 'Antecedentes Mórbidos' },
      { name: 'medicamentos', label: 'Fármacos' },
      { name: 'cirugias', label: 'Cirugías' },
      { name: 'alergias', label: 'Alergias' },
      { name: 'hospitalizaciones', label: 'Hospitalizaciones' },
      { name: 'controlesEspecialistas', label: 'Controles con Especialistas' },
      { name: 'antecedentesFamiliaresRelevantes', label: 'Antecedentes familiares' },
      { name: 'vacunas', label: 'Vacunas' },
    ]
  },
  {
    title: "3. Escolaridad y Desarrollo",
    fields: [
      { name: 'escolaridadEstablecimiento', label: 'Establecimiento Educacional' },
      { name: 'escolaridadCurso', label: 'Curso' },
      { name: 'escolaridadRendimiento', label: 'Rendimiento Escolar' },
      { name: 'escolaridadAsistencia', label: 'Asistencia Escolar' },
      { name: 'escolaridadRelacionCompaneros', label: 'Relación con Compañeros' },
      { name: 'escolaridadRelacionProfesores', label: 'Relación con Profesores' },
      { name: 'escolaridadDificultadesAprendizaje', label: 'Dificultades de Aprendizaje / Concentración' },
      { name: 'escolaridadConducta', label: 'Conducta' },
      { name: 'escolaridadBullying', label: 'Antecedentes de Bullying / Acoso' },
      { name: 'escolaridadPreocupaciones', label: 'Preocupaciones del Niño/a o Cuidador' },
    ]
  },
  {
    title: "4. Área Socioemocional",
    fields: [
      { name: 'socioemocionalAnimoHabitual', label: 'Ánimo Habitual' },
      { name: 'socioemocionalAnsiedadMiedos', label: 'Ansiedad / Miedos' },
      { name: 'socioemocionalIrritabilidadAgresividad', label: 'Irritabilidad / Agresividad' },
      { name: 'socioemocionalRelacionFamiliar', label: 'Relación Familiar' },
      { name: 'socioemocionalRedApoyo', label: 'Red de Apoyo' },
      { name: 'socioemocionalEventosEstresores', label: 'Eventos Vitales / Estresores Recientes' },
      { name: 'socioemocionalSospechaMaltrato', label: 'Sospecha de Maltrato / Negligencia' },
    ]
  },
  {
    title: "5. Alimentación",
    fields: [
      { name: 'encuestaAlimentaria', label: 'Encuesta alimentaria', isTextArea: true, rows: 10 },
    ]
  },
  {
    title: "6. Actividad Física y Sedentarismo",
    fields: [
      { name: 'actividadFisicaMinutosDia', label: 'Actividad Física / Juego Activo (min/día)' },
      { name: 'actividadFisicaDeporte', label: 'Deporte' },
      { name: 'actividadFisicaHorasPantalla', label: 'Tiempo de Pantallas (h/día)' },
      { name: 'actividadFisicaPantallasComidas', label: 'Pantallas durante Comidas (Sí/No)' },
    ]
  },
  {
    title: "7. Sueño y Eliminación",
    fields: [
      { name: 'sueno', label: 'Sueño', isTextArea: true, rows: 2 },
      { name: 'eliminacionDiuresis', label: 'Diuresis' },
      { name: 'eliminacionDeposiciones', label: 'Deposiciones' },
      { name: 'eliminacionEnuresis', label: 'Enuresis' },
      { name: 'eliminacionEncopresis', label: 'Encopresis' },
    ]
  },
  {
    title: "8. Seguridad y Riesgos",
    fields: [
      { name: 'seguridadCinturonRetencion', label: 'Sistema de Retención / Cinturón de Seguridad' },
      { name: 'seguridadCasco', label: 'Uso de Casco (Bicicleta/Scooter)' },
      { name: 'seguridadHumoTabaco', label: 'Exposición a Humo de Tabaco' },
      { name: 'seguridadOtrosRiesgos', label: 'Otros Riesgos Ambientales' },
    ]
  },
  {
    title: "9. Examen Físico",
    fields: [
      { name: 'efPeso', label: 'Peso (kg)' },
      { name: 'efTalla', label: 'Talla (cm)' },
      { name: 'efImc', label: 'IMC (kg/m²)' },
      { name: 'efPa', label: 'Presión Arterial (PA mmHg)' },
      { name: 'efFc', label: 'Frecuencia Cardíaca (FC lpm)' },
      { name: 'efGeneralSegmentario', label: 'Examen Físico General/Segmentario', isTextArea: true, rows: 16 },
    ]
  },
  {
    title: "10. Indicaciones",
    fields: [
      { name: 'indicaciones', label: 'Indicaciones', isTextArea: true, rows: 10 },
    ]
  }
];

interface FichaControlNinoSano6AnosProps {
  onBackToMenu: () => void;
  loggedInUser: User | null;
}

const FichaControlNinoSano6Anos: React.FC<FichaControlNinoSano6AnosProps> = ({ onBackToMenu, loggedInUser }) => {
  const [formData, setFormData] = useFormLocalStorage<FichaControlNinoSano6AnosFormData>('local_FichaControlNinoSano6Anos_v6', initialFormData);
  const [anamnesisText, setAnamnesisText] = useState('');
  const [exploracionText, setExploracionText] = useState('');
  const [actuacionText, setActuacionText] = useState('');
  const [isUppercase, setIsUppercase] = useState<boolean>(false);

  const calculateIMC = useCallback((pesoStr: string, tallaStr: string): string => {
    const peso = parseFloat(pesoStr);
    const tallaCm = parseFloat(tallaStr);
    if (!isNaN(peso) && !isNaN(tallaCm) && tallaCm > 0) {
      const tallaM = tallaCm / 100;
      return (peso / (tallaM * tallaM)).toFixed(2);
    }
    return '';
  }, []);

  const generateSummaryParts = useCallback(() => {
    const todayStr = new Date().toLocaleDateString('es-ES');
    
    let anamnesis = `CONTROL DE SALUD INFANTIL – 6 AÑOS\n`;
    anamnesis += `---------------------------------------\n`;
    anamnesis += `FECHA CONTROL: ${todayStr}\n`;
    const edadDisplay = formData.edad
      ? (/^\d+$/.test(formData.edad.trim()) ? `${formData.edad.trim()} años` : formData.edad)
      : '6 años';
    anamnesis += `EDAD: ${edadDisplay}\n`;
    if (formData.sexo) anamnesis += `SEXO: ${formData.sexo}\n`;
    if (formData.acompanante) anamnesis += `ACOMPAÑANTE: ${formData.acompanante}\n`;
    anamnesis += `PROFESIONAL: ${loggedInUser?.fullName || 'Médico/a / Enfermero/a'}\n`;
    anamnesis += `MOTIVO: Control de salud infantil de los 6 años\n`;
    anamnesis += `---------------------------------------\n\n`;

    anamnesis += `ANAMNESIS\n`;
    anamnesis += `ANTECEDENTES GENERALES:\n`;
    anamnesis += `- Antecedentes mórbidos: ${formData.antecedentesMorbidos || 'Niega'}\n`;
    anamnesis += `- Fármacos: ${formData.medicamentos || 'Niega'}\n`;
    anamnesis += `- Cirugías: ${formData.cirugias || 'Niega'}\n`;
    anamnesis += `- Alergias: ${formData.alergias || 'Niega'}\n`;
    anamnesis += `- Hospitalizaciones: ${formData.hospitalizaciones || 'Niega'}\n`;
    anamnesis += `- Controles con especialistas: ${formData.controlesEspecialistas || 'Niega'}\n`;
    anamnesis += `- Antecedentes familiares: ${formData.antecedentesFamiliaresRelevantes || 'Sin antecedentes'}\n`;
    anamnesis += `- Vacunas: ${formData.vacunas || 'Al día'}\n\n`;

    anamnesis += `ESCOLARIDAD Y DESARROLLO:\n`;
    if (formData.escolaridadEstablecimiento) anamnesis += `- Establecimiento: ${formData.escolaridadEstablecimiento}\n`;
    if (formData.escolaridadCurso) anamnesis += `- Curso: ${formData.escolaridadCurso}\n`;
    anamnesis += `- Rendimiento escolar: ${formData.escolaridadRendimiento || 'Adecuado'}\n`;
    anamnesis += `- Asistencia escolar: ${formData.escolaridadAsistencia || 'Adecuada'}\n`;
    anamnesis += `- Relación con compañeros: ${formData.escolaridadRelacionCompaneros || 'Buena'}\n`;
    anamnesis += `- Relación con profesores: ${formData.escolaridadRelacionProfesores || 'Buena'}\n`;
    anamnesis += `- Dificultades de aprendizaje/concentración: ${formData.escolaridadDificultadesAprendizaje || 'Niega'}\n`;
    anamnesis += `- Conducta: ${formData.escolaridadConducta || 'Adecuada'}\n`;
    anamnesis += `- Antecedentes de bullying/acoso: ${formData.escolaridadBullying || 'Niega'}\n`;
    anamnesis += `- Preocupaciones del niño/a o cuidador: ${formData.escolaridadPreocupaciones || 'Sin preocupaciones'}\n\n`;

    anamnesis += `ÁREA SOCIOEMOCIONAL:\n`;
    anamnesis += `- Ánimo habitual: ${formData.socioemocionalAnimoHabitual || 'Eutímico'}\n`;
    anamnesis += `- Ansiedad/miedos: ${formData.socioemocionalAnsiedadMiedos || 'Niega'}\n`;
    anamnesis += `- Irritabilidad/agresividad: ${formData.socioemocionalIrritabilidadAgresividad || 'Niega'}\n`;
    anamnesis += `- Relación familiar: ${formData.socioemocionalRelacionFamiliar || 'Buena'}\n`;
    anamnesis += `- Red de apoyo: ${formData.socioemocionalRedApoyo || 'Presente'}\n`;
    anamnesis += `- Eventos vitales/estresores recientes: ${formData.socioemocionalEventosEstresores || 'Sin eventos'}\n`;
    anamnesis += `- Sospecha de maltrato/negligencia: ${formData.socioemocionalSospechaMaltrato || 'No'}\n\n`;

    anamnesis += `ALIMENTACIÓN (ENCUESTA ALIMENTARIA):\n`;
    if (formData.encuestaAlimentaria && formData.encuestaAlimentaria.trim()) {
      anamnesis += `${formData.encuestaAlimentaria.trim()}\n\n`;
    } else {
      anamnesis += `- Sin registro.\n\n`;
    }

    anamnesis += `ACTIVIDAD FÍSICA Y SEDENTARISMO:\n`;
    anamnesis += `- Actividad física/juego activo: ${formData.actividadFisicaMinutosDia || '60 min/día'}\n`;
    anamnesis += `- Deporte: ${formData.actividadFisicaDeporte || 'Juego activo'}\n`;
    anamnesis += `- Tiempo de pantallas: ${formData.actividadFisicaHorasPantalla || '< 1 h/día'}\n`;
    anamnesis += `- Televisión/pantallas durante comidas: ${formData.actividadFisicaPantallasComidas || 'No'}\n\n`;

    anamnesis += `SUEÑO:\n`;
    anamnesis += `- ${formData.sueno || '10 horas/noche (21:00 a 07:00), sueño reparador. Niega ronquido habitual ni apneas.'}\n\n`;

    anamnesis += `ELIMINACIÓN:\n`;
    anamnesis += `- Diuresis: ${formData.eliminacionDiuresis || 'Conservada'}\n`;
    anamnesis += `- Deposiciones: ${formData.eliminacionDeposiciones || 'Conservadas'}\n`;
    anamnesis += `- Enuresis: ${formData.eliminacionEnuresis || 'Niega'}\n`;
    anamnesis += `- Encopresis: ${formData.eliminacionEncopresis || 'Niega'}\n\n`;

    anamnesis += `SEGURIDAD:\n`;
    anamnesis += `- Uso de sistema de retención/cinturón según corresponda: ${formData.seguridadCinturonRetencion || 'Sí'}\n`;
    anamnesis += `- Uso de casco bicicleta/scooter: ${formData.seguridadCasco || 'Sí'}\n`;
    anamnesis += `- Exposición a humo de tabaco: ${formData.seguridadHumoTabaco || 'Niega'}\n`;
    if (formData.seguridadOtrosRiesgos) anamnesis += `- Otros riesgos ambientales: ${formData.seguridadOtrosRiesgos}\n`;

    let exploracion = `EXPLORACIÓN\n`;
    exploracion += `ANTROPOMETRÍA:\n`;
    exploracion += `- Peso: ${formData.efPeso ? formData.efPeso + ' kg' : '___ kg'}\n`;
    exploracion += `- Talla: ${formData.efTalla ? formData.efTalla + ' cm' : '___ cm'}\n`;
    exploracion += `- IMC: ${formData.efImc ? formData.efImc + ' kg/m²' : '___ kg/m²'}\n\n`;

    exploracion += `SIGNOS VITALES:\n`;
    exploracion += `- PA: ${formData.efPa || '___ / ___ mmHg'}\n`;
    exploracion += `- FC: ${formData.efFc ? formData.efFc + ' lpm' : '___ lpm'}\n\n`;

    exploracion += `EXAMEN FÍSICO GENERAL/SEGMENTARIO:\n`;
    exploracion += `${formData.efGeneralSegmentario || initialExamenFisico6Anos}\n`;

    let actuacion = `ACTUACIÓN\nINDICACIONES:\n`;
    actuacion += `${formData.indicaciones || ''}\n`;

    return {
      anamnesis: anamnesis.trim(),
      exploracion: exploracion.trim(),
      actuacion: actuacion.trim()
    };
  }, [formData, loggedInUser]);

  useEffect(() => {
    const newImc = calculateIMC(formData.efPeso, formData.efTalla);
    if (newImc !== formData.efImc) {
      setFormData(prev => ({ ...prev, efImc: newImc }));
    }
  }, [formData.efPeso, formData.efTalla, formData.efImc, calculateIMC]);

  useEffect(() => {
    const { anamnesis, exploracion, actuacion } = generateSummaryParts();
    setAnamnesisText(anamnesis);
    setExploracionText(exploracion);
    setActuacionText(actuacion);
  }, [formData, generateSummaryParts]);

  const handleChange = useCallback((e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  }, []);

  const handleCopyToClipboard = (text: string, title: string) => {
    const textToCopy = isUppercase ? text.toUpperCase() : text;
    navigator.clipboard.writeText(textToCopy).then(() => {
      alert(`'${title}' copiado al portapapeles.`);
    }).catch(err => {
      console.error('Error al copiar texto: ', err);
      alert('Error al copiar texto.');
    });
  };

  const handleNewDocument = () => {
    setFormData(initialFormData);
  };

  const renderAntecedentCheckbox = (label: string, name: keyof FichaControlNinoSano6AnosFormData) => {
    const isNiega = formData[name] === 'Niega' || formData[name] === 'Niega.';
    const icon = getAntecedentIcon(label);
    return (
      <div key={name} className="flex items-end gap-3">
        <div className="flex-grow">
          <FormField
            label={label}
            id={name}
            name={name}
            value={(formData[name] as string) || ''}
            onChange={handleChange}
            placeholder={`Detalle de ${label.toLowerCase()}...`}
            disabled={isNiega}
            inputClassName="!h-[42px] !text-slate-800 placeholder:opacity-50"
            labelPrefix={icon}
          />
        </div>
        <div className="flex items-center flex-shrink-0">
          <label className={`flex items-center justify-center gap-2 cursor-pointer border px-3 rounded-lg shadow-sm transition-colors h-[42px] ${isNiega ? 'bg-sky-50 border-sky-500 text-sky-700' : 'bg-white border-slate-300 text-slate-500 hover:bg-slate-50'}`}>
            <input
              type="checkbox"
              checked={isNiega}
              onChange={(e) => {
                const val = e.target.checked ? 'Niega' : '';
                setFormData(prev => ({ ...prev, [name]: val }));
              }}
              className="h-4 w-4 text-sky-600 border-slate-300 rounded focus:ring-sky-500"
            />
            <span className="text-[10px] font-black uppercase whitespace-nowrap tracking-tighter">Niega</span>
          </label>
        </div>
      </div>
    );
  };

  return (
    <div className="w-full flex flex-col">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 w-full items-start h-auto lg:h-[calc(100vh-72px)] lg:overflow-hidden relative">
        <div className="lg:col-span-8 h-auto lg:h-full lg:overflow-y-auto pr-1 custom-scrollbar flex flex-col gap-4">
          <form onSubmit={(e) => e.preventDefault()} className="bg-white p-3.5 rounded-xl border border-slate-200/90 shadow-sm flex flex-col gap-4">
            {formSections.map(section => (
              <section key={section.title} className="bg-[#F8FAFC] rounded-xl shadow-sm border border-slate-200 p-3.5 sm:p-4 flex flex-col gap-2">
                <h3 className="text-base font-bold text-sky-700 border-b border-sky-200 pb-1">{section.title}</h3>
                {section.title === "1. Datos del Control" ? (
                  <div className="flex flex-col gap-3 mt-1">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <FormField
                        label="Edad"
                        id="edad"
                        name="edad"
                        value={formData.edad || ''}
                        onChange={(e) => {
                          const val = e.target.value.replace(/\D/g, '');
                          setFormData(prev => ({ ...prev, edad: val }));
                        }}
                        placeholder="Edad en años..."
                        inputClassName="!h-[42px] !text-slate-800 placeholder:opacity-50"
                        containerClassName="mb-1"
                      />
                      <div className="mb-1">
                        <label className="block text-sm font-medium text-slate-700 mb-1.5">Sexo:</label>
                        <div className="flex items-center space-x-4 h-[42px]">
                          {["Masculino", "Femenino"].map(opt => (
                            <label key={opt} className="flex items-center text-sm cursor-pointer">
                              <input
                                type="radio"
                                name="sexo"
                                value={opt}
                                checked={formData.sexo === opt}
                                onChange={() => setFormData(prev => ({ ...prev, sexo: opt }))}
                                className="form-radio h-4 w-4 text-sky-600 transition duration-150 ease-in-out"
                              />
                              <span className="ml-2 text-slate-700">{opt}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                    </div>
                    <FormField
                      label="Acompañante"
                      id="acompanante"
                      name="acompanante"
                      value={formData.acompanante || ''}
                      onChange={handleChange}
                    />
                  </div>
                ) : section.title === "2. Anamnesis - Antecedentes Generales" ? (
                  <div className="flex flex-col gap-3 mt-1">
                    <SmartAntecedentesTextarea
                      label="Antecedentes Mórbidos"
                      id="antecedentesMorbidos"
                      name="antecedentesMorbidos"
                      value={formData.antecedentesMorbidos || ''}
                      onChange={(val) => setFormData(prev => ({ ...prev, antecedentesMorbidos: val }))}
                      rows={2}
                      placeholder="Antecedentes mórbidos relevantes..."
                    />
                    <SmartFarmacosTextarea
                      label="Fármacos"
                      id="medicamentos"
                      name="medicamentos"
                      value={formData.medicamentos || ''}
                      onChange={(val) => setFormData(prev => ({ ...prev, medicamentos: val }))}
                      rows={4}
                      placeholder="Fármacos en uso..."
                    />
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-1">
                      {renderAntecedentCheckbox("Cirugías", "cirugias")}
                      {renderAntecedentCheckbox("Alergias", "alergias")}
                      {renderAntecedentCheckbox("Hospitalizaciones", "hospitalizaciones")}
                      {renderAntecedentCheckbox("Controles con Especialistas", "controlesEspecialistas")}
                    </div>
                    <FormField
                      label="Antecedentes familiares"
                      id="antecedentesFamiliaresRelevantes"
                      name="antecedentesFamiliaresRelevantes"
                      value={formData.antecedentesFamiliaresRelevantes || ''}
                      onChange={handleChange}
                    />
                    <FormField
                      label="Vacunas"
                      id="vacunas"
                      name="vacunas"
                      value={formData.vacunas || ''}
                      onChange={handleChange}
                    />
                  </div>
                ) : section.title === "5. Alimentación" ? (
                  <div className="mt-1">
                    <SmartDietaTextarea
                      label="Encuesta alimentaria"
                      id="encuestaAlimentaria"
                      name="encuestaAlimentaria"
                      value={formData.encuestaAlimentaria || ''}
                      onChange={(val) => setFormData(prev => ({ ...prev, encuestaAlimentaria: val }))}
                      rows={10}
                    />
                  </div>
                ) : section.title === "9. Examen Físico" ? (
                  <>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 mt-1">
                      <FormField label="Peso (kg)" id="efPeso" name="efPeso" value={formData.efPeso || ''} onChange={handleChange} type="number" step="0.1" inputClassName="!h-[42px]" />
                      <FormField label="Talla (cm)" id="efTalla" name="efTalla" value={formData.efTalla || ''} onChange={handleChange} type="number" inputClassName="!h-[42px]" />
                      <FormField label="IMC (kg/m²)" id="efImc" name="efImc" value={formData.efImc || ''} onChange={handleChange} readOnly disabled inputClassName="!h-[42px]" />
                      <FormField label="PA (mmHg)" id="efPa" name="efPa" value={formData.efPa || ''} onChange={handleChange} inputClassName="!h-[42px]" />
                      <FormField label="FC (lpm)" id="efFc" name="efFc" value={formData.efFc || ''} onChange={handleChange} type="number" inputClassName="!h-[42px]" />
                    </div>
                    <FormField
                      label="Examen Físico General/Segmentario"
                      id="efGeneralSegmentario"
                      name="efGeneralSegmentario"
                      value={formData.efGeneralSegmentario || ''}
                      onChange={handleChange}
                      isTextArea
                      rows={16}
                    />
                  </>
                ) : (
                  <div className="flex flex-col gap-3 mt-1">
                    {section.fields.map(field => (
                      <div key={field.name} className="w-full">
                        <FormField
                          label={field.label}
                          id={field.name}
                          name={field.name}
                          value={formData[field.name] || ''}
                          onChange={handleChange}
                          isTextArea={field.isTextArea}
                          rows={field.rows || 2}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </section>
            ))}

            {/* Barra de Acciones Inferior */}
            <div className="flex justify-start items-center p-4 sm:p-6 border border-slate-200 bg-white mt-2 rounded-xl shadow-sm mb-6">
              <button 
                type="button" 
                onClick={onBackToMenu} 
                className="w-full sm:w-auto px-6 py-2.5 bg-slate-200 hover:bg-slate-300 text-slate-700 font-semibold rounded-lg shadow-sm uppercase text-xs tracking-widest cursor-pointer"
              >
                Volver al Menú
              </button>
            </div>
          </form>
        </div>

        {/* Columna Derecha: Resumen Ficha Clínica */}
        <div className="lg:col-span-4 bg-white p-2.5 rounded-xl border border-slate-200/90 shadow-sm flex flex-col gap-2 lg:h-[calc(100vh-215px)] lg:max-h-[calc(100vh-215px)] mb-12 overflow-hidden">
          <div className="bg-[#F8FAFC] p-2.5 rounded-xl border border-slate-200 shadow-sm flex-1 min-h-0 flex flex-col overflow-hidden w-full">
            <div className="border-b border-sky-200/80 pb-1 mb-2 w-full flex-shrink-0">
              <h3 className="text-xs font-bold text-sky-800 uppercase tracking-wider">Resumen Ficha Clínica (Editable)</h3>
            </div>
            <div className="mb-2 flex items-center gap-1.5 flex-shrink-0">
              <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-slate-700 select-none">
                <input
                  type="checkbox"
                  checked={isUppercase}
                  onChange={e => setIsUppercase(e.target.checked)}
                  className="h-3.5 w-3.5 text-sky-600 border-slate-300 rounded focus:ring-sky-500 cursor-pointer"
                />
                <span>MAYÚSCULAS</span>
              </label>
            </div>
            <div className="flex-1 flex flex-col gap-1.5 min-h-0 overflow-hidden">
              <div className="flex-1 flex flex-col min-h-0">
                <div className="flex justify-between items-center mb-0.5 flex-shrink-0">
                  <label className="block text-[11px] font-semibold text-slate-800">ANAMNESIS</label>
                  <CopyButton textToCopy={isUppercase ? anamnesisText.toUpperCase() : anamnesisText} />
                </div>
                <textarea
                  value={isUppercase ? anamnesisText.toUpperCase() : anamnesisText}
                  onChange={(e) => setAnamnesisText(e.target.value)}
                  className="flex-1 w-full p-1.5 py-1 bg-white border border-slate-300 rounded-md shadow-sm custom-scrollbar text-[10.5px] text-slate-800 font-mono outline-none focus:ring-1 focus:ring-sky-500 focus:border-sky-500 resize-none"
                />
              </div>

              <div className="flex-1 flex flex-col min-h-0">
                <div className="flex justify-between items-center mb-0.5 flex-shrink-0">
                  <label className="block text-[11px] font-semibold text-slate-800">EXPLORACIÓN</label>
                  <CopyButton textToCopy={isUppercase ? exploracionText.toUpperCase() : exploracionText} />
                </div>
                <textarea
                  value={isUppercase ? exploracionText.toUpperCase() : exploracionText}
                  onChange={(e) => setExploracionText(e.target.value)}
                  className="flex-1 w-full p-1.5 py-1 bg-white border border-slate-300 rounded-md shadow-sm custom-scrollbar text-[10.5px] text-slate-800 font-mono outline-none focus:ring-1 focus:ring-sky-500 focus:border-sky-500 resize-none"
                />
              </div>

              <div className="flex-1 flex flex-col min-h-0">
                <div className="flex justify-between items-center mb-0.5 flex-shrink-0">
                  <label className="block text-[11px] font-semibold text-slate-800">ACTUACIÓN</label>
                  <CopyButton textToCopy={isUppercase ? actuacionText.toUpperCase() : actuacionText} />
                </div>
                <textarea
                  value={isUppercase ? actuacionText.toUpperCase() : actuacionText}
                  onChange={(e) => setActuacionText(e.target.value)}
                  className="flex-1 w-full p-1.5 py-1 bg-white border border-slate-300 rounded-md shadow-sm custom-scrollbar text-[10.5px] text-slate-800 font-mono outline-none focus:ring-1 focus:ring-sky-500 focus:border-sky-500 resize-none"
                />
          <div className="pt-2 mt-1 border-t border-slate-200/80 flex-shrink-0">
            <button
              type="button"
              onClick={handleNewDocument}
              className="w-full py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-lg shadow-sm transition-all active:scale-95 text-xs uppercase tracking-wider cursor-pointer flex items-center justify-center gap-1.5"
              id="btn-borrar-todo-right"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
              BORRAR TODO
            </button>
          </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default FichaControlNinoSano6Anos;
