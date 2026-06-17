package com.asa.zhezimu;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.SeekBar;
import android.widget.TextView;

/**
 * 悬浮遮挡条服务：一条黑色圆角条浮在所有应用上面。
 * 手指按住拖动；点一下出现控制（深浅滑条 / 缩放手柄 / 关闭）。
 */
public class OverlayService extends Service {

    public static volatile boolean isRunning = false;

    private WindowManager wm;
    private FrameLayout root;
    private View blackView;
    private LinearLayout controls;
    private TextView resizeHandle;
    private WindowManager.LayoutParams wlp;
    private SharedPreferences prefs;
    private final Handler handler = new Handler();

    private static final int YELLOW = Color.parseColor("#FBD85D");
    private static final int YELLOW_DARK = Color.parseColor("#8A6A00");

    private final Runnable hideControls = new Runnable() {
        @Override public void run() {
            controls.setVisibility(View.GONE);
            resizeHandle.setVisibility(View.GONE);
        }
    };

    @Override
    public IBinder onBind(Intent intent) { return null; }

    @Override
    public void onCreate() {
        super.onCreate();
        isRunning = true;
        prefs = getSharedPreferences("mask", Context.MODE_PRIVATE);
        startAsForeground();
        buildOverlay();
    }

    private void startAsForeground() {
        String chId = "mask";
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(chId, "遮字幕",
                    NotificationManager.IMPORTANCE_MIN);
            nm.createNotificationChannel(ch);
        }
        Intent open = new Intent(this, MainActivity.class);
        PendingIntent pi = PendingIntent.getActivity(this, 0, open,
                PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(this, chId)
                : new Notification.Builder(this);
        b.setContentTitle("遮字幕运行中")
         .setContentText("点这里回到控制页")
         .setSmallIcon(android.R.drawable.ic_menu_view)
         .setContentIntent(pi)
         .setOngoing(true);
        startForeground(1, b.build());
    }

    private void buildOverlay() {
        wm = (WindowManager) getSystemService(WINDOW_SERVICE);

        android.util.DisplayMetrics dm = getResources().getDisplayMetrics();
        int defW = Math.round(dm.widthPixels * 0.7f);
        int defH = dp(64);
        int w = prefs.getInt("w", defW);
        int h = prefs.getInt("h", defH);
        int x = prefs.getInt("x", (dm.widthPixels - w) / 2);
        int y = prefs.getInt("y", dm.heightPixels - h - dp(120));
        float opacity = prefs.getFloat("opacity", 0.9f);

        root = new FrameLayout(this);

        // 黑色圆角遮挡层
        blackView = new View(this);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.BLACK);
        bg.setCornerRadius(dp(10));
        blackView.setBackground(bg);
        blackView.setAlpha(opacity);
        root.addView(blackView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        // 控制条（点一下黑条出现）：深浅滑条 + 关闭键，右上角
        controls = new LinearLayout(this);
        controls.setOrientation(LinearLayout.HORIZONTAL);
        controls.setGravity(Gravity.CENTER_VERTICAL);
        GradientDrawable cbg = new GradientDrawable();
        cbg.setColor(Color.parseColor("#E62B2B30"));
        cbg.setCornerRadius(dp(18));
        controls.setBackground(cbg);
        controls.setPadding(dp(12), dp(4), dp(6), dp(4));

        SeekBar seek = new SeekBar(this);
        seek.setMax(80);                                  // 20%~100%
        seek.setProgress(Math.round(opacity * 100) - 20);
        seek.getThumb().setTint(YELLOW);
        seek.getProgressDrawable().setTint(YELLOW);
        LinearLayout.LayoutParams slp = new LinearLayout.LayoutParams(dp(140), ViewGroup.LayoutParams.WRAP_CONTENT);
        controls.addView(seek, slp);

        Button close = new Button(this);
        close.setText("✕");
        close.setTextSize(13);
        close.setTextColor(YELLOW_DARK);
        GradientDrawable clbg = new GradientDrawable();
        clbg.setColor(YELLOW);
        clbg.setShape(GradientDrawable.OVAL);
        close.setBackground(clbg);
        close.setPadding(0, 0, 0, 0);
        LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(dp(34), dp(34));
        clp.leftMargin = dp(8);
        controls.addView(close, clp);

        FrameLayout.LayoutParams ctlp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        ctlp.gravity = Gravity.TOP | Gravity.END;
        ctlp.topMargin = dp(6);
        ctlp.rightMargin = dp(6);
        controls.setVisibility(View.GONE);
        root.addView(controls, ctlp);

        // 右下角缩放手柄
        resizeHandle = new TextView(this);
        resizeHandle.setText("◢");
        resizeHandle.setTextSize(20);
        resizeHandle.setTextColor(YELLOW);
        resizeHandle.setPadding(dp(14), dp(14), dp(6), dp(2));
        FrameLayout.LayoutParams rlp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        rlp.gravity = Gravity.BOTTOM | Gravity.END;
        resizeHandle.setVisibility(View.GONE);
        root.addView(resizeHandle, rlp);

        // 悬浮窗参数
        wlp = new WindowManager.LayoutParams(
                w, h,
                Build.VERSION.SDK_INT >= 26
                        ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                        : WindowManager.LayoutParams.TYPE_PHONE,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                        | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                PixelFormat.TRANSLUCENT);
        wlp.gravity = Gravity.TOP | Gravity.START;
        wlp.x = x;
        wlp.y = y;

        // 拖动 + 点按出控制
        root.setOnTouchListener(new View.OnTouchListener() {
            float downRawX, downRawY; int startX, startY; boolean moved;
            @Override public boolean onTouch(View v, MotionEvent e) {
                switch (e.getAction()) {
                    case MotionEvent.ACTION_DOWN:
                        downRawX = e.getRawX(); downRawY = e.getRawY();
                        startX = wlp.x; startY = wlp.y; moved = false;
                        return true;
                    case MotionEvent.ACTION_MOVE: {
                        int dx = Math.round(e.getRawX() - downRawX);
                        int dy = Math.round(e.getRawY() - downRawY);
                        if (Math.abs(dx) > dp(4) || Math.abs(dy) > dp(4)) moved = true;
                        if (moved) {
                            wlp.x = startX + dx; wlp.y = startY + dy;
                            wm.updateViewLayout(root, wlp);
                        }
                        return true;
                    }
                    case MotionEvent.ACTION_UP:
                        if (moved) { savePos(); }
                        else { toggleControls(); }
                        return true;
                }
                return false;
            }
        });

        // 缩放
        resizeHandle.setOnTouchListener(new View.OnTouchListener() {
            float downRawX, downRawY; int startW, startH;
            @Override public boolean onTouch(View v, MotionEvent e) {
                switch (e.getAction()) {
                    case MotionEvent.ACTION_DOWN:
                        downRawX = e.getRawX(); downRawY = e.getRawY();
                        startW = wlp.width; startH = wlp.height;
                        keepControls();
                        return true;
                    case MotionEvent.ACTION_MOVE:
                        wlp.width = Math.max(dp(80), startW + Math.round(e.getRawX() - downRawX));
                        wlp.height = Math.max(dp(28), startH + Math.round(e.getRawY() - downRawY));
                        wm.updateViewLayout(root, wlp);
                        return true;
                    case MotionEvent.ACTION_UP:
                        savePos();
                        keepControls();
                        return true;
                }
                return false;
            }
        });

        // 深浅滑条
        seek.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override public void onProgressChanged(SeekBar sb, int p, boolean fromUser) {
                float op = (p + 20) / 100f;
                blackView.setAlpha(op);
                prefs.edit().putFloat("opacity", op).apply();
                keepControls();
            }
            @Override public void onStartTrackingTouch(SeekBar sb) { keepControls(); }
            @Override public void onStopTrackingTouch(SeekBar sb) { keepControls(); }
        });

        close.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { stopSelf(); }
        });

        wm.addView(root, wlp);
    }

    private void toggleControls() {
        boolean show = controls.getVisibility() != View.VISIBLE;
        controls.setVisibility(show ? View.VISIBLE : View.GONE);
        resizeHandle.setVisibility(show ? View.VISIBLE : View.GONE);
        handler.removeCallbacks(hideControls);
        if (show) handler.postDelayed(hideControls, 4000);   // 4秒不动自动藏起来
    }

    private void keepControls() {
        handler.removeCallbacks(hideControls);
        handler.postDelayed(hideControls, 4000);
    }

    private void savePos() {
        prefs.edit()
                .putInt("x", wlp.x).putInt("y", wlp.y)
                .putInt("w", wlp.width).putInt("h", wlp.height)
                .apply();
    }

    @Override
    public void onDestroy() {
        isRunning = false;
        handler.removeCallbacks(hideControls);
        if (root != null && wm != null) {
            try { wm.removeView(root); } catch (Exception ignored) {}
        }
        super.onDestroy();
    }

    private int dp(float v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}
