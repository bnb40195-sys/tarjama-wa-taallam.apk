import React, { useState, useEffect, useRef } from 'react';
import { AppTab, Header } from './components/Header.tsx';
import { TextTranslator } from './components/TextTranslator.tsx';
import { CameraTranslator } from './components/CameraTranslator.tsx';
import { ScreenTranslatorSim } from './components/ScreenTranslatorSim.tsx';
import { GrammarHub } from './components/GrammarHub.tsx';
import { VocabLexiconHub } from './components/VocabLexiconHub.tsx';
import { OfflinePacksModal } from './components/OfflinePacksModal.tsx';
import { HistoryDrawer } from './components/HistoryDrawer.tsx';
import { SettingsModal } from './components/SettingsModal.tsx';
import { HelpModal } from './components/HelpModal.tsx';
import { AppFilesTranslator } from './components/AppFilesTranslator.tsx';
import { LockScreenWord } from './components/LockScreenWord.tsx';
import {
  AppNetworkMode,
  getAppNetworkMode,
  setAppNetworkMode,
  getForceOffline,
  setForceOffline,
} from './services/offlineEngine.ts';
import {
  AppLanguage,
  getStoredAppLanguage,
  setStoredAppLanguage,
  UI_LOCALES,
} from './services/appTranslations.ts';
import { I18nProvider } from './services/i18nContext.tsx';
import {
  getExternalBallStatus,
  isNativeAndroid,
  syncExternalBallConfig,
} from './services/systemFloatingBall.ts';
import { WifiOff } from 'lucide-react';

export default function App() {
  const [appLang, setAppLang] = useState<AppLanguage>(getStoredAppLanguage());
  const [networkMode, setNetworkMode] = useState<AppNetworkMode>(getAppNetworkMode());
  const [isBrowserOnline, setIsBrowserOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const isOffline = networkMode === 'offline' || !isBrowserOnline;
  const [activeTab, setActiveTab] = useState<AppTab>('text');
  const [packsModalOpen, setPacksModalOpen] = useState<boolean>(false);
  const [historyDrawerOpen, setHistoryDrawerOpen] = useState<boolean>(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState<boolean>(false);
  const [helpModalOpen, setHelpModalOpen] = useState<boolean>(false);

  // Monitor online / offline network events
  useEffect(() => {
    const handleOnline = () => {
      setIsBrowserOnline(true);
    };
    const handleOffline = () => {
      setIsBrowserOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const ballSyncReadyRef = useRef(!isNativeAndroid());

  useEffect(() => {
    const syncFromBall = () => {
      if (!isNativeAndroid()) return;
      getExternalBallStatus().then((st) => {
        ballSyncReadyRef.current = true;
        if (st.running && typeof st.forceOffline === 'boolean') {
          const nextMode: AppNetworkMode = st.forceOffline ? 'offline' : 'online';
          setNetworkMode((prev) => {
            if (prev !== nextMode) {
              setAppNetworkMode(nextMode);
              return nextMode;
            }
            return prev;
          });
        }
      });
    };
    syncFromBall();
    window.addEventListener('focus', syncFromBall);
    return () => window.removeEventListener('focus', syncFromBall);
  }, []);

  useEffect(() => {
    if (!ballSyncReadyRef.current) return;
    syncExternalBallConfig(appLang, isOffline);
  }, [appLang, isOffline]);

  const handleToggleMode = (newMode: AppNetworkMode) => {
    setNetworkMode(newMode);
    setAppNetworkMode(newMode);
  };

  const handleAppLangChange = (newLang: AppLanguage | 'default') => {
    const resolved = setStoredAppLanguage(newLang);
    setAppLang(resolved);
  };

  const t = UI_LOCALES[appLang] || UI_LOCALES.ar;

  return (
    <I18nProvider controlledLang={appLang} onChangeLang={handleAppLangChange}>
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col selection:bg-blue-600 selection:text-white">
        {/* Top App Header with Online / Offline Mode Switcher */}
        <Header
          forceOffline={isOffline}
          networkMode={networkMode}
          onToggleMode={handleToggleMode}
          isBrowserOnline={isBrowserOnline}
          onOpenHistory={() => setHistoryDrawerOpen(true)}
          onOpenSettings={() => setSettingsModalOpen(true)}
          onOpenHelp={() => setHelpModalOpen(true)}
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          appLang={appLang}
        />

        {/* Network Offline Notification when device has physically lost connection */}
        {!isBrowserOnline && (
          <div className="bg-amber-600 text-slate-950 px-4 py-2 text-xs font-bold flex items-center justify-center gap-2 animate-in fade-in">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>{t.common.offlineBannerLost}</span>
          </div>
        )}

        {/* Main Tab Content */}
        <main className="flex-1 pb-16">
          {activeTab === 'text' && (
            <TextTranslator
              forceOffline={isOffline}
              networkMode={networkMode}
              onToggleMode={handleToggleMode}
              onOpenPacksModal={() => setPacksModalOpen(true)}
            />
          )}

          {activeTab === 'camera' && (
            <CameraTranslator forceOffline={isOffline} />
          )}

          {activeTab === 'screen' && (
            <ScreenTranslatorSim forceOffline={isOffline} onToggleMode={handleToggleMode} />
          )}

          {activeTab === 'grammar' && (
            <GrammarHub />
          )}

          {activeTab === 'vocab' && (
            <VocabLexiconHub forceOffline={isOffline} />
          )}

          {activeTab === 'lockWord' && (
            <LockScreenWord
              forceOffline={isOffline}
              onBack={() => setActiveTab('text')}
            />
          )}

          {activeTab === 'appsFiles' && (
            <AppFilesTranslator
              forceOffline={isOffline}
              appLang={appLang}
              onAppLangChange={handleAppLangChange}
              onOpenPacksModal={() => setPacksModalOpen(true)}
            />
          )}

          {activeTab === 'packs' && (
            <OfflinePacksModal
              isStandaloneTab={true}
              forceOffline={isOffline}
              networkMode={networkMode}
              onToggleMode={handleToggleMode}
            />
          )}
        </main>

        {/* Offline Packs Modal */}
        <OfflinePacksModal
          isOpen={packsModalOpen}
          onClose={() => setPacksModalOpen(false)}
          forceOffline={isOffline}
          networkMode={networkMode}
          onToggleMode={handleToggleMode}
        />

        {/* History & Favorites Drawer */}
        <HistoryDrawer
          isOpen={historyDrawerOpen}
          onClose={() => setHistoryDrawerOpen(false)}
        />

        {/* Settings Modal */}
        <SettingsModal
          isOpen={settingsModalOpen}
          onClose={() => setSettingsModalOpen(false)}
          appLang={appLang}
          onAppLangChange={handleAppLangChange}
        />

        {/* Help & User Guide Modal */}
        <HelpModal
          isOpen={helpModalOpen}
          onClose={() => setHelpModalOpen(false)}
          onNavigateTab={(tab) => setActiveTab(tab)}
        />
      </div>
    </I18nProvider>
  );
}
