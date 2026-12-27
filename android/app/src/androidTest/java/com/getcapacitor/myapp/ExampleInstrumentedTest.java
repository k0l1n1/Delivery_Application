package com.getcapacitor.myapp;

import static org.junit.Assert.*;
import android.app.Instrumentation;
import android.content.Context;
import android.content.Intent;
import android.webkit.WebView;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import com.noirdelivery.app.MainActivity;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class ExampleInstrumentedTest {
    @Test public void opensHostedMenu() throws Exception {
        Instrumentation runner = InstrumentationRegistry.getInstrumentation();
        Context app = runner.getTargetContext();
        assertEquals("com.noirdelivery.app", app.getPackageName());
        Intent intent = new Intent(app, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        MainActivity activity = (MainActivity) runner.startActivitySync(intent);
        CountDownLatch ready = new CountDownLatch(1);
        try {
            for (int i = 0; i < 60; i++) {
                runner.runOnMainSync(() -> {
                    WebView view = activity.getBridge().getWebView();
                    view.evaluateJavascript("location.protocol === 'https:' && !!document.querySelector('input[type=search]')",
                        value -> { if ("true".equals(value)) ready.countDown(); });
                });
                if (ready.await(1, TimeUnit.SECONDS)) return;
            }
            fail("Hosted menu did not load within 60 seconds");
        } finally {
            runner.runOnMainSync(activity::finish);
        }
    }
}
