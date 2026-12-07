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
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Zurück-Taste wie im Browser: ein Schritt im Verlauf der Seite. Die Web-App
        // legt dort Wachen an und geht damit zur Übersicht bzw. schließt Fenster.
        // Nur ohne Verlauf schließt die Taste die App.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView wv = bridge != null ? bridge.getWebView() : null;
                if (wv != null && wv.canGoBack()) {
                    wv.goBack();
                    return;
                }
                setEnabled(false);
                getOnBackPressedDispatcher().onBackPressed();
                setEnabled(true);
            }
        });
        // Wischen vom linken Rand = Zurück, auch bei Drei-Knopf-Navigation.
        // Nur wenn die Seite einen Schritt zurück kann; schließt nie die App.
        edgeBack = new EdgeBackSwipe(getWindow().getDecorView(), new EdgeBackSwipe.Back() {
            @Override public boolean canGoBack() {
                WebView wv = bridge != null ? bridge.getWebView() : null;
                return wv != null && wv.canGoBack();
            }
            @Override public void goBack() {
                getOnBackPressedDispatcher().onBackPressed();
            }
        });
    }

    @Override
    public boolean dispatchTouchEvent(MotionEvent ev) {
        if (edgeBack != null && edgeBack.onTouch(ev, e -> super.dispatchTouchEvent(e))) return true;
        return super.dispatchTouchEvent(ev);
    }
}
