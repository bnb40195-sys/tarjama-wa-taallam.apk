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
} from 'lucide-react';
import { executeTranslation, speakText } from '../services/translatorService.ts';
import { AVAILABLE_PACKS } from '../services/offlineData.ts';
import { isPackDownloaded } from '../services/offlineEngine.ts';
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
  onNavigateToSimulator: () => void;
  onClose: () => void;
}

interface DragScreenResult {
  originalText: string;
  translatedText: string;
  loading: boolean;
  x: number;
  y: number;
}

export const FloatingBall: React.FC<FloatingBallProps> = ({
  forceOffline,
  onNavigateToSimulator,
  onClose,
}) => {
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
      syncExternalBallConfig(targetLang, forceOffline, sourceLang);
    }
  }, [externalRunning, targetLang, sourceLang, forceOffline]);

  const extractReadableTextAtPoint = (clientX: number, clientY: number): string => {
    if (typeof document === 'undefined') return '';
    const elements = document.elementsFromPoint(clientX, clientY);
    for (const el of elements) {
      if (!(el instanceof HTMLElement)) continue;
      if (el.closest('[data-floating-ball-root="true"]')) continue;
      if (el.tagName === 'HTML' || el.tagName === 'BODY') continue;

      const text = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
      if (text.length >= 2 && text.length <= 420) {
        return text;
      }
      if (text.length > 420) {
        return text.slice(0, 320).trim();
      }
    }

    const mainEl = document.querySelector('main');
    const fallbackText = (mainEl?.textContent || '').replace(/\s+/g, ' ').trim();
    return fallbackText.slice(0, 220).trim();
  };

  const translateScreenAtDrop = async (clientX: number, clientY: number, dropPos: { x: number; y: number }) => {
    setIsOpen(false);

    // If dropped over the simulated phone screen, trigger full simulator translation
    const elements = document.elementsFromPoint(clientX, clientY);
    if (elements.some((el) => el instanceof HTMLElement && el.closest('#phone-screen-container'))) {
      window.dispatchEvent(new CustomEvent('tarjuman-sim-translate-screen'));
    }

    const extracted = extractReadableTextAtPoint(clientX, clientY);
    if (!extracted) return;

    setDragResult({
      originalText: extracted,
      translatedText: '',
      loading: true,
      x: dropPos.x,
      y: dropPos.y,
    });

    if (forceOffline && !isPackDownloaded(targetLang)) {
      setDragResult({
        originalText: extracted,
        translatedText: `⚠️ ${t.common.missingPackTitle} (${getLangName(targetLang)})`,
        loading: false,
        x: dropPos.x,
        y: dropPos.y,
      });
      return;
    }

    try {
      const res = await executeTranslation(extracted, sourceLang, targetLang, false, forceOffline);
      setDragResult({
        originalText: extracted,
        translatedText: res.result.translatedText,
        loading: false,
        x: dropPos.x,
        y: dropPos.y,
      });
    } catch (err: unknown) {
      setDragResult({
        originalText: extracted,
        translatedText: err instanceof Error ? err.message : t.common.retry,
        loading: false,
        x: dropPos.x,
        y: dropPos.y,
      });
    }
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
      // Moved and released -> Translate screen under the ball
      translateScreenAtDrop(e.clientX, e.clientY, position);
    } else {
      // Stationary tap -> Open/close popup panel
      setDragResult(null);
      setIsOpen((prev) => !prev);
    }
  };

  const handleQuickTranslate = async () => {
    if (!inputText.trim()) return;

    if (forceOffline && !isPackDownloaded(targetLang)) {
      setTranslatedText(`⚠️ ${t.common.missingPackTitle} (${getLangName(targetLang)})`);
      return;
    }

    setIsLoading(true);
    try {
      const res = await executeTranslation(inputText, sourceLang, targetLang, false, forceOffline);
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
  }, [inputText, sourceLang, targetLang, forceOffline]);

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
      {/* Draggable Floating Ball */}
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
            className={`absolute -inset-1.5 bg-gradient-to-r from-cyan-500 via-blue-500 to-indigo-600 rounded-full blur-sm transition duration-300 ${
              isDragging ? 'opacity-100 scale-110' : 'opacity-70 group-hover:opacity-100 animate-pulse'
            }`}
          />

          <div className="relative w-14 h-14 rounded-full bg-gradient-to-tr from-slate-900 via-slate-800 to-blue-950 border-2 border-cyan-400/85 shadow-2xl flex items-center justify-center text-white overflow-hidden">
            <div className="absolute top-0 inset-x-0 h-1/2 bg-gradient-to-b from-white/20 to-transparent rounded-t-full pointer-events-none" />

            <div className="flex flex-col items-center justify-center">
              <span className="text-xl leading-none">🔮</span>
              <span className="text-[8px] font-bold tracking-tight text-cyan-300 mt-0.5">{fb.ballWord}</span>
            </div>

            <div
              className={`absolute bottom-1 right-1 w-3 h-3 rounded-full border-2 border-slate-950 ${
                forceOffline ? 'bg-amber-400' : 'bg-emerald-400'
              }`}
              title={forceOffline ? t.common.offlineLabel : t.common.onlineLabel}
            />
          </div>

          {/* Active External Overlay Indicator Badge on the Ball */}
          {externalRunning && (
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

      {/* Screen-Drop Translation Result Bubble (triggered on drag & release) */}
      {dragResult && !isOpen && (
        <div
          data-floating-ball-root="true"
          style={{
            top: Math.max(12, Math.min(dragResult.y + 66, window.innerHeight - 210)),
            left: Math.max(12, Math.min(dragResult.x - 110, window.innerWidth - 310)),
          }}
          className="fixed z-50 w-72 bg-slate-900/95 backdrop-blur-xl border border-cyan-500/45 rounded-2xl shadow-2xl shadow-cyan-950/60 p-3 text-slate-100 animate-in fade-in zoom-in-95 duration-150 space-y-2"
        >
          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-800">
            <span className="text-[11px] font-bold text-cyan-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
              <span>{fb.screenTranslatedChip}</span>
            </span>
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
                  onClick={() => speakText(dragResult.translatedText, targetLang)}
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
        </div>
      )}

      {/* Sleek Floating Translation Popup Panel (matching Image 1 on stationary tap) */}
      {isOpen && (
        <div
          data-floating-ball-root="true"
          style={{
            top: Math.min(position.y + 65, window.innerHeight - 440),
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
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-800">
                  {forceOffline ? fb.offlineBadge : fb.onlineBadge}
                </span>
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

          {/* Outside-App Activation & Screen Permission Strip */}
          <div className="mt-3 p-2 rounded-xl bg-slate-950/80 border border-slate-800/90 space-y-1.5">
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
                    : await enableExternalFloatingBall(targetLang, forceOffline, appLang, sourceLang);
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
