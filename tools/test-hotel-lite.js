/**
 * hotelCRUD 未登录列表投影：字段契约 + 540 家体量对照。
 * 体积预算来自 2026-12-02 正式环境实测（lite RetMsg 1,073,702 字节 / 540 家）。
 * 运行：node tools/test-hotel-lite.js
 */
const fs = require('fs');
const path = require('path');

const LIMIT = 1048576;
const LIVE_RETMSG = 1073702;
const N = 540;

let pass = 0;
let fail = 0;
function ok(cond, label, extra) {
  if (cond) { pass++; console.log('  ok  ' + label); }
  else { fail++; console.log('  FAIL ' + label + (extra ? '\n       ' + extra : '')); }
}

function extractFunction(src, name) {
  const start = src.indexOf('function ' + name);
  if (start < 0) throw new Error('missing function ' + name);
  const brace = src.indexOf('{', start);
  let depth = 0;
  for (let i = brace; i < src.length; i++) {
    const ch = src[i];
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  throw new Error('unbalanced ' + name);
}

const src = fs.readFileSync(path.join(__dirname, '../cloudfunctions/hotelCRUD/index.js'), 'utf8');
const liteHotel = (0, eval)('(' + extractFunction(src, 'liteHotel') + ')');

/* 现网 liteHotel（2026-11-30 部署），用来确认夹具本身已经超过 1MiB。 */
function liveLiteHotel(h) {
  const d = Object.assign({}, h);
  const album = Array.isArray(d.album) ? d.album : [];
  if (!d.envImg) d.envImg = album[0] || '';
  if (!d.roomImg) d.roomImg = album[1] || '';
  d.album = album.slice(0, 1);
  delete d.detailHtml; delete d.remark;
  delete d.contact;
  if (Array.isArray(d.rooms)) d.rooms = d.rooms.map(r => (r && typeof r === 'object') ? { name: r.name || '', price: r.price || '', desc: r.desc || '' } : r);
  return d;
}

/* 已发布 utils/api.js toHotel（酒店列表页拿到 list 之后的映射）。 */
function toHotel(h) {
  const album = h.album || [];
  return {
    id: h.id,
    name: h.name || '',
    stars: h.stars ? (h.stars + '钻') : '',
    area: h.area || '',
    areaCatId: h.areaCatId || '',
    regionLevel1: h.regionLevel1 || '',
    regionCatId: h.regionCatId || '',
    score: h.score || 0,
    price: h.price || 0,
    tags: (h.facilities || []).slice(0, 3),
    image: h.cover || '',
    intro: h.intro || '',
    images: album,
    envImg: h.envImg || album[0] || '',
    roomImg: h.roomImg || album[1] || '',
    rooms: (h.rooms || []).map(r => (r && typeof r === 'object')
      ? { name: r.name || '', price: r.price || '', desc: r.desc || '' }
      : { name: String(r == null ? '' : r), price: '', desc: '' }),
    location: h.location || h.area || '',
    facilities: h.facilities || []
  };
}

function utf8(obj) {
  return Buffer.byteLength(JSON.stringify(obj), 'utf8');
}
function retMsg(list) {
  return utf8({ code: 200, data: list });
}

const sample = {
  id: 'id_mx4lxe3iplm3jr',
  name: '雪乡关东客栈',
  area: '雪乡',
  regionLevel1: '哈尔滨',
  regionCatId: 'cat_region_hrb',
  areaCatId: 'cat_area_xx',
  stars: 4,
  score: 4.8,
  price: 0,
  cover: 'cloud://cover/a.jpg',
  facilities: ['含早', '地暖', '停车场', '接站', '温泉'],
  rooms: [
    { name: '暖炕大床', price: 688, desc: '景观很好'.repeat(40) },
    { name: '', price: 100, desc: '无名' },
    '标准间'
  ],
  intro: '很长的介绍'.repeat(30),
  album: ['a.jpg', 'b.jpg', 'c.jpg'],
  envImg: 'env.jpg',
  roomImg: 'room.jpg',
  location: '雪乡景区南门',
  prices: [{ roomType: '暖炕大床', start: '2026-12-01', end: '2026-12-31', price: 688 }],
  detailHtml: '<p>详情</p>',
  contact: '13800000000',
  remark: '内部备注',
  lat: 44.1,
  lon: 128.2,
  levelText: '四钻',
  sort: 611,
  online: true,
  ctripUrl: 'https://example.test/hotel',
  openYear: '2018',
  createdAt: 1,
  updatedAt: 2
};

console.log('== 字段契约 ==');
const LITE_KEYS = ['id', 'name', 'cover', 'stars', 'score', 'area', 'regionLevel1', 'regionCatId', 'areaCatId', 'online', 'facilities'];
const lite = liteHotel(sample);
ok(JSON.stringify(Object.keys(lite)) === JSON.stringify(LITE_KEYS), '只返回列表合同字段', JSON.stringify(Object.keys(lite)));
ok(lite.id === sample.id && lite.name === sample.name, '保留 id / name');
ok(lite.stars === 4 && lite.score === 4.8, '保留原始 stars / score，不预拼「钻」');
ok(lite.cover === sample.cover && lite.area === '雪乡' && lite.regionLevel1 === '哈尔滨', '保留 cover / area / regionLevel1');
ok(lite.regionCatId === sample.regionCatId && lite.areaCatId === sample.areaCatId, '保留分类 id');
ok(lite.online === true, 'online:true 也下发');
ok(JSON.stringify(lite.facilities) === JSON.stringify(['含早', '地暖', '停车场']), 'facilities 只留前 3 项', JSON.stringify(lite.facilities));
ok(!('rooms' in lite) && !('intro' in lite) && !('album' in lite) && !('envImg' in lite) && !('roomImg' in lite) && !('prices' in lite) && !('detailHtml' in lite), '不带 rooms/intro/album/envImg/roomImg/prices/detailHtml');
ok(sample.rooms.length === 3 && sample.intro && sample.album.length === 3 && sample.cover === 'cloud://cover/a.jpg', '投影不改原文档、不删图片');

const mapped = toHotel(lite);
ok(mapped.stars === '4钻', 'toHotel stars → 4钻');
ok(mapped.image === sample.cover && mapped.price === 0 && mapped.score === 4.8, 'toHotel image/price/score');
ok(JSON.stringify(mapped.tags) === JSON.stringify(['含早', '地暖', '停车场']), 'toHotel tags = 前 3 个设施');
ok(mapped.intro === '' && mapped.images.length === 0 && mapped.envImg === '' && mapped.roomImg === '', '列表映射不再带详情图文');
ok(mapped.rooms.length === 0 && mapped.facilities.length === 3, '列表映射不含房型，设施只有前 3 项');
ok(mapped.image === sample.cover && mapped.tags.length === 3, '封面和标签仍在');

const offline = liteHotel(Object.assign({}, sample, { online: false, cover: '', facilities: ['仅一项'] }));
ok(offline.online === false && offline.cover === '' && JSON.stringify(offline.facilities) === JSON.stringify(['仅一项']), '下线、空封面、不足 3 个设施仍带这些字段');
const bare = liteHotel({ id: 'id_bare' });
ok(bare.cover === '' && bare.stars === 0 && bare.score === 0 && bare.online === true && bare.facilities.length === 0, '缺封面和评分时字段仍在');
ok(liteHotel(null) === null, '空入参原样返回');

const kept = [offline, lite].filter(h => h.online !== false);
ok(kept.length === 1 && kept[0].id === sample.id, 'api.hotels 的 online !== false 过滤仍成立');

console.log('== 列表分支 ==');
const listBranch = src.slice(src.indexOf("if (action === 'list')"), src.indexOf("if (action === 'get')"));
ok(/event\.lite \|\| \(!token && !event\.full\)/.test(listBranch), '无 token 走 lite，带 token 的后台仍返回全量');
ok(/all\.map\(liteHotel\)/.test(listBranch) && /return \{ code: 200, data: all \}/.test(listBranch), 'lite 与全量两条返回都在');
const getBranch = src.slice(src.indexOf("if (action === 'get')"), src.indexOf("if (action === 'listPrices')"));
ok(/strip\(f\)/.test(getBranch) && !/liteHotel/.test(getBranch), 'get 仍返回整份酒店，不走 lite');

console.log('== 540 家体积（按实测字段预算填充）==');
/* 各字段在现网 lite 回包里的 UTF-8 贡献（540 家合计）。 */
const FIELD_BYTES = {
  id: 12960, name: 24948, area: 9279, regionLevel1: 13608, regionCatId: 18360, areaCatId: 17226,
  stars: 4860, levelText: 9694, rooms: 239468, facilities: 116790, intro: 122420, price: 2913,
  score: 4572, sort: 5196, location: 28999, cover: 85628, album: 86501, envImg: 87662, roomImg: 93071,
  online: 7020, prices: 48266, updatedAt: 525, createdAt: 4250, ctripUrl: 9954, lat: 2361, lon: 2365, openYear: 2618
};

function allocStrings(docs, key, budget) {
  const n = docs.length;
  const overhead = Buffer.byteLength('"' + key + '":""');
  let remain = budget - overhead * n;
  if (remain < 0) remain = 0;
  const base = Math.floor(remain / n);
  let extra = remain - base * n;
  for (let i = 0; i < n; i++) {
    const len = base + (extra > 0 ? 1 : 0);
    if (extra > 0) extra--;
    docs[i][key] = 'x'.repeat(len);
  }
}

function buildCorpus(count, pessimistic) {
  const docs = [];
  for (let i = 0; i < count; i++) {
    docs.push({
      stars: (i % 5) + 1,
      score: (i % 10) ? (4 + (i % 10) / 10) : 0,
      price: i % 2 ? 300 + (i % 50) : 0,
      online: true,
      sort: i + 1,
      lat: 44.1,
      lon: 128.2,
      updatedAt: 1700000000000,
      createdAt: 1700000000000
    });
  }
  ['id', 'name', 'area', 'regionLevel1', 'regionCatId', 'areaCatId', 'levelText', 'intro', 'location', 'cover', 'envImg', 'roomImg', 'ctripUrl', 'openYear'].forEach(key => {
    allocStrings(docs, key, Math.round(FIELD_BYTES[key] * count / N));
  });
  const facBudget = Math.round(FIELD_BYTES.facilities * count / N);
  const roomBudget = Math.round(FIELD_BYTES.rooms * count / N);
  const priceBudget = Math.round(FIELD_BYTES.prices * count / N);
  const albumBudget = Math.round(FIELD_BYTES.album * count / N);
  docs.forEach((d, i) => {
    const fac = [];
    for (let k = 0; k < 13; k++) fac.push('设施' + k);
    d.facilities = fac;
    const rooms = [];
    for (let k = 0; k < 6; k++) rooms.push({ name: '房型' + k, price: 500 + k, desc: '' });
    d.rooms = rooms;
    d.album = [''];
    d.prices = [{ roomType: '房型0', start: '2026-12-01', end: '2026-12-31', price: 500, remark: '' }];
    if (i === 0) d._pad = true;
  });
  function grow(key, budget, read) {
    let used = 0;
    docs.forEach(d => { used += Buffer.byteLength('"' + key + '":' + JSON.stringify(read(d))); });
    let deficit = budget - used;
    if (deficit <= 0) return;
    const target = docs[0];
    const cur = read(target);
    if (key === 'facilities') {
      const idx = pessimistic ? 0 : 12;
      cur[idx] = cur[idx] + 'y'.repeat(deficit);
    } else if (key === 'rooms') {
      if (pessimistic) cur[5].name = cur[5].name + 'y'.repeat(deficit);
      else cur[5].desc = 'y'.repeat(deficit);
    } else if (key === 'album') {
      cur[0] = 'y'.repeat(Math.max(0, deficit - 2));
    } else if (key === 'prices') {
      cur[0].remark = 'y'.repeat(Math.max(0, deficit));
    }
  }
  grow('facilities', facBudget, d => d.facilities);
  grow('rooms', roomBudget, d => d.rooms);
  grow('album', albumBudget, d => d.album);
  grow('prices', priceBudget, d => d.prices);
  docs.forEach(d => { delete d._pad; });
  return docs;
}

const corpus = buildCorpus(N, false);
const liveList = corpus.map(liveLiteHotel);
const slimList = corpus.map(liteHotel);
const liveBytes = retMsg(liveList);
const slimBytes = retMsg(slimList);
console.log('  live-shaped RetMsg ' + liveBytes + ' bytes');
console.log('  slim RetMsg        ' + slimBytes + ' bytes');
console.log('  limit              ' + LIMIT + ' bytes');
console.log('  headroom           ' + (LIMIT - slimBytes) + ' bytes');
ok(liveBytes > LIMIT, '同分布夹具在现网 lite 下超过 1MiB', String(liveBytes));
ok(slimBytes < LIMIT, '瘦身后 540 家低于 1,048,576', String(slimBytes));
ok(slimBytes < LIVE_RETMSG - 200000, '至少比现网 1,073,702 小 200KB', String(LIVE_RETMSG - slimBytes));

const pessimistic = buildCorpus(N, true);
const pessimisticBytes = retMsg(pessimistic.map(liteHotel));
console.log('  pessimistic 540    ' + pessimisticBytes + ' bytes (facility bytes kept in the first tag; rooms omitted)');
ok(pessimisticBytes < LIMIT, '设施字节全集中在前 3 项时仍低于 1MiB', String(pessimisticBytes));
ok(LIMIT - pessimisticBytes > 400000, '该分布仍留出 400KB 以上余量', String(LIMIT - pessimisticBytes));
ok(!('rooms' in pessimistic.map(liteHotel)[0]), '体积夹具的列表项也不含 rooms');

const grown = buildCorpus(900, false);
const grownBytes = retMsg(grown.map(liteHotel));
console.log('  900 hotels slim    ' + grownBytes + ' bytes');
ok(grownBytes < LIMIT, '同样密度的 900 家仍低于 1MiB', String(grownBytes));

const per = slimBytes / N;
const capacity = Math.floor(LIMIT / per);
console.log('  approx capacity    ' + capacity + ' hotels before 1MiB');
ok(capacity >= 900, '按每家字节估算还能装下 900 家以上', String(capacity));

const card = toHotel(slimList[1]);
['id', 'name', 'stars', 'area', 'score', 'image', 'tags', 'regionLevel1'].forEach(k => {
  ok(card[k] !== undefined && card[k] !== '', '列表卡片字段 ' + k + ' 有值');
});
ok(card.tags.length === 3 && card.image && card.rooms.length === 0, '卡片有封面和 3 个标签，没有房型明细');

console.log(pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
