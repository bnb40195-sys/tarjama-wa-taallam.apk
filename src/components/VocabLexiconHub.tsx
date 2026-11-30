import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  CheckCircle2,
  Languages,
  Loader2,
  Search,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import {
  COMPREHENSIVE_LEXICON,
  LEXICON_CATEGORIES,
  LexiconEntry,
} from '../services/languageLexiconData.ts';
import { APP_LANGUAGES_META, AppLanguage } from '../services/appTranslations.ts';
import { executeTranslation, speakText } from '../services/translatorService.ts';
import { useI18n } from '../services/i18nContext.tsx';

interface VocabLexiconHubProps {
  forceOffline: boolean;
}

interface AnalyzedWordView {
  id: string;
  word: string;
  translation: string;
  pronunciation?: string;
  sourceLang: string;
  targetLang: string;
  partOfSpeech?: string;
  explanationPrimary: string;
  explanationSecondary?: string;
  synonymsSource: string[];
  synonymsTarget: string[];
  antonymsSource: string[];
  antonymsTarget: string[];
  examples: Array<{ source: string; translated: string }>;
  allTranslations?: Record<string, string>;
}

const buildAnalyzedFromLexicon = (
  entry: LexiconEntry,
  sourceLang: string,
  targetLang: string
): AnalyzedWordView => {
  const srcCode = sourceLang === 'auto' ? 'en' : sourceLang;
  const word = entry.translations[srcCode] || entry.translations.en || entry.translations.ar;
  const translation = entry.translations[targetLang] || entry.translations.ar || entry.translations.en;

  const synonymsSource = entry.synonyms?.[srcCode] || entry.synonyms?.en || [];
  const synonymsTarget = entry.synonyms?.[targetLang] || entry.synonyms?.ar || [];
  const antonymsSource = entry.antonyms?.[srcCode] || entry.antonyms?.en || [];
  const antonymsTarget = entry.antonyms?.[targetLang] || entry.antonyms?.ar || [];

  const explanationPrimary =
    targetLang === 'ar'
      ? entry.bilingualExplanation?.ar || entry.bilingualExplanation?.en || translation
      : entry.bilingualExplanation?.en || entry.bilingualExplanation?.ar || translation;
  const explanationSecondary =
    targetLang === 'ar' ? entry.bilingualExplanation?.en : entry.bilingualExplanation?.ar;

  const examples: Array<{ source: string; translated: string }> = [];
  if (entry.exampleSentence) {
    const exSrc =
      (entry.exampleSentence as Record<string, string | undefined>)[srcCode] ||
      entry.exampleSentence.en ||
      entry.exampleSentence.ar;
    const exTr =
      (entry.exampleSentence as Record<string, string | undefined>)[targetLang] ||
      entry.exampleSentence.ar ||
      entry.exampleSentence.en;
    if (exSrc || exTr) {
      examples.push({ source: exSrc, translated: exTr });
    }
  }

  return {
    id: entry.id,
    word,
    translation,
    pronunciation: entry.pronunciations?.[srcCode] || entry.pronunciations?.en,
    sourceLang: srcCode,
    targetLang,
    partOfSpeech: entry.bilingualExplanation?.grammar,
    explanationPrimary,
    explanationSecondary,
    synonymsSource,
    synonymsTarget,
    antonymsSource,
    antonymsTarget,
    examples,
    allTranslations: entry.translations,
  };
};

export const VocabLexiconHub: React.FC<VocabLexiconHubProps> = ({ forceOffline }) => {
  const { appLang, t, getLangName } = useI18n();
  const v = t.vocabTab;

  const [sourceLang, setSourceLang] = useState<string>(appLang === 'en' ? 'ar' : 'en');
  const [targetLang, setTargetLang] = useState<AppLanguage>(appLang);
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedEntryId, setSelectedEntryId] = useState<string>(COMPREHENSIVE_LEXICON[0].id);
  const [customAnalysis, setCustomAnalysis] = useState<AnalyzedWordView | null>(null);
  const [analyzing, setAnalyzing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredEntries = useMemo(() => {
    return COMPREHENSIVE_LEXICON.filter((entry) => {
      if (activeCategory !== 'all' && entry.category !== activeCategory) return false;
      if (!normalizedQuery) return true;

      const inTranslations = Object.values(entry.translations).some((val) =>
        val.toLowerCase().includes(normalizedQuery)
      );
      if (inTranslations) return true;

      const inSynonyms =
        entry.synonyms &&
        Object.values(entry.synonyms).some((arr) =>
          arr.some((s) => s.toLowerCase().includes(normalizedQuery))
        );
      if (inSynonyms) return true;

      const inAntonyms =
        entry.antonyms &&
        Object.values(entry.antonyms).some((arr) =>
          arr.some((a) => a.toLowerCase().includes(normalizedQuery))
        );
      if (inAntonyms) return true;

      return (
        Boolean(entry.bilingualExplanation?.ar.toLowerCase().includes(normalizedQuery)) ||
        Boolean(entry.bilingualExplanation?.en.toLowerCase().includes(normalizedQuery))
      );
    });
  }, [activeCategory, normalizedQuery]);

  const activeEntry = useMemo(() => {
    return (
      filteredEntries.find((e) => e.id === selectedEntryId) ||
      filteredEntries[0] ||
      COMPREHENSIVE_LEXICON[0]
    );
  }, [filteredEntries, selectedEntryId]);

  const activeWordView = useMemo<AnalyzedWordView>(() => {
    if (customAnalysis) return customAnalysis;
    return buildAnalyzedFromLexicon(activeEntry, sourceLang, targetLang);
  }, [customAnalysis, activeEntry, sourceLang, targetLang]);

  const handleSelectEntry = (entry: LexiconEntry) => {
    setCustomAnalysis(null);
    setSelectedEntryId(entry.id);
    setErrorMsg(null);
  };

  const handleAnalyzeWord = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;

    setErrorMsg(null);

    // First check exact match in local comprehensive lexicon
    const exactLocal = COMPREHENSIVE_LEXICON.find((entry) =>
      Object.values(entry.translations).some(
        (val) => val.toLowerCase() === q.toLowerCase()
      )
    );
    if (exactLocal) {
      setCustomAnalysis(null);
      setSelectedEntryId(exactLocal.id);
      return;
    }

    setAnalyzing(true);
    try {
      const effectiveSource = sourceLang === targetLang ? 'auto' : sourceLang;
      const { result } = await executeTranslation(
        q,
        effectiveSource,
        targetLang,
        true,
        forceOffline
      );

      const detectedSrc = result.detectedLanguage || (sourceLang === 'auto' ? 'en' : sourceLang);
      const expPrimary =
        result.bilingualExplanation?.targetLangExplanation ||
        result.explanation ||
        result.translatedText;
      const expSecondary = result.bilingualExplanation?.sourceLangExplanation || '';

      setCustomAnalysis({
        id: `custom-${Date.now()}`,
        word: q,
        translation: result.translatedText,
        pronunciation: result.pronunciation,
        sourceLang: detectedSrc,
        targetLang,
        partOfSpeech:
          result.bilingualExplanation?.grammaticalContext ||
          result.wordDetails?.[0]?.partOfSpeech ||
          '',
        explanationPrimary: expPrimary,
        explanationSecondary: expSecondary,
        synonymsSource: result.synonyms?.sourceLang || [],
        synonymsTarget: result.synonyms?.targetLang || result.alternatives || [],
        antonymsSource: result.antonyms?.sourceLang || [],
        antonymsTarget: result.antonyms?.targetLang || [],
        examples: result.exampleSentences || [],
      });
    } catch (err: any) {
      setErrorMsg(err?.message || v.emptyResult);
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSwapLangs = () => {
    if (sourceLang === 'auto') return;
    const prevSource = sourceLang as AppLanguage;
    setSourceLang(targetLang);
    setTargetLang(prevSource);
    setCustomAnalysis(null);
  };

  const isSourceRtl = activeWordView.sourceLang === 'ar';
  const isTargetRtl = activeWordView.targetLang === 'ar';

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
      {/* Top Banner & Search Analyzer */}
      <div className="bg-gradient-to-r from-slate-900 via-cyan-950/50 to-slate-900 border border-cyan-500/30 rounded-3xl p-5 sm:p-6 shadow-xl space-y-4">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5 flex-wrap">
              <span className="p-2 rounded-xl bg-cyan-600/20 text-cyan-400">
                <BookOpen className="w-5 h-5" />
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-white">{v.title}</h2>
              <span className="px-2.5 py-0.5 rounded-full bg-cyan-950 text-cyan-300 border border-cyan-800 text-xs font-bold">
                {v.badge}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-2xl">
              {v.subtitle}
            </p>
          </div>

          {/* Language Pair Selectors */}
          <div className="flex flex-wrap items-center gap-2 bg-slate-950/80 border border-slate-800 rounded-2xl p-2">
            <select
              value={sourceLang}
              onChange={(e) => {
                setSourceLang(e.target.value);
                setCustomAnalysis(null);
              }}
              aria-label={v.sourceLangLabel}
              className="bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs font-bold text-cyan-300 focus:outline-none focus:border-cyan-400"
            >
              <option value="auto">{t.common.autoDetect}</option>
              {APP_LANGUAGES_META.map((m) => (
                <option key={m.code} value={m.code}>
                  {m.flag} {getLangName(m.code, m.nativeName)}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleSwapLangs}
              disabled={sourceLang === 'auto'}
              className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-300 transition"
              title={t.common.swapLanguages}
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
            </button>

            <select
              value={targetLang}
              onChange={(e) => {
                setTargetLang(e.target.value as AppLanguage);
                setCustomAnalysis(null);
              }}
              aria-label={v.targetLangLabel}
              className="bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs font-bold text-emerald-300 focus:outline-none focus:border-emerald-400"
            >
              {APP_LANGUAGES_META.map((m) => (
                <option key={m.code} value={m.code}>
                  {m.flag} {getLangName(m.code, m.nativeName)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Word Search + Analyze Form */}
        <form onSubmit={handleAnalyzeWord} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (!e.target.value.trim()) setCustomAnalysis(null);
              }}
              placeholder={v.searchPlaceholder}
              className="w-full bg-slate-950/90 border border-slate-700 focus:border-cyan-400 rounded-2xl ps-10 pe-9 py-2.5 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none transition"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCustomAnalysis(null);
                  setErrorMsg(null);
                }}
                className="absolute top-1/2 -translate-y-1/2 end-3 text-slate-400 hover:text-white transition"
                title={t.common.clear}
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={!searchQuery.trim() || analyzing}
            className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-cyan-600 to-emerald-600 hover:from-cyan-500 hover:to-emerald-500 disabled:opacity-50 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg transition shrink-0"
          >
            {analyzing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{v.analyzingBtn}</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>{v.analyzeBtn}</span>
              </>
            )}
          </button>
        </form>

        {errorMsg && (
          <div className="p-3 rounded-2xl bg-amber-950/60 border border-amber-700/50 text-amber-200 text-xs font-bold">
            {errorMsg}
          </div>
        )}

        {/* Categories Bar */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/80">
          {LEXICON_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setActiveCategory(cat.id);
                setCustomAnalysis(null);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                activeCategory === cat.id
                  ? 'bg-cyan-600 text-white shadow-md'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <span>{cat.icon}</span>
              <span>{cat.nameAr}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Master-Detail Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Words Sidebar */}
        <div className="lg:col-span-4 bg-slate-900 border border-slate-800 rounded-3xl p-4 shadow-xl space-y-2.5">
          <h4 className="font-bold text-xs text-slate-400 pb-2 border-b border-slate-800 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-cyan-400" />
              <span>{v.wordsListTitle}</span>
            </span>
            <span className="text-[11px] font-mono text-cyan-400">{filteredEntries.length}</span>
          </h4>

          {filteredEntries.length === 0 ? (
            <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 text-center space-y-2">
              <p className="text-xs text-slate-400 leading-relaxed">{v.emptyResult}</p>
            </div>
          ) : (
            <div className="space-y-2 max-h-[560px] overflow-y-auto pe-1">
              {filteredEntries.map((entry) => {
                const srcCode = sourceLang === 'auto' ? 'en' : sourceLang;
                const displayWord =
                  entry.translations[srcCode] || entry.translations.en || entry.translations.ar;
                const displayMeaning =
                  entry.translations[targetLang] || entry.translations.ar || entry.translations.en;
                const isSelected = !customAnalysis && activeEntry.id === entry.id;
                const synCount =
                  (entry.synonyms?.[srcCode]?.length || 0) +
                  (entry.synonyms?.[targetLang]?.length || 0);
                const antCount =
                  (entry.antonyms?.[srcCode]?.length || 0) +
                  (entry.antonyms?.[targetLang]?.length || 0);

                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => handleSelectEntry(entry)}
                    className={`w-full text-start p-3 rounded-2xl border transition text-xs space-y-1.5 block ${
                      isSelected
                        ? 'bg-cyan-950/60 border-cyan-500/60 text-cyan-100 ring-1 ring-cyan-400 shadow-md'
                        : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:bg-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white text-sm truncate">{displayWord}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-emerald-300 font-bold shrink-0">
                        {displayMeaning}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
                      <span className="truncate">{entry.bilingualExplanation?.grammar || entry.type}</span>
                      {(synCount > 0 || antCount > 0) && (
                        <span className="shrink-0 font-mono text-cyan-400">
                          +{synCount} / ⇄{antCount}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Selected / Analyzed Word Breakdown Panel */}
        <div className="lg:col-span-8 bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xl space-y-5">
          {/* Header Row */}
          <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-800">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h3
                  dir={isSourceRtl ? 'rtl' : 'ltr'}
                  className="font-black text-2xl sm:text-3xl text-white"
                >
                  {activeWordView.word}
                </h3>
                <button
                  type="button"
                  onClick={() => speakText(activeWordView.word, activeWordView.sourceLang)}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 transition"
                  title={t.common.listen}
                >
                  <Volume2 className="w-4 h-4" />
                </button>
                {activeWordView.pronunciation && (
                  <span className="text-xs font-mono text-slate-400">
                    /{activeWordView.pronunciation}/
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <span
                  dir={isTargetRtl ? 'rtl' : 'ltr'}
                  className="px-3 py-1 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-200 font-bold text-sm"
                >
                  {activeWordView.translation}
                </span>
                <button
                  type="button"
                  onClick={() => speakText(activeWordView.translation, activeWordView.targetLang)}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 transition"
                  title={t.common.listen}
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {activeWordView.partOfSpeech && (
              <div className="px-3 py-1.5 rounded-xl bg-slate-950 border border-indigo-500/35 text-indigo-200 text-xs font-bold">
                {v.partOfSpeechLabel}: {activeWordView.partOfSpeech}
              </div>
            )}
          </div>

          {/* 1. Detailed Explanation */}
          <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-2">
            <h4 className="font-bold text-xs text-cyan-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-cyan-400" />
              <span>{v.explanationHeading}</span>
            </h4>
            <p className="text-xs sm:text-sm text-slate-100 leading-relaxed">
              {activeWordView.explanationPrimary}
            </p>
            {activeWordView.explanationSecondary && (
              <p className="text-xs text-slate-400 leading-relaxed pt-1 border-t border-slate-800/80">
                {activeWordView.explanationSecondary}
              </p>
            )}
          </div>

          {/* 2. Synonyms (المفردات) & Antonyms (الأضداد) Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Synonyms / Vocabulary */}
            <div className="p-4 rounded-2xl bg-emerald-950/30 border border-emerald-700/45 space-y-3">
              <h4 className="font-bold text-xs text-emerald-300 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-emerald-400" />
                <span>{v.synonymsHeading}</span>
              </h4>

              {activeWordView.synonymsSource.length === 0 &&
              activeWordView.synonymsTarget.length === 0 ? (
                <p className="text-xs text-slate-400">{v.noDataHint}</p>
              ) : (
                <div className="space-y-2.5">
                  {activeWordView.synonymsSource.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {activeWordView.synonymsSource.map((syn, idx) => (
                        <button
                          key={`ss-${idx}`}
                          type="button"
                          onClick={() => speakText(syn, activeWordView.sourceLang)}
                          className="px-2.5 py-1 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/35 text-xs font-bold text-emerald-100 flex items-center gap-1 transition"
                          title={t.common.listen}
                        >
                          <span>{syn}</span>
                          <Volume2 className="w-3 h-3 opacity-70" />
                        </button>
                      ))}
                    </div>
                  )}

                  {activeWordView.synonymsTarget.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-2 border-t border-emerald-800/40">
                      {activeWordView.synonymsTarget.map((syn, idx) => (
                        <button
                          key={`st-${idx}`}
                          type="button"
                          onClick={() => speakText(syn, activeWordView.targetLang)}
                          className="px-2.5 py-1 rounded-xl bg-slate-950/70 hover:bg-slate-800 border border-emerald-600/35 text-xs font-semibold text-emerald-200 flex items-center gap-1 transition"
                          title={t.common.listen}
                        >
                          <span>{syn}</span>
                          <Volume2 className="w-3 h-3 opacity-70" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Antonyms / Opposites */}
            <div className="p-4 rounded-2xl bg-amber-950/30 border border-amber-700/45 space-y-3">
              <h4 className="font-bold text-xs text-amber-300 flex items-center gap-1.5">
                <ArrowLeftRight className="w-4 h-4 text-amber-400" />
                <span>{v.antonymsHeading}</span>
              </h4>

              {activeWordView.antonymsSource.length === 0 &&
              activeWordView.antonymsTarget.length === 0 ? (
                <p className="text-xs text-slate-400">{v.noDataHint}</p>
              ) : (
                <div className="space-y-2.5">
                  {activeWordView.antonymsSource.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {activeWordView.antonymsSource.map((ant, idx) => (
                        <button
                          key={`as-${idx}`}
                          type="button"
                          onClick={() => speakText(ant, activeWordView.sourceLang)}
                          className="px-2.5 py-1 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/35 text-xs font-bold text-amber-100 flex items-center gap-1 transition"
                          title={t.common.listen}
                        >
                          <span>{ant}</span>
                          <Volume2 className="w-3 h-3 opacity-70" />
                        </button>
                      ))}
                    </div>
                  )}

                  {activeWordView.antonymsTarget.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-2 border-t border-amber-800/40">
                      {activeWordView.antonymsTarget.map((ant, idx) => (
                        <button
                          key={`at-${idx}`}
                          type="button"
                          onClick={() => speakText(ant, activeWordView.targetLang)}
                          className="px-2.5 py-1 rounded-xl bg-slate-950/70 hover:bg-slate-800 border border-amber-600/35 text-xs font-semibold text-amber-200 flex items-center gap-1 transition"
                          title={t.common.listen}
                        >
                          <span>{ant}</span>
                          <Volume2 className="w-3 h-3 opacity-70" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* 3. Examples */}
          {activeWordView.examples.length > 0 && (
            <div className="space-y-2.5">
              <h4 className="font-bold text-xs text-slate-400 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-cyan-400" />
                <span>{v.examplesHeading}</span>
              </h4>
              <div className="space-y-2">
                {activeWordView.examples.map((ex, i) => (
                  <div
                    key={i}
                    className="p-3.5 rounded-2xl bg-slate-950/80 border border-slate-800 flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <p dir={isSourceRtl ? 'rtl' : 'ltr'} className="font-bold text-cyan-300 text-sm">
                        {ex.source}
                      </p>
                      <p dir={isTargetRtl ? 'rtl' : 'ltr'} className="text-slate-300 font-medium">
                        {ex.translated}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => speakText(ex.source, activeWordView.sourceLang)}
                      className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-cyan-400 transition shrink-0"
                      title={t.common.listen}
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 4. Across All 10 Languages */}
          {activeWordView.allTranslations && (
            <div className="space-y-2.5 pt-3 border-t border-slate-800">
              <h4 className="font-bold text-xs text-slate-400 flex items-center gap-1.5">
                <Languages className="w-4 h-4 text-indigo-400" />
                <span>{v.allLangsHeading}</span>
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
                {APP_LANGUAGES_META.map((langMeta) => {
                  const val = activeWordView.allTranslations?.[langMeta.code];
                  if (!val) return null;
                  return (
                    <button
                      key={langMeta.code}
                      type="button"
                      onClick={() => speakText(val, langMeta.code)}
                      className="p-2.5 rounded-xl bg-slate-950/70 hover:bg-slate-800 border border-slate-800 text-start space-y-1 transition group"
                      title={t.common.listen}
                    >
                      <div className="flex items-center justify-between text-[10px] text-slate-400">
                        <span>
                          {langMeta.flag} {getLangName(langMeta.code, langMeta.nativeName)}
                        </span>
                        <Volume2 className="w-3 h-3 text-cyan-400 opacity-60 group-hover:opacity-100" />
                      </div>
                      <p
                        dir={langMeta.dir}
                        className="text-xs font-bold text-white truncate"
                      >
                        {val}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
