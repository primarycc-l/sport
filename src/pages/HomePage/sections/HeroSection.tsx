import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Info } from 'lucide-react';

export default function HeroSection() {
  const [showCompat, setShowCompat] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0, y: -20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: 'easeOut' }}
      className="text-center pt-8 pb-6 md:pt-12 md:pb-8"
    >
      <h1 className="text-3xl md:text-5xl font-black text-foreground mb-3 tracking-tight">
        <span className="inline-block mr-2">🏀</span>
        课后AI动作训练
        <span className="inline-block ml-2">⚽</span>
      </h1>
      <p className="text-base md:text-xl font-bold text-muted-foreground mb-4">
        AI智能纠正，快乐运动 🏃‍♂️✨
      </p>

      {/* 浏览器兼容性说明入口 */}
      <button
        onClick={() => setShowCompat(true)}
        className="inline-flex items-center gap-1.5 text-sm font-bold text-muted-foreground hover:text-primary transition-colors"
      >
        <Info className="w-4 h-4" strokeWidth={2} />
        浏览器兼容性说明
      </button>

      <AnimatePresence>
        {showCompat && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
            onClick={() => setShowCompat(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              transition={{ duration: 0.3, ease: 'easeOut' }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden"
            >
              {/* 头部 */}
              <div className="p-6 bg-gradient-to-r from-sky-100 to-emerald-100">
                <button
                  onClick={() => setShowCompat(false)}
                  className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/60 flex items-center justify-center hover:bg-white/90 transition-colors"
                  aria-label="关闭"
                >
                  <X className="w-5 h-5 text-foreground" strokeWidth={2.5} />
                </button>
                <h2 className="text-xl font-black text-foreground">
                  🔧 浏览器兼容性说明
                </h2>
                <p className="text-sm font-bold text-muted-foreground mt-1">
                  不同浏览器对语音和摄像头的支持程度不同
                </p>
              </div>

              {/* 内容 */}
              <div className="p-6 space-y-4">
                {/* 推荐 */}
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-lg">✅</span>
                    <span className="font-black text-emerald-700">推荐使用</span>
                  </div>
                  <p className="text-sm font-bold text-emerald-800">
                    UC浏览器、Chrome、Safari、Edge
                  </p>
                  <p className="text-xs font-bold text-emerald-600 mt-1">
                    完整支持摄像头 + 语音播报 + 提示音
                  </p>
                </div>

                {/* 部分支持 */}
                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-lg">⚠️</span>
                    <span className="font-black text-amber-700">部分支持</span>
                  </div>
                  <p className="text-sm font-bold text-amber-800">
                    微信、QQ 内置浏览器
                  </p>
                  <p className="text-xs font-bold text-amber-600 mt-1">
                    摄像头和提示音可用，语音播报可能无声
                  </p>
                </div>

                {/* 不支持 */}
                <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-lg">❌</span>
                    <span className="font-black text-rose-700">不支持</span>
                  </div>
                  <p className="text-sm font-bold text-rose-800">
                    部分老旧浏览器
                  </p>
                  <p className="text-xs font-bold text-rose-600 mt-1">
                    可能无法使用摄像头功能
                  </p>
                </div>

                {/* 说明 */}
                <div className="pt-2 border-t border-border">
                  <p className="text-xs font-bold text-muted-foreground leading-relaxed">
                    💡 语音播报依赖系统自带的「文字转语音」引擎，不需要下载任何插件。
                    如果没有语音，建议更换浏览器，或检查手机系统的
                    <span className="text-primary">「设置 → 无障碍 → 文字转语音输出」</span>。
                  </p>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
