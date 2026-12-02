import React, { useState, useRef, useEffect } from 'react';
import {
  Volume2,
  Copy,
  Check,
  X,
  Maximize2,
  ArrowRightLeft,
  CheckCircle2,
  PowerOff,
  Smartphone,
  ShieldCheck,
  Sparkles,
  Scan,
  Globe,
  WifiOff,
} from 'lucide-react';
import { executeTranslation, speakText } from '../services/translatorService.ts';
import { AVAILABLE_PACKS } from '../services/offlineData.ts';
import { isPackDownloaded, AppNetworkMode } from '../services/offlineEngine.ts';
import {
  getExternalBallStatus,
  enableExternalFloatingBall,
  disableExternalFloatingBall,
  requestExternalScreenPermission,
  syncExternalBallConfig,
  subscribeExternalBallChanged,
  isNativeAndroid,
} from '../services/systemFloatingBall.ts';
import { useI18n } from '../services/i18nContext.tsx';

interface FloatingBallProps {
  forceOffline: boolean;
  onToggleMode?: (mode: AppNetworkMode) => void;
  onNavigateToSimulator: () => void;
  onClose: () => void;
}

interface DragScreenResult {
  originalText: string;
  translatedText: string;
  effectiveTarget: string;
  loading: boolean;
  x: number;
  y: number;
  clientX: number;
  clientY: number;
}

interface FullScreenChip {
  id: string;
  original: string;
  translated: string;
  top: number;
  left: number;
  maxWidth: number;
}

export const FloatingBall: React.FC<FloatingBallProps> = ({
  forceOffline,
  onToggleMode,
  onNavigateToSimulator,
  onClose,
}) => {
  const [localOffline, setLocalOffline] = useState(forceOffline);
  useEffect(() => {
    setLocalOffline(forceOffline);
  }, [forceOffline]);

  const effectiveOffline = onToggleMode ? forceOffline : localOffline;

  const toggleBallMode = () => {
    const nextOffline = !effectiveOffline;
    setLocalOffline(nextOffline);
    if (onToggleMode) {
      onToggleMode(nextOffline ? 'offline' : 'online');
    }
    return nextOffline;
  };
  const { appLang, t, isRtl, getLangName } = useI18n();
  const fb = t.floatingBall;

  const [position, setPosition] = useState({ x: 24, y: 160 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [hasMoved, setHasMoved] = useState(false);

  const [isOpen, setIsOpen] = useState(false);
  const [inputText, setInputText] = useState('');
  const [translatedText, setTranslatedText] = useState('');
  const [sourceLang, setSourceLang] = useState('auto');
  const [targetLang, setTargetLang] = useState('ar');
  const [isLoading, setIsLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const [externalRunning, setExternalRunning] = useState(false);
  const [accessibilityGranted, setAccessibilityGranted] = useState(false);
  const [externalMsg, setExternalMsg] = useState<string | null>(null);
  const [dragResult, setDragResult] = useState<DragScreenResult | null>(null);

  const [fullScreenChips, setFullScreenChips] = useState<FullScreenChip[]>([]);
  const [fullScreenLoading, setFullScreenLoading] = useState(false);
  const [fullScreenActive, setFullScreenActive] = useState(false);

  const ballRef = useRef<HTMLDivElement>(null);
  const pointerOriginRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const movedRef = useRef<boolean>(false);

  useEffect(() => {
    const syncStatus = () => {
      getExternalBallStatus().then((st) => {
        setExternalRunning(st.running);
        setAccessibilityGranted(st.accessibilityGranted);
      });
    };
    syncStatus();
    const unsub = subscribeExternalBallChanged(syncStatus);
    window.addEventListener('focus', syncStatus);
    return () => {
      unsub();
      window.removeEventListener('focus', syncStatus);
    };
  }, []);

  useEffect(() => {
    if (externalRunning) {
      syncExternalBallConfig(targetLang, effectiveOffline, sourceLang);
    }
  }, [externalRunning, targetLang, sourceLang, effectiveOffline]);

  const resolveEffectiveTarget = (text: string, src: string, dst: string) => {
    if (src !== 'auto') return dst;
    const hasAr = /[\u0600-\u06FF]/.test(text);
    const hasLatin = /[a-zA-Z]/.test(text);
    if (hasAr && !hasLatin && dst === 'ar') return 'en';
    if (!hasAr && hasLatin && dst === 'en') return 'ar';
    return dst;
  };

  const extractReadableTextAtPoint = (clientX: number, clientY: number): string => {
    if (typeof document === 'undefined') return '';
    const elements = document.elementsFromPoint(clientX, clientY);
    for (const el of elements) {
      if (!(el instanceof HTMLElement)) continue;
      if (el.closest('[data-floating-ball-root="true"]')) continue;
      if (el.tagName === 'HTML' || el.tagName === 'BODY' || el.tagName === 'MAIN') continue;

      const text = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
      if (text.length >= 2 && text.length <= 360) {
        return text;
      }
    }

    for (const el of elements) {
      if (!(el instanceof HTMLElement)) continue;
      if (el.closest('[data-floating-ball-root="true"]')) continue;
      if (el.tagName === 'HTML' || el.tagName === 'BODY') continue;
      const text = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
      if (text.length >= 2) {
        return text.slice(0, 260).trim();
      }
    }

    const mainEl = document.querySelector('main');
    const fallbackText = (mainEl?.textContent || '').replace(/\s+/g, ' ').trim();
    return fallbackText.slice(0, 220).trim();
  };

  const translateSpotText = async (
    extracted: string,
    dropPos: { x: number; y: number },
    clientX: number,
    clientY: number,
    offlineOverride?: boolean
  ) => {
    const useOffline = typeof offlineOverride === 'boolean' ? offlineOverride : effectiveOffline;
    const effTarget = resolveEffectiveTarget(extracted, sourceLang, targetLang);

    setDragResult({
      originalText: extracted,
      translatedText: '',
      effectiveTarget: effTarget,
      loading: true,
      x: dropPos.x,
      y: dropPos.y,
      clientX,
      clientY,
    });

    if (useOffline && !isPackDownloaded(effTarget)) {
      setDragResult({
        originalText: extracted,
        translatedText: `⚠️ ${t.common.missingPackTitle} (${getLangName(effTarget)})`,
        effectiveTarget: effTarget,
        loading: false,
        x: dropPos.x,
        y: dropPos.y,
        clientX,
        clientY,
      });
      return;
    }

    try {
      const res = await executeTranslation(extracted, sourceLang, effTarget, false, useOffline);
      setDragResult({
        originalText: extracted,
        translatedText: res.result.translatedText,
        effectiveTarget: effTarget,
        loading: false,
        x: dropPos.x,
        y: dropPos.y,
        clientX,
        clientY,
      });
    } catch (err: unknown) {
      setDragResult({
        originalText: extracted,
        translatedText: err instanceof Error ? err.message : t.common.retry,
        effectiveTarget: effTarget,
        loading: false,
        x: dropPos.x,
        y: dropPos.y,
        clientX,
        clientY,
      });
    }
  };

  const translateSpotAtDrop = async (clientX: number, clientY: number, dropPos: { x: number; y: number }) => {
    setIsOpen(false);
    setFullScreenActive(false);
    setFullScreenChips([]);

    // If dropped over a specific simulated message inside phone simulator, translate that element
    const elements = document.elementsFromPoint(clientX, clientY);
    const simMessage = elements.find(
      (el): el is HTMLElement => el instanceof HTMLElement && Boolean(el.dataset.simMessageId)
    );
    if (simMessage?.dataset.simMessageId) {
      window.dispatchEvent(
        new CustomEvent('tarjuman-sim-translate-spot', {
          detail: { id: simMessage.dataset.simMessageId },
        })
      );
    }

    const extracted = extractReadableTextAtPoint(clientX, clientY);
    if (!extracted) return;
    await translateSpotText(extracted, dropPos, clientX, clientY);
  };

  const handleTranslateFullScreen = async () => {
    setIsOpen(false);
    setDragResult(null);

    if (document.getElementById('phone-screen-container')) {
      window.dispatchEvent(new CustomEvent('tarjuman-sim-translate-screen'));
    }

    if (effectiveOffline && !isPackDownloaded(targetLang)) {
      setFullScreenActive(true);
      setFullScreenLoading(false);
      setFullScreenChips([
        {
          id: 'missing',
          original: t.common.missingPackTitle,
          translated: `⚠️ ${t.common.missingPackTitle} (${getLangName(targetLang)})`,
          top: 96,
          left: Math.max(16, window.innerWidth / 2 - 140),
          maxWidth: 280,
        },
      ]);
      return;
    }

    setFullScreenActive(true);
    setFullScreenLoading(true);
    setFullScreenChips([]);

    const mainEl = document.querySelector('main');
    const candidates = Array.from(
      (mainEl || document.body).querySelectorAll('h1, h2, h3, h4, p, button, span, label')
    ) as HTMLElement[];

    const seenTexts = new Set<string>();
    const blocks: Array<{ text: string; rect: DOMRect }> = [];

    for (const el of candidates) {
      if (el.closest('[data-floating-ball-root="true"]')) continue;
      if (el.children.length > 2) continue;
      const rect = el.getBoundingClientRect();
      if (
        rect.width < 32 ||
        rect.height < 14 ||
        rect.bottom < 64 ||
        rect.top > window.innerHeight - 24
      ) {
        continue;
      }
      const txt = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
      if (txt.length < 3 || txt.length > 220) continue;
      if (/^[0-9:%.,\s/+\-()•|]+$/.test(txt)) continue;
      if (seenTexts.has(txt)) continue;
      seenTexts.add(txt);
      blocks.push({ text: txt, rect });
      if (blocks.length >= 12) break;
    }

    const translatedChips: FullScreenChip[] = [];
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      try {
        const effDst = resolveEffectiveTarget(b.text, sourceLang, targetLang);
        const res = await executeTranslation(b.text, sourceLang, effDst, false, effectiveOffline);
        const out = res.result.translatedText?.trim();
        if (out && out !== b.text) {
          const maxW = Math.min(280, Math.max(150, b.rect.width));
          translatedChips.push({
            id: `fs_${i}`,
            original: b.text,
            translated: out,
            top: Math.max(78, Math.min(window.innerHeight - 70, b.rect.top)),
            left: Math.max(10, Math.min(window.innerWidth - maxW - 10, b.rect.left)),
            maxWidth: maxW,
          });
        }
      } catch {
        // Skip failed element
      }
    }

    setFullScreenChips(translatedChips);
    setFullScreenLoading(false);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    setIsDragging(true);
    setHasMoved(false);
    movedRef.current = false;
    pointerOriginRef.current = { x: e.clientX, y: e.clientY };
    setDragStart({
      x: e.clientX - position.x,
      y: e.clientY - position.y,
    });
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging) return;
    const distance = Math.hypot(
      e.clientX - pointerOriginRef.current.x,
      e.clientY - pointerOriginRef.current.y
    );
    if (distance > 6) {
      setHasMoved(true);
      movedRef.current = true;
      if (dragResult) setDragResult(null);
    }
    if (!movedRef.current) return;
    const newX = Math.max(10, Math.min(window.innerWidth - 64, e.clientX - dragStart.x));
    const newY = Math.max(10, Math.min(window.innerHeight - 64, e.clientY - dragStart.y));
    setPosition({ x: newX, y: newY });
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    setIsDragging(false);
    (e.target as HTMLElement).releasePointerCapture?.(e.pointerId);

    if (movedRef.current) {
      // Moved & released with magnifier lens 🔍 -> Translate spot under the lens
      translateSpotAtDrop(e.clientX, e.clientY, position);
    } else {
      // Stationary tap -> Open/close popup panel
      setDragResult(null);
      setIsOpen((prev) => !prev);
    }
  };

  const handleQuickTranslate = async () => {
    if (!inputText.trim()) return;
    const effTarget = resolveEffectiveTarget(inputText, sourceLang, targetLang);

    if (effectiveOffline && !isPackDownloaded(effTarget)) {
      setTranslatedText(`⚠️ ${t.common.missingPackTitle} (${getLangName(effTarget)})`);
      return;
    }

    setIsLoading(true);
    try {
      const res = await executeTranslation(inputText, sourceLang, effTarget, false, effectiveOffline);
      setTranslatedText(res.result.translatedText);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : t.common.retry;
      setTranslatedText(message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!inputText.trim()) {
      setTranslatedText('');
      return;
    }
    const timer = setTimeout(() => {
      handleQuickTranslate();
    }, 400);
    return () => clearTimeout(timer);
  }, [inputText, sourceLang, targetLang, effectiveOffline]);

  const handleCopy = (textToCopy = translatedText) => {
    if (!textToCopy) return;
    navigator.clipboard.writeText(textToCopy);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const quickTestPhrases = [
    'How can I help you today?',
    'Emergency exit only',
    'Where is the nearest pharmacy?',
    'Order confirmed successfully',
  ];

  return (
    <>
      {/* Draggable Floating Ball / Magnifier Lens (🔍 when dragging) */}
      <div
        ref={ballRef}
        data-floating-ball-root="true"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        style={{
          transform: `translate3d(${position.x}px, ${position.y}px, 0)`,
          touchAction: 'none',
        }}
        className={`fixed top-0 left-0 z-50 select-none cursor-grab active:cursor-grabbing transition-transform ${
          isDragging ? 'scale-110' : ''
        }`}
      >
        <div className="relative group">
          <div
            className={`absolute -inset-1.5 rounded-full blur-sm transition duration-300 ${
              isDragging
                ? 'bg-gradient-to-r from-red-500 via-rose-500 to-amber-500 opacity-100 scale-110'
                : 'bg-gradient-to-r from-cyan-500 via-blue-500 to-indigo-600 opacity-70 group-hover:opacity-100 animate-pulse'
            }`}
          />

          <div
            className={`relative w-14 h-14 rounded-full shadow-2xl flex items-center justify-center text-white overflow-hidden border-2 transition-colors ${
              isDragging
                ? 'bg-gradient-to-tr from-zinc-900 via-rose-950 to-red-900 border-red-400'
                : 'bg-gradient-to-tr from-slate-900 via-slate-800 to-blue-950 border-cyan-400/85'
            }`}
          >
            <div className="absolute top-0 inset-x-0 h-1/2 bg-gradient-to-b from-white/20 to-transparent rounded-t-full pointer-events-none" />

            <div className="flex flex-col items-center justify-center">
              <span className="text-xl leading-none">{isDragging ? '🔍' : '🔮'}</span>
              <span
                className={`text-[8px] font-bold tracking-tight mt-0.5 ${
                  isDragging ? 'text-rose-200' : 'text-cyan-300'
                }`}
              >
                {fb.ballWord}
              </span>
            </div>

            <div
              className={`absolute bottom-1 right-1 w-3 h-3 rounded-full border-2 border-slate-950 ${
                effectiveOffline ? 'bg-amber-400' : 'bg-emerald-400'
              }`}
              title={effectiveOffline ? t.common.offlineLabel : t.common.onlineLabel}
            />
          </div>

          {/* Active External Overlay Indicator Badge on the Ball */}
          {externalRunning && !isDragging && (
            <span
              className="absolute -top-1 -left-1 w-4 h-4 rounded-full bg-emerald-500 border-2 border-slate-950 flex items-center justify-center shadow"
              title={t.header.externalActiveBadge}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
            </span>
          )}

          {!isOpen && !hasMoved && !dragResult && (
            <div className="absolute left-1/2 -translate-x-1/2 -bottom-7 bg-slate-900/95 text-slate-200 text-[10px] font-bold px-2 py-0.5 rounded-md border border-slate-700 whitespace-nowrap shadow-lg pointer-events-none opacity-0 group-hover:opacity-100 transition">
              {fb.dragHintBadge}
            </div>
          )}
        </div>
      </div>

      {/* Full-Screen In-App Translation Overlays */}
      {fullScreenActive && (
        <div data-floating-ball-root="true">
          <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 bg-slate-900/95 backdrop-blur-xl border border-cyan-400/60 rounded-full px-4 py-1.5 shadow-2xl flex items-center gap-3 text-xs">
            <span className="font-bold text-cyan-300 flex items-center gap-1.5">
              <Scan className="w-3.5 h-3.5 text-cyan-400" />
              <span>
                {fullScreenLoading
                  ? fb.translating
                  : `${fb.fullScreenTranslatedBanner} (${fullScreenChips.length})`}
              </span>
            </span>
            <button
              onClick={() => {
                setFullScreenActive(false);
                setFullScreenChips([]);
              }}
              className="text-rose-300 hover:text-rose-200 font-bold flex items-center gap-1"
            >
              <span>{t.common.close}</span>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {fullScreenChips.map((chip) => (
            <button
              key={chip.id}
              onClick={() => handleCopy(chip.translated)}
              style={{
                top: chip.top,
                left: chip.left,
                maxWidth: chip.maxWidth,
              }}
              className="fixed z-40 text-start px-2.5 py-1.5 rounded-xl bg-slate-950/95 border border-cyan-500/50 text-cyan-100 text-[11px] font-semibold shadow-xl hover:border-cyan-300 transition line-clamp-3"
              title={`${chip.original} → ${chip.translated}`}
            >
              {chip.translated}
            </button>
          ))}
        </div>
      )}

      {/* Magnifier Spot Translation Result Bubble (triggered on drag & release like 🔍) */}
      {dragResult && !isOpen && (
        <div
          data-floating-ball-root="true"
          style={{
            top: Math.max(12, Math.min(dragResult.y + 66, window.innerHeight - 250)),
            left: Math.max(12, Math.min(dragResult.x - 110, window.innerWidth - 310)),
          }}
          className="fixed z-50 w-76 bg-slate-900/95 backdrop-blur-xl border border-red-500/45 rounded-2xl shadow-2xl shadow-rose-950/40 p-3 text-slate-100 animate-in fade-in zoom-in-95 duration-150 space-y-2"
        >
          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-800">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-bold text-rose-300 flex items-center gap-1.5">
                <span>{fb.magnifierSpotChip}</span>
              </span>
              <button
                onClick={() => {
                  const nextOffline = toggleBallMode();
                  translateSpotText(
                    dragResult.originalText,
                    { x: dragResult.x, y: dragResult.y },
                    dragResult.clientX,
                    dragResult.clientY,
                    nextOffline
                  );
                }}
                className={`text-[10px] px-1.5 py-0.5 rounded-md border font-bold flex items-center gap-1 transition ${
                  effectiveOffline
                    ? 'bg-amber-950 text-amber-200 border-amber-700'
                    : 'bg-emerald-950 text-emerald-200 border-emerald-700'
                }`}
              >
                {effectiveOffline ? <WifiOff className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
                <span>{effectiveOffline ? fb.offlineBadge : fb.onlineBadge} ⇄</span>
              </button>
            </div>
            <button
              onClick={() => setDragResult(null)}
              className="p-0.5 rounded hover:bg-slate-800 text-slate-400 hover:text-white"
              aria-label={t.common.close}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <p className="text-[11px] text-slate-400 line-clamp-2 leading-relaxed">
            {dragResult.originalText}
          </p>

          {dragResult.loading ? (
            <div className="py-2 flex items-center gap-2 text-xs text-cyan-300">
              <span className="w-3 h-3 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin" />
              <span>{fb.translating}</span>
            </div>
          ) : (
            <div className="p-2 rounded-xl bg-slate-950/90 border border-cyan-500/25 flex items-start justify-between gap-2">
              <p className="text-xs font-semibold text-white leading-relaxed select-all">
                {dragResult.translatedText}
              </p>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={() => speakText(dragResult.translatedText, dragResult.effectiveTarget)}
                  className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-cyan-300"
                  title={t.common.listen}
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => handleCopy(dragResult.translatedText)}
                  className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-emerald-400"
                  title={t.common.copy}
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          )}

          {/* Direct Full-Screen Translate Button right on the spot card */}
          <button
            onClick={handleTranslateFullScreen}
            className="w-full py-1.5 px-3 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:brightness-110 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow transition"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{fb.translateFullScreenBtn}</span>
          </button>
        </div>
      )}

      {/* Sleek Floating Translation Popup Panel (on stationary tap) */}
      {isOpen && (
        <div
          data-floating-ball-root="true"
          style={{
            top: Math.min(position.y + 65, window.innerHeight - 470),
            left: Math.max(16, Math.min(position.x - 140, window.innerWidth - 360)),
          }}
          className="fixed z-50 w-84 sm:w-96 bg-slate-900/95 backdrop-blur-xl border border-cyan-500/30 rounded-2xl shadow-2xl shadow-cyan-950/50 p-4 text-slate-100 animate-in fade-in zoom-in-95 duration-200"
        >
          {/* Header */}
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-pulse" />
              <h3 className="font-bold text-sm text-cyan-300 flex items-center gap-1.5 flex-wrap">
                <span>{fb.popupTitle}</span>
                <button
                  onClick={() => toggleBallMode()}
                  className={`text-[10px] px-2 py-0.5 rounded-md border font-bold flex items-center gap-1 transition ${
                    effectiveOffline
                      ? 'bg-amber-950 text-amber-200 border-amber-700'
                      : 'bg-emerald-950 text-emerald-200 border-emerald-700'
                  }`}
                >
                  {effectiveOffline ? <WifiOff className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
                  <span>{effectiveOffline ? fb.offlineBadge : fb.onlineBadge} ⇄</span>
                </button>
              </h3>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => {
                  setIsOpen(false);
                  onNavigateToSimulator();
                }}
                className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-cyan-300 transition text-xs flex items-center gap-1"
                title={fb.openSimTitle}
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setIsOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition"
                aria-label={t.common.close}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Language Selector Bar */}
          <div className="flex items-center justify-between gap-2 my-3 py-1.5 px-2.5 bg-slate-950/80 rounded-xl border border-slate-800 text-xs">
            <select
              value={sourceLang}
              onChange={(e) => setSourceLang(e.target.value)}
              className="bg-transparent text-slate-200 outline-none font-medium cursor-pointer max-w-[130px]"
            >
              <option value="auto" className="bg-slate-900">{t.common.autoDetectSmart}</option>
              {AVAILABLE_PACKS.map((p) => (
                <option key={p.code} value={p.code} className="bg-slate-900">
                  {p.flag} {getLangName(p.code, p.nameEn)}
                </option>
              ))}
            </select>

            <button
              onClick={() => {
                if (sourceLang === 'auto') return;
                const temp = sourceLang;
                setSourceLang(targetLang);
                setTargetLang(temp);
              }}
              className="p-1 hover:bg-slate-800 rounded-md text-slate-400 hover:text-cyan-400 transition"
              title={t.common.swapLanguages}
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
            </button>

            <select
              value={targetLang}
              onChange={(e) => setTargetLang(e.target.value)}
              className="bg-transparent text-cyan-300 font-bold outline-none cursor-pointer max-w-[130px]"
            >
              {AVAILABLE_PACKS.map((p) => (
                <option key={p.code} value={p.code} className="bg-slate-900">
                  {p.flag} {getLangName(p.code, p.nameEn)}
                </option>
              ))}
            </select>
          </div>

          {/* Quick Input Area */}
          <div className="space-y-2">
            <div className="relative">
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={fb.inputPlaceholder}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-500/80 transition"
                autoFocus
              />
              {inputText && (
                <button
                  onClick={() => {
                    setInputText('');
                    setTranslatedText('');
                  }}
                  className={`absolute ${isRtl ? 'left-2' : 'right-2'} top-2 text-slate-400 hover:text-white`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {!inputText && (
              <div className="flex flex-wrap gap-1 pt-0.5">
                {quickTestPhrases.map((phrase, idx) => (
                  <button
                    key={idx}
                    onClick={() => setInputText(phrase)}
                    className="text-[10px] px-2 py-0.5 rounded-md bg-slate-800/80 hover:bg-cyan-900/40 text-slate-300 hover:text-cyan-200 border border-slate-700/60 transition"
                  >
                    {phrase}
                  </button>
                ))}
              </div>
            )}

            {isLoading ? (
              <div className="py-3 text-center text-xs text-cyan-400 flex items-center justify-center gap-2">
                <span className="w-3 h-3 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin" />
                <span>{fb.translating}</span>
              </div>
            ) : translatedText ? (
              <div className="p-3 bg-gradient-to-br from-slate-950 to-blue-950/40 border border-cyan-500/20 rounded-xl space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold text-white leading-relaxed select-all">
                    {translatedText}
                  </p>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => speakText(translatedText, targetLang)}
                      className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-cyan-300 transition"
                      title={t.common.listen}
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleCopy()}
                      className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-emerald-400 transition"
                      title={t.common.copy}
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              </div>
            ) : null}
          </div>

          {/* Dedicated Translate Full Screen Button */}
          <button
            onClick={handleTranslateFullScreen}
            className="mt-3 w-full py-2 px-3 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:brightness-110 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-lg shadow-cyan-950/40 transition"
          >
            <Scan className="w-4 h-4" />
            <span>{fb.translateFullScreenBtn}</span>
          </button>

          {/* Outside-App Activation & Screen Permission Strip */}
          <div className="mt-2.5 p-2 rounded-xl bg-slate-950/80 border border-slate-800/90 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold text-cyan-300 flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5 text-cyan-400" />
                <span>{fb.externalLabel}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[9px] border ${
                    externalRunning
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                      : 'bg-slate-800 border-slate-700 text-slate-400'
                  }`}
                >
                  {externalRunning ? t.header.running : t.header.stopped}
                </span>
              </span>
              <button
                onClick={async () => {
                  const res = externalRunning
                    ? await disableExternalFloatingBall(appLang)
                    : await enableExternalFloatingBall(targetLang, effectiveOffline, appLang, sourceLang);
                  setExternalRunning(res.running);
                  if (typeof res.accessibilityGranted === 'boolean') {
                    setAccessibilityGranted(res.accessibilityGranted);
                  }
                  setExternalMsg(res.message);
                }}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition flex items-center gap-1 ${
                  externalRunning
                    ? 'bg-rose-600/20 border-rose-500/40 text-rose-300 hover:bg-rose-600/30'
                    : 'bg-cyan-600/25 border-cyan-500/50 text-cyan-200 hover:bg-cyan-600/35'
                }`}
              >
                {externalRunning ? (
                  <PowerOff className="w-3 h-3" />
                ) : (
                  <CheckCircle2 className="w-3 h-3" />
                )}
                <span>{externalRunning ? fb.stopExternal : fb.startExternal}</span>
              </button>
            </div>

            {isNativeAndroid() && (
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800/70">
                <span className="text-[10px] text-slate-300 flex items-center gap-1">
                  <ShieldCheck className={`w-3.5 h-3.5 ${accessibilityGranted ? 'text-emerald-400' : 'text-amber-400'}`} />
                  <span>{fb.screenPermBtn}</span>
                </span>
                {accessibilityGranted ? (
                  <span className="text-[10px] font-bold text-emerald-300 px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30">
                    {t.header.permGrantedBadge}
                  </span>
                ) : (
                  <button
                    onClick={async () => {
                      const res = await requestExternalScreenPermission(appLang);
                      setAccessibilityGranted(res.granted);
                      setExternalMsg(res.message);
                    }}
                    className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/40 transition"
                  >
                    {t.header.grantPermBtn}
                  </button>
                )}
              </div>
            )}

            {externalMsg && (
              <p className="text-[10px] text-slate-300 bg-slate-900/90 border border-slate-800 rounded-lg px-2 py-1 leading-relaxed">
                {externalMsg}
              </p>
            )}
          </div>

          {/* Bottom Shortcuts */}
          <div className="mt-2.5 pt-2 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
            <button
              onClick={() => {
                setIsOpen(false);
                onNavigateToSimulator();
              }}
              className="text-cyan-400 hover:text-cyan-300 font-medium flex items-center gap-1 hover:underline"
            >
              <span>{fb.tryFullSim}</span>
            </button>
            <button
              onClick={onClose}
              className="text-slate-500 hover:text-slate-300"
            >
              {fb.hideBall}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
