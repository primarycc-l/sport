import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, CameraOff, X, RefreshCw } from 'lucide-react';

interface ErrorDialogProps {
  open: boolean;
  errorType: string;
  message: string;
  onRetry: () => void;
  onClose: () => void;
}

export default function ErrorDialog({ open, errorType, message, onRetry, onClose }: ErrorDialogProps) {
  const isPermissionError = errorType === 'NotAllowedError';
  const isNotFoundError = errorType === 'NotFoundError';

  const getIcon = () => {
    if (isPermissionError) return <CameraOff className="w-12 h-12 text-rose-500" strokeWidth={1.5} />;
    if (isNotFoundError) return <CameraOff className="w-12 h-12 text-amber-500" strokeWidth={1.5} />;
    return <AlertTriangle className="w-12 h-12 text-rose-500" strokeWidth={1.5} />;
  };

  const getTitle = () => {
    if (isPermissionError) return '请允许使用摄像头';
    if (isNotFoundError) return '未检测到摄像头设备';
    return '出错了';
  };

  const getDescription = () => {
    if (isPermissionError) {
      return '请在浏览器地址栏点击摄像头图标，允许使用摄像头权限，然后点击重试。';
    }
    if (isNotFoundError) {
      return '当前设备没有检测到可用的摄像头，请检查设备是否正常连接。';
    }
    return message;
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            transition={{ duration: 0.3, type: 'spring', damping: 25 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-sm bg-white rounded-3xl shadow-2xl overflow-hidden"
          >
            {/* 关闭按钮 */}
            <button
              onClick={onClose}
              className="absolute top-4 right-4 w-9 h-9 rounded-full bg-muted/60 flex items-center justify-center hover:bg-muted transition-colors z-10"
              aria-label="关闭"
            >
              <X className="w-4 h-4 text-foreground" strokeWidth={2.5} />
            </button>

            {/* 内容 */}
            <div className="p-6 md:p-7 text-center">
              <div className="flex justify-center mb-4">{getIcon()}</div>
              <h3 className="text-xl font-black text-foreground mb-2">{getTitle()}</h3>
              <p className="text-sm font-bold text-muted-foreground leading-relaxed mb-6">
                {getDescription()}
              </p>

              <div className="flex gap-3">
                <button
                  onClick={onClose}
                  className="flex-1 py-3 rounded-2xl bg-muted text-foreground font-black text-base hover:bg-muted/80 transition-colors"
                >
                  知道了
                </button>
                {!isNotFoundError && (
                  <button
                    onClick={onRetry}
                    className="flex-1 py-3 rounded-2xl text-white font-black text-base shadow-md flex items-center justify-center gap-2 hover:opacity-90 transition-opacity"
                    style={{ background: 'linear-gradient(135deg, #87CEEB, #90EE90)' }}
                  >
                    <RefreshCw className="w-4 h-4" strokeWidth={2.5} />
                    重试
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
