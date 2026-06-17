package com.asa.zhezimu;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * 主界面：引导开悬浮窗权限 → 一键打开/关闭遮挡条。
 * 马卡龙黄卡通配色，界面全部用代码生成（不依赖布局文件，方便手动打包）。
 */
public class MainActivity extends Activity {

    private static final int YELLOW = Color.parseColor("#FBD85D");
    private static final int YELLOW_DARK = Color.parseColor("#8A6A00");
    private static final int BG = Color.parseColor("#FFFBEE");

    private TextView statusText;
    private Button mainBtn;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Android 13+ 通知权限（前台服务的通知用，不给也不影响遮挡功能）
        if (Build.VERSION.SDK_INT >= 33) {
            requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 1);
        }

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(BG);
        int pad = dp(32);
        root.setPadding(pad, pad, pad, pad);

        // 标题
        TextView title = new TextView(this);
        title.setText("遮字幕");
        title.setTextSize(34);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setTextColor(YELLOW_DARK);
        title.setGravity(Gravity.CENTER);
        root.addView(title, lp());

        TextView sub = new TextView(this);
        sub.setText("看剧时挡住中文字幕的小黑条");
        sub.setTextSize(14);
        sub.setTextColor(Color.parseColor("#B09A50"));
        sub.setGravity(Gravity.CENTER);
        sub.setPadding(0, dp(6), 0, dp(40));
        root.addView(sub, lp());

        // 状态说明
        statusText = new TextView(this);
        statusText.setTextSize(14);
        statusText.setTextColor(Color.parseColor("#7A6A30"));
        statusText.setGravity(Gravity.CENTER);
        statusText.setPadding(0, 0, 0, dp(20));
        root.addView(statusText, lp());

        // 主按钮（圆角黄色大按钮）
        mainBtn = new Button(this);
        mainBtn.setTextSize(17);
        mainBtn.setTypeface(Typeface.DEFAULT_BOLD);
        mainBtn.setTextColor(YELLOW_DARK);
        mainBtn.setAllCaps(false);
        GradientDrawable btnBg = new GradientDrawable();
        btnBg.setColor(YELLOW);
        btnBg.setCornerRadius(dp(28));
        mainBtn.setBackground(btnBg);
        mainBtn.setPadding(dp(36), dp(14), dp(36), dp(14));
        LinearLayout.LayoutParams blp = lp();
        blp.gravity = Gravity.CENTER;
        root.addView(mainBtn, blp);

        // 用法提示
        TextView help = new TextView(this);
        help.setText("\n用法：打开遮挡条后切到视频软件\n手指按住黑条可拖动位置\n点一下黑条出现调节按钮（深浅 / 大小 / 关闭）");
        help.setTextSize(12);
        help.setTextColor(Color.parseColor("#B0A070"));
        help.setGravity(Gravity.CENTER);
        help.setPadding(0, dp(28), 0, 0);
        root.addView(help, lp());

        setContentView(root);

        mainBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                if (!Settings.canDrawOverlays(MainActivity.this)) {
                    // 第一步：去系统设置开「悬浮窗」开关
                    Intent it = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                            Uri.parse("package:" + getPackageName()));
                    startActivity(it);
                } else if (OverlayService.isRunning) {
                    stopService(new Intent(MainActivity.this, OverlayService.class));
                    mainBtn.postDelayed(new Runnable() {
                        @Override public void run() { refresh(); }
                    }, 300);
                } else {
                    Intent it = new Intent(MainActivity.this, OverlayService.class);
                    if (Build.VERSION.SDK_INT >= 26) startForegroundService(it); else startService(it);
                    mainBtn.postDelayed(new Runnable() {
                        @Override public void run() { refresh(); }
                    }, 300);
                }
            }
        });
    }

    @Override
    protected void onResume() {
        super.onResume();
        refresh();
    }

    private void refresh() {
        if (!Settings.canDrawOverlays(this)) {
            statusText.setText("第一步：需要开启「悬浮窗」权限\n点下面按钮 → 在列表里找到「遮字幕」→ 打开开关 → 返回");
            mainBtn.setText("去开启悬浮窗权限");
        } else if (OverlayService.isRunning) {
            statusText.setText("遮挡条正在工作 ✓\n现在切到视频软件去看剧吧");
            mainBtn.setText("关闭遮挡条");
        } else {
            statusText.setText("权限已就绪 ✓");
            mainBtn.setText("打开遮挡条");
        }
    }

    private LinearLayout.LayoutParams lp() {
        return new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT);
    }

    private int dp(float v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}
