export function describeSessionDevice(userAgent: unknown) {
  const ua = typeof userAgent === "string" ? userAgent : "";
  const browser = /OPR\/|Opera\//i.test(ua)
    ? "Opera"
    : /Edg(?:A|iOS)?\//i.test(ua)
      ? "Edge"
      : /Firefox\/|FxiOS\//i.test(ua)
        ? "Firefox"
        : /Chrome\/|CriOS\//i.test(ua)
          ? "Chrome"
          : /Safari\//i.test(ua) && /Version\//i.test(ua)
            ? "Safari"
            : null;
  const operatingSystem = /iPhone|iPad|iPod/i.test(ua)
    ? "iOS"
    : /Android/i.test(ua)
      ? "Android"
      : /Windows/i.test(ua)
        ? "Windows"
        : /Macintosh|Mac OS X/i.test(ua)
          ? "macOS"
          : /Linux/i.test(ua)
            ? "Linux"
            : null;
  const device =
    /iPad|Tablet/i.test(ua) ||
    (operatingSystem === "Android" && !/Mobile/i.test(ua))
      ? "tablet"
      : /Mobile|iPhone|iPod/i.test(ua)
        ? "mobile"
        : operatingSystem === "Windows" ||
            operatingSystem === "macOS" ||
            operatingSystem === "Linux"
          ? "desktop"
          : null;
  return { browser, operatingSystem, device };
}
