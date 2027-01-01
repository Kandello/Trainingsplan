package de.kandello.minmax;

import android.os.Bundle;
import android.view.MotionEvent;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private EdgeBackSwipe edgeBack;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Eigener Pausen-Wecker; muss vor super.onCreate registriert sein.
        registerPlugin(RestAlarmPlugin.class);
        registerPlugin(NavigationPolicy.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Zurück-Taste: zuerst direkt in der Web-App einen Schritt zurück
        // (Fenster schließen, zur Übersicht). Nicht über den Verlauf: Chromium
        // zählt Einträge, die ohne Antippen angelegt wurden, nicht als
        // "zurück möglich" - direkt nach dem Start gäbe es sonst keins.
        // Ältere Seite ohne minmaxBack bzw. nichts mehr zu tun: wie bisher
        // über den Verlauf, ohne Verlauf schließt die Taste die App.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                webBack(handled -> {
                    if (handled) return;
                    WebView wv = webView();
                    if (wv != null && wv.canGoBack()) {
                        wv.goBack();
                        return;
                    }
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                    setEnabled(true);
                });
            }
        });
        // Wischen vom linken Rand = Zurück, auch bei Drei-Knopf-Navigation.
        // Schließt nie die App.
        edgeBack = new EdgeBackSwipe(getWindow().getDecorView(), () -> webBack(handled -> {
            if (handled || !webHasNoBack) return;
            WebView wv = webView();
            if (wv != null && wv.canGoBack()) wv.goBack();
        }));
    }

    private interface Result { void done(boolean handled); }

    /** true nach dem Aufruf: die Seite kennt minmaxBack nicht (ältere Version). */
    private boolean webHasNoBack;

    private WebView webView() { return bridge != null ? bridge.getWebView() : null; }

    /** Ruft window.minmaxBack() der Web-App auf; handled = einen Schritt zurück. */
    private void webBack(Result result) {
        WebView wv = webView();
        if (wv == null) { webHasNoBack = true; result.done(false); return; }
        wv.evaluateJavascript(
            "typeof window.minmaxBack==='function'?String(window.minmaxBack()):'none'",
            value -> {
                String v = value == null ? "" : value;
                webHasNoBack = v.contains("none") || !(v.contains("true") || v.contains("false"));
                result.done(v.contains("true"));
            });
    }

    @Override
    public boolean dispatchTouchEvent(MotionEvent ev) {
        if (edgeBack != null && edgeBack.onTouch(ev, e -> super.dispatchTouchEvent(e))) return true;
        return super.dispatchTouchEvent(ev);
    }
}
