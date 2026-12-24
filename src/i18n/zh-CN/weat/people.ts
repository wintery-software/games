// The screens of the player and of others: how one is, the team, the chat, and a life ended.

export default {
  player: {
    title: '人物',
    /** On the bar, by itself. */
    levelNow: '等级 <v>{n}</v>',
    levelMost: '满级',
    xp: '经验',
    pointsFree: '可用属性点',
    improve: '提升',
    reset: '重置',
    fists: '拳头',
    emptyHanded: '空手',
  },
  /** Asked before one first comes into the world. */
  gender: { title: '选择角色', text: '进入后仅可通过手术更改性别', gender: '性别', female: '女', male: '男', next: '下一步', done: '性别重置手术已完成' },
  /** Asked after it: how one looks (look.ts). */
  look: {
    title: '选择外观',
    enter: '进入',
    part: { cut: '发型', hair: '发色', skin: '肤色', cloth: '上衣', trousers: '裤子' },
    cut: { short: '短发', bob: '齐颈', tail: '马尾', long: '长发' },
    hair: { black: '黑色', brown: '深棕色', chestnut: '栗色', auburn: '红褐色', blonde: '金色', silver: '银色', pink: '粉色' },
    skin: { porcelain: '白皙', light: '浅色', honey: '蜜色', tan: '小麦色', brown: '棕色', dark: '深棕色', deep: '黝黑' },
    cloth: { red: '红色', yellow: '黄色', green: '绿色', teal: '青色', blue: '蓝色', purple: '紫色', cream: '米色' },
    trousers: { black: '黑色', umber: '深棕色', brown: '棕色', khaki: '卡其色', grey: '灰色', navy: '藏青色', denim: '牛仔蓝' },
  },
  /** The world's own people, by whom they are (say.ts `folkName`). */
  folk: { staff: '店员', driver: '司机', guard: 'WEAT 警卫' },
  /** What those who work in a shop say (staff.ts). */
  staff: { putAway: '请立即收起枪械', thanks: '谢谢配合', getOut: '请立即离开' },
  team: {
    title: '队伍',
    online: '在线人数 {n}',
    players: '在线玩家',
    accept: '接受邀请',
    invited: '已邀请',
    invite: '邀请组队',
    leave: '退出队伍',
    offline: '离线',
    /** On a mate's plate, read out. */
    health: '{name}，血量 {health}',
  },
  social: { title: '社交', mine: '你的用户名：<v>{username}</v>' },
  friend: {
    title: '好友',
    username: '对方的用户名',
    add: '添加',
    none: '暂无好友',
    /** Under the name of one who has asked, and of one who has been. */
    asking: '申请加为好友',
    waiting: '等待对方接受',
    accept: '接受',
    refuse: '拒绝',
    withdraw: '撤回',
    remove: '删除',
    removeSure: '确认删除',
    /** To one who is in the world. */
    befriend: '加为好友',
    asked: '已申请',
    asks: '{name} 申请加为好友',
    made: '{name} 已成为你的好友',
    no: { unknown: '此用户不存在', self: '不能添加自己', already: '对方已是好友', asked: '已向对方发送申请', full: '好友数量已达上限', later: '操作失败，请稍后重试' },
  },
  chat: {
    title: '聊天',
    channels: '频道',
    channel: { team: '队伍', near: '附近', city: '本地' },
    sendTo: '发送至{channel}频道',
    /** Between a name and what they said. */
    says: '：',
    invitation: '组队邀请',
    invites: '邀请组队',
    refuse: '拒绝',
    accept: '接受',
  },
  fell: { title: '你死了', cause: '死因', lived: '存活', dug: '挖掘', put: '放置', felled: '击倒', slain: '击杀', coins: '获得金币', rise: '重生', replay: '回放' },
  /** What felled someone: by itself; and in a line about them. `by` is a name. */
  cause: {
    robot: '智械',
    car: '汽车',
    wounds: '伤势',
    self: '自己',
    you: '你',
    machine: '机器',
    fall: '坠落',
    powder: '火药桶',
    bomb: '炸弹',
  },
  died: {
    ofEffect: '{name} 因{cause}倒下',
    fell: '{name} 从高处坠落',
    byPlayer: '{name} 被 {by} 击倒',
    byThing: '{name} 被{by}击倒',
    byWith: '{by} 使用{how}击倒 {name}',
    bySelf: '{name} 被自己击倒',
  },
} as const
