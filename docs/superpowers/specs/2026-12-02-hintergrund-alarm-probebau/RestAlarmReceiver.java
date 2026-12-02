package de.kandello.minmax;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;

/** Probebau: Pausenende ohne Benachrichtigung – Ton und Vibration direkt. */
public class RestAlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        final PendingResult pending = goAsync();
        StringBuilder log = new StringBuilder();
        AudioManager am = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
        int mode = am.getRingerMode();
        log.append("Direkt-Alarm ausgeloest, Klingelmodus ").append(mode == AudioManager.RINGER_MODE_NORMAL ? "normal" : mode == AudioManager.RINGER_MODE_VIBRATE ? "Vibration" : "lautlos");
        MediaPlayer mp = null;
        if (mode == AudioManager.RINGER_MODE_NORMAL) {
            try {
                mp = new MediaPlayer();
                mp.setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
                mp.setDataSource(context, Uri.parse("android.resource://" + context.getPackageName() + "/" + R.raw.rest_chime));
                mp.prepare();
                mp.start();
                log.append(", Ton gestartet");
            } catch (Exception e) {
                log.append(", Ton FEHLER ").append(e.getMessage());
            }
        }
        try {
            Vibrator vib = Build.VERSION.SDK_INT >= 31
                ? ((VibratorManager) context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE)).getDefaultVibrator()
                : (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
            VibrationEffect fx = VibrationEffect.createWaveform(new long[]{0, 400, 150, 400}, -1);
            if (Build.VERSION.SDK_INT >= 33) {
                vib.vibrate(fx, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_ALARM));
            } else {
                vib.vibrate(fx, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());
            }
            log.append(", Vibration gestartet");
        } catch (Exception e) {
            log.append(", Vibration FEHLER ").append(e.getMessage());
        }
        SharedPreferences sp = context.getSharedPreferences("spike", Context.MODE_PRIVATE);
        sp.edit().putString("log", sp.getString("log", "") + "\n" + new java.text.SimpleDateFormat("HH:mm:ss").format(new java.util.Date()) + "  " + log).apply();
        final MediaPlayer player = mp;
        new Handler(Looper.getMainLooper()).postDelayed(() -> {
            if (player != null) player.release();
            pending.finish();
        }, 2500);
    }
}
