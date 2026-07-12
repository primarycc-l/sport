// EXPORTS: IAction, IModule, MOCK_MODULES
export interface IAction {
  id: string
  name: string
  description: string
}

export interface IModule {
  id: string
  name: string
  emoji: string
  description: string
  gradient: string
  actions: IAction[]
  /** 特殊模式：书法训练为 multi-detect 同时检测多项 */
  mode?: 'single' | 'multi-detect'
}

export const MOCK_MODULES: IModule[] = [
  {
    id: 'basketball',
    name: '篮球训练',
    emoji: '🏀',
    description: '学习篮球基础动作，提升球性与协调能力',
    gradient: 'linear-gradient(135deg, #FF9A9E 0%, #FAD0C4 100%)',
    actions: [
      { id: 'dribble', name: '原地运球', description: '手腕低于髋部，手指控球' },
      { id: 'shoot', name: '投篮预备', description: '手肘弯曲约90度，持球于头上' },
      { id: 'pass', name: '传球手型', description: '双手置于胸前，拇指相对' },
    ],
  },
  {
    id: 'football',
    name: '足球训练',
    emoji: '⚽',
    description: '掌握足球基本技巧，锻炼脚下功夫',
    gradient: 'linear-gradient(135deg, #A1C4FD 0%, #C2E9FB 100%)',
    actions: [
      { id: 'tap', name: '原地踩球', description: '单脚轻踩球面，交替进行' },
      { id: 'inside-pass', name: '脚内侧传球', description: '支撑腿微屈，踢球腿外展' },
      { id: 'stop', name: '停球站位', description: '双脚与肩同宽，膝盖微屈' },
    ],
  },
  {
    id: 'athletics',
    name: '田径训练',
    emoji: '🏃',
    description: '提升爆发力与耐力，塑造强健体魄',
    gradient: 'linear-gradient(135deg, #87CEEB 0%, #90EE90 100%)',
    actions: [
      { id: 'high-knee', name: '高抬腿', description: '膝盖抬起至髋部高度以上' },
      { id: 'lunge', name: '弓步压腿', description: '前腿膝盖约90度，后腿伸直' },
      { id: 'start', name: '起跑预备', description: '身体前倾，重心前移' },
    ],
  },
  {
    id: 'calligraphy',
    name: '书法训练',
    emoji: '✍️',
    description: '培养正确书写姿势，保护视力健康',
    gradient: 'linear-gradient(135deg, #D4FC79 0%, #96E6A1 100%)',
    mode: 'multi-detect',
    actions: [
      { id: 'calligraphy-all', name: '书法坐姿检测', description: '同时检测坐姿、握笔、胸口距离三项指标' },
    ],
  },
  {
    id: 'exercise',
    name: '锻炼模块',
    emoji: '💪',
    description: '力量训练，增强体质',
    gradient: 'linear-gradient(135deg, #FFD89B 0%, #FFA751 100%)',
    actions: [
      { id: 'pushup', name: '俯卧撑', description: '身体成一直线，手肘弯曲约90度' },
      { id: 'squat', name: '深蹲', description: '膝盖弯曲约90度，腰背挺直' },
      { id: 'plank', name: '平板支撑', description: '肩髋踝成一直线，核心收紧' },
      { id: 'jumping-jack', name: '开合跳', description: '手脚同时开合，跳跃有节奏' },
      { id: 'situp-ready', name: '仰卧起坐预备', description: '上半身抬起约45度，双手抱头' },
    ],
  },
]
