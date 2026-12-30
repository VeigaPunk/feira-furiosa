// Feira Furiosa — the line between phones: gives room.js plain string channels over WebRTC data channels.
//
// PeerJS (vendor/peerjs-1.5.5) is loaded only when a room is created or joined, so playing alone never touches the
// network. Its public server introduces the phones; the room code, with a prefix, is the host's address there.
import { CODE_ALPHABET, CODE_LENGTH } from './room.js';

const PREFIX = 'feira-furiosa-v1-';
const OPEN_MS = 12000, CONNECT_MS = 15000;

// Rooms need WebRTC and a real origin; a sandboxed frame has neither, so the button stays hidden there.
export function lobbySupported() {
  try {
    return typeof RTCPeerConnection === 'function' && self.origin !== 'null' && /^https?:$/.test(location.protocol);
  } catch (e) { return false; }
}

function newRoomCode() {
  const b = new Uint8Array(CODE_LENGTH);
  crypto.getRandomValues(b);
  return Array.from(b, x => CODE_ALPHABET[x % CODE_ALPHABET.length]).join('');
}

// Codes: library, signalling (PeerJS's server did not answer), taken, no-room, unreachable (no way through).
export class NetError extends Error {
  constructor(code, detail) { super(code + (detail ? ': ' + detail : '')); this.code = code; }
}

let loading = null;
const found = () => globalThis.peerjs && globalThis.peerjs.Peer;
function loadPeerJS() {
  if (found()) return Promise.resolve(found());
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = new URL('../vendor/peerjs-1.5.5/peerjs.min.js', import.meta.url).href;
      s.onload = () => (found() ? resolve(found()) : reject(new NetError('library', 'PeerJS did not register')));
      s.onerror = () => { loading = null; s.remove(); reject(new NetError('library', 'could not load PeerJS')); };
      document.head.append(s);
    });
  }
  return loading;
}

// STUN tells each phone its own public address, so that the two can find a way to each other. There is no relay:
// PeerJS's own relays no longer answer, so two strict networks may not connect, and the screen then says what to try.
const ice = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] };
// Tests point the game at their own signalling server.
const options = () => ({ debug: 0, config: ice, ...(window.__ffPeer || {}) });

const timeout = (ms, err) => new Promise((_, reject) => setTimeout(() => reject(err), ms));

function opened(peer) {
  return Promise.race([
    new Promise((resolve, reject) => {
      peer.once('open', resolve);
      peer.once('error', e => reject(new NetError(e && e.type === 'unavailable-id' ? 'taken' : 'signalling', String((e && e.type) || e))));
    }),
    timeout(OPEN_MS, new NetError('signalling', 'no answer'))
  ]);
}

function wire(conn, onText, onClose) {
  let closed = false;
  const close = () => { if (closed) return; closed = true; onClose(); };
  conn.on('data', d => { if (typeof d === 'string') onText(d); });
  conn.on('close', close);
  conn.on('error', close);
  return {
    send(text) { if (conn.open) conn.send(text); },
    close() { try { conn.close(); } catch (e) { /* already closed */ } },
    busy: () => (conn.dataChannel ? conn.dataChannel.bufferedAmount : 0)
  };
}

// Opens a room and hands each guest's line to attach(channel), which answers { receive, drop }.
export async function hostRoom(attach) {
  const Peer = await loadPeerJS();
  let peer = null, code = '';
  for (let tries = 0; tries < 4 && !peer; tries++) {
    code = newRoomCode();
    const p = new Peer(PREFIX + code, options());
    try { await opened(p); peer = p; } catch (e) { p.destroy(); if (e.code !== 'taken') throw e; }
  }
  if (!peer) throw new NetError('signalling', 'no free room code');
  peer.on('connection', conn => {
    if (conn.serialization !== 'raw') { conn.close(); return; }
    let port = null;
    const start = () => { if (!port) port = attach(wire(conn, t => port.receive(t), () => port.drop())); };
    if (conn.open) start(); else conn.on('open', start);
  });
  // Losing the server does not end the lines that are open; come back so that new guests can still find the room.
  peer.on('disconnected', () => setTimeout(() => { try { if (!peer.destroyed && peer.disconnected) peer.reconnect(); } catch (e) { /* the next drop tries again */ } }, 2000));
  peer.on('error', () => { /* a guest that could not get through; the room stays */ });
  return { code, close() { try { peer.destroy(); } catch (e) { /* gone */ } } };
}

// Connects to a room. Resolves with a channel once the line is open.
export async function joinRoom(code, onText, onClose) {
  const Peer = await loadPeerJS();
  const peer = new Peer(options());
  const gone = () => setTimeout(() => { try { peer.destroy(); } catch (e) { /* gone */ } }, 0);
  try {
    await opened(peer);
    const conn = peer.connect(PREFIX + code, { serialization: 'raw', reliable: true });
    await Promise.race([
      new Promise((resolve, reject) => {
        const away = { 'peer-unavailable': 'no-room', network: 'signalling', 'server-error': 'signalling', 'socket-error': 'signalling' };
        conn.on('open', resolve);
        peer.on('error', e => reject(new NetError(away[e && e.type] || 'unreachable', String((e && e.type) || e))));
        conn.on('error', e => reject(new NetError('unreachable', String((e && e.type) || e))));
        conn.on('close', () => reject(new NetError('unreachable', 'closed while opening')));
      }),
      timeout(CONNECT_MS, new NetError('unreachable', 'no line'))
    ]);
    const ch = wire(conn, onText, () => { onClose(); gone(); });
    return { ...ch, close() { ch.close(); gone(); } };
  } catch (e) { gone(); throw e; }
}
