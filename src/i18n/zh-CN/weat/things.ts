// The screens of what is carried, worn, kept, made, bought and found.

export default {
  pack: {
    title: '背包',
    hotbar: '道具栏',
    worn: '穿戴',
    empty: '空',
    /** A place on the body and what is worn there, read out. */
    wornThere: '{place}：{thing}',
    load: '<w>负重 </w><v>{load}</v>',
    showWeight: '显示重量',
    picked: '已选取 <v>{n} 项</v>',
    use: '使用',
    stop: '取消',
    putOn: '穿上',
    takeOff: '脱下',
    discard: '丢弃',
    affixes: '词条',
  },
  codex: { title: '图鉴', locked: '未解锁' },
  store: { takeOut: '取出', putIn: '存入' },
  cook: { cook: '烹饪', dishes: '菜品', ingredients: '食材', made: '已完成{dish}：{affixes}' },
  forge: {
    parts: '零件',
    /** A thing made better by levels: the workbench. */
    level: '{thing} {n} 级',
    improve: '升级',
    /** What adds to the chance, besides one's craft, the bench and the parts. */
    luck: '运气',
    chance: '成功概率 {chance}',
    addFailed: '强化失败',
    resetFailed: '重置失败',
    partsMore: '零件 +{n}',
    partsHave: '零件 {n}/{cost}',
    noWeapons: '背包内无武器',
    weapons: '武器',
    scrap: '拆解',
    scrapSure: '确认拆解',
    random: '随机词条',
    add: '强化',
    reset: '重置',
  },
  /** At a shop's door, under its name: in as few words as there are. */
  hours: { allDay: '24 小时营业', closed: '已打烊', suspended: '暂停营业', opensAt: '{time} 开门', opensOn: '{day} {time} 开门', tomorrow: '明日', day: { sun: '周日', mon: '周一', tue: '周二', wed: '周三', thu: '周四', fri: '周五', sat: '周六' } },
  shop: {
    restock: '下次补货时间：<v>{n} 分钟后</v>',
    shelves: '货架',
    left: '剩余 <v>{n}</v>',
    empty: '暂无商品',
    soldOut: '售罄',
    amount: '数量',
    fewer: '减少',
    more: '增加',
    buy: '购买 {price}',
    trade: '交易',
    buying: '购买',
    selling: '出售',
    sell: '出售 {price}',
    nothingToSell: '背包内无可出售的物品',
    coins: '商店金币 <v>{n}</v>',
  },
  /** The paper of a lane at the range, read out. */
  paper: '靶纸：{far} 米，命中 {n} 发',
  site: { searching: '搜索', broken: '搜索中断', empty: '未找到物品', treatment: '治疗', surgery: '手术', treat: '治疗', treatFor: '治疗{what}', wounds: '外伤', noTreatment: '无需治疗' },
  /** What one is operated on for (medical.ts). */
  surgery: { fracture: '骨折内固定手术', trauma: '剖腹探查手术', hemorrhage: '血管修复手术', nerveDamage: '神经修复手术', female: '性别重置手术', male: '性别重置手术' },
  claim: { title: '认领公寓', text: '认领后即为你唯一的家<br></br>可从任意公寓的入口或车库进入', claim: '认领' },
} as const
