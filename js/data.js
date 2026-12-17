/* Tianma Interactive Theater 1217 Data Model:
 * - Portrait Interactive Drama (雨夜孤宅 / 孤楼死局) with multi-chapter DAG, 2~6 choices, trial lock, real MP4 clips
 * - Landscape Interactive Movie-Game (超力兵团奇谭 / 采石场惊魂) with horizontal multi-branch DAG (4+ vertical branches for overflow pill), Game/QTE nodes, real MP4 clips
 * - Full App Catalog, Reviews, Wallet & Transactions
 */
(function () {
  'use strict';
  const A = window.TM_ASSETS;

  /* ========== 1. PORTRAIT INTERACTIVE DRAMA EPISODE (竖屏互动短剧) ========== */
  const PORTRAIT_EPISODE = {
    id: 'rainy-manor',
    title: '孤楼死局：封城72小时',
    studio: '潮汐互动',
    orientation: 'portrait',
    type: 'drama', // 互动短剧 (无 Game 节点)
    cover: A.coverQuarry,
    backdrop: A.treeAmbientBg,
    price: 20,
    trialSeconds: 30,
    initialSpeed: 1.0,
    chapters: [
      { id: 'ch1', range: '神秘邀请', num: '第 1 章', name: '神秘邀请', thumb: A.cgLampPortrait, locked: false, payLocked: false },
      { id: 'ch2', range: '潜入宅邸', num: '第 2 章', name: '潜入宅邸', thumb: A.chapterThumbActive, locked: false, payLocked: false },
      { id: 'ch3', range: '密室真相', num: '第 3 章', name: '密室真相', thumb: A.cgShadowPortrait, locked: false, payLocked: false },
      { id: 'ch4', range: '暗夜突围', num: '第 4 章', name: '暗夜突围', thumb: A.coverDeadCity, locked: false, payLocked: false },
      { id: 'ch5', range: '黎明终局', num: '第 5 章', name: '黎明终局', thumb: A.coverMetro, locked: true, payLocked: true }
    ],
    nodes: {
      // Chapter 1 (神秘邀请)
      p_intro: {
        id: 'p_intro', chapter: 'ch1', row: 0, col: 0,
        title: '灯灭了', synopsis: '暴雨夜，全楼突然停电，桌上油灯忽明忽暗',
        video: 'assets/video/metro-10.mp4', thumb: 'assets/frames/metro-10_1.jpg', preview: 'assets/frames/metro-10_2.jpg', frames: ['assets/frames/metro-10_0.jpg', 'assets/frames/metro-10_1.jpg', 'assets/frames/metro-10_2.jpg', 'assets/frames/metro-10_3.jpg'],
        dur: 46,
        subtitles: [
          { t: 0, text: '23:52，全城封锁的第三夜，整栋楼突然断电。' },
          { t: 9, text: '应急指示灯挣扎了两下，彻底熄灭在雨声里。' },
          { t: 18, text: '窗外闪电划破雨幕，一个模糊的人影停在门廊。' },
          { t: 28, text: '你摸出桌上最后半截油灯，火苗顺着冷风剧烈摇晃。' },
          { t: 37, text: '老式座机骤然响起，刺耳的铃声打破了整栋楼的死寂。' }
        ],
        nextBranch: 'b_window'
      },
      // Branch 1: 窗外异响（支持 2 / 3 项分支）
      b_window: {
        id: 'b_window', type: 'branch', chapter: 'ch1',
        prompt: '窗外传来响声，你会...',
        options: [
          { id: 'opt_desk', label: '躲到桌子底下', target: 'p_window', thumb: 'assets/frames/metro-2_1.jpg' },
          { id: 'opt_out', label: '出去看看响声来源', target: 'p_hall', thumb: 'assets/frames/metro-5_1.jpg' },
          { id: 'opt_breath', label: '屏住呼吸静观其变', target: 'p_quiet', thumb: 'assets/frames/metro-10_2.jpg' }
        ]
      },
      p_window: {
        id: 'p_window', chapter: 'ch1', row: 1, col: -1,
        title: '窗前', synopsis: '电话响起，你走到桌边查看窗外黑影',
        video: 'assets/video/metro-2.mp4', thumb: 'assets/frames/metro-2_1.jpg', preview: 'assets/frames/metro-2_2.jpg', frames: ['assets/frames/metro-2_0.jpg', 'assets/frames/metro-2_1.jpg', 'assets/frames/metro-2_2.jpg', 'assets/frames/metro-2_3.jpg'],
        dur: 44,
        subtitles: [
          { t: 0, text: '你压低身子躲到桌下，余光死死盯着油灯晃动的影子。' },
          { t: 9, text: '雨点砸在铁皮窗沿上，掩盖了门廊外若隐若现的脚步。' },
          { t: 18, text: '窗外那道身影没有离开，反而抬手指向二楼长廊。' },
          { t: 27, text: '桌上的旧怀表停在了 00:25，表盖内侧刻着一个房间号。' },
          { t: 36, text: '门把手忽然轻轻转了一下，像是有人在门外试探。' }
        ],
        next: 'p_corridor'
      },
      p_hall: {
        id: 'p_hall', chapter: 'ch1', row: 1, col: 0,
        title: '暗梯潜行', synopsis: '推门步入漆黑长廊，手电光扫过脚印',
        video: 'assets/video/metro-5.mp4', thumb: 'assets/frames/metro-5_1.jpg', preview: 'assets/frames/metro-5_2.jpg', frames: ['assets/frames/metro-5_0.jpg', 'assets/frames/metro-5_1.jpg', 'assets/frames/metro-5_2.jpg', 'assets/frames/metro-5_3.jpg'],
        dur: 45,
        subtitles: [
          { t: 0, text: '你握紧铜钥匙推开房门，冷风顺着楼梯井灌了进来。' },
          { t: 9, text: '手电筒的光柱切开黑暗，照出一排尚未干透的泥脚印。' },
          { t: 18, text: '湿漉漉的脚印穿过转角，一路延伸向主宅书房方向。' },
          { t: 27, text: '楼梯上方传来铁门合拢的闷响，回声久久不散。' },
          { t: 36, text: '走廊尽头红光一闪，有人刚刚比你先一步经过这里。' }
        ],
        next: 'p_corridor'
      },
      p_quiet: {
        id: 'p_quiet', chapter: 'ch1', row: 1, col: 1,
        title: '屏息试探', synopsis: '黑暗中脚步声停在门外，塞进一封密信',
        video: 'assets/video/metro-10.mp4', thumb: 'assets/frames/metro-10_2.jpg', preview: 'assets/frames/metro-10_3.jpg', frames: ['assets/frames/metro-10_0.jpg', 'assets/frames/metro-10_1.jpg', 'assets/frames/metro-10_2.jpg', 'assets/frames/metro-10_3.jpg'],
        dur: 44,
        subtitles: [
          { t: 0, text: '你屏住呼吸贴近墙壁，听见门外传来沉重而缓慢的喘息。' },
          { t: 9, text: '黑暗中过了漫长的十秒，门锁却没有被强行撬开。' },
          { t: 18, text: '一张泛黄的火漆信封，从门缝底下悄无声息滑了进来。' },
          { t: 27, text: '你蹲下身拆开信纸，上面只有一行仓促写就的字迹。' },
          { t: 36, text: '“天亮前去林间小屋，别相信四楼发出的任何指令。”' }
        ],
        next: 'p_corridor'
      },
      p_corridor: {
        id: 'p_corridor', chapter: 'ch1', row: 2, col: 0,
        title: '走廊回声', synopsis: '沿着应急灯残光潜过中庭，逼近主宅书房',
        video: 'assets/video/metro-4.mp4', thumb: 'assets/frames/metro-4_1.jpg', preview: 'assets/frames/metro-4_2.jpg', frames: ['assets/frames/metro-4_0.jpg', 'assets/frames/metro-4_1.jpg', 'assets/frames/metro-4_2.jpg', 'assets/frames/metro-4_3.jpg'],
        dur: 42,
        subtitles: [
          { t: 0, text: '离开房间后，中庭的雨水正从破损天窗倾泻而下。' },
          { t: 8, text: '你贴着柱廊阴影前行，避开楼下探照灯的周期性扫射。' },
          { t: 17, text: '对讲机里突然窜出一阵杂音，夹杂着巡逻队的换防口令。' },
          { t: 26, text: '距离主宅书房只剩最后一道铁栅门，锁芯早已生锈。' },
          { t: 34, text: '你用怀表夹层里的细铁丝拨开弹子，侧身钻了进去。' }
        ],
        next: 'p_door'
      },

      // Chapter 2 (潜入宅邸)
      p_door: {
        id: 'p_door', chapter: 'ch2', row: 0, col: 0,
        title: '打开房门', synopsis: '潜入宅邸深处，推开尘封的书房木门',
        video: 'assets/video/metro-5.mp4', thumb: 'assets/frames/metro-5_2.jpg', preview: 'assets/frames/metro-5_3.jpg', frames: ['assets/frames/metro-5_0.jpg', 'assets/frames/metro-5_1.jpg', 'assets/frames/metro-5_2.jpg', 'assets/frames/metro-5_3.jpg'],
        dur: 48,
        subtitles: [
          { t: 0, text: '你轻手轻脚拧开铜锁，推开了主宅厚重的橡木书房门。' },
          { t: 10, text: '屋内火炉尚有余温，壁炉架上摆着一张被撕去半角的合照。' },
          { t: 20, text: '书桌正中摊开着整栋宅邸的布防图，几处红圈格外刺眼。' },
          { t: 30, text: '你在抽屉暗格里摸到一台还在闪烁绿灯的旧式无线电。' },
          { t: 40, text: '恰在此时，远处林间小屋的阁楼突然亮起三短一长信号灯。' }
        ],
        nextBranch: 'b_manor'
      },
      b_manor: {
        id: 'b_manor', type: 'branch', chapter: 'ch2',
        prompt: '信号灯只闪烁十秒，你决定...',
        options: [
          { id: 'opt_watch_l', label: '留守书房监听频段', target: 'p_watch_l', thumb: 'assets/frames/metro-9_1.jpg' },
          { id: 'opt_cabin', label: '冒雨直奔林间小屋', target: 'p_cabin', thumb: 'assets/frames/metro-8_1.jpg' },
          { id: 'opt_watch_r', label: '绕道后院暗影探路', target: 'p_watch_r', thumb: 'assets/frames/metro-6_1.jpg' }
        ]
      },
      p_watch_l: {
        id: 'p_watch_l', chapter: 'ch2', row: 1, col: -1,
        title: '监听频段', synopsis: '留守书房截获无线电加密口令',
        video: 'assets/video/metro-9.mp4', thumb: 'assets/frames/metro-9_1.jpg', preview: 'assets/frames/metro-9_2.jpg', frames: ['assets/frames/metro-9_0.jpg', 'assets/frames/metro-9_1.jpg', 'assets/frames/metro-9_2.jpg', 'assets/frames/metro-9_3.jpg'],
        dur: 45,
        subtitles: [
          { t: 0, text: '你迅速旋动无线电旋钮，电流啸叫声里浮现出一个熟悉嗓音。' },
          { t: 9, text: '“B区封锁线还有三十分钟换岗，所有样本必须转入地下室。”' },
          { t: 18, text: '另一端沉默片刻，报出了一组四位数动态密码。' },
          { t: 27, text: '你飞快将密码抄在袖口，同时听见走廊外传来搜查脚步声。' },
          { t: 36, text: '必须趁他们破门前，从书柜后的密梯撤向地窖。' }
        ],
        next: 'p_cellar'
      },
      p_cabin: {
        id: 'p_cabin', chapter: 'ch2', row: 1, col: 0,
        title: '前往小屋', synopsis: '冒雨穿过铁门，直奔亮灯的林间小屋',
        video: 'assets/video/metro-8.mp4', thumb: 'assets/frames/metro-8_1.jpg', preview: 'assets/frames/metro-8_2.jpg', frames: ['assets/frames/metro-8_0.jpg', 'assets/frames/metro-8_1.jpg', 'assets/frames/metro-8_2.jpg', 'assets/frames/metro-8_3.jpg'],
        dur: 46,
        subtitles: [
          { t: 0, text: '暴雨倾盆，你冲过积水庭院，一脚踢开了林间小屋的木门。' },
          { t: 9, text: '屋内空无一人，只有一盏煤油灯还悬在梁下缓缓摇晃。' },
          { t: 18, text: '桌上的信号灯自动熄灭，墙上一串编号指向地下档案室。' },
          { t: 28, text: '地板缝隙里透出一丝微弱冷风，下面藏着直通主宅的地道。' },
          { t: 37, text: '原来封城指令的真正源头，就藏在宅邸地下的旧档案库里。' }
        ],
        next: 'p_cellar'
      },
      p_watch_r: {
        id: 'p_watch_r', chapter: 'ch2', row: 1, col: 1,
        title: '绕道后院', synopsis: '潜伏后院暗影，发现巡逻者的换班规律',
        video: 'assets/video/metro-6.mp4', thumb: 'assets/frames/metro-6_1.jpg', preview: 'assets/frames/metro-6_2.jpg', frames: ['assets/frames/metro-6_0.jpg', 'assets/frames/metro-6_1.jpg', 'assets/frames/metro-6_2.jpg', 'assets/frames/metro-6_3.jpg'],
        dur: 44,
        subtitles: [
          { t: 0, text: '你翻出侧窗躲进灌木丛，默默记下探照灯每十二秒扫过一次。' },
          { t: 9, text: '两名巡逻人员在配电房前短暂停留，交接了一枚磁卡。' },
          { t: 18, text: '借着灯光死角，你贴墙溜到排水井旁，掀开了检修铁盖。' },
          { t: 27, text: '幽暗的管道里传来机器低鸣，空气中弥漫着旧纸与铁锈味。' },
          { t: 36, text: '管道尽头透出一线昏黄灯光，正是通往地窖的暗门。' }
        ],
        next: 'p_cellar'
      },
      p_cellar: {
        id: 'p_cellar', chapter: 'ch2', row: 2, col: 0,
        title: '地窖暗门', synopsis: '穿过地下检修暗道，破解铁门前的电子密码锁',
        video: 'assets/video/metro-2.mp4', thumb: 'assets/frames/metro-2_2.jpg', preview: 'assets/frames/metro-2_3.jpg', frames: ['assets/frames/metro-2_0.jpg', 'assets/frames/metro-2_1.jpg', 'assets/frames/metro-2_2.jpg', 'assets/frames/metro-2_3.jpg'],
        dur: 45,
        subtitles: [
          { t: 0, text: '地道尽头横亘着一扇厚重的防爆铁门，门旁红灯规律闪烁。' },
          { t: 9, text: '铁门上方的监控探头已被人为剪断，电线还在微微冒烟。' },
          { t: 18, text: '你按怀表内侧的编号依次按下键盘，屏幕闪过一行绿字。' },
          { t: 27, text: '液压栓发出沉闷的泄压声，尘封七年的密室大门缓缓滑开。' },
          { t: 36, text: '一股刺骨寒意扑面而来，里面整齐排列着数百只编号铁柜。' }
        ],
        next: 'p_vault'
      },

      // Chapter 3 (密室真相)
      p_vault: {
        id: 'p_vault', chapter: 'ch3', row: 0, col: 0,
        title: '档案密室', synopsis: '推开厚重铁门，墙上挂满七年前的旧照片',
        video: 'assets/video/metro-9.mp4', thumb: 'assets/frames/metro-9_2.jpg', preview: 'assets/frames/metro-9_3.jpg', frames: ['assets/frames/metro-9_0.jpg', 'assets/frames/metro-9_1.jpg', 'assets/frames/metro-9_2.jpg', 'assets/frames/metro-9_3.jpg'],
        dur: 48,
        subtitles: [
          { t: 0, text: '地下档案室冷得刺骨，你翻开了案头最后一页值班日志。' },
          { t: 10, text: '泛黄的纸页上密密麻麻记着封城演习的真实实验记录。' },
          { t: 20, text: '你屏息往下看，日志末尾签着的最后一个名字，竟然是你自己。' },
          { t: 30, text: '墙面投影突然自动亮起，七年前那场事故的现场照铺满整面墙。' },
          { t: 40, text: '桌边摆着三份加密证物，而通风管已经开始倒灌催眠白雾。' }
        ],
        nextBranch: 'b_archive'
      },
      b_archive: {
        id: 'b_archive', type: 'branch', chapter: 'ch3',
        prompt: '时间紧迫，你先查哪一份加密证物？',
        options: [
          { id: 'opt_tape', label: '播放旧盘式录音带', target: 'p_tape', thumb: 'assets/frames/metro-5_2.jpg' },
          { id: 'opt_map', label: '核对地下管网逃生图', target: 'p_map', thumb: 'assets/frames/metro-9_2.jpg' },
          { id: 'opt_diary', label: '强行撬开残缺日记盒', target: 'p_diary', thumb: 'assets/frames/metro-6_2.jpg' }
        ]
      },
      p_tape: {
        id: 'p_tape', chapter: 'ch3', row: 1, col: -1,
        title: '旧录音带', synopsis: '磁带转动，传出七年前最后一次求救通话',
        video: 'assets/video/metro-5.mp4', thumb: 'assets/frames/metro-5_3.jpg', preview: 'assets/frames/metro-5_1.jpg', frames: ['assets/frames/metro-5_0.jpg', 'assets/frames/metro-5_1.jpg', 'assets/frames/metro-5_2.jpg', 'assets/frames/metro-5_3.jpg'],
        dur: 44,
        subtitles: [
          { t: 0, text: '磁带轮咔嗒一声咬合，电流沙沙声中响起急促的敲门声。' },
          { t: 9, text: '“如果有人听见这段录音，立刻切断四楼信号塔的总电源！”' },
          { t: 18, text: '录音背景里传来钟声，刚好与你怀表停摆的 00:25 重合。' },
          { t: 27, text: '原来整场封锁从头到尾都是为了掩盖一次失控的记忆实验。' },
          { t: 36, text: '磁带戛然而止，头顶的红色警报灯在同一秒全部亮起。' }
        ],
        next: 'p_alarm'
      },
      p_map: {
        id: 'p_map', chapter: 'ch3', row: 1, col: 0,
        title: '地下管网图', synopsis: '红笔标注的逃生暗线直指城郊旧地铁站',
        video: 'assets/video/metro-4.mp4', thumb: 'assets/frames/metro-4_2.jpg', preview: 'assets/frames/metro-4_3.jpg', frames: ['assets/frames/metro-4_0.jpg', 'assets/frames/metro-4_1.jpg', 'assets/frames/metro-4_2.jpg', 'assets/frames/metro-4_3.jpg'],
        dur: 46,
        subtitles: [
          { t: 0, text: '你展开蓝图，发现宅邸地基竟直接连通着废弃的二号线隧道。' },
          { t: 9, text: '图纸背面贴着一张手绘时刻表，标注着凌晨四点的末班检修车。' },
          { t: 18, text: '只要拿到总控室的放行密钥，就能趁封锁换防冲出隔离区。' },
          { t: 27, text: '可地图边缘一行小字提醒你：隧道深处还滞留着另一批幸存者。' },
          { t: 37, text: '突然间整间档案室响起尖锐蜂鸣，退路铁闸开始缓缓下坠。' }
        ],
        next: 'p_alarm'
      },
      p_diary: {
        id: 'p_diary', chapter: 'ch3', row: 1, col: 1,
        title: '残缺日记', synopsis: '暗盒里的日记揭露了幕后主导者的真实身份',
        video: 'assets/video/metro-6.mp4', thumb: 'assets/frames/metro-6_2.jpg', preview: 'assets/frames/metro-6_3.jpg', frames: ['assets/frames/metro-6_0.jpg', 'assets/frames/metro-6_1.jpg', 'assets/frames/metro-6_2.jpg', 'assets/frames/metro-6_3.jpg'],
        dur: 44, locked: true,
        subtitles: [
          { t: 0, text: '日记被撕掉了前半本，剩下的几页全是颤抖着写下的暗号。' },
          { t: 11, text: '每一页页脚都压着同一枚干枯银杏叶，那是联络人的记号。' },
          { t: 22, text: '你终于拼出真相——把你送进孤楼的人，其实一直在暗中保护你。' },
          { t: 33, text: '警报声骤然响彻地底，你把日记塞入贴身口袋冲向出口。' }
        ],
        next: 'p_alarm'
      },
      p_alarm: {
        id: 'p_alarm', chapter: 'ch3', row: 2, col: 0,
        title: '警报骤响', synopsis: '主机启动自毁倒计时，必须在三十秒内决断',
        video: 'assets/video/metro-8.mp4', thumb: 'assets/frames/metro-8_2.jpg', preview: 'assets/frames/metro-8_3.jpg', frames: ['assets/frames/metro-8_0.jpg', 'assets/frames/metro-8_1.jpg', 'assets/frames/metro-8_2.jpg', 'assets/frames/metro-8_3.jpg'],
        dur: 42,
        subtitles: [
          { t: 0, text: '刺耳的蜂鸣在密室四壁回荡，隔离闸门只剩最后半米空隙。' },
          { t: 8, text: '中央主机的散热风扇发出狂啸，核心数据正被远程擦除。' },
          { t: 17, text: '如果现在带走硬盘直冲天台，就能把证据公之于众。' },
          { t: 26, text: '但如果顺着地下暗道撤离，或许能顺路彻底摧毁信号总闸。' },
          { t: 34, text: '脚步声已逼近门廊，你必须立刻选定最终突围路线。' }
        ],
        nextBranch: 'b_truth'
      },
      b_truth: {
        id: 'b_truth', type: 'branch', chapter: 'ch3',
        prompt: '倒计时归零前，你要选择哪条突围路线？',
        options: [
          { id: 'opt_file', label: '抢下核心档案直冲天台', target: 'p_rooftop', thumb: 'assets/frames/metro-10_1.jpg' },
          { id: 'opt_destroy', label: '潜入地铁暗道切断总闸', target: 'p_tunnel', thumb: 'assets/frames/metro-4_1.jpg' }
        ]
      },

      // Chapter 4 (暗夜突围)
      p_rooftop: {
        id: 'p_rooftop', chapter: 'ch4', row: 0, col: -0.6,
        title: '天台对峙', synopsis: '暴雨倾盆的天台之上，最终拦截者现身',
        video: 'assets/video/metro-10.mp4', thumb: 'assets/frames/metro-10_3.jpg', preview: 'assets/frames/metro-10_1.jpg', frames: ['assets/frames/metro-10_0.jpg', 'assets/frames/metro-10_1.jpg', 'assets/frames/metro-10_2.jpg', 'assets/frames/metro-10_3.jpg'],
        dur: 48,
        subtitles: [
          { t: 0, text: '你撞开沉重的天台防火门，狂风暴雨瞬间打湿了整件外套。' },
          { t: 10, text: '远处城市天际线泛起微白，救援直升机的探照灯正在逼近。' },
          { t: 20, text: '一道黑影挡在信号发射器前，手里握着另一半旧合照。' },
          { t: 30, text: '“把档案交出来，我们可以把这一切都当作从未发生。”' },
          { t: 40, text: '你攥紧怀里的硬盘，必须在直升机掠过前做出最后抉择。' }
        ],
        nextBranch: 'b_final'
      },
      p_tunnel: {
        id: 'p_tunnel', chapter: 'ch4', row: 0, col: 0.6,
        title: '地铁暗道', synopsis: '沿着废弃铁轨狂奔，迎面驶来刺眼的列车强光',
        video: 'assets/video/metro-4.mp4', thumb: 'assets/frames/metro-4_3.jpg', preview: 'assets/frames/metro-4_1.jpg', frames: ['assets/frames/metro-4_0.jpg', 'assets/frames/metro-4_1.jpg', 'assets/frames/metro-4_2.jpg', 'assets/frames/metro-4_3.jpg'],
        dur: 46, locked: true,
        subtitles: [
          { t: 0, text: '你顺着检修梯跃入二号线暗道，脚下碎石发出清脆回响。' },
          { t: 10, text: '远处弯道骤然亮起两束雪白强光，铁轨开始剧烈震颤。' },
          { t: 20, text: '总闸室就在站台尽头，红绿指示灯在浓雾中明灭不定。' },
          { t: 30, text: '你扑向拉杆的一刻，身后追兵的手电光已经锁定了你的背影。' },
          { t: 38, text: '拉下总闸还是登车撤离，只在一念之间。' }
        ],
        nextBranch: 'b_final'
      },
      b_final: {
        id: 'b_final', type: 'branch', chapter: 'ch4',
        prompt: '黎明前的最后三秒，你的选择是...',
        options: [
          { id: 'opt_broadcast', label: '向全城公开实验真相', target: 'p_escape_good', thumb: 'assets/frames/metro-8_3.jpg' },
          { id: 'opt_silence', label: '拉断总闸独自消失晨雾', target: 'p_escape_alt', thumb: 'assets/frames/metro-6_3.jpg' }
        ]
      },
      p_escape_good: {
        id: 'p_escape_good', chapter: 'ch4', row: 1, col: -0.6,
        title: '破晓突围', synopsis: '带着真相冲出封锁线，迎接第一缕晨光',
        video: 'assets/video/metro-8.mp4', thumb: 'assets/frames/metro-8_3.jpg', preview: 'assets/frames/metro-8_2.jpg', frames: ['assets/frames/metro-8_0.jpg', 'assets/frames/metro-8_1.jpg', 'assets/frames/metro-8_2.jpg', 'assets/frames/metro-8_3.jpg'],
        dur: 45, isEnding: true, endingTag: '真相结局',
        subtitles: [
          { t: 0, text: '你按下发射键，核心档案顺着应急频段同步传遍全城。' },
          { t: 10, text: '暴雨不知何时停了，第一缕金光刺破浓云洒在湿透的屋顶。' },
          { t: 20, text: '远方封锁线的警灯依次熄灭，救援车队的鸣笛由远及近。' },
          { t: 30, text: '持续七十二小时的孤楼死局，终于在破晓时刻画下句点。' },
          { t: 38, text: '【真相结局 · 破晓突围】已收录，可回看剧情树探索其他分支。' }
        ]
      },
      p_escape_alt: {
        id: 'p_escape_alt', chapter: 'ch4', row: 1, col: 0.6,
        title: '寂静黎明', synopsis: '信号塔轰然断电，孤楼恢复死寂',
        video: 'assets/video/metro-6.mp4', thumb: 'assets/frames/metro-6_3.jpg', preview: 'assets/frames/metro-6_2.jpg', frames: ['assets/frames/metro-6_0.jpg', 'assets/frames/metro-6_1.jpg', 'assets/frames/metro-6_2.jpg', 'assets/frames/metro-6_3.jpg'],
        dur: 45, locked: true, isEnding: true, endingTag: '孤勇结局',
        subtitles: [
          { t: 0, text: '随着主闸轰然拉下，整栋建筑陷入了前所未有的彻底安静。' },
          { t: 11, text: '所有实验数据化作灰烬，再也没有人能重启那套封锁程序。' },
          { t: 22, text: '没人知道这一夜孤楼里发生过什么，除了一封迟到的火漆信。' },
          { t: 34, text: '你收起停摆的怀表，带着仅存的线索独自踏进了薄雾晨光。' }
        ]
      },

      // Chapter 5 (黎明终局 · 隐藏付费终章)
      p_epilogue_pre: {
        id: 'p_epilogue_pre', chapter: 'ch5', row: 0, col: 0,
        title: '雨后暗号', synopsis: '解锁完整版后开启隐藏尾声前篇',
        video: 'assets/video/metro-2.mp4', thumb: 'assets/frames/metro-2_3.jpg', preview: 'assets/frames/metro-2_1.jpg', frames: ['assets/frames/metro-2_0.jpg', 'assets/frames/metro-2_1.jpg', 'assets/frames/metro-2_2.jpg', 'assets/frames/metro-2_3.jpg'],
        dur: 42, locked: true, payLocked: true,
        subtitles: [
          { t: 0, text: '三个月后的晴朗午后，你的信箱里再次出现了一枚银杏叶。' },
          { t: 15, text: '背面写着一个全新的坐标，指向海港旧气象站。' }
        ],
        next: 'p_epilogue'
      },
      p_epilogue: {
        id: 'p_epilogue', chapter: 'ch5', row: 1, col: 0,
        title: '幕后真凶', synopsis: '解锁完整版后可进入最终隐藏章',
        video: 'assets/video/metro-4.mp4', thumb: 'assets/frames/metro-4_1.jpg', preview: 'assets/frames/metro-4_2.jpg', frames: ['assets/frames/metro-4_0.jpg', 'assets/frames/metro-4_1.jpg', 'assets/frames/metro-4_2.jpg', 'assets/frames/metro-4_3.jpg'],
        dur: 48, locked: true, payLocked: true, isEnding: true, endingTag: '真结局',
        subtitles: [
          { t: 0, text: '隐藏尾声开启：真正的幕后操控者终于在海雾中现身。' },
          { t: 20, text: '一切谜题闭环，下一段旅程即将启程。' }
        ]
      }
    },
    initialPath: ['p_intro', 'p_window', 'p_corridor', 'p_door', 'p_cabin', 'p_cellar', 'p_vault'],
    initialVisited: ['p_intro', 'p_window', 'p_hall', 'p_quiet', 'p_corridor', 'p_door', 'p_watch_l', 'p_cabin', 'p_watch_r', 'p_cellar', 'p_vault', 'p_tape', 'p_map', 'p_alarm', 'p_rooftop', 'p_escape_good'],
    initialBranchChoices: { b_window: 'opt_desk', b_manor: 'opt_cabin', b_archive: 'opt_map', b_truth: 'opt_file', b_final: 'opt_broadcast' },
    initialBranchExplored: {
      b_window: ['opt_desk', 'opt_out', 'opt_breath'],
      b_manor: ['opt_watch_l', 'opt_cabin', 'opt_watch_r'],
      b_archive: ['opt_tape', 'opt_map'],
      b_truth: ['opt_file'],
      b_final: ['opt_broadcast']
    },
    initialNode: 'p_vault'
  };

  /* ========== 2. LANDSCAPE INTERACTIVE MOVIE-GAME EPISODE (横屏互动影游) ========== */
  const LANDSCAPE_EPISODE = {
    id: 'super-troopers',
    title: '超力兵团奇谭',
    studio: '远山叙事',
    orientation: 'landscape',
    type: 'game', // 互动影游 (含六边形 Game 节点!)
    cover: A.coverQuarry,
    backdrop: A.cgLandscapeHero,
    price: 20,
    trialSeconds: 30,
    initialSpeed: 1.0,
    chapters: [
      { id: 'lch1', range: '神秘邀请', num: '第 1 章', name: '神秘邀请', thumb: A.cgLampPortrait, locked: false, payLocked: false },
      { id: 'lch2', range: '潜入宅邸', num: '第 2 章', name: '潜入宅邸', thumb: A.chapterThumbActive, locked: false, payLocked: false },
      { id: 'lch3', range: '名片之约', num: '第 3 章', name: '名片之约', thumb: A.cgLandscapeHero, locked: false, payLocked: false },
      { id: 'lch4', range: '终局突围', num: '第 4 章', name: '终局突围', thumb: A.coverQuarryWide, locked: false, payLocked: false },
      { id: 'lch5', range: '秘密尾声', num: '第 5 章', name: '秘密尾声', thumb: A.coverDetroit, locked: true, payLocked: true }
    ],
    nodes: {
      l_start: {
        id: 'l_start', chapter: 'lch1', col: 0, row: 0,
        title: '窗前', synopsis: '白衣女子递来一张神秘名片，窗外雷鸣不断',
        video: 'assets/video/sintel/intro.mp4', thumb: 'assets/frames/sintel-intro_1.jpg', preview: 'assets/frames/sintel-intro_2.jpg', frames: ['assets/frames/sintel-intro_0.jpg', 'assets/frames/sintel-intro_1.jpg', 'assets/frames/sintel-intro_2.jpg', 'assets/frames/sintel-intro_3.jpg'],
        dur: 42,
        subtitles: [
          { t: 0, text: '白衣女子：这里是我的名片，以后一定会派上用场的。' },
          { t: 8, text: '大东都新闻社的烫金印章，在昏暗吊灯下若隐若现。' },
          { t: 17, text: '窗外惊雷滚过，雨幕把整条旧街映得一片惨白。' },
          { t: 26, text: '你刚收好名片，就察觉展厅外的谈话声戛然而止。' },
          { t: 34, text: '身后走廊忽然响起了整齐而沉重的警卫皮靴声。' }
        ],
        next: 'l_lamp'
      },
      l_lamp: {
        id: 'l_lamp', chapter: 'lch1', col: 1, row: 0,
        title: '灯灭了', synopsis: '展厅突然断电，必须在黑影逼近前做出判断',
        video: 'assets/video/sintel/approach.mp4', thumb: 'assets/frames/sintel-approach_1.jpg', preview: 'assets/frames/sintel-approach_2.jpg', frames: ['assets/frames/sintel-approach_0.jpg', 'assets/frames/sintel-approach_1.jpg', 'assets/frames/sintel-approach_2.jpg', 'assets/frames/sintel-approach_3.jpg'],
        dur: 44,
        subtitles: [
          { t: 0, text: '展厅主灯骤然熄灭的一瞬，名片背面浮现出微弱荧光坐标。' },
          { t: 9, text: '应急红灯把雕像影子拉得很长，整间大厅仿佛瞬间变了模样。' },
          { t: 18, text: '你迅速退到展柜后，听见玻璃窗外有人低声呼叫暗号。' },
          { t: 27, text: '门锁发出咔哒轻响，巡逻警卫正试图从外侧刷卡闯入。' },
          { t: 36, text: '只剩最后几秒空当，你必须决定如何脱身。' }
        ],
        nextBranch: 'lb_entry'
      },
      lb_entry: {
        id: 'lb_entry', type: 'branch', chapter: 'lch1',
        prompt: '窗外传来响声，你会...',
        options: [
          { id: 'lo_desk', label: '躲到桌子底下', target: 'l_window2', thumb: 'assets/frames/sintel-tracks_1.jpg' },
          { id: 'lo_breath', label: '屏住呼吸静待时机', target: 'l_window2', thumb: 'assets/frames/sintel-tracks_2.jpg' },
          { id: 'lo_card', label: '亮出大东都新闻社名片', target: 'l_letter', thumb: 'assets/frames/sintel-shelter_1.jpg' },
          { id: 'lo_balcony', label: '翻越阳台上屋顶', target: 'l_letter', thumb: 'assets/frames/sintel-shelter_2.jpg' },
          { id: 'lo_trap', label: '反锁房门设伏突围', target: 'l_window2', thumb: 'assets/frames/sintel-approach_2.jpg' }
        ]
      },
      l_window2: {
        id: 'l_window2', chapter: 'lch2', col: 0, row: 0,
        title: '打开房门', synopsis: '电话响起，你走到桌边确认走廊安全',
        video: 'assets/video/sintel/tracks.mp4', thumb: 'assets/frames/sintel-tracks_1.jpg', preview: 'assets/frames/sintel-tracks_2.jpg', frames: ['assets/frames/sintel-tracks_0.jpg', 'assets/frames/sintel-tracks_1.jpg', 'assets/frames/sintel-tracks_2.jpg', 'assets/frames/sintel-tracks_3.jpg'],
        dur: 42,
        subtitles: [
          { t: 0, text: '白衣女子压低声音：别回头，顺着右手边暗廊一直往前走。' },
          { t: 9, text: '巡逻队的电筒光束刚刚扫过门缝，好在没有发现异常。' },
          { t: 18, text: '你穿过画廊侧门，脚下踩到了松动的机关地板。' },
          { t: 27, text: '前方铜门自动合拢，锁盘亮起三道旋转能量环。' },
          { t: 35, text: '前方出现机关锁，需要快速反应破解！' }
        ],
        nextGame: 'lg_qte'
      },
      // Hexagon GAME / QTE Node (exclusive to 互动影游!)
      lg_qte: {
        id: 'lg_qte', type: 'game', chapter: 'lch2',
        title: '紧急 QTE · 破解机关锁',
        instruction: '在倒计时结束前连续点击 3 次能量环！',
        requiredHits: 3,
        duration: 8,
        successTarget: 'l_letter',
        failTarget: 'l_letter'
      },
      l_letter: {
        id: 'l_letter', chapter: 'lch2', col: 1, row: 0,
        title: '窗边来信', synopsis: '窗边的来信揭示了四条截然不同的潜入路线',
        video: 'assets/video/sintel/shelter.mp4', thumb: 'assets/frames/sintel-shelter_1.jpg', preview: 'assets/frames/sintel-shelter_2.jpg', frames: ['assets/frames/sintel-shelter_0.jpg', 'assets/frames/sintel-shelter_1.jpg', 'assets/frames/sintel-shelter_2.jpg', 'assets/frames/sintel-shelter_3.jpg'],
        dur: 45,
        subtitles: [
          { t: 0, text: '机关应声弹开，暗室内四条通道同时亮起不同颜色的指示灯。' },
          { t: 9, text: '窗台边压着一封火漆密信，详细标出了每条暗道通向的区域。' },
          { t: 18, text: '正门守卫最严，但可以直插敌后；林间小屋则是线人约定的汇合点。' },
          { t: 28, text: '这是整章最关键的多分支汇合点，每一条路都暗藏伏笔。' },
          { t: 37, text: '雨声渐密，你的选择将彻底改写后续章节的走向。' }
        ],
        nextBranch: 'lb_multi'
      },
      // 4-branch node so Landscape Story Tree demonstrates exact `⌄ 还有 1 项` / `⌃ 还有 1 项` vertical overflow!
      lb_multi: {
        id: 'lb_multi', type: 'branch', chapter: 'lch2',
        prompt: '四条暗道同时开启，选择你的行动路线...',
        options: [
          { id: 'lm_gate', label: '冲出正门强行突围', target: 'l_rush_end' },
          { id: 'lm_cabin', label: '前往小屋与线人汇合', target: 'l_cabin' },
          { id: 'lm_wait', label: '静观其变等待换防', target: 'l_wait' },
          { id: 'lm_lock', label: '开启隐藏密道', target: 'l_locked_branch' }
        ]
      },
      l_rush_end: {
        id: 'l_rush_end', chapter: 'lch2', col: 2, row: -1,
        title: '冲出正门', synopsis: '孤身迎击警卫，触发隐藏速通结局',
        video: 'assets/video/echo/echo-bad.mp4', thumb: 'assets/frames/echo-bad_1.jpg', preview: 'assets/frames/echo-bad_2.jpg', frames: ['assets/frames/echo-bad_0.jpg', 'assets/frames/echo-bad_1.jpg', 'assets/frames/echo-bad_2.jpg', 'assets/frames/echo-bad_3.jpg'],
        dur: 40, isEnding: true, endingTag: '结局',
        subtitles: [
          { t: 0, text: '你推开沉重的铁闸门，迎着数道探照灯冲进了暴雨之中。' },
          { t: 10, text: '警笛瞬间响彻整座庄园，无数黑影从四面围拢而来。' },
          { t: 20, text: '你在火光与雨雾中跃上疾驰的装甲车，强行撕开了一道缺口。' },
          { t: 30, text: '【分支结局：冲出正门】已收录至剧情图谱，可回退探索主线。' }
        ]
      },
      l_cabin: {
        id: 'l_cabin', chapter: 'lch2', col: 2, row: 0,
        title: '前往小屋', synopsis: '抵达林间小屋，发现尘封已久的真相档案',
        video: 'assets/video/sintel/rescue.mp4', thumb: 'assets/frames/sintel-rescue_1.jpg', preview: 'assets/frames/sintel-rescue_2.jpg', frames: ['assets/frames/sintel-rescue_0.jpg', 'assets/frames/sintel-rescue_1.jpg', 'assets/frames/sintel-rescue_2.jpg', 'assets/frames/sintel-rescue_3.jpg'],
        dur: 48,
        subtitles: [
          { t: 0, text: '推开林间木屋的门，白衣女子早已在炉火旁等候多时。' },
          { t: 10, text: '“你终于带着完整线索走到这里了，比我预计的还要快。”' },
          { t: 20, text: '她摊开大东都新闻社的机密档案，几张老照片令人心惊。' },
          { t: 30, text: '原来超力兵团背后的真正委托人，正是今晚宴会的东道主。' },
          { t: 40, text: '桌边电报机骤然滴答作响，通往第三章的暗号已经传来。' }
        ],
        next: 'l_next_lock'
      },
      l_wait: {
        id: 'l_wait', chapter: 'lch2', col: 2, row: 1,
        title: '静观其变', synopsis: '在暗处观察巡逻动向，截获关键通行证',
        video: 'assets/video/sintel/retreat.mp4', thumb: 'assets/frames/sintel-retreat_1.jpg', preview: 'assets/frames/sintel-retreat_2.jpg', frames: ['assets/frames/sintel-retreat_0.jpg', 'assets/frames/sintel-retreat_1.jpg', 'assets/frames/sintel-retreat_2.jpg', 'assets/frames/sintel-retreat_3.jpg'],
        dur: 44,
        subtitles: [
          { t: 0, text: '你屏息躲在石柱阴影之后，静静等待走廊巡逻队换防。' },
          { t: 11, text: '两名卫兵压低声音核对口令，无意间泄露了密室密码。' },
          { t: 22, text: '待脚步声远去，你顺着暗阶下行，摸到了通风控制阀。' },
          { t: 33, text: '前方铁门虚掩，通往主控档案库的捷径就在眼前。' }
        ],
        next: 'l_wait_2'
      },
      l_locked_branch: {
        id: 'l_locked_branch', chapter: 'lch2', col: 2, row: 2,
        title: '隐藏密道', synopsis: '需在上一章集齐线索方可解锁此暗线',
        video: 'assets/video/echo/echo-mid.mp4', thumb: 'assets/frames/echo-mid_1.jpg', preview: 'assets/frames/echo-mid_2.jpg', frames: ['assets/frames/echo-mid_0.jpg', 'assets/frames/echo-mid_1.jpg', 'assets/frames/echo-mid_2.jpg', 'assets/frames/echo-mid_3.jpg'],
        dur: 42, locked: true,
        subtitles: [
          { t: 0, text: '暗格缓缓降下，一条从未标注在图纸上的隐藏密道显现。' },
          { t: 16, text: '壁画背后藏着大东都兵团最初的契约徽章。' }
        ],
        next: 'l_ch3_start'
      },
      l_next_lock: {
        id: 'l_next_lock', chapter: 'lch2', col: 3, row: 0,
        title: '电报密令', synopsis: '破译小屋电报，锁定大东都新闻社秘密据点',
        video: 'assets/video/sintel/pv.mp4', thumb: 'assets/frames/sintel-pv_2.jpg', preview: 'assets/frames/sintel-pv_3.jpg', frames: ['assets/frames/sintel-pv_0.jpg', 'assets/frames/sintel-pv_1.jpg', 'assets/frames/sintel-pv_2.jpg', 'assets/frames/sintel-pv_3.jpg'],
        dur: 44,
        subtitles: [
          { t: 0, text: '电报纸带吐出一串莫尔斯密码，白衣女子神色骤变。' },
          { t: 14, text: '“新闻社总部被包围了，我们必须抢在午夜前抵达钟楼。”' },
          { t: 28, text: '你抓起风衣与装备包，冲进夜色奔赴名片之约。' }
        ],
        next: 'l_ch3_start'
      },
      l_wait_2: {
        id: 'l_wait_2', chapter: 'lch2', col: 3, row: 1,
        title: '潜入控制室', synopsis: '沿秘密走廊潜入控制室，掌控全局监控',
        video: 'assets/video/sintel/pv.mp4', thumb: 'assets/frames/sintel-pv_1.jpg', preview: 'assets/frames/sintel-pv_2.jpg', frames: ['assets/frames/sintel-pv_0.jpg', 'assets/frames/sintel-pv_1.jpg', 'assets/frames/sintel-pv_2.jpg', 'assets/frames/sintel-pv_3.jpg'],
        dur: 44,
        subtitles: [
          { t: 0, text: '你悄无声息溜进中央控制室，整座宅邸的监控画面尽收眼底。' },
          { t: 11, text: '三号屏幕里，一名戴礼帽的神秘人物正在销毁机密胶片。' },
          { t: 22, text: '你迅速拷贝备份并关闭了北侧警报，为下一步行动铺平道路。' },
          { t: 33, text: '一切准备就绪，即将正式踏入名片之约的核心战场。' }
        ],
        next: 'l_ch3_start'
      },

      // Chapter 3 (名片之约)
      l_ch3_start: {
        id: 'l_ch3_start', chapter: 'lch3', col: 0, row: 0,
        title: '名片之约', synopsis: '大东都新闻社的真实意图在钟楼雨夜浮出水面',
        video: 'assets/video/echo/echo-good.mp4', thumb: 'assets/frames/echo-good_1.jpg', preview: 'assets/frames/echo-good_2.jpg', frames: ['assets/frames/echo-good_0.jpg', 'assets/frames/echo-good_1.jpg', 'assets/frames/echo-good_2.jpg', 'assets/frames/echo-good_3.jpg'],
        dur: 46,
        subtitles: [
          { t: 0, text: '午夜钟声敲响，大东都新闻社顶层亮起了一盏孤灯。' },
          { t: 12, text: '你凭名片穿过重重暗哨，终于见到了那位传闻中的主编。' },
          { t: 24, text: '桌面上摊着两份截然相反的行动方案：潜伏钟楼或直扑雾港。' },
          { t: 36, text: '整座城市的命运正悬于一线，必须尽快拍板。' }
        ],
        nextBranch: 'lb_ch3'
      },
      lb_ch3: {
        id: 'lb_ch3', type: 'branch', chapter: 'lch3',
        prompt: '午夜行动展开，你的主攻方向是...',
        options: [
          { id: 'l3_tower', label: '潜上钟楼截断信号', target: 'l_ch3_tower', thumb: 'assets/frames/sintel-approach_2.jpg' },
          { id: 'l3_dock', label: '直扑雾港拦截货轮', target: 'l_ch3_dock', thumb: 'assets/frames/sintel-rescue_2.jpg' }
        ]
      },
      l_ch3_tower: {
        id: 'l_ch3_tower', chapter: 'lch3', col: 1, row: -0.6,
        title: '钟楼暗影', synopsis: '在百米高空齿轮间潜行，解除发射装置',
        video: 'assets/video/sintel/approach.mp4', thumb: 'assets/frames/sintel-approach_2.jpg', preview: 'assets/frames/sintel-approach_3.jpg', frames: ['assets/frames/sintel-approach_0.jpg', 'assets/frames/sintel-approach_1.jpg', 'assets/frames/sintel-approach_2.jpg', 'assets/frames/sintel-approach_3.jpg'],
        dur: 45, locked: true,
        subtitles: [
          { t: 0, text: '巨大的铜齿轮在耳畔轰鸣，你沿着窄梁攀上钟楼顶层。' },
          { t: 15, text: '加密发射器已经进入最后预热，必须立刻手动介入破解！' },
          { t: 30, text: '狂风卷着雨滴打在脸上，你稳住呼吸按下了接入键。' }
        ],
        nextGame: 'lg_qte_2'
      },
      l_ch3_dock: {
        id: 'l_ch3_dock', chapter: 'lch3', col: 1, row: 0.6,
        title: '雾港密会', synopsis: '浓雾笼罩的旧码头，神秘货轮即将起锚',
        video: 'assets/video/sintel/retreat.mp4', thumb: 'assets/frames/sintel-retreat_2.jpg', preview: 'assets/frames/sintel-retreat_3.jpg', frames: ['assets/frames/sintel-retreat_0.jpg', 'assets/frames/sintel-retreat_1.jpg', 'assets/frames/sintel-retreat_2.jpg', 'assets/frames/sintel-retreat_3.jpg'],
        dur: 45, locked: true,
        subtitles: [
          { t: 0, text: '七号码头浓雾弥漫，汽笛长鸣预示着货轮即将离港。' },
          { t: 15, text: '你与白衣女子兵分两路，趁吊臂转动跃上甲板。' },
          { t: 30, text: '底舱保险门锁死，只剩最后一次强行破译的机会！' }
        ],
        nextGame: 'lg_qte_2'
      },
      lg_qte_2: {
        id: 'lg_qte_2', type: 'game', chapter: 'lch3',
        title: '紧急 QTE · 终极密码破译',
        instruction: '在倒计时结束前连续点击 4 次信号环！',
        requiredHits: 4,
        duration: 8,
        successTarget: 'l_ch4_assault',
        failTarget: 'l_ch4_assault'
      },

      // Chapter 4 (终局突围)
      l_ch4_assault: {
        id: 'l_ch4_assault', chapter: 'lch4', col: 0, row: 0,
        title: '破晓突袭', synopsis: '全员集结反攻，撕破大东都最后的迷雾',
        video: 'assets/video/sintel/tracks.mp4', thumb: 'assets/frames/sintel-tracks_2.jpg', preview: 'assets/frames/sintel-tracks_3.jpg', frames: ['assets/frames/sintel-tracks_0.jpg', 'assets/frames/sintel-tracks_1.jpg', 'assets/frames/sintel-tracks_2.jpg', 'assets/frames/sintel-tracks_3.jpg'],
        dur: 48, locked: true,
        subtitles: [
          { t: 0, text: '随着核心密码攻破，全城失联已久的无线电频道重新贯通。' },
          { t: 12, text: '超力兵团的伙伴们从四面八方赶来支援，局势彻底逆转。' },
          { t: 24, text: '黎明前的最后一场交锋在雨霁初晴的天际下打响。' },
          { t: 36, text: '一切即将迎来最终清算。' }
        ],
        next: 'l_finale'
      },
      l_finale: {
        id: 'l_finale', chapter: 'lch4', col: 1, row: 0,
        title: '最后的约定', synopsis: '全员集结，揭开超力兵团的最终谜底',
        video: 'assets/video/echo/echo-good.mp4', thumb: 'assets/frames/echo-good_2.jpg', preview: 'assets/frames/echo-good_3.jpg', frames: ['assets/frames/echo-good_0.jpg', 'assets/frames/echo-good_1.jpg', 'assets/frames/echo-good_2.jpg', 'assets/frames/echo-good_3.jpg'],
        dur: 50, locked: true, isEnding: true, endingTag: '终章结局',
        subtitles: [
          { t: 0, text: '晨光洒满大东都的屋顶，你的每一次抉择都改写了这座城市的命运。' },
          { t: 14, text: '白衣女子微笑着收回那张皱巴巴的名片：“合作愉快，搭档。”' },
          { t: 28, text: '远方海平面升起朝阳，新的故事正在悄然酝酿。' },
          { t: 40, text: '感谢体验《超力兵团奇谭》！' }
        ]
      },

      // Chapter 5 (秘密尾声 · 付费锁章)
      l_ch5_secret: {
        id: 'l_ch5_secret', chapter: 'lch5', col: 0, row: 0,
        title: '大东都秘闻', synopsis: '解锁完整版后开启秘密隐藏尾声',
        video: 'assets/video/sintel/intro.mp4', thumb: 'assets/frames/sintel-intro_3.jpg', preview: 'assets/frames/sintel-intro_2.jpg', frames: ['assets/frames/sintel-intro_0.jpg', 'assets/frames/sintel-intro_1.jpg', 'assets/frames/sintel-intro_2.jpg', 'assets/frames/sintel-intro_3.jpg'],
        dur: 46, locked: true, payLocked: true, isEnding: true, endingTag: '隐藏尾声',
        subtitles: [
          { t: 0, text: '【隐藏尾声】大东都新闻社的地下档案库里，还有一份未曾启封的卷宗。' }
        ]
      }
    },
    initialPath: ['l_start', 'l_lamp', 'l_window2', 'l_letter', 'l_cabin', 'l_next_lock', 'l_ch3_start'],
    initialVisited: ['l_start', 'l_lamp', 'l_window2', 'l_letter', 'l_rush_end', 'l_cabin', 'l_next_lock', 'l_wait', 'l_wait_2', 'l_ch3_start'],
    initialBranchChoices: { lb_entry: 'lo_breath', lb_multi: 'lm_cabin' },
    initialBranchExplored: { lb_entry: ['lo_desk', 'lo_breath'], lb_multi: ['lm_gate', 'lm_cabin', 'lm_wait'] },
    initialNode: 'l_ch3_start'
  };

  /* ========== 3. FULL APP CATALOG (精选首页 / 推荐流 / 详情 / 我的) ========== */
  const CATALOG = [
    {
      id: 'quarry',
      title: '采石场惊魂',
      subtitle: '夜幕降临，林岚发现失踪者与多年前的一场事故有关...',
      studio: '远山叙事',
      orientation: 'landscape',
      episodeKey: 'landscape',
      heroVideo: 'assets/video/banners/b-quarry.mp4',
      cover: A.coverQuarryWide,
      poster: A.coverQuarry,
      rating: '4.9',
      rank: '科幻榜 Top3',
      endings: '20+ 结局分支',
      tags: ['互动', '惊悚', '群像'],
      badge: { type: 'new', text: '全新上线' },
      price: 20,
      hasTrial: true,
      reserved: false,
      unreleased: false,
      purchased: false,
      likes: '991w',
      favs: '100w',
      chaptersCount: '全6章节'
    },
    {
      id: 'detroit',
      title: '底特律：化身为人',
      subtitle: '2038年的底特律，仿生人开始拥有自己的意志。康纳、马库斯、卡拉三个独立故事相互牵连，你的每个选择都将决定人类与仿生人的最终命运。',
      studio: '潮汐互动',
      orientation: 'landscape',
      episodeKey: 'landscape',
      heroVideo: 'assets/video/banners/b-detroit.mp4',
      cover: A.coverDetroit,
      poster: A.coverDetroit,
      stills: [A.detroitStill1, A.detroitStill2, A.detroitStill1, A.detroitStill2],
      rating: '4.9',
      rank: '科幻榜 Top3',
      endings: '20+ 结局分支',
      tags: ['科幻', '长篇', '群像'],
      badge: { type: 'paid', text: '已买断' },
      price: 20,
      hasTrial: true,
      reserved: false,
      unreleased: false,
      purchased: false,
      likes: '991w',
      favs: '100w',
      chaptersCount: '全12章节'
    },
    {
      id: 'wolf',
      title: '与狼同行',
      subtitle: '童话人物流落纽约',
      studio: '北岸互动',
      orientation: 'portrait',
      episodeKey: 'portrait',
      heroVideo: 'assets/video/banners/b-wolf.mp4',
      cover: A.coverWolf,
      poster: A.coverWolf,
      rating: '4.8',
      rank: '预约榜 Top2',
      endings: '12+ 结局分支',
      tags: ['短剧', '奇幻', '冒险'],
      badge: { type: 'reserve', text: '可预约' },
      price: 18,
      hasTrial: false,
      reserved: false,
      unreleased: true,
      purchased: false,
      likes: '328w',
      favs: '64w',
      chaptersCount: '全8章节'
    },
    {
      id: 'twelve',
      title: '十二分钟',
      subtitle: '困在同一个夜晚',
      studio: '纸灯叙事',
      orientation: 'portrait',
      episodeKey: 'portrait',
      heroVideo: 'assets/video/banners/b-mask.mp4',
      cover: A.coverTwelve,
      poster: A.coverTwelve,
      rating: '4.7',
      rank: '预约榜Top3',
      endings: '15+ 结局分支',
      tags: ['互动', '悬疑', '循环'],
      badge: { type: 'new', text: '全新上线' },
      price: 12,
      hasTrial: true,
      reserved: false,
      unreleased: false,
      purchased: true,
      likes: '512w',
      favs: '88w',
      chaptersCount: '全6章节'
    },
    {
      id: 'lis',
      title: '奇异人生：本色',
      subtitle: '看见情绪，重新选择',
      studio: '暮色工作室',
      orientation: 'portrait',
      episodeKey: 'portrait',
      heroVideo: 'assets/video/banners/b-walking.mp4',
      cover: A.coverLis,
      poster: A.coverLis,
      rating: '4.8',
      rank: '剧情榜 Top4',
      endings: '10+ 结局分支',
      tags: ['短剧', '青春', '超能力'],
      badge: { type: 'reserve', text: '可预约' },
      price: 18,
      hasTrial: false,
      reserved: false,
      unreleased: true,
      purchased: false,
      likes: '276w',
      favs: '52w',
      chaptersCount: '全5章节'
    },
    {
      id: 'immortality',
      title: '不朽',
      subtitle: '记忆与身份的悬疑追寻',
      studio: '末站剧社',
      orientation: 'portrait',
      episodeKey: 'portrait',
      heroVideo: 'assets/video/banners/b-untildawn.mp4',
      cover: A.coverImmortality,
      poster: A.coverImmortality,
      rating: '4.6',
      rank: '悬疑榜 Top5',
      endings: '18+ 结局分支',
      tags: ['短剧', '悬疑', '叙事'],
      badge: { type: 'new', text: '全新上线' },
      price: 15,
      hasTrial: true,
      reserved: false,
      unreleased: false,
      purchased: false,
      likes: '189w',
      favs: '41w',
      chaptersCount: '全6章节'
    },
    {
      id: 'deadcity',
      title: '孤楼死局：封城72小时',
      subtitle: '丧尸围城、全楼断电倒计时72小时，曾被百般羞辱的你握紧唯一一把钥匙...',
      studio: '潮汐互动',
      orientation: 'portrait',
      episodeKey: 'portrait',
      heroVideo: 'assets/video/trailers/deadcity.mp4',
      cover: A.coverDeadCity,
      poster: A.coverDeadCity,
      rating: '4.9',
      rank: '热度榜 Top1',
      endings: '16+ 结局分支',
      tags: ['短剧', '末日', '抉择'],
      badge: { type: 'new', text: '全新上线' },
      price: 20,
      hasTrial: true,
      reserved: false,
      unreleased: false,
      purchased: true,
      likes: '999w',
      favs: '1002',
      commentsCount: '8271',
      chaptersCount: '全6章节'
    },
    {
      id: 'metro',
      title: '末班地铁',
      subtitle: '23:52 最后一班地铁停靠无名站，车厢灯光逐一熄灭...',
      studio: '纸灯叙事',
      orientation: 'portrait',
      episodeKey: 'portrait',
      heroVideo: 'assets/video/trailers/metro.mp4',
      cover: A.coverMetro,
      poster: A.coverMetro,
      rating: '4.8',
      rank: '悬疑榜 Top2',
      endings: '19+ 结局分支',
      tags: ['短剧', '悬疑', '循环'],
      badge: { type: 'new', text: '全新上线' },
      price: 12,
      hasTrial: true,
      reserved: false,
      unreleased: false,
      purchased: true,
      likes: '642w',
      favs: '2190',
      commentsCount: '4120',
      chaptersCount: '全11章节'
    }
  ];

  const DEFAULT_COMMENTS = [
    { id: 'c1', user: '三秒之后', avatar: A.coverDeadCity, text: '有人跟我一样吗？第一次听见敲门声没敢开，第二次玩还是没敢开。', time: '12 分钟前', likes: 326, liked: false, replies: 7 },
    { id: 'c2', user: '等一场日落', avatar: A.detroitStill1, text: '我和室友分别选了楼梯和电梯，玩完互相讲了半小时。', time: '38 分钟前', likes: 98, liked: true, replies: 0 },
    { id: 'c3', user: '橘子汽水', avatar: A.avatarComment, text: '哇塞感觉还蛮好玩的。', time: '1 小时前', likes: 63, liked: false, replies: 3 },
    { id: 'c4', user: '手机勿响的穿越者', avatar: A.avatarComment, text: '从核心剧情与世界观来看，本作的创意是最大亮点。制作团队巧妙抓住了现代人离不开手机这一细节。', time: '2 小时前', likes: 180, liked: false, replies: 2 },
    { id: 'c5', user: '北窗', avatar: A.coverMetro, text: '电梯那段的灯光太有氛围了，剧情树回溯选分支超顺手！', time: '3 小时前', likes: 41, liked: false, replies: 0 }
  ];

  const DEFAULT_TRANSACTIONS = [
    { id: 't1', title: 'Apple Pay', time: '2026-05-16 13:13:48', amount: 30, type: 'gain' },
    { id: 't2', title: '打赏作品—无线奇迹人生', time: '2026-05-16 13:11:48', amount: -30, type: 'spend' },
    { id: 't3', title: '看广告领金马尼', time: '2026-05-15 13:13:48', amount: 1, type: 'gain' },
    { id: 't4', title: '购买商品—可爱玩偶', time: '2026-05-15 13:13:48', amount: -100, type: 'spend' },
    { id: 't5', title: '看广告领金马尼', time: '2026-05-15 13:13:48', amount: 3, type: 'gain' },
    { id: 't6', title: '看广告领金马尼', time: '2026-05-15 13:13:48', amount: 1, type: 'gain' }
  ];

  const RECHARGE_TIERS = [
    { id: 'r1', coins: 60, price: 6, icon: A.coinPack1 },
    { id: 'r2', coins: 120, price: 12, icon: A.coinPack2 },
    { id: 'r3', coins: 500, price: 50, icon: A.coinPack3 },
    { id: 'r4', coins: 980, price: 98, icon: A.coinPack4 },
    { id: 'r5', coins: 1980, price: 198, icon: A.coinPack5 },
    { id: 'r6', coins: 6480, price: 648, icon: A.coinPack6 }
  ];

  const SHOP_ITEMS = [
    { id: 'si1', name: '精致机关玩具', desc: '做工精美的玩具，使用后让角色好感度 +10。', price: 60, discount: 10, tag: '限时热卖', cat: '特惠礼包', icon: A.shopItemToy },
    { id: 'si2', name: '剧情解锁券', desc: '立即解锁当前章节任意一条隐藏支线。', price: 15, discount: 0, tag: '限时热卖', cat: '特惠礼包', icon: A.shopItemToy },
    { id: 'si3', name: '单次体验券', desc: '延长试看时长 5 分钟，自动保存进度。', price: 1, discount: 0, tag: '限购 (2/3)', cat: '基础礼包', icon: A.shopItemToy },
    { id: 'si4', name: '永久通行证', desc: '永久解锁全章节与所有隐藏结局。', price: 20, discount: 0, tag: '超值推荐', cat: '基础礼包', icon: A.shopItemToy },
    { id: 'si5', name: '通用点数包', desc: '可用于全平台互动剧内购道具抵扣。', price: 233, discount: 20, tag: '', cat: '日常道具', icon: A.shopItemToy }
  ];

  window.TM_DATA = {
    PORTRAIT_EPISODE,
    LANDSCAPE_EPISODE,
    CATALOG,
    DEFAULT_COMMENTS,
    DEFAULT_TRANSACTIONS,
    RECHARGE_TIERS,
    SHOP_ITEMS
  };
})();
