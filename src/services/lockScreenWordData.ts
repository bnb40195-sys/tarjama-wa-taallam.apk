import { Capacitor, registerPlugin } from '@capacitor/core';

export type LockWordLanguage =
  | 'all'
  | 'ar'
  | 'en'
  | 'fr'
  | 'es'
  | 'de'
  | 'tr'
  | 'it'
  | 'ru'
  | 'zh'
  | 'ja';

export type LockCardLang = 'ar' | 'en' | 'fr' | 'es' | 'de' | 'tr' | 'it' | 'ru' | 'zh' | 'ja';

export interface LockScreenWordItem {
  id: string;
  word: string;
  phonetic: string;
  meaningAr: string;
  explanationAr: string;
  synonyms: string[];
  antonym: string;
  example: string;
  highlightWord: string;
  exampleAr: string;
  lang: LockCardLang;
  partOfSpeech: string;
}

export interface LockScreenTheme {
  id: string;
  nameAr: string;
  nameEn: string;
  artwork: 'aurora' | 'peaks' | 'waves' | 'dunes' | 'minimal';
  bgGradient: string;
  accentGlow: string;
  shapeColor1: string;
  shapeColor2: string;
  highlightColor: string;
}

export const LOCK_WORD_THEMES: LockScreenTheme[] = [
  {
    id: 'aurora-night',
    nameAr: 'الشفق الليلي',
    nameEn: 'Aurora Night',
    artwork: 'aurora',
    bgGradient: 'linear-gradient(160deg, #071b2e 0%, #092230 48%, #040d18 100%)',
    accentGlow: 'rgba(34, 211, 238, 0.22)',
    shapeColor1: '#0e7490',
    shapeColor2: '#10b981',
    highlightColor: '#38bdf8',
  },
  {
    id: 'twilight-peaks',
    nameAr: 'قمم الجبال الهادئة',
    nameEn: 'Twilight Peaks',
    artwork: 'peaks',
    bgGradient: 'linear-gradient(160deg, #131b3a 0%, #0e172c 50%, #050814 100%)',
    accentGlow: 'rgba(99, 102, 241, 0.24)',
    shapeColor1: '#1e2952',
    shapeColor2: '#312e81',
    highlightColor: '#67e8f9',
  },
  {
    id: 'ocean-waves',
    nameAr: 'أمواج المحيط',
    nameEn: 'Ocean Waves',
    artwork: 'waves',
    bgGradient: 'linear-gradient(160deg, #06283d 0%, #081c2e 55%, #020b14 100%)',
    accentGlow: 'rgba(45, 212, 191, 0.2)',
    shapeColor1: '#0f4c5c',
    shapeColor2: '#155e75',
    highlightColor: '#2dd4bf',
  },
  {
    id: 'golden-dunes',
    nameAr: 'كثبان الصحراء الذهبية',
    nameEn: 'Golden Dunes',
    artwork: 'dunes',
    bgGradient: 'linear-gradient(160deg, #271b0e 0%, #19120b 52%, #0a0704 100%)',
    accentGlow: 'rgba(251, 191, 36, 0.18)',
    shapeColor1: '#5c3d1e',
    shapeColor2: '#785124',
    highlightColor: '#fbbf24',
  },
  {
    id: 'slate-minimal',
    nameAr: 'داكن أنيق',
    nameEn: 'Clean Dark Slate',
    artwork: 'minimal',
    bgGradient: 'linear-gradient(160deg, #0f172a 0%, #090e1a 55%, #020617 100%)',
    accentGlow: 'rgba(16, 185, 129, 0.18)',
    shapeColor1: '#1e293b',
    shapeColor2: '#0f766e',
    highlightColor: '#34d399',
  },
];

export const LOCK_SCREEN_WORDS: LockScreenWordItem[] = [
  {
    id: 'en-serene',
    word: 'Serene',
    phonetic: '/səˈriːn/',
    meaningAr: 'هادئ / صافي البال',
    explanationAr: 'صفة تعبّر عن الهدوء العميق والسكينة الخالية من القلق أو الاضطراب.',
    synonyms: ['Calm', 'Peaceful', 'Tranquil'],
    antonym: 'Anxious / Chaotic (قلق / مضطرب)',
    example: 'The mountain lake looked serene under the morning mist.',
    highlightWord: 'serene',
    exampleAr: 'بدت بحيرة الجبل هادئةً تحت ضباب الصباح.',
    lang: 'en',
    partOfSpeech: 'adjective',
  },
  {
    id: 'en-horizon',
    word: 'Horizon',
    phonetic: '/həˈraɪ.zən/',
    meaningAr: 'الأُفُق',
    explanationAr: 'الخط الظاهري الذي تلتقي عنده السماء بالأرض أو البحر، ويُستعمل مجازياً لحدود الفكر والطموح.',
    synonyms: ['Skyline', 'Vista', 'Outlook'],
    antonym: 'Foreground / Core (المقدمة / العمق)',
    example: 'Golden light appeared along the distant horizon at dawn.',
    highlightWord: 'horizon',
    exampleAr: 'ظهر الضوء الذهبي على امتداد الأفق البعيد عند الفجر.',
    lang: 'en',
    partOfSpeech: 'noun',
  },
  {
    id: 'en-resilience',
    word: 'Resilience',
    phonetic: '/rɪˈzɪl.i.əns/',
    meaningAr: 'المرونة والصمود',
    explanationAr: 'القدرة على التكيّف مع الصعوبات والتعافي السريع بعد الأزمات أو التحديات.',
    synonyms: ['Strength', 'Adaptability', 'Endurance'],
    antonym: 'Fragility / Weakness (هشاشة / ضعف)',
    example: 'True resilience helps us rise stronger after every challenge.',
    highlightWord: 'resilience',
    exampleAr: 'الصمود الحقيقي يساعدنا على النهوض أقوى بعد كل تحدٍ.',
    lang: 'en',
    partOfSpeech: 'noun',
  },
  {
    id: 'en-gratitude',
    word: 'Gratitude',
    phonetic: '/ˈɡræt.ɪ.tjuːd/',
    meaningAr: 'الامتنان والشكر',
    explanationAr: 'شعور التقدير والاعتراف بالفضل والنعم وتقديم الشكر للآخرين.',
    synonyms: ['Thankfulness', 'Appreciation', 'Recognition'],
    antonym: 'Ingratitude (جحود / نكران)',
    example: 'Starting the day with gratitude brings peace to the heart.',
    highlightWord: 'gratitude',
    exampleAr: 'بدء اليوم بالامتنان يجلب السكينة للقلب.',
    lang: 'en',
    partOfSpeech: 'noun',
  },
  {
    id: 'en-wisdom',
    word: 'Wisdom',
    phonetic: '/ˈwɪz.dəm/',
    meaningAr: 'الحِكْمَة',
    explanationAr: 'حسن التقدير واستخدام الخبرة والمعرفة في اتخاذ القرارات الصائبة.',
    synonyms: ['Insight', 'Prudence', 'Sagacity'],
    antonym: 'Folly / Ignorance (حماقة / جهل)',
    example: 'Listening carefully is the first step toward lasting wisdom.',
    highlightWord: 'wisdom',
    exampleAr: 'الاستماع الجيد هو الخطوة الأولى نحو الحكمة الراسخة.',
    lang: 'en',
    partOfSpeech: 'noun',
  },
  {
    id: 'en-generous',
    word: 'Generous',
    phonetic: '/ˈdʒen.ə.rəs/',
    meaningAr: 'كريم / سخيّ',
    explanationAr: 'وصف للشخص الذي يعطي بسخاء من ماله أو وقته أو لطفه دون انتظار مقابل.',
    synonyms: ['Charitable', 'Benevolent', 'Giving'],
    antonym: 'Stingy / Selfish (بخيل / أناني)',
    example: 'She was generous enough to share her notes with everyone.',
    highlightWord: 'generous',
    exampleAr: 'كانت كريمة بما يكفي لمشاركة ملاحظاتها مع الجميع.',
    lang: 'en',
    partOfSpeech: 'adjective',
  },
  {
    id: 'ar-sakinah',
    word: 'سَكِينَة',
    phonetic: '/sa.kiː.nah/',
    meaningAr: 'طمأنينة وهدوء النفس',
    explanationAr: 'حالة من الاستقرار النفسي والهدوء الداخلي يطمئن فيها القلب وتزول المخاوف.',
    synonyms: ['طمأنينة', 'وقار', 'هدوء', 'استقرار'],
    antonym: 'اضطراب / قلق / جزع',
    example: 'يَشعُرُ القَارئُ بِالسَّكِينَةِ في الصَّباحِ البَاكِر.',
    highlightWord: 'بِالسَّكِينَةِ',
    exampleAr: 'The reader feels deep serenity in the early morning.',
    lang: 'ar',
    partOfSpeech: 'اسم',
  },
  {
    id: 'ar-azimah',
    word: 'عَزِيمَة',
    phonetic: '/ʕa.ziː.mah/',
    meaningAr: 'إرادة قوية وإصرار',
    explanationAr: 'عقد النية الصادقة والثبات على الهدف وعدم التراجع أمام العقبات.',
    synonyms: ['إصرار', 'إرادة', 'حزم', 'ثبات'],
    antonym: 'تخاذل / تردد / فتور',
    example: 'بِالعَزِيمَةِ وَالصَّبْرِ نُحَقِّقُ أَهْدَافَنَا.',
    highlightWord: 'بِالعَزِيمَةِ',
    exampleAr: 'With determination and patience we achieve our goals.',
    lang: 'ar',
    partOfSpeech: 'اسم',
  },
  {
    id: 'ar-ufuq',
    word: 'أُفُق',
    phonetic: '/ʔu.fuq/',
    meaningAr: 'خط التقاء السماء بالأرض / نظرة واسعة',
    explanationAr: 'المدى البعيد الذي يظهر للعين أو سعة الرؤية والتفكير المستقبلي.',
    synonyms: ['مدى', 'محيط', 'آفاق', 'ناحية'],
    antonym: 'انغلاق / ضيق / محدودية',
    example: 'تَطَلَّعَ المُسَافِرُ إلى الأُفُقِ البَعِيدِ عِنْدَ الشُّرُوق.',
    highlightWord: 'الأُفُقِ',
    exampleAr: 'The traveler looked toward the distant horizon at sunrise.',
    lang: 'ar',
    partOfSpeech: 'اسم',
  },
  {
    id: 'fr-lumiere',
    word: 'Lumière',
    phonetic: '/ly.mjɛʁ/',
    meaningAr: 'الضوء / النور',
    explanationAr: 'الإشعاع الذي يبدد الظلام ويجعل الأشياء مرئية، ويُستعمل أيضاً بمعنى المعرفة والوضوح.',
    synonyms: ['Clarté', 'Éclat', 'Lueur'],
    antonym: 'Obscurité / Ombre (ظلام / عتمة)',
    example: 'La lumière du matin illumine toute la ville.',
    highlightWord: 'lumière',
    exampleAr: 'ضوء الصباح ينير المدينة بأكملها.',
    lang: 'fr',
    partOfSpeech: 'nom féminin',
  },
  {
    id: 'fr-espoir',
    word: 'Espoir',
    phonetic: '/ɛs.pwaʁ/',
    meaningAr: 'الأَمَل',
    explanationAr: 'شعور داخلي إيجابي بانتظار حدوث أمر حسن أو تحسن الظروف في المستقبل.',
    synonyms: ['Espérance', 'Confiance', 'Optimisme'],
    antonym: 'Désespoir (اليأس)',
    example: 'Chaque nouveau jour apporte un nouvel espoir.',
    highlightWord: 'espoir',
    exampleAr: 'كل يوم جديد يحمل أملاً جديداً.',
    lang: 'fr',
    partOfSpeech: 'nom masculin',
  },
  {
    id: 'es-amanecer',
    word: 'Amanecer',
    phonetic: '/a.ma.neˈθeɾ/',
    meaningAr: 'الفَجْر / شروق الشمس',
    explanationAr: 'بداية طلوع النهار وظهور الضوء الأول في السماء قبل الشروق الكامل.',
    synonyms: ['Alba', 'Aurora', 'Madrugada'],
    antonym: 'Anochecer / Ocaso (الغروب / حلول الليل)',
    example: 'El amanecer sobre las montañas fue inolvidable.',
    highlightWord: 'amanecer',
    exampleAr: 'كان شروق الشمس فوق الجبال لا يُنسى.',
    lang: 'es',
    partOfSpeech: 'sustantivo',
  },
  {
    id: 'es-brisa',
    word: 'Brisa',
    phonetic: '/ˈbɾi.sa/',
    meaningAr: 'نسيم عليل',
    explanationAr: 'رياح خفيفة لطيفة ومنعشة تهب بهدوء خاصة قرب البحر أو في المساء.',
    synonyms: ['Airecillo', 'Soplo', 'Céfiro'],
    antonym: 'Vendaval / Tormenta (عاصفة / ريح عاتية)',
    example: 'La brisa del mar refresca las tardes de verano.',
    highlightWord: 'brisa',
    exampleAr: 'نسيم البحر ينعش أمسيات الصيف.',
    lang: 'es',
    partOfSpeech: 'sustantivo',
  },
  {
    id: 'de-hoffnung',
    word: 'Hoffnung',
    phonetic: '/ˈhɔf.nʊŋ/',
    meaningAr: 'الأمل والرجاء',
    explanationAr: 'التوقّع الواثق بتحقق الخير وتجاوز الصعاب في الأيام القادمة.',
    synonyms: ['Zuversicht', 'Erwartung', 'Vertrauen'],
    antonym: 'Verzweiflung / Hoffnungslosigkeit (اليأس / القنوط)',
    example: 'Mit Geduld und Hoffnung erreicht man jedes Ziel.',
    highlightWord: 'Hoffnung',
    exampleAr: 'بالصبر والأمل يصل الإنسان إلى كل هدف.',
    lang: 'de',
    partOfSpeech: 'Nomen',
  },
  {
    id: 'de-freiheit',
    word: 'Freiheit',
    phonetic: '/ˈfʁaɪ̯.haɪ̯t/',
    meaningAr: 'الحرية',
    explanationAr: 'القدرة على الاختيار والتصرف باستقلالية ومسؤولية دون قيود قسرية.',
    synonyms: ['Unabhängigkeit', 'Selbstbestimmung', 'Autonomie'],
    antonym: 'Gefangenschaft / Zwang (الأسر / الإكراه)',
    example: 'Wissen schenkt dem Geist echte Freiheit.',
    highlightWord: 'Freiheit',
    exampleAr: 'المعرفة تمنح العقل حريةً حقيقية.',
    lang: 'de',
    partOfSpeech: 'Nomen',
  },
  {
    id: 'tr-gunes',
    word: 'Güneş',
    phonetic: '/ɟyˈneʃ/',
    meaningAr: 'الشمس',
    explanationAr: 'النجم المضيء الذي يمدّ الأرض بالضوء والدفء والحياة، ويرمز للوضوح والإشراق.',
    synonyms: ['Gün ışığı', 'Şems', 'Aydınlık'],
    antonym: 'Karanlık / Gece (الظلام / الليل)',
    example: 'Sabah güneşi gökyüzünde parlıyor.',
    highlightWord: 'güneşi',
    exampleAr: 'تشرق شمس الصباح في السماء.',
    lang: 'tr',
    partOfSpeech: 'isim',
  },
  {
    id: 'tr-umut',
    word: 'Umut',
    phonetic: '/uˈmut/',
    meaningAr: 'الأَمَل',
    explanationAr: 'التفاؤل والإيمان بإمكانية حدوث نتائج إيجابية في المستقبل.',
    synonyms: ['Ümit', 'Beklenti', 'İyimserlik'],
    antonym: 'Umutsuzluk / Çaresizlik (اليأس)',
    example: 'Her yeni başlangıç kalbe umut verir.',
    highlightWord: 'umut',
    exampleAr: 'كل بداية جديدة تمنح القلب أملاً.',
    lang: 'tr',
    partOfSpeech: 'isim',
  },
  {
    id: 'it-sereno',
    word: 'Sereno',
    phonetic: '/seˈre.no/',
    meaningAr: 'هادئ وصافٍ',
    explanationAr: 'تُستخدم لوصف السماء الصافية الخالية من الغيوم، وكذلك للنفس الهادئة المطمئنة.',
    synonyms: ['Tranquillo', 'Calmo', 'Limpido'],
    antonym: 'Agitato / Nuvoloso (مضطرب / غائم)',
    example: 'Il cielo di primavera è oggi molto sereno.',
    highlightWord: 'sereno',
    exampleAr: 'سماء الربيع صافية جداً اليوم.',
    lang: 'it',
    partOfSpeech: 'aggettivo',
  },
  {
    id: 'ru-mir',
    word: 'Мир',
    phonetic: '/mʲir/',
    meaningAr: 'السلام / العالم',
    explanationAr: 'كلمة روسية جامعة تعني السلم والوئام غياب الحرب، كما تعني الكون والعالم أجمع.',
    synonyms: ['Покой', 'Согласие', 'Вселенная'],
    antonym: 'Война / Вражда (الحرب / العداوة)',
    example: 'Мир начинается с доброго слова.',
    highlightWord: 'Мир',
    exampleAr: 'السلام يبدأ بكلمة طيبة.',
    lang: 'ru',
    partOfSpeech: 'сущ.',
  },
  {
    id: 'zh-xiwang',
    word: '希望 (Xīwàng)',
    phonetic: '/ɕí.wâŋ/',
    meaningAr: 'الأمل / التمني',
    explanationAr: 'التطلع بروح متفائلة إلى المستقبل أو الرغبة الصادقة في تحقق أمر جميل.',
    synonyms: ['期盼', '愿望', '憧憬'],
    antonym: '绝望 (Juéwàng - اليأس)',
    example: '每天的学习都带来新的希望。',
    highlightWord: '希望',
    exampleAr: 'التعلّم كل يوم يجلب أملاً جديداً.',
    lang: 'zh',
    partOfSpeech: '名词',
  },
  {
    id: 'ja-kibou',
    word: '希望 (Kibō)',
    phonetic: '/ki.boː/',
    meaningAr: 'الأمل والتطلّع',
    explanationAr: 'تعني التفاؤل والرجاء في تحقيق الأماني والطموحات المستقبلية.',
    synonyms: ['望み', '期待', '願い'],
    antonym: '絶望 (Zetsubō - اليأس)',
    example: '新しい朝はいつも希望をもたらします。',
    highlightWord: '希望',
    exampleAr: 'الصباح الجديد يجلب دائماً الأمل.',
    lang: 'ja',
    partOfSpeech: '名詞',
  },
];

const KEY_ENABLED = 'tarjuman_lock_word_enabled';
const KEY_LANG = 'tarjuman_lock_word_lang';
const KEY_FAVS = 'tarjuman_lock_word_favs';
const KEY_INDEX = 'tarjuman_lock_word_index';
const KEY_THEME = 'tarjuman_lock_word_theme';
const KEY_CUSTOM_BG = 'tarjuman_lock_word_custom_bg';

export function getLockWordEnabled(): boolean {
  try {
    return localStorage.getItem(KEY_ENABLED) === '1';
  } catch {
    return false;
  }
}

export function setLockWordEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(KEY_ENABLED, enabled ? '1' : '0');
  } catch {
    // ignore
  }
}

export function getLockWordLang(): LockWordLanguage {
  try {
    const val = localStorage.getItem(KEY_LANG);
    if (
      val === 'all' ||
      val === 'ar' ||
      val === 'en' ||
      val === 'fr' ||
      val === 'es' ||
      val === 'de' ||
      val === 'tr' ||
      val === 'it' ||
      val === 'ru' ||
      val === 'zh' ||
      val === 'ja'
    ) {
      return val;
    }
  } catch {
    // ignore
  }
  return 'en';
}

export function setLockWordLang(lang: LockWordLanguage): void {
  try {
    localStorage.setItem(KEY_LANG, lang);
  } catch {
    // ignore
  }
}

export function getLockWordFavorites(): string[] {
  try {
    const raw = localStorage.getItem(KEY_FAVS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveLockWordFavorites(ids: string[]): void {
  try {
    localStorage.setItem(KEY_FAVS, JSON.stringify(ids));
  } catch {
    // ignore
  }
}

export function getLockWordIndex(): number {
  try {
    const n = parseInt(localStorage.getItem(KEY_INDEX) || '0', 10);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  } catch {
    return 0;
  }
}

export function setLockWordIndex(idx: number): void {
  try {
    localStorage.setItem(KEY_INDEX, String(idx));
  } catch {
    // ignore
  }
}

export function getLockWordThemeIndex(): number {
  try {
    const n = parseInt(localStorage.getItem(KEY_THEME) || '0', 10);
    return Number.isFinite(n) && n >= 0 ? n % LOCK_WORD_THEMES.length : 0;
  } catch {
    return 0;
  }
}

export function setLockWordThemeIndex(idx: number): void {
  try {
    localStorage.setItem(KEY_THEME, String(idx % LOCK_WORD_THEMES.length));
  } catch {
    // ignore
  }
}

export function getCustomLockWallpaper(): string | null {
  try {
    return localStorage.getItem(KEY_CUSTOM_BG);
  } catch {
    return null;
  }
}

export function setCustomLockWallpaper(dataUrl: string | null): void {
  try {
    if (dataUrl) {
      localStorage.setItem(KEY_CUSTOM_BG, dataUrl);
    } else {
      localStorage.removeItem(KEY_CUSTOM_BG);
    }
  } catch {
    // ignore storage quota
  }
}

// Native Android Capacitor Plugin for Lock Screen Word (Words + Explanations + Synonyms + Antonym)
interface LockScreenWordPlugin {
  enableLockWord(options: {
    lang: string;
    themeIndex?: number;
    wordJson?: string;
  }): Promise<{
    enabled: boolean;
    needsPermission?: boolean;
    running: boolean;
  }>;
  updateConfig(options: {
    lang: string;
    themeIndex?: number;
  }): Promise<{ updated: boolean }>;
  disableLockWord(): Promise<{ enabled: boolean; running: boolean }>;
  getStatus(): Promise<{
    enabled: boolean;
    permissionGranted: boolean;
    running: boolean;
  }>;
  requestOverlayPermission(): Promise<{ granted: boolean }>;
}

const LockScreenWordNative = registerPlugin<LockScreenWordPlugin>('LockScreenWord');

export function isNativeAndroidPlatform(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function enableNativeLockWord(
  lang: string,
  themeIndex: number,
  word?: LockScreenWordItem
): Promise<{ enabled: boolean; needsPermission?: boolean; running: boolean }> {
  if (!isNativeAndroidPlatform()) {
    return { enabled: true, running: false };
  }
  try {
    const status = await LockScreenWordNative.getStatus();
    if (!status.permissionGranted) {
      const perm = await LockScreenWordNative.requestOverlayPermission();
      if (!perm.granted) {
        return {
          enabled: false,
          needsPermission: true,
          running: false,
        };
      }
    }
    return await LockScreenWordNative.enableLockWord({
      lang,
      themeIndex,
      wordJson: word ? JSON.stringify(word) : undefined,
    });
  } catch {
    return { enabled: false, running: false };
  }
}

export async function syncNativeLockWordConfig(
  lang: string,
  themeIndex: number
): Promise<void> {
  if (!isNativeAndroidPlatform()) return;
  try {
    await LockScreenWordNative.updateConfig({ lang, themeIndex });
  } catch {
    // ignore
  }
}

export async function disableNativeLockWord(): Promise<{ enabled: boolean; running: boolean }> {
  if (!isNativeAndroidPlatform()) {
    return { enabled: false, running: false };
  }
  try {
    return await LockScreenWordNative.disableLockWord();
  } catch {
    return { enabled: false, running: false };
  }
}

export async function getNativeLockWordStatus(): Promise<{
  enabled: boolean;
  permissionGranted: boolean;
  running: boolean;
}> {
  if (!isNativeAndroidPlatform()) {
    return { enabled: getLockWordEnabled(), permissionGranted: true, running: false };
  }
  try {
    return await LockScreenWordNative.getStatus();
  } catch {
    return { enabled: getLockWordEnabled(), permissionGranted: false, running: false };
  }
}
