package com.toadstoolkingdoms.app;

import android.app.ActivityManager;
import android.content.ComponentCallbacks2;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {
    /** Blueprint NAT-3: rebuilds after a renderer death allowed within REBUILD_WINDOW_MS before the app gives up. */
    static final int MAX_REBUILDS = 3;
    static final long REBUILD_WINDOW_MS = 60_000;
    /** Blueprint NAT-6: how often the foreground app asks Android whether memory is low. */
    static final long MEMORY_POLL_MS = 30_000;

    private boolean started = false;
    private boolean rebuildPending = false;
    private final Handler memoryHandler = new Handler(Looper.getMainLooper());
    private final Runnable memoryPoll = new Runnable() {
        @Override
        public void run() {
            ActivityManager am = (ActivityManager) getSystemService(Context.ACTIVITY_SERVICE);
            if (am != null) {
                ActivityManager.MemoryInfo info = new ActivityManager.MemoryInfo();
                am.getMemoryInfo(info);
                if (info.lowMemory) warnLowMemory();
            }
            memoryHandler.postDelayed(this, MEMORY_POLL_MS);
        }
    };

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Google Play Billing (roadmap step 36); the game uses it only in builds made with VITE_PLAY_BILLING=1.
        registerPlugin(TkBillingPlugin.class);
        // Sign in with Google for account recovery (Credential Manager; same "TkAuth" name as the iPhone plugin).
        registerPlugin(TkAuthPlugin.class);
        // The store's age signal (Play Age Signals API), used to set the age band before online play (re-audit).
        registerPlugin(TkAgePlugin.class);
        // Beast Mode OPS-03: native notes for the game (the last WebView renderer exit).
        registerPlugin(TkNativePlugin.class);
        super.onCreate(savedInstanceState);
        // Blueprint NAT-4: when Android cannot create a WebView, Capacitor shows its own notice and has no bridge.
        if (getBridge() == null) return;
        // Beast Mode OPS-03 / STB-04: when Android kills or crashes the WebView renderer (an out-of-memory kill on a
        // 2 GB phone is the likely case), Capacitor returns false and the whole app dies (a crash in Play vitals).
        // Record it for the game's next start and rebuild the activity instead: the village loads again.
        getBridge().addWebViewListener(new WebViewListener() {
            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                SharedPreferences prefs = getSharedPreferences(TkNativePlugin.PREFS, Context.MODE_PRIVATE);
                prefs.edit()
                    .putLong("rendererGoneAt", System.currentTimeMillis())
                    .putBoolean("rendererDidCrash", detail.didCrash())
                    .putInt("rendererPriority", detail.rendererPriorityAtExit())
                    .putInt("rendererGoneCount", prefs.getInt("rendererGoneCount", 0) + 1)
                    .commit();
                // Blueprint NAT-3: no endless loop for a renderer that dies at start, and no rebuild while in the
                // background (the next onStart does it).
                if (tooManyRebuilds(prefs)) {
                    finishAndRemoveTask();
                } else if (started) {
                    recreate();
                } else {
                    rebuildPending = true;
                }
                return true;
            }
        });
    }

    /** Counts this rebuild; true when MAX_REBUILDS already happened within REBUILD_WINDOW_MS. */
    private boolean tooManyRebuilds(SharedPreferences prefs) {
        long now = System.currentTimeMillis();
        long since = prefs.getLong("rebuildWindowStart", 0);
        int count = now - since < REBUILD_WINDOW_MS ? prefs.getInt("rebuildCount", 0) : 0;
        if (count == 0) since = now;
        prefs.edit().putLong("rebuildWindowStart", since).putInt("rebuildCount", count + 1).commit();
        return count >= MAX_REBUILDS;
    }

    @Override
    public void onStart() {
        super.onStart();
        started = true;
        if (rebuildPending) {
            rebuildPending = false;
            recreate();
        }
    }

    @Override
    public void onStop() {
        started = false;
        super.onStop();
    }

    @Override
    public void onResume() {
        super.onResume();
        memoryHandler.postDelayed(memoryPoll, MEMORY_POLL_MS);
    }

    @Override
    public void onPause() {
        memoryHandler.removeCallbacks(memoryPoll);
        super.onPause();
    }

    /** Blueprint NAT-6: Android 14+ no longer sends the running trim levels; onLowMemory and the poll still fire. */
    @Override
    public void onLowMemory() {
        super.onLowMemory();
        warnLowMemory();
    }

    private void warnLowMemory() {
        if (getBridge() != null) getBridge().triggerWindowJSEvent("tkmemorywarning");
    }

    /**
     * Low memory (device F19): tell the game, which drops painted art no scene shows
     * (window event "tkmemorywarning", main.ts). Without it the renderer process is killed instead.
     */
    @Override
    public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        boolean low = level == ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW
            || level == ComponentCallbacks2.TRIM_MEMORY_RUNNING_CRITICAL
            || level >= ComponentCallbacks2.TRIM_MEMORY_BACKGROUND;
        if (low) warnLowMemory();
    }
}
