// API de rutas POR CALLES (OpenStreetMap / OSRM). Responde en el mismo formato que usan las apps de Nexora.
// Uso: /api?inicio=LNG,LAT&fin=LNG,LAT
const TIPO = { 'turn:left':0,'turn:right':1,'turn:sharp left':2,'turn:sharp right':3,'turn:slight left':4,'turn:slight right':5,
  'new name:straight':6,'continue:straight':6,'roundabout':7,'rotary':7,'exit roundabout':8,'turn:uturn':9,'arrive':10,'depart':11 };
const tipo = m => TIPO[m.type + ':' + (m.modifier || '')] ?? TIPO[m.type] ?? (m.modifier === 'left' ? 0 : m.modifier === 'right' ? 1 : 6);
const SERVIDORES = ['https://router.project-osrm.org', 'https://routing.openstreetmap.de/routed-car'];

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(204).end();
  const num = s => (s || '').split(',').map(Number);
  const [lng1, lat1] = num(req.query.inicio), [lng2, lat2] = num(req.query.fin);
  if (![lng1, lat1, lng2, lat2].every(Number.isFinite)) return res.status(400).json({ error: 'Usa ?inicio=lng,lat&fin=lng,lat' });
  let ultimo = 'sin respuesta';
  for (const base of SERVIDORES) {
    try {
      const r = await fetch(`${base}/route/v1/driving/${lng1},${lat1};${lng2},${lat2}?overview=full&geometries=geojson&steps=true`, { signal: AbortSignal.timeout(12000) });
      const d = await r.json();
      const ruta = d.routes && d.routes[0];
      if (!ruta || !(ruta.distance > 0)) { ultimo = d.code || ('HTTP ' + r.status); continue; }
      const steps = (ruta.legs || []).flatMap(l => l.steps || []).map(s => ({ name: s.name || '-', distance: s.distance, type: tipo(s.maneuver || {}) }));
      res.setHeader('Cache-Control', 's-maxage=3600');
      return res.status(200).json({ features: [{ type: 'Feature', geometry: ruta.geometry,
        properties: { summary: { distance: ruta.distance, duration: ruta.duration }, segments: [{ distance: ruta.distance, steps }] } }] });
    } catch (e) { ultimo = e.message; }
  }
  res.status(502).json({ error: 'No se pudo calcular la ruta por calles: ' + ultimo });
};
