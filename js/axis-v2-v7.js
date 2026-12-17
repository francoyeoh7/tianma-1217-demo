/* ==========================================================================
 * TianmaPlayerAxisV2 — Standalone Story Rail V2 Engine (Side-by-Side Comparison)
 * Implements the 5-part zoomable / live-extending story rail specification:
 *   1. Normal playback: live-extending rail, 75-80% frontier pin on overflow, left fade mask, right `····` / orange trial block.
 *   2. Long-press / drag activation: 1:1 absolute scrub if not overflow; 200ms smooth zoom to full overview if overflow;
 *      frontier stays anchored in place, non-frontier uses relative displacement; 1 primary node/seg (branch > game);
 *      min segment width >=14pt portrait / >=20pt landscape (extreme-length prioritizes current & recent segments).
 *   3. Dwell fine-tuning: in overview, after >8pt move, hold still >=500ms (<=5pt jitter, blocked on branch nodes) ->
 *      smoothly expand segment to natural ratio (capped at 85% viewport width), anti-clip framing, Δx slow scrub,
 *      thicker track + title pill + un-aggregate secondary nodes, first-time 2s hint;
 *      deliberate one-way swipes return to overview at the same timestamp.
 *   4. Boundary block (never drag into unwatched/locked) + ±7pt magnetic branch snap (haptic, open options on release only).
 *   5. Cancel rollback on pointercancel/touchcancel, landscape dim + subtitle fade, degraded single-bar fallback.
 * ========================================================================== */
(function () {
  'use strict';

  const HOLD_ACTIVATE_MS = 180;    // Long-press threshold before activating red scrub
  const DRAG_ACTIVATE_PX = 6;      // Immediate drag threshold to activate red scrub
  const DWELL_MOVE_MIN_PX = 16;    // Actual PLAYHEAD displacement (not raw finger!) required before dwell can trigger
  const DWELL_JITTER_PX = 4;       // Tight jitter tolerance during stationary dwell
  const DWELL_MAX_VEL = 18;        // Max velocity (pt/s) considered stationary (creeping drag stays in overview!)
  const DWELL_HOLD_MS = 600;       // Stationary duration to enter detail-expand
  const DETAIL_MAX_RATIO = 0.85;   // Cap expanded segment at 85% of viewport width (80%~90%)
  const FAST_RETURN_VEL = 600;     // Average horizontal speed, CSS px/s
  const FAST_RETURN_MS = 100;
  const FAST_RETURN_PX = 76;
  const DETAIL_GUARD_MS = 420;
  const MODE_COOLDOWN_MS = 300;    // Cooldown preventing rapid overview <-> detail flicker
  const SNAP_RADIUS_PX = 7;        // Magnetic branch snap zone (±6~8pt)
  const GAP_PX = 3;                // Fixed gap between segments/nodes
  const NODE_SIZE_PX = 6;          // Fixed layout size for boundary node marker
  const ANIM_MS = 200;             // Smooth zoom transition duration (~200ms)

  // A rolling window, not a timer started by a single velocity spike.
  // Pauses, corrections and movement during the zoom cannot arm the exit.
  function isOverviewSwipe(samples) {
    if (samples.length < 4) return false;
    const first = samples[0], last = samples[samples.length - 1];
    const dt = last.t - first.t;
    const dx = Math.abs(last.x - first.x);
    if (dt < FAST_RETURN_MS || dx < FAST_RETURN_PX || dx * 1000 < FAST_RETURN_VEL * dt) return false;
    let travel = 0;
    for (let i = 1; i < samples.length; i++) {
      travel += Math.abs(samples[i].x - samples[i - 1].x);
    }
    const middle = samples.find(p => p.t >= first.t + dt / 2);
    return dx >= travel * 0.94 && Math.abs(middle.x - first.x) >= dx * 0.25 &&
      Math.abs(last.x - middle.x) >= dx * 0.22;
  }

  function fmtMMSS(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function vibrate(ms) {
    try {
      if (navigator && typeof navigator.vibrate === 'function') navigator.vibrate(ms);
    } catch (_) {}
  }

  function buildExtendedEpisode(baseEp, count = 14) {
    const isLand = baseEp.orientation === 'landscape';
    const baseStoryNodes = baseEp.initialPath.map(id => baseEp.nodes[id]).filter(Boolean);
    const titles = [
      '序幕·断电', '窗外黑影', '午夜来电', '暗廊脚步', '铜锁密室', '书房残页',
      '火漆密函', '地下档案', '胶片证词', '铁门异响', '信号塔台', '雨夜追踪',
      '钟楼截断', '旧港码头', '货轮甲板', '中控机房', '暗巷伏击', '双面对峙',
      '灯塔残光', '最后电报', '身份揭晓', '倒计时起', '冲破封锁', '黎明前夜'
    ];
    const durs = [
      82, 34, 96, 74, 108, 28, 92, 114, 68, 36, 102, 88, 118, 94,
      76, 32, 105, 84, 112, 64, 98, 72, 116, 104
    ];
    const synopses = [
      '暴雨夜全楼突然停电，桌上油灯忽明忽暗',
      '闪电划破雨幕，门廊外出现一个静止的黑影',
      '老式座机骤然响起，听筒里只有急促的呼吸声',
      '推开房门步入漆黑长廊，手电光扫过湿润泥脚印',
      '用细铁丝拨开生锈弹子，侧身潜入尘封已久的书房',
      '壁炉架上摆着半张被撕毁的合照与泛黄便签',
      '火漆信封从门缝滑入，警示天亮前切勿相信四楼',
      '顺着螺旋铁梯下至地下室，找到七年前的失踪卷宗',
      '老旧放映机缓缓转动，胶片里闪过熟悉的面孔',
      '走廊尽头铁门突然合拢，探照灯正逐层向上扫射',
      '攀上雨中的旧信号塔，截获一段加密的换防口令',
      '穿过狭窄积水的后巷，甩开紧追不舍的巡逻队',
      '钟楼齿轮轰鸣作响，你必须在整点敲响前切断电源',
      '迷雾笼罩的旧码头上，一盏孤零零的煤油灯正在晃动',
      '登上即将启航的货轮甲板，集装箱后传来金属碰撞声',
      '潜入核心控制室，屏幕上闪烁着倒计时与航线坐标',
      '暗巷两侧同时亮起车灯，你被彻底包围在雨幕之中',
      '真正的幕后操控者终于现身，举起手中最后一枚钥匙',
      '废弃灯塔的探照灯重新点亮，指引着唯一的撤离方向',
      '发报机敲下最后一串摩斯电码，整座城市开始苏醒',
      '撕开伪装后的真相远比你想象的更加残酷',
      '撤离通道即将关闭，只剩下最后三分钟冲刺时间',
      '全速冲破封锁线，身后的爆炸照亮了整片夜空',
      '第一缕晨光穿透海雾，所有谜题终于迎来终局'
    ];
    const baseChaps = baseEp.chapters || [];
    const chapNames = ['神秘邀请', '潜入宅邸', '密室真相', '暗夜突围', '黎明终局'];
    const slices = count === 24 ? [5, 5, 5, 5, 4] : [3, 3, 3, 3, 2];

    const ep = {
      ...baseEp,
      chapters: chapNames.map((name, ci) => ({
        id: `ech${ci + 1}`,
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
      id: 'ech6',
      range: '隐藏尾声',
      num: '第 6 章',
      name: '隐藏尾声',
      thumb: (baseChaps[baseChaps.length - 1] || {}).thumb || window.TM_ASSETS.coverMetro,
      locked: true,
      payLocked: true
    });

    ep.nodes.ext_qte = {
      id: 'ext_qte', type: 'game', chapter: 'ech2',
      title: '紧急 QTE · 破解机关锁',
      instruction: '在倒计时结束前连续点击 3 次能量环！',
      requiredHits: 3, duration: 8,
      successTarget: 'ext_seg_5', failTarget: 'ext_seg_5'
    };

    const makeStoryNode = (id, chId, mainPos, sidePos, src, overrides = {}) => {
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
      const chId = `ech${ci + 1}`;
      const len = slices[ci];
      segChapStart.push(cursor);
      for (let li = 0; li < len; li++) {
        const idx = cursor++;
        const src = baseStoryNodes[idx % baseStoryNodes.length];
        const nid = `ext_seg_${idx}`;
        const node = makeStoryNode(nid, chId, li, 0, src, {
          title: titles[idx] || `段落 ${idx + 1}`,
          synopsis: synopses[idx] || src.synopsis || titles[idx],
          dur: durs[idx % durs.length]
        });
        if (idx < count - 1) node.next = `ext_seg_${idx + 1}`;
        ep.nodes[nid] = node;
        ep.initialPath.push(nid);
        ep.initialVisited.push(nid);
      }
    }

    // The 14-segment demo uses ten real branch nodes so the story tree has
    // enough shape to compare. Their option mix is intentionally exact:
    // 3-way = 3/10 (30%), 4-way = 2/10 (20%), 2-way = 5/10 (50%).
    // The 24-segment inspection view keeps its original four 2-way nodes.
    const sideConfigs = count === 14 ? [
      { idx: 0, optionCount: 3, prompt: '门外传来脚步声，你决定...', mainLbl: '保持冷静继续潜入', sideLabels: ['贸然推门查看', '屏住呼吸静观其变'], sideTitle: '暴露遇害', sideSyn: '刚推开门便撞上巡逻队，触发死亡结局', kind: 'dead' },
      { idx: 1, optionCount: 4, prompt: '黑影停在窗外，你准备怎么应对...', mainLbl: '检查窗边留下的脚印', sideLabels: ['从后门绕到庭院', '拨打旧式座机求援', '藏进储物间等待'], sideTitle: '庭院绕行', sideSyn: '你绕开正门，从湿漉漉的庭院找到另一条入口', kind: 'merge' },
      { idx: 3, optionCount: 2, prompt: '前方走廊有两条路...', mainLbl: '从书房正面突破', sideLabels: ['绕道后院密道'], sideTitle: '绕道密道', sideSyn: '沿着潮湿排水道绕过警卫，重新汇入主线', kind: 'merge' },
      { idx: 6, optionCount: 3, prompt: '信号灯只闪烁十秒，你决定...', mainLbl: '留守书房监听频段', sideLabels: ['冒雨直奔林间小屋', '绕道后院暗影探路'], sideTitle: '前往小屋', sideSyn: '冒雨穿过铁门，直奔亮灯的林间小屋', kind: 'locked-dead' },
      { idx: 7, optionCount: 4, prompt: '地下档案室的警报突然响起...', mainLbl: '先抄下无线电密码', sideLabels: ['沿排水管道撤离', '藏进旧档案柜后', '关闭主电闸再走'], sideTitle: '排水道撤离', sideSyn: '你沿着排水道绕开巡逻队，重新回到主线', kind: 'merge' },
      { idx: 8, optionCount: 2, prompt: '胶片里的影子正在靠近，你选择...', mainLbl: '继续播放旧录音带', sideLabels: ['立刻关掉放映机'], sideTitle: '熄灭放映机', sideSyn: '放映机熄灭，黑暗里只剩一串指向出口的脚印', kind: 'merge' },
      { idx: 9, optionCount: 2, prompt: '信号塔警报拉响...', mainLbl: '切断电源继续突围', sideLabels: ['正面阻挡追兵'], sideTitle: '孤身断后', sideSyn: '寡不敌众倒在雨夜塔台，触发死亡结局', kind: 'dead', dualGame: true },
      { idx: 10, optionCount: 3, prompt: '追兵已经进入塔台，你要...', mainLbl: '攀上信号塔顶端', sideLabels: ['躲进维修舱', '把信号灯调成求救频段'], sideTitle: '维修舱伏击', sideSyn: '你藏进维修舱，等巡逻队经过后重新接回主线', kind: 'merge' },
      { idx: 11, optionCount: 2, prompt: '旧港只剩一条撤离路线...', mainLbl: '沿码头向灯塔前进', sideLabels: ['跳上废弃货轮'], sideTitle: '废弃货轮', sideSyn: '货轮底舱通向灯塔外侧，你在雾里重新找到方向', kind: 'merge' },
      { idx: 12, optionCount: 2, prompt: '黎明前最后一道门已经打开...', mainLbl: '带着证据冲向出口', sideLabels: ['回头确认身后的脚步'], sideTitle: '回头确认', sideSyn: '你回头确认了脚步来源，带着最后一条线索走向出口', kind: 'merge' }
    ] : [
      { ci: 0, li: 0, optionCount: 2, prompt: '门外传来脚步声，你决定...', mainLbl: '保持冷静继续潜入', sideLabels: ['贸然推门查看'], sideTitle: '暴露遇害', sideSyn: '刚推开门便撞上巡逻队，触发死亡结局', kind: 'dead' },
      { ci: 1, li: 0, optionCount: 2, prompt: '前方走廊有两条路...', mainLbl: '从书房正面突破', sideLabels: ['绕道后院密道'], sideTitle: '绕道密道', sideSyn: '沿着潮湿排水道绕过警卫，重新汇入主线', kind: 'merge' },
      { ci: 2, li: 0, optionCount: 2, prompt: '档案架后发现暗格...', mainLbl: '抓紧查阅主卷宗', sideLabels: ['强行撬开暗格'], sideTitle: '暗格线索', sideSyn: '需先收集前置线索方可开启的独立支线', kind: 'locked-dead' },
      { ci: 3, li: 0, optionCount: 2, prompt: '信号塔警报拉响...', mainLbl: '切断电源继续突围', sideLabels: ['正面阻挡追兵'], sideTitle: '孤身断后', sideSyn: '寡不敌众倒在雨夜塔台，触发死亡结局', kind: 'dead', dualGame: true }
    ];

    sideConfigs.forEach((cfg, cfgIndex) => {
      const baseIdx = cfg.idx !== undefined ? cfg.idx : segChapStart[cfg.ci] + cfg.li;
      const nextIdx = baseIdx + 1;
      const mergeIdx = baseIdx + 2;
      const parent = ep.nodes[`ext_seg_${baseIdx}`];
      const nextMain = ep.nodes[`ext_seg_${nextIdx}`];
      if (!parent || !nextMain) return;
      const chId = parent.chapter;
      const legacyBranchNo = [0, 3, 6, 9].indexOf(baseIdx);
      const branchId = legacyBranchNo >= 0
        ? `ext_b_${legacyBranchNo}`
        : `ext_b_extra_${baseIdx}`;
      const optionCount = Math.max(2, Math.min(4, cfg.optionCount || 2));
      const mainPos = isLand ? (parent.col || 0) : (parent.row || 0);
      // The landscape viewport reserves one row above the main path.
      const sidePositions = optionCount === 2 ? [1] : optionCount === 3 ? [-1, 1] : [-1, 1, 2];
      const sideLabels = cfg.sideLabels || [cfg.sideLbl || '探索另一条路线'];
      const options = [{ id: `opt_m_${cfgIndex}`, label: cfg.mainLbl, target: nextMain.id, thumb: nextMain.thumb }];

      for (let sideIndex = 0; sideIndex < optionCount - 1; sideIndex++) {
        const sideId = baseIdx < 10 && sideIndex === 0 && [0, 3, 6, 9].includes(baseIdx)
          ? `ext_side_${[0, 3, 6, 9].indexOf(baseIdx)}`
          : `ext_side_${baseIdx}_${sideIndex + 1}`;
        const sideSrc = baseStoryNodes[(baseIdx + sideIndex + 2) % baseStoryNodes.length];
        const sideOverrides = {
          title: sideIndex === 0 ? (cfg.sideTitle || sideLabels[sideIndex]) : sideLabels[sideIndex],
          synopsis: sideIndex === 0 ? (cfg.sideSyn || '这条支线会把你带回主线') : '你从另一条路线寻找出口，线索最终重新汇入主线',
          dur: 38
        };
        if (sideIndex === 0 && cfg.kind === 'dead') {
          sideOverrides.isEnding = true;
          sideOverrides.endingTag = '死亡结局';
        } else if (sideIndex === 0 && cfg.kind === 'locked-dead') {
          sideOverrides.locked = true;
          sideOverrides.isEnding = true;
          sideOverrides.endingTag = '支线结局';
        } else if (sideIndex === 0 && cfg.kind === 'merge' && ep.nodes[`ext_seg_${mergeIdx}`] && ep.nodes[`ext_seg_${mergeIdx}`].chapter === chId) {
          sideOverrides.next = `ext_seg_${mergeIdx}`;
        } else {
          sideOverrides.next = nextMain.id;
        }
        ep.nodes[sideId] = makeStoryNode(sideId, chId, mainPos + 1, sidePositions[sideIndex], sideSrc, sideOverrides);
        if (!sideOverrides.locked) ep.initialVisited.push(sideId);
        options.push({ id: sideIndex === 0 && legacyBranchNo >= 0 ? `opt_s_${legacyBranchNo}` : `opt_s_${baseIdx}_${sideIndex + 1}`, label: sideLabels[sideIndex], target: sideId, thumb: sideSrc.thumb });
      }

      ep.nodes[branchId] = { id: branchId, type: 'branch', chapter: chId, prompt: cfg.prompt, options };
      delete parent.next;
      parent.nextBranch = branchId;
      if (cfg.dualGame && isLand) {
        const id = branchId + '_game';
        ep.nodes[id] = { ...ep.nodes.ext_qte, id, chapter: chId, successTarget: nextMain.id, failTarget: nextMain.id };
        parent.extraGame = id;
      }
      ep.initialBranchChoices[branchId] = options[0].id;
      ep.initialBranchExplored[branchId] = options.filter(option => ep.nodes[option.target] && !ep.nodes[option.target].locked).map(option => option.id);
    });

    const gameHost = ep.nodes[`ext_seg_${segChapStart[1] + 1}`];
    if (gameHost && !gameHost.nextBranch) {
      gameHost.nextGame = 'ext_qte';
      ep.nodes.ext_qte.successTarget = `ext_seg_${segChapStart[1] + 2}`;
      ep.nodes.ext_qte.failTarget = `ext_seg_${segChapStart[1] + 2}`;
    }

    ep.nodes.ext_epilogue = makeStoryNode('ext_epilogue', 'ech6', 0, 0, baseStoryNodes[0], {
      title: '幕后真凶',
      synopsis: '解锁完整版后开启最终隐藏章',
      dur: 60,
      locked: true,
      payLocked: true,
      isEnding: true,
      endingTag: '真结局'
    });

    // Resume between the real 3- and 4-way choices in 密室真相.
    // Keep the complete 14-segment history available for seeking.
    ep.initialNode = count === 14 ? 'ext_seg_7' : ep.initialPath[count - 1];
    return ep;
  }

  class TianmaPlayerAxisV2 extends window.TianmaPlayer1217 {
    constructor(container, options = {}) {
      super(container, options);
      this._ensureAv2();
      this._useExtendedEpisode = Boolean(options.useExtendedEpisode);
      this._extendedCount = options.extendedCount || 14;
      this.el.root.classList.add('av2-enabled');
      this._mountAv2Hud();
      if (options.showHud === false) {
        this.setAv2HudVisible(false);
      }
      this._av2Render(null, null, false);
    }

    _ensureAv2() {
      if (!this._av2) {
        this._av2 = {
          mode: 'normal',        // 'normal' | 'overview' | 'detail'
          detailIdx: null,
          detailOffsetX: 0,
          snappedBranchId: null,
          snappedNodeIdx: null,
          cooldownUntil: 0,
          domSig: '',
          dom: null,
          lastLayout: null,
          animTimer: null,
          blockTimer: null,
          lastBlockAt: 0,
          hudEl: null,
          hudVisible: true,
          drag: null,
          dwellTimer: null,
          holdTimer: null
        };
      }
      return this._av2;
    }

    _mountAv2Hud() {
      const av2 = this._ensureAv2();
      if (av2.hudEl || !this.el?.root) return;
      const hud = document.createElement('div');
      hud.className = 'av2-state-hud';
      hud.dataset.mode = 'normal';
      hud.innerHTML = '<span class="av2-state-dot"></span><span data-av2-hud-txt>V2 · 常态播放</span>';
      this.el.root.appendChild(hud);
      av2.hudEl = hud;
    }

    setAv2HudVisible(flag) {
      const av2 = this._ensureAv2();
      av2.hudVisible = Boolean(flag);
      if (av2.hudEl) av2.hudEl.classList.toggle('is-hidden', !av2.hudVisible);
    }

    _updateAv2Hud(label, modeKey = 'normal') {
      const av2 = this._ensureAv2();
      if (!av2.hudEl) return;
      av2.hudEl.dataset.mode = modeKey;
      const txt = av2.hudEl.querySelector('[data-av2-hud-txt]');
      if (txt) txt.textContent = label;
    }

    /* ========== SEGMENT / TIME HELPERS ========== */
    _av2GetWatchedSegments(overrideNodeId = null, overrideTime = null) {
      const path = this.state.path || [];
      const activeNodeId = overrideNodeId || this.state.currentNodeId;
      const activeTime = overrideTime !== null ? overrideTime : this.state.currentTime;
      const activeIdx = Math.max(0, path.indexOf(activeNodeId));
      const maxIdx = Math.min(path.length - 1, Math.max(activeIdx, this.state.furthestPathIndex));
      const segs = [];
      let acc = 0;

      for (let i = 0; i <= maxIdx; i++) {
        const nid = path[i];
        const node = this.episode.nodes[nid];
        const fullDur = Math.max(1, node?.dur || 12);
        const isFrontier = i === this.state.furthestPathIndex;
        const watchedDur = isFrontier
          ? Math.max(0.5, Math.min(fullDur, Math.max(this.state.furthestTimeInLast, i === activeIdx ? activeTime : 0)))
          : fullDur;

        // Node aggregation: max 1 primary node per segment at boundary (priority: branch > game)
        const hasBranch = Boolean(node?.nextBranch && i < maxIdx && !this.state.degraded);
        const hasGame = Boolean((node?.nextGame || node?.extraGame) && i < maxIdx && !this.state.degraded);
        let primaryNode = null;
        let secondaryNode = null;
        if (hasBranch) {
          primaryNode = { kind: 'branch', branchId: node.nextBranch };
          if (hasGame) secondaryNode = { kind: 'game', gameId: node.nextGame || node.extraGame };
        } else if (hasGame) {
          primaryNode = { kind: 'game', gameId: node.nextGame || node.extraGame };
        }

        segs.push({
          idx: i,
          nid,
          node,
          title: node?.title || `段落 ${i + 1}`,
          fullDur,
          watchedDur,
          isFrontier,
          startTime: acc,
          endTime: acc + watchedDur,
          primaryNode,
          secondaryNode
        });
        acc += watchedDur;
      }

      const furthestTotal = Math.max(0.5, acc);
      let targetTotal = 0;
      if (segs[activeIdx]) {
        targetTotal = Math.max(0, Math.min(furthestTotal, segs[activeIdx].startTime + Math.min(segs[activeIdx].watchedDur, activeTime)));
      }
      return { segs, furthestTotal, targetTotal, activeIdx, maxIdx };
    }

    _av2ResolveTotal(totalSec, segs) {
      if (!segs.length) return { segIdx: 0, nodeId: this.state.path[0], localTime: 0, total: 0 };
      const maxT = segs[segs.length - 1].endTime;
      const clamped = Math.max(0, Math.min(maxT, totalSec));
      for (let i = 0; i < segs.length; i++) {
        const s = segs[i];
        if (clamped <= s.endTime || i === segs.length - 1) {
          return {
            segIdx: i,
            nodeId: s.nid,
            localTime: Math.max(0, Math.min(s.watchedDur - 0.02, clamped - s.startTime)),
            total: clamped
          };
        }
      }
      const last = segs[segs.length - 1];
      return { segIdx: last.idx, nodeId: last.nid, localTime: Math.max(0, last.watchedDur - 0.02), total: maxT };
    }

    /* ========== LAYOUT ENGINE (NORMAL / OVERVIEW / DETAIL) ========== */
    _av2ComputeLayout(mode, detailIdx, vpW, segs, targetTotal, furthestTotal, customDetailOffset = null, anchorThumbScreenX = null) {
      const isPortrait = this.state.mode === 'portrait';
      const isTrialLocked = this.state.trialMode && !this.state.purchased;
      const safeVpW = Math.max(120, vpW || (isPortrait ? 362 : 820));
      // Match original player-demo.html: frontier sits flush right against `····` (33px = 8px gap + 25px dots)
      // or flush against the orange trial-locked block (76px portrait / 126px landscape) — zero empty right gap!
      const rightReserve = isTrialLocked ? (isPortrait ? 76 : 126) : 33;
      const frontierX = Math.max(80, safeVpW - rightReserve);

      // Natural segment widths (live-extending feel)
      const pxPerSec = isPortrait ? 2.8 : 4.6;
      const natMin = isPortrait ? 64 : 92;
      const natMax = isPortrait ? 184 : 260;
      const naturalWidths = segs.map((s) => {
        const fullW = Math.max(natMin, Math.min(natMax, s.fullDur * pxPerSec));
        if (s.isFrontier) {
          const frac = Math.max(0, Math.min(1, s.watchedDur / s.fullDur));
          return Math.max(isPortrait ? 10 : 12, fullW * frac);
        }
        return fullW;
      });

      // Helper: compute fixed layout overhead (gaps + visible nodes) for a given mode
      const countFixedOverhead = (isDetail, focusIdx) => {
        let overhead = 0;
        for (let i = 0; i < segs.length; i++) {
          if (i > 0) overhead += GAP_PX;
          const s = segs[i];
          if (s.primaryNode) overhead += GAP_PX + NODE_SIZE_PX;
          if (isDetail && i === focusIdx && s.secondaryNode) overhead += GAP_PX + NODE_SIZE_PX;
        }
        return overhead;
      };

      const naturalTotalW = naturalWidths.reduce((a, b) => a + b, 0) + countFixedOverhead(false, null);
      const isOverflow = naturalTotalW > frontierX + 4;

      // Overview widths with minimum width guarantee (portrait >=14pt, landscape >=20pt)
      const computeOverviewWidths = () => {
        const minWBase = isPortrait ? 14 : 20;
        const overhead = countFixedOverhead(false, null);
        const budget = Math.max(40, frontierX - overhead);
        const mins = segs.map((s, i) => s.isFrontier ? Math.min(minWBase, Math.max(6, naturalWidths[i])) : minWBase);
        const sumMins = mins.reduce((a, b) => a + b, 0);

        if (sumMins <= budget) {
          // Iterative water-filling: pin any segment below minW, redistribute remainder proportionally
          const widths = new Array(segs.length).fill(0);
          const pinned = new Array(segs.length).fill(false);
          let remBudget = budget;
          let remDur = segs.reduce((a, s) => a + s.watchedDur, 0);
          for (let iter = 0; iter < segs.length; iter++) {
            let changed = false;
            for (let i = 0; i < segs.length; i++) {
              if (pinned[i]) continue;
              const ideal = remDur > 0 ? (segs[i].watchedDur / remDur) * remBudget : 0;
              if (ideal < mins[i]) {
                widths[i] = mins[i];
                pinned[i] = true;
                remBudget -= mins[i];
                remDur -= segs[i].watchedDur;
                changed = true;
              }
            }
            if (!changed) break;
          }
          for (let i = 0; i < segs.length; i++) {
            if (!pinned[i]) {
              widths[i] = Math.max(mins[i], remDur > 0 ? (segs[i].watchedDur / remDur) * remBudget : mins[i]);
            }
          }
          return widths;
        }

        // Extreme long-episode fallback (Spec 2):
        // Prioritize current segment & recent segments from the right with full minW; softly compress earliest segments!
        const curIdx = this._av2ResolveTotal(targetTotal, segs).segIdx;
        const widths = new Array(segs.length).fill(0);
        const protectedSet = new Set();
        const priorityOrder = [];
        priorityOrder.push(curIdx);
        for (let d = 1; d < segs.length; d++) {
          if (curIdx - d >= 0) priorityOrder.push(curIdx - d);
          if (curIdx + d < segs.length) priorityOrder.push(curIdx + d);
        }
        let used = 0;
        const maxProtectedBudget = budget * 0.72;
        for (const idx of priorityOrder) {
          if (used + mins[idx] <= maxProtectedBudget) {
            protectedSet.add(idx);
            widths[idx] = mins[idx];
            used += mins[idx];
          }
        }
        const earlyBudget = Math.max(segs.length - protectedSet.size, budget - used);
        const earlyDur = segs.reduce((a, s, i) => protectedSet.has(i) ? a : a + s.watchedDur, 0);
        for (let i = 0; i < segs.length; i++) {
          if (!protectedSet.has(i)) {
            widths[i] = Math.max(2, earlyDur > 0 ? (segs[i].watchedDur / earlyDur) * earlyBudget : 2);
          }
        }
        return widths;
      };

      const effectiveMode = (!isOverflow && mode !== 'normal') ? 'normal' : mode;
      const ovWidths = computeOverviewWidths();

      // Precompute exact overview screen X for any timestamp so `normal` mode places the thumb at the
      // EXACT same screen X as `overview` -> 0.00px lateral jump on long-press at ANY timestamp!
      const ovTimeToScreenX = (t) => {
        let c = 0;
        const res = this._av2ResolveTotal(t, segs);
        for (let i = 0; i < segs.length; i++) {
          if (i > 0) c += GAP_PX;
          const w = ovWidths[i];
          if (i === res.segIdx) {
            const frac = segs[i].watchedDur > 0 ? res.localTime / segs[i].watchedDur : 0;
            return c + w * Math.max(0, Math.min(1, frac));
          }
          c += w;
          if (segs[i].primaryNode) c += GAP_PX + NODE_SIZE_PX;
        }
        return frontierX;
      };

      let widths;
      if (effectiveMode === 'normal') {
        widths = naturalWidths;
      } else if (effectiveMode === 'overview') {
        widths = ovWidths;
      } else {
        // Detail-expand mode (Spec 3): focused segment expands to natural width * 1.45, capped at 85% of viewport width
        const focus = Math.max(0, Math.min(segs.length - 1, detailIdx ?? 0));
        const maxDetailW = Math.round(safeVpW * DETAIL_MAX_RATIO);
        const minDetailW = Math.min(maxDetailW, isPortrait ? 184 : 290);
        const expandedW = Math.max(minDetailW, Math.min(maxDetailW, Math.round(naturalWidths[focus] * 1.45)));
        widths = ovWidths.map((w, i) => (i === focus ? expandedW : Math.max(isPortrait ? 18 : 26, w)));
      }

      // Compute exact inner coordinates for segments & boundary nodes
      const segRects = [];
      const nodeRects = [];
      let cursor = 0;
      for (let i = 0; i < segs.length; i++) {
        if (i > 0) cursor += GAP_PX;
        const s = segs[i];
        const w = widths[i];
        segRects.push({ idx: i, x: cursor, w, end: cursor + w, seg: s });
        cursor += w;
        if (s.primaryNode) {
          cursor += GAP_PX;
          nodeRects.push({
            idx: i,
            isSecondary: false,
            kind: s.primaryNode.kind,
            branchId: s.primaryNode.branchId || null,
            gameId: s.primaryNode.gameId || null,
            innerX: cursor + NODE_SIZE_PX / 2,
            time: s.endTime
          });
          cursor += NODE_SIZE_PX;
        }
        if (effectiveMode === 'detail' && i === detailIdx && s.secondaryNode) {
          cursor += GAP_PX;
          nodeRects.push({
            idx: i,
            isSecondary: true,
            kind: s.secondaryNode.kind,
            branchId: null,
            gameId: s.secondaryNode.gameId || null,
            innerX: cursor + NODE_SIZE_PX / 2,
            time: s.endTime
          });
          cursor += NODE_SIZE_PX;
        }
      }
      const totalInnerW = cursor;

      const timeToInnerX = (t) => {
        const res = this._av2ResolveTotal(t, segs);
        const r = segRects[res.segIdx];
        if (!r) return 0;
        const frac = r.seg.watchedDur > 0 ? res.localTime / r.seg.watchedDur : 0;
        return r.x + r.w * Math.max(0, Math.min(1, frac));
      };

      const innerXToTime = (ix) => {
        if (!segRects.length) return 0;
        if (ix <= 0) return 0;
        for (let i = 0; i < segRects.length; i++) {
          const r = segRects[i];
          if (ix <= r.end || i === segRects.length - 1) {
            const frac = r.w > 0 ? Math.max(0, Math.min(1, (ix - r.x) / r.w)) : 0;
            return r.seg.startTime + frac * r.seg.watchedDur;
          }
        }
        return furthestTotal;
      };

      const playheadInnerX = timeToInnerX(targetTotal);
      const furthestInnerX = totalInnerW;

      // Compute viewport scroll offsetX
      let offsetX = 0;
      if (effectiveMode === 'normal') {
        if (isOverflow) {
          // Place thumb at the EXACT screen X it occupies in `overview` -> 0.00px jump when long-pressing!
          // (At frontier: desiredThumbX === frontierX, flush against `····`; mid-episode: proportional with soft left/right fades!)
          const desiredThumbX = ovTimeToScreenX(targetTotal);
          const maxOff = Math.max(0, totalInnerW - frontierX);
          offsetX = Math.max(0, Math.min(maxOff, playheadInnerX - desiredThumbX));
        }
      } else if (effectiveMode === 'overview') {
        offsetX = 0;
      } else {
        // Detail-expand: anchor-preserving anti-clip framing (expands outward from thumb, only shifting to prevent clipping!)
        const detailVpW = safeVpW;
        const maxOff = Math.max(0, totalInnerW - (detailVpW - 10));
        if (customDetailOffset !== null) {
          offsetX = Math.max(0, Math.min(maxOff, customDetailOffset));
          // Gently pan if thumb drifts near edges during seamless cross-segment scrub
          const screenX = playheadInnerX - offsetX;
          if (screenX < 36) offsetX = Math.max(0, playheadInnerX - 36);
          else if (screenX > detailVpW - 36) offsetX = Math.min(maxOff, playheadInnerX - (detailVpW - 36));
        } else {
          const fr = segRects[Math.max(0, Math.min(segRects.length - 1, detailIdx ?? 0))];
          if (fr) {
            const prefThumbX = anchorThumbScreenX !== null
              ? Math.max(36, Math.min(detailVpW - 36, anchorThumbScreenX))
              : detailVpW / 2;
            offsetX = playheadInnerX - prefThumbX;
            // Anti-clip: if the expanded segment fits inside viewport, keep its whole span inside [18, detailVpW - 18]
            if (fr.w <= detailVpW - 36) {
              if (fr.x - offsetX < 18) offsetX = fr.x - 18;
              if (fr.end - offsetX > detailVpW - 18) offsetX = fr.end - (detailVpW - 18);
            }
            // Always guarantee thumb itself stays comfortably inside viewport
            if (playheadInnerX - offsetX < 28) offsetX = playheadInnerX - 28;
            if (playheadInnerX - offsetX > detailVpW - 28) offsetX = playheadInnerX - (detailVpW - 28);
            offsetX = Math.max(0, Math.min(maxOff, offsetX));
          }
        }
      }

      const activeClipW = effectiveMode === 'detail' ? safeVpW : frontierX;
      const thumbScreenX = Math.max(0, Math.min(activeClipW, playheadInnerX - offsetX));
      const leftFade = offsetX > 3;
      const hasMoreWatchedRight = (totalInnerW - offsetX) > activeClipW + 6;
      const rightFade = hasMoreWatchedRight;
      const showRightCap = !hasMoreWatchedRight && (effectiveMode !== 'detail' || (totalInnerW - offsetX) <= frontierX + 4);

      return {
        mode: effectiveMode,
        isOverflow,
        vpW: safeVpW,
        activeClipW,
        frontierX,
        totalInnerW,
        offsetX,
        leftFade,
        rightFade,
        showRightCap,
        playheadInnerX,
        furthestInnerX,
        thumbScreenX,
        furthestTotal,
        segRects,
        nodeRects,
        timeToInnerX,
        innerXToTime
      };
    }

    /* ========== PERSISTENT DOM RENDERING ========== */
    _av2EnsureDom(segs, isTrialLocked) {
      const av2 = this._ensureAv2();
      const A = window.TM_ASSETS;
      const sig = segs.map(s => `${s.nid}:${s.primaryNode ? s.primaryNode.kind : 0}:${s.secondaryNode ? 1 : 0}`).join('|') + `|T:${isTrialLocked ? 1 : 0}`;
      if (av2.dom && av2.domSig === sig && this.el.railTrack.contains(av2.dom.root)) {
        return av2.dom;
      }

      const root = document.createElement('div');
      root.className = 'av2-rail-root';

      const vp = document.createElement('div');
      vp.className = 'av2-viewport';

      const inner = document.createElement('div');
      inner.className = 'av2-inner';

      const segEls = [];
      const nodeEls = new Map();

      segs.forEach((s, i) => {
        const segEl = document.createElement('div');
        segEl.className = 'av2-seg' + (i === segs.length - 1 ? ' is-last-seg' : '');
        segEl.dataset.av2Seg = String(i);
        const fillEl = document.createElement('div');
        fillEl.className = 'av2-seg-fill';
        segEl.appendChild(fillEl);
        inner.appendChild(segEl);
        segEls.push({ el: segEl, fill: fillEl });

        if (s.primaryNode) {
          const nEl = document.createElement('div');
          nEl.className = 'av2-node' + (s.primaryNode.kind === 'game' ? ' is-game' : '');
          nEl.dataset.av2Node = String(i);
          nEl.dataset.kind = s.primaryNode.kind;
          inner.appendChild(nEl);
          nodeEls.set(`${i}:0`, nEl);
        }
        if (s.secondaryNode) {
          const sEl = document.createElement('div');
          sEl.className = 'av2-node is-game is-secondary';
          sEl.dataset.av2Node = `${i}-sec`;
          sEl.dataset.kind = 'game';
          inner.appendChild(sEl);
          nodeEls.set(`${i}:1`, sEl);
        }
      });

      const futureTrack = document.createElement('div');
      futureTrack.className = 'av2-future-track';
      root.appendChild(futureTrack);

      vp.appendChild(inner);
      root.appendChild(vp);

      const thumb = document.createElement('div');
      thumb.className = 'av2-thumb';
      root.appendChild(thumb);

      const cap = document.createElement('div');
      cap.className = 'av2-right-cap';
      cap.innerHTML = isTrialLocked
        ? '<div class="av2-trial-block"></div>'
        : `<img class="av2-more-dots" src="${A.moreDots}" alt="" />`;
      root.appendChild(cap);

      const label = document.createElement('div');
      label.className = 'av2-detail-label';
      root.appendChild(label);

      const bubble = document.createElement('div');
      bubble.className = 'av2-block-bubble';
      bubble.textContent = '剧情还未解锁';
      root.appendChild(bubble);

      this.el.railTrack.innerHTML = '';
      this.el.railTrack.appendChild(root);

      av2.domSig = sig;
      av2.dom = { root, vp, inner, futureTrack, thumb, cap, label, bubble, segEls, nodeEls };
      return av2.dom;
    }

    _av2TriggerAnimate() {
      const av2 = this._ensureAv2();
      if (!av2.dom) return;
      av2.dom.root.classList.add('is-animating');
      clearTimeout(av2.animTimer);
      av2.animTimer = setTimeout(() => {
        if (av2.dom) av2.dom.root.classList.remove('is-animating');
      }, ANIM_MS + 30);
    }

    _av2ShowBlockBubble(msg) {
      const av2 = this._ensureAv2();
      const now = Date.now();
      if (now - av2.lastBlockAt < 1500) return;
      av2.lastBlockAt = now;
      vibrate(8);
      if (!av2.dom) return;
      av2.dom.bubble.textContent = msg;
      av2.dom.bubble.classList.add('is-show');
      clearTimeout(av2.blockTimer);
      av2.blockTimer = setTimeout(() => {
        if (av2.dom) av2.dom.bubble.classList.remove('is-show');
      }, 1700);
    }

    _renderCollapsedRail(overrideNodeId = null, overrideTime = null) {
      if (this.state.degraded) {
        const av2 = this._ensureAv2();
        av2.dom = null;
        av2.domSig = '';
        this._updateAv2Hud('V2 · 简版降级单条', 'normal');
        super._renderCollapsedRail(overrideNodeId, overrideTime);
        return;
      }
      const av2 = this._ensureAv2();
      if (av2.drag && av2.drag.activated && overrideNodeId === null) {
        // Ignore background playback tick while user is actively scrubbing!
        return;
      }
      this._av2Render(overrideNodeId, overrideTime, false);
    }

    setMode(mode, opts = {}) {
      const av2 = this._ensureAv2();
      const prevTree = this.state.treeOpen;
      const prevExpanded = this.state.expanded;
      const prevSettings = this.state.settingsOpen;
      const preserve = Boolean(opts.preserveDrawer);
      av2.mode = 'normal';
      av2.detailIdx = null;
      av2.snappedBranchId = null;
      av2.domSig = '';

      if (this._useExtendedEpisode && this.episode.orientation !== mode && window.TM_DATA) {
        const baseEp = mode === 'landscape' ? window.TM_DATA.LANDSCAPE_EPISODE : window.TM_DATA.PORTRAIT_EPISODE;
        const cnt = this._extendedCount || 14;
        const extEp = buildExtendedEpisode(baseEp, cnt);
        this.loadEpisode(extEp, { mode, trialMode: this.state.trialMode, degraded: this.state.degraded });
        this.state.furthestPathIndex = cnt - 1;
        this.state.furthestTimeInLast = 62;
        this.state.currentTime = 62;
        this._renderAll();
        if (preserve) {
          if (prevTree) this.openTreeDrawer();
          else if (prevSettings) this.openSettingsDrawer();
          else if (prevExpanded) this.openExpandedAxis();
        }
      } else {
        super.setMode(mode, opts);
      }
      requestAnimationFrame(() => this._av2Render(null, null, false));
    }

    _av2Render(overrideNodeId = null, overrideTime = null, animate = false, customDetailOffset = null, anchorThumbScreenX = null) {
      if (!this.el?.railTrack || this.state.degraded) return;
      const av2 = this._ensureAv2();
      const { segs, furthestTotal, targetTotal } = this._av2GetWatchedSegments(overrideNodeId, overrideTime);
      const isTrialLocked = this.state.trialMode && !this.state.purchased;
      const dom = this._av2EnsureDom(segs, isTrialLocked);

      const trackRect = this.el.railTrack.getBoundingClientRect();
      const vpW = Math.max(120, Math.round(this._isRotated90() ? trackRect.height : trackRect.width) || (this.state.mode === 'portrait' ? 362 : 820));

      const layout = this._av2ComputeLayout(av2.mode, av2.detailIdx, vpW, segs, targetTotal, furthestTotal, customDetailOffset, anchorThumbScreenX);
      av2.lastLayout = layout;
      if (layout.mode === 'detail') av2.detailOffsetX = layout.offsetX;

      if (animate) this._av2TriggerAnimate();

      dom.root.classList.toggle('is-overview', layout.mode === 'overview');
      dom.root.classList.toggle('is-detail', layout.mode === 'detail');
      dom.root.classList.toggle('is-overflow', layout.isOverflow);
      dom.vp.classList.toggle('has-left-fade', layout.leftFade);
      dom.vp.classList.toggle('has-right-fade', layout.rightFade);
      // Clip viewport cleanly before `····` / orange trial block so segments NEVER draw underneath the right cap!
      dom.vp.style.flex = '0 0 auto';
      dom.vp.style.width = `${layout.showRightCap ? layout.frontierX : vpW}px`;

      dom.inner.style.transform = `translate3d(${(-layout.offsetX).toFixed(2)}px, 0, 0)`;

      layout.segRects.forEach((r, i) => {
        const pair = dom.segEls[i];
        if (!pair) return;
        pair.el.style.width = `${r.w.toFixed(2)}px`;
        pair.el.classList.toggle('is-focused', layout.mode === 'detail' && i === av2.detailIdx);

        let fillPct = 0;
        if (targetTotal >= r.seg.endTime - 0.01) {
          fillPct = 100;
        } else if (targetTotal > r.seg.startTime) {
          fillPct = Math.max(2, Math.min(100, ((targetTotal - r.seg.startTime) / r.seg.watchedDur) * 100));
        }
        pair.fill.style.width = `${fillPct.toFixed(2)}%`;
      });

      layout.nodeRects.forEach((nr) => {
        const key = `${nr.idx}:${nr.isSecondary ? 1 : 0}`;
        const nEl = dom.nodeEls.get(key);
        if (!nEl) return;
        nEl.classList.toggle('is-unreached', targetTotal < nr.time - 0.05);
        nEl.classList.toggle('is-snapped', !nr.isSecondary && nr.kind === 'branch' && av2.snappedBranchId === nr.branchId);
        if (nr.isSecondary) {
          nEl.classList.toggle('is-in-focused', layout.mode === 'detail' && nr.idx === av2.detailIdx);
        }
      });

      dom.thumb.style.transform = `translate3d(${layout.thumbScreenX.toFixed(2)}px, -50%, 0) translateX(-50%)`;

      // Right unlocked placeholder (`····` or orange trial block) stays pinned flush to right edge (right: 0 in CSS)
      dom.cap.classList.toggle('is-hidden', !layout.showRightCap);

      // Subtle faint future tail between growing frontier and pinned right cap when NOT yet overflowed (matches original rail!)
      const frontierScreenX = layout.furthestInnerX - layout.offsetX;
      const tailW = layout.frontierX - (frontierScreenX + 3);
      const showTail = !layout.isOverflow && layout.showRightCap && tailW > 6;
      dom.futureTrack.classList.toggle('is-show', showTail);
      if (showTail) {
        dom.futureTrack.style.left = `${(frontierScreenX + 3).toFixed(1)}px`;
        dom.futureTrack.style.width = `${tailW.toFixed(1)}px`;
      }

      // Floating detail segment title pill (Spec 3)
      if (layout.mode === 'detail' && av2.detailIdx !== null && segs[av2.detailIdx]) {
        const fr = layout.segRects[av2.detailIdx];
        const centerX = Math.max(54, Math.min(vpW - 54, (fr.x + fr.w / 2) - layout.offsetX));
        dom.label.textContent = segs[av2.detailIdx].title;
        dom.label.style.left = `${centerX.toFixed(1)}px`;
        dom.label.classList.add('is-show');
      } else {
        dom.label.classList.remove('is-show');
      }

      // Live state indicator pill (for side-by-side testing)
      if (av2.snappedBranchId) {
        this._updateAv2Hud('V2 · 磁吸分支（松手选）', 'snap');
      } else if (layout.mode === 'detail' && segs[av2.detailIdx]) {
        this._updateAv2Hud(`V2 · 局部精调 · ${segs[av2.detailIdx].title}`, 'detail');
      } else if (layout.mode === 'overview') {
        this._updateAv2Hud(`V2 · 全览缩放（${segs.length}段）`, 'overview');
      } else {
        const lbl = this.state.scrubbing
          ? (this.state.axisScrubbing ? 'V2 · 卡片轴精调' : 'V2 · 1:1 拖动（未超屏）')
          : (layout.isOverflow ? `V2 · 常态超屏右延（${segs.length}段）` : `V2 · 常态生长（未超屏）`);
        this._updateAv2Hud(lbl, this.state.scrubbing ? 'overview' : 'normal');
      }

      return layout;
    }

    _av2UpdatePreview(totalSec, segs, furthestTotal, snappedBranchId) {
      if (this.state.treeOpen) return;
      const res = this._av2ResolveTotal(totalSec, segs);
      const node = this.episode.nodes[res.nodeId];
      if (!node) return;
      const frameSrc = this._getScrubFrameUrl(node, res.localTime);
      if (frameSrc && this.el.scrubImg.getAttribute('src') !== frameSrc) {
        this.el.scrubImg.src = frameSrc;
      }
      if (snappedBranchId && this.episode.nodes[snappedBranchId]) {
        this.el.scrubSynopsis.textContent = `节点分支：${this.episode.nodes[snappedBranchId].prompt}`;
      } else {
        this.el.scrubSynopsis.textContent = node.synopsis || node.title;
      }
      // Unified MM:SS cumulative main-line timestamp across ALL states (Spec 2)
      this.el.scrubTime.innerHTML = `${fmtMMSS(res.total)}<span>/${fmtMMSS(furthestTotal)}</span>`;
    }

    _av2ApplyMagneticSnap(rawScreenX, layout) {
      let best = null;
      let bestDist = SNAP_RADIUS_PX + 0.01;
      for (const nr of layout.nodeRects) {
        if (nr.isSecondary || nr.kind !== 'branch' || !nr.branchId) continue;
        const nScreenX = nr.innerX - layout.offsetX;
        const d = Math.abs(rawScreenX - nScreenX);
        if (d < bestDist) {
          bestDist = d;
          best = nr;
        }
      }
      return best;
    }

    /* ========== GESTURE ENGINE (SPEC 2, 3, 4, 5) ========== */
    _bindRailInteraction() {
      const av2 = this._ensureAv2();
      let degDrag = null;
      // We finish the gesture on pointerup. Avoid the subsequent emulated
      // click hitting a card or option newly mounted under the same finger.
      this.el.railWrap.addEventListener('touchend', e => {
        if (e.cancelable) e.preventDefault();
      }, { passive: false });

      const clearTimers = () => {
        clearTimeout(av2.holdTimer);
        clearInterval(av2.dwellTimer);
        av2.holdTimer = null;
        av2.dwellTimer = null;
        if (av2.dom) av2.dom.root.classList.remove('is-dwelling');
      };

      const startDwellLoop = () => {
        clearInterval(av2.dwellTimer);
        av2.dwellTimer = setInterval(() => {
          const drag = av2.drag;
          if (!drag || !drag.activated || av2.mode !== 'overview') {
            if (av2.dom) av2.dom.root.classList.remove('is-dwelling');
            return;
          }
          const now = performance.now();
          if (drag.lastMoveAt && now - drag.lastMoveAt > 120) {
            drag.curVel = 0;
          }
          if (!drag.hasMovedBeyond8 || av2.snappedBranchId || now < av2.cooldownUntil || !drag.dwellSince || drag.curVel >= DWELL_MAX_VEL) {
            if (av2.dom) av2.dom.root.classList.remove('is-dwelling');
            return;
          }
          const elapsed = now - drag.dwellSince;
          if (elapsed >= 160 && elapsed < DWELL_HOLD_MS) {
            if (av2.dom) av2.dom.root.classList.add('is-dwelling');
          } else if (elapsed >= DWELL_HOLD_MS) {
            // Enter Detail-Expand mode! (Spec 3)
            if (av2.dom) av2.dom.root.classList.remove('is-dwelling');
            const { segs, furthestTotal } = this._av2GetWatchedSegments();
            const res = this._av2ResolveTotal(drag.currentTotal, segs);
            av2.mode = 'detail';
            av2.detailIdx = res.segIdx;
            av2.cooldownUntil = now + DETAIL_GUARD_MS;
            drag.dwellSince = 0;
            drag.velSamples = [];
            vibrate(12);

            const prevThumbX = drag.lastThumbScreenX;
            const layout = this._av2Render(res.nodeId, res.localTime, true, null, prevThumbX);
            if (layout) {
              drag.detailAnchorPtrX = drag.lastPtrX;
              drag.detailAnchorInnerX = layout.playheadInnerX;
              drag.lastThumbScreenX = layout.thumbScreenX;
            }
            this._av2UpdatePreview(res.total, segs, furthestTotal, null);

            if (!window.__av2DetailHintShown) {
              window.__av2DetailHintShown = true;
              this.showToast('慢拖精调，快速长滑返回全览');
            }
          }
        }, 50);
      };

      const activateScrub = (ptrX) => {
        const drag = av2.drag;
        if (!drag || drag.activated) return;
        clearTimeout(av2.holdTimer);
        av2.holdTimer = null;
        drag.activated = true;
        drag.activatedPtrX = ptrX;
        this.state.scrubbing = true;
        this._syncClasses();
        vibrate(8);

        const { segs, furthestTotal, targetTotal } = this._av2GetWatchedSegments(drag.origNodeId, drag.origTime);
        const trackRect = this.el.railTrack.getBoundingClientRect();
        const vpW = Math.max(120, Math.round(this._isRotated90() ? trackRect.height : trackRect.width) || (this.state.mode === 'portrait' ? 362 : 820));
        const normProbe = this._av2ComputeLayout('normal', null, vpW, segs, targetTotal, furthestTotal);
        const isOverflow = Boolean(normProbe && normProbe.isOverflow);

        if (isOverflow) {
          // Zoom directly into full overview with 200ms smooth easing (no redundant intermediate HUD flash!)
          av2.mode = 'overview';
          const ovLayout = this._av2Render(drag.origNodeId, drag.origTime, true);
          drag.mapping = 'relative-overview';
          drag.anchorPtrX = ptrX;
          drag.anchorScreenX = ovLayout ? ovLayout.thumbScreenX : 0;
          drag.activatedThumbX = drag.anchorScreenX;
          drag.lastThumbScreenX = drag.anchorScreenX;
          drag.dwellAnchorX = ptrX;
          drag.dwellSince = 0;
          drag.curVel = 0;
          drag.lastMoveAt = performance.now();
          startDwellLoop();
        } else {
          // Not overflowed: relative 1:1 displacement from current thumb (zero jump even if finger lands slightly off the dot!)
          av2.mode = 'normal';
          const normLayout = this._av2Render(drag.origNodeId, drag.origTime, false);
          drag.mapping = 'relative-overview';
          drag.anchorPtrX = ptrX;
          drag.anchorScreenX = normLayout ? normLayout.thumbScreenX : 0;
          drag.activatedThumbX = drag.anchorScreenX;
          drag.lastThumbScreenX = drag.anchorScreenX;
        }

        this._av2UpdatePreview(drag.currentTotal, segs, furthestTotal, null);
      };

      this.el.railWrap.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        if (this.state.degraded) {
          // Degraded simple drama: single-bar 1:1 scrub without zoom/detail (Spec 5)
          const pt = this._eventToLocal(e);
          const bodyEl = this.el.railTrack.querySelector('.tp-rail-body') || this.el.railTrack;
          const trackRect = bodyEl.getBoundingClientRect();
          const trackVisW = Math.max(1, this._isRotated90() ? trackRect.height : trackRect.width);
          const m = this._getLiveRailMetrics();
          const startRatio = m.furthestTotal > 0 ? (this._getCurrentTotalTime() / m.furthestTotal) * m.watchedRatioMax : 0;
          degDrag = { id: e.pointerId, startX: pt.x, trackVisW, startRatio, moved: false };
          try { this.el.railWrap.setPointerCapture(e.pointerId); } catch (_) {}
          return;
        }

        clearTimers();
        const pt = this._eventToLocal(e);
        const rootRect = this.el.root.getBoundingClientRect();
        const trackRect = this.el.railTrack.getBoundingClientRect();
        const vpLeft = this._isRotated90() ? (trackRect.top - rootRect.top) : (trackRect.left - rootRect.left);
        const { segs, furthestTotal, targetTotal } = this._av2GetWatchedSegments();
        const res = this._av2ResolveTotal(targetTotal, segs);

        av2.drag = {
          id: e.pointerId,
          startX: pt.x,
          lastPtrX: pt.x,
          vpLeft,
          origNodeId: res.nodeId,
          origTime: res.localTime,
          origTotal: res.total,
          currentTotal: res.total,
          furthestTotal,
          activated: false,
          hasMovedBeyond8: false,
          mapping: 'relative-overview',
          anchorPtrX: pt.x,
          anchorScreenX: 0,
          detailAnchorPtrX: pt.x,
          detailAnchorInnerX: 0,
          lastThumbScreenX: 0,
          dwellAnchorX: pt.x,
          dwellSince: 0,
          velSamples: []
        };
        try { this.el.railWrap.setPointerCapture(e.pointerId); } catch (_) {}

        av2.holdTimer = setTimeout(() => {
          if (av2.drag && av2.drag.id === e.pointerId && !av2.drag.activated) {
            activateScrub(av2.drag.lastPtrX);
          }
        }, HOLD_ACTIVATE_MS);
      });

      this.el.railWrap.addEventListener('pointermove', (e) => {
        if (degDrag && e.pointerId === degDrag.id) {
          const pt = this._eventToLocal(e);
          const dx = pt.x - degDrag.startX;
          if (!degDrag.moved && Math.abs(dx) > 6) {
            degDrag.moved = true;
            this.state.scrubbing = true;
            this._syncClasses();
          }
          if (degDrag.moved) {
            this._applyScrubRatio(Math.max(0, degDrag.startRatio + dx / degDrag.trackVisW));
          }
          return;
        }

        const drag = av2.drag;
        if (!drag || e.pointerId !== drag.id) return;
        const pt = this._eventToLocal(e);
        const now = performance.now();
        drag.lastPtrX = pt.x;

        if (!drag.activated) {
          if (Math.abs(pt.x - drag.startX) > DRAG_ACTIVATE_PX) {
            activateScrub(pt.x);
          }
          return;
        }

        // Track instantaneous finger velocity in all activated states (for dwell stillness check & fast return to overview)
        if (av2.mode === 'detail' && (now < av2.cooldownUntil || now - drag.lastMoveAt > 65)) {
          drag.velSamples.length = 0;
        }
        drag.lastMoveAt = now;
        drag.velSamples.push({ x: pt.x, t: now });
        while (drag.velSamples.length > 1 && now - drag.velSamples[0].t > 165) {
          drag.velSamples.shift();
        }
        let vRef = drag.velSamples[0];
        for (let i = drag.velSamples.length - 1; i >= 0; i--) {
          if (now - drag.velSamples[i].t >= 42) { vRef = drag.velSamples[i]; break; }
        }
        drag.curVel = Math.abs(pt.x - vRef.x) / Math.max(0.016, (now - vRef.t) / 1000);

        const { segs, furthestTotal } = this._av2GetWatchedSegments();
        const isTrialLocked = this.state.trialMode && !this.state.purchased;
        const blockMsg = isTrialLocked ? '不可拖入未解锁区块' : '剧情还未解锁';

        if (av2.mode === 'overview' || av2.mode === 'normal') {
          const layout = av2.lastLayout || this._av2Render(drag.origNodeId, drag.origTime, false);
          if (!layout) return;

          let rawScreenX = drag.anchorScreenX + (pt.x - drag.anchorPtrX);

          const maxScreenX = layout.furthestInnerX - layout.offsetX;
          if (rawScreenX > maxScreenX + 4) {
            this._av2ShowBlockBubble(blockMsg);
            rawScreenX = maxScreenX;
          }
          rawScreenX = Math.max(0, Math.min(maxScreenX, rawScreenX));

          // Only count ACTUAL PLAYHEAD displacement (>16pt) after entering overview — rubbing against right edge never triggers dwell!
          if (av2.mode === 'overview' && !drag.hasMovedBeyond8 && Math.abs(rawScreenX - (drag.activatedThumbX ?? drag.anchorScreenX)) > DWELL_MOVE_MIN_PX) {
            drag.hasMovedBeyond8 = true;
            drag.dwellAnchorX = pt.x;
            drag.dwellSince = now;
          }

          // Update dwell stationary tracker (tight <=4pt jitter & velocity <18pt/s — active dragging NEVER triggers detail!)
          if (av2.mode === 'overview' && drag.hasMovedBeyond8) {
            if (Math.abs(pt.x - drag.dwellAnchorX) > DWELL_JITTER_PX || drag.curVel >= DWELL_MAX_VEL) {
              drag.dwellAnchorX = pt.x;
              drag.dwellSince = now;
              if (av2.dom) av2.dom.root.classList.remove('is-dwelling');
            } else if (!drag.dwellSince) {
              drag.dwellSince = now;
            }
          }

          // Magnetic branch snap (±7pt)
          const snapped = this._av2ApplyMagneticSnap(rawScreenX, layout);
          let nextTotal;
          if (snapped) {
            if (av2.snappedBranchId !== snapped.branchId) {
              vibrate(10);
              av2.snappedBranchId = snapped.branchId;
              av2.snappedNodeIdx = snapped.idx;
            }
            nextTotal = snapped.time;
            drag.dwellSince = 0; // Spec 3: block dwell expansion while snapped on branch node!
            if (av2.dom) av2.dom.root.classList.remove('is-dwelling');
          } else {
            av2.snappedBranchId = null;
            av2.snappedNodeIdx = null;
            nextTotal = layout.innerXToTime(rawScreenX + layout.offsetX);
          }

          drag.currentTotal = Math.max(0, Math.min(furthestTotal, nextTotal));
          const res = this._av2ResolveTotal(drag.currentTotal, segs);
          const updated = this._av2Render(res.nodeId, res.localTime, false);
          if (updated) drag.lastThumbScreenX = updated.thumbScreenX;
          this._av2UpdatePreview(res.total, segs, furthestTotal, av2.snappedBranchId);
          return;
        }

        if (av2.mode === 'detail') {
          // Slow Δx relative displacement fine-tuning (seamless cross-segment!)
          const layout = av2.lastLayout;
          if (!layout) return;
          let desiredInnerX = drag.detailAnchorInnerX + (pt.x - drag.detailAnchorPtrX) * 0.85;
          if (desiredInnerX > layout.furthestInnerX + 4) {
            this._av2ShowBlockBubble(blockMsg);
            desiredInnerX = layout.furthestInnerX;
          }
          desiredInnerX = Math.max(0, Math.min(layout.furthestInnerX, desiredInnerX));

          const rawScreenX = desiredInnerX - layout.offsetX;
          const snapped = this._av2ApplyMagneticSnap(rawScreenX, layout);
          let nextTotal;
          if (snapped) {
            if (av2.snappedBranchId !== snapped.branchId) {
              vibrate(10);
              av2.snappedBranchId = snapped.branchId;
              av2.snappedNodeIdx = snapped.idx;
            }
            nextTotal = snapped.time;
          } else {
            av2.snappedBranchId = null;
            av2.snappedNodeIdx = null;
            nextTotal = layout.innerXToTime(desiredInnerX);
          }

          drag.currentTotal = Math.max(0, Math.min(furthestTotal, nextTotal));
          const res = this._av2ResolveTotal(drag.currentTotal, segs);
          if (now >= av2.cooldownUntil && drag.curVel >= 400 && isOverviewSwipe(drag.velSamples)) {
            av2.mode = 'overview';
            av2.detailIdx = null;
            av2.cooldownUntil = now + MODE_COOLDOWN_MS;
            drag.velSamples = [];
            drag.dwellAnchorX = pt.x;
            drag.dwellSince = now;
            vibrate(8);
            const ovLayout = this._av2Render(res.nodeId, res.localTime, true);
            drag.mapping = 'relative-overview';
            drag.anchorPtrX = pt.x;
            drag.anchorScreenX = ovLayout ? ovLayout.thumbScreenX : 0;
            drag.lastThumbScreenX = drag.anchorScreenX;
            this._av2UpdatePreview(res.total, segs, furthestTotal, av2.snappedBranchId);
            return;
          }
          if (res.segIdx !== av2.detailIdx) {
            // Seamlessly crossed into adjacent unlocked segment: glide open smoothly anchored around thumb!
            av2.detailIdx = res.segIdx;
            const updated = this._av2Render(res.nodeId, res.localTime, true, null, drag.lastThumbScreenX);
            if (updated) {
              drag.detailAnchorPtrX = pt.x;
              drag.detailAnchorInnerX = updated.playheadInnerX;
              drag.lastThumbScreenX = updated.thumbScreenX;
            }
          } else {
            const updated = this._av2Render(res.nodeId, res.localTime, false, av2.detailOffsetX);
            if (updated) drag.lastThumbScreenX = updated.thumbScreenX;
          }
          this._av2UpdatePreview(res.total, segs, furthestTotal, av2.snappedBranchId);
        }
      });

      const finish = (e, cancelled = false) => {
        if (degDrag && e.pointerId === degDrag.id) {
          const wasMoved = degDrag.moved;
          degDrag = null;
          if (!cancelled && !wasMoved) {
            const bodyEl = this.el.railTrack.querySelector('.tp-rail-body') || this.el.railTrack;
            this._applyScrubRatio(this._eventRatioX(e, bodyEl));
            this._commitScrub();
          } else if (wasMoved) {
            this.state.scrubbing = false;
            this._commitScrub();
            this._syncClasses();
          }
          return;
        }

        const drag = av2.drag;
        if (!drag || e.pointerId !== drag.id) return;
        clearTimers();
        av2.drag = null;
        try { this.el.railWrap.releasePointerCapture(e.pointerId); } catch (_) {}

        if (cancelled) {
          // Spec 5: Rollback smoothly to original playback position & normal viewport on interruption!
          const wasActive = drag.activated;
          av2.mode = 'normal';
          av2.detailIdx = null;
          av2.snappedBranchId = null;
          av2.snappedNodeIdx = null;
          this.state.scrubbing = false;
          this._syncClasses();
          if (wasActive) {
            this._av2Render(drag.origNodeId, drag.origTime, true);
            this.showToast('拖动已取消，恢复原进度');
          }
          return;
        }

        if (!drag.activated) {
          // Light tap on collapsed rail -> same as original demo (expand clip strip)
          if (this.state.treeOpen) return;
          if (this.state.branchOpen && this.state.branchSource === 'natural') {
            this.showToast('请先完成当前分支选择');
            return;
          }
          this.openExpandedAxis();
          return;
        }

        const snappedBranch = av2.snappedBranchId;
        const anchorX = Math.round(drag.lastThumbScreenX + drag.vpLeft);
        const { segs } = this._av2GetWatchedSegments();
        const res = this._av2ResolveTotal(drag.currentTotal, segs);

        av2.mode = 'normal';
        av2.detailIdx = null;
        av2.snappedBranchId = null;
        av2.snappedNodeIdx = null;
        this.state.scrubbing = false;
        this._syncClasses();

        if (snappedBranch && !this.state.treeOpen) {
          // Spec 4: Release on interactive branch node opens options WITHOUT altering original main path!
          this._av2Render(this.state.currentNodeId, this.state.currentTime, true);
          this.state.expanded = true;
          this._openBranch(snappedBranch, 'timeline', anchorX);
          return;
        }

        // Spec 4: Release on normal frame -> seek & resume, smoothly restore normal viewport around drop point!
        this._loadNode(res.nodeId, res.localTime, !this.state.paused);
        this._av2Render(res.nodeId, res.localTime, true);
        if (this.state.treeOpen) {
          const tNode = this.episode.nodes[res.nodeId];
          if (tNode) {
            this.state.treeSelectedChapter = tNode.chapter;
            this._renderTreeDrawer();
          }
        }
        this._bumpControls();
      };

      this.el.railWrap.addEventListener('pointerup', (e) => finish(e, false));
      this.el.railWrap.addEventListener('pointercancel', (e) => finish(e, true));
    }

    _measureRailThumbLocalX() {
      const av2 = this._ensureAv2();
      if (av2.dom?.thumb && !this.state.degraded) {
        const rootRect = this.el.root.getBoundingClientRect();
        const tRect = av2.dom.thumb.getBoundingClientRect();
        if (tRect.width || tRect.height) {
          return this._isRotated90()
            ? (tRect.top + tRect.height / 2) - rootRect.top
            : (tRect.left + tRect.width / 2) - rootRect.left;
        }
      }
      return super._measureRailThumbLocalX();
    }

    destroy() {
      const av2 = this._ensureAv2();
      clearTimeout(av2.holdTimer);
      clearInterval(av2.dwellTimer);
      clearTimeout(av2.animTimer);
      clearTimeout(av2.blockTimer);
      super.destroy();
    }
  }

  window.TM_BUILD_EXTENDED_EPISODE = buildExtendedEpisode;
  window.TianmaPlayerAxisV2 = TianmaPlayerAxisV2;
})();
