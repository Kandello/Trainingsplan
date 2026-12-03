;(function(){
if(window.__spikePanel) return;
var reg = (typeof capacitorExports !== "undefined") && capacitorExports.registerPlugin;
var KEY = "spike.log";
function log(msg){
  var t = new Date().toLocaleTimeString("de-DE");
  var all = JSON.parse(localStorage.getItem(KEY) || "[]"); all.push(t + "  " + msg);
  localStorage.setItem(KEY, JSON.stringify(all.slice(-60))); show();
}
var box, out;
function show(){ if(out) out.textContent = JSON.parse(localStorage.getItem(KEY) || "[]").slice().reverse().join("\n"); }
function btn(txt, fn){ var b = document.createElement("button"); b.textContent = txt;
  b.style.cssText = "display:block;width:100%;margin:6px 0;padding:12px;font:600 15px system-ui;border-radius:10px;border:0;background:#172b44;color:#fff";
  b.onclick = function(){ Promise.resolve().then(fn).catch(function(e){ log("FEHLER: " + (e && (e.message || e.code) || e)); }); }; return b; }
var toggle = document.createElement("button"); toggle.textContent = "Test";
toggle.style.cssText = "position:fixed;left:10px;bottom:120px;z-index:99999;padding:8px 12px;border-radius:999px;border:0;background:#c0392b;color:#fff;font:700 13px system-ui;box-shadow:0 2px 8px #0005";
box = document.createElement("div");
box.style.cssText = "position:fixed;inset:40px 10px 10px;z-index:99998;background:#fff;color:#111;border-radius:14px;padding:12px;overflow:auto;box-shadow:0 8px 30px #0008;display:none;font:14px system-ui";
toggle.onclick = function(){ box.style.display = box.style.display === "none" ? "block" : "none"; if(box.style.display === "block") status(); };
document.body.appendChild(toggle); document.body.appendChild(box); window.__spikePanel = 1;
var info = document.createElement("pre"); info.style.cssText = "white-space:pre-wrap;background:#eef3f8;padding:8px;border-radius:8px;font:12px monospace";
box.appendChild(info);
if(!reg){ info.textContent = "Brücke: NEIN (keine Android-Funktionen auf dieser Seite)"; return; }
var LN = reg("LocalNotifications"), FA = reg("FirebaseAuthentication"), RA = reg("RestAlarm");
var CH = "pause-ende";
async function status(){
  var lines = ["Brücke: ja, Plattform " + window.Capacitor.getPlatform(), "Seite: " + location.href,
    "Online: " + navigator.onLine, "Offline-Speicher (Service Worker) aktiv: " + !!(navigator.serviceWorker && navigator.serviceWorker.controller)];
  try{ lines.push("Benachrichtigungen erlaubt: " + (await LN.checkPermissions()).display); }catch(e){ lines.push("Benachrichtigungen: Fehler " + e.message); }
  try{ lines.push("Exakte Wecker erlaubt: " + (await LN.checkExactNotificationSetting()).exact_alarm); }catch(e){ lines.push("Exakte Wecker: Fehler " + e.message); }
  try{ lines.push("--- Handy-Einstellungen ---", (await RA.diag()).text); }catch(e){ lines.push("Diagnose: Fehler " + e.message); }
  try{ var nl = (await RA.nativeLog({})).log; lines.push("--- Direkt-Alarm-Protokoll ---", nl ? nl.trim() : "(noch leer)"); }catch(e){}
  info.textContent = lines.join("\n");
}
async function prepare(){
  var p = await LN.requestPermissions(); if(p.display !== "granted") throw new Error("Benachrichtigungen nicht erlaubt");
  await LN.createChannel({ id:CH, name:"Pausenende", description:"Ton und Vibration am Ende der Pause", importance:5, visibility:1, sound:"rest_chime.wav", vibration:true });
}
async function plan(id, sec){
  var at = new Date(Date.now() + sec * 1000);
  await LN.schedule({ notifications:[{ id:id, title:"Pause vorbei", body:"Test " + id + ", geplant für " + at.toLocaleTimeString("de-DE"),
    channelId:CH, sound:"rest_chime.wav", schedule:{ at:at, allowWhileIdle:true } }] });
  return at;
}
box.appendChild(btn("1  Alarm in 30 s (dann Bildschirm sperren)", async function(){
  await prepare(); var id = 100 + Math.floor(Date.now() / 1000) % 100000; var at = await plan(id, 30); log("Test 1: Benachrichtigungs-Alarm (id " + id + ") geplant für " + at.toLocaleTimeString("de-DE")); }));
box.appendChild(btn("6  Direkt-Alarm in 30 s (zweiter Weg, ohne Benachrichtigung)", async function(){
  var at = new Date(Date.now() + 30000); await RA.schedule({ at:at.getTime(), id:6 }); log("Test 6: Direkt-Alarm geplant für " + at.toLocaleTimeString("de-DE") + ". Danach \"Status neu laden\" tippen"); }));
box.appendChild(btn("2  Abbrechen: Alarm in 30 s, nach 10 s abgebrochen", async function(){
  await prepare(); var at = await plan(2, 30); log("Test 2: geplant für " + at.toLocaleTimeString("de-DE") + ", Abbruch in 10 s. Erwartet: KEIN Alarm");
  setTimeout(function(){ LN.cancel({ notifications:[{ id:2 }] }).then(function(){ log("Test 2: abgebrochen"); }, function(e){ log("Test 2: Abbruch FEHLER " + e.message); }); }, 10000); }));
box.appendChild(btn("3  Neustart: erst 60 s, sofort neu auf 20 s", async function(){
  await prepare(); await plan(3, 60); var at = await plan(3, 20); log("Test 3: neu geplant für " + at.toLocaleTimeString("de-DE") + ". Erwartet: genau EIN Alarm"); }));
box.appendChild(btn("4  Serie: 5 Alarme im Abstand von 70 s", async function(){
  await prepare(); for(var i = 0; i < 5; i++) await plan(10 + i, 70 * (i + 1)); log("Test 4: 5 Alarme geplant, letzter in ca. 6 Min. Erwartet: jeder gleich laut"); }));
box.appendChild(btn("5  Google-Anmeldung testen", async function(){
  log("Test 5: Anmeldung startet");
  var r = await FA.signInWithGoogle({ skipNativeAuth:true });
  var tok = r && r.credential && r.credential.idToken; if(!tok) throw new Error("Kein Anmelde-Token erhalten");
  log("Test 5: Google-Konto bestätigt, prüfe bei Firebase …");
  var V = "12.19.0", appM = await import("https://www.gstatic.com/firebasejs/" + V + "/firebase-app.js"),
      authM = await import("https://www.gstatic.com/firebasejs/" + V + "/firebase-auth.js");
  var app = appM.getApps().find(function(a){ return a.name === "spike"; }) || appM.initializeApp(window.FIREBASE_CONFIG, "spike");
  var auth; try{ auth = authM.initializeAuth(app, { persistence:authM.inMemoryPersistence }); }catch(e){ auth = authM.getAuth(app); }
  var cred = await authM.signInWithCredential(auth, authM.GoogleAuthProvider.credential(tok));
  log("Test 5: ERFOLG, Firebase meldet " + cred.user.email);
  await authM.signOut(auth); try{ await FA.signOut(); }catch(e){}
}));
box.appendChild(btn("Status neu laden", status));
box.appendChild(btn("Protokoll leeren", function(){ localStorage.removeItem(KEY); show(); return RA.nativeLog({ clear:true }).then(status); }));
out = document.createElement("pre"); out.style.cssText = "white-space:pre-wrap;font:12px monospace;margin-top:8px"; box.appendChild(out);
LN.addListener("localNotificationReceived", function(n){ log("Benachrichtigungs-Alarm ausgelöst (id " + n.id + ")"); });
LN.addListener("localNotificationActionPerformed", function(a){ log("Benachrichtigung angetippt (id " + a.notification.id + ")"); });
show();
})();
