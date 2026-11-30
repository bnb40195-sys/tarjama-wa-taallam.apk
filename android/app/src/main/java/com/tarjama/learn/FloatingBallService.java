package com.tarjama.learn;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.Settings;
import android.text.Editable;
import android.text.TextUtils;
import android.text.TextWatcher;
import android.util.DisplayMetrics;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONObject;

public class FloatingBallService extends Service {

    public static final String ACTION_START = "com.tarjama.learn.ACTION_START_FLOATING_BALL";
    public static final String ACTION_STOP = "com.tarjama.learn.ACTION_STOP_FLOATING_BALL";
    public static final String ACTION_UPDATE_CONFIG = "com.tarjama.learn.ACTION_UPDATE_FLOATING_BALL";
    public static final String ACTION_TRANSLATE_FULL_SCREEN = "com.tarjama.learn.ACTION_TRANSLATE_FULL_SCREEN";
    public static final String EXTRA_TARGET_LANG = "targetLang";
    public static final String EXTRA_SOURCE_LANG = "sourceLang";
    public static final String EXTRA_FORCE_OFFLINE = "forceOffline";

    private static final String CHANNEL_ID = "tarjama_floating_ball_channel";
    private static final int NOTIFICATION_ID = 4091;

    private static volatile boolean running = false;

    public static boolean isRunning() {
        return running;
    }

    private WindowManager windowManager;
    private View ballView;
    private View ballGlowView;
    private FrameLayout ballSphereView;
    private TextView ballIconView;
    private TextView ballLabelView;
    private View ballStatusDot;
    private View panelView;
    private View screenBannerView;
    private View spotResultCardView;
    private View permissionPromptView;
    private final List<View> screenOverlayViews = new ArrayList<>();

    private WindowManager.LayoutParams ballParams;
    private WindowManager.LayoutParams panelParams;
    private boolean panelVisible = false;

    private String sourceLang = "auto";
    private String targetLang = "ar";
    private boolean forceOffline = false;

    private EditText inputEditText;
    private TextView resultTextView;
    private View resultContainer;
    private TextView modeBadgeView;
    private TextView sourceLangButton;
    private TextView targetLangButton;

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ExecutorService executor = Executors.newFixedThreadPool(3);
    private Runnable pendingTypeTranslate;

    // Offline vocabulary lookup loaded from all 10 APK bundled JSON packs
    private final Map<String, Map<String, String>> dictionaryIndex = new HashMap<>();
    private volatile boolean dictionaryLoaded = false;

    private static final String[][] TARGET_LANGS = {
        { "ar", "🇸🇦 العربية" },
        { "en", "🇬🇧 English" },
        { "fr", "🇫🇷 Français" },
        { "es", "🇪🇸 Español" },
        { "de", "🇩🇪 Deutsch" },
        { "tr", "🇹🇷 Türkçe" },
        { "it", "🇮🇹 Italiano" },
        { "ru", "🇷🇺 Русский" },
        { "zh", "🇨🇳 中文" },
        { "ja", "🇯🇵 日本語" },
    };

    private static final String[] PACK_FILES = {
        "public/packs/pack_ar.json",
        "public/packs/pack_en.json",
        "public/packs/pack_fr.json",
        "public/packs/pack_es.json",
        "public/packs/pack_de.json",
        "public/packs/pack_tr.json",
        "public/packs/pack_it.json",
        "public/packs/pack_ru.json",
        "public/packs/pack_zh.json",
        "public/packs/pack_ja.json",
    };

    private int currentTargetIndex = 0;
    private int currentSourceIndex = -1; // -1 = auto ("كشف ذكي")

    @Override
    public void onCreate() {
        super.onCreate();
        running = true;
        windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);
        createNotificationChannel();
        startForegroundCompat();
        loadOfflineDictionariesAsync();
        createFloatingBallView();
        createOverlayPanelView();
        refreshModeUI();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null) {
            String action = intent.getAction();
            if (ACTION_STOP.equals(action)) {
                stopSelf();
                return START_NOT_STICKY;
            }
            if (intent.hasExtra(EXTRA_FORCE_OFFLINE)) {
                forceOffline = intent.getBooleanExtra(EXTRA_FORCE_OFFLINE, false);
            }
            String reqSource = intent.getStringExtra(EXTRA_SOURCE_LANG);
            if (!TextUtils.isEmpty(reqSource)) {
                setSourceLanguageByCode(reqSource);
            }
            String reqTarget = intent.getStringExtra(EXTRA_TARGET_LANG);
            if (!TextUtils.isEmpty(reqTarget)) {
                setTargetLanguageByCode(reqTarget);
            }
            refreshModeUI();

            if (ACTION_TRANSLATE_FULL_SCREEN.equals(action)) {
                hideOverlayPanel();
                mainHandler.postDelayed(this::triggerFullScreenTranslation, 250);
            }
        }
        running = true;
        return START_STICKY;
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onDestroy() {
        running = false;
        mainHandler.removeCallbacksAndMessages(null);
        clearScreenOverlays();
        dismissSpotResultCard();
        dismissPermissionPrompt();
        removeViewsSafely();
        executor.shutdownNow();
        super.onDestroy();
    }

    private void removeViewsSafely() {
        try {
            if (panelVisible && panelView != null && windowManager != null) {
                windowManager.removeView(panelView);
                panelVisible = false;
            }
        } catch (Exception ignored) {}
        try {
            if (ballView != null && windowManager != null) {
                windowManager.removeView(ballView);
                ballView = null;
            }
        } catch (Exception ignored) {}
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "كرة الترجمة العائمة",
                NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("تُبقي كرة الترجمة العائمة نشطة فوق الشاشة الرئيسية والتطبيقات الأخرى");
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(channel);
            }
        }
    }

    private void startForegroundCompat() {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            pendingFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent contentIntent = PendingIntent.getActivity(this, 0, openIntent, pendingFlags);

        Intent fullScreenIntent = new Intent(this, FloatingBallService.class);
        fullScreenIntent.setAction(ACTION_TRANSLATE_FULL_SCREEN);
        PendingIntent fullScreenPendingIntent = PendingIntent.getService(this, 2, fullScreenIntent, pendingFlags);

        Intent stopIntent = new Intent(this, FloatingBallService.class);
        stopIntent.setAction(ACTION_STOP);
        PendingIntent stopPendingIntent = PendingIntent.getService(this, 1, stopIntent, pendingFlags);

        Notification notification = new NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("ترجمة وتعلّم — عدسة وكرة الترجمة نشطة")
            .setContentText("اسحب العدسة 🔍 فوق النص لترجمته، أو انقر للوحة وترجمة الشاشة كاملة")
            .setSmallIcon(android.R.drawable.ic_menu_search)
            .setContentIntent(contentIntent)
            .setOngoing(true)
            .addAction(android.R.drawable.ic_menu_view, "ترجمة شاشة كاملة", fullScreenPendingIntent)
            .addAction(android.R.drawable.ic_menu_close_clear_cancel, "إيقاف", stopPendingIntent)
            .build();

        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
    }

    private int getOverlayWindowType() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            return WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY;
        }
        return WindowManager.LayoutParams.TYPE_PHONE;
    }

    private int dp(int value) {
        return (int) TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            value,
            getResources().getDisplayMetrics()
        );
    }

    private void createFloatingBallView() {
        int outerSize = dp(66);
        int innerSize = dp(56);
        DisplayMetrics dm = getResources().getDisplayMetrics();

        ballParams = new WindowManager.LayoutParams(
            outerSize,
            outerSize,
            getOverlayWindowType(),
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        );
        ballParams.gravity = Gravity.TOP | Gravity.LEFT;
        ballParams.x = dp(18);
        ballParams.y = Math.min(dp(180), dm.heightPixels / 3);

        FrameLayout wrapper = new FrameLayout(this);

        // Soft outer glow ring
        View glow = new View(this);
        FrameLayout.LayoutParams glowLp = new FrameLayout.LayoutParams(outerSize, outerSize, Gravity.CENTER);
        wrapper.addView(glow, glowLp);
        ballGlowView = glow;

        // Inner circular sphere
        FrameLayout sphereFrame = new FrameLayout(this);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            sphereFrame.setElevation(dp(8));
        }
        ballSphereView = sphereFrame;

        // Top gloss highlight
        View gloss = new View(this);
        GradientDrawable glossBg = new GradientDrawable(
            GradientDrawable.Orientation.TOP_BOTTOM,
            new int[] { Color.parseColor("#30FFFFFF"), Color.parseColor("#00FFFFFF") }
        );
        glossBg.setCornerRadius(dp(28));
        gloss.setBackground(glossBg);
        FrameLayout.LayoutParams glossLp = new FrameLayout.LayoutParams(dp(44), dp(24), Gravity.TOP | Gravity.CENTER_HORIZONTAL);
        glossLp.topMargin = dp(3);
        sphereFrame.addView(gloss, glossLp);

        // Center icon + label
        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setGravity(Gravity.CENTER);

        TextView icon = new TextView(this);
        icon.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
        icon.setGravity(Gravity.CENTER);
        icon.setIncludeFontPadding(false);
        ballIconView = icon;

        TextView label = new TextView(this);
        label.setTextSize(TypedValue.COMPLEX_UNIT_SP, 8);
        label.setTypeface(null, Typeface.BOLD);
        label.setGravity(Gravity.CENTER);
        label.setIncludeFontPadding(false);
        ballLabelView = label;

        content.addView(icon);
        content.addView(label);
        sphereFrame.addView(
            content,
            new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        );

        FrameLayout.LayoutParams sphereLp = new FrameLayout.LayoutParams(innerSize, innerSize, Gravity.CENTER);
        wrapper.addView(sphereFrame, sphereLp);

        // Status indicator dot at bottom-right
        View dot = new View(this);
        FrameLayout.LayoutParams dotLp = new FrameLayout.LayoutParams(dp(13), dp(13), Gravity.BOTTOM | Gravity.RIGHT);
        dotLp.rightMargin = dp(6);
        dotLp.bottomMargin = dp(6);
        wrapper.addView(dot, dotLp);
        ballStatusDot = dot;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            dot.setElevation(dp(10));
        }

        setBallMagnifierMode(false);

        wrapper.setOnTouchListener(new View.OnTouchListener() {
            private int initialX;
            private int initialY;
            private float initialTouchX;
            private float initialTouchY;
            private boolean isDrag;

            @Override
            public boolean onTouch(View v, MotionEvent event) {
                switch (event.getAction()) {
                    case MotionEvent.ACTION_DOWN:
                        initialX = ballParams.x;
                        initialY = ballParams.y;
                        initialTouchX = event.getRawX();
                        initialTouchY = event.getRawY();
                        isDrag = false;
                        return true;

                    case MotionEvent.ACTION_MOVE:
                        float dx = event.getRawX() - initialTouchX;
                        float dy = event.getRawY() - initialTouchY;
                        if (Math.hypot(dx, dy) > dp(6)) {
                            if (!isDrag) {
                                isDrag = true;
                                setBallMagnifierMode(true);
                                dismissSpotResultCard();
                            }
                        }
                        if (isDrag) {
                            DisplayMetrics metrics = getResources().getDisplayMetrics();
                            int maxX = Math.max(0, metrics.widthPixels - outerSize);
                            int maxY = Math.max(0, metrics.heightPixels - outerSize);
                            ballParams.x = Math.max(0, Math.min(maxX, initialX + (int) dx));
                            ballParams.y = Math.max(dp(12), Math.min(maxY, initialY + (int) dy));
                            try {
                                windowManager.updateViewLayout(ballView, ballParams);
                            } catch (Exception ignored) {}
                        }
                        return true;

                    case MotionEvent.ACTION_UP:
                        setBallMagnifierMode(false);
                        if (isDrag) {
                            // Dragged & released like magnifier 🔍 -> Translate targeted text under the lens
                            int centerX = ballParams.x + (outerSize / 2);
                            int centerY = ballParams.y + (outerSize / 2);
                            hideOverlayPanel();
                            triggerSpotTranslationAt(centerX, centerY);
                        } else {
                            // Stationary tap -> Open/close sleek popup panel
                            dismissSpotResultCard();
                            toggleOverlayPanel();
                        }
                        return true;

                    case MotionEvent.ACTION_CANCEL:
                        setBallMagnifierMode(false);
                        return true;
                }
                return false;
            }
        });

        ballView = wrapper;
        windowManager.addView(ballView, ballParams);
    }

    /**
     * Switches the ball between idle (🔮 ترجمة) and active magnifier aiming lens (🔍 عدسة) matching the user's screenshot.
     */
    private void setBallMagnifierMode(boolean magnifierActive) {
        if (ballGlowView != null) {
            GradientDrawable glowBg = new GradientDrawable();
            glowBg.setShape(GradientDrawable.OVAL);
            glowBg.setColor(Color.parseColor(magnifierActive ? "#66EF4444" : "#3806B6D4"));
            ballGlowView.setBackground(glowBg);
            ballGlowView.setScaleX(magnifierActive ? 1.15f : 1.0f);
            ballGlowView.setScaleY(magnifierActive ? 1.15f : 1.0f);
        }
        if (ballSphereView != null) {
            GradientDrawable circleBg = new GradientDrawable(
                GradientDrawable.Orientation.BL_TR,
                magnifierActive
                    ? new int[] { Color.parseColor("#18181B"), Color.parseColor("#7F1D1D") }
                    : new int[] {
                        Color.parseColor("#0F172A"),
                        Color.parseColor("#1E293B"),
                        Color.parseColor("#172554"),
                    }
            );
            circleBg.setShape(GradientDrawable.OVAL);
            circleBg.setStroke(dp(2), Color.parseColor(magnifierActive ? "#EF4444" : "#22D3EE"));
            ballSphereView.setBackground(circleBg);
        }
        if (ballIconView != null) {
            ballIconView.setText(magnifierActive ? "🔍" : "🔮");
        }
        if (ballLabelView != null) {
            ballLabelView.setText(magnifierActive ? "عدسة" : "ترجمة");
            ballLabelView.setTextColor(Color.parseColor(magnifierActive ? "#FCA5A5" : "#67E8F9"));
        }
    }

    private void updateStatusDotColor() {
        if (ballStatusDot == null) return;
        GradientDrawable dotBg = new GradientDrawable();
        dotBg.setShape(GradientDrawable.OVAL);
        boolean offlineActive = forceOffline || !isInternetAvailable();
        dotBg.setColor(Color.parseColor(offlineActive ? "#FBBF24" : "#34D399"));
        dotBg.setStroke(dp(2), Color.parseColor("#020617"));
        ballStatusDot.setBackground(dotBg);
    }

    private void createOverlayPanelView() {
        DisplayMetrics dm = getResources().getDisplayMetrics();
        int panelWidth = Math.min(dp(336), dm.widthPixels - dp(24));
        panelParams = new WindowManager.LayoutParams(
            panelWidth,
            WindowManager.LayoutParams.WRAP_CONTENT,
            getOverlayWindowType(),
            WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL | WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH,
            PixelFormat.TRANSLUCENT
        );
        panelParams.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
        panelParams.y = dp(90);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(14), dp(14), dp(14), dp(14));

        GradientDrawable panelBg = new GradientDrawable();
        panelBg.setCornerRadius(dp(18));
        panelBg.setColor(Color.parseColor("#F50F172A"));
        panelBg.setStroke(dp(1), Color.parseColor("#164E63"));
        root.setBackground(panelBg);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            root.setElevation(dp(14));
        }

        // Top Header Row
        LinearLayout headerRow = new LinearLayout(this);
        headerRow.setOrientation(LinearLayout.HORIZONTAL);
        headerRow.setGravity(Gravity.CENTER_VERTICAL);

        TextView closeBtn = new TextView(this);
        closeBtn.setText("✕");
        closeBtn.setTextColor(Color.parseColor("#94A3B8"));
        closeBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        closeBtn.setPadding(dp(6), dp(4), dp(6), dp(4));
        closeBtn.setOnClickListener(v -> hideOverlayPanel());

        TextView expandBtn = new TextView(this);
        expandBtn.setText("⤢");
        expandBtn.setTextColor(Color.parseColor("#94A3B8"));
        expandBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        expandBtn.setPadding(dp(6), dp(4), dp(8), dp(4));
        expandBtn.setOnClickListener(v -> {
            hideOverlayPanel();
            Intent openIntent = new Intent(this, MainActivity.class);
            openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            startActivity(openIntent);
        });

        modeBadgeView = new TextView(this);
        modeBadgeView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 10);
        modeBadgeView.setTypeface(null, Typeface.BOLD);
        modeBadgeView.setPadding(dp(8), dp(3), dp(8), dp(3));
        modeBadgeView.setOnClickListener(v -> {
            forceOffline = !forceOffline;
            refreshModeUI();
        });

        LinearLayout titleWrap = new LinearLayout(this);
        titleWrap.setOrientation(LinearLayout.HORIZONTAL);
        titleWrap.setGravity(Gravity.CENTER_VERTICAL | Gravity.RIGHT);
        titleWrap.setLayoutParams(new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));

        TextView title = new TextView(this);
        title.setText("كرة الترجمة الفورية");
        title.setTextColor(Color.parseColor("#22D3EE"));
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        title.setTypeface(null, Typeface.BOLD);
        title.setPadding(dp(6), 0, dp(6), 0);

        View titleDot = new View(this);
        GradientDrawable titleDotBg = new GradientDrawable();
        titleDotBg.setShape(GradientDrawable.OVAL);
        titleDotBg.setColor(Color.parseColor("#06B6D4"));
        titleDot.setBackground(titleDotBg);
        titleDot.setLayoutParams(new LinearLayout.LayoutParams(dp(9), dp(9)));

        titleWrap.addView(modeBadgeView);
        titleWrap.addView(title);
        titleWrap.addView(titleDot);

        headerRow.addView(closeBtn);
        headerRow.addView(expandBtn);
        headerRow.addView(titleWrap);
        root.addView(headerRow);

        // Thin divider
        View divider = new View(this);
        divider.setBackgroundColor(Color.parseColor("#1E293B"));
        LinearLayout.LayoutParams divLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            dp(1)
        );
        divLp.topMargin = dp(10);
        divLp.bottomMargin = dp(10);
        root.addView(divider, divLp);

        // Language Selector Bar
        LinearLayout langBar = new LinearLayout(this);
        langBar.setOrientation(LinearLayout.HORIZONTAL);
        langBar.setGravity(Gravity.CENTER_VERTICAL);
        langBar.setPadding(dp(12), dp(8), dp(12), dp(8));
        GradientDrawable langBarBg = new GradientDrawable();
        langBarBg.setCornerRadius(dp(14));
        langBarBg.setColor(Color.parseColor("#020617"));
        langBarBg.setStroke(dp(1), Color.parseColor("#1E293B"));
        langBar.setBackground(langBarBg);

        targetLangButton = new TextView(this);
        targetLangButton.setTextColor(Color.parseColor("#67E8F9"));
        targetLangButton.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        targetLangButton.setTypeface(null, Typeface.BOLD);
        targetLangButton.setGravity(Gravity.LEFT | Gravity.CENTER_VERTICAL);
        targetLangButton.setLayoutParams(new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        targetLangButton.setOnClickListener(v -> {
            currentTargetIndex = (currentTargetIndex + 1) % TARGET_LANGS.length;
            targetLang = TARGET_LANGS[currentTargetIndex][0];
            updateLangButtonsText();
            if (!TextUtils.isEmpty(inputEditText.getText())) {
                performOverlayTranslation(inputEditText.getText().toString());
            }
        });

        TextView swapBtn = new TextView(this);
        swapBtn.setText("⇄");
        swapBtn.setTextColor(Color.parseColor("#94A3B8"));
        swapBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        swapBtn.setPadding(dp(10), dp(2), dp(10), dp(2));
        swapBtn.setOnClickListener(v -> {
            if ("auto".equals(sourceLang)) return;
            String oldSrc = sourceLang;
            setSourceLanguageByCode(targetLang);
            setTargetLanguageByCode(oldSrc);
            updateLangButtonsText();
            if (!TextUtils.isEmpty(inputEditText.getText())) {
                performOverlayTranslation(inputEditText.getText().toString());
            }
        });

        sourceLangButton = new TextView(this);
        sourceLangButton.setTextColor(Color.parseColor("#E2E8F0"));
        sourceLangButton.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        sourceLangButton.setTypeface(null, Typeface.BOLD);
        sourceLangButton.setGravity(Gravity.RIGHT | Gravity.CENTER_VERTICAL);
        sourceLangButton.setLayoutParams(new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        sourceLangButton.setOnClickListener(v -> {
            currentSourceIndex++;
            if (currentSourceIndex >= TARGET_LANGS.length) {
                currentSourceIndex = -1;
                sourceLang = "auto";
            } else {
                sourceLang = TARGET_LANGS[currentSourceIndex][0];
            }
            updateLangButtonsText();
            if (!TextUtils.isEmpty(inputEditText.getText())) {
                performOverlayTranslation(inputEditText.getText().toString());
            }
        });

        langBar.addView(targetLangButton);
        langBar.addView(swapBtn);
        langBar.addView(sourceLangButton);
        root.addView(langBar);
        updateLangButtonsText();

        // Instant Text Input Field
        inputEditText = new EditText(this);
        inputEditText.setHint("اكتب أو الصق نصاً لترجمته فوراً...");
        inputEditText.setHintTextColor(Color.parseColor("#64748B"));
        inputEditText.setTextColor(Color.WHITE);
        inputEditText.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        inputEditText.setGravity(Gravity.RIGHT | Gravity.CENTER_VERTICAL);
        inputEditText.setPadding(dp(12), dp(10), dp(12), dp(10));
        inputEditText.setMaxLines(3);
        GradientDrawable inputBg = new GradientDrawable();
        inputBg.setCornerRadius(dp(14));
        inputBg.setColor(Color.parseColor("#020617"));
        inputBg.setStroke(dp(1), Color.parseColor("#1E293B"));
        inputEditText.setBackground(inputBg);
        LinearLayout.LayoutParams inputLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        inputLp.topMargin = dp(10);
        inputEditText.setLayoutParams(inputLp);
        inputEditText.addTextChangedListener(new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int start, int count, int after) {}

            @Override
            public void onTextChanged(CharSequence s, int start, int before, int count) {}

            @Override
            public void afterTextChanged(Editable s) {
                if (pendingTypeTranslate != null) {
                    mainHandler.removeCallbacks(pendingTypeTranslate);
                }
                final String val = s == null ? "" : s.toString();
                if (val.trim().isEmpty()) {
                    if (resultContainer != null) resultContainer.setVisibility(View.GONE);
                    return;
                }
                pendingTypeTranslate = () -> performOverlayTranslation(val);
                mainHandler.postDelayed(pendingTypeTranslate, 350);
            }
        });
        root.addView(inputEditText);

        // Result Card
        LinearLayout resWrap = new LinearLayout(this);
        resWrap.setOrientation(LinearLayout.VERTICAL);
        resWrap.setVisibility(View.GONE);
        LinearLayout.LayoutParams resWrapLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        resWrapLp.topMargin = dp(8);
        resWrap.setLayoutParams(resWrapLp);

        ScrollView resultScroll = new ScrollView(this);
        resultScroll.setLayoutParams(new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            dp(86)
        ));
        GradientDrawable resBg = new GradientDrawable();
        resBg.setCornerRadius(dp(12));
        resBg.setColor(Color.parseColor("#0B1120"));
        resBg.setStroke(dp(1), Color.parseColor("#164E63"));
        resultScroll.setBackground(resBg);
        resultScroll.setPadding(dp(10), dp(8), dp(10), dp(8));

        resultTextView = new TextView(this);
        resultTextView.setTextColor(Color.parseColor("#F8FAFC"));
        resultTextView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        resultTextView.setTextIsSelectable(true);
        resultScroll.addView(resultTextView);
        resWrap.addView(resultScroll);

        LinearLayout copyClearRow = new LinearLayout(this);
        copyClearRow.setOrientation(LinearLayout.HORIZONTAL);
        copyClearRow.setGravity(Gravity.END);
        LinearLayout.LayoutParams ccLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        ccLp.topMargin = dp(6);
        copyClearRow.setLayoutParams(ccLp);

        Button clearBtn = createPillButton("مسح", "#1E293B", "#CBD5E1");
        clearBtn.setOnClickListener(v -> {
            inputEditText.setText("");
            resultTextView.setText("");
            resWrap.setVisibility(View.GONE);
        });

        Button copyBtn = createPillButton("نسخ الترجمة", "#065F46", "#D1FAE5");
        copyBtn.setOnClickListener(v -> {
            String out = resultTextView.getText().toString().trim();
            if (!out.isEmpty()) {
                ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm != null) {
                    cm.setPrimaryClip(ClipData.newPlainText("translation", out));
                    Toast.makeText(this, "تم نسخ الترجمة", Toast.LENGTH_SHORT).show();
                }
            }
        });

        copyClearRow.addView(clearBtn);
        copyClearRow.addView(spaceView(6));
        copyClearRow.addView(copyBtn);
        resWrap.addView(copyClearRow);

        resultContainer = resWrap;
        root.addView(resWrap);

        // Quick Actions Footer featuring prominent Full-Screen Translate Button
        LinearLayout footerRow = new LinearLayout(this);
        footerRow.setOrientation(LinearLayout.HORIZONTAL);
        footerRow.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout.LayoutParams footerLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        footerLp.topMargin = dp(10);
        footerRow.setLayoutParams(footerLp);

        Button fullScreenTranslateBtn = createPillButton("⚡ ترجمة شاشة كاملة", "#0284C7", "#FFFFFF");
        fullScreenTranslateBtn.setLayoutParams(new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1.3f));
        fullScreenTranslateBtn.setOnClickListener(v -> {
            hideOverlayPanel();
            triggerFullScreenTranslation();
        });

        Button pasteBtn = createPillButton("📋 لصق", "#1E293B", "#E2E8F0");
        pasteBtn.setOnClickListener(v -> translateFromClipboard());

        Button stopBallBtn = createPillButton("إيقاف", "#7F1D1D", "#FECACA");
        stopBallBtn.setOnClickListener(v -> {
            Toast.makeText(this, "تم إيقاف الكرة العائمة", Toast.LENGTH_SHORT).show();
            stopSelf();
        });

        footerRow.addView(fullScreenTranslateBtn);
        footerRow.addView(spaceView(6));
        footerRow.addView(pasteBtn);
        footerRow.addView(spaceView(6));
        footerRow.addView(stopBallBtn);
        root.addView(footerRow);

        root.setOnTouchListener((v, event) -> {
            if (event.getAction() == MotionEvent.ACTION_OUTSIDE) {
                hideOverlayPanel();
                return true;
            }
            return false;
        });

        panelView = root;
    }

    private void refreshModeUI() {
        updateStatusDotColor();
        if (modeBadgeView == null) return;

        boolean offlineActive = forceOffline || !isInternetAvailable();
        GradientDrawable badgeBg = new GradientDrawable();
        badgeBg.setCornerRadius(dp(8));
        if (offlineActive) {
            modeBadgeView.setText("أوفلاين: حزم الجهاز 📴");
            modeBadgeView.setTextColor(Color.parseColor("#67E8F9"));
            badgeBg.setColor(Color.parseColor("#083344"));
            badgeBg.setStroke(dp(1), Color.parseColor("#155E75"));
        } else {
            modeBadgeView.setText("سحابي متصل 🌐");
            modeBadgeView.setTextColor(Color.parseColor("#6EE7B7"));
            badgeBg.setColor(Color.parseColor("#064E3B"));
            badgeBg.setStroke(dp(1), Color.parseColor("#047857"));
        }
        modeBadgeView.setBackground(badgeBg);
    }

    private void updateLangButtonsText() {
        if (sourceLangButton != null) {
            if ("auto".equals(sourceLang) || currentSourceIndex < 0) {
                sourceLangButton.setText("▾ كشف ذكي");
            } else {
                sourceLangButton.setText("▾ " + TARGET_LANGS[currentSourceIndex][1]);
            }
        }
        if (targetLangButton != null) {
            targetLangButton.setText("▾ " + TARGET_LANGS[currentTargetIndex][1]);
        }
    }

    private Button createPillButton(String text, String bgHex, String textHex) {
        Button btn = new Button(this);
        btn.setText(text);
        btn.setTextColor(Color.parseColor(textHex));
        btn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        btn.setTypeface(null, Typeface.BOLD);
        btn.setAllCaps(false);
        btn.setPadding(dp(10), dp(6), dp(10), dp(6));
        btn.setMinHeight(0);
        btn.setMinimumHeight(0);
        GradientDrawable bg = new GradientDrawable();
        bg.setCornerRadius(dp(10));
        bg.setColor(Color.parseColor(bgHex));
        btn.setBackground(bg);
        return btn;
    }

    private View spaceView(int widthDp) {
        View v = new View(this);
        v.setLayoutParams(new LinearLayout.LayoutParams(dp(widthDp), 1));
        return v;
    }

    private void setSourceLanguageByCode(String code) {
        if (TextUtils.isEmpty(code) || "auto".equalsIgnoreCase(code)) {
            currentSourceIndex = -1;
            sourceLang = "auto";
            updateLangButtonsText();
            return;
        }
        for (int i = 0; i < TARGET_LANGS.length; i++) {
            if (TARGET_LANGS[i][0].equalsIgnoreCase(code)) {
                currentSourceIndex = i;
                sourceLang = TARGET_LANGS[i][0];
                updateLangButtonsText();
                return;
            }
        }
    }

    private void setTargetLanguageByCode(String code) {
        for (int i = 0; i < TARGET_LANGS.length; i++) {
            if (TARGET_LANGS[i][0].equalsIgnoreCase(code)) {
                currentTargetIndex = i;
                targetLang = TARGET_LANGS[i][0];
                updateLangButtonsText();
                return;
            }
        }
    }

    private void toggleOverlayPanel() {
        if (panelVisible) {
            hideOverlayPanel();
        } else {
            refreshModeUI();
            showOverlayPanel();
        }
    }

    private void showOverlayPanel() {
        if (panelVisible || panelView == null) return;
        try {
            windowManager.addView(panelView, panelParams);
            panelVisible = true;
        } catch (Exception ignored) {}
    }

    private void hideOverlayPanel() {
        if (!panelVisible || panelView == null) return;
        try {
            windowManager.removeView(panelView);
            panelVisible = false;
        } catch (Exception ignored) {}
    }

    private void translateFromClipboard() {
        ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
        if (cm != null && cm.hasPrimaryClip()) {
            ClipData clip = cm.getPrimaryClip();
            if (clip != null && clip.getItemCount() > 0 && clip.getItemAt(0).getText() != null) {
                String clipText = clip.getItemAt(0).getText().toString().trim();
                inputEditText.setText(clipText);
                performOverlayTranslation(clipText);
                return;
            }
        }
        Toast.makeText(this, "الحافظة فارغة حالياً", Toast.LENGTH_SHORT).show();
    }

    private void performOverlayTranslation(String rawInput) {
        final String clean = rawInput == null ? "" : rawInput.trim();
        if (clean.isEmpty()) {
            if (resultContainer != null) resultContainer.setVisibility(View.GONE);
            return;
        }
        if (resultContainer != null) resultContainer.setVisibility(View.VISIBLE);
        resultTextView.setText("جاري الترجمة الفورية...");

        final String reqSrc = sourceLang;
        final String reqDst = targetLang;
        executor.execute(() -> {
            final String out = translateSmart(clean, reqSrc, reqDst);
            mainHandler.post(() -> {
                if (resultTextView != null) {
                    resultTextView.setText(out);
                }
            });
        });
    }

    // =========================================================================
    // 1. Magnifier Spot Translation ("ترجمة الموضع بالعدسة 🔍 عند التحريك والإفلات")
    // =========================================================================
    private void triggerSpotTranslationAt(int dropX, int dropY) {
        clearScreenOverlays();
        dismissSpotResultCard();
        dismissPermissionPrompt();

        ScreenTranslatorAccessibilityService acc = ScreenTranslatorAccessibilityService.getInstance();
        if (acc == null) {
            showAccessibilityPermissionPrompt();
            return;
        }

        final List<ScreenTranslatorAccessibilityService.ScreenTextBlock> blocks =
            acc.captureScreenTextBlocks(this);

        if (blocks.isEmpty()) {
            showSpotResultCard(
                "لم يتم العثور على نص مقروء عند موضع العدسة",
                "قد يكون النص داخل صورة أو عنصر غير نصي. يمكنك تجربة «ترجمة شاشة كاملة» أو لصق النص.",
                dropX,
                dropY,
                true
            );
            return;
        }

        final ScreenTranslatorAccessibilityService.ScreenTextBlock target =
            ScreenTranslatorAccessibilityService.findClosestBlock(blocks, dropX, dropY);

        if (target == null || TextUtils.isEmpty(target.text)) {
            triggerFullScreenTranslation();
            return;
        }

        showSpotResultCard(target.text, "جاري الترجمة الفورية...", target.bounds.centerX(), target.bounds.bottom, false);

        final String reqSrc = sourceLang;
        final String reqDst = targetLang;
        executor.execute(() -> {
            final String translated = translateSmart(target.text, reqSrc, reqDst);
            mainHandler.post(() -> {
                if (!running) return;
                showSpotResultCard(
                    target.text,
                    TextUtils.isEmpty(translated) ? target.text : translated,
                    target.bounds.centerX(),
                    target.bounds.bottom,
                    false
                );
            });
        });
    }

    private void showSpotResultCard(
        String original,
        String translated,
        int anchorX,
        int anchorY,
        boolean emptyWarning
    ) {
        dismissSpotResultCard();

        DisplayMetrics dm = getResources().getDisplayMetrics();
        int width = Math.min(dp(300), dm.widthPixels - dp(24));

        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(12), dp(10), dp(12), dp(10));
        GradientDrawable bg = new GradientDrawable();
        bg.setCornerRadius(dp(16));
        bg.setColor(Color.parseColor("#F50F172A"));
        bg.setStroke(dp(1), Color.parseColor(emptyWarning ? "#F59E0B" : "#EF4444"));
        card.setBackground(bg);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            card.setElevation(dp(14));
        }

        // Top row
        LinearLayout topRow = new LinearLayout(this);
        topRow.setOrientation(LinearLayout.HORIZONTAL);
        topRow.setGravity(Gravity.CENTER_VERTICAL);

        TextView closeBtn = new TextView(this);
        closeBtn.setText("✕");
        closeBtn.setTextColor(Color.parseColor("#94A3B8"));
        closeBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        closeBtn.setPadding(dp(6), dp(2), dp(6), dp(2));
        closeBtn.setOnClickListener(v -> dismissSpotResultCard());

        TextView badge = new TextView(this);
        badge.setText("🔍 عدسة الترجمة الفورية");
        badge.setTextColor(Color.parseColor("#FCA5A5"));
        badge.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        badge.setTypeface(null, Typeface.BOLD);
        badge.setGravity(Gravity.RIGHT);
        badge.setLayoutParams(new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));

        topRow.addView(closeBtn);
        topRow.addView(badge);
        card.addView(topRow);

        // Original preview
        TextView origView = new TextView(this);
        origView.setText(original);
        origView.setTextColor(Color.parseColor("#94A3B8"));
        origView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        origView.setMaxLines(2);
        origView.setEllipsize(TextUtils.TruncateAt.END);
        LinearLayout.LayoutParams origLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        origLp.topMargin = dp(4);
        origView.setLayoutParams(origLp);
        card.addView(origView);

        // Translated text box
        TextView transView = new TextView(this);
        transView.setText(translated);
        transView.setTextColor(Color.WHITE);
        transView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        transView.setTypeface(null, Typeface.BOLD);
        transView.setPadding(dp(10), dp(8), dp(10), dp(8));
        GradientDrawable transBg = new GradientDrawable();
        transBg.setCornerRadius(dp(10));
        transBg.setColor(Color.parseColor("#020617"));
        transBg.setStroke(dp(1), Color.parseColor("#164E63"));
        transView.setBackground(transBg);
        LinearLayout.LayoutParams transLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        transLp.topMargin = dp(6);
        transView.setLayoutParams(transLp);
        card.addView(transView);

        // Actions row: Copy + Translate Full Screen
        LinearLayout actions = new LinearLayout(this);
        actions.setOrientation(LinearLayout.HORIZONTAL);
        LinearLayout.LayoutParams actLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        actLp.topMargin = dp(8);
        actions.setLayoutParams(actLp);

        Button fullScreenBtn = createPillButton("⚡ ترجمة شاشة كاملة", "#0284C7", "#FFFFFF");
        fullScreenBtn.setLayoutParams(new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1.3f));
        fullScreenBtn.setOnClickListener(v -> {
            dismissSpotResultCard();
            triggerFullScreenTranslation();
        });

        Button copyBtn = createPillButton("نسخ", "#065F46", "#D1FAE5");
        copyBtn.setOnClickListener(v -> {
            ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
            if (cm != null) {
                cm.setPrimaryClip(ClipData.newPlainText("spot_translation", translated));
                Toast.makeText(this, "تم نسخ الترجمة", Toast.LENGTH_SHORT).show();
            }
        });

        actions.addView(fullScreenBtn);
        actions.addView(spaceView(6));
        actions.addView(copyBtn);
        card.addView(actions);

        int x = Math.max(dp(12), Math.min(dm.widthPixels - width - dp(12), anchorX - (width / 2)));
        int y = Math.max(dp(48), Math.min(dm.heightPixels - dp(220), anchorY + dp(12)));

        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
            width,
            WindowManager.LayoutParams.WRAP_CONTENT,
            getOverlayWindowType(),
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        );
        lp.gravity = Gravity.TOP | Gravity.LEFT;
        lp.x = x;
        lp.y = y;

        try {
            windowManager.addView(card, lp);
            spotResultCardView = card;
        } catch (Exception ignored) {}
    }

    private void dismissSpotResultCard() {
        if (spotResultCardView != null) {
            try {
                if (windowManager != null) windowManager.removeView(spotResultCardView);
            } catch (Exception ignored) {}
            spotResultCardView = null;
        }
    }

    // =========================================================================
    // 2. Full-Screen Translation ("زر ترجمة شاشة كاملة")
    // =========================================================================
    private void triggerFullScreenTranslation() {
        clearScreenOverlays();
        dismissSpotResultCard();
        dismissPermissionPrompt();

        ScreenTranslatorAccessibilityService acc = ScreenTranslatorAccessibilityService.getInstance();
        if (acc == null) {
            showAccessibilityPermissionPrompt();
            return;
        }

        final List<ScreenTranslatorAccessibilityService.ScreenTextBlock> blocks =
            acc.captureScreenTextBlocks(this);

        if (blocks.isEmpty()) {
            Toast.makeText(this, "لم يتم العثور على نصوص ظاهرة على الشاشة حالياً", Toast.LENGTH_SHORT).show();
            return;
        }

        showScreenBanner("⚡ جاري ترجمة الشاشة كاملة (" + blocks.size() + " نص)...");

        final String reqSrc = sourceLang;
        final String reqDst = targetLang;
        executor.execute(() -> {
            final List<TranslatedBlock> translatedBlocks = new ArrayList<>();
            for (ScreenTranslatorAccessibilityService.ScreenTextBlock b : blocks) {
                String translated = translateSmart(b.text, reqSrc, reqDst);
                if (!TextUtils.isEmpty(translated) && !translated.equalsIgnoreCase(b.text)) {
                    translatedBlocks.add(new TranslatedBlock(b.bounds, b.text, translated));
                }
            }

            mainHandler.post(() -> {
                if (!running) return;
                if (translatedBlocks.isEmpty()) {
                    clearScreenOverlays();
                    Toast.makeText(this, "النصوص الظاهرة مطابقة للغة الهدف بالفعل", Toast.LENGTH_SHORT).show();
                    return;
                }
                renderScreenTranslationChips(translatedBlocks);
            });
        });
    }

    private static class TranslatedBlock {
        final Rect bounds;
        final String original;
        final String translated;

        TranslatedBlock(Rect bounds, String original, String translated) {
            this.bounds = bounds;
            this.original = original;
            this.translated = translated;
        }
    }

    private void showScreenBanner(String text) {
        try {
            if (screenBannerView != null) {
                windowManager.removeView(screenBannerView);
                screenBannerView = null;
            }
        } catch (Exception ignored) {}

        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(dp(12), dp(8), dp(12), dp(8));
        GradientDrawable bg = new GradientDrawable();
        bg.setCornerRadius(dp(999));
        bg.setColor(Color.parseColor("#EB0F172A"));
        bg.setStroke(dp(1), Color.parseColor("#22D3EE"));
        bar.setBackground(bg);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            bar.setElevation(dp(10));
        }

        TextView msg = new TextView(this);
        msg.setText(text);
        msg.setTextColor(Color.parseColor("#67E8F9"));
        msg.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        msg.setTypeface(null, Typeface.BOLD);

        TextView close = new TextView(this);
        close.setText("  إخفاء ✕");
        close.setTextColor(Color.parseColor("#FDA4AF"));
        close.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        close.setTypeface(null, Typeface.BOLD);
        close.setPadding(dp(8), dp(2), dp(2), dp(2));
        close.setOnClickListener(v -> clearScreenOverlays());

        bar.addView(msg);
        bar.addView(close);

        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            getOverlayWindowType(),
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.TRANSLUCENT
        );
        lp.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
        lp.y = dp(40);

        try {
            windowManager.addView(bar, lp);
            screenBannerView = bar;
        } catch (Exception ignored) {}
    }

    private void renderScreenTranslationChips(List<TranslatedBlock> items) {
        clearScreenOverlays();
        showScreenBanner("✓ تمت ترجمة الشاشة كاملة (" + items.size() + " عنصر)");

        DisplayMetrics dm = getResources().getDisplayMetrics();
        int screenW = dm.widthPixels;
        int screenH = dm.heightPixels;

        int maxChips = Math.min(items.size(), 22);
        for (int i = 0; i < maxChips; i++) {
            final TranslatedBlock item = items.get(i);
            TextView chip = new TextView(this);
            chip.setText(item.translated);
            chip.setTextColor(Color.parseColor("#E0F2FE"));
            chip.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
            chip.setMaxLines(3);
            chip.setEllipsize(TextUtils.TruncateAt.END);
            chip.setPadding(dp(8), dp(4), dp(8), dp(4));

            GradientDrawable chipBg = new GradientDrawable();
            chipBg.setCornerRadius(dp(8));
            chipBg.setColor(Color.parseColor("#E8020617"));
            chipBg.setStroke(dp(1), Color.parseColor("#0EA5E9"));
            chip.setBackground(chipBg);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                chip.setElevation(dp(6));
            }

            chip.setOnClickListener(v -> {
                ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm != null) {
                    cm.setPrimaryClip(ClipData.newPlainText("screen_translation", item.translated));
                    Toast.makeText(this, "تم نسخ: " + item.translated, Toast.LENGTH_SHORT).show();
                }
            });

            int maxWidth = Math.max(dp(120), Math.min(screenW - dp(20), Math.max(item.bounds.width(), dp(180))));
            int left = Math.max(dp(8), Math.min(screenW - maxWidth - dp(8), item.bounds.left));
            int top = Math.max(dp(82), Math.min(screenH - dp(70), item.bounds.top));

            WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.WRAP_CONTENT,
                getOverlayWindowType(),
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                PixelFormat.TRANSLUCENT
            );
            lp.gravity = Gravity.TOP | Gravity.LEFT;
            lp.x = left;
            lp.y = top;
            chip.setMaxWidth(maxWidth);

            try {
                windowManager.addView(chip, lp);
                screenOverlayViews.add(chip);
            } catch (Exception ignored) {}
        }
    }

    private void clearScreenOverlays() {
        for (View v : screenOverlayViews) {
            try {
                if (windowManager != null) windowManager.removeView(v);
            } catch (Exception ignored) {}
        }
        screenOverlayViews.clear();
        if (screenBannerView != null) {
            try {
                if (windowManager != null) windowManager.removeView(screenBannerView);
            } catch (Exception ignored) {}
            screenBannerView = null;
        }
    }

    private void showAccessibilityPermissionPrompt() {
        dismissPermissionPrompt();

        DisplayMetrics dm = getResources().getDisplayMetrics();
        int width = Math.min(dp(320), dm.widthPixels - dp(28));

        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(14), dp(14), dp(14), dp(14));
        GradientDrawable bg = new GradientDrawable();
        bg.setCornerRadius(dp(16));
        bg.setColor(Color.parseColor("#F50F172A"));
        bg.setStroke(dp(1), Color.parseColor("#22D3EE"));
        card.setBackground(bg);

        TextView title = new TextView(this);
        title.setText("🔍 تفعيل عدسة وترجمة الشاشة فوق التطبيقات");
        title.setTextColor(Color.parseColor("#22D3EE"));
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        title.setTypeface(null, Typeface.BOLD);

        TextView desc = new TextView(this);
        desc.setText("لتتمكن العدسة 🔍 أو زر «ترجمة شاشة كاملة» من قراءة وترجمة النصوص فوق أي تطبيق أو شاشة رئيسية، فعّل خدمة «ترجمة وتعلّم — ترجمة الشاشة» في إمكانية الوصول.");
        desc.setTextColor(Color.parseColor("#CBD5E1"));
        desc.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        LinearLayout.LayoutParams descLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        descLp.topMargin = dp(6);
        desc.setLayoutParams(descLp);

        LinearLayout btns = new LinearLayout(this);
        btns.setOrientation(LinearLayout.HORIZONTAL);
        LinearLayout.LayoutParams btnsLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        btnsLp.topMargin = dp(10);
        btns.setLayoutParams(btnsLp);

        Button openSettingsBtn = createPillButton("تفعيل الإذن الآن", "#0284C7", "#FFFFFF");
        openSettingsBtn.setLayoutParams(new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        openSettingsBtn.setOnClickListener(v -> {
            dismissPermissionPrompt();
            Intent intent = new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
        });

        Button closeBtn = createPillButton("إغلاق", "#1E293B", "#CBD5E1");
        closeBtn.setOnClickListener(v -> dismissPermissionPrompt());

        btns.addView(openSettingsBtn);
        btns.addView(spaceView(8));
        btns.addView(closeBtn);

        card.addView(title);
        card.addView(desc);
        card.addView(btns);

        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
            width,
            WindowManager.LayoutParams.WRAP_CONTENT,
            getOverlayWindowType(),
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.TRANSLUCENT
        );
        lp.gravity = Gravity.CENTER;

        try {
            windowManager.addView(card, lp);
            permissionPromptView = card;
        } catch (Exception ignored) {}
    }

    private void dismissPermissionPrompt() {
        if (permissionPromptView != null) {
            try {
                if (windowManager != null) windowManager.removeView(permissionPromptView);
            } catch (Exception ignored) {}
            permissionPromptView = null;
        }
    }

    // =========================================================================
    // Hybrid Online + 10-Pack Offline Translation Engine
    // =========================================================================
    private boolean isInternetAvailable() {
        try {
            ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return false;
            NetworkInfo info = cm.getActiveNetworkInfo();
            return info != null && info.isConnected();
        } catch (Exception e) {
            return false;
        }
    }

    private String translateSmart(String text, String srcLang, String destLang) {
        if (!forceOffline && isInternetAvailable()) {
            String online = translateOnlineHttp(text, srcLang, destLang);
            if (!TextUtils.isEmpty(online)) {
                return online;
            }
        }
        return translateUsingLocalDictionary(text, destLang);
    }

    private String translateOnlineHttp(String text, String srcLang, String destLang) {
        HttpURLConnection conn = null;
        try {
            String sl = TextUtils.isEmpty(srcLang) ? "auto" : srcLang;
            String tl = TextUtils.isEmpty(destLang) ? "ar" : destLang;
            String urlStr = "https://translate.googleapis.com/translate_a/single?client=gtx&sl="
                + URLEncoder.encode(sl, "UTF-8")
                + "&tl=" + URLEncoder.encode(tl, "UTF-8")
                + "&dt=t&q=" + URLEncoder.encode(text, "UTF-8");

            URL url = new URL(urlStr);
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(4000);
            conn.setReadTimeout(4500);
            conn.setRequestProperty("User-Agent", "Mozilla/5.0");

            if (conn.getResponseCode() != 200) {
                return null;
            }

            try (BufferedReader reader = new BufferedReader(
                new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8)
            )) {
                StringBuilder sb = new StringBuilder();
                String line;
                while ((line = reader.readLine()) != null) {
                    sb.append(line);
                }
                JSONArray root = new JSONArray(sb.toString());
                JSONArray segments = root.optJSONArray(0);
                if (segments == null) return null;
                StringBuilder translated = new StringBuilder();
                for (int i = 0; i < segments.length(); i++) {
                    JSONArray seg = segments.optJSONArray(i);
                    if (seg != null) {
                        String part = seg.optString(0, "");
                        translated.append(part);
                    }
                }
                String finalStr = translated.toString().trim();
                return finalStr.isEmpty() ? null : finalStr;
            }
        } catch (Exception ignored) {
            return null;
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }

    private void loadOfflineDictionariesAsync() {
        executor.execute(() -> {
            for (String path : PACK_FILES) {
                loadPackAsset(path);
            }
            dictionaryLoaded = true;
        });
    }

    private void loadPackAsset(String assetPath) {
        try (InputStream is = getAssets().open(assetPath);
             BufferedReader reader = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) {
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = reader.readLine()) != null) {
                sb.append(line);
            }
            JSONObject root = new JSONObject(sb.toString());
            JSONArray vocab = root.optJSONArray("vocabulary");
            if (vocab == null) return;

            for (int i = 0; i < vocab.length(); i++) {
                JSONObject item = vocab.optJSONObject(i);
                if (item == null) continue;
                JSONObject translations = item.optJSONObject("translations");
                if (translations == null) continue;

                Map<String, String> langMap = new HashMap<>();
                Iterator<String> keys = translations.keys();
                while (keys.hasNext()) {
                    String code = keys.next();
                    String val = translations.optString(code, "").trim();
                    if (!val.isEmpty()) {
                        langMap.put(code, val);
                    }
                }
                if (langMap.isEmpty()) continue;

                for (String val : langMap.values()) {
                    String key = normalizeLookupKey(val);
                    if (!key.isEmpty() && !dictionaryIndex.containsKey(key)) {
                        dictionaryIndex.put(key, langMap);
                    }
                }
            }
        } catch (Exception ignored) {}
    }

    private String normalizeLookupKey(String s) {
        if (s == null) return "";
        return s.toLowerCase(Locale.ROOT)
            .replaceAll("[\\p{Punct}؟،؛]", " ")
            .replaceAll("\\s+", " ")
            .trim();
    }

    private String translateUsingLocalDictionary(String text, String destLang) {
        if (!dictionaryLoaded || dictionaryIndex.isEmpty()) {
            loadPackAsset("public/packs/pack_en.json");
            loadPackAsset("public/packs/pack_ar.json");
            dictionaryLoaded = true;
        }
        String wholeKey = normalizeLookupKey(text);
        Map<String, String> exact = dictionaryIndex.get(wholeKey);
        if (exact != null && exact.containsKey(destLang)) {
            return exact.get(destLang);
        }

        String[] words = wholeKey.split(" ");
        StringBuilder out = new StringBuilder();
        int matched = 0;
        for (int i = 0; i < words.length; i++) {
            String w = words[i].trim();
            if (w.isEmpty()) continue;

            if (i + 1 < words.length) {
                String two = w + " " + words[i + 1].trim();
                Map<String, String> twoMatch = dictionaryIndex.get(two);
                if (twoMatch != null && twoMatch.containsKey(destLang)) {
                    if (out.length() > 0) out.append(" ");
                    out.append(twoMatch.get(destLang));
                    matched++;
                    i++;
                    continue;
                }
            }

            Map<String, String> singleMatch = dictionaryIndex.get(w);
            if (singleMatch != null && singleMatch.containsKey(destLang)) {
                if (out.length() > 0) out.append(" ");
                out.append(singleMatch.get(destLang));
                matched++;
            } else {
                if (out.length() > 0) out.append(" ");
                out.append(w);
            }
        }
        return matched > 0 ? out.toString() : text;
    }
}
