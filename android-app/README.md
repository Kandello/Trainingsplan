# MinMax Android-Hülle

Lädt die Web-App von GitHub Pages und stellt den Pausen-Wecker (`RestAlarm`).

Bauen (Node 24, JDK 21, `ANDROID_HOME` gesetzt):

1. `cd android-app && npm ci && npx cap sync android`
2. Ton neu erzeugen (nur bei Änderung): `node scripts/make-chime.cjs 0.45`
3. `cd android && MINMAX_KEYSTORE=… MINMAX_KEYSTORE_PASSWORD=… MINMAX_VERSION_CODE=10 ./gradlew assembleDebug`
4. Fertige Version: GitHub → Actions → „Android-APK bauen“ (Schlüssel liegt nur als Geheimnis bei GitHub).

## Navigation und lokale Daten

Die WebView lädt die beiden MinMax-Einstiegsadressen auf GitHub Pages.
Andere HTTP- und HTTPS-Ziele öffnen im Browser. Die App verwendet weiterhin
die bisherige Origin, sodass vorhandene WebView-Profile erreichbar bleiben.
Das schützt nicht gegen Änderungen direkt an der veröffentlichten Website.
Android-Backups und Geräteübertragung sind für die App-Daten deaktiviert.
Vor dem Gerätewechsel synchronisieren oder eine Sicherung exportieren.

Der Release-Workflow setzt einen geschützten Standardbranch voraus. Der Build
hat nur Leserechte. Erst der getrennte Veröffentlichungsjob darf das signierte
Artefakt als Release hochladen. Für lokale Tests nach dem Capacitor-Abgleich
im Ordner `android` den Befehl `bash gradlew testDebugUnitTest` verwenden.
