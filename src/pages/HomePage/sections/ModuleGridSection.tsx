import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MOCK_MODULES, type IModule } from '@/data/module';
import ModuleModal from '../components/ModuleModal';

export default function ModuleGridSection() {
  const [selectedModule, setSelectedModule] = useState<IModule | null>(null);

  const handleCardClick = (module: IModule) => {
    setSelectedModule(module);
  };

  const handleCloseModal = () => {
    setSelectedModule(null);
  };

  return (
    <section className="w-full py-4">
      <div className="max-w-3xl mx-auto px-4 md:px-6">
        <div className="grid grid-cols-2 gap-3 md:gap-5">
          {MOCK_MODULES.map((module, index) => (
            <motion.button
              key={module.id}
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: index * 0.1, ease: 'easeOut' }}
              whileHover={{ scale: 1.05, y: -4 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => handleCardClick(module)}
              className="relative overflow-hidden rounded-3xl p-5 md:p-7 text-left shadow-lg hover:shadow-xl transition-shadow"
              style={{ background: module.gradient }}
            >
              <div className="text-5xl md:text-6xl mb-2">{module.emoji}</div>
              <h3 className="text-lg md:text-xl font-black text-white drop-shadow-sm">
                {module.name}
              </h3>
              <p className="text-sm md:text-base font-bold text-white/80 mt-1 line-clamp-2">
                {module.description}
              </p>
              {/* 装饰圆圈 */}
              <div className="absolute -right-6 -bottom-6 w-20 h-20 md:w-24 md:h-24 rounded-full bg-white/20" />
              <div className="absolute -right-2 -top-2 w-12 h-12 md:w-16 md:h-16 rounded-full bg-white/15" />
            </motion.button>
          ))}
        </div>
      </div>

      <AnimatePresence>
        {selectedModule && (
          <ModuleModal module={selectedModule} onClose={handleCloseModal} />
        )}
      </AnimatePresence>
    </section>
  );
}
