import { useEffect, useRef, useState, useCallback } from 'react';
import { logger } from '@lark-apaas/client-toolkit-lite';

type FacingMode = 'user' | 'environment';
type CameraErrorType = 'NotAllowedError' | 'NotFoundError' | 'NotReadableError' | 'OtherError' | null;

interface UseCameraProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  enabled: boolean;
  facingMode: FacingMode;
  onError?: (type: CameraErrorType, message: string) => void;
  onStreamReady?: () => void;
}

interface UseCameraReturn {
  isStreaming: boolean;
  errorType: CameraErrorType;
  errorMessage: string;
  retry: () => void;
  stopCamera: () => void;
}

// 全局单例：确保整个应用只有一个摄像头流实例
let globalStream: MediaStream | null = null;
let globalFacingMode: FacingMode | null = null;
let globalRefCount = 0;

/**
 * 摄像头管理 Hook（全局单例模式）
 *
 * 核心设计：
 * 1. 全局唯一 stream 实例，禁止重复 getUserMedia
 * 2. 启动前检查：已有 active stream 且 facingMode 相同 → 直接复用
 * 3. 切换摄像头严格顺序：stop旧tracks → 清空引用 → 延迟100ms → 请求新stream
 * 4. 引用计数：多个 hook 实例共享同一 stream，最后一个卸载时才真正关闭
 * 5. isStarting 锁：防止并发启动
 */
export function useCamera({
  videoRef,
  enabled,
  facingMode,
  onError,
  onStreamReady,
}: UseCameraProps): UseCameraReturn {
  const [isStreaming, setIsStreaming] = useState(false);
  const [errorType, setErrorType] = useState<CameraErrorType>(null);
  const [errorMessage, setErrorMessage] = useState('');

  const devicesRef = useRef<MediaDeviceInfo[]>([]);
  const hasErrorRef = useRef(false);
  const isStartingRef = useRef(false); // 启动锁，防止并发
  const mountedRef = useRef(true);

  // 检测是否 iOS
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);

  // 停止并清理全局 stream（仅当引用计数为 0 时真正关闭）
  const releaseGlobalStream = useCallback(() => {
    globalRefCount = Math.max(0, globalRefCount - 1);
    logger.info(`[Camera] releaseGlobalStream: refCount=${globalRefCount}`);

    if (globalRefCount === 0 && globalStream) {
      logger.info('[Camera] 最后一个引用释放，真正关闭摄像头');
      globalStream.getTracks().forEach((track) => {
        track.stop();
        logger.info(`[Camera] track stopped: ${track.kind} ${track.label}`);
      });
      globalStream = null;
      globalFacingMode = null;
    }
  }, []);

  // 请求新的摄像头流（内部函数，不做重复检查）
  const requestStream = useCallback(
    async (mode: FacingMode): Promise<MediaStream> => {
      logger.info(`[Camera] requestStream: facingMode=${mode}`);

      let constraints: MediaStreamConstraints;

      if (isIOS && devicesRef.current.length > 0) {
        const videoDevices = devicesRef.current.filter((d) => d.kind === 'videoinput');
        const deviceIndex = mode === 'user' ? 0 : Math.min(1, videoDevices.length - 1);
        const deviceId = videoDevices[deviceIndex]?.deviceId;

        constraints = {
          video: deviceId
            ? { deviceId: { exact: deviceId }, width: { ideal: 640 }, height: { ideal: 480 } }
            : { facingMode: mode, width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        };
      } else {
        constraints = {
          video: {
            facingMode: mode,
            width: { ideal: 640 },
            height: { ideal: 480 },
          },
          audio: false,
        };
      }

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      logger.info(`[Camera] getUserMedia success: tracks=${stream.getVideoTracks().length}`);
      return stream;
    },
    [isIOS]
  );

  // 枚举设备
  const enumerateDevices = useCallback(async () => {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      devicesRef.current = devices;
    } catch (e) {
      logger.warn('[Camera] enumerateDevices failed:', String(e));
    }
  }, []);

  // 核心：启动摄像头（单例 + 复用 + 锁）
  const startCamera = useCallback(async () => {
    if (!enabled) return;
    if (isStartingRef.current) {
      logger.info('[Camera] startCamera skipped: already starting');
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      const msg = '当前浏览器不支持摄像头功能';
      setErrorType('OtherError');
      setErrorMessage(msg);
      onError?.('OtherError', msg);
      return;
    }

    isStartingRef.current = true;
    hasErrorRef.current = false;
    setErrorType(null);
    setErrorMessage('');

    try {
      // 情况1：已有全局流且 facingMode 相同 → 直接复用
      if (globalStream && globalStream.active && globalFacingMode === facingMode) {
        logger.info('[Camera] 复用已有全局流');
        if (videoRef.current) {
          videoRef.current.srcObject = globalStream;
          await videoRef.current.play().catch(() => {});
        }
        globalRefCount++;
        setIsStreaming(true);
        onStreamReady?.();
        isStartingRef.current = false;
        return;
      }

      // 情况2：已有全局流但 facingMode 不同 → 先完全关闭旧的，延迟后再请求新的
      if (globalStream) {
        logger.info('[Camera] 切换摄像头：先关闭旧流');
        globalStream.getTracks().forEach((track) => track.stop());
        globalStream = null;
        globalFacingMode = null;
        globalRefCount = 0;
        // 等待 100ms 确保硬件释放
        await new Promise((r) => setTimeout(r, 100));
      }

      // 情况3：请求新流
      const stream = await requestStream(facingMode);
      globalStream = stream;
      globalFacingMode = facingMode;
      globalRefCount = 1;

      if (videoRef.current && mountedRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }

      // 枚举设备（用于 iOS 切换）
      await enumerateDevices();

      if (mountedRef.current) {
        setIsStreaming(true);
        onStreamReady?.();
      }

      logger.info(`[Camera] 启动成功: facingMode=${facingMode}`);
    } catch (err: any) {
      logger.error('[Camera] 启动失败:', String(err));
      // 失败时清理全局状态
      if (globalStream && globalRefCount <= 1) {
        globalStream.getTracks().forEach((track) => track.stop());
        globalStream = null;
        globalFacingMode = null;
        globalRefCount = 0;
      }

      const name = err?.name as string;
      let type: CameraErrorType = 'OtherError';
      let msg = err?.message || '摄像头启动失败';

      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        type = 'NotAllowedError';
        msg = '请允许使用摄像头权限';
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        type = 'NotFoundError';
        msg = '未检测到摄像头设备';
      } else if (name === 'NotReadableError' || name === 'TrackStartError') {
        type = 'NotReadableError';
        msg = '摄像头被其他应用占用，请关闭后重试';
      }

      hasErrorRef.current = true;
      if (mountedRef.current) {
        setErrorType(type);
        setErrorMessage(msg);
        setIsStreaming(false);
      }
      onError?.(type, msg);
    } finally {
      isStartingRef.current = false;
    }
  }, [enabled, facingMode, videoRef, onError, onStreamReady, requestStream, enumerateDevices]);

  // 停止当前 hook 的摄像头引用
  const stopCamera = useCallback(() => {
    logger.info('[Camera] stopCamera called');
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    releaseGlobalStream();
    setIsStreaming(false);
    hasErrorRef.current = false;
  }, [videoRef, releaseGlobalStream]);

  // 主生命周期：enabled 变化时启动/停止
  useEffect(() => {
    mountedRef.current = true;

    if (enabled && !hasErrorRef.current) {
      startCamera();
    }

    return () => {
      mountedRef.current = false;
      logger.info('[Camera] useEffect cleanup: 释放引用');
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
      releaseGlobalStream();
      setIsStreaming(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  // facingMode 变化时切换摄像头
  useEffect(() => {
    if (!enabled || !isStreaming || hasErrorRef.current) return;
    if (globalFacingMode === facingMode) return;

    logger.info(`[Camera] facingMode changed: ${globalFacingMode} → ${facingMode}`);
    startCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facingMode]);

  // 页面可见性变化：隐藏时暂停检测（不关摄像头），恢复时继续
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        logger.info('[Camera] 页面隐藏，保持摄像头开启但暂停渲染');
      } else if (enabled && !isStreaming && !hasErrorRef.current) {
        logger.info('[Camera] 页面恢复，重启摄像头');
        startCamera();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [enabled, isStreaming, startCamera]);

  // 手动重试
  const retry = useCallback(() => {
    hasErrorRef.current = false;
    setErrorType(null);
    setErrorMessage('');
    startCamera();
  }, [startCamera]);

  return {
    isStreaming,
    errorType,
    errorMessage,
    retry,
    stopCamera,
  };
}
