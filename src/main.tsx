import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import './styles.css';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

// 서비스 워커: 홈 화면 앱이 오프라인에서도 열리게 한다. 지원하지 않는 환경(미리보기 등)에서는 조용히 건너뜀.
if (
  'serviceWorker' in navigator &&
  window.isSecureContext &&
  window.top === window.self &&
  import.meta.env.PROD &&
  import.meta.env.VITE_DEMO !== '1'
) {
  import('virtual:pwa-register')
    .then(({ registerSW }) => registerSW({ immediate: true }))
    .catch(() => {});
}
