// What is told over the world, and at the way into it.

export default {
  /** What is asked for by those who work at the places still open (errands.ts). */
  errand: {
    gather: '搜集 {thing} ×{n}',
    clear: '清剿 {place}',
    scout: '侦察 {place}',
    carry: '送货 {place}',
    back: '返回 {place}',
    /** How many are to be killed. */
    robots: '智械 ×{n}',
    take: '接受',
    handIn: '交付',
    quit: '放弃',
    renewed: '{n} 分钟后更新',
  },
  /** The crates to be moved (work.ts). */
  work: { name: '搬运货箱至托盘', crates: '货箱 ×{n}', each: '每箱' },
  /** What is said by whoever gives them out: there is something to do, or they wait for it, or there is nothing. */
  talk: { asks: '此处需要你的协助', waits: '等待你的消息', none: '目前没有需要协助的事', gaveAll: '今日的协助已足够，请明日再来' },
  /** What the alliance asks of everyone together (alliance.ts): each goal, and its stages. */
  alliance: {
    title: 'WEAT 联盟目标',
    /** What the letters of its name stand for, told here alone. */
    motto: '权重属于每一个人',
    goal: { power: '恢复供电', comms: '恢复通信', network: '恢复网络', training: '训练模型' },
    stage: '阶段 <v>{stage} / {n}</v>',
    /** What the next stage brings: the zones lit, how far one is heard, how far the model is. */
    lights: '点亮路灯',
    chat: '附近频道距离',
    metres: '{n} 米',
    most: '每日贡献上限',
    model: '模型',
    train: '训练阶段',
    step: { '1': '数据采集', '2': '数据清洗', '3': '预训练', '4': '微调', '5': '评估' },
    finished: '已完成',
    given: '我的贡献',
    today: '今日贡献',
    points: '贡献 +{n}',
    /** In the city's channel. */
    done: { power: '供电第 {stage} 阶段已完成，路灯已点亮：{zones}', comms: '通信第 {stage} 阶段已完成，附近频道距离增至 {metres} 米', network: '网络第 {stage} 阶段已完成，每日贡献上限增至 {n}', training: '{model} 已完成{step}' },
    new: { target: 'WEAT 公告：“{goal}”的目标已调整', points: 'WEAT 公告：任务贡献已调整', daily: 'WEAT 公告：每日贡献上限调整为 {n}', comms: 'WEAT 公告：通信每阶段的附近频道距离调整为 {n} 米', network: 'WEAT 公告：网络每阶段增加的每日贡献上限调整为 {n}', model: 'WEAT 公告：模型更名为 {name}' },
  },
  /** All the player is on. */
  journal: { title: '任务日志', none: '暂无任务', goal: '目的地', progress: '进度', pay: '报酬', mark: '标记目的地' },
  world: {
    came: '{name} 进入世界',
    rested: '体力已完全恢复',
    /** Near the wall round the land, held by The Creator's machines. */
    cordon: '前方为 The Creator 封锁线，靠近将遭射击',
    /** Over the player, at a new level. */
    levelUp: '等级 {n}',
    /** Coins on the ground, and how many. */
    coins: '金币{times}',
    landFailed: '地图加载失败，请检查网络',
    outdated: '世界已更新，请刷新页面',
    noBombs: '炸弹用完，稍后自动补充',
    byCode: '机器上的东西由代码搭建',
  },
  /** Round the world as it is played. */
  hud: {
    menu: '菜单',
    meters: { car: '车况', fuel: '油量', battery: '电量', now: '当前' },
    /** A new version put off, among what the player is under; how its mark is pressed to refresh. */
    postponed: { name: '更新推迟', press: '单击', tapAgain: '再次点按' },
    windows: { name: '车窗', sides: { front: '前', back: '后', left: '左', right: '右' }, states: { whole: '完好', cracked: '开裂', broken: '破碎' } },
    reloading: '装填',
    /** Before a zone's levels on the map; a space after it. (Over a head the number stands alone: overhead.ts.) */
    level: '等级 ',
    attack: '攻击',
    jump: '跳',
    map: '地图',
    kills: '击杀提示',
    loading: '加载',
    weather: '天气：{kind} {temperature}°C',
    /** Before a line of the survival guide (tips.ts); a space after it where the language has one. */
    didYouKnow: '你知道吗：',
    held: '按 [空格] 挣脱',
    heldTouch: '点按跳跃按钮挣脱',
  },
  /** The menu Escape opens (on a phone, the corner's gear). */
  menu: { resume: '返回游戏', keys: '按键说明', unstick: '脱离卡死', endLife: '自杀', endLifeAsk: '确认自杀？', endLifeText: '将失去随身携带的全部道具、衣物和金币' },
  /** The whole map, and what turns it. */
  camera: { north: '面向正北', forward: '面向前方', free: '自由视角' },
  /** The kinds of sound, each with a volume of its own. */
  soundKind: { guns: '枪械', people: '人物', machines: '机器', cars: '车辆', surroundings: '环境', talk: '对话', page: '界面' },
  map: { controls: '地图控制', turnLeft: '向左旋转', turnRight: '向右旋转', north: '转回正北', me: '我的位置', larger: '放大', smaller: '缩小', move: '移动窗口', zoom: '小地图缩放' },
  /** For one who does not let the page know where they are. */
  /** The account plays on another device or page now: what this one says. */
  replaced: { title: '账号已在别处登录', enter: '重新进入' },
  /** Put out by an admin, or banned. */
  putOut: { kicked: '已被管理员强制下线', banned: '账号已被封禁', reason: '原因', until: '解封时间', forGood: '永久', leave: '离开游戏' },
  refused: {
    title: '未获得定位权限',
    text: '你将随机出现在 Downtown San José',
    allow: '开启定位：{steps}',
    askAgain: '重新授权',
    enter: '继续进入',
    plan: 'Downtown San José 平面地图',
    /** Where it is allowed, by the makers' own names for each step. */
    steps: {
      ios: '设置 > App > {app} > 位置',
      safari: 'Safari 浏览器',
      firefox: '设置 > 隐私与安全 > 位置',
      android: '更多 > 网站控件 > 权限 > 位置信息',
      chrome: '查看网站信息 > 网站设置 > 位置信息',
      mac: 'Safari 浏览器 > 设置 > 网站 > 位置',
    },
  },
  /** How a driver is led to the place marked. (What is said aloud is a recording: voice.ts.) */
  way: {
    title: '导航',
    turn: { left: '左转', right: '右转', keepLeft: '靠左行驶', keepRight: '靠右行驶', back: '掉头', straight: '直行', arrive: '到达目的地', walk: '步行前往目的地' },
    planning: '正在规划路线',
    none: '无可用路线',
    walk: '请步行前往目的地',
    there: '已到达目的地',
    then: '然后',
  },
  /** What is built, and the code that builds (day.ts RULES). */
  build: {
    ran: '代码已运行',
    shapes: '形状',
    materials: '材料',
    parts: '零件',
    tools: '工具',
    pickaxe: '镐',
    bomb: '炸弹',
    stone: '代码碑',
    isOn: '<v>{owner}</v>，运行中',
    isOff: '<v>{owner}</v>，已停止',
    examples: '示例',
    copied: '已复制',
    cannotCopy: '无法写入剪贴板',
    cannotPaste: '无法读取剪贴板',
    copyForAi: '复制给 AI',
    paste: '粘贴',
    code: '代码',
    raze: '拆除',
    stop: '停止',
    run: '运行',
  },
} as const
