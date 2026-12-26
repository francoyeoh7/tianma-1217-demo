/* ==========================================================================
 * TianmaPlayerAxisSpec — Interactive Demo of Figma R&D Spec V2.2
 * Faithfully implements EVERY rule in axis-cluster-templates-for-figma.html:
 *   1. Branch Dot Minimum-Distance Clustering (O(N) greedy, same-chapter only, <=6/cluster):
 *      - D_min: <16pt portrait / <20pt landscape
 *      - 8.5x6pt double-layer crescent cluster icon
 *      - Zero-delay Proximity Auto-Expand: R_in ±24pt(P) / ±32pt(L), 160ms ease-out
 *      - Hysteresis collapse: R_out expanded +16pt(P) / +22pt(L), 180ms collapse
 *      - Expanded dot spacing d_exp: 14pt(P) / 18pt(L), max 40% rail width, 5-dot fish-eye for >5 dots
 *      - Zero-overflow endpoint lock: ΔW absorbed by non-focused left/right segments (0 & frontierX NEVER drift!)
 *      - Magnetic snap ±5.5pt(P) / ±6.5pt(L) -> red 9pt halo + release opens branch options
 *   2. 3-Tier Segment Container Templates (S / M / L = 1 : 2 : 3.5):
 *      - S (T <= 45s):      1.0x | P: 28pt (min 14pt) | L: 44pt (min 20pt)
 *      - M (45s < T <= 180s): 2.0x | P: 56pt (min 22pt) | L: 88pt (min 32pt)
 *      - L (T > 180s):      3.5x | P: 98pt (min 32pt) | L: 154pt (min 48pt)
 *      - 3-Stage Overview Allocation (Stage 1 growing frontier, Stage 2 water-filling, Stage 3 recent-5 lock + 4pt early floor)
 *      - Live A/B Toggle vs Pure Linear (1:60) & Optional S/M/L Tier Color Highlight
 *   3. Zero-Conflict Synergy with >=500ms Dwell Detail-Expand + Chapter/Segment Preview Anchor
 * ========================================================================== */
(function () {
  'use strict';

  const SEG_GAP = 2;
  const GLOBAL_MIN_P = 14; // Single global minimum floor in portrait (14pt)
  const GLOBAL_MIN_L = 20; // Single global minimum floor in landscape (20pt)
  const TIER_SPEC = {
    S: { key: 'S', label: 'S档', maxT: 45,       w: 1.0, pB: 28, lB: 44 },
    M: { key: 'M', label: 'M档', maxT: 180,      w: 2.0, pB: 56, lB: 88 },
    L: { key: 'L', label: 'L档', maxT: Infinity, w: 3.5, pB: 98, lB: 154 }
  };

  function classifyTier(fullDur) {
    if (fullDur <= TIER_SPEC.S.maxT) return TIER_SPEC.S;
    if (fullDur <= TIER_SPEC.M.maxT) return TIER_SPEC.M;
    return TIER_SPEC.L;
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

  // Strict intentional-flick detector: only a deliberate, sustained, straight one-way fast fling
  // (>= 650pt/s over >= 110ms covering >= 85pt with >= 94% straightness) exits fine-tune back to overview!
  function isIntentionalOverviewFlick(samples) {
    if (!samples || samples.length < 4) return false;
    const first = samples[0];
    const last = samples[samples.length - 1];
    const dt = last.t - first.t;
    const dx = Math.abs(last.x - first.x);
    if (dt < 110 || dx < 85 || dx * 1000 < 650 * dt) return false;
    let travel = 0;
    for (let i = 1; i < samples.length; i++) {
      travel += Math.abs(samples[i].x - samples[i - 1].x);
    }
    if (travel <= 0 || dx < travel * 0.94) return false;
    const mid = samples.find(p => p.t >= first.t + dt / 2);
    if (!mid) return false;
    return Math.abs(mid.x - first.x) >= dx * 0.25 && Math.abs(last.x - mid.x) >= dx * 0.22;
  }

  /* ========== 7 SPEC-ALIGNED SCENARIO PRESET BUILDER (DIRECTION B: UNIFIED DWELL ZOOM) ========== */
  const PRESET_META = {
    mixed10s10m: {
      name: '① 10s vs 10min 悬殊混合',
      desc: '全览拖动全程稳定不变形；停在聚合点或 10:00 长段上 0.45s 统一局部放大'
    },
    denseCluster: {
      name: '② 高频短段密集聚簇',
      desc: '左侧密集分支自动合并为双层月牙点；拖动不抖动，停在月牙点 0.45s 局部放大选分支'
    },
    crossChapGuard: {
      name: '③ 跨章边界禁合并',
      desc: '相邻章节边界即使很近也不跨章混簇；停顿 0.45s 统一局部展开查看'
    },
    fisheyeDense: {
      name: '④ 单簇超5点密集分支',
      desc: '第1章连续 6 个短分支合并成单簇；拖动不抖动，停顿 0.45s 局部放大全数展开'
    },
    extreme30: {
      name: '⑤ 超多段合并容器',
      desc: '超过单屏容量自动同章合并容器；停在合并段或聚合点 0.45s 统一局部拆开'
    },
    underScreen: {
      name: '⑥ 未超单屏·从头生长',
      desc: '直接按 S/M/L 固定模板宽显示，前沿段按已看进度平滑生长不剧透'
    },
    sparseLong: {
      name: '⑦ 稀疏长段·独立单点',
      desc: '全部分支间距充足，保持独立单点，停顿 0.45s 放大长段精调'
    }
  };

  function buildSpecEpisode(baseEp, preset = 'mixed10s10m') {
    const isLand = baseEp.orientation === 'landscape';
    const baseStoryNodes = baseEp.initialPath.map(id => baseEp.nodes[id]).filter(Boolean);
    const baseChaps = baseEp.chapters || [];
    const chapNames = ['神秘邀请', '潜入宅邸', '密室真相', '暗夜突围', '黎明终局'];
    const titles = [
      '序幕断电', '窗外黑影', '午夜来电', '暗廊脚步', '铜锁密室', '书房残页',
      '火漆密函', '地下档案', '胶片证词', '铁门异响', '信号塔台', '雨夜追踪',
      '钟楼截断', '旧港码头', '货轮甲板', '中控机房', '暗巷伏击', '双面对峙',
      '灯塔残光', '最后电报', '身份揭晓', '倒计时起', '冲破封锁', '黎明前夜',
      '密室机关', '换防口令', '暗格钥匙', '电台杂音', '残缺日记', '天台微光'
    ];
    const synopses = [
      '暴雨夜全楼突然停电，桌上油灯忽明忽暗',
      '闪电划破雨幕，门廊外出现一个静止的黑影',
      '老式座机骤然响起，听筒里只有急促的呼吸声',
      '推开房门步入漆黑长廊，手电光扫过湿润泥脚印',
      '用细铁丝拨开生锈弹子，侧身潜入尘封已久的书房',
      '壁炉架上摆着半张被撕毁的合照与泛黄便签',
      '火漆信封从门缝滑入，警示天亮前切勿相信四楼',
      '顺着螺旋铁梯下至地下室，找到七年前失踪卷宗',
      '老旧放映机缓缓转动，胶片里闪过熟悉的面孔',
      '走廊尽头铁门突然合拢，探照灯逐层向上扫射',
      '攀上雨中旧信号塔，截获一段加密换防口令',
      '穿过狭窄积水后巷，甩开紧追不舍的巡逻队',
      '钟楼齿轮轰鸣作响，必须在整点前切断电源',
      '迷雾旧码头上，一盏孤零煤油灯正在晃动',
      '登上即将启航货轮甲板，集装箱后传来金属碰撞声',
      '潜入核心控制室，屏幕上闪烁着倒计时与航线坐标'
    ];
    const prompts = [
      '门外脚步声逼近，你决定...',
      '电话那头突然沉默，你会...',
      '前方走廊岔路口，选哪条？',
      '书房暗格抉择，立刻行动...',
      '警报声即将响起，如何应对？',
      '探照灯扫向这边，你的选择...'
    ];

    // Define exact segment recipes: { ci: chapterIndex, dur: seconds, branch: boolean, title?, game? }
    let plan = [];
    let frontierFrac = 0.68;

    if (preset === 'mixed10s10m') {
      // Dramatic 10s vs 10min contrast + 2 tight S-tier clusters + 10:00 L-tier climax (for 500ms dwell test!)
      plan = [
        { ci: 0, dur: 12,  branch: true,  title: '停电瞬断(12s)' },
        { ci: 0, dur: 14,  branch: true,  title: '闪影抉择(14s)' },
        { ci: 0, dur: 11,  branch: true,  title: '急促来电(11s)' },
        { ci: 0, dur: 13,  branch: true,  title: '门廊试探(13s)' },
        { ci: 0, dur: 88,  branch: true,  title: '暗廊潜行(1m28)' },
        { ci: 1, dur: 600, branch: true,  title: '宅邸长推理(10:00)' },
        { ci: 1, dur: 16,  branch: true,  title: '暗格闪避(16s)' },
        { ci: 1, dur: 112, branch: false, title: '密室对峙(1m52)', game: true },
        { ci: 2, dur: 10,  branch: true,  title: '铁门合拢(10s)' },
        { ci: 2, dur: 13,  branch: true,  title: '密码闪输(13s)' },
        { ci: 2, dur: 12,  branch: true,  title: '探照扫射(12s)' },
        { ci: 2, dur: 15,  branch: true,  title: '紧急断电(15s)' },
        { ci: 2, dur: 240, branch: true,  title: '档案终局(04:00)' },
        { ci: 3, dur: 92,  branch: true,  title: '雨夜追踪(1m32)' },
        { ci: 3, dur: 145, branch: false, title: '钟楼截断(2m25)' },
        { ci: 3, dur: 210, branch: true,  title: '旧港对峙(03:30)' },
        { ci: 4, dur: 84,  branch: false, title: '突围前夜(1m24)' },
        { ci: 4, dur: 96,  branch: false, title: '黎明破晓(1m36)' }
      ];
      if (isLand) {
        // Extra right-side M/L chapters so landscape (787pt) also authentically hits <20pt clustering on early S clips
        plan.splice(13, 0,
          { ci: 3, dur: 110, branch: false, title: '货轮甲板(1m50)' },
          { ci: 3, dur: 220, branch: true,  title: '中控机房(03:40)' },
          { ci: 3, dur: 195, branch: false, title: '暗巷伏击(03:15)' },
          { ci: 4, dur: 230, branch: true,  title: '灯塔残光(03:50)' },
          { ci: 4, dur: 140, branch: false, title: '最后电报(2m20)' },
          { ci: 4, dur: 205, branch: true,  title: '身份揭晓(03:25)' }
        );
      }
    } else if (preset === 'denseCluster') {
      // Mirrors Ref Image 2: Left half dense clustered crescent dots (×3/×4/×3), right half sparse single dots!
      plan = [
        { ci: 0, dur: 14, branch: true }, { ci: 0, dur: 12, branch: true }, { ci: 0, dur: 15, branch: true },
        { ci: 0, dur: 24, branch: false },
        { ci: 1, dur: 13, branch: true }, { ci: 1, dur: 12, branch: true }, { ci: 1, dur: 14, branch: true },
        { ci: 1, dur: 15, branch: true }, { ci: 1, dur: 28, branch: false },
        { ci: 2, dur: 14, branch: true }, { ci: 2, dur: 13, branch: true }, { ci: 2, dur: 15, branch: true },
        { ci: 2, dur: 86, branch: true },
        { ci: 3, dur: 130, branch: true },
        { ci: 3, dur: 220, branch: true },
        { ci: 3, dur: 98, branch: true },
        { ci: 4, dur: 190, branch: true },
        { ci: 4, dur: 115, branch: false }
      ];
      if (isLand) {
        plan.splice(14, 0,
          { ci: 3, dur: 195, branch: false },
          { ci: 3, dur: 210, branch: true },
          { ci: 3, dur: 145, branch: false },
          { ci: 4, dur: 225, branch: true },
          { ci: 4, dur: 185, branch: false },
          { ci: 4, dur: 200, branch: true }
        );
      }
    } else if (preset === 'crossChapGuard') {
      // Ultra-short clips packed tightly on BOTH sides of Ch1|Ch2 and Ch2|Ch3 boundaries (<12pt) -> NEVER merges across chapter!
      plan = [
        { ci: 0, dur: 82, branch: true, title: '第1章·开篇线索' },
        { ci: 0, dur: 11, branch: true, title: '第1章·暗廊闪避' },
        { ci: 0, dur: 10, branch: true, title: '第1章末·紧急逃脱' },
        { ci: 0, dur: 11, branch: true, title: '第1章终·关门阻敌' },
        { ci: 1, dur: 10, branch: true, title: '第2章首·翻窗潜入' },
        { ci: 1, dur: 11, branch: true, title: '第2章·避开巡逻' },
        { ci: 1, dur: 10, branch: true, title: '第2章·书房摸索' },
        { ci: 1, dur: 110, branch: false, title: '第2章·主线推进' },
        { ci: 1, dur: 11, branch: true, title: '第2章·发现暗格' },
        { ci: 1, dur: 10, branch: true, title: '第2章末·触动警报' },
        { ci: 1, dur: 11, branch: true, title: '第2章终·强行突破' },
        { ci: 2, dur: 10, branch: true, title: '第3章首·跳入密道' },
        { ci: 2, dur: 11, branch: true, title: '第3章·密室开关' },
        { ci: 2, dur: 10, branch: true, title: '第3章·胶片取证' },
        { ci: 2, dur: 210, branch: true, title: '第3章·真相揭露' },
        { ci: 3, dur: 125, branch: true, title: '第4章·雨夜撤离' },
        { ci: 3, dur: 205, branch: true, title: '第4章·钟楼决战' },
        { ci: 3, dur: 195, branch: false, title: '第4章·旧港潜伏' },
        { ci: 4, dur: 220, branch: true, title: '第5章·灯塔对峙' },
        { ci: 4, dur: 135, branch: false, title: '第5章·黎明终局' }
      ];
      if (isLand) {
        plan.splice(16, 0,
          { ci: 3, dur: 215, branch: true,  title: '第4章·货轮突袭' },
          { ci: 3, dur: 190, branch: false, title: '第4章·信号干扰' },
          { ci: 3, dur: 210, branch: true,  title: '第4章·铁桥断后' },
          { ci: 4, dur: 205, branch: false, title: '第5章·中控对决' },
          { ci: 4, dur: 225, branch: true,  title: '第5章·最后抉择' },
          { ci: 4, dur: 195, branch: false, title: '第5章·暗夜冲刺' },
          { ci: 4, dur: 210, branch: true,  title: '第5章·电报破译' },
          { ci: 4, dur: 185, branch: false, title: '第5章·破晓撤离' }
        );
      }
    } else if (preset === 'fisheyeDense') {
      // Single chapter (Ch1) with 6 consecutive rapid-fire branches -> 1 single ×6 cluster -> triggers 5-dot focus fish-eye!
      plan = [
        { ci: 0, dur: 11, branch: true, title: '连环抉择 ①' },
        { ci: 0, dur: 10, branch: true, title: '连环抉择 ②' },
        { ci: 0, dur: 11, branch: true, title: '连环抉择 ③' },
        { ci: 0, dur: 10, branch: true, title: '连环抉择 ④' },
        { ci: 0, dur: 11, branch: true, title: '连环抉择 ⑤' },
        { ci: 0, dur: 12, branch: true, title: '连环抉择 ⑥' },
        { ci: 0, dur: 28, branch: false, title: '脱离险境' },
        { ci: 1, dur: 96, branch: true, title: '潜入主楼' },
        { ci: 1, dur: 220, branch: true, title: '大厅长对峙' },
        { ci: 2, dur: 118, branch: true, title: '档案解密' },
        { ci: 2, dur: 205, branch: true, title: '地下密道' },
        { ci: 2, dur: 195, branch: false, title: '胶片放映' },
        { ci: 3, dur: 135, branch: true, title: '信号塔台' },
        { ci: 3, dur: 210, branch: true, title: '旧港封锁' },
        { ci: 3, dur: 215, branch: false, title: '货轮甲板' },
        { ci: 4, dur: 220, branch: true, title: '灯塔信号' },
        { ci: 4, dur: 195, branch: false, title: '最后电报' },
        { ci: 4, dur: 120, branch: false, title: '黎明突围' }
      ];
      if (isLand) {
        plan.splice(11, 0,
          { ci: 2, dur: 215, branch: true,  title: '密室机关' },
          { ci: 2, dur: 195, branch: false, title: '暗格线索' },
          { ci: 3, dur: 190, branch: false, title: '雨夜追踪' },
          { ci: 3, dur: 220, branch: true,  title: '钟楼断电' },
          { ci: 3, dur: 205, branch: false, title: '中控机房' },
          { ci: 4, dur: 210, branch: true,  title: '暗巷伏击' },
          { ci: 4, dur: 195, branch: false, title: '身份揭晓' },
          { ci: 4, dur: 215, branch: true,  title: '冲破封锁' },
          { ci: 4, dur: 185, branch: false, title: '真相大白' }
        );
      }
    } else if (preset === 'extreme30') {
      // Ultra-many segments exceeding single-screen global floor (30 segs portrait > 20; 46 segs landscape > 36)
      // Triggers Stage 3 SAME-CHAPTER CONTAINER MERGING + stacked tail edges + dwell-to-unmerge!
      const durs30 = [
        15, 18, 92, 14, 16, 220,
        12, 15, 78, 18, 14, 108,
        16, 20, 260, 14, 12, 84,
        15, 18, 96, 14, 16, 195,
        24, 68, 18, 102, 210, 88
      ];
      const dursLandExtra = [
        14, 16, 12, 15, 86, 18, 14, 110,
        15, 13, 195, 16, 14, 92, 120, 96
      ];
      const activeDurs = isLand ? durs30.concat(dursLandExtra) : durs30;
      const chapCount = 5;
      plan = activeDurs.map((dur, idx) => ({
        ci: Math.min(chapCount - 1, Math.floor((idx * chapCount) / activeDurs.length)),
        dur,
        branch: idx < activeDurs.length - 1 && (idx % 2 === 0 || dur <= 20)
      }));
    } else if (preset === 'underScreen') {
      // Stage 1: Only 3 segments, ΣB_i <= L_avail; 3rd segment actively growing at 28% watched!
      frontierFrac = 0.28;
      plan = [
        { ci: 0, dur: 24,  branch: true,  title: '序幕停电(S档24s)' },
        { ci: 0, dur: 92,  branch: true,  title: '门廊试探(M档1m32)' },
        { ci: 1, dur: 140, branch: false, title: '潜入走廊(M档生长中)' }
      ];
    } else {
      // sparseLong: 7 long/medium segments, every branch >= 24pt apart (never clusters)
      plan = [
        { ci: 0, dur: 95,  branch: true,  title: '雨夜序幕(M)' },
        { ci: 0, dur: 210, branch: true,  title: '古宅大门(L)' },
        { ci: 1, dur: 118, branch: true,  title: '二楼长廊(M)' },
        { ci: 1, dur: 260, branch: true,  title: '书房对质(L)' },
        { ci: 2, dur: 132, branch: true,  title: '地下密道(M)' },
        { ci: 3, dur: 225, branch: false, title: '旧港终战(L)' }
      ];
    }

    const usedChapCount = Math.max(...plan.map(p => p.ci)) + 1;
    const ep = {
      ...baseEp,
      chapters: chapNames.slice(0, usedChapCount).map((name, ci) => ({
        id: `sch${ci + 1}`,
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
      id: `sch${usedChapCount + 1}`,
      range: '隐藏尾声',
      num: `第 ${usedChapCount + 1} 章`,
      name: '隐藏尾声',
      thumb: (baseChaps[baseChaps.length - 1] || {}).thumb || window.TM_ASSETS.coverMetro,
      locked: true,
      payLocked: true
    });

    ep.nodes.spec_qte = {
      id: 'spec_qte', type: 'game', chapter: 'sch2',
      title: '紧急 QTE · 破解机关锁',
      instruction: '在倒计时结束前连续点击 3 次能量环！',
      requiredHits: 3, duration: 8,
      successTarget: 's_seg_0', failTarget: 's_seg_0'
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

    const chapLocalCursor = new Array(6).fill(0);
    plan.forEach((item, idx) => {
      const chId = `sch${item.ci + 1}`;
      const li = chapLocalCursor[item.ci]++;
      const src = baseStoryNodes[idx % baseStoryNodes.length];
      const nid = `s_seg_${idx}`;
      const node = makeNode(nid, chId, li, 0, src, {
        title: item.title || titles[idx % titles.length],
        synopsis: synopses[idx % synopses.length],
        dur: item.dur
      });
      if (idx < plan.length - 1) node.next = `s_seg_${idx + 1}`;
      ep.nodes[nid] = node;
      ep.initialPath.push(nid);
      ep.initialVisited.push(nid);
    });

    // Attach branches & optional game node cleanly (non-crossing story tree)
    let bCount = 0;
    plan.forEach((item, idx) => {
      if (idx >= plan.length - 1) return;
      const parent = ep.nodes[`s_seg_${idx}`];
      const nextMain = ep.nodes[`s_seg_${idx + 1}`];
      if (!parent || !nextMain) return;
      if (item.game && !item.branch) {
        parent.nextGame = 'spec_qte';
        ep.nodes.spec_qte.chapter = parent.chapter;
        ep.nodes.spec_qte.successTarget = nextMain.id;
        ep.nodes.spec_qte.failTarget = nextMain.id;
        return;
      }
      if (!item.branch) return;

      const bi = bCount++;
      const branchId = `s_br_${bi}`;
      const sideId = `s_side_${bi}`;
      const sideSrc = baseStoryNodes[(idx + 2) % baseStoryNodes.length];
      const isDead = bi % 2 === 0;
      const sideOv = {
        title: isDead ? `危机结局${bi + 1}` : `潜行绕道${bi + 1}`,
        synopsis: isDead ? '贸然行动暴露行踪，触发死亡结局' : '沿隐蔽暗道绕开警卫，重回主线',
        dur: 24
      };
      if (isDead) {
        sideOv.isEnding = true;
        sideOv.endingTag = '死亡结局';
      } else {
        const m2 = ep.nodes[`s_seg_${idx + 2}`];
        if (m2 && m2.chapter === parent.chapter) sideOv.next = m2.id;
        else { sideOv.isEnding = true; sideOv.endingTag = '支线结局'; }
      }
      const li = isLand ? parent.col : parent.row;
      ep.nodes[sideId] = makeNode(sideId, parent.chapter, li + 1, 1, sideSrc, sideOv);
      ep.initialVisited.push(sideId);

      const promptTxt = prompts[bi % prompts.length];
      ep.nodes[branchId] = {
        id: branchId,
        type: 'branch',
        chapter: parent.chapter,
        prompt: `${parent.title} · ${promptTxt}`,
        options: [
          { id: `so_${bi}_m`, label: `继续推进 · ${nextMain.title}`, target: nextMain.id, thumb: nextMain.thumb },
          { id: `so_${bi}_s`, label: isDead ? '冒险正面试探' : '绕道暗巷潜行', target: sideId, thumb: sideSrc.thumb }
        ]
      };
      delete parent.next;
      parent.nextBranch = branchId;
      ep.initialBranchChoices[branchId] = `so_${bi}_m`;
      ep.initialBranchExplored[branchId] = [`so_${bi}_m`, `so_${bi}_s`];
    });

    ep.nodes.s_epilogue = makeNode('s_epilogue', `sch${usedChapCount + 1}`, 0, 0, baseStoryNodes[0], {
      title: '幕后真凶',
      synopsis: '解锁完整版后开启最终隐藏章',
      dur: 60,
      locked: true,
      payLocked: true,
      isEnding: true,
      endingTag: '真结局'
    });

    ep.initialNode = ep.initialPath[plan.length - 1];
    ep._specPreset = preset;
    ep._specFrontierFrac = frontierFrac;
    ep._specBranchCount = bCount;
    return ep;
  }

  /* ========== SPEC V2.2 PLAYER SUBCLASS ========== */
  class TianmaPlayerAxisSpec extends window.TianmaPlayerAxisV2 {
    constructor(container, options = {}) {
      super(container, options);
      this._ensureAvs();
      this._avs.preset = options.preset || 'mixed10s10m';
      this._avs.templateMode = options.templateMode || 'tiered'; // 'tiered' (1:2:3.5) | 'linear' (1:60)
      this._avs.clusteringEnabled = options.clusteringEnabled !== false;
      this._avs.tierColors = Boolean(options.tierColors);
      this._avs.showChapSeps = false;
      this._avs.treeBranchOverride = options.treeBranchOverride || null;
      this._avs.treeZoom = 1;
      this.el.root.classList.add('avs-enabled');
      this._syncAvsRootClasses();
      this._mountAvsPreviewMeta();
      this._mountAvsTreeCanvasTools();
      this._av2Render(null, null, false);
    }

    _ensureAvs() {
      if (!this._avs) {
        this._avs = {
          preset: 'mixed10s10m',
          templateMode: 'tiered',
          clusteringEnabled: true,
          tierColors: false,
          showChapSeps: false,
          activeClusterId: null,
          cursorScreenX: null,
          baseOverviewCache: null,
          clusterAnimTimer: null,
          previewMetaEl: null,
          previewHintEl: null,
          lastAllocStage: 2,
          lastClusterCount: 0,
          lastMergedGroupCount: 0,
          lastFisheyeActive: false,
          expandedGroupRange: null, // [startSegIdx, endSegIdx] when dwelling on a merged container OR cluster dot!
          expandedReason: null,     // 'cluster' | 'merged' | 'segment'
          treeBranchOverride: null, // null | 4 | 5 | 6 | 8 | 10 | 12
          treeMetaEl: null,
          treeEdgeEl: null,
          treeRows: [],             // [{ start, end, halfSpan, cols }] for viewport dynamic envelope!
          treeSpine: 201,
          treeLastDim: { w: 402, h: 552, maxCols: 2, is2D: false },
          treeRecenterRaf: null,
          treeScrollTimer: null,
          treeIsDragging: false
        };
      }
      return this._avs;
    }

    _syncAvsRootClasses() {
      const avs = this._ensureAvs();
      const av2 = this._ensureAv2();
      if (!this.el?.root) return;
      this.el.root.classList.toggle('avs-tier-colors', avs.tierColors);
      this.el.root.classList.toggle('avs-show-chap-seps', avs.showChapSeps || avs.preset === 'crossChapGuard');
      this.el.root.classList.toggle('avs-hud-on', Boolean(av2.hudVisible));
    }

    setAv2HudVisible(flag) {
      super.setAv2HudVisible(flag);
      this._syncAvsRootClasses();
    }

    _mountAvsPreviewMeta() {
      const avs = this._ensureAvs();
      if (!this.el?.scrubPreview) return;
      if (!avs.previewMetaEl) {
        const meta = document.createElement('div');
        meta.className = 'avs-preview-meta';
        meta.innerHTML = '<span class="avs-preview-ch"></span><span class="avs-preview-title"></span><span class="avs-preview-merged" hidden></span><span class="avs-preview-tier"></span>';
        const syn = this.el.scrubSynopsis;
        if (syn && syn.parentElement) {
          syn.parentElement.insertBefore(meta, syn);
        } else {
          this.el.scrubPreview.appendChild(meta);
        }
        avs.previewMetaEl = meta;
      }
      if (!avs.previewHintEl) {
        const hint = document.createElement('div');
        hint.className = 'avs-scrub-hint';
        hint.textContent = '全览拖动定位 · 停顿 0.45s 局部放大（展开节点与段落）';
        this.el.scrubPreview.appendChild(hint);
        avs.previewHintEl = hint;
      }
    }

    /* ========== CONSOLE PUBLIC API ========== */
    setSpecPreset(preset, silent = false) {
      const avs = this._ensureAvs();
      avs.preset = preset;
      avs.activeClusterId = null;
      avs.cursorScreenX = null;
      avs.showChapSeps = preset === 'crossChapGuard';
      const mode = this.state.mode;
      const baseEp = mode === 'landscape' ? window.TM_DATA.LANDSCAPE_EPISODE : window.TM_DATA.PORTRAIT_EPISODE;
      const ep = buildSpecEpisode(baseEp, preset);
      const lastIdx = ep.initialPath.length - 1;
      const lastDur = ep.nodes[ep.initialPath[lastIdx]]?.dur || 60;
      const initT = Math.max(4, Math.round(lastDur * (ep._specFrontierFrac || 0.68)));
      this.loadEpisode(ep, { mode, trialMode: this.state.trialMode, degraded: this.state.degraded });
      this.state.furthestPathIndex = lastIdx;
      this.state.furthestTimeInLast = initT;
      this.state.currentTime = initT;
      const av2 = this._ensureAv2();
      av2.mode = 'normal';
      av2.detailIdx = null;
      av2.snappedBranchId = null;
      av2.domSig = '';
      this._syncAvsRootClasses();
      this._renderAll();
      if (!silent && PRESET_META[preset]) {
        this.showToast(`${PRESET_META[preset].name}：${PRESET_META[preset].desc}`);
      }
    }

    setTemplateMode(mode) {
      const avs = this._ensureAvs();
      avs.templateMode = mode === 'linear' ? 'linear' : 'tiered';
      avs.activeClusterId = null;
      this._av2Render(null, null, true);
      this.showToast(
        avs.templateMode === 'linear'
          ? '已切回「改造前·纯线性比例(1:60)」：长按进度条观察短段被压扁对比'
          : '已启用「三档定量容器模板(S:M:L = 1:2:3.5)」：短段保底、长段不霸屏'
      );
    }

    setClusteringEnabled(flag) {
      const avs = this._ensureAvs();
      avs.clusteringEnabled = Boolean(flag);
      if (!avs.clusteringEnabled) avs.activeClusterId = null;
      this._av2Render(null, null, true);
      this.showToast(
        avs.clusteringEnabled
          ? '已开启「密集圆点聚合 + 近场自动展开」'
          : '已关闭聚簇：长按进度条可对比原始密集圆点拥挤效果'
      );
    }

    setTierColors(flag) {
      const avs = this._ensureAvs();
      avs.tierColors = Boolean(flag);
      this._syncAvsRootClasses();
      this._av2Render(null, null, false);
      this.showToast(avs.tierColors ? '档位色标已开：青=S档(≤45s) · 黄=M档 · 红=L档(>180s)' : '已恢复正式视觉红白配色');
    }

    setImmersiveMode(immersive) {
      if (immersive) {
        this._clearTransientOverlays();
        this.state.paused = false;
        this.state.controlsVisible = false;
        this.state.scrubbing = false;
        if (this._timers?.controls) clearTimeout(this._timers.controls);
        this._syncClasses();
        this._av2Render(null, null, false);
      } else {
        this.state.controlsVisible = true;
        this._syncClasses();
        this._av2Render(null, null, false);
        if (this._timers?.controls) clearTimeout(this._timers.controls);
        // Keep red axis awake for inspection until user taps video or switches to immersive
      }
    }

    setTreeBranchCount(count, openDrawer = true) {
      const avs = this._ensureAvs();
      avs.treeBranchOverride = count ? Number(count) : null;
      if (avs.treeRecenterRaf) cancelAnimationFrame(avs.treeRecenterRaf);
      if (openDrawer) {
        this.openTreeDrawer();
      } else if (this.state.treeOpen) {
        this._renderTreeDrawer();
        requestAnimationFrame(() => this._scrollTreeToCurrent(true));
      }
    }

    /* ========== DYNAMIC VIEWPORT-ENVELOPE STORY TREE (NO ZOOM, AUTO-NARROW + SOFT RECENTER) ========== */
    _getAvsTreeEnvelope() {
      const avs = this._ensureAvs();
      const vp = this.el?.treeViewport;
      const dim = avs.treeLastDim || { w: 402, h: 552, maxCols: 2, is2D: false };
      if (!vp || !avs.treeRows || !avs.treeRows.length) {
        return {
          minL: 0, maxL: Math.max(0, (dim.w || 402) - (vp?.clientWidth || 402)),
          minT: 0, maxT: Math.max(0, (dim.h || 552) - (vp?.clientHeight || 552)),
          visSpan: this.state.mode === 'portrait' ? (vp?.clientWidth || 402) : (vp?.clientHeight || 236),
          visCols: dim.maxCols || 2,
          canCrossPan: Boolean(dim.is2D)
        };
      }

      const isPort = this.state.mode === 'portrait';
      const vpW = vp.clientWidth || 402;
      const vpH = vp.clientHeight || (isPort ? 552 : 236);
      const scrollPos = isPort ? vp.scrollTop : vp.scrollLeft;
      const vpPrimary = isPort ? vpH : vpW;
      const buffer = isPort ? 52 : 64; // ~half-row / column buffer before narrowing

      let maxHalf = (isPort ? vpW : vpH) / 2;
      let visCols = 1;
      for (const r of avs.treeRows) {
        if (r.end >= scrollPos - buffer && r.start <= scrollPos + vpPrimary + buffer) {
          if (r.halfSpan > maxHalf) maxHalf = r.halfSpan;
          if (r.cols > visCols) visCols = r.cols;
        }
      }

      if (isPort) {
        const totalW = dim.w;
        const spine = avs.treeSpine || totalW / 2;
        const rawMinL = Math.round(spine - maxHalf);
        const rawMaxL = Math.round(spine + maxHalf - vpW);
        const minL = Math.max(0, Math.min(Math.max(0, totalW - vpW), rawMinL));
        const maxL = Math.max(minL, Math.min(Math.max(0, totalW - vpW), rawMaxL));
        return {
          minL, maxL,
          minT: 0, maxT: Math.max(0, dim.h - vpH),
          visSpan: Math.round(maxHalf * 2),
          visCols,
          canCrossPan: (maxL - minL) > 2
        };
      } else {
        const totalH = dim.h;
        const spine = avs.treeSpine || totalH / 2;
        const rawMinT = Math.round(spine - maxHalf);
        const rawMaxT = Math.round(spine + maxHalf - vpH);
        const minT = Math.max(0, Math.min(Math.max(0, totalH - vpH), rawMinT));
        const maxT = Math.max(minT, Math.min(Math.max(0, totalH - vpH), rawMaxT));
        return {
          minL: 0, maxL: Math.max(0, dim.w - vpW),
          minT, maxT,
          visSpan: Math.round(maxHalf * 2),
          visCols,
          canCrossPan: (maxT - minT) > 2
        };
      }
    }

    _animateAvsTreeRecenter(targetL, targetT, durationMs = 260) {
      const avs = this._ensureAvs();
      const vp = this.el?.treeViewport;
      if (!vp) return;
      if (avs.treeRecenterRaf) cancelAnimationFrame(avs.treeRecenterRaf);

      const startL = vp.scrollLeft;
      const startT = vp.scrollTop;
      const dL = targetL - startL;
      const dT = targetT - startT;
      if (Math.abs(dL) < 1 && Math.abs(dT) < 1) return;

      const t0 = performance.now();
      const step = (now) => {
        if (avs.treeIsDragging) {
          avs.treeRecenterRaf = null;
          return;
        }
        const p = Math.min(1, (now - t0) / durationMs);
        const ease = 1 - Math.pow(1 - p, 3); // 260ms ease-out
        if (Math.abs(dL) >= 1) vp.scrollLeft = startL + dL * ease;
        if (Math.abs(dT) >= 1) vp.scrollTop = startT + dT * ease;
        if (p < 1) {
          avs.treeRecenterRaf = requestAnimationFrame(step);
        } else {
          avs.treeRecenterRaf = null;
          this._updateAvsTreeMetaBadge();
        }
      };
      avs.treeRecenterRaf = requestAnimationFrame(step);
    }

    _enforceAvsTreeDynamicEnvelope(immediate = false) {
      const avs = this._ensureAvs();
      const vp = this.el?.treeViewport;
      if (!vp || !this.state.treeOpen || !avs.treeBranchOverride) return;
      const env = this._getAvsTreeEnvelope();
      const isPort = this.state.mode === 'portrait';

      vp.classList.toggle('is-2d-pan', env.canCrossPan || !isPort);
      vp.classList.toggle('is-1d-lock', isPort && !env.canCrossPan);

      this._updateAvsTreeMetaBadge(env);

      if (avs.treeIsDragging) return;
      if (isPort) {
        const clampedL = Math.max(env.minL, Math.min(env.maxL, vp.scrollLeft));
        if (Math.abs(clampedL - vp.scrollLeft) > 1.5) {
          if (immediate) vp.scrollLeft = clampedL;
          else this._animateAvsTreeRecenter(clampedL, vp.scrollTop, 260);
        }
      } else {
        const clampedT = Math.max(env.minT, Math.min(env.maxT, vp.scrollTop));
        if (Math.abs(clampedT - vp.scrollTop) > 1.5) {
          if (immediate) vp.scrollTop = clampedT;
          else this._animateAvsTreeRecenter(vp.scrollLeft, clampedT, 260);
        }
      }
    }

    _updateAvsTreeMetaBadge(envOpt) {
      const avs = this._ensureAvs();
      if (!avs.treeMetaEl) return;
      const dim = avs.treeLastDim || { w: 402, h: 552, maxCols: 2, is2D: false };
      const env = envOpt || this._getAvsTreeEnvelope();
      const isPort = this.state.mode === 'portrait';
      const dEl = avs.treeMetaEl.querySelector('[data-tree-dim]');
      const isNarrowed = Boolean(avs.treeBranchOverride && avs.treeBranchOverride >= 5 && !env.canCrossPan);

      if (dEl) {
        if (!avs.treeBranchOverride) {
          dEl.textContent = `常规剧情 · ${dim.w}×${dim.h}pt`;
        } else if (isPort) {
          if (env.canCrossPan) {
            dEl.textContent = `当前视口 ${env.visCols}分支 · 动态宽 ${env.visSpan}pt · 双轴拖`;
          } else if (avs.treeBranchOverride >= 5) {
            dEl.textContent = `当前视口 ${env.visCols}分支 · 已收窄 ${env.visSpan}pt · 锁横滑`;
          } else {
            dEl.textContent = `当前视口 ${env.visCols}分支 · 单屏 ${env.visSpan}pt · 锁横滑`;
          }
        } else {
          if (env.canCrossPan) {
            dEl.textContent = `当前视口 ${env.visCols}分支 · 动态高 ${env.visSpan}pt · 双轴拖`;
          } else {
            dEl.textContent = `当前视口 ${env.visCols}分支 · 已收窄高 ${env.visSpan}pt · 锁纵滑`;
          }
        }
      }
      avs.treeMetaEl.classList.toggle('is-narrowed', isNarrowed);
      avs.treeMetaEl.classList.toggle('is-show', Boolean(this.state.treeOpen && avs.treeBranchOverride));
    }

    _mountAvsTreeCanvasTools() {
      const avs = this._ensureAvs();
      if (!this.el?.treeDrawer || !this.el?.treeViewport) return;

      if (!avs.treeMetaEl) {
        const meta = document.createElement('div');
        meta.className = 'avs-tree-meta-bar';
        meta.innerHTML = `<span data-tree-dim>当前视口 4分支 · 402pt</span>`;
        this.el.treeDrawer.appendChild(meta);
        avs.treeMetaEl = meta;
      }

      if (!avs.treeEdgeEl) {
        const glow = document.createElement('div');
        glow.className = 'avs-tree-edge-glow';
        this.el.treeDrawer.appendChild(glow);
        avs.treeEdgeEl = glow;
      }

      // Bind 2D drag-to-pan + dynamic viewport envelope + 4-way edge glow (ZERO zoom!)
      if (!this._avsTreeBound) {
        this._avsTreeBound = true;
        const vp = this.el.treeViewport;
        let pan = null;
        let glowTimer = null;

        const flashEdge = (side) => {
          if (!avs.treeEdgeEl) return;
          avs.treeEdgeEl.className = `avs-tree-edge-glow is-${side}`;
          clearTimeout(glowTimer);
          glowTimer = setTimeout(() => {
            if (avs.treeEdgeEl) avs.treeEdgeEl.className = 'avs-tree-edge-glow';
          }, 240);
        };

        vp.addEventListener('pointerdown', (e) => {
          if (e.button !== undefined && e.button !== 0) return;
          if (avs.treeRecenterRaf) {
            cancelAnimationFrame(avs.treeRecenterRaf);
            avs.treeRecenterRaf = null;
          }
          const sc = this._getVisualScale ? this._getVisualScale() : { x: 1, y: 1 };
          pan = {
            id: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            scrollL: vp.scrollLeft,
            scrollT: vp.scrollTop,
            sx: Math.max(0.2, sc.x),
            sy: Math.max(0.2, sc.y),
            moved: false
          };
          avs.treeIsDragging = true;
        });

        vp.addEventListener('pointermove', (e) => {
          if (!pan || e.pointerId !== pan.id) return;
          const dx = (e.clientX - pan.startX) / pan.sx;
          const dy = (e.clientY - pan.startY) / pan.sy;
          if (!pan.moved && Math.hypot(dx, dy) > 5) {
            pan.moved = true;
            vp.classList.add('is-panning');
            try { vp.setPointerCapture(e.pointerId); } catch (_) {}
          }
          if (!pan.moved) return;

          const isPort = this.state.mode === 'portrait';
          const env = this._getAvsTreeEnvelope();
          const nextL = pan.scrollL - dx;
          const nextT = pan.scrollT - dy;

          if (isPort) {
            // Vertical scroll along full dynamic height
            vp.scrollTop = Math.max(env.minT, Math.min(env.maxT, nextT));
            if (nextT < env.minT - 10) flashEdge('top');
            else if (nextT > env.maxT + 10) flashEdge('bottom');

            // Horizontal pan constrained to live dynamic envelope (NEVER snaps mid-drag!)
            if (env.canCrossPan) {
              vp.scrollLeft = Math.max(env.minL, Math.min(env.maxL, nextL));
              if (nextL < env.minL - 10) flashEdge('left');
              else if (nextL > env.maxL + 10) flashEdge('right');
            } else {
              // In narrow 1~2 branch zone: lock horizontal drift and show soft edge glow if pushed horizontally
              if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 12) {
                flashEdge(dx > 0 ? 'left' : 'right');
              }
            }
          } else {
            // Landscape: horizontal scroll along full episode width, vertical dynamically narrowed!
            vp.scrollLeft = Math.max(env.minL, Math.min(env.maxL, nextL));
            if (nextL < env.minL - 10) flashEdge('left');
            else if (nextL > env.maxL + 10) flashEdge('right');

            if (env.canCrossPan) {
              vp.scrollTop = Math.max(env.minT, Math.min(env.maxT, nextT));
              if (nextT < env.minT - 10) flashEdge('top');
              else if (nextT > env.maxT + 10) flashEdge('bottom');
            } else if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 12) {
              flashEdge(dy > 0 ? 'top' : 'bottom');
            }
          }

          this._updateAvsTreeMetaBadge();
        });

        const endPan = (e) => {
          if (!pan || e.pointerId !== pan.id) return;
          const wasMoved = pan.moved;
          pan = null;
          avs.treeIsDragging = false;
          vp.classList.remove('is-panning');
          try { vp.releasePointerCapture(e.pointerId); } catch (_) {}
          if (wasMoved) {
            vp.dataset.justPannedAt = String(Date.now());
          }
          // Smooth 260ms soft-recenter if user scrolled from wide section into narrow 1~2 branch section
          this._enforceAvsTreeDynamicEnvelope(false);
        };
        vp.addEventListener('pointerup', endPan);
        vp.addEventListener('pointercancel', endPan);

        // Native wheel / touch-momentum scroll listener: live-update badge & recenter softly after settle
        vp.addEventListener('scroll', () => {
          if (!this.state.treeOpen || !avs.treeBranchOverride) return;
          const env = this._getAvsTreeEnvelope();
          const isPort = this.state.mode === 'portrait';
          // Hard-clamp immediately only when already seated inside narrow region so wheel/touch can't drift into void
          if (!avs.treeIsDragging && !avs.treeRecenterRaf) {
            if (isPort && !env.canCrossPan && Math.abs(vp.scrollLeft - env.minL) > 2 && Math.abs(vp.scrollLeft - env.minL) < 22) {
              vp.scrollLeft = env.minL;
            }
          }
          this._updateAvsTreeMetaBadge(env);
          clearTimeout(avs.treeScrollTimer);
          avs.treeScrollTimer = setTimeout(() => {
            if (!avs.treeIsDragging) this._enforceAvsTreeDynamicEnvelope(false);
          }, 110);
        }, { passive: true });
      }
    }

    /* Build clean non-crossing N-branch Ch1 + Narrow 1~2 branch Ch2 & Ch3 showcase graph! */
    _buildWideTreeShowcase(N, isPortrait) {
      const baseThumbs = [
        window.TM_ASSETS.cgLampPortrait,
        window.TM_ASSETS.cgShadowPortrait,
        window.TM_ASSETS.coverMetro,
        window.TM_ASSETS.coverQuarry
      ];
      const midCount = N <= 2 ? 1 : (N <= 4 ? 2 : (N <= 6 ? 3 : 4));
      const nodes = [];
      const edges = [];

      const rootId = 'wt_root';
      nodes.push({ id: rootId, tier: 0, idx: 0, title: '关键分岔点', thumb: baseThumbs[0], state: 'explored', parentId: null });

      // Symmetric branch distribution around center spine X = 0!
      // 4->[2,2], 5->[2,1,2], 6->[2,2,2], 8->[2,2,2,2], 10->[2,3,3,2], 12->[3,3,3,3]
      let perMid;
      if (N === 5) perMid = [2, 1, 2];
      else if (N === 10) perMid = [2, 3, 3, 2];
      else {
        perMid = new Array(midCount).fill(Math.floor(N / midCount));
        for (let i = 0; i < N % midCount; i++) perMid[i]++;
      }

      const activeMid = Math.floor((midCount - 1) / 2);
      const centerLeafTarget = Math.floor((N - 1) / 2);
      let activeLeafId = null;
      let leafCursor = 0;

      for (let m = 0; m < midCount; m++) {
        const midId = `wt_m_${m}`;
        const isMidActive = m === activeMid;
        const isMidLocked = midCount >= 4 && m === midCount - 1;
        nodes.push({
          id: midId,
          tier: 1,
          idx: m,
          title: `选项 ${m + 1}`,
          thumb: baseThumbs[(m + 1) % baseThumbs.length],
          state: isMidActive ? 'active' : (isMidLocked ? 'locked' : 'explored'),
          parentId: rootId,
          childSpan: [leafCursor, leafCursor + perMid[m] - 1]
        });
        edges.push({ from: rootId, to: midId, style: isMidActive ? 'active' : (isMidLocked ? 'locked' : 'explored') });

        for (let k = 0; k < perMid[m]; k++) {
          const li = leafCursor++;
          const leafId = `wt_l_${li}`;
          const isLeafActive = li === centerLeafTarget || (isMidActive && perMid[m] === 1);
          const isLeafLocked = isMidLocked || (!isLeafActive && li % 3 === 1);
          if (isLeafActive) activeLeafId = leafId;
          const letter = String.fromCharCode(65 + k);
          nodes.push({
            id: leafId,
            tier: 2,
            idx: li,
            title: isLeafActive ? `当前 ${m + 1}-${letter}` : `支线 ${m + 1}-${letter}`,
            thumb: baseThumbs[(li + 2) % baseThumbs.length],
            state: isLeafActive ? 'playing' : (isLeafLocked ? 'locked' : 'explored'),
            parentId: midId
          });
          edges.push({ from: midId, to: leafId, style: isLeafActive ? 'active' : (isLeafLocked ? 'locked' : 'explored') });
        }
      }

      // Tier 3: Ch1 converged spine node (center X = 0)
      const ch1EndId = 'wt_next';
      nodes.push({ id: ch1EndId, tier: 3, idx: 0, title: '汇入主线', thumb: baseThumbs[2], state: 'explored', parentId: activeLeafId });
      edges.push({ from: activeLeafId, to: ch1EndId, style: 'active' });

      // Ch2 (Narrow 2-branch -> 1-branch) & Ch3 (Narrow 2-branch -> 1-branch) to prove dynamic narrowing!
      nodes.push({ id: 'wt_c2_a', tier: 4, idx: 0, title: '密室暗门', thumb: baseThumbs[0], state: 'explored', parentId: ch1EndId });
      nodes.push({ id: 'wt_c2_b', tier: 4, idx: 1, title: '窃听走廊', thumb: baseThumbs[1], state: 'locked', parentId: ch1EndId });
      edges.push({ from: ch1EndId, to: 'wt_c2_a', style: 'active' });
      edges.push({ from: ch1EndId, to: 'wt_c2_b', style: 'locked' });

      nodes.push({ id: 'wt_c2_m', tier: 5, idx: 0, title: '密信线索', thumb: baseThumbs[3], state: 'explored', parentId: 'wt_c2_a' });
      edges.push({ from: 'wt_c2_a', to: 'wt_c2_m', style: 'active' });

      nodes.push({ id: 'wt_c3_a', tier: 6, idx: 0, title: '夜雨追击', thumb: baseThumbs[1], state: 'explored', parentId: 'wt_c2_m' });
      nodes.push({ id: 'wt_c3_b', tier: 6, idx: 1, title: '暗巷脱身', thumb: baseThumbs[2], state: 'explored', parentId: 'wt_c2_m' });
      edges.push({ from: 'wt_c2_m', to: 'wt_c3_a', style: 'active' });
      edges.push({ from: 'wt_c2_m', to: 'wt_c3_b', style: 'explored' });

      nodes.push({ id: 'wt_c3_end', tier: 7, idx: 0, title: '黎明对峙', thumb: baseThumbs[0], state: 'explored', parentId: 'wt_c3_a' });
      edges.push({ from: 'wt_c3_a', to: 'wt_c3_end', style: 'active' });

      return { nodes, edges, activeLeafId, N, midCount };
    }

    _renderPortraitTree() {
      const avs = this._ensureAvs();
      this._mountAvsTreeCanvasTools();
      const N = avs.treeBranchOverride;

      // Default episode tree if no branch-width override selected
      if (!N) {
        super._renderPortraitTree();
        const vp = this.el.treeViewport;
        const vpW = Math.max(320, vp.clientWidth || 402);
        const vpH = Math.max(420, vp.clientHeight || 552);
        vp.classList.add('is-1d-lock');
        vp.classList.remove('is-2d-pan');
        this.el.treeCanvas.style.transform = '';
        this.el.treeCanvas.style.marginRight = '';
        this.el.treeCanvas.style.marginBottom = '';
        avs.treeRows = [];
        avs.treeLastDim = {
          w: parseInt(this.el.treeCanvas.style.width, 10) || vpW,
          h: Math.max(vpH, parseInt(this.el.treeCanvas.style.height, 10) || vpH),
          maxCols: 2,
          is2D: false
        };
        this._updateAvsTreeMetaBadge();
        return;
      }

      // Tailored Dynamic-Envelope Portrait Layout:
      // Global spine X = W / 2; Ch1 has N wide branches (92*N+32), Ch2 & Ch3 have narrow 1~2 branches (402pt)!
      const vp = this.el.treeViewport;
      const vpW = Math.max(360, vp.clientWidth || 402);
      const vpH = Math.max(460, vp.clientHeight || 552);
      const cardW = 76;
      const cardH = 72;
      const gapX = N >= 4 ? 16 : 22;
      const padX = N === 4 ? Math.max(18, Math.floor((vpW - (4 * cardW + 3 * gapX)) / 2)) : 24;
      const gapY = 46;
      const W = N <= 4 ? vpW : Math.max(vpW, N * cardW + (N - 1) * gapX + padX * 2);
      const spineX = Math.round(W / 2);

      const graph = this._buildWideTreeShowcase(N, true);
      const positions = {};
      const rowY = [
        108, // Tier 0: Ch1 root (1)
        226, // Tier 1: Ch1 mid (2~4)
        344, // Tier 2: Ch1 N-branches (WIDE!)
        462, // Tier 3: Ch1 converge (1)
        646, // Tier 4: Ch2 narrow 2-branch
        764, // Tier 5: Ch2 narrow 1-branch
        948, // Tier 6: Ch3 narrow 2-branch
        1066 // Tier 7: Ch3 narrow 1-branch
      ];

      // Position Tier 2 (N leaves) symmetric around global spineX
      const leavesTotalW = N * cardW + (N - 1) * gapX;
      const leafStartX = Math.round(spineX - leavesTotalW / 2);
      const leafXs = [];
      graph.nodes.filter(n => n.tier === 2).forEach((n, i) => {
        const x = leafStartX + i * (cardW + gapX);
        leafXs[i] = x;
        positions[n.id] = { x, y: rowY[2], w: cardW, h: cardH, node: n };
      });

      // Position Tier 1 (midCount parents) centered directly above their children span
      let midMinX = Infinity, midMaxX = -Infinity;
      graph.nodes.filter(n => n.tier === 1).forEach((n) => {
        const [c0, c1] = n.childSpan;
        const midCenter = ((leafXs[c0] + cardW / 2) + (leafXs[c1] + cardW / 2)) / 2;
        const x = Math.round(midCenter - cardW / 2);
        midMinX = Math.min(midMinX, x);
        midMaxX = Math.max(midMaxX, x + cardW);
        positions[n.id] = { x, y: rowY[1], w: cardW, h: cardH, node: n };
      });

      // Position Tier 0 (root) & Tier 3 (converged main spine) on center spineX
      const rootNode = graph.nodes.find(n => n.tier === 0);
      positions[rootNode.id] = { x: Math.round(spineX - cardW / 2), y: rowY[0], w: cardW, h: cardH, node: rootNode };

      const ch1End = graph.nodes.find(n => n.tier === 3);
      positions[ch1End.id] = { x: Math.round(spineX - cardW / 2), y: rowY[3], w: cardW, h: cardH, node: ch1End };

      // Position Ch2 & Ch3 narrow rows (1~2 cards centered on global spineX -> 402pt!)
      const narrowGap = 32;
      const pairL = Math.round(spineX - (cardW * 2 + narrowGap) / 2);
      const pairR = pairL + cardW + narrowGap;
      positions['wt_c2_a'] = { x: pairL, y: rowY[4], w: cardW, h: cardH, node: graph.nodes.find(n => n.id === 'wt_c2_a') };
      positions['wt_c2_b'] = { x: pairR, y: rowY[4], w: cardW, h: cardH, node: graph.nodes.find(n => n.id === 'wt_c2_b') };
      positions['wt_c2_m'] = { x: Math.round(spineX - cardW / 2), y: rowY[5], w: cardW, h: cardH, node: graph.nodes.find(n => n.id === 'wt_c2_m') };
      positions['wt_c3_a'] = { x: pairL, y: rowY[6], w: cardW, h: cardH, node: graph.nodes.find(n => n.id === 'wt_c3_a') };
      positions['wt_c3_b'] = { x: pairR, y: rowY[6], w: cardW, h: cardH, node: graph.nodes.find(n => n.id === 'wt_c3_b') };
      positions['wt_c3_end'] = { x: Math.round(spineX - cardW / 2), y: rowY[7], w: cardW, h: cardH, node: graph.nodes.find(n => n.id === 'wt_c3_end') };

      const totalH = Math.max(vpH, rowY[7] + cardH + 72);
      this._chapterOffsets = { sch1: 24, sch2: 564, sch3: 866 };
      this._nodePositions = positions;
      this._avsActiveTreeNodeId = graph.activeLeafId;

      // Record per-row dynamic half-spans so scrolling into Ch2/Ch3 narrows envelope back to 402pt!
      const narrowHalf = vpW / 2;
      const midHalf = Math.max(narrowHalf, Math.max(spineX - (midMinX - padX), (midMaxX + padX) - spineX));
      const wideHalf = Math.max(narrowHalf, W / 2);
      avs.treeSpine = spineX;
      avs.treeRows = [
        { start: rowY[0], end: rowY[0] + cardH, halfSpan: narrowHalf, cols: 1 },
        { start: rowY[1], end: rowY[1] + cardH, halfSpan: midHalf, cols: graph.midCount },
        { start: rowY[2], end: rowY[2] + cardH, halfSpan: wideHalf, cols: N },
        { start: rowY[3], end: rowY[3] + cardH, halfSpan: narrowHalf, cols: 1 },
        { start: rowY[4], end: rowY[4] + cardH, halfSpan: narrowHalf, cols: 2 },
        { start: rowY[5], end: rowY[5] + cardH, halfSpan: narrowHalf, cols: 1 },
        { start: rowY[6], end: rowY[6] + cardH, halfSpan: narrowHalf, cols: 2 },
        { start: rowY[7], end: rowY[7] + cardH, halfSpan: narrowHalf, cols: 1 }
      ];

      const prio = { locked: 1, explored: 2, active: 3 };
      const svgPaths = [...graph.edges].sort((a, b) => prio[a.style] - prio[b.style]).map((e) => {
        const fp = positions[e.from];
        const tp = positions[e.to];
        if (!fp || !tp) return '';
        const x1 = fp.x + fp.w / 2;
        const y1 = fp.y + fp.h;
        const x2 = tp.x + tp.w / 2;
        const y2 = tp.y;
        const midY = (y1 + y2) / 2;
        const stroke = e.style === 'active' ? '#ff2525' : (e.style === 'explored' ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.3)');
        const dash = e.style === 'locked' ? 'stroke-dasharray="4 4"' : '';
        const d = Math.abs(x1 - x2) < 2
          ? `M ${x1} ${y1} L ${x2} ${y2}`
          : `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`;
        return `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="2" ${dash} stroke-linecap="round" />`;
      }).join('');

      const A = window.TM_ASSETS;
      const nodesHtml = Object.values(positions).map(({ x, y, node }) => {
        if (node.state === 'locked') {
          return `
            <div class="tp-tree-node is-locked" data-tree-node="${node.id}" style="left:${x}px;top:${y}px">
              <img class="tp-tn-lock-icon" src="${A.lockNodeIcon}" alt="" />
              <div class="tp-tn-lock-text">待解锁</div>
            </div>
          `;
        }
        const isPlay = node.state === 'playing';
        const headHtml = isPlay ? `<span>播放中</span><img src="${A.equalizerIcon}" alt="" />` : `<span>已看</span>`;
        return `
          <div class="tp-tree-node ${isPlay ? 'is-playing' : ''}" data-tree-node="${node.id}" style="left:${x}px;top:${y}px">
            <img class="tp-tn-img" src="${node.thumb}" alt="" />
            <div class="tp-tn-head">${headHtml}</div>
            <div class="tp-tn-foot">${node.title}</div>
          </div>
        `;
      }).join('');

      const bannersHtml = `
        <div class="tp-tree-chap-banner" style="left:${spineX}px;top:38px;transform:translateX(-50%)">
          <div class="tp-tree-chap-num">第 1 章 · ${N} 分支宽区（${W}pt）</div>
          <div class="tp-tree-chap-name">神秘邀请 · 向下滑体验动态收窄</div>
        </div>
        <div class="tp-tree-chap-banner" style="left:${spineX}px;top:580px;transform:translateX(-50%)">
          <div class="tp-tree-chap-num">第 2 章 · 1~2 分支窄区（收窄回 402pt）</div>
          <div class="tp-tree-chap-name">密室真相 · 零左右黑空洞</div>
        </div>
        <div class="tp-tree-chap-banner" style="left:${spineX}px;top:882px;transform:translateX(-50%)">
          <div class="tp-tree-chap-num">第 3 章 · 1~2 分支窄区（锁定横滑）</div>
          <div class="tp-tree-chap-name">暗夜突围</div>
        </div>
      `;

      this.el.treeCanvas.style.transform = '';
      this.el.treeCanvas.style.marginRight = '';
      this.el.treeCanvas.style.marginBottom = '';
      this.el.treeCanvas.style.width = `${W}px`;
      this.el.treeCanvas.style.height = `${totalH}px`;
      this.el.treeCanvas.innerHTML = `
        <svg class="tp-tree-svg" width="${W}" height="${totalH}">${svgPaths}</svg>
        ${bannersHtml}
        ${nodesHtml}
      `;
      this.el.treeMoreBottom.classList.remove('is-show');
      this.el.treeMoreTop.classList.remove('is-show');

      this.el.treeCanvas.querySelectorAll('[data-tree-node]').forEach((card) => {
        card.addEventListener('click', (e) => {
          e.stopPropagation();
          if (Date.now() - Number(vp.dataset.justPannedAt || 0) < 180) return;
          if (card.classList.contains('is-locked')) {
            card.classList.remove('is-shaking');
            void card.offsetWidth;
            card.classList.add('is-shaking');
            this.showToast('待解锁支线，需先探索前置分支');
            return;
          }
          const nid = card.dataset.treeNode;
          const n = positions[nid]?.node;
          if (n) this.showToast(`已定位至「${n.title}」`);
        });
      });

      avs.treeLastDim = { w: W, h: totalH, maxCols: N, is2D: W > vpW + 2 };
      this._enforceAvsTreeDynamicEnvelope(true);
    }

    _renderLandscapeTree() {
      const avs = this._ensureAvs();
      this._mountAvsTreeCanvasTools();
      const N = avs.treeBranchOverride;

      if (!N) {
        super._renderLandscapeTree();
        const vp = this.el.treeViewport;
        vp.classList.add('is-2d-pan');
        vp.classList.remove('is-1d-lock');
        this.el.treeCanvas.style.transform = '';
        this.el.treeCanvas.style.marginRight = '';
        this.el.treeCanvas.style.marginBottom = '';
        avs.treeRows = [];
        avs.treeLastDim = {
          w: parseInt(this.el.treeCanvas.style.width, 10) || 920,
          h: parseInt(this.el.treeCanvas.style.height, 10) || 236,
          maxCols: 2,
          is2D: true
        };
        this._updateAvsTreeMetaBadge();
        return;
      }

      // Tailored Landscape Dynamic-Envelope Canvas:
      // Ch1 cols have N tall branches (80*N+34); Ch2 & Ch3 cols narrow back to 236pt!
      const vp = this.el.treeViewport;
      const vpW = Math.max(600, vp.clientWidth || 874);
      const vpH = Math.max(176, vp.clientHeight || 236);
      const cardW = 116;
      const cardH = 66;
      const colGap = 52;
      const rowGap = 14;
      const padY = 24;
      const H = Math.max(vpH, N * cardH + (N - 1) * rowGap + padY * 2);
      const spineY = Math.round(H / 2);

      const colX = [
        136, // Col 0: Ch1 root
        304, // Col 1: Ch1 mid
        472, // Col 2: Ch1 N-branches (TALL!)
        640, // Col 3: Ch1 converge
        848, // Col 4: Ch2 2-branch (NARROW!)
        1016, // Col 5: Ch2 1-branch
        1224, // Col 6: Ch3 2-branch
        1392  // Col 7: Ch3 1-branch
      ];
      const W = Math.max(vpW, colX[7] + cardW + 96);

      vp.classList.add('is-2d-pan');
      vp.classList.remove('is-1d-lock');

      const graph = this._buildWideTreeShowcase(N, false);
      const positions = {};
      const leavesTotalH = N * cardH + (N - 1) * rowGap;
      const leafStartY = Math.round(spineY - leavesTotalH / 2);
      const leafYs = [];

      graph.nodes.filter(n => n.tier === 2).forEach((n, i) => {
        const y = leafStartY + i * (cardH + rowGap);
        leafYs[i] = y;
        positions[n.id] = { x: colX[2], y, w: cardW, h: cardH, node: n };
      });
      let midMinY = Infinity, midMaxY = -Infinity;
      graph.nodes.filter(n => n.tier === 1).forEach((n) => {
        const [c0, c1] = n.childSpan;
        const midCenter = ((leafYs[c0] + cardH / 2) + (leafYs[c1] + cardH / 2)) / 2;
        const y = Math.round(midCenter - cardH / 2);
        midMinY = Math.min(midMinY, y);
        midMaxY = Math.max(midMaxY, y + cardH);
        positions[n.id] = { x: colX[1], y, w: cardW, h: cardH, node: n };
      });
      const rootNode = graph.nodes.find(n => n.tier === 0);
      positions[rootNode.id] = { x: colX[0], y: Math.round(spineY - cardH / 2), w: cardW, h: cardH, node: rootNode };
      const ch1End = graph.nodes.find(n => n.tier === 3);
      positions[ch1End.id] = { x: colX[3], y: Math.round(spineY - cardH / 2), w: cardW, h: cardH, node: ch1End };

      // Narrow Ch2 & Ch3 centered on spineY (fit cleanly in 236pt!)
      const pairGapY = 20;
      const pairT = Math.round(spineY - (cardH * 2 + pairGapY) / 2);
      const pairB = pairT + cardH + pairGapY;
      positions['wt_c2_a'] = { x: colX[4], y: pairT, w: cardW, h: cardH, node: graph.nodes.find(n => n.id === 'wt_c2_a') };
      positions['wt_c2_b'] = { x: colX[4], y: pairB, w: cardW, h: cardH, node: graph.nodes.find(n => n.id === 'wt_c2_b') };
      positions['wt_c2_m'] = { x: colX[5], y: Math.round(spineY - cardH / 2), w: cardW, h: cardH, node: graph.nodes.find(n => n.id === 'wt_c2_m') };
      positions['wt_c3_a'] = { x: colX[6], y: pairT, w: cardW, h: cardH, node: graph.nodes.find(n => n.id === 'wt_c3_a') };
      positions['wt_c3_b'] = { x: colX[6], y: pairB, w: cardW, h: cardH, node: graph.nodes.find(n => n.id === 'wt_c3_b') };
      positions['wt_c3_end'] = { x: colX[7], y: Math.round(spineY - cardH / 2), w: cardW, h: cardH, node: graph.nodes.find(n => n.id === 'wt_c3_end') };

      this._chapterOffsets = { sch1: 24, sch2: 780, sch3: 1150 };
      this._nodePositions = positions;
      this._avsActiveTreeNodeId = graph.activeLeafId;

      const narrowHalfY = vpH / 2;
      const midHalfY = Math.max(narrowHalfY, Math.max(spineY - (midMinY - padY), (midMaxY + padY) - spineY));
      const wideHalfY = Math.max(narrowHalfY, H / 2);
      avs.treeSpine = spineY;
      avs.treeRows = [
        { start: colX[0], end: colX[0] + cardW, halfSpan: narrowHalfY, cols: 1 },
        { start: colX[1], end: colX[1] + cardW, halfSpan: midHalfY, cols: graph.midCount },
        { start: colX[2], end: colX[2] + cardW, halfSpan: wideHalfY, cols: N },
        { start: colX[3], end: colX[3] + cardW, halfSpan: narrowHalfY, cols: 1 },
        { start: colX[4], end: colX[4] + cardW, halfSpan: narrowHalfY, cols: 2 },
        { start: colX[5], end: colX[5] + cardW, halfSpan: narrowHalfY, cols: 1 },
        { start: colX[6], end: colX[6] + cardW, halfSpan: narrowHalfY, cols: 2 },
        { start: colX[7], end: colX[7] + cardW, halfSpan: narrowHalfY, cols: 1 }
      ];

      const prio = { locked: 1, explored: 2, active: 3 };
      const svgPaths = [...graph.edges].sort((a, b) => prio[a.style] - prio[b.style]).map((e) => {
        const fp = positions[e.from];
        const tp = positions[e.to];
        if (!fp || !tp) return '';
        const x1 = fp.x + fp.w;
        const y1 = fp.y + fp.h / 2;
        const x2 = tp.x;
        const y2 = tp.y + tp.h / 2;
        const midX = (x1 + x2) / 2;
        const stroke = e.style === 'active' ? '#ff2525' : (e.style === 'explored' ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.3)');
        const dash = e.style === 'locked' ? 'stroke-dasharray="4 4"' : '';
        const d = Math.abs(y1 - y2) < 2
          ? `M ${x1} ${y1} L ${x2} ${y2}`
          : `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`;
        return `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="2" ${dash} stroke-linecap="round" />`;
      }).join('');

      const A = window.TM_ASSETS;
      const nodesHtml = Object.values(positions).map(({ x, y, node }) => {
        if (node.state === 'locked') {
          return `
            <div class="tp-tree-node is-locked" data-tree-node="${node.id}" style="left:${x}px;top:${y}px">
              <img class="tp-tn-lock-icon" src="${A.lockNodeIcon}" alt="" />
              <div class="tp-tn-lock-text">待解锁</div>
            </div>
          `;
        }
        const isPlay = node.state === 'playing';
        const headHtml = isPlay ? `<span>播放中</span><img src="${A.equalizerIcon}" alt="" />` : `<span>已看</span>`;
        return `
          <div class="tp-tree-node ${isPlay ? 'is-playing' : ''}" data-tree-node="${node.id}" style="left:${x}px;top:${y}px">
            <img class="tp-tn-img" src="${node.thumb}" alt="" />
            <div class="tp-tn-head">${headHtml}</div>
            <div class="tp-tn-foot">${node.title}</div>
          </div>
        `;
      }).join('');

      const bannerHtml = `
        <div class="tp-tree-chap-banner" style="left:68px;top:${Math.round(spineY - 22)}px;transform:translateX(-50%)">
          <div class="tp-tree-chap-num">第 1 章</div>
          <div class="tp-tree-chap-name">${N}分支(${H}pt)</div>
        </div>
        <div class="tp-tree-chap-banner" style="left:${colX[4] + 58}px;top:${Math.round(spineY - 102)}px;transform:translateX(-50%)">
          <div class="tp-tree-chap-num">第 2 章 · 收窄</div>
        </div>
      `;

      this.el.treeCanvas.style.transform = '';
      this.el.treeCanvas.style.marginRight = '';
      this.el.treeCanvas.style.marginBottom = '';
      this.el.treeCanvas.style.width = `${W}px`;
      this.el.treeCanvas.style.height = `${H}px`;
      this.el.treeCanvas.innerHTML = `
        <svg class="tp-tree-svg" width="${W}" height="${H}">${svgPaths}</svg>
        ${bannerHtml}
        ${nodesHtml}
      `;
      avs.treeLastDim = { w: W, h: H, maxCols: N, is2D: true };
      this._enforceAvsTreeDynamicEnvelope(true);
    }

    _scrollTreeToCurrent(smooth = true) {
      const avs = this._ensureAvs();
      if (avs.treeBranchOverride && this._avsActiveTreeNodeId && this._nodePositions?.[this._avsActiveTreeNodeId]) {
        const pos = this._nodePositions[this._avsActiveTreeNodeId];
        const vp = this.el.treeViewport;
        const isPort = this.state.mode === 'portrait';
        const spine = avs.treeSpine || (isPort ? (avs.treeLastDim.w / 2) : (avs.treeLastDim.h / 2));

        let targetLeft, targetTop;
        if (isPort) {
          // Default align dead-center on global spine X = 0 so header, root, and tree are perfectly centered!
          const spineLeft = Math.max(0, Math.round(spine - vp.clientWidth / 2));
          const nodeVisibleAtSpine = (pos.x >= spineLeft + 16) && (pos.x + pos.w <= spineLeft + vp.clientWidth - 16);
          targetLeft = nodeVisibleAtSpine ? spineLeft : Math.max(0, Math.round(pos.x + pos.w / 2 - vp.clientWidth / 2));
          const rawTop = Math.max(0, Math.round(pos.y + pos.h / 2 - vp.clientHeight / 2));
          targetTop = ((pos.y + pos.h + 24) <= vp.clientHeight) ? 0 : rawTop;
        } else {
          const spineTop = Math.max(0, Math.round(spine - vp.clientHeight / 2));
          const nodeVisibleAtSpine = (pos.y >= spineTop + 12) && (pos.y + pos.h <= spineTop + vp.clientHeight - 12);
          targetTop = nodeVisibleAtSpine ? spineTop : Math.max(0, Math.round(pos.y + pos.h / 2 - vp.clientHeight / 2));
          targetLeft = Math.max(0, Math.round(pos.x + pos.w / 2 - vp.clientWidth / 2));
        }

        vp.scrollTo({
          left: targetLeft,
          top: targetTop,
          behavior: smooth ? 'smooth' : 'auto'
        });
        setTimeout(() => this._enforceAvsTreeDynamicEnvelope(false), smooth ? 320 : 20);
        return;
      }
      super._scrollTreeToCurrent(smooth);
    }

    setMode(mode, opts = {}) {
      const avs = this._ensureAvs();
      const prevTree = this.state.treeOpen;
      const prevExpanded = this.state.expanded;
      const prevSettings = this.state.settingsOpen;
      const preserve = Boolean(opts.preserveDrawer);
      if (this.episode.orientation !== mode && window.TM_DATA) {
        const baseEp = mode === 'landscape' ? window.TM_DATA.LANDSCAPE_EPISODE : window.TM_DATA.PORTRAIT_EPISODE;
        const ep = buildSpecEpisode(baseEp, avs.preset);
        const lastIdx = ep.initialPath.length - 1;
        const lastDur = ep.nodes[ep.initialPath[lastIdx]]?.dur || 60;
        const initT = Math.max(4, Math.round(lastDur * (ep._specFrontierFrac || 0.68)));
        const av2 = this._ensureAv2();
        av2.mode = 'normal';
        av2.detailIdx = null;
        avs.expandedGroupRange = null;
        av2.snappedBranchId = null;
        av2.domSig = '';
        avs.activeClusterId = null;
        this.loadEpisode(ep, { mode, trialMode: this.state.trialMode, degraded: this.state.degraded });
        this.state.furthestPathIndex = lastIdx;
        this.state.furthestTimeInLast = initT;
        this.state.currentTime = initT;
        this._syncAvsRootClasses();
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

    /* ========== SPEC PARAMS (PORTRAIT vs LANDSCAPE) ========== */
    _specParams() {
      const isP = this.state.mode === 'portrait';
      return {
        isP,
        dMin: isP ? 16.5 : 22.5,  // Merge when hitting 14pt(P)/20pt(L) floor + 2pt gap (16pt / 22pt center-to-center)
        rIn: isP ? 24 : 32,
        rOut: isP ? 16 : 22,
        dExp: isP ? 14 : 18,
        snapR: isP ? 5.8 : 6.8,
        maxClusterDots: 6,
        fisheyeThreshold: 5
      };
    }

    /* ========== MODULE 2: 3-STAGE FIXED TEMPLATE + UNIFIED CONTAINER MERGE ALLOCATOR ========== */
    _specScaleGroupWidths(groups, budget, isPortrait) {
      const minFloor = isPortrait ? GLOBAL_MIN_P : GLOBAL_MIN_L;
      const baseW = groups.map((g) => {
        const bFull = isPortrait ? g.tier.pB : g.tier.lB;
        if (g.isFrontier) {
          const frac = Math.max(0, Math.min(1, g.watchedDur / Math.max(1, g.fullDur)));
          return Math.max(6, bFull * frac);
        }
        return bFull;
      });
      const minW = groups.map((g, i) => g.isFrontier ? Math.min(minFloor, baseW[i]) : minFloor);
      const weights = groups.map((g) => {
        const w = g.tier.w;
        return g.isFrontier ? w * Math.max(0.15, Math.min(1, g.watchedDur / Math.max(1, g.fullDur))) : w;
      });

      const widths = new Array(groups.length).fill(0);
      const locked = new Array(groups.length).fill(false);
      let remBudget = budget;
      let remW = weights.reduce((a, b) => a + b, 0);

      for (let iter = 0; iter < groups.length; iter++) {
        let changed = false;
        for (let i = 0; i < groups.length; i++) {
          if (locked[i]) continue;
          const ideal = remW > 0 ? (weights[i] / remW) * remBudget : minW[i];
          if (ideal < minW[i]) {
            widths[i] = minW[i];
            locked[i] = true;
            remBudget -= minW[i];
            remW -= weights[i];
            changed = true;
          } else if (ideal > baseW[i]) {
            widths[i] = baseW[i];
            locked[i] = true;
            remBudget -= baseW[i];
            remW -= weights[i];
            changed = true;
          }
        }
        if (!changed) break;
      }
      for (let i = 0; i < groups.length; i++) {
        if (!locked[i]) {
          const ideal = remW > 0 ? (weights[i] / remW) * remBudget : minW[i];
          widths[i] = Math.max(minW[i], Math.min(baseW[i], ideal));
        }
      }
      const totalNow = widths.reduce((a, b) => a + b, 0);
      if (totalNow > 0 && Math.abs(totalNow - budget) > 0.15) {
        const s = budget / totalNow;
        for (let i = 0; i < widths.length; i++) widths[i] *= s;
      }
      return widths;
    }

    _specAllocateOverviewGroups(segs, frontierX, isPortrait) {
      const avs = this._ensureAvs();
      const minFloor = isPortrait ? GLOBAL_MIN_P : GLOBAL_MIN_L;

      const makeUnit = (s, i) => ({
        gid: `g_${i}`,
        segIndices: [i],
        chapter: s.node?.chapter || 'ch0',
        crossChapter: false,
        fullDur: s.fullDur,
        watchedDur: s.watchedDur,
        startTime: s.startTime,
        endTime: s.endTime,
        isFrontier: s.isFrontier,
        tier: classifyTier(s.fullDur),
        mergedCount: 1
      });

      // Pure linear A/B comparison mode (1:60 before redesign, never merges)
      if (avs.templateMode === 'linear') {
        const groups = segs.map(makeUnit);
        const budget = Math.max(36, frontierX - Math.max(0, (groups.length - 1) * SEG_GAP));
        const totalDur = Math.max(0.5, segs.reduce((a, s) => a + s.watchedDur, 0));
        const rawW = segs.map(s => Math.max(2, (s.watchedDur / totalDur) * budget));
        const sumRaw = rawW.reduce((a, b) => a + b, 0);
        const widths = sumRaw > budget ? rawW.map(w => (w / sumRaw) * budget) : rawW;
        return { groups, widths, stage: 0, isOverflow: segs.length > 3, mergedGroupCount: 0 };
      }

      // 1 Fixed Template Width per Tier (S: 28/44, M: 56/88, L: 98/154)
      const unitGroups = segs.map(makeUnit);
      const baseW = unitGroups.map((g) => {
        const bFull = isPortrait ? g.tier.pB : g.tier.lB;
        if (g.isFrontier) {
          const frac = Math.max(0, Math.min(1, g.watchedDur / Math.max(1, g.fullDur)));
          return Math.max(6, bFull * frac);
        }
        return bFull;
      });
      const unitBudget = Math.max(36, frontierX - Math.max(0, (unitGroups.length - 1) * SEG_GAP));
      const sumBase = baseW.reduce((a, b) => a + b, 0);

      // STAGE 1: Under single screen (ΣB_i <= L_avail) -> exact single fixed template length!
      if (sumBase <= unitBudget + 0.5) {
        return { groups: unitGroups, widths: baseW, stage: 1, isOverflow: false, mergedGroupCount: 0 };
      }

      // STAGE 2: Overflow, but scaling all containers down to GLOBAL minFloor (14pt/20pt) fits on 1 screen!
      const unitMinSum = unitGroups.reduce((acc, g, i) => acc + (g.isFrontier ? Math.min(minFloor, baseW[i]) : minFloor), 0);
      if (unitMinSum <= unitBudget + 0.5) {
        const widths = this._specScaleGroupWidths(unitGroups, unitBudget, isPortrait);
        return { groups: unitGroups, widths, stage: 2, isOverflow: true, mergedGroupCount: 0 };
      }

      // STAGE 3: Too many segments even at global minFloor -> SAME-CHAPTER CONTAINER MERGING (symmetric to dot clustering!)
      const groups = unitGroups.slice();
      const canFit = () => {
        const gaps = Math.max(0, (groups.length - 1) * SEG_GAP);
        const minSum = groups.reduce((acc, g) => acc + (g.isFrontier ? Math.min(minFloor, Math.max(6, (isPortrait ? g.tier.pB : g.tier.lB) * (g.watchedDur / Math.max(1, g.fullDur)))) : minFloor), 0);
        return minSum + gaps <= frontierX + 0.25;
      };

      while (groups.length > 1 && !canFit()) {
        // Priority 3a: same-chapter non-frontier shortest pair -> 3b: same-chapter incl. frontier -> 3c: cross-chapter fallback
        let bestK = -1;
        let bestDur = Infinity;
        let bestPass = 99;

        for (let k = 0; k < groups.length - 1; k++) {
          const a = groups[k];
          const b = groups[k + 1];
          const sameCh = !a.crossChapter && !b.crossChapter && a.chapter === b.chapter;
          const touchesFrontier = a.isFrontier || b.isFrontier;
          const pass = sameCh ? (touchesFrontier ? 2 : 1) : 3;
          const combinedDur = a.fullDur + b.fullDur;
          if (pass < bestPass || (pass === bestPass && combinedDur < bestDur)) {
            bestPass = pass;
            bestDur = combinedDur;
            bestK = k;
          }
        }
        if (bestK < 0) break;
        const a = groups[bestK];
        const b = groups[bestK + 1];
        const mergedFull = a.fullDur + b.fullDur;
        const mergedWatched = a.watchedDur + b.watchedDur;
        const merged = {
          gid: a.gid,
          segIndices: a.segIndices.concat(b.segIndices),
          chapter: a.chapter,
          crossChapter: a.crossChapter || b.crossChapter || (a.chapter !== b.chapter),
          fullDur: mergedFull,
          watchedDur: mergedWatched,
          startTime: a.startTime,
          endTime: b.endTime,
          isFrontier: a.isFrontier || b.isFrontier,
          tier: classifyTier(mergedFull),
          mergedCount: a.segIndices.length + b.segIndices.length
        };
        groups.splice(bestK, 2, merged);
      }

      const finalBudget = Math.max(36, frontierX - Math.max(0, (groups.length - 1) * SEG_GAP));
      const widths = this._specScaleGroupWidths(groups, finalBudget, isPortrait);
      const mergedGroupCount = groups.filter(g => g.mergedCount > 1).length;
      return { groups, widths, stage: 3, isOverflow: true, mergedGroupCount };
    }

    /* ========== MODULE 1: O(N) GREEDY SAME-CHAPTER CLUSTERING ========== */
    _specBuildClusters(segs, baseWidths, dMin, maxClusterDots) {
      // Compute raw boundary x of every primary node
      const nodes = [];
      let cursor = 0;
      for (let i = 0; i < segs.length; i++) {
        if (i > 0) cursor += SEG_GAP;
        cursor += baseWidths[i];
        const s = segs[i];
        if (s.primaryNode) {
          nodes.push({
            idx: i,
            chapter: s.node?.chapter || 'ch0',
            kind: s.primaryNode.kind,
            branchId: s.primaryNode.branchId || null,
            gameId: s.primaryNode.gameId || null,
            x: cursor + SEG_GAP / 2,
            time: s.endTime
          });
        }
      }

      const clusters = [];
      let cur = null;
      for (const n of nodes) {
        // Only merge branch dots within the SAME chapter, distance < D_min, and cluster size < maxClusterDots!
        const canMerge = cur
          && n.kind === 'branch'
          && cur.members[0].kind === 'branch'
          && cur.chapter === n.chapter
          && cur.members.length < maxClusterDots
          && (n.x - cur.lastX) < dMin;

        if (canMerge) {
          cur.members.push(n);
          cur.lastX = n.x;
          cur.lastIdx = n.idx;
          cur.cx = (cur.firstX + cur.lastX) / 2;
        } else {
          cur = {
            id: `cl_${clusters.length}`,
            chapter: n.chapter,
            members: [n],
            firstIdx: n.idx,
            lastIdx: n.idx,
            firstX: n.x,
            lastX: n.x,
            cx: n.x
          };
          clusters.push(cur);
        }
      }

      return { nodes, clusters };
    }

    /* ========== MODULE 1: ZERO-OVERFLOW PROXIMITY EXPANSION ========== */
    _specApplyClusterExpansion(segs, baseWidths, cluster, cursorScreenX, frontierX, params) {
      const m = cluster.members.length;
      if (m < 2) return { widths: baseWidths.slice(), fisheyeFocusIdx: -1, fisheyeActive: false };

      const totalBase = baseWidths.reduce((a, b) => a + b, 0);
      const maxSpan = Math.min(frontierX * 0.40, Math.max(44, totalBase * 0.56));
      const useFisheye = m > params.fisheyeThreshold;

      // Determine focus member index inside cluster for 5-dot fish-eye wave
      let focusM = Math.floor(m / 2);
      if (useFisheye && cursorScreenX !== null) {
        let bestD = Infinity;
        for (let j = 0; j < m; j++) {
          const d = Math.abs(cursorScreenX - cluster.members[j].x);
          if (d < bestD) { bestD = d; focusM = j; }
        }
      }

      // Compute desired segment width sum for each inter-member interval (i_j .. i_{j+1}]
      const desiredIntervalSegSum = [];
      let totalDesiredSpan = 0;
      const intervalSegRanges = [];

      for (let j = 0; j < m - 1; j++) {
        const startSeg = cluster.members[j].idx + 1;
        const endSeg = cluster.members[j + 1].idx;
        const segCount = endSeg - startSeg + 1;
        intervalSegRanges.push({ startSeg, endSeg, segCount });

        let targetSpacing = params.dExp;
        if (useFisheye) {
          const distFromFocus = Math.abs((j + 0.5) - focusM);
          if (distFromFocus <= 1.55) targetSpacing = params.dExp;
          else if (distFromFocus <= 2.55) targetSpacing = params.isP ? 10 : 13;
          else targetSpacing = params.isP ? 5.5 : 7.5;
        }
        const needSegW = Math.max(4, targetSpacing - segCount * SEG_GAP);
        desiredIntervalSegSum.push(needSegW);
        totalDesiredSpan += targetSpacing;
      }

      // Cap total cluster expansion span at 40% of rail width (Spec!)
      if (totalDesiredSpan > maxSpan && totalDesiredSpan > 0) {
        const s = maxSpan / totalDesiredSpan;
        for (let j = 0; j < desiredIntervalSegSum.length; j++) {
          desiredIntervalSegSum[j] = Math.max(4, desiredIntervalSegSum[j] * s);
        }
      }

      // Compute base vs target inside cluster span
      const inClusterSet = new Set();
      const widths = baseWidths.slice();
      let deltaW = 0;

      intervalSegRanges.forEach((rng, j) => {
        let curSum = 0;
        for (let k = rng.startSeg; k <= rng.endSeg; k++) {
          inClusterSet.add(k);
          curSum += baseWidths[k];
        }
        const tgtSum = Math.max(curSum, desiredIntervalSegSum[j]);
        const add = tgtSum - curSum;
        if (add > 0.1) {
          deltaW += add;
          for (let k = rng.startSeg; k <= rng.endSeg; k++) {
            const frac = curSum > 0 ? baseWidths[k] / curSum : 1 / rng.segCount;
            widths[k] = tgtSum * frac;
          }
        }
      });

      // Absorb deltaW proportionally from non-focused LEFT & RIGHT segments so 0 and frontierX stay 100% LOCKED!
      if (deltaW > 0.1) {
        const outsideIndices = [];
        let outsideAvail = 0;
        const hardFloor = 2.5;
        for (let i = 0; i < segs.length; i++) {
          if (!inClusterSet.has(i)) {
            outsideIndices.push(i);
            outsideAvail += Math.max(0, widths[i] - hardFloor);
          }
        }
        if (outsideAvail > 0.1) {
          const shrinkRatio = Math.min(1, deltaW / outsideAvail);
          let actualShrunk = 0;
          outsideIndices.forEach((i) => {
            const avail = Math.max(0, widths[i] - hardFloor);
            const cut = avail * shrinkRatio;
            widths[i] -= cut;
            actualShrunk += cut;
          });
          // If outside couldn't absorb 100% of deltaW, scale cluster expansion down proportionally so totalBase is exact!
          if (actualShrunk < deltaW - 0.1) {
            const over = deltaW - actualShrunk;
            let cSum = 0;
            inClusterSet.forEach(i => { cSum += widths[i]; });
            if (cSum > over) {
              const fix = (cSum - over) / cSum;
              inClusterSet.forEach(i => { widths[i] *= fix; });
            }
          }
        }
      }

      // Final precision lock: sum(widths) === totalBase to 0.01px!
      const finalSum = widths.reduce((a, b) => a + b, 0);
      if (finalSum > 0 && Math.abs(finalSum - totalBase) > 0.05) {
        const fix = totalBase / finalSum;
        for (let i = 0; i < widths.length; i++) widths[i] *= fix;
      }

      return { widths, fisheyeFocusIdx: focusM, fisheyeActive: useFisheye };
    }

    /* ========== OVERRIDDEN LAYOUT ENGINE (UNIFIED MERGED CONTAINERS + CLUSTERED DOTS) ========== */
    _av2ComputeLayout(mode, detailIdx, vpW, segs, targetTotal, furthestTotal, customDetailOffset = null, anchorThumbScreenX = null) {
      const avs = this._ensureAvs();
      const params = this._specParams();
      const isPortrait = params.isP;
      const isTrialLocked = this.state.trialMode && !this.state.purchased;
      const safeVpW = Math.max(120, vpW || (isPortrait ? 362 : 820));
      const rightReserve = isTrialLocked ? (isPortrait ? 76 : 126) : 33;
      const frontierX = Math.max(80, safeVpW - rightReserve);

      // 1. Allocate base overview containers (Stage 1 fixed -> Stage 2 scale to 14/20pt -> Stage 3 same-chapter merge!)
      const alloc = this._specAllocateOverviewGroups(segs, frontierX, isPortrait);
      avs.lastAllocStage = alloc.stage;
      avs.lastMergedGroupCount = alloc.mergedGroupCount || 0;
      const isOverflow = alloc.isOverflow;

      // Expand alloc.groups into per-segment reference widths (for normal zero-jump & proximity un-merge math)
      const ovUnitWidths = new Array(segs.length).fill(0);
      alloc.groups.forEach((g, gi) => {
        const gw = alloc.widths[gi];
        const sumD = Math.max(0.5, g.segIndices.reduce((a, si) => a + segs[si].watchedDur, 0));
        g.segIndices.forEach((si) => {
          ovUnitWidths[si] = Math.max(2, gw * (segs[si].watchedDur / sumD));
        });
      });

      // Helper: map any timestamp to overview screen X (zero-jump anchor for normal playback)
      const ovTimeToScreenX = (t) => {
        let c = 0;
        for (let gi = 0; gi < alloc.groups.length; gi++) {
          if (gi > 0) c += SEG_GAP;
          const g = alloc.groups[gi];
          const w = alloc.widths[gi];
          if (t <= g.endTime + 0.001 || gi === alloc.groups.length - 1) {
            const frac = g.watchedDur > 0 ? Math.max(0, Math.min(1, (t - g.startTime) / g.watchedDur)) : 0;
            return c + w * frac;
          }
          c += w;
        }
        return frontierX;
      };

      // 2. Natural widths for normal live-extending playback & detail zoom
      const pxPerSec = isPortrait ? 2.6 : 4.2;
      const naturalWidths = segs.map((s) => {
        const t = classifyTier(s.fullDur);
        const natBase = isPortrait ? Math.max(t.pB * 1.45, Math.min(184, s.fullDur * pxPerSec)) : Math.max(t.lB * 1.35, Math.min(250, s.fullDur * pxPerSec));
        if (s.isFrontier) {
          const frac = Math.max(0, Math.min(1, s.watchedDur / Math.max(1, s.fullDur)));
          return Math.max(isPortrait ? 10 : 12, natBase * frac);
        }
        return natBase;
      });

      const effectiveMode = (!isOverflow && mode !== 'normal') ? 'normal' : mode;
      const isMergedStage = effectiveMode === 'overview' && alloc.stage === 3 && alloc.mergedGroupCount > 0;

      // 3. Build deterministic clusters (in Stage 3 merged overview, nodes inside a merged group fold into its boundary cluster!)
      let rawNodes = [];
      let clusters = [];

      if (isMergedStage) {
        let c = 0;
        alloc.groups.forEach((g, gi) => {
          if (gi > 0) c += SEG_GAP;
          const gw = alloc.widths[gi];
          c += gw;
          const bx = c + (gi < alloc.groups.length - 1 ? SEG_GAP / 2 : 0);

          const groupBranchMembers = [];
          g.segIndices.forEach((si) => {
            const s = segs[si];
            if (s.primaryNode) {
              groupBranchMembers.push({
                idx: si,
                chapter: s.node?.chapter || 'ch0',
                kind: s.primaryNode.kind,
                branchId: s.primaryNode.branchId || null,
                gameId: s.primaryNode.gameId || null,
                x: bx,
                time: s.endTime,
                fromGroupIdx: gi
              });
            }
          });
          if (groupBranchMembers.length > 0) {
            rawNodes.push(...groupBranchMembers);
          }
        });

        // Merge same-chapter adjacent nodes within D_min OR belonging to the same merged container!
        let cur = null;
        for (const n of rawNodes) {
          const sameMerged = cur && cur.members[0].fromGroupIdx === n.fromGroupIdx && n.kind === 'branch' && cur.members[0].kind === 'branch';
          const canMerge = cur
            && n.kind === 'branch'
            && cur.members[0].kind === 'branch'
            && cur.members.length < params.maxClusterDots
            && (sameMerged || (cur.chapter === n.chapter && (n.x - cur.lastX) < params.dMin));
          if (canMerge) {
            cur.members.push(n);
            cur.lastX = n.x;
            cur.lastIdx = n.idx;
            cur.cx = (cur.firstX + cur.lastX) / 2;
          } else {
            cur = {
              id: `cl_${clusters.length}`,
              chapter: n.chapter,
              members: [n],
              firstIdx: n.idx,
              lastIdx: n.idx,
              firstX: n.x,
              lastX: n.x,
              cx: n.x
            };
            clusters.push(cur);
          }
        }
      } else {
        const resCl = this._specBuildClusters(segs, ovUnitWidths, params.dMin, params.maxClusterDots);
        clusters = resCl.clusters;
      }

      const multiClusters = clusters.filter(c => c.members.length >= 2);
      avs.lastClusterCount = multiClusters.length;

      // Direction B: Overview NEVER morphs/twitches during drag — activeCluster is always null in overview!
      const activeCluster = null;
      avs.activeClusterId = null;

      // 4. Select final visual bars (`visualBars`) — either merged groups (Stage 3 overview, not expanding that group) or individual segments!
      let visualBars = [];       // [{ domIdx, hideIdxs, x, w, end, segIndices, startTime, endTime, watchedDur, tier, mergedCount, crossChapter }]
      let boundaryNodes = [];
      let chapSeps = [];
      let fisheyeFocusIdx = -1;
      let fisheyeActive = false;
      let totalInnerW = 0;

      const useGroupedBars = isMergedStage && !activeCluster;

      if (useGroupedBars) {
        let cursor = 0;
        alloc.groups.forEach((g, gi) => {
          if (gi > 0) cursor += SEG_GAP;
          const w = alloc.widths[gi];
          visualBars.push({
            domIdx: g.segIndices[0],
            hideIdxs: g.segIndices.slice(1),
            x: cursor,
            w,
            end: cursor + w,
            segIndices: g.segIndices,
            startTime: g.startTime,
            endTime: g.endTime,
            watchedDur: g.watchedDur,
            tier: g.tier,
            mergedCount: g.mergedCount,
            crossChapter: g.crossChapter,
            chapter: g.chapter,
            isGroup: true
          });
          cursor += w;
          const bx = cursor + (gi < alloc.groups.length - 1 ? SEG_GAP / 2 : 0);

          g.segIndices.forEach((si) => {
            const s = segs[si];
            if (s.primaryNode) {
              boundaryNodes.push({
                idx: si,
                isSecondary: false,
                chapter: s.node?.chapter || 'ch0',
                kind: s.primaryNode.kind,
                branchId: s.primaryNode.branchId || null,
                gameId: s.primaryNode.gameId || null,
                innerX: bx,
                time: s.endTime
              });
            }
          });

          if (gi < alloc.groups.length - 1) {
            const nextG = alloc.groups[gi + 1];
            const prevCh = segs[g.segIndices[g.segIndices.length - 1]]?.node?.chapter;
            const nextCh = segs[nextG.segIndices[0]]?.node?.chapter;
            if (prevCh && nextCh && prevCh !== nextCh) {
              chapSeps.push({ x: bx, chapterId: nextCh });
            }
          }
        });
        totalInnerW = cursor;
      } else {
        // Unmerged individual segment layout (Normal, Overview Stage 1/2, Overview with active cluster, or Detail-expand!)
        let widths;
        if (effectiveMode === 'normal') {
          widths = isOverflow ? naturalWidths : ovUnitWidths;
        } else if (effectiveMode === 'overview') {
          // If expanding a cluster over a Stage-3 merged episode, rescale exact unitWidths to match frontierX budget!
          const unitBudget = Math.max(36, frontierX - Math.max(0, (segs.length - 1) * SEG_GAP));
          let baseForExpand = ovUnitWidths.slice();
          if (isMergedStage) {
            const sNow = baseForExpand.reduce((a, b) => a + b, 0);
            if (sNow > 0) baseForExpand = baseForExpand.map(w => Math.max(2, (w / sNow) * unitBudget));
          }
          if (activeCluster) {
            // Recompute member x coordinates in unit space for accurate fish-eye focus
            const unitCluster = { ...activeCluster, members: activeCluster.members.map(m => ({ ...m })) };
            let uc = 0;
            const segEndX = [];
            for (let i = 0; i < segs.length; i++) {
              if (i > 0) uc += SEG_GAP;
              uc += baseForExpand[i];
              segEndX.push(uc + SEG_GAP / 2);
            }
            unitCluster.members.forEach((m) => { m.x = segEndX[m.idx] || m.x; });
            const exp = this._specApplyClusterExpansion(segs, baseForExpand, unitCluster, avs.cursorScreenX, frontierX, params);
            widths = exp.widths;
            fisheyeFocusIdx = exp.fisheyeFocusIdx;
            fisheyeActive = exp.fisheyeActive;
          } else {
            widths = baseForExpand;
          }
        } else {
          // Detail-expand (Direction B unified 0.45s dwell!):
          // Expand every segment cleanly around the focused neighborhood so the track scales up smoothly
          // around the exact playhead (0.00px thumb shift!) and stays stable as you scrub across adjacent segments!
          const grp = avs.expandedGroupRange;
          const subMin = isPortrait ? 52 : 82;
          if (grp && grp.length === 2 && grp[1] > grp[0]) {
            const [gs, ge] = grp;
            const cnt = ge - gs + 1;
            const targetGrpW = Math.round(safeVpW * 0.84) - Math.max(0, (cnt - 1) * SEG_GAP);
            const sumNat = Math.max(1, segs.slice(gs, ge + 1).reduce((a, s) => a + naturalWidths[s.idx], 0));
            widths = segs.map((s, i) => {
              if (i >= gs && i <= ge) {
                return Math.max(subMin, (naturalWidths[i] / sumNat) * targetGrpW);
              }
              return Math.max(subMin, Math.round(naturalWidths[i] * 0.95));
            });
          } else {
            const focus = Math.max(0, Math.min(segs.length - 1, detailIdx ?? 0));
            const maxDetailW = Math.round(safeVpW * 0.84);
            const minDetailW = Math.min(maxDetailW, isPortrait ? 240 : 420);
            const expandedW = Math.max(minDetailW, Math.min(maxDetailW, Math.round(naturalWidths[focus] * 1.75)));
            widths = segs.map((s, i) => (i === focus ? expandedW : Math.max(subMin, Math.round(naturalWidths[i] * 0.95))));
          }
        }
        avs.lastFisheyeActive = fisheyeActive;

        let cursor = 0;
        for (let i = 0; i < segs.length; i++) {
          if (i > 0) cursor += SEG_GAP;
          const s = segs[i];
          const w = widths[i];
          const tier = classifyTier(s.fullDur);
          visualBars.push({
            domIdx: i,
            hideIdxs: [],
            x: cursor,
            w,
            end: cursor + w,
            segIndices: [i],
            startTime: s.startTime,
            endTime: s.endTime,
            watchedDur: s.watchedDur,
            tier,
            mergedCount: 1,
            crossChapter: false,
            chapter: s.node?.chapter || 'ch0',
            isGroup: false
          });
          cursor += w;

          const boundaryX = cursor + SEG_GAP / 2;
          if (s.primaryNode) {
            boundaryNodes.push({
              idx: i,
              isSecondary: false,
              chapter: s.node?.chapter || 'ch0',
              kind: s.primaryNode.kind,
              branchId: s.primaryNode.branchId || null,
              gameId: s.primaryNode.gameId || null,
              innerX: boundaryX,
              time: s.endTime
            });
          }
          if (i < segs.length - 1 && s.node?.chapter && segs[i + 1]?.node?.chapter && s.node.chapter !== segs[i + 1].node.chapter) {
            chapSeps.push({ x: boundaryX, chapterId: segs[i + 1].node.chapter });
          }
        }
        totalInnerW = cursor;
      }

      // 5. Compute active cluster's live expanded visual bounds (for hysteresis R_out & proximity highlight box)
      let expandedSpan = null;
      if (activeCluster) {
        const firstM = boundaryNodes.find(n => n.idx === activeCluster.firstIdx);
        const lastM = boundaryNodes.find(n => n.idx === activeCluster.lastIdx);
        if (firstM && lastM) {
          expandedSpan = { left: firstM.innerX, right: lastM.innerX, cluster: activeCluster };
        }
      }

      // 6. Build visual render dots list + snappable nodeRects
      const renderDots = [];
      const nodeRects = [];

      if (effectiveMode === 'overview' && avs.clusteringEnabled) {
        clusters.forEach((cl) => {
          const isMulti = cl.members.length >= 2;
          const isExpanded = Boolean(activeCluster && activeCluster.id === cl.id);

          if (isMulti && !isExpanded) {
            const liveFirst = boundaryNodes.find(n => n.idx === cl.firstIdx);
            const liveLast = boundaryNodes.find(n => n.idx === cl.lastIdx);
            const liveCx = (liveFirst && liveLast) ? (liveFirst.innerX + liveLast.innerX) / 2 : cl.cx;
            const liveTime = cl.members[Math.floor(cl.members.length / 2)].time;
            renderDots.push({
              key: cl.id,
              isCluster: true,
              count: cl.members.length,
              innerX: liveCx,
              time: liveTime,
              kind: 'branch',
              branchId: null,
              inExpanded: false,
              fisheyeEdge: false
            });
          } else {
            cl.members.forEach((m, mi) => {
              const liveNode = boundaryNodes.find(n => n.idx === m.idx);
              if (!liveNode) return;
              const isEdge = isExpanded && fisheyeActive && Math.abs(mi - fisheyeFocusIdx) > 2;
              renderDots.push({
                key: `n_${liveNode.idx}`,
                isCluster: false,
                count: 1,
                innerX: liveNode.innerX,
                time: liveNode.time,
                kind: liveNode.kind,
                branchId: liveNode.branchId,
                idx: liveNode.idx,
                inExpanded: isExpanded,
                fisheyeEdge: isEdge
              });
              nodeRects.push(liveNode);
            });
          }
        });
      } else {
        boundaryNodes.forEach((n) => {
          renderDots.push({
            key: `n_${n.idx}`,
            isCluster: false,
            count: 1,
            innerX: n.innerX,
            time: n.time,
            kind: n.kind,
            branchId: n.branchId,
            idx: n.idx,
            inExpanded: false,
            fisheyeEdge: false
          });
          nodeRects.push(n);
        });
      }

      // 7. Time <-> InnerX mappers across active `visualBars`
      const timeToInnerX = (t) => {
        if (!visualBars.length) return 0;
        for (let i = 0; i < visualBars.length; i++) {
          const b = visualBars[i];
          if (t <= b.endTime + 0.001 || i === visualBars.length - 1) {
            const frac = b.watchedDur > 0 ? Math.max(0, Math.min(1, (t - b.startTime) / b.watchedDur)) : 0;
            return b.x + b.w * frac;
          }
        }
        return totalInnerW;
      };

      const innerXToTime = (ix) => {
        if (!visualBars.length) return 0;
        if (ix <= 0) return 0;
        for (let i = 0; i < visualBars.length; i++) {
          const b = visualBars[i];
          if (ix <= b.end || i === visualBars.length - 1) {
            const frac = b.w > 0 ? Math.max(0, Math.min(1, (ix - b.x) / b.w)) : 0;
            return b.startTime + frac * b.watchedDur;
          }
        }
        return furthestTotal;
      };

      const playheadInnerX = timeToInnerX(targetTotal);
      const furthestInnerX = totalInnerW;

      let offsetX = 0;
      if (effectiveMode === 'normal') {
        if (isOverflow) {
          const maxOff = Math.max(0, totalInnerW - frontierX);
          if (customDetailOffset !== null) {
            // Direct 1:1 local scrub (non-long-press): keep local track rock-solid under finger, only pan gently near edges!
            offsetX = Math.max(0, Math.min(maxOff, customDetailOffset));
            const sx = playheadInnerX - offsetX;
            if (sx < 36) offsetX = Math.max(0, playheadInnerX - 36);
            else if (sx > frontierX - 10) offsetX = Math.min(maxOff, playheadInnerX - (frontierX - 10));
          } else {
            const desiredThumbX = ovTimeToScreenX(targetTotal);
            offsetX = Math.max(0, Math.min(maxOff, playheadInnerX - desiredThumbX));
          }
        }
      } else if (effectiveMode === 'overview') {
        offsetX = 0;
      } else {
        const detailVpW = safeVpW;
        const maxOff = Math.max(0, totalInnerW - detailVpW);
        if (customDetailOffset !== null) {
          offsetX = Math.max(0, Math.min(maxOff, customDetailOffset));
          const sx = playheadInnerX - offsetX;
          if (sx < 36) offsetX = Math.max(0, playheadInnerX - 36);
          else if (sx > detailVpW - 36) offsetX = Math.min(maxOff, playheadInnerX - (detailVpW - 36));
        } else {
          // ZERO-JUMP ANCHOR: Keep thumb pinned at the EXACT screen X where the user's finger paused!
          // The expanded track glides outward symmetrically around the user's finger (0.00px lateral jump!).
          const prefThumbX = anchorThumbScreenX !== null
            ? Math.max(0, Math.min(detailVpW, anchorThumbScreenX))
            : detailVpW / 2;
          offsetX = Math.max(0, Math.min(maxOff, playheadInnerX - prefThumbX));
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
        allocStage: alloc.stage,
        mergedGroupCount: alloc.mergedGroupCount || 0,
        overviewGroups: alloc.groups,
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
        segRects: visualBars,
        nodeRects,
        renderDots,
        clusters: multiClusters,
        activeCluster,
        expandedSpan,
        chapSeps,
        fisheyeActive,
        timeToInnerX,
        innerXToTime
      };
    }

    /* ========== PROXIMITY HYSTERESIS UPDATE ON DRAG ========== */
    _specUpdateProximity(rawScreenX, layout) {
      const avs = this._ensureAvs();
      if (layout.mode !== 'overview' || !avs.clusteringEnabled || !layout.clusters || !layout.clusters.length) {
        if (avs.activeClusterId !== null) {
          avs.activeClusterId = null;
          return { changed: true, collapsed: true };
        }
        return { changed: false, collapsed: false };
      }

      avs.cursorScreenX = rawScreenX;
      const params = this._specParams();
      const prevId = avs.activeClusterId;

      if (prevId) {
        const curCl = layout.clusters.find(c => c.id === prevId);
        const span = layout.expandedSpan;
        if (curCl && span) {
          // Check if cursor directly entered ANOTHER cluster's core R_in after leaving current expanded span
          if (rawScreenX < span.left - 4 || rawScreenX > span.right + 4) {
            let closerOther = null;
            let bestD = params.rIn + 0.01;
            for (const c of layout.clusters) {
              if (c.id === prevId) continue;
              const d = Math.abs(rawScreenX - c.cx);
              if (d < bestD) { bestD = d; closerOther = c; }
            }
            if (closerOther) {
              avs.activeClusterId = closerOther.id;
              vibrate(6);
              return { changed: true, collapsed: false };
            }
          }
          // Hysteresis R_out check: stay expanded while inside [left - R_out, right + R_out]
          if (rawScreenX >= span.left - params.rOut && rawScreenX <= span.right + params.rOut) {
            return { changed: false, collapsed: false };
          }
        }
        // Left hysteresis band -> smoothly collapse (180ms)
        avs.activeClusterId = null;
        return { changed: true, collapsed: true };
      }

      // Not currently expanded -> check R_in (±24pt portrait / ±32pt landscape, 0ms delay!)
      let hit = null;
      let bestD = params.rIn + 0.01;
      for (const c of layout.clusters) {
        const d = Math.abs(rawScreenX - c.cx);
        if (d < bestD) { bestD = d; hit = c; }
      }
      if (hit) {
        avs.activeClusterId = hit.id;
        vibrate(8);
        return { changed: true, collapsed: false };
      }
      return { changed: false, collapsed: false };
    }

    _specTriggerClusterAnim(isCollapse) {
      const av2 = this._ensureAv2();
      const avs = this._ensureAvs();
      if (!av2.dom) return;
      av2.dom.root.classList.remove('is-cluster-anim', 'is-cluster-collapse');
      void av2.dom.root.offsetWidth;
      av2.dom.root.classList.add(isCollapse ? 'is-cluster-collapse' : 'is-cluster-anim');
      clearTimeout(avs.clusterAnimTimer);
      avs.clusterAnimTimer = setTimeout(() => {
        if (av2.dom) av2.dom.root.classList.remove('is-cluster-anim', 'is-cluster-collapse');
      }, isCollapse ? 200 : 180);
    }

    /* ========== DOM MOUNTING (SEGMENT BARS + ABSOLUTE NODE OVERLAY) ========== */
    _av2EnsureDom(segs, isTrialLocked) {
      const av2 = this._ensureAv2();
      const A = window.TM_ASSETS;
      const sig = 'avs|' + segs.map(s => `${s.nid}:${s.fullDur}`).join('|') + `|T:${isTrialLocked ? 1 : 0}`;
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
      segs.forEach((s, i) => {
        const tier = classifyTier(s.fullDur);
        const segEl = document.createElement('div');
        segEl.className = 'av2-seg' + (i === segs.length - 1 ? ' is-last-seg' : '');
        segEl.dataset.av2Seg = String(i);
        segEl.dataset.tier = tier.key;
        const fillEl = document.createElement('div');
        fillEl.className = 'av2-seg-fill';
        segEl.appendChild(fillEl);
        inner.appendChild(segEl);
        segEls.push({ el: segEl, fill: fillEl });
      });

      const nodeLayer = document.createElement('div');
      nodeLayer.className = 'avs-node-layer';
      const proxZone = document.createElement('div');
      proxZone.className = 'avs-prox-zone';
      nodeLayer.appendChild(proxZone);
      inner.appendChild(nodeLayer);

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
      av2.dom = {
        root, vp, inner, nodeLayer, proxZone, futureTrack, thumb, cap, label, bubble,
        segEls, nodeEls: new Map(), dotPool: new Map(), sepPool: []
      };
      return av2.dom;
    }

    /* ========== RENDERING ========== */
    _av2Render(overrideNodeId = null, overrideTime = null, animate = false, customDetailOffset = null, anchorThumbScreenX = null) {
      if (!this.el?.railTrack || this.state.degraded) return null;
      const av2 = this._ensureAv2();
      const avs = this._ensureAvs();
      const { segs, furthestTotal, targetTotal } = this._av2GetWatchedSegments(overrideNodeId, overrideTime);
      const isTrialLocked = this.state.trialMode && !this.state.purchased;
      const dom = this._av2EnsureDom(segs, isTrialLocked);
      const vpW = this._av2GetViewportWidth();

      const layout = this._av2ComputeLayout(av2.mode, av2.detailIdx, vpW, segs, targetTotal, furthestTotal, customDetailOffset, anchorThumbScreenX);
      av2.lastLayout = layout;
      if (layout.mode === 'detail' || (layout.mode === 'normal' && this.state.scrubbing)) {
        av2.detailOffsetX = layout.offsetX;
      }

      if (animate) this._av2TriggerAnimate();

      dom.root.classList.toggle('is-overview', layout.mode === 'overview');
      dom.root.classList.toggle('is-detail', layout.mode === 'detail');
      dom.root.classList.toggle('is-overflow', layout.isOverflow);
      dom.root.classList.toggle('has-snapped-dot', Boolean(av2.snappedBranchId));
      dom.vp.classList.toggle('has-left-fade', layout.leftFade);
      dom.vp.classList.toggle('has-right-fade', layout.rightFade);
      dom.vp.style.flex = '0 0 auto';
      dom.vp.style.width = `${layout.showRightCap ? layout.frontierX : vpW}px`;
      dom.inner.style.transform = `translate3d(${(-layout.offsetX).toFixed(2)}px, 0, 0)`;

      layout.segRects.forEach((b) => {
        const pair = dom.segEls[b.domIdx];
        if (!pair) return;
        pair.el.style.display = '';
        pair.el.style.width = `${b.w.toFixed(2)}px`;
        pair.el.dataset.tier = b.tier.key;
        if (b.mergedCount > 1) {
          pair.el.dataset.merged = String(b.mergedCount);
          pair.el.classList.add('is-merged-bar');
        } else {
          delete pair.el.dataset.merged;
          pair.el.classList.remove('is-merged-bar');
        }
        const grp = avs.expandedGroupRange;
        const isFocusedBar = layout.mode === 'detail' && (
          (grp && grp.length === 2)
            ? (b.domIdx >= grp[0] && b.domIdx <= grp[1])
            : (b.domIdx === av2.detailIdx)
        );
        pair.el.classList.toggle('is-focused', isFocusedBar);

        let fillPct = 0;
        if (targetTotal >= b.endTime - 0.01) fillPct = 100;
        else if (targetTotal > b.startTime) {
          fillPct = Math.max(2, Math.min(100, ((targetTotal - b.startTime) / Math.max(0.1, b.watchedDur)) * 100));
        }
        pair.fill.style.width = `${fillPct.toFixed(2)}%`;

        (b.hideIdxs || []).forEach((hi) => {
          const hp = dom.segEls[hi];
          if (hp) hp.el.style.display = 'none';
        });
      });

      // Render proximity zone highlight pill behind expanded cluster
      if (layout.expandedSpan) {
        const pad = 9;
        const left = Math.max(0, layout.expandedSpan.left - pad);
        const right = Math.min(layout.totalInnerW, layout.expandedSpan.right + pad);
        dom.proxZone.style.left = `${left.toFixed(1)}px`;
        dom.proxZone.style.width = `${Math.max(18, right - left).toFixed(1)}px`;
        dom.proxZone.classList.add('is-active');
      } else {
        dom.proxZone.classList.remove('is-active');
      }

      // Render chapter boundary ticks (important for Scenario ③ Cross-Chapter Guard!)
      while (dom.sepPool.length < layout.chapSeps.length) {
        const sEl = document.createElement('div');
        sEl.className = 'avs-chap-sep';
        dom.nodeLayer.appendChild(sEl);
        dom.sepPool.push(sEl);
      }
      dom.sepPool.forEach((sEl, i) => {
        if (i < layout.chapSeps.length) {
          sEl.style.display = '';
          sEl.style.left = `${layout.chapSeps[i].x.toFixed(1)}px`;
        } else {
          sEl.style.display = 'none';
        }
      });

      // Reconcile single & stacked crescent cluster dots by stable key (so CSS left transitions stay buttery smooth!)
      const activeKeys = new Set();
      layout.renderDots.forEach((d) => {
        activeKeys.add(d.key);
        let el = dom.dotPool.get(d.key);
        if (!el) {
          el = document.createElement('div');
          el.className = 'avs-dot';
          el.dataset.dotKey = d.key;
          const tag = document.createElement('span');
          tag.className = 'avs-cluster-tag';
          el.appendChild(tag);
          dom.nodeLayer.appendChild(el);
          dom.dotPool.set(d.key, el);
        }
        el.style.display = '';
        el.style.left = `${d.innerX.toFixed(1)}px`;
        el.classList.toggle('is-cluster', d.isCluster);
        el.classList.toggle('is-game', d.kind === 'game');
        el.classList.toggle('is-unreached', targetTotal < d.time - 0.05);
        el.classList.toggle('is-in-expanded', Boolean(d.inExpanded));
        el.classList.toggle('is-fisheye-edge', Boolean(d.fisheyeEdge));
        el.classList.toggle('is-snapped', !d.isCluster && d.kind === 'branch' && av2.snappedBranchId === d.branchId);
      });
      dom.dotPool.forEach((el, key) => {
        if (!activeKeys.has(key)) el.style.display = 'none';
      });

      dom.thumb.style.transform = `translate3d(${layout.thumbScreenX.toFixed(2)}px, -50%, 0) translateX(-50%)`;
      dom.cap.classList.toggle('is-hidden', !layout.showRightCap);

      const frontierScreenX = layout.furthestInnerX - layout.offsetX;
      const tailW = layout.frontierX - (frontierScreenX + 3);
      const showTail = !layout.isOverflow && layout.showRightCap && tailW > 6;
      dom.futureTrack.classList.toggle('is-show', showTail);
      if (showTail) {
        dom.futureTrack.style.left = `${(frontierScreenX + 3).toFixed(1)}px`;
        dom.futureTrack.style.width = `${tailW.toFixed(1)}px`;
      }

      // Floating segment / unfolded-region title pill in detail mode
      if (layout.mode === 'detail' && av2.detailIdx !== null && segs[av2.detailIdx]) {
        const grp = avs.expandedGroupRange;
        if (grp && grp.length === 2 && grp[1] > grp[0] && layout.segRects[grp[0]] && layout.segRects[grp[1]]) {
          const sBar = layout.segRects[grp[0]];
          const eBar = layout.segRects[grp[1]];
          const centerX = Math.max(82, Math.min(vpW - 82, ((sBar.x + eBar.end) / 2) - layout.offsetX));
          const prefix = avs.expandedReason === 'cluster' ? '局部放大 · 已展开分支' : '局部放大 · 已展开段落';
          dom.label.textContent = `${prefix} · ${segs[av2.detailIdx].title}`;
          dom.label.style.left = `${centerX.toFixed(1)}px`;
          dom.label.classList.add('is-show');
        } else {
          const fr = layout.segRects[av2.detailIdx];
          if (fr) {
            const tier = classifyTier(segs[av2.detailIdx].fullDur);
            const centerX = Math.max(66, Math.min(vpW - 66, (fr.x + fr.w / 2) - layout.offsetX));
            dom.label.textContent = `${segs[av2.detailIdx].title} · ${tier.label} ${fmtMMSS(segs[av2.detailIdx].fullDur)}`;
            dom.label.style.left = `${centerX.toFixed(1)}px`;
            dom.label.classList.add('is-show');
          }
        }
      } else {
        dom.label.classList.remove('is-show');
      }

      // Crisp real-time telemetry HUD
      const stageDesc = layout.allocStage === 3 && layout.mergedGroupCount > 0
        ? `阶段3·合并${layout.mergedGroupCount}组`
        : `阶段${layout.allocStage}`;
      const tplTxt = avs.templateMode === 'linear' ? '纯线性(1:60)' : `三档模板(${stageDesc})`;
      if (av2.snappedBranchId) {
        this._updateAv2Hud(`磁吸分支 · 松手弹选项`, 'snap');
      } else if (layout.mode === 'detail' && segs[av2.detailIdx]) {
        const grp = avs.expandedGroupRange;
        if (grp && grp.length === 2 && grp[1] > grp[0]) {
          this._updateAv2Hud(
            avs.expandedReason === 'cluster' ? '局部放大 · 密集分支已展开' : '局部放大 · 合并段落已展开',
            'detail'
          );
        } else {
          const seg = segs[av2.detailIdx];
          const tier = classifyTier(seg.fullDur);
          this._updateAv2Hud(`局部放大 · ${tier.label} ${fmtMMSS(seg.fullDur)}`, 'detail');
        }
      } else if (layout.mode === 'overview') {
        const clInfo = avs.clusteringEnabled
          ? (layout.clusters.length ? `已聚簇(停顿0.45s放大)` : '全独立单点')
          : '聚簇关';
        this._updateAv2Hud(`全览稳定 · ${tplTxt} · ${clInfo}`, 'overview');
      } else {
        const lbl = this.state.scrubbing
          ? (layout.isOverflow ? '直接拖动 · 局部1:1精调（长按唤起全览）' : '1:1 拖动 · 未超屏')
          : `${tplTxt} · ${segs.length}段 · ${layout.isOverflow ? '常态右延（长按进全览）' : '基准生长中'}`;
        this._updateAv2Hud(lbl, this.state.scrubbing ? 'detail' : 'normal');
      }

      return layout;
    }

    /* ========== SPEC MAGNETIC SNAP (±5.8pt P / ±6.8pt L) ========== */
    _av2ApplyMagneticSnap(rawScreenX, layout) {
      const params = this._specParams();
      let best = null;
      let bestDist = params.snapR + 0.01;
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

    /* ========== UPGRADED PREVIEW CARD (CHAPTER + SEGMENT/BRANCH + SINGLE-LINE ELLIPSIS) ========== */
    _av2UpdatePreview(totalSec, segs, furthestTotal, snappedBranchId) {
      if (this.state.treeOpen) return;
      this._mountAvsPreviewMeta();
      const av2 = this._ensureAv2();
      const avs = this._ensureAvs();
      const res = this._av2ResolveTotal(totalSec, segs);
      const node = this.episode.nodes[res.nodeId];
      if (!node) return;
      const chap = (this.episode.chapters || []).find(c => c.id === node.chapter);
      const chapLabel = chap ? `${chap.num} · ${chap.name}` : '第 1 章';
      const tier = classifyTier(node.dur || 60);

      const frameSrc = this._getScrubFrameUrl(node, res.localTime);
      if (frameSrc && this.el.scrubImg.getAttribute('src') !== frameSrc) {
        this.el.scrubImg.src = frameSrc;
      }

      if (avs.previewMetaEl) {
        const chEl = avs.previewMetaEl.querySelector('.avs-preview-ch');
        const tEl = avs.previewMetaEl.querySelector('.avs-preview-title');
        const mEl = avs.previewMetaEl.querySelector('.avs-preview-merged');
        const trEl = avs.previewMetaEl.querySelector('.avs-preview-tier');
        if (chEl) chEl.textContent = chapLabel;
        if (tEl) {
          tEl.textContent = (snappedBranchId && this.episode.nodes[snappedBranchId])
            ? `分支 · ${node.title}`
            : node.title;
        }
        if (mEl) mEl.hidden = true;
        if (trEl) {
          trEl.dataset.tier = tier.key;
          trEl.textContent = `${tier.label} ${fmtMMSS(node.dur || 60)}`;
        }
      }

      if (snappedBranchId && this.episode.nodes[snappedBranchId]) {
        this.el.scrubSynopsis.textContent = this.episode.nodes[snappedBranchId].prompt;
      } else {
        this.el.scrubSynopsis.textContent = node.synopsis || node.title;
      }

      this.el.scrubTime.innerHTML = `${fmtMMSS(res.total)}<span>/${fmtMMSS(furthestTotal)}</span>`;

      if (avs.previewHintEl) {
        const lay = av2.lastLayout;
        if (av2.mode === 'detail') {
          avs.previewHintEl.dataset.state = 'detail';
          avs.previewHintEl.textContent = '局部放大中 · 慢拖选分支或调画面，快滑退回全览';
        } else if (lay && lay.mode === 'overview') {
          avs.previewHintEl.dataset.state = 'overview';
          avs.previewHintEl.textContent = '全览粗定位 · 停顿 0.45s 局部放大（展开节点与段落）';
        } else {
          avs.previewHintEl.dataset.state = 'normal';
          avs.previewHintEl.textContent = lay && lay.isOverflow
            ? '局部 1:1 精细拖动 · 按住不动长按可唤起全览'
            : '未超单屏 · 1:1 绝对跟手拖动';
        }
      }
    }

    /* ========== GESTURE ENGINE (WITH ZERO-DELAY PROXIMITY EXPAND + 500MS DWELL + RIGHT-EDGE FIX) ========== */
    _bindRailInteraction() {
      const av2 = this._ensureAv2();
      const avs = this._ensureAvs();
      const HOLD_ACTIVATE_MS = 260;    // Long-press (>=260ms stationary) exclusively activates Full Overview!
      const DRAG_ACTIVATE_PX = 6;      // Immediate drag (>6px before 260ms) stays in local 1:1 fine scrub (NO overview!)
      const DWELL_MOVE_MIN_PX = 12;
      const DWELL_JITTER_PX = 4;
      const DWELL_MAX_VEL = 18;
      const DWELL_HOLD_MS = 450;       // Direction B Unified Dwell: 0.45s zooms open cluster dots, merged containers, OR long segments!
      const DETAIL_GUARD_MS = 450;     // Grace window after entering detail mode so initial finger motion NEVER kicks you out!
      const MODE_COOLDOWN_MS = 320;
      let degDrag = null;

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
          if (drag.lastMoveAt && now - drag.lastMoveAt > 120) drag.curVel = 0;
          // Zero-conflict rule: block 500ms dwell while snapped on a branch dot OR hovering inside an expanded cluster!
          if (!drag.hasMovedBeyond8 || av2.snappedBranchId || avs.activeClusterId || now < av2.cooldownUntil || !drag.dwellSince || drag.curVel >= DWELL_MAX_VEL) {
            if (av2.dom) av2.dom.root.classList.remove('is-dwelling');
            return;
          }
          const elapsed = now - drag.dwellSince;
          if (elapsed >= 120 && elapsed < DWELL_HOLD_MS) {
            if (av2.dom) av2.dom.root.classList.add('is-dwelling');
          } else if (elapsed >= DWELL_HOLD_MS) {
            if (av2.dom) av2.dom.root.classList.remove('is-dwelling');
            const { segs, furthestTotal } = this._av2GetWatchedSegments();
            const res = this._av2ResolveTotal(drag.currentTotal, segs);
            const lay = av2.lastLayout;
            const thumbX = drag.lastThumbScreenX;
            const params = this._specParams();

            // UNIFIED DIRECTION B EXPANSION TARGET:
            // 1) Stopped on/near a stacked cluster dot -> unfold ALL segments spanning that cluster (+1 adjacent for context)!
            // 2) Stopped inside a merged container -> unfold ALL sub-segments of that merged group!
            // 3) Stopped inside a normal/long single segment -> expand that single segment to 84%!
            let hitCluster = null;
            if (lay && Array.isArray(lay.clusters)) {
              let bestD = (params.isP ? 22 : 28) + 0.01;
              for (const cl of lay.clusters) {
                const liveFirst = lay.renderDots.find(d => d.key === cl.id);
                const cx = liveFirst ? liveFirst.innerX : cl.cx;
                const d = Math.abs(thumbX - cx);
                if (d < bestD) { bestD = d; hitCluster = cl; }
              }
            }
            const ovGroups = lay?.overviewGroups || [];
            const hitG = ovGroups.find(g => g.segIndices.includes(res.segIdx) && g.mergedCount > 1);

            if (hitCluster) {
              const sIdx = Math.max(0, hitCluster.firstIdx);
              const eIdx = Math.min(segs.length - 1, hitCluster.lastIdx + 1);
              avs.expandedGroupRange = [sIdx, eIdx];
              avs.expandedReason = 'cluster';
            } else if (hitG) {
              avs.expandedGroupRange = [hitG.segIndices[0], hitG.segIndices[hitG.segIndices.length - 1]];
              avs.expandedReason = 'merged';
            } else {
              avs.expandedGroupRange = null;
              avs.expandedReason = 'segment';
            }

            av2.mode = 'detail';
            av2.detailIdx = res.segIdx;
            av2.cooldownUntil = now + MODE_COOLDOWN_MS;
            drag.detailGuardUntil = now + DETAIL_GUARD_MS;
            drag.detailSwipeSamples = [];
            avs.activeClusterId = null;
            drag.dwellSince = 0;
            drag.fastSince = 0;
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
            if (!window.__avsDetailHintShown) {
              window.__avsDetailHintShown = true;
              this.showToast('局部已展开：慢拖选分支或精调，快滑返回全览');
            }
          }
        }, 45);
      };

      const activateScrub = (ptrX, source = 'direct') => {
        const drag = av2.drag;
        if (!drag || drag.activated) return;
        clearTimeout(av2.holdTimer);
        av2.holdTimer = null;
        drag.activated = true;
        drag.activatedPtrX = ptrX;
        drag.source = source;
        this.state.scrubbing = true;
        this._syncClasses();

        const { segs, furthestTotal, targetTotal } = this._av2GetWatchedSegments(drag.origNodeId, drag.origTime);
        const vpW = this._av2GetViewportWidth();
        const normProbe = this._av2ComputeLayout('normal', null, vpW, segs, targetTotal, furthestTotal);
        const isOverflow = Boolean(normProbe && normProbe.isOverflow);

        // STRICT RULE: ONLY long-press activates Full Overview; direct drag ALWAYS stays in local 1:1 fine scrub!
        if (source === 'longpress' && isOverflow) {
          vibrate(14);
          av2.mode = 'overview';
          avs.activeClusterId = null;
          const ovLayout = this._av2Render(drag.origNodeId, drag.origTime, true);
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
          vibrate(6);
          av2.mode = 'normal';
          const normLayout = this._av2Render(drag.origNodeId, drag.origTime, false);
          drag.anchorPtrX = ptrX;
          drag.anchorScreenX = normLayout ? normLayout.thumbScreenX : 0;
          drag.directAnchorInnerX = normLayout ? normLayout.playheadInnerX : 0;
          drag.activatedThumbX = drag.anchorScreenX;
          drag.lastThumbScreenX = drag.anchorScreenX;
          av2.detailOffsetX = normLayout ? normLayout.offsetX : 0;
        }
        this._av2UpdatePreview(drag.currentTotal, segs, furthestTotal, null);
      };

      this.el.railWrap.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        if (this.state.degraded) {
          const pt = this._eventToLocal(e);
          const bodyEl = this.el.railTrack.querySelector('.tp-rail-body') || this.el.railTrack;
          const trackVisW = Math.max(1, bodyEl.clientWidth || bodyEl.offsetWidth || this._av2GetViewportWidth());
          const m = this._getLiveRailMetrics();
          const startRatio = m.furthestTotal > 0 ? (this._getCurrentTotalTime() / m.furthestTotal) * m.watchedRatioMax : 0;
          degDrag = { id: e.pointerId, startX: pt.x, trackVisW, startRatio, moved: false };
          try { this.el.railWrap.setPointerCapture(e.pointerId); } catch (_) {}
          return;
        }

        clearTimers();
        const pt = this._eventToLocal(e);
        const vpLeft = this._av2GetViewportLeft();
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
          anchorPtrX: pt.x,
          anchorScreenX: 0,
          detailAnchorPtrX: pt.x,
          detailAnchorInnerX: 0,
          lastThumbScreenX: 0,
          dwellAnchorX: pt.x,
          dwellSince: 0,
          velSamples: [],
          fastSince: 0
        };
        try { this.el.railWrap.setPointerCapture(e.pointerId); } catch (_) {}

        av2.holdTimer = setTimeout(() => {
          if (av2.drag && av2.drag.id === e.pointerId && !av2.drag.activated) {
            activateScrub(av2.drag.lastPtrX, 'longpress');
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
          if (Math.abs(pt.x - drag.startX) > DRAG_ACTIVATE_PX) activateScrub(pt.x, 'direct');
          return;
        }

        drag.lastMoveAt = now;
        drag.velSamples.push({ x: pt.x, t: now });
        while (drag.velSamples.length > 2 && now - drag.velSamples[0].t > 140) drag.velSamples.shift();
        let vRef = drag.velSamples[0];
        for (let i = drag.velSamples.length - 1; i >= 0; i--) {
          if (now - drag.velSamples[i].t >= 42) { vRef = drag.velSamples[i]; break; }
        }
        drag.curVel = Math.abs(pt.x - vRef.x) / Math.max(0.016, (now - vRef.t) / 1000);

        const { segs, furthestTotal } = this._av2GetWatchedSegments();
        const isTrialLocked = this.state.trialMode && !this.state.purchased;
        const blockMsg = isTrialLocked ? '不可拖入未解锁区块' : '剧情还未解锁';

        if (av2.mode === 'normal') {
          // Direct 1:1 local fine scrub (never entered overview!): scrub smoothly on natural-scale local track (easy -10s seek!)
          const layout = av2.lastLayout || this._av2Render(drag.origNodeId, drag.origTime, false);
          if (!layout) return;

          const dx = pt.x - drag.anchorPtrX;
          let desiredInnerX = (drag.directAnchorInnerX ?? layout.playheadInnerX) + dx;
          if (desiredInnerX > layout.furthestInnerX + 4) {
            this._av2ShowBlockBubble(blockMsg);
            desiredInnerX = layout.furthestInnerX;
            if (pt.x > drag.vpLeft + layout.frontierX + 10) {
              drag.anchorPtrX = pt.x;
              drag.directAnchorInnerX = layout.furthestInnerX;
            }
          } else if (desiredInnerX < 0) {
            desiredInnerX = 0;
            if (pt.x < drag.vpLeft - 6) {
              drag.anchorPtrX = pt.x;
              drag.directAnchorInnerX = 0;
            }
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
          const updated = this._av2Render(res.nodeId, res.localTime, false, av2.detailOffsetX);
          if (updated) drag.lastThumbScreenX = updated.thumbScreenX;
          this._av2UpdatePreview(res.total, segs, furthestTotal, av2.snappedBranchId);
          return;
        }

        if (av2.mode === 'overview') {
          let layout = av2.lastLayout || this._av2Render(drag.origNodeId, drag.origTime, false);
          if (!layout) return;

          const maxScreenX = layout.furthestInnerX - layout.offsetX;
          const dx = pt.x - drag.anchorPtrX;
          const railRightLocalX = drag.vpLeft + maxScreenX;
          const railLeftLocalX = drag.vpLeft;

          // Progressive edge catch-up so portrait dragging ALWAYS reaches 100% rightmost edge on every screen!
          let mappedDx = dx;
          if (dx > 0 && drag.anchorPtrX > drag.vpLeft + drag.anchorScreenX + 4) {
            const remainScreen = Math.max(0, maxScreenX - drag.anchorScreenX);
            const remainFinger = Math.max(18, railRightLocalX - drag.anchorPtrX);
            mappedDx = dx * Math.min(2.8, Math.max(1, remainScreen / remainFinger));
          } else if (dx < 0 && drag.anchorPtrX < drag.vpLeft + drag.anchorScreenX - 4) {
            const remainScreen = Math.max(0, drag.anchorScreenX);
            const remainFinger = Math.max(18, drag.anchorPtrX - railLeftLocalX);
            mappedDx = dx * Math.min(2.8, Math.max(1, remainScreen / remainFinger));
          }

          let rawScreenX = drag.anchorScreenX + mappedDx;
          if (rawScreenX > maxScreenX + 4) {
            this._av2ShowBlockBubble(blockMsg);
            rawScreenX = maxScreenX;
            if (pt.x > railRightLocalX + 12) {
              drag.anchorPtrX = pt.x;
              drag.anchorScreenX = maxScreenX;
            }
          } else if (rawScreenX < 0) {
            rawScreenX = 0;
            if (pt.x < railLeftLocalX - 6) {
              drag.anchorPtrX = pt.x;
              drag.anchorScreenX = 0;
            }
          }
          rawScreenX = Math.max(0, Math.min(maxScreenX, rawScreenX));

          // Direction B: Overview bar stays 100% ROCK-SOLID while dragging (zero twitching / zero proximity morph!)
          if (av2.mode === 'overview' && !drag.hasMovedBeyond8 && Math.abs(rawScreenX - (drag.activatedThumbX ?? drag.anchorScreenX)) > DWELL_MOVE_MIN_PX) {
            drag.hasMovedBeyond8 = true;
            drag.dwellAnchorX = pt.x;
            drag.dwellSince = now;
          }

          if (av2.mode === 'overview' && drag.hasMovedBeyond8) {
            if (Math.abs(pt.x - drag.dwellAnchorX) > DWELL_JITTER_PX || drag.curVel >= DWELL_MAX_VEL) {
              drag.dwellAnchorX = pt.x;
              drag.dwellSince = now;
              if (av2.dom) av2.dom.root.classList.remove('is-dwelling');
            } else if (!drag.dwellSince) {
              drag.dwellSince = now;
            }
          }

          // Magnetic branch snap (±5.8pt P / ±6.8pt L) on fanned-out or independent dots!
          const snapped = this._av2ApplyMagneticSnap(rawScreenX, layout);
          let nextTotal;
          if (snapped) {
            if (av2.snappedBranchId !== snapped.branchId) {
              vibrate(10);
              av2.snappedBranchId = snapped.branchId;
              av2.snappedNodeIdx = snapped.idx;
            }
            nextTotal = snapped.time;
            drag.dwellSince = 0;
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
          // Only a deliberate, sustained, straight fast fling (>=650pt/s, >=110ms, >=85pt) after the 450ms guard
          // returns to overview — normal slow/medium fine scrubbing will NEVER accidentally exit fine-tune!
          if (!drag.detailSwipeSamples) drag.detailSwipeSamples = [];
          if (now >= (drag.detailGuardUntil || 0)) {
            drag.detailSwipeSamples.push({ x: pt.x, t: now });
            while (drag.detailSwipeSamples.length > 2 && now - drag.detailSwipeSamples[0].t > 165) {
              drag.detailSwipeSamples.shift();
            }
            if (now >= av2.cooldownUntil && isIntentionalOverviewFlick(drag.detailSwipeSamples)) {
              const res = this._av2ResolveTotal(drag.currentTotal, segs);
              av2.mode = 'overview';
              av2.detailIdx = null;
              avs.expandedGroupRange = null;
              avs.expandedReason = null;
              av2.cooldownUntil = now + MODE_COOLDOWN_MS;
              drag.detailSwipeSamples = [];
              drag.velSamples = [];
              drag.dwellAnchorX = pt.x;
              drag.dwellSince = now;
              vibrate(8);

              const ovLayout = this._av2Render(res.nodeId, res.localTime, true);
              drag.anchorPtrX = pt.x;
              drag.anchorScreenX = ovLayout ? ovLayout.thumbScreenX : 0;
              drag.lastThumbScreenX = drag.anchorScreenX;
              this._av2UpdatePreview(res.total, segs, furthestTotal, av2.snappedBranchId);
              return;
            }
          } else {
            drag.detailSwipeSamples = [];
          }

          const layout = av2.lastLayout;
          if (!layout) return;
          let desiredInnerX = drag.detailAnchorInnerX + (pt.x - drag.detailAnchorPtrX) * 0.9;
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
          // Keep detail layout rock-solid while scrubbing (never re-zoom mid-drag!); only pan offsetX smoothly near edges
          av2.detailIdx = res.segIdx;
          const updated = this._av2Render(res.nodeId, res.localTime, false, av2.detailOffsetX);
          if (updated) drag.lastThumbScreenX = updated.thumbScreenX;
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
        avs.activeClusterId = null;
        avs.cursorScreenX = null;
        try { this.el.railWrap.releasePointerCapture(e.pointerId); } catch (_) {}

        if (cancelled) {
          const wasActive = drag.activated;
          av2.mode = 'normal';
          av2.detailIdx = null;
          avs.expandedGroupRange = null;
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
        avs.expandedGroupRange = null;
        av2.snappedBranchId = null;
        av2.snappedNodeIdx = null;
        this.state.scrubbing = false;
        this._syncClasses();

        if (snappedBranch && !this.state.treeOpen) {
          this._av2Render(this.state.currentNodeId, this.state.currentTime, true);
          this.state.expanded = true;
          this._openBranch(snappedBranch, 'timeline', anchorX);
          return;
        }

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
  }

  window.TM_SPEC_PRESET_META = PRESET_META;
  window.TM_BUILD_SPEC_EPISODE = buildSpecEpisode;
  window.TianmaPlayerAxisSpec = TianmaPlayerAxisSpec;
})();
