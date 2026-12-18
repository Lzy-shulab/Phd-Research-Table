package local.phd.researchnotes;

import android.app.Dialog;
import android.graphics.Typeface;
import android.net.Uri;
import android.view.Gravity;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import org.json.JSONException;
import org.json.JSONObject;

@CapacitorPlugin(name = "TaylorPortal")
public class TaylorPortalPlugin extends Plugin {
    private static final String HOST = "rp.tandfonline.com";
    private static final String HOME = "https://" + HOST + "/dashboard/?routeType=default";
    private Dialog dialog;

    private static boolean allowed(Uri url) {
        if (!"https".equals(url.getScheme()) || url.getUserInfo() != null ||
            (url.getPort() != -1 && url.getPort() != 443)) return false;
        String host = url.getHost();
        return HOST.equals(host) || "accounts.taylorfrancis.com".equals(host)
            || "new-api.taylorfrancis.com".equals(host) || "api.taylorfrancis.com".equals(host);
    }

    @PluginMethod
    public void read(PluginCall call) {
        String id = call.getString("manuscriptId", "").trim();
        if (id.isEmpty() || id.length() > 200) {
            call.reject("请先填写正确的稿号。");
            return;
        }
        StringBuilder source = new StringBuilder();
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(
            getContext().getAssets().open("taylor-cards.js"), StandardCharsets.UTF_8))) {
            String line;
            while ((line = reader.readLine()) != null) source.append(line).append('\n');
        } catch (IOException error) {
            call.reject("无法加载期刊读取工具，请改用电脑查询。");
            return;
        }
        String script = source + "(" + JSONObject.quote(id.toLowerCase(Locale.ROOT)) + ")";
        getActivity().runOnUiThread(() -> show(call, id, script));
    }

    // The publisher gets its own WebView, without the Capacitor bridge. The user
    // signs in on the site and explicitly requests the visible manuscript history.
    private void show(PluginCall call, String id, String script) {
        if (dialog != null) {
            call.reject("已有投稿网站打开。");
            return;
        }
        Dialog sheet = new Dialog(getActivity(), R.style.AppTheme_NoActionBar);
        dialog = sheet;
        Window window = sheet.getWindow();
        WindowCompat.setDecorFitsSystemWindows(window, false);
        window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        LinearLayout root = new LinearLayout(sheet.getContext());
        root.setOrientation(LinearLayout.VERTICAL);
        ViewCompat.setOnApplyWindowInsetsListener(root, (view, insets) -> {
            Insets edges = insets.getInsets(WindowInsetsCompat.Type.systemBars()
                | WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime());
            view.setPadding(edges.left, edges.top, edges.right, edges.bottom);
            return WindowInsetsCompat.CONSUMED;
        });
        LinearLayout bar = new LinearLayout(sheet.getContext());
        bar.setGravity(Gravity.CENTER_VERTICAL);
        Button close = new Button(sheet.getContext(), null, android.R.attr.borderlessButtonStyle);
        close.setText("关闭");
        close.setOnClickListener(v -> sheet.dismiss());
        bar.addView(close);
        TextView address = new TextView(sheet.getContext());
        address.setGravity(Gravity.CENTER);
        address.setTypeface(Typeface.DEFAULT_BOLD);
        address.setTextSize(13);
        bar.addView(address, new LinearLayout.LayoutParams(0, -2, 1));
        Button read = new Button(sheet.getContext(), null, android.R.attr.borderlessButtonStyle);
        read.setText("读取进度");
        read.setEnabled(false);
        bar.addView(read);
        root.addView(bar);
        TextView hint = new TextView(sheet.getContext());
        hint.setGravity(Gravity.CENTER);
        hint.setTextSize(14);
        int pad = (int) (12 * root.getResources().getDisplayMetrics().density);
        hint.setPadding(pad, pad / 2, pad, pad);
        root.addView(hint);
        WebView web = new WebView(getActivity());
        root.addView(web, new LinearLayout.LayoutParams(-1, 0, 1));
        WebSettings settings = web.getSettings();
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setDomStorageEnabled(true);
        settings.setJavaScriptEnabled(true);
        settings.setBuiltInZoomControls(true);
        settings.setDisplayZoomControls(false);
        String instruction = "在官网登录，找到稿号 " + id + " 后点「读取进度」。";
        hint.setText(instruction);
        JSObject result = new JSObject();
        // Empty cards request a desktop lookup. Dismissing the sheet by hand
        // leaves the property absent and cancels the operation.
        Runnable useDesktop = () -> {
            if (!sheet.isShowing()) return;
            result.put("cards", new JSArray());
            sheet.dismiss();
        };
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (!request.isForMainFrame()) return false;
                Uri url = request.getUrl();
                if (allowed(url)) return false;
                if ("http".equals(url.getScheme()) && "new-api.taylorfrancis.com".equals(url.getHost())
                    && url.getPort() == -1 && url.getUserInfo() == null) {
                    view.loadUrl(url.buildUpon().scheme("https").build().toString());
                } else {
                    hint.setText("请留在 Taylor & Francis 官网，使用投稿账号登录。");
                }
                return true;
            }

            @Override public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) {
                Uri page = Uri.parse(url);
                read.setEnabled(false);
                if (!allowed(page)) {
                    view.stopLoading();
                    hint.setText("无法打开此地址，请返回投稿后台。");
                    return;
                }
                address.setText(page.getHost());
                hint.setText(instruction);
            }

            @Override public void onPageFinished(WebView view, String url) {
                Uri page = Uri.parse(url);
                read.setEnabled(allowed(page) && HOST.equals(page.getHost()));
            }

            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) view.post(useDesktop);
            }
        });
        read.setOnClickListener(v -> {
            Uri page = Uri.parse(web.getUrl() == null ? "" : web.getUrl());
            if (!allowed(page) || !HOST.equals(page.getHost())) return;
            read.setEnabled(false);
            web.evaluateJavascript(script, json -> {
                if (!sheet.isShowing()) return;
                read.setEnabled(true);
                try {
                    if (json == null || "null".equals(json)) {
                        useDesktop.run();
                        return;
                    }
                    result.put("cards", new JSArray(json));
                    sheet.dismiss();
                } catch (JSONException error) {
                    useDesktop.run();
                }
            });
        });
        sheet.setContentView(root);
        sheet.setOnDismissListener(ignored -> {
            dialog = null;
            web.stopLoading();
            root.removeView(web);
            web.destroy();
            call.resolve(result);
        });
        sheet.show();
        window.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        web.loadUrl(HOME);
    }

    @Override protected void handleOnDestroy() {
        if (dialog != null) dialog.dismiss();
    }
}
