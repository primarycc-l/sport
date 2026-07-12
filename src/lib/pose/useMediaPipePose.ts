import { useEffect, useRef, useState, useCallback } from 'react';
import { logger } from '@lark-apaas/client-toolkit-lite';
import { POSE_CONNECTIONS, LANDMARK_COLOR } from './landmarks';
import type { PoseLandmark } from './actionCheckers';

// MediaPipe Pose 全局类型声明
declare global {
  interface Window {
    Pose: any;
  }
}

const POSE_SCRIPT_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/pose/pose.js';

export type LoadStage = 'idle' | 'camera' | 'model' | 'init' | 'ready';

interface UseMediaPipePoseProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  enabled: boolean;
  skeletonOn: boolean;
  facingMode: 'user' | 'environment';
  /** 视频是否已就绪（外部传入，确保摄像头先启动） */
  videoReady?: boolean;
  onResults?: (landmarks: PoseLandmark[]) => void;
  onProgress?: (progress: number) => void;
  /** 加载阶段变化回调 */
  onStageChange?: (stage: LoadStage) => void;
  onLoaded?: () => void;
  onError?: (error: Error) => void;
}

interface UseMediaPipePoseReturn {
  isLoading: boolean;
  loadProgress: number;
  isReady: boolean;
  error: string | null;
  loadStage: LoadStage;
}

// 全局单例：Pose 实例全局唯一，避免重复创建
let globalPose: any = null;
let globalPoseLoading = false;
let globalPoseLoaded = false;
let globalPoseError: Error | null = null;
const globalPoseCallbacks: Set<(landmarks: PoseLandmark[]) => void> = new Set();

/**
 * MediaPipe Pose 集成 Hook（全局单例模式）
 *
 * 核心设计：
 * 1. Pose 实例全局唯一，只创建一次
 * 2. onResults 用 Set 管理多个回调，hook 挂载/卸载时增删
 * 3. 检测循环 10fps（100ms 间隔），上一帧处理完才发下一帧
 * 4. 资源清理：组件卸载只移除回调，不销毁全局 Pose（其他 hook 可能还在用）
 * 5. 页面隐藏时暂停检测，不销毁实例
 */
export function useMediaPipePose({
  videoRef,
  canvasRef,
  enabled,
  skeletonOn,
  facingMode,
  videoReady = false,
  onResults,
  onProgress,
  onStageChange,
  onLoaded,
  onError,
}: UseMediaPipePoseProps): UseMediaPipePoseReturn {
  const [isLoading, setIsLoading] = useState(true);
  const [loadProgress, setLoadProgress] = useState(0);
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadStage, setLoadStage] = useState<LoadStage>('idle');

  const lastResultsRef = useRef<PoseLandmark[] | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const isProcessingRef = useRef(false);
  const mountedRef = useRef(true);
  const FRAME_INTERVAL = 100; // 10fps，移动端稳定优先

  // 加载脚本 + 创建全局 Pose 实例（单例）
  const loadGlobalPose = useCallback(async (): Promise<void> => {
    // 已经加载完成
    if (globalPoseLoaded && globalPose) {
      return;
    }
    // 正在加载中，等待完成
    if (globalPoseLoading) {
      return new Promise((resolve, reject) => {
        const check = setInterval(() => {
          if (globalPoseLoaded) {
            clearInterval(check);
            resolve();
          } else if (globalPoseError) {
            clearInterval(check);
            reject(globalPoseError);
          }
        }, 100);
        // 15 秒超时
        setTimeout(() => {
          clearInterval(check);
          if (!globalPoseLoaded) {
            reject(new Error('模型加载超时'));
          }
        }, 15000);
      });
    }

    globalPoseLoading = true;
    logger.info('[Pose] 开始加载 MediaPipe 脚本');

    try {
      // 加载脚本
      await new Promise<void>((resolve, reject) => {
        const existing = document.querySelector(`script[src="${POSE_SCRIPT_URL}"]`);
        if (existing) {
          if ((window as any).Pose) {
            resolve();
            return;
          }
          existing.addEventListener('load', () => resolve());
          existing.addEventListener('error', () => reject(new Error('脚本加载失败')));
          return;
        }
        const script = document.createElement('script');
        script.src = POSE_SCRIPT_URL;
        script.crossOrigin = 'anonymous';
        script.onload = () => resolve();
        script.onerror = () => reject(new Error(`脚本加载失败: ${POSE_SCRIPT_URL}`));
        document.head.appendChild(script);
      });

      if (!window.Pose) {
        throw new Error('Pose 类未找到，请检查网络连接');
      }

      // 创建全局 Pose 实例
      const pose = new window.Pose({
        locateFile: (file: string) =>
          `https://cdn.jsdelivr.net/npm/@mediapipe/pose/${file}`,
      });

      pose.setOptions({
        modelComplexity: 0, // 0 = lite 模型，移动端更快
        smoothLandmarks: true,
        enableSegmentation: false,
        smoothSegmentation: false,
        minDetectionConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });

      // 全局 onResults：分发给所有注册的回调
      pose.onResults((results: any) => {
        if (!results.poseLandmarks) return;

        const landmarks = results.poseLandmarks as PoseLandmark[];

        // 通知所有回调
        globalPoseCallbacks.forEach((cb) => {
          try {
            cb(landmarks);
          } catch (e) {
            logger.error('[Pose] callback error:', String(e));
          }
        });
      });

      globalPose = pose;
      globalPoseLoaded = true;
      globalPoseLoading = false;
      logger.info('[Pose] 全局 Pose 实例创建完成');
    } catch (err: any) {
      globalPoseError = err;
      globalPoseLoading = false;
      logger.error('[Pose] 加载失败:', String(err));
      throw err;
    }
  }, []);

  // 发送单帧（节流：上一帧处理完才发下一帧）
  const sendFrame = useCallback(async () => {
    if (!globalPose || isProcessingRef.current) return;
    const video = videoRef.current;
    if (!video || video.readyState < 2 || !video.videoWidth) return;

    isProcessingRef.current = true;
    try {
      await globalPose.send({ image: video });
    } catch (e) {
      // 静默处理帧错误
    } finally {
      isProcessingRef.current = false;
    }
  }, [videoRef]);

  // 启动/停止检测循环
  const startDetectionLoop = useCallback(() => {
    if (intervalRef.current) return;
    logger.info('[Pose] 启动检测循环');
    intervalRef.current = setInterval(sendFrame, FRAME_INTERVAL);
  }, [sendFrame]);

  const stopDetectionLoop = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
      logger.info('[Pose] 停止检测循环');
    }
  }, []);

  // 主生命周期
  useEffect(() => {
    mountedRef.current = true;

    if (!enabled) {
      setIsLoading(false);
      setLoadStage('idle');
      return;
    }

    // 视频未就绪时不加载模型，等待摄像头先启动
    // 确保严格顺序：摄像头 → 模型 → 检测循环
    if (!videoReady) {
      setLoadStage('camera');
      setLoadProgress(10);
      return;
    }

    let progressInterval: ReturnType<typeof setInterval> | null = null;
    let timeoutTimer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    // 30 秒总超时保护
    timeoutTimer = setTimeout(() => {
      if (!cancelled && !globalPoseLoaded) {
        const err = new Error('模型加载超时（30秒），请检查网络后重试');
        setError(err.message);
        setIsLoading(false);
        onError?.(err);
        if (progressInterval) clearInterval(progressInterval);
      }
    }, 30000);

    // 阶段1：开始加载模型
    setLoadStage('model');
    setLoadProgress((prev) => Math.max(prev, 20));

    // 模拟进度：20% → 60% 是模型加载阶段
    let currentProgress = 20;
    progressInterval = setInterval(() => {
      currentProgress += Math.random() * 4 + 1.5;
      if (currentProgress >= 60) {
        currentProgress = 60;
      }
      setLoadProgress(currentProgress);
    }, 200);

    // 加载 Pose
    loadGlobalPose()
      .then(() => {
        if (cancelled || !mountedRef.current) return;

        // 阶段2：初始化骨骼检测
        setLoadStage('init');
        setLoadProgress(80);

        // 等 video ready 后启动检测循环
        const startWhenReady = () => {
          if (cancelled || !mountedRef.current) return;

          const video = videoRef.current;
          if (video && video.readyState >= 2 && video.videoWidth > 0) {
            startDetectionLoop();
            finishLoad();
          } else if (video) {
            video.addEventListener(
              'loadeddata',
              () => {
                if (cancelled || !mountedRef.current) return;
                startDetectionLoop();
                finishLoad();
              },
              { once: true }
            );
          } else {
            // video 还没挂载，轮询
            let tries = 0;
            const check = setInterval(() => {
              tries++;
              const v = videoRef.current;
              if (v && v.readyState >= 2 && v.videoWidth > 0) {
                clearInterval(check);
                if (cancelled || !mountedRef.current) return;
                startDetectionLoop();
                finishLoad();
              } else if (v) {
                clearInterval(check);
                v.addEventListener(
                  'loadeddata',
                  () => {
                    if (cancelled || !mountedRef.current) return;
                    startDetectionLoop();
                    finishLoad();
                  },
                  { once: true }
                );
              } else if (tries > 100) {
                clearInterval(check); // 10 秒超时
                const err = new Error('视频初始化超时，请刷新页面重试');
                setError(err.message);
                setIsLoading(false);
                onError?.(err);
              }
            }, 100);
          }
        };

        const finishLoad = () => {
          if (cancelled || !mountedRef.current) return;
          if (progressInterval) clearInterval(progressInterval);
          if (timeoutTimer) clearTimeout(timeoutTimer);

          setLoadProgress(100);
          setIsReady(true);
          setLoadStage('ready');

          setTimeout(() => {
            if (cancelled || !mountedRef.current) return;
            setIsLoading(false);
            onLoaded?.();
          }, 300);
        };

        startWhenReady();
      })
      .catch((err: Error) => {
        if (cancelled || !mountedRef.current) return;
        if (progressInterval) clearInterval(progressInterval);
        if (timeoutTimer) clearTimeout(timeoutTimer);
        setError(err.message || '模型加载失败');
        setIsLoading(false);
        onError?.(err);
      });

    return () => {
      cancelled = true;
      mountedRef.current = false;
      if (progressInterval) clearInterval(progressInterval);
      if (timeoutTimer) clearTimeout(timeoutTimer);
      stopDetectionLoop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, videoReady]);

  // 用 ref 存最新的 onResults，避免闭包陈旧
  const onResultsRef = useRef(onResults);
  useEffect(() => {
    onResultsRef.current = onResults;
  }, [onResults]);

  // 注册 onResults 回调（用稳定的包装函数）
  useEffect(() => {
    if (!enabled || !globalPoseLoaded) return;

    const wrapper = (landmarks: PoseLandmark[]) => {
      onResultsRef.current?.(landmarks);
    };

    globalPoseCallbacks.add(wrapper);
    return () => {
      globalPoseCallbacks.delete(wrapper);
    };
  }, [enabled]);

  // 加载阶段变化时通知外部
  useEffect(() => {
    onStageChange?.(loadStage);
  }, [loadStage, onStageChange]);

  // 进度变化时通知外部
  useEffect(() => {
    onProgress?.(loadProgress);
  }, [loadProgress, onProgress]);

  // 页面可见性：隐藏时暂停检测循环
  useEffect(() => {
    if (!enabled || !isReady) return;

    const handleVisibility = () => {
      if (document.hidden) {
        logger.info('[Pose] 页面隐藏，暂停检测');
        stopDetectionLoop();
      } else {
        logger.info('[Pose] 页面恢复，继续检测');
        startDetectionLoop();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [enabled, isReady, startDetectionLoop, stopDetectionLoop]);

  // facingMode 变化时：不重建 Pose，只重绘（镜像由 CSS 处理）
  useEffect(() => {
    // facingMode 变化不需要重建 Pose 实例，镜像由 CSS transform 处理
    // 这里仅作为占位，确保依赖清晰
  }, [facingMode]);

  return { isLoading, loadProgress, isReady, error, loadStage };
}

/**
 * 在 Canvas 上绘制骨骼关键点和连接线
 */
function drawLandmarks(landmarks: PoseLandmark[] | null, canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d');
  if (!ctx || !landmarks) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  if (!landmarks || landmarks.length === 0) return;

  // 绘制连接线
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  POSE_CONNECTIONS.forEach(([from, to, color]) => {
    const p1 = landmarks[from];
    const p2 = landmarks[to];
    if (!p1 || !p2) return;
    if ((p1.visibility ?? 1) < 0.3 || (p2.visibility ?? 1) < 0.3) return;

    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(p1.x * w, p1.y * h);
    ctx.lineTo(p2.x * w, p2.y * h);
    ctx.stroke();
  });

  // 绘制关键点
  landmarks.forEach((point, i) => {
    if ((point.visibility ?? 1) < 0.3) return;
    const x = point.x * w;
    const y = point.y * h;

    ctx.fillStyle = LANDMARK_COLOR[i % LANDMARK_COLOR.length];
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fill();
  });
}
