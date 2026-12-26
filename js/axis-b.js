/* ==========================================================================
 * TianmaPlayerAxisB — Standalone Option B Demo (Adaptive Dense-Dot Denoise)
 * Subclasses TianmaPlayerAxisV2 without modifying any existing file!
 *
 * Core Option B Rules:
 *   1. Keep full-episode overview zoom on long-press (one-finger coarse seek back to 00:00).
 *   2. Measure actual overview node spacing; when minGap < 16pt (or avgGap < 24pt with >= 8 nodes):
 *      - Automatically activate Dense Overview Denoise!
 *      - "pure" mode: hide all dense branch dots -> clean uninterrupted red bar.
 *      - "chapter" mode: hide dense branch dots -> show ONLY clean chapter divider ticks.
 *      - Disable magnetic branch snap in dense overview so dragging stays smooth & never blocks dwell.
 *   3. When user pauses (>= 600ms) -> enter Detail-Expand mode:
 *      - Smoothly expand focused segment to natural scale (capped at 85% viewport width).
 *      - Reveal the focused segment's surrounding branch/game dots cleanly + re-enable ±7pt magnetic snap!
 *   4. When episode is sparse (node spacing >= 16pt):
 *      - Overview keeps branch dots visible & snappable as usual (smart adaptive behavior!).
 * ========================================================================== */
(function () {
  'use strict';

  const DENSE_MIN_GAP_PT = 16;   // Threshold from spec: hide overview dots when gap < 16pt!
  const DENSE_AVG_GAP_PT = 24;   // Secondary density guard when >= 8 nodes crowd the bar

  /* ========== STANDALONE HIGH-DENSITY / SPARSE EPISODE BUILDER ========== */
  function buildAxisBEpisode(baseEp, preset = 'dense32') {
    const isLand = baseEp.orientation === 'landscape';
    const baseStoryNodes = baseEp.initialPath.map(id => baseEp.nodes[id]).filter(Boolean);

    const presetCfg = preset === 'sparse10'
      ? { count: 10, slices: [2, 2, 2, 2, 2], durMin: 74, durSpan: 34, branchEvery: 3, label: '稀疏长段(10段·3分支)' }
      : preset === 'ultra48'
        ? { count: 48, slices: [10, 10, 10, 9, 9], durMin: 12, durSpan: 10, branchEvery: 2, denseExtra: true, label: '极限高频(48段·28分支)' }
        : { count: 32, slices: [7, 6, 7, 6, 6], durMin: 15, durSpan: 13, branchEvery: 2, denseExtra: true, label: '高频短段(32段·18分支)' };

    const { count, slices, durMin, durSpan, branchEvery, denseExtra } = presetCfg;

    const titleBank = [
      '序幕断电', '窗外黑影', '午夜来电', '暗廊脚步', '铜锁密室', '书房残页', '火漆密函',
      '地下档案', '胶片证词', '铁门异响', '信号塔台', '雨夜追踪', '钟楼截断', '旧港码头',
      '货轮甲板', '中控机房', '暗巷伏击', '双面对峙', '灯塔残光', '最后电报', '身份揭晓',
      '倒计时起', '冲破封锁', '黎明前夜', '密室机关', '换防口令', '暗格钥匙', '电台杂音',
      '残缺日记', '天台微光', '铁轨震颤', '闸门下坠', '急救信号', '旧照片墙', '雨幕回声',
      '走廊死角', '通风管道', '地窖铁门', '备用电源', '密码键盘', '探照灯影', '神秘名片',
      '旧地铁站', '末班检修', '顶层孤灯', '齿轮暗影', '雾港汽笛', '晨光破晓'
    ];
    const synBank = [
      '暴雨夜全楼突然停电，桌上油灯忽明忽暗',
      '闪电划破雨幕，门廊外出现一个静止的黑影',
      '老式座机骤然响起，听筒里只有急促呼吸声',
      '推开房门步入漆黑长廊，手电扫过湿润脚印',
      '用细铁丝拨开生锈弹子，侧身潜入尘封书房',
      '壁炉架上摆着半张撕毁合照与泛黄便签',
      '火漆信封从门缝滑入，警示切勿相信四楼',
      '顺着螺旋铁梯下至地下室，翻出七年前卷宗',
      '老旧放映机缓缓转动，胶片闪过熟悉面孔',
      '走廊尽头铁门突然合拢，探照灯逐层扫射',
      '攀上雨中旧信号塔，截获加密换防口令',
      '穿过狭窄积水后巷，甩开紧追不舍巡逻队',
      '钟楼齿轮轰鸣作响，整点前必须切断电源',
      '迷雾旧码头上，一盏孤零煤油灯正在晃动',
      '登上即将启航货轮甲板，集装箱后传来响动',
      '潜入核心控制室，屏幕闪烁着航线倒计时'
    ];
    const promptBank = [
      '门外脚步逼近，你决定...',
      '电话那头突然沉默，你会...',
      '前方走廊岔路口，选哪条？',
      '发现上锁的暗格，你的选择...',
      '警报即将响起，立刻行动...',
      '探照灯扫向这边，你会...'
    ];

    const baseChaps = baseEp.chapters || [];
    const chapNames = ['神秘邀请', '潜入宅邸', '密室真相', '暗夜突围', '黎明终局'];
    const ep = {
      ...baseEp,
      chapters: chapNames.map((name, ci) => ({
        id: `bch${ci + 1}`,
        range: name,
        num: `第 ${ci + 1} 章`,
        name,
        thumb: (baseChaps[ci % baseChaps.length] || {}).thumb || window.TM_ASSETS.cgLampPortrait,
        locked: false,
        payLocked: false
      })),
      nodes: {},
      initialPath: [],
      initialVisited: [],
      initialBranchChoices: {},
      initialBranchExplored: {}
    };
    ep.chapters.push({
      id: 'bch6',
      range: '隐藏尾声',
      num: '第 6 章',
      name: '隐藏尾声',
      thumb: (baseChaps[baseChaps.length - 1] || {}).thumb || window.TM_ASSETS.coverMetro,
      locked: true,
      payLocked: true
    });

    ep.nodes.b_qte = {
      id: 'b_qte', type: 'game', chapter: 'bch2',
      title: '紧急 QTE · 破解机关锁',
      instruction: '在倒计时结束前连续点击 3 次能量环！',
      requiredHits: 3, duration: 8,
      successTarget: 'b_seg_3', failTarget: 'b_seg_3'
    };

    const makeNode = (id, chId, mainPos, sidePos, src, overrides = {}) => {
      const cloned = JSON.parse(JSON.stringify(src));
      delete cloned.next;
      delete cloned.nextBranch;
      delete cloned.nextGame;
      delete cloned.extraGame;
      delete cloned.isEnding;
      delete cloned.endingTag;
      return Object.assign(cloned, {
        id,
        chapter: chId,
        row: isLand ? sidePos : mainPos,
        col: isLand ? mainPos : sidePos,
        locked: false,
        payLocked: false
      }, overrides);
    };

    const segChapStart = [];
    let cursor = 0;
    for (let ci = 0; ci < 5; ci++) {
      const chId = `bch${ci + 1}`;
      const len = slices[ci];
      segChapStart.push(cursor);
      for (let li = 0; li < len; li++) {
        const idx = cursor++;
        const src = baseStoryNodes[idx % baseStoryNodes.length];
        const nid = `b_seg_${idx}`;
        const dur = durMin + ((idx * 7 + ci * 3) % (durSpan + 1));
        const node = makeNode(nid, chId, li, 0, src, {
          title: titleBank[idx % titleBank.length],
          synopsis: synBank[idx % synBank.length],
          dur
        });
        if (idx < count - 1) node.next = `b_seg_${idx + 1}`;
        ep.nodes[nid] = node;
        ep.initialPath.push(nid);
        ep.initialVisited.push(nid);
      }
    }

    // Populate branch nodes according to density preset (non-crossing dead-end or single merge!)
    let branchCount = 0;
    for (let ci = 0; ci < 5; ci++) {
      const len = slices[ci];
      for (let li = 0; li < len; li++) {
        const idx = segChapStart[ci] + li;
        if (idx >= count - 1) continue;
        // High-density short-clip pattern: branch on every 2nd segment + occasional adjacent short segments
        const shouldBranch = preset === 'sparse10'
          ? (li === 0 && ci < 3)
          : (li % branchEvery === 0 || (denseExtra && li === len - 2 && ci % 2 === 0));
        if (!shouldBranch) continue;

        const parent = ep.nodes[`b_seg_${idx}`];
        const nextMain = ep.nodes[`b_seg_${idx + 1}`];
        if (!parent || !nextMain) continue;

        const bi = branchCount++;
        const branchId = `b_br_${bi}`;
        const sideId = `b_side_${bi}`;
        const sideSrc = baseStoryNodes[(idx + 2) % baseStoryNodes.length];
        const isDead = bi % 2 === 0;
        const sideOv = {
          title: isDead ? `危机分支${bi + 1}` : `暗线绕行${bi + 1}`,
          synopsis: isDead ? '贸然行动暴露行踪，触发死亡结局' : '沿隐蔽暗道绕开守卫，重回主线',
          dur: 22
        };
        if (isDead) {
          sideOv.isEnding = true;
          sideOv.endingTag = '死亡结局';
        } else {
          const m2 = ep.nodes[`b_seg_${idx + 2}`];
          if (m2 && m2.chapter === parent.chapter) sideOv.next = m2.id;
          else { sideOv.isEnding = true; sideOv.endingTag = '支线结局'; }
        }
        ep.nodes[sideId] = makeNode(sideId, parent.chapter, li + 1, 1, sideSrc, sideOv);
        ep.initialVisited.push(sideId);

        ep.nodes[branchId] = {
          id: branchId,
          type: 'branch',
          chapter: parent.chapter,
          prompt: promptBank[bi % promptBank.length],
          options: [
            { id: `bo_${bi}_m`, label: `继续推进 · ${nextMain.title}`, target: nextMain.id, thumb: nextMain.thumb },
            { id: `bo_${bi}_s`, label: isDead ? '冒险正面试探' : '绕道暗巷潜行', target: sideId, thumb: sideSrc.thumb }
          ]
        };
        delete parent.next;
        parent.nextBranch = branchId;
        ep.initialBranchChoices[branchId] = `bo_${bi}_m`;
        ep.initialBranchExplored[branchId] = [`bo_${bi}_m`, `bo_${bi}_s`];
      }
    }

    // Attach 1 clean Game node in Chapter 2
    const gameIdx = segChapStart[1] + 1;
    if (ep.nodes[`b_seg_${gameIdx}`] && !ep.nodes[`b_seg_${gameIdx}`].nextBranch) {
      ep.nodes[`b_seg_${gameIdx}`].nextGame = 'b_qte';
      ep.nodes.b_qte.successTarget = `b_seg_${gameIdx + 1}`;
      ep.nodes.b_qte.failTarget = `b_seg_${gameIdx + 1}`;
    }

    ep.nodes.b_epilogue = makeNode('b_epilogue', 'bch6', 0, 0, baseStoryNodes[0], {
      title: '幕后真凶',
      synopsis: '解锁完整版后开启最终隐藏章',
      dur: 45,
      locked: true,
      payLocked: true,
      isEnding: true,
      endingTag: '真结局'
    });

    ep.initialNode = ep.initialPath[count - 1];
    ep._axisBPreset = preset;
    ep._axisBBranchCount = branchCount;
    return ep;
  }

  /* ========== OPTION B PLAYER SUBCLASS ========== */
  class TianmaPlayerAxisB extends window.TianmaPlayerAxisV2 {
    constructor(container, options = {}) {
      super(container, options);
      this._ensureAvb();
      this._avb.denoiseStyle = options.denoiseStyle || 'pure'; // 'pure' | 'chapter'
      this._avb.preset = options.preset || 'dense32';
      this.el.root.classList.add('avb-enabled');
      this._mountAvbExtras();
      this._av2Render(null, null, false);
    }

    _ensureAvb() {
      if (!this._avb) {
        this._avb = {
          denoiseStyle: 'pure',   // 'pure' (clean continuous red bar) | 'chapter' (chapter dividers only)
          preset: 'dense32',
          isDenseOverview: false,
          hiddenNodeCount: 0,
          minNodeGap: 999,
          avgNodeGap: 999,
          chapTickLayer: null,
          previewHintEl: null
        };
      }
      return this._avb;
    }

    _mountAvbExtras() {
      const avb = this._ensureAvb();
      if (!avb.previewHintEl && this.el?.scrubPreview) {
        const hint = document.createElement('div');
        hint.className = 'avb-scrub-hint';
        hint.dataset.state = 'dense';
        hint.textContent = '总进度粗定位 · 停顿 0.6s 精调并显示分支点';
        this.el.scrubPreview.appendChild(hint);
        avb.previewHintEl = hint;
      }
    }

    setDenoiseStyle(style) {
      const avb = this._ensureAvb();
      avb.denoiseStyle = style === 'chapter' ? 'chapter' : 'pure';
      this._av2Render(null, null, false);
    }

    setDensityPreset(preset, silent = false) {
      const avb = this._ensureAvb();
      avb.preset = preset;
      const mode = this.state.mode;
      const baseEp = mode === 'landscape' ? window.TM_DATA.LANDSCAPE_EPISODE : window.TM_DATA.PORTRAIT_EPISODE;
      const ep = buildAxisBEpisode(baseEp, preset);
      const lastIdx = ep.initialPath.length - 1;
      const lastDur = ep.nodes[ep.initialPath[lastIdx]]?.dur || 20;
      const initT = Math.max(4, Math.round(lastDur * 0.68));
      this.loadEpisode(ep, { mode, trialMode: this.state.trialMode, degraded: this.state.degraded });
      this.state.furthestPathIndex = lastIdx;
      this.state.furthestTimeInLast = initT;
      this.state.currentTime = initT;
      const av2 = this._ensureAv2();
      av2.mode = 'normal';
      av2.detailIdx = null;
      av2.snappedBranchId = null;
      av2.domSig = '';
      this._renderAll();
      if (!silent) {
        const msg = preset === 'sparse10'
          ? '稀疏长段(10段·3分支)：全览间距≥16pt，保留分支圆点'
          : preset === 'ultra48'
            ? '极限高频(48段·28分支)：全览自动降噪，停顿展开局部浮现分支点'
            : '高频短段(32段·18分支)：全览自动降噪，停顿展开局部浮现分支点';
        this.showToast(msg);
      }
    }

    setMode(mode, opts = {}) {
      const avb = this._ensureAvb();
      const prevTree = this.state.treeOpen;
      const prevExpanded = this.state.expanded;
      const prevSettings = this.state.settingsOpen;
      const preserve = Boolean(opts.preserveDrawer);
      if (this.episode.orientation !== mode && window.TM_DATA) {
        const baseEp = mode === 'landscape' ? window.TM_DATA.LANDSCAPE_EPISODE : window.TM_DATA.PORTRAIT_EPISODE;
        const ep = buildAxisBEpisode(baseEp, avb.preset);
        const lastIdx = ep.initialPath.length - 1;
        const lastDur = ep.nodes[ep.initialPath[lastIdx]]?.dur || 20;
        const initT = Math.max(4, Math.round(lastDur * 0.68));
        const av2 = this._ensureAv2();
        av2.mode = 'normal';
        av2.detailIdx = null;
        av2.snappedBranchId = null;
        av2.domSig = '';
        this.loadEpisode(ep, { mode, trialMode: this.state.trialMode, degraded: this.state.degraded });
        this.state.furthestPathIndex = lastIdx;
        this.state.furthestTimeInLast = initT;
        this.state.currentTime = initT;
        this._renderAll();
        if (preserve) {
          if (prevTree) this.openTreeDrawer();
          else if (prevSettings) this.openSettingsDrawer();
          else if (prevExpanded) this.openExpandedAxis();
        }
        requestAnimationFrame(() => this._av2Render(null, null, false));
        return;
      }
      super.setMode(mode, opts);
    }

    /* Evaluate node density in overview mode (strict 16pt threshold!) */
    _avbMeasureOverviewDensity(layout) {
      const primaryNodes = layout.nodeRects.filter(nr => !nr.isSecondary);
      const count = primaryNodes.length;
      if (count < 2) {
        return { isDense: false, count, minGap: 999, avgGap: 999 };
      }
      let minGap = Infinity;
      for (let i = 1; i < count; i++) {
        const g = primaryNodes[i].innerX - primaryNodes[i - 1].innerX;
        if (g < minGap) minGap = g;
      }
      const avgGap = layout.frontierX / (count + 1);
      const isDense = (minGap < DENSE_MIN_GAP_PT) || (count >= 8 && avgGap < DENSE_AVG_GAP_PT);
      return { isDense, count, minGap, avgGap };
    }

    _av2ComputeLayout(mode, detailIdx, vpW, segs, targetTotal, furthestTotal, customDetailOffset = null, anchorThumbScreenX = null) {
      const avb = this._ensureAvb();
      const base = super._av2ComputeLayout(mode, detailIdx, vpW, segs, targetTotal, furthestTotal, customDetailOffset, anchorThumbScreenX);

      // Probe overview density even when currently in overview so dense overview fuses smoothly into exact [0..frontierX]
      if (base.mode === 'overview' && base.isOverflow) {
        const density = this._avbMeasureOverviewDensity(base);
        avb.isDenseOverview = density.isDense;
        avb.hiddenNodeCount = density.isDense ? density.count : 0;
        avb.minNodeGap = density.minGap;
        avb.avgNodeGap = density.avgGap;

        if (density.isDense) {
          // Re-pack segment widths with ZERO gap & ZERO node overhead so the clean continuous red bar fills [0..frontierX] seamlessly!
          const totalDur = Math.max(0.5, segs.reduce((a, s) => a + s.watchedDur, 0));
          const segRects = [];
          const chapTicks = [];
          let cursor = 0;
          for (let i = 0; i < segs.length; i++) {
            const s = segs[i];
            const w = (s.watchedDur / totalDur) * base.frontierX;
            segRects.push({ idx: i, x: cursor, w, end: cursor + w, seg: s });
            cursor += w;
            if (i < segs.length - 1 && s.node?.chapter && segs[i + 1]?.node?.chapter && s.node.chapter !== segs[i + 1].node.chapter) {
              chapTicks.push({ x: cursor, time: s.endTime, chapterId: segs[i + 1].node.chapter });
            }
          }
          const totalInnerW = cursor;
          const timeToInnerX = (t) => {
            const clamped = Math.max(0, Math.min(furthestTotal, t));
            return (clamped / totalDur) * totalInnerW;
          };
          const innerXToTime = (ix) => {
            const clamped = Math.max(0, Math.min(totalInnerW, ix));
            return totalInnerW > 0 ? (clamped / totalInnerW) * furthestTotal : 0;
          };
          const playheadInnerX = timeToInnerX(targetTotal);
          const thumbScreenX = Math.max(0, Math.min(base.frontierX, playheadInnerX));
          return {
            ...base,
            isDenseOverview: true,
            chapTicks,
            segRects,
            totalInnerW,
            playheadInnerX,
            furthestInnerX: totalInnerW,
            thumbScreenX,
            timeToInnerX,
            innerXToTime
          };
        }
      } else {
        avb.isDenseOverview = false;
        avb.hiddenNodeCount = 0;
        // Zero-jump alignment for normal mode on dense episodes: align thumb X with pure-bar overview X!
        if (base.mode === 'normal' && base.isOverflow && segs.length >= 14) {
          const totalDur = Math.max(0.5, furthestTotal);
          const desiredThumbX = (Math.max(0, Math.min(totalDur, targetTotal)) / totalDur) * base.frontierX;
          const maxOff = Math.max(0, base.totalInnerW - base.frontierX);
          const offsetX = Math.max(0, Math.min(maxOff, base.playheadInnerX - desiredThumbX));
          const thumbScreenX = Math.max(0, Math.min(base.frontierX, base.playheadInnerX - offsetX));
          const leftFade = offsetX > 3;
          const hasMoreWatchedRight = (base.totalInnerW - offsetX) > base.frontierX + 6;
          return {
            ...base,
            offsetX,
            thumbScreenX,
            leftFade,
            rightFade: hasMoreWatchedRight,
            showRightCap: !hasMoreWatchedRight,
            isDenseOverview: false,
            chapTicks: []
          };
        }
      }

      return { ...base, isDenseOverview: false, chapTicks: [] };
    }

    /* Disable magnetic branch snap during dense overview (coarse seek stays buttery smooth & never blocks dwell!);
     * Re-enable magnetic snap exclusively on revealed local nodes during detail-expand, or in sparse overview! */
    _av2ApplyMagneticSnap(rawScreenX, layout) {
      const av2 = this._ensureAv2();
      if (layout.mode === 'overview' && layout.isDenseOverview) {
        return null;
      }
      if (layout.mode === 'detail') {
        const focus = av2.detailIdx ?? 0;
        let best = null;
        let bestDist = 8.01; // ±8pt crisp magnetic snap on revealed local branch dots
        for (const nr of layout.nodeRects) {
          if (nr.isSecondary || nr.kind !== 'branch' || !nr.branchId) continue;
          if (Math.abs(nr.idx - focus) > 1) continue;
          const nScreenX = nr.innerX - layout.offsetX;
          const d = Math.abs(rawScreenX - nScreenX);
          if (d < bestDist) {
            bestDist = d;
            best = nr;
          }
        }
        return best;
      }
      return super._av2ApplyMagneticSnap(rawScreenX, layout);
    }

    _av2Render(overrideNodeId = null, overrideTime = null, animate = false, customDetailOffset = null, anchorThumbScreenX = null) {
      const avb = this._ensureAvb();
      const layout = super._av2Render(overrideNodeId, overrideTime, animate, customDetailOffset, anchorThumbScreenX);
      if (!layout) return layout;

      const av2 = this._ensureAv2();
      const dom = av2.dom;
      if (!dom) return layout;

      const isDense = Boolean(layout.isDenseOverview);
      dom.root.classList.toggle('is-dense-overview', isDense);
      dom.root.classList.toggle('is-denoise-pure', avb.denoiseStyle === 'pure');
      dom.root.classList.toggle('is-denoise-chapter', avb.denoiseStyle === 'chapter');

      // Mount / update chapter divider tick layer (for "仅留章节分隔点" style)
      let tickLayer = dom.root.querySelector('.avb-chap-ticks');
      if (!tickLayer) {
        tickLayer = document.createElement('div');
        tickLayer.className = 'avb-chap-ticks';
        dom.root.appendChild(tickLayer);
      }
      if (isDense && avb.denoiseStyle === 'chapter' && layout.chapTicks?.length) {
        const { targetTotal } = this._av2GetWatchedSegments(overrideNodeId, overrideTime);
        tickLayer.innerHTML = layout.chapTicks.map(tk =>
          `<span class="avb-chap-tick ${targetTotal < tk.time - 0.05 ? 'is-unreached' : ''}" style="left:${tk.x.toFixed(1)}px"></span>`
        ).join('');
      } else {
        tickLayer.innerHTML = '';
      }

      // Highlight revealed local branch/game dots in detail-expand mode
      const focusIdx = av2.detailIdx ?? 0;
      layout.nodeRects.forEach((nr) => {
        const key = `${nr.idx}:${nr.isSecondary ? 1 : 0}`;
        const nEl = dom.nodeEls.get(key);
        if (!nEl) return;
        const isLocal = layout.mode === 'detail' && Math.abs(nr.idx - focusIdx) <= 1;
        nEl.classList.toggle('is-local-node', isLocal);
      });

      // Update live top-left HUD & preview micro-hint with clear Option B semantics
      const { segs } = this._av2GetWatchedSegments(overrideNodeId, overrideTime);
      const hintEl = avb.previewHintEl;
      if (av2.snappedBranchId) {
        this._updateAv2Hud('方案B · 局部磁吸分支（松手选）', 'snap');
        if (hintEl) { hintEl.dataset.state = 'snap'; hintEl.textContent = '已磁吸到分支点 · 松手展开选项面板'; }
      } else if (layout.mode === 'detail' && segs[focusIdx]) {
        this._updateAv2Hud(`方案B · 局部精调（已浮现分支点）`, 'detail');
        if (hintEl) { hintEl.dataset.state = 'detail'; hintEl.textContent = '局部精调 · 已浮现当前段分支点（可磁吸，快滑退回）'; }
      } else if (layout.mode === 'overview' && isDense) {
        const modeTxt = avb.denoiseStyle === 'chapter' ? '仅留章节分隔点' : `已隐${avb.hiddenNodeCount}个密集点`;
        this._updateAv2Hud(`方案B · 全览降噪（${modeTxt}）`, 'overview');
        if (hintEl) {
          hintEl.dataset.state = 'dense';
          hintEl.textContent = avb.denoiseStyle === 'chapter'
            ? '全览降噪（仅留章节分隔）· 停顿 0.6s 精调并浮现分支点'
            : `圆点间距 <16pt 已自动降噪 · 停顿 0.6s 精调并浮现分支点`;
        }
      } else if (layout.mode === 'overview') {
        this._updateAv2Hud(`方案B · 稀疏全览（保留圆点）`, 'sparse');
        if (hintEl) { hintEl.dataset.state = 'sparse'; hintEl.textContent = '圆点间距 ≥16pt · 保留全览分支圆点与磁吸'; }
      } else if (!this.state.scrubbing) {
        const brCnt = this.episode._axisBBranchCount ?? layout.nodeRects.filter(n => !n.isSecondary && n.kind === 'branch').length;
        this._updateAv2Hud(
          layout.isOverflow ? `方案B · 常态右延（${segs.length}段 · ${brCnt}分支）` : `方案B · 常态生长（未超屏）`,
          'normal'
        );
      }

      return layout;
    }
  }

  window.TM_BUILD_AXIS_B_EPISODE = buildAxisBEpisode;
  window.TianmaPlayerAxisB = TianmaPlayerAxisB;
})();
