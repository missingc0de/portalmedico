
import React, { useState, useCallback, useEffect } from 'react';
import { FichaControlNinoSano1MesFormData, FormStatus, User } from '../types';
import FormField from './FormField';
import CopyButton from './CopyButton';
import { useFormLocalStorage } from '../hooks/useFormLocalStorage';

const DEFAULT_EF_GENERAL_SEGMENTARIO = `- General: Vigil, reactivo, tranquilo. Buen estado general.
- Piel: Rosada, hidratada, sin ictericia ni cianosis.
- Cabeza y cuello: Cráneo normoconfigurado, fontanela anterior normotensa. Cuello móvil, sin masas.
- Oftalmológico: Ojos simétricos, rojo pupilar (+) bilateral.
- Auditivo: Alerta a sonidos, sobresalto presente.
- Mucosa oral: Mucosa oral rosada e hidratada. Paladar indemne.
- Adenopatías: No se palpan.
- Cardiopulmonar: RR2T sin soplos. MP(+) simétrico, sin ruidos agregados.
- Abdomen: Blando, depresible, indoloro. Ruidos hidroaéreos presentes.
- Genitoanal: Genitales normoconfigurados según sexo. Ano permeable.
- Neurológico: Tono adecuado para la edad. Movimientos simétricos.
- Señales de maltrato: Ausentes.`;

const initialFormData: FichaControlNinoSano1MesFormData = {
  sexo: '',
  peso: '',
  talla: '',
  perimetroCefalico: '',
  calificacionNutricional: '',
  calificacionEstatural: '',
  evaluacionPerimetroCefalico: '',

  edad: '1 mes', acudeJuntoA: '', estadoGeneral: 'Tranquilo, vigil y reactivo.',
  naneasPresente: false,
  naneasDetalle: '',
  perinatalGpa: '', perinatalControles: 'Adherencia a todos los controles prenatales según calendario.',
  perinatalPatologias: 'Niega', perinatalPatologiasPresente: false, perinatalPatologiasDetalle: '',
  perinatalParto: '', perinatalRnt: '',
  perinatalPatologiasRecienNacido: 'Niega', perinatalPatologiasRecienNacidoPresente: false, perinatalPatologiasRecienNacidoDetalle: '',
  perinatalInmunizaciones: '', perinatalScreening: '', perinatalPkuTsh: '', perinatalAlta: '', perinatalPesoAlta: '',
  personalesEnfermedades: 'Niega', personalesEnfermedadesPresente: false, personalesEnfermedadesDetalle: '',
  personalesHospitalizaciones: 'Niega', personalesHospitalizacionesPresente: false, personalesHospitalizacionesDetalle: '',
  personalesAlimentacion: 'LM exclusiva libre demanda.', personalesHigiene: 'Baño 2-3 veces por semana.', personalesHabitoMiccional: 'Normal.', personalesHabitoIntestinal: 'Normal.', personalesSueno: 'Normal, despierta para alimentarse.', personalesInmunizacionesAlDia: 'Sí', personalesSeguridad: 'Uso de silla nido.',
  socialesEdadPadres: '', socialesVivenCon: '', socialesCuidadoPor: '',
  socialesAsisteSalaCuna: 'No', socialesAsisteSalaCunaPresente: false, socialesAsisteSalaCunaDetalle: '',
  socialesTabaquismoFamiliar: 'No', socialesTabaquismoFamiliarPresente: false, socialesTabaquismoFamiliarDetalle: '',
  socialesMascotas: '',
  familiaresRelacion: '',
  familiaresPatologias: 'Niega', familiaresPatologiasPresente: false, familiaresPatologiasDetalle: '',
  familiaresHipoacusia: 'Niega', familiaresHipoacusiaPresente: false, familiaresHipoacusiaDetalle: '',
  
  // Examen Físico con hallazgos normales por defecto
  efGeneral: 'Vigil, reactivo, tranquilo. Buen estado general.',
  efPiel: 'Rosada, hidratada, sin ictericia ni cianosis.',
  efCabezaCuello: 'Cráneo normoconfigurado, fontanela anterior normotensa. Cuello móvil, sin masas.',
  efOftalmologico: 'Ojos simétricos, rojo pupilar (+) bilateral.',
  efAuditivo: 'Alerta a sonidos, sobresalto presente.',
  efMucosaOral: 'Mucosa oral rosada e hidratada. Paladar indemne.',
  efAdenopatias: 'No se palpan.',
  efCardiopulmonar: 'RR2T sin soplos. MP(+) simétrico, sin ruidos agregados.',
  efAbdomen: 'Blando, depresible, indoloro. Ratios hidroaéreos presentes.',
  efGenitoanal: 'Genitales normoconfigurados según sexo. Ano permeable.',
  efNeurologico: 'Tono adecuado para la edad. Movimientos simétricos.',
  efSenalesMaltrato: 'Ausentes.',
  efGeneralSegmentario: DEFAULT_EF_GENERAL_SEGMENTARIO,
  
  // Reflejos arcaicos por defecto
  reflejoMoro: 'Presente',
  reflejoMoroDetalle: '',
  reflejoBusqueda: 'Presente',
  reflejoBusquedaDetalle: '',
  reflejoSuccion: 'Presente',
  reflejoSuccionDetalle: '',
  reflejoPrensionPalmar: 'Presente',
  reflejoPrensionPalmarDetalle: '',
  reflejoPrensionPlantar: 'Presente',
  reflejoPrensionPlantarDetalle: '',
  reflejoBabinski: 'Presente',
  reflejoBabinskiDetalle: '',
  reflejoGalant: 'Presente',
  reflejoGalantDetalle: '',

  antropometria: '', 
  scoreRMN: '', 
  scoreNeurosensorial: '',
  diagnosticos: 'Lactante menor sano\nDesarrollo integral adecuado',
  patologia: 'No',
  patologiaPresente: false,
  patologiaDetalle: '',
  riesgoPsicosocial: 'Sin riesgo',
  riesgoPsicosocialPresente: false,
  riesgoPsicosocialDetalle: '',
  indicaciones: 'Lactancia materna exclusiva a libre demanda. Máximo tiempo de espera cada 3 horas durante el dia y la noche.\nVitaminas ACD: 20 gotas al día hasta cumplir 1 año.\nDormir en cuna o colecho seguro, colchón sin inclinación, decúbito supino (de espalda mirando al techo). No colocar peluches o almohadas en cuna por riesgo de asfixia.\nBaño 2-3 veces por semana, uso de jabón neutro, lubricación diaria de la piel con vaselina o crema humectante hipoalergénica.\nEstimulación: hablar, cantar, acunar.\nUso de silla en auto, en asiento trasero detrás del copiloto, y orientado hacia atrás.\nNo exponer al sol directo, no usar bloqueador hasta cumplir 6 meses. Proteger con por ropa de algodón y gorro en caso de salidas.\nNo usar andador por riesgo de accidentes.\nControl 2° mes con enfermera.\nConsultar en servicio de urgencias si: t° axilar >38°, rechazo alimentario, dificultad respiratoria, irritabilidad.',
  proximoControl: '2° mes con enfermera',
};

const formSections = {
    anamnesis: [
        { title: "Identificación", fields: [ {name: 'edad', label: 'Edad'}, {name: 'sexo', label: 'Sexo'}, {name: 'acudeJuntoA', label: 'Acude junto a'}, {name: 'estadoGeneral', label: 'Estado general'} ] },
        { title: "Antecedentes Perinatales", fields: [ {name: 'perinatalGpa', label: 'GPA'}, {name: 'perinatalControles', label: 'Controles'}, {name: 'perinatalPatologias', label: 'Patologías o complicaciones'}, {name: 'perinatalParto', label: 'Parto'}, {name: 'perinatalRnt', label: 'RNT'}, {name: 'perinatalPatologiasRecienNacido', label: 'Patologías en periodo recién nacido'}, {name: 'perinatalInmunizaciones', label: 'Inmunizaciones'}, {name: 'perinatalScreening', label: 'Screening auditivo'}, {name: 'perinatalPkuTsh', label: 'PKU, TSH'}, {name: 'perinatalAlta', label: 'Alta con madre/hosp'}, {name: 'perinatalPesoAlta', label: 'Peso al alta'} ]},
        { title: "Antecedentes Personales", fields: [ {name: 'personalesEnfermedades', label: 'Enfermedades previas'}, {name: 'personalesHospitalizaciones', label: 'Hospitalizaciones'}, {name: 'personalesAlimentacion', label: 'Alimentación'}, {name: 'personalesHigiene', label: 'Higiene'}, {name: 'personalesHabitoMiccional', label: 'Hábito miccional'}, {name: 'personalesHabitoIntestinal', label: 'H. intestinal'}, {name: 'personalesSueno', label: 'Sueño'}, {name: 'personalesInmunizacionesAlDia', label: 'Inmunizaciones'}, {name: 'personalesSeguridad', label: 'Seguridad'} ]},
        { title: "Antecedentes Sociales", fields: [ {name: 'socialesEdadPadres', label: 'Edad padres'}, {name: 'socialesVivenCon', label: 'Viven con'}, {name: 'socialesCuidadoPor', label: 'Cuidado por'}, {name: 'socialesAsisteSalaCuna', label: 'Asiste a sala cuna'}, {name: 'socialesTabaquismoFamiliar', label: 'Tabaquismo familiar'}, {name: 'socialesMascotas', label: 'Mascotas'} ]},
        { title: "Antecedentes Familiares", fields: [ {name: 'familiaresRelacion', label: 'Relación familiar'}, {name: 'familiaresPatologias', label: 'Patologías familiares de 1°grado'}, {name: 'familiaresHipoacusia', label: 'Hipoacusia en familiares'} ]},
    ],
    exploracion: [
        { title: "Examen Físico", fields: [ {name: 'efGeneral', label: 'General'}, {name: 'efPiel', label: 'Piel'}, {name: 'efCabezaCuello', label: 'Cabeza y cuello'}, {name: 'efOftalmologico', label: 'Oftalmológico'}, {name: 'efAuditivo', label: 'Auditivo'}, {name: 'efMucosaOral', label: 'Mucosa oral'}, {name: 'efAdenopatias', label: 'Adenopatías'}, {name: 'efCardiopulmonar', label: 'Cardiopulmonar'}, {name: 'efAbdomen', label: 'Abdomen'}, {name: 'efGenitoanal', label: 'Genitoanal'}, {name: 'efNeurologico', label: 'Neurológico'}, {name: 'efSenalesMaltrato', label: 'Señales de maltrato'} ]},
    ],
    actuacion: [
        { title: "Diagnósticos e Indicaciones", fields: [ {name: 'diagnosticos', label: 'Diagnósticos'}, {name: 'patologia', label: 'Patología'}, {name: 'riesgoPsicosocial', label: 'Riesgo psicosocial'}, {name: 'indicaciones', label: 'Indicaciones'} ] }
    ]
};

const ANAMNESIS_CHECKBOX_FIELDS: Record<string, {
    presenteKey: keyof FichaControlNinoSano1MesFormData;
    detalleKey: keyof FichaControlNinoSano1MesFormData;
    uncheckedText: string;
    placeholder: string;
}> = {
    perinatalPatologias: {
        presenteKey: 'perinatalPatologiasPresente',
        detalleKey: 'perinatalPatologiasDetalle',
        uncheckedText: 'Niega',
        placeholder: 'Especificar patologías o complicaciones durante el embarazo...',
    },
    perinatalPatologiasRecienNacido: {
        presenteKey: 'perinatalPatologiasRecienNacidoPresente',
        detalleKey: 'perinatalPatologiasRecienNacidoDetalle',
        uncheckedText: 'Niega',
        placeholder: 'Especificar patologías en periodo recién nacido...',
    },
    personalesEnfermedades: {
        presenteKey: 'personalesEnfermedadesPresente',
        detalleKey: 'personalesEnfermedadesDetalle',
        uncheckedText: 'Niega',
        placeholder: 'Especificar enfermedades previas...',
    },
    personalesHospitalizaciones: {
        presenteKey: 'personalesHospitalizacionesPresente',
        detalleKey: 'personalesHospitalizacionesDetalle',
        uncheckedText: 'Niega',
        placeholder: 'Especificar hospitalizaciones previas...',
    },
    socialesAsisteSalaCuna: {
        presenteKey: 'socialesAsisteSalaCunaPresente',
        detalleKey: 'socialesAsisteSalaCunaDetalle',
        uncheckedText: 'No',
        placeholder: 'Especificar sala cuna / jornada...',
    },
    socialesTabaquismoFamiliar: {
        presenteKey: 'socialesTabaquismoFamiliarPresente',
        detalleKey: 'socialesTabaquismoFamiliarDetalle',
        uncheckedText: 'No',
        placeholder: 'Especificar quién fuma / exposición...',
    },
    familiaresPatologias: {
        presenteKey: 'familiaresPatologiasPresente',
        detalleKey: 'familiaresPatologiasDetalle',
        uncheckedText: 'Niega',
        placeholder: 'Especificar patologías familiares de 1° grado...',
    },
    familiaresHipoacusia: {
        presenteKey: 'familiaresHipoacusiaPresente',
        detalleKey: 'familiaresHipoacusiaDetalle',
        uncheckedText: 'Niega',
        placeholder: 'Especificar antecedente familiar de hipoacusia...',
    },
};

const reflejosList = [
    { key: 'reflejoMoro', label: 'Moro' },
    { key: 'reflejoBusqueda', label: 'Búsqueda' },
    { key: 'reflejoSuccion', label: 'Succión' },
    { key: 'reflejoPrensionPalmar', label: 'Prensión Palmar' },
    { key: 'reflejoPrensionPlantar', label: 'Prensión Plantar' },
    { key: 'reflejoBabinski', label: 'Babinski' },
    { key: 'reflejoGalant', label: 'Galant' },
];

const proximoControlOptions = [
    { value: '', label: 'Seleccione...' },
    { value: '2° mes con enfermera', label: '2° mes con enfermera' },
    { value: '3° mes con médico', label: '3° mes con médico' },
    { value: '4° mes con enfermera', label: '4° mes con enfermera' },
    { value: '5° mes con nutricionista', label: '5° mes con nutricionista' },
    { value: '6° mes con enfermera', label: '6° mes con enfermera' },
];

interface FichaControlNinoSano1MesProps {
    onBackToMenu: () => void;
    loggedInUser: User | null;
}

const FichaControlNinoSano1Mes: React.FC<FichaControlNinoSano1MesProps> = ({ onBackToMenu, loggedInUser }) => {
    const [formData, setFormData] = useFormLocalStorage<FichaControlNinoSano1MesFormData>('local_FichaControlNinoSano1Mes', initialFormData);
    const [isUppercase, setIsUppercase] = useState<boolean>(false);
  const [anamnesisText, setAnamnesisText] = useState('');
    const [exploracionText, setExploracionText] = useState('');
    const [actuacionText, setActuacionText] = useState('');

    const generateSummaryParts = useCallback(() => {
        const todayStr = new Date().toLocaleDateString('es-ES');
        const naneasVal = formData.naneasPresente ? `SÍ (${formData.naneasDetalle || 'No especificado'})` : 'NO';
        
        let anamnesis = `FICHA CONTROL NIÑO SANO 1° MES\n---------------------------------------\nFECHA INGRESO: ${todayStr}\nPROFESIONAL RESPONSABLE: ${loggedInUser?.fullName || ''}\nNANEAS: ${naneasVal}\nMOTIVO DE CONSULTA: CONTROL NIÑO SANO 1° MES\n---------------------------------------\n\n`;
        let exploracion = '';
        let actuacion = '';
        
        const processBlock = (sections: any[]) => {
            let blockText = '';
            sections.forEach(section => {
                blockText += `${section.title.toUpperCase()}:\n`;
                section.fields.forEach((field: any) => {
                    const cbConfig = ANAMNESIS_CHECKBOX_FIELDS[field.name];
                    if (cbConfig) {
                        const isChecked = Boolean(formData[cbConfig.presenteKey]);
                        const detalle = ((formData[cbConfig.detalleKey] as string) || '').trim();
                        const txt = isChecked ? `Sí${detalle ? ` (${detalle})` : ''}` : cbConfig.uncheckedText;
                        blockText += `- ${field.label}: ${txt}\n`;
                        return;
                    }
                    const value = formData[field.name as keyof FichaControlNinoSano1MesFormData];
                    if (value && typeof value === 'string' && value.trim()) {
                        blockText += `- ${field.label}: ${value}\n`;
                    }
                });
                blockText += '\n';
            });
            return blockText;
        };

        // ANAMNESIS
        anamnesis += processBlock(formSections.anamnesis);

        // EXPLORACIÓN (Crecimiento + Examen Físico General y Segmentario + Reflejos)
        const crecimientoLines: string[] = [];
        if (formData.peso) crecimientoLines.push(`- Peso: ${formData.peso} kg`);
        if (formData.talla) crecimientoLines.push(`- Talla: ${formData.talla} cm`);
        if (formData.perimetroCefalico) crecimientoLines.push(`- P. Cefálico: ${formData.perimetroCefalico} cm`);
        if (formData.calificacionNutricional) crecimientoLines.push(`- Calificación Nutricional: ${formData.calificacionNutricional}`);
        if (formData.calificacionEstatural) crecimientoLines.push(`- Calificación Estatural: ${formData.calificacionEstatural}`);
        if (formData.evaluacionPerimetroCefalico) crecimientoLines.push(`- Evaluación P. Cefálico: ${formData.evaluacionPerimetroCefalico}`);
        if (crecimientoLines.length > 0) {
            exploracion += `CRECIMIENTO:\n${crecimientoLines.join('\n')}\n\n`;
        }

        const efTexto = formData.efGeneralSegmentario !== undefined ? formData.efGeneralSegmentario : DEFAULT_EF_GENERAL_SEGMENTARIO;
        if (efTexto.trim()) {
            exploracion += `EXAMEN FÍSICO:\n${efTexto.trim()}\n\n`;
        }

        exploracion += `REFLEJOS ARCAICOS:\n`;
        reflejosList.forEach(reflejo => {
            const val = formData[reflejo.key as keyof FichaControlNinoSano1MesFormData];
            const detalle = formData[`${reflejo.key}Detalle` as keyof FichaControlNinoSano1MesFormData];
            exploracion += `- ${reflejo.label}: ${val}${val === 'Alterado' && detalle ? ` (${detalle})` : ''}\n`;
        });
        exploracion += '\n';

        // ACTUACIÓN
        actuacion += `DIAGNÓSTICOS E INDICACIONES:\n`;
        if (formData.diagnosticos && formData.diagnosticos.trim()) {
            actuacion += `- Diagnósticos: ${formData.diagnosticos.trim()}\n`;
        }
        const patologiaTxt = formData.patologiaPresente
            ? `Sí${formData.patologiaDetalle?.trim() ? ` (${formData.patologiaDetalle.trim()})` : ''}`
            : 'No';
        actuacion += `- Patología: ${patologiaTxt}\n`;
        const riesgoTxt = formData.riesgoPsicosocialPresente
            ? `Sí${formData.riesgoPsicosocialDetalle?.trim() ? ` (${formData.riesgoPsicosocialDetalle.trim()})` : ''}`
            : 'Sin riesgo';
        actuacion += `- Riesgo psicosocial: ${riesgoTxt}\n`;
        if (formData.indicaciones && formData.indicaciones.trim()) {
            actuacion += `- Indicaciones: ${formData.indicaciones.trim()}\n`;
        }
        actuacion += '\n';
        if (formData.proximoControl) {
            actuacion += `PRÓXIMO CONTROL: ${formData.proximoControl}\n`;
        }

        return {
            anamnesis: anamnesis.trim(),
            exploracion: exploracion.trim(),
            actuacion: actuacion.trim()
        };
    }, [formData, loggedInUser]);

    useEffect(() => {
        const { anamnesis, exploracion, actuacion } = generateSummaryParts();
        setAnamnesisText(anamnesis);
        setExploracionText(exploracion);
        setActuacionText(actuacion);
    }, [formData, generateSummaryParts]);
    
    useEffect(() => {
        const antropometriaString = `Peso: ${formData.peso} kg / Talla: ${formData.talla} cm / CC: ${formData.perimetroCefalico} cm`;
        setFormData(prev => ({...prev, antropometria: antropometriaString}));
    }, [formData.peso, formData.talla, formData.perimetroCefalico]);

    const handleChange = useCallback((e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
        const { name, value, type } = e.target;
        if (type === 'checkbox') {
            const { checked } = e.target as HTMLInputElement;
            setFormData(prev => ({ ...prev, [name]: checked }));
        } else {
            setFormData(prev => ({ ...prev, [name]: value }));
        }
    }, []);

    const handleCopyToClipboard = (text: string, title: string) => {
    const textToCopy = isUppercase ? text.toUpperCase() : text;
        navigator.clipboard.writeText(text).then(() => {
            alert(`'${title}' copiado al portapapeles.`);
        }).catch(err => {
            console.error('Error al copiar texto: ', err);
            alert('Error al copiar texto.');
        });
    };

    const handleNewDocument = () => {
        setFormData(initialFormData);
    };

    return (
      <div className="w-full flex flex-col">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 w-full items-start h-auto lg:h-[calc(100vh-72px)] lg:overflow-hidden relative">
          <div className="lg:col-span-8 h-auto lg:h-full lg:overflow-y-auto pr-1 custom-scrollbar flex flex-col gap-4">
              <form onSubmit={(e) => e.preventDefault()} className="bg-white p-3.5 rounded-xl border border-slate-200/90 shadow-sm flex flex-col gap-4">
                    {/* BLOQUE 1: IDENTIFICACIÓN (EDAD Y SEXO COMO INGRESO ECICEP) */}
                    <section className="bg-[#F8FAFC] rounded-xl shadow-sm border border-slate-200 p-3.5 sm:p-4 flex flex-col gap-3">
                      <h3 className="text-lg font-semibold mb-0.5 text-sky-700 border-b border-sky-200 pb-1">Identificación</h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FormField
                          label="Edad"
                          id="edad"
                          name="edad"
                          value={formData.edad}
                          onChange={handleChange}
                          inputClassName="text-black !h-[42px]"
                        />
                        <div>
                          <label className="block text-sm font-medium text-slate-700 mb-1.5">Sexo:</label>
                          <div className="flex items-center space-x-6 h-[42px]">
                            <label className="flex items-center text-sm cursor-pointer select-none text-slate-800 font-medium">
                              <input
                                type="radio"
                                name="sexo"
                                value="masculino"
                                checked={formData.sexo.toLowerCase() === 'masculino'}
                                onChange={handleChange}
                                className="mr-2 text-sky-600 focus:ring-sky-500 h-4 w-4 border-slate-300 cursor-pointer"
                              />
                              <span>Masculino</span>
                            </label>
                            <label className="flex items-center text-sm cursor-pointer select-none text-slate-800 font-medium">
                              <input
                                type="radio"
                                name="sexo"
                                value="femenino"
                                checked={formData.sexo.toLowerCase() === 'femenino'}
                                onChange={handleChange}
                                className="mr-2 text-sky-600 focus:ring-sky-500 h-4 w-4 border-slate-300 cursor-pointer"
                              />
                              <span>Femenino</span>
                            </label>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FormField
                          label="Acude junto a"
                          id="acudeJuntoA"
                          name="acudeJuntoA"
                          value={formData.acudeJuntoA}
                          onChange={handleChange}
                          inputClassName="text-black"
                        />
                        <FormField
                          label="Estado general"
                          id="estadoGeneral"
                          name="estadoGeneral"
                          value={formData.estadoGeneral}
                          onChange={handleChange}
                          inputClassName="text-black"
                        />
                      </div>

                      <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-xs flex flex-col gap-2">
                        <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            id="naneasPresente"
                            name="naneasPresente"
                            checked={formData.naneasPresente}
                            onChange={handleChange}
                            className="h-4 w-4 text-sky-600 border-slate-300 rounded focus:ring-sky-500 cursor-pointer"
                          />
                          <span className="text-sm font-semibold text-slate-800">NANEAS</span>
                        </label>
                        {formData.naneasPresente && (
                          <input
                            type="text"
                            name="naneasDetalle"
                            value={formData.naneasDetalle}
                            onChange={handleChange}
                            placeholder="Aclarar diagnóstico..."
                            className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-md text-black focus:ring-2 focus:ring-sky-500 outline-none"
                          />
                        )}
                      </div>
                    </section>

                    {/* BLOQUE ANAMNESIS (SIN DUPLICAR IDENTIFICACIÓN) */}
                    {formSections.anamnesis.filter(section => section.title !== 'Identificación').map(section => (
                        <section key={section.title} className="bg-[#F8FAFC] rounded-xl shadow-sm border border-slate-200 p-3.5 sm:p-4 flex flex-col gap-2">
                            <h3 className="text-lg font-semibold mb-1.5 text-sky-700 border-b border-sky-200 pb-1">{section.title}</h3>
                            <div className="space-y-3">
                                {section.fields.map(field => {
                                    const cbConfig = ANAMNESIS_CHECKBOX_FIELDS[field.name];
                                    if (cbConfig) {
                                        const isChecked = Boolean(formData[cbConfig.presenteKey]);
                                        const detalleVal = (formData[cbConfig.detalleKey] as string) || '';
                                        return (
                                            <div key={field.name} className="bg-white p-3 rounded-lg border border-slate-200 shadow-xs flex flex-col gap-2">
                                                <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                                                    <input
                                                        type="checkbox"
                                                        id={String(cbConfig.presenteKey)}
                                                        name={String(cbConfig.presenteKey)}
                                                        checked={isChecked}
                                                        onChange={handleChange}
                                                        className="h-4 w-4 text-sky-600 border-slate-300 rounded focus:ring-sky-500 cursor-pointer"
                                                    />
                                                    <span className="text-sm font-semibold text-slate-800">{field.label}</span>
                                                </label>
                                                {isChecked && (
                                                    <input
                                                        type="text"
                                                        name={String(cbConfig.detalleKey)}
                                                        value={detalleVal}
                                                        onChange={handleChange}
                                                        placeholder={cbConfig.placeholder}
                                                        className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-md text-black focus:ring-2 focus:ring-sky-500 outline-none"
                                                    />
                                                )}
                                            </div>
                                        );
                                    }
                                    return (
                                        <FormField
                                            key={field.name}
                                            label={field.label}
                                            id={field.name}
                                            name={field.name}
                                            value={formData[field.name as keyof FichaControlNinoSano1MesFormData] as string}
                                            onChange={handleChange}
                                            inputClassName="text-black"
                                            isTextArea={true}
                                            rows={2}
                                        />
                                    );
                                })}
                            </div>
                        </section>
                    ))}

                    {/* BLOQUE EXPLORACIÓN: PESO/TALLA/PC ENCIMA + EXAMEN FÍSICO GENERAL Y SEGMENTARIO */}
                    <section className="bg-[#F8FAFC] rounded-xl shadow-sm border border-slate-200 p-3.5 sm:p-4 flex flex-col gap-3">
                        <h3 className="text-lg font-semibold mb-0.5 text-sky-700 border-b border-sky-200 pb-1">Examen Físico</h3>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <FormField label="Peso (kg)" id="peso" name="peso" value={formData.peso} onChange={handleChange} type="number" step="0.01" inputClassName="text-black" />
                            <FormField label="Talla (cm)" id="talla" name="talla" value={formData.talla} onChange={handleChange} type="number" step="0.1" inputClassName="text-black" />
                            <FormField label="P. Cefálico (cm)" id="perimetroCefalico" name="perimetroCefalico" value={formData.perimetroCefalico} onChange={handleChange} type="number" step="0.1" inputClassName="text-black" />
                        </div>
                        <FormField
                            label="Examen Físico General y Segmentario"
                            id="efGeneralSegmentario"
                            name="efGeneralSegmentario"
                            value={formData.efGeneralSegmentario !== undefined ? formData.efGeneralSegmentario : DEFAULT_EF_GENERAL_SEGMENTARIO}
                            onChange={handleChange}
                            inputClassName="text-black font-sans text-xs leading-relaxed"
                            isTextArea={true}
                            rows={12}
                        />
                    </section>

                    <section className="bg-[#F8FAFC] rounded-xl shadow-sm border border-slate-200 p-3.5 sm:p-4 flex flex-col gap-2">
                        <h3 className="text-lg font-semibold mb-1.5 text-sky-700 border-b border-sky-200 pb-1">Reflejos Arcaicos</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {reflejosList.map(reflejo => (
                                <div key={reflejo.key} className="p-3 bg-white border border-slate-200 rounded-lg shadow-sm">
                                    <label className="block text-sm font-bold text-slate-700 mb-2">{reflejo.label}:</label>
                                    <div className="flex gap-4 mb-2">
                                        <label className="inline-flex items-center cursor-pointer">
                                            <input
                                                type="radio"
                                                name={reflejo.key}
                                                value="Presente"
                                                checked={formData[reflejo.key as keyof FichaControlNinoSano1MesFormData] === 'Presente'}
                                                onChange={handleChange}
                                                className="form-radio h-4 w-4 text-sky-600 focus:ring-sky-500"
                                            />
                                            <span className="ml-2 text-sm text-slate-700">Presente</span>
                                        </label>
                                        <label className="inline-flex items-center cursor-pointer">
                                            <input
                                                type="radio"
                                                name={reflejo.key}
                                                value="Alterado"
                                                checked={formData[reflejo.key as keyof FichaControlNinoSano1MesFormData] === 'Alterado'}
                                                onChange={handleChange}
                                                className="form-radio h-4 w-4 text-red-600 focus:ring-red-500"
                                            />
                                            <span className="ml-2 text-sm text-slate-700">Alterado</span>
                                        </label>
                                    </div>
                                    {formData[reflejo.key as keyof FichaControlNinoSano1MesFormData] === 'Alterado' && (
                                        <input
                                            type="text"
                                            name={`${reflejo.key}Detalle`}
                                            value={formData[`${reflejo.key}Detalle` as keyof FichaControlNinoSano1MesFormData] as string}
                                            onChange={handleChange}
                                            placeholder="Aclarar hallazgo..."
                                            className="w-full text-xs p-2 border border-red-200 rounded bg-red-50 text-black focus:ring-1 focus:ring-red-500 outline-none"
                                        />
                                    )}
                                </div>
                            ))}
                        </div>
                    </section>

                    {/* BLOQUE ACTUACIÓN: DIAGNÓSTICOS E INDICACIONES */}
                    <section className="bg-[#F8FAFC] rounded-xl shadow-sm border border-slate-200 p-3.5 sm:p-4 flex flex-col gap-3">
                        <h3 className="text-lg font-semibold mb-0.5 text-sky-700 border-b border-sky-200 pb-1">Diagnósticos e Indicaciones</h3>
                        <FormField
                            label="Diagnósticos"
                            id="diagnosticos"
                            name="diagnosticos"
                            value={formData.diagnosticos}
                            onChange={handleChange}
                            inputClassName="text-black"
                            isTextArea={true}
                            rows={2}
                        />

                        {/* Casillas marcables para Patología y Riesgo Psicosocial */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-xs flex flex-col gap-2">
                                <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                                    <input
                                        type="checkbox"
                                        id="patologiaPresente"
                                        name="patologiaPresente"
                                        checked={Boolean(formData.patologiaPresente)}
                                        onChange={handleChange}
                                        className="h-4 w-4 text-sky-600 border-slate-300 rounded focus:ring-sky-500 cursor-pointer"
                                    />
                                    <span className="text-sm font-semibold text-slate-800">Patología</span>
                                </label>
                                {formData.patologiaPresente && (
                                    <input
                                        type="text"
                                        name="patologiaDetalle"
                                        value={formData.patologiaDetalle || ''}
                                        onChange={handleChange}
                                        placeholder="Especificar patología..."
                                        className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-md text-black focus:ring-2 focus:ring-sky-500 outline-none"
                                    />
                                )}
                            </div>

                            <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-xs flex flex-col gap-2">
                                <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                                    <input
                                        type="checkbox"
                                        id="riesgoPsicosocialPresente"
                                        name="riesgoPsicosocialPresente"
                                        checked={Boolean(formData.riesgoPsicosocialPresente)}
                                        onChange={handleChange}
                                        className="h-4 w-4 text-sky-600 border-slate-300 rounded focus:ring-sky-500 cursor-pointer"
                                    />
                                    <span className="text-sm font-semibold text-slate-800">Riesgo psicosocial</span>
                                </label>
                                {formData.riesgoPsicosocialPresente && (
                                    <input
                                        type="text"
                                        name="riesgoPsicosocialDetalle"
                                        value={formData.riesgoPsicosocialDetalle || ''}
                                        onChange={handleChange}
                                        placeholder="Especificar riesgo psicosocial..."
                                        className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-md text-black focus:ring-2 focus:ring-sky-500 outline-none"
                                    />
                                )}
                            </div>
                        </div>

                        <FormField
                            label="Indicaciones"
                            id="indicaciones"
                            name="indicaciones"
                            value={formData.indicaciones}
                            onChange={handleChange}
                            inputClassName="text-black"
                            isTextArea={true}
                            rows={5}
                        />
                    </section>

                    <section className="bg-[#F8FAFC] rounded-xl shadow-sm border border-slate-200 p-3.5 sm:p-4 flex flex-col gap-2">
                        <h3 className="text-lg font-semibold mb-1.5 text-sky-700 border-b border-sky-200 pb-1">Próximo Control</h3>
                        <div className="p-3 border border-slate-200 rounded-md bg-white">
                            <label htmlFor="proximoControl" className="block text-sm font-medium text-slate-700 mb-1.5">Tiempo para próximo control</label>
                            <select 
                                id="proximoControl" 
                                name="proximoControl" 
                                value={formData.proximoControl} 
                                onChange={handleChange} 
                                className="w-full px-4 py-2.5 bg-white border border-slate-300 rounded-lg shadow-sm focus:ring-2 focus:ring-sky-500 text-black"
                            >
                                {proximoControlOptions.map(option => (
                                    <option key={option.value} value={option.value}>{option.label}</option>
                                ))}
                            </select>
                        </div>
                    </section>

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

export default FichaControlNinoSano1Mes;

