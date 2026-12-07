# MinMax Android-Hülle

Lädt die Web-App von GitHub Pages und stellt den Pausen-Wecker (`RestAlarm`).

Bauen (Node 24, JDK 21, `ANDROID_HOME` gesetzt):

1. `cd android-app && npm ci && npx cap sync android`
2. Ton neu erzeugen (nur bei Änderung): `node scripts/make-chime.cjs 0.45`
3. `cd android && MINMAX_KEYSTORE=… MINMAX_KEYSTORE_PASSWORD=… MINMAX_VERSION_CODE=10 ./gradlew assembleDebug`
4. Fertige Version: GitHub → Actions → „Android-APK bauen“ (Schlüssel liegt nur als Geheimnis bei GitHub).
