package com.tarjama.learn;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "LockScreenWord")
public class LockScreenWordPlugin extends Plugin {

    private static final String PREFS_NAME = "tarjama_lock_word_prefs";
    private static final String KEY_ENABLED = "enabled";
    private static final String KEY_LANG = "lang";
    private static final String KEY_THEME = "themeIndex";

    @PluginMethod
    public void enableLockWord(PluginCall call) {
        if (!canDrawOverlays()) {
            JSObject ret = new JSObject();
            ret.put("enabled", false);
            ret.put("needsPermission", true);
            ret.put("running", false);
            call.resolve(ret);
            return;
        }

        String lang = call.getString("lang", "en");
        int themeIndex = call.getInt("themeIndex", 0);

        SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit()
            .putBoolean(KEY_ENABLED, true)
            .putString(KEY_LANG, lang)
            .putInt(KEY_THEME, themeIndex)
            .apply();

        Intent serviceIntent = new Intent(getContext(), LockScreenWordService.class);
        serviceIntent.setAction(LockScreenWordService.ACTION_START);
        serviceIntent.putExtra(LockScreenWordService.EXTRA_LANG, lang);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            getContext().startForegroundService(serviceIntent);
        } else {
            getContext().startService(serviceIntent);
        }

        JSObject ret = new JSObject();
        ret.put("enabled", true);
        ret.put("needsPermission", false);
        ret.put("running", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void updateConfig(PluginCall call) {
        String lang = call.getString("lang", "en");
        int themeIndex = call.getInt("themeIndex", 0);

        SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit()
            .putString(KEY_LANG, lang)
            .putInt(KEY_THEME, themeIndex)
            .apply();

        JSObject ret = new JSObject();
        ret.put("updated", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void disableLockWord(PluginCall call) {
        SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putBoolean(KEY_ENABLED, false).apply();

        Intent serviceIntent = new Intent(getContext(), LockScreenWordService.class);
        serviceIntent.setAction(LockScreenWordService.ACTION_STOP);
        getContext().stopService(serviceIntent);

        JSObject ret = new JSObject();
        ret.put("enabled", false);
        ret.put("running", false);
        call.resolve(ret);
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        JSObject ret = new JSObject();
        ret.put("enabled", prefs.getBoolean(KEY_ENABLED, false));
        ret.put("permissionGranted", canDrawOverlays());
        ret.put("running", LockScreenWordService.isRunning());
        call.resolve(ret);
    }

    @PluginMethod
    public void requestOverlayPermission(PluginCall call) {
        if (canDrawOverlays()) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            Intent intent = new Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:" + getContext().getPackageName())
            );
            startActivityForResult(call, intent, "handleOverlayPermissionResult");
        } else {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
        }
    }

    @ActivityCallback
    private void handleOverlayPermissionResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject ret = new JSObject();
        ret.put("granted", canDrawOverlays());
        call.resolve(ret);
    }

    private boolean canDrawOverlays() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            return Settings.canDrawOverlays(getContext());
        }
        return true;
    }
}
