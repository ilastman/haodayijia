/**
 * 已保存行程的车辆说明和已选套票（如接送机）必须留下来，并且不带套票价格。
 * node tools/test-saved-car.js
 */
const fs = require('fs');
const path = require('path');
const quote = require('../utils/quote.js');
const tripFields = require('../cloudfunctions/userTripCRUD/tripFields.js');

let pass = 0;
let fail = 0;
function eq(actual, expected, label) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) { pass++; console.log('  ok  ' + label); }
  else { fail++; console.log('  FAIL ' + label + '\n       expected ' + JSON.stringify(expected) + '\n       actual   ' + JSON.stringify(actual)); }
}
function ok(cond, label) {
  if (cond) { pass++; console.log('  ok  ' + label); }
  else { fail++; console.log('  FAIL ' + label); }
}

const car = {
  id: 'v1',
  name: '草原商务车',
  image: 'cloud://car/v1',
  intro: '7座商务，含司机',
  regionLevel1: '海拉尔',
  category: '商务',
  lineType: '接站',
  seats: '7',
  packageIntro: '按次计算，不随天数累加',
  packages: [
    { id: 'p1', name: '接送机', price: '150' },
    { id: 'p2', name: '市区游', price: '80' }
  ]
};
const sels = [{ vehicleId: 'v1', items: [{ id: 'p1', name: '接送机', price: '150' }] }];

console.log('== 车辆快照 ==');
const snap = quote.publicCarSnap(car, sels);
eq(snap.packages, [{ id: 'p1', name: '接送机' }], '快照只留已选的接送机，不含未选的市区游');
ok(!Object.prototype.hasOwnProperty.call(snap, 'price'), '快照本身没有价格字段');
ok(snap.packages.every(p => !Object.prototype.hasOwnProperty.call(p, 'price')), '套票名称不带价格');
ok(snap.caption.indexOf('7座商务，含司机') >= 0, '说明保留车辆介绍');
ok(snap.caption.indexOf('车型示意图，实际以安排为准') >= 0, '有图时附上示意图声明');

const view = quote.savedCarView(snap);
eq(view.name, '草原商务车', '展示车名');
eq(view.meta, '海拉尔 · 商务 · 接站 · 7座', '展示车型信息');
eq(view.packages.map(p => p.name), ['接送机'], '展示已选套票名称');
eq(view.packageIntro, '按次计算，不随天数累加', '展示套票说明');
ok(view.caption.indexOf('7座商务，含司机') >= 0, '展示车辆说明');

console.log('== 没有快照时仍能看到已选套票 ==');
const namesOnly = quote.savedCarDisplay({ carId: 'v1', carPackageSelections: sels });
eq(namesOnly.packages.map(p => p.name), ['接送机'], '仅有勾选时也显示接送机');
eq(quote.savedCarDisplay({ carId: '', carPackageSelections: [] }), null, '没选车也不显示空卡片');
eq(quote.publicCarSnap(null, sels), null, '没有车型就不做快照');

console.log('== 云端保存与分享 ==');
const stored = tripFields.packCarPackages(sels);
eq(stored[0].items[0], { id: 'p1', name: '接送机', price: '150' }, '本人行程保留套票名称和原价格字符串');
eq(tripFields.packCarPackages(undefined), undefined, '没带套票字段时不覆盖');
const storedSnap = tripFields.packCarSnap(snap);
ok(storedSnap.packages.every(p => !Object.prototype.hasOwnProperty.call(p, 'price')), '入库快照去掉价格');
eq(storedSnap.packages[0].name, '接送机', '入库快照保留接送机');
const pub = tripFields.toPublicTrip({
  id: 't1',
  openid: 'o',
  quote: { hotel: 1, ticket: 2, total: 3 },
  carCostOverride: '999',
  carId: 'v1',
  carSnap: Object.assign({}, snap, { packages: [{ id: 'p1', name: '接送机', price: '150' }] }),
  carPackageSelections: sels
});
ok(!pub.openid && !pub.quote && !pub.carCostOverride, '分享去掉内部价和手填车费');
eq(pub.carPackageSelections[0].items[0], { id: 'p1', name: '接送机' }, '分享保留套票名称并去掉价格');
eq(pub.carSnap.packages[0].name, '接送机', '分享保留车辆快照里的接送机');
ok(pub.carSnap.caption.indexOf('7座商务，含司机') >= 0, '分享保留车辆说明');

console.log('== 保存和预览代码确实写出这些字段 ==');
const root = path.join(__dirname, '..');
const preview = fs.readFileSync(path.join(root, 'pages/custom-preview/custom-preview.js'), 'utf8');
const saveFn = preview.split('saveToMine(opts)')[1].split('wx.setStorageSync(\'myTrips\'')[0];
ok(saveFn.indexOf('carPackageSelections') >= 0 && saveFn.indexOf('carSnap') >= 0, 'saveToMine 写入套票和车辆快照');
const wxml = fs.readFileSync(path.join(root, 'pages/custom-preview/custom-preview.wxml'), 'utf8');
ok(wxml.indexOf('carView') >= 0 && wxml.indexOf('pk.name') >= 0 && wxml.indexOf('carView.caption') >= 0, '已保存行程页展示车名、说明和套票');
const crud = fs.readFileSync(path.join(root, 'cloudfunctions/userTripCRUD/index.js'), 'utf8');
ok(crud.indexOf('packCarPackages') >= 0 && crud.indexOf('packCarSnap') >= 0, '云函数保存套票和车辆快照');

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
