import { Redirect } from "expo-router";

import { Routes } from "@/constants/routes.constants";
import { useAuth } from "@/lib/auth";
import { LoginScreen } from "@/screens/LoginScreen";

export default function Index() {
  // AuthProvider loads the user after restoring the session or signing in.
  const { isReady, isAuthenticated, user, userUnreachable } = useAuth();

  if (!isReady) {
    return null;
  }

  if (isAuthenticated) {
    if (!user) {
      // Offline: open the cards, which work from the offline cache.
      return userUnreachable ? <Redirect href={Routes.CARDS} /> : null;
    }
    if (!user.emailVerified) {
      return (
        <Redirect
          href={{
            pathname: Routes.CHECK_EMAIL,
            params: { email: user.email },
          }}
        />
      );
    }
    return <Redirect href={Routes.CARDS} />;
  }

  return <LoginScreen />;
}
