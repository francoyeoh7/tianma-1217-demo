/* Tianma Interactive Theater 1217 — Complete Player Engine
 * Strictly implements all screens, rules & edge behaviors from Figma 【最新】主体交互 1217 版本
 */
(function () {
  'use strict';

  const A = window.TM_ASSETS;
  const SPEED_STOPS = [0.75, 1, 1.25, 1.5, 2, 3];
  const QUALITIES = ['360P', '480P', '540P', '720P', '1080P'];

  function fmtTime(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
  }

  class TianmaPlayer1217 {
    constructor(container, options = {}) {
      this.container = container;
      this.onClose = options.onClose || (() => {});
      this.onOrientationChange = options.onOrientationChange || (() => {});
      this.onSwitchShow = options.onSwitchShow || null;
      this.onOpenComments = options.onOpenComments || null;
      this.wallet = options.wallet || {
        getBalance: () => 1024,
        spend: (n, title) => true,
        openRecharge: null
      };
      this.showToast = options.showToast || ((msg) => this._internalToast(msg));

      this.episode = options.episode || window.TM_DATA.PORTRAIT_EPISODE;
      this.state = {
        mode: this.episode.orientation || 'portrait',
        degraded: Boolean(options.degraded),
        trialMode: Boolean(options.trialMode),
        trialRemaining: this.episode.trialSeconds || 30,
        purchased: !options.trialMode,
        branchCountOverride: null,

        path: [...this.episode.initialPath],
        visited: new Set(this.episode.initialVisited),
        branchChoices: { ...this.episode.initialBranchChoices },
        branchExplored: Object.fromEntries(
          Object.entries(this.episode.initialBranchExplored).map(([k, v]) => [k, new Set(v)])
        ),
        currentNodeId: this.episode.initialNode,
        currentTime: 12.0,
        furthestPathIndex: this.episode.initialPath.length - 1,
        furthestTimeInLast: 12.0,

        paused: false,
        controlsVisible: true,
        expanded: false,
        showStartSkeleton: false,
        scrubbing: false,
        axisScrubbing: false,
        scrubTarget: null,

        branchOpen: false,
        branchSource: null, // 'natural' | 'timeline'
        branchId: null,
        branchAnchorX: 165,
        autoBranchCountdown: 0,

        treeOpen: false,
        treeSelectedChapter: null,
        settingsOpen: false,
        endingOpen: false,
        errorOpen: false,
        buyoutOpen: false,
        qteOpen: false,
        qteNodeId: null,
        qteHits: 0,
        qteTimeLeft: 8,

        guideOpen: Boolean(options.showGuideOnStart),
        guideStep: 0,

        baseSpeed: this.episode.initialSpeed || 1,
        speedLocked: false,
        lockedSpeed: 2,
        holdingSpeed: false,
        lockArmed: false,
        quality: '720P',
        autoBranch: true,
        brightness: 1.0,
        volume: 0.72,
        followedStudio: false,
        likedShow: false,
        favedShow: false
      };

      this._timers = {
        controls: null,
        expandAuto: null,
        hud: null,
        tick: null,
        qte: null,
        autoBranch: null,
        unlockBubble: null
      };
      this._lastUnlockAt = 0;

      this._mount();
      this._preloadEpisodeFrames();
      this._loadNode(this.state.currentNodeId, this.state.currentTime, !this.state.guideOpen);
      this._startClock();
      if (this.state.guideOpen) {
        this._renderGuide();
      } else {
        this._bumpControls();
      }
    }

    /* ========== PUBLIC API FOR DEMO INSPECTOR & APP SHELL ========== */
    loadEpisode(episode, opts = {}) {
      this._clearTransientOverlays();
      this.episode = episode;
      this.state.mode = opts.mode || episode.orientation || 'portrait';
      this.state.degraded = opts.degraded ?? false;
      this.state.trialMode = opts.trialMode ?? false;
      this.state.trialRemaining = episode.trialSeconds || 30;
      this.state.purchased = !this.state.trialMode;
      this.state.path = [...episode.initialPath];
      this.state.visited = new Set(episode.initialVisited);
      this.state.branchChoices = { ...episode.initialBranchChoices };
      this.state.branchExplored = Object.fromEntries(
        Object.entries(episode.initialBranchExplored).map(([k, v]) => [k, new Set(v)])
      );
      this.state.currentNodeId = episode.initialNode;
      this.state.furthestPathIndex = episode.initialPath.length - 1;
      this.state.currentTime = 12.0;
      this.state.furthestTimeInLast = 12.0;
      this.state.showStartSkeleton = false;
      this.state.paused = false;
      this.state.speedLocked = false;
      this.state.baseSpeed = episode.initialSpeed || 1;
      this.onOrientationChange(this.state.mode);
      this._syncClasses();
      this._updateCoverArt();
      this._preloadEpisodeFrames();
      this._loadNode(this.state.currentNodeId, this.state.currentTime, true);
      this._renderAll();
      this._bumpControls();
    }

    setMode(mode, opts = {}) {
      const preserve = Boolean(opts.preserveDrawer);
      const prevTree = this.state.treeOpen;
      const prevExpanded = this.state.expanded;
      const prevSettings = this.state.settingsOpen;

      if (mode === 'landscape' && this.episode.orientation !== 'landscape') {
        this.loadEpisode(window.TM_DATA.LANDSCAPE_EPISODE, {
          mode: 'landscape',
          trialMode: this.state.trialMode,
          degraded: this.state.degraded
        });
      } else if (mode === 'portrait' && this.episode.orientation !== 'portrait') {
        this.loadEpisode(window.TM_DATA.PORTRAIT_EPISODE, {
          mode: 'portrait',
          trialMode: this.state.trialMode,
          degraded: this.state.degraded
        });
      } else {
        this.state.mode = mode;
        if (mode === 'landscape' && this.state.speedLocked) {
          this.state.speedLocked = false;
        }
        this.onOrientationChange(mode);
        this._syncClasses();
        this._renderAll();
      }

      if (preserve) {
        if (prevTree) {
          this.openTreeDrawer();
        } else if (prevSettings) {
          this.openSettingsDrawer();
        } else if (prevExpanded) {
          this.openExpandedAxis();
        }
      }
    }

    setDegraded(flag) {
      this.state.degraded = Boolean(flag);
      if (this.state.degraded && this.state.expanded) this.state.expanded = false;
      this._syncClasses();
      this._renderAll();
      this._bumpControls();
      this.showToast(flag ? '已切换至简单剧集降级方案（整条进度条 + 右上角故事线）' : '已恢复完整分段剧情轴模式');
    }

    setTrialMode(flag) {
      this.state.trialMode = Boolean(flag);
      this.state.purchased = !flag;
      this.state.trialRemaining = 15;
      this._syncClasses();
      this._renderAll();
      this.showToast(flag ? '已开启试看模式（15s 倒计时 + 橘色未解锁区块）' : '已解锁完整版剧集');
    }

    openExpandedAxis() {
      const railThumbX = this._measureRailThumbLocalX();
      this._clearTransientOverlays();
      this.state.expanded = true;
      this._preferredNeedleX = railThumbX;
      this._syncClasses();
      this._renderExpandedStrip({ center: 'instant', preferredX: railThumbX });
      this._resetExpandAutoHide();
    }

    startFromBeginning(openAxis = true) {
      this._clearTransientOverlays();
      const firstId = this.episode.initialPath[0];
      const firstNode = this.episode.nodes[firstId];
      if (!firstNode) return;
      this.state.path = [firstId];
      this.state.visited = new Set([firstId]);
      this.state.currentNodeId = firstId;
      this.state.currentTime = 3.2;
      this.state.furthestPathIndex = 0;
      this.state.furthestTimeInLast = 3.2;
      this.state.showStartSkeleton = true;
      this._loadNode(firstId, 3.2, true);
      if (openAxis) {
        this.state.expanded = true;
        this._syncClasses();
        this._renderExpandedStrip({ center: 'instant' });
        this._resetExpandAutoHide();
      } else {
        this._renderAll();
      }
      this.showToast('已从第 1 段重新起播（右侧为未解锁骨架占位）');
    }

    triggerBranchPreview(count = 3, source = 'timeline') {
      this._clearTransientOverlays();
      const current = this.episode.nodes[this.state.currentNodeId];
      const branches = this.state.path.map(nid => this.episode.nodes[this.episode.nodes[nid]?.nextBranch]).filter(Boolean);
      const matching = branches.filter(b => b.options.length === count);
      const real = matching.find(b => b.chapter === current?.chapter) || matching[0];
      const bId = real?.id || branches[0]?.id || Object.values(this.episode.nodes).find(n => n.type === 'branch')?.id;
      if (!bId) return;
      const previewCount = real ? null : count;
      if (source === 'timeline') {
        this.state.expanded = true;
        this._openBranch(bId, 'timeline', this.state.mode === 'portrait' ? 168 : 260, previewCount);
      } else {
        this.state.expanded = false;
        this._openBranch(bId, 'natural', 168, previewCount);
      }
    }

    openTreeDrawer() {
      this._clearTransientOverlays();
      this.state.treeOpen = true;
      const curNode = this.episode.nodes[this.state.currentNodeId];
      this.state.treeSelectedChapter = curNode ? curNode.chapter : this.episode.chapters[0].id;
      this._syncClasses();
      this._renderTreeDrawer();
      requestAnimationFrame(() => {
        if (!this.state.treeOpen) return;
        this._renderTreeDrawer();
        this._scrollTreeToCurrent(false);
      });
    }

    openSettingsDrawer() {
      this._clearTransientOverlays();
      this.state.settingsOpen = true;
      // Figma 899:26660: Opening settings does NOT pause playback!
      this._syncClasses();
      this._renderSettings();
    }

    openOnboarding() {
      this._clearTransientOverlays();
      this.state.guideOpen = true;
      this.state.guideStep = 0;
      this._setVideoPaused(true);
      this._renderGuide();
    }

    triggerQTE() {
      if (this.state.mode !== 'landscape') {
        this.setMode('landscape');
      }
      this._clearTransientOverlays();
      const qId = this.episode.nodes.lg_qte
        ? 'lg_qte'
        : Object.keys(this.episode.nodes).find(k => this.episode.nodes[k]?.type === 'game');
      if (qId) this._openQTE(qId);
    }

    triggerEnding() {
      this._clearTransientOverlays();
      this.state.endingOpen = true;
      this.state.endingScrolled = false;
      this.el.endingOverlay.classList.remove('is-scrolled');
      this._setVideoPaused(true);
      this._syncClasses();
      this._renderEnding();
    }

    triggerWeakNetwork() {
      this._clearTransientOverlays();
      this.state.errorOpen = true;
      this._setVideoPaused(true);
      this._syncClasses();
    }

    triggerBuyout() {
      this._clearTransientOverlays();
      this.state.buyoutOpen = true;
      this._setVideoPaused(true);
      this._renderBuyout();
      this._syncClasses();
    }

    destroy() {
      clearInterval(this._timers.tick);
      clearInterval(this._timers.qte);
      cancelAnimationFrame(this._timers.autoBranch);
      clearTimeout(this._timers.controls);
      clearTimeout(this._timers.expandAuto);
      clearTimeout(this._timers.hud);
      clearTimeout(this._timers.unlockBubble);
      if (this._onWindowResize) {
        window.removeEventListener('resize', this._onWindowResize);
      }
      if (this._onUnlockGesture) {
        document.removeEventListener('touchstart', this._onUnlockGesture, true);
        document.removeEventListener('pointerdown', this._onUnlockGesture, true);
      }
      if (this._onWeixinReady) {
        document.removeEventListener('WeixinJSBridgeReady', this._onWeixinReady);
      }
      if (this.el.video) {
        this.el.video.pause();
        this.el.video.removeAttribute('src');
      }
      this.container.innerHTML = '';
    }

    /* ========== DOM MOUNTING ========== */
    _mount() {
      this.container.innerHTML = `
        <div class="tp-root mode-${this.state.mode}" id="tpRoot">
          <!-- Video Viewport -->
          <div class="tp-video-stage" id="tpVideoStage">
            <img class="tp-poster-el" id="tpPoster" alt="" />
            <video class="tp-video-el" id="tpVideo" playsinline webkit-playsinline="true" x5-playsinline="true" x5-video-player-type="h5-page" x5-video-player-fullscreen="true" autoplay muted loop preload="auto" disablepictureinpicture></video>
          </div>
          <div class="tp-vignette-bottom"></div>
          <div class="tp-vignette-right"></div>

          <!-- Gesture Capture Layer -->
          <div class="tp-gesture-layer" id="tpGesture"></div>

          <!-- Subtitles -->
          <div class="tp-subtitle" id="tpSubtitle"></div>

          <!-- Top-Right Merged Capsule + Base Speed Pill + Degraded Storyline Pill + Locked Speed Badge -->
          <div class="tp-top-right">
            <button type="button" class="tp-speed-locked-pill" id="tpSpeedLockedBtn" title="单击恢复默认倍速">
              <img src="${A.speedIconRed}" alt="" />
              <span id="tpSpeedLockedTxt">2.0倍速播放中</span>
            </button>
            <button type="button" class="tp-base-speed-pill" id="tpBaseSpeedBtn" title="调整播放倍速">
              <img src="${A.iconSpeed}" width="14" height="14" alt="" />
              <span id="tpBaseSpeedTxt">1.25x</span>
            </button>
            <button type="button" class="tp-storyline-pill" id="tpStorylinePill">
              <img src="${A.storylinePillIcon}" alt="" />
              <span>故事线</span>
            </button>
            <div class="tp-capsule" id="tpCapsule">
              <button type="button" class="tp-btn-settings" id="tpBtnSettings" aria-label="播放设置">
                <img class="tp-cover-ring" src="${A.coverRing}" alt="" />
                <img class="tp-cover-img" id="tpCoverThumb" src="${this.episode.cover}" alt="" />
              </button>
              <button type="button" class="tp-btn-close" id="tpBtnClose" aria-label="退出并自动存档">
                <img src="${A.closeDot}" alt="" />
              </button>
            </div>
          </div>

          <!-- Center Pause Indicator -->
          <button type="button" class="tp-pause-center" id="tpPauseCenter" aria-label="继续播放">
            <img src="${A.playCenter}" alt="" />
          </button>

          <!-- Brightness / Volume HUD -->
          <div class="tp-hud-capsule" id="tpHud">
            <div class="tp-hud-icon" id="tpHudIcon"></div>
            <div class="tp-hud-track"><div class="tp-hud-fill" id="tpHudFill"></div></div>
          </div>

          <!-- Trial Countdown Pill -->
          <button type="button" class="tp-trial-pill" id="tpTrialPill">15s后结束试看</button>

          <!-- Scrub Preview Card -->
          <div class="tp-scrub-preview" id="tpScrubPreview">
            <div class="tp-scrub-frame"><img id="tpScrubImg" src="${A.cgShadowPortrait}" alt="" /></div>
            <div class="tp-scrub-synopsis" id="tpScrubSynopsis">电话响起，你走到桌边</div>
            <div class="tp-scrub-time" id="tpScrubTime">00:25<span>/01:00</span></div>
          </div>

          <!-- Long-Press Speed Hints -->
          <div class="tp-speed-lock-hint" id="tpSpeedLockHint">
            <img id="tpSpeedLockHintIcon" src="${A.chevronUpDouble}" alt="" />
            <span id="tpSpeedLockHintTxt">上滑锁定倍速</span>
          </div>
          <div class="tp-speed-bottom-label" id="tpSpeedBottomLbl">
            <img src="${A.speedDoubleArrow}" alt="" />
            <span id="tpSpeedBottomTxt">2.0倍速播放中</span>
          </div>

          <!-- Collapsed Low-Disturbance / Active Segmented Progress Bar -->
          <div class="tp-rail-wrap" id="tpRailWrap">
            <div class="tp-rail-track" id="tpRailTrack"></div>
          </div>

          <!-- Expanded Branch Mode Horizontal Story Strip -->
          <div class="tp-expanded-wrap" id="tpExpandedWrap">
            <div class="tp-unlock-bubble" id="tpUnlockBubble">剧情还未解锁</div>
            <div class="tp-expanded-strip tm-scroll-x" id="tpExpandedStrip"></div>
            <div class="tp-expanded-swipe-hint" id="tpExpandedSwipeHint">
              <img src="${A.chevronUpDouble}" width="12" height="12" alt="" />
              <span>继续上滑查看剧情章节</span>
            </div>
          </div>

          <!-- Branch Choice Layer (Natural & Timeline Tray) -->
          <div class="tp-branch-layer" id="tpBranchLayer"></div>

          <!-- Unified Chapters & Story Tree Drawer -->
          <div class="tp-tree-drawer" id="tpTreeDrawer">
            <img class="tp-tree-ambient" id="tpTreeAmbient" src="${this.episode.backdrop}" alt="" />
            <div class="tp-tree-header" id="tpTreeHeader">
              <div class="tp-drawer-handle-zone" id="tpTreeHandle"><div class="tp-drawer-handle"></div></div>
              <div class="tp-chapter-tabs tm-scroll-x" id="tpChapterTabs"></div>
            </div>
            <button type="button" class="tp-back-current" id="tpBackCurrent">
              <img src="${A.backToCurrentIcon}" alt="" />
              <span>回到当前</span>
            </button>
            <div class="tp-tree-viewport tm-scroll-x tm-scroll-y" id="tpTreeViewport">
              <div class="tp-tree-canvas" id="tpTreeCanvas"></div>
            </div>
            <button type="button" class="tp-tree-more-pill is-bottom" id="tpTreeMoreBottom">⌄ 还有 1 项</button>
            <button type="button" class="tp-tree-more-pill is-top" id="tpTreeMoreTop">⌃ 还有 1 项</button>
          </div>

          <!-- Playback Settings Drawer (Portrait Bottom / Landscape Right) -->
          <div class="tp-settings-drawer" id="tpSettingsDrawer"></div>

          <!-- QTE / Game Challenge Overlay (Interactive Movie-Game Only) -->
          <div class="tp-qte-overlay" id="tpQteOverlay">
            <div style="font-size:17px;font-weight:800;text-shadow:0 2px 10px #000" id="tpQteTitle">紧急 QTE</div>
            <div style="font-size:13px;color:rgba(255,255,255,.82)" id="tpQteSub">倒计时结束前连续点击 3 次！</div>
            <button type="button" class="tp-qte-ring" id="tpQteRing">
              <span class="tp-qte-count" id="tpQteCount">0/3</span>
              <span class="tp-qte-sub" id="tpQteTimer">8.0s</span>
            </button>
          </div>

          <!-- Ending / Post-Show Recommendation Overlay -->
          <div class="tp-ending-overlay tm-scroll-y" id="tpEndingOverlay"></div>

          <!-- Weak Network / Video Load Failure Overlay -->
          <div class="tp-error-overlay" id="tpErrorOverlay">
            <div class="tp-error-text">视频加载失败</div>
            <button type="button" class="tp-retry-btn" id="tpRetryBtn">
              <img src="${A.retryIcon}" alt="" />
              <span>点击重试</span>
            </button>
          </div>

          <!-- Buyout Unlock Modal -->
          <div class="tp-modal-backdrop" id="tpBuyoutBackdrop">
            <div class="tp-buyout-sheet" id="tpBuyoutSheet"></div>
          </div>

          <!-- 4-Step First-Time Onboarding Spotlight -->
          <div class="tp-guide-overlay" id="tpGuideOverlay"></div>
        </div>
      `;

      const q = (id) => this.container.querySelector('#' + id);
      this.el = {
        root: q('tpRoot'),
        videoStage: q('tpVideoStage'),
        poster: q('tpPoster'),
        video: q('tpVideo'),
        gesture: q('tpGesture'),
        subtitle: q('tpSubtitle'),
        capsule: q('tpCapsule'),
        coverThumb: q('tpCoverThumb'),
        btnSettings: q('tpBtnSettings'),
        btnClose: q('tpBtnClose'),
        storylinePill: q('tpStorylinePill'),
        baseSpeedBtn: q('tpBaseSpeedBtn'),
        baseSpeedTxt: q('tpBaseSpeedTxt'),
        speedLockedBtn: q('tpSpeedLockedBtn'),
        speedLockedTxt: q('tpSpeedLockedTxt'),
        pauseCenter: q('tpPauseCenter'),
        hud: q('tpHud'),
        hudIcon: q('tpHudIcon'),
        hudFill: q('tpHudFill'),
        trialPill: q('tpTrialPill'),
        scrubPreview: q('tpScrubPreview'),
        scrubImg: q('tpScrubImg'),
        scrubSynopsis: q('tpScrubSynopsis'),
        scrubTime: q('tpScrubTime'),
        speedLockHint: q('tpSpeedLockHint'),
        speedLockHintIcon: q('tpSpeedLockHintIcon'),
        speedLockHintTxt: q('tpSpeedLockHintTxt'),
        speedBottomTxt: q('tpSpeedBottomTxt'),
        railWrap: q('tpRailWrap'),
        railTrack: q('tpRailTrack'),
        expandedWrap: q('tpExpandedWrap'),
        unlockBubble: q('tpUnlockBubble'),
        expandedStrip: q('tpExpandedStrip'),
        expandedSwipeHint: q('tpExpandedSwipeHint'),
        branchLayer: q('tpBranchLayer'),
        treeDrawer: q('tpTreeDrawer'),
        treeAmbient: q('tpTreeAmbient'),
        treeHeader: q('tpTreeHeader'),
        treeHandle: q('tpTreeHandle'),
        chapterTabs: q('tpChapterTabs'),
        backCurrent: q('tpBackCurrent'),
        treeViewport: q('tpTreeViewport'),
        treeCanvas: q('tpTreeCanvas'),
        treeMoreBottom: q('tpTreeMoreBottom'),
        treeMoreTop: q('tpTreeMoreTop'),
        settingsDrawer: q('tpSettingsDrawer'),
        qteOverlay: q('tpQteOverlay'),
        qteTitle: q('tpQteTitle'),
        qteSub: q('tpQteSub'),
        qteRing: q('tpQteRing'),
        qteCount: q('tpQteCount'),
        qteTimer: q('tpQteTimer'),
        endingOverlay: q('tpEndingOverlay'),
        retryBtn: q('tpRetryBtn'),
        buyoutBackdrop: q('tpBuyoutBackdrop'),
        buyoutSheet: q('tpBuyoutSheet'),
        guideOverlay: q('tpGuideOverlay')
      };

      this._bindEvents();
      this._renderAll();
    }

    /* ========== EVENT BINDINGS (STRICT FIGMA 1217 GESTURE & MUTEX RULES) ========== */
    _bindEvents() {
      // Top-right Settings & Close
      this.el.btnSettings.addEventListener('click', (e) => {
        e.stopPropagation();
        this.openSettingsDrawer();
      });

      this.el.btnClose.addEventListener('click', (e) => {
        e.stopPropagation();
        this.showToast('已自动保存当前观看进度');
        this._setVideoPaused(true);
        this.onClose();
      });

      // Degraded Storyline Entry
      this.el.storylinePill.addEventListener('click', (e) => {
        e.stopPropagation();
        this.openTreeDrawer();
      });

      // Subtle Base Speed Pill -> opens settings drawer
      if (this.el.baseSpeedBtn) {
        this.el.baseSpeedBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.openSettingsDrawer();
        });
      }

      // Permanent Locked Speed Badge -> single tap resets speed (Figma 721:85207)
      this.el.speedLockedBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.state.speedLocked = false;
        this._applyPlaybackRate();
        this._syncClasses();
        this.showToast(`已恢复默认倍速 ${this.state.baseSpeed}×`);
      });

      // Trial Pill click -> open buyout directly
      this.el.trialPill.addEventListener('click', (e) => {
        e.stopPropagation();
        this.triggerBuyout();
      });

      // Center Pause Play Icon
      this.el.pauseCenter.addEventListener('click', (e) => {
        e.stopPropagation();
        this._togglePause();
      });

      // Retry Weak Network
      this.el.retryBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.state.errorOpen = false;
        this._syncClasses();
        this._setVideoPaused(false);
        this.showToast('重连成功，继续播放');
      });

      // QTE Tap
      this.el.qteRing.addEventListener('click', (e) => {
        e.stopPropagation();
        this._handleQTETap();
      });

      // Onboarding Tap to advance
      this.el.guideOverlay.addEventListener('click', (e) => {
        e.stopPropagation();
        this.state.guideStep++;
        if (this.state.guideStep >= 4) {
          this.state.guideOpen = false;
          this.el.guideOverlay.classList.remove('is-open');
          this._setVideoPaused(false);
          this._bumpControls();
          this.showToast('新手引导完成，开始体验剧情');
        } else {
          this._renderGuide();
        }
      });

      // Buyout Backdrop Close
      this.el.buyoutBackdrop.addEventListener('click', (e) => {
        if (e.target === this.el.buyoutBackdrop) {
          this.state.buyoutOpen = false;
          this._syncClasses();
          if (!this.state.trialMode || this.state.trialRemaining > 0) {
            this._setVideoPaused(false);
          }
        }
      });

      // Back to Current button in Story Tree
      this.el.backCurrent.addEventListener('click', (e) => {
        e.stopPropagation();
        const curNode = this.episode.nodes[this.state.currentNodeId];
        if (curNode) {
          this.state.treeSelectedChapter = curNode.chapter;
          this._renderTreeDrawer();
          requestAnimationFrame(() => this._scrollTreeToCurrent(true));
        }
      });

      // Landscape Multi-branch overflow pills
      this.el.treeMoreBottom.addEventListener('click', (e) => {
        e.stopPropagation();
        const vp = this.el.treeViewport;
        vp.scrollTo({ top: this._moreBelowTop ?? vp.scrollHeight, behavior: 'smooth' });
      });
      this.el.treeMoreTop.addEventListener('click', (e) => {
        e.stopPropagation();
        this.el.treeViewport.scrollTo({ top: 0, behavior: 'smooth' });
      });

      // Story Tree Scroll Listeners (sync chapter tabs in portrait & overflow pills in landscape)
      this.el.treeViewport.addEventListener('scroll', () => this._handleTreeScroll(), { passive: true });

      // Gesture conflict prevention for Tree Drawer Header (Figma 760:11114 & 801:17259)
      let hdrDragY = null;
      this.el.treeHeader.addEventListener('pointerdown', (e) => {
        if (e.target.closest('.tp-chapter-card')) return;
        hdrDragY = this._eventToLocal(e).y;
      });
      window.addEventListener('pointermove', (e) => {
        if (hdrDragY !== null && this._eventToLocal(e).y - hdrDragY > 44) {
          hdrDragY = null;
          this._closeTreeDrawer();
        }
      });
      window.addEventListener('pointerup', () => { hdrDragY = null; });

      // Expanded swipe hint -> open chapters/tree
      this.el.expandedSwipeHint.addEventListener('click', (e) => {
        e.stopPropagation();
        this.openTreeDrawer();
      });

      // Unified Expanded Story Axis gestures: Playhead Needle Drag + Cross-Segment Scrub + Strip Scroll + Swipe-Up Tree
      this._bindExpandedAxisGestures();

      // Video Stage tap when Settings or Tree is open -> close drawer cleanly!
      this.el.videoStage.addEventListener('click', () => {
        if (this.state.settingsOpen) {
          this.state.settingsOpen = false;
          this._syncClasses();
        } else if (this.state.treeOpen) {
          this._closeTreeDrawer();
        }
      });

      // Swipe down portrait Settings handle to close (bound once to avoid listener leaks)
      let setDragY = null;
      this.el.settingsDrawer.addEventListener('pointerdown', (e) => {
        if (this.state.mode === 'portrait' && e.target.closest('#tpSetHandle')) {
          setDragY = this._eventToLocal(e).y;
        }
      });
      window.addEventListener('pointermove', (e) => {
        if (setDragY !== null && this._eventToLocal(e).y - setDragY > 36) {
          setDragY = null;
          this.state.settingsOpen = false;
          this._syncClasses();
        }
      });
      window.addEventListener('pointerup', () => { setDragY = null; });

      // Collapsed Progress Bar: Light Tap -> Expand Branch Mode; Press & Drag -> Scrub with Preview!
      this._bindRailInteraction();

      // Main Video Area Gestures (Tap Pause, Left Brightness, Right Volume, Long-Press 2x Speed + Swipe Up Lock + Regret!)
      this._bindVideoGestures();

      // Video element ready & cross-WebView (iOS Safari / WeChat / NetEase POPO / Android X5) playback reliability!
      const vid = this.el.video;
      vid.defaultMuted = true;
      vid.muted = true;
      vid.playsInline = true;
      vid.loop = true;

      const revealVideoIfReady = () => {
        if (vid.readyState >= 2 && vid.videoWidth > 0) {
          this.el.videoStage.classList.add('is-video-ready');
        }
      };

      vid.addEventListener('loadedmetadata', () => {
        if (this._pendingSeekTime !== null && this._pendingSeekTime !== undefined) {
          const targetT = this._pendingSeekTime;
          this._pendingSeekTime = null;
          try {
            const maxT = Number.isFinite(vid.duration) && vid.duration > 0.4 ? vid.duration - 0.2 : 4;
            vid.currentTime = Math.max(0, Math.min(targetT, maxT));
          } catch (_) {}
        }
        this._applyPlaybackRate();
        if (!this.state.paused) this._ensureVideoPlaying();
      });

      vid.addEventListener('loadeddata', () => {
        revealVideoIfReady();
        if (!this.state.paused && vid.paused) this._ensureVideoPlaying();
      });
      vid.addEventListener('canplay', () => {
        revealVideoIfReady();
        if (!this.state.paused && vid.paused) this._ensureVideoPlaying();
      });
      vid.addEventListener('playing', revealVideoIfReady);
      vid.addEventListener('timeupdate', revealVideoIfReady);
      vid.addEventListener('error', () => {
        this.el.videoStage.classList.remove('is-video-ready');
      });

      // Unlock autoplay seamlessly on first touch in strict WebViews (WeChat / POPO / iOS Low Power Mode)
      this._onUnlockGesture = () => {
        if (!this.state.paused && vid.paused) {
          this._ensureVideoPlaying();
        }
      };
      document.addEventListener('touchstart', this._onUnlockGesture, { capture: true, passive: true });
      document.addEventListener('pointerdown', this._onUnlockGesture, { capture: true, passive: true });

      this._onWeixinReady = () => {
        if (!this.state.paused) this._ensureVideoPlaying();
      };
      document.addEventListener('WeixinJSBridgeReady', this._onWeixinReady);

      // Keep Story Tree & Expanded Axis centered cleanly on viewport resize / mobile address-bar toggle / orientation change
      this._onWindowResize = () => {
        if (this.state.treeOpen) {
          requestAnimationFrame(() => {
            this._renderTreeDrawer();
            this._scrollTreeToCurrent(false);
          });
        } else if (this.state.expanded && !this.state.axisScrubbing) {
          requestAnimationFrame(() => this._centerExpandedPlayhead(false));
        }
      };
      window.addEventListener('resize', this._onWindowResize);
    }

    /* ========== VISUAL COORDINATE HELPERS (SUPPORTS NORMAL + 90° ROTATED MOBILE LANDSCAPE) ========== */
    _isRotated90() {
      const phone = this.el.root.closest('.tm-phone');
      return Boolean(phone && phone.classList.contains('is-mobile-rotated'));
    }

    _eventToLocal(e) {
      const rect = this.el.root.getBoundingClientRect();
      if (this._isRotated90()) {
        return {
          x: e.clientY - rect.top,
          y: rect.right - e.clientX,
          w: Math.max(1, rect.height),
          h: Math.max(1, rect.width)
        };
      }
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        w: Math.max(1, rect.width),
        h: Math.max(1, rect.height)
      };
    }

    _eventRatioX(e, el) {
      const r = el.getBoundingClientRect();
      if (this._isRotated90()) {
        return Math.max(0, Math.min(1, (e.clientY - r.top) / Math.max(1, r.height)));
      }
      return Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width)));
    }

    _bindVideoGestures() {
      let ptr = null;
      let holdTimer = null;

      const clearHold = () => {
        if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
      };

      this.el.gesture.addEventListener('pointerdown', (e) => {
        // Close settings or tree drawer if tapping upper video area!
        if (this.state.settingsOpen) {
          this.state.settingsOpen = false;
          this._syncClasses();
          return;
        }
        if (this.state.treeOpen) {
          this._closeTreeDrawer();
          return;
        }
        if (this.state.guideOpen || this.state.errorOpen || this.state.buyoutOpen || this.state.endingOpen) return;

        const pt = this._eventToLocal(e);
        const relX = pt.x / pt.w;
        const side = relX < 0.5 ? 'left' : 'right';

        ptr = {
          id: e.pointerId,
          startX: pt.x,
          startY: pt.y,
          side,
          intent: 'pending', // 'pending' | 'brightness' | 'volume' | 'speed'
          startVal: side === 'left' ? this.state.brightness : this.state.volume,
          t0: Date.now()
        };
        this.el.gesture.setPointerCapture(e.pointerId);

        // Long-press >= 350ms on either side triggers 2.0x speed (only if playing & not in branch/QTE/expanded)
        if (!this.state.paused && !this.state.branchOpen && !this.state.qteOpen && !this.state.expanded) {
          holdTimer = setTimeout(() => {
            if (!ptr || ptr.intent !== 'pending') return;
            ptr.intent = 'speed';
            this.state.holdingSpeed = true;
            this.state.lockArmed = false;
            this._applyPlaybackRate();
            this._updateSpeedHintUI();
            this._syncClasses();
          }, 350);
        }
      });

      this.el.gesture.addEventListener('pointermove', (e) => {
        if (!ptr || e.pointerId !== ptr.id) return;
        const pt = this._eventToLocal(e);
        const dx = pt.x - ptr.startX;
        const dy = pt.y - ptr.startY;

        // Figma 820:3020 Mutex Rule:
        // Moving >10px BEFORE hold threshold => locks into Brightness (left) / Volume (right) and cancels long-press!
        if (ptr.intent === 'pending' && Math.hypot(dx, dy) > 10) {
          clearHold();
          if (Math.abs(dy) >= Math.abs(dx) && !this.state.branchOpen && !this.state.qteOpen) {
            ptr.intent = ptr.side === 'left' ? 'brightness' : 'volume';
          } else {
            ptr.intent = 'cancelled';
          }
        }

        if (ptr.intent === 'brightness') {
          const next = Math.max(0.35, Math.min(1.25, ptr.startVal - dy / 220));
          this.state.brightness = next;
          this.el.videoStage.style.filter = `brightness(${next.toFixed(2)})`;
          this._showHud('brightness', (next - 0.35) / 0.9);
        } else if (ptr.intent === 'volume') {
          this._userAdjustedVolume = true;
          const next = Math.max(0, Math.min(1, ptr.startVal - dy / 220));
          this.state.volume = next;
          this.el.video.volume = next;
          this.el.video.muted = next === 0;
          this._showHud('volume', next);
        } else if (ptr.intent === 'speed' && this.state.mode === 'portrait') {
          // Figma 820:3020: Swipe up >= 42px arms lock; regret path sliding back down cancels lock!
          const upDist = ptr.startY - pt.y;
          const armed = upDist >= 42;
          if (armed !== this.state.lockArmed) {
            this.state.lockArmed = armed;
            this._updateSpeedHintUI();
            this._syncClasses();
          }
        }
      });

      const finishPtr = (e) => {
        if (!ptr || e.pointerId !== ptr.id) return;
        clearHold();
        const wasIntent = ptr.intent;
        ptr = null;

        if (wasIntent === 'speed') {
          this.state.holdingSpeed = false;
          if (this.state.mode === 'portrait' && this.state.lockArmed) {
            this.state.speedLocked = true;
            this.state.lockedSpeed = 2.0;
            this.showToast('已锁定 2.0× 倍速播放（点击右上角可取消）');
          }
          this.state.lockArmed = false;
          this._applyPlaybackRate();
          this._syncClasses();
          return;
        }

        if (wasIntent === 'pending') {
          // Clean Tap on Video Area!
          // Figma 865:9355: If Expanded Branch Mode is open:
          if (this.state.expanded) {
            if (this.state.branchOpen && this.state.branchSource === 'timeline') {
              // Figma 829:17992: Dismissing historical branch tray preserves current playback!
              this.state.branchOpen = false;
              this.state.branchSource = null;
              this.state.branchId = null;
              this.state.expanded = false;
              this._syncClasses();
              this._renderAll();
              return;
            }
            if (this.state.paused) {
              // Paused in Branch Mode -> tapping resumes & auto-collapses Branch Mode!
              this.state.expanded = false;
              this._setVideoPaused(false);
              this._syncClasses();
              this._bumpControls();
              return;
            }
            // Playing in Branch Mode -> tapping collapses Branch Mode WITHOUT pausing!
            this.state.expanded = false;
            this._syncClasses();
            this._bumpControls();
            return;
          }

          // Figma 865:9907: During natural Branch or QTE node, tapping video does NOT pause; only reveals timeline/controls!
          if (this.state.branchOpen || this.state.qteOpen) {
            this._bumpControls();
            return;
          }

          // Standard Tap -> Toggle Pause + Activate Progress Bar & Top-Right Capsule!
          this._togglePause();
        }
      };

      this.el.gesture.addEventListener('pointerup', finishPtr);
      this.el.gesture.addEventListener('pointercancel', finishPtr);
    }

    _bindRailInteraction() {
      let drag = null;

      this.el.railWrap.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        const pt = this._eventToLocal(e);
        const bodyEl = this.el.railTrack.querySelector('.tp-rail-body') || this.el.railTrack;
        const trackRect = bodyEl.getBoundingClientRect();
        const trackVisW = Math.max(1, this._isRotated90() ? trackRect.height : trackRect.width);
        const m = this._getLiveRailMetrics();
        const startRatio = m.furthestTotal > 0
          ? (this._getCurrentTotalTime() / m.furthestTotal) * m.watchedRatioMax
          : 0;
        drag = {
          id: e.pointerId,
          startX: pt.x,
          startY: pt.y,
          trackVisW,
          startRatio,
          moved: false
        };
        this.el.railWrap.setPointerCapture(e.pointerId);
      });

      this.el.railWrap.addEventListener('pointermove', (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        const pt = this._eventToLocal(e);
        const dx = pt.x - drag.startX;
        if (!drag.moved && Math.abs(dx) > 6) {
          drag.moved = true;
          this.state.scrubbing = true;
          this._syncClasses();
        }
        if (drag.moved) {
          // Relative Displacement Scrubbing (抖音式相对位移拖拽): starts from current playhead, never jumps under finger!
          const rawRatio = Math.max(0, drag.startRatio + dx / drag.trackVisW);
          this._applyScrubRatio(rawRatio);
        }
      });

      const endRail = (e, cancelled = false) => {
        if (!drag || e.pointerId !== drag.id) return;
        const wasMoved = drag.moved;
        drag = null;

        if (cancelled) {
          if (wasMoved) {
            this.state.scrubbing = false;
            this._commitScrub();
            this._syncClasses();
          }
          return;
        }

        if (!wasMoved) {
          // Light tap on collapsed progress bar!
          if (this.state.treeOpen) return;
          if (this.state.degraded) {
            // Degraded simple drama: jump directly to tapped position!
            const bodyEl = this.el.railTrack.querySelector('.tp-rail-body') || this.el.railTrack;
            const ratio = this._eventRatioX(e, bodyEl);
            this._applyScrubRatio(ratio);
            this._commitScrub();
            return;
          }
          // Figma 721:83748: Light tap expands Branch Mode timeline & auto-centers playhead!
          if (this.state.branchOpen && this.state.branchSource === 'natural') {
            this.showToast('请先完成当前分支选择');
            return;
          }
          this.openExpandedAxis();
          return;
        }

        // Finish Drag Scrubbing
        this.state.scrubbing = false;
        this._commitScrub();
        this._syncClasses();
      };

      this.el.railWrap.addEventListener('pointerup', (e) => endRail(e, false));
      this.el.railWrap.addEventListener('pointercancel', (e) => endRail(e, true));
    }

    /* ========== EXPANDED STORY AXIS: SMOOTH POINTER SCRUB + CROSS-SEGMENT GLIDE + AUTO-CENTER ========== */
    _bindExpandedAxisGestures() {
      const strip = this.el.expandedStrip;
      let drag = null;
      let autoPanRaf = null;

      const stopAutoPan = () => {
        if (autoPanRaf) {
          cancelAnimationFrame(autoPanRaf);
          autoPanRaf = null;
        }
      };

      const startAutoPanLoop = () => {
        if (autoPanRaf) return;
        const step = () => {
          if (!drag || !drag.scrubbing) {
            autoPanRaf = null;
            return;
          }
          const margin = 42;
          let delta = 0;
          if (drag.lastStripVisX < margin) {
            delta = -Math.max(2, (margin - drag.lastStripVisX) * 0.22);
          } else if (drag.lastStripVisX > drag.stripVisW - margin) {
            delta = Math.max(2, (drag.lastStripVisX - (drag.stripVisW - margin)) * 0.22);
          }
          if (delta !== 0) {
            const before = strip.scrollLeft;
            strip.scrollLeft = Math.max(0, Math.min(strip.scrollWidth - strip.clientWidth, before + delta));
            if (strip.scrollLeft !== before) {
              this._scrubExpandedAtStripX(drag.lastStripVisX + strip.scrollLeft, drag.lastStripVisX);
            }
          }
          autoPanRaf = requestAnimationFrame(step);
        };
        autoPanRaf = requestAnimationFrame(step);
      };

      // Swipe UP anywhere on expandedWrap (including bottom hint) opens Chapters & Story Tree
      let wrapSwipe = null;
      this.el.expandedWrap.addEventListener('pointerdown', (e) => {
        if (!this.state.expanded || this.state.treeOpen || this.state.settingsOpen) return;
        if (e.target.closest('[data-needle-hit]') || e.target.closest('.tp-clip-card.is-current')) return;
        const pt = this._eventToLocal(e);
        wrapSwipe = { id: e.pointerId, startX: pt.x, startY: pt.y, lastX: pt.x, scrollStart: strip.scrollLeft, isManualPan: this._isRotated90() };
        this._resetExpandAutoHide();
      });

      this.el.expandedWrap.addEventListener('pointermove', (e) => {
        if (!wrapSwipe || e.pointerId !== wrapSwipe.id || (drag && drag.scrubbing)) return;
        const pt = this._eventToLocal(e);
        const dy = wrapSwipe.startY - pt.y;
        const dx = pt.x - wrapSwipe.startX;
        if (dy > 42 && dy > Math.abs(dx) * 1.3) {
          wrapSwipe = null;
          this.openTreeDrawer();
          return;
        }
        // In 90°-rotated mobile mode, smoothly drive horizontal strip scroll from visual dx!
        if (wrapSwipe.isManualPan && Math.abs(dx) > 4) {
          strip.scrollLeft = wrapSwipe.scrollStart - dx;
        }
      });

      const endWrapSwipe = () => { wrapSwipe = null; };
      this.el.expandedWrap.addEventListener('pointerup', endWrapSwipe);
      this.el.expandedWrap.addEventListener('pointercancel', endWrapSwipe);

      // Direct Needle & Active Card Scrubbing (captured on strip so live segment switching NEVER loses capture!)
      strip.addEventListener('pointerdown', (e) => {
        if (!this.state.expanded || this.state.treeOpen || this.state.settingsOpen) return;
        const needleHit = e.target.closest('[data-needle-hit]');
        const activeCard = e.target.closest('.tp-clip-card.is-current');
        if (!needleHit && !activeCard) return;

        e.stopPropagation();
        this._resetExpandAutoHide();
        const pt = this._eventToLocal(e);
        const stripRect = strip.getBoundingClientRect();
        const stripVisW = this._isRotated90() ? stripRect.height : stripRect.width;
        const stripVisStart = this._isRotated90() ? stripRect.top : stripRect.left;
        const visX = (this._isRotated90() ? e.clientY : e.clientX) - stripVisStart;

        drag = {
          id: e.pointerId,
          fromNeedle: Boolean(needleHit),
          cardId: activeCard ? activeCard.dataset.clipId : this.state.currentNodeId,
          startX: pt.x,
          startY: pt.y,
          stripVisStart,
          stripVisW,
          lastStripVisX: visX,
          moved: false,
          scrubbing: false
        };

        try { strip.setPointerCapture(e.pointerId); } catch (_) {}

        // Grabbing the needle directly arms immediate zero-latency scrub!
        if (drag.fromNeedle) {
          drag.scrubbing = true;
          this.state.scrubbing = true;
          this.state.axisScrubbing = true;
          this._syncClasses();
          this._scrubExpandedAtStripX(visX + strip.scrollLeft, visX);
          startAutoPanLoop();
        }
      });

      strip.addEventListener('pointermove', (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        e.stopPropagation();
        const pt = this._eventToLocal(e);
        const dx = pt.x - drag.startX;
        const dy = drag.startY - pt.y;
        const visX = (this._isRotated90() ? e.clientY : e.clientX) - drag.stripVisStart;
        drag.lastStripVisX = visX;

        if (!drag.scrubbing) {
          // Clean upward swipe on active card -> open Story Tree instead of scrubbing!
          if (!drag.fromNeedle && dy > 38 && dy > Math.abs(dx) * 1.4) {
            try { strip.releasePointerCapture(e.pointerId); } catch (_) {}
            drag = null;
            this.openTreeDrawer();
            return;
          }
          if (Math.abs(dx) > 4) {
            drag.moved = true;
            drag.scrubbing = true;
            this.state.scrubbing = true;
            this.state.axisScrubbing = true;
            this._syncClasses();
            startAutoPanLoop();
          }
        }

        if (drag.scrubbing) {
          if (Math.abs(dx) > 2) drag.moved = true;
          this._scrubExpandedAtStripX(visX + strip.scrollLeft, visX);
        }
      });

      const finishAxisDrag = (e, cancelled = false) => {
        if (!drag || e.pointerId !== drag.id) return;
        stopAutoPan();
        const info = drag;
        drag = null;
        try { strip.releasePointerCapture(e.pointerId); } catch (_) {}

        if (info.scrubbing) {
          this.state.scrubbing = false;
          this.state.axisScrubbing = false;
          this._syncClasses();
          if (info.moved || info.fromNeedle) {
            this._loadNode(this.state.currentNodeId, this.state.currentTime, !this.state.paused);
            this._renderExpandedStrip({ center: 'smooth' });
          }
          this._resetExpandAutoHide();
          return;
        }

        // Only treat an un-cancelled, un-moved release on the active card body as tap-to-restart!
        if (!cancelled && !info.moved && !info.fromNeedle && info.cardId) {
          this._loadNode(info.cardId, 0, true);
          this._renderExpandedStrip({ center: 'smooth' });
          this._resetExpandAutoHide();
          this.showToast(`从「${this.episode.nodes[info.cardId].title}」开头重新播放`);
        }
      };

      strip.addEventListener('pointerup', (e) => finishAxisDrag(e, false));
      strip.addEventListener('pointercancel', (e) => finishAxisDrag(e, true));
    }

    _scrubExpandedAtStripX(stripX, viewportVisX) {
      const strip = this.el.expandedStrip;
      const cards = [...strip.querySelectorAll('.tp-clip-card[data-clip-id]')];
      if (!cards.length) return;

      // Determine which watched segment card stripX maps into (allows smooth cross-segment dragging!)
      let targetCard = cards[0];
      let hitLockedRight = false;

      const lockedCard = strip.querySelector('.tp-clip-card.is-locked-buy');
      if (lockedCard && stripX >= lockedCard.offsetLeft) {
        hitLockedRight = true;
      }

      for (let i = 0; i < cards.length; i++) {
        const c = cards[i];
        const left = c.offsetLeft;
        const right = left + c.offsetWidth;
        if (stripX < left) {
          targetCard = i === 0 ? c : cards[i - 1];
          break;
        }
        targetCard = c;
        if (stripX <= right) break;
      }

      let nid = targetCard.dataset.clipId;
      let pathIdx = this.state.path.indexOf(nid);
      const node = this.episode.nodes[nid];
      if (!node) return;

      let localRatio = Math.max(0, Math.min(1, (stripX - targetCard.offsetLeft) / Math.max(1, targetCard.offsetWidth)));
      const isFrontierCard = pathIdx === this.state.furthestPathIndex;
      const cardSpanSec = isFrontierCard ? Math.max(0.5, this.state.furthestTimeInLast) : node.dur;
      let localTime = localRatio * cardSpanSec;

      // Strict unviewed future boundary clamp (Figma 872:24738 & 1015:16638)
      if (hitLockedRight || pathIdx > this.state.furthestPathIndex) {
        pathIdx = this.state.furthestPathIndex;
        nid = this.state.path[pathIdx];
        targetCard = strip.querySelector(`.tp-clip-card[data-clip-id="${nid}"]`) || targetCard;
        localTime = this.state.furthestTimeInLast;
        this._showUnlockBubble(viewportVisX);
      } else if (isFrontierCard) {
        const maxT = this.state.furthestTimeInLast;
        if (stripX > targetCard.offsetLeft + targetCard.offsetWidth + 4) {
          localTime = Math.min(node.dur, maxT);
          this._showUnlockBubble(viewportVisX);
        }
      }

      // If dragged smoothly across into another segment card, move active styling & needle IN-PLACE without losing pointer capture!
      if (nid !== this.state.currentNodeId) {
        this._transferActiveCardInPlace(nid);
      }

      this.state.currentNodeId = nid;
      this.state.currentTime = localTime;
      this._updateActiveClipProgress();
      this._renderCollapsedRail(nid, localTime);

      const curNode = this.episode.nodes[nid];
      if (curNode) {
        const frameSrc = this._getScrubFrameUrl(curNode, localTime);
        if (frameSrc && this.el.scrubImg.getAttribute('src') !== frameSrc) {
          this.el.scrubImg.src = frameSrc;
        }
        this.el.scrubSynopsis.textContent = curNode.synopsis || curNode.title;
        this.el.scrubTime.innerHTML = `${fmtTime(this._getCurrentTotalTime())}<span>/${fmtTime(this._getTotalPathDuration())}</span>`;
      }
    }

    _transferActiveCardInPlace(nextNid) {
      const strip = this.el.expandedStrip;
      const oldCard = strip.querySelector('.tp-clip-card.is-current');
      const newCard = strip.querySelector(`.tp-clip-card[data-clip-id="${nextNid}"]`);
      if (!newCard || oldCard === newCard) return;

      const needleHit = oldCard ? oldCard.querySelector('.tp-clip-needle-hit') : null;
      const redFill = oldCard ? oldCard.querySelector('.tp-clip-red-fill') : null;

      if (oldCard) {
        oldCard.classList.remove('is-current');
        const oldFm = this._getFrontierCardMetrics(oldCard.dataset.clipId, false);
        oldCard.classList.toggle('is-frontier', oldFm.isFrontier);
        oldCard.style.width = oldFm.widthPx !== null ? `${oldFm.widthPx}px` : '';
        const inner = oldCard.querySelector('.tp-clip-inner');
        if (inner) {
          while (inner.firstChild) {
            if (inner.firstChild === redFill) inner.removeChild(redFill);
            else oldCard.appendChild(inner.firstChild);
          }
          inner.remove();
        }
      }

      newCard.classList.add('is-current');
      const newFm = this._getFrontierCardMetrics(nextNid, true);
      newCard.classList.toggle('is-frontier', newFm.isFrontier);
      newCard.style.width = newFm.widthPx !== null ? `${newFm.widthPx}px` : '';
      let inner = newCard.querySelector('.tp-clip-inner');
      if (!inner) {
        inner = document.createElement('div');
        inner.className = 'tp-clip-inner';
        while (newCard.firstChild) inner.appendChild(newCard.firstChild);
        newCard.appendChild(inner);
      }
      const fill = redFill || document.createElement('div');
      fill.className = 'tp-clip-red-fill';
      inner.appendChild(fill);

      if (needleHit) {
        newCard.appendChild(needleHit);
      } else {
        const hit = document.createElement('div');
        hit.className = 'tp-clip-needle-hit';
        hit.dataset.needleHit = '1';
        hit.innerHTML = `<img class="tp-clip-needle" src="${A.playheadNeedle}" alt="" />`;
        newCard.appendChild(hit);
      }
    }

    _preloadEpisodeFrames() {
      const seen = new Set();
      Object.values(this.episode.nodes || {}).forEach((n) => {
        if (n.type) return;
        const list = Array.isArray(n.frames) ? n.frames : [n.thumb, n.preview].filter(Boolean);
        list.forEach((src) => {
          if (!src || seen.has(src)) return;
          seen.add(src);
          const img = new Image();
          img.decoding = 'async';
          img.src = src;
        });
      });
    }

    _getScrubFrameUrl(node, localTime) {
      if (!node) return '';
      if (Array.isArray(node.frames) && node.frames.length) {
        const dur = Math.max(0.1, node.dur || 12);
        const ratio = Math.max(0, Math.min(0.999, localTime / dur));
        const idx = Math.floor(ratio * node.frames.length);
        return node.frames[idx];
      }
      return node.preview || node.thumb || '';
    }

    _showUnlockBubble(visX = null) {
      const now = Date.now();
      if (now - this._lastUnlockAt < 1800) return;
      this._lastUnlockAt = now;
      const b = this.el.unlockBubble;
      if (!b) return;
      const wrapW = this.el.expandedWrap.clientWidth || 390;
      const x = visX !== null ? Math.max(76, Math.min(wrapW - 76, visX)) : wrapW * 0.65;
      b.style.left = `${x}px`;
      b.classList.add('is-show');
      this.el.root.classList.add('is-unlock-bubble-open');
      clearTimeout(this._timers.unlockBubble);
      this._timers.unlockBubble = setTimeout(() => {
        b.classList.remove('is-show');
        this.el.root.classList.remove('is-unlock-bubble-open');
      }, 2000);
    }

    _measureRailThumbLocalX() {
      const thumb = this.el.railTrack?.querySelector('.tp-rail-thumb');
      if (!thumb) return null;
      const rootRect = this.el.root.getBoundingClientRect();
      const tRect = thumb.getBoundingClientRect();
      if (!tRect.width && !tRect.height) return null;
      if (this._isRotated90()) {
        return (tRect.top + tRect.height / 2) - rootRect.top;
      }
      return (tRect.left + tRect.width / 2) - rootRect.left;
    }

    _getFrontierCardMetrics(nid, isCur) {
      const pathIdx = this.state.path.indexOf(nid);
      const isFrontier = pathIdx === this.state.furthestPathIndex;
      const node = this.episode.nodes[nid];
      const dur = Math.max(1, node?.dur || 12);
      if (isFrontier) {
        // Frontier card grows smoothly from minW to fullW as furthestTimeInLast grows — ZERO unwatched area right of needle!
        const watchedSpan = Math.max(0.5, Math.min(dur, this.state.furthestTimeInLast));
        const watchedFrac = Math.max(0, Math.min(1, watchedSpan / dur));
        const fullW = isCur
          ? (this.state.mode === 'landscape' ? 168 : 161)
          : (this.state.mode === 'landscape' ? 110 : 88);
        const minW = isCur ? 54 : 46;
        const widthPx = Math.round(minW + (fullW - minW) * watchedFrac);
        const pct = isCur ? Math.max(4, Math.min(100, (this.state.currentTime / watchedSpan) * 100)) : 0;
        return { isFrontier: true, widthPx, pct, spanSec: watchedSpan };
      }
      const pct = isCur ? Math.max(4, Math.min(96, (this.state.currentTime / dur) * 100)) : 0;
      return { isFrontier: false, widthPx: null, pct, spanSec: dur };
    }

    _centerExpandedPlayhead(smooth = false, preferredX = null) {
      const strip = this.el.expandedStrip;
      if (!strip || !this.state.expanded) return;
      const curCard = strip.querySelector('.tp-clip-card.is-current');
      if (!curCard) return;
      const fm = this._getFrontierCardMetrics(this.state.currentNodeId, true);
      const ratio = fm.pct / 100;
      const needleX = curCard.offsetLeft + curCard.offsetWidth * ratio;
      const stripW = strip.clientWidth || this.el.root.clientWidth || 402;

      // Sync expanded needle horizontal screen position to the EXACT collapsed progress bar thumb position!
      let targetScreenX = preferredX;
      if (targetScreenX === null || !Number.isFinite(targetScreenX)) {
        const m = this._getLiveRailMetrics();
        const progressRatio = m.furthestTotal > 0
          ? Math.max(0, Math.min(1, (this._getCurrentTotalTime() / m.furthestTotal) * m.watchedRatioMax))
          : 0.5;
        const padL = this.state.mode === 'landscape' ? 32 : 18;
        const bodyW = Math.max(120, stripW - padL * 2 - 33);
        targetScreenX = padL + progressRatio * bodyW;
      }

      // Match right margin to the exact trailing space right of collapsed progress bar dot (e.g. `····` width)
      // so when playing at the frontier, the needle lands at the EXACT same X coordinate as the collapsed rail dot!
      const hasRightPlaceholder = Boolean(strip.querySelector('.tp-clip-card.is-skeleton-locked, .tp-clip-card.is-locked-buy'));
      if (!hasRightPlaceholder) {
        const rightPad = Math.max(24, Math.min(140, Math.round(stripW - targetScreenX)));
        strip.style.paddingRight = `${rightPad}px`;
      } else {
        strip.style.paddingRight = '';
      }

      const maxScroll = Math.max(0, strip.scrollWidth - stripW);
      const desiredScroll = needleX - targetScreenX;
      const targetLeft = Math.max(0, Math.min(maxScroll, desiredScroll));
      strip.scrollTo({ left: targetLeft, behavior: smooth ? 'smooth' : 'auto' });
    }

    /* ========== SCRUBBING & BOUNDARY RULES (Figma 692:82981 & 829:22628 & 829:22629) ========== */
    _getTotalPathDuration() {
      return this.state.path.reduce((sum, nid) => sum + (this.episode.nodes[nid]?.dur || 12), 0);
    }

    _getFurthestWatchedTotal() {
      let sum = 0;
      for (let i = 0; i < this.state.path.length; i++) {
        const dur = this.episode.nodes[this.state.path[i]]?.dur || 12;
        if (i < this.state.furthestPathIndex) sum += dur;
        else if (i === this.state.furthestPathIndex) sum += Math.min(dur, this.state.furthestTimeInLast);
      }
      return sum;
    }

    _getCurrentTotalTime() {
      let sum = 0;
      for (const nid of this.state.path) {
        if (nid === this.state.currentNodeId) {
          sum += this.state.currentTime;
          break;
        }
        sum += this.episode.nodes[nid]?.dur || 12;
      }
      return sum;
    }

    /* ========== LIVE-STREAM ANCHORED RAIL METRICS (grows flush up to left edge of `····`, then compresses left!) ========== */
    _getLiveRailMetrics() {
      const ANCHOR_RATIO = 1.0; // Flush directly against the left edge of `····` (or orange trial block) with zero wasted gray gap!
      const SINGLE_WINDOW_SEC = 42; // Rolling window before playhead anchors right next to `····`
      const furthestTotal = Math.max(0.5, this._getFurthestWatchedTotal());
      const watchedSpanSec = Math.max(SINGLE_WINDOW_SEC, furthestTotal);
      const watchedRatioMax = Math.min(ANCHOR_RATIO, (furthestTotal / watchedSpanSec) * ANCHOR_RATIO);
      return {
        anchorRatio: ANCHOR_RATIO,
        windowSec: SINGLE_WINDOW_SEC,
        furthestTotal,
        watchedSpanSec,
        watchedRatioMax
      };
    }

    _applyScrubRatio(ratio) {
      const m = this._getLiveRailMetrics();
      const total = this._getTotalPathDuration();
      const maxWatched = m.furthestTotal;
      let targetTotal = m.watchedRatioMax > 0 ? (ratio / m.watchedRatioMax) * maxWatched : 0;

      // Figma 829:22629 & 692:82981: Cannot scrub into future unwatched or locked trial block!
      if (this.state.trialMode && !this.state.purchased && ratio > m.anchorRatio + 0.01) {
        this._throttleToast('不可拖入未解锁区块，解锁后可观看完整剧情');
        targetTotal = maxWatched;
      } else if (ratio > m.watchedRatioMax + 0.012 || targetTotal > maxWatched + 0.25) {
        this._throttleToast('暂不可跳过当前进度拖动未看剧情');
        targetTotal = maxWatched;
      }
      targetTotal = Math.max(0, Math.min(maxWatched, targetTotal));

      // Resolve which node & time targetTotal corresponds to, and detect branch dot proximity
      let acc = 0;
      let chosenNodeId = this.state.path[0];
      let chosenLocalTime = 0;
      let nearBranchId = null;

      for (let i = 0; i < this.state.path.length; i++) {
        const nid = this.state.path[i];
        const node = this.episode.nodes[nid];
        const dur = node?.dur || 12;
        if (targetTotal <= acc + dur || i === this.state.path.length - 1) {
          chosenNodeId = nid;
          chosenLocalTime = Math.max(0, Math.min(dur - 0.1, targetTotal - acc));
          // Check if released right near the end branch dot of this node
          if (node.nextBranch && Math.abs((acc + dur) - targetTotal) < 0.75) {
            nearBranchId = node.nextBranch;
          }
          break;
        }
        acc += dur;
      }

      this.state.scrubTarget = { nodeId: chosenNodeId, time: chosenLocalTime, total: targetTotal, nearBranchId };
      const targetNode = this.episode.nodes[chosenNodeId];

      // Update Scrub Preview Card UI (real chronological video frame at exact scrubbed timestamp!)
      if (!this.state.treeOpen && targetNode) {
        const frameSrc = this._getScrubFrameUrl(targetNode, chosenLocalTime);
        if (frameSrc && this.el.scrubImg.getAttribute('src') !== frameSrc) {
          this.el.scrubImg.src = frameSrc;
        }
        this.el.scrubSynopsis.textContent = targetNode.synopsis || targetNode.title;
        this.el.scrubTime.innerHTML = `${fmtTime(targetTotal)}<span>/${fmtTime(total)}</span>`;
      }

      // Live update progress bar fill
      this._renderCollapsedRail(chosenNodeId, chosenLocalTime);

      // Figma 693:26145: When Tree Drawer is open, dragging progress bar live-updates tree highlight!
      if (this.state.treeOpen && chosenNodeId !== this.state.currentNodeId) {
        this._loadNode(chosenNodeId, chosenLocalTime, !this.state.paused);
        this.state.treeSelectedChapter = targetNode.chapter;
        this._renderTreeDrawer();
      }
    }

    _commitScrub() {
      const target = this.state.scrubTarget;
      this.state.scrubTarget = null;
      if (!target) return;

      // Figma 829:22628: Only releasing ON a branch dot opens its branch tray!
      if (target.nearBranchId && !this.state.degraded && !this.state.treeOpen) {
        this.state.expanded = true;
        this._openBranch(target.nearBranchId, 'timeline', 170);
        return;
      }

      this._loadNode(target.nodeId, target.time, !this.state.paused);
      this._renderAll();
      this._bumpControls();
    }

    /* ========== PLAYBACK ENGINE & CLOCK ========== */
    _ensureVideoPlaying() {
      const vid = this.el.video;
      if (!vid || this.state.paused) return;
      // Keep muted during autoplay so iOS Safari / WeChat / POPO / Android WebView never block playback
      if (!this._userAdjustedVolume) {
        vid.muted = true;
      }
      const p = vid.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          // If unmuted autoplay was rejected by WebView, retry muted immediately
          if (!vid.muted) {
            vid.muted = true;
            vid.play().catch(() => {});
          }
        });
      }
    }

    _loadNode(nodeId, startTime = 0, autoplay = true) {
      const node = this.episode.nodes[nodeId];
      if (!node) return;
      this.state.currentNodeId = nodeId;
      this.state.currentTime = startTime;
      this.state.visited.add(nodeId);

      // Update furthest progress tracking
      const idx = this.state.path.indexOf(nodeId);
      if (idx > this.state.furthestPathIndex) {
        this.state.furthestPathIndex = idx;
        this.state.furthestTimeInLast = Math.max(startTime, 1);
      }

      const posterUrl = this._getScrubFrameUrl(node, startTime) || node.thumb || this.episode.backdrop;
      this.el.poster.src = posterUrl;
      this.el.video.poster = posterUrl;

      const srcChanged = this.el.video.dataset.src !== node.video;
      const safeStart = Math.max(0, Math.min(startTime, 4));
      if (srcChanged) {
        this.el.videoStage.classList.remove('is-video-ready');
        this._pendingSeekTime = safeStart > 0.2 ? safeStart : null;
        this.el.video.dataset.src = node.video;
        this.el.video.src = node.video;
        this.el.video.load();
      } else {
        this._pendingSeekTime = null;
        if (this.el.video.readyState >= 1) {
          try {
            const maxT = Number.isFinite(this.el.video.duration) && this.el.video.duration > 0.4 ? this.el.video.duration - 0.2 : 4;
            this.el.video.currentTime = Math.max(0, Math.min(safeStart, maxT));
          } catch (_) {}
        } else {
          this._pendingSeekTime = safeStart > 0.2 ? safeStart : null;
        }
        if (this.el.video.readyState >= 2 && this.el.video.videoWidth > 0) {
          this.el.videoStage.classList.add('is-video-ready');
        }
      }

      this.el.video.volume = this.state.volume;
      this._applyPlaybackRate();

      if (autoplay) {
        this._setVideoPaused(false);
      } else {
        this._setVideoPaused(true);
      }

      this._updateSubtitle();
      this._renderCollapsedRail();
      if (this.state.expanded && !this.state.axisScrubbing) this._renderExpandedStrip({ center: 'smooth' });
      if (this.state.treeOpen) this._renderTreeDrawer();
    }

    _setVideoPaused(paused) {
      this.state.paused = paused;
      if (paused) {
        this.el.video.pause();
      } else {
        this._ensureVideoPlaying();
      }
      this._syncClasses();
    }

    _togglePause() {
      const next = !this.state.paused;
      this._setVideoPaused(next);
      if (next) {
        this.state.controlsVisible = true;
        clearTimeout(this._timers.controls);
      } else {
        this._bumpControls();
      }
      this._syncClasses();
    }

    _applyPlaybackRate() {
      let rate = this.state.baseSpeed;
      // Figma 721:84623: Locked speed temporarily pauses at Branch/QTE, resumes after!
      if (this.state.holdingSpeed) {
        rate = 2.0;
      } else if (this.state.speedLocked && !this.state.branchOpen && !this.state.qteOpen) {
        rate = this.state.lockedSpeed;
      }
      try {
        this.el.video.playbackRate = rate;
      } catch (_) {}
      this.el.speedLockedTxt.textContent = `${this.state.lockedSpeed.toFixed(1)}倍速播放中`;
      this.el.speedBottomTxt.textContent = `2.0倍速播放中`;
    }

    _startClock() {
      clearInterval(this._timers.tick);
      this._timers.tick = setInterval(() => {
        if (this.state.paused || this.state.scrubbing || this.state.guideOpen || this.state.errorOpen || this.state.buyoutOpen || this.state.endingOpen || this.state.qteOpen) {
          return;
        }
        if (this.state.branchOpen && this.state.branchSource === 'natural') return;

        const rate = this.state.holdingSpeed ? 2.0 : (this.state.speedLocked ? this.state.lockedSpeed : this.state.baseSpeed);
        const dt = 0.1 * rate;
        const node = this.episode.nodes[this.state.currentNodeId];
        if (!node) return;

        // Trial Countdown
        if (this.state.trialMode && !this.state.purchased) {
          this.state.trialRemaining = Math.max(0, this.state.trialRemaining - 0.1);
          this._renderTrialPill();
          if (Math.abs(this.state.trialRemaining - 5) < 0.08) {
            this.showToast('试看即将结束，解锁完整版后从断点无缝续播');
          }
          if (this.state.trialRemaining <= 0) {
            this.triggerBuyout();
            return;
          }
        }

        this.state.currentTime += dt;
        const idx = this.state.path.indexOf(this.state.currentNodeId);
        if (idx === this.state.furthestPathIndex && this.state.currentTime > this.state.furthestTimeInLast) {
          this.state.furthestTimeInLast = Math.min(node.dur, this.state.currentTime);
        }

        if (this.state.currentTime >= node.dur) {
          this._handleNodeComplete(node);
          return;
        }

        // Fallback progression on strict OS Low-Power-Mode / blocked WebView: keep poster showing real chronological scene frames!
        if (!this.el.videoStage.classList.contains('is-video-ready')) {
          if (this.el.video.readyState >= 2 && this.el.video.videoWidth > 0) {
            this.el.videoStage.classList.add('is-video-ready');
          } else {
            const frameUrl = this._getScrubFrameUrl(node, this.state.currentTime);
            if (frameUrl && this.el.poster.getAttribute('src') !== frameUrl) {
              this.el.poster.src = frameUrl;
            }
          }
        }

        this._updateSubtitle();
        this._renderCollapsedRail();
        if (this.state.expanded) this._updateActiveClipProgress();
      }, 100);
    }

    _handleNodeComplete(node) {
      // Figma 865:9355: Reaching branch or Game node auto-collapses Branch Mode!
      if (node.nextBranch && !this.state.degraded) {
        this.state.expanded = false;
        this._openBranch(node.nextBranch, 'natural', 168);
        return;
      }
      if (node.nextGame && this.episode.type === 'game') {
        this.state.expanded = false;
        this._openQTE(node.nextGame);
        return;
      }
      if (node.next) {
        const nextNode = this.episode.nodes[node.next];
        if (nextNode && nextNode.payLocked && !this.state.purchased) {
          this.triggerBuyout();
          return;
        }
        if (nextNode) {
          nextNode.locked = false;
          if (!this.state.path.includes(node.next)) this.state.path.push(node.next);
          this._loadNode(node.next, 0, true);
          return;
        }
      }
      if (node.isEnding) {
        this.triggerEnding();
        return;
      }
      // Loop back smoothly if end of demo path
      this._loadNode(this.state.path[0], 0, true);
    }

    /* ========== BRANCH SELECTION (Natural Trigger & Timeline Re-selection) ========== */
    _openBranch(branchId, source, anchorX = 168, previewCount = null) {
      const branch = this.episode.nodes[branchId];
      if (!branch) return;
      cancelAnimationFrame(this._timers.autoBranch);

      this.state.branchCountOverride = previewCount;
      this.state.branchOpen = true;
      this.state.branchSource = source;
      this.state.branchId = branchId;
      this.state.branchAnchorX = anchorX;

      if (source === 'natural') {
        // Figma 829:17987: Natural trigger pauses playback until user chooses
        this._setVideoPaused(true);
      }
      // Figma 829:17992: Timeline trigger preserves playback position!
      this._applyPlaybackRate();
      this._syncClasses();
      this._renderExpandedStrip();
      this._renderBranchLayer();
      if (source === 'timeline') {
        // Keep the selected junction, not the current playhead, under the tap.
        const strip = this.el.expandedStrip;
        const icon = strip.querySelector('.tp-node-icon.is-active');
        if (icon) {
          const centre = icon.offsetLeft + icon.offsetWidth / 2;
          strip.scrollLeft = centre - anchorX;
          const notch = this.el.branchLayer.querySelector('.tp-branch-tray-notch');
          if (notch) notch.style.left = Math.max(14, Math.min(strip.clientWidth - 39, centre - strip.scrollLeft - 13)) + 'px';
        }
      }

      // Auto-select countdown when natural trigger & setting enabled (Figma 461:4673):
      // True 60fps countdown bar draining RIGHT -> LEFT from 100% down to 0%!
      if (source === 'natural' && this.state.autoBranch) {
        const AUTO_DURATION_MS = 5000;
        const startTs = performance.now();
        this.state.autoBranchCountdown = 100;

        const tickCountdown = (now) => {
          if (!this.state.branchOpen || this.state.branchSource !== 'natural' || !this.state.autoBranch) {
            return;
          }
          const remaining = Math.max(0, 1 - (now - startTs) / AUTO_DURATION_MS);
          this.state.autoBranchCountdown = Math.round(remaining * 100);
          const bar = this.el.branchLayer.querySelector('.tp-choice-auto-bar');
          if (bar) bar.style.transform = `scaleX(${remaining.toFixed(4)})`;
          if (remaining <= 0) {
            const opts = this._getVisibleOptions(branch);
            if (opts[0]) this._selectBranchOption(branchId, opts[0]);
            return;
          }
          this._timers.autoBranch = requestAnimationFrame(tickCountdown);
        };
        this._timers.autoBranch = requestAnimationFrame(tickCountdown);
      }
    }

    _getVisibleOptions(branch) {
      let opts = [...branch.options];
      if (this.state.branchCountOverride) {
        const n = this.state.branchCountOverride;
        const fillers = [
          { id: 'f1', label: '躲到桌子底下', target: opts[0].target, thumb: A.cgLampPortrait },
          { id: 'f2', label: '出去看看响声来源', target: opts[Math.min(1, opts.length - 1)].target, thumb: A.cgChairStill },
          { id: 'f3', label: '屏住呼吸', target: opts[0].target, thumb: A.cgShadowPortrait },
          { id: 'f4', label: '等脚步声远去', target: opts[Math.min(1, opts.length - 1)].target, thumb: A.cgLampPortrait },
          { id: 'f5', label: '冲出去拼了', target: opts[0].target, thumb: A.cgChairStill },
          { id: 'f6', label: '拨通紧急联络电台', target: opts[Math.min(1, opts.length - 1)].target, thumb: A.cgShadowPortrait }
        ];
        if (opts.length >= n) return opts.slice(0, n);
        while (opts.length < n) opts.push(fillers[opts.length % fillers.length]);
        return opts;
      }
      return opts.filter(o => !o.extra);
    }

    _selectBranchOption(branchId, opt) {
      cancelAnimationFrame(this._timers.autoBranch);
      this.state.branchChoices[branchId] = opt.id;
      if (!this.state.branchExplored[branchId]) this.state.branchExplored[branchId] = new Set();
      this.state.branchExplored[branchId].add(opt.id);

      const targetNode = this.episode.nodes[opt.target];
      if (targetNode) {
        targetNode.locked = false;
        // Rebuild main path from the parent node of this branch onward
        const parentIdx = this.state.path.findIndex(nid => this.episode.nodes[nid]?.nextBranch === branchId);
        if (parentIdx >= 0) {
          this.state.path = this.state.path.slice(0, parentIdx + 1);
        }
        this.state.path.push(opt.target);
        this.state.furthestPathIndex = this.state.path.length - 1;
        this.state.furthestTimeInLast = 1;
      }

      this.state.branchOpen = false;
      this.state.branchSource = null;
      this.state.branchId = null;
      this.state.expanded = false;
      this.state.branchCountOverride = null;

      this._syncClasses();
      this._loadNode(opt.target, 0, true);
      this._applyPlaybackRate(); // Restores locked speed if locked (Figma 721:84623)
      this._renderAll();
      this.showToast(`已选择：${opt.label}`);
    }

    /* ========== QTE / GAME NODE (Interactive Movie-Game) ========== */
    _openQTE(qteId) {
      const qte = this.episode.nodes[qteId];
      if (!qte) return;
      this.state.qteOpen = true;
      this.state.qteNodeId = qteId;
      this.state.qteHits = 0;
      this.state.qteTimeLeft = qte.duration || 8;
      this._setVideoPaused(true);
      this._applyPlaybackRate();
      this.el.qteTitle.textContent = qte.title;
      this.el.qteSub.textContent = qte.instruction;
      this.el.qteCount.textContent = `0/${qte.requiredHits}`;
      this.el.qteTimer.textContent = `${this.state.qteTimeLeft.toFixed(1)}s`;
      this._syncClasses();

      clearInterval(this._timers.qte);
      this._timers.qte = setInterval(() => {
        if (!this.state.qteOpen) { clearInterval(this._timers.qte); return; }
        this.state.qteTimeLeft = Math.max(0, this.state.qteTimeLeft - 0.1);
        this.el.qteTimer.textContent = `${this.state.qteTimeLeft.toFixed(1)}s`;
        if (this.state.qteTimeLeft <= 0) {
          clearInterval(this._timers.qte);
          this._finishQTE(false);
        }
      }, 100);
    }

    _handleQTETap() {
      const qte = this.episode.nodes[this.state.qteNodeId];
      if (!qte) return;
      this.state.qteHits++;
      this.el.qteCount.textContent = `${this.state.qteHits}/${qte.requiredHits}`;
      if (this.state.qteHits >= qte.requiredHits) {
        clearInterval(this._timers.qte);
        this._finishQTE(true);
      }
    }

    _finishQTE(success) {
      const qte = this.episode.nodes[this.state.qteNodeId];
      this.state.qteOpen = false;
      this.state.qteNodeId = null;
      this._syncClasses();
      this.showToast(success ? 'QTE 破解成功！进入下一段剧情' : 'QTE 超时，触发惊险逃脱路线');
      const target = success ? qte.successTarget : qte.failTarget;
      if (target) {
        if (!this.state.path.includes(target)) this.state.path.push(target);
        this._loadNode(target, 0, true);
      }
    }

    /* ========== RENDERING METHODS ========== */
    _renderAll() {
      this._syncClasses();
      this._renderTrialPill();
      this._renderCollapsedRail();
      if (this.state.expanded) this._renderExpandedStrip();
      if (this.state.branchOpen) this._renderBranchLayer();
      if (this.state.treeOpen) this._renderTreeDrawer();
      if (this.state.settingsOpen) this._renderSettings();
      if (this.state.endingOpen) this._renderEnding();
      if (this.state.buyoutOpen) this._renderBuyout();
      this._updateSubtitle();
    }

    _syncClasses() {
      const r = this.el.root;
      const s = this.state;
      r.classList.toggle('mode-portrait', s.mode === 'portrait');
      r.classList.toggle('mode-landscape', s.mode === 'landscape');
      r.classList.toggle('is-degraded', s.degraded);
      r.classList.toggle('is-trial', s.trialMode && !s.purchased);
      r.classList.toggle('is-paused', s.paused);
      r.classList.toggle('is-controls-visible', s.controlsVisible);
      r.classList.toggle('is-expanded', s.expanded);
      r.classList.toggle('is-scrubbing', s.scrubbing);
      r.classList.toggle('is-axis-scrubbing', Boolean(s.axisScrubbing));
      r.classList.toggle('is-holding-speed', s.holdingSpeed);
      r.classList.toggle('is-lock-armed', s.lockArmed);
      r.classList.toggle('is-speed-locked', s.speedLocked);
      r.classList.toggle('has-custom-speed', s.baseSpeed !== 1);
      if (this.el.baseSpeedTxt) {
        this.el.baseSpeedTxt.textContent = `${s.baseSpeed}x`;
      }
      r.classList.toggle('is-branch-open', s.branchOpen);
      r.classList.toggle('is-branch-tray', s.branchOpen && s.branchSource === 'timeline');
      r.classList.toggle('is-tree-open', s.treeOpen);
      r.classList.toggle('is-settings-open', s.settingsOpen);
      r.classList.toggle('is-ending', s.endingOpen);
      r.classList.toggle('is-error', s.errorOpen);
      r.classList.toggle('is-buyout-open', s.buyoutOpen);
      r.classList.toggle('is-qte-open', s.qteOpen);
    }

    _updateCoverArt() {
      this.el.coverThumb.src = this.episode.cover;
      this.el.treeAmbient.src = this.episode.backdrop;
    }

    _updateSubtitle() {
      const node = this.episode.nodes[this.state.currentNodeId];
      if (!node || !node.subtitles || !node.subtitles.length) {
        this.el.subtitle.textContent = '';
        return;
      }
      let txt = node.subtitles[0].text;
      for (const s of node.subtitles) {
        if (this.state.currentTime >= s.t) txt = s.text;
      }
      this.el.subtitle.textContent = txt;
    }

    _renderTrialPill() {
      const sec = Math.ceil(this.state.trialRemaining);
      this.el.trialPill.textContent = `${sec}s后结束试看`;
      this.el.trialPill.classList.toggle('is-warn', sec <= 5);
    }

    _renderCollapsedRail(overrideNodeId = null, overrideTime = null) {
      const activeNodeId = overrideNodeId || this.state.currentNodeId;
      const activeTime = overrideTime !== null ? overrideTime : this.state.currentTime;
      const m = this._getLiveRailMetrics();
      const watchedPct = Math.max(4, Math.min(100, m.watchedRatioMax * 100));
      const isAnchoredFlush = watchedPct >= 99.5;
      const isTrialLocked = this.state.trialMode && !this.state.purchased;
      const rightCapHtml = isTrialLocked
        ? `<div class="tp-rail-seg is-trial-locked"></div>`
        : `<img class="tp-rail-more" src="${A.moreDots}" alt="" />`;

      // Degraded Simple Drama: single continuous uninterrupted bar (Figma 838:8721)
      if (this.state.degraded) {
        const cur = overrideNodeId ? (this.state.scrubTarget?.total || 0) : this._getCurrentTotalTime();
        const fillPct = Math.max(2, Math.min(100, (cur / m.furthestTotal) * 100));
        this.el.railTrack.innerHTML = `
          <div class="tp-rail-body">
            <div class="tp-rail-watched" style="width:${isAnchoredFlush ? '100' : watchedPct.toFixed(2)}%">
              <div class="tp-rail-seg is-last-main" style="flex:1">
                <div class="tp-rail-seg-fill" style="width:${fillPct.toFixed(1)}%">
                  <div class="tp-rail-thumb"></div>
                </div>
              </div>
            </div>
            ${isAnchoredFlush ? '' : '<div class="tp-rail-seg is-future-tail"></div>'}
          </div>
          ${rightCapHtml}
        `;
        return;
      }

      const activeIdx = this.state.path.indexOf(activeNodeId);
      const maxIdx = Math.min(this.state.path.length - 1, Math.max(activeIdx, this.state.furthestPathIndex));
      let watchedHtml = '';

      for (let i = 0; i <= maxIdx; i++) {
        const nid = this.state.path[i];
        const node = this.episode.nodes[nid];
        const dur = node?.dur || 12;
        // Live-stream behavior: the frontier segment's own width grows smoothly with furthestTimeInLast,
        // automatically compressing earlier segments on the left once watchedPct locks flush at `····` (100%)!
        const segWatchedDur = (i === this.state.furthestPathIndex)
          ? Math.max(0.35, Math.min(dur, Math.max(this.state.furthestTimeInLast, i === activeIdx ? activeTime : 0)))
          : dur;

        let fillPct = 0;
        let hasThumb = false;
        if (i < activeIdx) {
          fillPct = 100;
        } else if (i === activeIdx) {
          fillPct = Math.max(4, Math.min(100, (activeTime / segWatchedDur) * 100));
          hasThumb = true;
        }
        const isLast = i === maxIdx;
        watchedHtml += `
          <div class="tp-rail-seg ${isLast ? 'is-last-main' : ''}" style="flex:${segWatchedDur.toFixed(2)} 1 0%">
            <div class="tp-rail-seg-fill" style="width:${fillPct.toFixed(1)}%">
              ${hasThumb ? '<div class="tp-rail-thumb"></div>' : ''}
            </div>
          </div>
        `;
        if (node?.nextBranch && !isLast) {
          watchedHtml += `<div class="tp-rail-dot ${i >= activeIdx ? 'is-unreached' : ''}"></div>`;
        }
      }

      this.el.railTrack.innerHTML = `
        <div class="tp-rail-body">
          <div class="tp-rail-watched" style="width:${isAnchoredFlush ? '100' : watchedPct.toFixed(2)}%">${watchedHtml}</div>
          ${isAnchoredFlush ? '' : '<div class="tp-rail-seg is-future-tail"></div>'}
        </div>
        ${rightCapHtml}
      `;
    }

    // Keeps the expanded playhead aligned with the collapsed rail dot and grows the frontier segment dynamically!
    _renderExpandedStrip(opts = {}) {
      const strip = this.el.expandedStrip;
      let html = '';
      const lastIdx = this.state.path.length - 1;
      this.state.path.forEach((nid, idx) => {
        const node = this.episode.nodes[nid];
        if (!node) return;
        const isCur = nid === this.state.currentNodeId;
        const fm = this._getFrontierCardMetrics(nid, isCur);
        const widthStyle = fm.widthPx !== null ? ` style="width:${fm.widthPx}px"` : '';
        const frontierCls = fm.isFrontier ? ' is-frontier' : '';

        if (isCur) {
          html += `
            <div class="tp-clip-card is-current${frontierCls}" data-clip-id="${nid}"${widthStyle}>
              <div class="tp-clip-inner">
                <img class="tp-clip-thumb" src="${node.thumb}" alt="" />
                <div class="tp-clip-red-fill" style="width:${fm.pct.toFixed(1)}%"></div>
                <div class="tp-clip-grad"></div>
                <div class="tp-clip-label">${node.title}</div>
              </div>
              <div class="tp-clip-needle-hit" data-needle-hit="1" style="left:${fm.pct.toFixed(1)}%">
                <img class="tp-clip-needle" src="${A.playheadNeedle}" alt="" />
              </div>
            </div>
          `;
        } else {
          html += `
            <div class="tp-clip-card${frontierCls}" data-clip-id="${nid}"${widthStyle}>
              <img class="tp-clip-thumb" src="${node.thumb}" alt="" />
              <div class="tp-clip-grad"></div>
              <div class="tp-clip-label">${node.title}</div>
            </div>
          `;
        }

        // Only show branch / game icons BETWEEN already-completed segments — NEVER to the right of the growing frontier needle!
        if (idx < lastIdx) {
          if (node.nextBranch) {
            const isSelectedBranch = this.state.branchOpen && this.state.branchId === node.nextBranch;
            html += `
              <button type="button" class="tp-node-icon ${isSelectedBranch ? 'is-active' : ''}" data-branch-icon="${node.nextBranch}" aria-expanded="${isSelectedBranch}" aria-label="展开分支选项">
                <img src="assets/figma/node-branch-${isSelectedBranch ? (this.state.mode === 'landscape' ? 'up' : 'down') : 'right'}.svg" alt="" />
              </button>
            `;
          }

          // Exact Figma upright flat-top hexagon Game icon (Interactive Movie-Game only, Figma 721:83748)
          const gameId = node.nextGame || node.extraGame;
          if (gameId && this.episode.type === 'game') {
            html += `
              <button type="button" class="tp-node-icon is-game" data-game-icon="${gameId}" aria-label="进入互动玩法节点">
                <img src="assets/figma/node-game.svg" alt="" />
              </button>
            `;
          }
        }
      });

      if (this.state.trialMode && !this.state.purchased) {
        html += `
          <div class="tp-clip-card is-locked-buy" data-locked-buy="1">
            <img class="tp-clip-thumb" src="${A.cgShadowPortrait}" alt="" />
            <div class="tp-locked-buy-inner">
              <img src="${A.lockNodeIcon}" width="14" height="14" alt="" />
              <span>完整版内容</span>
            </div>
          </div>
        `;
      } else if (this.state.showStartSkeleton && this.state.path.length <= 1) {
        // Only show wireframe "未解锁" placeholders in the dedicated fresh-start mode (when path has only 1 segment)
        const lockSvg = `<svg width="12" height="12" viewBox="0 0 16 16" fill="none"><rect x="3" y="7" width="10" height="7" rx="2" stroke="currentColor" stroke-width="1.5"/><path d="M5.5 7V5.2C5.5 3.7 6.62 2.5 8 2.5C9.38 2.5 10.5 3.7 10.5 5.2V7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`;
        const skelCount = this.state.mode === 'landscape' ? 3 : 2;
        for (let k = 0; k < skelCount; k++) {
          const fadeCls = k === 0 ? '' : (k === 1 ? 'is-fade-1' : 'is-fade-2');
          html += `<div class="tp-clip-card is-skeleton-locked ${fadeCls}" data-skel-locked="1">${lockSvg}<span>未解锁</span></div>`;
        }
      }

      strip.innerHTML = html;

      // Bind tap on non-active story segments (active card & needle scrubbing is handled centrally by _bindExpandedAxisGestures!)
      strip.querySelectorAll('[data-clip-id]').forEach((el) => {
        const nid = el.dataset.clipId;
        if (!el.classList.contains('is-current')) {
          el.addEventListener('click', (e) => {
            e.stopPropagation();
            this.state.branchOpen = false;
            this.state.branchId = null;
            this._loadNode(nid, 0, true);
            this._renderExpandedStrip({ center: 'smooth' });
            this._resetExpandAutoHide();
            this.showToast(`已切换至故事段「${this.episode.nodes[nid].title}」`);
          });
        }
      });

      strip.querySelectorAll('[data-branch-icon]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const bId = btn.dataset.branchIcon;
          const anchorX = btn.offsetLeft - strip.scrollLeft + btn.offsetWidth / 2;
          if (this.state.branchOpen && this.state.branchId === bId) {
            this.state.branchOpen = false;
            this.state.branchId = null;
            this._syncClasses();
            this._renderExpandedStrip();
          } else {
            this._openBranch(bId, 'timeline', anchorX);
          }
        });
      });

      strip.querySelectorAll('[data-game-icon]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          this._clearTransientOverlays();
          this._openQTE(btn.dataset.gameIcon);
        });
      });

      const lockedBuy = strip.querySelector('[data-locked-buy]');
      if (lockedBuy) {
        lockedBuy.addEventListener('click', (e) => {
          e.stopPropagation();
          this.triggerBuyout();
        });
      }

      strip.querySelectorAll('[data-skel-locked]').forEach((card) => {
        card.addEventListener('click', (e) => {
          e.stopPropagation();
          card.classList.remove('is-shaking');
          void card.offsetWidth;
          card.classList.add('is-shaking');
          const pt = this._eventToLocal(e);
          this._lastUnlockAt = 0;
          this._showUnlockBubble(pt.x);
          this._resetExpandAutoHide();
        });
      });

      if (opts.center) {
        const smooth = opts.center === 'smooth';
        const prefX = opts.preferredX !== undefined ? opts.preferredX : null;
        requestAnimationFrame(() => this._centerExpandedPlayhead(smooth, prefX));
      }
    }

    _updateActiveClipProgress() {
      const node = this.episode.nodes[this.state.currentNodeId];
      if (!node) return;
      const strip = this.el.expandedStrip;
      const curCard = strip.querySelector('.tp-clip-card.is-current');
      if (!curCard) return;
      const fm = this._getFrontierCardMetrics(this.state.currentNodeId, true);
      if (fm.isFrontier && fm.widthPx !== null) {
        curCard.style.width = `${fm.widthPx}px`;
      }
      const pctStr = fm.pct.toFixed(1) + '%';
      const fill = curCard.querySelector('.tp-clip-red-fill');
      const needleHit = curCard.querySelector('.tp-clip-needle-hit');
      if (fill) fill.style.width = pctStr;
      if (needleHit) needleHit.style.left = pctStr;
      // While watching live at the growing frontier, keep the right-edge needle smoothly anchored in place as the card grows!
      if (fm.isFrontier && !this.state.axisScrubbing && fm.pct >= 98.5 && !this.state.showStartSkeleton) {
        const maxScroll = Math.max(0, strip.scrollWidth - strip.clientWidth);
        if (Math.abs(strip.scrollLeft - maxScroll) < 40) {
          strip.scrollLeft = maxScroll;
        }
      }
    }

    _renderBranchLayer() {
      const branch = this.episode.nodes[this.state.branchId];
      if (!branch) return;
      const opts = this._getVisibleOptions(branch);
      const isPortrait = this.state.mode === 'portrait';
      const isTray = this.state.branchSource === 'timeline';
      const isFivePlus = opts.length >= 5;
      const useGrid = isPortrait && isFivePlus;
      const showThumbs = isPortrait && !isFivePlus;
      const curChoice = this.state.branchChoices[branch.id];
      const exploredSet = this.state.branchExplored[branch.id] || new Set();

      this.el.branchLayer.className = `tp-branch-layer ${isTray ? 'is-tray' : 'is-natural'}`;

      const renderOption = (opt, idx) => {
        const isCurrent = curChoice === opt.id;
        const isExplored = exploredSet.has(opt.id);
        const compactCheck = isFivePlus || !isPortrait;

        // Exact Figma 693:26188 / 693:26184 / 693:26186 badge rules!
        let badgesHtml = '';
        if (isTray) {
          if (isCurrent && isExplored) {
            badgesHtml = `<div class="tp-choice-badges"><span class="tp-badge-cur">当前</span><span class="tp-badge-explored"><img src="${A.checkIcon}" alt="" /></span></div>`;
          } else if (isExplored) {
            badgesHtml = `<div class="tp-choice-badges"><span class="tp-badge-explored"><img src="${A.checkIcon}" alt="" />${compactCheck ? '' : '<span>已探索</span>'}</span></div>`;
          } else if (isCurrent) {
            badgesHtml = `<div class="tp-choice-badges"><span class="tp-badge-cur" style="margin-right:10px">当前</span></div>`;
          }
        }

        const heightCls = opts.length === 2 && isPortrait ? 'is-tall' : (useGrid || !isPortrait ? 'is-compact' : '');
        const autoBar = (!isTray && this.state.autoBranch && idx === 0)
          ? '<div class="tp-choice-auto-track"><div class="tp-choice-auto-bar"></div></div>'
          : '';

        return `
          <button type="button" class="tp-choice-btn ${heightCls}" data-opt-idx="${idx}">
            ${showThumbs ? `<img class="tp-choice-thumb" src="${opt.thumb || A.cgLampPortrait}" alt="" />` : ''}
            <span class="tp-choice-text">${opt.label}</span>
            ${badgesHtml}
            ${autoBar}
          </button>
        `;
      };

      const listCls = `tp-branch-list ${useGrid ? 'is-grid-2' : ''} ${!isPortrait && isFivePlus ? 'is-scroll-220 tm-scroll-y' : ''}`;
      const listHtml = `<div class="${listCls}">${opts.map(renderOption).join('')}</div>`;

      if (isPortrait && isTray) {
        const notchLeft = Math.max(28, Math.min(352, this.state.branchAnchorX - 12));
        this.el.branchLayer.innerHTML = `
          <div class="tp-branch-tray-box">
            <div class="tp-branch-tray-notch" style="left:${notchLeft}px"></div>
            ${listHtml}
          </div>
          <div class="tp-tray-up-cta" id="tpTrayUpCta">
            <img src="${A.chevronUpDouble}" alt="" />
            <span>继续上滑查看剧情章节</span>
          </div>
        `;
      } else {
        this.el.branchLayer.innerHTML = `
          <div class="tp-branch-prompt">${branch.prompt}</div>
          ${listHtml}
        `;
      }

      this.el.branchLayer.querySelectorAll('[data-opt-idx]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const opt = opts[Number(btn.dataset.optIdx)];
          if (opt) this._selectBranchOption(branch.id, opt);
        });
      });

      const upCta = this.el.branchLayer.querySelector('#tpTrayUpCta');
      if (upCta) {
        upCta.addEventListener('click', (e) => {
          e.stopPropagation();
          this.openTreeDrawer();
        });
      }

      // Dynamically position portrait expanded timeline cleanly above the branch tray so 2/3/4/5/6 choices NEVER overlap!
      if (isPortrait && isTray) {
        requestAnimationFrame(() => {
          const h = this.el.branchLayer.offsetHeight || 200;
          this.el.root.style.setProperty('--tp-tray-offset', (h + 48) + 'px');
        });
      } else {
        this.el.root.style.removeProperty('--tp-tray-offset');
      }
    }

    /* ========== UNIFIED CHAPTERS & STORY TREE (Portrait Vertical & Landscape Horizontal + H-V-H Rules!) ========== */
    _scrollActiveChapterTabIntoView(smooth = true) {
      const container = this.el.chapterTabs;
      const activeTab = container?.querySelector('.tp-chapter-card.is-selected');
      if (!container || !activeTab) return;
      const pad = 16;
      const tabLeft = activeTab.offsetLeft;
      const tabRight = tabLeft + activeTab.offsetWidth;
      const viewLeft = container.scrollLeft;
      const viewRight = viewLeft + container.clientWidth;
      let nextLeft = viewLeft;
      if (tabLeft - pad < viewLeft) {
        nextLeft = Math.max(0, tabLeft - pad);
      } else if (tabRight + pad > viewRight) {
        nextLeft = Math.min(Math.max(0, container.scrollWidth - container.clientWidth), tabRight + pad - container.clientWidth);
      }
      if (Math.abs(nextLeft - viewLeft) > 1) {
        container.scrollTo({ left: nextLeft, behavior: smooth ? 'smooth' : 'auto' });
      }
    }

    _renderTreeDrawer() {
      const curNode = this.episode.nodes[this.state.currentNodeId];
      const playingChapterId = curNode ? curNode.chapter : this.episode.chapters[0].id;
      const selectedChapterId = this.state.treeSelectedChapter || playingChapterId;

      // 1. Render Chapter Tabs with Exploration Progress Bar (Figma 693:29407 & 693:26084 & 1125:39374)
      // Red 3-layer border tracks the chapter currently in the Story Tree viewport; equalizer icon strictly marks the playing chapter.
      this.el.chapterTabs.innerHTML = this.episode.chapters.map((ch) => {
        const chNodes = Object.values(this.episode.nodes).filter(n => !n.type && n.chapter === ch.id);
        const explored = chNodes.filter(n => this.state.visited.has(n.id)).length;
        const pct = chNodes.length ? Math.round((explored / chNodes.length) * 100) : 0;
        const isPayLocked = Boolean(ch.payLocked && !this.state.purchased);
        const isLocked = isPayLocked || (Boolean(ch.locked) && explored === 0);
        const isSelected = ch.id === selectedChapterId;
        const isPlayingCh = ch.id === playingChapterId;

        return `
          <div class="tp-chapter-card ${isSelected ? 'is-selected' : ''} ${isLocked ? 'is-locked' : ''}" data-ch-tab="${ch.id}" data-ch-pay="${isPayLocked ? '1' : '0'}" data-ch-locked="${isLocked ? '1' : '0'}">
            <img class="tp-ch-bg" src="${ch.thumb}" alt="" />
            <div class="tp-ch-title">${ch.range}</div>
            ${isPlayingCh ? `<img class="tp-ch-eq" src="${A.equalizerIcon}" alt="" />` : ''}
            ${isLocked ? `<img class="tp-ch-lock" src="${A.chapterLockIcon}" alt="" />` : `
              <div class="tp-ch-prog"><div class="tp-ch-prog-fill" style="width:${Math.max(12, pct)}%"></div></div>
            `}
          </div>
        `;
      }).join('');

      this.el.chapterTabs.querySelectorAll('[data-ch-tab]').forEach((card) => {
        card.addEventListener('click', (e) => {
          e.stopPropagation();
          const cid = card.dataset.chTab;
          if (card.dataset.chPay === '1') {
            this.triggerBuyout();
            return;
          }
          if (card.dataset.chLocked === '1') {
            card.classList.remove('is-shaking');
            void card.offsetWidth;
            card.classList.add('is-shaking');
            this.showToast('待解锁章节，需先探索前置剧情');
            return;
          }
          // Figma 829:22631 & 1125:39374: Clicking Chapter Tab ONLY scrolls tree view & updates red viewport border, does NOT change playback!
          this.state.treeSelectedChapter = cid;
          this.el.chapterTabs.querySelectorAll('[data-ch-tab]').forEach(el => {
            el.classList.toggle('is-selected', el.dataset.chTab === cid);
          });
          this._scrollActiveChapterTabIntoView(true);
          this._scrollTreeToChapter(cid);
        });
      });

      // 2. Render Portrait Vertical DAG or Landscape Horizontal DAG
      if (this.state.mode === 'portrait') {
        this._renderPortraitTree();
      } else {
        this._renderLandscapeTree();
      }
      requestAnimationFrame(() => this._scrollActiveChapterTabIntoView(false));
    }

    _renderPortraitTree() {
      const vpW = Math.max(320, this.el.treeViewport.clientWidth || this.el.root.clientWidth || 402);
      const W = vpW;
      const cardW = vpW < 368 ? Math.max(66, Math.floor((vpW - 28 - 3 * 10) / 4)) : 76;
      const cardH = 72;
      const positions = {};
      const chapterOffsets = {};
      const bannerByChapter = {};
      const banners = [];
      let y = 20;

      this.episode.chapters.forEach((ch, chIdx) => {
        if (chIdx > 0) y += 16;
        chapterOffsets[ch.id] = y;
        const banner = { ch, x: W / 2, y };
        banners.push(banner);
        bannerByChapter[ch.id] = banner;
        y += 68;

        const chNodes = Object.values(this.episode.nodes).filter(n => !n.type && n.chapter === ch.id);
        const rowsMap = new Map();
        chNodes.forEach((n) => {
          const r = n.row || 0;
          if (!rowsMap.has(r)) rowsMap.set(r, []);
          rowsMap.get(r).push(n);
        });

        [...rowsMap.keys()].sort((a, b) => a - b).forEach((r) => {
          const list = rowsMap.get(r).sort((a, b) => (a.col || 0) - (b.col || 0));
          const maxGap = list.length >= 4 ? Math.min(14, Math.max(8, Math.floor((W - 24 - list.length * cardW) / Math.max(1, list.length - 1)))) : 22;
          const totalW = list.length * cardW + (list.length - 1) * maxGap;
          const startX = Math.round((W - totalW) / 2);
          list.forEach((n, idx) => {
            positions[n.id] = { x: startX + idx * (cardW + maxGap), y, w: cardW, h: cardH, node: n };
          });
          y += cardH + 46;
        });
      });

      const totalH = Math.max(520, y + 64);
      this._chapterOffsets = chapterOffsets;
      this._nodePositions = positions;

      // Build SVG Edges (Priority: dashed -> white solid -> red solid, cleanly routed around chapter banners like Figma 693:24742!)
      const edges = this._collectEdges();
      const drawEdge = (fromPos, toPos, style) => {
        const x1 = fromPos.x + fromPos.w / 2;
        const y1 = fromPos.y + fromPos.h;
        const x2 = toPos.x + toPos.w / 2;
        const y2 = toPos.y;
        const stroke = style === 'active' ? '#ff2525' : (style === 'explored' ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.3)');
        const dash = style === 'locked' ? 'stroke-dasharray="4 4"' : '';

        // Cross-chapter link: converge smoothly above chapter banner, pause across title text, drop vertically below into chapter start node!
        if (fromPos.node.chapter !== toPos.node.chapter && bannerByChapter[toPos.node.chapter]) {
          const b = bannerByChapter[toPos.node.chapter];
          const topStopY = b.y - 4;
          const botStartY = b.y + 48;
          const midTop = (y1 + topStopY) / 2;
          const dTop = Math.abs(x1 - b.x) < 2
            ? `M ${x1} ${y1} L ${b.x} ${topStopY}`
            : `M ${x1} ${y1} C ${x1} ${midTop}, ${b.x} ${midTop}, ${b.x} ${topStopY}`;
          const dBot = Math.abs(b.x - x2) < 2
            ? `M ${b.x} ${botStartY} L ${x2} ${y2}`
            : `M ${b.x} ${botStartY} C ${b.x} ${(botStartY + y2) / 2}, ${x2} ${(botStartY + y2) / 2}, ${x2} ${y2}`;
          return `<path d="${dTop}" fill="none" stroke="${stroke}" stroke-width="2" ${dash} stroke-linecap="round" /><path d="${dBot}" fill="none" stroke="${stroke}" stroke-width="2" ${dash} stroke-linecap="round" />`;
        }

        // Sibling branches that land on the same horizontal level are intentionally
        // left unconnected.  They are separate choices, not a visual sequence;
        // drawing a same-row return path makes the cards look like they are wired
        // to one another (especially in the 3/4-option rows).
        if (fromPos.y === toPos.y) {
          return '';
        }
        const midY = (y1 + y2) / 2;
        const d = Math.abs(x1 - x2) < 2
          ? `M ${x1} ${y1} L ${x2} ${y2}`
          : `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`;
        return `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="2" ${dash} stroke-linecap="round" />`;
      };

      const sortedEdges = [...edges].sort((a, b) => a.prio - b.prio);
      const svgPaths = sortedEdges.map(e => {
        if (!positions[e.from] || !positions[e.to]) return '';
        return drawEdge(positions[e.from], positions[e.to], e.style);
      }).join('');

      const bannersHtml = banners.map(b => `
        <div class="tp-tree-chap-banner" style="left:${b.x}px;top:${b.y}px;transform:translateX(-50%)">
          <div class="tp-tree-chap-num">${b.ch.num}</div>
          <div class="tp-tree-chap-name">${b.ch.name}</div>
        </div>
      `).join('');

      const nodesHtml = Object.values(positions).map(p => this._renderTreeNodeCard(p)).join('');

      this.el.treeCanvas.style.setProperty('--tp-pcard-w', cardW + 'px');
      this.el.treeCanvas.style.width = W + 'px';
      this.el.treeCanvas.style.height = totalH + 'px';
      this.el.treeCanvas.innerHTML = `
        <svg class="tp-tree-svg" width="${W}" height="${totalH}">${svgPaths}</svg>
        ${bannersHtml}
        ${nodesHtml}
      `;
      this.el.treeMoreBottom.classList.remove('is-show');
      this.el.treeMoreTop.classList.remove('is-show');
      this._bindTreeNodeClicks();
    }

    _renderLandscapeTree() {
      const vpH = Math.max(176, this.el.treeViewport.clientHeight || 236);
      const compact = vpH < 218;
      const cardW = compact ? 104 : 116;
      const cardH = compact ? 54 : 66;
      const colGap = compact ? 44 : 52;
      const rowGap = compact ? 10 : 14;
      const positions = {};
      const chapterOffsets = {};
      const banners = [];
      let x = 28;

      // Exact Figma 801:17241 vertical centering: row 0 sits dead-center in viewport; row -1 top, row +1 bottom, row +2 peeks out!
      const centerY = Math.max(cardH + rowGap + 8, Math.round((vpH - cardH) / 2));

      this.episode.chapters.forEach((ch) => {
        chapterOffsets[ch.id] = x;
        banners.push({ ch, x: x + 48, y: centerY + Math.round((cardH - 44) / 2) });
        x += 108;

        const chNodes = Object.values(this.episode.nodes).filter(n => !n.type && n.chapter === ch.id);
        const colsMap = new Map();
        chNodes.forEach((n) => {
          const c = n.col || 0;
          if (!colsMap.has(c)) colsMap.set(c, []);
          colsMap.get(c).push(n);
        });

        [...colsMap.keys()].sort((a, b) => a - b).forEach((c) => {
          const list = colsMap.get(c).sort((a, b) => (a.row || 0) - (b.row || 0));
          list.forEach((n) => {
            const py = centerY + (n.row || 0) * (cardH + rowGap);
            positions[n.id] = { x, y: py, w: cardW, h: cardH, node: n, trunkX: x - colGap / 2 };
          });
          x += cardW + colGap;
        });
        x += 18;
      });

      const totalW = Math.max(920, x + 80);
      const maxY = Math.max(...Object.values(positions).map(p => p.y + p.h), vpH + 16);
      const totalH = maxY + 26;
      this._chapterOffsets = chapterOffsets;
      this._nodePositions = positions;

      // Figma 801:17323 EXACT Horizontal H-V-H Rounded Orthogonal Connectors!
      const edges = this._collectEdges().sort((a, b) => a.prio - b.prio);
      const drawHVH = (p1, p2, style) => {
        const x1 = p1.x + p1.w;
        const y1 = p1.y + p1.h / 2;
        const x2 = p2.x;
        const y2 = p2.y + p2.h / 2;
        const midX = (x1 + x2) / 2;
        let d;
        if (p1.x === p2.x) {
          d = `M ${x1} ${y1} C ${x1+20} ${y1}, ${x1+20} ${y2}, ${x1} ${y2}`;
        } else if (Math.abs(y1 - y2) < 2) {
          d = `M ${x1} ${y1} L ${x2} ${y2}`;
        } else {
          const r = Math.min(12, Math.abs(y2 - y1) / 2, Math.abs(midX - x1));
          const sy = y2 > y1 ? 1 : -1;
          d = `M ${x1} ${y1} L ${midX - r} ${y1} Q ${midX} ${y1} ${midX} ${y1 + sy * r} L ${midX} ${y2 - sy * r} Q ${midX} ${y2} ${midX + r} ${y2} L ${x2} ${y2}`;
        }
        const stroke = style === 'active' ? '#ff2525' : (style === 'explored' ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.3)');
        const dash = style === 'locked' ? 'stroke-dasharray="4 4"' : '';
        return `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="2" ${dash} stroke-linecap="round" />`;
      };

      const svgPaths = edges.map(e => {
        if (!positions[e.from] || !positions[e.to]) return '';
        // Keep chapter banners clean: do not draw horizontal connectors cutting across "第 N 章" title text (Figma 801:16633)!
        if (positions[e.from].node.chapter !== positions[e.to].node.chapter) return '';
        return drawHVH(positions[e.from], positions[e.to], e.style);
      }).join('');

      const bannersHtml = banners.map(b => `
        <div class="tp-tree-chap-banner" style="left:${b.x}px;top:${b.y}px;transform:translateX(-50%)">
          <div class="tp-tree-chap-num">${b.ch.num}</div>
          <div class="tp-tree-chap-name">${b.ch.name}</div>
        </div>
      `).join('');

      const nodesHtml = Object.values(positions).map(p => this._renderTreeNodeCard(p)).join('');

      this.el.treeCanvas.style.setProperty('--tp-lcard-w', cardW + 'px');
      this.el.treeCanvas.style.setProperty('--tp-lcard-h', cardH + 'px');
      this.el.treeCanvas.style.width = totalW + 'px';
      this.el.treeCanvas.style.height = totalH + 'px';
      this.el.treeCanvas.innerHTML = `
        <svg class="tp-tree-svg" width="${totalW}" height="${totalH}">${svgPaths}</svg>
        ${bannersHtml}
        ${nodesHtml}
      `;
      this._bindTreeNodeClicks();
      requestAnimationFrame(() => this._updateLandscapeOverflowPills());
    }

    _isNodeLocked(node) {
      if (!node) return true;
      const isPayLocked = Boolean(node.payLocked && !this.state.purchased);
      return isPayLocked || Boolean(node.locked && !this.state.visited.has(node.id));
    }

    _collectEdges() {
      const edges = [];
      const seen = new Set();
      const addEdge = (from, to) => {
        const key = `${from}->${to}`;
        const fromNode = this.episode.nodes[from];
        const toNode = this.episode.nodes[to];
        if (seen.has(key) || !fromNode || !toNode) return;
        seen.add(key);
        const iFrom = this.state.path.indexOf(from);
        const iTo = this.state.path.indexOf(to);
        const bothUnlocked = !this._isNodeLocked(fromNode) && !this._isNodeLocked(toNode);
        let style = 'locked', prio = 0;
        if (iFrom >= 0 && iTo === iFrom + 1) {
          style = 'active'; prio = 2;
        } else if (bothUnlocked) {
          // Any unlocked / "已看" route ALWAYS renders as a solid white line — never dashed!
          style = 'explored'; prio = 1;
        }
        edges.push({ from, to, style, prio });
      };

      Object.values(this.episode.nodes).forEach((n) => {
        if (n.type) return;
        if (n.next) addEdge(n.id, n.next);
        if (n.nextGame) {
          const g = this.episode.nodes[n.nextGame];
          if (g?.successTarget) addEdge(n.id, g.successTarget);
        }
        if (n.nextBranch) {
          const b = this.episode.nodes[n.nextBranch];
          if (b) {
            b.options.filter(o => !o.extra).forEach(o => addEdge(n.id, o.target));
          }
        }
      });
      return edges;
    }

    _renderTreeNodeCard({ x, y, node }) {
      const isPlaying = node.id === this.state.currentNodeId;
      const isPayLocked = Boolean(node.payLocked && !this.state.purchased);
      const isLocked = this._isNodeLocked(node);

      if (isLocked) {
        return `
          <div class="tp-tree-node is-locked" data-tree-node="${node.id}" style="left:${x}px;top:${y}px">
            <img class="tp-tn-lock-icon" src="${A.lockNodeIcon}" alt="" />
            <div class="tp-tn-lock-text">${isPayLocked ? '解锁可看' : '待解锁'}</div>
          </div>
        `;
      }

      const headHtml = isPlaying
        ? `<span>播放中</span><img src="${A.equalizerIcon}" alt="" />`
        : (node.isEnding ? `<span>结局</span>` : `<span>已看</span>`);

      return `
        <div class="tp-tree-node ${isPlaying ? 'is-playing' : ''}" data-tree-node="${node.id}" style="left:${x}px;top:${y}px">
          <img class="tp-tn-img" src="${node.thumb}" alt="" />
          <div class="tp-tn-head">${headHtml}</div>
          <div class="tp-tn-foot">${node.title}</div>
        </div>
      `;
    }

    _bindTreeNodeClicks() {
      this.el.treeCanvas.querySelectorAll('[data-tree-node]').forEach((card) => {
        card.addEventListener('click', (e) => {
          e.stopPropagation();
          const nid = card.dataset.treeNode;
          const node = this.episode.nodes[nid];
          if (!node) return;

          if (node.payLocked && !this.state.purchased) {
            this.triggerBuyout();
            return;
          }

          if (card.classList.contains('is-locked')) {
            // Figma 722:30112: Locked node shakes briefly indicating cannot jump!
            card.classList.remove('is-shaking');
            void card.offsetWidth;
            card.classList.add('is-shaking');
            this.showToast('待解锁剧情，需先探索前置分支');
            return;
          }

          // Only an actual, accessible node commits playback and closes the drawer.
          if (!this.state.path.includes(nid)) {
            const route = this.episode.initialPath;
            const index = route.indexOf(nid);
            const parent = route.find(id => this.episode.nodes[this.episode.nodes[id].nextBranch]?.options.some(o => o.target === nid));
            const source = parent && this.state.path.includes(parent) ? this.state.path : route;
            const prefix = parent ? source.slice(0, source.indexOf(parent) + 1) : (index >= 0 ? route.slice(0, index) : this.state.path);
            this.state.path = [...prefix, nid];
            this.state.furthestPathIndex = prefix.length;
            this.state.furthestTimeInLast = Math.max(1, node.dur || 1);
            this.state.path.forEach((id, i) => {
              const bid = this.episode.nodes[id].nextBranch;
              const option = this.episode.nodes[bid]?.options.find(o => o.target === this.state.path[i + 1]);
              if (option) this.state.branchChoices[bid] = option.id;
            });
          }
          this.state.treeSelectedChapter = node.chapter;
          this._closeTreeDrawer();
          this._loadNode(nid, 0, true);
          this.showToast(`已跳转至「${node.title}」`);
        });
      });
    }

    _scrollTreeToChapter(cid) {
      const off = this._chapterOffsets?.[cid];
      if (off === undefined) return;
      if (this.state.mode === 'portrait') {
        this.el.treeViewport.scrollTo({ top: Math.max(0, off - 8), behavior: 'smooth' });
      } else {
        this.el.treeViewport.scrollTo({ left: Math.max(0, off - 20), behavior: 'smooth' });
      }
    }

    _scrollTreeToCurrent(smooth = true) {
      const pos = this._nodePositions?.[this.state.currentNodeId];
      if (!pos) return;
      const vp = this.el.treeViewport;
      if (this.state.mode === 'portrait') {
        vp.scrollTo({ top: Math.max(0, pos.y - vp.clientHeight * 0.42), behavior: smooth ? 'smooth' : 'auto' });
      } else {
        // Frame current chapter banner + parent nodes + current playing node dead-center vertically (Figma 801:16633)!
        const chStart = this._chapterOffsets?.[pos.node.chapter];
        const idealLeft = chStart !== undefined
          ? Math.max(0, Math.min(chStart - 16, pos.x - vp.clientWidth * 0.52))
          : Math.max(0, pos.x - vp.clientWidth * 0.52);
        const idealTop = Math.max(0, pos.y - (vp.clientHeight - pos.h) / 2);
        vp.scrollTo({
          left: idealLeft,
          top: idealTop,
          behavior: smooth ? 'smooth' : 'auto'
        });
        requestAnimationFrame(() => this._updateLandscapeOverflowPills());
      }
    }

    _handleTreeScroll() {
      if (!this.state.treeOpen) return;
      if (this.state.mode === 'portrait' && this._chapterOffsets) {
        // Figma 693:26139 & 1125:39374 ("红色边缘为视角中的章节段落"): Scrolling tree auto-switches red-bordered viewport chapter tab!
        const st = this.el.treeViewport.scrollTop + 92;
        let matched = this.episode.chapters[0].id;
        for (const ch of this.episode.chapters) {
          if (this._chapterOffsets[ch.id] !== undefined && this._chapterOffsets[ch.id] <= st) matched = ch.id;
        }
        if (matched !== this.state.treeSelectedChapter) {
          this.state.treeSelectedChapter = matched;
          this.el.chapterTabs.querySelectorAll('[data-ch-tab]').forEach(el => {
            el.classList.toggle('is-selected', el.dataset.chTab === matched);
          });
          this._scrollActiveChapterTabIntoView(true);
        }
      } else if (this.state.mode === 'landscape') {
        // Horizontal viewport chapter sync while panning landscape Story Tree (Figma 801:17262 & 1125:39374)
        if (this._chapterOffsets) {
          const vp = this.el.treeViewport;
          const sl = vp.scrollLeft + Math.min(320, Math.round((vp.clientWidth || 720) * 0.36));
          let matched = this.episode.chapters[0].id;
          for (const ch of this.episode.chapters) {
            if (this._chapterOffsets[ch.id] !== undefined && this._chapterOffsets[ch.id] <= sl) matched = ch.id;
          }
          if (matched !== this.state.treeSelectedChapter) {
            this.state.treeSelectedChapter = matched;
            this.el.chapterTabs.querySelectorAll('[data-ch-tab]').forEach(el => {
              el.classList.toggle('is-selected', el.dataset.chTab === matched);
            });
            this._scrollActiveChapterTabIntoView(true);
          }
        }
        this._updateLandscapeOverflowPills();
      }
    }

    _updateLandscapeOverflowPills() {
      const vp = this.el.treeViewport;
      const maxScrollY = vp.scrollHeight - vp.clientHeight;
      if (maxScrollY <= 10) {
        this.el.treeMoreBottom.classList.remove('is-show');
        this.el.treeMoreTop.classList.remove('is-show');
        return;
      }
      // Dynamically count hidden branch nodes above & below current viewport (Figma 801:17245)
      const viewTop = vp.scrollTop;
      const viewBot = viewTop + vp.clientHeight;
      const viewLeft = vp.scrollLeft;
      const viewRight = viewLeft + vp.clientWidth;
      const below = [];
      const above = [];
      const forks = new Map();
      Object.values(this._nodePositions || {}).forEach((p) => {
        if (p.x + p.w <= viewLeft || p.x >= viewRight) return;
        if (!forks.has(p.x)) forks.set(p.x, []);
        forks.get(p.x).push(p);
      });
      const centre = (viewLeft + viewRight) / 2;
      const focus = [...forks.values()].filter(col => col.length > 1)
        .sort((a,b) => b.length - a.length || Math.abs(a[0].x - centre) - Math.abs(b[0].x - centre))[0] || [];
      focus.forEach(p => {
        if (p.y + p.h > viewBot + 8) below.push(p);
        if (p.y < viewTop - 8) above.push(p);
      });
      this._moreBelowTop = Math.max(0, ...focus.map(p => p.y + p.h + 1 - vp.clientHeight));

      // Use the visible fork: several chapters can have four-way junctions.
      const showMore = (pill, hidden, arrow) => {
        pill.classList.toggle('is-show', hidden.length > 0);
        if (!hidden.length) return;
        const anchor = hidden[0];
        pill.style.left = Math.max(46, Math.min(vp.clientWidth - 46, anchor.trunkX - viewLeft)) + 'px';
        pill.textContent = `${arrow} 还有 ${hidden.length} 项`;
      };
      showMore(this.el.treeMoreBottom, below, '⌄');
      showMore(this.el.treeMoreTop, above, '⌃');

      // Mutual-exclusion rule: if "还有 N 项" collides/overlaps with "回到当前", ONLY display "回到当前"!
      const overlapsBackBtn = (pillEl) => {
        if (!pillEl || !pillEl.classList.contains('is-show') || !this.el.backCurrent) return false;
        const a = pillEl.getBoundingClientRect();
        const b = this.el.backCurrent.getBoundingClientRect();
        if (!a.width || !b.width) return false;
        const pad = 6;
        return !(a.right + pad < b.left || a.left - pad > b.right || a.bottom + pad < b.top || a.top - pad > b.bottom);
      };
      if (overlapsBackBtn(this.el.treeMoreTop)) {
        this.el.treeMoreTop.classList.remove('is-show');
      }
      if (overlapsBackBtn(this.el.treeMoreBottom)) {
        this.el.treeMoreBottom.classList.remove('is-show');
      }
    }

    _closeTreeDrawer() {
      this.state.treeOpen = false;
      this._syncClasses();
      this._bumpControls();
    }

    /* ========== PLAYBACK SETTINGS DRAWER (Figma 796:16158 & 693:24318) ========== */
    _renderSettings() {
      const s = this.state;
      const isLandscape = s.mode === 'landscape';
      const stopsHtml = SPEED_STOPS.map(sp => `
        <button type="button" class="tp-speed-stop ${s.baseSpeed === sp ? 'is-active' : ''}" data-set-speed="${sp}">
          <span class="tp-speed-stop-lbl">${sp}×</span>
        </button>
      `).join('');

      const qualHtml = QUALITIES.map(q => `
        <button type="button" class="tp-qual-btn ${s.quality === q ? 'is-active' : ''}" data-set-qual="${q}">${q}</button>
      `).join('');

      if (!isLandscape) {
        this.el.settingsDrawer.innerHTML = `
          <div class="tp-set-handle" id="tpSetHandle"></div>
          <div class="tp-set-card">
            <div class="tp-set-row-head">
              <span class="tp-set-label"><img src="${A.iconSpeed}" alt="" />倍速</span>
              <span class="tp-set-val-orange">${s.baseSpeed}×</span>
            </div>
            <div class="tp-speed-slider">
              <div class="tp-speed-track">
                <div class="tp-speed-stops">${stopsHtml}</div>
              </div>
            </div>
            <div class="tp-set-row-inline">
              <span class="tp-set-label"><img src="${A.iconHd}" alt="" />清晰度</span>
              <div class="tp-qual-seg">${qualHtml}</div>
            </div>
            <div class="tp-set-row-inline">
              <span class="tp-set-label"><img src="${A.iconAutoBranch}" alt="" />自动选择分支</span>
              <button type="button" class="tp-switch ${s.autoBranch ? 'is-on' : ''}" id="tpToggleAutoBranch" aria-label="自动选择分支"></button>
            </div>
          </div>
          <div class="tp-set-feedback">
            <button type="button" class="tp-fb-btn" id="tpBtnNotInterested"><img src="${A.iconNotInterested}" alt="" />不感兴趣</button>
            <div class="tp-fb-div"></div>
            <button type="button" class="tp-fb-btn" id="tpBtnReport"><img src="${A.iconReport}" alt="" />举报</button>
          </div>
        `;
      } else {
        this.el.settingsDrawer.innerHTML = `
          <div style="display:flex;align-items:center;gap:8px;font-size:14px;font-weight:700;padding-left:4px"><img src="${A.iconSpeed}" width="18" height="18" alt="" />倍速</div>
          <div class="tp-set-card">
            <div class="tp-speed-slider" style="padding:8px 6px 24px">
              <div class="tp-speed-track">
                <div class="tp-speed-stops">${stopsHtml}</div>
              </div>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:8px;font-size:14px;font-weight:700;padding-left:4px"><img src="${A.iconHd}" width="18" height="18" alt="" />清晰度</div>
          <div class="tp-set-card" style="padding:6px 10px">
            <div class="tp-qual-seg" style="margin-top:0">${qualHtml}</div>
          </div>
          <div class="tp-set-card" style="display:flex;align-items:center;justify-content:space-between;height:46px">
            <span class="tp-set-label"><img src="${A.iconAutoBranch}" alt="" />自动选择分支</span>
            <button type="button" class="tp-switch ${s.autoBranch ? 'is-on' : ''}" id="tpToggleAutoBranch"></button>
          </div>
          <div class="tp-set-feedback">
            <button type="button" class="tp-fb-btn" id="tpBtnNotInterested"><img src="${A.iconNotInterested}" alt="" />不感兴趣</button>
            <div class="tp-fb-div"></div>
            <button type="button" class="tp-fb-btn" id="tpBtnReport"><img src="${A.iconReport}" alt="" />举报</button>
          </div>
        `;
      }

      // Bind Settings controls
      this.el.settingsDrawer.querySelectorAll('[data-set-speed]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.state.baseSpeed = Number(btn.dataset.setSpeed);
          this.state.speedLocked = false;
          this._applyPlaybackRate();
          this._renderSettings();
          this.showToast(`播放倍速已调整为 ${this.state.baseSpeed}×`);
        });
      });

      this.el.settingsDrawer.querySelectorAll('[data-set-qual]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.state.quality = btn.dataset.setQual;
          this._renderSettings();
          this.showToast(`清晰度已切换为 ${this.state.quality}`);
        });
      });

      const autoBtn = this.el.settingsDrawer.querySelector('#tpToggleAutoBranch');
      if (autoBtn) {
        autoBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.state.autoBranch = !this.state.autoBranch;
          this._renderSettings();
          this.showToast(this.state.autoBranch ? '已开启自动选择分支（5s 倒计时自动推进）' : '已关闭自动选择分支');
        });
      }

      const niBtn = this.el.settingsDrawer.querySelector('#tpBtnNotInterested');
      if (niBtn) {
        niBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.state.settingsOpen = false;
          this._syncClasses();
          this.showToast('已记录反馈，将减少此类推荐');
        });
      }

      const repBtn = this.el.settingsDrawer.querySelector('#tpBtnReport');
      if (repBtn) {
        repBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.state.settingsOpen = false;
          this._syncClasses();
          this.showToast('已收到举报反馈，感谢协助净化社区');
        });
      }
    }

    /* ========== 4-STEP ONBOARDING GUIDE (Figma 872:23624..23774) ========== */
    _renderGuide() {
      const steps = [
        {
          shape: 'is-circle',
          content: `<img src="${A.playCenter}" width="64" height="64" alt="" />`,
          title: '点击屏幕暂停',
          num: '(1/4)',
          sub: '再点一次继续播放'
        },
        {
          shape: 'is-wide',
          content: `
            <div style="width:100%;display:flex;flex-direction:column;gap:8px">
              <div style="font-size:13px;font-weight:700;color:rgba(255,255,255,.85)">窗外传来响声，你会...</div>
              <div class="tp-choice-btn is-compact" style="pointer-events:none"><img class="tp-choice-thumb" src="${A.cgLampPortrait}" alt="" /><span class="tp-choice-text" style="font-size:13px">躲到桌子底下</span></div>
              <div class="tp-choice-btn is-compact" style="pointer-events:none"><img class="tp-choice-thumb" src="${A.cgLampPortrait}" alt="" /><span class="tp-choice-text" style="font-size:13px">出去看看响声来源</span></div>
            </div>
          `,
          title: '点击分支选项',
          num: '(2/4)',
          sub: '选择不同的剧情走向'
        },
        {
          shape: 'is-wide',
          content: `
            <div style="width:100%;display:flex;align-items:center;gap:4px">
              <div style="flex:1;height:6px;border-radius:10px;background:#ff2525"></div>
              <div style="width:10px;height:10px;border-radius:50%;background:#ff2525;box-shadow:0 0 0 2px rgba(255,37,37,.35)"></div>
              <div style="flex:1.2;height:6px;border-radius:2px;background:#ff2525"></div>
              <div style="flex:.4;height:6px;border-radius:2px;background:#ff2525;position:relative"><div style="position:absolute;right:-7px;top:-4px;width:14px;height:14px;border-radius:50%;background:#fff"></div></div>
              <div style="flex:1.1;height:6px;border-radius:10px;background:rgba(255,255,255,.28)"></div>
            </div>
          `,
          title: '拖动剧情轴',
          num: '(3/4)',
          sub: '拖动可回看剧情，或重新进行分支选择'
        },
        {
          shape: 'is-circle',
          content: `
            <div style="position:relative;width:44px;height:44px;display:flex;align-items:center;justify-content:center">
              <img src="${A.coverRing}" width="44" height="44" style="position:absolute;inset:0" alt="" />
              <img src="${this.episode.cover}" width="34" height="34" style="border-radius:50%;object-fit:cover" alt="" />
            </div>
          `,
          title: '点击右上角设置',
          num: '(4/4)',
          sub: '进行播放器相关设定'
        }
      ];

      const cur = steps[this.state.guideStep];
      this.el.guideOverlay.innerHTML = `
        <div class="tp-guide-spotlight ${cur.shape}">${cur.content}</div>
        <div class="tp-guide-title">${cur.title}<span>${cur.num}</span></div>
        <div class="tp-guide-sub">${cur.sub}</div>
        <div class="tp-guide-continue">点击屏幕以继续</div>
      `;
      this.el.guideOverlay.classList.add('is-open');
    }

    /* ========== ENDING / POST-SHOW RECOMMENDATION (Figma Frame 1739336305: 727:8226, 727:9008 <-> 727:9185) ========== */
    _renderEnding() {
      const s = this.state;
      const recs = [
        { id: 'quarry', title: '采石场惊魂', studio: '远山叙事', img: A.coverQuarryWide, avatar: A.coverQuarry, mode: 'landscape' },
        { id: 'mask', title: '假面破局', studio: '远山叙事', img: A.coverFrankStone, avatar: A.coverFrankStone, mode: 'landscape' },
        { id: 'deadcity', title: '孤楼死局：封城72小时', studio: '城市边界', img: A.coverDeadCity, avatar: A.coverDeadCity, mode: 'portrait' },
        { id: 'harbor', title: '海港', studio: '潮汐互动', img: A.detroitStill1, avatar: A.coverDetroit, mode: 'landscape' },
        { id: 'lastletter', title: '最后一封信', studio: '末站剧社', img: A.coverMetro, avatar: A.coverMetro, mode: 'portrait' },
        { id: 'visitor', title: '第七位来客', studio: '纸灯叙事', img: A.coverUntilDawn, avatar: A.coverUntilDawn, mode: 'portrait' },
        { id: 'dusk', title: '雾中来信', studio: '暮色工作室', img: A.coverLis, avatar: A.coverLis, mode: 'portrait' },
        { id: 'metro', title: '末班地铁', studio: '北岸互动', img: A.coverDetroit, avatar: A.detroitStill2, mode: 'landscape' },
        { id: 'wolf', title: '暗夜回响', studio: '远山叙事', img: A.coverWolf, avatar: A.coverWolf, mode: 'landscape' },
        { id: 'twelve', title: '十二分钟', studio: '纸灯叙事', img: A.coverTwelve, avatar: A.coverTwelve, mode: 'landscape' },
        { id: 'immortality', title: '不朽胶片', studio: '城市边界', img: A.coverImmortality, avatar: A.coverImmortality, mode: 'portrait' },
        { id: 'detroit2', title: '底特律：化身为人', studio: '潮汐互动', img: A.detroitStill2, avatar: A.coverDetroit, mode: 'landscape' },
        { id: 'quarry2', title: '失落黎明', studio: '末站剧社', img: A.coverQuarrySplitL, avatar: A.coverQuarry, mode: 'landscape' },
        { id: 'shadow', title: '雨夜孤宅', studio: '暮色工作室', img: A.cgShadowPortrait, avatar: A.cgLampPortrait, mode: 'portrait' },
        { id: 'harbor2', title: '霓虹渡口', studio: '北岸互动', img: A.coverQuarrySplitR, avatar: A.coverDetroit, mode: 'landscape' },
        { id: 'chair', title: '零点证词', studio: '城市边界', img: A.cgChairStill, avatar: A.coverFrankStone, mode: 'portrait' }
      ];

      const studioPillHtml = `
        <button type="button" class="tp-end-studio ${s.followedStudio ? 'is-followed' : ''}" id="tpEndFollow">
          <span class="tp-end-studio-plus">${s.followedStudio ? '✓' : '+'}</span>
          <span>${this.episode.studio}</span>
        </button>
      `;

      const actionsHtml = `
        <div class="tp-end-actions">
          <button type="button" class="tp-end-act-btn ${s.likedShow ? 'is-active' : ''}" id="tpEndLike">
            <span class="tp-end-act-circle"><img src="${A.endLike}" alt="" /></span><span>点赞</span>
          </button>
          <button type="button" class="tp-end-act-btn ${s.favedShow ? 'is-active' : ''}" id="tpEndFav">
            <span class="tp-end-act-circle"><img src="${A.endStar}" alt="" /></span><span>收藏</span>
          </button>
          <button type="button" class="tp-end-act-btn" id="tpEndComment">
            <span class="tp-end-act-circle"><img src="${A.endComment}" alt="" /></span><span>评论</span>
          </button>
          <button type="button" class="tp-end-act-btn" id="tpEndShare">
            <span class="tp-end-act-circle"><img src="${A.endShare}" alt="" /></span><span>分享</span>
          </button>
        </div>
      `;

      const renderCards = (list) => list.map(r => `
        <div class="tp-end-rec-card" data-rec-mode="${r.mode}" data-rec-title="${r.title}" data-rec-studio="${r.studio}">
          <img class="tp-rec-bg" src="${r.img}" alt="" />
          <div class="tp-rec-studio"><img src="${r.avatar || A.coverQuarry}" alt="" /><span>${r.studio}</span></div>
          <div class="tp-rec-title">${r.title}</div>
        </div>
      `).join('');

      if (s.mode === 'landscape') {
        this.el.endingOverlay.innerHTML = `
          ${studioPillHtml}
          <div class="tp-end-sticky-head" id="tpEndHead">
            <div class="tp-end-title">${this.episode.title}</div>
          </div>
          <div class="tp-end-collapsible" id="tpEndCollapsible">
            ${actionsHtml}
            <div class="tp-end-rec-heading">猜您喜欢</div>
          </div>
          <div class="tp-end-scroll tm-scroll-y" id="tpEndScroll">
            <div class="tp-end-rec-grid">${renderCards(recs)}</div>
          </div>
        `;
        this.el.endingOverlay.classList.toggle('is-scrolled', Boolean(s.endingScrolled));
        this._bindLandscapeEndingScroll();
      } else {
        this.el.endingOverlay.classList.remove('is-scrolled');
        this.el.endingOverlay.innerHTML = `
          ${studioPillHtml}
          <div class="tp-end-title">${this.episode.title}</div>
          ${actionsHtml}
          <div class="tp-end-rec-grid">${renderCards(recs.slice(0, 6))}</div>
        `;
      }

      // In-place button state updates (zero DOM rebuild, preserves scroll position!)
      const followBtn = this.el.endingOverlay.querySelector('#tpEndFollow');
      followBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.state.followedStudio = !this.state.followedStudio;
        followBtn.classList.toggle('is-followed', this.state.followedStudio);
        const plusEl = followBtn.querySelector('.tp-end-studio-plus');
        if (plusEl) plusEl.textContent = this.state.followedStudio ? '✓' : '+';
        this.showToast(this.state.followedStudio ? `已关注 ${this.episode.studio}` : '已取消关注');
      });

      const likeBtn = this.el.endingOverlay.querySelector('#tpEndLike');
      likeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.state.likedShow = !this.state.likedShow;
        likeBtn.classList.toggle('is-active', this.state.likedShow);
        this.showToast(this.state.likedShow ? '已点赞本作品' : '已取消点赞');
      });

      const favBtn = this.el.endingOverlay.querySelector('#tpEndFav');
      favBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.state.favedShow = !this.state.favedShow;
        favBtn.classList.toggle('is-active', this.state.favedShow);
        this.showToast(this.state.favedShow ? '已加入我的收藏' : '已取消收藏');
      });

      this.el.endingOverlay.querySelector('#tpEndComment').addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.onOpenComments) this.onOpenComments();
        else this.showToast('剧评入口已打开（完整软件模式可发表点评）');
      });

      this.el.endingOverlay.querySelector('#tpEndShare').addEventListener('click', (e) => {
        e.stopPropagation();
        this.showToast('已复制作品体验链接');
      });

      // Frame 1739336305: Clicking any recommendation card jumps directly into that episode's playback mode!
      this.el.endingOverlay.querySelectorAll('[data-rec-mode]').forEach((card) => {
        card.addEventListener('click', (e) => {
          e.stopPropagation();
          const targetMode = card.dataset.recMode;
          const recTitle = card.dataset.recTitle;
          this.state.endingOpen = false;
          this.state.endingScrolled = false;
          this.el.endingOverlay.classList.remove('is-scrolled');
          if (targetMode !== this.state.mode) {
            this.setMode(targetMode);
          } else {
            const firstId = this.episode.initialPath[0];
            this._loadNode(firstId, 0, true);
            this._syncClasses();
            this._renderAll();
          }
          this.showToast(`正在进入《${recTitle}》`);
        });
      });
    }

    /* Frame 1739336305 Two-Phase Landscape Scroll-Up Collapse State Machine (727:9008 <-> 727:9185):
     * Phase 0 -> Phase 1: First upward swipe / downward scroll collapses [点赞/收藏/评论/分享] & "猜您喜欢",
     *   fades in deeper dark gradient backdrop, and keeps Row 1 cleanly aligned intact right below the title (scrollTop = 0)!
     * Phase 1 scrolling: Further scrolling moves smoothly through Rows 2–4.
     * Phase 1 -> Phase 0: Swiping/wheeling down once back at top (scrollTop <= 2) smoothly restores [点赞/收藏/评论/分享] + "猜您喜欢"! */
    _bindLandscapeEndingScroll() {
      const overlay = this.el.endingOverlay;
      const scrollEl = overlay.querySelector('#tpEndScroll');
      if (!scrollEl) return;

      let phaseLockUntil = 0;

      const enterCollapsed = () => {
        if (this.state.endingScrolled) return;
        this.state.endingScrolled = true;
        overlay.classList.add('is-scrolled');
        phaseLockUntil = Date.now() + 260;
        // Keep Row 1 100% intact cleanly right below the sticky header (matching Figma 727:9185)!
        scrollEl.scrollTop = 0;
        requestAnimationFrame(() => { scrollEl.scrollTop = 0; });
      };

      const exitCollapsed = () => {
        if (!this.state.endingScrolled) return;
        this.state.endingScrolled = false;
        overlay.classList.remove('is-scrolled');
        phaseLockUntil = Date.now() + 260;
        scrollEl.scrollTop = 0;
      };

      scrollEl.addEventListener('scroll', () => {
        if (Date.now() < phaseLockUntil) {
          if (this.state.endingScrolled && scrollEl.scrollTop > 0 && scrollEl.scrollTop < 60) {
            scrollEl.scrollTop = 0;
          }
          return;
        }
        if (!this.state.endingScrolled && scrollEl.scrollTop > 6) {
          enterCollapsed();
        }
      }, { passive: true });

      // Desktop mouse wheel: Phase 0 wheel-down -> collapse intact; Phase 1 at top wheel-up -> restore!
      overlay.onwheel = (e) => {
        if (!this.state.endingOpen || this.state.mode !== 'landscape') return;
        if (Date.now() < phaseLockUntil) {
          e.preventDefault();
          return;
        }
        if (!this.state.endingScrolled && e.deltaY > 6) {
          e.preventDefault();
          enterCollapsed();
        } else if (this.state.endingScrolled && scrollEl.scrollTop <= 2 && e.deltaY < -6) {
          e.preventDefault();
          exitCollapsed();
        }
      };

      // Mobile touch / pointer swipe (works in native landscape AND 90°-rotated portrait!)
      let swipe = null;
      overlay.onpointerdown = (e) => {
        if (!this.state.endingOpen || this.state.mode !== 'landscape') return;
        const pt = this._eventToLocal(e);
        swipe = {
          id: e.pointerId,
          startY: pt.y,
          startScrollTop: scrollEl.scrollTop,
          isManual: this._isRotated90()
        };
      };
      overlay.onpointermove = (e) => {
        if (!swipe || e.pointerId !== swipe.id) return;
        const pt = this._eventToLocal(e);
        const dyUp = swipe.startY - pt.y; // > 0 when swiping finger UP
        if (Date.now() < phaseLockUntil) return;
        if (!this.state.endingScrolled && dyUp > 18) {
          enterCollapsed();
          swipe.startY = pt.y;
          swipe.startScrollTop = 0;
          return;
        }
        if (this.state.endingScrolled && scrollEl.scrollTop <= 2 && dyUp < -22) {
          exitCollapsed();
          swipe.startY = pt.y;
          swipe.startScrollTop = 0;
          return;
        }
        if (swipe.isManual && this.state.endingScrolled && Math.abs(dyUp) > 4) {
          scrollEl.scrollTop = Math.max(0, swipe.startScrollTop + dyUp);
        }
      };
      const endSwipe = () => { swipe = null; };
      overlay.onpointerup = endSwipe;
      overlay.onpointercancel = endSwipe;
    }

    /* ========== BUYOUT UNLOCK MODAL (Figma 723:21317 & 839:12138) ========== */
    _renderBuyout() {
      this.el.buyoutBackdrop.classList.toggle('is-open', this.state.buyoutOpen);
      if (!this.state.buyoutOpen) return;
      const price = this.episode.price || 20;
      const balance = this.wallet.getBalance();
      const enough = balance >= price;

      this.el.buyoutSheet.innerHTML = `
        <div class="tp-buyout-head">
          <div class="tp-buyout-title">解锁作品</div>
          <button type="button" class="tp-buyout-close" id="tpBuyClose"><img src="${A.closeModal}" alt="" /></button>
        </div>
        <div class="tp-buyout-card">
          <div style="font-size:17px;font-weight:800;margin-bottom:8px">${this.episode.title}</div>
          <div class="tp-buyout-row">
            <span style="font-size:14px;color:rgba(255,255,255,.68)">解锁价格</span>
            <span class="tp-buyout-coin"><img src="${A.goldCoinSmall}" alt="" />${price}</span>
          </div>
          <div style="padding-top:10px;font-size:13px;color:rgba(255,255,255,.52)">已自动保存当前试看进度，解锁后立即从断点无缝续播完整内容</div>
        </div>
        <div class="tp-buyout-foot">
          <div>
            <div style="font-size:12px;color:rgba(255,255,255,.5)">需支付</div>
            <div style="display:flex;align-items:center;gap:10px;margin-top:2px">
              <span class="tp-buyout-coin" style="font-size:20px"><img src="${A.goldCoinSmall}" alt="" />${price}</span>
              <span style="font-size:12.5px;color:rgba(255,255,255,.55);display:inline-flex;align-items:center;gap:3px">余额 <img src="${A.goldCoinSmall}" width="13" height="13" alt="" />${balance}</span>
            </div>
          </div>
          <button type="button" class="tp-buyout-cta" id="tpBuyConfirm">${enough ? '确认解锁' : `去充值 (差${price - balance})`}</button>
        </div>
      `;

      this.el.buyoutSheet.querySelector('#tpBuyClose').addEventListener('click', () => {
        this.state.buyoutOpen = false;
        this._syncClasses();
        if (!this.state.trialMode || this.state.trialRemaining > 0) this._setVideoPaused(false);
      });

      this.el.buyoutSheet.querySelector('#tpBuyConfirm').addEventListener('click', () => {
        if (!enough) {
          if (this.wallet.openRecharge) {
            this.state.buyoutOpen = false;
            this._syncClasses();
            this.wallet.openRecharge(price - balance);
          } else {
            this.showToast('余额不足，请先充值金马尼');
          }
          return;
        }
        this.wallet.spend(price, `买断作品—${this.episode.title}`);
        this.state.purchased = true;
        this.state.trialMode = false;
        this.state.buyoutOpen = false;
        this.episode.chapters.forEach(c => { c.payLocked = false; c.locked = false; });
        Object.values(this.episode.nodes).forEach(n => { if (n.payLocked) { n.payLocked = false; n.locked = false; } });
        this._syncClasses();
        this._renderAll();
        this._setVideoPaused(false);
        this.showToast('买断成功！已为您从断点无缝续播');
      });
    }

    /* ========== HELPERS ========== */
    _updateSpeedHintUI() {
      if (this.state.lockArmed) {
        this.el.speedLockHintIcon.src = A.lockPillIcon;
        this.el.speedLockHintTxt.textContent = '松手锁定2.0倍速播放';
      } else {
        this.el.speedLockHintIcon.src = A.chevronUpDouble;
        this.el.speedLockHintTxt.textContent = '上滑锁定倍速';
      }
    }

    _showHud(kind, ratio) {
      const pct = Math.max(0, Math.min(100, Math.round(ratio * 100)));
      this.el.hudFill.style.width = pct + '%';
      if (kind === 'volume') {
        this.el.hudIcon.innerHTML = `<img src="${A.volumeIcon}" width="22" height="22" alt="" />`;
      } else {
        this.el.hudIcon.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M4.93 4.93l1.77 1.77M17.3 17.3l1.77 1.77M2 12h2.5M19.5 12H22M4.93 19.07l1.77-1.77M17.3 6.7l1.77-1.77"/></svg>`;
      }
      this.el.hud.classList.add('is-show');
      clearTimeout(this._timers.hud);
      this._timers.hud = setTimeout(() => this.el.hud.classList.remove('is-show'), 900);
    }

    _bumpControls() {
      this.state.controlsVisible = true;
      this._syncClasses();
      clearTimeout(this._timers.controls);
      this._timers.controls = setTimeout(() => {
        if (!this.state.paused && !this.state.expanded && !this.state.scrubbing && !this.state.branchOpen && !this.state.treeOpen) {
          this.state.controlsVisible = false;
          this._syncClasses();
        }
      }, 3600);
    }

    _resetExpandAutoHide() {
      clearTimeout(this._timers.expandAuto);
      // Figma 865:9355: Playing in Branch Mode auto-collapses after 5s; Paused keeps it open!
      this._timers.expandAuto = setTimeout(() => {
        if (this.state.expanded && !this.state.paused && !this.state.scrubbing && !this.state.branchOpen) {
          this.state.expanded = false;
          this._syncClasses();
        }
      }, 5000);
    }

    _clearTransientOverlays() {
      this.state.branchCountOverride = null;
      cancelAnimationFrame(this._timers.autoBranch);
      clearInterval(this._timers.qte);
      this.state.expanded = false;
      this.state.scrubbing = false;
      this.state.axisScrubbing = false;
      this.state.branchOpen = false;
      this.state.branchSource = null;
      this.state.branchId = null;
      this.state.treeOpen = false;
      this.state.settingsOpen = false;
      this.state.endingOpen = false;
      this.state.endingScrolled = false;
      this.state.errorOpen = false;
      this.state.buyoutOpen = false;
      this.state.qteOpen = false;
      this.state.guideOpen = false;
      this.el.endingOverlay.classList.remove('is-scrolled');
      this.el.guideOverlay.classList.remove('is-open');
      this.el.buyoutBackdrop.classList.remove('is-open');
      this.el.root.style.removeProperty('--tp-tray-offset');
    }

    _throttleToast(msg) {
      const now = Date.now();
      if (this._lastToastAt && now - this._lastToastAt < 1400) return;
      this._lastToastAt = now;
      this.showToast(msg);
    }

    _internalToast(msg) {
      let el = document.querySelector('#tmGlobalToast');
      if (!el) return;
      el.textContent = msg;
      el.classList.add('is-show');
      clearTimeout(el._t);
      el._t = setTimeout(() => el.classList.remove('is-show'), 2200);
    }
  }

  window.TianmaPlayer1217 = TianmaPlayer1217;
})();
