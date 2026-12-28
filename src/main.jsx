import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './ui-pack/game-ui-base.css';
import './styles.css';
import './ui-pack/theme.css';
import './ui-pack/adapter.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
