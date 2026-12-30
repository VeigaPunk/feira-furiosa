package io.github.veigapunk.feirafuriosa;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;

import androidx.webkit.WebSettingsCompat;
import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewFeature;

import java.io.ByteArrayInputStream;
import java.util.regex.Pattern;

/**
 * One full-screen WebView showing the game's bundled web files at https://appassets.androidplatform.net/.
 * Everything the game needs is in the APK; only a room with friends uses the network. While the page reports a room,
 * {@link RoomService} keeps its connections alive after the player switches apps (Android 15+ cuts a background app's
 * network), for example to send the invitation.
 */
public final class MainActivity extends Activity {
    private static final String ASSET_HOST = WebViewAssetLoader.DEFAULT_DOMAIN;
    private static final String START_URL = "https://" + ASSET_HOST + "/index.html";

    /** Asked every two seconds: "kind code" (for example "host ABC234"), or "" when the page is not in a room. */
    private static final String ROOM_PROBE = "(function(){try{return window.__ff.room();}catch(e){return '';}})()";
    /** The probe's answer, kept only when it is a known room state. */
    private static final Pattern ROOM_STATE = Pattern.compile("^(host|guest) [A-Z2-9]{6}$");
    /** Longer than js/net.js needs to finish (or give up on) opening or joining a room. */
    private static final long SETTLE_MS = 90_000;
    /** Offers the page one Back press; true when the page used it. */
    private static final String BACK = "(function(){try{return window.__ff.back()===true;}catch(e){return false;}})()";

    private WebView webView;
    private WebViewAssetLoader assets;
    private final Handler handler = new Handler(Looper.getMainLooper());
    /** The current "kind code", or "" when no service should run. */
    private String room = "";
    /** Whether the page's last answer named a room (also while the room's service could not start). */
    private boolean pageInRoom;
    /** When the activity stopped being visible (uptime ms), or 0 while it is visible. */
    private long hiddenSince;

    /**
     * Polls the page for its room. It keeps running in the background while the page is in a room, which is when the
     * service has to be kept alive or stopped. A hidden page outside a room cannot enter one, so once a join under way
     * has settled the poll rests until {@link #onStart}.
     */
    private final Runnable watchRoom = new Runnable() {
        @Override
        public void run() {
            if (webView != null) webView.evaluateJavascript(ROOM_PROBE, MainActivity.this::onRoomState);
            boolean rest = hiddenSince != 0 && !pageInRoom && SystemClock.uptimeMillis() - hiddenSince > SETTLE_MS;
            if (!rest) handler.postDelayed(this, 2000);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        assets = new WebViewAssetLoader.Builder()
                .addPathHandler("/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();
        webView = createWebView();
        setContentView(createRoot(webView));
        hideSystemBars();
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::goBack);
        }
        String invite = Invite.roomCode(getIntent());
        if (Invite.MALFORMED.equals(invite)) refuseInvite();
        webView.loadUrl(invite == null || invite.isEmpty() ? START_URL : START_URL + "?room=" + invite);
    }

    /**
     * The WebView's parent. The window draws edge to edge, so Android does not resize it for the soft keyboard: the
     * root pads itself by the keyboard's height, and the name or code field stays in view.
     */
    private View createRoot(WebView view) {
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.window));
        root.addView(view, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            int keyboard = Build.VERSION.SDK_INT >= 30 ? insets.getInsets(WindowInsets.Type.ime()).bottom : legacyKeyboard(insets);
            v.setPadding(0, 0, 0, keyboard);
            return insets;
        });
        return root;
    }

    @SuppressWarnings("deprecation")
    private static int legacyKeyboard(WindowInsets insets) {
        // Android 8-10 in immersive mode: the only bottom system window inset left is the keyboard.
        return insets.getSystemWindowInsetBottom();
    }

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    private WebView createWebView() {
        WebView.setWebContentsDebuggingEnabled((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);
        WebView view = new WebView(this);
        view.setBackgroundColor(getColor(R.color.window));
        view.setOverScrollMode(View.OVER_SCROLL_NEVER);
        view.setVerticalScrollBarEnabled(false);
        view.setHorizontalScrollBarEnabled(false);
        // A long press while aiming must not start a text selection; in the name and code fields it pastes.
        view.setOnLongClickListener(v -> view.getHitTestResult().getType() != WebView.HitTestResult.EDIT_TEXT_TYPE);
        view.setHapticFeedbackEnabled(false);

        WebSettings s = view.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportMultipleWindows(false);
        s.setSupportZoom(false);
        s.setGeolocationEnabled(false);
        // The game's layout is fixed: the system font scale must not reflow it.
        s.setTextZoom(100);
        if (WebViewFeature.isFeatureSupported(WebViewFeature.ALGORITHMIC_DARKENING)) {
            WebSettingsCompat.setAlgorithmicDarkeningAllowed(s, false);
        }
        // Injected before any of the page's scripts run, on every page load.
        view.addJavascriptInterface(new HostBridge(this), HostBridge.NAME);
        view.setWebChromeClient(new WebChromeClient());
        view.setWebViewClient(new GameClient());
        return view;
    }

    private final class GameClient extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            if (!isAppAsset(url)) return null;
            WebResourceResponse response = assets.shouldInterceptRequest(url);
            // A missing bundled file is a 404 here, never a request to the real appassets host.
            return response != null ? response
                    : new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            // The game has no links: nothing else is ever opened.
            return !isAppAsset(request.getUrl());
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            // The renderer died (crash or memory pressure): start over with a fresh WebView.
            if (view == webView) {
                webView = null;
                if (view.getParent() instanceof ViewGroup) ((ViewGroup) view.getParent()).removeView(view);
                view.destroy();
                recreate();
            }
            return true;
        }
    }

    private static boolean isAppAsset(Uri url) {
        return "https".equals(url.getScheme()) && ASSET_HOST.equals(url.getHost());
    }

    private void refuseInvite() {
        Toast.makeText(this, R.string.bad_invite, Toast.LENGTH_LONG).show();
    }

    /** An invitation tapped while the game is open: the page decides, so a match or a room is never dropped. */
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        String code = Invite.roomCode(intent);
        if (code == null || webView == null) return;
        if (code.isEmpty()) refuseInvite();
        else webView.evaluateJavascript("(function(){try{window.__ff.invite('" + code + "');}catch(e){}})()", null);
    }

    /**
     * The page's answer to {@link #ROOM_PROBE}: a JSON string literal, an empty string or null. The value holds only
     * [a-z A-Z0-9 ], so stripping the quotes is the whole decode.
     */
    private void onRoomState(String json) {
        if (webView == null || isFinishing()) return;
        String state = json != null && json.length() >= 2 && json.charAt(0) == '"' && json.charAt(json.length() - 1) == '"'
                ? json.substring(1, json.length() - 1) : "";
        if (!ROOM_STATE.matcher(state).matches()) state = "";
        pageInRoom = !state.isEmpty();
        if (state.equals(room)) return;
        if (state.isEmpty()) {
            room = "";
            RoomService.stop(this);
            // Out of a room the renderer may lose its priority while the app is not visible.
            webView.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, true);
            return;
        }
        int space = state.indexOf(' ');
        // If Android blocked the start (backgrounded before the first poll), the room stays unset and the next poll
        // retries. The renderer stays important either way: the page is in a room and must not be frozen first.
        room = RoomService.update(this, state.substring(0, space), state.substring(space + 1)) ? state : "";
        webView.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
    }

    /** The page takes Back first (it pauses, or closes a screen); on the menu or in a room it is like Home. */
    private void goBack() {
        if (webView == null) {
            moveTaskToBack(true);
            return;
        }
        webView.evaluateJavascript(BACK, taken -> {
            if (!"true".equals(taken) && !isFinishing()) moveTaskToBack(true);
        });
    }

    // Lint cannot see that newer versions are served by the callback registered in onCreate.
    @SuppressLint("GestureBackNavigation")
    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        goBack();
    }

    private void hideSystemBars() {
        Window window = getWindow();
        if (Build.VERSION.SDK_INT >= 30) {
            window.setDecorFitsSystemWindows(false);
            WindowInsetsController c = window.getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.systemBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            legacyImmersive(window.getDecorView());
        }
    }

    @SuppressWarnings("deprecation")
    private static void legacyImmersive(View decor) {
        decor.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }

    @Override
    protected void onStart() {
        super.onStart();
        hiddenSince = 0;
        handler.removeCallbacks(watchRoom);
        handler.post(watchRoom);
    }

    @Override
    protected void onStop() {
        hiddenSince = SystemClock.uptimeMillis();
        super.onStop();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
    }

    @Override
    protected void onPause() {
        // Hides the page (visibilitychange), so the game pauses and its music stops; timers keep running, so a room
        // keeps answering its people.
        if (webView != null) webView.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        handler.removeCallbacks(watchRoom);
        RoomService.stop(this);
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
