package se.tunela.pintsnow;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.net.URISyntaxException;

/**
 * The web app opens Swish on Android with an intent:// link (docs/js/rundan.js). Chrome knows it, a web view does not: without this
 * class the tap does nothing. Same safety steps as Chrome: only browsable screens, never a named component or a selector.
 * If the app is not installed: S.browser_fallback_url (https only) opens in the browser.
 */
@CapacitorPlugin(name = "IntentLinks")
public class IntentLinksPlugin extends Plugin {

    @Override
    public Boolean shouldOverrideLoad(Uri url) {
        if (url == null || !"intent".equals(url.getScheme())) return null; // not ours: Capacitor decides
        Intent intent;
        try {
            intent = Intent.parseUri(url.toString(), Intent.URI_INTENT_SCHEME);
        } catch (URISyntaxException e) {
            return true;
        }
        String fallback = intent.getStringExtra("browser_fallback_url");
        intent.addCategory(Intent.CATEGORY_BROWSABLE);
        intent.setComponent(null);
        intent.setSelector(null);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        if (!open(intent) && fallback != null && fallback.startsWith("https://")) {
            open(new Intent(Intent.ACTION_VIEW, Uri.parse(fallback)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        }
        return true;
    }

    private boolean open(Intent intent) {
        try {
            getActivity().startActivity(intent);
            return true;
        } catch (ActivityNotFoundException | SecurityException e) {
            return false;
        }
    }
}
