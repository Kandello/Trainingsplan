package de.kandello.minmax;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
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

/**
 * Pausenende: Ton und Vibration direkt, ohne Benachrichtigung.
 * Ton nur bei Klingelmodus normal (Wecker-Kanal), Vibration immer (1 s).
 */
public class RestAlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        final PendingResult pending = goAsync();
        AudioManager am = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
        MediaPlayer mp = null;
        if (am.getRingerMode() == AudioManager.RINGER_MODE_NORMAL) {
            try {
                mp = new MediaPlayer();
                mp.setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
                mp.setDataSource(context, Uri.parse("android.resource://" + context.getPackageName() + "/" + R.raw.rest_chime));
                mp.prepare();
                mp.start();
            } catch (Exception e) {
                if (mp != null) mp.release();
                mp = null;
            }
        }
        try {
            Vibrator vib = Build.VERSION.SDK_INT >= 31
                ? ((VibratorManager) context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE)).getDefaultVibrator()
                : (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
            VibrationEffect fx = VibrationEffect.createOneShot(1000, VibrationEffect.DEFAULT_AMPLITUDE);
            if (Build.VERSION.SDK_INT >= 33) {
                vib.vibrate(fx, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_ALARM));
            } else {
                vib.vibrate(fx, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());
            }
        } catch (Exception e) {
            // Ohne Vibrator bleibt es beim Ton.
        }
        final MediaPlayer player = mp;
        new Handler(Looper.getMainLooper()).postDelayed(() -> {
            if (player != null) player.release();
            pending.finish();
        }, 2500);
    }
}
