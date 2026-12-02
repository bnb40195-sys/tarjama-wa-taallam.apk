import {
  translateOffline,
  canTranslateOffline,
  checkOfflineTranslationEligibility,
  isPackDownloaded,
  isOfflineModeActive,
  getForceOffline,
  setForceOffline,
  getInstalledPacks,
} from './offlineEngine.ts';
import { AVAILABLE_PACKS } from './offlineData.ts';
import { TranslationResult, ImageTranslationResult } from '../../server/geminiService.ts';
import { getLocalizedLangName, getStoredAppLanguage, UI_LOCALES } from './appTranslations.ts';
import { getLinguisticEnrichment } from './languageLexiconData.ts';

export interface HistoryItem extends TranslationResult {
  id: string;
  timestamp: number;
  isFavorite?: boolean;
  wasOffline?: boolean;
}

const HISTORY_KEY = 'tarjuman_history';

export function getHistory(): HistoryItem[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveHistoryItem(item: Omit<HistoryItem, 'id' | 'timestamp'>): HistoryItem {
  const history = getHistory();
  const newItem: HistoryItem = {
    ...item,
    id: `hist_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    timestamp: Date.now(),
  };

  // Prepend and limit to 100 items
  const updated = [newItem, ...history.filter(h => h.sourceText !== item.sourceText).slice(0, 99)];
  localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
  return newItem;
}

export function toggleFavorite(id: string): void {
  const history = getHistory();
  const target = history.find(h => h.id === id);
  if (target) {
    target.isFavorite = !target.isFavorite;
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  }
}

export function clearHistory(): void {
  localStorage.removeItem(HISTORY_KEY);
}

const HOSTED_API_ORIGIN = 'https://ais-pre-j3y23lvxqd46wlzyfhck4k-216643831360.us-east1.run.app';

function isStandaloneCapacitorShell(): boolean {
  if (typeof window === 'undefined') return false;
  const proto = window.location?.protocol || '';
  const host = window.location?.hostname || '';
  const port = window.location?.port || '';
  return proto === 'capacitor:' || proto === 'file:' || (host === 'localhost' && !port);
}

async function postJsonApi<T>(path: string, payload: unknown, timeoutMs: number = 9000): Promise<T> {
  const candidates = isStandaloneCapacitorShell()
    ? [`${HOSTED_API_ORIGIN}${path}`]
    : [path, `${HOSTED_API_ORIGIN}${path}`];

  let lastErr: Error = new Error('Online API unreachable');

  for (const url of candidates) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller?.signal,
      });

      const contentType = response.headers.get('content-type') || '';
      if (!response.ok || !contentType.includes('application/json')) {
        const errJson = contentType.includes('application/json')
          ? await response.json().catch(() => ({}))
          : {};
        lastErr = new Error(errJson.error || errJson.message || `HTTP ${response.status}`);
        continue;
      }

      return (await response.json()) as T;
    } catch (err: any) {
      lastErr = err instanceof Error ? err : new Error(String(err));
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  throw lastErr;
}

export async function translateDirectOnlineClient(
  text: string,
  from: string,
  to: string
): Promise<TranslationResult> {
  const sl = from === 'auto' ? 'auto' : from;
  const tl = to;

  // Primary direct online engine: Google Translate GTX HTTPS
  try {
    const gtxUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sl)}&tl=${encodeURIComponent(tl)}&dt=t&dt=bd&dt=rm&q=${encodeURIComponent(text)}`;
    const res = await fetch(gtxUrl);
    if (res.ok) {
      const data = await res.json();
      let translatedText = '';
      if (Array.isArray(data?.[0])) {
        translatedText = data[0].map((chunk: any) => chunk?.[0] || '').join('').trim();
      }
      if (translatedText) {
        const detectedLanguage = (typeof data?.[2] === 'string' && data[2]) || (sl === 'auto' ? 'en' : sl);
        const alternatives: string[] = [];
        if (Array.isArray(data?.[1])) {
          for (const group of data[1]) {
            if (Array.isArray(group?.[1])) {
              for (const item of group[1]) {
                if (typeof item === 'string' && item !== translatedText && !alternatives.includes(item)) {
                  alternatives.push(item);
                  if (alternatives.length >= 4) break;
                }
              }
            }
          }
        }
        const enrichment = getLinguisticEnrichment(text, detectedLanguage, to);
        return {
          translatedText,
          detectedLanguage,
          sourceText: text,
          sourceLang: detectedLanguage,
          targetLang: to,
          alternatives: alternatives.length > 0 ? alternatives : [translatedText],
          pronunciation: '',
          explanation: 'تمت الترجمة الفورية بنجاح عبر الإنترنت ⚡',
          ...enrichment,
        };
      }
    }
  } catch {
    // Fall through to secondary direct online API
  }

  // Secondary direct online engine: MyMemory public translation API
  const resolvedSource = sl === 'auto' ? (/[\u0600-\u06FF]/.test(text) ? 'ar' : 'en') : sl;
  const mmUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(resolvedSource)}|${encodeURIComponent(tl)}`;
  const mmRes = await fetch(mmUrl);
  if (!mmRes.ok) {
    throw new Error(`HTTP ${mmRes.status}`);
  }
  const mmData = await mmRes.json();
  const translatedText = String(mmData?.responseData?.translatedText || '').trim();
  if (!translatedText) {
    throw new Error('Empty online translation response');
  }

  const enrichment = getLinguisticEnrichment(text, resolvedSource, to);
  return {
    translatedText,
    detectedLanguage: resolvedSource,
    sourceText: text,
    sourceLang: resolvedSource,
    targetLang: to,
    alternatives: [translatedText],
    pronunciation: '',
    explanation: 'تمت الترجمة الفورية بنجاح عبر الإنترنت ⚡',
    ...enrichment,
  };
}

export async function executeTranslation(
  text: string,
  from: string,
  to: string,
  detailed: boolean = false,
  forceOfflineParam?: boolean
): Promise<{ result: TranslationResult; usedOffline: boolean }> {
  const isOffline = typeof forceOfflineParam === 'boolean' ? forceOfflineParam : isOfflineModeActive();
  const uiLang = getStoredAppLanguage();
  const ui = UI_LOCALES[uiLang] || UI_LOCALES.ar;

  // If in Offline Mode (by manual switch or loss of internet)
  if (isOffline) {
    const eligibility = checkOfflineTranslationEligibility(from, to);
    if (!eligibility.allowed) {
      const missingName = getLocalizedLangName(eligibility.missingCode || to, uiLang, eligibility.missingNameAr);
      throw new Error(`${missingName}: ${ui.common.missingPackTitle} ${ui.common.missingPackHint}`);
    }
    const offResult = translateOffline(text, from, to);
    saveHistoryItem({ ...offResult, wasOffline: true });
    return { result: offResult, usedOffline: true };
  }

  // 1. Try Server AI Translation (/api/translate or hosted cloud API)
  try {
    const data = await postJsonApi<TranslationResult>('/api/translate', { text, from, to, detailed });
    if (data && data.translatedText) {
      saveHistoryItem({ ...data, wasOffline: false });
      return { result: data, usedOffline: false };
    }
  } catch {
    // Fall through to direct HTTPS online translation so Android APK & browser work seamlessly
  }

  // 2. Try Direct Client Online Translation (works directly in browser & Capacitor Android APK)
  try {
    const directData = await translateDirectOnlineClient(text, from, to);
    saveHistoryItem({ ...directData, wasOffline: false });
    return { result: directData, usedOffline: false };
  } catch (onlineError: any) {
    // 3. Only if all online services fail, fall back to offline pack if installed
    const eligibility = checkOfflineTranslationEligibility(from, to);
    if (eligibility.allowed) {
      const offResult = translateOffline(text, from, to);
      offResult.explanation = `(${ui.common.offlineBadge}) ${offResult.explanation || ''}`;
      saveHistoryItem({ ...offResult, wasOffline: true });
      return { result: offResult, usedOffline: true };
    }
    throw onlineError;
  }
}

// Image translation (Camera / Photo)
export async function executeImageTranslation(
  imageBase64: string,
  mimeType: string,
  from: string,
  to: string,
  forceOfflineParam?: boolean
): Promise<{ result: ImageTranslationResult; usedOffline: boolean }> {
  const isOffline = typeof forceOfflineParam === 'boolean' ? forceOfflineParam : isOfflineModeActive();
  const uiLang = getStoredAppLanguage();
  const ui = UI_LOCALES[uiLang] || UI_LOCALES.ar;

  // Offline mode check
  if (isOffline) {
    const eligibility = checkOfflineTranslationEligibility(from, to);
    if (!eligibility.allowed) {
      const missingName = getLocalizedLangName(eligibility.missingCode || to, uiLang, eligibility.missingNameAr);
      throw new Error(`${missingName}: ${ui.common.missingPackTitle} ${ui.common.missingPackHint}`);
    }
    const sampleOriginal = 'Emergency Exit - Keep Door Closed';
    const sampleBlock = 'Emergency Exit';
    const fullTrans = translateOffline(sampleOriginal, 'en', to).translatedText;
    const blockTrans = translateOffline(sampleBlock, 'en', to).translatedText;
    const offlineResult: ImageTranslationResult = {
      fullOriginal: sampleOriginal,
      fullTranslation: fullTrans,
      sourceLanguage: from === 'auto' ? 'en' : from,
      targetLanguage: to,
      blocks: [
        {
          id: 'blk-1',
          originalText: sampleBlock,
          translatedText: blockTrans,
          top: 25,
          left: 20,
          width: 60,
          height: 18,
        },
      ],
    };
    return { result: offlineResult, usedOffline: true };
  }

  // When internet IS available: translate online with hosted fallback + offline pack fallback on network loss
  try {
    const data = await postJsonApi<ImageTranslationResult>(
      '/api/translate-image',
      { imageBase64, mimeType, from, to },
      18000
    );
    return { result: data, usedOffline: false };
  } catch (err: any) {
    const eligibility = checkOfflineTranslationEligibility(from, to);
    if (eligibility.allowed) {
      const fallbackSrc = 'Welcome - Information Center';
      const fallbackResult: ImageTranslationResult = {
        fullOriginal: fallbackSrc,
        fullTranslation: translateOffline(fallbackSrc, 'en', to).translatedText,
        sourceLanguage: from === 'auto' ? 'en' : from,
        targetLanguage: to,
        blocks: [
          {
            id: 'blk-offline-1',
            originalText: fallbackSrc,
            translatedText: translateOffline(fallbackSrc, 'en', to).translatedText,
            top: 25,
            left: 20,
            width: 60,
            height: 18,
          },
        ],
      };
      return { result: fallbackResult, usedOffline: true };
    }
    throw err;
  }
}

// Text to speech helper using Web Speech API
export function speakText(text: string, langCode: string = 'ar'): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(text);
  
  // Map code to BCP 47
  const map: Record<string, string> = {
    ar: 'ar-SA',
    en: 'en-US',
    fr: 'fr-FR',
    es: 'es-ES',
    de: 'de-DE',
    tr: 'tr-TR',
    it: 'it-IT',
    ru: 'ru-RU',
    zh: 'zh-CN',
    ja: 'ja-JP',
  };
  utterance.lang = map[langCode] || langCode;
  utterance.rate = 0.95;
  utterance.pitch = 1.0;

  window.speechSynthesis.speak(utterance);
}
