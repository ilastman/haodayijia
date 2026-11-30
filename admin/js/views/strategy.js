/* ============ 视图：旅行攻略 ============ */
window.VIEWS = window.VIEWS || {};

const STRATEGY_CATS = ['穿搭指南', '季节出行', '避坑攻略', '目的地介绍'];

function strategyToday() {
  const d = new Date();
  const p = n => (n < 10 ? '0' : '') + n;
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}
function strategyBody(doc) {
  if (doc && doc.body) return doc.body;
  return ((doc && doc.content) || []).filter(c => c && c.t === 'p').map(c => c.text).join('\n\n');
}
function strategyImages(doc) {
  if (doc && Array.isArray(doc.images) && doc.images.length) return doc.images.slice();
  return ((doc && doc.content) || []).filter(c => c && c.t === 'img' && c.src).map(c => c.src);
}
function strategyContent(body, images) {
  const content = String(body || '').split(/\n+/).map(s => s.trim()).filter(Boolean).map(text => ({ t: 'p', text }));
  (images || []).forEach(src => { if (src) content.push({ t: 'img', src, text: '' }); });
  return content;
}

window.VIEWS.strategy = {
  nav: true, title: '旅行攻略', icon: '📖',
  comp: {
    name: 'StrategyView',
    data() {
      return {
        S: Store, dlg: false, form: {}, kw: '', cat: '', online: '', selected: [],
        cats: STRATEGY_CATS
      };
    },
    computed: {
      list() {
        let l = (Store.db.strategy || []).slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
        const k = this.kw.trim();
        if (k) l = l.filter(s => (s.title || '').includes(k) || (s.summary || '').includes(k));
        if (this.cat) l = l.filter(s => s.category === this.cat);
        if (this.online !== '') l = l.filter(s => (s.online !== false) === (this.online === '1'));
        return l;
      }
    },
    methods: {
      openAdd() {
        this.form = {
          id: '', title: '', category: STRATEGY_CATS[0], summary: '', body: '',
          date: strategyToday(), cover: '', images: [], online: true
        };
        this.dlg = true;
      },
      openEdit(s) {
        this.form = {
          id: s.id,
          title: s.title || '',
          category: s.category || STRATEGY_CATS[0],
          summary: s.summary || '',
          body: strategyBody(s),
          date: s.date || strategyToday(),
          cover: s.cover || '',
          images: strategyImages(s),
          online: s.online !== false
        };
        this.dlg = true;
      },
      async save() {
        const title = String(this.form.title || '').trim();
        if (!title) { ElementPlus.ElMessage.warning('请输入标题'); return; }
        if (!this.form.category) { ElementPlus.ElMessage.warning('请选择分类'); return; }
        const body = String(this.form.body || '').trim();
        const summary = String(this.form.summary || '').trim();
        if (!summary && !body) { ElementPlus.ElMessage.warning('请填写摘要或正文'); return; }
        const images = (this.form.images || []).filter(Boolean);
        const content = strategyContent(body, images);
        const doc = {
          title,
          category: this.form.category,
          summary: summary || (content.filter(c => c.t === 'p').map(c => c.text).join('').slice(0, 80)),
          body,
          date: this.form.date || strategyToday(),
          cover: this.form.cover || '',
          images,
          content,
          online: this.form.online !== false
        };
        const editing = !!this.form.id;
        try {
          if (editing) await Store.update('strategy', this.form.id, doc);
          else await Store.add('strategy', doc);
        } catch (e) {
          return;
        }
        ElementPlus.ElMessage.success(editing ? '已保存' : '已新增');
        this.dlg = false;
      },
      async onOnline(row, val) {
        try { await Store.update('strategy', row.id, { online: !!val }); }
        catch (e) { /* 云端失败时 store 已回滚并提示 */ }
      },
      async del(s) {
        try { await Store.remove('strategy', s.id); }
        catch (e) { return; }
        ElementPlus.ElMessage.success('已删除');
      },
      async batchDel() {
        if (!this.selected.length) return;
        const n = this.selected.length;
        try { await Store.remove('strategy', this.selected); }
        catch (e) { return; }
        ElementPlus.ElMessage.success('已批量删除 ' + n + ' 条');
        this.selected = [];
      },
      toggleSel(id, v) {
        const i = this.selected.indexOf(id);
        if (v && i < 0) this.selected.push(id);
        else if (!v && i >= 0) this.selected.splice(i, 1);
      },
      previewImg(u) {
        if (!u) return;
        const w = window.open('', '_blank');
        if (w) w.document.write('<img style="max-width:100%" src="' + (window.Store ? window.Store.img(u) : u) + '" alt=""/>');
      }
    },
    template: `
    <div>
      <div class="card">
        <div class="toolbar">
          <el-button type="primary" @click="openAdd">＋ 新增攻略</el-button>
          <Confirm v-if="selected.length" title="确认批量删除所选攻略？" ok-text="删除" @ok="batchDel">
            <el-button type="danger" plain>🗑 批量删除（{{selected.length}}）</el-button>
          </Confirm>
          <el-select v-model="cat" clearable placeholder="全部分类" style="width:140px">
            <el-option v-for="c in cats" :key="c" :label="c" :value="c" />
          </el-select>
          <el-select v-model="online" clearable placeholder="发布状态" style="width:130px">
            <el-option label="已发布" value="1" /><el-option label="未发布" value="0" />
          </el-select>
          <span class="spacer"></span>
          <el-input v-model="kw" placeholder="搜索标题 / 摘要" style="width:220px" clearable><template #prefix>🔍</template></el-input>
        </div>
        <div class="faint" style="margin:-6px 0 12px">分类与小程序「旅行攻略」芯片一致。关闭发布后，该篇不再出现在小程序列表。</div>

        <ul class="sortable">
          <li v-for="s in list" :key="s.id" :style="{opacity: s.online === false ? .55 : 1, cursor:'default'}">
            <el-checkbox :model-value="selected.includes(s.id)" @change="v => toggleSel(s.id, v)" @click.stop />
            <div class="img-wrap" style="width:78px;height:54px;flex:0 0 78px">
              <img v-if="s.cover" :src="img(s.cover)" style="height:100%;object-fit:cover" alt="" @click="previewImg(s.cover)" />
              <div v-else class="faint" style="font-size:12px;line-height:54px;text-align:center">无封面</div>
            </div>
            <div style="flex:1;min-width:0">
              <div style="font-weight:600" class="ellipsis">{{s.title}}
                <span class="st" style="margin-left:8px" :class="s.online === false ? 'st-off' : 'st-on'">{{s.online === false ? '未发布' : '已发布'}}</span>
                <span class="chip" style="margin-left:8px">{{s.category || '未分类'}}</span>
              </div>
              <div class="faint ellipsis" style="margin-top:4px">{{s.summary || '（无摘要）'}}</div>
            </div>
            <div class="soft" style="text-align:right;flex:0 0 auto">{{s.date || '—'}}<div class="faint">{{s.id}}</div></div>
            <el-switch :model-value="s.online !== false" size="small" active-text="发布" @change="v => onOnline(s, v)" />
            <el-button size="small" @click="openEdit(s)">编辑</el-button>
            <Confirm title="确认删除该攻略？" @ok="del(s)"><el-button size="small" type="danger" plain>删除</el-button></Confirm>
          </li>
          <li v-if="!list.length" class="tac" style="cursor:default;justify-content:center;color:var(--ink-faint)">暂无攻略。点「新增攻略」上传封面、标题和正文。</li>
        </ul>
      </div>

      <el-dialog v-model="dlg" :title="form.id ? '编辑攻略' : '新增攻略'" width="720px" append-to-body top="4vh">
        <div class="dlg-body">
          <el-form label-width="88px">
            <el-form-item label="标题" required><el-input v-model="form.title" placeholder="如：呼伦贝尔几月去最好？" /></el-form-item>
            <div class="form-grid-2">
              <el-form-item label="分类" required>
                <el-select v-model="form.category" style="width:100%">
                  <el-option v-for="c in cats" :key="c" :label="c" :value="c" />
                </el-select>
              </el-form-item>
              <el-form-item label="日期">
                <el-date-picker v-model="form.date" type="date" value-format="YYYY-MM-DD" placeholder="发布日期" style="width:100%" :teleported="false" />
              </el-form-item>
            </div>
            <el-form-item label="封面图">
              <ImgPicker v-model="form.cover" :ratio="16/9" title="上传攻略封面" />
            </el-form-item>
            <el-form-item label="摘要"><el-input v-model="form.summary" type="textarea" :rows="2" placeholder="列表卡片上的两行简介" /></el-form-item>
            <el-form-item label="正文"><el-input v-model="form.body" type="textarea" :rows="8" placeholder="一段一行。空行会收成同一段落。" /></el-form-item>
            <el-form-item label="正文配图"><ImgAlbum v-model="form.images" :max="9" title="上传正文配图" /></el-form-item>
            <el-form-item label="发布">
              <el-switch v-model="form.online" />
              <span class="soft" style="margin-left:8px">{{form.online ? '小程序列表可见' : '仅后台可见'}}</span>
            </el-form-item>
          </el-form>
        </div>
        <template #footer>
          <el-button @click="dlg = false">取消</el-button>
          <el-button type="primary" @click="save">保存</el-button>
        </template>
      </el-dialog>
    </div>`,
  },
};
