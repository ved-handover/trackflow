// Server-side TrackFlow SDK — for backend-triggered events (e.g. webhook handlers, cron jobs, payment processors).
// Usage:
//   const { track, identify, ecommerce } = require('./sdk/track')('tf_yourApiKey', 'https://your-trackflow-host');
//   await track('signup_completed', { sid: 'optional-session-id', userId: 'u_123', url: 'https://app.example.com/welcome' });

function createClient(apiKey, baseUrl) {
  if (!apiKey) throw new Error('TrackFlow SDK: apiKey required');
  const host = (baseUrl || process.env.TRACKFLOW_URL || 'http://localhost:3251').replace(/\/$/, '');

  async function post(path, body) {
    try {
      const res = await fetch(`${host}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      return res.ok || res.status === 204;
    } catch (e) {
      console.error('[trackflow-sdk]', path, e.message);
      return false;
    }
  }

  // Generic server-side event
  function track(type, { sid = null, url = '', data = {} } = {}) {
    return post('/collect', {
      k: apiKey,
      events: [{ type, url, sid, ts: Date.now(), data: { ...data, server: true } }],
    });
  }

  // Identify a user from the backend (e.g. after login/signup confirmation)
  function identify(userId, traits = {}) {
    return post('/collect/identify', { k: apiKey, userId, traits: { ...traits, source: 'server' } });
  }

  // Server-confirmed purchase / ecommerce event
  function ecommerce(eventName, { sid = null, value = 0, currency = 'USD', items = [] } = {}) {
    return post('/collect/ecommerce', { k: apiKey, event: eventName, sid, value, currency, items });
  }

  return { track, identify, ecommerce };
}

module.exports = createClient;
