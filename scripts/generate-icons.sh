#!/bin/bash

# Script to generate placeholder icons for development
# In production, replace these with actual designed icons

set -e

BUILD_DIR="$(dirname "$0")/../build"
ICON_DIR="$BUILD_DIR/icons"

echo "Generating placeholder icons for development..."

# Create icons directory
mkdir -p "$ICON_DIR"

# Generate a simple SVG icon
cat > "$BUILD_DIR/icon.svg" << 'EOF'
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" style="stop-color:#1e1e2e;stop-opacity:1" />
      <stop offset="100%" style="stop-color:#313244;stop-opacity:1" />
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="64" fill="url(#bg)"/>
  <text x="256" y="300" font-family="monospace" font-size="200" font-weight="bold" fill="#89b4fa" text-anchor="middle">T</text>
  <rect x="120" y="350" width="272" height="8" rx="4" fill="#a6e3a1"/>
</svg>
EOF

echo "Generated SVG icon at $BUILD_DIR/icon.svg"

# Note: For actual builds, you need to convert the SVG to platform-specific formats
# macOS: .icns
# Windows: .ico
# Linux: PNG files in various sizes

echo ""
echo "To generate platform-specific icons, use:"
echo "  - macOS: iconutil (see build/README.md)"
echo "  - Windows: png2ico or similar tool"
echo "  - Linux: ImageMagick convert"
echo ""
echo "For development, the app will use default Electron icons."
