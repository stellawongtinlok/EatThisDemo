// Straight-line distance and a rough walking time.
function km(a, b) {
  const R = 6371;
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// Streets are not straight lines, so add 30 percent, then assume 4.8 km/h.
function walkMinutes(distanceKm) {
  return Math.max(1, Math.round(((distanceKm * 1.3) / 4.8) * 60));
}

module.exports = { km, walkMinutes };
