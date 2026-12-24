// How Weat is played (src/weat/lessons.ts): one thing a line, each key in square brackets. `…Held`: the same where things are used by holding.

export default {
  lesson: {
    how: '操作',
    player: '玩家',
    /** What is said in the lesson of the chat. */
    said: '在公园集合',
    /** A key, or a button of the mouse, with no letter of its own. */
    cap: { space: '空格', left: '左键', right: '右键', middle: '中键', wheel: '滚轮', enter: '回车' },
    move: {
      title: '行走',
      keys: '按 [W] [A] [S] [D] 或 [↑] [←] [↓] [→] 行走\n按住 [Shift] 疾跑',
      touch: '推动左下角的摇杆行走\n推到边缘疾跑',
    },
    jump: {
      title: '跳跃',
      keys: '按 [空格] 跳跃',
      touch: '点按跳跃按钮',
    },
    attack: {
      title: '攻击',
      keys: '将光标移向目标\n点按 [鼠标左键] 攻击',
      touch: '点按攻击按钮或目标',
    },
    items: {
      title: '道具',
      keys: '按 [1] 至 [9] 选取道具\n再按一次收起\n点按 [鼠标左键] 使用\n用 [鼠标右键] 点按道具可直接使用，无需拿到手中\n使用中点按 [鼠标右键] 取消\n按 [G] 丢弃',
      touch: '点按道具栏选取道具\n再点按一次收起\n点按攻击按钮使用\n使用中点按取消按钮取消',
      sideways: '点按手中道具展开道具栏并选取\n再选取一次收起\n点按攻击按钮使用\n使用中点按取消按钮取消',
      keysHeld: '按 [1] 至 [9] 选取道具\n再按一次收起\n按住 [鼠标左键] 使用\n用 [鼠标右键] 按住道具可直接使用，无需拿到手中\n按 [G] 丢弃',
      touchHeld: '点按道具栏选取道具\n再点按一次收起\n按住攻击按钮使用',
      sidewaysHeld: '点按手中道具展开道具栏并选取\n再选取一次收起\n按住攻击按钮使用',
    },
    reload: {
      title: '枪械',
      keys: '将光标移向目标\n点按 [鼠标左键] 射击，全自动枪械可按住连射\n按 [R] 装填\n按住 [Z] 瞄准远处，移动光标转移视野',
      touch: '点按射击按钮向最近的目标射击，全自动枪械可按住连射\n按住目标可指定射击方向\n点按装填按钮装填\n点按瞄准按钮瞄准远处，推动摇杆转移视野，再点按一次返回',
    },
    pack: {
      title: '背包',
      keys: '按 [B] 打开背包\n拖动道具可移动位置、拖出背包可丢弃\n按 [Ctrl] + [1] 至 [9] 将光标所指道具放入道具栏\n按住 [Ctrl] 或 [Shift] 点按可选取多个道具\n按 [F] 或点按 [鼠标右键] 使用、按 [G] 丢弃\n按 [C] 打开人物、按 [J] 打开任务日志、按 [K] 打开图鉴\n按 [Esc] 打开菜单',
      touch: '点按右下角的背包图标打开背包\n拖动道具可移动位置、拖出背包可丢弃\n背包左侧为人物，右侧为任务日志、图鉴和菜单',
    },
    indoors: {
      title: '室内',
      keys: '靠近门或室内物品后按 [F]\n也可用 [鼠标右键] 点按',
      touch: '点按门或室内物品',
    },
    drive: {
      title: '驾驶',
      keys: '靠近空车后按 [F] 上车，再按一次下车\n按 [W] 前进，按 [S] 减速或倒车\n按 [A] 或 [D] 转向\n按 [空格] 刹车',
      touch: '靠近空车后点按车身上车\n向行驶方向推动摇杆\n按住刹车按钮刹车\n点按下车按钮下车',
    },
    camera: {
      title: '镜头',
      keys: '滚动 [鼠标滚轮] 缩放\n按住 [Q] 或 [E] 旋转镜头\n按住 [鼠标右键] 拖动旋转镜头\n按住 [鼠标中键] 拖动移动镜头\n按 [V] 切换面向正北与面向前方，步行与驾车分别记录',
      touch: '双指张开或捏合缩放\n双指转动旋转镜头\n双指同向拖动移动镜头',
    },
    map: {
      title: '地图',
      keys: '按 [M] 打开地图\n按 [N] 或拖动滑块缩放小地图\n点按地点图标或用 [鼠标右键] 放置标记\n点按标记将其删除\n点按指南针切换面向正北与面向前方',
      touch: '点按小地图打开地图\n拖动滑块缩放小地图\n点按地点图标或长按地图放置标记\n点按标记将其删除\n点按指南针切换面向正北与面向前方',
    },
    chat: {
      title: '聊天',
      keys: '按 [回车] 打开聊天\n再按一次发送\n按 [Tab] 切换队伍、附近、本地频道\n按 [T] 邀请其他玩家组队\n按 [O] 管理好友',
      touch: '点按聊天按钮打开聊天\n频道分为队伍、附近和本地\n点按左上角的在线人数邀请其他玩家组队',
    },
  },
} as const
