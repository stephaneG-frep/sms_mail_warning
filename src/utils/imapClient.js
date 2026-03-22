// ─────────────────────────────────────────────────────────────────────────────
//  IMAP over TLS (port 993) — react-native-tcp-socket v6
//  Gmail : Atom Feed via HTTPS (contourne les problèmes TLS Android)
// ─────────────────────────────────────────────────────────────────────────────
import TcpSocket from 'react-native-tcp-socket';

export const IMAP_PRESETS = {
  gmail:   { host: 'imap.gmail.com',        port: 993, useAtom: true,  starttls: false, label: 'Gmail' },
  outlook: { host: 'outlook.office365.com', port: 993, useAtom: false, starttls: false, useOAuth: true,  label: 'Outlook / Hotmail' },
  yahoo:   { host: 'imap.mail.yahoo.com',   port: 993, useAtom: false, starttls: false, unsupported: true, label: 'Yahoo Mail' },
  icloud:  { host: 'imap.mail.me.com',      port: 143, useAtom: false, starttls: true,  label: 'iCloud Mail' },
  orange:  { host: 'imap.orange.fr',        port: 143, useAtom: false, starttls: true,  label: 'Orange' },
  free:    { host: 'imap.free.fr',          port: 143, useAtom: false, starttls: true,  label: 'Free' },
  sfr:     { host: 'imap.sfr.fr',          port: 143, useAtom: false, starttls: true,  label: 'SFR' },
  laposte: { host: 'imap.laposte.net',      port: 143, useAtom: false, starttls: true,  label: 'La Poste' },
  custom:  { host: '',                      port: 993, useAtom: false, starttls: false, label: 'Autre (personnalisé)' },
};

// ═══════════════════════════════════════════════════════════════════════════════
//  GMAIL ATOM FEED CLIENT (HTTPS — no raw TLS needed)
// ═══════════════════════════════════════════════════════════════════════════════
function decodeXmlEntities(str) {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n)));
}

function parseAtomFeed(xml) {
  const emails = [];
  const entryRe = /<entry>([\s\S]*?)<\/entry>/g;
  let uid = 1;
  let match;
  while ((match = entryRe.exec(xml)) !== null) {
    const entry = match[1];
    const get = (tag) => {
      const m = entry.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`));
      return m ? decodeXmlEntities(m[1].trim()) : '';
    };
    const title   = get('title');
    const summary = get('summary');
    const name    = get('name');
    const email   = get('email');
    const issued  = get('issued') || get('modified');
    const from    = name && email ? `${name} <${email}>` : (email || name || 'Inconnu');
    emails.push({ uid: uid++, subject: title || '(sans objet)', from, date: issued, body: summary, flags: [] });
  }
  return emails;
}

export class GmailAtomClient {
  constructor({ user, pass }) {
    this.user = user;
    this.pass = pass.replace(/\s/g, '');
    this._onStatus = null;
  }

  setStatusCallback(cb) { this._onStatus = cb; }
  _status(msg) { this._onStatus && this._onStatus(msg); }

  async connect() { this._status('Connexion Gmail…'); }
  async login()   { this._status('Authentification…'); }

  async select() {
    this._status('Chargement des emails…');
    const creds = btoa(`${this.user}:${this.pass}`);
    const res = await fetch('https://mail.google.com/mail/feed/atom', {
      headers: { Authorization: `Basic ${creds}` },
    });
    if (res.status === 401) {
      throw new Error(
        'Accès Gmail refusé (401).\n\n' +
        '• Vérifiez que IMAP est activé dans Gmail\n' +
        '• Utilisez un Mot de passe d\'application (16 car.)\n' +
        '  myaccount.google.com → Sécurité → Mots de passe des applications'
      );
    }
    if (!res.ok) throw new Error(`Erreur Gmail (${res.status})`);
    const xml = await res.text();
    this._emails = parseAtomFeed(xml);
    this._status('');
    return this._emails.length;
  }

  async fetchHeaders() {
    return this._emails || [];
  }

  async fetchBody(uid) {
    // Atom feed only gives a snippet — return it as the body
    const email = (this._emails || []).find(e => e.uid === uid);
    return email?.body || '';
  }

  async logout() { this._emails = null; }
}

// ═══════════════════════════════════════════════════════════════════════════════
//  IMAP STRING/LIST MINI-PARSER
// ═══════════════════════════════════════════════════════════════════════════════
function parseString(s, i) {
  while (i < s.length && s[i] === ' ') i++;
  if (i >= s.length) return [null, i];
  if (s.slice(i, i + 3) === 'NIL') return [null, i + 3];
  if (s[i] === '"') {
    let j = i + 1, out = '';
    while (j < s.length && s[j] !== '"') {
      if (s[j] === '\\') j++;
      out += s[j++];
    }
    return [out, j + 1];
  }
  let end = i;
  while (end < s.length && !' ()\r\n'.includes(s[end])) end++;
  return [s.slice(i, end) || null, end];
}

function parseList(s, i) {
  while (i < s.length && s[i] === ' ') i++;
  if (s.slice(i, i + 3) === 'NIL') return [null, i + 3];
  if (s[i] !== '(') return parseString(s, i);
  i++;
  const items = [];
  while (i < s.length && s[i] !== ')') {
    while (i < s.length && s[i] === ' ') i++;
    if (s[i] === '(') { const [sub, ni] = parseList(s, i); items.push(sub); i = ni; }
    else { const [val, ni] = parseString(s, i); items.push(val); i = ni; }
  }
  return [items, i + 1];
}

function formatAddress(addrList) {
  if (!Array.isArray(addrList) || !addrList[0]) return '';
  const addr = Array.isArray(addrList[0]) ? addrList[0] : addrList;
  const name = addr[0] || '', local = addr[2] || '', dom = addr[3] || '';
  const email = local && dom ? `${local}@${dom}` : '';
  if (name && email) return `${name} <${email}>`;
  return email || name;
}

function parseEnvelope(line) {
  const m = line.match(/ENVELOPE \(/i);
  if (!m) return null;
  const start = line.indexOf('(', m.index + m[0].length - 1);
  if (start === -1) return null;
  try {
    const [items] = parseList(line, start);
    if (!Array.isArray(items)) return null;
    return { date: items[0] || '', subject: items[1] || '(sans objet)', from: formatAddress(items[2]), to: formatAddress(items[5]) };
  } catch (_) { return null; }
}

// ═══════════════════════════════════════════════════════════════════════════════
//  STANDARD IMAP CLIENT (TCP TLS)
// ═══════════════════════════════════════════════════════════════════════════════
export class IMAPClient {
  constructor({ host, port, user, pass, starttls = false, tlsNoCheck = false }) {
    this.host = host; this.port = port; this.user = user; this.pass = pass;
    this.starttls = starttls; this.tlsNoCheck = tlsNoCheck;
    this._socket = null; this._tag = 0; this._buf = '';
    this._pending = null; this._greeted = false; this._onStatus = null;
    this._greetResolve = null; this._startTlsResolve = null; this._startTlsReject = null;
  }

  setStatusCallback(cb) { this._onStatus = cb; }
  _status(msg) { this._onStatus && this._onStatus(msg); }
  _nextTag() { return `T${++this._tag}`; }

  _rawData(raw) {
    let str;
    try { str = Buffer.from(raw).toString('utf8'); } catch (_) { str = String(raw); }

    if (!this._greeted && /\* (OK|PREAUTH)/i.test(str)) {
      this._greeted = true;
      if (this._greetResolve) { const r = this._greetResolve; this._greetResolve = null; r(); }
    }
    this._buf += str;
    const chunks = this._buf.split(/\r?\n/);
    this._buf = chunks.pop();
    for (const line of chunks) {
      if (!this._greeted) continue;
      // STARTTLS response
      if (this._startTlsResolve) {
        if (/^T\d+ OK/i.test(line)) { const r = this._startTlsResolve; this._startTlsResolve = null; this._startTlsReject = null; r(); }
        else if (/^T\d+ (NO|BAD)/i.test(line)) { const r = this._startTlsReject; this._startTlsResolve = null; this._startTlsReject = null; r(new Error('STARTTLS refusé')); }
        continue;
      }
      if (!this._pending) continue;
      this._pending.lines.push(line);
      const { tag } = this._pending;
      if (line.startsWith(`${tag} OK`)) {
        const { resolve, lines } = this._pending; this._pending = null; resolve(lines);
      } else if (/^T\d+ (NO|BAD)/i.test(line) && line.startsWith(tag + ' ')) {
        const { reject, command: cmd } = this._pending; this._pending = null;
        const isAuth = /LOGIN|AUTHENTICATE/i.test(cmd || '');
        reject(new Error(isAuth
          ? 'Identifiants incorrects.\n• Utilisez un Mot de passe d\'application\n• Saisissez-le sans espaces'
          : line));
      }
    }
  }

  connect() {
    return this.starttls ? this._connectSTARTTLS() : this._connectTLS();
  }

  _connectTLS() {
    return new Promise((resolve, reject) => {
      this._status('Connexion TLS…');
      const timer = setTimeout(() => {
        this._socket?.destroy();
        reject(new Error(`Timeout : impossible de joindre ${this.host}:${this.port}`));
      }, 25000);

      this._socket = TcpSocket.createConnection({
        host: this.host, port: this.port,
        tls: true, tlsCheckValidity: !this.tlsNoCheck, serverName: this.host,
      });
      this._socket.on('data', (d) => this._rawData(d));
      this._socket.on('error', (e) => {
        clearTimeout(timer); this._greetResolve = null;
        reject(new Error(`Erreur TLS : ${e.message}`));
      });
      this._socket.on('close', () => {
        setTimeout(() => {
          clearTimeout(timer);
          if (this._greetResolve) {
            this._greetResolve = null;
            reject(new Error(`Le serveur ${this.host} a refusé la connexion.\nVérifiez l'accès IMAP et vos identifiants.`));
          } else if (this._pending) {
            this._pending.reject(new Error('Connexion fermée')); this._pending = null;
          }
        }, 200);
      });
      this._greetResolve = () => { clearTimeout(timer); this._status('Serveur prêt'); resolve(); };
    });
  }

  _connectSTARTTLS() {
    return new Promise((resolve, reject) => {
      this._status('Connexion au serveur…');
      const timer = setTimeout(() => {
        this._socket?.destroy();
        reject(new Error(`Timeout : impossible de joindre ${this.host}:${this.port}`));
      }, 30000);

      // Étape 1 : TCP plain
      this._socket = TcpSocket.createConnection({ host: this.host, port: this.port });

      this._socket.on('data', (d) => this._rawData(d));
      this._socket.on('error', (e) => {
        clearTimeout(timer); this._greetResolve = null;
        reject(new Error(`Erreur réseau : ${e.message}`));
      });
      this._socket.on('close', () => {
        setTimeout(() => {
          clearTimeout(timer);
          if (this._greetResolve || this._startTlsResolve) {
            this._greetResolve = null; this._startTlsResolve = null;
            reject(new Error(`Le serveur ${this.host} a fermé la connexion.\nVérifiez l'accès IMAP et vos identifiants.`));
          } else if (this._pending) {
            this._pending.reject(new Error('Connexion fermée')); this._pending = null;
          }
        }, 200);
      });

      // Étape 2 : après greeting → STARTTLS → upgrade TLS
      this._greetResolve = async () => {
        try {
          this._status('STARTTLS…');
          const tag = this._nextTag();
          await new Promise((res, rej) => {
            this._startTlsResolve = res;
            this._startTlsReject  = rej;
            this._socket.write(`${tag} STARTTLS\r\n`);
          });

          this._status('Upgrade TLS…');
          this._greeted = false;
          this._buf = '';
          await new Promise((res, rej) => {
            this._socket.upgradeToTLS(
              { serverName: this.host, tlsCheckValidity: true },
              (err, sock) => {
                if (err) return rej(new Error(`Upgrade TLS échoué : ${err.message}`));
                if (sock) this._socket = sock;
                res();
              }
            );
          });

          // Étape 3 : attendre le nouveau greeting post-TLS
          this._status('Attente greeting post-TLS…');
          await new Promise((res, rej) => {
            const gt = setTimeout(() => rej(new Error('Timeout greeting post-TLS')), 10000);
            this._greetResolve = () => { clearTimeout(gt); res(); };
          });

          clearTimeout(timer);
          this._status('Serveur prêt');
          resolve();
        } catch (e) {
          clearTimeout(timer);
          reject(e);
        }
      };
    });
  }

  _cmd(command, sensitiveLog = false) {
    return new Promise((resolve, reject) => {
      const tag = this._nextTag();
      const timer = setTimeout(() => {
        if (this._pending?.tag === tag) this._pending = null;
        reject(new Error(`Timeout : ${sensitiveLog ? '***' : command}`));
      }, 20000);
      this._pending = {
        tag, command, lines: [],
        resolve: (l) => { clearTimeout(timer); resolve(l); },
        reject:  (e) => { clearTimeout(timer); reject(e); },
      };
      this._socket.write(`${tag} ${command}\r\n`);
    });
  }

  async login() {
    this._status('Authentification…');
    const u = this.user.trim().replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    const p = this.pass.replace(/\s/g, '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    await this._cmd(`LOGIN "${u}" "${p}"`, true);
    this._status('Authentifié');
  }

  async select(mailbox = 'INBOX') {
    this._status('Ouverture de la boîte…');
    const lines = await this._cmd(`SELECT "${mailbox}"`);
    const m = lines.find(l => /\* \d+ EXISTS/.test(l));
    return m ? parseInt(m.match(/\* (\d+) EXISTS/)[1]) : 0;
  }

  async fetchHeaders(from, to) {
    this._status(`Récupération des emails ${from}–${to}…`);
    const lines = await this._cmd(`FETCH ${from}:${to} (FLAGS ENVELOPE)`);
    const emails = []; let cur = null;
    for (const line of lines) {
      const fm = line.match(/^\* (\d+) FETCH/i);
      if (fm) { if (cur) emails.push(cur); cur = { uid: parseInt(fm[1]), flags: [], subject: '', from: '', date: '', body: '' }; }
      if (!cur) continue;
      if (/ENVELOPE/i.test(line)) { const env = parseEnvelope(line); if (env) Object.assign(cur, env); }
      const flagM = line.match(/FLAGS \(([^)]*)\)/i);
      if (flagM) cur.flags = flagM[1].split(' ').filter(Boolean);
    }
    if (cur) emails.push(cur);
    this._status('');
    return emails.reverse();
  }

  async fetchBody(uid) {
    this._status('Chargement du corps…');
    const lines = await this._cmd(`FETCH ${uid} BODY[TEXT]<0.4000>`);
    let body = lines.filter(l => !l.startsWith('*') && l !== ')' && !/^T\d+/.test(l)).join('\n').trim();
    body = body.replace(/=\r?\n/g, '').replace(/=[0-9A-F]{2}/gi, m => String.fromCharCode(parseInt(m.slice(1), 16)));
    this._status('');
    return body;
  }

  async logout() {
    try { await this._cmd('LOGOUT'); } catch (_) {}
    this._socket?.destroy(); this._socket = null;
  }
}
