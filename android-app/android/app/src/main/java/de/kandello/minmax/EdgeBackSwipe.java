package de.kandello.minmax;

import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PixelFormat;
import android.graphics.drawable.Drawable;
import android.view.HapticFeedbackConstants;
import android.view.MotionEvent;
import android.view.View;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

/**
 * Wischen vom linken Bildschirmrand nach rechts = Zurück.
 *
 * Für Handys mit Drei-Knopf-Navigation (oder Herstellermodi ohne Randgeste),
 * auf denen Android selbst keine Zurück-Geste anbietet. Erkannt wird nativ im
 * Fenster, vor der WebView: unabhängig von der Webseite und davon, ob sie
 * gerade aus dem Zwischenspeicher kommt. Bei Gestensteuerung nimmt Android die
 * Randgeste selbst; das Ergebnis ist dasselbe Zurück.
 *
 * Regeln: Start in einem Randstreifen (EDGE_DP), nicht nach langem Halten
 * (Umsortieren), deutlich waagerecht; ausgelöst ab TRIGGER_DP. Sobald das
 * Wischen erkannt ist, bekommt die Seite ein Abbrechen und scrollt nicht mit.
 */
final class EdgeBackSwipe {
    interface Back { boolean canGoBack(); void goBack(); }

    static final float EDGE_DP = 32f, START_DP = 12f, TRIGGER_DP = 80f, SLOPE_DP = 14f;
    static final long HOLD_MS = 350;

    private final View host;
    private final Back back;
    private final Cue cue;
    private final float density;
    private boolean tracking, swiping, ready;
    private float downX, downY;
    private long downAt;

    EdgeBackSwipe(View host, Back back) {
        this.host = host;
        this.back = back;
        this.density = host.getResources().getDisplayMetrics().density;
        this.cue = new Cue(density);
    }

    /** true = Ereignis gehört dem Wischen und geht nicht an die Seite. */
    boolean onTouch(MotionEvent ev, Dispatch page) {
        switch (ev.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                reset();
                tracking = ev.getX() <= leftInset() + EDGE_DP * density && back.canGoBack();
                downX = ev.getX();
                downY = ev.getY();
                downAt = ev.getEventTime();
                return false;
            case MotionEvent.ACTION_MOVE: {
                if (!tracking) return false;
                float dx = ev.getX() - downX, dy = ev.getY() - downY;
                if (!swiping) {
                    if (Math.abs(dy) > SLOPE_DP * density && Math.abs(dy) > dx) { tracking = false; return false; }
                    if (dx < START_DP * density) {
                        if (ev.getEventTime() - downAt > HOLD_MS) tracking = false;
                        return false;
                    }
                    swiping = true;
                    // Die Seite hat den Anfang schon bekommen: sauber abbrechen.
                    MotionEvent cancel = MotionEvent.obtain(ev);
                    cancel.setAction(MotionEvent.ACTION_CANCEL);
                    page.dispatch(cancel);
                    cancel.recycle();
                }
                float progress = Math.max(0f, dx) / (TRIGGER_DP * density);
                boolean nowReady = progress >= 1f;
                if (nowReady && !ready) host.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK);
                ready = nowReady;
                cue.show(host, progress, ev.getY());
                return true;
            }
            case MotionEvent.ACTION_UP:
                if (!swiping) { tracking = false; return false; }
                boolean go = ev.getX() - downX >= TRIGGER_DP * density;
                reset();
                if (go && back.canGoBack()) back.goBack();
                return true;
            case MotionEvent.ACTION_CANCEL:
            case MotionEvent.ACTION_POINTER_DOWN:
                if (!swiping) { tracking = false; return false; }
                reset();
                return true;
            default:
                return swiping;
        }
    }

    interface Dispatch { void dispatch(MotionEvent ev); }

    /** Linker Rand des Inhalts: im Querformat liegt die Navigationsleiste
        bei manchen Handys links, dann beginnt der Streifen dahinter. */
    private float leftInset() {
        WindowInsetsCompat w = ViewCompat.getRootWindowInsets(host);
        if (w == null) return 0f;
        Insets i = w.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
        return i.left;
    }

    private void reset() {
        tracking = false;
        swiping = false;
        ready = false;
        cue.hide(host);
    }

    /** Runder Pfeil am linken Rand, folgt dem Finger; blau = Loslassen geht zurück. */
    static final class Cue extends Drawable {
        private final Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint line = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Path arrow = new Path();
        private final float r, d;
        private float progress, y;
        private boolean added;

        Cue(float density) {
            d = density;
            r = 22f * density;
            fill.setStyle(Paint.Style.FILL);
            fill.setShadowLayer(6f * density, 0f, 2f * density, 0x40000000);
            line.setStyle(Paint.Style.STROKE);
            line.setStrokeWidth(2.6f * density);
            line.setStrokeCap(Paint.Cap.ROUND);
            line.setStrokeJoin(Paint.Join.ROUND);
        }

        void show(View host, float p, float atY) {
            View root = host.getRootView();
            if (!added) { root.getOverlay().add(this); added = true; }
            setBounds(0, 0, root.getWidth(), root.getHeight());
            progress = p;
            y = atY;
            invalidateSelf();
        }

        void hide(View host) {
            if (!added) return;
            host.getRootView().getOverlay().remove(this);
            added = false;
        }

        @Override public void draw(Canvas c) {
            if (progress <= 0f) return;
            float p = Math.min(1f, progress);
            float cx = -r + p * (2f * r + 8f * d);
            boolean ready = progress >= 1f;
            fill.setColor(ready ? 0xFF2D69AD : 0xFFF4F7FB);
            line.setColor(ready ? 0xFFFFFFFF : 0xFF5B6B7D);
            c.drawCircle(cx, y, r, fill);
            float s = 7f * d;
            arrow.reset();
            arrow.moveTo(cx + s * 0.5f, y - s);
            arrow.lineTo(cx - s * 0.5f, y);
            arrow.lineTo(cx + s * 0.5f, y + s);
            c.drawPath(arrow, line);
        }

        @Override public void setAlpha(int alpha) { }
        @Override public void setColorFilter(ColorFilter cf) { }
        @Override public int getOpacity() { return PixelFormat.TRANSLUCENT; }
    }
}
