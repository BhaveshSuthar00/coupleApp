import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { PauseProvider } from './components/mechanics.jsx';
import './styles.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <PauseProvider>
        <App />
      </PauseProvider>
    </BrowserRouter>
  </React.StrictMode>
);
