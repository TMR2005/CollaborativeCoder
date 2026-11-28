import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Home from './Home';
import Login from './Login';
import Register from './Register';
import Editor from './Editor';
import GitHubReview from './GitHubReview';
import CpWorkspace from './pages/CpWorkspace';
import GitHubHub from './pages/GitHubHub';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/cp" element={<CpWorkspace />} />
        <Route path="/github" element={<GitHubHub />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/editor/:roomId" element={<Editor />} />
        <Route path="/review/:roomId" element={<GitHubReview />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>
);
