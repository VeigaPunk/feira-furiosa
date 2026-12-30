# The page calls these by name through window.FeiraHost.
-keepclassmembers class io.github.veigapunk.feirafuriosa.HostBridge {
    @android.webkit.JavascriptInterface <methods>;
}
