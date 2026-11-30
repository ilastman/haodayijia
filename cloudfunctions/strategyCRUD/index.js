const cloud = require('wx-server-sdk');

/**
 * 云函数：strategyCRUD
 * 功能：旅行攻略增删改查。字段与小程序 pages/strategy 列表卡片对齐。
 * 字段：{ id, title, category, summary, body, date, cover, images, content, online }
 *   category 与小程序芯片一致：穿搭指南 / 季节出行 / 避坑攻略 / 目的地介绍
 *   content：[{ t:'p', text } | { t:'img', src, text }]，详情页按此渲染
 *   online：true 已发布（小程序列表可见），false 隐藏
 * 权限：list / get / publicList 公开；增删改需管理员 token
 * 集合：strategy（与灵感广场 inspirationPost 无关）
 */

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const { verifyAdminToken } = require('./auth');
const COLL = 'strategy';

async function isAdmin(token) { return !!(await verifyAdminToken(token)); }
function strip(doc) { if (!doc) return doc; const d = Object.assign({}, doc); delete d._id; delete d._openid; return d; }
async function findBiz(id) { if (!id) return null; const r = await db.collection(COLL).where({ id }).limit(1).get(); return (r.data && r.data[0]) || null; }
function clean(data) { const d = Object.assign({}, data || {}); delete d._id; delete d._openid; return d; }
function genId() { return 'id_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
function paragraphs(body) {
  return String(body || '').split(/\n+/).map(s => s.trim()).filter(Boolean);
}
function today() {
  const now = new Date();
  const p = n => (n < 10 ? '0' : '') + n;
  return now.getFullYear() + '-' + p(now.getMonth() + 1) + '-' + p(now.getDate());
}
function normalizeDoc(data) {
  const d = clean(data);
  d.title = String(d.title || '').trim();
  d.category = String(d.category || '').trim();
  d.summary = String(d.summary || '').trim();
  d.body = String(d.body || '').trim();
  d.date = String(d.date || '').slice(0, 10);
  d.cover = d.cover || '';
  if (!Array.isArray(d.images)) d.images = [];
  d.images = d.images.filter(Boolean);
  if (!Array.isArray(d.content)) d.content = [];
  d.content = d.content.filter(c => c && (c.t === 'img' ? (c.src || c.text) : c.text)).map(c => ({
    t: c.t === 'img' ? 'img' : 'p',
    text: c.text || '',
    src: c.src || ''
  }));
  if (!d.content.length) {
    d.content = paragraphs(d.body || d.summary).map(text => ({ t: 'p', text }));
    d.images.forEach(src => d.content.push({ t: 'img', src, text: '' }));
  }
  if (!d.summary) {
    const first = d.content.filter(c => c.t === 'p')[0];
    d.summary = first ? String(first.text).slice(0, 80) : '';
  }
  if (!d.date) d.date = today();
  d.online = d.online !== false;
  return d;
}
async function listAll() {
  const out = [];
  let skip = 0;
  for (;;) {
    let r;
    try { r = await db.collection(COLL).skip(skip).limit(100).get(); }
    catch (e) { return out; }
    const rows = (r && r.data) || [];
    out.push.apply(out, rows);
    if (rows.length < 100) break;
    skip += rows.length;
    if (skip > 10000) break;
  }
  return out;
}
function byDateDesc(a, b) { return String(b.date || '').localeCompare(String(a.date || '')); }

exports.main = async (event) => {
  const { action, token, data, id, ids } = event || {};
  if (!action) return { code: 400, msg: '参数缺失：action必填' };
  try {
    if (action === 'list') {
      return { code: 200, data: (await listAll()).map(strip).sort(byDateDesc) };
    }
    if (action === 'publicList') {
      const all = await listAll();
      const list = all.filter(d => d.online !== false).map(strip).sort(byDateDesc);
      return { code: 200, data: { list, total: all.length, ids: all.map(d => d.id).filter(Boolean) } };
    }
    if (action === 'get') {
      const f = await findBiz(id);
      return f ? { code: 200, data: strip(f) } : { code: 404, msg: '记录不存在' };
    }
    if (!(await isAdmin(token))) return { code: 403, msg: '无权限：需管理员token' };

    if (action === 'add') {
      const doc = normalizeDoc(data);
      if (!doc.title) return { code: 400, msg: '标题不能为空' };
      if (!doc.id) doc.id = genId();
      const r = await db.collection(COLL).add({ data: doc });
      return { code: 200, msg: '新增成功', data: { id: doc.id, _id: r._id } };
    }
    if (action === 'update') {
      const f = await findBiz(id);
      if (!f) return { code: 404, msg: '记录不存在' };
      const d = normalizeDoc(Object.assign({}, strip(f), data || {}));
      delete d.id;
      await db.collection(COLL).doc(f._id).update({ data: d });
      return { code: 200, msg: '更新成功' };
    }
    if (action === 'remove') {
      const list = Array.isArray(ids) && ids.length ? ids : (id ? [id] : []);
      let n = 0;
      for (const bid of list) { const f = await findBiz(bid); if (f) { await db.collection(COLL).doc(f._id).remove(); n++; } }
      return { code: 200, msg: '删除成功', data: { removed: n } };
    }
    return { code: 400, msg: '不支持的action' };
  } catch (err) {
    return { code: 500, msg: (err && err.message) || '操作失败', error: err };
  }
};
