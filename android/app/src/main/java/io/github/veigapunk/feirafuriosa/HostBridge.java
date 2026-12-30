package io.github.veigapunk.feirafuriosa;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.webkit.JavascriptInterface;

/** window.FeiraHost: the only object the app injects into the page. */
final class HostBridge {
    static final String NAME = "FeiraHost";
    private static final int MAX_SHARE_CHARS = 4000;

    private final Activity activity;

    HostBridge(Activity activity) {
        this.activity = activity;
    }

    /** Opens the Android share sheet with the given text. */
    @JavascriptInterface
    public void share(String text) {
        if (text == null || text.isEmpty()) return;
        final String body = text.length() > MAX_SHARE_CHARS ? text.substring(0, MAX_SHARE_CHARS) : text;
        activity.runOnUiThread(() -> {
            if (activity.isFinishing() || activity.isDestroyed()) return;
            Intent send = new Intent(Intent.ACTION_SEND)
                    .setType("text/plain")
                    .putExtra(Intent.EXTRA_TEXT, body);
            try {
                activity.startActivity(Intent.createChooser(send, activity.getString(R.string.share_title)));
            } catch (ActivityNotFoundException ignored) {
                // No share target at all: nothing to open.
            }
        });
    }
}
