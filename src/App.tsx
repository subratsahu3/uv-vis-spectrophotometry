import { useState } from 'react';
import { Sun } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { UvVisPanel } from './components/UvVisPanel';

export function App() {
  const [resetCounter, setResetCounter] = useState(0);

  return (
    <ErrorBoundary moduleName="UV-Visible Spectrophotometric Analysis" onReset={() => setResetCounter((c) => c + 1)}>
      <div className="app-shell">
        <header className="app-header">
          <div className="header-inner">
            <div className="brand">
              <div className="brand-icon">
                <Sun size={21} />
              </div>
              <div>
                <h1 className="brand-title">UV-Visible Spectrophotometric Analysis</h1>
                <p className="brand-subtitle">Beer–Lambert law calibration curves, LOD/LOQ & unknown concentration solver</p>
              </div>
            </div>
            <div className="status-pill" title="100% client-side offline-ready workbench">
              <span className="status-dot" />
              24/7 OFFLINE READY
            </div>
          </div>
        </header>

        <main className="main-content">
          <ErrorBoundary
            key={resetCounter}
            moduleName="UV-Visible Spectrophotometric Analysis"
            onReset={() => setResetCounter((c) => c + 1)}
          >
            <UvVisPanel />
          </ErrorBoundary>
        </main>

        <footer className="app-footer">
          UV-Visible Spectrophotometric Analysis · Deployed on GitHub Pages · 100% Client-Side Numerical &amp; Analytical Workbench
        </footer>
      </div>
    </ErrorBoundary>
  );
}

export default App;
