import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import { BrowserRouter } from "react-router-dom";
import { ThemeProvider } from "./context/ThemeContext.jsx";
import { Auth0Provider } from "@auth0/auth0-react";
import "./index.css";

// The server sleeps when nobody has used it for a while and takes most of a minute to wake.
// Knock as the page opens, so it is up by the time someone signs in or opens a task.
const api = import.meta.env.VITE_API_URL || "http://localhost:8080/api";
fetch(`${api}/health`, { cache: "no-store" }).catch(() => { /* the pages say so themselves if it is down */ });

ReactDOM.createRoot(document.getElementById("root")).render(
  <Auth0Provider
    domain={import.meta.env.VITE_AUTH0_DOMAIN}
    clientId={import.meta.env.VITE_AUTH0_CLIENT_ID}
    authorizationParams={{ redirect_uri: window.location.origin }}
  >
    <BrowserRouter>
      <ThemeProvider>
        <App />
      </ThemeProvider>
    </BrowserRouter>
  </Auth0Provider>
);
