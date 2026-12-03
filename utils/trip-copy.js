/**
 * 本地行程副本。云端复制失败且云上没有这条时，用同一标题规则在本地另存一份。
 * 标题后缀与 cloudfunctions/userTripCRUD/tripFields.js 的 copyTitle 保持一致。
 */

function copyTitle(title) {
  const base = String(title || '').trim() || '我的专属行程';
  return (base + ' 副本').slice(0, 60);
}

function newTripId() {
  return 'trip' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function cloneLocalTrip(src) {
  const d = JSON.parse(JSON.stringify(src || {}));
  delete d._id;
  delete d._openid;
  delete d.openid;
  delete d.mine;
  const now = Date.now();
  d.id = newTripId();
  d.title = copyTitle(d.title || d.heroTitle);
  d.savedAt = now;
  d.createTime = now;
  d.updatedAt = now;
  d.status = '';
  return d;
}

function rememberTrip(trip) {
  const trips = wx.getStorageSync('myTrips') || [];
  const next = [trip].concat(trips.filter(t => t && t.id !== trip.id));
  wx.setStorageSync('myTrips', next);
  return next;
}

module.exports = { copyTitle, newTripId, cloneLocalTrip, rememberTrip };
