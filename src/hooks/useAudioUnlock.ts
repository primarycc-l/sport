import { useCallback, useRef, useEffect, useState } from 'react';
import { logger } from '@lark-apaas/client-toolkit-lite';

export interface AudioStatus {
  speechSynthesisSupported: boolean;
  chineseVoiceAvailable: boolean;
  audioContextSupported: boolean;
  audioUnlocked: boolean;
  speechUnlocked: boolean;
}

// ========== 全局单例 ==========
// 关键：AudioContext 和 speechSynthesis 解锁状态必须全局共享
// 否则不同组件/页面调用 useAudioUnlock 会各自创建实例，导致首页解锁的检测页失效
let globalAudioContext: AudioContext | null = null;
let globalAudioUnlocked = false;
let globalSpeechUnlocked = false;
let globalChineseVoice: SpeechSynthesisVoice | null = null;
let globalVoicesChecked = false;

// 监听语音包变化（全局只注册一次）
function initVoicesListener() {
  if (globalVoicesChecked) return;
  if (typeof window === 'undefined') return;
  if (!('speechSynthesis' in window)) return;

  globalVoicesChecked = true;

  const checkVoices = () => {
    const voices = window.speechSynthesis.getVoices();
    const zh = voices.find(
      (v) =>
        v.lang.toLowerCase().startsWith('zh') ||
        v.lang.toLowerCase().includes('cn') ||
        v.lang.toLowerCase().includes('cmn')
    );
    globalChineseVoice = zh ?? null;
    if (zh) {
      logger.info(`[音频] 找到中文语音: ${zh.name} (${zh.lang})`);
    } else {
      logger.warn('[音频] 未找到中文语音包');
    }
  };

  checkVoices();
  window.speechSynthesis.onvoiceschanged = checkVoices;
}

/**
 * 统一管理语音播报 + Web Audio 提示音的解锁与播放
 * 全局单例模式：AudioContext 全局唯一，解锁状态跨组件/页面共享
 *
 * 核心原则：所有音频解锁必须在用户点击的同步回调中执行
 */
export function useAudioUnlock() {
  const [status, setStatus] = useState<AudioStatus>({
    speechSynthesisSupported:
      typeof window !== 'undefined' && 'speechSynthesis' in window,
    chineseVoiceAvailable: !!globalChineseVoice,
    audioContextSupported:
      typeof window !== 'undefined' &&
      !!(window.AudioContext || (window as any).webkitAudioContext),
    audioUnlocked: globalAudioUnlocked,
    speechUnlocked: globalSpeechUnlocked,
  });

  const mountedRef = useRef(true);

  // 初始化：检查语音包
  useEffect(() => {
    mountedRef.current = true;
    initVoicesListener();

    // 同步全局状态到本地
    setStatus((s) => ({
      ...s,
      chineseVoiceAvailable: !!globalChineseVoice,
      audioUnlocked: globalAudioUnlocked,
      speechUnlocked: globalSpeechUnlocked,
    }));

    return () => {
      mountedRef.current = false;
    };
  }, []);

  /**
   * 在用户点击的同步回调中调用此函数，解锁所有音频能力
   * 必须在点击事件的同步栈里执行，不能放到 await 之后
   */
  const unlockAudio = useCallback(() => {
    // 1. 解锁 Web Audio（全局单例）
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx && !globalAudioUnlocked) {
        if (!globalAudioContext) {
          globalAudioContext = new AudioCtx();
        }
        const ctx = globalAudioContext;
        if (ctx.state === 'suspended') {
          ctx.resume().then(() => {
            globalAudioUnlocked = true;
            if (mountedRef.current) {
              setStatus((s) => ({ ...s, audioUnlocked: true }));
            }
            logger.info('[音频] AudioContext 已解锁（全局）');
          });
        } else {
          globalAudioUnlocked = true;
          if (mountedRef.current) {
            setStatus((s) => ({ ...s, audioUnlocked: true }));
          }
        }

        // 播放一个极短的静音来确保解锁（某些浏览器需要实际播放过才算解锁）
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.value = 0;
        gain.gain.value = 0;
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.01);
      } else if (globalAudioUnlocked) {
        // 已解锁但组件可能还没同步状态
        if (mountedRef.current) {
          setStatus((s) => ({ ...s, audioUnlocked: true }));
        }
      }
    } catch (e) {
      logger.error('[音频] AudioContext 解锁失败:', String(e));
    }

    // 2. 解锁 speechSynthesis（必须在同步回调里 speak 一次）
    try {
      if ('speechSynthesis' in window && !globalSpeechUnlocked) {
        // 预加载语音列表
        window.speechSynthesis.getVoices();

        // 用一个空格触发一次播放（空字符串在某些浏览器不生效，用空格更稳妥）
        const u = new SpeechSynthesisUtterance('嗯');
        u.volume = 0.01;
        u.rate = 2;
        u.pitch = 1;
        u.lang = 'zh-CN';

        u.onstart = () => {
          globalSpeechUnlocked = true;
          if (mountedRef.current) {
            setStatus((s) => ({ ...s, speechUnlocked: true }));
          }
          // 立刻取消，我们只是为了解锁
          try {
            window.speechSynthesis.cancel();
          } catch {
            /* ignore */
          }
          logger.info('[音频] speechSynthesis 已解锁（全局）');
        };

        u.onerror = () => {
          // 即使报错也算尝试过了，标记为已解锁避免反复尝试
          globalSpeechUnlocked = true;
          if (mountedRef.current) {
            setStatus((s) => ({ ...s, speechUnlocked: true }));
          }
        };

        window.speechSynthesis.speak(u);
        globalSpeechUnlocked = true;
        if (mountedRef.current) {
          setStatus((s) => ({ ...s, speechUnlocked: true }));
        }
      } else if (globalSpeechUnlocked) {
        if (mountedRef.current) {
          setStatus((s) => ({ ...s, speechUnlocked: true }));
        }
      }
    } catch (e) {
      logger.error('[音频] speechSynthesis 解锁失败:', String(e));
    }
  }, []);

  /**
   * 语音播报
   */
  const speak = useCallback(
    (text: string, opts?: { rate?: number; pitch?: number; volume?: number }) => {
      if (!('speechSynthesis' in window)) return false;
      if (!text || text.trim().length === 0) return false;

      try {
        const synth = window.speechSynthesis;

        // 先清空队列，避免堆积
        synth.cancel();

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'zh-CN';
        utterance.rate = opts?.rate ?? 1;
        utterance.pitch = opts?.pitch ?? 1;
        utterance.volume = opts?.volume ?? 1;

        // 优先用中文语音
        if (globalChineseVoice) {
          utterance.voice = globalChineseVoice;
        }

        utterance.onerror = (e) => {
          logger.error('[语音] 播报错误:', e.error || String(e));
        };

        synth.speak(utterance);
        logger.info(`[语音] 播报: ${text}`);
        return true;
      } catch (e) {
        logger.error('[语音] 播报失败:', String(e));
        return false;
      }
    },
    []
  );

  /**
   * 播放"叮咚"提示音（Web Audio 合成）
   */
  const playDing = useCallback(() => {
    try {
      const ctx = globalAudioContext;
      if (!ctx) return false;

      // 如果被挂起了，尝试恢复
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      const now = ctx.currentTime;

      // 第一个音：C5（523Hz），短促清脆
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(523.25, now); // C5
      gain1.gain.setValueAtTime(0, now);
      gain1.gain.linearRampToValueAtTime(0.3, now + 0.01); // 快速淡入，防爆音
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.15); // 淡出
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.18);

      // 第二个音：E5（659Hz），间隔 0.05 秒
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(659.25, now + 0.05); // E5
      gain2.gain.setValueAtTime(0, now + 0.05);
      gain2.gain.linearRampToValueAtTime(0.25, now + 0.07);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.05);
      osc2.stop(now + 0.32);

      logger.info('[提示音] 播放叮咚');
      return true;
    } catch (e) {
      logger.error('[提示音] 播放失败:', String(e));
      return false;
    }
  }, []);

  /**
   * 停止所有语音
   */
  const stopSpeak = useCallback(() => {
    try {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      /* ignore */
    }
  }, []);

  return {
    unlockAudio,
    speak,
    playDing,
    stopSpeak,
    status,
    audioContext: globalAudioContext,
  };
}
