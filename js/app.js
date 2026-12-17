/* Tianma Interactive Theater 1217 — Complete Full-App Shell Controller
 * Connects 精选首页 / 推荐流 / 片库 / 榜单 / 我的 / 剧集详情 / 剧评抽屉 / 金马尼钱包 / 充值中心 / 收支记录
 * with the exact 1217 Player (TianmaPlayer1217).
 */
(function () {
  'use strict';

  const A = window.TM_ASSETS;
  const D = window.TM_DATA;

  class TianmaApp1217 {
    constructor(screenEl, phoneEl) {
      this.screenEl = screenEl;
      this.phoneEl = phoneEl;
      this.storageKey = 'tianma-1217-app-state-v1';

      const saved = this._loadSaved();
      this.state = {
        navTab: 'home', // 'home' | 'library' | 'rank' | 'profile'
        homeSub: 'featured', // 'featured' | 'recommend'
        heroIdx: 0,
        heroProg: 0,
        profileTab: 'owned', // 'history' | 'fav' | 'like' | 'reserve' | 'owned'
        balance: Number.isFinite(saved.balance) ? saved.balance : 1024,
        purchasedIds: new Set(saved.purchasedIds || ['twelve', 'deadcity', 'metro']),
        reservedIds: new Set(saved.reservedIds || []),
        likedIds: new Set(saved.likedIds || ['deadcity']),
        favedIds: new Set(saved.favedIds || ['detroit', 'quarry']),
        historyIds: saved.historyIds || ['deadcity', 'quarry'],
        comments: saved.comments || [...D.DEFAULT_COMMENTS],
        transactions: saved.transactions || [...D.DEFAULT_TRANSACTIONS],
        txFilter: 'all', // 'all' | 'gain' | 'spend'
        selectedTier: 'r2',
        payMethod: 'wechat',
        detailShowId: null,
        detailExpanded: false,
        detailStillIdx: 0,
        commentsOpen: false,
        walletOpen: false,
        txPageOpen: false,
        rechargeOpen: false,
        playerActive: false
      };

      this.player = null;
      this._mount();
      this._startHeroTimer();
    }

    _loadSaved() {
      try { return JSON.parse(localStorage.getItem(this.storageKey) || '{}'); }
      catch { return {}; }
    }

    _persist() {
      try {
        localStorage.setItem(this.storageKey, JSON.stringify({
          balance: this.state.balance,
          purchasedIds: [...this.state.purchasedIds],
          reservedIds: [...this.state.reservedIds],
          likedIds: [...this.state.likedIds],
          favedIds: [...this.state.favedIds],
          historyIds: this.state.historyIds,
          comments: this.state.comments,
          transactions: this.state.transactions
        }));
      } catch (_) {}
    }

    showToast(msg) {
      const el = document.querySelector('#tmGlobalToast');
      if (!el) return;
      el.textContent = msg;
      el.classList.add('is-show');
      clearTimeout(el._t);
      el._t = setTimeout(() => el.classList.remove('is-show'), 2200);
    }

    _mount() {
      this.screenEl.innerHTML = `
        <div class="ta-app" id="taApp">
          <!-- Main Tab Content -->
          <div id="taMainView"></div>

          <!-- Top Segmented Pill (visible on Home Tab) -->
          <div class="ta-top-seg" id="taTopSeg">
            <button type="button" class="ta-top-seg-btn is-active" data-home-sub="featured">精选</button>
            <button type="button" class="ta-top-seg-btn" data-home-sub="recommend">推荐</button>
          </div>

          <!-- Bottom 4-Tab Navigation Bar -->
          <nav class="ta-bottom-nav" id="taBottomNav" aria-label="主导航">
            <button type="button" class="ta-nav-btn is-active" data-nav="home" aria-label="精选"><img src="${A.navStar}" alt="" /></button>
            <button type="button" class="ta-nav-btn" data-nav="library" aria-label="剧库"><img src="${A.navClapper}" alt="" /></button>
            <button type="button" class="ta-nav-btn" data-nav="rank" aria-label="榜单"><img src="${A.navRank}" alt="" /></button>
            <button type="button" class="ta-nav-btn" data-nav="profile" aria-label="我的"><img src="${A.navUser}" alt="" /></button>
          </nav>

          <!-- Drama Detail Overlay -->
          <div class="ta-detail-overlay" id="taDetailOverlay"></div>

          <!-- Comments Drawer -->
          <div class="ta-comments-backdrop" id="taCommentsBackdrop">
            <div class="ta-comments-sheet" id="taCommentsSheet"></div>
          </div>

          <!-- Wallet Main Modal -->
          <div class="ta-wallet-backdrop" id="taWalletBackdrop">
            <div class="ta-wallet-sheet" id="taWalletSheet"></div>
          </div>

          <!-- Transactions Merged Subpage -->
          <div class="ta-subpage tm-scroll-y" id="taTxPage"></div>

          <!-- Recharge Center Subpage -->
          <div class="ta-subpage tm-scroll-y" id="taRechargePage"></div>

          <!-- Active 1217 Player Mount -->
          <div id="taPlayerHost" style="position:absolute;inset:0;z-index:88;display:none"></div>
        </div>
      `;

      const q = (id) => this.screenEl.querySelector('#' + id);
      this.el = {
        mainView: q('taMainView'),
        topSeg: q('taTopSeg'),
        bottomNav: q('taBottomNav'),
        detailOverlay: q('taDetailOverlay'),
        commentsBackdrop: q('taCommentsBackdrop'),
        commentsSheet: q('taCommentsSheet'),
        walletBackdrop: q('taWalletBackdrop'),
        walletSheet: q('taWalletSheet'),
        txPage: q('taTxPage'),
        rechargePage: q('taRechargePage'),
        playerHost: q('taPlayerHost')
      };

      this.el.topSeg.querySelectorAll('[data-home-sub]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.state.homeSub = btn.dataset.homeSub;
          this.el.topSeg.querySelectorAll('[data-home-sub]').forEach(b => b.classList.toggle('is-active', b === btn));
          this._renderMain();
        });
      });

      this.el.bottomNav.querySelectorAll('[data-nav]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.state.navTab = btn.dataset.nav;
          this.el.bottomNav.querySelectorAll('[data-nav]').forEach(b => b.classList.toggle('is-active', b === btn));
          this.el.topSeg.style.display = this.state.navTab === 'home' ? 'flex' : 'none';
          this._renderMain();
        });
      });

      this.el.commentsBackdrop.addEventListener('click', (e) => {
        if (e.target === this.el.commentsBackdrop) {
          this.state.commentsOpen = false;
          this.el.commentsBackdrop.classList.remove('is-open');
        }
      });

      this.el.walletBackdrop.addEventListener('click', (e) => {
        if (e.target === this.el.walletBackdrop) {
          this.state.walletOpen = false;
          this.el.walletBackdrop.classList.remove('is-open');
        }
      });

      this._renderMain();
    }

    _startHeroTimer() {
      setInterval(() => {
        if (this.state.navTab !== 'home' || this.state.homeSub !== 'featured' || this.state.playerActive || this.state.detailShowId) return;
        this.state.heroProg += 2.5;
        if (this.state.heroProg >= 100) {
          this.state.heroProg = 0;
          this.state.heroIdx = (this.state.heroIdx + 1) % 5;
          this._renderFeaturedHome();
        } else {
          const fill = this.el.mainView.querySelector(`.ta-hero-dot[data-hidx="${this.state.heroIdx}"] .ta-hero-dot-fill`);
          if (fill) fill.style.width = this.state.heroProg + '%';
        }
      }, 150);
    }

    _renderMain() {
      if (this.state.navTab === 'home') {
        if (this.state.homeSub === 'featured') this._renderFeaturedHome();
        else this._renderRecommendFeed();
      } else if (this.state.navTab === 'library') {
        this._renderLibrary();
      } else if (this.state.navTab === 'rank') {
        this._renderRankings();
      } else {
        this._renderProfile();
      }
    }

    /* ========== 1. FEATURED HOME (Figma 675:80662 & 675:80706) ========== */
    _renderFeaturedHome() {
      const heroShows = D.CATALOG.slice(0, 5);
      const cur = heroShows[this.state.heroIdx];
      const gridShows = [D.CATALOG[2], D.CATALOG[3], D.CATALOG[4], D.CATALOG[5], D.CATALOG[1], D.CATALOG[6]];

      this.el.mainView.innerHTML = `
        <div class="ta-page tm-scroll-y">
          <div class="ta-hero">
            <img class="ta-hero-media" src="${cur.cover}" alt="${cur.title}" />
            <video class="ta-hero-media" src="${cur.heroVideo}" poster="${cur.cover}" autoplay loop muted playsinline style="opacity:.82"></video>
            <div class="ta-hero-grad"></div>
            <div class="ta-hero-info">
              <img class="ta-laurel" src="${A.laurelBadge}" alt="编辑精选" />
              <div class="ta-hero-title-row" data-open-detail="${cur.id}">
                <span>${cur.title}</span>
                <span style="font-size:22px;opacity:.7">›</span>
              </div>
              <div class="ta-hero-sub">${cur.subtitle}</div>
              <div class="ta-hero-pills">
                <span class="ta-pill-red">${cur.rating} <span>高分</span></span>
                <span class="ta-pill-gray"><span>${cur.rank.split(' ')[0]}</span> ${cur.rank.split(' ')[1] || ''}</span>
              </div>
              <button type="button" class="ta-hero-play" data-play-show="${cur.id}" aria-label="立即播放">
                <img src="${A.playHeroTri}" alt="" />
              </button>
            </div>
            <div class="ta-hero-dots">
              ${heroShows.map((s, i) => `
                <div class="ta-hero-dot ${i < this.state.heroIdx ? 'is-done' : ''}" data-hidx="${i}">
                  <div class="ta-hero-dot-fill" style="width:${i < this.state.heroIdx ? 100 : (i === this.state.heroIdx ? this.state.heroProg : 0)}%"></div>
                </div>
              `).join('')}
            </div>
          </div>

          <div class="ta-home-sheet">
            <div class="ta-card-grid">
              ${gridShows.map(s => {
                const isRes = this.state.reservedIds.has(s.id);
                let badgeHtml = '';
                if (s.unreleased) {
                  badgeHtml = `<div class="ta-corner-badge is-reserve"><img src="${A.tagClockIcon}" alt="" /><span>${isRes ? '已预约' : '可预约'}</span></div>`;
                } else if (s.badge?.type === 'new') {
                  badgeHtml = `<div class="ta-corner-badge is-new"><img src="${A.tagSparkleIcon}" alt="" /><span>${s.badge.text}</span></div>`;
                } else {
                  badgeHtml = `<div class="ta-corner-badge is-rank"><span>${s.rank}</span></div>`;
                }
                return `
                  <div class="ta-poster-card" data-open-detail="${s.id}">
                    <div class="ta-poster-img-wrap">
                      <img class="ta-poster-img" src="${s.poster}" alt="${s.title}" />
                      ${badgeHtml}
                      <div class="ta-poster-tags">${s.tags.map(t => `<span class="ta-poster-tag">${t}</span>`).join('')}</div>
                    </div>
                    <div class="ta-poster-title">${s.title}</div>
                    <div class="ta-poster-sub">${s.subtitle}</div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      `;

      this.el.mainView.querySelectorAll('[data-hidx]').forEach((dot) => {
        dot.addEventListener('click', () => {
          this.state.heroIdx = Number(dot.dataset.hidx);
          this.state.heroProg = 0;
          this._renderFeaturedHome();
        });
      });

      this._bindCardActions();
    }

    /* ========== 2. RECOMMENDATION VERTICAL FEED ("推荐" Tab) ========== */
    _renderRecommendFeed() {
      const feedShows = [D.CATALOG[6], D.CATALOG[7], D.CATALOG[0], D.CATALOG[1]];
      this.el.mainView.innerHTML = `
        <div class="ta-feed tm-scroll-y">
          ${feedShows.map((s) => {
            const liked = this.state.likedIds.has(s.id);
            const faved = this.state.favedIds.has(s.id);
            return `
              <section class="ta-feed-item">
                <video class="ta-feed-video" src="${s.heroVideo}" poster="${s.poster}" autoplay loop muted playsinline></video>
                <div class="ta-feed-grad"></div>
                <div class="ta-feed-rail">
                  <button type="button" class="ta-feed-act ${faved ? 'is-active' : ''}" data-feed-fav="${s.id}">
                    <span class="ta-feed-act-icon"><img src="${A.detailFav}" width="28" height="28" alt="" /></span>
                    <span>${s.favs}</span>
                  </button>
                  <button type="button" class="ta-feed-act ${liked ? 'is-active' : ''}" data-feed-like="${s.id}">
                    <span class="ta-feed-act-icon"><img src="${A.detailHeart}" width="28" height="28" alt="" /></span>
                    <span>${s.likes}</span>
                  </button>
                  <button type="button" class="ta-feed-act" data-open-comments="${s.id}">
                    <span class="ta-feed-act-icon"><img src="${A.endComment}" width="26" height="26" alt="" /></span>
                    <span>${s.commentsCount || '1992'}</span>
                  </button>
                  <button type="button" class="ta-feed-act" data-share-show="${s.id}">
                    <span class="ta-feed-act-icon"><img src="${A.endShare}" width="26" height="26" alt="" /></span>
                    <span>分享</span>
                  </button>
                </div>
                <div class="ta-feed-bottom">
                  <div class="ta-feed-title" data-open-detail="${s.id}">${s.title} ›</div>
                  <div class="ta-feed-desc">${s.subtitle}</div>
                  <button type="button" class="ta-feed-enter-cta" data-play-show="${s.id}">
                    <div class="ta-feed-cta-prog" style="width:48%"></div>
                    <span style="position:relative;z-index:2">▶ 进入剧情 ${s.chaptersCount}</span>
                  </button>
                </div>
              </section>
            `;
          }).join('')}
        </div>
      `;

      this.el.mainView.querySelectorAll('[data-feed-fav]').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.feedFav;
          if (this.state.favedIds.has(id)) this.state.favedIds.delete(id);
          else this.state.favedIds.add(id);
          this._persist();
          this._renderRecommendFeed();
        });
      });

      this.el.mainView.querySelectorAll('[data-feed-like]').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.feedLike;
          if (this.state.likedIds.has(id)) this.state.likedIds.delete(id);
          else this.state.likedIds.add(id);
          this._persist();
          this._renderRecommendFeed();
        });
      });

      this.el.mainView.querySelectorAll('[data-open-comments]').forEach(btn => {
        btn.addEventListener('click', () => this.openCommentsDrawer());
      });

      this.el.mainView.querySelectorAll('[data-share-show]').forEach(btn => {
        btn.addEventListener('click', () => this.showToast('已复制剧集分享链接'));
      });

      this._bindCardActions();
    }

    /* ========== 3. LIBRARY & RANKINGS TABS ========== */
    _renderLibrary() {
      this.el.mainView.innerHTML = `
        <div class="ta-page tm-scroll-y" style="padding:74px 18px 106px">
          <div style="font-size:24px;font-weight:800;margin-bottom:6px">互动剧库</div>
          <div style="font-size:13px;color:rgba(255,255,255,.5);margin-bottom:16px">竖屏互动短剧 & 横屏互动影游全收录 · 点击进入详情或直接游玩</div>
          <div class="ta-card-grid">
            ${D.CATALOG.map(s => `
              <div class="ta-poster-card" data-open-detail="${s.id}">
                <div class="ta-poster-img-wrap">
                  <img class="ta-poster-img" src="${s.poster}" alt="${s.title}" />
                  <div class="ta-corner-badge ${s.orientation === 'landscape' ? 'is-new' : 'is-rank'}">
                    <span>${s.orientation === 'landscape' ? '横屏影游' : '竖屏短剧'}</span>
                  </div>
                  <div class="ta-poster-tags">${s.tags.map(t => `<span class="ta-poster-tag">${t}</span>`).join('')}</div>
                </div>
                <div class="ta-poster-title">${s.title}</div>
                <div class="ta-poster-sub">${s.endings} · ${s.chaptersCount}</div>
              </div>
            `).join('')}
          </div>
        </div>
      `;
      this._bindCardActions();
    }

    _renderRankings() {
      this.el.mainView.innerHTML = `
        <div class="ta-page tm-scroll-y" style="padding:74px 18px 106px">
          <div style="font-size:24px;font-weight:800;margin-bottom:6px">天马热度榜</div>
          <div style="font-size:13px;color:rgba(255,255,255,.5);margin-bottom:16px">依据完播探索率与分支收集热度实时更新</div>
          <div style="display:flex;flex-direction:column;gap:12px">
            ${D.CATALOG.map((s, idx) => `
              <div data-open-detail="${s.id}" style="display:flex;align-items:center;gap:12px;padding:10px;border-radius:14px;background:rgba(255,255,255,.06);cursor:pointer">
                <div style="width:24px;text-align:center;font-size:18px;font-weight:900;color:${idx < 3 ? '#ff4a3a' : 'rgba(255,255,255,.45)'}">${idx + 1}</div>
                <img src="${s.poster}" width="58" height="76" style="border-radius:10px;object-fit:cover;flex-shrink:0" alt="" />
                <div style="flex:1;min-width:0">
                  <div style="font-size:15.5px;font-weight:800;margin-bottom:3px">${s.title}</div>
                  <div style="font-size:12.5px;color:rgba(255,255,255,.55);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-bottom:6px">${s.subtitle}</div>
                  <div style="display:flex;gap:6px">
                    <span class="ta-pill-red" style="padding:2px 7px;font-size:11.5px">${s.rating} 高分</span>
                    <span class="ta-pill-gray" style="padding:2px 7px;font-size:11.5px">${s.endings}</span>
                  </div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      `;
      this._bindCardActions();
    }

    /* ========== 4. PROFILE & GOLD COIN WALLET (Figma 723:19091) ========== */
    _renderProfile() {
      const tabs = [
        { k: 'history', lbl: '历史' },
        { k: 'fav', lbl: '收藏' },
        { k: 'like', lbl: '点赞' },
        { k: 'reserve', lbl: '预约' },
        { k: 'owned', lbl: '已购' }
      ];

      let list = [];
      if (this.state.profileTab === 'owned') {
        list = [
          { id: 'quarry', title: '弗兰克·斯通的...', poster: A.coverFrankStone, tag: '已买断', cls: 'is-gold' },
          { id: 'immortality', title: '直到黎明', poster: A.coverUntilDawn, tag: '已付费', cls: 'is-purple' },
          { id: 'wolf', title: '与狼同行', poster: A.coverWolf, tag: '已买断', cls: 'is-gold' },
          { id: 'detroit', title: '底特律：化身为人', poster: A.coverDetroit, tag: '已买断', cls: 'is-gold' },
          { id: 'twelve', title: '十二分钟', poster: A.coverTwelve, tag: '已付费', cls: 'is-purple' }
        ];
      } else if (this.state.profileTab === 'history') {
        list = this.state.historyIds.map(id => D.CATALOG.find(c => c.id === id)).filter(Boolean);
      } else if (this.state.profileTab === 'fav') {
        list = [...this.state.favedIds].map(id => D.CATALOG.find(c => c.id === id)).filter(Boolean);
      } else if (this.state.profileTab === 'like') {
        list = [...this.state.likedIds].map(id => D.CATALOG.find(c => c.id === id)).filter(Boolean);
      } else if (this.state.profileTab === 'reserve') {
        list = [...this.state.reservedIds].map(id => D.CATALOG.find(c => c.id === id)).filter(Boolean);
      }

      this.el.mainView.innerHTML = `
        <div class="ta-page tm-scroll-y">
          <div class="ta-profile-hero">
            <div class="ta-profile-topbar">
              <button type="button" class="ta-wallet-pill" id="taOpenWallet">
                <img src="${A.goldCoinSmall}" alt="" />
                <span>${this.state.balance.toLocaleString()}</span>
                <span style="opacity:.6">›</span>
              </button>
              <div style="display:flex;gap:8px">
                <button type="button" style="position:relative;width:38px;height:38px;border-radius:50%;background:rgba(255,255,255,.12);display:flex;align-items:center;justify-content:center" id="taBellBtn">
                  <img src="${A.bellIcon}" width="20" height="20" alt="" />
                  <span style="position:absolute;top:-2px;right:-2px;min-width:17px;height:17px;border-radius:10px;background:#ff2b22;font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center">3</span>
                </button>
              </div>
            </div>
            <img class="ta-profile-avatar" src="${A.avatarHorse}" alt="will" />
            <div style="font-size:20px;font-weight:800;margin-bottom:6px">will</div>
            <div style="font-size:13px;color:rgba(255,255,255,.58);max-width:290px;margin:0 auto">Design is not just what it looks like. Design is how it works.</div>
          </div>

          <div class="ta-profile-tabs">
            ${tabs.map(t => `<button type="button" class="ta-prof-tab ${this.state.profileTab === t.k ? 'is-active' : ''}" data-ptab="${t.k}">${t.lbl}</button>`).join('')}
          </div>

          ${list.length ? `
            <div class="ta-owned-grid">
              ${list.map(item => `
                <div class="ta-owned-card" data-open-detail="${item.id}">
                  <div class="ta-owned-cover">
                    <img src="${item.poster}" alt="${item.title}" />
                    ${item.tag ? `<span class="ta-owned-badge ${item.cls}">${item.tag}</span>` : ''}
                  </div>
                  <div style="font-size:13px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${item.title}</div>
                </div>
              `).join('')}
            </div>
          ` : `
            <div style="margin:24px 18px;padding:42px 20px;border-radius:18px;background:rgba(255,255,255,.05);text-align:center">
              <div style="font-size:16px;font-weight:700;color:rgba(255,255,255,.78);margin-bottom:6px">快去收集喜爱的作品吧~</div>
              <div style="font-size:12.5px;color:rgba(255,255,255,.4)">看过的互动剧，点一下心就会出现在这里。</div>
            </div>
          `}
        </div>
      `;

      this.el.mainView.querySelector('#taOpenWallet').addEventListener('click', () => this.openWalletModal());
      this.el.mainView.querySelector('#taBellBtn').addEventListener('click', () => this.showToast('您有 3 条预约上线与回复通知'));
      this.el.mainView.querySelectorAll('[data-ptab]').forEach(btn => {
        btn.addEventListener('click', () => {
          this.state.profileTab = btn.dataset.ptab;
          this._renderProfile();
        });
      });
      this._bindCardActions();
    }

    /* ========== 5. DRAMA DETAIL OVERLAY (Figma 543:66821 & 723:21224) ========== */
    openDetail(showId) {
      const show = D.CATALOG.find(s => s.id === showId);
      if (!show) return;
      this.state.detailShowId = showId;
      this.state.detailExpanded = false;
      this._renderDetail();
      this.el.detailOverlay.classList.add('is-open');
    }

    _renderDetail() {
      const s = D.CATALOG.find(x => x.id === this.state.detailShowId);
      if (!s) return;
      const isPurchased = this.state.purchasedIds.has(s.id);
      const isReserved = this.state.reservedIds.has(s.id);
      const isLiked = this.state.likedIds.has(s.id);
      const isFaved = this.state.favedIds.has(s.id);
      const stills = s.stills || [s.cover, A.detroitStill1, A.detroitStill2, s.poster];

      let ctaHtml = '';
      if (s.unreleased) {
        ctaHtml = `<button type="button" class="ta-cta-red" id="taDetReserve" style="flex:1;${isReserved ? 'background:#333' : ''}">${isReserved ? '✓ 已预约（上线推送）' : '立即预约'}</button>`;
      } else if (isPurchased) {
        ctaHtml = `<button type="button" class="ta-cta-red" id="taDetPlayNow" style="flex:1">立即游玩</button>`;
      } else if (s.hasTrial) {
        // Figma 723:21224 exact split entry: "免费试玩" + "🪙 20 解锁"
        ctaHtml = `
          <div class="ta-split-ctas">
            <button type="button" class="ta-cta-red" id="taDetTrial">免费试玩</button>
            <button type="button" class="ta-cta-gold" id="taDetBuy"><img src="${A.goldCoinSmall}" alt="" />${s.price} 解锁</button>
          </div>
        `;
      } else {
        ctaHtml = `<button type="button" class="ta-cta-red" id="taDetBuy" style="flex:1"><img src="${A.goldCoinSmall}" width="20" height="20" alt="" />${s.price} 解锁</button>`;
      }

      this.el.detailOverlay.innerHTML = `
        <div class="ta-detail-scroll tm-scroll-y">
          <div class="ta-detail-hero">
            <img class="ta-detail-cover" src="${stills[this.state.detailStillIdx] || s.cover}" alt="${s.title}" />
            <div class="ta-detail-topbar">
              <button type="button" class="ta-detail-back" id="taDetBack" aria-label="返回">
                <svg width="10" height="18" viewBox="0 0 10 18" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 1.5L1.5 9l7 7.5"/></svg>
              </button>
              <button type="button" id="taDetShare" style="width:36px;height:36px;display:flex;align-items:center;justify-content:center">
                <img src="${A.detailShare}" width="26" height="26" alt="分享" />
              </button>
            </div>
          </div>

          <div class="ta-detail-stills tm-scroll-x">
            ${stills.map((img, i) => `
              <div class="ta-still-item ${i === this.state.detailStillIdx ? 'is-active' : ''}" data-still="${i}">
                <img src="${img}" alt="" />
                ${i === this.state.detailStillIdx ? '<div class="ta-still-prog"></div>' : ''}
              </div>
            `).join('')}
          </div>

          <div class="ta-detail-body">
            <div class="ta-detail-title">${s.title}</div>
            <div class="ta-detail-hooks">
              <img src="${A.laurelBadge}" height="32" style="margin-left:-8px" alt="编辑精选" />
              <span class="ta-pill-red">${s.rating} <span>高分</span></span>
              <span class="ta-pill-gray">${s.rank}</span>
              <span class="ta-pill-gray">${s.endings}</span>
              <span class="ta-pill-gray">${s.orientation === 'landscape' ? '横屏' : '竖屏'}</span>
            </div>

            <div class="ta-detail-desc ${this.state.detailExpanded ? '' : 'is-clamped'}" id="taDetDesc">${s.subtitle}</div>

            <div class="ta-detail-tags">
              ${s.tags.map(t => `<span class="ta-outline-tag">${t} ›</span>`).join('')}
            </div>

            <div class="ta-review-card">
              <div class="ta-review-head">
                <div style="display:flex;align-items:baseline;gap:8px">
                  <span style="font-size:18px;font-weight:800">剧评</span>
                  <span style="font-size:14px;color:rgba(255,255,255,.55)">${1987 + this.state.comments.length}</span>
                </div>
                <button type="button" id="taDetWriteComment" style="display:inline-flex;align-items:center;gap:5px;font-size:14.5px;font-weight:700;color:rgba(255,255,255,.92)">
                  <img src="${A.detailEdit}" width="18" height="18" alt="" />写点评
                </button>
              </div>
              ${this.state.comments.slice(0, 2).map(c => `
                <div class="ta-review-item" data-open-all-comments="1" style="cursor:pointer">
                  <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
                    <div style="display:flex;align-items:center;gap:8px">
                      <img src="${c.avatar}" width="24" height="24" style="border-radius:50%;object-fit:cover" alt="" />
                      <span style="font-size:14.5px;font-weight:700">${c.user}</span>
                    </div>
                    <span style="display:inline-flex;align-items:center;gap:4px;padding:4px 9px;border-radius:40px;border:1px solid rgba(255,255,255,.12);font-size:13px;color:rgba(255,255,255,.65)">
                      <img src="${A.detailThumbUp}" width="14" height="14" alt="" />${c.likes}
                    </span>
                  </div>
                  <div style="font-size:14px;line-height:22px;color:rgba(255,255,255,.66)">${c.text}</div>
                </div>
              `).join('')}
            </div>
          </div>
        </div>

        <div class="ta-detail-foot">
          <button type="button" class="ta-foot-icon-btn ${isLiked ? 'is-active' : ''}" id="taDetLike">
            <img src="${A.detailHeart}" alt="" /><span>${s.likes}</span>
          </button>
          <button type="button" class="ta-foot-icon-btn ${isFaved ? 'is-active' : ''}" id="taDetFav">
            <img src="${A.detailFav}" alt="" /><span>${s.favs}</span>
          </button>
          ${ctaHtml}
        </div>
      `;

      const q = (id) => this.el.detailOverlay.querySelector('#' + id);
      q('taDetBack').addEventListener('click', () => {
        this.state.detailShowId = null;
        this.el.detailOverlay.classList.remove('is-open');
      });
      q('taDetShare').addEventListener('click', () => this.showToast('已复制作品详情链接'));
      q('taDetDesc').addEventListener('click', () => {
        this.state.detailExpanded = !this.state.detailExpanded;
        this._renderDetail();
      });
      q('taDetWriteComment').addEventListener('click', () => this.openCommentsDrawer());
      this.el.detailOverlay.querySelectorAll('[data-open-all-comments]').forEach(el => {
        el.addEventListener('click', () => this.openCommentsDrawer());
      });
      this.el.detailOverlay.querySelectorAll('[data-still]').forEach(el => {
        el.addEventListener('click', () => {
          this.state.detailStillIdx = Number(el.dataset.still);
          this._renderDetail();
        });
      });

      q('taDetLike').addEventListener('click', () => {
        if (this.state.likedIds.has(s.id)) this.state.likedIds.delete(s.id);
        else this.state.likedIds.add(s.id);
        this._persist();
        this._renderDetail();
      });
      q('taDetFav').addEventListener('click', () => {
        if (this.state.favedIds.has(s.id)) this.state.favedIds.delete(s.id);
        else this.state.favedIds.add(s.id);
        this._persist();
        this._renderDetail();
      });

      if (q('taDetReserve')) {
        q('taDetReserve').addEventListener('click', () => {
          if (this.state.reservedIds.has(s.id)) {
            this.state.reservedIds.delete(s.id);
            this.showToast('已取消预约');
          } else {
            this.state.reservedIds.add(s.id);
            this.showToast('预约成功！上线后将第一时间推送通知');
          }
          this._persist();
          this._renderDetail();
          this._renderMain();
        });
      }
      if (q('taDetPlayNow')) {
        q('taDetPlayNow').addEventListener('click', () => this.enterPlayer(s, { trialMode: false }));
      }
      if (q('taDetTrial')) {
        q('taDetTrial').addEventListener('click', () => this.enterPlayer(s, { trialMode: true }));
      }
      if (q('taDetBuy')) {
        q('taDetBuy').addEventListener('click', () => {
          if (this.state.balance < s.price) {
            this.showToast(`余额不足（还差 ${s.price - this.state.balance} 金马尼），为您打开充值中心`);
            this.openRechargePage();
            return;
          }
          this._spendCoins(s.price, `买断作品—${s.title}`);
          this.state.purchasedIds.add(s.id);
          this._persist();
          this._renderDetail();
          this.showToast(`已成功解锁《${s.title}》！立即进入游玩`);
          setTimeout(() => this.enterPlayer(s, { trialMode: false }), 500);
        });
      }
    }

    /* ========== 6. COMMENTS DRAWER (Figma 872:23864 — Non-empty validation!) ========== */
    openCommentsDrawer() {
      this.state.commentsOpen = true;
      this._renderComments();
      this.el.commentsBackdrop.classList.add('is-open');
    }

    _renderComments() {
      this.el.commentsSheet.innerHTML = `
        <div style="width:36px;height:4px;border-radius:2px;background:rgba(255,255,255,.25);margin:0 auto 12px"></div>
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">
          <div style="width:32px"></div>
          <div style="font-size:15.5px;font-weight:800">${(8266 + this.state.comments.length).toLocaleString()} 条剧评</div>
          <button type="button" id="taComClose" aria-label="关闭剧评" style="width:32px;height:32px;display:flex;align-items:center;justify-content:center;font-size:22px;color:rgba(255,255,255,.8);position:relative;z-index:5">×</button>
        </div>
        <div class="ta-comments-list tm-scroll-y">
          ${this.state.comments.map((c, i) => `
            <div class="ta-comment-row">
              <img class="ta-comment-avatar" src="${c.avatar}" alt="" />
              <div style="flex:1">
                <div style="font-size:13px;color:rgba(255,255,255,.56);margin-bottom:4px">${c.user}</div>
                <div style="font-size:14.5px;line-height:21px;color:rgba(255,255,255,.92);margin-bottom:6px">${c.text}</div>
                <div style="display:flex;gap:12px;font-size:12px;color:rgba(255,255,255,.42)">
                  <span>${c.time}</span>
                  <span>回复</span>
                  ${c.replies ? `<span>— 展开 ${c.replies} 条回复 ⌄</span>` : ''}
                </div>
              </div>
              <button type="button" data-com-like="${i}" style="display:flex;flex-direction:column;align-items:center;gap:2px;font-size:12px;color:${c.liked ? '#ff6a3a' : 'rgba(255,255,255,.52)'}">
                <span style="font-size:16px">${c.liked ? '♥' : '♡'}</span>
                <span>${c.likes}</span>
              </button>
            </div>
          `).join('')}
        </div>
        <div class="ta-comment-input-bar">
          <input class="ta-comment-input" id="taComInput" type="text" placeholder="写点评..." />
          <button type="button" class="ta-comment-send" id="taComSend">发布</button>
        </div>
      `;

      this.el.commentsSheet.querySelector('#taComClose').addEventListener('click', (e) => {
        e.stopPropagation();
        this.state.commentsOpen = false;
        this.el.commentsBackdrop.classList.remove('is-open');
      });

      this.el.commentsSheet.querySelectorAll('[data-com-like]').forEach(btn => {
        btn.addEventListener('click', () => {
          const c = this.state.comments[Number(btn.dataset.comLike)];
          c.liked = !c.liked;
          c.likes += c.liked ? 1 : -1;
          this._persist();
          this._renderComments();
        });
      });

      const send = () => {
        const input = this.el.commentsSheet.querySelector('#taComInput');
        const txt = (input.value || '').trim();
        // Figma 461:4862: Empty comment cannot be published!
        if (!txt) {
          this.showToast('请输入点评内容后再发布');
          return;
        }
        this.state.comments.unshift({
          id: 'c_' + Date.now(),
          user: 'will',
          avatar: A.avatarHorse,
          text: txt,
          time: '刚刚',
          likes: 1,
          liked: true,
          replies: 0
        });
        this._persist();
        this._renderComments();
        if (this.state.detailShowId) this._renderDetail();
        this.showToast('点评发布成功');
      };
      this.el.commentsSheet.querySelector('#taComSend').addEventListener('click', send);
      this.el.commentsSheet.querySelector('#taComInput').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') send();
      });
    }

    /* ========== 7. WALLET MODAL + MERGED TRANSACTIONS + RECHARGE CENTER ========== */
    openWalletModal() {
      this.state.walletOpen = true;
      this.el.walletSheet.innerHTML = `
        <div style="width:36px;height:4px;border-radius:2px;background:rgba(255,255,255,.25);margin:0 auto 14px"></div>
        <div style="display:flex;align-items:center;justify-content:center;position:relative;margin-bottom:20px">
          <span style="font-size:17px;font-weight:800">钱包</span>
          <button type="button" id="taWClose" style="position:absolute;right:0;width:34px;height:34px;border-radius:50%;background:rgba(255,255,255,.1);display:flex;align-items:center;justify-content:center"><img src="${A.closeModal}" width="13" height="13" alt="" /></button>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px">
          <div>
            <div style="font-size:14px;color:rgba(255,255,255,.65);margin-bottom:4px">金马尼</div>
            <div style="font-size:44px;font-weight:900;letter-spacing:-1px">${this.state.balance}</div>
          </div>
          <img src="${A.goldCoin}" width="108" height="108" style="object-fit:contain;margin-bottom:-22px" alt="" />
        </div>
        <div style="background:#17171a;border-radius:20px;padding:18px 16px 8px">
          <button type="button" class="ta-red-full-btn" id="taWRecharge">充值金马尼</button>
          <button type="button" id="taWTx" style="width:100%;display:flex;align-items:center;justify-content:space-between;padding:18px 4px 10px;font-size:15.5px;font-weight:600;color:rgba(255,255,255,.9)">
            <span>消费记录（含获取明细）</span><span style="opacity:.5">›</span>
          </button>
        </div>
      `;
      this.el.walletBackdrop.classList.add('is-open');
      this.el.walletSheet.querySelector('#taWClose').addEventListener('click', () => {
        this.state.walletOpen = false;
        this.el.walletBackdrop.classList.remove('is-open');
      });
      this.el.walletSheet.querySelector('#taWRecharge').addEventListener('click', () => {
        this.state.walletOpen = false;
        this.el.walletBackdrop.classList.remove('is-open');
        this.openRechargePage();
      });
      this.el.walletSheet.querySelector('#taWTx').addEventListener('click', () => {
        this.state.walletOpen = false;
        this.el.walletBackdrop.classList.remove('is-open');
        this.openTransactionsPage();
      });
    }

    openTransactionsPage() {
      this.state.txPageOpen = true;
      const list = this.state.transactions.filter(t => this.state.txFilter === 'all' || t.type === this.state.txFilter);
      this.el.txPage.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:24px">
          <button type="button" id="taTxBack" style="width:38px;height:38px;border-radius:50%;background:rgba(255,255,255,.12);display:flex;align-items:center;justify-content:center">‹</button>
          <span style="font-size:17px;font-weight:800">收支记录</span>
          <span style="width:38px"></span>
        </div>
        <div style="text-align:center;margin-bottom:24px">
          <div style="font-size:48px;font-weight:900">${this.state.balance}</div>
          <div style="font-size:13px;color:rgba(255,255,255,.48)">我的金马尼余额</div>
        </div>
        <div style="background:#141417;border-radius:20px;padding:14px;flex:1;margin-bottom:18px">
          <div style="display:flex;gap:8px;margin-bottom:14px">
            ${[['all','全部'],['gain','获取记录'],['spend','消费记录']].map(([k,l]) => `
              <button type="button" data-txf="${k}" style="padding:7px 14px;border-radius:40px;font-size:13.5px;font-weight:700;background:${this.state.txFilter===k?'rgba(255,255,255,.24)':'rgba(255,255,255,.07)'};color:${this.state.txFilter===k?'#fff':'rgba(255,255,255,.65)'}">${l}</button>
            `).join('')}
          </div>
          ${list.map(t => `
            <div style="display:flex;align-items:center;justify-content:space-between;padding:12px 4px;border-top:1px solid rgba(255,255,255,.05)">
              <div>
                <div style="font-size:15px;font-weight:700;margin-bottom:3px">${t.title}</div>
                <div style="font-size:12px;color:rgba(255,255,255,.42)">${t.time}</div>
              </div>
              <div style="display:inline-flex;align-items:center;gap:6px;font-size:17px;font-weight:800;color:${t.amount>0?'rgba(255,255,255,.78)':'#ff3838'}">
                <span>${t.amount>0?'+':''}${t.amount}</span>
                <img src="${A.goldCoinSmall}" width="20" height="20" alt="" />
              </div>
            </div>
          `).join('')}
        </div>
        <button type="button" class="ta-red-full-btn" id="taTxGoRecharge">充值金马尼</button>
      `;
      this.el.txPage.classList.add('is-open');
      this.el.txPage.querySelector('#taTxBack').addEventListener('click', () => this.el.txPage.classList.remove('is-open'));
      this.el.txPage.querySelector('#taTxGoRecharge').addEventListener('click', () => {
        this.el.txPage.classList.remove('is-open');
        this.openRechargePage();
      });
      this.el.txPage.querySelectorAll('[data-txf]').forEach(btn => {
        btn.addEventListener('click', () => {
          this.state.txFilter = btn.dataset.txf;
          this.openTransactionsPage();
        });
      });
    }

    openRechargePage() {
      this.state.rechargeOpen = true;
      this.el.rechargePage.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:18px">
          <button type="button" id="taRecBack" style="width:38px;height:38px;border-radius:50%;background:rgba(255,255,255,.12);display:flex;align-items:center;justify-content:center">‹</button>
          <span style="font-size:17px;font-weight:800">充值中心</span>
          <span style="width:38px"></span>
        </div>
        <div style="text-align:center;margin-bottom:16px">
          <div style="font-size:44px;font-weight:900">${this.state.balance}</div>
          <div style="font-size:13px;color:rgba(255,255,255,.48)">我的金马尼余额</div>
        </div>
        <div style="font-size:13.5px;font-weight:700;color:rgba(255,255,255,.78)">充值选择</div>
        <div class="ta-recharge-grid">
          ${D.RECHARGE_TIERS.map(t => `
            <div class="ta-tier-card ${this.state.selectedTier===t.id?'is-selected':''}" data-tier="${t.id}">
              <img src="${t.icon}" alt="" />
              <div>
                <div style="font-size:13px;color:rgba(255,255,255,.65)">${t.coins} 金马尼</div>
                <div style="font-size:20px;font-weight:900">¥${t.price}</div>
              </div>
              <div class="ta-tier-check">✓</div>
            </div>
          `).join('')}
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;padding:12px 14px;border-radius:14px;background:#16161a;margin-bottom:16px">
          <span style="font-size:14px;font-weight:700">自定义金马尼数量</span>
          <input id="taCustomCoins" type="number" min="10" max="10000" placeholder="10~10000" style="width:110px;height:32px;border-radius:8px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);padding:0 10px;text-align:center;color:#fff;outline:none" />
          <span style="font-size:13.5px;color:rgba(255,255,255,.7)">金马尼</span>
        </div>
        <div style="font-size:13.5px;font-weight:700;color:rgba(255,255,255,.78);margin-bottom:10px">支付方式</div>
        <div style="display:flex;flex-direction:column;gap:12px;margin-bottom:20px">
          <button type="button" data-pay="wechat" style="display:flex;align-items:center;justify-content:space-between">
            <span style="display:inline-flex;align-items:center;gap:10px;font-size:15px;font-weight:600"><img src="${A.wechatPay}" width="22" height="22" alt="" />微信支付充值</span>
            <span style="width:20px;height:20px;border-radius:5px;border:1.5px solid ${this.state.payMethod==='wechat'?'#ff2b22':'rgba(255,255,255,.3)'};background:${this.state.payMethod==='wechat'?'#ff2b22':'transparent'};display:flex;align-items:center;justify-content:center;font-size:12px">${this.state.payMethod==='wechat'?'✓':''}</span>
          </button>
          <button type="button" data-pay="alipay" style="display:flex;align-items:center;justify-content:space-between">
            <span style="display:inline-flex;align-items:center;gap:10px;font-size:15px;font-weight:600"><img src="${A.alipay}" width="22" height="22" alt="" />支付宝支付充值</span>
            <span style="width:20px;height:20px;border-radius:5px;border:1.5px solid ${this.state.payMethod==='alipay'?'#ff2b22':'rgba(255,255,255,.3)'};background:${this.state.payMethod==='alipay'?'#ff2b22':'transparent'};display:flex;align-items:center;justify-content:center;font-size:12px">${this.state.payMethod==='alipay'?'✓':''}</span>
          </button>
        </div>
        <button type="button" class="ta-red-full-btn" id="taRecSubmit" style="margin-top:auto">立即充值</button>
      `;
      this.el.rechargePage.classList.add('is-open');
      this.el.rechargePage.querySelector('#taRecBack').addEventListener('click', () => this.el.rechargePage.classList.remove('is-open'));
      this.el.rechargePage.querySelectorAll('[data-tier]').forEach(c => {
        c.addEventListener('click', () => {
          this.state.selectedTier = c.dataset.tier;
          this.openRechargePage();
        });
      });
      this.el.rechargePage.querySelectorAll('[data-pay]').forEach(p => {
        p.addEventListener('click', () => {
          this.state.payMethod = p.dataset.pay;
          this.openRechargePage();
        });
      });
      this.el.rechargePage.querySelector('#taRecSubmit').addEventListener('click', () => {
        const custom = parseInt(this.el.rechargePage.querySelector('#taCustomCoins').value, 10);
        const tier = D.RECHARGE_TIERS.find(t => t.id === this.state.selectedTier);
        const add = Number.isFinite(custom) && custom >= 10 ? custom : (tier ? tier.coins : 120);
        this.state.balance += add;
        this.state.transactions.unshift({
          id: 't_' + Date.now(),
          title: this.state.payMethod === 'wechat' ? '微信支付充值' : '支付宝支付充值',
          time: new Date().toISOString().replace('T', ' ').slice(0, 19),
          amount: add,
          type: 'gain'
        });
        this._persist();
        this.el.rechargePage.classList.remove('is-open');
        if (this.state.navTab === 'profile') this._renderProfile();
        this.showToast(`充值成功！已到账 +${add} 金马尼`);
      });
    }

    _spendCoins(amount, title) {
      this.state.balance = Math.max(0, this.state.balance - amount);
      this.state.transactions.unshift({
        id: 't_' + Date.now(),
        title,
        time: new Date().toISOString().replace('T', ' ').slice(0, 19),
        amount: -amount,
        type: 'spend'
      });
      this._persist();
      return true;
    }

    /* ========== 8. LAUNCH 1217 PLAYER ========== */
    enterPlayer(show, opts = {}) {
      const episode = show.episodeKey === 'landscape' ? D.LANDSCAPE_EPISODE : D.PORTRAIT_EPISODE;
      if (!this.state.historyIds.includes(show.id)) {
        this.state.historyIds.unshift(show.id);
        this._persist();
      }
      this.state.playerActive = true;
      this.el.playerHost.style.display = 'block';
      this.phoneEl.classList.toggle('is-landscape', episode.orientation === 'landscape');
      if (window.updatePhoneScale) window.updatePhoneScale();

      if (this.player) this.player.destroy();
      const firstEntryKey = 'tianma-1217-onboarding-seen';
      const showGuide = !localStorage.getItem(firstEntryKey);
      if (showGuide) localStorage.setItem(firstEntryKey, '1');

      this.player = new window.TianmaPlayer1217(this.el.playerHost, {
        episode,
        trialMode: opts.trialMode ?? (!this.state.purchasedIds.has(show.id) && show.hasTrial),
        showGuideOnStart: showGuide,
        showToast: (m) => this.showToast(m),
        onOrientationChange: (mode) => {
          this.phoneEl.classList.toggle('is-landscape', mode === 'landscape');
          if (window.updatePhoneScale) window.updatePhoneScale();
        },
        onOpenComments: () => this.openCommentsDrawer(),
        wallet: {
          getBalance: () => this.state.balance,
          spend: (n, t) => {
            this._spendCoins(n, t);
            this.state.purchasedIds.add(show.id);
            this._persist();
            return true;
          },
          openRecharge: () => this.openRechargePage()
        },
        onClose: () => {
          this.exitPlayer();
        }
      });
    }

    exitPlayer() {
      if (this.player) {
        this.player.destroy();
        this.player = null;
      }
      this.state.playerActive = false;
      this.el.playerHost.style.display = 'none';
      this.phoneEl.classList.remove('is-landscape');
      if (window.updatePhoneScale) window.updatePhoneScale();
      this._renderMain();
    }

    _bindCardActions() {
      this.el.mainView.querySelectorAll('[data-open-detail]').forEach(el => {
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          this.openDetail(el.dataset.openDetail);
        });
      });
      this.el.mainView.querySelectorAll('[data-play-show]').forEach(el => {
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          const show = D.CATALOG.find(s => s.id === el.dataset.playShow);
          if (show) this.enterPlayer(show);
        });
      });
    }
  }

  window.TianmaApp1217 = TianmaApp1217;
})();
