package com.tarjama.learn;

import android.accessibilityservice.AccessibilityService;
import android.content.ComponentName;
import android.content.Context;
import android.graphics.Rect;
import android.os.Build;
import android.provider.Settings;
import android.text.TextUtils;
import android.util.DisplayMetrics;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityWindowInfo;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

public class ScreenTranslatorAccessibilityService extends AccessibilityService {

    public static class ScreenTextBlock {
        public final Rect bounds;
        public final String text;

        public ScreenTextBlock(Rect bounds, String text) {
            this.bounds = bounds;
            this.text = text;
        }
    }

    private static volatile ScreenTranslatorAccessibilityService instance;

    public static boolean isReady() {
        return instance != null;
    }

    public static ScreenTranslatorAccessibilityService getInstance() {
        return instance;
    }

    public static boolean isAccessibilitySettingEnabled(Context context) {
        if (instance != null) {
            return true;
        }
        try {
            int enabled = Settings.Secure.getInt(
                context.getContentResolver(),
                Settings.Secure.ACCESSIBILITY_ENABLED,
                0
            );
            if (enabled != 1) {
                return false;
            }
            String settingValue = Settings.Secure.getString(
                context.getContentResolver(),
                Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
            );
            if (TextUtils.isEmpty(settingValue)) {
                return false;
            }
            ComponentName expected = new ComponentName(
                context.getPackageName(),
                ScreenTranslatorAccessibilityService.class.getName()
            );
            String flat = expected.flattenToString();
            String shortFlat = expected.flattenToShortString();
            TextUtils.SimpleStringSplitter splitter = new TextUtils.SimpleStringSplitter(':');
            splitter.setString(settingValue);
            while (splitter.hasNext()) {
                String component = splitter.next();
                if (flat.equalsIgnoreCase(component) || shortFlat.equalsIgnoreCase(component)) {
                    return true;
                }
            }
        } catch (Exception ignored) {}
        return false;
    }

    @Override
    protected void onServiceConnected() {
        super.onServiceConnected();
        instance = this;
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        // On-demand screen text extraction when the magnifier/floating ball is used.
    }

    @Override
    public void onInterrupt() {
        // No-op
    }

    @Override
    public boolean onUnbind(android.content.Intent intent) {
        if (instance == this) {
            instance = null;
        }
        return super.onUnbind(intent);
    }

    @Override
    public void onDestroy() {
        if (instance == this) {
            instance = null;
        }
        super.onDestroy();
    }

    public List<ScreenTextBlock> captureScreenTextBlocks(Context ctx) {
        List<ScreenTextBlock> results = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        DisplayMetrics dm = ctx.getResources().getDisplayMetrics();
        int screenW = dm.widthPixels;
        int screenH = dm.heightPixels;
        String ownPkg = ctx.getPackageName();

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                List<AccessibilityWindowInfo> windows = getWindows();
                if (windows != null) {
                    for (AccessibilityWindowInfo win : windows) {
                        if (win == null) continue;
                        AccessibilityNodeInfo root = win.getRoot();
                        if (root == null) continue;
                        CharSequence pkg = root.getPackageName();
                        if (pkg != null && ownPkg.equals(pkg.toString())) {
                            safeRecycle(root);
                            continue;
                        }
                        traverseNode(root, 0, screenW, screenH, seen, results);
                        safeRecycle(root);
                    }
                }
            }

            // Always also check active root window (e.g. launcher home screen & widgets)
            AccessibilityNodeInfo activeRoot = getRootInActiveWindow();
            if (activeRoot != null) {
                CharSequence pkg = activeRoot.getPackageName();
                if (pkg == null || !ownPkg.equals(pkg.toString())) {
                    traverseNode(activeRoot, 0, screenW, screenH, seen, results);
                }
                safeRecycle(activeRoot);
            }
        } catch (Throwable ignored) {}

        Collections.sort(results, new Comparator<ScreenTextBlock>() {
            @Override
            public int compare(ScreenTextBlock a, ScreenTextBlock b) {
                int dy = Integer.compare(a.bounds.top, b.bounds.top);
                return dy != 0 ? dy : Integer.compare(a.bounds.left, b.bounds.left);
            }
        });

        if (results.size() > 36) {
            return new ArrayList<>(results.subList(0, 36));
        }
        return results;
    }

    private void traverseNode(
        AccessibilityNodeInfo node,
        int depth,
        int screenW,
        int screenH,
        Set<String> seen,
        List<ScreenTextBlock> out
    ) {
        if (node == null || depth > 28 || out.size() >= 80) {
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.JELLY_BEAN_MR2 && !node.isVisibleToUser()) {
            return;
        }

        CharSequence rawText = node.getText();
        if (TextUtils.isEmpty(rawText)) {
            rawText = node.getContentDescription();
        }
        if (TextUtils.isEmpty(rawText) && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            rawText = node.getHintText();
        }
        if (TextUtils.isEmpty(rawText) && Build.VERSION.SDK_INT >= 30) {
            rawText = node.getStateDescription();
        }

        if (!TextUtils.isEmpty(rawText)) {
            String text = rawText.toString().replaceAll("\\s+", " ").trim();
            if (isTranslatableText(text)) {
                Rect rect = new Rect();
                node.getBoundsInScreen(rect);
                if (
                    rect.width() >= 14 &&
                    rect.height() >= 12 &&
                    rect.right > 0 &&
                    rect.bottom > 0 &&
                    rect.left < screenW &&
                    rect.top < screenH
                ) {
                    rect.left = Math.max(0, rect.left);
                    rect.top = Math.max(0, rect.top);
                    rect.right = Math.min(screenW, rect.right);
                    rect.bottom = Math.min(screenH, rect.bottom);

                    String key = text + "@" + (rect.top / 20) + ":" + (rect.left / 20);
                    if (!seen.contains(key)) {
                        seen.add(key);
                        out.add(new ScreenTextBlock(rect, text));
                    }
                }
            }
        }

        int childCount = node.getChildCount();
        for (int i = 0; i < childCount; i++) {
            AccessibilityNodeInfo child = node.getChild(i);
            if (child != null) {
                traverseNode(child, depth + 1, screenW, screenH, seen, out);
                safeRecycle(child);
            }
        }
    }

    private boolean isTranslatableText(String text) {
        if (text.length() < 2 || text.length() > 500) {
            return false;
        }
        if (text.matches("^[0-9:%.,\\s/+\\-()•|]+$")) {
            return false;
        }
        return true;
    }

    public static ScreenTextBlock findClosestBlock(List<ScreenTextBlock> blocks, int x, int y) {
        ScreenTextBlock bestContaining = null;
        long smallestArea = Long.MAX_VALUE;
        for (ScreenTextBlock b : blocks) {
            if (b.bounds.contains(x, y)) {
                long area = (long) Math.max(1, b.bounds.width()) * Math.max(1, b.bounds.height());
                if (area < smallestArea) {
                    smallestArea = area;
                    bestContaining = b;
                }
            }
        }
        if (bestContaining != null) {
            return bestContaining;
        }

        ScreenTextBlock best = null;
        double bestDist = Double.MAX_VALUE;
        for (ScreenTextBlock b : blocks) {
            int clampedX = Math.max(b.bounds.left, Math.min(x, b.bounds.right));
            int clampedY = Math.max(b.bounds.top, Math.min(y, b.bounds.bottom));
            double dist = Math.hypot(clampedX - x, clampedY - y);
            if (dist < bestDist) {
                bestDist = dist;
                best = b;
            }
        }
        return best;
    }

    private void safeRecycle(AccessibilityNodeInfo node) {
        if (Build.VERSION.SDK_INT < 33 && node != null) {
            try {
                node.recycle();
            } catch (Exception ignored) {}
        }
    }
}
