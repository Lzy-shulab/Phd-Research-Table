package local.phd.researchnotes;

import android.speech.tts.TextToSpeech;
import android.speech.tts.Voice;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Locale;
import java.util.Set;

@CapacitorPlugin(name = "WordVoice")
public class WordVoicePlugin extends Plugin {
    private TextToSpeech engine;
    private PluginCall waiting;
    private boolean ready;

    @PluginMethod
    public void speak(PluginCall call) {
        final String text = call.getString("text", "").trim();
        if (text.isEmpty() || text.length() > 240) {
            call.reject("请输入英文单词或短语。");
            return;
        }
        getActivity().runOnUiThread(() -> {
            if (ready) { play(call); return; }
            if (waiting != null) waiting.resolve();
            waiting = call;
            if (engine == null) {
                engine = new TextToSpeech(getContext(), status ->
                    getActivity().runOnUiThread(() -> initialized(status)));
            }
        });
    }

    private void initialized(int status) {
        if (engine == null) return;
        PluginCall request = waiting;
        waiting = null;
        if (status == TextToSpeech.SUCCESS) {
            Set<Voice> voices = engine.getVoices();
            Voice selected = null;
            if (voices != null) {
                for (Voice voice : voices) {
                    if (!Locale.ENGLISH.getLanguage().equals(voice.getLocale().getLanguage())
                        || voice.isNetworkConnectionRequired()
                        || (voice.getFeatures() != null && voice.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED))) continue;
                    if (selected == null || Locale.UK.equals(voice.getLocale())) selected = voice;
                    if (Locale.UK.equals(voice.getLocale())) break;
                }
            }
            if (selected != null) {
                ready = engine.setVoice(selected) == TextToSpeech.SUCCESS;
                engine.setSpeechRate(.88f);
            }
        }
        if (!ready) {
            engine.shutdown();
            engine = null;
            if (request != null) request.reject("请在系统中安装英语语音包。");
        } else if (request != null) play(request);
    }

    private void play(PluginCall call) {
        if (engine.speak(call.getString("text"), TextToSpeech.QUEUE_FLUSH, null, "word") == TextToSpeech.SUCCESS)
            call.resolve();
        else call.reject("无法播放发音。");
    }

    @PluginMethod
    public void stop(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            stopAudio();
            call.resolve();
        });
    }

    private void stopAudio() {
        if (waiting != null) { waiting.resolve(); waiting = null; }
        if (engine != null) engine.stop();
    }

    @Override protected void handleOnPause() { stopAudio(); }

    @Override protected void handleOnDestroy() {
        ready = false;
        if (engine != null) { engine.shutdown(); engine = null; }
    }
}
