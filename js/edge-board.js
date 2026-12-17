/* 天马 1217 · 引导与边界情况补齐稿（严格按 Frame 1739336300 真实组件、合并去重、去商业化、克制人话） */
(function () {
  const A = window.TM_ASSETS || {};
  const BG_P = A.cgLampPortrait || '';
  const BG_L = A.cgLandscapeHero || BG_P;
  const COV_Q = A.coverQuarry || BG_P;
  const COV_W = A.coverWolf || BG_P;
  const COV_D = A.coverDetroit || BG_P;
  const COV_U = A.coverUntilDawn || BG_P;
  const HORSE_SVG = `<svg width="52" height="52" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M22 10L23.5 14.5L28 16L23.5 17.5L22 22L20.5 17.5L16 16L20.5 14.5L22 10Z" fill="#7c7c80"/><path d="M36 7L37 10L40 11L37 12L36 15L35 12L32 11L35 10L36 7Z" fill="#7c7c80"/><path d="M18 46C18 33 22 22 33 20C39 19 45 21 49 26L53 33C54 35 52.5 37.5 50 38L42 39.5C40 42 40 47 41 53C33 56 23 55 18 46Z" fill="#7c7c80"/><circle cx="34" cy="30" r="5" fill="#1e1e1e"/><path d="M32.5 27.6L37 30L32.5 32.4V27.6Z" fill="#7c7c80"/></svg>`;

  // Exact minimal 14px white stroke icons matching user's Frame 1739336107 & 1739336308
  const ICO = {
    info: `<svg width="14" height="14" viewBox="0 0 14 14" fill="none"><circle cx="7" cy="7" r="6" stroke="#fff" stroke-opacity="0.88" stroke-width="1.2"/><rect x="6.4" y="6.1" width="1.2" height="3.8" rx="0.6" fill="#fff"/><circle cx="7" cy="4.3" r="0.75" fill="#fff"/></svg>`,
    check: `<svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M2.8 7.3L5.6 10.1L11.2 4.2" stroke="#fff" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    spin: `<svg class="spin-svg" width="14" height="14" viewBox="0 0 14 14" fill="none"><circle cx="7" cy="7" r="5.5" stroke="#fff" stroke-opacity="0.28" stroke-width="1.4"/><path d="M7 1.5A5.5 5.5 0 0 1 12.5 7" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/></svg>`,
    spark: `<svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M7 1.2L8.3 5.7L12.8 7L8.3 8.3L7 12.8L5.7 8.3L1.2 7L5.7 5.7L7 1.2Z" fill="#fff"/></svg>`,
    shuffle: `<svg width="18" height="18" viewBox="0 0 18 18" fill="none"><path d="M3 9H8L12 5M8 9L12 13M12 5H15M12 13H15" stroke="#fff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    retry: `<svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M11.8 7A4.8 4.8 0 1 1 10.4 3.6M11.8 2.2V5H9" stroke="#fff" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`
  };

  const statusBar = () => `
    <div class="status-bar">
      <span>9:41</span>
      <div class="dynamic-island"></div>
      <span style="display:flex;align-items:center;gap:5px;font-size:12px;">
        <svg width="16" height="11" viewBox="0 0 16 11" fill="none"><rect x="0" y="7" width="2.6" height="4" rx="0.8" fill="#fff"/><rect x="4" y="5" width="2.6" height="6" rx="0.8" fill="#fff"/><rect x="8" y="3" width="2.6" height="8" rx="0.8" fill="#fff"/><rect x="12" y="1" width="2.6" height="10" rx="0.8" fill="#fff"/></svg>
        <svg width="24" height="12" viewBox="0 0 24 12" fill="none"><rect x="0.8" y="1" width="19.5" height="10" rx="2.8" stroke="#fff" stroke-opacity="0.55" stroke-width="1.2"/><rect x="2.6" y="2.8" width="15.2" height="6.4" rx="1.2" fill="#fff"/><rect x="21.4" y="4" width="1.8" height="4" rx="0.9" fill="#fff" fill-opacity="0.55"/></svg>
      </span>
    </div>`;

  const capsule = () => `
    <div class="top-capsule">
      <div class="disc" style="background-image:url('${COV_Q}')"></div>
      <div class="close-dot"></div>
    </div>`;

  const axisHtml = () => `
    <div class="tm-axis">
      <div class="tm-clip" style="background-image:url('${BG_P}')"><span>灯灭了</span></div>
      <div class="tm-shuffle">${ICO.shuffle}</div>
      <div class="tm-clip active" style="background-image:url('${BG_P}')"><span>窗前</span><div class="needle"></div></div>
      <div class="tm-shuffle">${ICO.shuffle}</div>
      <div class="tm-clip" style="background-image:url('${BG_L}')"><span>走廊</span></div>
    </div>`;

  function cardHtml(cfg) {
    const cls = cfg.landscape ? 'landscape' : 'portrait';
    const copyStr = `${cfg.title}\n` + cfg.notes.map(n => `• ${n}`).join('\n');
    return `
      <article class="screen-card ${cls}">
        <div class="card-meta">
          <span class="card-title">${cfg.title}</span>
          <button class="copy-btn" data-copy="${encodeURIComponent(copyStr)}">复制注释</button>
        </div>
        <div class="device-stage">
          <div class="device ${cls}">
            ${cfg.body}
            ${cfg.landscape ? '' : statusBar()}
            <div class="home-bar"></div>
          </div>
        </div>
        <ul class="note-list">${cfg.notes.map(n => `<li>${n}</li>`).join('')}</ul>
      </article>`;
  }

  /* ============================================================
     01 还缺的引导（仅 2 组：上滑看剧情树竖/横 + 横屏4步合1可切）
     ============================================================ */
  const BAND_GUIDE = [
    {
      title: '1. 展开剧情轴 · 上滑查看剧情树引导（竖屏）',
      notes: [
        '沿用现有 ✦ 气泡组件（Frame 1739336308），仅 7 字：上滑查看剧情树',
        '与「点击展开选项分支」互斥：同屏只显 1 条，分支气泡消除后下次开轴再出现',
        '上滑展开剧情树后不再出现；未交互则随轴收起隐藏，下次开轴继续显示'
      ],
      body: `
        <div class="scene-bg" style="background-image:url('${BG_P}')"></div>
        <div class="scene-vignette"></div>
        ${capsule()}
        <div class="tm-bubble" style="left:50%;transform:translateX(-50%);bottom:122px;">${ICO.spark}<span>上滑查看剧情树</span></div>
        ${axisHtml()}`
    },
    {
      title: '2. 展开剧情轴 · 上滑查看剧情树引导（横屏配对）',
      landscape: true,
      notes: [
        '横屏展开轴同款气泡，居中浮于剧情轴上方；展开期间底部字幕淡出防叠字',
        '同样与横屏「点击展开选项分支」气泡错开出现，不重叠'
      ],
      body: `
        <div class="scene-bg" style="background-image:url('${BG_L}')"></div>
        <div class="scene-vignette"></div>
        ${capsule()}
        <div class="tm-bubble" style="left:50%;transform:translateX(-50%);bottom:104px;">${ICO.spark}<span>上滑查看剧情树</span></div>
        ${axisHtml()}`
    },
    {
      title: '3. 横屏播放器首次 4 步引导（点击卡片内 1/4~4/4 切换全部 4 步）',
      landscape: true,
      notes: [
        '仅首次进入横屏播放器出现，与竖屏 4 步同款黑底聚光灯；点击屏幕跳下一步，左上角支持「跳过」',
        '第 4/4 步聚光灯对准真实右上角合并胶囊，底部文案改为「点击屏幕开始播放」',
        '横屏不支持上滑锁定倍速，引导内不出现锁速说明'
      ],
      body: `
        <div class="scene-bg" style="background-image:url('${BG_L}')"></div>
        <div class="tm-progress"><div class="fill"></div><div class="dot"></div></div>
        <div class="mask-dark" style="background:rgba(0,0,0,0.78);"></div>
        <div id="lsGuideMount"></div>
        <div style="position:absolute;left:24px;top:20px;z-index:75;display:flex;gap:6px;" id="lsGuideTabs">
          <button class="copy-btn copied" data-step="0">1/4</button>
          <button class="copy-btn" data-step="1">2/4</button>
          <button class="copy-btn" data-step="2">3/4</button>
          <button class="copy-btn" data-step="3">4/4</button>
        </div>`
    }
  ];

  /* ============================================================
     02 播放器内真正剩下的边界（极致合并后仅 5 张）
     ============================================================ */
  const BAND_PLAYER = [
    {
      title: '4. 拖动进度条 · 预览帧加载失败占位',
      notes: [
        '拉取关键帧失败时缩略图位展示中性灰占位底 + 线框图图标（不加报错文案）',
        '下方故事梗概与时间戳正常显示，松手正常执行 Seek'
      ],
      body: `
        <div class="scene-bg" style="background-image:url('${BG_P}')"></div>
        <div class="scene-vignette"></div>
        ${capsule()}
        <div style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);z-index:50;width:236px;display:flex;flex-direction:column;align-items:center;gap:8px;">
          <div style="width:236px;height:132px;border-radius:10px;background:#222224;border:1px solid rgba(255,255,255,0.12);display:flex;align-items:center;justify-content:center;">
            <svg width="28" height="28" viewBox="0 0 28 28" fill="none"><rect x="3" y="5" width="22" height="18" rx="3" stroke="#666" stroke-width="1.5"/><circle cx="10" cy="11" r="1.8" fill="#666"/><path d="M5 20L11 14L15 18L19 15L23 20" stroke="#666" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </div>
          <div style="font-size:13px;color:#fff;text-shadow:0 1px 6px rgba(0,0,0,0.8);">推开阁楼铁门发现旧相册</div>
          <div style="font-size:13px;font-weight:600;color:#fff;">01:24 <span style="color:rgba(255,255,255,0.45);font-weight:400;">/ 06:40</span></div>
        </div>
        <div class="tm-progress"><div class="fill" style="width:52%;"></div><div class="dot" style="left:52%;"></div></div>`
    },
    {
      title: '5. Game 点切后台返回 · 极简暂停确认（重构参考图5）',
      landscape: true,
      notes: [
        '仅互动影游 Game 点切后台/来电返前台时出现，防止一回来直接判定失败',
        'UI 只留 2 句短人话；研发逻辑（剩余不足 3s 自动补足至 3s、闪退回退本段入口、全程 1.0×）写注释不写进弹窗'
      ],
      body: `
        <div class="scene-bg" style="background-image:url('${BG_L}')"></div>
        <div class="mask-dark"></div>
        ${capsule()}
        <div class="tm-dialog">
          <div class="tm-dialog-title">互动已暂停</div>
          <div class="tm-dialog-sub">是否继续当前互动？</div>
          <div class="tm-dialog-actions">
            <button class="tm-btn-neutral">重新开始</button>
            <button class="tm-btn-red">继续</button>
          </div>
        </div>`
    },
    {
      title: '6. 播放器内 · 作品已下架（复用加载失败同款模板）',
      landscape: true,
      notes: [
        '播放中途或从历史/外链直接进播放器遇作品下架时出现（信息流内仍自动跳过）',
        '严格复用你「视频加载失败」的遮罩 + 居中短文案 + 橘色胶囊按钮，右上角退出胶囊常驻'
      ],
      body: `
        <div class="scene-bg" style="background-image:url('${BG_L}')"></div>
        <div class="tm-progress" style="opacity:0.35;"><div class="fill"></div></div>
        <div class="mask-dark"></div>
        ${capsule()}
        <div style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);z-index:55;display:flex;flex-direction:column;align-items:center;gap:16px;">
          <div style="font-size:18px;font-weight:600;color:#fff;">作品已下架</div>
          <button class="tm-btn-retry">返回首页</button>
        </div>`
    },
    {
      title: '7. 二次进入 · 底部断点续播极简浮条',
      notes: [
        '有历史进度再次进入时，首帧起播后在进度条上方展示 2.5s 自动消失',
        '同款 40px 黑半透圆角条：左侧「已续播至 00:42」+ 分割线 + 右侧「重播」'
      ],
      body: `
        <div class="scene-bg" style="background-image:url('${BG_P}')"></div>
        <div class="scene-vignette"></div>
        ${capsule()}
        <div class="tm-toast" style="position:absolute;left:20px;bottom:56px;z-index:55;gap:12px;">
          <span>已续播至 00:42</span>
          <span style="width:1px;height:12px;background:rgba(255,255,255,0.22);"></span>
          <span style="color:#ff6a2b;font-weight:600;">重播</span>
        </div>
        <div class="tm-progress"><div class="fill"></div><div class="dot"></div></div>`
    },
    {
      title: '8. 长按倍速 · 下滑反悔取消态（补齐主稿锁速配对）',
      notes: [
        '仅竖屏：上滑进入「松手锁定 2.0×」后，不松手滑回原位切换本灰态',
        '文案极简 6 字「松手恢复原速」，松手后直接回到默认倍速'
      ],
      body: `
        <div class="scene-bg" style="background-image:url('${BG_P}')"></div>
        <div class="scene-vignette"></div>
        ${capsule()}
        <div class="tm-toast floating" style="top:150px;background:rgba(36,36,38,0.86);color:#ccc;">
          <span>松手恢复原速</span>
        </div>
        <div class="tm-progress" style="bottom:68px;"><div class="fill"></div><div class="dot"></div></div>
        <div style="position:absolute;bottom:34px;left:50%;transform:translateX(-50%);z-index:45;font-size:13px;color:rgba(255,255,255,0.75);">2.0×</div>`
    },
    {
      title: '9. 退出播放 · 二次确认弹窗（横/竖屏通用）',
      notes: [
        '正常播放或互动中点击右上角关闭 / 系统侧滑返回时弹出，主按钮高亮「继续观看」防误退',
        '加载失败、断网、作品下架等异常态点关闭直接退出，不弹二次确认（兑现「随时可退」）',
        '确认退出后自动本地存档并异步上报当前章节与分支进度'
      ],
      body: `
        <div class="scene-bg" style="background-image:url('${BG_P}')"></div>
        <div class="mask-dark"></div>
        ${capsule()}
        <div class="tm-dialog">
          <div class="tm-dialog-title">确定退出播放？</div>
          <div class="tm-dialog-sub">当前剧情进度已自动保存</div>
          <div class="tm-dialog-actions">
            <button class="tm-btn-neutral">退出</button>
            <button class="tm-btn-red">继续观看</button>
          </div>
        </div>`
    }
  ];

  /* ============================================================
     03 非播放器还缺的 3 组界面（推荐触底 / 评论校验 / 通用弹窗）
     ============================================================ */
  const BAND_OTHER = [
    {
      title: '10. 推荐流刷到底 · 触底边缘光晕 + 橡皮筋阻尼（可向上拖拽体验）',
      notes: [
        '触底继续上滑时：内容区以 0.28 阻尼轻微跟手（最大位移 ≤32pt），禁止死锁卡住；松手弹簧回弹',
        '视觉反馈（非弹窗/非 Toast）：底部导航栏上沿随拉力渐显弧形边缘柔光（白 18% 或暖橘 24%，Layer Blur 32）+ 极淡「已经到底了」，松手 280ms 淡出',
        '触感反馈：拉过 20pt 阈值触发 1 次极轻震动（Light Impact）；同套效果可复用于剧情树触边'
      ],
      body: `
        <div class="scene-bg" style="background:#080808;"></div>
        <div style="position:absolute;top:64px;left:50%;transform:translateX(-50%);z-index:58;background:rgba(255,255,255,0.08);border-radius:20px;padding:3px;display:flex;gap:2px;">
          <span style="padding:5px 16px;font-size:13px;color:#999;">精选</span>
          <span style="padding:5px 16px;font-size:13px;font-weight:600;background:rgba(255,255,255,0.18);border-radius:17px;">推荐</span>
        </div>

        <div class="overscroll-stage" id="overscrollStage" title="按住页面向上拖动体验触底微光与阻尼回弹">
          <div class="overscroll-content" id="overscrollContent">
            <div>
              <div style="font-size:23px;font-weight:700;color:#fff;letter-spacing:0.3px;">暂时没有更多推荐</div>
              <div style="font-size:12.5px;color:#777;margin-top:4px;">可以看看这些作品</div>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
              ${[
                [COV_D, '假面破局'],
                [COV_Q, '孤楼死局'],
                [COV_Q, '孤楼死局'],
                [COV_D, '假面破局'],
                [COV_W, '假面破局'],
                [COV_U, '孤楼死局']
              ].map(([img, name]) => `
                <div class="mini-card-6" style="background-image:url('${img}')">
                  <div class="author"><span class="author-dot"></span><span>sup设计组</span></div>
                  <div class="title">${name}</div>
                </div>
              `).join('')}
            </div>
            <div style="display:flex;justify-content:center;margin-top:8px;">
              <button class="tm-btn-retry">${ICO.retry}<span>换一批</span></button>
            </div>
            <div style="display:flex;justify-content:center;gap:6px;margin-top:4px;">
              <button class="copy-btn copied" id="glowWhiteBtn">冷白微光</button>
              <button class="copy-btn" id="glowWarmBtn">暖橘微光</button>
              <button class="copy-btn" id="glowDemoBtn">▶ 演示触底上拉</button>
            </div>
          </div>

          <div class="edge-glow-clip">
            <div class="edge-glow-arc" id="edgeGlowArc"></div>
            <div class="edge-glow-rim" id="edgeGlowRim"></div>
            <div class="edge-hint-text" id="edgeHintText">已经到底了</div>
          </div>
        </div>

        <div style="position:absolute;left:0;right:0;bottom:0;height:82px;background:#0a0a0a;border-top:1px solid rgba(255,255,255,0.08);display:flex;align-items:center;justify-content:space-around;padding-bottom:14px;color:#777;font-size:12px;z-index:60;">
          <span style="color:#f41e28;font-weight:700;">推荐</span><span>片库</span><span>榜单</span><span>我的</span>
        </div>`
    },
    {
      title: '11. 通用极简弹窗 3 合 1（复用同一 286px 组件）',
      notes: [
        '统一中性暗灰 #1F1F21 + 无图标 + 1 行标题 + 1 行短副文 + 灰/红双按钮',
        '覆盖「首次预约开推送」「取消预约」「重新开始观看」3 个场景，无需各自另画整屏'
      ],
      body: `
        <div class="scene-bg" style="background:#0e0e0e;"></div>
        <div style="position:absolute;top:68px;left:0;right:0;bottom:24px;z-index:55;display:flex;flex-direction:column;align-items:center;justify-content:space-evenly;padding:0 20px;">
          <div class="tm-dialog" style="position:static;transform:none;">
            <div class="tm-dialog-title">开启上线通知</div>
            <div class="tm-dialog-sub">作品上线后第一时间通知你</div>
            <div class="tm-dialog-actions">
              <button class="tm-btn-neutral">暂不</button>
              <button class="tm-btn-red">去开启</button>
            </div>
          </div>
          <div class="tm-dialog" style="position:static;transform:none;">
            <div class="tm-dialog-title">取消预约？</div>
            <div class="tm-dialog-sub">取消后将不再收到上线提醒</div>
            <div class="tm-dialog-actions">
              <button class="tm-btn-neutral">再想想</button>
              <button class="tm-btn-red">确认取消</button>
            </div>
          </div>
          <div class="tm-dialog" style="position:static;transform:none;">
            <div class="tm-dialog-title">重新开始观看？</div>
            <div class="tm-dialog-sub">已解锁的结局和探索度不会清空</div>
            <div class="tm-dialog-actions">
              <button class="tm-btn-neutral">取消</button>
              <button class="tm-btn-red">确定</button>
            </div>
          </div>
        </div>`
    }
  ];

  /* ============================================================
     04 视频举报 (4屏) & 作品剧评 (5屏) 全套衍生界面
     ============================================================ */
  const REP_REASONS = ['敏感话题', '引人不适的内容', '侵犯肖像权', '色情低俗', '涉嫌欺诈', '违法犯罪', '虚假宣传', '其他'];
  const BACK_SVG = `<svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M12.5 4.5L7 10L12.5 15.5" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const CHECK_SM = `<svg width="11" height="11" viewBox="0 0 12 12" fill="none"><path d="M2.2 6.2L4.8 8.8L9.8 3.4" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const HEART_SVG = `<svg width="15" height="15" viewBox="0 0 16 16" fill="none"><path d="M8 13.6C8 13.6 2 9.8 2 5.7C2 3.8 3.5 2.4 5.3 2.4C6.5 2.4 7.4 3 8 3.9C8.6 3 9.5 2.4 10.7 2.4C12.5 2.4 14 3.8 14 5.7C14 9.8 8 13.6 8 13.6Z" stroke="#8e8e93" stroke-width="1.3"/></svg>`;
  const DOCK_ICONS = `<svg width="22" height="22" viewBox="0 0 22 22" fill="none"><rect x="3" y="4" width="16" height="14" rx="2.5" stroke="#b5b5b5" stroke-width="1.4"/><circle cx="8" cy="9" r="1.4" fill="#b5b5b5"/><path d="M4.5 16L9 11.5L12.5 14.5L15 12.2L17.5 16" stroke="#b5b5b5" stroke-width="1.4" stroke-linecap="round"/></svg><svg width="22" height="22" viewBox="0 0 22 22" fill="none"><circle cx="11" cy="11" r="8" stroke="#b5b5b5" stroke-width="1.4"/><circle cx="8.3" cy="9.5" r="1" fill="#b5b5b5"/><circle cx="13.7" cy="9.5" r="1" fill="#b5b5b5"/><path d="M8 13.2C8.8 14.5 10 15 11 15C12 15 13.2 14.5 14 13.2" stroke="#b5b5b5" stroke-width="1.3" stroke-linecap="round"/></svg>`;
  const KBD_HTML = `<div class="kbd-panel">
    <div class="kbd-row">${'QWERTYUIOP'.split('').map(k => `<div class="kbd-key">${k}</div>`).join('')}</div>
    <div class="kbd-row">${'ASDFGHJKL'.split('').map(k => `<div class="kbd-key">${k}</div>`).join('')}</div>
    <div class="kbd-row"><div class="kbd-key" style="min-width:42px;background:#222225;">⇧</div>${'ZXCVBNM'.split('').map(k => `<div class="kbd-key">${k}</div>`).join('')}<div class="kbd-key" style="min-width:42px;background:#222225;">⌫</div></div>
    <div class="kbd-row"><div class="kbd-key" style="min-width:74px;background:#222225;font-size:12px;">123</div><div class="kbd-key" style="flex:1;font-size:12px;">空格</div><div class="kbd-key" style="min-width:78px;background:#f41e28;color:#fff;font-size:13px;font-weight:600;">发送</div></div>
  </div>`;

  const reportListHtml = (checkedIdx, isOtherErr = false, noteText = '') => `
    <div class="scene-bg" style="background:#000;"></div>
    <div class="rep-header"><span class="back-ico">${BACK_SVG}</span><span>视频举报</span></div>
    <div class="rep-body">
      <div class="rep-card">
        ${REP_REASONS.map((r, i) => `
          <div class="rep-item">
            <span style="${i === checkedIdx ? 'color:#fff;font-weight:500;' : ''}">${r}</span>
            <span class="rep-radio ${i === checkedIdx ? 'checked' : ''}">${i === checkedIdx ? CHECK_SM : ''}</span>
          </div>`).join('')}
      </div>
      <div style="display:flex;flex-direction:column;gap:8px;">
        <div style="font-size:13.5px;color:#fff;display:flex;align-items:center;gap:4px;">
          <span>补充说明</span>${checkedIdx === 7 ? '<span style="color:#f41e28;">* 必填</span>' : ''}
        </div>
        <div class="rep-textarea ${isOtherErr ? 'error' : ''}">
          <span style="color:${noteText ? '#fff' : '#666'};">${noteText || (checkedIdx === 7 ? '请具体说明举报原因（必填）' : '请对举报进行补充')}</span>
          <span style="position:absolute;right:12px;bottom:10px;font-size:11.5px;color:#666;">${noteText.length}/200</span>
        </div>
      </div>
    </div>`;

  const BAND_REPORT = [
    {
      title: '举报-1 选中常规原因 · 可提交态',
      notes: [
        '单选命中后右侧圆环变红实心勾（#F41E28），底部「提交」点亮可点；未选任何项时置灰，强点弹「请选择举报原因」',
        '顺手修正了原图两处小错别字：「引人不适的内容」「虚假宣传」'
      ],
      body: `
        ${reportListHtml(3, false, '')}
        <div class="rep-submit">提交</div>`
    },
    {
      title: '举报-2 选中「其他」未填补充说明 · 拦截态',
      notes: [
        '选中「其他」时「补充说明」出现红星必填标识；未填文本直接点「提交」时文本框描红并弹 40px 轻 Toast「请填写补充说明」',
        '输入至少 1 个非空字符后解除描红并允许提交'
      ],
      body: `
        ${reportListHtml(7, true, '')}
        <div class="tm-toast floating" style="top:171px;">${ICO.info}<span>请填写补充说明</span></div>
        <div class="rep-submit">提交</div>`
    },
    {
      title: '举报-3 提交中（防连点）→ 提交成功返回态',
      notes: [
        '点击「提交」后按钮置为「提交中」Loading 防连点（800ms / 请求锁死）',
        '接口成功后自动返回原播放/推荐页，顶部弹 40px 轻 Toast「举报已提交」（推荐流入口可同步将当前视频上划移出队列）'
      ],
      body: `
        <div class="scene-bg" style="background-image:url('${COV_Q}')"></div>
        <div class="scene-vignette"></div>
        <div style="position:absolute;top:66px;left:50%;transform:translateX(-50%);z-index:45;background:rgba(20,20,22,0.72);border-radius:20px;padding:3px;display:flex;gap:2px;">
          <span style="padding:5px 16px;font-size:13px;color:#aaa;">精选</span>
          <span style="padding:5px 16px;font-size:13px;font-weight:600;background:rgba(255,255,255,0.2);border-radius:17px;">推荐</span>
        </div>
        <div class="tm-toast floating" style="top:171px;">${ICO.check}<span>举报已提交</span></div>
        <div style="position:absolute;left:18px;right:18px;bottom:108px;z-index:45;display:flex;flex-direction:column;gap:8px;">
          <div style="font-size:17px;font-weight:700;">孤楼死局：封城72小时 ›</div>
          <div style="font-size:13px;color:rgba(255,255,255,0.75);">已切至下一部推荐作品，不再重复展示被举报内容</div>
          <div style="height:42px;border-radius:10px;background:rgba(255,255,255,0.16);display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:600;">▶ 进入剧情  全6章节</div>
        </div>
        <div style="position:absolute;left:0;right:0;bottom:0;height:82px;background:#0a0a0a;border-top:1px solid rgba(255,255,255,0.08);display:flex;align-items:center;justify-content:space-around;padding-bottom:14px;color:#777;font-size:12px;">
          <span style="color:#f41e28;font-weight:700;">推荐</span><span>片库</span><span>榜单</span><span>我的</span>
        </div>`
    },
    {
      title: '举报-4 已填内容返回放弃确认 / 重复举报提示',
      notes: [
        '已填写补充说明但点击左上角「<」返回时，弹极简 286px 确认窗防误退出丢内容（未填文字直接返回不弹窗）',
        '若用户对同一作品重复点击举报，顶部直接弹 40px 轻 Toast「你已举报过该作品」'
      ],
      body: `
        ${reportListHtml(7, false, '第 2 章画面黑屏且音画严重不同步…')}
        <div class="mask-dark"></div>
        <div class="tm-toast floating" style="top:140px;">${ICO.info}<span>你已举报过该作品</span></div>
        <div class="tm-dialog">
          <div class="tm-dialog-title">放弃本次举报？</div>
          <div class="tm-dialog-sub">已填写的内容不会保留</div>
          <div class="tm-dialog-actions">
            <div class="tm-btn-neutral">放弃</div>
            <div class="tm-btn-red">继续编辑</div>
          </div>
        </div>`
    }
  ];

  const cmtTopFeedBg = `
    <div class="scene-bg" style="background-image:url('${COV_Q}')"></div>
    <div style="position:absolute;top:64px;left:50%;transform:translateX(-50%);z-index:45;background:rgba(20,20,22,0.72);border-radius:20px;padding:3px;display:flex;gap:2px;">
      <span style="padding:5px 16px;font-size:13px;color:#aaa;">精选</span>
      <span style="padding:5px 16px;font-size:13px;font-weight:600;background:rgba(255,255,255,0.2);border-radius:17px;">推荐</span>
    </div>`;

  const BAND_COMMENT = [
    {
      title: '剧评-1 拉起键盘输入 / 回复某人态',
      notes: [
        '点击抽屉底部「写点评...」或某条评论「回复」拉起系统键盘，输入栏紧贴键盘上方',
        '回复他人时 placeholder 切换为「回复 @昵称…」；右侧实时展示字数与高亮红「发送」按钮'
      ],
      body: `
        ${cmtTopFeedBg}
        <div class="cmt-drawer" style="height:640px;">
          <div class="cmt-grip"></div>
          <div class="cmt-head"><span>8,271 条剧评</span><span class="close-x">✕</span></div>
          <div class="cmt-list">
            <div class="cmt-row">
              <div class="cmt-av" style="background-image:url('${COV_W}')"></div>
              <div class="cmt-body">
                <div class="cmt-name"><span>林深</span></div>
                <div class="cmt-txt">有人跟我一样吗？第一次听见敲门声没敢开灯，直接进了隐藏结局！</div>
                <div class="cmt-meta"><span>2小时前</span><span>回复</span></div>
              </div>
              <div class="cmt-like">${HEART_SVG}<span>328</span></div>
            </div>
            <div class="cmt-row">
              <div class="cmt-av" style="background-image:url('${COV_D}')"></div>
              <div class="cmt-body">
                <div class="cmt-name"><span>阿遥</span></div>
                <div class="cmt-txt">阁楼铁门那段分支设计太绝了，建议二周目选拿名片。</div>
                <div class="cmt-meta"><span>5小时前</span><span>回复</span></div>
              </div>
              <div class="cmt-like">${HEART_SVG}<span>96</span></div>
            </div>
          </div>
          <div style="background:#1e1e1e;border-top:1px solid rgba(255,255,255,0.08);padding:10px 14px;display:flex;flex-direction:column;gap:8px;">
            <div style="background:#2c2c2e;border-radius:14px;padding:10px 12px;font-size:13.5px;color:#fff;min-height:42px;">回复 @林深：我也是！选躲进柜子还能触发第三个结局<span style="color:#f41e28;">|</span></div>
            <div style="display:flex;align-items:center;justify-content:space-between;">
              <div style="display:flex;gap:14px;align-items:center;">${DOCK_ICONS}</div>
              <div style="display:flex;align-items:center;gap:10px;">
                <span style="font-size:12px;color:#777;">24/200</span>
                <span style="height:30px;padding:0 16px;border-radius:15px;background:#f41e28;color:#fff;font-size:13px;font-weight:600;display:inline-flex;align-items:center;">发送</span>
              </div>
            </div>
          </div>
          ${KBD_HTML}
        </div>`
    },
    {
      title: '剧评-2 空内容强点拦截 & 超字数标红态',
      notes: [
        '输入为空或纯空格时「发送」置灰；强点「发送」触发顶部 40px 轻 Toast「请输入点评内容」',
        '超过单条 200 字上限时，右下计数标红（如 215/200）并置灰「发送」拦截提交'
      ],
      body: `
        ${cmtTopFeedBg}
        <div class="tm-toast floating" style="top:171px;">${ICO.info}<span>请输入点评内容</span></div>
        <div class="cmt-drawer" style="height:640px;">
          <div class="cmt-grip"></div>
          <div class="cmt-head"><span>8,271 条剧评</span><span class="close-x">✕</span></div>
          <div class="cmt-list" style="justify-content:flex-end;gap:12px;">
            <div style="background:#161618;border:1px solid rgba(244,30,40,0.45);border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:6px;">
              <div style="font-size:11.5px;color:#888;">超字数上限态示意</div>
              <div style="font-size:12.5px;color:#ddd;line-height:1.45;">悬疑氛围拉满，每一段分支都能改写结局走向，尤其是阁楼那段反转…</div>
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <span style="font-size:12px;color:#f41e28;font-weight:600;">215/200</span>
                <span style="height:26px;padding:0 12px;border-radius:13px;background:#2e2e30;color:#666;font-size:12px;display:inline-flex;align-items:center;">发送</span>
              </div>
            </div>
          </div>
          <div style="background:#1e1e1e;border-top:1px solid rgba(255,255,255,0.08);padding:10px 14px;display:flex;flex-direction:column;gap:8px;">
            <div style="background:#2c2c2e;border-radius:14px;padding:10px 12px;font-size:13.5px;color:#666;">写点评...</div>
            <div style="display:flex;align-items:center;justify-content:space-between;">
              <div style="display:flex;gap:14px;align-items:center;">${DOCK_ICONS}</div>
              <div style="display:flex;align-items:center;gap:10px;">
                <span style="font-size:12px;color:#666;">0/200</span>
                <span style="height:30px;padding:0 16px;border-radius:15px;background:#2e2e30;color:#666;font-size:13px;display:inline-flex;align-items:center;">发送</span>
              </div>
            </div>
          </div>
          ${KBD_HTML}
        </div>`
    },
    {
      title: '剧评-3 评论发布成功态（插顶 + 总数+1 + 轻Toast）',
      notes: [
        '发布成功后收起键盘，新评论立即插入列表顶部（附微亮底色与「刚刚」标识），顶部总数即时 +1（8,272 条剧评）',
        '同步顶部弹出 40px 轻 Toast「发布成功」（2s 自动消失）；若原先为 0 评论空态，直接切为有评列表'
      ],
      body: `
        ${cmtTopFeedBg}
        <div class="tm-toast floating" style="top:171px;">${ICO.check}<span>发布成功</span></div>
        <div class="cmt-drawer">
          <div class="cmt-grip"></div>
          <div class="cmt-head"><span>8,272 条剧评</span><span class="close-x">✕</span></div>
          <div class="cmt-list">
            <div class="cmt-row just-posted">
              <div class="cmt-av" style="background-image:url('${COV_Q}')"></div>
              <div class="cmt-body">
                <div class="cmt-name"><span>我</span><span style="font-size:10.5px;color:#aaa;background:#2d2d30;padding:1px 6px;border-radius:4px;">刚刚</span></div>
                <div class="cmt-txt">二周目终于打出阁楼隐藏结局，选熄灭油灯那一下鸡皮疙瘩起来了！</div>
                <div class="cmt-meta"><span>刚刚</span><span>回复</span></div>
              </div>
              <div class="cmt-like">${HEART_SVG}<span>0</span></div>
            </div>
            <div class="cmt-row">
              <div class="cmt-av" style="background-image:url('${COV_W}')"></div>
              <div class="cmt-body">
                <div class="cmt-name"><span>林深</span></div>
                <div class="cmt-txt">有人跟我一样吗？第一次听见敲门声没敢开灯，直接进了隐藏结局！</div>
                <div class="cmt-meta"><span>2小时前</span><span>回复</span></div>
              </div>
              <div class="cmt-like">${HEART_SVG}<span>328</span></div>
            </div>
            <div class="cmt-row">
              <div class="cmt-av" style="background-image:url('${COV_D}')"></div>
              <div class="cmt-body">
                <div class="cmt-name"><span>阿遥</span></div>
                <div class="cmt-txt">阁楼铁门那段分支设计太绝了，建议二周目选拿名片。</div>
                <div class="cmt-meta"><span>5小时前</span><span>回复</span></div>
              </div>
              <div class="cmt-like">${HEART_SVG}<span>96</span></div>
            </div>
          </div>
          <div class="cmt-dock">
            <div class="cmt-input-pill"><span>✎</span><span>写点评...</span></div>
            ${DOCK_ICONS}
          </div>
        </div>`
    },
    {
      title: '剧评-4 发送失败点击重发 / 已删除占位 / 列表触底',
      notes: [
        '弱网发送失败不丢草稿：滞留列表顶部，下方红字提示「! 发送失败，点击重试」',
        '父评论被删时保留楼层并灰斜体占位「该评论已删除」，子回复正常展示；列表触底显示「— 已经到底了 —」'
      ],
      body: `
        ${cmtTopFeedBg}
        <div class="cmt-drawer">
          <div class="cmt-grip"></div>
          <div class="cmt-head"><span>8,271 条剧评</span><span class="close-x">✕</span></div>
          <div class="cmt-list">
            <div class="cmt-row">
              <div class="cmt-av" style="background-image:url('${COV_Q}')"></div>
              <div class="cmt-body">
                <div class="cmt-name"><span>我</span></div>
                <div class="cmt-txt" style="color:#aaa;">阁楼密码线索其实在第一章桌上的怀表里…</div>
                <div class="cmt-meta" style="color:#f41e28;font-weight:500;"><span>! 发送失败，点击重试</span></div>
              </div>
            </div>
            <div class="cmt-row">
              <div class="cmt-av" style="background:#2c2c2e;"></div>
              <div class="cmt-body">
                <div class="cmt-txt" style="color:#666;font-style:italic;background:rgba(255,255,255,0.03);padding:6px 10px;border-radius:8px;">该评论已删除</div>
                <div style="margin-top:6px;padding-left:10px;border-left:2px solid #333;display:flex;flex-direction:column;gap:3px;">
                  <div class="cmt-name"><span>林深</span></div>
                  <div class="cmt-txt" style="font-size:13px;">同问，二周目到底选哪扇门才能保住白衣女子？</div>
                  <div class="cmt-meta"><span>1小时前</span><span>回复</span></div>
                </div>
              </div>
            </div>
            <div style="text-align:center;font-size:12px;color:#666;margin-top:auto;padding-bottom:14px;">— 已经到底了 —</div>
          </div>
          <div class="cmt-dock">
            <div class="cmt-input-pill"><span>✎</span><span>写点评...</span></div>
            ${DOCK_ICONS}
          </div>
        </div>`
    },
    {
      title: '剧评-5 长按评论操作栏 & 删除二次确认',
      notes: [
        '长按他人评论弹出：回复 / 复制 / 举报；长按自己评论弹出：复制 / 删除（红字）',
        '点击「删除」弹同款 286px 极简暗灰确认窗「删除这条评论？」，确认后移除并弹「已删除」'
      ],
      body: `
        ${cmtTopFeedBg}
        <div class="cmt-drawer">
          <div class="cmt-grip"></div>
          <div class="cmt-head"><span>8,272 条剧评</span><span class="close-x">✕</span></div>
          <div class="cmt-list">
            <div class="cmt-row just-posted">
              <div class="cmt-av" style="background-image:url('${COV_Q}')"></div>
              <div class="cmt-body">
                <div class="cmt-name"><span>我</span></div>
                <div class="cmt-txt">二周目终于打出阁楼隐藏结局，选熄灭油灯那一下鸡皮疙瘩起来了！</div>
                <div class="cmt-meta"><span>刚刚</span><span>回复</span></div>
              </div>
            </div>
          </div>
        </div>
        <div class="mask-dark" style="background:rgba(0,0,0,0.62);z-index:60;"></div>
        <div class="tm-dialog" style="top:340px;z-index:70;">
          <div class="tm-dialog-title">删除这条评论？</div>
          <div class="tm-dialog-sub">删除后将无法恢复</div>
          <div class="tm-dialog-actions">
            <div class="tm-btn-neutral">取消</div>
            <div class="tm-btn-red">删除</div>
          </div>
        </div>
        <div class="action-sheet">
          <div class="action-sheet-item">回复</div>
          <div class="action-sheet-item">复制评论</div>
          <div class="action-sheet-item">举报评论</div>
          <div class="action-sheet-item danger">删除（仅自己评论显示）</div>
          <div class="action-sheet-item cancel">取消</div>
        </div>`
    }
  ];

  /* ============================================================
     04 组件复用合集（Toast 全库 + 天马马头空态全库 + 精简去商业化注释）
     ============================================================ */
  const TOAST_LIB = [
    { icon: 'spin', text: '正在缓冲', scene: '弱网 >500ms / 分支交界节点加载（复用）', done: true },
    { icon: 'info', text: '切换失败，请检查网络后重试', scene: '分支模式重选历史节点失败', done: true },
    { icon: 'info', text: '当前非 Wi-Fi 环境，请注意流量消耗', scene: 'Wi-Fi 切移动网（单次会话仅弹 1 次）', done: true },
    { icon: 'check', text: '将减少此类视频推荐', scene: '推荐流点击「不感兴趣」', done: true },
    { icon: 'info', text: '作品下架啦，已自动跳过', scene: '推荐流滑到下架作品', done: true },
    { icon: 'check', text: '网络已恢复', scene: '断网重连后自动静默续播', done: false },
    { icon: 'info', text: '请输入点评内容', scene: '写点评为空/纯空格时强点发送', done: false },
    { icon: 'check', text: '发布成功', scene: '点评发布成功插入列表顶部', done: false },
    { icon: 'check', text: '举报已提交', scene: '「视频举报」页点击红色提交后', done: false },
    { icon: 'check', text: '预约成功，上线后将通知你', scene: '详情页点击「预约作品」成功', done: false },
    { icon: 'info', text: '已自动选择默认项', scene: '限时分支首次超时自动推进（全局1次）', done: false },
    { icon: 'info', text: '当前设备已静音', scene: '系统媒体音量为 0 进入播放器', done: false },
    { icon: 'info', text: '耳机已断开，已暂停', scene: '播放中拔出耳机/蓝牙断开自动暂停', done: false }
  ];

  const EMPTY_LIB = [
    { text: '暂无剧评，来写下第一条吧！', scene: '剧评抽屉 0 评论（你已画）', retry: false },
    { text: '加载失败，请检查网络', scene: '首页/列表加载失败或断网（合并态）', retry: true },
    { text: '暂无观看记录', scene: '个人中心 · 观看历史空态', retry: false },
    { text: '暂无收藏作品', scene: '个人中心 · 收藏/预约空态', retry: false },
    { text: '未找到相关作品', scene: '搜索无结果空态', retry: false }
  ];

  const SPEC_COPY = `【天马 1217 · 引导与边界精简注释（去商业化版）】
1. 数值写死：缓冲 >500ms 出「正在缓冲」；加载超时 12s 切「视频加载失败」；长按 300ms + 位移 10pt 区分倍速与亮音量；限时/Game 中断返回不足 3s 补足 3s；播放态 5s 无操作自动收起进度条；点击重试/提交按钮节流 800ms。
2. 引导规则：首次进入且首帧出画后弹（异常/断网态不弹）；点完或「跳过」才记完成；同屏最多 1 条引导——开轴先出「点击展开选项分支」，消除后下次开轴再出「上滑查看剧情树」。
3. 按钮与层级：异常遮罩（加载失败/下架/暂停确认）下，右上角合并胶囊（设置|关闭）强制浮于遮罩之上、100% 亮度常驻可退；全局 Toast 同屏最多 1 条，后者覆盖前者，严禁叠罗汉。
4. 防误触：停在分支选项页时，点空白收起剧情树/设置抽屉严禁穿透误选底层选项；推荐流 PV 播满自动入局瞬间，若用户手指正在上滑切剧则优先切剧；横屏左右各留 ≥24pt 边区防系统侧滑退出。
5. 2 项待产品拍板：① 锁定倍速遇分支/Game 结束恢复锁速 vs 切后台重置 1.0×（建议前者恢复、后者重置）；② 横竖屏切换时分支/Game/拖动中强制锁定方向。`;

  function renderKits() {
    const toastCopy = TOAST_LIB.map(t => `• ${t.text}  （${t.scene}）`).join('\n');
    return `
      <div class="kit-grid">
        <div class="kit-panel">
          <div class="kit-head">
            <div>
              <div class="kit-title">A · 全站 40px 轻 Toast 文案库（复用同一组件，不用另画整屏）</div>
              <div class="kit-sub">完全沿用 Frame 1739336107：高 40px、圆角 20px、黑磨砂无彩边、14px 细白图标、4~12 字短人话</div>
            </div>
            <button class="copy-btn" data-copy="${encodeURIComponent(toastCopy)}">复制全部文案</button>
          </div>
          <div>
            ${TOAST_LIB.map(t => `
              <div class="toast-row">
                <div class="tm-toast">${ICO[t.icon]}<span>${t.text}</span></div>
                <div class="toast-meta">
                  ${t.scene}
                  <span class="${t.done ? 'toast-tag-done' : 'toast-tag-new'}">${t.done ? '已有' : '新增'}</span>
                </div>
              </div>
            `).join('')}
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:20px;">
          <div class="kit-panel">
            <div class="kit-head">
              <div>
                <div class="kit-title">B · 全站空状态 & 列表离线合集（复用你 1025:17929 马头样式）</div>
                <div class="kit-sub">统一灰色天马马头 + 1 行短灰字，列表加载失败与断网合并复用橘色「点击重试」</div>
              </div>
            </div>
            <div class="empty-cards-grid">
              ${EMPTY_LIB.map(e => `
                <div class="empty-tile">
                  <div style="width:52px;height:52px;display:flex;align-items:center;justify-content:center;">${HORSE_SVG}</div>
                  <div class="empty-text">${e.text}</div>
                  ${e.retry ? `<button class="tm-btn-retry" style="height:34px;font-size:13px;padding:0 16px;">${ICO.retry}<span>点击重试</span></button>` : ''}
                  <div class="empty-scene">${e.scene}</div>
                </div>
              `).join('')}
            </div>
          </div>

          <div class="kit-panel">
            <div class="kit-head">
              <div>
                <div class="kit-title">C · 精简版边界注释（已去商业化 · 可直接贴进画板）</div>
                <div class="kit-sub">只留研发和 QA 真正在意的硬参数、防撞车与防穿透底线</div>
              </div>
              <button class="copy-btn" data-copy="${encodeURIComponent(SPEC_COPY)}">一键复制贴 Figma</button>
            </div>
            <table class="spec-table">
              <thead><tr><th style="width:28%;">维度</th><th>写死口径（直接给研发）</th></tr></thead>
              <tbody>
                <tr><td><strong>时间与手势阈值</strong></td><td>缓冲 <code>&gt;500ms</code> 出「正在缓冲」；加载超时 <code>12s</code> 切「视频加载失败」；长按 <code>300ms</code> + 位移 <code>10pt</code> 区分倍速与亮音量；限时/Game 中断返回不足 <code>3s</code> 补足 <code>3s</code>；播放态 <code>5s</code> 自动收起轴；重试/提交节流 <code>800ms</code>。</td></tr>
                <tr><td><strong>引导防撞车</strong></td><td>异常/断网态不弹新手引导；同屏最多 1 条引导——开轴先出「点击展开选项分支」，消除后下次开轴再出「上滑查看剧情树」。</td></tr>
                <tr><td><strong>层级与 Toast 队列</strong></td><td>加载失败 / 作品下架 / 暂停确认遮罩下，右上角合并胶囊始终浮于遮罩之上（100% 亮度常驻可退）；Toast 同屏最多 1 条，后者覆盖前者。</td></tr>
                <tr><td><strong>手势防穿透</strong></td><td>分支选项页点空白收起剧情树/设置抽屉严禁穿透误选选项；推荐流 PV 播满欲入局时手指上滑优先切剧；横屏左右留 <code>≥24pt</code> 防侧滑退出。</td></tr>
                <tr><td><strong>待产品拍板（仅2项）</strong></td><td>① 锁定倍速遇分支/Game 结束自动恢复锁速，但切后台返回重置默认速；② 分支选择 / Game 点 / 拖动预览期间锁定横竖屏禁止旋转。</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>`;
  }

  // Render All
  document.getElementById('grid-guide').innerHTML = BAND_GUIDE.map(cardHtml).join('');
  document.getElementById('grid-player').innerHTML = BAND_PLAYER.map(cardHtml).join('');
  document.getElementById('grid-other').innerHTML = BAND_OTHER.map(cardHtml).join('');
  document.getElementById('grid-rep').innerHTML = BAND_REPORT.map(cardHtml).join('');
  document.getElementById('grid-cmt').innerHTML = BAND_COMMENT.map(cardHtml).join('');
  document.getElementById('kits-wrap').innerHTML = renderKits();

  // Interactive Landscape 4-Step Guide Switcher (Card 3)
  const lsStepsData = [
    {
      title: '点击屏幕暂停 <span style="color:#ff6a2b;">(1/4)</span>',
      sub: '再点一次继续播放',
      foot: '点击屏幕以继续',
      spot: `<div style="position:absolute;top:118px;left:50%;transform:translateX(-50%);width:74px;height:74px;border-radius:50%;background:rgba(255,255,255,0.1);border:1px solid rgba(255,255,255,0.22);display:flex;align-items:center;justify-content:center;z-index:55;">
               <svg width="26" height="26" viewBox="0 0 26 26" fill="none"><path d="M8 5L21 13L8 21V5Z" fill="#fff"/></svg>
             </div>`,
      capBright: false
    },
    {
      title: '点击分支或互动点 <span style="color:#ff6a2b;">(2/4)</span>',
      sub: '选择不同的剧情走向',
      foot: '点击屏幕以继续',
      spot: `<div style="position:absolute;top:114px;left:50%;transform:translateX(-50%);display:flex;gap:14px;z-index:55;">
               <div style="padding:10px 22px;border-radius:10px;background:rgba(255,255,255,0.12);border:1px solid rgba(255,255,255,0.28);font-size:13px;">推门进入</div>
               <div style="padding:10px 22px;border-radius:10px;background:rgba(255,255,255,0.12);border:1px solid rgba(255,255,255,0.28);font-size:13px;">转身离开</div>
             </div>`,
      capBright: false
    },
    {
      title: '拖动底部剧情轴 <span style="color:#ff6a2b;">(3/4)</span>',
      sub: '回看剧情或重选分支',
      foot: '点击屏幕以继续',
      spot: `<div style="position:absolute;left:32px;right:32px;bottom:20px;height:16px;border-radius:8px;border:1.5px solid #f41e28;background:rgba(244,30,40,0.14);z-index:55;"></div>`,
      capBright: false
    },
    {
      title: '点击右上角 <span style="color:#ff6a2b;">(4/4)</span>',
      sub: '进行播放设置或退出',
      foot: '点击屏幕开始播放',
      spot: `<div style="position:absolute;top:14px;right:18px;width:95px;height:52px;border-radius:26px;border:1.5px solid #ff6a2b;background:rgba(255,106,43,0.16);z-index:68;"></div>`,
      capBright: true
    }
  ];

  const lsMount = document.getElementById('lsGuideMount');
  const lsTabs = document.getElementById('lsGuideTabs');
  function renderLsStep(idx) {
    const s = lsStepsData[idx];
    lsMount.innerHTML = `
      <div style="position:absolute;right:126px;top:27px;z-index:75;font-size:13px;color:rgba(255,255,255,0.62);">跳过</div>
      <div style="opacity:${s.capBright ? '1' : '0.32'};">${capsule()}</div>
      ${s.spot}
      <div style="position:absolute;top:216px;left:50%;transform:translateX(-50%);z-index:60;text-align:center;width:420px;">
        <div style="font-size:17px;font-weight:600;color:#fff;">${s.title}</div>
        <div style="font-size:13px;color:rgba(255,255,255,0.62);margin-top:6px;">${s.sub}</div>
      </div>
      <div style="position:absolute;bottom:48px;left:50%;transform:translateX(-50%);z-index:60;font-size:13px;color:rgba(255,255,255,0.85);">${s.foot}</div>`;
  }
  if (lsMount && lsTabs) {
    renderLsStep(0);
    lsTabs.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-step]');
      if (!b) return;
      lsTabs.querySelectorAll('button').forEach(x => x.classList.remove('copied'));
      b.classList.add('copied');
      renderLsStep(parseInt(b.dataset.step, 10));
    });
  }

  // Interactive Overscroll Edge Glow + Rubber-Band Damping (Card 10)
  const osStage = document.getElementById('overscrollStage');
  const osContent = document.getElementById('overscrollContent');
  const osArc = document.getElementById('edgeGlowArc');
  const osRim = document.getElementById('edgeGlowRim');
  const osHint = document.getElementById('edgeHintText');
  const gWhiteBtn = document.getElementById('glowWhiteBtn');
  const gWarmBtn = document.getElementById('glowWarmBtn');
  const gDemoBtn = document.getElementById('glowDemoBtn');

  if (osStage && osContent && osArc && osRim && osHint) {
    let dragging = false;
    let startY = 0;

    function applyPull(rawDeltaUp) {
      const clamped = Math.max(0, Math.min(rawDeltaUp, 150));
      // Rubber-band damping (0.28 ratio, capped at 32px)
      const shift = Math.min(32, Math.pow(clamped, 0.85) * 0.45);
      const ratio = Math.min(1, shift / 28);
      osContent.classList.remove('rebound');
      osArc.classList.remove('fade-out');
      osRim.classList.remove('fade-out');
      osHint.classList.remove('fade-out');
      osContent.style.transform = `translateY(${-shift.toFixed(1)}px)`;
      osArc.style.opacity = ratio.toFixed(2);
      osArc.style.transform = `translateX(-50%) scaleY(${(0.3 + ratio * 0.85).toFixed(2)})`;
      osRim.style.opacity = (ratio * 0.9).toFixed(2);
      osHint.style.opacity = (ratio * 0.65).toFixed(2);
    }

    function releasePull() {
      osContent.classList.add('rebound');
      osArc.classList.add('fade-out');
      osRim.classList.add('fade-out');
      osHint.classList.add('fade-out');
      osContent.style.transform = 'translateY(0px)';
      osArc.style.opacity = '0';
      osArc.style.transform = 'translateX(-50%) scaleY(0.3)';
      osRim.style.opacity = '0';
      osHint.style.opacity = '0';
    }

    osStage.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      dragging = true;
      startY = e.clientY;
      osStage.setPointerCapture(e.pointerId);
    });
    osStage.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const pullUp = startY - e.clientY;
      if (pullUp > 0) applyPull(pullUp);
    });
    const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      releasePull();
    };
    osStage.addEventListener('pointerup', endDrag);
    osStage.addEventListener('pointercancel', endDrag);

    // Mouse wheel scroll down also previews overscroll glow smoothly
    let wheelTimer = null;
    osStage.addEventListener('wheel', (e) => {
      if (e.deltaY > 0) {
        e.preventDefault();
        applyPull(Math.min(110, e.deltaY * 1.1));
        clearTimeout(wheelTimer);
        wheelTimer = setTimeout(releasePull, 260);
      }
    }, { passive: false });

    if (gWhiteBtn && gWarmBtn) {
      gWhiteBtn.addEventListener('click', () => {
        osArc.classList.remove('warm'); osRim.classList.remove('warm');
        gWhiteBtn.classList.add('copied'); gWarmBtn.classList.remove('copied');
      });
      gWarmBtn.addEventListener('click', () => {
        osArc.classList.add('warm'); osRim.classList.add('warm');
        gWarmBtn.classList.add('copied'); gWhiteBtn.classList.remove('copied');
      });
    }
    if (gDemoBtn) {
      gDemoBtn.addEventListener('click', () => {
        let p = 0;
        const step = () => {
          p += 7;
          if (p <= 115) {
            applyPull(p);
            requestAnimationFrame(step);
          } else {
            setTimeout(releasePull, 420);
          }
        };
        requestAnimationFrame(step);
      });
    }
  }

  // Interactive Comment Validation Demo (Card 11)
  const cmtInput = document.getElementById('cmtInput');
  const cmtSend = document.getElementById('cmtSendBtn');
  const cmtToast = document.getElementById('cmtToast');
  if (cmtSend && cmtInput && cmtToast) {
    cmtSend.addEventListener('click', () => {
      const v = cmtInput.value.trim();
      if (!v) {
        cmtToast.innerHTML = `${ICO.info}<span>请输入点评内容</span>`;
      } else if (v.length > 20) {
        cmtToast.innerHTML = `${ICO.info}<span>最多输入 200 字</span>`;
      } else {
        cmtToast.innerHTML = `${ICO.check}<span>发布成功</span>`;
        cmtInput.value = '';
      }
    });
  }

  // Global Copy Toast
  const fb = document.getElementById('copyFeedback');
  let fbTimer = null;
  document.body.addEventListener('click', (e) => {
    const btn = e.target.closest('.copy-btn[data-copy]');
    if (!btn) return;
    const text = decodeURIComponent(btn.dataset.copy || '');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    const orig = btn.textContent;
    btn.textContent = '已复制';
    btn.classList.add('copied');
    fb.classList.add('show');
    clearTimeout(fbTimer);
    fbTimer = setTimeout(() => fb.classList.remove('show'), 1800);
    setTimeout(() => { btn.textContent = orig; btn.classList.remove('copied'); }, 1400);
  });

  // Band Tabs & Zoom
  document.querySelectorAll('.nav-pill').forEach(p => {
    p.addEventListener('click', () => {
      document.querySelectorAll('.nav-pill').forEach(x => x.classList.remove('active'));
      p.classList.add('active');
      const id = p.dataset.band;
      document.querySelectorAll('.band').forEach(b => b.classList.toggle('hidden', id !== 'all' && b.id !== id));
    });
  });
  document.querySelectorAll('.js-zoom').forEach(b => {
    b.addEventListener('click', () => {
      document.querySelectorAll('.js-zoom').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      document.documentElement.style.setProperty('--zoom', b.dataset.zoom);
    });
  });
})();
