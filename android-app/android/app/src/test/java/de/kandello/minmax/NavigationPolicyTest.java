package de.kandello.minmax;

import android.net.Uri;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 34)
public class NavigationPolicyTest {
    @Test public void restrictsTheNativeBridgeToMinMaxPages() {
        String host = "https://kandello.github.io";
        assertTrue(NavigationPolicy.isAppPage(Uri.parse(host + "/Trainingsplan/")));
        assertTrue(NavigationPolicy.isAppPage(Uri.parse(host + "/Trainingsplan/index.html?update=1#total")));
        assertFalse(NavigationPolicy.isAppPage(Uri.parse(host + "/anderes-projekt/")));
        assertFalse(NavigationPolicy.isAppPage(Uri.parse(host + "/Trainingsplan/assets/")));
        assertFalse(NavigationPolicy.isAppPage(Uri.parse("http://kandello.github.io/Trainingsplan/")));
        assertFalse(NavigationPolicy.isAppPage(Uri.parse("https://example.org/Trainingsplan/")));
    }
}
