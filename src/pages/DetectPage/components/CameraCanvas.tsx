import { useRef, useEffect, forwardRef, useImperativeHandle, useCallback, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Volume2, AlertTriangle, CheckCircle, RefreshCw, ArrowLeft, Camera, CameraOff, Volume2 as VolumeIcon, VolumeX, Eye, EyeOff, Bell, BellOff, Timer } from 'lucide-react';
import type { LoadStage } from '@/lib/pose/useMediaPipePose';
import { useNavigate } from 'react-router-dom';
import type { IAction, IModule } from '@/data/module';
import { POSE_CONNECTIONS, LANDMARK_COLOR } from '@/lib/pose/landmarks';
import type { PoseLandmark } from '@/lib/pose/actionCheckers';

export interface CameraCanvasHandle {
  video: HTMLVideoElement | null;
  canvas: HTMLCanvasElement | null;
}

interface CameraCanvasProps {
  module: IModule;
  currentAction: IAction;
  skeletonOn: boolean;
  cameraOn: boolean;
  voiceOn: boolean;
  soundOn: boolean;
  isMirrored: boolean;
  feedback: {
    type: 'success' | 'warning' | 'error';
    message: string;
    score: number;
  };
  /** 提示音触发时闪烁一下 */
  feedbackFlash?: boolean;
  actions: IAction[];
  currentActionIndex: number;
  actionGradient: string;
  /** 书法模式：三项同时检测结果 */
  calligraphyResult?: {
    posture: { isCorrect: boolean; feedback: string; score: number };
    grip: { isCorrect: boolean; feedback: string; score: number };
    distance: { isCorrect: boolean; feedback: string; score: number };
    allCorrect: boolean;
    overallScore: number;
  } | null;
  /** 书法模式：标准坐姿累计时间（秒） */
  correctTime?: number;
  /** 时间格式化函数 */
  formatTime?: (seconds: number) => string;
  /** 音频状态（用于调试显示） */
  audioStatus?: {
    speechSynthesisSupported: boolean;
    chineseVoiceAvailable: boolean;
    audioContextSupported: boolean;
    audioUnlocked: boolean;
    speechUnlocked: boolean;
  };
  /** 当前加载阶段 */
  loadStage?: LoadStage;
  onVideoRef?: (el: HTMLVideoElement | null) => void;
  onCanvasRef?: (el: HTMLCanvasElement | null) => void;
  onToggleCamera: () => void;
  onToggleVoice: () => void;
  onToggleSkeleton: () => void;
  onToggleSound: () => void;
  onFlipCamera: () => void;
  onSelectAction: (index: number) => void;
}

const CameraCanvas = forwardRef<CameraCanvasHandle, CameraCanvasProps>(
  function CameraCanvas(
    {
      module,
      currentAction,
      skeletonOn,
      cameraOn,
      voiceOn,
      soundOn,
      isMirrored,
      feedback,
      feedbackFlash = false,
      actions,
      currentActionIndex,
      actionGradient,
      calligraphyResult,
      correctTime = 0,
      formatTime,
      audioStatus,
      loadStage = 'idle',
      onVideoRef,
      onCanvasRef,
      onToggleCamera,
      onToggleVoice,
      onToggleSkeleton,
      onToggleSound,
      onFlipCamera,
      onSelectAction,
    },
    ref
  ) {
    const navigate = useNavigate();
    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const [isLandscape, setIsLandscape] = useState(false);

    useImperativeHandle(ref, () => ({
      video: videoRef.current,
      canvas: canvasRef.current,
    }));

    // callback ref 通知父组件
    useEffect(() => {
      onVideoRef?.(videoRef.current);
      return () => onVideoRef?.(null);
    }, [onVideoRef]);

    useEffect(() => {
      onCanvasRef?.(canvasRef.current);
      return () => onCanvasRef?.(null);
    }, [onCanvasRef]);

    // 计算 video 在 object-cover 模式下的实际显示区域
    const getVideoDisplayRect = useCallback(() => {
      const video = videoRef.current;
      const container = containerRef.current;
      if (!video || !container) return null;

      const containerW = container.clientWidth;
      const containerH = container.clientHeight;
      const videoW = video.videoWidth;
      const videoH = video.videoHeight;

      if (videoW === 0 || videoH === 0) return null;

      // object-cover: 取宽高比中较大的缩放比例
      const containerRatio = containerW / containerH;
      const videoRatio = videoW / videoH;

      let displayW: number;
      let displayH: number;
      let offsetX: number;
      let offsetY: number;

      if (videoRatio > containerRatio) {
        // 视频更宽 → 高度填满，宽度被裁剪
        displayH = containerH;
        displayW = containerH * videoRatio;
        offsetX = (containerW - displayW) / 2;
        offsetY = 0;
      } else {
        // 视频更高 → 宽度填满，高度被裁剪
        displayW = containerW;
        displayH = containerW / videoRatio;
        offsetX = 0;
        offsetY = (containerH - displayH) / 2;
      }

      return { displayW, displayH, offsetX, offsetY, containerW, containerH };
    }, []);

    // 绘制骨骼（精确坐标映射）
    const drawLandmarks = useCallback((landmarks: PoseLandmark[]) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const rect = getVideoDisplayRect();
      if (!rect) return;

      const { displayW, displayH, offsetX, offsetY, containerW, containerH } = rect;

      // 清空画布
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (!landmarks || landmarks.length === 0) return;

      // 根据画面尺寸自适应线条和点大小
      const baseSize = Math.min(containerW, containerH);
      const lineWidth = Math.max(2, baseSize * 0.008);
      const pointRadius = Math.max(3, baseSize * 0.012);

      // 坐标映射函数：landmark 归一化坐标 → canvas 像素坐标
      // landmark.x/y 是视频帧内的比例 (0-1)
      // 视频 object-cover 后有偏移，需要加上 offset
      const mapX = (x: number) => offsetX + x * displayW;
      const mapY = (y: number) => offsetY + y * displayH;

      // 绘制连接线
      ctx.lineWidth = lineWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      POSE_CONNECTIONS.forEach(([from, to, color]) => {
        const p1 = landmarks[from];
        const p2 = landmarks[to];
        if (!p1 || !p2) return;
        if ((p1.visibility ?? 1) < 0.3 || (p2.visibility ?? 1) < 0.3) return;

        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.moveTo(mapX(p1.x), mapY(p1.y));
        ctx.lineTo(mapX(p2.x), mapY(p2.y));
        ctx.stroke();
      });

      // 绘制关键点
      landmarks.forEach((point, i) => {
        if ((point.visibility ?? 1) < 0.3) return;
        const x = mapX(point.x);
        const y = mapY(point.y);

        // 裁剪边界检查
        if (x < -10 || x > containerW + 10 || y < -10 || y > containerH + 10) return;

        ctx.fillStyle = LANDMARK_COLOR[i % LANDMARK_COLOR.length];
        ctx.beginPath();
        ctx.arc(x, y, pointRadius, 0, Math.PI * 2);
        ctx.fill();
      });
    }, [getVideoDisplayRect]);

    // 暴露 drawLandmarks 给外部（通过 canvas ref 上的自定义属性）
    useEffect(() => {
      const canvas = canvasRef.current;
      if (canvas) {
        (canvas as any).__drawLandmarks = drawLandmarks;
      }
    }, [drawLandmarks]);

    // 同步 canvas 尺寸
    const resizeCanvas = useCallback(() => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;

      const rect = container.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;

      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    }, []);

    // 检测横竖屏
    const checkOrientation = useCallback(() => {
      const landscape = window.innerWidth > window.innerHeight;
      setIsLandscape(landscape);
    }, []);

    useEffect(() => {
      resizeCanvas();
      checkOrientation();

      const handleResize = () => {
        resizeCanvas();
        checkOrientation();
      };

      window.addEventListener('resize', handleResize);
      window.addEventListener('orientationchange', () => {
        setTimeout(resizeCanvas, 200);
        setTimeout(checkOrientation, 200);
      });

      const ro = new ResizeObserver(resizeCanvas);
      if (containerRef.current) {
        ro.observe(containerRef.current);
      }

      return () => {
        window.removeEventListener('resize', handleResize);
        window.removeEventListener('orientationchange', handleResize);
        ro.disconnect();
      };
    }, [resizeCanvas, checkOrientation]);

    const ToggleButton = ({
      active,
      icon: Icon,
      iconOff: IconOff,
      label,
      onClick,
      activeClass,
    }: {
      active: boolean;
      icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
      iconOff: React.ComponentType<{ className?: string; strokeWidth?: number }>;
      label: string;
      onClick: () => void;
      activeClass: string;
    }) => (
      <button
        onClick={onClick}
        className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1.5 rounded-xl transition-all duration-300 ${
          active ? 'bg-white/90 shadow-md' : 'bg-black/20 backdrop-blur-sm'
        }`}
        aria-label={label}
      >
        {active ? (
          <Icon className={`w-5 h-5 ${activeClass}`} strokeWidth={2.5} />
        ) : (
          <IconOff className="w-5 h-5 text-white/80" strokeWidth={2.5} />
        )}
        <span className={`text-[10px] font-black ${active ? 'text-foreground' : 'text-white/90'}`}>
          {label}
        </span>
      </button>
    );

    const isCalligraphyMode = module.mode === 'multi-detect';

    return (
      <div
        ref={containerRef}
        className="relative w-full h-[100dvh] overflow-hidden bg-slate-900"
      >
        {/* 真实视频画面 */}
        {cameraOn ? (
          <video
            ref={videoRef}
            className="absolute inset-0 w-full h-full object-cover"
            style={{ transform: isMirrored ? 'scaleX(-1)' : 'scaleX(1)' }}
            autoPlay
            muted
            playsInline
          />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-800">
            <div className="text-6xl mb-4">📷</div>
            <p className="text-lg font-black text-white/80">摄像头已关闭</p>
            <p className="text-sm font-bold text-white/60 mt-1">点击上方按钮开启</p>
          </div>
        )}

        {/* Canvas 骨骼层 — 精确坐标映射 */}
        <canvas
          ref={canvasRef}
          className={`absolute inset-0 pointer-events-none transition-opacity duration-300 ${
            skeletonOn && cameraOn ? 'opacity-100' : 'opacity-0'
          }`}
          style={{ transform: isMirrored ? 'scaleX(-1)' : 'scaleX(1)' }}
        />

        {/* ===== 顶部控制栏（半透明浮层） ===== */}
        <div className="absolute top-0 left-0 right-0 z-20 px-3 pt-3 pb-8 bg-gradient-to-b from-black/60 to-transparent">
          <div className="flex items-center justify-between gap-2">
            {/* 返回按钮 */}
            <button
              onClick={() => navigate('/')}
              className="shrink-0 w-10 h-10 rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center hover:bg-white/30 transition-colors"
              aria-label="返回首页"
            >
              <ArrowLeft className="w-5 h-5 text-white" strokeWidth={2.5} />
            </button>

            {/* 模块名称 */}
            <div className="flex-1 min-w-0 text-center">
              <div className="text-base md:text-lg font-black text-white truncate flex items-center justify-center gap-1.5 drop-shadow-md">
                <span>{module.emoji}</span>
                <span>{module.name}</span>
              </div>
            </div>

            {/* 控制按钮组 */}
            <div className="flex items-center gap-1 shrink-0">
              <ToggleButton
                active={cameraOn}
                icon={Camera}
                iconOff={CameraOff}
                label="摄像头"
                onClick={onToggleCamera}
                activeClass="text-sky-500"
              />
              <ToggleButton
                active={voiceOn}
                icon={VolumeIcon}
                iconOff={VolumeX}
                label="语音"
                onClick={onToggleVoice}
                activeClass="text-emerald-500"
              />
              <ToggleButton
                active={skeletonOn}
                icon={Eye}
                iconOff={EyeOff}
                label="骨骼线"
                onClick={onToggleSkeleton}
                activeClass="text-amber-500"
              />
              <ToggleButton
                active={soundOn}
                icon={Bell}
                iconOff={BellOff}
                label="提示音"
                onClick={onToggleSound}
                activeClass="text-pink-500"
              />
              <button
                onClick={onFlipCamera}
                className="flex flex-col items-center justify-center gap-0.5 px-2 py-1.5 rounded-xl bg-white/90 backdrop-blur-sm shadow-md hover:bg-white transition-colors"
                aria-label="翻转摄像头"
              >
                <RefreshCw className="w-5 h-5 text-primary" strokeWidth={2.5} />
                <span className="text-[10px] font-black text-foreground">翻转</span>
              </button>
            </div>
          </div>
        </div>

        {/* ===== 底部动作选择栏（书法模式不显示） ===== */}
        {!isCalligraphyMode && (
          <div className="absolute bottom-0 left-0 right-0 z-20 px-3 pb-4 pt-10 bg-gradient-to-t from-black/60 to-transparent">
            <div className="w-full overflow-x-auto pb-1 -mx-1 px-1 scrollbar-hide">
              <div className="flex gap-2 min-w-max justify-center">
                {actions.map((action, index) => {
                  const isActive = index === currentActionIndex;
                  return (
                    <motion.button
                      key={action.id}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => onSelectAction(index)}
                      className={`relative shrink-0 px-4 py-2 rounded-xl font-black text-sm transition-all duration-300 backdrop-blur-sm ${
                        isActive
                          ? 'text-white shadow-lg scale-105'
                          : 'bg-white/20 text-white shadow-md hover:bg-white/30'
                      }`}
                      style={isActive ? { background: actionGradient } : {}}
                    >
                      <span className="mr-1 opacity-80">{index + 1}.</span>
                      {action.name}
                      {isActive && (
                        <motion.div
                          layoutId="activeActionIndicator"
                          className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-white"
                        />
                      )}
                    </motion.button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ===== 书法模式：左侧三项状态卡片 ===== */}
        {isCalligraphyMode && calligraphyResult && (
          <div className="absolute left-3 top-20 z-10 flex flex-col gap-2 w-40">
            {/* 坐姿 */}
            <motion.div
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              className={`rounded-xl px-3 py-2 backdrop-blur-sm shadow-md ${
                calligraphyResult.posture.isCorrect
                  ? 'bg-emerald-500/90 text-white'
                  : 'bg-amber-500/90 text-white'
              }`}
            >
              <div className="flex items-center gap-1.5">
                {calligraphyResult.posture.isCorrect ? (
                  <CheckCircle className="w-4 h-4 shrink-0" strokeWidth={2.5} />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={2.5} />
                )}
                <span className="text-xs font-black truncate">
                  {calligraphyResult.posture.isCorrect ? '坐姿端正' : '请挺直腰背'}
                </span>
              </div>
              <div className="text-[10px] font-bold opacity-80 mt-0.5">
                {calligraphyResult.posture.score}分
              </div>
            </motion.div>

            {/* 握笔 */}
            <motion.div
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.05 }}
              className={`rounded-xl px-3 py-2 backdrop-blur-sm shadow-md ${
                calligraphyResult.grip.isCorrect
                  ? 'bg-emerald-500/90 text-white'
                  : 'bg-amber-500/90 text-white'
              }`}
            >
              <div className="flex items-center gap-1.5">
                {calligraphyResult.grip.isCorrect ? (
                  <CheckCircle className="w-4 h-4 shrink-0" strokeWidth={2.5} />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={2.5} />
                )}
                <span className="text-xs font-black truncate">
                  {calligraphyResult.grip.isCorrect ? '握笔正确' : '调整手臂角度'}
                </span>
              </div>
              <div className="text-[10px] font-bold opacity-80 mt-0.5">
                {calligraphyResult.grip.score}分
              </div>
            </motion.div>

            {/* 距离 */}
            <motion.div
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.1 }}
              className={`rounded-xl px-3 py-2 backdrop-blur-sm shadow-md ${
                calligraphyResult.distance.isCorrect
                  ? 'bg-emerald-500/90 text-white'
                  : 'bg-amber-500/90 text-white'
              }`}
            >
              <div className="flex items-center gap-1.5">
                {calligraphyResult.distance.isCorrect ? (
                  <CheckCircle className="w-4 h-4 shrink-0" strokeWidth={2.5} />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={2.5} />
                )}
                <span className="text-xs font-black truncate">
                  {calligraphyResult.distance.isCorrect ? '距离合适' : '胸口离桌一拳'}
                </span>
              </div>
              <div className="text-[10px] font-bold opacity-80 mt-0.5">
                {calligraphyResult.distance.score}分
              </div>
            </motion.div>

             {/* 综合得分 */}
            <motion.div
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.15 }}
              className={`rounded-xl px-3 py-2 backdrop-blur-sm shadow-md ${
                calligraphyResult.allCorrect
                  ? 'bg-gradient-to-r from-emerald-500 to-sky-500 text-white'
                  : 'bg-white/90 text-foreground'
              }`}
            >
              <div className="text-[10px] font-bold opacity-70">综合得分</div>
              <div className="text-xl font-black">
                {calligraphyResult.overallScore}分
              </div>
              <div className="text-[10px] font-bold mt-0.5">
                {calligraphyResult.allCorrect ? '✨ 坐姿标准！' : '继续加油~'}
              </div>
            </motion.div>

            {/* 累计计时 */}
            <motion.div
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.2 }}
              className={`rounded-xl px-3 py-2 backdrop-blur-sm shadow-md ${
                calligraphyResult.allCorrect
                  ? 'bg-gradient-to-r from-amber-400 to-orange-400 text-white'
                  : 'bg-white/90 text-foreground'
              }`}
            >
              <div className="flex items-center gap-1.5">
                <Timer className="w-4 h-4 shrink-0" strokeWidth={2.5} />
                <span className="text-[10px] font-bold opacity-80">标准坐姿累计</span>
              </div>
              <div className="text-2xl font-black mt-0.5 tabular-nums tracking-tight">
                {formatTime ? formatTime(correctTime) : '00:00'}
              </div>
              <div className="text-[10px] font-bold mt-0.5 opacity-90">
                {correctTime >= 60
                  ? `已坚持 ${Math.floor(correctTime / 60)} 分钟，真棒！`
                  : correctTime > 0
                    ? '继续保持哦~'
                    : '调整好坐姿开始计时'}
              </div>
            </motion.div>
          </div>
        )}

        {/* ===== 非书法模式：左下角当前动作 ===== */}
        {!isCalligraphyMode && (
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className={`absolute z-10 bg-white/90 backdrop-blur-sm rounded-2xl px-3 py-2 md:px-4 md:py-3 shadow-lg ${
              isLandscape
                ? 'left-4 top-1/2 -translate-y-1/2'
                : 'left-3 top-20 md:left-4 md:top-24'
            }`}
          >
            <div className="text-xs font-black text-muted-foreground">当前动作</div>
            <div className="text-base md:text-lg font-black text-foreground">
              {currentAction.name}
            </div>
            <div className="flex items-center gap-2 mt-1">
              <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden min-w-[80px]">
                <motion.div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-sky-400"
                  initial={{ width: 0 }}
                  animate={{ width: `${feedback.score}%` }}
                  transition={{ duration: 0.5 }}
                />
              </div>
              <span className="text-sm font-black text-emerald-600">
                {feedback.score}%
              </span>
            </div>
          </motion.div>
        )}

        {/* ===== 右下角实时反馈 ===== */}
        <AnimatePresence>
          {cameraOn && !isCalligraphyMode && (
            <motion.div
              key={feedback.message}
              initial={{ opacity: 0, scale: 0.8, x: 10 }}
              animate={{ opacity: 1, scale: 1, x: 0 }}
              exit={{ opacity: 0, scale: 0.8, x: 10 }}
              transition={{ duration: 0.3, type: 'spring' }}
              className={`absolute z-10 rounded-2xl px-3 py-2 md:px-4 md:py-3 shadow-lg max-w-[55%] transition-transform duration-150 ${
                feedbackFlash ? 'scale-110' : 'scale-100'
              } ${
                isLandscape
                  ? 'right-4 top-1/2 -translate-y-1/2'
                  : 'right-3 top-20 md:right-4 md:top-24'
              } ${
                feedback.type === 'success'
                  ? 'bg-emerald-500 text-white'
                  : feedback.type === 'error'
                    ? 'bg-rose-500 text-white'
                    : 'bg-amber-500 text-white'
              }`}
            >
              <div className="flex items-center gap-2">
                {feedback.type === 'success' ? (
                  <CheckCircle className="w-4 h-4 shrink-0" strokeWidth={2.5} />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={2.5} />
                )}
                <span className="text-sm md:text-base font-black">
                  {feedback.message}
                </span>
                <Volume2 className="w-4 h-4 shrink-0 opacity-80" strokeWidth={2.5} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 镜像标识（可点击翻转） */}
        {false && cameraOn && isMirrored && (
          <button
            onClick={onFlipCamera}
            className="absolute top-16 left-1/2 -translate-x-1/2 z-10 bg-black/40 text-white text-xs font-bold px-3 py-1 rounded-full backdrop-blur-sm hover:bg-black/60 transition-colors flex items-center gap-1"
            aria-label="点击翻转摄像头"
          >
            <RefreshCw className="w-3 h-3" strokeWidth={2.5} />
            镜像（点击翻转）
          </button>
        )}
      </div>
    );
  }
);

export default CameraCanvas;
