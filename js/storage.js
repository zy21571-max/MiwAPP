(function (root) {
  root.PPB = root.PPB || {};
  var PREFIX = "ppb_";

  function fullKey(key) {
    if (typeof key !== "string" || !key) {
      throw new Error("Storage key required");
    }
    return key.indexOf(PREFIX) === 0 ? key : PREFIX + key;
  }

  function get(key, fallback) {
    try {
      var raw = localStorage.getItem(fullKey(key));
      if (raw == null) return fallback;
      return JSON.parse(raw);
    } catch (err) {
      return fallback;
    }
  }

  function set(key, value) {
    try {
      localStorage.setItem(fullKey(key), JSON.stringify(value));
      return true;
    } catch (err) {
      return false;
    }
  }

  function remove(key) {
    try {
      localStorage.removeItem(fullKey(key));
    } catch (err) {
      /* private mode */
    }
  }

  root.PPB.storage = {
    prefix: PREFIX,
    key: fullKey,
    get: get,
    set: set,
    remove: remove,
  };
})(typeof window !== "undefined" ? window : globalThis);
