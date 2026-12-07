package de.kandello.minmax;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Pausen-Wecker: ein exakter Systemwecker je Kennung; neu setzen überschreibt, cancel löscht. */
@CapacitorPlugin(name = "RestAlarm")
public class RestAlarmPlugin extends Plugin {

    private PendingIntent intent(int id) {
        Intent i = new Intent(getContext(), RestAlarmReceiver.class);
        return PendingIntent.getBroadcast(getContext(), id, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private AlarmManager alarms() {
        return (AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
    }

    @PluginMethod
    public void schedule(PluginCall call) {
        Long at = call.getLong("at");
        if (at == null || at <= 0) {
            call.reject("at fehlt");
            return;
        }
        int id = call.getInt("id", 1);
        try {
            alarms().setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent(id));
            call.resolve();
        } catch (SecurityException e) {
            call.reject("Exakte Wecker nicht erlaubt", e);
        }
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        alarms().cancel(intent(call.getInt("id", 1)));
        call.resolve();
    }
}
