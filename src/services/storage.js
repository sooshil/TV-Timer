// Versioned localStorage wrapper.
//
// - Keys are namespaced ("tvtimer.settings").
// - Values are JSON in an envelope { v, data }. On read, older versions are
//   upgraded by numbered migrations and written back; data from a *newer*
//   app version is ignored rather than misread.
// - Never throws. If localStorage is missing or full, it falls back to memory
//   for the rest of the session, so the app keeps working, just without
//   remembering.

function memoryBackend() {
  const m = {};
  return {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null),
    setItem: (k, v) => {
      m[k] = String(v);
    },
    removeItem: (k) => {
      delete m[k];
    },
  };
}

function defaultBackend() {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

export function createStorage(backend = defaultBackend(), prefix = 'tvtimer.') {
  let store = backend || memoryBackend();
  let persistent = !!backend;

  function fallBack() {
    if (!persistent) return;
    persistent = false;
    store = memoryBackend();
  }

  function readRaw(key) {
    try {
      const text = store.getItem(prefix + key);
      return text === null ? undefined : JSON.parse(text);
    } catch {
      return undefined; // unreadable or corrupt: treat as absent
    }
  }

  function writeRaw(key, value) {
    try {
      store.setItem(prefix + key, JSON.stringify(value));
      return true;
    } catch {
      fallBack();
      try {
        store.setItem(prefix + key, JSON.stringify(value));
      } catch {
        // value can't be serialised; nothing more to do
      }
      return false;
    }
  }

  return {
    /** False once storage failed and we're keeping data in memory only. */
    get persistent() {
      return persistent;
    },

    remove(key) {
      try {
        store.removeItem(prefix + key);
      } catch {
        // ignore
      }
    },

    /**
     * Read versioned data. migrations[n] turns version n-1 data into version
     * n. Returns undefined when absent, corrupt, from a newer app, or when a
     * migration is missing or throws.
     */
    read(key, version, migrations = {}) {
      const env = readRaw(key);
      if (!env || typeof env !== 'object' || typeof env.v !== 'number' || !('data' in env)) return undefined;
      if (env.v > version) return undefined;
      let data = env.data;
      try {
        for (let v = env.v + 1; v <= version; v++) {
          if (typeof migrations[v] !== 'function') return undefined;
          data = migrations[v](data);
        }
      } catch {
        return undefined;
      }
      if (env.v !== version) writeRaw(key, { v: version, data });
      return data;
    },

    /** Write versioned data. Returns false if it only made it to memory. */
    write(key, version, data) {
      return writeRaw(key, { v: version, data });
    },
  };
}
