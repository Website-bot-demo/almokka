/**
 * Backend tessera fedeltà Al Mokka — Google Apps Script
 * Dati in un Google Sheet privato. Gratis, nessun server.
 *
 * ATTIVAZIONE (una volta sola):
 * 1. sheets.new → rinomina il foglio in basso in "tessere"
 * 2. Estensioni → Apps Script → incolla questo file
 * 3. Esegui una volta la funzione setup() e autorizza
 * 4. Imposta la chiave segreta del negozio: Impostazioni progetto →
 *    Proprietà script → KEY = <20+ caratteri a caso>
 *    (la stessa che finirà nel link segreto del pannello: negozio.html?k=<KEY>)
 * 5. Distribuisci → Nuova distribuzione → App web → Esegui come: me,
 *    Accesso: Chiunque → copia l'URL /exec
 * 6. Incolla l'URL in API_URL dentro tessera/index.html e tessera/negozio.html
 */

var TOTAL = 10; // timbri per completare la tessera
var REWARD = 'Premio fedeltà [da definire]'; // es. "Sconto 10% sul prossimo acquisto"
var MIN_SECONDS_BETWEEN_STAMPS = 60; // anti doppio-timbro
var SEND_EMAILS = true; // email di cortesia a ogni timbro (se il cliente ha lasciato l'email)
var CARD_URL = 'https://almokka.it/tessera/?c=';
var SENDER = { name: 'Al Mokka Abbigliamento', email: 'tessera@almokka.it' }; // mittente Brevo (dominio autenticato)
var REPLY_TO = { name: 'Al Mokka Abbigliamento', email: 'almokka2011@gmail.com' }; // le risposte dei clienti arrivano alla casella del negozio
// La chiave Brevo NON va nel codice: Impostazioni progetto -> Proprieta' script -> BREVO_KEY
// Regola: niente invio dal Gmail del proprietario dello script. Senza BREVO_KEY le email non partono.

function setup() {
  var sh = sheet_();
  if (sh.getLastRow() === 0) {
    sh.appendRow(['id', 'nome', 'timbri', 'creata', 'ultimo_timbro', 'premi_riscattati', 'email']);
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

function sendMail_(to, nome, subject, text) {
  var key = PropertiesService.getScriptProperties().getProperty('BREVO_KEY');
  if (!key || !to) return false;
  var res = UrlFetchApp.fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'api-key': key, accept: 'application/json' },
    payload: JSON.stringify({
      sender: SENDER, replyTo: REPLY_TO,
      to: [{ email: to, name: nome || undefined }],
      subject: subject, textContent: text
    })
  });
  return res.getResponseCode() < 300;
}

// Prova manuale dall'editor: invia un'email di test all'indirizzo indicato
function provaEmail() {
  var ok = sendMail_('armanalamkebab@gmail.com', 'Prova', 'Prova tessera Al Mokka', 'Email di prova inviata tramite Brevo da ' + SENDER.email + '.');
  Logger.log(ok ? 'Inviata' : 'NON inviata: manca BREVO_KEY o errore Brevo');
}

function mailStamp_(email, nome, stamps, completa, id) {
  if (!SEND_EMAILS || !email) return;
  try {
    var manca = TOTAL - stamps;
    var saluto = nome ? 'Ciao ' + nome + '!' : 'Ciao!';
    var subject = completa
      ? '🎉 Tessera completa! Il tuo premio ti aspetta da Al Mokka'
      : 'Grazie per l\'acquisto! Timbro ' + stamps + ' di ' + TOTAL + ' · Al Mokka';
    var body = saluto + '\n\n' +
      (completa
        ? 'Hai completato la tessera fedeltà: ' + TOTAL + ' timbri su ' + TOTAL + '!\nIl tuo premio: ' + REWARD + '\nPassa in negozio per ritirarlo.'
        : 'Grazie per il tuo acquisto di oggi da Al Mokka Abbigliamento.\nHai ' + stamps + ' timbri su ' + TOTAL + ': te ne ' + (manca === 1 ? 'manca solo 1' : 'mancano ' + manca) + ' per il premio (' + REWARD + ').') +
      '\n\nLa tua tessera: ' + CARD_URL + id +
      '\n\nAl Mokka Abbigliamento · Via del Trullo 288, Roma' +
      '\nRicevi questa email perché hai lasciato il tuo indirizzo per la tessera fedeltà. Per non riceverla più, dillo in negozio.';
    sendMail_(email, nome, subject, body);
  } catch (e) { /* l'email non deve mai bloccare il timbro */ }
}

function mailWelcome_(email, nome, id) {
  if (!SEND_EMAILS || !email) return;
  try {
    var body = (nome ? 'Ciao ' + nome + '!' : 'Ciao!') + '\n\n' +
      'Benvenuto nella tessera fedeltà di Al Mokka Abbigliamento.\n' +
      'A ogni acquisto ricevi un timbro: al ' + TOTAL + '° c\'è il premio (' + REWARD + ').\n\n' +
      'Ecco la tua tessera, salvala o aggiungila alla schermata Home del telefono:\n' + CARD_URL + id +
      '\nIl tuo codice: ' + id +
      '\n\nAl Mokka Abbigliamento · Via del Trullo 288, Roma' +
      '\nRicevi questa email perché hai lasciato il tuo indirizzo per la tessera fedeltà. Per non ricevere più email, dillo in negozio.';
    sendMail_(email, nome, '🧵 La tua tessera fedeltà Al Mokka · codice ' + id, body);
  } catch (e) { /* l'email non deve mai bloccare la creazione */ }
}

// Storico: ogni azione con data e ora (foglio "storico")
function log_(id, nome, azione, timbri, premi) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sh = ss.getSheetByName('storico') || ss.insertSheet('storico');
    if (sh.getLastRow() === 0) sh.appendRow(['data_ora', 'id', 'nome', 'azione', 'timbri', 'premi_riscattati']);
    sh.appendRow([new Date(), id, nome, azione, timbri, premi]);
  } catch (e) { /* lo storico non deve mai bloccare l'azione */ }
}

function history_(id, max) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('storico');
  if (!sh || sh.getLastRow() < 2) return [];
  var rows = sh.getDataRange().getValues(), out = [];
  for (var r = rows.length - 1; r >= 1 && out.length < max; r--) {
    if (id && String(rows[r][1]).toUpperCase() !== id) continue;
    out.push({ ts: rows[r][0] ? new Date(rows[r][0]).getTime() : 0, id: String(rows[r][1]), name: String(rows[r][2] || ''),
      action: String(rows[r][3] || ''), stamps: Number(rows[r][4]) || 0, redeemed: Number(rows[r][5]) || 0 });
  }
  return out;
}

// Lettura tessera (pubblica, sola lettura; non espone l'email)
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

// Azioni del negozio (richiedono la chiave, verificata qui sul server)
function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var b = JSON.parse(e.postData.contents || '{}');
    var keyOk = PropertiesService.getScriptProperties().getProperty('KEY');
    if (!keyOk || String(b.key) !== String(keyOk)) return json_({ ok: false, error: 'key' });

    var sh = sheet_();
    if (sh.getLastRow() === 0) setup();

    if (b.action === 'new') {
      var id = newId_(sh);
      var nome = String(b.name || '').replace(/[<>]/g, '').slice(0, 30);
      var email = String(b.email || '').trim().slice(0, 80);
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) email = '';
      if (!/\S+\s+\S+/.test(nome)) return json_({ ok: false, error: 'nome' });
      sh.appendRow([id, nome, 0, new Date(), '', 0, email]);
      mailWelcome_(email, nome, id);
      log_(id, nome, 'Tessera creata', 0, 0);
      return json_({ ok: true, id: id, name: nome, total: TOTAL });
    }

    // Elenco di tutte le tessere per il proprietario (solo lettura, con chiave)
    if (b.action === 'list') {
      var rows = sh.getDataRange().getValues(), out = [];
      for (var r = 1; r < rows.length; r++) {
        if (!rows[r][0]) continue;
        out.push({
          id: String(rows[r][0]), name: String(rows[r][1] || ''),
          stamps: Number(rows[r][2]) || 0,
          created: rows[r][3] ? new Date(rows[r][3]).getTime() : 0,
          last: rows[r][4] ? new Date(rows[r][4]).getTime() : 0,
          redeemed: Number(rows[r][5]) || 0,
          hasEmail: !!rows[r][6]
        });
      }
      return json_({ ok: true, total: TOTAL, reward: REWARD, cards: out });
    }

    // Storico: di una tessera (con id) o ultime attivita' di tutte (senza id)
    if (b.action === 'history') {
      var hid = String(b.id || '').toUpperCase();
      return json_({ ok: true, total: TOTAL, events: history_(hid, hid ? 300 : 60) });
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
      mailStamp_(String(hit.v[6] || ''), String(hit.v[1] || ''), n, n >= TOTAL, String(hit.v[0]));
      log_(String(hit.v[0]), String(hit.v[1] || ''), n >= TOTAL ? 'Timbro (tessera completa)' : 'Timbro', n, Number(hit.v[5]) || 0);
      return json_({ ok: true, stamps: n, total: TOTAL, reward: REWARD, name: hit.v[1] || '' });
    }

    if (b.action === 'redeem') {
      sh.getRange(hit.row, 3).setValue(0);
      sh.getRange(hit.row, 6).setValue((Number(hit.v[5]) || 0) + 1);
      log_(String(hit.v[0]), String(hit.v[1] || ''), 'Premio ritirato (con ' + (Number(hit.v[2]) || 0) + ' timbri)', 0, (Number(hit.v[5]) || 0) + 1);
      return json_({ ok: true, total: TOTAL });
    }

    return json_({ ok: false, error: 'azione' });
  } catch (err) {
    return json_({ ok: false, error: 'server' });
  } finally {
    lock.releaseLock();
  }
}
