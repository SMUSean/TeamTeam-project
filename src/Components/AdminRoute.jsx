/**
 * @file AdminRoute.jsx
 * @description A React component that restricts access to its children based on user authentication and admin privileges. It checks if the current user is an admin and redirects unauthorized users to the home page.
 * @author Lee Jonah
 */
import { useState, useEffect } from "react";
import { Navigate } from "react-router-dom";
import { getCurrentUser, isAdmin } from "../utils/auth";

export default function AdminRoute({ children }) {
  const [authorized, setAuthorized] = useState(() => isAdmin());

  useEffect(() => {
    let expirationTimer;

    function updateAuth() {
      window.clearTimeout(expirationTimer);

      const user = getCurrentUser();

      setAuthorized(user?.userType === "admin");

      if (user?.userType === "admin") {
        expirationTimer = window.setTimeout(
          updateAuth,
          Math.max(0, user.exp * 1000 - Date.now())
        );
      }
    }

    updateAuth();

    window.addEventListener("authChanged", updateAuth);
    window.addEventListener("focus", updateAuth);

    return () => {
      window.removeEventListener("authChanged", updateAuth);
      window.removeEventListener("focus", updateAuth);
      window.clearTimeout(expirationTimer);
    };
  }, []);

  if (!authorized) {
    return <Navigate to="/" replace />;
  }

  return children;
}