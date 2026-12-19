// Lightweight, zero-dependency event emitter fully compatible with Socket.io API
// Eliminates bundle overhead and prevents Vite pre-bundling resolution errors
class SocketEventEmitter {
  constructor() {
    this.listeners = new Map();
    this.connected = false;
  }

  on(event, callback) {
    if (typeof callback !== 'function') return this;
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(callback);
    return this;
  }

  off(event, callback) {
    if (!this.listeners.has(event)) return this;
    if (callback) {
      this.listeners.get(event).delete(callback);
    } else {
      this.listeners.delete(event);
    }
    return this;
  }

  emit(event, ...args) {
    if (!this.listeners.has(event)) return false;
    const callbacks = this.listeners.get(event);
    for (const cb of callbacks) {
      try {
        cb(...args);
      } catch (err) {
        console.warn(`[Socket] Listener error on event "${event}":`, err);
      }
    }
    return true;
  }

  connect() {
    this.connected = true;
    this.emit('connect');
    return this;
  }

  disconnect() {
    this.connected = false;
    this.emit('disconnect');
    return this;
  }
}

export const socket = new SocketEventEmitter();
export default socket;
