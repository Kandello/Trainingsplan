package de.kandello.minmax;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Only the two entry URLs should navigate inside the privileged WebView. */
@CapacitorPlugin(name = "NavigationPolicy")
public class NavigationPolicy extends Plugin {
    static boolean isAppPage(Uri url) {
        String path = url.getEncodedPath();
        return "https".equals(url.getScheme()) && "kandello.github.io".equals(url.getEncodedAuthority())
            && ("/Trainingsplan/".equals(path) || "/Trainingsplan/index.html".equals(path));
    }

    @Override
    public Boolean shouldOverrideLoad(Uri url) {
        if (isAppPage(url)) return false;
        // Keep local backup/template downloads working.
        if ("blob".equals(url.getScheme())) return null;
        if ("https".equals(url.getScheme()) || "http".equals(url.getScheme())) {
            try {
                getActivity().startActivity(new Intent(Intent.ACTION_VIEW, url));
            } catch (ActivityNotFoundException ignored) {
                // A missing browser must not cause external pages to open in the WebView.
            }
        }
        return true;
    }
}
