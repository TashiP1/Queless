export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export function requireValue(condition, message, status = 400) {
  if (!condition) throw new HttpError(status, message);
}
export function activeEntries(data, restaurantId) {
  return data.entries.filter(e => e.restaurantId === restaurantId && e.status === 'Waiting')
    .sort((a,b) => (a.rank ?? 0) - (b.rank ?? 0) || a.joinedAt.localeCompare(b.joinedAt) || a.id.localeCompare(b.id));
}
export function averageService(data, restaurant) {
  const completed = data.services.filter(s => s.restaurantId === restaurant.id)
    .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? '')).slice(0, 50);
  return completed.length >= 5 ? completed.reduce((sum,s) => sum + s.minutes, 0) / completed.length : restaurant.defaultServiceMinutes;
}
export function waitFor(data, restaurant, ahead = activeEntries(data, restaurant.id).length) {
  return estimateWait(restaurant.capacity, ahead, averageService(data, restaurant));
}
function estimateWait(capacity, ahead, minutes) {
  return capacity > 0 ? Math.max(0, Math.ceil(ahead / capacity * minutes)) : null;
}
function displayEntry({ customerId, requestId, rank, ...entry }, position, estimatedWait) {
  return { ...entry, position, estimatedWait };
}
export function queueViews(data, restaurant) {
  const minutes = averageService(data, restaurant);
  return activeEntries(data, restaurant.id).map((entry, index) =>
    displayEntry(entry, index + 1, estimateWait(restaurant.capacity, index, minutes)));
}
export function entryView(data, entry) {
  if (!entry) return null;
  const restaurant = data.restaurants.find(r => r.id === entry.restaurantId);
  const index = activeEntries(data, restaurant.id).findIndex(e => e.id === entry.id);
  return displayEntry(entry, index < 0 ? null : index + 1, index < 0 ? 0 : waitFor(data, restaurant, index));
}
export function publicRestaurant(data, r) {
  const {qrCode, qrDigest, qrExpires, ...publicData} = r;
  const queueLength = data.entries.filter(entry => entry.restaurantId === r.id && entry.status === 'Waiting').length;
  return {...publicData, queueLength, estimatedWait: waitFor(data, r, queueLength)};
}
export function validateCollection(restaurant, value) {
  requireValue(typeof value === 'string' && /^\d{2}:\d{2}$/.test(value), 'Choose a valid collection time (HH:MM).');
  const [hours, minutes] = value.split(':').map(Number);
  requireValue(hours < 24 && minutes < 60 && value >= restaurant.open && value < restaurant.close, `Choose a time between ${restaurant.open} and ${restaurant.close}.`);
}
