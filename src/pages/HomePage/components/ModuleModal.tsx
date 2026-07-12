import { motion } from 'framer-motion';
import { X, ArrowRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { IModule } from '@/data/module';
import { useAudioUnlock } from '@/hooks/useAudioUnlock';

interface ModuleModalProps {
  module: IModule;
  onClose: () => void;
}

export default function ModuleModal({ module, onClose }: ModuleModalProps) {
  const navigate = useNavigate();
  const { unlockAudio } = useAudioUnlock();

  const handleEnterDetect = () => {
    // ⚠️ 必须在点击的同步回调中立即解锁音频
    // 不能放到 await 或 setTimeout 之后，否则移动端浏览器会拦截
    unlockAudio();
    navigate(`/detect/${module.id}`);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.9, y: 20 }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden"
      >
        {/* 顶部渐变头 */}
        <div
          className="relative p-6 md:p-8 text-white"
          style={{ background: module.gradient }}
        >
          <button
            onClick={onClose}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/25 flex items-center justify-center hover:bg-white/40 transition-colors"
            aria-label="关闭"
          >
            <X className="w-5 h-5 text-white" strokeWidth={2.5} />
          </button>
          <div className="text-6xl mb-3">{module.emoji}</div>
          <h2 className="text-2xl md:text-3xl font-black drop-shadow-sm">
            {module.name}
          </h2>
        </div>

        {/* 内容区 */}
        <div className="p-6 md:p-7">
          <p className="text-base font-bold text-foreground mb-5">
            {module.description}
          </p>

          <h3 className="text-sm font-black text-muted-foreground uppercase tracking-wider mb-3">
            包含动作
          </h3>
          <ul className="space-y-2 mb-6">
            {module.actions.map((action, idx) => (
              <motion.li
                key={action.id}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.3, delay: 0.1 + idx * 0.08 }}
                className="flex items-start gap-3 p-3 rounded-2xl bg-muted/60"
              >
                <span
                  className="shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-white text-sm font-black"
                  style={{ background: module.gradient }}
                >
                  {idx + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-black text-foreground">{action.name}</div>
                  <div className="text-sm font-bold text-muted-foreground mt-0.5">
                    {action.description}
                  </div>
                </div>
              </motion.li>
            ))}
          </ul>

          <motion.button
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.97 }}
            onClick={handleEnterDetect}
            className="w-full py-4 rounded-2xl text-white text-lg font-black shadow-lg flex items-center justify-center gap-2"
            style={{ background: module.gradient }}
          >
            进入检测
            <ArrowRight className="w-5 h-5" strokeWidth={2.5} />
          </motion.button>
        </div>
      </motion.div>
    </motion.div>
  );
}
