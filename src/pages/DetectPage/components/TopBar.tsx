import { ArrowLeft, Camera, CameraOff, Volume2, VolumeX, Eye, EyeOff, RefreshCw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { IModule } from '@/data/module';

interface TopBarProps {
  module: IModule;
  cameraOn: boolean;
  voiceOn: boolean;
  skeletonOn: boolean;
  onToggleCamera: () => void;
  onToggleVoice: () => void;
  onToggleSkeleton: () => void;
  onFlipCamera: () => void;
}

export default function TopBar({
  module,
  cameraOn,
  voiceOn,
  skeletonOn,
  onToggleCamera,
  onToggleVoice,
  onToggleSkeleton,
  onFlipCamera,
}: TopBarProps) {
  const navigate = useNavigate();

  const handleBack = () => {
    navigate('/');
  };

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
        active
          ? 'bg-white shadow-md'
          : 'bg-muted/60 opacity-70'
      }`}
      aria-label={label}
    >
      {active ? (
        <Icon className={`w-5 h-5 ${activeClass}`} strokeWidth={2.5} />
      ) : (
        <IconOff className="w-5 h-5 text-muted-foreground" strokeWidth={2.5} />
      )}
      <span className={`text-xs font-black ${active ? 'text-foreground' : 'text-muted-foreground'}`}>
        {label}
      </span>
    </button>
  );

  return (
    <div className="flex items-center justify-between gap-2 px-3 py-3 bg-white/80 backdrop-blur-md rounded-2xl shadow-sm">
      {/* 返回按钮 */}
      <button
        onClick={handleBack}
        className="shrink-0 w-11 h-11 rounded-xl bg-white shadow-md flex items-center justify-center hover:bg-muted transition-colors"
        aria-label="返回首页"
      >
        <ArrowLeft className="w-5 h-5 text-foreground" strokeWidth={2.5} />
      </button>

      {/* 模块名称 */}
      <div className="flex-1 min-w-0 text-center">
        <div className="text-lg md:text-xl font-black text-foreground truncate flex items-center justify-center gap-1.5">
          <span>{module.emoji}</span>
          <span>{module.name}</span>
        </div>
      </div>

      {/* 控制按钮组 */}
      <div className="flex items-center gap-1.5 shrink-0">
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
          icon={Volume2}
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
        <button
          onClick={onFlipCamera}
          className="flex flex-col items-center justify-center gap-0.5 px-2 py-1.5 rounded-xl bg-white shadow-md hover:bg-muted transition-colors"
          aria-label="翻转摄像头"
        >
          <RefreshCw className="w-5 h-5 text-primary" strokeWidth={2.5} />
          <span className="text-xs font-black text-foreground">翻转</span>
        </button>
      </div>
    </div>
  );
}
