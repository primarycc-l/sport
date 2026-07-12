import { motion } from 'framer-motion';
import type { LoadStage } from '@/lib/pose/useMediaPipePose';

interface LoadingOverlayProps {
  progress: number;
  stage: LoadStage;
}

const STAGE_TEXT: Record<LoadStage, string> = {
  idle: '准备中...',
  camera: '正在启动摄像头...',
  model: '正在加载AI模型...',
  init: '正在初始化骨骼检测...',
  ready: '准备就绪！',
};

const STAGE_EMOJI: Record<LoadStage, string> = {
  idle: '🤖',
  camera: '📷',
  model: '🧠',
  init: '🦴',
  ready: '✨',
};

export default function LoadingOverlay({ progress, stage }: LoadingOverlayProps) {
  const displayProgress = Math.min(100, Math.max(0, Math.round(progress)));
  const text = STAGE_TEXT[stage] || '加载中...';
  const emoji = STAGE_EMOJI[stage] || '🤖';

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
      className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-gradient-to-br from-sky-100 via-white to-emerald-100 rounded-3xl"
    >
      <motion.div
        animate={{
          scale: [1, 1.1, 1],
          rotate: [0, 5, -5, 0],
        }}
        transition={{
          duration: 1.5,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
        className="text-7xl mb-6"
      >
        {emoji}
      </motion.div>

      <h2 className="text-xl md:text-2xl font-black text-foreground mb-4">
        {text}
      </h2>

      {/* 进度条 */}
      <div className="w-64 md:w-80 h-4 bg-muted rounded-full overflow-hidden shadow-inner">
        <motion.div
          className="h-full rounded-full"
          style={{
            width: `${displayProgress}%`,
            background: 'linear-gradient(90deg, #87CEEB, #90EE90)',
          }}
          transition={{ duration: 0.2 }}
        />
      </div>

      <p className="mt-3 text-lg font-black text-primary">
        {displayProgress}%
      </p>

      <p className="mt-2 text-sm font-bold text-muted-foreground">
        马上就好，稍等一下哦~ ✨
      </p>
    </motion.div>
  );
}
