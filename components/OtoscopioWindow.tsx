import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Camera, RotateCw, ZoomIn, ZoomOut, Download, Copy, RefreshCw, X, Trash2,
  FlipHorizontal, FlipVertical, Layers, FileDown, Pause, Play, Video, Square,
  Circle, ArrowUpRight, Type, Move, Undo2, ChevronLeft, ChevronRight, Sparkles
} from 'lucide-react';

interface OtoscopioWindowProps {
  isOpen: boolean;
  onClose: () => void;
}

type DrawTool = 'pan' | 'box' | 'arrow' | 'circle' | 'text';

interface AnnotationItem {
  id: string;
  type: 'box' | 'arrow' | 'circle' | 'text';
  // Normalized coordinates (0..1) relative to viewport so they scale cleanly on resize and export
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  label?: string;
  color: string;
}

interface SequenceSnapItem {
  id: string;
  dataUrl: string;
  time: string;
  canvas: HTMLCanvasElement;
}

const QUICK_LABELS = ['Perforación', 'Cerumen', 'Nivel líquido', 'Eritema', 'Cuerpo extraño'];

export const OtoscopioWindow: React.FC<OtoscopioWindowProps> = ({ isOpen, onClose }) => {
  // Basic image transform states
  const [rotation, setRotation] = useState<number>(0);
  const [zoom, setZoom] = useState<number>(1);
  const [flipH, setFlipH] = useState<boolean>(false);
  const [flipV, setFlipV] = useState<boolean>(false);

  // Freeze + Clinical Annotations
  const [isFrozen, setIsFrozen] = useState<boolean>(false);
  const [frozenDataUrl, setFrozenDataUrl] = useState<string | null>(null);
  const [activeTool, setActiveTool] = useState<DrawTool>('box');
  const [annotations, setAnnotations] = useState<AnnotationItem[]>([]);
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<string | null>(null);
  const [draftAnnotation, setDraftAnnotation] = useState<AnnotationItem | null>(null);
  const [pendingLabelText, setPendingLabelText] = useState<string>('Perforación');

  // Clinical Image Filters
  const [brightness, setBrightness] = useState<number>(100);
  const [contrast, setContrast] = useState<number>(100);
  const [saturate, setSaturate] = useState<number>(100);
  const [vascularEnhance, setVascularEnhance] = useState<boolean>(false);

  // Short Video Recording + Frame-by-Frame Picker
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordingSeconds, setRecordingSeconds] = useState<number>(0);
  const [recordedFrames, setRecordedFrames] = useState<string[]>([]);
  const [recordedVideoUrl, setRecordedVideoUrl] = useState<string | null>(null);
  const [reviewIndex, setReviewIndex] = useState<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordTimerRef = useRef<number | null>(null);
  const recordFrameLoopRef = useRef<number | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordedFramesBufRef = useRef<string[]>([]);

  // Pan state
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const panStartRef = useRef<{ x: number; y: number; origX: number; origY: number } | null>(null);

  // Connection & UI state
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [copySuccess, setCopySuccess] = useState<boolean>(false);
  const [isMinimized, setIsMinimized] = useState<boolean>(false);
  const [isMaximized, setIsMaximized] = useState<boolean>(false);
  const [sequenceSnaps, setSequenceSnaps] = useState<SequenceSnapItem[]>([]);
  const [lastActionToast, setLastActionToast] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState<string>('');
  const [streamUrl, setStreamUrl] = useState<string>('http://127.0.0.1:8765/api/otoscopio/stream');

  const imgRef = useRef<HTMLImageElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const isDrawingRef = useRef<boolean>(false);

  const computedCssFilter = vascularEnhance
    ? `brightness(${Math.round(brightness * 0.96)}%) contrast(${Math.round(contrast * 1.28)}%) saturate(${Math.round(saturate * 1.45)}%) hue-rotate(-6deg)`
    : `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturate}%)`;

  const showToast = useCallback((msg: string) => {
    setLastActionToast(msg);
    setTimeout(() => setLastActionToast(null), 3000);
  }, []);

  // Reset pan when zoom returns to 1
  useEffect(() => {
    if (zoom <= 1) {
      setPanOffset({ x: 0, y: 0 });
    }
  }, [zoom]);

  // Live clock updating every second
  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      const dd = String(now.getDate()).padStart(2, '0');
      const mm = String(now.getMonth() + 1).padStart(2, '0');
      const yyyy = now.getFullYear();
      const hh = String(now.getHours()).padStart(2, '0');
      const min = String(now.getMinutes()).padStart(2, '0');
      const ss = String(now.getSeconds()).padStart(2, '0');
      setCurrentTime(`${dd}/${mm}/${yyyy} ${hh}:${min}:${ss}`);
    };
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, []);

  // Check otoscope status periodically
  useEffect(() => {
    if (!isOpen) return;

    let wasConnected = false;

    const checkStatus = async () => {
      const endpoints = [
        'http://127.0.0.1:8765/api/otoscopio',
        '/api/otoscopio'
      ];

      for (const base of endpoints) {
        try {
          const res = await fetch(`${base}/status`, { cache: 'no-store' });
          if (res.ok) {
            const data = await res.json();
            const nowConnected = Boolean(data.connected);
            setIsConnected(nowConnected);
            if (nowConnected && !wasConnected) {
              setStreamUrl(`${base}/stream?t=${Date.now()}`);
            }
            wasConnected = nowConnected;
            return;
          }
        } catch {
          // try next
        }
      }
      wasConnected = false;
      setIsConnected(false);
    };

    checkStatus();
    const interval = setInterval(checkStatus, 1200);
    return () => clearInterval(interval);
  }, [isOpen]);

  // Delete selected annotation on Supr (Delete) key
  useEffect(() => {
    if (!isOpen || !selectedAnnotationId) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        setAnnotations(prev => prev.filter(a => a.id !== selectedAnnotationId));
        setSelectedAnnotationId(null);
        showToast('Anotación eliminada');
      } else if (e.key === 'Escape') {
        setSelectedAnnotationId(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, selectedAnnotationId, showToast]);

  // Cleanup recording timers on unmount or close
  useEffect(() => {
    if (!isOpen && isRecording) {
      stopRecording();
    }
    return () => {
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      if (recordFrameLoopRef.current) clearInterval(recordFrameLoopRef.current);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  // Safe save as triggering pywebview native save dialog, python backend dialog, and browser download
  const triggerSaveAs = async (dataUrl: string, defaultName: string) => {
    try {
      if ((window as any).pywebview?.api?.save_image_dialog) {
        const res = await (window as any).pywebview.api.save_image_dialog(dataUrl, defaultName);
        if (res && res.success) {
          showToast(`Guardado en: ${res.path}`);
          return;
        } else if (res && res.cancelled) {
          return;
        }
      }
    } catch (err) {
      console.warn("pywebview save_image_dialog notice:", err);
    }

    const endpoints = ['/api/otoscopio/save_dialog', 'http://127.0.0.1:8765/api/otoscopio/save_dialog'];
    for (const ep of endpoints) {
      try {
        const res = await fetch(ep, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ dataUrl, filename: defaultName })
        });
        if (res.ok) {
          const data = await res.json();
          if (data.success) {
            showToast(`Guardado en: ${data.path}`);
            return;
          } else if (data.cancelled) {
            return;
          }
        }
      } catch {
        continue;
      }
    }

    if ('showSaveFilePicker' in window) {
      try {
        const handle = await (window as any).showSaveFilePicker({
          suggestedName: defaultName,
          types: [{
            description: 'Imagen Médica PNG',
            accept: { 'image/png': ['.png'] }
          }]
        });
        const res = await fetch(dataUrl);
        const blob = await res.blob();
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        showToast('Archivo guardado correctamente');
        return;
      } catch (err: any) {
        if (err.name === 'AbortError') return;
      }
    }

    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = defaultName;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
    }, 1000);
    showToast('Descarga iniciada');
  };

  // Obtain a clean HTMLImageElement from frozen frame, review frame, or live snapshot
  const getCleanFrameImage = async (forceLive = false): Promise<HTMLImageElement | null> => {
    const loadFromUrl = (url: string): Promise<HTMLImageElement | null> => {
      return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        const timer = setTimeout(() => resolve(null), 1500);
        img.onload = () => { clearTimeout(timer); resolve(img); };
        img.onerror = () => { clearTimeout(timer); resolve(null); };
        img.src = url;
      });
    };

    if (!forceLive) {
      if (reviewIndex !== null && recordedFrames[reviewIndex]) {
        const img = await loadFromUrl(recordedFrames[reviewIndex]);
        if (img) return img;
      }
      if (isFrozen && frozenDataUrl) {
        const img = await loadFromUrl(frozenDataUrl);
        if (img) return img;
      }
    }

    const endpoints = [
      `/api/otoscopio/snapshot?t=${Date.now()}`,
      `http://127.0.0.1:8765/api/otoscopio/snapshot?t=${Date.now()}`
    ];

    for (const ep of endpoints) {
      try {
        const res = await fetch(ep, { cache: 'no-store' });
        if (res.ok) {
          const blob = await res.blob();
          if (blob && blob.size > 200) {
            const blobUrl = URL.createObjectURL(blob);
            const loaded = await loadFromUrl(blobUrl);
            if (loaded) return loaded;
          }
        }
      } catch {
        continue;
      }
    }

    if (imgRef.current && imgRef.current.complete && imgRef.current.naturalWidth > 0) {
      return imgRef.current;
    }
    return null;
  };

  // Draw clinical annotations onto an exported canvas
  const drawOverlaysOnCanvas = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    annotations.forEach(ann => {
      const x1 = ann.x1 * w;
      const y1 = ann.y1 * h;
      const x2 = ann.x2 * w;
      const y2 = ann.y2 * h;

      ctx.save();
      ctx.strokeStyle = ann.color;
      ctx.fillStyle = ann.color;
      ctx.lineWidth = 3;

      if (ann.type === 'box') {
        const bx = Math.min(x1, x2);
        const by = Math.min(y1, y2);
        const bw = Math.abs(x2 - x1);
        const bh = Math.abs(y2 - y1);
        ctx.strokeRect(bx, by, bw, bh);
        ctx.fillStyle = 'rgba(245, 158, 11, 0.14)';
        ctx.fillRect(bx, by, bw, bh);
      } else if (ann.type === 'circle') {
        const cx = (x1 + x2) / 2;
        const cy = (y1 + y2) / 2;
        const rx = Math.abs(x2 - x1) / 2;
        const ry = Math.abs(y2 - y1) / 2;
        ctx.beginPath();
        ctx.ellipse(cx, cy, Math.max(4, rx), Math.max(4, ry), 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (ann.type === 'arrow') {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        const angle = Math.atan2(y2 - y1, x2 - x1);
        const headLen = 14;
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - headLen * Math.cos(angle - Math.PI / 6), y2 - headLen * Math.sin(angle - Math.PI / 6));
        ctx.lineTo(x2 - headLen * Math.cos(angle + Math.PI / 6), y2 - headLen * Math.sin(angle + Math.PI / 6));
        ctx.closePath();
        ctx.fill();
      } else if (ann.type === 'text' && ann.label) {
        ctx.font = 'bold 14px sans-serif';
        const metrics = ctx.measureText(ann.label);
        const padX = 8;
        const padY = 5;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
        ctx.fillRect(x1 - 2, y1 - 16, metrics.width + padX * 2, 22 + padY);
        ctx.strokeStyle = ann.color;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x1 - 2, y1 - 16, metrics.width + padX * 2, 22 + padY);
        ctx.fillStyle = '#F8FAFC';
        ctx.fillText(ann.label, x1 + padX - 2, y1 + 1);
      }
      ctx.restore();
    });
  };

  // Render current frame with filters, transforms & annotations to a canvas
  const renderCurrentFrameToCanvas = async (includeOverlays = true): Promise<HTMLCanvasElement | null> => {
    const img = await getCleanFrameImage();
    if (!img) return null;

    const naturalW = img.naturalWidth || 640;
    const naturalH = img.naturalHeight || 480;

    const normRot = ((rotation % 360) + 360) % 360;
    const isRotated90or270 = normRot === 90 || normRot === 270;
    const targetW = isRotated90or270 ? naturalH : naturalW;
    const targetH = isRotated90or270 ? naturalW : naturalH;

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.filter = computedCssFilter;
    ctx.translate(canvas.width / 2, canvas.height / 2);
    if (zoom > 1 && viewportRef.current) {
      const vRect = viewportRef.current.getBoundingClientRect();
      const panScaleX = canvas.width / Math.max(1, vRect.width);
      const panScaleY = canvas.height / Math.max(1, vRect.height);
      ctx.translate(panOffset.x * panScaleX, panOffset.y * panScaleY);
      ctx.scale(zoom, zoom);
    }
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
    ctx.drawImage(img, -naturalW / 2, -naturalH / 2, naturalW, naturalH);
    ctx.restore();

    if (includeOverlays) {
      drawOverlaysOnCanvas(ctx, canvas.width, canvas.height);
    }

    return canvas;
  };

  const getSafeDataUrl = async (canvas: HTMLCanvasElement): Promise<string> => {
    try {
      return canvas.toDataURL('image/png');
    } catch {
      const endpoints = [`/api/otoscopio/snapshot?t=${Date.now()}`, `http://127.0.0.1:8765/api/otoscopio/snapshot?t=${Date.now()}`];
      for (const ep of endpoints) {
        try {
          const res = await fetch(ep);
          if (res.ok) {
            const blob = await res.blob();
            return await new Promise<string>((resolve) => {
              const reader = new FileReader();
              reader.onloadend = () => resolve(reader.result as string);
              reader.readAsDataURL(blob);
            });
          }
        } catch {
          continue;
        }
      }
      throw new Error("No se pudo exportar la imagen");
    }
  };

  // Toggle Freeze Frame
  const handleToggleFreeze = async () => {
    if (isFrozen) {
      setIsFrozen(false);
      setFrozenDataUrl(null);
      setReviewIndex(null);
      showToast('Video en vivo reanudado');
      return;
    }
    const img = await getCleanFrameImage(true);
    if (!img) {
      showToast('No se pudo congelar la imagen');
      return;
    }
    const c = document.createElement('canvas');
    c.width = img.naturalWidth || 640;
    c.height = img.naturalHeight || 480;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0, c.width, c.height);
      setFrozenDataUrl(c.toDataURL('image/jpeg', 0.94));
      setIsFrozen(true);
      showToast('Imagen congelada — puedes anotar o guardar');
    }
  };

  // Single Capture with clinical header
  const handleCaptureSingle = async () => {
    try {
      const frameCanvas = await renderCurrentFrameToCanvas(true);
      if (!frameCanvas) {
        showToast('No se pudo acceder a la imagen de la cámara');
        return;
      }

      const headerHeight = 58;
      const finalCanvas = document.createElement('canvas');
      finalCanvas.width = frameCanvas.width;
      finalCanvas.height = frameCanvas.height + headerHeight;
      const ctx = finalCanvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#060A12';
      ctx.fillRect(0, 0, finalCanvas.width, finalCanvas.height);

      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0, 0, finalCanvas.width, headerHeight);

      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, headerHeight);
      ctx.lineTo(finalCanvas.width, headerHeight);
      ctx.stroke();

      ctx.font = 'bold 13px "Courier New", Courier, monospace';
      ctx.fillStyle = '#38BDF8';
      ctx.fillText('PORTAL MÉDICO APS', 16, 23);
      ctx.font = '11px "Courier New", Courier, monospace';
      ctx.fillStyle = '#94A3B8';
      ctx.fillText('EXAMEN OTOSCÓPICO DIGITAL', 16, 43);

      ctx.textAlign = 'right';
      ctx.font = 'bold 14px "Courier New", Courier, monospace';
      ctx.fillStyle = '#10B981';
      ctx.fillText(currentTime, finalCanvas.width - 16, 23);

      ctx.font = 'bold 11px "Courier New", Courier, monospace';
      ctx.fillStyle = '#6EE7B7';
      const flipInfo = `${flipH ? 'FLIP-H ' : ''}${flipV ? 'FLIP-V ' : ''}`.trim();
      ctx.fillText(`NE3-HD • ROT: ${rotation}° ${flipInfo ? `• ${flipInfo} ` : ''}• ZOOM: ${zoom.toFixed(1)}x`, finalCanvas.width - 16, 43);
      ctx.textAlign = 'left';

      ctx.drawImage(frameCanvas, 0, headerHeight);

      const dataUrl = await getSafeDataUrl(finalCanvas);
      setCapturedImage(dataUrl);

      const fileName = `otoscopia_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '_')}.png`;
      await triggerSaveAs(dataUrl, fileName);
    } catch (e) {
      console.error("Error al capturar imagen:", e);
      showToast('Error al capturar imagen');
    }
  };

  // Add to Multiple Sequence
  const handleAddToSequence = async () => {
    try {
      const frameCanvas = await renderCurrentFrameToCanvas(true);
      if (!frameCanvas) {
        showToast('No se pudo capturar fotograma para secuencia');
        return;
      }

      const dataUrl = await getSafeDataUrl(frameCanvas);
      const newSnap: SequenceSnapItem = {
        id: Math.random().toString(36).substring(2, 9),
        dataUrl,
        time: currentTime.split(' ')[1] || currentTime,
        canvas: frameCanvas
      };

      setSequenceSnaps(prev => {
        const next = [...prev, newSnap];
        showToast(`Foto #${next.length} añadida`);
        return next;
      });
    } catch (e) {
      console.error("Error al añadir a secuencia:", e);
      showToast('Error al capturar');
    }
  };

  // Generate Composite Multi-panel Sheet
  const handleGenerateSequenceComposite = async () => {
    if (sequenceSnaps.length === 0) return;

    try {
      const count = sequenceSnaps.length;
      let cols = 1;
      let rows = 1;

      if (count === 2) { cols = 2; rows = 1; }
      else if (count === 3 || count === 4) { cols = 2; rows = 2; }
      else if (count === 5 || count === 6) { cols = 3; rows = 2; }
      else { cols = 3; rows = Math.ceil(count / 3); }

      const sampleCanvas = sequenceSnaps[0]?.canvas;
      const cellW = sampleCanvas?.width || 640;
      const cellH = sampleCanvas?.height || 480;
      const gap = 14;
      const headerH = 68;
      const pad = 16;

      const totalW = pad * 2 + cols * cellW + (cols - 1) * gap;
      const totalH = pad * 2 + headerH + rows * cellH + (rows - 1) * gap;

      const canvas = document.createElement('canvas');
      canvas.width = totalW;
      canvas.height = totalH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#060911';
      ctx.fillRect(0, 0, totalW, totalH);

      ctx.fillStyle = '#0F172A';
      ctx.fillRect(pad, pad, totalW - pad * 2, headerH - 8);
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(pad, pad, totalW - pad * 2, headerH - 8);

      ctx.font = 'bold 16px "Courier New", Courier, monospace';
      ctx.fillStyle = '#38BDF8';
      ctx.fillText('PORTAL MÉDICO APS - UNIDAD OTOLÓGICA', pad + 16, pad + 26);
      ctx.font = '12px "Courier New", Courier, monospace';
      ctx.fillStyle = '#94A3B8';
      ctx.fillText('ESTUDIO OTOSCÓPICO MULTIPANEL • SECUENCIA DIAGNÓSTICA', pad + 16, pad + 46);

      ctx.textAlign = 'right';
      ctx.font = 'bold 17px "Courier New", Courier, monospace';
      ctx.fillStyle = '#10B981';
      ctx.fillText(currentTime, totalW - pad - 16, pad + 26);
      ctx.font = 'bold 12px "Courier New", Courier, monospace';
      ctx.fillStyle = '#6EE7B7';
      ctx.fillText(`TOTAL TOMAS: ${count} • MODELO: NE3-HD • OTOSCOPÍA DIGITAL`, totalW - pad - 16, pad + 46);
      ctx.textAlign = 'left';

      sequenceSnaps.forEach((snap, idx) => {
        const c = idx % cols;
        const r = Math.floor(idx / cols);
        const x = pad + c * (cellW + gap);
        const y = pad + headerH + r * (cellH + gap);

        ctx.fillStyle = '#000000';
        ctx.fillRect(x, y, cellW, cellH);
        ctx.drawImage(snap.canvas, x, y, cellW, cellH);

        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, cellW, cellH);

        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(x + 8, y + 8, 128, 24);
        ctx.strokeStyle = '#10B981';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 8, y + 8, 128, 24);

        ctx.font = 'bold 12px "Courier New", Courier, monospace';
        ctx.fillStyle = '#34D399';
        ctx.fillText(`#${idx + 1} (${snap.time})`, x + 14, y + 24);
      });

      const dataUrl = await getSafeDataUrl(canvas);
      setCapturedImage(dataUrl);

      const fileName = `secuencia_otoscopica_${count}snaps_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '_')}.png`;
      await triggerSaveAs(dataUrl, fileName);
    } catch (e) {
      console.error("Error al generar lámina compuesta:", e);
      showToast('Error al exportar secuencia');
    }
  };

  // Short Video Recording + Frame-by-Frame Capture
  const startRecording = () => {
    if (!isConnected || isRecording) return;
    setRecordedFrames([]);
    setRecordedVideoUrl(null);
    setReviewIndex(null);
    setRecordingSeconds(0);
    recordedChunksRef.current = [];
    recordedFramesBufRef.current = [];

    const recCanvas = document.createElement('canvas');
    recCanvas.width = 640;
    recCanvas.height = 480;
    const recCtx = recCanvas.getContext('2d');

    try {
      if (typeof MediaRecorder !== 'undefined' && recCanvas.captureStream) {
        const stream = recCanvas.captureStream(10);
        const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
          ? 'video/webm;codecs=vp9'
          : 'video/webm';
        const mr = new MediaRecorder(stream, { mimeType });
        mr.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) recordedChunksRef.current.push(ev.data);
        };
        mr.onstop = () => {
          if (recordedChunksRef.current.length > 0) {
            const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
            setRecordedVideoUrl(URL.createObjectURL(blob));
          }
        };
        mr.start(250);
        mediaRecorderRef.current = mr;
      }
    } catch (e) {
      console.warn('MediaRecorder fallback to frame buffer only:', e);
    }

    setIsRecording(true);
    showToast('Grabando clip (máx. 15 s)...');

    let elapsed = 0;
    recordTimerRef.current = window.setInterval(() => {
      elapsed += 1;
      setRecordingSeconds(elapsed);
      if (elapsed >= 15) {
        stopRecording();
      }
    }, 1000);

    recordFrameLoopRef.current = window.setInterval(async () => {
      if (recordedFramesBufRef.current.length >= 120) return;
      const img = await getCleanFrameImage(true);
      if (img && recCtx) {
        recCtx.clearRect(0, 0, recCanvas.width, recCanvas.height);
        recCtx.drawImage(img, 0, 0, recCanvas.width, recCanvas.height);
        try {
          const frameUrl = recCanvas.toDataURL('image/jpeg', 0.82);
          recordedFramesBufRef.current.push(frameUrl);
        } catch {
          // ignore frame
        }
      }
    }, 125); // ~8 fps crisp frame buffer
  };

  const stopRecording = () => {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (recordFrameLoopRef.current) {
      clearInterval(recordFrameLoopRef.current);
      recordFrameLoopRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    setIsRecording(false);

    const frames = [...recordedFramesBufRef.current];
    if (frames.length > 0) {
      setRecordedFrames(frames);
      setReviewIndex(frames.length - 1);
      showToast(`Clip listo: ${frames.length} cuadros para revisar`);
    } else {
      showToast('Grabación detenida sin cuadros');
    }
  };

  const handleDownloadVideo = () => {
    if (!recordedVideoUrl) return;
    const a = document.createElement('a');
    a.href = recordedVideoUrl;
    a.download = `video_otoscopia_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '_')}.webm`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => document.body.removeChild(a), 500);
    showToast('Video (.webm) descargado');
  };

  const handleUseReviewedFrame = () => {
    if (reviewIndex === null || !recordedFrames[reviewIndex]) return;
    setFrozenDataUrl(recordedFrames[reviewIndex]);
    setIsFrozen(true);
    setReviewIndex(null);
    showToast('Cuadro seleccionado y congelado para captura/anotación');
  };

  // Mouse handlers on viewport (Pan & Annotations)
  const getNormalizedCoords = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!viewportRef.current) return { nx: 0, ny: 0 };
    const rect = viewportRef.current.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    return {
      nx: Math.max(0, Math.min(1, px / Math.max(1, rect.width))),
      ny: Math.max(0, Math.min(1, py / Math.max(1, rect.height))),
    };
  };

  // Hit-test existing annotations (topmost first) so clicking selects an object
  const findAnnotationAtPoint = (nx: number, ny: number): AnnotationItem | null => {
    const tol = 0.025;
    for (let i = annotations.length - 1; i >= 0; i--) {
      const ann = annotations[i];
      if (ann.type === 'arrow') {
        const dx = ann.x2 - ann.x1;
        const dy = ann.y2 - ann.y1;
        const lenSq = dx * dx + dy * dy;
        const t = lenSq > 0 ? Math.max(0, Math.min(1, ((nx - ann.x1) * dx + (ny - ann.y1) * dy) / lenSq)) : 0;
        const projX = ann.x1 + t * dx;
        const projY = ann.y1 + t * dy;
        if (Math.hypot(nx - projX, ny - projY) <= tol) return ann;
      } else if (ann.type === 'circle') {
        const cx = (ann.x1 + ann.x2) / 2;
        const cy = (ann.y1 + ann.y2) / 2;
        const rx = Math.max(0.015, Math.abs(ann.x2 - ann.x1) / 2);
        const ry = Math.max(0.015, Math.abs(ann.y2 - ann.y1) / 2);
        const normDist = Math.hypot((nx - cx) / (rx + tol), (ny - cy) / (ry + tol));
        if (normDist <= 1.05) return ann;
      } else if (ann.type === 'box') {
        const minX = Math.min(ann.x1, ann.x2) - tol * 0.6;
        const maxX = Math.max(ann.x1, ann.x2) + tol * 0.6;
        const minY = Math.min(ann.y1, ann.y2) - tol * 0.6;
        const maxY = Math.max(ann.y1, ann.y2) + tol * 0.6;
        if (nx >= minX && nx <= maxX && ny >= minY && ny <= maxY) return ann;
      } else if (ann.type === 'text') {
        if (nx >= ann.x1 - 0.02 && nx <= ann.x1 + 0.16 && Math.abs(ny - ann.y1) <= 0.03) return ann;
      }
    }
    return null;
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isConnected && !isFrozen && reviewIndex === null) return;
    const { nx, ny } = getNormalizedCoords(e);

    // Pan mode (explicit tool, middle mouse, or Alt+drag while zoomed)
    if (activeTool === 'pan' || e.button === 1 || (e.altKey && zoom > 1)) {
      if (zoom <= 1) {
        const hit = findAnnotationAtPoint(nx, ny);
        setSelectedAnnotationId(hit ? hit.id : null);
        return;
      }
      setIsPanning(true);
      panStartRef.current = { x: e.clientX, y: e.clientY, origX: panOffset.x, origY: panOffset.y };
      return;
    }

    // Check if clicking an existing annotation to select it
    const hit = findAnnotationAtPoint(nx, ny);
    if (hit) {
      setSelectedAnnotationId(hit.id);
      return;
    }
    setSelectedAnnotationId(null);

    if (activeTool === 'text') {
      const label = pendingLabelText.trim() || 'Hallazgo';
      const newAnn: AnnotationItem = {
        id: Math.random().toString(36).substring(2, 9),
        type: 'text',
        x1: nx,
        y1: ny,
        x2: nx,
        y2: ny,
        label,
        color: '#38BDF8',
      };
      setAnnotations(prev => [...prev, newAnn]);
      return;
    }

    isDrawingRef.current = true;
    const colorMap: Record<'box' | 'arrow' | 'circle', string> = {
      box: '#F59E0B',
      arrow: '#EF4444',
      circle: '#10B981',
    };
    setDraftAnnotation({
      id: Math.random().toString(36).substring(2, 9),
      type: activeTool,
      x1: nx,
      y1: ny,
      x2: nx,
      y2: ny,
      color: colorMap[activeTool],
    });
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const { nx, ny } = getNormalizedCoords(e);

    if (isPanning && panStartRef.current) {
      const dx = e.clientX - panStartRef.current.x;
      const dy = e.clientY - panStartRef.current.y;
      setPanOffset({ x: panStartRef.current.origX + dx, y: panStartRef.current.origY + dy });
      return;
    }

    if (isDrawingRef.current && draftAnnotation) {
      setDraftAnnotation(prev => prev ? { ...prev, x2: nx, y2: ny } : null);
    }
  };

  const handleMouseUp = () => {
    if (isPanning) {
      setIsPanning(false);
      panStartRef.current = null;
      return;
    }
    if (isDrawingRef.current && draftAnnotation) {
      isDrawingRef.current = false;
      const dist = Math.hypot(draftAnnotation.x2 - draftAnnotation.x1, draftAnnotation.y2 - draftAnnotation.y1);
      if (dist > 0.015) {
        setAnnotations(prev => [...prev, draftAnnotation]);
      }
      setDraftAnnotation(null);
    }
  };

  const handleCopyToClipboard = async () => {
    if (!capturedImage) return;
    try {
      const res = await fetch(capturedImage);
      const blob = await res.blob();
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    } catch (err) {
      console.error("No se pudo copiar al portapapeles:", err);
    }
  };

  const resetFilters = () => {
    setBrightness(100);
    setContrast(100);
    setSaturate(100);
    setVascularEnhance(false);
  };

  // Active image source for viewport
  const activeDisplaySrc =
    reviewIndex !== null && recordedFrames[reviewIndex]
      ? recordedFrames[reviewIndex]
      : isFrozen && frozenDataUrl
        ? frozenDataUrl
        : streamUrl;

  const canShowVideo = isConnected || isFrozen || reviewIndex !== null;

  if (isMinimized) {
    return (
      <div
        onClick={() => setIsMinimized(false)}
        className="fixed bottom-14 right-6 z-[200] bg-slate-900 border border-slate-700 text-white px-4 py-2.5 rounded-xl shadow-2xl flex items-center gap-3 cursor-pointer hover:bg-slate-800 transition-all select-none animate-fadeIn"
      >
        <span className={`w-3 h-3 rounded-full ${isConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
        <span className="text-xs font-bold font-sans">Otoscopio Clínico — Minimizado</span>
        <button
          onClick={(e) => { e.stopPropagation(); onClose(); }}
          className="text-slate-400 hover:text-white ml-2 text-base font-bold leading-none"
        >
          &times;
        </button>
      </div>
    );
  }

  const allVisibleAnnotations = draftAnnotation ? [...annotations, draftAnnotation] : annotations;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/75 backdrop-blur-xs p-2 sm:p-4 animate-fadeIn font-sans">
      <div className={`bg-slate-950 text-slate-100 rounded-2xl shadow-2xl border border-slate-700/80 flex flex-col overflow-hidden transition-all duration-200 ${
        isMaximized
          ? 'w-full h-full'
          : 'w-[96vw] max-w-[1440px] h-[93vh] max-h-[95vh]'
      }`}>

        {/* Header Bar */}
        <div className="bg-slate-900/95 px-4 py-2.5 flex items-center justify-between border-b border-slate-800 select-none shrink-0 gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-3.5 h-3.5 rounded-full bg-rose-500 hover:bg-rose-600 transition-colors cursor-pointer shrink-0" onClick={onClose} title="Cerrar" />
            <div className="w-3.5 h-3.5 rounded-full bg-amber-500 hover:bg-amber-600 transition-colors cursor-pointer shrink-0" onClick={() => setIsMinimized(true)} title="Minimizar" />
            <div className="w-3.5 h-3.5 rounded-full bg-emerald-500 hover:bg-emerald-600 transition-colors cursor-pointer shrink-0" onClick={() => setIsMaximized(!isMaximized)} title="Maximizar / Restaurar" />
            <span className="ml-1 text-sm font-bold tracking-wide text-slate-200 flex items-center gap-2 truncate">
              <Camera className="w-4 h-4 text-sky-400 shrink-0" />
              Otoscopio Clínico HD (NE3)
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {lastActionToast && (
              <span className="bg-sky-500/20 text-sky-300 border border-sky-500/40 px-3 py-0.5 rounded-full text-xs font-bold animate-fadeIn max-w-[280px] truncate">
                {lastActionToast}
              </span>
            )}
            {isRecording && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-600/30 text-rose-300 border border-rose-500/50 animate-pulse">
                <span className="w-2 h-2 rounded-full bg-rose-500" />
                REC {recordingSeconds}s / 15s
              </span>
            )}
            {isFrozen && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-sky-500/20 text-sky-300 border border-sky-400/40">
                <Pause className="w-3 h-3" />
                CONGELADO
              </span>
            )}
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${
              isConnected ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
            }`}>
              <span className={`w-2 h-2 rounded-full ${isConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`}></span>
              {isConnected ? 'EN VIVO' : 'Desconectado'}
            </span>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-white text-lg font-bold leading-none p-1 rounded hover:bg-slate-800 transition-colors cursor-pointer"
              title="Cerrar ventana"
            >
              &times;
            </button>
          </div>
        </div>

        {/* Main Area */}
        <div className="flex-1 flex flex-row overflow-hidden min-h-0 bg-slate-950">

          {/* Left: Video Viewport */}
          <div
            ref={viewportRef}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            className={`flex-1 h-full min-h-0 bg-black relative flex items-center justify-center overflow-hidden select-none ${
              activeTool === 'pan' && zoom > 1 ? (isPanning ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-crosshair'
            }`}
          >
            {canShowVideo ? (
              <>
                {/* Top-Left Filter Badge */}
                {vascularEnhance && (
                  <div className="absolute top-4 left-4 z-20 pointer-events-none flex items-center gap-2">
                    <span className="px-2 py-1 rounded-lg text-[10px] font-bold bg-rose-900/80 border border-rose-500/50 text-rose-200">
                      REALCE VASCULAR
                    </span>
                  </div>
                )}

                {/* Top-Right Clinical HUD */}
                <div className="absolute top-4 right-4 z-20 pointer-events-none bg-black/60 backdrop-blur-xs border border-emerald-500/50 rounded-lg px-3 py-2 text-right font-mono shadow-lg">
                  <div className="text-emerald-400 font-bold text-sm tracking-wider">{currentTime}</div>
                  <div className="text-[11px] text-emerald-300/90 font-medium">PORTAL MÉDICO APS</div>
                  <div className="text-[10px] text-slate-400 tracking-tight">
                    NE3-HD • ROT: {rotation}° {flipH ? '• FLIP-H ' : ''}{flipV ? '• FLIP-V ' : ''}• ZOOM: {zoom.toFixed(1)}x
                  </div>
                </div>

                {/* Main Transformed Video / Frozen / Review Frame */}
                <div
                  className="relative flex items-center justify-center w-full h-full pointer-events-none"
                  style={{
                    transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoom}) rotate(${rotation}deg) scaleX(${flipH ? -1 : 1}) scaleY(${flipV ? -1 : 1})`,
                    transition: isPanning ? 'none' : 'transform 120ms ease-out',
                  }}
                >
                  <img
                    ref={imgRef}
                    crossOrigin="anonymous"
                    src={activeDisplaySrc}
                    alt="Stream Otoscopio"
                    className="max-w-full max-h-full object-contain rounded select-none"
                    style={{ filter: computedCssFilter }}
                    onError={() => {
                      if (!isFrozen && reviewIndex === null) setIsConnected(false);
                    }}
                  />
                </div>

                {/* Interactive Clinical Annotations SVG Layer */}
                {allVisibleAnnotations.length > 0 && (
                  <svg className="absolute inset-0 w-full h-full pointer-events-none z-15" viewBox="0 0 1000 1000" preserveAspectRatio="none">
                    <defs>
                      <marker id="oto-arrowhead" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto">
                        <polygon points="0 0, 10 3.5, 0 7" fill="#EF4444" />
                      </marker>
                    </defs>
                    {allVisibleAnnotations.map(ann => {
                      const x1 = ann.x1 * 1000;
                      const y1 = ann.y1 * 1000;
                      const x2 = ann.x2 * 1000;
                      const y2 = ann.y2 * 1000;
                      const isSel = ann.id === selectedAnnotationId;
                      if (ann.type === 'box') {
                        return (
                          <g key={ann.id}>
                            <rect
                              x={Math.min(x1, x2)}
                              y={Math.min(y1, y2)}
                              width={Math.abs(x2 - x1)}
                              height={Math.abs(y2 - y1)}
                              fill={isSel ? 'rgba(56, 189, 248, 0.22)' : 'rgba(245, 158, 11, 0.14)'}
                              stroke={isSel ? '#38BDF8' : ann.color}
                              strokeWidth={isSel ? '5' : '3'}
                              strokeDasharray={isSel ? '8 4' : undefined}
                            />
                          </g>
                        );
                      }
                      if (ann.type === 'circle') {
                        return (
                          <g key={ann.id}>
                            {isSel && (
                              <ellipse
                                cx={(x1 + x2) / 2}
                                cy={(y1 + y2) / 2}
                                rx={Math.max(4, Math.abs(x2 - x1) / 2) + 5}
                                ry={Math.max(4, Math.abs(y2 - y1) / 2) + 5}
                                fill="none"
                                stroke="#38BDF8"
                                strokeWidth="2.5"
                                strokeDasharray="8 4"
                              />
                            )}
                            <ellipse
                              cx={(x1 + x2) / 2}
                              cy={(y1 + y2) / 2}
                              rx={Math.max(4, Math.abs(x2 - x1) / 2)}
                              ry={Math.max(4, Math.abs(y2 - y1) / 2)}
                              fill={isSel ? 'rgba(56, 189, 248, 0.2)' : 'rgba(16, 185, 129, 0.12)'}
                              stroke={isSel ? '#38BDF8' : ann.color}
                              strokeWidth={isSel ? '5' : '3'}
                            />
                          </g>
                        );
                      }
                      if (ann.type === 'arrow') {
                        return (
                          <g key={ann.id}>
                            {isSel && (
                              <line
                                x1={x1}
                                y1={y1}
                                x2={x2}
                                y2={y2}
                                stroke="#38BDF8"
                                strokeWidth="10"
                                strokeOpacity="0.45"
                                strokeLinecap="round"
                              />
                            )}
                            <line
                              x1={x1}
                              y1={y1}
                              x2={x2}
                              y2={y2}
                              stroke={ann.color}
                              strokeWidth={isSel ? '5' : '4'}
                              markerEnd="url(#oto-arrowhead)"
                            />
                          </g>
                        );
                      }
                      return null;
                    })}
                  </svg>
                )}

                {/* Text Labels Overlay (crisp non-stretched HTML) */}
                {allVisibleAnnotations.filter(a => a.type === 'text' && a.label).map(ann => {
                  const isSel = ann.id === selectedAnnotationId;
                  return (
                    <div
                      key={ann.id}
                      className={`absolute z-15 pointer-events-none px-2 py-0.5 rounded bg-slate-950/90 border text-white text-xs font-bold shadow-lg whitespace-nowrap ${
                        isSel ? 'border-amber-400 ring-2 ring-amber-400/70' : 'border-sky-400'
                      }`}
                      style={{ left: `${ann.x1 * 100}%`, top: `${ann.y1 * 100}%`, transform: 'translate(-10%, -50%)' }}
                    >
                      {ann.label}
                    </div>
                  );
                })}

                {/* Frame-by-Frame Clip Reviewer Bar */}
                {reviewIndex !== null && recordedFrames.length > 0 ? (
                  <div
                    onMouseDown={e => e.stopPropagation()}
                    className="absolute bottom-3 left-3 right-3 z-30 bg-slate-900/95 border border-sky-500/50 rounded-xl px-3.5 py-2.5 shadow-2xl flex flex-col gap-2 cursor-default"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs font-bold text-sky-300 flex items-center gap-1.5">
                        <Video className="w-3.5 h-3.5" />
                        Revisor Cuadro por Cuadro: {reviewIndex + 1} / {recordedFrames.length}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => setReviewIndex(i => Math.max(0, (i ?? 0) - 1))}
                          className="p-1 bg-slate-800 hover:bg-slate-700 rounded text-slate-200 cursor-pointer"
                          title="Cuadro anterior"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setReviewIndex(i => Math.min(recordedFrames.length - 1, (i ?? 0) + 1))}
                          className="p-1 bg-slate-800 hover:bg-slate-700 rounded text-slate-200 cursor-pointer"
                          title="Cuadro siguiente"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                        <button
                          onClick={handleUseReviewedFrame}
                          className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                        >
                          Usar este cuadro
                        </button>
                        {recordedVideoUrl && (
                          <button
                            onClick={handleDownloadVideo}
                            className="px-2.5 py-1 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-[11px] font-bold cursor-pointer flex items-center gap-1"
                          >
                            <Download className="w-3 h-3" />
                            Video .webm
                          </button>
                        )}
                        <button
                          onClick={() => setReviewIndex(null)}
                          className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-[11px] font-bold cursor-pointer"
                        >
                          Volver a vivo
                        </button>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(0, recordedFrames.length - 1)}
                      value={reviewIndex}
                      onChange={(e) => setReviewIndex(Number(e.target.value))}
                      className="w-full accent-sky-500 cursor-pointer"
                    />
                  </div>
                ) : (
                  <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 pointer-events-none bg-slate-900/75 border border-slate-700/60 backdrop-blur-xs text-[11px] text-slate-300 px-3 py-1 rounded-full shadow flex items-center gap-2 whitespace-nowrap">
                    {selectedAnnotationId ? (
                      <span className="text-sky-300 font-bold">
                        Objeto seleccionado — presiona <kbd className="px-1.5 py-0.5 bg-slate-800 border border-slate-600 rounded text-[10px]">Supr</kbd> para borrar
                      </span>
                    ) : (
                      <span>
                        Herramienta: <strong className="text-sky-300 uppercase">{
                          activeTool === 'pan' ? 'Mover (Pan)' :
                          activeTool === 'box' ? 'Zona' :
                          activeTool === 'arrow' ? 'Flecha' :
                          activeTool === 'circle' ? 'Círculo' : `Etiqueta ("${pendingLabelText}")`
                        }</strong>
                      </span>
                    )}
                    {annotations.length > 0 && (
                      <span className="text-amber-300 border-l border-slate-600 pl-2 font-bold">
                        {annotations.length} marca{annotations.length > 1 ? 's' : ''}
                      </span>
                    )}
                    {sequenceSnaps.length > 0 && (
                      <span className="font-bold text-emerald-300 border-l border-slate-600 pl-2">
                        Secuencia: {sequenceSnaps.length}
                      </span>
                    )}
                  </div>
                )}
              </>
            ) : (
              <div className="p-8 text-center max-w-lg space-y-4 cursor-default">
                <div className="w-16 h-16 mx-auto rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center text-sky-400 shadow-xl">
                  <Camera className="w-8 h-8" />
                </div>
                <h3 className="text-lg font-bold text-slate-100">Esperando conexión del Otoscopio</h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Asegúrate de que el otoscopio esté encendido y tu PC conectada a su red Wi-Fi:
                </p>
                <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 text-left text-xs space-y-2.5 text-slate-300">
                  <div className="flex items-start gap-2.5">
                    <span className="font-bold text-sky-400 text-sm">1.</span>
                    <span>Enciende el otoscopio NE3 manteniendo presionado el botón.</span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="font-bold text-sky-400 text-sm">2.</span>
                    <span>En Windows, conecta el Wi-Fi a <strong className="text-white font-mono bg-slate-800 px-1.5 py-0.5 rounded">HNDEC_55-94E0D0</strong>.</span>
                  </div>
                </div>
                <button
                  onClick={() => {
                    fetch('http://127.0.0.1:8765/api/otoscopio/reconnect', { method: 'POST' }).catch(() => {});
                    fetch('/api/otoscopio/reconnect', { method: 'POST' }).catch(() => {});
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-bold shadow-lg transition-all cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  Reconectar Señal
                </button>
              </div>
            )}
          </div>

          {/* Right Sidebar: Single Unified Controls Panel */}
          <div className="w-84 lg:w-92 bg-slate-900/95 border-l border-slate-800 flex flex-col justify-between overflow-hidden select-none shrink-0">
            <div className="flex-1 overflow-y-auto custom-scrollbar p-3.5 space-y-3.5">

              {/* Acciones de Captura */}
              <div className="space-y-2">
                <span className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">Acciones de Captura</span>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={handleCaptureSingle}
                    disabled={!canShowVideo}
                    className="px-3 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-40 text-white rounded-xl text-xs font-bold shadow flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Capturar</span>
                  </button>

                  <button
                    onClick={handleToggleFreeze}
                    disabled={!isConnected && !isFrozen}
                    className={`px-3 py-2 rounded-xl text-xs font-bold shadow flex items-center justify-center gap-1.5 cursor-pointer border transition-all disabled:opacity-40 ${
                      isFrozen
                        ? 'bg-sky-600 hover:bg-sky-500 border-sky-400 text-white'
                        : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                    }`}
                  >
                    {isFrozen ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4 text-sky-400" />}
                    <span>{isFrozen ? 'Reanudar' : 'Congelar'}</span>
                  </button>
                </div>

                {/* Video recording + frame-by-frame */}
                <button
                  onClick={isRecording ? stopRecording : startRecording}
                  disabled={!isConnected && !isRecording}
                  className={`w-full px-3 py-2 rounded-xl text-xs font-bold shadow flex items-center justify-center gap-2 cursor-pointer border transition-all disabled:opacity-40 ${
                    isRecording
                      ? 'bg-rose-600 hover:bg-rose-500 border-rose-400 text-white animate-pulse'
                      : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-rose-300'
                  }`}
                >
                  {isRecording ? <Square className="w-3.5 h-3.5 fill-current" /> : <Video className="w-4 h-4 text-rose-400" />}
                  <span>{isRecording ? `Detener Clip (${recordingSeconds}s)` : 'Grabar Clip / Cuadro a Cuadro'}</span>
                </button>

                {recordedFrames.length > 0 && reviewIndex === null && (
                  <button
                    onClick={() => setReviewIndex(recordedFrames.length - 1)}
                    className="w-full px-3 py-1.5 bg-sky-900/50 hover:bg-sky-800/60 border border-sky-500/40 text-sky-200 rounded-xl text-[11px] font-bold cursor-pointer"
                  >
                    Abrir Revisor ({recordedFrames.length} cuadros guardados)
                  </button>
                )}
              </div>

              {/* Secuencia Múltiple */}
              <div className="space-y-2 pt-2.5 border-t border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold tracking-wider text-amber-400 uppercase flex items-center gap-1">
                    <Layers className="w-3.5 h-3.5" />
                    Secuencia Multipanel ({sequenceSnaps.length})
                  </span>
                  {sequenceSnaps.length > 0 && (
                    <button
                      onClick={() => setSequenceSnaps([])}
                      className="text-[10px] text-slate-400 hover:text-rose-300 cursor-pointer"
                    >
                      Limpiar
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={handleAddToSequence}
                    disabled={!canShowVideo}
                    className="px-2.5 py-2 bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    Añadir Toma
                  </button>
                  <button
                    onClick={handleGenerateSequenceComposite}
                    disabled={sequenceSnaps.length === 0}
                    className="px-2.5 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    Exportar ({sequenceSnaps.length})
                  </button>
                </div>

                {sequenceSnaps.length > 0 && (
                  <div className="grid grid-cols-3 gap-1.5 max-h-24 overflow-y-auto custom-scrollbar p-1 bg-slate-950/50 rounded-xl border border-slate-800">
                    {sequenceSnaps.map((snap, i) => (
                      <div key={snap.id} className="relative rounded overflow-hidden border border-slate-700">
                        <img src={snap.dataUrl} alt={`Snap ${i + 1}`} className="w-full h-11 object-cover" />
                        <span className="absolute bottom-0 left-0 bg-black/80 text-[8px] font-mono text-emerald-400 font-bold px-1">
                          #{i + 1}
                        </span>
                        <button
                          onClick={() => setSequenceSnaps(prev => prev.filter(s => s.id !== snap.id))}
                          className="absolute top-0 right-0 bg-rose-600 hover:bg-rose-500 text-white w-4 h-4 flex items-center justify-center text-[9px] cursor-pointer"
                        >
                          &times;
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Herramientas de Anotación y Cursor */}
              <div className="space-y-2 pt-2.5 border-t border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">Anotaciones y Cursor</span>
                  {annotations.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => setAnnotations(prev => prev.slice(0, -1))}
                        className="p-1 bg-slate-800 hover:bg-slate-700 rounded text-slate-300 cursor-pointer"
                        title="Deshacer última marca"
                      >
                        <Undo2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => { setAnnotations([]); setSelectedAnnotationId(null); }}
                        className="p-1 bg-slate-800 hover:bg-rose-900/60 rounded text-rose-300 cursor-pointer"
                        title="Borrar todas las marcas"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-5 gap-1">
                  {([
                    { id: 'pan', icon: Move, label: 'Mover' },
                    { id: 'box', icon: Square, label: 'Zona' },
                    { id: 'arrow', icon: ArrowUpRight, label: 'Flecha' },
                    { id: 'circle', icon: Circle, label: 'Círculo' },
                    { id: 'text', icon: Type, label: 'Texto' },
                  ] as { id: DrawTool; icon: any; label: string }[]).map(t => {
                    const Icon = t.icon;
                    return (
                      <button
                        key={t.id}
                        onClick={() => setActiveTool(t.id)}
                        className={`py-1.5 px-1 rounded-lg border text-[10px] font-bold flex flex-col items-center gap-1 cursor-pointer transition-all ${
                          activeTool === t.id
                            ? 'bg-sky-600/30 border-sky-400 text-sky-200'
                            : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{t.label}</span>
                      </button>
                    );
                  })}
                </div>

                {activeTool === 'text' && (
                  <div className="space-y-1.5 bg-slate-950/60 p-2 rounded-xl border border-slate-800">
                    <input
                      type="text"
                      value={pendingLabelText}
                      onChange={(e) => setPendingLabelText(e.target.value)}
                      placeholder="Texto de etiqueta..."
                      className="w-full px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white outline-none focus:border-sky-500"
                    />
                    <div className="flex flex-wrap gap-1">
                      {QUICK_LABELS.map(lbl => (
                        <button
                          key={lbl}
                          onClick={() => setPendingLabelText(lbl)}
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                            pendingLabelText === lbl ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Orientación y Zoom */}
              <div className="space-y-2 pt-2.5 border-t border-slate-800">
                <span className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">Orientación y Zoom</span>

                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    onClick={() => setRotation(r => (r + 90) % 360)}
                    className="px-2 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-slate-200 flex items-center justify-center gap-1 text-[11px] font-bold cursor-pointer"
                  >
                    <RotateCw className="w-3.5 h-3.5 text-sky-400" />
                    {rotation}°
                  </button>
                  <button
                    onClick={() => setFlipH(!flipH)}
                    className={`px-2 py-1.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer border ${
                      flipH ? 'bg-sky-600/30 border-sky-400 text-sky-200' : 'bg-slate-800 border-slate-700 text-slate-300'
                    }`}
                  >
                    <FlipHorizontal className="w-3.5 h-3.5 text-sky-400" />
                    H
                  </button>
                  <button
                    onClick={() => setFlipV(!flipV)}
                    className={`px-2 py-1.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer border ${
                      flipV ? 'bg-sky-600/30 border-sky-400 text-sky-200' : 'bg-slate-800 border-slate-700 text-slate-300'
                    }`}
                  >
                    <FlipVertical className="w-3.5 h-3.5 text-sky-400" />
                    V
                  </button>
                </div>

                <div className="flex items-center justify-between bg-slate-800 rounded-xl p-1 border border-slate-700">
                  <button
                    onClick={() => setZoom(z => Math.max(z - 0.25, 1))}
                    disabled={zoom <= 1}
                    className="p-1.5 hover:bg-slate-700 rounded-lg text-slate-300 disabled:opacity-30 cursor-pointer"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <span className="text-xs font-mono font-bold text-slate-100">Zoom: {zoom.toFixed(1)}x</span>
                  <button
                    onClick={() => setZoom(z => Math.min(z + 0.25, 3))}
                    disabled={zoom >= 3}
                    className="p-1.5 hover:bg-slate-700 rounded-lg text-slate-300 disabled:opacity-30 cursor-pointer"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                </div>
                {zoom > 1 && (
                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span>Usa herramienta Mover o Alt+arrastrar</span>
                    <button
                      onClick={() => setPanOffset({ x: 0, y: 0 })}
                      className="text-sky-400 hover:underline font-bold cursor-pointer"
                    >
                      Centrar
                    </button>
                  </div>
                )}
              </div>

              {/* Filtros Clínicos */}
              <div className="space-y-2 pt-2.5 border-t border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">Filtros Clínicos</span>
                  <button onClick={resetFilters} className="text-[10px] text-sky-400 hover:underline cursor-pointer">
                    Restablecer
                  </button>
                </div>

                <button
                  onClick={() => setVascularEnhance(v => !v)}
                  className={`w-full px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center justify-center gap-2 cursor-pointer transition-all ${
                    vascularEnhance
                      ? 'bg-rose-600/30 border-rose-400 text-rose-200'
                      : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 text-rose-400" />
                  Realce Vascular / Eritema
                </button>

                <div className="space-y-1.5 text-[11px]">
                  <div>
                    <div className="flex justify-between text-slate-300 mb-0.5">
                      <span>Brillo</span>
                      <span className="font-mono text-sky-300">{brightness}%</span>
                    </div>
                    <input type="range" min={50} max={150} value={brightness} onChange={e => setBrightness(Number(e.target.value))} className="w-full accent-sky-500 cursor-pointer" />
                  </div>
                  <div>
                    <div className="flex justify-between text-slate-300 mb-0.5">
                      <span>Contraste</span>
                      <span className="font-mono text-sky-300">{contrast}%</span>
                    </div>
                    <input type="range" min={50} max={170} value={contrast} onChange={e => setContrast(Number(e.target.value))} className="w-full accent-sky-500 cursor-pointer" />
                  </div>
                  <div>
                    <div className="flex justify-between text-slate-300 mb-0.5">
                      <span>Saturación</span>
                      <span className="font-mono text-sky-300">{saturate}%</span>
                    </div>
                    <input type="range" min={0} max={200} value={saturate} onChange={e => setSaturate(Number(e.target.value))} className="w-full accent-sky-500 cursor-pointer" />
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Preview if a capture was generated */}
            {capturedImage && (
              <div className="m-3 mt-0 bg-slate-950/90 p-2.5 rounded-xl border border-slate-800 space-y-2 animate-fadeIn shrink-0">
                <div className="flex items-center gap-2">
                  <img src={capturedImage} alt="Captura" className="w-14 h-10 object-cover rounded border border-slate-700 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-bold text-slate-200 truncate">Última Captura</p>
                    <p className="text-[10px] text-emerald-400">Lista para copiar o guardar</p>
                  </div>
                  <button
                    onClick={() => setCapturedImage(null)}
                    className="text-slate-400 hover:text-white p-1 cursor-pointer"
                    title="Descartar"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={handleCopyToClipboard}
                    className="px-2 py-1.5 bg-sky-700 hover:bg-sky-600 text-white rounded-lg text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    <span>{copySuccess ? '¡Copiado!' : 'Copiar'}</span>
                  </button>
                  <button
                    onClick={() => triggerSaveAs(capturedImage, `otoscopia_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '_')}.png`)}
                    className="px-2 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg text-[10px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    <span>Guardar</span>
                  </button>
                </div>
              </div>
            )}

          </div>
        </div>
      </div>
    </div>
  );
};
