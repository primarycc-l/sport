import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { scopedStorage, logger } from '@lark-apaas/client-toolkit-lite';
import { toast } from 'sonner';
import { MOCK_MODULES } from '@/data/module';
import { useCamera } from '@/lib/pose/useCamera';
import { useMediaPipePose } from '@/lib/pose/useMediaPipePose';
import {
  ACTION_CHECKERS,
  checkCalligraphyAll,
  type PoseLandmark,
  type CalligraphyMultiResult,
} from '@/lib/pose/actionCheckers';
import { useAudioUnlock } from '@/hooks/useAudioUnlock';
import type { LoadStage } from '@/lib/pose/useMediaPipePose';
import LoadingOverlay from './components/LoadingOverlay';
import CameraCanvas from './components/CameraCanvas';
import ErrorDialog from './components/ErrorDialog';

const STORAGE_KEYS = {
  CAMERA: 'pose_camera_on',
  VOICE: 'pose_voice_on',
  SKELETON: 'pose_skeleton_show',
  SOUND: 'pose_sound_on',
} as const;

type FeedbackType = 'success' | 'warning' | 'error';

export default function DetectPage() {
  const { moduleId } = useParams<{ moduleId: string }>();
  const navigate = useNavigate();

  const module = useMemo(
    () => MOCK_MODULES.find((m) => m.id === moduleId) ?? MOCK_MODULES[0],
    [moduleId]
  );

  const isCalligraphyMode = module.mode === 'multi-detect';

  // 音频统一管理
  const { unlockAudio, speak, playDing, stopSpeak, status: audioStatus } = useAudioUnlock();

  // 开关状态
  const [cameraOn, setCameraOn] = useState(() => {
    const saved = scopedStorage.getItem(STORAGE_KEYS.CAMERA);
    return saved !== 'false';
  });
  const [voiceOn, setVoiceOn] = useState(() => {
    const saved = scopedStorage.getItem(STORAGE_KEYS.VOICE);
    return saved !== 'false';
  });
  const [skeletonOn, setSkeletonOn] = useState(() => {
    const saved = scopedStorage.getItem(STORAGE_KEYS.SKELETON);
    return saved !== 'false';
  });
  const [soundOn, setSoundOn] = useState(() => {
    const saved = scopedStorage.getItem(STORAGE_KEYS.SOUND);
    return saved !== 'false';
  });

  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const isMirrored = facingMode === 'user';
  const [videoReady, setVideoReady] = useState(false);

  const [loadStage, setLoadStage] = useState<LoadStage>('idle');
  const [isLoading, setIsLoading] = useState(true);
  const [loadProgress, setLoadProgress] = useState(0);
  const [currentActionIndex, setCurrentActionIndex] = useState(0);

  const [feedback, setFeedback] = useState<{
    type: FeedbackType;
    message: string;
    score: number;
  }>({
    type: 'warning',
    message: '请站到摄像头前，让全身出现在画面中',
    score: 0,
  });

  // 书法三项检测结果
  const [calligraphyResult, setCalligraphyResult] = useState<CalligraphyMultiResult | null>(null);

  // 提示框闪烁效果（提示音可视化反馈）
  const [feedbackFlash, setFeedbackFlash] = useState(false);

  // 错误弹窗
  const [errorInfo, setErrorInfo] = useState<{ type: string; message: string } | null>(null);

  // DOM 元素引用
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const handleVideoRef = useCallback((el: HTMLVideoElement | null) => {
    videoRef.current = el;
  }, []);

  const handleCanvasRef = useCallback((el: HTMLCanvasElement | null) => {
    canvasRef.current = el;
  }, []);

  // 语音播报节流
  const lastSpeakTimeRef = useRef(0);
  const lastMessageRef = useRef('');
  const lastCorrectSpeakTimeRef = useRef(0);
  const wasCorrectRef = useRef(false); // 上一帧是否正确（上升沿检测）

  // 书法坐姿累计计时
  const [correctTime, setCorrectTime] = useState(0);
  const correctTimeRef = useRef(0);
  const correctTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // 语音播报（带频率控制）
  const speakThrottled = useCallback(
    (text: string, force = false) => {
      if (!voiceOn) return;
      if (!text || text.trim().length === 0) return;

      const now = Date.now();
      // 强制播报不受间隔限制
      if (!force) {
        if (now - lastSpeakTimeRef.current < 3000) return;
        if (text === lastMessageRef.current && now - lastSpeakTimeRef.current < 5000) return;
      }

      const cleanText = text.replace(/[✅⚠️✨]/g, '').trim();
      const ok = speak(cleanText);
      if (ok) {
        lastSpeakTimeRef.current = now;
        lastMessageRef.current = text;
      }
    },
    [voiceOn, speak]
  );

  // 播放提示音 + 闪烁反馈
  const triggerDing = useCallback(() => {
    if (!soundOn) return;
    const ok = playDing();
    if (ok) {
      // 可视化反馈：提示框闪一下
      setFeedbackFlash(true);
      setTimeout(() => setFeedbackFlash(false), 300);
    }
  }, [soundOn, playDing]);

  // 摄像头管理
  const { isStreaming, errorType: cameraErrorType, retry } = useCamera({
    videoRef,
    enabled: cameraOn,
    facingMode,
    onStreamReady: () => {
      setVideoReady(true);
      logger.info('[检测页] 摄像头流就绪');
    },
    onError: (type, msg) => {
      setErrorInfo({ type, message: msg });
      setIsLoading(false);
    },
  });

  // MediaPipe Pose 管理
  const { error: poseError, loadStage: poseLoadStage } = useMediaPipePose({
    videoRef,
    canvasRef,
    enabled: cameraOn && isStreaming,
    skeletonOn,
    facingMode,
    videoReady,
    onProgress: (progress) => {
      setLoadProgress(progress);
    },
    onStageChange: (stage) => {
      setLoadStage(stage);
    },
    onLoaded: () => {
      setLoadProgress(100);
      setTimeout(() => {
        setIsLoading(false);
        logger.info('AI 模型加载完成');
        toast.success('加载完成，开始检测吧！', { duration: 1500 });
        // 加载完成后播报
        if (!isCalligraphyMode) {
          const action = module.actions[currentActionIndex];
          if (action) {
            setTimeout(() => speakThrottled(`开始检测${action.name}`, true), 500);
          }
        } else {
          setTimeout(() => speakThrottled('开始书法坐姿检测', true), 500);
        }
      }, 300);
    },
    onResults: (landmarks: PoseLandmark[]) => {
      handlePoseResults(landmarks);
    },
    onError: (err) => {
      setErrorInfo({ type: 'ModelError', message: err.message || '模型加载失败' });
      setIsLoading(false);
    },
  });

  // 摄像头启动后更新加载进度
  useEffect(() => {
    if (isStreaming) {
      setLoadProgress((prev) => Math.max(prev, 20));
      setLoadStage('camera');
    }
    if (cameraErrorType) {
      setIsLoading(false);
    }
  }, [isStreaming, cameraErrorType]);

  // 处理姿态识别结果
  const handlePoseResults = useCallback(
    (landmarks: PoseLandmark[]) => {
      if (isLoading) return;

      try {
        // 绘制骨骼（精确坐标映射）
        if (skeletonOn && canvasRef.current) {
          const draw = (canvasRef.current as any).__drawLandmarks;
          if (typeof draw === 'function') {
            draw(landmarks);
          }
        }

        if (isCalligraphyMode) {
          // 书法模式：同时检测三项
          const result = checkCalligraphyAll(landmarks);
          setCalligraphyResult(result);

          setFeedback({
            type: result.allCorrect ? 'success' : 'warning',
            message: result.allCorrect ? '✅ 坐姿标准！继续保持' : '⚠️ 调整姿势',
            score: result.overallScore,
          });

          // 上升沿：错误→正确 播放提示音
          if (result.allCorrect && !wasCorrectRef.current) {
            triggerDing();
          }
          wasCorrectRef.current = result.allCorrect;

          // 累计计时
          if (result.allCorrect) {
            if (!correctTimerRef.current) {
              correctTimerRef.current = setInterval(() => {
                correctTimeRef.current += 1;
                setCorrectTime(correctTimeRef.current);
              }, 1000);
            }
          } else {
            if (correctTimerRef.current) {
              clearInterval(correctTimerRef.current);
              correctTimerRef.current = null;
            }
          }

          // 语音播报
          if (voiceOn) {
            const now = Date.now();
            if (result.allCorrect) {
              if (now - lastCorrectSpeakTimeRef.current > 8000) {
                speakThrottled('很棒，继续保持', true);
                lastCorrectSpeakTimeRef.current = now;
              }
            } else {
              let errorMsg = '';
              if (!result.posture.isCorrect) {
                errorMsg = result.posture.feedback;
              } else if (!result.grip.isCorrect) {
                errorMsg = result.grip.feedback;
              } else if (!result.distance.isCorrect) {
                errorMsg = result.distance.feedback;
              }
              if (errorMsg) speakThrottled(errorMsg);
            }
          }
        } else {
          // 普通模式：单项检测
          const currentAction = module.actions[currentActionIndex];
          if (!currentAction) return;

          const checker = ACTION_CHECKERS[currentAction.id];
          if (!checker) return;

          const result = checker(landmarks);

          setFeedback({
            type: result.isCorrect ? 'success' : 'warning',
            message: result.feedback,
            score: result.score,
          });

          // 上升沿：错误→正确 播放提示音
          if (result.isCorrect && !wasCorrectRef.current) {
            triggerDing();
          }
          wasCorrectRef.current = result.isCorrect;

          // 语音播报
          if (voiceOn) {
            const now = Date.now();
            if (result.isCorrect) {
              if (now - lastCorrectSpeakTimeRef.current > 6000) {
                speakThrottled('很棒，继续保持');
                lastCorrectSpeakTimeRef.current = now;
              }
            } else {
              speakThrottled(result.feedback);
            }
          }
        }
      } catch (e) {
        logger.error('动作判断出错:', String(e));
      }
    },
    [
      isLoading,
      isCalligraphyMode,
      module.actions,
      currentActionIndex,
      voiceOn,
      speakThrottled,
      skeletonOn,
      triggerDing,
    ]
  );

  // 保存开关状态
  useEffect(() => {
    scopedStorage.setItem(STORAGE_KEYS.CAMERA, String(cameraOn));
  }, [cameraOn]);
  useEffect(() => {
    scopedStorage.setItem(STORAGE_KEYS.VOICE, String(voiceOn));
  }, [voiceOn]);
  useEffect(() => {
    scopedStorage.setItem(STORAGE_KEYS.SKELETON, String(skeletonOn));
  }, [skeletonOn]);
  useEffect(() => {
    scopedStorage.setItem(STORAGE_KEYS.SOUND, String(soundOn));
  }, [soundOn]);

  // 切换动作时播报
  useEffect(() => {
    if (isLoading || isCalligraphyMode) return;
    const action = module.actions[currentActionIndex];
    if (action && voiceOn) {
      speakThrottled(`切换到${action.name}`, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentActionIndex]);

  // 切换摄像头前后
  const handleFlipCamera = () => {
    unlockAudio();
    setFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'));
    toast.info(facingMode === 'user' ? '切换到后置摄像头' : '切换到前置摄像头');
  };

  // 切换摄像头开关
  const handleToggleCamera = () => {
    unlockAudio();
    setCameraOn((v) => {
      const next = !v;
      if (!next) stopSpeak();
      return next;
    });
  };

  // 切换语音开关
  const handleToggleVoice = () => {
    unlockAudio();
    setVoiceOn((v) => {
      const next = !v;
      if (next) {
        setTimeout(() => speakThrottled('语音已开启', true), 80);
      } else {
        stopSpeak();
      }
      return next;
    });
  };

  // 切换提示音开关
  const handleToggleSound = () => {
    unlockAudio();
    setSoundOn((v) => {
      const next = !v;
      if (next) {
        // 开启时播一声作为反馈
        setTimeout(() => triggerDing(), 50);
      }
      return next;
    });
  };

  // 切换骨骼线
  const handleToggleSkeleton = () => {
    unlockAudio();
    setSkeletonOn((v) => !v);
  };

  // 选择动作
  const handleSelectAction = (index: number) => {
    unlockAudio();
    setCurrentActionIndex(index);
    wasCorrectRef.current = false; // 切换动作重置上升沿状态
  };

  // 重试
  const handleRetry = () => {
    setErrorInfo(null);
    setIsLoading(true);
    setLoadProgress(0);
    retry();
  };

  // 页面卸载时清理
  useEffect(() => {
    return () => {
      stopSpeak();
      if (correctTimerRef.current) {
        clearInterval(correctTimerRef.current);
        correctTimerRef.current = null;
      }
    };
  }, [stopSpeak]);

  // 模型加载错误
  useEffect(() => {
    if (poseError && !isLoading) {
      setErrorInfo({ type: 'ModelError', message: poseError });
    }
  }, [poseError, isLoading]);

  const currentAction = module.actions[currentActionIndex] ?? module.actions[0];

  // 格式化时间
  const formatTime = (seconds: number): string => {
    if (seconds >= 3600) {
      const h = Math.floor(seconds / 3600);
      const m = Math.floor((seconds % 3600) / 60);
      const s = seconds % 60;
      return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    }
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div
      className="fixed inset-0 w-full h-full bg-slate-900 overflow-hidden"
      onClick={unlockAudio}
    >
      {/* 主画面 */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.4 }}
        className="relative w-full h-full"
      >
        <CameraCanvas
          module={module}
          currentAction={currentAction}
          skeletonOn={skeletonOn}
          cameraOn={cameraOn}
          voiceOn={voiceOn}
          soundOn={soundOn}
          isMirrored={isMirrored}
          feedback={feedback}
          feedbackFlash={feedbackFlash}
          actions={module.actions}
          currentActionIndex={currentActionIndex}
          actionGradient={module.gradient}
          calligraphyResult={calligraphyResult}
          correctTime={correctTime}
          formatTime={formatTime}
          audioStatus={audioStatus}
          onVideoRef={handleVideoRef}
          onCanvasRef={handleCanvasRef}
          onToggleCamera={handleToggleCamera}
          onToggleVoice={handleToggleVoice}
          onToggleSkeleton={handleToggleSkeleton}
          onToggleSound={handleToggleSound}
          onFlipCamera={handleFlipCamera}
          loadStage={loadStage}
          onSelectAction={handleSelectAction}
        />

        {/* 加载遮罩 */}
        <AnimatePresence>
          {isLoading && (
            <LoadingOverlay progress={loadProgress} stage={loadStage} />
          )}
        </AnimatePresence>
      </motion.div>

      {/* 错误弹窗 */}
      <ErrorDialog
        open={!!errorInfo}
        errorType={errorInfo?.type || ''}
        message={errorInfo?.message || ''}
        onRetry={handleRetry}
        onClose={() => setErrorInfo(null)}
      />
    </div>
  );
}
