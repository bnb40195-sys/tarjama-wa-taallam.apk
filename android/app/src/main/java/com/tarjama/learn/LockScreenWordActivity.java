package com.tarjama.learn;

import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.text.SpannableString;
import android.text.Spanned;
import android.text.TextUtils;
import android.text.style.ForegroundColorSpan;
import android.text.style.StyleSpan;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.appcompat.app.AppCompatActivity;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;

public class LockScreenWordActivity extends AppCompatActivity {

    public static final String EXTRA_THEME_INDEX = "themeIndex";
    public static final String EXTRA_LANG = "lang";

    private static final String PREFS_NAME = "tarjama_lock_word_prefs";
    private static final String KEY_FAVS = "favorites";
    private static final String KEY_INDEX = "wordIndex";
    private static final String KEY_LANG = "lang";
    private static final String KEY_THEME = "themeIndex";

    // { id, word, phonetic, meaningAr, explanationAr, synonyms, antonym, example, highlightWord, exampleAr, lang }
    private static final String[][] WORDS = {
        {
            "en-serene", "Serene", "/səˈriːn/", "هادئ / صافي البال",
            "صفة تعبّر عن الهدوء العميق والسكينة الخالية من القلق.",
            "Calm · Peaceful · Tranquil", "Anxious / Chaotic (قلق / مضطرب)",
            "The mountain lake looked serene under the morning mist.", "serene",
            "بدت بحيرة الجبل هادئةً تحت ضباب الصباح.", "en"
        },
        {
            "en-horizon", "Horizon", "/həˈraɪ.zən/", "الأُفُق",
            "الخط الظاهري لالتقاء السماء بالأرض، أو حدود الفكر والطموح.",
            "Skyline · Vista · Outlook", "Foreground / Core (المقدمة / العمق)",
            "Golden light appeared along the distant horizon at dawn.", "horizon",
            "ظهر الضوء الذهبي على امتداد الأفق البعيد عند الفجر.", "en"
        },
        {
            "en-resilience", "Resilience", "/rɪˈzɪl.i.əns/", "المرونة والصمود",
            "القدرة على التكيّف والتعافي السريع بعد التحديات أو الأزمات.",
            "Strength · Adaptability · Endurance", "Fragility / Weakness (هشاشة / ضعف)",
            "True resilience helps us rise stronger after every challenge.", "resilience",
            "الصمود الحقيقي يساعدنا على النهوض أقوى بعد كل تحدٍ.", "en"
        },
        {
            "en-wisdom", "Wisdom", "/ˈwɪz.dəm/", "الحِكْمَة",
            "حسن التقدير واستخدام الخبرة والمعرفة في اتخاذ القرارات الصائبة.",
            "Insight · Prudence · Sagacity", "Folly / Ignorance (حماقة / جهل)",
            "Listening carefully is the first step toward lasting wisdom.", "wisdom",
            "الاستماع الجيد هو الخطوة الأولى نحو الحكمة الراسخة.", "en"
        },
        {
            "ar-sakinah", "سَكِينَة", "/sa.kiː.nah/", "طمأنينة وهدوء النفس",
            "حالة من الاستقرار النفسي والهدوء الداخلي يطمئن فيها القلب.",
            "طمأنينة · وقار · هدوء", "اضطراب / قلق / جزع",
            "يَشعُرُ القَارئُ بِالسَّكِينَةِ في الصَّباحِ البَاكِر.", "بِالسَّكِينَةِ",
            "The reader feels serenity in the early morning.", "ar"
        },
        {
            "ar-azimah", "عَزِيمَة", "/ʕa.ziː.mah/", "إرادة قوية وإصرار",
            "عقد النية الصادقة والثبات على الهدف وعدم التراجع أمام العقبات.",
            "إصرار · إرادة · حزم", "تخاذل / تردد / فتور",
            "بِالعَزِيمَةِ وَالصَّبْرِ نُحَقِّقُ أَهْدَافَنَا.", "بِالعَزِيمَةِ",
            "With determination and patience we achieve our goals.", "ar"
        },
        {
            "fr-lumiere", "Lumière", "/ly.mjɛʁ/", "الضوء / النور",
            "الإشعاع الذي يبدد الظلام، ويُستعمل مجازياً للوضوح والمعرفة.",
            "Clarté · Éclat · Lueur", "Obscurité / Ombre (ظلام / عتمة)",
            "La lumière du matin illumine toute la ville.", "lumière",
            "ضوء الصباح ينير المدينة بأكملها.", "fr"
        },
        {
            "es-amanecer", "Amanecer", "/a.ma.neˈθeɾ/", "الفَجْر / شروق الشمس",
            "بداية طلوع النهار وظهور الضوء الأول في السماء قبل الشروق.",
            "Alba · Aurora · Madrugada", "Anochecer / Ocaso (الغروب)",
            "El amanecer sobre las montañas fue inolvidable.", "amanecer",
            "كان شروق الشمس فوق الجبال لا يُنسى.", "es"
        },
        {
            "de-hoffnung", "Hoffnung", "/ˈhɔf.nʊŋ/", "الأمل والرجاء",
            "التوقّع الواثق بتحقق الخير وتجاوز الصعاب مستقبلاً.",
            "Zuversicht · Erwartung · Vertrauen", "Verzweiflung (اليأس)",
            "Mit Geduld und Hoffnung erreicht man jedes Ziel.", "Hoffnung",
            "بالصبر والأمل يصل الإنسان إلى كل هدف.", "de"
        },
        {
            "tr-gunes", "Güneş", "/ɟyˈneʃ/", "الشمس",
            "النجم المضيء الذي يمدّ الأرض بالضوء والدفء والحياة.",
            "Gün ışığı · Şems · Aydınlık", "Karanlık / Gece (الظلام / الليل)",
            "Sabah güneşi gökyüzünde parlıyor.", "güneşi",
            "تشرق شمس الصباح في السماء.", "tr"
        },
        {
            "it-sereno", "Sereno", "/seˈre.no/", "هادئ وصافٍ",
            "تُستخدم للسماء الصافية الخالية من الغيوم وللنفس المطمئنة.",
            "Tranquillo · Calmo · Limpido", "Agitato / Nuvoloso (مضطرب / غائم)",
            "Il cielo di primavera è oggi molto sereno.", "sereno",
            "سماء الربيع صافية جداً اليوم.", "it"
        },
        {
            "ru-mir", "Мир", "/mʲir/", "السلام / العالم",
            "كلمة روسية تعني السلم والوئام وغياب الحرب، وكذلك العالم أجمع.",
            "Покой · Согласие · Вселенная", "Война / Вражда (الحرب / العداوة)",
            "Мир начинается с доброго слова.", "Мир",
            "السلام يبدأ بكلمة طيبة.", "ru"
        },
        {
            "zh-xiwang", "希望 (Xīwàng)", "/ɕí.wâŋ/", "الأمل / التمني",
            "التطلع بروح متفائلة إلى المستقبل والرغبة في تحقق أمر جميل.",
            "期盼 · 愿望 · 憧憬", "绝望 (اليأس)",
            "每天的学习都带来新的希望。", "希望",
            "التعلّم كل يوم يجلب أملاً جديداً.", "zh"
        },
        {
            "ja-kibou", "希望 (Kibō)", "/ki.boː/", "الأمل والتطلّع",
            "التفاؤل والرجاء في تحقيق الأماني والطموحات المستقبلية.",
            "望み · 期待 · 願い", "絶望 (اليأس)",
            "新しい朝はいつも希望をもたらします。", "希望",
            "الصباح الجديد يجلب دائماً الأمل.", "ja"
        }
    };

    private ScenicBackdropView backdropView;
    private TextView clockView;
    private TextView dateView;
    private TextView wordChipView;
    private TextView wordTitleView;
    private TextView phoneticView;
    private TextView meaningView;
    private TextView explanationView;
    private TextView synonymsView;
    private TextView antonymView;
    private TextView exampleView;
    private TextView exampleArView;
    private TextView starBtn;

    private TextToSpeech tts;
    private boolean ttsReady = false;
    private int currentIndex = 0;
    private int themeIndex = 0;
    private String currentLang = "en";
    private String currentWordId = "en-serene";
    private String currentSpeakText = "Serene";
    private String currentWordLang = "en";

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable clockRunnable = new Runnable() {
        @Override
        public void run() {
            updateClock();
            handler.postDelayed(this, 15000);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
        } else {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS);

        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        currentIndex = prefs.getInt(KEY_INDEX, 0);
        currentLang = getIntent().hasExtra(EXTRA_LANG)
            ? getIntent().getStringExtra(EXTRA_LANG)
            : prefs.getString(KEY_LANG, "en");
        themeIndex = getIntent().hasExtra(EXTRA_THEME_INDEX)
            ? getIntent().getIntExtra(EXTRA_THEME_INDEX, 0)
            : prefs.getInt(KEY_THEME, 0);

        tts = new TextToSpeech(this, status -> ttsReady = (status == TextToSpeech.SUCCESS));

        buildUi();
        bindWord();
        updateClock();
        handler.postDelayed(clockRunnable, 15000);
    }

    private void buildUi() {
        FrameLayout root = new FrameLayout(this);
        root.setLayoutParams(new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ));

        backdropView = new ScenicBackdropView(this, themeIndex);
        root.addView(backdropView, new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ));

        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setPadding(dp(22), dp(46), dp(22), dp(28));
        root.addView(content, new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ));

        // Top Bar: Word Chip + Theme Switcher + Unlock Button
        LinearLayout topBar = new LinearLayout(this);
        topBar.setOrientation(LinearLayout.HORIZONTAL);
        topBar.setGravity(Gravity.CENTER_VERTICAL);
        content.addView(topBar, new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        ));

        wordChipView = new TextView(this);
        wordChipView.setTextColor(Color.parseColor("#A5F3FC"));
        wordChipView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        wordChipView.setTypeface(Typeface.DEFAULT_BOLD);
        wordChipView.setPadding(dp(12), dp(6), dp(12), dp(6));
        GradientDrawable chipBg = new GradientDrawable();
        chipBg.setColor(Color.parseColor("#55000000"));
        chipBg.setCornerRadius(dp(20));
        chipBg.setStroke(dp(1), Color.parseColor("#4438BDF8"));
        wordChipView.setBackground(chipBg);
        wordChipView.setOnClickListener(v -> nextWord());
        topBar.addView(wordChipView);

        TextView themeBtn = new TextView(this);
        themeBtn.setText("🎨");
        themeBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        themeBtn.setPadding(dp(10), dp(5), dp(10), dp(5));
        GradientDrawable themeBg = new GradientDrawable();
        themeBg.setColor(Color.parseColor("#55000000"));
        themeBg.setCornerRadius(dp(20));
        themeBtn.setBackground(themeBg);
        LinearLayout.LayoutParams themeLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        themeLp.setMarginStart(dp(8));
        themeBtn.setOnClickListener(v -> {
            themeIndex = (themeIndex + 1) % 5;
            getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putInt(KEY_THEME, themeIndex)
                .apply();
            backdropView.setThemeIndex(themeIndex);
        });
        topBar.addView(themeBtn, themeLp);

        View topSpacer = new View(this);
        topBar.addView(topSpacer, new LinearLayout.LayoutParams(0, 1, 1f));

        TextView closeBtn = new TextView(this);
        closeBtn.setText("✕ فتح القفل");
        closeBtn.setTextColor(Color.WHITE);
        closeBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        closeBtn.setTypeface(Typeface.DEFAULT_BOLD);
        closeBtn.setPadding(dp(12), dp(6), dp(12), dp(6));
        GradientDrawable closeBg = new GradientDrawable();
        closeBg.setColor(Color.parseColor("#55000000"));
        closeBg.setCornerRadius(dp(20));
        closeBtn.setBackground(closeBg);
        closeBtn.setOnClickListener(v -> finish());
        topBar.addView(closeBtn);

        // Clock & Date
        clockView = new TextView(this);
        clockView.setTextColor(Color.WHITE);
        clockView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 50);
        clockView.setTypeface(Typeface.create("sans-serif-light", Typeface.NORMAL));
        LinearLayout.LayoutParams clockLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        clockLp.topMargin = dp(20);
        content.addView(clockView, clockLp);

        dateView = new TextView(this);
        dateView.setTextColor(Color.parseColor("#CCFFFFFF"));
        dateView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        content.addView(dateView);

        View midSpacer = new View(this);
        content.addView(midSpacer, new LinearLayout.LayoutParams(1, 0, 1f));

        // Word Title
        wordTitleView = new TextView(this);
        wordTitleView.setTextColor(Color.WHITE);
        wordTitleView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 36);
        wordTitleView.setTypeface(Typeface.DEFAULT_BOLD);
        content.addView(wordTitleView);

        // Phonetic + Meaning Row
        phoneticView = new TextView(this);
        phoneticView.setTextColor(Color.parseColor("#BAE6FD"));
        phoneticView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        phoneticView.setPadding(0, dp(4), 0, dp(6));
        phoneticView.setOnClickListener(v -> speakCurrentText());
        content.addView(phoneticView);

        meaningView = new TextView(this);
        meaningView.setTextColor(Color.parseColor("#6EE7B7"));
        meaningView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        meaningView.setTypeface(Typeface.DEFAULT_BOLD);
        meaningView.setPadding(dp(10), dp(5), dp(10), dp(5));
        GradientDrawable meaningBg = new GradientDrawable();
        meaningBg.setColor(Color.parseColor("#3310B981"));
        meaningBg.setCornerRadius(dp(10));
        meaningBg.setStroke(dp(1), Color.parseColor("#5534D399"));
        meaningView.setBackground(meaningBg);
        content.addView(meaningView, new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        ));

        // Explanation Box
        explanationView = new TextView(this);
        explanationView.setTextColor(Color.parseColor("#E2E8F0"));
        explanationView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        explanationView.setPadding(dp(12), dp(8), dp(12), dp(8));
        GradientDrawable expBg = new GradientDrawable();
        expBg.setColor(Color.parseColor("#66000000"));
        expBg.setCornerRadius(dp(12));
        expBg.setStroke(dp(1), Color.parseColor("#33FFFFFF"));
        explanationView.setBackground(expBg);
        LinearLayout.LayoutParams expLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        expLp.topMargin = dp(10);
        content.addView(explanationView, expLp);

        // Synonyms Box
        synonymsView = new TextView(this);
        synonymsView.setTextColor(Color.parseColor("#A7F3D0"));
        synonymsView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        synonymsView.setPadding(dp(12), dp(7), dp(12), dp(7));
        GradientDrawable synBg = new GradientDrawable();
        synBg.setColor(Color.parseColor("#55064E3B"));
        synBg.setCornerRadius(dp(12));
        synBg.setStroke(dp(1), Color.parseColor("#4434D399"));
        synonymsView.setBackground(synBg);
        LinearLayout.LayoutParams synLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        synLp.topMargin = dp(8);
        content.addView(synonymsView, synLp);

        // Antonym Box
        antonymView = new TextView(this);
        antonymView.setTextColor(Color.parseColor("#FDE68A"));
        antonymView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        antonymView.setPadding(dp(12), dp(7), dp(12), dp(7));
        GradientDrawable antBg = new GradientDrawable();
        antBg.setColor(Color.parseColor("#55451A03"));
        antBg.setCornerRadius(dp(12));
        antBg.setStroke(dp(1), Color.parseColor("#44FBBF24"));
        antonymView.setBackground(antBg);
        LinearLayout.LayoutParams antLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        antLp.topMargin = dp(6);
        content.addView(antonymView, antLp);

        // Example Sentence
        exampleView = new TextView(this);
        exampleView.setTextColor(Color.parseColor("#F8FAFC"));
        exampleView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        exampleView.setLineSpacing(dp(3), 1f);
        LinearLayout.LayoutParams exLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        exLp.topMargin = dp(12);
        content.addView(exampleView, exLp);

        exampleArView = new TextView(this);
        exampleArView.setTextColor(Color.parseColor("#B8FFFFFF"));
        exampleArView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        LinearLayout.LayoutParams exArLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        exArLp.topMargin = dp(4);
        content.addView(exampleArView, exArLp);

        // Bottom Controls Row: Star • Next Word • Unlock
        LinearLayout bottomRow = new LinearLayout(this);
        bottomRow.setOrientation(LinearLayout.HORIZONTAL);
        bottomRow.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout.LayoutParams botLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        botLp.topMargin = dp(20);
        content.addView(bottomRow, botLp);

        starBtn = new TextView(this);
        starBtn.setText("☆");
        starBtn.setTextColor(Color.WHITE);
        starBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 20);
        starBtn.setGravity(Gravity.CENTER);
        GradientDrawable circleBg = new GradientDrawable();
        circleBg.setShape(GradientDrawable.OVAL);
        circleBg.setColor(Color.parseColor("#33FFFFFF"));
        starBtn.setBackground(circleBg);
        starBtn.setOnClickListener(v -> toggleFavorite());
        bottomRow.addView(starBtn, new LinearLayout.LayoutParams(dp(44), dp(44)));

        TextView nextBtn = new TextView(this);
        nextBtn.setText("⌃  الكلمة التالية");
        nextBtn.setTextColor(Color.parseColor("#DDFFFFFF"));
        nextBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        nextBtn.setTypeface(Typeface.DEFAULT_BOLD);
        nextBtn.setGravity(Gravity.CENTER);
        nextBtn.setOnClickListener(v -> nextWord());
        bottomRow.addView(nextBtn, new LinearLayout.LayoutParams(0, dp(44), 1f));

        TextView unlockBtn = new TextView(this);
        unlockBtn.setText("✓");
        unlockBtn.setTextColor(Color.WHITE);
        unlockBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
        unlockBtn.setTypeface(Typeface.DEFAULT_BOLD);
        unlockBtn.setGravity(Gravity.CENTER);
        GradientDrawable unlockBg = new GradientDrawable();
        unlockBg.setShape(GradientDrawable.OVAL);
        unlockBg.setColor(Color.parseColor("#10B981"));
        unlockBtn.setBackground(unlockBg);
        unlockBtn.setOnClickListener(v -> finish());
        bottomRow.addView(unlockBtn, new LinearLayout.LayoutParams(dp(44), dp(44)));

        setContentView(root);
    }

    private List<String[]> getFilteredWords() {
        List<String[]> list = new ArrayList<>();
        for (String[] row : WORDS) {
            String rowLang = row[10];
            if ("all".equals(currentLang) || TextUtils.isEmpty(currentLang) || rowLang.equals(currentLang)) {
                list.add(row);
            }
        }
        if (list.isEmpty()) {
            for (String[] row : WORDS) {
                list.add(row);
            }
        }
        return list;
    }

    private void bindWord() {
        List<String[]> pool = getFilteredWords();
        int safeIdx = Math.abs(currentIndex) % pool.size();
        String[] row = pool.get(safeIdx);

        currentWordId = row[0];
        String word = row[1];
        String phonetic = row[2];
        String meaning = row[3];
        String explanation = row[4];
        String synonyms = row[5];
        String antonym = row[6];
        String example = row[7];
        String highlight = row[8];
        String exampleAr = row[9];
        currentWordLang = row[10];
        currentSpeakText = word;

        wordTitleView.setText(word);
        phoneticView.setText("🔊  " + phonetic);
        meaningView.setText(meaning);
        explanationView.setText("الشرح: " + explanation);
        synonymsView.setText("المفردات: " + synonyms);
        antonymView.setText("الضد: " + antonym);
        exampleArView.setText(exampleAr);
        wordChipView.setText("📖 كلمة اليوم • " + currentWordLang.toUpperCase(Locale.US));

        SpannableString spannable = new SpannableString(example);
        if (!TextUtils.isEmpty(highlight)) {
            int idx = example.toLowerCase(Locale.US).indexOf(highlight.toLowerCase(Locale.US));
            if (idx >= 0) {
                spannable.setSpan(
                    new ForegroundColorSpan(Color.parseColor("#38BDF8")),
                    idx,
                    idx + highlight.length(),
                    Spanned.SPAN_EXCLUSIVE_EXCLUSIVE
                );
                spannable.setSpan(
                    new StyleSpan(Typeface.BOLD),
                    idx,
                    idx + highlight.length(),
                    Spanned.SPAN_EXCLUSIVE_EXCLUSIVE
                );
            }
        }
        exampleView.setText(spannable);
        refreshStarUi();
    }

    private void nextWord() {
        List<String[]> pool = getFilteredWords();
        currentIndex = (currentIndex + 1) % pool.size();
        getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putInt(KEY_INDEX, currentIndex)
            .apply();
        bindWord();
    }

    private void toggleFavorite() {
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        try {
            JSONArray arr = new JSONArray(prefs.getString(KEY_FAVS, "[]"));
            JSONArray next = new JSONArray();
            boolean found = false;
            for (int i = 0; i < arr.length(); i++) {
                String item = arr.optString(i);
                if (currentWordId.equals(item)) {
                    found = true;
                } else {
                    next.put(item);
                }
            }
            if (!found) {
                next.put(currentWordId);
            }
            prefs.edit().putString(KEY_FAVS, next.toString()).apply();
            refreshStarUi();
        } catch (Exception ignored) {
        }
    }

    private void refreshStarUi() {
        boolean isFav = false;
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        try {
            JSONArray arr = new JSONArray(prefs.getString(KEY_FAVS, "[]"));
            for (int i = 0; i < arr.length(); i++) {
                if (currentWordId.equals(arr.optString(i))) {
                    isFav = true;
                    break;
                }
            }
        } catch (Exception ignored) {
        }
        starBtn.setText(isFav ? "★" : "☆");
        starBtn.setTextColor(isFav ? Color.parseColor("#FBBF24") : Color.WHITE);
    }

    private void speakCurrentText() {
        if (!ttsReady || tts == null || TextUtils.isEmpty(currentSpeakText)) return;
        Locale locale = Locale.US;
        if ("ar".equals(currentWordLang)) locale = new Locale("ar");
        else if ("fr".equals(currentWordLang)) locale = Locale.FRENCH;
        else if ("de".equals(currentWordLang)) locale = Locale.GERMAN;
        else if ("es".equals(currentWordLang)) locale = new Locale("es", "ES");
        else if ("tr".equals(currentWordLang)) locale = new Locale("tr", "TR");
        else if ("it".equals(currentWordLang)) locale = Locale.ITALIAN;
        else if ("ru".equals(currentWordLang)) locale = new Locale("ru", "RU");
        else if ("zh".equals(currentWordLang)) locale = Locale.SIMPLIFIED_CHINESE;
        else if ("ja".equals(currentWordLang)) locale = Locale.JAPANESE;
        tts.setLanguage(locale);
        tts.speak(currentSpeakText, TextToSpeech.QUEUE_FLUSH, null, "lock_word_tts");
    }

    private void updateClock() {
        Date now = new Date();
        clockView.setText(new SimpleDateFormat("HH:mm", Locale.US).format(now));
        dateView.setText(new SimpleDateFormat("EEEE, MMM d", Locale.US).format(now));
    }

    private int dp(int val) {
        return Math.round(val * getResources().getDisplayMetrics().density);
    }

    @Override
    protected void onDestroy() {
        handler.removeCallbacks(clockRunnable);
        if (tts != null) {
            tts.stop();
            tts.shutdown();
        }
        super.onDestroy();
    }

    private static class ScenicBackdropView extends View {
        private final Paint bgPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint shapePaint1 = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint shapePaint2 = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint starPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private int themeIdx;

        ScenicBackdropView(Context context, int themeIdx) {
            super(context);
            this.themeIdx = Math.abs(themeIdx) % 5;
            starPaint.setColor(Color.parseColor("#88FFFFFF"));
        }

        void setThemeIndex(int nextIdx) {
            this.themeIdx = Math.abs(nextIdx) % 5;
            invalidate();
        }

        @Override
        protected void onDraw(Canvas canvas) {
            int w = getWidth();
            int h = getHeight();
            int topColor;
            int botColor;

            if (themeIdx == 1) {
                topColor = Color.parseColor("#131B3A");
                botColor = Color.parseColor("#050814");
                shapePaint1.setColor(Color.parseColor("#AA1E2952"));
                shapePaint2.setColor(Color.parseColor("#99312E81"));
            } else if (themeIdx == 2) {
                topColor = Color.parseColor("#06283D");
                botColor = Color.parseColor("#020B14");
                shapePaint1.setColor(Color.parseColor("#AA0F4C5C"));
                shapePaint2.setColor(Color.parseColor("#99155E75"));
            } else if (themeIdx == 3) {
                topColor = Color.parseColor("#271B0E");
                botColor = Color.parseColor("#0A0704");
                shapePaint1.setColor(Color.parseColor("#AA5C3D1E"));
                shapePaint2.setColor(Color.parseColor("#99785124"));
            } else if (themeIdx == 4) {
                topColor = Color.parseColor("#0F172A");
                botColor = Color.parseColor("#020617");
                shapePaint1.setColor(Color.parseColor("#551E293B"));
                shapePaint2.setColor(Color.parseColor("#550F766E"));
            } else {
                topColor = Color.parseColor("#071B2E");
                botColor = Color.parseColor("#040D18");
                shapePaint1.setColor(Color.parseColor("#660E7490"));
                shapePaint2.setColor(Color.parseColor("#6610B981"));
            }

            bgPaint.setShader(new LinearGradient(0, 0, 0, h, topColor, botColor, Shader.TileMode.CLAMP));
            canvas.drawRect(0, 0, w, h, bgPaint);

            if (themeIdx == 0 || themeIdx == 1) {
                canvas.drawCircle(w * 0.16f, h * 0.14f, 3f, starPaint);
                canvas.drawCircle(w * 0.38f, h * 0.09f, 2.5f, starPaint);
                canvas.drawCircle(w * 0.65f, h * 0.16f, 3.5f, starPaint);
                canvas.drawCircle(w * 0.84f, h * 0.11f, 2.5f, starPaint);
                canvas.drawCircle(w * 0.74f, h * 0.24f, 3f, starPaint);
            }

            if (themeIdx == 1) {
                Path p1 = new Path();
                p1.moveTo(0, h * 0.75f);
                p1.lineTo(w * 0.32f, h * 0.48f);
                p1.lineTo(w * 0.68f, h * 0.75f);
                p1.close();
                canvas.drawPath(p1, shapePaint2);

                Path p2 = new Path();
                p2.moveTo(w * 0.35f, h);
                p2.lineTo(w * 0.72f, h * 0.44f);
                p2.lineTo(w, h * 0.78f);
                p2.lineTo(w, h);
                p2.close();
                canvas.drawPath(p2, shapePaint1);
            } else if (themeIdx == 2 || themeIdx == 3) {
                Path wave1 = new Path();
                wave1.moveTo(0, h * 0.62f);
                wave1.quadTo(w * 0.28f, h * 0.54f, w * 0.55f, h * 0.62f);
                wave1.quadTo(w * 0.80f, h * 0.69f, w, h * 0.60f);
                wave1.lineTo(w, h);
                wave1.lineTo(0, h);
                wave1.close();
                canvas.drawPath(wave1, shapePaint2);

                Path wave2 = new Path();
                wave2.moveTo(0, h * 0.75f);
                wave2.quadTo(w * 0.35f, h * 0.68f, w * 0.65f, h * 0.76f);
                wave2.quadTo(w * 0.85f, h * 0.82f, w, h * 0.74f);
                wave2.lineTo(w, h);
                wave2.lineTo(0, h);
                wave2.close();
                canvas.drawPath(wave2, shapePaint1);
            } else {
                canvas.drawCircle(w * 0.82f, h * 0.24f, w * 0.36f, shapePaint2);
                canvas.drawCircle(w * 0.20f, h * 0.80f, w * 0.42f, shapePaint1);
            }
        }
    }
}
