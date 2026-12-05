/**
 * @file AuthenticatedRoute.jsx
 * @description Restricts access to authenticated users.
 * @author Lee Jonah
 */

import { useState, useEffect } from "react";
import { Navigate } from "react-router-dom";
import { getCurrentUser } from "../utils/auth";

export default function AuthenticatedRoute({ children }) {
  const [user, setUser] = useState(() => getCurrentUser());

  useEffect(() => {
    let expirationTimer;

    function updateAuth() {
      window.clearTimeout(expirationTimer);

      const currentUser = getCurrentUser();

      setUser(currentUser);

      if (currentUser) {
        expirationTimer = window.setTimeout(
          updateAuth,
          Math.max(0, currentUser.exp * 1000 - Date.now()),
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

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <div key={user.UID}>{children}</div>;
}
