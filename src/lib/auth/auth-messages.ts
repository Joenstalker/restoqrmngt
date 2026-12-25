import type { AppRole } from "@/lib/auth/roles";

export type AuthAlertContent = {
  title: string;
  text: string;
};

function getFirstName(fullName?: string | null): string {
  const cleaned = fullName?.trim();
  if (!cleaned) {
    return "team member";
  }
  return cleaned.split(/\s+/)[0] || "team member";
}

function getTimeGreeting(date = new Date()): string {
  const hour = date.getHours();
  if (hour < 12) {
    return "Good morning";
  }
  if (hour < 18) {
    return "Good afternoon";
  }
  return "Good evening";
}

export function getLoginWelcomeAlert(
  fullName?: string | null,
  role?: AppRole | null,
): AuthAlertContent {
  const firstName = getFirstName(fullName);
  const greeting = getTimeGreeting();

  switch (role) {
    case "admin":
      return {
        title: `Welcome back, ${firstName}!`,
        text: `${greeting} — the floor, kitchen queue, and team controls are warmed up and ready for your command.`,
      };
    case "staff":
      return {
        title: `You're on the floor, ${firstName}!`,
        text: `${greeting} — tables are prepped, QR passes are ready, and incoming guest orders are standing by.`,
      };
    case "kitchen":
      return {
        title: `Fire up the line, ${firstName}!`,
        text: `${greeting} — the kitchen display is synced and ready for today's tickets. Let's serve something great.`,
      };
    default:
      return {
        title: `Welcome back, ${firstName}!`,
        text: `${greeting} — your workspace is warmed up and ready for service.`,
      };
  }
}

export function getLoginErrorAlert(errorMessage?: string): AuthAlertContent {
  const normalized = (errorMessage ?? "").toLowerCase();

  if (normalized.includes("invalid login credentials")) {
    return {
      title: "Hmm, those keys didn't open the door",
      text: "Double-check your email and password, or tap Forgot password for a fresh reset link.",
    };
  }
  if (normalized.includes("email not confirmed")) {
    return {
      title: "Check your inbox first",
      text: "Your account needs email confirmation before stepping onto the floor.",
    };
  }
  if (normalized.includes("too many") || normalized.includes("rate limit")) {
    return {
      title: "Hold on — kitchen's catching its breath",
      text: "Too many sign-in attempts in a row. Give it a quick moment and try again.",
    };
  }

  return {
    title: "We hit a snag reaching the kitchen",
    text: "Check your email, password, and connection, then try stepping back in.",
  };
}

export function getLogoutFarewellAlert(
  fullName?: string | null,
  role?: AppRole | null,
): AuthAlertContent {
  const firstName = getFirstName(fullName);

  switch (role) {
    case "admin":
      return {
        title: `Shift wrapped, ${firstName}!`,
        text: "Everything is safely locked down behind you. Enjoy your well-earned break!",
      };
    case "staff":
      return {
        title: `Great shift at Reception, ${firstName}!`,
        text: "Front-of-house is signed off and tucked in. See you on the next service!",
      };
    case "kitchen":
      return {
        title: `Line cleared, Chef ${firstName}!`,
        text: "Apron hung up and session closed cleanly. Rest well before the next rush!",
      };
    default:
      return {
        title: "See you next service!",
        text: "Your session has been closed securely. Take care and enjoy your break!",
      };
  }
}
