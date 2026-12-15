export function getSafeLocalRedirect(
  value: string | null,
  requestUrl: string,
): URL | null {
  if (!value || !value.startsWith("/") || value.startsWith("//")) {
    return null;
  }

  const requestOrigin = new URL(requestUrl).origin;

  try {
    const redirectUrl = new URL(value, requestUrl);
    return redirectUrl.origin === requestOrigin ? redirectUrl : null;
  } catch (error) {
    if (error instanceof TypeError) {
      return null;
    }

    throw error;
  }
}
