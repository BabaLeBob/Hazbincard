/* Hazbincard – couche réseau du multijoueur en ligne.
   GitHub Pages n'a pas de serveur : on passe par un broker MQTT public (WebSocket sécurisé) via mqtt.js.
   - Salles publiques : message « retained » sur  hazbincard-optch/v1/lobby/<id>  (effacé automatiquement si l'hôte se déconnecte, grâce au « will »).
   - Une salle = 3 canaux : /in (vers l'hôte), /c/<client> (réponses privées de l'hôte), /pub (journal, chat, vue spectateur).
   Pour utiliser ton propre broker : localStorage.setItem("hazbin-broker", "wss://mon-broker:8884/mqtt")  (ou ?broker=wss://… dans l'URL). */
(function (root) {
"use strict";
const NS = "hazbincard-optch/v1";
const BROKERS = ["wss://broker.emqx.io:8084/mqtt", "wss://broker.hivemq.com:8884/mqtt"];
const T = {
  lobby: id => `${NS}/lobby/${id}`, lobbyTous: `${NS}/lobby/+`,
  in: id => `${NS}/r/${id}/in`, pub: id => `${NS}/r/${id}/pub`, c: (id, cid) => `${NS}/r/${id}/c/${cid}`
};
const brokers = () => {
  const q = new URLSearchParams(location.search).get("broker"), m = localStorage.getItem("hazbin-broker");
  return q ? [q] : m ? [m] : BROKERS;
};
const rid = n => [...crypto.getRandomValues(new Uint8Array(n))].map(x => "abcdefghijkmnpqrstuvwxyz23456789"[x % 32]).join("");
const correspond = (filtre, topic) => {
  const f = filtre.split("/"), t = topic.split("/");
  return f.every((x, i) => x === "+" ? i < t.length : x === t[i]) && f.length === t.length;
};

class Lien {
  constructor() { this.c = null; this.abos = []; this.surEtat = null; }
  async ouvrir(will) {
    let derniere;
    for (const url of brokers()) { try { await this._co(url, will); this.url = url; return url; } catch (e) { derniere = e; } }
    throw derniere || new Error("Aucun serveur joignable");
  }
  _co(url, will) {
    return new Promise((ok, ko) => {
      if (typeof mqtt === "undefined") return ko(new Error("mqtt.js non chargé (CDN bloqué ?)"));
      const c = mqtt.connect(url, { clientId: "hzb-" + rid(10), clean: true, connectTimeout: 7000, reconnectPeriod: 0, keepalive: 20, will });
      let fini = false;
      c.once("connect", () => { fini = true; c.options.reconnectPeriod = 2000; this.c = c; ok(); });
      c.on("error", e => { if (!fini) { fini = true; c.end(true); ko(e); } });
      c.on("close", () => { if (!fini) { fini = true; ko(new Error("Connexion refusée")); } else this.surEtat && this.surEtat(false); });
      c.on("connect", () => { this.surEtat && this.surEtat(true); });
      c.on("message", (topic, buf) => {
        let m = null; const s = buf.toString();
        if (s) { try { m = JSON.parse(s); } catch { return; } }
        this.abos.forEach(a => { if (correspond(a.filtre, topic)) a.cb(m, topic); });
      });
    });
  }
  sub(filtre, cb) { this.abos.push({ filtre, cb }); this.c.subscribe(filtre); }
  unsub(filtre) { this.abos = this.abos.filter(a => a.filtre !== filtre); this.c && this.c.unsubscribe(filtre); }
  pub(topic, obj, retain = false) { if (this.c && this.c.connected) this.c.publish(topic, obj == null ? "" : JSON.stringify(obj), { qos: 0, retain }); }
  fermer() { try { this.c && this.c.end(true); } catch {} this.c = null; this.abos = []; }
}
root.Reseau = { Lien, T, NS, rid };
})(window);
