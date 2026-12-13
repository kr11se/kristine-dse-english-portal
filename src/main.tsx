import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles.css';
import { LanguageSwitcher, initLanguage } from './i18n';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
    <LanguageSwitcher />
  </React.StrictMode>,
);

initLanguage();
