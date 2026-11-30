const copy = require('../../utils/copy');
const data = require('../../utils/data');
const api = require('../../utils/api');
const { ph } = require('../../utils/util');

Page({
  data: {
    publishLabel: copy.strategy.publishLabel,
    article: null
  },

  onLoad(options) {
    this._id = options.id || '';
    const local = data.getStrategy(this._id);
    if (local) this.show(local);
    else if (!this._id) this.show(data.strategies[0]);
    this.loadCloud();
  },

  async loadCloud() {
    try {
      const r = await api.getStrategy(this._id);
      if (!r || !r.found) {
        if (!this.data.article) this.show(data.getStrategy(this._id) || data.strategies[0]);
        return;
      }
      if (r.article) this.show(r.article);
      else this.setData({ article: null });
    } catch (e) {
      if (!this.data.article) this.show(data.strategies[0]);
    }
  },

  show(article) {
    if (!article) {
      this.setData({ article: null });
      return;
    }
    const content = (article.content || []).map(c => {
      if (!c || c.t !== 'img') return c;
      return Object.assign({}, c, { ph: c.src || c.ph || ph(c.text || '攻略配图', 750, 420) });
    });
    this.setData({ article: Object.assign({}, article, { content }) });
    wx.setNavigationBarTitle({ title: article.category || copy.strategy.title });
  },

  previewImage() {
    const urls = this.data.article.content.filter(c => c.t === 'img').map(c => c.ph);
    if (urls.length) {
      wx.previewImage({ current: urls[0], urls });
    }
  }
});
