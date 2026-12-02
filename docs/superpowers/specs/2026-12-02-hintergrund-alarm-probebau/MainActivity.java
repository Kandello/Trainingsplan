package de.kandello.minmax;

import android.os.Bundle;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.activity.EdgeToEdge;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;

public class MainActivity extends BridgeActivity {

    private String panel;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(RestAlarmPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Probebau: legt ein Testfeld über die geladene Seite.
        WebView wv = bridge.getWebView();
        boolean early = WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT);
        if (early) {
            WebViewCompat.addDocumentStartJavaScript(wv, loadPanel(), Collections.singleton("https://kandello.github.io"));
        }
        toast("Testfeld: " + (early ? "Einfügen beim Laden aktiv" : "nur nach dem Laden"));
        bridge.addWebViewListener(new WebViewListener() {
            @Override
            public void onPageLoaded(WebView webView) {
                webView.evaluateJavascript(loadPanel(), value -> toast("Testfeld: " + value));
            }
        });
    }

    private void toast(String msg) {
        runOnUiThread(() -> Toast.makeText(this, msg, Toast.LENGTH_LONG).show());
    }

    private String loadPanel() {
        if (panel != null) return panel;
        try (InputStream in = getAssets().open("spike-panel.js")) {
            panel = new String(in.readAllBytes(), StandardCharsets.UTF_8);
        } catch (Exception e) {
            panel = "'Testfeld-Datei fehlt'";
        }
        return panel;
    }
}
