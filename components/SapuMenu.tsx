import React, { useState, useMemo, useEffect } from 'react';
import {
  Search,
  Trash2,
  Check,
  X,
  Stethoscope
} from 'lucide-react';
import { User } from '../types';
import CopyButton from './CopyButton';

interface SapuMenuProps {
  onBackToMenu: () => void;
  loggedInUser: User;
}

export interface DrugItem {
  id: string;
  name: string;
  dosis: string;
  presentacion: string;
  defaultCantidad?: number;
  defaultHoras?: number;
  defaultDias?: number;
}

export interface Pathology {
  id: string;
  name: string;
  category: string;
  anamnesis: string;
  exam: string;
  actuacion: string;
  farmacos?: DrugItem[];
}

export const PATHOLOGIES: Pathology[] = [
  {
    id: 'normal',
    name: 'Examen Físico Normal / Control General',
    category: 'General',
    anamnesis: 'Paciente consulta por evaluación general o control preventivo. Refiere sentirse en buenas condiciones de salud, sin sintomatología aguda, dolor, fiebre ni dificultades respiratorias recientes. Hábitos y apetito conservados, diuresis y deposiciones normales.',
    exam: 'Buen estado general, lúcido, orientado en tiempo, espacio y persona, cooperador. Hidratado y perfundido, llene capilar < 2 seg. Faringe normal sin exudado. Otoscopia normal bilateral. Pulmonar: Simétrico, expansibilidad conservada, murmullo pulmonar presente bidireccional sin ruidos agregados. Cardiovascular: Ruidos cardiacos rítmicos y regulares, sin soplos. Abdomen: Blando, depresible, indoloro a la palpación, ruidos hidroaéreos normales. Extremidades: Simétricas, sin edema, pulsos distales presentes. Sin focalidad neurológica.',
    actuacion: '- Mantener hábitos saludables, alimentación equilibrada, buena hidratación y actividad física regular.\n- Signos de alarma: Consultar en caso de aparición de síntomas nuevos como dolor agudo, fiebre persistente, dificultad para respirar o compromiso de conciencia.',
    farmacos: []
  },
  {
    id: 'rinofaringitis',
    name: 'Rinofaringitis aguda',
    category: 'Respiratorio',
    anamnesis: 'Cuadro caracterizado por coriza mucosa, congestión nasal, odinofagia leve y tos escasa inicialmente seca, luego productiva. Refiere sensación febril no medida. Sin dificultad respiratoria, sin ruidos audibles a distancia. Alimentación tolerada, diuresis conservada.',
    exam: 'Buen estado general, hidratado, activo, perfundido. Mucosa oral húmeda, faringe congestiva sin exudado. Otoscopia normal bilateral. Fosas nasales con coriza anterior. Pulmonar: Simétrico, expansibilidad conservada, murmullo pulmonar presente bidireccional sin ruidos agregados. Sin signos de dificultad respiratoria (sin aleteo nasal, sin tirajes).',
    actuacion: '- Reposo relativo.\n- Abundante hidratación oral.\n- Aseos nasales frecuentes con suero fisiológico.\n- Signos de alarma: Dificultad para respirar, labios o uñas morados, quejido al respirar, rechazo alimentario o fiebre alta que no baja.',
    farmacos: [
      { id: 'ibup_400', name: 'IBUPROFENO', dosis: '400 MG', presentacion: 'COMPRIMIDOS', defaultCantidad: 1, defaultHoras: 8, defaultDias: 5 },
      { id: 'parac_500', name: 'PARACETAMOL', dosis: '500 MG', presentacion: 'COMPRIMIDOS', defaultCantidad: 1, defaultHoras: 8, defaultDias: 5 },
      { id: 'clorf_4', name: 'CLORFENAMINA', dosis: '4 MG', presentacion: 'COMPRIMIDOS', defaultCantidad: 1, defaultHoras: 8, defaultDias: 3 },
      { id: 'lorat_10', name: 'LORATADINA', dosis: '10 MG', presentacion: 'COMPRIMIDOS', defaultCantidad: 1, defaultHoras: 24, defaultDias: 5 }
    ]
  },
  {
    id: 'gastroenteritis',
    name: 'Gastroenteritis aguda',
    category: 'Digestivo',
    anamnesis: 'Cuadro caracterizado por deposiciones líquidas de consistencia disminuida en las últimas 24 horas, asociadas a episodios de vómitos alimentarios. Refiere dolor abdominal tipo cólico difuso, sensación febril y sed moderada. Tolerancia oral parcial/nula en las últimas horas. No refiere sangre ni pus en deposiciones.',
    exam: 'Lúcido, hidratado/deshidratación leve, perfundido, llene capilar < 2 seg. Mucosas húmedas/semihúmedas, ojos normales/ligeramente hundidos. Abdomen blando, deprimible, doloroso a la palpación difusa, ruidos hidroaéreos aumentados. Sin signos de irritación peritoneal (Blumberg negativo). Diuresis presente.',
    actuacion: '- Hidratación oral fraccionada y frecuente (sales de rehidratación oral).\n- Régimen blando y liviano según tolerancia.\n- Signos de alarma: Boca muy seca, llanto sin lágrimas, ojos hundidos, decaimiento extremo, no orinar en más de 6 horas, vómitos que impiden hidratarse, o deposiciones con sangre.',
    farmacos: [
      { id: 'sro', name: 'SALES DE REHIDRATACIÓN ORAL', dosis: '1 SOBRE', presentacion: 'SOBRES', defaultCantidad: 1, defaultHoras: 8, defaultDias: 3 },
      { id: 'viadil_comp', name: 'VIADIL (PARGEVERINA)', dosis: '10 MG', presentacion: 'COMPRIMIDOS', defaultCantidad: 1, defaultHoras: 8, defaultDias: 3 },
      { id: 'domper_comp', name: 'DOMPERIDONA', dosis: '10 MG', presentacion: 'COMPRIMIDOS', defaultCantidad: 1, defaultHoras: 8, defaultDias: 3 },
      { id: 'perenterol', name: 'PERENTEROL', dosis: '250 MG', presentacion: 'CÁPSULAS', defaultCantidad: 1, defaultHoras: 12, defaultDias: 5 }
    ]
  },
  {
    id: 'alergia',
    name: 'Alergia, no especificada',
    category: 'Dermatológico / Alergias',
    anamnesis: 'Paciente consulta por cuadro agudo de prurito generalizado asociado a la aparición de lesiones eritemato-papulares (habones) diseminadas en tronco y extremidades tras la exposición a presunto alérgeno (alimentario/medicamento/contacto). Niega disnea, disfonía, estridor, dolor abdominal, náuseas ni compromiso hemodinámico.',
    exam: 'Buen estado general, hemodinámicamente estable. Piel: Habones eritematosos, sobreelevados, pruriginosos en tronco y extremidades. Mucosa oral indemne, sin edema de úvula ni lengua. Respiratorio: Murmullo pulmonar conservado, sin sibilancias ni estridor laríngeo. Cardiovascular: Ruidos cardiacos rítmicos, regulares, pulsos conservados.',
    actuacion: '- Evitar contacto con el presunto alérgeno causante.\n- Mantener la piel fresca.\n- Signos de alarma INMEDIATOS: Dificultad para respirar o tragar, sensación de garganta cerrada, ronquera súbita, hinchazón de labios, lengua o cara, mareos intensos o desmayo.',
    farmacos: [
      { id: 'lorat_10_al', name: 'LORATADINA', dosis: '10 MG', presentacion: 'COMPRIMIDOS', defaultCantidad: 1, defaultHoras: 24, defaultDias: 5 },
      { id: 'cetir_10', name: 'CETIRIZINA', dosis: '10 MG', presentacion: 'COMPRIMIDOS', defaultCantidad: 1, defaultHoras: 24, defaultDias: 5 },
      { id: 'deslorat_5', name: 'DESLORATADINA', dosis: '5 MG', presentacion: 'COMPRIMIDOS', defaultCantidad: 1, defaultHoras: 24, defaultDias: 5 }
    ]
  },
  {
    id: 'asma',
    name: 'Crisis asmática',
    category: 'Respiratorio',
    anamnesis: 'Paciente con antecedente de asma bronquial/SBO recurrente, consulta por cuadro caracterizado por disnea de inicio progresivo, tos espasmódica, sibilancias audibles y opresión torácica. Refiere desencadenante (infección respiratoria alta/exposición a alérgeno). Uso de inhalador de rescate (salbutamol) con respuesta parcial/nula.',
    exam: 'Lúcido, cooperador, disneico, taquipneico. Uso de musculatura accesoria (tiraje intercostal/subcostal leve a moderado). Pulmonar: Expansión torácica conservada, murmullo pulmonar disminuido globalmente, espiración prolongada, sibilancias bilaterales difusas audibles en ambas fases.',
    actuacion: '- Mantener reposo en posición sentada o semisentada.\n- Usar inhalador de rescate (salbutamol) según indicación.\n- Signos de alarma INMEDIATOS: Dificultad para hablar por falta de aire, hundimiento marcado del pecho, labios o uñas azulados, agitación extrema o falta de respuesta al inhalador de rescate.',
    farmacos: [
      { id: 'salbut_inh', name: 'SALBUTAMOL', dosis: '100 MCG', presentacion: 'INHALADOR', defaultCantidad: 2, defaultHoras: 6, defaultDias: 5 },
      { id: 'predn_20', name: 'PREDNISONA', dosis: '20 MG', presentacion: 'COMPRIMIDOS', defaultCantidad: 1, defaultHoras: 24, defaultDias: 5 }
    ]
  },
  {
    id: 'otitis',
    name: 'Otitis media aguda (OMA)',
    category: 'Otorrinolaringología',
    anamnesis: 'Paciente consulta por otalgia aguda de inicio súbito, de carácter pulsátil, unilateral (derecho/izquierdo). Se asocia a sensación de hipoacusia, irritabilidad/llanto en lactantes y fiebre. Sin otorrea previa.',
    exam: 'Faringe levemente congestiva. Otoscopia: Conducto auditivo externo permeable, membrana timpánica eritematosa, abombada, con pérdida del triángulo luminoso y disminución de la movilidad. Sin perforación ni otorrea.',
    actuacion: '- Mantener reposo.\n- Evitar entrada de agua al oído afectado.\n- Aplicar compresas tibias externas para aliviar el dolor.\n- Signos de alarma: Salida de líquido/sangre/pus por el oído, enrojecimiento doloroso detrás de la oreja, cefalea intensa, vómitos persistentes o fiebre alta sostenida.',
    farmacos: [
      { id: 'amox_500', name: 'AMOXICILINA', dosis: '500 MG', presentacion: 'CÁPSULAS', defaultCantidad: 1, defaultHoras: 8, defaultDias: 7 },
      { id: 'amox_clav', name: 'AMOXICILINA / ÁCIDO CLAVULÁNICO', dosis: '875/125 MG', presentacion: 'COMPRIMIDOS', defaultCantidad: 1, defaultHoras: 12, defaultDias: 7 },
      { id: 'ibup_400_ot', name: 'IBUPROFENO', dosis: '400 MG', presentacion: 'COMPRIMIDOS', defaultCantidad: 1, defaultHoras: 8, defaultDias: 5 },
      { id: 'parac_500_ot', name: 'PARACETAMOL', dosis: '500 MG', presentacion: 'COMPRIMIDOS', defaultCantidad: 1, defaultHoras: 8, defaultDias: 5 }
    ]
  },
  {
    id: 'faringoamigdalitis',
    name: 'Faringoamigdalitis aguda',
    category: 'Otorrinolaringología',
    anamnesis: 'Consulta por odinofagia intensa de inicio agudo, disfagia, sensación febril y cefalea. Refiere compromiso del estado general y adenopatías cervicales dolorosas. Sin tos ni coriza asociada.',
    exam: 'Faringe intensamente congestiva, amígdalas hipertróficas con presencia de placas de exudado pultáceo bilateral. Adenopatías submandibulares y cervicales anteriores palpables, dolorosas a la palpación. Sin trismus ni desviación de úvula.',
    actuacion: '- Abundante hidratación con líquidos templados o fríos.\n- Reposo.\n- Signos de alarma: Dificultad para respirar, incapacidad para tragar saliva (babeo), trismus (dificultad para abrir la boca), úvula desviada o fiebre que persiste tras 48 horas de tratamiento.',
    farmacos: [
      { id: 'amox_500_fa', name: 'AMOXICILINA', dosis: '500 MG', presentacion: 'CÁPSULAS', defaultCantidad: 1, defaultHoras: 8, defaultDias: 7 },
      { id: 'azitro_500', name: 'AZITROMICINA', dosis: '500 MG', presentacion: 'COMPRIMIDOS', defaultCantidad: 1, defaultHoras: 24, defaultDias: 3 },
      { id: 'ibup_400_fa', name: 'IBUPROFENO', dosis: '400 MG', presentacion: 'COMPRIMIDOS', defaultCantidad: 1, defaultHoras: 8, defaultDias: 5 }
    ]
  },
  {
    id: 'itu',
    name: 'Infección del tracto urinario (ITU)',
    category: 'Nefrourología',
    anamnesis: 'Paciente consulta por cuadro de disuria dolorosa, poliaquiuria, tenesmo vesical y dolor hipogástrico. Refiere orinas turbias, de mal olor y hematuria macroscópica terminal. Niega fiebre, escalofríos ni dolor lumbar.',
    exam: 'Buen estado general, afebril. Abdomen blando, deprimible, doloroso a la palpación profunda en hipogastrio. Puño percusión lumbar (PPL) negativa bilateral. Puntos ureterales negativos.',
    actuacion: '- Abundante consumo de agua.\n- No aguantar deseos de orinar.\n- Signos de alarma: Fiebre alta con dolor lumbar o en costado, escalofríos intensos, vómitos repetidos que impiden tomar medicamentos, o sangrado abundante en la orina.',
    farmacos: [
      { id: 'nitro_100', name: 'NITROFURANTOÍNA', dosis: '100 MG', presentacion: 'CÁPSULAS', defaultCantidad: 1, defaultHoras: 8, defaultDias: 7 },
      { id: 'cipro_500', name: 'CIPROFLOXACINO', dosis: '500 MG', presentacion: 'COMPRIMIDOS', defaultCantidad: 1, defaultHoras: 12, defaultDias: 5 },
      { id: 'cefad_500', name: 'CEFADROXILO', dosis: '500 MG', presentacion: 'CÁPSULAS', defaultCantidad: 1, defaultHoras: 12, defaultDias: 7 }
    ]
  },
  {
    id: 'neumonia',
    name: 'Neumonía adquirida en la comunidad (NAC)',
    category: 'Respiratorio',
    anamnesis: 'Paciente consulta por tos productiva con expectoración mucopurulenta/herrumbrosa, dolor torácico de tipo pleurítico unilateral que aumenta con la inspiración profunda, fiebre alta persistente con calofríos y disnea de esfuerzo.',
    exam: 'Estado general regular, febril, taquipneico. Pulmonar: Expansión torácica disminuida en hemitórax afectado, matidez a la percusión localizada, aumento de las vibraciones vocales, murmullo pulmonar disminuido con presencia de crépitos localizados y soplo tubario en zona afectada.',
    actuacion: '- Reposo absoluto en casa.\n- Abundante hidratación oral.\n- Control médico programado.\n- Signos de alarma INMEDIATOS: Respiración muy rápida, ahogo al mínimo esfuerzo, hundimiento del pecho al respirar, coloración azulada en labios o uñas, o somnolencia marcada.',
    farmacos: [
      { id: 'amox_clav_nac', name: 'AMOXICILINA / ÁCIDO CLAVULÁNICO', dosis: '875/125 MG', presentacion: 'COMPRIMIDOS', defaultCantidad: 1, defaultHoras: 12, defaultDias: 7 },
      { id: 'amox_1g', name: 'AMOXICILINA', dosis: '1 G', presentacion: 'COMPRIMIDOS', defaultCantidad: 1, defaultHoras: 8, defaultDias: 7 },
      { id: 'azitro_500_nac', name: 'AZITROMICINA', dosis: '500 MG', presentacion: 'COMPRIMIDOS', defaultCantidad: 1, defaultHoras: 24, defaultDias: 5 }
    ]
  },
  {
    id: 'hipertensiva',
    name: 'Crisis hipertensiva',
    category: 'Cardiovascular',
    anamnesis: 'Paciente con antecedente de hipertensión arterial, consulta por cefalea holocraneana de moderada intensidad, tinitus, fotopsias y mareos de inicio agudo. Niega dolor torácico, disnea, déficit neurológico focal o alterations visuales mayores.',
    exam: 'Lúcido, orientado, vigil. Presión Arterial: X/Y mmHg. Cardiovascular: Ruidos cardiacos rítmicos, regulares, sin soplos. Examen neurológico sumario normal, sin focalidad ni signos de meningismo.',
    actuacion: '- Reposo absoluto en ambiente tranquilo y sin estímulos luminosos o ruidosos.\n- Signos de alarma INMEDIATOS: Dolor torácico opresivo irradiado al brazo/cuello, falta de aire súbita, cefalea extremadamente intensa de inicio brusco, dificultad para hablar o sonreír, debilidad en un lado del cuerpo o visión borrosa.',
    farmacos: [
      { id: 'capto_25', name: 'CAPTOPRIL', dosis: '25 MG', presentacion: 'COMPRIMIDOS', defaultCantidad: 1, defaultHoras: 12, defaultDias: 1 },
      { id: 'enal_10', name: 'ENALAPRIL', dosis: '10 MG', presentacion: 'COMPRIMIDOS', defaultCantidad: 1, defaultHoras: 12, defaultDias: 7 },
      { id: 'amlo_5', name: 'AMLODIPINO', dosis: '5 MG', presentacion: 'COMPRIMIDOS', defaultCantidad: 1, defaultHoras: 24, defaultDias: 7 }
    ]
  },
  {
    id: 'lumbago',
    name: 'Lumbago agudo / Lumbalgia',
    category: 'Musculoesquelético',
    anamnesis: 'Consulta por dolor lumbar bajo de inicio brusco tras esfuerzo físico/giro forzado. Dolor limita la deambulación y bipedestación, irradia a glúteos pero no sobrepasa la rodilla. Alivia parcialmente en decúbito.',
    exam: 'Marcha antálgica. Columna lumbar con pérdida de la lordosis fisiológica por contractura de musculatura paravertebral bilateral. Puntos de Valleix negativos. Laségue y Bragard negativos bilateral. Reflejos osteotendíneos y sensibilidad conservada.',
    actuacion: '- Evitar el reposo absoluto en cama; mantener movimiento suave tolerado.\n- Aplicar calor local en zona lumbar.\n- Signos de alarma INMEDIATOS: Pérdida de fuerza o adormecimiento en piernas, pérdida de sensibilidad perianal, pérdida del control de orina o deposiciones, o fiebre alta asociada al dolor lumbar.',
    farmacos: [
      { id: 'keto_100', name: 'KETOPROFENO', dosis: '100 MG', presentacion: 'COMPRIMIDOS', defaultCantidad: 1, defaultHoras: 12, defaultDias: 5 },
      { id: 'ciclo_5', name: 'CICLOBENZAPRINA', dosis: '5 MG', presentacion: 'COMPRIMIDOS', defaultCantidad: 1, defaultHoras: 12, defaultDias: 5 },
      { id: 'cele_200', name: 'CELECOXIB', dosis: '200 MG', presentacion: 'CÁPSULAS', defaultCantidad: 1, defaultHoras: 24, defaultDias: 5 }
    ]
  },
  {
    id: 'quemadura',
    name: 'Quemadura menor',
    category: 'Traumatología / Procedimientos',
    anamnesis: 'Paciente refiere accidente doméstico (contacto con líquido caliente/fuego/objeto caliente), sufriendo quemadura en extremidad/zona. Presenta dolor local urente intenso y aparición progresiva de eritema/ampollas.',
    exam: 'Lesión eritematosa en zona afectada, dolorosa a la palpación (1° grado) / Presencia de flictenas (ampollas) con lecho rosado, húmedo y doloroso al tacto (2° grado superficial). Extensión estimada: X% de superficie corporal total.',
    actuacion: '- Enfriar la zona con agua corriente templada o fría durante 10-15 minutos.\n- Cubrir con gasa limpia y estéril sin apretar.\n- No romper las ampollas.\n- Signos de alarma: Dolor intenso que no cede, enrojecimiento o hinchazón que se extiende alrededor de la quemadura, salida de pus, mal olor o fiebre.',
    farmacos: [
      { id: 'parac_500_qu', name: 'PARACETAMOL', dosis: '500 MG', presentacion: 'COMPRIMIDOS', defaultCantidad: 1, defaultHoras: 8, defaultDias: 3 },
      { id: 'ibup_400_qu', name: 'IBUPROFENO', dosis: '400 MG', presentacion: 'COMPRIMIDOS', defaultCantidad: 1, defaultHoras: 8, defaultDias: 5 }
    ]
  },
  {
    id: 'esguince',
    name: 'Esguince de tobillo',
    category: 'Musculoesquelético',
    anamnesis: 'Paciente refiere mecanismo de inversión forzada del tobillo derecho/izquierdo durante deambulación/actividad física. Presenta dolor agudo localizado, aumento de volumen local y dificultad para el apoyo del pie.',
    exam: 'Marcha claudicante. Tobillo con aumento de volumen local y equimosis perimaleolar externa. Dolor exquisito a la palpación de ligamento talofibular anterior. Sin dolor en maléolos óseos, base del 5° metatarsiano ni hueso navicular (Criterios de Ottawa negativos).',
    actuacion: '- Reposo de la extremidad lesionada.\n- Aplicar hielo local (cubierto con un paño) por 15 minutos, varias veces al día.\n- Mantener el pie elevado.\n- Usar vendaje de soporte suave.\n- Signos de alarma: Dedos fríos, pálidos o morados, pérdida de sensibilidad en el pie, dolor que aumenta progresivamente, o incapacidad total de apoyar el pie tras 48 horas.',
    farmacos: [
      { id: 'ibup_400_esg', name: 'IBUPROFENO', dosis: '400 MG', presentacion: 'COMPRIMIDOS', defaultCantidad: 1, defaultHoras: 8, defaultDias: 5 },
      { id: 'keto_100_esg', name: 'KETOPROFENO', dosis: '100 MG', presentacion: 'COMPRIMIDOS', defaultCantidad: 1, defaultHoras: 12, defaultDias: 5 }
    ]
  },
  {
    id: 'colico_renal',
    name: 'Cólico renal / Urolitiasis',
    category: 'Nefrourología',
    anamnesis: 'Paciente consulta por dolor lumbar agudo de gran intensidad (EVA 9-10/10), de tipo cólico, de inicio súbito, irradiado a flanco e ingle homologa. Se acompaña de náuseas, vómitos, agitación psicomotora y disuria. Sin fiebre.',
    exam: 'Paciente inquieto, no encuentra posición de alivio. Afebril. Puño percusión lumbar (PPL) francamente positiva en hemitórax/lado afectado. Abdomen blando, deprimible, doloroso a la palpación en flanco. Puntos ureterales superiores y medios positivos.',
    actuacion: '- Abundante hidratación oral si tolera la vía oral.\n- Calor local en región lumbar.\n- Signos de alarma INMEDIATOS: Fiebre alta con escalofríos (sospecha de pielonefritis obstructiva o sepsis urinaria), anuria o imposibilidad de orinar, o dolor que no cede con analgésicos.',
    farmacos: [
      { id: 'keto_100_col', name: 'KETOPROFENO', dosis: '100 MG', presentacion: 'COMPRIMIDOS', defaultCantidad: 1, defaultHoras: 12, defaultDias: 5 },
      { id: 'viadil_col', name: 'VIADIL (PARGEVERINA)', dosis: '10 MG', presentacion: 'COMPRIMIDOS', defaultCantidad: 1, defaultHoras: 8, defaultDias: 3 },
      { id: 'tams_04', name: 'TAMSULOSINA', dosis: '0.4 MG', presentacion: 'CÁPSULAS', defaultCantidad: 1, defaultHoras: 24, defaultDias: 7 }
    ]
  },
  {
    id: 'contusion',
    name: 'Contusión / Traumatismo leve',
    category: 'Traumatología',
    anamnesis: 'Paciente consulta por contusión directa en zona (extremidad/tronco) secundaria a caída de su propia altura/golpe directo. Presenta dolor local de moderada intensidad y aumento de volumen local. Niega pérdida de conciencia, deambula.',
    exam: 'Aumento de volumen localizado, equimosis superficial. Dolor a la palpación de partes blandas. Movilidad articular conservada activa y pasiva, pulsos distales presentes y llenado capilar normal. Sin deformidades óseas evidentes.',
    actuacion: '- Aplicar compresas frías o hielo (cubierto) durante 15 minutos, 3-4 veces al día por 48 horas.\n- Mantener la zona reposada y en lo posible elevada.\n- Signos de alarma: Aumento progresivo del dolor o volumen, adormecimiento o frialdad distal, o imposibilidad de mover la extremidad.',
    farmacos: [
      { id: 'parac_500_con', name: 'PARACETAMOL', dosis: '500 MG', presentacion: 'COMPRIMIDOS', defaultCantidad: 1, defaultHoras: 8, defaultDias: 3 },
      { id: 'ibup_400_con', name: 'IBUPROFENO', dosis: '400 MG', presentacion: 'COMPRIMIDOS', defaultCantidad: 1, defaultHoras: 8, defaultDias: 5 }
    ]
  }
];

const getCategoryStyle = (category: string) => {
  const cat = category.toLowerCase();
  if (cat.includes('respiratorio')) {
    return {
      card: 'bg-sky-50/70 border-sky-200 border-l-4 border-l-sky-500 hover:bg-sky-50 hover:border-sky-300',
      selected: 'bg-sky-100/90 border-sky-500 border-l-4 border-l-sky-600 shadow-xs ring-1 ring-sky-400/50',
      badge: 'bg-sky-100 text-sky-800 border-sky-200',
    };
  }
  if (cat.includes('digestivo')) {
    return {
      card: 'bg-amber-50/70 border-amber-200 border-l-4 border-l-amber-500 hover:bg-amber-50 hover:border-amber-300',
      selected: 'bg-amber-100/90 border-amber-500 border-l-4 border-l-amber-600 shadow-xs ring-1 ring-amber-400/50',
      badge: 'bg-amber-100 text-amber-800 border-amber-200',
    };
  }
  if (cat.includes('dermatol') || cat.includes('alergia')) {
    return {
      card: 'bg-pink-50/70 border-pink-200 border-l-4 border-l-pink-500 hover:bg-pink-50 hover:border-pink-300',
      selected: 'bg-pink-100/90 border-pink-500 border-l-4 border-l-pink-600 shadow-xs ring-1 ring-pink-400/50',
      badge: 'bg-pink-100 text-pink-800 border-pink-200',
    };
  }
  if (cat.includes('otorrino')) {
    return {
      card: 'bg-violet-50/70 border-violet-200 border-l-4 border-l-violet-500 hover:bg-violet-50 hover:border-violet-300',
      selected: 'bg-violet-100/90 border-violet-500 border-l-4 border-l-violet-600 shadow-xs ring-1 ring-violet-400/50',
      badge: 'bg-violet-100 text-violet-800 border-violet-200',
    };
  }
  if (cat.includes('nefrouro')) {
    return {
      card: 'bg-yellow-50/70 border-yellow-200 border-l-4 border-l-yellow-500 hover:bg-yellow-50 hover:border-yellow-300',
      selected: 'bg-yellow-100/90 border-yellow-500 border-l-4 border-l-yellow-600 shadow-xs ring-1 ring-yellow-400/50',
      badge: 'bg-yellow-100 text-yellow-800 border-yellow-200',
    };
  }
  if (cat.includes('cardiovascular')) {
    return {
      card: 'bg-rose-50/70 border-rose-200 border-l-4 border-l-rose-500 hover:bg-rose-50 hover:border-rose-300',
      selected: 'bg-rose-100/90 border-rose-500 border-l-4 border-l-rose-600 shadow-xs ring-1 ring-rose-400/50',
      badge: 'bg-rose-100 text-rose-800 border-rose-200',
    };
  }
  if (cat.includes('musculoesquel')) {
    return {
      card: 'bg-indigo-50/70 border-indigo-200 border-l-4 border-l-indigo-500 hover:bg-indigo-50 hover:border-indigo-300',
      selected: 'bg-indigo-100/90 border-indigo-500 border-l-4 border-l-indigo-600 shadow-xs ring-1 ring-indigo-400/50',
      badge: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    };
  }
  if (cat.includes('traumatol')) {
    return {
      card: 'bg-orange-50/70 border-orange-200 border-l-4 border-l-orange-500 hover:bg-orange-50 hover:border-orange-300',
      selected: 'bg-orange-100/90 border-orange-500 border-l-4 border-l-orange-600 shadow-xs ring-1 ring-orange-400/50',
      badge: 'bg-orange-100 text-orange-800 border-orange-200',
    };
  }
  return {
    card: 'bg-emerald-50/70 border-emerald-200 border-l-4 border-l-emerald-500 hover:bg-emerald-50 hover:border-emerald-300',
    selected: 'bg-emerald-100/90 border-emerald-500 border-l-4 border-l-emerald-600 shadow-xs ring-1 ring-emerald-400/50',
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  };
};

export const SapuMenu: React.FC<SapuMenuProps> = () => {
  // Campos de la Ficha Clínica
  const [anamnesisText, setAnamnesisText] = useState('');
  const [exploracionText, setExploracionText] = useState('');
  const [actuacionText, setActuacionText] = useState('');
  const [isUppercase, setIsUppercase] = useState<boolean>(false);

  // Búsqueda y Diagnósticos seleccionados
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPathologies, setSelectedPathologies] = useState<Pathology[]>([]);

  // Lista filtrada de todos los diagnósticos posibles
  const filteredPathologies = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return PATHOLOGIES;
    const norm = q.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return PATHOLOGIES.filter(p =>
      p.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(norm) ||
      p.category.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(norm)
    );
  }, [searchQuery]);

  const toggleSelectPathology = (pathology: Pathology) => {
    setSelectedPathologies(prev => {
      const exists = prev.some(p => p.id === pathology.id);
      return exists ? prev.filter(p => p.id !== pathology.id) : [...prev, pathology];
    });
  };

  // Reconstruir Anamnesis, Exploración y Actuación al cambiar los diagnósticos seleccionados
  useEffect(() => {
    if (selectedPathologies.length === 0) {
      setAnamnesisText('');
      setExploracionText('');
      setActuacionText('');
      return;
    }

    setAnamnesisText(selectedPathologies.map(p => p.anamnesis).join('\n\n'));
    setExploracionText(selectedPathologies.map(p => p.exam).join('\n\n'));

    const generalIndications: string[] = [];
    const alarmSigns: string[] = [];

    selectedPathologies.forEach(p => {
      const lines = p.actuacion.split('\n');
      lines.forEach(line => {
        const trimmed = line.trim();
        if (!trimmed) return;

        if (trimmed.toLowerCase().includes('signos de alarma')) {
          let detail = trimmed.replace(/^-\s*/, '');
          detail = detail.replace(/^signos de alarma\s*(inmediatos)?\s*:?\s*/i, '').trim();
          detail = detail.replace(/^signos de alarma\s*:?\s*/i, '').trim();
          if (detail && !alarmSigns.includes(detail)) {
            alarmSigns.push(detail);
          }
        } else {
          const bullet = trimmed.startsWith('-') ? trimmed : `- ${trimmed}`;
          if (!generalIndications.includes(bullet)) {
            generalIndications.push(bullet);
          }
        }
      });
    });

    let result = generalIndications.join('\n');
    if (alarmSigns.length > 0) {
      const combinedAlarm = `- Signos de alarma: ${alarmSigns.join(' ')}`;
      result = result ? `${result}\n${combinedAlarm}` : combinedAlarm;
    }
    setActuacionText(result);
  }, [selectedPathologies]);

  // Función para resetear todo
  const handleClearAll = () => {
    if (window.confirm('¿Estás seguro de borrar todos los datos ingresados?')) {
      setAnamnesisText('');
      setExploracionText('');
      setActuacionText('');
      setSelectedPathologies([]);
      setSearchQuery('');
    }
  };

  return (
    <div className="w-full font-sans text-slate-800">
      {/* REJILLA PRINCIPAL: IZQUIERDA (BÚSQUEDA Y LISTADO DE DIAGNÓSTICOS) - COLS 8/12 | DERECHA (ANAMNESIS, EXPLORACIÓN Y ACTUACIÓN) - COLS 4/12 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">

        {/* COLUMNA IZQUIERDA: BARRA DE BÚSQUEDA + TODOS LOS DIAGNÓSTICOS LISTADOS */}
        <div className="lg:col-span-8 flex flex-col lg:h-[calc(100vh-140px)]">
          <div className="bg-white p-2.5 rounded-xl border border-slate-200/90 shadow-sm flex-1 min-h-0 flex flex-col overflow-hidden">
            <section className="bg-[#F8FAFC] rounded-xl shadow-sm border border-slate-200 p-4 flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">

              {/* Barra de búsqueda */}
              <div className="shrink-0 space-y-2">
                <div className="relative flex items-center">
                  <Search className="w-5 h-5 absolute left-3.5 text-slate-400 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar diagnóstico o categoría (ej. rinofaringitis, esguince, NAC, ITU, lumbago)..."
                    className="w-full pl-10 pr-10 py-2.5 h-[44px] bg-white border border-slate-300 rounded-lg shadow-sm focus:ring-2 focus:ring-sky-500 focus:border-sky-500 outline-none text-slate-800 font-sans text-sm placeholder-slate-400"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-3 text-slate-400 hover:text-slate-600 p-1 rounded cursor-pointer"
                      title="Limpiar búsqueda"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between text-xs text-slate-500 px-0.5">
                  <span className="flex items-center gap-1.5 font-medium">
                    <Stethoscope className="w-3.5 h-3.5 text-sky-600" />
                    Mostrando <strong className="text-slate-700">{filteredPathologies.length}</strong> de {PATHOLOGIES.length} diagnósticos
                  </span>
                  {selectedPathologies.length > 0 && (
                    <span className="bg-sky-100 text-sky-800 font-bold px-2.5 py-0.5 rounded-full border border-sky-300">
                      {selectedPathologies.length} seleccionado(s)
                    </span>
                  )}
                </div>
              </div>

              {/* Listado completo de diagnósticos posibles */}
              <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar pr-1 space-y-1.5">
                {filteredPathologies.length > 0 ? (
                  filteredPathologies.map((p) => {
                    const isSelected = selectedPathologies.some(item => item.id === p.id);
                    const catStyle = getCategoryStyle(p.category);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => toggleSelectPathology(p)}
                        className={`w-full text-left px-3.5 py-2.5 rounded-lg border transition-all flex items-center justify-between gap-3 cursor-pointer text-slate-800 ${
                          isSelected ? catStyle.selected : catStyle.card
                        }`}
                      >
                        <div className="min-w-0 flex-1 flex items-center gap-2.5 flex-wrap">
                          <span className="font-semibold text-sm">{p.name}</span>
                          <span className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full border ${catStyle.badge}`}>
                            {p.category}
                          </span>
                        </div>
                        <span
                          className={`shrink-0 inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-md border transition-colors ${
                            isSelected
                              ? 'bg-emerald-600 text-white border-emerald-700 shadow-xs'
                              : 'bg-white/90 text-slate-600 border-slate-200'
                          }`}
                        >
                          {isSelected ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              Seleccionado
                            </>
                          ) : (
                            'Seleccionar'
                          )}
                        </span>
                      </button>
                    );
                  })
                ) : (
                  <div className="py-12 text-center text-sm text-slate-400">
                    No se encontraron diagnósticos que coincidan con "{searchQuery}".
                  </div>
                )}
              </div>

            </section>
          </div>
        </div>

        {/* COLUMNA DERECHA: FIJA CON RESUMEN Y BOTÓN BORRAR TODO EN BLOQUE APARTE DEBAJO */}
        <div className="lg:col-span-4 lg:sticky lg:top-4 flex flex-col gap-2.5 lg:h-[calc(100vh-140px)]">
          {/* Bloque Resumen Ficha Clínica */}
          <div className="bg-white p-2.5 rounded-xl border border-slate-200/90 shadow-sm flex-1 min-h-0 flex flex-col overflow-hidden w-full">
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
                {/* Bloque Anamnesis */}
                <div className="flex-1 flex flex-col min-h-0">
                  <div className="flex justify-between items-center mb-0.5 flex-shrink-0">
                    <label htmlFor="anamnesisText" className="block text-[11px] font-semibold text-slate-800 cursor-pointer">Anamnesis</label>
                    <CopyButton textToCopy={isUppercase ? anamnesisText.toUpperCase() : anamnesisText} />
                  </div>
                  <textarea
                    id="anamnesisText"
                    name="anamnesisText"
                    value={isUppercase ? anamnesisText.toUpperCase() : anamnesisText}
                    onChange={e => setAnamnesisText(e.target.value)}
                    placeholder="Anamnesis del paciente..."
                    className="flex-1 w-full p-1.5 py-1 bg-white border border-slate-300 rounded-md shadow-sm custom-scrollbar text-[10.5px] text-slate-800 font-mono outline-none focus:ring-1 focus:ring-sky-500 focus:border-sky-500 resize-none"
                  />
                </div>
                {/* Bloque Exploración */}
                <div className="flex-1 flex flex-col min-h-0">
                  <div className="flex justify-between items-center mb-0.5 flex-shrink-0">
                    <label htmlFor="exploracionText" className="block text-[11px] font-semibold text-slate-800 cursor-pointer">Exploración</label>
                    <CopyButton textToCopy={isUppercase ? exploracionText.toUpperCase() : exploracionText} />
                  </div>
                  <textarea
                    id="exploracionText"
                    name="exploracionText"
                    value={isUppercase ? exploracionText.toUpperCase() : exploracionText}
                    onChange={e => setExploracionText(e.target.value)}
                    placeholder="Examen físico general y segmentario..."
                    className="flex-1 w-full p-1.5 py-1 bg-white border border-slate-300 rounded-md shadow-sm custom-scrollbar text-[10.5px] text-slate-800 font-mono outline-none focus:ring-1 focus:ring-sky-500 focus:border-sky-500 resize-none"
                  />
                </div>
                {/* Bloque Actuación */}
                <div className="flex-1 flex flex-col min-h-0">
                  <div className="flex justify-between items-center mb-0.5 flex-shrink-0">
                    <label htmlFor="actuacionText" className="block text-[11px] font-semibold text-slate-800 cursor-pointer">Actuación</label>
                    <CopyButton textToCopy={isUppercase ? actuacionText.toUpperCase() : actuacionText} />
                  </div>
                  <textarea
                    id="actuacionText"
                    name="actuacionText"
                    value={isUppercase ? actuacionText.toUpperCase() : actuacionText}
                    onChange={e => setActuacionText(e.target.value)}
                    placeholder="- Indicación 1.&#10;- Indicación 2.&#10;- Signos de alarma: ..."
                    className="flex-1 w-full p-1.5 py-1 bg-white border border-slate-300 rounded-md shadow-sm custom-scrollbar text-[10.5px] text-slate-800 font-mono outline-none focus:ring-1 focus:ring-sky-500 focus:border-sky-500 resize-none"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Bloque Aparte para el Botón de Borrar Todo */}
          <div className="bg-white p-2.5 rounded-xl border border-slate-200/90 shadow-sm flex-shrink-0">
            <button
              type="button"
              onClick={handleClearAll}
              className="w-full py-2.5 px-4 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs uppercase tracking-wider rounded-lg transition-colors flex items-center justify-center gap-2 shadow-sm cursor-pointer active:scale-[0.99]"
            >
              <Trash2 className="w-4 h-4 text-white" />
              <span>BORRAR TODO</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};

export default SapuMenu;
