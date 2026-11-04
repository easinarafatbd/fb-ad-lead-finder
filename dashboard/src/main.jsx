import { createRoot, hydrateRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './index.css';
// Guard against Chrome Google Translate & third-party extensions mutating text nodes inside React-managed DOM
if (typeof Node === 'function' && Node.prototype) {
  const origRemoveChild = Node.prototype.removeChild;
  Node.prototype.removeChild = function (child) {
    if (child && child.parentNode !== this) return child;
    return origRemoveChild.apply(this, arguments);
  };
  const origInsertBefore = Node.prototype.insertBefore;
  Node.prototype.insertBefore = function (newNode, referenceNode) {
    if (referenceNode && referenceNode.parentNode !== this) return newNode;
    return origInsertBefore.apply(this, arguments);
  };
}
import { Root } from './App';
import { pageFor } from './marketing/seo';

// a public page arrives already drawn (pre-rendered at build time): React takes over that HTML instead of
// drawing it again; every other page starts from the empty shell
const el = document.getElementById('root');
const app = <Root router={BrowserRouter} />;
if (el.hasChildNodes() && pageFor(window.location.pathname)) hydrateRoot(el, app);
else createRoot(el).render(app);
