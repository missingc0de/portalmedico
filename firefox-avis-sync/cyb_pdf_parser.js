// CYB Servicios Médicos PDF Lab Report Parser
// Converts pdf.js text-content pages (with x/y coordinates) into clean copyable clinical lab summary:
//   ÚLTIMO LABORATORIO DD/MM/AAAA
//   CREATI 0.77
//   AC. URICO 7.80*
//   ...

(function (globalScope) {
  function norm(s) {
    return String(s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function parseNumeric(raw) {
    if (raw == null) return null;
    const cleaned = String(raw)
      .replace(/\*/g, '')
      .replace(/,/g, '.')
      .replace(/^[<>]=?\s*/, '')
      .trim();
    const m = cleaned.match(/^-?\d+(?:\.\d+)?$/);
    if (!m) return null;
    const n = parseFloat(m[0]);
    return Number.isNaN(n) ? null : n;
  }

  function isValueOutOfRange(rawResult, rawRange) {
    const resStr = String(rawResult || '').trim();
    if (/\*/.test(resStr)) return true;

    const val = parseNumeric(resStr);
    if (val === null) return false;

    const rng = norm(rawRange || '').replace(/,/g, '.');
    if (!rng) return false;

    // 1. Range "min - max" (e.g. "10.5 - 14.1", "0.000 - 0.800", "40 - 150")
    const dashMatch = rng.match(/(\d+(?:\.\d+)?)\s*(?:-|a|hasta)\s*(\d+(?:\.\d+)?)/);
    if (dashMatch && !rng.startsWith('menor') && !rng.startsWith('mayor') && !rng.startsWith('hasta')) {
      const min = parseFloat(dashMatch[1]);
      const max = parseFloat(dashMatch[2]);
      if (!Number.isNaN(min) && !Number.isNaN(max) && max >= min) {
        return val < min || val > max;
      }
    }

    // 2. Upper bound: "menor a 200", "menor que 200", "< 135", "<= 200", "hasta 5.0"
    const upperStrict = rng.match(/(?:menor\s+(?:a|que)|<)\s*(\d+(?:\.\d+)?)/);
    if (upperStrict && !rng.includes('<=')) {
      const lim = parseFloat(upperStrict[1]);
      if (!Number.isNaN(lim)) return val >= lim;
    }
    const upperInclusive = rng.match(/(?:hasta|<=|menor\s+o\s+igual\s+a?)\s*(\d+(?:\.\d+)?)/);
    if (upperInclusive) {
      const lim = parseFloat(upperInclusive[1]);
      if (!Number.isNaN(lim)) return val > lim;
    }

    // 3. Lower bound: "mayor a 60", "> 60", ">= 60", "sobre 60"
    const lowerStrict = rng.match(/(?:mayor\s+(?:a|que)|sobre|>)\s*(\d+(?:\.\d+)?)/);
    if (lowerStrict && !rng.includes('>=')) {
      const lim = parseFloat(lowerStrict[1]);
      if (!Number.isNaN(lim)) return val <= lim;
    }
    const lowerInclusive = rng.match(/(?:>=|mayor\s+o\s+igual\s+a?)\s*(\d+(?:\.\d+)?)/);
    if (lowerInclusive) {
      const lim = parseFloat(lowerInclusive[1]);
      if (!Number.isNaN(lim)) return val < lim;
    }

    return false;
  }

  function mapExamName(rawName, sectionTitle) {
    const n = norm(rawName);
    const sec = norm(sectionTitle || '');
    const isUrineSection = sec.includes('orina') || sec.includes('rac') || sec.includes('microalb') || n.includes('orina') || n.includes('urinaria');

    if (n.includes('creatinina') || n.includes('creatininuria')) {
      return isUrineSection ? 'CREATI ORINA' : 'CREATI';
    }
    if (n.includes('filtracion glomerular') || n.includes('vfg') || n.includes('tfg') || n.includes('egfr') || n.includes('ckd')) {
      return 'VFG';
    }
    if (n.includes('nitrogeno ureico') || n === 'bun' || n.includes('(bun)')) return 'NITRÓGENO UREICO';
    if (n === 'urea' || n === 'uremia') return 'UREA';
    if (n.includes('acido urico') || n.includes('ac. urico')) return 'AC. URICO';
    if (n.includes('hemoglobina glicosilada') || n.includes('hba1c') || n.includes('a1c')) return 'HBA1C';
    if (n.includes('glicemia') || n === 'glucosa' || n.includes('glucosa basal')) return 'GLIC';
    if (n === 'sodio' || n.startsWith('sodio ')) return 'SODIO';
    if (n === 'potasio' || n.startsWith('potasio ')) return 'POTASIO';
    if (n === 'cloro' || n.startsWith('cloro ') || n.includes('cloruro')) return 'CLORO';
    if (n.includes('colesterol total')) return 'COL TOTAL';
    if (n.includes('triglicerido')) return 'TRIG';
    if (n.includes('colesterol hdl') || n === 'hdl') return 'HDL';
    if (n.includes('colesterol ldl') || n === 'ldl') return 'LDL';
    if (n.includes('colesterol vldl') || n === 'vldl') return 'VLDL';
    if (n.includes('factor de riesgo') || n.includes('indice aterogenico')) return 'FR';
    if (n.includes('microalbuminuria') || (n.includes('albumina') && isUrineSection)) return 'MICROALBUMINURIA';
    if (n === 'rac' || n.includes('relacion albumina') || n.includes('indice albumina') || n.includes('albumina/creatinina')) return 'RAC';

    // Hemograma
    if (n.includes('globulos rojos') || n.includes('eritrocitos') || n === 'gr') return 'GR';
    if (n.includes('hematocrito') || n === 'hcto') return 'HCTO';
    if (n === 'hemoglobina' || n === 'hb') return 'HB';
    if (n === 'vcm' || n === 'v.c.m.' || n.includes('volumen corpuscular')) return 'VCM';
    if (n === 'hcm' || n === 'h.c.m.' || n.includes('hemoglobina corpuscular media')) return 'HCM';
    if (n === 'chcm' || n === 'c.h.c.m.' || n.includes('concentracion de hemoglobina')) return 'CHCM';
    if (n === 'rdw' || n === 'r.d.w.' || n.includes('amplitud de distribucion')) return 'RDW';
    if (n.includes('plaquetas')) return 'PLAQUETAS';
    if (n.includes('globulos blancos') || n === 'leucocitos' || n === 'gb') return 'GB';
    if (n === 'vhs' || n === 'v.h.s.' || n.includes('eritrosedimentacion') || n.includes('sedimentacion')) return 'VHS';

    // Tiroides / Próstata
    if (n === 'tsh' || n === 't.s.h.' || n.includes('tiroestimulante') || n.includes('tirotropina')) return 'TSH';
    if (n.includes('t4 libre') || n === 't4l') return 'T4L';
    if (n.includes('t3 libre') || n === 't3l') return 'T3L';
    if (n.includes('antigeno prostatico') || n === 'psa' || n.includes('psa total')) return 'PSA';

    // Perfil Hepático / Coagulación
    if (n.includes('tiempo de protrombina') || n === 'tp') return 'TP';
    if (n.includes('% de actividad') || n.includes('actividad protrombina')) return '% ACTIVIDAD TP';
    if (n === 'inr' || n === 'i.n.r.') return 'INR';
    if (n.includes('bilirrubina directa') || n.includes('bilirrubna directa')) return 'BILI DIRECTA';
    if (n.includes('bilirrubina total') || n.includes('bilirrubna total')) return 'BILI TOTAL';
    if (n.includes('bilirrubina indirecta') || n.includes('bilirrubna indirecta')) return 'BILI INDIRECTA';
    if (n.includes('fosfatasa') && n.includes('alcalina')) return 'FA';
    if (n.includes('oxalacetica') || n.includes('got') || n === 'ast') return 'GOT';
    if (n.includes('piruvica') || n.includes('gpt') || n === 'alt') return 'GPT';
    if (n === 'ggt' || n.includes('gamma glutamil') || n.includes('gama glutamil')) return 'GGT';

    // Otros frecuentes APS
    if (n.includes('proteina c reactiva') || n === 'pcr') return 'PCR';
    if (n.includes('vitamina b12') || n.includes('vit b12')) return 'VIT B12';
    if (n.includes('vitamina d') || n.includes('25-oh')) return 'VIT D';
    if (n.includes('ferritina')) return 'FERRITINA';
    if (n.includes('fierro') || n.includes('hierro serico')) return 'FIERRO';
    if (n.includes('calcio')) return 'CALCIO';
    if (n.includes('fosforo')) return 'FÓSFORO';
    if (n.includes('magnesio')) return 'MAGNESIO';
    if (n.includes('albumina')) return 'ALBÚMINA';
    if (n.includes('proteinas totales')) return 'PROTEÍNAS TOTALES';
    if (n.includes('ldh') || n.includes('deshidrogenasa lactica')) return 'LDH';

    return String(rawName || '').trim().toUpperCase();
  }

  function isUrineRowNormal(name, result, outOfRange) {
    if (outOfRange) return false;
    const n = norm(name);
    const r = norm(result);
    if (!r) return true;
    // Qualitative parameters that should be negative / normal / absent
    const normalWords = ['negativo', 'negativa', 'normal', 'ausente', 'no se observa', 'no se observan', 'escasas', 'escasos', 'escasa', 'claro', 'limpido', 'transparente', 'amarillo', 'ligeramente turbio', '0-2', '0 - 2', '0-1', '0 - 1', '1-2', '0'];
    if (n.includes('ph') || n.includes('densidad') || n.includes('peso especifico')) {
      return !outOfRange;
    }
    if (normalWords.some((w) => r === w || r.startsWith(w))) return true;
    if (r.includes('positivo') || r.includes('abundante') || r.includes('+++') || r.includes('++') || r.includes('trazas')) {
      return false;
    }
    return true;
  }

  function formatDateDDMMYYYY(rawDate) {
    const m = String(rawDate || '').match(/(\d{2})[-/](\d{2})[-/](\d{4})/);
    if (m) return `${m[1]}/${m[2]}/${m[3]}`;
    const iso = String(rawDate || '').match(/(\d{4})[-/](\d{2})[-/](\d{2})/);
    if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
    return '';
  }

  /**
   * @param {Array<{ items: Array<{ str: string, x: number, y: number }> }>} pages
   * @param {string} [sourceUrl]
   */
  function parseCybPagesToSummary(pages, sourceUrl) {
    let reportDate = '';
    const lines = [];
    const seenKeys = new Set();

    for (const page of pages) {
      const items = (page && page.items) || [];
      const rows = [];
      for (const it of items) {
        if (!it || !it.str || !it.str.trim()) continue;
        const x = Math.round(it.x);
        const y = Math.round(it.y);
        let row = rows.find((r) => Math.abs(r.y - y) <= 3);
        if (!row) {
          row = { y, cells: [] };
          rows.push(row);
        }
        row.cells.push({ x, str: it.str.trim() });
      }
      rows.sort((a, b) => b.y - a.y);
      rows.forEach((r) => r.cells.sort((a, b) => a.x - b.x));

      // 1. Extract date (prefer F. Toma de muestra, fallback F. Atención paciente — match strictly AFTER the label so we never grab F. Nacimiento on the same row!)
      if (!reportDate) {
        for (const r of rows) {
          const joined = r.cells.map((c) => c.str).join(' ');
          const m = joined.match(/F\.\s*Toma de muestra\s*:?\s*(\d{2}[-/]\d{2}[-/]\d{4})/i);
          if (m) {
            reportDate = formatDateDDMMYYYY(m[1]);
            break;
          }
        }
      }
      if (!reportDate) {
        for (const r of rows) {
          const joined = r.cells.map((c) => c.str).join(' ');
          const m = joined.match(/F\.\s*Atenci[oó]n(?:\s+paciente)?\s*:?\s*(\d{2}[-/]\d{2}[-/]\d{4})/i);
          if (m) {
            reportDate = formatDateDDMMYYYY(m[1]);
            break;
          }
        }
      }

      // 2. Locate table header row ("Prueba" + "Resultado")
      let headerIdx = -1;
      let colResultadoX = 180;
      let colUMedidaX = 285;
      let colRangoX = 370;
      let colMetodoX = 475;

      for (let i = 0; i < rows.length; i++) {
        const texts = rows[i].cells.map((c) => norm(c.str));
        const hasPrueba = texts.some((t) => t === 'prueba' || t.includes('examen'));
        const hasRes = texts.some((t) => t === 'resultado');
        if (hasPrueba && hasRes) {
          headerIdx = i;
          for (const c of rows[i].cells) {
            const ct = norm(c.str);
            if (ct === 'resultado') colResultadoX = c.x;
            else if (ct.includes('u.medida') || ct.includes('unidad')) colUMedidaX = c.x;
            else if (ct.includes('rango') || ct.includes('referencia')) colRangoX = c.x;
            else if (ct.includes('metodo')) colMetodoX = c.x;
          }
          break;
        }
      }

      if (headerIdx === -1) continue;

      // Section title is usually 1 row above the table header
      let sectionTitle = '';
      if (headerIdx > 0) {
        const prevRowText = rows[headerIdx - 1].cells.map((c) => c.str).join(' ').trim();
        if (prevRowText && !/procedencia|tipo de muestra|nombre|rut/i.test(prevRowText)) {
          sectionTitle = prevRowText;
        }
      }

      const isOrinaCompletaPage = norm(sectionTitle).includes('orina completa');
      const orinaRows = [];

      // 3. Parse data rows below header until footer/notes
      for (let i = headerIdx + 1; i < rows.length; i++) {
        const r = rows[i];
        const fullLine = r.cells.map((c) => c.str).join(' ').trim();
        const fullNorm = norm(fullLine);

        if (
          fullNorm.startsWith('equipo:') ||
          fullNorm.startsWith('validado por') ||
          fullNorm.startsWith('niveles para') ||
          fullNorm.startsWith('clasificacion de riesgo') ||
          fullNorm.startsWith('este informe') ||
          fullNorm.startsWith('laboratorio adscrito') ||
          fullNorm.startsWith('(*)') ||
          fullNorm.startsWith('director tecnico') ||
          fullNorm.startsWith('tecnologo medico') ||
          fullNorm.startsWith('ldl no puede')
        ) {
          break;
        }

        const pruebaParts = [];
        const resParts = [];
        const unidadParts = [];
        const rangoParts = [];

        for (const c of r.cells) {
          if (c.x < colResultadoX - 15) {
            pruebaParts.push(c.str);
          } else if (c.x >= colResultadoX - 15 && c.x < colUMedidaX - 15) {
            resParts.push(c.str);
          } else if (c.x >= colUMedidaX - 15 && c.x < colRangoX - 15) {
            unidadParts.push(c.str);
          } else if (c.x >= colRangoX - 15 && c.x < colMetodoX - 15) {
            rangoParts.push(c.str);
          }
        }

        const prueba = pruebaParts.join(' ').trim();
        const resultado = resParts.join(' ').trim();
        const unidad = unidadParts.join(' ').trim();
        const rango = rangoParts.join(' ').trim();

        if (!prueba || !resultado) continue;
        // Skip sub-table headers or interpretive notes
        if (norm(prueba) === 'prueba' || norm(resultado) === 'resultado') continue;

        const outOfRange = isValueOutOfRange(resultado, rango);
        const cleanVal = resultado.replace(/\*+/g, '').trim();
        const valWithUnit = unidad ? `${cleanVal} ${unidad}` : cleanVal;
        const formattedVal = valWithUnit + (outOfRange ? '*' : '');

        if (isOrinaCompletaPage) {
          orinaRows.push({ prueba, resultado: valWithUnit, outOfRange });
          continue;
        }

        const label = mapExamName(prueba, sectionTitle);
        const dedupeKey = label + '|' + formattedVal;
        if (!seenKeys.has(dedupeKey)) {
          seenKeys.add(dedupeKey);
          lines.push(`${label} ${formattedVal}`);
        }
      }

      if (isOrinaCompletaPage && orinaRows.length > 0) {
        const abnormal = orinaRows.filter((row) => !isUrineRowNormal(row.prueba, row.resultado, row.outOfRange));
        if (abnormal.length === 0) {
          if (!seenKeys.has('ORINA COMPLETA NORMAL')) {
            seenKeys.add('ORINA COMPLETA NORMAL');
            lines.push('ORINA COMPLETA NORMAL');
          }
        } else {
          const summary = abnormal
            .map((a) => `${a.prueba.toUpperCase()} ${a.resultado}${a.outOfRange ? '*' : ''}`)
            .join(', ');
          lines.push(`ORINA COMPLETA ALTERADA (${summary})`);
        }
      }
    }

    if (!reportDate && sourceUrl) {
      reportDate = formatDateDDMMYYYY(sourceUrl);
    }

    const header = reportDate ? `ÚLTIMO LABORATORIO ${reportDate}` : 'ÚLTIMO LABORATORIO';
    if (lines.length === 0) {
      return `${header}\n(No se detectaron resultados estructurados en este PDF)`;
    }
    return `${header}\n${lines.join('\n')}`;
  }

  globalScope.parseCybPagesToSummary = parseCybPagesToSummary;
})(typeof window !== 'undefined' ? window : globalThis);
