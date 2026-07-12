import { motion } from 'framer-motion';
import type { IAction } from '@/data/module';

interface ActionSelectorProps {
  actions: IAction[];
  currentIndex: number;
  onSelect: (index: number) => void;
  gradient: string;
}

export default function ActionSelector({
  actions,
  currentIndex,
  onSelect,
  gradient,
}: ActionSelectorProps) {
  return (
    <div className="w-full overflow-x-auto pb-2 -mx-1 px-1">
      <div className="flex gap-3 min-w-max">
        {actions.map((action, index) => {
          const isActive = index === currentIndex;
          return (
            <motion.button
              key={action.id}
              whileTap={{ scale: 0.95 }}
              onClick={() => onSelect(index)}
              className={`relative shrink-0 px-5 py-3 rounded-2xl font-black text-base transition-all duration-300 ${
                isActive
                  ? 'text-white shadow-lg scale-105'
                  : 'bg-white text-foreground shadow-md hover:shadow-lg'
              }`}
              style={isActive ? { background: gradient } : {}}
            >
              <span className="mr-1.5">{index + 1}.</span>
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
  );
}
