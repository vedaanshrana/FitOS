import { useState } from 'react';
import { AuthGate } from './components/AuthGate';
import { Layout } from './components/Layout';
import { useAuth } from './contexts/AuthContext';
import { Dashboard } from './pages/Dashboard';
import { MeasurementsAndSettings } from './pages/MeasurementsAndSettings';
import { Nutrition } from './pages/Nutrition';
import { Workout } from './pages/Workout';
import type { AnatomyMuscleKey, NavTab } from './types/fitness.types';

export function App() {
  const { session, user, loading } = useAuth();
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [workoutInitialTab, setWorkoutInitialTab] = useState<'session' | 'library'>('session');
  const [workoutFocusMuscle, setWorkoutFocusMuscle] = useState<AnatomyMuscleKey | null>(null);

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[var(--bg-canvas)] text-sm font-medium text-[var(--text-secondary)]">
        Restoring session…
      </div>
    );
  }

  if (!session || !user) {
    return <AuthGate />;
  }

  const handleOpenMuscleLibrary = (muscle: AnatomyMuscleKey | null) => {
    setWorkoutFocusMuscle(muscle);
    setWorkoutInitialTab('library');
    setActiveTab('workout');
  };

  const handleTabChange = (tab: NavTab) => {
    if (tab === 'workout' && activeTab !== 'workout') {
      setWorkoutInitialTab('session');
    }
    setActiveTab(tab);
  };

  return (
    <Layout key={user.id} activeTab={activeTab} onTabChange={handleTabChange}>
      {activeTab === 'dashboard' && (
        <Dashboard
          onNavigate={handleTabChange}
          onOpenMuscleLibrary={handleOpenMuscleLibrary}
        />
      )}
      {activeTab === 'nutrition' && <Nutrition />}
      {activeTab === 'workout' && (
        <Workout
          initialTab={workoutInitialTab}
          initialMuscle={workoutFocusMuscle}
        />
      )}
      {activeTab === 'body-goals' && <MeasurementsAndSettings />}
    </Layout>
  );
}

export default App;
