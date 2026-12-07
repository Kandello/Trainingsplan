package de.kandello.minmax;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import android.app.Activity;
import android.os.SystemClock;
import android.view.MotionEvent;
import android.view.View;
import android.widget.FrameLayout;
import java.util.ArrayList;
import java.util.List;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 34, qualifiers = "w411dp-h891dp-xxhdpi")
public class EdgeBackSwipeTest {
    private EdgeBackSwipe swipe;
    private int backs;
    private boolean canGoBack = true;
    private final List<Integer> page = new ArrayList<>();
    private float d;
    private long t0;

    @Before public void setUp() {
        Activity a = Robolectric.buildActivity(Activity.class).setup().get();
        View host = new FrameLayout(a);
        a.setContentView(host);
        d = host.getResources().getDisplayMetrics().density;
        swipe = new EdgeBackSwipe(host, new EdgeBackSwipe.Back() {
            @Override public boolean canGoBack() { return canGoBack; }
            @Override public void goBack() { backs++; }
        });
        t0 = SystemClock.uptimeMillis();
    }

    private boolean ev(int action, float xDp, float yDp, long at) {
        MotionEvent e = MotionEvent.obtain(t0, t0 + at, action, xDp * d, yDp * d, 0);
        boolean r = swipe.onTouch(e, x -> page.add(x.getActionMasked()));
        e.recycle();
        return r;
    }

    private void path(float[][] pts) {
        ev(MotionEvent.ACTION_DOWN, pts[0][0], pts[0][1], 0);
        for (int i = 1; i < pts.length; i++) ev(MotionEvent.ACTION_MOVE, pts[i][0], pts[i][1], i * 16L);
        float[] last = pts[pts.length - 1];
        ev(MotionEvent.ACTION_UP, last[0], last[1], pts.length * 16L);
    }

    @Test public void edgeSwipeGoesBack() {
        assertFalse("down goes to the page", ev(MotionEvent.ACTION_DOWN, 4, 400, 0));
        assertFalse("tiny move still to the page", ev(MotionEvent.ACTION_MOVE, 10, 401, 16));
        assertTrue("swipe takes over", ev(MotionEvent.ACTION_MOVE, 40, 402, 32));
        assertEquals("page gets a cancel", List.of(MotionEvent.ACTION_CANCEL), page);
        assertTrue(ev(MotionEvent.ACTION_MOVE, 100, 404, 48));
        assertTrue(ev(MotionEvent.ACTION_UP, 100, 404, 64));
        assertEquals(1, backs);
    }

    @Test public void startAnywhereInThe32dpStrip() {
        path(new float[][]{{30, 400}, {60, 400}, {130, 400}});
        assertEquals(1, backs);
    }

    @Test public void startTooFarInsideIsIgnored() {
        path(new float[][]{{40, 400}, {90, 400}, {160, 400}});
        assertEquals(0, backs);
        assertTrue(page.isEmpty());
    }

    @Test public void shortSwipeDoesNotGoBack() {
        path(new float[][]{{4, 400}, {30, 400}, {60, 400}});
        assertEquals(0, backs);
    }

    @Test public void verticalScrollIsIgnored() {
        path(new float[][]{{4, 400}, {10, 430}, {20, 500}, {120, 520}});
        assertEquals(0, backs);
    }

    @Test public void longPressThenDragIsIgnored() {
        ev(MotionEvent.ACTION_DOWN, 20, 400, 0);
        ev(MotionEvent.ACTION_MOVE, 22, 400, 500);
        ev(MotionEvent.ACTION_MOVE, 120, 400, 600);
        ev(MotionEvent.ACTION_UP, 120, 400, 650);
        assertEquals(0, backs);
    }

    @Test public void neverClosesTheApp() {
        canGoBack = false;
        path(new float[][]{{4, 400}, {60, 400}, {130, 400}});
        assertEquals(0, backs);
    }

    @Test public void swipingBackLeftCancels() {
        path(new float[][]{{4, 400}, {60, 400}, {130, 400}, {30, 400}});
        assertEquals(0, backs);
    }
}
