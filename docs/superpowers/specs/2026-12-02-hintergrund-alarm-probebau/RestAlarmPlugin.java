package de.kandello.minmax;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioManager;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "RestAlarm")
public class RestAlarmPlugin extends Plugin {

    private PendingIntent intent(int id) {
        Intent i = new Intent(getContext(), RestAlarmReceiver.class);
        return PendingIntent.getBroadcast(getContext(), id, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    @PluginMethod
    public void schedule(PluginCall call) {
        long at = call.getLong("at", 0L);
        int id = call.getInt("id", 1);
        AlarmManager am = (AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
        am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent(id));
        call.resolve();
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        AlarmManager am = (AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
        am.cancel(intent(call.getInt("id", 1)));
        call.resolve();
    }

    @PluginMethod
    public void nativeLog(PluginCall call) {
        SharedPreferences sp = getContext().getSharedPreferences("spike", Context.MODE_PRIVATE);
        JSObject r = new JSObject();
        r.put("log", sp.getString("log", ""));
        if (call.getBoolean("clear", false)) sp.edit().remove("log").apply();
        call.resolve(r);
    }

    @PluginMethod
    public void diag(PluginCall call) {
        Context c = getContext();
        AudioManager am = (AudioManager) c.getSystemService(Context.AUDIO_SERVICE);
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        StringBuilder s = new StringBuilder();
        int mode = am.getRingerMode();
        s.append("Klingelmodus: ").append(mode == AudioManager.RINGER_MODE_NORMAL ? "normal" : mode == AudioManager.RINGER_MODE_VIBRATE ? "Vibration" : "lautlos");
        s.append("\nLautstaerke Benachrichtigung: ").append(am.getStreamVolume(AudioManager.STREAM_NOTIFICATION)).append("/").append(am.getStreamMaxVolume(AudioManager.STREAM_NOTIFICATION));
        s.append("\nLautstaerke Klingelton: ").append(am.getStreamVolume(AudioManager.STREAM_RING)).append("/").append(am.getStreamMaxVolume(AudioManager.STREAM_RING));
        s.append("\nLautstaerke Wecker: ").append(am.getStreamVolume(AudioManager.STREAM_ALARM)).append("/").append(am.getStreamMaxVolume(AudioManager.STREAM_ALARM));
        int f = nm.getCurrentInterruptionFilter();
        s.append("\nBitte nicht stoeren: ").append(f == NotificationManager.INTERRUPTION_FILTER_ALL ? "aus" : "AN (" + f + ")");
        s.append("\nBenachrichtigungen der App an: ").append(nm.areNotificationsEnabled());
        NotificationChannel ch = nm.getNotificationChannel("pause-ende");
        if (ch == null) s.append("\nKanal Pausenende: fehlt");
        else s.append("\nKanal Pausenende: Wichtigkeit ").append(ch.getImportance())
            .append(", Ton ").append(ch.getSound() != null ? "ja" : "NEIN")
            .append(", Vibration ").append(ch.shouldVibrate() ? "ja" : "NEIN");
        String[] keys = {"vibrate_on", "haptic_feedback_enabled", "notification_vibration_intensity", "ring_vibration_intensity", "alarm_vibration_intensity"};
        for (String k : keys) {
            try { s.append("\n").append(k).append(": ").append(Settings.System.getInt(c.getContentResolver(), k)); } catch (Exception e) { }
        }
        PowerManager pm = (PowerManager) c.getSystemService(Context.POWER_SERVICE);
        s.append("\nEnergiesparmodus: ").append(pm.isPowerSaveMode() ? "AN" : "aus");
        s.append("\nAkku-Optimierung fuer App: ").append(pm.isIgnoringBatteryOptimizations(c.getPackageName()) ? "aus (nicht eingeschraenkt)" : "an");
        s.append("\nAndroid ").append(Build.VERSION.RELEASE).append(", ").append(Build.MANUFACTURER).append(" ").append(Build.MODEL);
        JSObject r = new JSObject();
        r.put("text", s.toString());
        call.resolve(r);
    }
}
