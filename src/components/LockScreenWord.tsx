import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronsUp,
  ImagePlus,
  Languages,
  Palette,
  Star,
  Trash2,
  Volume2,
} from 'lucide-react';
import { useI18n } from '../services/i18nContext.tsx';
import { speakText } from '../services/translatorService.ts';
import {
  LOCK_SCREEN_WORDS,
  LOCK_WORD_THEMES,
  LockScreenTheme,
  LockWordLanguage,
  disableNativeLockWord,
  enableNativeLockWord,
  getCustomLockWallpaper,
  getLockWordEnabled,
  getLockWordFavorites,
  getLockWordIndex,
  getLockWordLang,
  getLockWordThemeIndex,
  getNativeLockWordStatus,
  isNativeAndroidPlatform,
  saveLockWordFavorites,
  setCustomLockWallpaper,
  setLockWordEnabled,
  setLockWordIndex,
  setLockWordLang,
  setLockWordThemeIndex,
  syncNativeLockWordConfig,
} from '../services/lockScreenWordData.ts';

interface LockScreenWordProps {
  forceOffline?: boolean;
  onBack?: () => void;
}

const LANG_OPTIONS: Array<{ code: LockWordLanguage; flag: string }> = [
  { code: 'en', flag: '🇬🇧' },
  { code: 'ar', flag: '🇸🇦' },
  { code: 'fr', flag: '🇫🇷' },
  { code: 'es', flag: '🇪🇸' },
  { code: 'de', flag: '🇩🇪' },
  { code: 'tr', flag: '🇹🇷' },
  { code: 'it', flag: '🇮🇹' },
  { code: 'ru', flag: '🇷🇺' },
  { code: 'zh', flag: '🇨🇳' },
  { code: 'ja', flag: '🇯🇵' },
  { code: 'all', flag: '🌍' },
];

export const LockScreenWord: React.FC<LockScreenWordProps> = ({ onBack }) => {
  const { appLang, t, isRtl, getLangName } = useI18n();
  const lw = t.lockWordTab;

  const [enabled, setEnabled] = useState<boolean>(() => getLockWordEnabled());
  const [selectedLang, setSelectedLang] = useState<LockWordLanguage>(() => getLockWordLang());
  const [favorites, setFavorites] = useState<string[]>(() => getLockWordFavorites());
  const [cardIndex, setCardIndex] = useState<number>(() => getLockWordIndex());
  const [themeIndex, setThemeIndex] = useState<number>(() => getLockWordThemeIndex());
  const [customWallpaper, setCustomWallpaper] = useState<string | null>(() =>
    getCustomLockWallpaper()
  );
  const [now, setNow] = useState<Date>(() => new Date());
  const [favDrawerOpen, setFavDrawerOpen] = useState(false);
  const [statusNotice, setStatusNotice] = useState<{ type: 'ok' | 'warn'; text: string } | null>(
    null
  );

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 15000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!isNativeAndroidPlatform()) return;
    getNativeLockWordStatus().then((st) => {
      setEnabled(st.enabled);
      setLockWordEnabled(st.enabled);
    });
  }, []);

  const filteredWords = useMemo(() => {
    if (selectedLang === 'all') return LOCK_SCREEN_WORDS;
    const byLang = LOCK_SCREEN_WORDS.filter((w) => w.lang === selectedLang);
    return byLang.length > 0 ? byLang : LOCK_SCREEN_WORDS;
  }, [selectedLang]);

  const safeIndex = filteredWords.length > 0 ? cardIndex % filteredWords.length : 0;
  const currentWord = filteredWords[safeIndex] || LOCK_SCREEN_WORDS[0];
  const currentTheme = LOCK_WORD_THEMES[themeIndex % LOCK_WORD_THEMES.length];
  const isFavorite = favorites.includes(currentWord.id);
  const isCardArabic = currentWord.lang === 'ar';

  const timeString = useMemo(() => {
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  }, [now]);

  const dateString = useMemo(() => {
    try {
      return now.toLocaleDateString(appLang === 'ar' ? 'ar-SA' : 'en-US', {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
      });
    } catch {
      return 'Saturday, May 9';
    }
  }, [now, appLang]);

  const handleToggleEnable = async () => {
    const next = !enabled;
    if (next) {
      if (isNativeAndroidPlatform()) {
        const res = await enableNativeLockWord(selectedLang, themeIndex, currentWord);
        if (res.needsPermission) {
          setStatusNotice({ type: 'warn', text: lw.nativePermWarn });
          return;
        }
        setEnabled(res.enabled);
        setLockWordEnabled(res.enabled);
        if (res.enabled) {
          setStatusNotice({ type: 'ok', text: lw.enabledSuccess });
        }
      } else {
        setEnabled(true);
        setLockWordEnabled(true);
        setStatusNotice({ type: 'ok', text: lw.enabledSuccess });
      }
    } else {
      if (isNativeAndroidPlatform()) {
        await disableNativeLockWord();
      }
      setEnabled(false);
      setLockWordEnabled(false);
      setStatusNotice({ type: 'ok', text: lw.disabledSuccess });
    }
    window.setTimeout(() => setStatusNotice(null), 3500);
  };

  const handleNextWord = () => {
    const nextIdx = (safeIndex + 1) % filteredWords.length;
    setCardIndex(nextIdx);
    setLockWordIndex(nextIdx);
  };

  const handleToggleFavorite = (wordId: string) => {
    const updated = favorites.includes(wordId)
      ? favorites.filter((id) => id !== wordId)
      : [wordId, ...favorites];
    setFavorites(updated);
    saveLockWordFavorites(updated);
  };

  const handleSelectTheme = (idx: number) => {
    setThemeIndex(idx);
    setLockWordThemeIndex(idx);
    setCustomWallpaper(null);
    setCustomLockWallpaper(null);
    syncNativeLockWordConfig(selectedLang, idx);
  };

  const handleChangeLang = (lang: LockWordLanguage) => {
    setSelectedLang(lang);
    setLockWordLang(lang);
    setCardIndex(0);
    setLockWordIndex(0);
    syncNativeLockWordConfig(lang, themeIndex);
  };

  const handleWallpaperUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCustomWallpaper(reader.result);
        setCustomLockWallpaper(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleClearCustomWallpaper = () => {
    setCustomWallpaper(null);
    setCustomLockWallpaper(null);
  };

  const renderHighlightedExample = (text: string, highlightWord: string) => {
    if (!highlightWord) return <span>{text}</span>;
    const regex = new RegExp(`(${highlightWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'i');
    const parts = text.split(regex);
    return (
      <span>
        {parts.map((part, idx) =>
          part.toLowerCase() === highlightWord.toLowerCase() ? (
            <strong
              key={idx}
              style={{ color: currentTheme.highlightColor }}
              className="font-extrabold underline decoration-white/25 underline-offset-4"
            >
              {part}
            </strong>
          ) : (
            <React.Fragment key={idx}>{part}</React.Fragment>
          )
        )}
      </span>
    );
  };

  const renderBackdropSvg = (theme: LockScreenTheme) => {
    if (customWallpaper) {
      return (
        <img
          src={customWallpaper}
          alt=""
          className="absolute inset-0 w-full h-full object-cover pointer-events-none"
        />
      );
    }

    return (
      <svg
        viewBox="0 0 400 640"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 w-full h-full pointer-events-none"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={`glow-${theme.id}`} cx="50%" cy="28%" r="65%">
            <stop offset="0%" stopColor={theme.accentGlow} />
            <stop offset="100%" stopColor="transparent" />
          </radialGradient>
        </defs>
        <rect width="400" height="640" fill={`url(#glow-${theme.id})`} />

        {(theme.artwork === 'aurora' || theme.artwork === 'peaks') && (
          <g fill="#ffffff" opacity="0.55">
            <circle cx="52" cy="84" r="1.4" />
            <circle cx="132" cy="54" r="1.1" />
            <circle cx="246" cy="92" r="1.6" />
            <circle cx="330" cy="68" r="1.2" />
            <circle cx="290" cy="145" r="1.5" />
            <circle cx="88" cy="160" r="1.1" />
            <circle cx="185" cy="122" r="1.3" />
            <circle cx="358" cy="190" r="1.4" />
          </g>
        )}

        {theme.artwork === 'aurora' && (
          <g opacity="0.45">
            <path
              d="M0,250 C90,190 190,290 290,210 C340,175 375,185 400,205 L400,320 C310,280 220,360 110,310 C55,285 20,295 0,305 Z"
              fill={theme.shapeColor2}
            />
            <path
              d="M0,330 C110,275 210,350 320,285 C360,260 385,270 400,280 L400,640 L0,640 Z"
              fill={theme.shapeColor1}
              opacity="0.35"
            />
          </g>
        )}

        {theme.artwork === 'peaks' && (
          <g>
            <polygon points="0,470 120,300 245,470" fill={theme.shapeColor2} opacity="0.55" />
            <polygon points="150,480 285,275 400,480" fill={theme.shapeColor1} opacity="0.7" />
            <polygon
              points="0,640 0,430 165,365 310,455 400,395 400,640"
              fill={theme.shapeColor1}
              opacity="0.45"
            />
          </g>
        )}

        {theme.artwork === 'waves' && (
          <g opacity="0.55">
            <path
              d="M0,380 Q100,330 200,380 T400,380 L400,640 L0,640 Z"
              fill={theme.shapeColor2}
            />
            <path
              d="M0,450 Q110,400 220,450 T400,450 L400,640 L0,640 Z"
              fill={theme.shapeColor1}
            />
          </g>
        )}

        {theme.artwork === 'dunes' && (
          <g>
            <circle cx="305" cy="145" r="34" fill={theme.highlightColor} opacity="0.22" />
            <path
              d="M0,420 C120,365 240,475 400,395 L400,640 L0,640 Z"
              fill={theme.shapeColor2}
              opacity="0.6"
            />
            <path
              d="M0,490 C150,435 280,525 400,470 L400,640 L0,640 Z"
              fill={theme.shapeColor1}
              opacity="0.75"
            />
          </g>
        )}

        {theme.artwork === 'minimal' && (
          <g opacity="0.25">
            <circle cx="320" cy="150" r="140" fill={theme.shapeColor2} />
            <circle cx="80" cy="510" r="160" fill={theme.shapeColor1} />
          </g>
        )}
      </svg>
    );
  };

  const favoriteItems = useMemo(
    () => LOCK_SCREEN_WORDS.filter((w) => favorites.includes(w.id)),
    [favorites]
  );

  return (
    <div className="max-w-4xl mx-auto px-4 py-5 space-y-5">
      {/* Top Bar: Back Arrow + Title + Toggle Switch */}
      <div className="flex items-center justify-between gap-3 bg-slate-900/90 border border-slate-800 rounded-2xl px-4 py-3 shadow-lg">
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition"
              title={t.common.close}
            >
              {isRtl ? <ArrowRight className="w-5 h-5" /> : <ArrowLeft className="w-5 h-5" />}
            </button>
          )}
          <div>
            <h2 className="text-lg sm:text-xl font-black text-white flex items-center gap-2 flex-wrap">
              <span>{lw.title}</span>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${
                  enabled
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-slate-800 text-slate-400 border-slate-700'
                }`}
              >
                {enabled ? lw.enabledBadge : lw.disabledBadge}
              </span>
            </h2>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          onClick={handleToggleEnable}
          className={`relative w-12 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
            enabled ? 'bg-emerald-500' : 'bg-slate-600'
          }`}
          title={enabled ? lw.disableBtn : lw.enableBtn}
        >
          <span
            className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
              enabled
                ? isRtl
                  ? '-translate-x-6'
                  : 'translate-x-6'
                : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {/* Subtitle */}
      <p className="text-center text-xs sm:text-sm text-slate-300 font-medium">{lw.subtitle}</p>

      {/* Customization Controls Card: Word Language & Backdrop Wallpaper */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-4 sm:p-5 space-y-4 shadow-xl">
        {/* 1. Word Language Chips */}
        <div className="space-y-2">
          <span className="text-xs font-bold text-cyan-300 flex items-center gap-1.5">
            <Languages className="w-4 h-4" />
            <span>{lw.wordLangLabel}</span>
          </span>

          <div className="flex flex-wrap items-center gap-2">
            {LANG_OPTIONS.map((opt) => (
              <button
                key={opt.code}
                type="button"
                onClick={() => handleChangeLang(opt.code)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                  selectedLang === opt.code
                    ? 'bg-indigo-600 text-white ring-2 ring-indigo-400/60 shadow-md'
                    : 'bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800'
                }`}
              >
                <span>{opt.flag}</span>
                <span>{opt.code === 'all' ? lw.langAll : getLangName(opt.code)}</span>
              </button>
            ))}
          </div>
        </div>

        {/* 2. Background / Wallpaper Selector + Upload Image */}
        <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5 me-1">
              <Palette className="w-4 h-4 text-cyan-400" />
              <span>{lw.themeLabel}</span>
            </span>

            {LOCK_WORD_THEMES.map((theme, idx) => {
              const active = !customWallpaper && themeIndex === idx;
              return (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => handleSelectTheme(idx)}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 border transition ${
                    active
                      ? 'border-cyan-400 bg-cyan-950/50 text-cyan-200 ring-1 ring-cyan-400/50'
                      : 'border-slate-800 bg-slate-950 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <span
                    style={{ background: theme.bgGradient }}
                    className="w-3.5 h-3.5 rounded-full border border-white/30 shrink-0"
                  />
                  <span>{appLang === 'ar' ? theme.nameAr : theme.nameEn}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleWallpaperUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-cyan-300 flex items-center gap-1.5 transition"
            >
              <ImagePlus className="w-3.5 h-3.5" />
              <span>{lw.uploadBgBtn}</span>
            </button>

            {customWallpaper && (
              <button
                type="button"
                onClick={handleClearCustomWallpaper}
                className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-300 flex items-center gap-1 transition"
                title={lw.resetBgBtn}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{lw.resetBgBtn}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Status Notification */}
      {statusNotice && (
        <div
          className={`max-w-[390px] mx-auto p-3 rounded-2xl border text-xs font-bold flex items-center gap-2 animate-in fade-in ${
            statusNotice.type === 'ok'
              ? 'bg-emerald-950/70 border-emerald-600/50 text-emerald-200'
              : 'bg-amber-950/70 border-amber-600/50 text-amber-200'
          }`}
        >
          {statusNotice.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
          )}
          <span>{statusNotice.text}</span>
        </div>
      )}

      {/* Centered Lock Screen Word Card (Word + Explanation + Synonyms + Antonym ONLY) */}
      <div className="flex flex-col items-center gap-4">
        <div
          style={{ background: currentTheme.bgGradient }}
          className="relative overflow-hidden select-none shadow-2xl border border-white/15 w-full max-w-[390px] min-h-[580px] rounded-[1.75rem] flex flex-col justify-between text-white"
        >
          {renderBackdropSvg(currentTheme)}

          {/* Crisp Scrim for Readability */}
          <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-black/20 to-black/85 pointer-events-none" />

          {/* Top Bar & Live Clock inside Lock Screen Card */}
          <div className="relative z-10 px-5 pt-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="px-2.5 py-1 rounded-full bg-black/35 border border-white/15 text-[11px] font-bold text-cyan-200 flex items-center gap-1 backdrop-blur-sm">
                <BookOpen className="w-3.5 h-3.5 text-cyan-300" />
                <span>{lw.wordBadge}</span>
              </span>

              <span className="px-2.5 py-1 rounded-full bg-black/35 border border-white/15 text-[11px] font-bold text-white/85 backdrop-blur-sm">
                {getLangName(currentWord.lang)} • {currentWord.partOfSpeech}
              </span>
            </div>

            <div dir="ltr" className="pt-1 text-left">
              <div className="text-5xl font-extralight tracking-tight text-white/95 leading-none tabular-nums">
                {timeString}
              </div>
              <div className="text-xs font-medium text-white/80 mt-1.5 tracking-wide">
                {dateString}
              </div>
            </div>
          </div>

          {/* Main Word Content: Word + Explanation + Synonyms + Antonym + Example */}
          <div className="relative z-10 px-5 pb-5 pt-6 space-y-3">
            <div dir={isCardArabic ? 'rtl' : 'ltr'} className="space-y-2 text-start">
              <h3 className="text-3xl sm:text-4xl font-black tracking-tight text-white drop-shadow-sm">
                {currentWord.word}
              </h3>

              <div className="flex items-center flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => speakText(currentWord.word, currentWord.lang)}
                  className="inline-flex items-center gap-1.5 text-white/95 hover:text-cyan-300 transition group"
                  title={t.common.listen}
                >
                  <Volume2 className="w-4 h-4 group-hover:scale-110 transition-transform" />
                  <span className="text-xs sm:text-sm font-medium text-white/90 tracking-wide">
                    {currentWord.phonetic}
                  </span>
                </button>

                <span
                  dir="rtl"
                  className="px-2.5 py-0.5 rounded-lg bg-emerald-500/20 border border-emerald-400/35 text-emerald-200 text-xs font-bold"
                >
                  {currentWord.meaningAr}
                </span>
              </div>
            </div>

            {/* Explanation Box */}
            <div
              dir="rtl"
              className="p-2.5 rounded-xl bg-black/45 border border-white/15 backdrop-blur-sm text-xs text-white/90 leading-relaxed text-start"
            >
              <span className="text-cyan-300 font-bold me-1.5">{lw.explanationLabel}</span>
              <span>{currentWord.explanationAr}</span>
            </div>

            {/* Synonyms (المفردات) + Antonym (الضد) */}
            <div className="grid grid-cols-1 gap-2">
              <div
                dir="rtl"
                className="p-2.5 rounded-xl bg-emerald-950/55 border border-emerald-400/30 backdrop-blur-sm text-[11px] flex flex-wrap items-center gap-1.5 text-start"
              >
                <span className="font-bold text-emerald-300">{lw.synonymsLabel}</span>
                {currentWord.synonyms.map((syn, idx) => (
                  <span
                    key={idx}
                    className="px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/30 text-emerald-100 font-semibold"
                  >
                    {syn}
                  </span>
                ))}
              </div>

              <div
                dir="rtl"
                className="p-2.5 rounded-xl bg-amber-950/50 border border-amber-400/30 backdrop-blur-sm text-[11px] flex items-center gap-1.5 text-start"
              >
                <span className="font-bold text-amber-300 shrink-0">{lw.antonymLabel}</span>
                <span className="text-amber-100 font-semibold">{currentWord.antonym}</span>
              </div>
            </div>

            {/* Example Sentence */}
            <div className="space-y-1 pt-0.5">
              <p
                dir={isCardArabic ? 'rtl' : 'ltr'}
                className="text-xs sm:text-sm text-white/95 leading-snug font-medium text-start"
              >
                {renderHighlightedExample(currentWord.example, currentWord.highlightWord)}
              </p>
              <p
                dir={isCardArabic ? 'ltr' : 'rtl'}
                className="text-[11px] text-white/75 leading-relaxed text-start"
              >
                {currentWord.exampleAr}
              </p>
            </div>

            {/* Card Bottom Action Bar: Favorite • Next Word • Saved List */}
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => handleToggleFavorite(currentWord.id)}
                className={`w-9 h-9 rounded-full flex items-center justify-center border backdrop-blur-sm transition ${
                  isFavorite
                    ? 'bg-amber-400/25 border-amber-300/60 text-amber-300'
                    : 'bg-white/10 border-white/15 text-white/85 hover:bg-white/20'
                }`}
                title={lw.favoritesTitle}
              >
                <Star className={`w-4 h-4 ${isFavorite ? 'fill-amber-300' : ''}`} />
              </button>

              <button
                type="button"
                onClick={handleNextWord}
                className="flex flex-col items-center text-white/80 hover:text-white transition px-4 py-1"
                title={lw.nextWordHint}
              >
                <ChevronsUp className="w-5 h-5" />
                <span className="text-[10px] text-white/75 font-bold mt-0.5">
                  {lw.nextWordHint}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setFavDrawerOpen((v) => !v)}
                className="w-9 h-9 rounded-full bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-300/35 flex items-center justify-center text-cyan-200 font-bold text-xs backdrop-blur-sm transition"
                title={lw.favoritesTitle}
              >
                {favorites.length > 0 ? favorites.length : <BookOpen className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        {/* Clean Single Enable/Disable Action Button */}
        <div className="w-full max-w-[390px]">
          <button
            type="button"
            onClick={handleToggleEnable}
            className={`w-full py-3.5 rounded-xl font-black text-sm sm:text-base shadow-lg transition flex items-center justify-center gap-2 ${
              enabled
                ? 'bg-slate-800 hover:bg-slate-700 text-amber-200 border border-amber-500/40'
                : 'bg-gradient-to-r from-emerald-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 text-white shadow-emerald-950/40'
            }`}
          >
            <span>{enabled ? lw.disableBtn : lw.enableBtn}</span>
          </button>
        </div>
      </div>

      {/* Saved Favorites Drawer */}
      {(favDrawerOpen || favoriteItems.length > 0) && (
        <div className="max-w-[390px] mx-auto bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
          <h4 className="font-bold text-xs text-amber-300 flex items-center gap-1.5">
            <BookOpen className="w-4 h-4" />
            <span>
              {lw.favoritesTitle} ({favoriteItems.length})
            </span>
          </h4>

          {favoriteItems.length === 0 ? (
            <p className="text-[11px] text-slate-400">{lw.emptyFavs}</p>
          ) : (
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {favoriteItems.map((item) => (
                <div
                  key={item.id}
                  onClick={() => {
                    const idx = filteredWords.findIndex((w) => w.id === item.id);
                    if (idx >= 0) setCardIndex(idx);
                  }}
                  className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-cyan-500/40 cursor-pointer flex items-center justify-between gap-2 text-xs transition"
                >
                  <div className="min-w-0">
                    <span className="font-bold text-white">{item.word}</span>
                    <span className="text-slate-400 mx-1.5">•</span>
                    <span className="text-emerald-300 font-semibold">{item.meaningAr}</span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        speakText(item.word, item.lang);
                      }}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleFavorite(item.id);
                      }}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300"
                    >
                      <Star className="w-3.5 h-3.5 fill-amber-300" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
