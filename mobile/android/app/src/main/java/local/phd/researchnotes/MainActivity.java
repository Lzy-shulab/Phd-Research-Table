package local.phd.researchnotes;

import com.getcapacitor.BridgeActivity;
import android.os.Bundle;
import android.content.res.Configuration;

public class MainActivity extends BridgeActivity {
    @Override protected void onCreate(Bundle state) {
        registerPlugin(WordVoicePlugin.class);
        registerPlugin(TaylorPortalPlugin.class);
        super.onCreate(state);
        refreshSurface();
    }

    @Override public void onConfigurationChanged(Configuration configuration) {
        super.onConfigurationChanged(configuration);
        refreshSurface();
    }

    private void refreshSurface() {
        if (getBridge() != null) {
            getBridge().getWebView().setBackgroundColor(getColor(R.color.notes_background));
        }
    }
}
