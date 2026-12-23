// The screens of the player and of others: how one is, the team, the chat, and a life ended.

export default {
  player: {
    title: '人物',
    level: '等级 {n}',
    xp: '经验',
    pointsFree: '可用属性点',
    improve: '提升',
    reset: '重置',
    fists: '拳头',
    emptyHanded: '空手',
  },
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
  fell: { title: '你死了', cause: '死因', lived: '存活', dug: '挖掘', put: '放置', felled: '击倒', slain: '击杀', coins: '获得金币', rise: '重生' },
  /** What felled someone: by itself; and in a line about them. `by` is a name. */
  cause: {
    zombie: '丧尸',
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
