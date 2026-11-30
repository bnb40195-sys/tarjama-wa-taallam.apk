import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Play,
  Pause,
  Volume2,
  Upload,
  Film,
  Tv,
  Subtitles,
  Download,
  Sparkles,
  Link as LinkIcon,
  Mic,
  MicOff,
  Image as ImageIcon,
  Trash2,
  Eye,
  EyeOff,
  FileText,
  CheckCircle2,
  Loader2,
  Type as TypeIcon,
} from 'lucide-react';
import { SubtitleCue } from '../../server/geminiService.ts';
import { AVAILABLE_PACKS } from '../services/offlineData.ts';
import { translateOffline, isPackDownloaded } from '../services/offlineEngine.ts';
import { speakText, executeTranslation } from '../services/translatorService.ts';
import { useI18n } from '../services/i18nContext.tsx';

interface VideoSeriesItem {
  id: string;
  title: string;
  episode: string;
  category: string;
  videoUrl: string;
  youtubeId?: string;
  posterText: string;
  defaultLang: string;
  cues: SubtitleCue[];
}

type LogoPosition = 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left';
type LogoSize = 'sm' | 'md' | 'lg';

const LOGO_STORAGE_URL = 'tarjuman_video_logo_url';
const LOGO_STORAGE_VISIBLE = 'tarjuman_video_logo_visible';
const LOGO_STORAGE_POS = 'tarjuman_video_logo_pos';
const LOGO_STORAGE_SIZE = 'tarjuman_video_logo_size';
const LOGO_STORAGE_OPACITY = 'tarjuman_video_logo_opacity';

const TEXT_STORAGE_VALUE = 'tarjuman_video_custom_text';
const TEXT_STORAGE_VISIBLE = 'tarjuman_video_custom_text_visible';
const TEXT_STORAGE_POS = 'tarjuman_video_custom_text_pos';
const TEXT_STORAGE_SIZE = 'tarjuman_video_custom_text_size';
const TEXT_STORAGE_COLOR = 'tarjuman_video_custom_text_color';
const TEXT_STORAGE_OPACITY = 'tarjuman_video_custom_text_opacity';

const OVERLAY_TEXT_COLORS = ['#ffffff', '#22d3ee', '#facc15', '#f87171', '#4ade80'];

const DEFAULT_VIDEO: VideoSeriesItem = {
  id: 'default-video',
  title: 'المترجم التلقائي للفيديوهات والمسلسلات',
  episode: 'التطبيق يترجم الحوارات تلقائياً مع دعم شعارك الخاص',
  category: 'فيديو عام',
  videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
  posterText: 'AI Video Translator',
  defaultLang: 'en',
  cues: [
    {
      id: 'c1',
      start: 1.0,
      end: 4.5,
      originalText: 'Welcome to the automatic video translator.',
      translatedText: 'مرحباً بك في المترجم التلقائي للفيديوهات والمسلسلات.',
    },
    {
      id: 'c2',
      start: 5.0,
      end: 9.0,
      originalText: 'Upload any video or paste a link and the app translates it for you.',
      translatedText: 'ارفع أي فيديو أو ألصق الرابط وسيقوم التطبيق بترجمته تلقائياً عنك.',
    },
    {
      id: 'c3',
      start: 9.5,
      end: 14.0,
      originalText: 'Add your custom logo watermark and enjoy dual-language subtitles.',
      translatedText: 'أضف شعارك الخاص على الفيديو واستمتع بالترجمة التلقائية المتزامنة.',
    },
  ],
};

const PRESET_VIDEO_LINKS = [
  {
    id: 'space',
    url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
  },
  {
    id: 'auto',
    url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
  },
  {
    id: 'action',
    url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/WeAreGoingOnBullrun.mp4',
  },
];

// Parse SRT or WebVTT timestamp strings like "00:01:23,450" or "01:23.450"
function parseSubtitleTime(raw: string): number {
  const clean = raw.trim().replace(',', '.');
  const parts = clean.split(':').map(Number);
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  return parts[0] || 0;
}

function parseSrtOrVtt(content: string): Array<{ id: string; start: number; end: number; text: string }> {
  const normalized = content
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/^WEBVTT[^\n]*\n+/i, '')
    .trim();

  const blocks = normalized.split(/\n{2,}/);
  const parsed: Array<{ id: string; start: number; end: number; text: string }> = [];

  for (let i = 0; i < blocks.length; i++) {
    const lines = blocks[i].split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) continue;

    const timingLineIdx = lines.findIndex((l) => l.includes('-->'));
    if (timingLineIdx === -1) continue;

    const timingParts = lines[timingLineIdx].split('-->');
    if (timingParts.length < 2) continue;

    const start = parseSubtitleTime(timingParts[0]);
    const endRaw = timingParts[1].trim().split(/\s+/)[0];
    const end = Math.max(start + 1, parseSubtitleTime(endRaw));

    const text = lines
      .slice(timingLineIdx + 1)
      .join(' ')
      .replace(/<[^>]+>/g, '')
      .trim();

    if (text) {
      parsed.push({
        id: `sub-${i + 1}`,
        start,
        end,
        text,
      });
    }
  }

  return parsed;
}

function formatClock(secs: number): string {
  const safe = Math.max(0, Math.floor(secs));
  const m = Math.floor(safe / 60).toString().padStart(2, '0');
  const s = (safe % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

export const VideoTranslator: React.FC<{ forceOffline: boolean }> = ({ forceOffline }) => {
  const { appLang, t, getLangName } = useI18n();
  const [selectedSeries, setSelectedSeries] = useState<VideoSeriesItem>(DEFAULT_VIDEO);
  const [targetLang, setTargetLang] = useState<string>(appLang);
  const [cues, setCues] = useState<SubtitleCue[]>(DEFAULT_VIDEO.cues);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isTranslating, setIsTranslating] = useState<boolean>(false);
  const [isAutoAnalyzing, setIsAutoAnalyzing] = useState<boolean>(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [bilingualMode, setBilingualMode] = useState<boolean>(true);
  const [subtitleSize, setSubtitleSize] = useState<'sm' | 'md' | 'lg'>('md');
  const [videoLoadError, setVideoLoadError] = useState<boolean>(false);
  const [videoErrorMsg, setVideoErrorMsg] = useState<string | null>(null);

  // Automatic input modes: URL/file upload or live audio listening
  const [activeInputMode, setActiveInputMode] = useState<'url' | 'voice'>('url');
  const [inputUrl, setInputUrl] = useState<string>('');
  const [isLoadingUrl, setIsLoadingUrl] = useState<boolean>(false);

  // Voice recognition & auto dubbing state
  const [isListeningAudio, setIsListeningAudio] = useState<boolean>(false);
  const [liveHeardText, setLiveHeardText] = useState<string>('');
  const [liveTranslatedText, setLiveTranslatedText] = useState<string>('');
  const [autoDubbing, setAutoDubbing] = useState<boolean>(false);

  // Custom User Logo / Watermark Overlay State
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(() => {
    try {
      return localStorage.getItem(LOGO_STORAGE_URL);
    } catch {
      return null;
    }
  });
  const [showLogo, setShowLogo] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(LOGO_STORAGE_VISIBLE);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [logoPosition, setLogoPosition] = useState<LogoPosition>(() => {
    try {
      const saved = localStorage.getItem(LOGO_STORAGE_POS) as LogoPosition | null;
      return saved || 'top-right';
    } catch {
      return 'top-right';
    }
  });
  const [logoSize, setLogoSize] = useState<LogoSize>(() => {
    try {
      const saved = localStorage.getItem(LOGO_STORAGE_SIZE) as LogoSize | null;
      return saved || 'md';
    } catch {
      return 'md';
    }
  });
  const [logoOpacity, setLogoOpacity] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(LOGO_STORAGE_OPACITY));
      return Number.isFinite(saved) && saved >= 30 && saved <= 100 ? saved : 90;
    } catch {
      return 90;
    }
  });

  // Custom User Text Overlay State (write anything on video)
  const [customText, setCustomText] = useState<string>(() => {
    try {
      return localStorage.getItem(TEXT_STORAGE_VALUE) || '';
    } catch {
      return '';
    }
  });
  const [showCustomText, setShowCustomText] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(TEXT_STORAGE_VISIBLE);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [customTextPosition, setCustomTextPosition] = useState<LogoPosition>(() => {
    try {
      const saved = localStorage.getItem(TEXT_STORAGE_POS) as LogoPosition | null;
      return saved || 'top-left';
    } catch {
      return 'top-left';
    }
  });
  const [customTextSize, setCustomTextSize] = useState<LogoSize>(() => {
    try {
      const saved = localStorage.getItem(TEXT_STORAGE_SIZE) as LogoSize | null;
      return saved || 'md';
    } catch {
      return 'md';
    }
  });
  const [customTextColor, setCustomTextColor] = useState<string>(() => {
    try {
      return localStorage.getItem(TEXT_STORAGE_COLOR) || '#ffffff';
    } catch {
      return '#ffffff';
    }
  });
  const [customTextOpacity, setCustomTextOpacity] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(TEXT_STORAGE_OPACITY));
      return Number.isFinite(saved) && saved >= 30 && saved <= 100 ? saved : 95;
    } catch {
      return 95;
    }
  });

  const videoRef = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const subtitleInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<any>(null);
  const lastSpokenCueIdRef = useRef<string | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const prevTargetLangRef = useRef<string>(appLang);

  useEffect(() => {
    setTargetLang(appLang);
  }, [appLang]);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
      recognitionRef.current?.stop();
    };
  }, []);

  // Persist logo & custom text preferences
  useEffect(() => {
    try {
      if (logoDataUrl) localStorage.setItem(LOGO_STORAGE_URL, logoDataUrl);
      else localStorage.removeItem(LOGO_STORAGE_URL);
      localStorage.setItem(LOGO_STORAGE_VISIBLE, String(showLogo));
      localStorage.setItem(LOGO_STORAGE_POS, logoPosition);
      localStorage.setItem(LOGO_STORAGE_SIZE, logoSize);
      localStorage.setItem(LOGO_STORAGE_OPACITY, String(logoOpacity));

      localStorage.setItem(TEXT_STORAGE_VALUE, customText);
      localStorage.setItem(TEXT_STORAGE_VISIBLE, String(showCustomText));
      localStorage.setItem(TEXT_STORAGE_POS, customTextPosition);
      localStorage.setItem(TEXT_STORAGE_SIZE, customTextSize);
      localStorage.setItem(TEXT_STORAGE_COLOR, customTextColor);
      localStorage.setItem(TEXT_STORAGE_OPACITY, String(customTextOpacity));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    logoDataUrl,
    showLogo,
    logoPosition,
    logoSize,
    logoOpacity,
    customText,
    showCustomText,
    customTextPosition,
    customTextSize,
    customTextColor,
    customTextOpacity,
  ]);

  // Translate any list of cues automatically into targetLang
  const translateCueList = useCallback(
    async (
      sourceCues: SubtitleCue[],
      destLang: string,
      sourceHintLang: string = 'auto'
    ): Promise<SubtitleCue[]> => {
      if (sourceCues.length === 0) return [];
      if (forceOffline && !isPackDownloaded(destLang)) {
        setVideoErrorMsg(`⚠️ ${getLangName(destLang)}: ${t.common.missingPackTitle} ${t.common.missingPackHint}`);
        return sourceCues.map((c) => ({
          ...c,
          translatedText: translateOffline(c.originalText, sourceHintLang, destLang).translatedText,
        }));
      }

      if (forceOffline) {
        return sourceCues.map((c) => ({
          ...c,
          translatedText: translateOffline(c.originalText, sourceHintLang, destLang).translatedText,
        }));
      }

      try {
        // Chunk into batches of 40 cues for reliability on long episodes
        const results: SubtitleCue[] = [];
        for (let i = 0; i < sourceCues.length; i += 40) {
          const chunk = sourceCues.slice(i, i + 40);
          const res = await fetch('/api/translate-subtitles', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              cues: chunk.map((c) => ({ id: c.id, start: c.start, end: c.end, text: c.originalText })),
              targetLang: destLang,
            }),
          });
          if (!res.ok) throw new Error('Failed to translate cues');
          const data = await res.json();
          if (Array.isArray(data.cues)) {
            results.push(...data.cues);
          }
        }
        return results.length > 0 ? results : sourceCues;
      } catch {
        return sourceCues.map((c) => ({
          ...c,
          translatedText: translateOffline(c.originalText, sourceHintLang, destLang).translatedText,
        }));
      }
    },
    [forceOffline, getLangName, t.common.missingPackHint, t.common.missingPackTitle]
  );

  // Auto-retranslate cues whenever the user changes targetLang
  useEffect(() => {
    if (prevTargetLangRef.current === targetLang) return;
    prevTargetLangRef.current = targetLang;

    let cancelled = false;
    const autoRetranslate = async () => {
      if (selectedSeries.id === 'default-video') {
        const defaultTranslated = await translateCueList(DEFAULT_VIDEO.cues, targetLang, 'en');
        if (!cancelled) setCues(defaultTranslated);
        return;
      }
      if (cues.length === 0) return;
      setIsTranslating(true);
      const updated = await translateCueList(cues, targetLang, selectedSeries.defaultLang);
      if (!cancelled) {
        setCues(updated);
        setIsTranslating(false);
      }
    };

    autoRetranslate();
    return () => {
      cancelled = true;
    };
  }, [targetLang, selectedSeries.id, selectedSeries.defaultLang, translateCueList]);

  // Video time updates from video element
  const handleTimeUpdate = () => {
    if (videoRef.current && !videoLoadError) {
      setCurrentTime(videoRef.current.currentTime);
    }
  };

  // Fail-safe simulation timer for video playback if external stream fails
  useEffect(() => {
    if (videoLoadError && isPlaying) {
      const maxEnd = Math.max(...cues.map((c) => c.end), 35);
      const interval = setInterval(() => {
        setCurrentTime((prev) => {
          const next = prev + 0.25;
          return next > maxEnd ? 0 : next;
        });
      }, 250);
      return () => clearInterval(interval);
    }
  }, [videoLoadError, isPlaying, cues]);

  const togglePlay = () => {
    if (videoLoadError) {
      setIsPlaying((prev) => !prev);
      return;
    }
    if (!videoRef.current) return;
    if (isPlaying) {
      videoRef.current.pause();
      setIsPlaying(false);
    } else {
      videoRef.current.play().catch(() => {
        setVideoLoadError(true);
        setIsPlaying(true);
      });
      setIsPlaying(true);
    }
  };

  // Find active cue for current timestamp
  const activeCue = cues.find((c) => currentTime >= c.start && currentTime <= c.end);

  // Auto Voice Dubbing: speak translated dialogue aloud when cue triggers
  useEffect(() => {
    if (autoDubbing && isPlaying && activeCue && activeCue.id !== lastSpokenCueIdRef.current) {
      lastSpokenCueIdRef.current = activeCue.id;
      speakText(activeCue.translatedText, targetLang);
    }
  }, [autoDubbing, isPlaying, activeCue, targetLang]);

  const jumpToCue = (startSec: number) => {
    setCurrentTime(startSec);
    if (videoLoadError) {
      setIsPlaying(true);
      return;
    }
    if (videoRef.current) {
      videoRef.current.currentTime = startSec;
      if (!isPlaying) {
        videoRef.current.play().catch(() => setVideoLoadError(true));
        setIsPlaying(true);
      }
    }
  };

  // 1. Load & Automatically Translate Video via Link / URL
  const handleLoadFromUrl = async (urlToLoad = inputUrl, customTitle?: string) => {
    if (!urlToLoad.trim()) return;
    setIsLoadingUrl(true);
    setVideoErrorMsg(null);
    setStatusBanner(t.videoTab.autoTranslatingVideo);

    try {
      const ytMatch = urlToLoad.match(
        /(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/
      );
      const ytId = ytMatch ? ytMatch[1] : undefined;

      let generatedCues: SubtitleCue[] = [];
      if (!forceOffline) {
        try {
          const res = await fetch('/api/generate-video-subtitles', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              videoUrl: urlToLoad,
              titleHint: customTitle || (ytId ? `YouTube Video ${ytId}` : 'Web Video Stream'),
              targetLang,
            }),
          });
          if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data.cues)) generatedCues = data.cues;
          }
        } catch {
          // Fall through cleanly to local fallback translation
        }
      }

      if (generatedCues.length === 0) {
        const baseCues: SubtitleCue[] = [
          {
            id: 'url-q1',
            start: 1,
            end: 5.5,
            originalText: 'Welcome to this linked video stream.',
            translatedText: 'مرحباً بك في هذا المقطع المرئي عبر الرابط.',
          },
          {
            id: 'url-q2',
            start: 6,
            end: 11.5,
            originalText: 'The app is automatically translating the dialogue for you.',
            translatedText: 'التطبيق يقوم بتحليل الحوار وترجمته تلقائياً عنك الآن.',
          },
          {
            id: 'url-q3',
            start: 12,
            end: 18.0,
            originalText: 'Dual subtitles and live audio translation are active.',
            translatedText: 'الترجمة المزدوجة والترجمة الصوتية المباشرة نشطة الآن.',
          },
        ];
        generatedCues =
          targetLang === 'ar' ? baseCues : await translateCueList(baseCues, targetLang, 'en');
      }

      const newVideoItem: VideoSeriesItem = {
        id: `url_${Date.now()}`,
        title: customTitle || (ytId ? `YouTube (${ytId})` : t.videoTab.defaultTitle),
        episode: t.videoTab.defaultEpisode,
        category: 'URL',
        videoUrl: urlToLoad,
        youtubeId: ytId,
        posterText: 'Video URL Player',
        defaultLang: 'en',
        cues: generatedCues,
      };

      setSelectedSeries(newVideoItem);
      setCues(generatedCues);
      setCurrentTime(0);
      setIsPlaying(false);
      setVideoLoadError(false);
      setStatusBanner(t.videoTab.autoTranslatedDone);
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoadingUrl(false);
    }
  };

  // 2. Automatic Audio Listening & Live Translation
  const toggleLiveAudioListening = () => {
    if (typeof window === 'undefined') return;

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setVideoErrorMsg(t.videoTab.speechNotSupported);
      return;
    }
    setVideoErrorMsg(null);

    if (isListeningAudio) {
      recognitionRef.current?.stop();
      setIsListeningAudio(false);
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = selectedSeries.defaultLang === 'fr' ? 'fr-FR' : 'en-US';

      recognition.onstart = () => setIsListeningAudio(true);
      recognition.onresult = async (event: any) => {
        const transcript = Array.from(event.results)
          .map((res: any) => res[0].transcript)
          .join('');

        setLiveHeardText(transcript);

        if (transcript.trim().length > 3) {
          try {
            const res = await executeTranslation(transcript, 'auto', targetLang);
            setLiveTranslatedText(res.result.translatedText);

            const nowSec = Math.floor(videoRef.current?.currentTime || currentTime);
            const liveCue: SubtitleCue = {
              id: `live_${Date.now()}`,
              start: nowSec,
              end: nowSec + 4.5,
              originalText: transcript,
              translatedText: res.result.translatedText,
            };
            setCues((prev) => {
              if (prev.some((c) => c.originalText === transcript)) return prev;
              return [...prev, liveCue].sort((a, b) => a.start - b.start);
            });
          } catch (e) {
            console.error(e);
          }
        }
      };

      recognition.onerror = () => setIsListeningAudio(false);
      recognition.onend = () => setIsListeningAudio(false);

      recognitionRef.current = recognition;
      recognition.start();
    } catch (e) {
      console.error(e);
      setIsListeningAudio(false);
    }
  };

  // Re-translate all active dialogue cues manually on request
  const handleTranslateAllSubtitles = async () => {
    setVideoErrorMsg(null);
    setIsTranslating(true);
    try {
      const translated = await translateCueList(cues, targetLang, selectedSeries.defaultLang);
      setCues(translated);
      setStatusBanner(t.videoTab.autoTranslatedDone);
    } finally {
      setIsTranslating(false);
    }
  };

  // 3. Upload Video / Series -> App Automatically Transcribes & Translates!
  const handleUploadVideo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
    }
    const url = URL.createObjectURL(file);
    objectUrlRef.current = url;

    setVideoErrorMsg(null);
    setVideoLoadError(false);
    setCurrentTime(0);
    setIsPlaying(false);
    setStatusBanner(t.videoTab.autoTranslatingVideo);
    setIsAutoAnalyzing(true);

    const placeholderSeries: VideoSeriesItem = {
      id: `custom_${Date.now()}`,
      title: file.name,
      episode: t.videoTab.uploadVideo,
      category: 'Video',
      videoUrl: url,
      posterText: file.name,
      defaultLang: 'auto',
      cues: [],
    };
    setSelectedSeries(placeholderSeries);
    setCues([]);

    try {
      let autoCues: SubtitleCue[] = [];
      const MAX_INLINE_BYTES = 14 * 1024 * 1024; // 14 MB safe base64 limit

      if (!forceOffline && file.size <= MAX_INLINE_BYTES) {
        try {
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = () => reject(new Error('File read error'));
            reader.readAsDataURL(file);
          });

          const res = await fetch('/api/translate-video-file', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              mediaBase64: dataUrl,
              mimeType: file.type || 'video/mp4',
              titleHint: file.name,
              targetLang,
            }),
          });

          if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data.cues) && data.cues.length > 0) {
              autoCues = data.cues;
            }
          }
        } catch {
          // Fall back smoothly below if API unavailable or key missing
        }
      }

      if (autoCues.length === 0 && !forceOffline) {
        try {
          const res = await fetch('/api/generate-video-subtitles', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              videoUrl: file.name,
              titleHint: file.name.replace(/\.[^.]+$/, ''),
              targetLang,
            }),
          });
          if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data.cues)) {
              autoCues = data.cues;
            }
          }
        } catch {
          // Offline/local fallback below
        }
      }

      if (autoCues.length === 0) {
        const fallbackCues: SubtitleCue[] = [
          {
            id: 'auto-f1',
            start: 1,
            end: 5.5,
            originalText: 'Video loaded and ready for automatic translation.',
            translatedText: 'تم تحميل الفيديو وهو جاهز للترجمة التلقائية.',
          },
          {
            id: 'auto-f2',
            start: 6,
            end: 12,
            originalText: 'Enable live audio listening or attach an SRT file for full episode dialogue.',
            translatedText: 'فعّل الاستماع التلقائي لصوت الفيديو أو أرفق ملف SRT لترجمة كامل الحلقة.',
          },
        ];
        autoCues =
          targetLang === 'ar'
            ? fallbackCues
            : await translateCueList(fallbackCues, targetLang, 'en');
      }

      setSelectedSeries({ ...placeholderSeries, cues: autoCues });
      setCues(autoCues);

      if (file.size > MAX_INLINE_BYTES) {
        setStatusBanner(t.videoTab.fileTooLargeAutoNote);
      } else {
        setStatusBanner(t.videoTab.autoTranslatedDone);
      }
    } finally {
      setIsAutoAnalyzing(false);
    }
  };

  // 4. Import .SRT / .VTT Subtitle File -> App Automatically Translates Every Line!
  const handleUploadSubtitleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    setIsAutoAnalyzing(true);
    setVideoErrorMsg(null);
    setStatusBanner(t.videoTab.autoTranslatingVideo);

    try {
      const text = await file.text();
      const rawCues = parseSrtOrVtt(text);
      if (rawCues.length === 0) {
        setIsAutoAnalyzing(false);
        setStatusBanner(null);
        return;
      }

      const initialCues: SubtitleCue[] = rawCues.map((rc) => ({
        id: rc.id,
        start: rc.start,
        end: rc.end,
        originalText: rc.text,
        translatedText: rc.text,
      }));

      const translatedCues = await translateCueList(initialCues, targetLang, 'auto');
      setCues(translatedCues);
      setSelectedSeries((prev) => ({ ...prev, cues: translatedCues }));
      setStatusBanner(t.videoTab.subtitleLoadedMsg);
    } catch (err) {
      console.error(err);
    } finally {
      setIsAutoAnalyzing(false);
    }
  };

  // 5. Upload User Custom Logo Image for Video Overlay
  const handleUploadLogo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        // Resize gently to max 360px so it stays crisp and fits cleanly in localStorage
        const maxDim = 360;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          const ratio = Math.min(maxDim / w, maxDim / h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          setLogoDataUrl(canvas.toDataURL('image/png'));
          setShowLogo(true);
        } else {
          setLogoDataUrl(rawUrl);
          setShowLogo(true);
        }
      };
      img.onerror = () => {
        setLogoDataUrl(rawUrl);
        setShowLogo(true);
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleExportSrt = () => {
    const srtContent = cues
      .map((c, idx) => {
        const formatTime = (secs: number) => {
          const h = Math.floor(secs / 3600).toString().padStart(2, '0');
          const m = Math.floor((secs % 3600) / 60).toString().padStart(2, '0');
          const s = Math.floor(secs % 60).toString().padStart(2, '0');
          const ms = Math.floor((secs % 1) * 1000).toString().padStart(3, '0');
          return `${h}:${m}:${s},${ms}`;
        };

        return `${idx + 1}\n${formatTime(c.start)} --> ${formatTime(c.end)}\n${c.translatedText}\n`;
      })
      .join('\n');

    const blob = new Blob([srtContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedSeries.title}_subtitles_${targetLang}.srt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const fontSizes = {
    sm: 'text-xs sm:text-sm',
    md: 'text-sm sm:text-base md:text-lg',
    lg: 'text-base sm:text-xl md:text-2xl',
  };

  const logoPositionClasses: Record<LogoPosition, string> = {
    'top-right': 'top-3 right-3',
    'top-left': 'top-3 left-3',
    'bottom-right': 'bottom-14 right-3',
    'bottom-left': 'bottom-14 left-3',
  };

  const logoSizeClasses: Record<LogoSize, string> = {
    sm: 'max-h-9 max-w-[90px]',
    md: 'max-h-14 max-w-[140px]',
    lg: 'max-h-20 max-w-[200px]',
  };

  const textSizeClasses: Record<LogoSize, string> = {
    sm: 'text-xs sm:text-sm',
    md: 'text-sm sm:text-base',
    lg: 'text-base sm:text-xl',
  };

  const getPresetLabel = (id: string) => {
    if (id === 'space') return t.videoTab.presetSpace;
    if (id === 'auto') return t.videoTab.presetAuto;
    return t.videoTab.presetAction;
  };

  const displayTitle =
    selectedSeries.id === 'default-video' ? t.videoTab.defaultTitle : selectedSeries.title;
  const displayEpisode =
    selectedSeries.id === 'default-video' ? t.videoTab.defaultEpisode : selectedSeries.episode;

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
      {/* Top Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950/70 to-slate-900 border border-indigo-500/30 rounded-3xl p-5 sm:p-6 shadow-xl space-y-4">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="p-2 rounded-xl bg-indigo-600/20 text-indigo-300">
                <Tv className="w-5 h-5" />
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-white">{t.videoTab.title}</h2>
              <span className="px-2.5 py-0.5 rounded-full bg-cyan-950 text-cyan-300 border border-cyan-800 text-xs font-bold">
                {forceOffline ? t.videoTab.offlineBadge : t.videoTab.cloudBadge}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-2xl">
              {t.videoTab.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Target Language */}
            <select
              value={targetLang}
              onChange={(e) => setTargetLang(e.target.value)}
              className="bg-slate-950 border border-indigo-500/50 rounded-xl px-3 py-2 text-xs font-bold text-cyan-300"
            >
              {AVAILABLE_PACKS.map((p) => (
                <option key={p.code} value={p.code}>
                  {t.videoTab.translateToPrefix} {p.flag} {getLangName(p.code, p.nameEn)}
                </option>
              ))}
            </select>

            {/* Re-translate Subtitles Button */}
            <button
              onClick={handleTranslateAllSubtitles}
              disabled={isTranslating || isAutoAnalyzing || cues.length === 0}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:brightness-110 text-white text-xs font-bold flex items-center gap-2 shadow-lg shadow-indigo-900/30 disabled:opacity-50 transition"
            >
              {isTranslating ? (
                <Loader2 className="w-4 h-4 animate-spin text-cyan-200" />
              ) : (
                <Sparkles className="w-4 h-4 text-cyan-300" />
              )}
              <span>
                {isTranslating ? t.videoTab.translatingDialogue : t.videoTab.translateAllDialogue}
              </span>
            </button>

            {/* Export SRT */}
            <button
              onClick={handleExportSrt}
              disabled={cues.length === 0}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 transition"
              title={t.videoTab.exportSrt}
            >
              <Download className="w-4 h-4 text-cyan-400" />
              <span>{t.videoTab.exportSrt}</span>
            </button>
          </div>
        </div>

        {/* Auto-Analysis / Status Banner */}
        {(isAutoAnalyzing || statusBanner) && (
          <div
            className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 ${
              isAutoAnalyzing
                ? 'bg-indigo-950/70 border-indigo-500/50 text-cyan-200'
                : 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200'
            }`}
          >
            <div className="flex items-center gap-2">
              {isAutoAnalyzing ? (
                <Loader2 className="w-4 h-4 animate-spin text-cyan-400 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              )}
              <span>{statusBanner}</span>
            </div>
            {!isAutoAnalyzing && (
              <button
                onClick={() => setStatusBanner(null)}
                className="px-2 py-0.5 rounded bg-slate-800/80 hover:bg-slate-700 text-slate-200"
              >
                {t.common.close}
              </button>
            )}
          </div>
        )}

        {videoErrorMsg && (
          <div className="p-3 rounded-xl bg-amber-950/60 border border-amber-500/40 text-amber-200 text-xs font-bold flex items-center justify-between gap-2">
            <span>{videoErrorMsg}</span>
            <button
              onClick={() => setVideoErrorMsg(null)}
              className="px-2 py-0.5 rounded bg-amber-900/60 hover:bg-amber-800/70 text-amber-100"
            >
              {t.common.close}
            </button>
          </div>
        )}

        {/* Automatic Video & Subtitle Input Controls */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-800/80">
          <span className="text-xs font-bold text-slate-400 ml-1">{t.videoTab.inputMethodLabel}</span>

          <button
            onClick={() => setActiveInputMode('url')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
              activeInputMode === 'url'
                ? 'bg-cyan-600 text-white shadow-md shadow-cyan-950/40 ring-1 ring-cyan-400'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <LinkIcon className="w-3.5 h-3.5 text-cyan-300" />
            <span>{t.videoTab.modeUrl}</span>
          </button>

          <button
            onClick={() => setActiveInputMode('voice')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
              activeInputMode === 'voice'
                ? 'bg-red-600 text-white shadow-md shadow-red-950/40 ring-1 ring-red-400'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Mic className="w-3.5 h-3.5 text-red-400" />
            <span>{t.videoTab.modeVoice}</span>
          </button>

          {/* Upload Video / Series -> Automatic App Translation */}
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={isAutoAnalyzing}
            className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-cyan-700 to-indigo-700 hover:brightness-110 border border-cyan-500/40 text-white text-xs font-bold flex items-center gap-1.5 shadow-md disabled:opacity-50 transition mr-auto"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{t.videoTab.uploadVideo}</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="video/*"
            className="hidden"
            onChange={handleUploadVideo}
          />

          {/* Optional SRT / VTT Subtitle File -> Automatic App Translation */}
          <button
            onClick={() => subtitleInputRef.current?.click()}
            disabled={isAutoAnalyzing}
            className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 transition"
          >
            <FileText className="w-3.5 h-3.5 text-indigo-400" />
            <span>{t.videoTab.uploadSubtitleBtn}</span>
          </button>
          <input
            ref={subtitleInputRef}
            type="file"
            accept=".srt,.vtt,text/vtt,text/plain"
            className="hidden"
            onChange={handleUploadSubtitleFile}
          />
        </div>

        {/* 1. URL Auto-Translation Panel */}
        {activeInputMode === 'url' && (
          <div className="p-4 rounded-2xl bg-slate-950/80 border border-cyan-500/30 space-y-3 animate-in fade-in duration-150">
            <div className="flex items-center gap-2">
              <LinkIcon className="w-4 h-4 text-cyan-400" />
              <h4 className="font-bold text-xs text-white">{t.videoTab.urlInputHeading}</h4>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={inputUrl}
                onChange={(e) => setInputUrl(e.target.value)}
                placeholder={t.videoTab.urlPlaceholder}
                className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 transition"
              />
              <button
                onClick={() => handleLoadFromUrl()}
                disabled={!inputUrl.trim() || isLoadingUrl}
                className="px-5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-cyan-950/40 transition shrink-0"
              >
                {isLoadingUrl ? (
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>{t.videoTab.loadAndTranslateUrl}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-slate-400">
              <span className="font-bold">{t.videoTab.presetLinksLabel}</span>
              {PRESET_VIDEO_LINKS.map((pl) => {
                const label = getPresetLabel(pl.id);
                return (
                  <button
                    key={pl.id}
                    onClick={() => {
                      setInputUrl(pl.url);
                      handleLoadFromUrl(pl.url, label);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-cyan-300 font-medium transition"
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 2. Automatic Audio Listening & Dubbing Panel */}
        {activeInputMode === 'voice' && (
          <div className="p-4 rounded-2xl bg-slate-950/80 border border-red-500/30 space-y-3 animate-in fade-in duration-150">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Mic className="w-4 h-4 text-red-400" />
                <h4 className="font-bold text-xs text-white">{t.videoTab.voiceHeading}</h4>
              </div>

              <button
                onClick={() => setAutoDubbing((prev) => !prev)}
                className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition ${
                  autoDubbing
                    ? 'bg-emerald-950 text-emerald-300 border-emerald-500 ring-1 ring-emerald-400'
                    : 'bg-slate-900 text-slate-400 border-slate-800'
                }`}
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>
                  {t.videoTab.autoDubbing}{' '}
                  {autoDubbing ? t.videoTab.dubbingOn : t.videoTab.dubbingOff}
                </span>
              </button>
            </div>

            <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
              <div>
                <span className="font-bold text-white block">{t.videoTab.listenVideoTitle}</span>
                <span className="text-[11px] text-slate-400">{t.videoTab.listenVideoDesc}</span>
              </div>

              <button
                onClick={toggleLiveAudioListening}
                className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition shrink-0 ${
                  isListeningAudio
                    ? 'bg-red-600 text-white animate-pulse shadow-lg shadow-red-900/50'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
                }`}
              >
                {isListeningAudio ? (
                  <MicOff className="w-4 h-4" />
                ) : (
                  <Mic className="w-4 h-4 text-red-400" />
                )}
                <span>
                  {isListeningAudio ? t.videoTab.stopListening : t.videoTab.startListening}
                </span>
              </button>
            </div>

            {isListeningAudio && (
              <div className="p-3 rounded-xl bg-slate-900/90 border border-red-500/40 space-y-1 text-xs">
                <div className="flex items-center gap-1.5 text-red-400 font-bold text-[10px]">
                  <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                  <span>{t.videoTab.capturingAudio}</span>
                </div>
                <p className="text-slate-300 italic">
                  {t.videoTab.heardAudio} {liveHeardText || t.videoTab.waitingSpeech}
                </p>
                {liveTranslatedText && (
                  <p className="text-cyan-300 font-bold">
                    {t.videoTab.liveTranslation} {liveTranslatedText}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* 3. Custom User Logo / Watermark Controls on Video */}
        <div className="p-3.5 rounded-2xl bg-slate-950/75 border border-indigo-500/30 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1.5 text-xs font-bold text-indigo-200">
              <ImageIcon className="w-4 h-4 text-cyan-400" />
              <span>{t.videoTab.logoSectionTitle}</span>
            </span>

            <button
              onClick={() => logoInputRef.current?.click()}
              className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 transition"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{t.videoTab.uploadLogoBtn}</span>
            </button>
            <input
              ref={logoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleUploadLogo}
            />

            {logoDataUrl && (
              <>
                <button
                  onClick={() => setShowLogo((prev) => !prev)}
                  className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition ${
                    showLogo
                      ? 'bg-emerald-950/70 border-emerald-600/60 text-emerald-300'
                      : 'bg-slate-900 border-slate-700 text-slate-400'
                  }`}
                >
                  {showLogo ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  <span>{t.videoTab.showLogoToggle}</span>
                </button>

                <button
                  onClick={() => setLogoDataUrl(null)}
                  className="px-2.5 py-1.5 rounded-xl bg-red-950/60 hover:bg-red-900/70 border border-red-700/50 text-red-300 text-xs font-bold flex items-center gap-1 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{t.videoTab.removeLogoBtn}</span>
                </button>
              </>
            )}
          </div>

          {logoDataUrl && (
            <div className="flex flex-wrap items-center gap-3 text-[11px]">
              {/* Position selector */}
              <div className="flex items-center gap-1">
                <span className="text-slate-400 font-bold">{t.videoTab.logoPositionLabel}</span>
                {(
                  [
                    ['top-right', t.videoTab.posTopRight],
                    ['top-left', t.videoTab.posTopLeft],
                    ['bottom-right', t.videoTab.posBottomRight],
                    ['bottom-left', t.videoTab.posBottomLeft],
                  ] as const
                ).map(([posKey, posLabel]) => (
                  <button
                    key={posKey}
                    onClick={() => setLogoPosition(posKey)}
                    className={`px-2 py-1 rounded-lg border font-medium transition ${
                      logoPosition === posKey
                        ? 'bg-cyan-600 border-cyan-400 text-white'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {posLabel}
                  </button>
                ))}
              </div>

              {/* Size selector */}
              <div className="flex items-center gap-1">
                <span className="text-slate-400 font-bold">{t.videoTab.logoSizeLabel}</span>
                {(
                  [
                    ['sm', t.videoTab.sizeSmall],
                    ['md', t.videoTab.sizeMedium],
                    ['lg', t.videoTab.sizeLarge],
                  ] as const
                ).map(([szKey, szLabel]) => (
                  <button
                    key={szKey}
                    onClick={() => setLogoSize(szKey)}
                    className={`px-2 py-1 rounded-lg border font-medium transition ${
                      logoSize === szKey
                        ? 'bg-indigo-600 border-indigo-400 text-white'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {szLabel}
                  </button>
                ))}
              </div>

              {/* Opacity slider */}
              <div className="flex items-center gap-1.5">
                <span className="text-slate-400 font-bold">{t.videoTab.logoOpacityLabel}</span>
                <input
                  type="range"
                  min={30}
                  max={100}
                  step={5}
                  value={logoOpacity}
                  onChange={(e) => setLogoOpacity(Number(e.target.value))}
                  className="w-20 accent-cyan-400"
                />
                <span className="font-mono text-cyan-300 font-bold">{logoOpacity}%</span>
              </div>
            </div>
          )}
        </div>

        {/* 4. Custom Text Overlay Controls (write anything on video) */}
        <div className="p-3.5 rounded-2xl bg-slate-950/75 border border-cyan-500/25 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1.5 text-xs font-bold text-cyan-200 shrink-0">
              <TypeIcon className="w-4 h-4 text-cyan-400" />
              <span>{t.videoTab.textOverlayTitle}</span>
            </span>

            <input
              type="text"
              value={customText}
              onChange={(e) => {
                setCustomText(e.target.value);
                if (!showCustomText && e.target.value.trim()) setShowCustomText(true);
              }}
              placeholder={t.videoTab.textOverlayPlaceholder}
              className="flex-1 min-w-[200px] bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 transition"
            />

            {customText.trim() && (
              <>
                <button
                  onClick={() => setShowCustomText((prev) => !prev)}
                  className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition ${
                    showCustomText
                      ? 'bg-emerald-950/70 border-emerald-600/60 text-emerald-300'
                      : 'bg-slate-900 border-slate-700 text-slate-400'
                  }`}
                >
                  {showCustomText ? (
                    <Eye className="w-3.5 h-3.5" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5" />
                  )}
                  <span>{t.videoTab.showTextToggle}</span>
                </button>

                <button
                  onClick={() => setCustomText('')}
                  className="px-2.5 py-1.5 rounded-xl bg-red-950/60 hover:bg-red-900/70 border border-red-700/50 text-red-300 text-xs font-bold flex items-center gap-1 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{t.videoTab.clearTextBtn}</span>
                </button>
              </>
            )}
          </div>

          {customText.trim() && (
            <div className="flex flex-wrap items-center gap-3 text-[11px] pt-1 border-t border-slate-800/70">
              {/* Text Position */}
              <div className="flex items-center gap-1">
                <span className="text-slate-400 font-bold">{t.videoTab.logoPositionLabel}</span>
                {(
                  [
                    ['top-right', t.videoTab.posTopRight],
                    ['top-left', t.videoTab.posTopLeft],
                    ['bottom-right', t.videoTab.posBottomRight],
                    ['bottom-left', t.videoTab.posBottomLeft],
                  ] as const
                ).map(([posKey, posLabel]) => (
                  <button
                    key={posKey}
                    onClick={() => setCustomTextPosition(posKey)}
                    className={`px-2 py-1 rounded-lg border font-medium transition ${
                      customTextPosition === posKey
                        ? 'bg-cyan-600 border-cyan-400 text-white'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {posLabel}
                  </button>
                ))}
              </div>

              {/* Text Size */}
              <div className="flex items-center gap-1">
                <span className="text-slate-400 font-bold">{t.videoTab.logoSizeLabel}</span>
                {(
                  [
                    ['sm', t.videoTab.sizeSmall],
                    ['md', t.videoTab.sizeMedium],
                    ['lg', t.videoTab.sizeLarge],
                  ] as const
                ).map(([szKey, szLabel]) => (
                  <button
                    key={szKey}
                    onClick={() => setCustomTextSize(szKey)}
                    className={`px-2 py-1 rounded-lg border font-medium transition ${
                      customTextSize === szKey
                        ? 'bg-indigo-600 border-indigo-400 text-white'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {szLabel}
                  </button>
                ))}
              </div>

              {/* Text Color */}
              <div className="flex items-center gap-1.5">
                <span className="text-slate-400 font-bold">{t.videoTab.textColorLabel}</span>
                {OVERLAY_TEXT_COLORS.map((hex) => (
                  <button
                    key={hex}
                    onClick={() => setCustomTextColor(hex)}
                    style={{ backgroundColor: hex }}
                    className={`w-4 h-4 rounded-full border transition ${
                      customTextColor === hex
                        ? 'ring-2 ring-cyan-400 ring-offset-1 ring-offset-slate-950 border-white scale-110'
                        : 'border-slate-600 opacity-80 hover:opacity-100'
                    }`}
                    aria-label={hex}
                  />
                ))}
              </div>

              {/* Text Opacity */}
              <div className="flex items-center gap-1.5">
                <span className="text-slate-400 font-bold">{t.videoTab.logoOpacityLabel}</span>
                <input
                  type="range"
                  min={30}
                  max={100}
                  step={5}
                  value={customTextOpacity}
                  onChange={(e) => setCustomTextOpacity(Number(e.target.value))}
                  className="w-20 accent-cyan-400"
                />
                <span className="font-mono text-cyan-300 font-bold">{customTextOpacity}%</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Main Cinema Video Arena */}
      <div className="max-w-4xl mx-auto space-y-4">
        <div className="w-full bg-slate-900 border border-slate-800 rounded-3xl p-3 sm:p-5 shadow-2xl space-y-3">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse shrink-0" />
              <h3 className="font-bold text-sm text-white truncate">{displayTitle}</h3>
              <span className="text-xs text-slate-400 hidden sm:inline truncate">
                • {displayEpisode}
              </span>
            </div>

            <div className="flex items-center gap-2 text-xs shrink-0">
              <button
                onClick={() => setBilingualMode((prev) => !prev)}
                className={`px-2.5 py-1 rounded-lg border font-medium transition ${
                  bilingualMode
                    ? 'bg-cyan-950 text-cyan-300 border-cyan-800'
                    : 'bg-slate-800 text-slate-400 border-slate-700'
                }`}
                title={t.videoTab.dualSubtitles}
              >
                {t.videoTab.dualSubtitles} {bilingualMode ? t.common.enabled : t.videoTab.targetOnly}
              </button>

              <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
                {(['sm', 'md', 'lg'] as const).map((sz) => (
                  <button
                    key={sz}
                    onClick={() => setSubtitleSize(sz)}
                    className={`w-6 h-6 rounded flex items-center justify-center font-bold text-[10px] uppercase transition ${
                      subtitleSize === sz
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Interactive Cinema Frame */}
          <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 group shadow-inner flex items-center justify-center">
            {selectedSeries.youtubeId ? (
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${selectedSeries.youtubeId}?autoplay=0&enablejsapi=1`}
                title={displayTitle}
                className="w-full h-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            ) : !videoLoadError ? (
              <video
                ref={videoRef}
                src={selectedSeries.videoUrl}
                onTimeUpdate={handleTimeUpdate}
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onError={() => setVideoLoadError(true)}
                className="w-full h-full object-contain cursor-pointer"
                onClick={togglePlay}
                playsInline
              />
            ) : (
              <div
                onClick={togglePlay}
                className="relative w-full h-full flex flex-col items-center justify-center cursor-pointer select-none overflow-hidden bg-gradient-to-tr from-slate-950 via-indigo-950/80 to-slate-900 p-6 text-center"
              >
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(99,102,241,0.15)_0,transparent_70%)]" />
                <div className="absolute top-4 left-4 flex items-center gap-2 text-[10px] px-2.5 py-1 rounded-full bg-indigo-900/60 text-indigo-300 border border-indigo-700/50 font-mono">
                  <Film className="w-3 h-3 text-cyan-400" />
                  <span>{t.videoTab.cinemaSimBadge}</span>
                </div>

                <div className="space-y-2 z-10">
                  <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-600/30 border border-indigo-500/50 flex items-center justify-center text-2xl shadow-xl shadow-indigo-950/50">
                    🎬
                  </div>
                  <h4 className="text-base sm:text-lg font-black text-white">{displayTitle}</h4>
                  <p className="text-xs text-indigo-200/80 font-mono">{displayEpisode}</p>

                  {isPlaying && (
                    <div className="flex items-center justify-center gap-1 py-1">
                      {[16, 28, 14, 32, 20, 36, 18, 26, 12].map((h, i) => (
                        <div
                          key={i}
                          style={{ height: `${h}px` }}
                          className="w-1 rounded-full bg-cyan-400 animate-pulse"
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* CUSTOM USER LOGO & TEXT OVERLAYS (Grouped by corner so they never overlap) */}
            {(['top-right', 'top-left', 'bottom-right', 'bottom-left'] as const).map((corner) => {
              const hasLogoHere = Boolean(logoDataUrl && showLogo && logoPosition === corner);
              const hasTextHere = Boolean(
                customText.trim() && showCustomText && customTextPosition === corner
              );
              if (!hasLogoHere && !hasTextHere) return null;

              const isRight = corner.endsWith('right');
              return (
                <div
                  key={corner}
                  className={`absolute ${logoPositionClasses[corner]} pointer-events-none select-none z-20 flex flex-col ${
                    isRight ? 'items-end' : 'items-start'
                  } gap-1.5 max-w-[75%]`}
                >
                  {hasLogoHere && logoDataUrl && (
                    <div
                      style={{ opacity: logoOpacity / 100 }}
                      className="p-1.5 rounded-xl bg-slate-950/35 backdrop-blur-[2px] border border-white/10 shadow-lg"
                    >
                      <img
                        src={logoDataUrl}
                        alt="Video Logo"
                        className={`${logoSizeClasses[logoSize]} w-auto object-contain rounded-lg drop-shadow-md`}
                      />
                    </div>
                  )}

                  {hasTextHere && (
                    <div
                      style={{
                        opacity: customTextOpacity / 100,
                        color: customTextColor,
                      }}
                      className={`px-3 py-1 rounded-xl bg-slate-950/50 backdrop-blur-[2px] border border-white/10 shadow-lg font-extrabold tracking-wide drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)] ${textSizeClasses[customTextSize]}`}
                    >
                      {customText}
                    </div>
                  )}
                </div>
              );
            })}

            {/* LIVE FLOATING CINEMA SUBTITLES OVERLAY */}
            {activeCue && (
              <div className="absolute bottom-6 inset-x-4 sm:inset-x-8 flex justify-center pointer-events-none z-30">
                <div className="bg-slate-950/85 backdrop-blur-md border border-cyan-500/40 px-4 py-2.5 rounded-2xl shadow-2xl text-center max-w-2xl space-y-1 animate-in fade-in zoom-in-95 duration-150">
                  <p
                    className={`font-black text-cyan-300 drop-shadow-md leading-relaxed ${fontSizes[subtitleSize]}`}
                  >
                    {activeCue.translatedText}
                  </p>

                  {bilingualMode && (
                    <p className="text-xs text-slate-300 font-medium opacity-90 drop-shadow italic">
                      {activeCue.originalText}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Live voice recognized overlay badge */}
            {isListeningAudio && liveTranslatedText && (
              <div className="absolute top-4 inset-x-4 flex justify-center pointer-events-none z-30">
                <div className="bg-red-950/90 border border-red-500 px-3 py-1 rounded-xl text-xs font-bold text-white shadow-xl animate-pulse">
                  🎙️ {t.videoTab.liveBadge} {liveTranslatedText}
                </div>
              </div>
            )}

            {/* Center Play/Pause button on hover (non-youtube) */}
            {!selectedSeries.youtubeId && (
              <button
                onClick={togglePlay}
                className="absolute inset-0 m-auto w-16 h-16 rounded-full bg-slate-950/70 backdrop-blur-md border border-white/20 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 hover:scale-110 active:scale-95 transition z-10"
              >
                {isPlaying ? <Pause className="w-8 h-8" /> : <Play className="w-8 h-8 ml-1" />}
              </button>
            )}
          </div>

          {/* Playback Controls Bar */}
          <div className="p-3 bg-slate-950/80 rounded-2xl border border-slate-800 flex items-center justify-between text-xs text-slate-300">
            <div className="flex items-center gap-3">
              <button
                onClick={togglePlay}
                className="p-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white transition"
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              </button>

              <span className="font-mono text-slate-400">
                {formatClock(currentTime)} / {cues.length} {t.videoTab.subtitleLinesCount}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {autoDubbing && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-300 border border-emerald-800 font-bold">
                  {t.videoTab.voiceDubBadge}
                </span>
              )}
              <span className="text-[11px] text-cyan-400 font-bold flex items-center gap-1">
                <Subtitles className="w-3.5 h-3.5" />
                <span>{t.videoTab.syncActive}</span>
              </span>
            </div>
          </div>
        </div>

        {/* Auto-Translated Dialogue Timeline (Clickable to Jump) */}
        {cues.length > 0 && (
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-xs sm:text-sm text-white flex items-center gap-2">
                <Subtitles className="w-4 h-4 text-cyan-400" />
                <span>{t.videoTab.timelineTitle}</span>
              </h4>
              <span className="text-[11px] font-mono text-slate-400">
                {cues.length} {t.videoTab.subtitleLinesCount}
              </span>
            </div>

            <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
              {cues.map((cue) => {
                const isActive = activeCue?.id === cue.id;
                return (
                  <button
                    key={cue.id}
                    onClick={() => jumpToCue(cue.start)}
                    className={`w-full text-start p-3 rounded-2xl border transition flex items-start gap-3 ${
                      isActive
                        ? 'bg-cyan-950/60 border-cyan-500/60 shadow-md'
                        : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <span className="px-2 py-0.5 rounded-lg bg-slate-900 border border-slate-700 font-mono text-[11px] text-cyan-300 shrink-0">
                      {formatClock(cue.start)}
                    </span>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="text-xs sm:text-sm font-bold text-white leading-snug">
                        {cue.translatedText}
                      </p>
                      {bilingualMode && cue.originalText && (
                        <p className="text-[11px] text-slate-400 italic truncate">
                          {cue.originalText}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
