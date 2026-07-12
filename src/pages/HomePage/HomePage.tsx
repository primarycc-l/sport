import HeroSection from './sections/HeroSection';
import ModuleGridSection from './sections/ModuleGridSection';

export default function HomePage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-sky-50 via-white to-emerald-50">
      <main className="max-w-3xl mx-auto px-4 pb-12">
        <HeroSection />
        <ModuleGridSection />
      </main>
    </div>
  );
}
