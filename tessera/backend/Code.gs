/**
 * Backend tessera fedeltà Al Mokka — Google Apps Script
 * Dati in un Google Sheet privato. Gratis, nessun server.
 *
 * ATTIVAZIONE (una volta sola):
 * 1. sheets.new → rinomina il foglio in basso in "tessere"
 * 2. Estensioni → Apps Script → incolla questo file
 * 3. Esegui una volta la funzione setup() e autorizza
 * 4. Imposta il PIN: Impostazioni progetto → Proprietà script → PIN = <pin scelto>
 * 5. Distribuisci → Nuova distribuzione → App web → Esegui come: me,
 *    Accesso: Chiunque → copia l'URL /exec
 * 6. Incolla l'URL in API_URL dentro tessera/index.html e tessera/negozio.html
 */

var TOTAL = 10; // timbri per completare la tessera
var REWARD = 'Premio fedeltà [da definire]'; // es. "Sconto 10% sul prossimo acquisto"
var MIN_SECONDS_BETWEEN_STAMPS = 60; // anti doppio-timbro

function setup() {
  var sh = sheet_();
  if (sh.getLastRow() === 0) {
    sh.appendRow(['id', 'nome', 'timbri', 'creata', 'ultimo_timbro', 'premi_riscattati']);
  }
}

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  return ss.getSheetByName('tessere') || ss.insertSheet('tessere');
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function findRow_(sh, id) {
  var data = sh.getDataRange().getValues();
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][0]).toUpperCase() === id) return { row: i + 1, v: data[i] };
  }
  return null;
}

function newId_(sh) {
  var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // niente 0/O/1/I
  for (var t = 0; t < 20; t++) {
    var id = '';
    for (var i = 0; i < 6; i++) id += chars.charAt(Math.floor(Math.random() * chars.length));
    if (!findRow_(sh, id)) return id;
  }
  throw new Error('id');
}

// Lettura tessera (pubblica, sola lettura, nessun dato sensibile)
function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.action !== 'get' || !p.id) return json_({ ok: false, error: 'richiesta' });
  var hit = findRow_(sheet_(), String(p.id).toUpperCase());
  if (!hit) return json_({ ok: false, error: 'notfound' });
  return json_({
    ok: true, id: hit.v[0], name: hit.v[1] || '',
    stamps: Number(hit.v[2]) || 0, total: TOTAL, reward: REWARD
  });
}

// Azioni del negozio (richiedono PIN, verificato qui sul server)
function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var b = JSON.parse(e.postData.contents || '{}');
    var pinOk = PropertiesService.getScriptProperties().getProperty('PIN');
    if (!pinOk || String(b.pin) !== String(pinOk)) return json_({ ok: false, error: 'pin' });

    var sh = sheet_();
    if (sh.getLastRow() === 0) setup();

    if (b.action === 'new') {
      var id = newId_(sh);
      var nome = String(b.name || '').replace(/[<>]/g, '').slice(0, 30);
      sh.appendRow([id, nome, 0, new Date(), '', 0]);
      return json_({ ok: true, id: id, total: TOTAL });
    }

    var hit = findRow_(sh, String(b.id || '').toUpperCase());
    if (!hit) return json_({ ok: false, error: 'notfound' });

    if (b.action === 'stamp') {
      var last = hit.v[4];
      if (last && (new Date() - new Date(last)) / 1000 < MIN_SECONDS_BETWEEN_STAMPS) {
        return json_({ ok: false, error: 'troppopresto' });
      }
      var n = (Number(hit.v[2]) || 0) + 1;
      if (n > TOTAL) n = TOTAL;
      sh.getRange(hit.row, 3).setValue(n);
      sh.getRange(hit.row, 5).setValue(new Date());
      return json_({ ok: true, stamps: n, total: TOTAL, reward: REWARD, name: hit.v[1] || '' });
    }

    if (b.action === 'redeem') {
      sh.getRange(hit.row, 3).setValue(0);
      sh.getRange(hit.row, 6).setValue((Number(hit.v[5]) || 0) + 1);
      return json_({ ok: true, total: TOTAL });
    }

    return json_({ ok: false, error: 'azione' });
  } catch (err) {
    return json_({ ok: false, error: 'server' });
  } finally {
    lock.releaseLock();
  }
}
