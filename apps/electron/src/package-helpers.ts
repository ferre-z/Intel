export function wrapperScript(electronPkg: string): string {
  return `#!/usr/bin/env bash
export INTEL_DATA_DIR="$HOME/intel-news"
exec /usr/bin/${electronPkg} /usr/lib/intel-news/main.js "$@"
`;
}

export function desktopEntry(): string {
  return `[Desktop Entry]
Name=Intel News
Comment=Live news platform
Exec=intel-news
Icon=intel-news
Terminal=false
Type=Application
Categories=News;Network;
`;
}
