package se.tunela.pintsnow;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(IntentLinksPlugin.class);
        EdgeToEdge.enable(this); // targetSdk 36 is always edge to edge; this gives Android 14 and older the same layout
        super.onCreate(savedInstanceState);
    }
}
