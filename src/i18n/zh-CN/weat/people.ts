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
  gender: { title: '选择角色', text: '进入后仅可通过手术更改性别', gender: '性别', female: '女', male: '男', enter: '进入', done: '性别重置手术已完成' },
  /** The world's own people, by whom they are (say.ts `folkName`). */
  folk: { staff: '店员', driver: '司机', guard: '联盟警卫' },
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
    byYou: '{name} 被你击倒',
    bySelf: '{name} 被自己击倒',
  },
} as const
